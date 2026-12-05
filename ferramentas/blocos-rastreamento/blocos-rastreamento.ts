// Blocos que usam o rastreamento (T15): monta, renderiza e mede os blocos 11 a 13
// (texto atrás da pessoa, callout ancorado ao rosto, spotlight que segue o rosto)
// nos 3 vídeos do corpus e em dois casos de fallback.
//
// Para cada vídeo, uma composição do HyperFrames com um trecho contínuo do clipe
// normalizado, o rosto da edição (o rosto.json do clipe levado ao tempo da
// composição) e o recorte da pessoa (assets/pessoa.webm: o vídeo com a máscara
// como alfa, VP9 yuva420p), montado logo acima do texto atrás da pessoa. Depois
// do render (--crf 18):
//   1. folhas de quadros de cada bloco;
//   2. máscara: recortes ampliados (4×, sem interpolação) da borda, do cabelo e
//      do ombro no texto atrás da pessoa, e a largura da rampa de alfa da borda;
//   3. tremor: a série por quadro da posição do callout e do centro do spotlight
//      (a mesma conta do bloco, no Chrome do motor), contra o rosto bruto, com a
//      aceleração (2ª diferença, px/quadro²) e o desvio da média móvel de 0,5 s;
//   4. fallback: avisos registrados (SeuEditor.qa.avisos() e o console do render)
//      e o veredito de avaliarTrecho() no Node, que tem de bater com o do bloco;
//   5. safe zone: a caixa do callout em todos os quadros.
//
// Uso (na raiz, com o motor de desenvolvimento):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/blocos-rastreamento/blocos-rastreamento.ts [--rascunho] [--reaproveitar] [--casos clipe-01,...]
//
// Saídas em testes/saidas/t15/: <caso>/comp (composição), <caso>.mp4, folhas/,
// mascara/, tremor/, fallback/, medidas.json e t15.html.

import { existsSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { lerCatalogoMotion, type BlocoMotion } from '../../pacote/scripts/catalogo.ts';
import { abrirChrome, executarBinario, executarHyperframes, type PaginaChrome } from '../../pacote/scripts/motor.ts';
import { amostraEm, avaliarTrecho, lerRosto, type AmostraRosto, type ArquivoRosto } from '../../pacote/scripts/rastreamento.ts';
import { gerarPessoa, gravarAssets, htmlDoBloco, MARCAS, RAIZ, valoresExemplo } from '../vitrine/montagem.ts';
import { PAGINA_MEDIDA } from './pagina.ts';

const FPS = 30;
const Q = 1 / FPS;
const ADIANTO = 0.0005;
const PROJETO = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06');
const IDS_T15 = ['texto-atras-pessoa', 'callout-rosto', 'spotlight-rosto'] as const;

const arred = (t: number) => Math.round(t * FPS) / FPS;
const fmt = (t: number, casas = 2) => t.toFixed(casas).replace('.', ',');
const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const json = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');

/** Uma cena: um bloco no intervalo [inicio, inicio + duracao) da composição. */
type Cena = { bloco: (typeof IDS_T15)[number]; inicio: number; duracao: number; extra?: Record<string, unknown> };
/** Um caso: um trecho de um clipe com as cenas; `degradar` força a confiança baixa (prova do fallback). */
type Caso = {
  id: string;
  nome: string;
  clipe: string;
  midia: number;
  duracao: number;
  cenas: Cena[];
  degradar?: { de: number; ate: number; confianca: number };
  nota: string;
};

/** As três cenas em sequência (3 s cada, 0,4 s de vídeo entre elas). */
function sequencia(textoAtras: string, callout: string): Cena[] {
  return [
    { bloco: 'texto-atras-pessoa', inicio: 0.4, duracao: 3.0, extra: { texto: textoAtras } },
    { bloco: 'callout-rosto', inicio: 3.8, duracao: 3.0, extra: { texto: callout } },
    { bloco: 'spotlight-rosto', inicio: 7.2, duracao: 3.0 },
  ];
}

const CASOS: Caso[] = [
  { id: 'clipe-01', nome: 'iPhone 1 (IMG_8415)', clipe: 'clipe-01', midia: 4.0, duracao: 10.6, cenas: sequencia('DINHEIRO', 'EU, 3 ANOS ATRÁS'), nota: 'Pessoa baixa no quadro, cabeça mexendo bastante.' },
  { id: 'clipe-02', nome: 'iPhone 2 (IMG_8416)', clipe: 'clipe-02', midia: 5.0, duracao: 10.6, cenas: sequencia('SEM DESCULPA', 'O CLIENTE'), nota: 'Pessoa alta no quadro, pouco espaço acima da cabeça.' },
  { id: 'clipe-03', nome: 'WhatsApp (576×1024 ampliado)', clipe: 'clipe-03', midia: 3.0, duracao: 10.6, cenas: sequencia('DINHEIRO', 'EU, 3 ANOS ATRÁS'), nota: 'Baixa resolução: o vídeo foi ampliado de 576×1024.' },
  {
    id: 'fallback-mao',
    nome: 'Fallback natural: mão na frente do rosto (iPhone 1, 0,5–2,5 s)',
    clipe: 'clipe-01',
    midia: 0.0,
    duracao: 3.0,
    cenas: [
      { bloco: 'spotlight-rosto', inicio: 0.5, duracao: 2.0 },
      { bloco: 'texto-atras-pessoa', inicio: 0.5, duracao: 2.0, extra: { texto: 'DINHEIRO' } },
      { bloco: 'callout-rosto', inicio: 0.5, duracao: 2.0, extra: { texto: 'EU, 3 ANOS ATRÁS' } },
    ],
    nota: 'Os três blocos ao mesmo tempo, no trecho em que a mão cobre o rosto (confiança 0,505, saltos de até 275 px).',
  },
  {
    id: 'fallback-forcado',
    nome: 'Fallback forçado: confiança 0,3 no WhatsApp',
    clipe: 'clipe-03',
    midia: 3.0,
    duracao: 10.6,
    cenas: sequencia('DINHEIRO', 'EU, 3 ANOS ATRÁS'),
    degradar: { de: 0, ate: 99, confianca: 0.3 },
    nota: 'O mesmo trecho do caso WhatsApp, com a confiança de todas as amostras trocada por 0,3.',
  },
];

// ------------------------------------------------------------ rosto da composição

/** Rosto da composição (contrato 2.5): amostras de 0,1 s do clipe, levadas ao tempo da composição. */
function rostoDoCaso(caso: Caso, rostoClipe: ArquivoRosto, comMascara: boolean): ArquivoRosto {
  const amostras: AmostraRosto[] = [];
  for (let k = 0; k * 0.1 <= caso.duracao + 1e-9; k++) {
    const t = Number((k * 0.1).toFixed(3));
    const a = amostraEm(rostoClipe, caso.midia + t);
    if (!a) continue;
    let x: AmostraRosto = { ...a, t };
    const d = caso.degradar;
    if (d && t >= d.de && t <= d.ate && x.detectado) x = { ...x, confianca: d.confianca };
    amostras.push(x);
  }
  return {
    ...rostoClipe,
    clipe: null,
    duracao_s: caso.duracao,
    quadros: Math.round(caso.duracao * FPS),
    mascara: comMascara ? { arquivo: 'pessoa.webm', fps: FPS, largura: 1080, altura: 1920 } : null,
    origem: [{ clipe: caso.clipe, inicio_s: 0, fim_s: caso.duracao, deslocamento_s: caso.midia }],
    amostras,
  } as unknown as ArquivoRosto;
}

type Instancia = { id: string; cena: Cena; bloco: BlocoMotion; valores: Record<string, unknown> };

function instancias(caso: Caso): Instancia[] {
  const porId = new Map(lerCatalogoMotion().blocos.map((b) => [b.id, b]));
  return caso.cenas.map((cena, i) => {
    const bloco = porId.get(cena.bloco)!;
    const inicio = arred(cena.inicio);
    const duracao = arred(cena.duracao);
    const id = `t${i + 1}-${bloco.id}`;
    const valores = valoresExemplo(bloco, { duracao_s: duracao, inicio_s: inicio, zona: bloco.zona_padrao, ...cena.extra });
    return { id, cena: { ...cena, inicio, duracao }, bloco, valores };
  });
}

// ------------------------------------------------------------ composição

function montar(caso: Caso, pasta: string, rosto: ArquivoRosto, insts: Instancia[]): void {
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(join(pasta, 'assets'), { recursive: true });
  gravarAssets(MARCAS[0]!, join(pasta, 'assets'));
  symlinkSync(join(PROJETO, 'normalizados', `${caso.clipe}.mp4`), join(pasta, 'assets', 'base.mp4'));
  const hosts: string[] = [];
  insts.forEach((inst, i) => {
    const dir = join(pasta, 'blocos', inst.id);
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'bloco.html'), htmlDoBloco(inst.bloco, inst.id));
    const ini = (inst.cena.inicio - ADIANTO).toFixed(4);
    const dur = (inst.cena.duracao + ADIANTO).toFixed(4);
    // z-index: spotlight (20) < texto atrás (30) < recorte da pessoa (31) < callout (35).
    const z = ({ 'spotlight-rosto': 20, 'texto-atras-pessoa': 30, 'callout-rosto': 35 } as Record<string, number>)[inst.bloco.id] ?? 30;
    hosts.push(
      `      <div id="${inst.id}" data-composition-id="${inst.id}" data-composition-src="blocos/${inst.id}/bloco.html" class="clip" style="z-index: ${z}"` +
        ` data-start="${ini}" data-duration="${dur}" data-track-index="${2 + i}" data-width="1080" data-height="1920"\n` +
        `           data-variable-values='${attr(JSON.stringify(inst.valores))}'></div>`,
    );
    if (inst.bloco.usa_rastreamento === 'mascara') {
      // Recorte da pessoa logo acima do bloco, no mesmo intervalo (contrato 2.6 e 2.13).
      hosts.push(
        `      <video id="${inst.id}-pessoa" class="clip pessoa" data-seueditor-pessoa="${inst.id}" data-seueditor-camera src="assets/pessoa.webm" muted playsinline` +
          ` style="z-index: ${z + 1}" data-start="${ini}" data-duration="${dur}" data-media-start="${ini}" data-track-index="${12 + i}"></video>`,
      );
    }
  });
  const indice = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="assets/estilo.css" />
    <script src="assets/gsap.min.js"></script>
    <script src="assets/seueditor-bloco.js"></script>
    <script type="application/json" id="seueditor-rosto">${json(rosto)}</script>
    <style>
      html, body { margin: 0; background: #000; }
      #main { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #000; }
      .base, .pessoa { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; object-fit: cover; }
      .base { z-index: 1; }
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${caso.duracao.toFixed(4)}" data-width="1080" data-height="1920" data-fps="30">
      <video id="base" class="clip base" data-seueditor-camera src="assets/base.mp4" data-start="0" data-duration="${caso.duracao.toFixed(4)}" data-media-start="${caso.midia}" data-track-index="0" muted playsinline></video>
${hosts.join('\n')}
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines['main'] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
  writeFileSync(join(pasta, 'index.html'), indice);
}

