// Execução do rastreamento (T09, D18): ffmpeg do motor → página do MediaPipe
// no Chrome headless do motor → `rosto.json` + `mascara.mp4`.
//
// 1. O ffmpeg decodifica o clipe normalizado em JPEG 540×960, um por quadro
//    (`<trabalho>/quadros/<n>.jpg`, n = índice do quadro a partir de 0).
// 2. Um servidor HTTP efêmero em 127.0.0.1 (porta aleatória) serve a página
//    (`../rastreamento/`), o `@mediapipe/tasks-vision` e os modelos do motor e
//    os quadros. O Chrome só fala com ele: toda outra requisição é abortada.
// 3. Máscara: Selfie Segmenter em todos os quadros (30 fps, sem interpolação
//    no tempo). A página devolve a confiança suavizada em 270×480 por POST e o
//    servidor a repassa, em streaming, ao stdin de um ffmpeg que amplia para o
//    tamanho do clipe, aplica o limiar suave e grava o H.264 cinza.
// 4. Rosto: Face Landmarker + BlazeFace a cada 3 quadros (10 Hz); as medidas
//    brutas viram amostras em `rastreamento.ts` (lacunas, One Euro, zonas).
//
// O delegate é CPU (XNNPACK): no chrome-headless-shell do motor o GPU
// delegate roda sobre WebGL por software e foi 3–5× mais lento (LEIAME, T09).

import { once } from 'node:events';
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { dirname, extname, join, normalize, sep } from 'node:path';
import { PassThrough } from 'node:stream';
import { fileURLToPath } from 'node:url';
import { ErroSeuEditor } from './erros.ts';
import {
  MODELOS_MEDIAPIPE,
  VERSOES_ESPERADAS,
  abrirChrome,
  executarBinario,
  resolverMediapipe,
  versaoMediapipe,
  type NavegadorChrome,
  type PaginaChrome,
} from './motor.ts';
import { sondar } from './probe.ts';
import {
  AMOSTRAGEM_HZ,
  MARGENS_ZONAS,
  MAX_LACUNA_S,
  PARAMETROS_ONE_EURO,
  VERSAO_ROSTO,
  amostraEm,
  montarAmostras,
  quadrosAmostrados,
  resumir,
  type ArquivoRosto,
  type Caixa,
  type CaixaPessoa,
  type MedidaBruta,
} from './rastreamento.ts';

/** Pasta da página (`pacote/rastreamento/`; no ZIP, `.motor/rastreamento/`). */
export const PASTA_PAGINA = fileURLToPath(new URL('../rastreamento/', import.meta.url));

/** Quadros entregues ao detector: 540×960 (metade do 1080×1920). */
export const LARGURA_DETECTOR = 540;
/** Resolução da máscara que sai da página (ampliada pelo ffmpeg). */
export const LARGURA_MASCARA_PAGINA = 270;
export const ALTURA_MASCARA_PAGINA = 480;
/**
 * Limiar suave da máscara (confiança 0–1): abaixo de `de` vira fundo, acima de
 * `ate` vira pessoa, rampa linear entre os dois. Aplicado depois de ampliar.
 */
export const LIMIAR_MASCARA = { de: 0.35, ate: 0.65 } as const;
/** Desfoque final da borda da máscara (sigma do `gblur`, px de 1080×1920). */
export const DESFOQUE_MASCARA = 1.5;
/**
 * Flags do Chrome. Sem rede: todo nome de host fora 127.0.0.1 deixa de
 * resolver (a interceptação de requisições do Puppeteer faria o mesmo, mas
 * passa cada corpo pelo protocolo de depuração e deixava a máscara 2× mais
 * lenta). A página usa WebGL por software para converter imagens (aceito de
 * forma explícita, só conteúdo local).
 */
export const ARGS_CHROME = [
  '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1',
  '--enable-unsafe-swiftshader',
  '--mute-audio',
  '--no-first-run',
] as const;

const QUADROS_POR_LOTE_MASCARA = 150;
const QUADROS_POR_LOTE_ROSTO = 60;

export type Delegate = 'CPU' | 'GPU';

export type OpcoesRastrear = {
  /** Pasta de trabalho (quadros temporários). É apagada no fim. */
  pastaTrabalho: string;
  /** Onde gravar a máscara (`clipe-NN.mascara.mp4`), ou `null` para não gerar. */
  destinoMascara: string | null;
  clipe?: string | null;
  delegate?: Delegate;
  aoProgresso?: (mensagem: string) => void;
};

export type TemposRastreamento = {
  /** Decodificação dos quadros pelo ffmpeg. */
  extracaoS: number;
  /** Abrir o Chrome e carregar os modelos. */
  inicioS: number;
  /** Selfie Segmenter em todos os quadros + codificação da máscara (em paralelo). */
  mascaraS: number;
  /** Face Landmarker + detector a 10 Hz. */
  rostoS: number;
  totalS: number;
};

export type ResultadoRastrear = {
  rosto: ArquivoRosto;
  brutas: MedidaBruta[];
  /** Caixa da pessoa em cada quadro (máscara), ou `[]` sem máscara. */
  pessoas: (CaixaPessoa | null)[];
  quadros: number;
  fps: number;
  tempos: TemposRastreamento;
};

const segundos = (inicio: number) => Math.round((performance.now() - inicio) / 10) / 100;

// ------------------------------------------------------------ servidor local

const TIPOS: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.wasm': 'application/wasm',
  '.jpg': 'image/jpeg',
  '.task': 'application/octet-stream',
  '.tflite': 'application/octet-stream',
};

type Servidor = {
  porta: number;
  origem: string;
  fechar(): Promise<void>;
};

function dentro(raiz: string, relativo: string): string | null {
  const caminho = normalize(join(raiz, relativo));
  return caminho === raiz || caminho.startsWith(raiz.endsWith(sep) ? raiz : raiz + sep) ? caminho : null;
}

/**
 * Servidor HTTP só em 127.0.0.1: GET de arquivos das raízes e POST
 * `/mascara`, cujo corpo vai para `aoReceberMascara` (que pode esperar).
 */
async function abrirServidor(
  raizes: Record<string, string>,
  aoReceberMascara: (bytes: Buffer) => Promise<void>,
): Promise<Servidor> {
  const tratar = async (req: IncomingMessage, res: ServerResponse) => {
    const caminho = decodeURIComponent(new URL(req.url ?? '/', 'http://127.0.0.1').pathname);
    if (req.method === 'POST' && caminho === '/mascara') {
      const partes: Buffer[] = [];
      for await (const p of req) partes.push(p as Buffer);
      await aoReceberMascara(Buffer.concat(partes));
      res.writeHead(204).end();
      return;
    }
    if (req.method !== 'GET') {
      res.writeHead(405).end();
      return;
    }
    const [, primeiro = '', ...resto] = caminho.split('/');
    let arquivo: string | null = null;
    if (primeiro === 'pagina.html' || primeiro === 'rastreador.js') arquivo = join(raizes.pagina!, primeiro);
    else if (raizes[primeiro] && primeiro !== 'pagina') arquivo = dentro(raizes[primeiro]!, resto.join('/'));
    if (!arquivo) {
      res.writeHead(404).end();
      return;
    }
    try {
      const corpo = readFileSync(arquivo);
      res.writeHead(200, { 'content-type': TIPOS[extname(arquivo)] ?? 'application/octet-stream', 'cache-control': 'no-store' });
      res.end(corpo);
    } catch {
      res.writeHead(404).end();
    }
  };
  const servidor: Server = createServer((req, res) => {
    tratar(req, res).catch((erro: unknown) => {
      if (!res.headersSent) res.writeHead(500);
      res.end(String(erro));
    });
  });
  servidor.listen(0, '127.0.0.1');
  await once(servidor, 'listening');
  const porta = (servidor.address() as AddressInfo).port;
  return {
    porta,
    origem: `http://127.0.0.1:${porta}`,
    fechar: () =>
      new Promise<void>((resolver) => {
        servidor.closeAllConnections();
        servidor.close(() => resolver());
      }),
  };
}