// ------------------------------------------------------------ ffmpeg

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou (${args.join(' ')}):\n${r.stderr}`);
}

async function folha(video: string, quadros: number[], destino: string, largura = 240): Promise<void> {
  const sel = quadros.map((q) => `eq(n\\,${q})`).join('+');
  await ffmpeg(['-i', video, '-vf', `select='${sel}',scale=${largura}:-2,tile=${quadros.length}x1:padding=6:color=0x202020`, '-fps_mode', 'passthrough', '-frames:v', '1', destino]);
}

/** Um quadro (pelo número) em cinza cru 1080×1920 (para a máscara: faixa cheia). */
async function quadroCinza(video: string, quadro: number, destino: string, mascara: boolean): Promise<Buffer> {
  const vf = `select='eq(n\\,${quadro})',${mascara ? 'scale=in_range=full:out_range=full,' : ''}format=gray`;
  await ffmpeg(['-i', video, '-vf', vf, '-fps_mode', 'passthrough', '-frames:v', '1', '-f', 'rawvideo', destino]);
  const b = readFileSync(destino);
  rmSync(destino);
  return b;
}

/** Alfa de um quadro do recorte da pessoa (WebM VP9 com alfa: precisa do decodificador libvpx). */
async function alfaDoRecorte(webm: string, quadro: number, destino: string): Promise<Buffer> {
  await ffmpeg(['-c:v', 'libvpx-vp9', '-i', webm, '-vf', `select='eq(n\\,${quadro})',alphaextract,format=gray`, '-fps_mode', 'passthrough', '-frames:v', '1', '-f', 'rawvideo', destino]);
  const b = readFileSync(destino);
  rmSync(destino);
  return b;
}

/** Recorte ampliado 4× sem interpolação: quadro do render | alfa do recorte da pessoa (o que foi usado no render). */
async function recorteAmpliado(render: string, webm: string, qRender: number, qWebm: number, x: number, y: number, destino: string, lado = 120): Promise<void> {
  const cx = Math.max(0, Math.min(1080 - lado, Math.round(x - lado / 2)));
  const cy = Math.max(0, Math.min(1920 - lado, Math.round(y - lado / 2)));
  await ffmpeg([
    '-i', render, '-c:v', 'libvpx-vp9', '-i', webm,
    '-filter_complex',
    `[0:v]select='eq(n\\,${qRender})',crop=${lado}:${lado}:${cx}:${cy},scale=${lado * 4}:${lado * 4}:flags=neighbor[a];` +
      `[1:v]select='eq(n\\,${qWebm})',alphaextract,format=gray,crop=${lado}:${lado}:${cx}:${cy},scale=${lado * 4}:${lado * 4}:flags=neighbor,format=rgb24[b];` +
      `[a][b]hstack=inputs=2,pad=iw+12:ih+12:6:6:color=0x202020`,
    '-fps_mode', 'passthrough', '-frames:v', '1', destino,
  ]);
}

// ------------------------------------------------------------ medidas

type Ponto = { x: number; y: number };

/** Aceleração (2ª diferença, px/quadro²) e desvio da média móvel de 0,5 s (px): RMS e máximo. */
function tremor(serie: Ponto[]): { aceleracaoRms: number; aceleracaoMax: number; desvioRms: number; desvioMax: number } {
  const ac: number[] = [];
  for (let i = 1; i < serie.length - 1; i++) {
    ac.push(Math.hypot(serie[i + 1]!.x - 2 * serie[i]!.x + serie[i - 1]!.x, serie[i + 1]!.y - 2 * serie[i]!.y + serie[i - 1]!.y));
  }
  const des: number[] = [];
  const r = 7; // 15 quadros = 0,5 s
  for (let i = r; i < serie.length - r; i++) {
    let sx = 0;
    let sy = 0;
    for (let k = -r; k <= r; k++) {
      sx += serie[i + k]!.x;
      sy += serie[i + k]!.y;
    }
    des.push(Math.hypot(serie[i]!.x - sx / (2 * r + 1), serie[i]!.y - sy / (2 * r + 1)));
  }
  const rms = (v: number[]) => (v.length ? Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length) : 0);
  const max = (v: number[]) => (v.length ? Math.max(...v) : 0);
  const c = (n: number) => Number(n.toFixed(2));
  return { aceleracaoRms: c(rms(ac)), aceleracaoMax: c(max(ac)), desvioRms: c(rms(des)), desvioMax: c(max(des)) };
}

/**
 * Rampa de alfa da máscara nas bordas, numa janela: em cada linha e coluna, cada travessia
 * de fundo (alfa ≤ 5%) para pessoa (≥ 95%) e quantos pixels intermediários ela tem.
 * Degrau seco = travessia sem nenhum pixel intermediário (o que serrilharia).
 */
function rampaDaBorda(mascara: Buffer, x0: number, y0: number, w: number, h: number): { travessias: number; larguraMedia: number; degrausSecos: number } {
  let travessias = 0;
  let intermed = 0;
  let secos = 0;
  const xa = Math.max(0, x0);
  const xb = Math.min(1080, x0 + w);
  const ya = Math.max(0, y0);
  const yb = Math.min(1920, y0 + h);
  const varrer = (valores: number[]) => {
    let dentro = 0;
    let ultimo = -1;
    for (const a of valores) {
      const lado = a <= 13 ? 0 : a >= 242 ? 1 : -1;
      if (lado === -1) {
        dentro++;
        continue;
      }
      if (ultimo !== -1 && lado !== ultimo) {
        travessias++;
        intermed += dentro;
        if (dentro === 0) secos++;
      }
      ultimo = lado;
      dentro = 0;
    }
  };
  for (let y = ya; y < yb; y++) varrer(Array.from({ length: xb - xa }, (_, k) => mascara[y * 1080 + xa + k]!));
  for (let x = xa; x < xb; x++) varrer(Array.from({ length: yb - ya }, (_, k) => mascara[(ya + k) * 1080 + x]!));
  return { travessias, larguraMedia: travessias ? Number((intermed / travessias).toFixed(2)) : 0, degrausSecos: secos };
}

// ------------------------------------------------------------ gráfico do tremor

function graficoTremor(titulo: string, series: { nome: string; cor: string; pontos: Ponto[]; largura: number }[], inicioS: number): string {
  const W = 1200;
  const Hc = 300;
  const n = Math.max(...series.map((s) => s.pontos.length));
  const desenho = (eixo: 'x' | 'y', y0: number) => {
    const vals = series.flatMap((s) => s.pontos.map((p) => p[eixo]));
    const lo = Math.min(...vals) - 10;
    const hi = Math.max(...vals) + 10;
    const px = (i: number) => 70 + (i / Math.max(1, n - 1)) * (W - 100);
    const py = (v: number) => y0 + Hc - ((v - lo) / (hi - lo)) * Hc;
    const linhas = series
      .map((s) => `<polyline fill="none" stroke="${s.cor}" stroke-width="${s.largura}" points="${s.pontos.map((p, i) => `${px(i).toFixed(1)},${py(p[eixo]).toFixed(1)}`).join(' ')}"/>`)
      .join('');
    const marcas = [0, 0.5, 1].map((f) => {
      const v = lo + f * (hi - lo);
      return `<text x="64" y="${(py(v) + 5).toFixed(0)}" text-anchor="end" font-size="16" fill="#aaa">${v.toFixed(0)}</text>`;
    });
    const tempos = [0, 0.25, 0.5, 0.75, 1].map((f) => `<text x="${px(f * (n - 1)).toFixed(0)}" y="${y0 + Hc + 22}" text-anchor="middle" font-size="16" fill="#aaa">${fmt(inicioS + (f * (n - 1)) / FPS)} s</text>`);
    return `<rect x="70" y="${y0}" width="${W - 100}" height="${Hc}" fill="#181818"/>${linhas}${marcas.join('')}${tempos.join('')}<text x="80" y="${y0 + 22}" font-size="18" fill="#ddd">${eixo} (px)</text>`;
  };
  const legenda = series.map((s, i) => `<rect x="${80 + i * 520}" y="46" width="26" height="6" fill="${s.cor}"/><text x="${114 + i * 520}" y="54" font-size="18" fill="#ddd">${html(s.nome)}</text>`).join('');
  return `<!doctype html><html><body style="margin:0;background:#111;font-family:sans-serif"><svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${2 * Hc + 140}">