// ------------------------------------------------------------ RLE da máscara

/**
 * Decodifica o RLE da página (pares [valor, repetições]) em quadros de
 * `pixels` bytes. Guarda o resto de um quadro incompleto em `estado` para o
 * próximo pedaço. Devolve os bytes dos quadros completos.
 */
export function decodificarRle(
  dados: Uint8Array,
  pixels: number,
  estado: { quadro: Uint8Array; pos: number } = { quadro: new Uint8Array(pixels), pos: 0 },
): { quadros: Buffer[]; estado: { quadro: Uint8Array; pos: number } } {
  if (dados.length % 2 !== 0) throw new ErroSeuEditor('falha-rastreamento', 'RLE da máscara com tamanho ímpar.');
  const quadros: Buffer[] = [];
  let { quadro, pos } = estado;
  for (let i = 0; i < dados.length; i += 2) {
    const valor = dados[i]!;
    let k = dados[i + 1]!;
    if (k === 0) throw new ErroSeuEditor('falha-rastreamento', 'RLE da máscara com repetição zero.');
    while (k > 0) {
      const n = Math.min(k, pixels - pos);
      quadro.fill(valor, pos, pos + n);
      pos += n;
      k -= n;
      if (pos === pixels) {
        quadros.push(Buffer.from(quadro));
        quadro = new Uint8Array(pixels);
        pos = 0;
      }
    }
  }
  return { quadros, estado: { quadro, pos } };
}

// ------------------------------------------------------------ ffmpeg

async function extrairQuadros(video: string, pasta: string, largura: number, altura: number): Promise<number> {
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  const alturaDet = Math.round((LARGURA_DETECTOR * altura) / largura / 2) * 2;
  const r = await executarBinario(
    'ffmpeg',
    [
      '-hide_banner', '-nostdin', '-v', 'error',
      '-i', video,
      '-map', '0:v:0', '-an', '-sn', '-dn',
      '-fps_mode', 'passthrough',
      '-vf', `scale=${LARGURA_DETECTOR}:${alturaDet}:flags=bilinear`,
      '-q:v', '3',
      '-start_number', '0',
      join(pasta, '%d.jpg'),
    ],
    { timeoutMs: 30 * 60_000 },
  );
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('falha-extrair-quadros', `O ffmpeg não conseguiu decodificar ${video}.`, {
      detalhes: { stderr: r.stderr.slice(-2000) },
    });
  }
  const n = readdirSync(pasta).filter((a) => a.endsWith('.jpg')).length;
  if (n === 0) throw new ErroSeuEditor('falha-extrair-quadros', `Nenhum quadro decodificado de ${video}.`);
  return n;
}

/** Filtro do ffmpeg que transforma a confiança (cinza 270×480) na matte final. */
export function filtroMascara(largura: number, altura: number): string {
  const de = Math.round(LIMIAR_MASCARA.de * 255);
  const ate = Math.round(LIMIAR_MASCARA.ate * 255);
  return [
    `scale=${largura}:${altura}:flags=bicubic`,
    `lut=c0='clip((val-${de})*255/${ate - de},0,255)'`,
    `gblur=sigma=${DESFOQUE_MASCARA}`,
    'format=gray',
    'scale=out_range=full:out_color_matrix=bt709',
    'format=yuv420p',
  ].join(',');
}

function argsMascara(destino: string, fps: number, largura: number, altura: number): string[] {
  return [
    '-hide_banner', '-nostdin', '-v', 'error', '-y',
    '-f', 'rawvideo', '-pix_fmt', 'gray',
    '-s', `${LARGURA_MASCARA_PAGINA}x${ALTURA_MASCARA_PAGINA}`,
    '-framerate', String(fps),
    '-i', 'pipe:0',
    '-vf', filtroMascara(largura, altura),
    '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-g', '30',
    '-pix_fmt', 'yuv420p', '-color_range', 'pc',
    '-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709',
    '-movflags', '+faststart', '-an',
    destino,
  ];
}

// ------------------------------------------------------------ rastreamento

async function abrirPagina(navegador: NavegadorChrome, origem: string): Promise<PaginaChrome> {
  // Requisições para fora de `origem` falham (ARGS_CHROME); elas ficam
  // registradas para o erro, se a página não carregar.
  const pagina = await navegador.newPage();
  const errosPagina: string[] = [];
  pagina.on('pageerror', (e: Error) => errosPagina.push(e.message));
  await pagina.goto(`${origem}/pagina.html`, { waitUntil: 'load', timeout: 60_000 });
  try {
    await pagina.waitForFunction('window.rastreadorPronto === true', { timeout: 30_000 });
  } catch (erro) {
    throw new ErroSeuEditor('falha-rastreamento', 'A página de rastreamento não carregou no Chrome do motor.', {
      detalhes: { errosPagina },
      cause: erro,
    });
  }
  return pagina;
}

/** Rastreia rosto e máscara de um vídeo (normalmente o clipe normalizado). */
export async function rastrearVideo(video: string, opcoes: OpcoesRastrear): Promise<ResultadoRastrear> {
  const inicioTotal = performance.now();
  const delegate: Delegate = opcoes.delegate ?? 'CPU';
  const progresso = opcoes.aoProgresso ?? (() => {});
  const mp = resolverMediapipe();
  const probe = await sondar(video);
  const fps = probe.video.fps;
  const { largura, altura } = probe.video;

  const pastaQuadros = join(opcoes.pastaTrabalho, 'quadros');
  let inicio = performance.now();
  progresso('decodificando os quadros');
  const quadros = await extrairQuadros(video, pastaQuadros, largura, altura);
  const extracaoS = segundos(inicio);

  // Máscara: ffmpeg recebendo a confiança por stdin, em streaming.
  const fluxo = new PassThrough({ highWaterMark: LARGURA_MASCARA_PAGINA * ALTURA_MASCARA_PAGINA * 30 });
  const pixels = LARGURA_MASCARA_PAGINA * ALTURA_MASCARA_PAGINA;
  let bytesMascara = 0;
  let estadoRle: { quadro: Uint8Array; pos: number } = { quadro: new Uint8Array(pixels), pos: 0 };
  const receber = async (rle: Buffer) => {
    const r = decodificarRle(rle, pixels, estadoRle);
    estadoRle = r.estado;
    for (const q of r.quadros) {
      bytesMascara += q.length;
      if (!fluxo.write(q)) await once(fluxo, 'drain');
    }
  };
  const servidor = await abrirServidor(
    { pagina: PASTA_PAGINA, mp: mp.tasksVision, modelos: mp.modelos, quadros: pastaQuadros },
    receber,
  );
  let navegador: NavegadorChrome | null = null;
  let codificacao: Promise<Awaited<ReturnType<typeof executarBinario>>> | null = null;
  const pessoas: (CaixaPessoa | null)[] = [];
  const brutas: MedidaBruta[] = [];
  let inicioS = 0;
  let mascaraS = 0;
  let rostoS = 0;
  try {
    inicio = performance.now();
    navegador = await abrirChrome({ args: ARGS_CHROME });
    const pagina = await abrirPagina(navegador, servidor.origem);
    await pagina.evaluate('window.rastreador.iniciar(' + JSON.stringify({ delegate }) + ')');
    inicioS = segundos(inicio);

    if (opcoes.destinoMascara) {
      inicio = performance.now();
      mkdirSync(dirname(opcoes.destinoMascara), { recursive: true });
      codificacao = executarBinario('ffmpeg', argsMascara(opcoes.destinoMascara, fps, largura, altura), {
        entrada: fluxo,
        timeoutMs: 60 * 60_000,
      });
      for (let i = 0; i < quadros; i += QUADROS_POR_LOTE_MASCARA) {
        const fim = Math.min(quadros, i + QUADROS_POR_LOTE_MASCARA);
        const lote = await pagina.evaluate<{ quadro: number; pessoa: CaixaPessoa | null }[]>(
          `window.rastreador.mascara(${i}, ${fim}, ${fps}, ${fim === quadros})`,
        );
        for (const p of lote) pessoas[p.quadro] = p.pessoa;
        progresso(`máscara ${fim}/${quadros} quadros`);
      }
      fluxo.end();
      const r = await codificacao;
      codificacao = null;
      if (r.codigo !== 0) {
        throw new ErroSeuEditor('falha-codificar-mascara', 'O ffmpeg não conseguiu gravar a máscara.', {
          detalhes: { stderr: r.stderr.slice(-2000) },
        });
      }
      const esperado = quadros * LARGURA_MASCARA_PAGINA * ALTURA_MASCARA_PAGINA;
      if (bytesMascara !== esperado || estadoRle.pos !== 0 || pessoas.length !== quadros) {
        throw new ErroSeuEditor('falha-rastreamento', `A máscara saiu com ${bytesMascara} bytes; esperado ${esperado}.`);
      }
      mascaraS = segundos(inicio);
    }

    inicio = performance.now();
    const amostrados = quadrosAmostrados(quadros, fps);
    for (let i = 0; i < amostrados.length; i += QUADROS_POR_LOTE_ROSTO) {
      const lote = amostrados.slice(i, i + QUADROS_POR_LOTE_ROSTO);
      const r = await pagina.evaluate<MedidaBruta[]>(`window.rastreador.rosto(${JSON.stringify(lote)}, ${fps})`);
      brutas.push(...r);
      progresso(`rosto ${Math.min(amostrados.length, i + QUADROS_POR_LOTE_ROSTO)}/${amostrados.length} amostras`);
    }
    rostoS = segundos(inicio);
  } catch (erro) {
    if (erro instanceof ErroSeuEditor) throw erro;
    throw new ErroSeuEditor(
      'falha-rastreamento',
      `O rastreamento falhou no Chrome do motor: ${erro instanceof Error ? erro.message : String(erro)}`,
      { dica: 'Confira o motor com `seueditor motor verificar` e tente de novo.', cause: erro },
    );
  } finally {
    if (!fluxo.writableEnded) fluxo.end();
    await navegador?.close().catch(() => {});
    await servidor.fechar();
    if (codificacao) await codificacao.catch(() => {});
    rmSync(pastaQuadros, { recursive: true, force: true });
  }

  const pessoasMapa = new Map<number, Caixa | null>();
  pessoas.forEach((p, q) => {
    if (p) {
      const { area: _area, ...caixa } = p;
      pessoasMapa.set(q, caixa);
    } else pessoasMapa.set(q, null);
  });
  const amostras = montarAmostras(brutas, { fps, pessoas: opcoes.destinoMascara ? pessoasMapa : undefined });
  const rosto: ArquivoRosto = {
    versao: VERSAO_ROSTO,
    clipe: opcoes.clipe ?? null,
    quadro: { largura, altura },
    duracao_s: Math.round((quadros / fps) * 1000) / 1000,
    fps,
    quadros,
    amostragem_hz: fps / Math.max(1, Math.round(fps / AMOSTRAGEM_HZ)),
    modelo: {
      rosto: MODELOS_MEDIAPIPE.rosto.arquivo.replace(/\.\w+$/, ''),
      mascara: MODELOS_MEDIAPIPE.mascara.arquivo.replace(/\.\w+$/, ''),
      detector: MODELOS_MEDIAPIPE.detector.arquivo.replace(/\.\w+$/, ''),
      tasksVision: versaoMediapipe() ?? VERSOES_ESPERADAS.mediapipe,
      delegate,
    },
    suavizacao: {
      metodo: 'one-euro-bidirecional',
      parametros: { ...PARAMETROS_ONE_EURO, escalaAngulos: 100 },
      maxLacuna_s: MAX_LACUNA_S,
    },
    zonas: { margens: MARGENS_ZONAS },
    mascara: opcoes.destinoMascara
      ? { arquivo: opcoes.destinoMascara.split(sep).pop()!, fps, largura, altura }
      : null,
    resumo: resumir(amostras),
    amostras,
    geradoEm: new Date().toISOString(),
  };
  return {
    rosto,
    brutas,
    pessoas,
    quadros,
    fps,
    tempos: { extracaoS, inicioS, mascaraS, rostoS, totalS: segundos(inicioTotal) },
  };
}