<text x="20" y="30" font-size="22" fill="#fff">${html(titulo)}</text>${legenda}${desenho('x', 70)}${desenho('y', 110 + Hc)}</svg></body></html>`;
}

async function fotografar(pagina: PaginaChrome, htmlPagina: string, pasta: string, destino: string): Promise<void> {
  const arq = join(pasta, '.grafico.html');
  writeFileSync(arq, htmlPagina);
  await pagina.goto(pathToFileURL(arq).href, { waitUntil: 'load' });
  const p = pagina as unknown as { setViewport(v: { width: number; height: number }): Promise<void>; screenshot(o: { path: string; fullPage: boolean }): Promise<unknown> };
  await p.setViewport({ width: 1200, height: 740 });
  await p.screenshot({ path: destino, fullPage: true });
  rmSync(arq);
}

// ------------------------------------------------------------ principal

type MedidaInstancia = {
  caso: string;
  instancia: string;
  bloco: string;
  inicio: number;
  duracao: number;
  avaliacaoNode: ReturnType<typeof avaliarTrecho>;
  avisoBloco: unknown;
  concorda: boolean;
  lado?: string;
  titulo?: unknown;
  safeZone?: { quadros: number; fora: number; sobreRosto: number };
  tremor?: Record<string, ReturnType<typeof tremor>>;
  mascara?: unknown;
};

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 't15') },
      rascunho: { type: 'boolean', default: false },
      reaproveitar: { type: 'boolean', default: false },
      casos: { type: 'string', default: CASOS.map((c) => c.id).join(',') },
    },
  });
  const saida = values.saida!;
  const casos = CASOS.filter((c) => values.casos!.split(',').includes(c.id));
  for (const d of ['folhas', 'mascara', 'tremor', 'fallback', 'medicao']) mkdirSync(join(saida, d), { recursive: true });

  // Página de medida (mesmo código dos blocos, no Chrome do motor).
  const pastaMedida = join(saida, 'medicao');
  gravarAssets(MARCAS[0]!, join(pastaMedida, 'assets'));
  writeFileSync(join(pastaMedida, 'pagina.html'), PAGINA_MEDIDA);
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  const medidas: MedidaInstancia[] = [];
  const logsAviso: Record<string, string[]> = {};
  try {
    const pagina = await nav.newPage();
    const grafico = await nav.newPage();
    for (const caso of casos) {
      const rostoClipe = lerRosto(join(PROJETO, 'rastreamento', `${caso.clipe}.rosto.json`));
      const rosto = rostoDoCaso(caso, rostoClipe, true);
      const insts = instancias(caso);
      const pasta = join(saida, caso.id);
      const comp = join(pasta, 'comp');
      const video = join(saida, `${caso.id}.mp4`);
      const mascaraClipe = join(PROJETO, 'rastreamento', `${caso.clipe}.mascara.mp4`);

      // Recorte da pessoa e composição.
      if (!(values.reaproveitar && existsSync(video))) {
        montar(caso, comp, rosto, insts);
        const t0 = Date.now();
        await gerarPessoa(join(PROJETO, 'normalizados', `${caso.clipe}.mp4`), mascaraClipe, caso.midia, caso.duracao, join(comp, 'assets', 'pessoa.webm'));
        console.log(`${caso.id}: pessoa.webm em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
        const t1 = Date.now();
        const r = await executarHyperframes(['render', comp, '-o', video, ...(values.rascunho ? ['--quality', 'draft'] : ['--crf', '18'])], { cwd: pasta });
        writeFileSync(join(pasta, 'render.log'), r.stdout + '\n' + r.stderr);
        if (r.codigo !== 0) throw new Error(`Render ${caso.id} falhou: veja ${relative(RAIZ, join(pasta, 'render.log'))}`);
        console.log(`${caso.id}: render em ${((Date.now() - t1) / 1000).toFixed(1)} s → ${relative(RAIZ, video)}`);
      }
      const log = existsSync(join(pasta, 'render.log')) ? readFileSync(join(pasta, 'render.log'), 'utf8') : '';
      logsAviso[caso.id] = log.split('\n').filter((l) => l.includes('[seueditor] aviso'));

      // Medida de cada instância na página (mesmos valores e rosto do render).
      await pagina.goto(pathToFileURL(join(pastaMedida, 'pagina.html')).href, { waitUntil: 'load' });
      for (const inst of insts) {
        const texto = htmlDoBloco(inst.bloco, '__BLOCO__');
        const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(texto)}, ${JSON.stringify(inst.id)}, ${json(inst.valores)}, ${json(rosto)}, { recorte: ${inst.bloco.usa_rastreamento === 'mascara'} })`);
        if (!ok) throw new Error(`${inst.id}: o bloco não registrou a timeline.`);
        await pagina.evaluate('document.fonts.ready.then(() => true)');
        const avisos = await pagina.evaluate<{ codigo: string }[]>('window.avisos()');
        const usa = inst.bloco.usa_rastreamento as 'rosto' | 'mascara';
        const aval = avaliarTrecho(rosto, inst.cena.inicio, inst.cena.inicio + inst.cena.duracao, usa);
        const aviso = avisos[0] ?? null;
        const m: MedidaInstancia = {
          caso: caso.id,
          instancia: inst.id,
          bloco: inst.bloco.id,
          inicio: inst.cena.inicio,
          duracao: inst.cena.duracao,
          avaliacaoNode: aval,
          avisoBloco: aviso,
          concorda: aval.ok ? !aviso : aviso?.codigo === aval.codigo,
        };
        const n = Math.round(inst.cena.duracao * FPS);
        const q0 = Math.round(inst.cena.inicio * FPS);
        const brutos: Ponto[] = [];
        for (let q = 0; q < n; q++) {
          const a = amostraEm(rosto, inst.cena.inicio + q / FPS);
          const c = a?.detectado ? a.caixa! : null;
          brutos.push(c ? { x: (c.x + c.w / 2) * 1080, y: (c.y + 0.42 * c.h) * 1920 } : brutos.at(-1) ?? { x: 540, y: 806 });
        }
        if (inst.bloco.id === 'callout-rosto' && !aviso) {
          const traj = await pagina.evaluate<{ lado: string; largura: number; altura: number; rotulo: Ponto[]; cabeca: { x: number; y: number; w: number; h: number }[] }>(`window.trajetoria(${JSON.stringify(inst.id)})`);
          const caixas = await pagina.evaluate<{ x: number; y: number; w: number; h: number }[][]>(`window.percorrer(${JSON.stringify(inst.id)}, ${n})`);
          let fora = 0;
          let sobre = 0;
          caixas.forEach((cx, q) => {
            for (const c of cx) {
              if (c.x < 64 - 1 || c.y < 240 - 1 || c.x + c.w > 930 + 1 || c.y + c.h > 1480 + 1) fora++;
              const a = amostraEm(rosto, inst.cena.inicio + q / FPS);
              const z = a?.detectado ? a.zonas?.rosto : null;
              if (z) {
                const w = Math.min(c.x + c.w, (z.x + z.w) * 1080) - Math.max(c.x, z.x * 1080);
                const h = Math.min(c.y + c.h, (z.y + z.h) * 1920) - Math.max(c.y, z.y * 1920);
                if (w > 0 && h > 0) sobre++;
              }
            }
          });
          m.safeZone = { quadros: caixas.length, fora, sobreRosto: sobre };
          m.lado = traj.lado;
          // A cabeça bruta, no mesmo ponto relativo que o rótulo segue (canto de cima da zona do rosto).
          const cabecaBruta = traj.cabeca.map((b) => ({ x: b.x + b.w / 2, y: b.y }));
          m.tremor = { rotulo: tremor(traj.rotulo), cabecaBruta: tremor(cabecaBruta) };
          await fotografar(
            grafico,
            graficoTremor(`${caso.nome} · callout (${traj.lado}): posição do rótulo × topo da cabeça bruto`, [
              { nome: 'topo da cabeça (rosto.json interpolado)', cor: '#777', pontos: cabecaBruta, largura: 2 },
              { nome: 'canto do rótulo (bloco, suavizado)', cor: '#FFE14D', pontos: traj.rotulo, largura: 3 },
            ], inst.cena.inicio),
            saida,
            join(saida, 'tremor', `${caso.id}-callout.png`),
          );
        }
        if (inst.bloco.id === 'spotlight-rosto') {
          const traj = await pagina.evaluate<{ centro: { x: number; y: number }[] }>(`window.trajetoria(${JSON.stringify(inst.id)})`);
          m.tremor = { centro: tremor(traj.centro), rostoBruto: tremor(brutos) };
          if (!aviso) {
            await fotografar(
              grafico,
              graficoTremor(`${caso.nome} · spotlight: centro da elipse × centro do rosto bruto`, [
                { nome: 'centro do rosto (rosto.json interpolado)', cor: '#777', pontos: brutos, largura: 2 },
                { nome: 'centro do spotlight (bloco, suavizado)', cor: '#FF3D7F', pontos: traj.centro, largura: 3 },
              ], inst.cena.inicio),
              saida,
              join(saida, 'tremor', `${caso.id}-spotlight.png`),
            );
          }
        }
        if (inst.bloco.id === 'texto-atras-pessoa') {
          const meio = inst.cena.duracao / 2;
          m.titulo = { ...(await pagina.evaluate(`window.caixaTitulo(${JSON.stringify(inst.id)}, ${meio})`) as object), recorteVisivel: await pagina.evaluate(`window.recorteVisivel(${JSON.stringify(inst.id)})`) };
        }
        medidas.push(m);
        console.log(`${caso.id} · ${inst.id}: Node ${aval.ok ? 'ok' : aval.codigo} · bloco ${aviso ? (aviso as { codigo: string }).codigo : 'ok'} · ${m.concorda ? 'concordam' : 'DISCORDAM'}${m.tremor ? ' · tremor ' + JSON.stringify(m.tremor) : ''}${m.safeZone ? ' · safe ' + JSON.stringify(m.safeZone) : ''}`);

        // Folha de quadros da instância.
        const marcos = [0, 0.1, 0.3, 0.5, 0.7, 0.9, 1].map((f) => q0 + Math.min(n - 1, Math.round(f * (n - 1))));
        await folha(video, [...new Set(marcos)], join(saida, 'folhas', `${caso.id}-${inst.bloco.id}.png`));

        // Máscara: recortes ampliados da borda, do cabelo e do ombro no texto atrás da pessoa.
        if (inst.bloco.id === 'texto-atras-pessoa' && !aviso) {
          const titulo = m.titulo as { x: number; y: number; w: number; h: number };
          const recortes: Record<string, unknown> = {};
          for (const [rotulo, f] of [['a', 0.3], ['b', 0.7]] as const) {
            const qComp = q0 + Math.round(f * n);
            const qClipe = Math.round(caso.midia * FPS) + qComp;
            const masc = await quadroCinza(mascaraClipe, qClipe, join(saida, '.m.gray'), true);
            const webm = join(comp, 'assets', 'pessoa.webm');
            const alfa = await alfaDoRecorte(webm, qComp, join(saida, '.a.gray'));
            const dentro = (x: number, y: number) => masc[Math.round(y) * 1080 + Math.round(x)]! >= 128;
            // Cabelo: o ponto mais alto da pessoa na faixa do título.
            let cabelo: Ponto | null = null;
            for (let y = 0; y < 1920 && !cabelo; y += 2) for (let x = Math.round(titulo.x); x < titulo.x + titulo.w && !cabelo; x += 2) if (dentro(x, y)) cabelo = { x, y };
            // Borda: a lateral esquerda da cabeça na altura da base do título.
            const yb = Math.min(1919, titulo.y + titulo.h * 0.85);
            let borda: Ponto | null = null;
            for (let x = Math.round(titulo.x); x < titulo.x + titulo.w && !borda; x++) if (dentro(x, yb)) borda = { x, y: yb };
            // Ombro: o primeiro ponto da pessoa, de cima para baixo, na coluna x = 200 (ou 880).
            let ombro: Ponto | null = null;
            for (const xs of [200, 880]) for (let y = 0; y < 1920 && !ombro; y++) if (dentro(xs, y)) ombro = { x: xs, y };
            const pontos = { cabelo, borda, ombro };
            for (const [nome, p] of Object.entries(pontos)) {
              if (!p) continue;
              await recorteAmpliado(video, webm, qComp, qComp, p.x, p.y, join(saida, 'mascara', `${caso.id}-${nome}-${rotulo}.png`));
              const x0 = Math.round(p.x) - 60;
              const y0 = Math.round(p.y) - 60;
              recortes[`${nome}-${rotulo}`] = { quadro: qComp, ponto: p, rampaMascara: rampaDaBorda(masc, x0, y0, 120, 120), rampaAlfaWebm: rampaDaBorda(alfa, x0, y0, 120, 120) };
            }
          }
          m.mascara = recortes;
        }
      }
    }
  } finally {
    await nav.close();
  }
  writeFileSync(join(saida, 'medidas.json'), JSON.stringify({ medidas, logsAviso }, null, 2) + '\n');
  writeFileSync(join(saida, 'fallback', 'avisos.json'), JSON.stringify(medidas.filter((m) => m.avisoBloco).map((m) => ({ caso: m.caso, instancia: m.instancia, aviso: m.avisoBloco, avaliarTrecho: m.avaliacaoNode })), null, 2) + '\n');
  writeFileSync(join(saida, 't15.html'), paginaIndice(casos, medidas, logsAviso));
  console.log(`Índice: ${relative(RAIZ, join(saida, 't15.html'))}`);
}

function paginaIndice(casos: Caso[], medidas: MedidaInstancia[], logs: Record<string, string[]>): string {
  const secoes = casos
    .map((caso) => {
      const ms = medidas.filter((m) => m.caso === caso.id);
      const linhas = ms
        .map((m) => {
          const aviso = m.avisoBloco as { codigo: string; mensagem: string } | null;
          const imgs = [`<a href="folhas/${caso.id}-${m.bloco}.png"><img src="folhas/${caso.id}-${m.bloco}.png"></a>`];
          if (m.bloco === 'callout-rosto' && !aviso) imgs.push(`<a href="tremor/${caso.id}-callout.png"><img src="tremor/${caso.id}-callout.png"></a>`);
          if (m.bloco === 'spotlight-rosto' && !aviso) imgs.push(`<a href="tremor/${caso.id}-spotlight.png"><img src="tremor/${caso.id}-spotlight.png"></a>`);
          if (m.mascara) for (const k of Object.keys(m.mascara as object)) imgs.push(`<a href="mascara/${caso.id}-${k}.png"><img class="m" src="mascara/${caso.id}-${k}.png" title="${k}"></a>`);
          return `<h3>${html(m.bloco)} <small>${fmt(m.inicio)}–${fmt(m.inicio + m.duracao)} s · ${aviso ? `<b class="av">fallback: ${html(aviso.codigo)}</b> · ${html(aviso.mensagem)}` : 'rastreamento ok'}${m.lado ? ` · lado ${m.lado}` : ''}</small></h3>
<p><code>${html(JSON.stringify({ avaliarTrecho: m.avaliacaoNode.medidas, tremor: m.tremor, safeZone: m.safeZone }))}</code></p>${imgs.join('')}`;
        })
        .join('\n');
      const lg = (logs[caso.id] ?? []).map((l) => html(l.trim())).join('<br>');
      return `<section><h2>${html(caso.nome)} <small><a href="${caso.id}.mp4">${caso.id}.mp4</a></small></h2><p>${html(caso.nota)}</p>${lg ? `<p class="log">Console do render: ${lg}</p>` : ''}${linhas}</section>`;
    })
    .join('\n');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Seu Editor · T15 · blocos com rastreamento</title>
<style>body{font-family:-apple-system,sans-serif;background:#111;color:#eee;max-width:1500px;margin:0 auto;padding:24px}section{border-top:1px solid #333;padding:12px 0}
img{max-width:100%;display:block;margin:6px 0}img.m{display:inline-block;width:32%;margin-right:1%}small{color:#999;font-weight:400}code{color:#ffe14d;font-size:12px}.av{color:#ff7a7a}.log{color:#9db4d8;font-size:13px}a{color:#8ab4ff}</style></head>
<body><h1>T15 · blocos com rastreamento</h1>
<p>Renders finais (<code>--crf 18</code>, Dinâmico/Creator) nos 3 vídeos do corpus e em 2 casos de fallback. Máscara: recortes 4× sem interpolação (quadro do render | alfa do <code>pessoa.webm</code> usado no render); a rampa de alfa (pixels entre 5% e 95% por travessia de borda, em linhas e colunas; degrau seco = travessia sem pixel intermediário) está em <code>medidas.json</code>, da máscara do T09 e do alfa do WebM. Tremor: posição por quadro calculada pelo próprio bloco no Chrome do motor; aceleração = 2ª diferença (px/quadro²), desvio = distância à média móvel de 0,5 s (px). Medidas completas em <a href="medidas.json">medidas.json</a>; avisos em <a href="fallback/avisos.json">fallback/avisos.json</a>.</p>
${secoes}</body></html>
`;
}

await principal();