// ------------------------------------------------------------ render de debug

/** Caixas desenhadas no MP4 de debug, com a cor e a espessura (`fill` = preenchida). */
const CAMADAS_DEBUG = [
  { id: 'pc', cor: 'magenta', espessura: 2 },
  { id: 'zr', cor: 'yellow', espessura: 3 },
  { id: 'cx', cor: 'lime', espessura: 3 },
  { id: 'zo', cor: 'cyan', espessura: 2 },
  { id: 'zb', cor: 'dodgerblue', espessura: 2 },
  { id: 'oe', cor: 'red', espessura: 'fill' },
  { id: 'od', cor: 'red', espessura: 'fill' },
  { id: 'oc', cor: 'white', espessura: 'fill' },
  { id: 'ok', cor: 'lime', espessura: 'fill' },
  { id: 'ip', cor: 'orange', espessura: 'fill' },
  { id: 'sr', cor: 'red', espessura: 'fill' },
] as const;

/**
 * Comandos `sendcmd` que posicionam as caixas quadro a quadro (rosto
 * consultado com `amostraEm`, como os consumidores fazem). Caixa sem dado vai
 * para fora do quadro.
 */
export function comandosDebug(rosto: ArquivoRosto, largura: number, altura: number): string {
  const linhas: string[] = [];
  const fora = { x: -100, y: -100, w: 1, h: 1 };
  const px = (c: Caixa | null) =>
    c ? { x: Math.round(c.x * largura), y: Math.round(c.y * altura), w: Math.max(1, Math.round(c.w * largura)), h: Math.max(1, Math.round(c.h * altura)) } : fora;
  const ponto = (p: { x: number; y: number } | null | undefined, lado: number) =>
    p ? { x: Math.round(p.x * largura - lado / 2), y: Math.round(p.y * altura - lado / 2), w: lado, h: lado } : fora;
  for (let q = 0; q < rosto.quadros; q += 1) {
    const t = q / rosto.fps;
    const a = amostraEm(rosto, t);
    const com = a?.detectado ? a : null;
    const caixas: Record<string, { x: number; y: number; w: number; h: number }> = {
      pc: px(a?.pessoa?.caixa ?? null),
      zr: px(com?.zonas?.rosto ?? null),
      cx: px(com?.caixa ?? null),
      zo: px(com?.zonas?.olhos ?? null),
      zb: px(com?.zonas?.boca ?? null),
      oe: ponto(com?.olhos?.esquerdo, 8),
      od: ponto(com?.olhos?.direito, 8),
      oc: ponto(com?.olhos?.centro, 6),
      ok: com && !com.interpolado ? { x: 8, y: 8, w: 28, h: 28 } : fora,
      ip: com && com.interpolado ? { x: 8, y: 8, w: 28, h: 28 } : fora,
      sr: com ? fora : { x: 8, y: 8, w: 28, h: 28 },
    };
    const cmds = Object.entries(caixas).flatMap(([id, c]) => [
      `drawbox@${id} x ${c.x}`,
      `drawbox@${id} y ${c.y}`,
      `drawbox@${id} w ${c.w}`,
      `drawbox@${id} h ${c.h}`,
    ]);
    linhas.push(`${t.toFixed(4)} ${cmds.join(', ')};`);
  }
  return linhas.join('\n') + '\n';
}

export type OpcoesDebug = {
  video: string;
  rosto: ArquivoRosto;
  mascara: string | null;
  pasta: string;
  nome: string;
};

export type ResultadoDebug = { rosto: string; mascara: string | null; folhas: string[] };

async function ffmpeg(args: string[], oque: string): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-y', ...args], {
    timeoutMs: 30 * 60_000,
  });
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('falha-debug', `O ffmpeg falhou ao gerar ${oque}.`, { detalhes: { stderr: r.stderr.slice(-2000) } });
  }
}

async function folha(video: string, quadros: number, destino: string, largura: number, altura: number): Promise<void> {
  const passo = Math.max(1, Math.floor(quadros / 12));
  await ffmpeg(
    ['-i', video, '-vf', `select='not(mod(n\\,${passo}))',scale=${largura}:${altura},tile=4x3`, '-frames:v', '1', '-update', '1', destino],
    `a folha de quadros ${destino}`,
  );
}

/**
 * MP4 de debug com as caixas do rosto, olhos, boca, zonas e pessoa sobre o
 * vídeo (540×960), MP4 da máscara (pessoa recortada sobre verde-limão, ao lado
 * da matte) e folhas de quadros 4×3 de cada um.
 */
export async function renderDebug(o: OpcoesDebug): Promise<ResultadoDebug> {
  mkdirSync(o.pasta, { recursive: true });
  const L = 540;
  const A = Math.round((L * o.rosto.quadro.altura) / o.rosto.quadro.largura / 2) * 2;
  const cmd = join(o.pasta, `${o.nome}.rosto.cmd`);
  writeFileSync(cmd, comandosDebug(o.rosto, L, A));
  const caixas = CAMADAS_DEBUG.map((c) => `drawbox@${c.id}=x=-100:y=-100:w=1:h=1:color=${c.cor}:t=${c.espessura}`).join(',');
  const saidaRosto = join(o.pasta, `${o.nome}.rosto-debug.mp4`);
  const cmdEscapado = cmd.replace(/\\/g, '\\\\').replace(/'/g, "\\'").replace(/:/g, '\\:');
  await ffmpeg(
    [
      '-i', o.video,
      '-vf', `scale=${L}:${A},sendcmd=f='${cmdEscapado}',${caixas}`,
      '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', '-an',
      saidaRosto,
    ],
    'o vídeo de debug do rosto',
  );
  rmSync(cmd, { force: true });
  const folhas = [join(o.pasta, `${o.nome}.rosto-folha.png`)];
  await folha(saidaRosto, o.rosto.quadros, folhas[0]!, 270, Math.round((270 * A) / L));

  let saidaMascara: string | null = null;
  if (o.mascara) {
    saidaMascara = join(o.pasta, `${o.nome}.mascara-debug.mp4`);
    await ffmpeg(
      [
        '-i', o.video, '-i', o.mascara,
        '-filter_complex',
        `[0:v]scale=${L}:${A},format=yuv420p[v];` +
          `[1:v]scale=${L}:${A}:in_range=full:out_range=full,format=gray,split[m1][m2];` +
          `[v][m1]alphamerge[recorte];` +
          `color=c=0x39FF14:s=${L}x${A}:r=${o.rosto.fps}[fundo];` +
          `[fundo][recorte]overlay=shortest=1:format=auto[sobre];` +
          `[m2]format=yuv420p[matte];[sobre][matte]hstack=inputs=2,format=yuv420p[saida]`,
        '-map', '[saida]',
        '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-an',
        saidaMascara,
      ],
      'o vídeo de debug da máscara',
    );
    const f = join(o.pasta, `${o.nome}.mascara-folha.png`);
    await folha(saidaMascara, o.rosto.quadros, f, 540, Math.round((270 * A) / L));
    folhas.push(f);
  }
  return { rosto: saidaRosto, mascara: saidaMascara, folhas };
}

/** Tamanho de um arquivo em bytes, ou 0. */
export function tamanho(arquivo: string): number {
  try {
    return statSync(arquivo).size;
  } catch {
    return 0;
  }
}
