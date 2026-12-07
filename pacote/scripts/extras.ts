// Extras (T10, D16): B-roll e prints enviados pelo usuário.
//
// `receberExtras()` valida tudo antes de copiar, guarda o original intocado
// em `recebidos/`, prepara a cópia que a composição (T16) usa em
// `projetos/<p>/extras/<id>.<ext>`, gera a folha de quadros (B-roll) ou a
// miniatura (print) em `extras/folhas/<id>.png` para o agente descrever, e
// registra tudo em `projetos/<p>/extras.json`.
//
// - B-roll (vídeo): sem áudio, 30 fps CFR, SDR BT.709 (o HDR→SDR do T06),
//   1080×1920 com recorte central (cover), H.264 High CRF 18 com keyframe a
//   cada 15 quadros (0,5 s). Horizontal é aceito, com o aviso
//   `recorte-central` (a D12 vale só para a fala).
// - Print: PNG, JPG e WEBP são copiados como vieram; HEIC/HEIF é convertido
//   para JPG pelo ffmpeg do motor (que lê HEIC, inclusive em grade de tiles
//   como as fotos do iPhone).
//
// As partes puras (`planejarBroll`, `planejarRecorte`, `classificarExtra`,
// `lerSugestaoTrecho`) são testáveis sem ffmpeg.

import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import type { Mensagem } from './cli.ts';
import { copiarParaRecebidos, sha256Arquivo } from './comandos/receber.ts';
import { ErroSeuEditor, ErroUso } from './erros.ts';
import { gerarFolha, type ResultadoFolha } from './folha.ts';
import { executarBinario } from './motor.ts';
import { ALVO, CODIFICACAO_VIDEO, filtroTonemap } from './normalizacao.ts';
import { sondar, type ProbeVideo, type TipoHdr } from './probe.ts';
import { MODOS_COLAGEM } from './colagem.ts';

export const ARQUIVO_EXTRAS = 'extras.json';
export const PASTA_EXTRAS = 'extras';
export const PASTA_FOLHAS_EXTRAS = 'extras/folhas';
export const VERSAO_EXTRAS = 1;

export const EXTENSOES_IMAGEM = ['.png', '.jpg', '.jpeg', '.webp'];
export const EXTENSOES_HEIC = ['.heic', '.heif', '.hif'];
export const EXTENSOES_VIDEO_EXTRA = ['.mp4', '.mov', '.m4v', '.webm', '.mkv', '.avi', '.3gp'];

/** Keyframe a cada 15 quadros (0,5 s), como o vídeo base da composição. */
export const GOP_BROLL = 15;
/** Lado maior máximo do JPG convertido de HEIC (as fotos de 48 MP ficariam pesadas no Chrome). */
export const LADO_MAXIMO_PRINT = 3840;
/** Lado maior máximo da miniatura de um print. */
export const LADO_MINIATURA = 1536;
/** Desvio de proporção (relativo a 9:16) a partir do qual o recorte gera aviso. */
export const TOLERANCIA_RECORTE = 0.02;

export type TipoExtra = 'print' | 'broll';
/** Modos de um extra no plano: os da D16 e os da colagem (V09). */
export const MODOS_EXTRA = ['tela_cheia', 'sobreposto', ...MODOS_COLAGEM] as const;
export type ModoExtra = (typeof MODOS_EXTRA)[number];
/** Modos que um B-roll aceita (D16: nunca card sobreposto; o zoom é de print). */
export const modoValeParaBroll = (m: ModoExtra) => m !== 'sobreposto' && m !== 'zoom-em-detalhe';

export type ProbeExtra = {
  formato: string;
  codec: string;
  largura: number;
  altura: number;
  bytes: number;
  /** Só vídeo. */
  duracaoS?: number;
  fps?: number;
  vfr?: boolean;
  hdr?: TipoHdr;
  temAudio?: boolean;
};

export type SugestaoTrecho = {
  /** Tempo editado (o da timeline.json), em segundos. */
  inicio: number;
  fim: number;
  /** D16 (`tela_cheia`, `sobreposto`) ou um modo de colagem do V09. */
  modo?: ModoExtra;
  /** Trecho da fala que motivou a escolha. */
  fala?: string;
};

export type Extra = {
  id: string;
  tipo: TipoExtra;
  /** Cópia de trabalho, relativa ao projeto (é o `arquivo` do extra no decupagem.json). */
  arquivo: string;
  origem: {
    nomeOriginal: string;
    /** Caminho de onde o arquivo foi enviado (só registro). */
    caminho: string;
    /** Cópia intocada em recebidos/. */
    recebido: string;
    sha256: string;
    bytes: number;
    recebidoEm: string;
    probe: ProbeExtra;
  };
  /** Probe da cópia de trabalho. */
  probe: ProbeExtra;
  /** Folha de quadros (B-roll) ou miniatura (print), relativa ao projeto. */
  folha: string;
  tratamento: {
    /** `recorte`: cover com recorte central acima da tolerância; `exato`: já 9:16 (ou quase). */
    enquadramento?: 'exato' | 'recorte';
    /** Fração da largura e da altura originais que continua visível (B-roll). */
    visivel?: { largura: number; altura: number };
    ampliado?: boolean;
    hdrConvertido?: boolean;
    audioDescartado?: boolean;
    convertidoDe?: string;
    reduzido?: boolean;
    /**
     * V09: cópia do B-roll com a imagem inteira (sem o recorte central), na proporção original,
     * para a colagem (janela, dispositivo, pilha). Só quando a proporção foge de 9:16.
     */
    inteiro?: { arquivo: string; largura: number; altura: number };
  };
  descricao: string | null;
  sugestao_trecho: SugestaoTrecho | null;
  descritoEm?: string;
};

export type ArquivoExtras = { versao: typeof VERSAO_EXTRAS; extras: Extra[] };

// ------------------------------------------------------------------ extras.json

export function lerExtras(pastaProjeto: string): ArquivoExtras {
  const arquivo = join(pastaProjeto, ARQUIVO_EXTRAS);
  if (!existsSync(arquivo)) return { versao: VERSAO_EXTRAS, extras: [] };
  try {
    const x = JSON.parse(readFileSync(arquivo, 'utf8')) as ArquivoExtras;
    if (!Array.isArray(x.extras)) throw new Error('sem "extras"');
    return x;
  } catch (erro) {
    throw new ErroSeuEditor('extras-invalido', `Não consegui ler ${arquivo}.`, {
      dica: 'O arquivo pode ter sido editado à mão. Confira se é um JSON válido.',
      detalhes: { arquivo, motivo: erro instanceof Error ? erro.message : String(erro) },
    });
  }
}

export function salvarExtras(pastaProjeto: string, dados: ArquivoExtras): void {
  const arquivo = join(pastaProjeto, ARQUIVO_EXTRAS);
  writeFileSync(`${arquivo}.tmp`, JSON.stringify(dados, null, 2) + '\n');
  renameSync(`${arquivo}.tmp`, arquivo);
}

/** Próximo id livre do tipo: `broll-01`, `print-03`... */
export function proximoId(extras: readonly Extra[], tipo: TipoExtra): string {
  const usados = extras.filter((x) => x.tipo === tipo).map((x) => Number(x.id.slice(tipo.length + 1)) || 0);
  return `${tipo}-${String(Math.max(0, ...usados) + 1).padStart(2, '0')}`;
}

/** Extra no formato do `decupagem.json` (T16), para o agente posicionar. */
export function paraDecupagem(x: Extra, inicio: number, fim: number, modo?: ModoExtra): Record<string, unknown> {
  const m = modo ?? x.sugestao_trecho?.modo ?? 'tela_cheia';
  return {
    id: x.id,
    tipo: x.tipo,
    arquivo: x.arquivo,
    inicio,
    fim,
    modo: x.tipo === 'broll' && !modoValeParaBroll(m) ? 'tela_cheia' : m,
    ...(x.descricao ? { descricao: x.descricao } : {}),
  };
}

// ------------------------------------------------------------------ partes puras

/** Tipo pelo nome do arquivo. `null` = formato não suportado. */
export function classificarExtra(arquivo: string): { tipo: TipoExtra; heic: boolean } | null {
  const ext = extname(arquivo).toLowerCase();
  if (EXTENSOES_IMAGEM.includes(ext)) return { tipo: 'print', heic: false };
  if (EXTENSOES_HEIC.includes(ext)) return { tipo: 'print', heic: true };
  if (EXTENSOES_VIDEO_EXTRA.includes(ext)) return { tipo: 'broll', heic: false };
  return null;
}

/** `"12.5-16"`, `"12,5–16"`, `"0:12-0:16"` → { inicio, fim }. `null` se inválido. */
export function lerSugestaoTrecho(texto: string): { inicio: number; fim: number } | null {
  const m = texto.trim().replace(/,/g, '.').match(/^(\d+(?::\d{1,2})?(?:\.\d+)?)\s*s?\s*[-–]\s*(\d+(?::\d{1,2})?(?:\.\d+)?)\s*s?$/);
  if (!m) return null;
  const seg = (v: string) => {
    const p = v.split(':');
    return p.length === 2 ? Number(p[0]) * 60 + Number(p[1]) : Number(v);
  };
  const inicio = seg(m[1]!);
  const fim = seg(m[2]!);
  return fim > inicio ? { inicio, fim } : null;
}

const par = (n: number) => 2 * Math.round(n / 2);

/** Cover para 1080×1920: escala até cobrir e corta o excedente no centro. */
export function planejarRecorte(largura: number, altura: number) {
  const fator = Math.max(ALVO.largura / largura, ALVO.altura / altura);
  const w = Math.max(ALVO.largura, par(largura * fator));
  const h = Math.max(ALVO.altura, par(altura * fator));
  const desvio = Math.abs(largura / altura - ALVO.largura / ALVO.altura) / (ALVO.largura / ALVO.altura);
  return {
    fator,
    escala: `${w}:${h}`,
    recorte: `crop=${ALVO.largura}:${ALVO.altura}:(iw-ow)/2:(ih-oh)/2`,
    enquadramento: (desvio > TOLERANCIA_RECORTE ? 'recorte' : 'exato') as 'recorte' | 'exato',
    visivel: { largura: Math.min(1, ALVO.largura / w), altura: Math.min(1, ALVO.altura / h) },
    ampliado: fator > 1.001,
  };
}

/** Argumentos do ffmpeg para normalizar um B-roll (sem o binário). Pura. */
export function planejarBroll(probe: ProbeVideo, saida: string) {
  const v = probe.video;
  const rec = planejarRecorte(v.largura, v.altura);
  const cadeia: string[] = [`fps=${ALVO.fps}`, 'sidedata=mode=delete'];
  if (v.hdr) cadeia.push(filtroTonemap(v, v.hdr));
  const entradaMatriz = !v.hdr && !v.cor.matriz && Math.min(v.largura, v.altura) >= 720 ? ':in_color_matrix=bt709' : '';
  cadeia.push(
    `scale=${rec.escala}:flags=lanczos+accurate_rnd+full_chroma_int${entradaMatriz}:out_color_matrix=bt709:out_range=tv`,
    rec.recorte,
    'setsar=1',
    'format=yuv420p',
    'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  );
  const codificacao = [...CODIFICACAO_VIDEO];
  codificacao[codificacao.indexOf('-g') + 1] = String(GOP_BROLL);
  codificacao[codificacao.indexOf('-keyint_min') + 1] = String(GOP_BROLL);
  const args = [
    '-hide_banner', '-nostdin', '-y', '-v', 'error',
    '-i', probe.arquivo,
    '-map', `0:${v.indice}`,
    '-an', '-sn', '-dn',
    '-map_metadata', '-1',
    '-map_chapters', '-1',
    '-vf', cadeia.join(','),
    '-r', String(ALVO.fps),
    '-fps_mode', 'cfr',
    ...codificacao,
    '-movflags', '+faststart',
    '-f', 'mp4',
    saida,
  ];
  return { ...rec, hdr: v.hdr, filtroVideo: cadeia.join(','), args };
}

/** Sufixo da cópia inteira de um B-roll (`extras/broll-01.inteiro.mp4`), que a colagem do V09 procura. */
export const SUFIXO_INTEIRO = '.inteiro.mp4';

/**
 * Dimensões da cópia inteira: a proporção original, sem ampliar, dentro de 1920×1080 (deitado)
 * ou 1080×1920 (em pé), em números pares. Pura.
 */
export function dimensoesInteiro(largura: number, altura: number): { largura: number; altura: number } {
  const [bw, bh] = largura > altura ? [1920, 1080] : [1080, 1920];
  const k = Math.min(1, bw / largura, bh / altura);
  return { largura: Math.max(2, par(largura * k)), altura: Math.max(2, par(altura * k)) };
}

/** Argumentos do ffmpeg da cópia inteira (mesma cor, fps e codificação do B-roll; sem recorte). Pura. */
export function planejarBrollInteiro(probe: ProbeVideo, saida: string) {
  const v = probe.video;
  const d = dimensoesInteiro(v.largura, v.altura);
  const cadeia: string[] = [`fps=${ALVO.fps}`, 'sidedata=mode=delete'];
  if (v.hdr) cadeia.push(filtroTonemap(v, v.hdr));
  const entradaMatriz = !v.hdr && !v.cor.matriz && Math.min(v.largura, v.altura) >= 720 ? ':in_color_matrix=bt709' : '';
  cadeia.push(
    `scale=${d.largura}:${d.altura}:flags=lanczos+accurate_rnd+full_chroma_int${entradaMatriz}:out_color_matrix=bt709:out_range=tv`,
    'setsar=1',
    'format=yuv420p',
    'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  );
  const codificacao = [...CODIFICACAO_VIDEO];
  codificacao[codificacao.indexOf('-g') + 1] = String(GOP_BROLL);
  codificacao[codificacao.indexOf('-keyint_min') + 1] = String(GOP_BROLL);
  const args = [
    '-hide_banner', '-nostdin', '-y', '-v', 'error',
    '-i', probe.arquivo,
    '-map', `0:${v.indice}`,
    '-an', '-sn', '-dn',
    '-map_metadata', '-1',
    '-map_chapters', '-1',
    '-vf', cadeia.join(','),
    '-r', String(ALVO.fps),
    '-fps_mode', 'cfr',
    ...codificacao,
    '-movflags', '+faststart',
    '-f', 'mp4',
    saida,
  ];
  return { ...d, args };
}

// ------------------------------------------------------------------ probes

function probeDeVideo(p: ProbeVideo): ProbeExtra {
  return {
    formato: p.formato,
    codec: p.video.codec,
    largura: p.video.largura,
    altura: p.video.altura,
    bytes: p.bytes,
    duracaoS: p.duracaoS,
    fps: Number(p.video.fpsMedio.toFixed(3)),
    vfr: p.video.vfr,
    hdr: p.video.hdr,
    temAudio: p.audio !== null,
  };
}

/**
 * Probe de imagem (PNG, JPG, WEBP, HEIC). Em HEIC com grade de tiles (fotos
 * do iPhone), as dimensões são as da grade, não as do primeiro tile.
 */
export async function sondarImagem(arquivo: string): Promise<ProbeExtra> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-show_stream_groups', '-of', 'json', arquivo], {
    timeoutMs: 60_000,
  });
  let json: { streams?: Record<string, unknown>[]; stream_groups?: Record<string, unknown>[]; format?: Record<string, unknown> } | null = null;
  try {
    json = r.codigo === 0 ? JSON.parse(r.stdout) : null;
  } catch {
    json = null;
  }
  const v = json?.streams?.find((s) => s.codec_type === 'video');
  if (!json || !v) {
    throw new ErroSeuEditor('imagem-invalida', `Não consegui ler a imagem "${basename(arquivo)}". O arquivo pode estar corrompido ou não ser uma imagem.`, {
      dica: 'Abra a imagem no computador para conferir, exporte de novo (PNG ou JPG) e envie outra vez.',
      detalhes: { arquivo, ffprobe: r.stderr.trim().slice(0, 500) },
    });
  }
  let largura = Number(v.width) || 0;
  let altura = Number(v.height) || 0;
  const grade = json.stream_groups?.find((g) => g.type === 'Tile Grid');
  const comp = (grade?.components as Record<string, unknown>[] | undefined)?.[0];
  if (comp && Number(comp.width) && Number(comp.height)) {
    largura = Number(comp.width);
    altura = Number(comp.height);
  }
  const lista = [...((v.side_data_list as Record<string, unknown>[] | undefined) ?? []), ...((comp?.side_data_list as Record<string, unknown>[] | undefined) ?? [])];
  const dm = lista.find((s) => s.side_data_type === 'Display Matrix');
  const rot = dm ? ((Math.round(Number(dm.rotation) / 90) * 90) % 360 + 360) % 360 : 0;
  if (rot === 90 || rot === 270) [largura, altura] = [altura, largura];
  return {
    formato: String(json.format?.format_name ?? 'desconhecido'),
    codec: String(v.codec_name ?? 'desconhecido'),
    largura,
    altura,
    bytes: statSync(arquivo).size,
  };
}

// ------------------------------------------------------------------ processamento

type DescricaoErro = { codigo: string; mensagem: string; dica?: string; detalhes?: Record<string, unknown> };

async function ffmpeg(args: string[], erro: DescricaoErro, timeoutMs = 120_000): Promise<void> {
  const r = await executarBinario('ffmpeg', args, { timeoutMs });
  if (r.codigo !== 0) {
    throw new ErroSeuEditor(erro.codigo, erro.mensagem, {
      dica: erro.dica,
      detalhes: { ...(erro.detalhes ?? {}), ffmpeg: r.stderr.trim().slice(-1500) },
    });
  }
}

/** Normaliza o B-roll em `saida` e confere o resultado. */
export async function normalizarBroll(probe: ProbeVideo, saida: string) {
  const parcial = saida.replace(/\.mp4$/i, '') + '.parcial.mp4';
  const plano = planejarBroll(probe, parcial);
  await ffmpeg(
    plano.args,
    {
      codigo: 'falha-broll',
      mensagem: `O ffmpeg não conseguiu preparar o B-roll "${basename(probe.arquivo)}".`,
      dica: 'Exporte o vídeo de novo (MP4 ou MOV) e envie outra vez.',
      detalhes: { arquivo: probe.arquivo },
    },
    Math.max(10 * 60_000, probe.duracaoS * 30_000),
  );
  const saidaProbe = await sondar(parcial);
  const v = saidaProbe.video;
  const problemas: string[] = [];
  if (v.largura !== ALVO.largura || v.altura !== ALVO.altura) problemas.push(`dimensões ${v.largura}×${v.altura}`);
  if (Math.abs(v.fps - ALVO.fps) > 0.001 || v.vfr) problemas.push(`fps ${v.fps}${v.vfr ? ' (variável)' : ''}`);
  if (v.cor.transfer !== 'bt709' || v.cor.primaries !== 'bt709') problemas.push(`cor ${v.cor.transfer}/${v.cor.primaries}`);
  if (v.codec !== 'h264' || v.pixFmt !== 'yuv420p') problemas.push(`codec ${v.codec} ${v.pixFmt}`);
  if (saidaProbe.audio) problemas.push('com áudio');
  if (problemas.length) {
    rmSync(parcial, { force: true });
    throw new ErroSeuEditor('broll-invalido', `O B-roll preparado saiu fora do padrão: ${problemas.join('; ')}.`, { detalhes: { problemas } });
  }
  renameSync(parcial, saida);
  return { plano, probe: { ...saidaProbe, arquivo: saida } };
}

/**
 * Converte HEIC/HEIF em JPG (rotação aplicada; lado maior até `LADO_MAXIMO_PRINT`).
 * Em duas etapas: o ffmpeg monta a grade de tiles das fotos do iPhone num
 * filtro complexo implícito, que não aceita `-vf` na mesma saída; então a
 * imagem inteira sai primeiro em PPM (sem perdas) e só depois é reduzida e
 * codificada em JPG.
 */
export async function converterHeic(origem: string, saida: string, dims: { largura: number; altura: number }) {
  const reduzir = Math.max(dims.largura, dims.altura) > LADO_MAXIMO_PRINT;
  const escala = reduzir
    ? `scale=w='if(gte(iw,ih),${LADO_MAXIMO_PRINT},-2)':h='if(gte(iw,ih),-2,${LADO_MAXIMO_PRINT})':flags=lanczos,`
    : '';
  const erro = {
    codigo: 'heic-ilegivel',
    mensagem: `Não consegui converter a foto "${basename(origem)}" (HEIC).`,
    dica: 'Envie a foto como JPG: no iPhone, compartilhe a foto e escolha "Opções > Mais Compatível", ou mude em Ajustes > Câmera > Formatos > Mais Compatível.',
    detalhes: { arquivo: origem },
  };
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-heic-'));
  try {
    const ppm = join(tmp, 'imagem.ppm');
    await ffmpeg(['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', origem, '-frames:v', '1', '-map_metadata', '-1', '-f', 'image2', '-c:v', 'ppm', ppm], erro);
    const parcial = saida.replace(/\.jpg$/i, '') + '.parcial.jpg';
    await ffmpeg(['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', ppm, '-frames:v', '1', '-vf', `${escala}format=yuvj420p`, '-q:v', '2', '-f', 'image2', '-c:v', 'mjpeg', parcial], erro);
    renameSync(parcial, saida);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return { reduzido: reduzir };
}

/** Miniatura PNG de um print (lado maior até `LADO_MINIATURA`, sem ampliar). */
export async function gerarMiniatura(imagem: string, saida: string): Promise<void> {
  mkdirSync(join(saida, '..'), { recursive: true });
  const L = LADO_MINIATURA;
  await ffmpeg(
    ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', imagem, '-frames:v', '1', '-vf', `scale=w='min(iw,${L})':h='min(ih,${L})':force_original_aspect_ratio=decrease:flags=lanczos,format=rgb24`, '-f', 'image2', '-c:v', 'png', saida],
    { codigo: 'falha-miniatura', mensagem: `Não consegui gerar a miniatura de "${basename(imagem)}".`, detalhes: { arquivo: imagem } },
  );
}

/** Intervalo da folha de um B-roll: mais denso para clipes curtos. */
export function intervaloFolhaBroll(duracaoS: number): number {
  if (duracaoS <= 12) return 0.5;
  if (duracaoS <= 30) return 1;
  return 2;
}

type Entrada = { caminho: string; tipo: TipoExtra; heic: boolean; probeVideo?: ProbeVideo; probeImagem?: ProbeExtra; sha256: string };

export type ResultadoReceberExtras = {
  projeto: string;
  extrasJson: string;
  recebidos: Extra[];
  repetidos: { arquivo: string; id: string }[];
  folhas: Record<string, Pick<ResultadoFolha, 'arquivo' | 'intervaloS' | 'quadrosLidos' | 'largura' | 'altura'> | { arquivo: string }>;
};

/** Valida (todos antes de copiar), copia, prepara e registra os extras. */
export async function receberExtras(pastaProjeto: string, nomeProjeto: string, arquivos: string[]): Promise<{ dados: ResultadoReceberExtras; avisos: Mensagem[] }> {
  const avisos: Mensagem[] = [];
  const entradas: Entrada[] = [];

  // 1. Validação: nada é copiado se algum arquivo for inválido.
  for (const caminho of arquivos) {
    if (!existsSync(caminho) || !statSync(caminho).isFile()) {
      throw new ErroSeuEditor('arquivo-inexistente', `Não encontrei o arquivo "${caminho}".`, {
        dica: 'Confira o caminho e tente de novo. Nenhum extra foi recebido.',
        detalhes: { arquivo: caminho },
      });
    }
    const c = classificarExtra(caminho);
    if (!c) {
      throw new ErroSeuEditor('formato-nao-suportado', `O arquivo "${basename(caminho)}" não é um formato de extra aceito (${extname(caminho) || 'sem extensão'}).`, {
        dica: `Envie prints em ${[...EXTENSOES_IMAGEM, '.heic'].join(', ')} ou B-roll em vídeo (${EXTENSOES_VIDEO_EXTRA.slice(0, 4).join(', ')}). Nenhum extra foi recebido.`,
        detalhes: { arquivo: caminho },
      });
    }
    const e: Entrada = { caminho, ...c, sha256: '' };
    if (c.tipo === 'broll') {
      e.probeVideo = await sondar(caminho);
      if (e.probeVideo.duracaoS < 0.5 || (e.probeVideo.video.quadros ?? 2) < 2) {
        throw new ErroSeuEditor('broll-curto-demais', `O vídeo "${basename(caminho)}" tem só ${e.probeVideo.duracaoS.toFixed(2)} s: curto demais para B-roll.`, {
          dica: 'Envie um trecho de pelo menos 1 segundo, ou mande como imagem (print). Nenhum extra foi recebido.',
          detalhes: { arquivo: caminho },
        });
      }
    } else {
      e.probeImagem = await sondarImagem(caminho);
    }
    e.sha256 = await sha256Arquivo(caminho);
    entradas.push(e);
  }

  // 2. Processa um por um, gravando o extras.json a cada extra pronto.
  const registro = lerExtras(pastaProjeto);
  const recebidos: Extra[] = [];
  const repetidos: { arquivo: string; id: string }[] = [];
  const folhas: ResultadoReceberExtras['folhas'] = {};
  mkdirSync(join(pastaProjeto, PASTA_FOLHAS_EXTRAS), { recursive: true });

  for (const e of entradas) {
    const ja = registro.extras.find((x) => x.origem.sha256 === e.sha256 && existsSync(join(pastaProjeto, x.arquivo)));
    if (ja) {
      repetidos.push({ arquivo: e.caminho, id: ja.id });
      avisos.push({ codigo: 'extra-repetido', mensagem: `"${basename(e.caminho)}" já está no projeto como ${ja.id}; foi ignorado.`, detalhes: { id: ja.id } });
      continue;
    }
    const id = proximoId(registro.extras, e.tipo);
    const copia = await copiarParaRecebidos(e.caminho, e.sha256);
    const folhaRel = `${PASTA_FOLHAS_EXTRAS}/${id}.png`;
    const folhaAbs = join(pastaProjeto, folhaRel);
    let arquivo: string;
    let probe: ProbeExtra;
    let origemProbe: ProbeExtra;
    const tratamento: Extra['tratamento'] = {};

    if (e.tipo === 'broll') {
      const pv = e.probeVideo!;
      origemProbe = probeDeVideo(pv);
      arquivo = `${PASTA_EXTRAS}/${id}.mp4`;
      const r = await normalizarBroll(pv, join(pastaProjeto, arquivo));
      probe = probeDeVideo(r.probe);
      tratamento.enquadramento = r.plano.enquadramento;
      tratamento.visivel = { largura: Number(r.plano.visivel.largura.toFixed(3)), altura: Number(r.plano.visivel.altura.toFixed(3)) };
      tratamento.ampliado = r.plano.ampliado;
      tratamento.hdrConvertido = pv.video.hdr !== null;
      tratamento.audioDescartado = pv.audio !== null;
      const nome = basename(e.caminho);
      if (r.plano.enquadramento === 'recorte') {
        // V09: a cópia inteira, para a colagem mostrar a gravação sem cortar as laterais.
        const relInteiro = `${PASTA_EXTRAS}/${id}${SUFIXO_INTEIRO}`;
        const parcial = join(pastaProjeto, relInteiro.replace(/\.mp4$/, '.parcial.mp4'));
        const pi = planejarBrollInteiro(pv, parcial);
        await ffmpeg(pi.args, { codigo: 'falha-broll', mensagem: `O ffmpeg não conseguiu preparar a cópia inteira do B-roll "${nome}".`, detalhes: { arquivo: e.caminho } }, Math.max(10 * 60_000, pv.duracaoS * 30_000));
        renameSync(parcial, join(pastaProjeto, relInteiro));
        tratamento.inteiro = { arquivo: relInteiro, largura: pi.largura, altura: pi.altura };
        const forma = pv.video.orientacao === 'horizontal' ? 'na horizontal' : pv.video.orientacao === 'quadrado' ? 'quadrado' : 'numa proporção diferente de 9:16';
        const pct = Math.round(100 * Math.min(r.plano.visivel.largura, r.plano.visivel.altura));
        const eixo = r.plano.visivel.largura < r.plano.visivel.altura ? 'da largura' : 'da altura';
        avisos.push({
          codigo: 'recorte-central',
          mensagem: `O B-roll "${nome}" está ${forma} (${pv.video.largura}×${pv.video.altura}). Em tela cheia ele entra com recorte central: aparece só a faixa do meio (${pct}% ${eixo}). Na colagem (janela, dispositivo, pilha) ele entra inteiro.`,
          dica: 'A folha de quadros mostra o vídeo inteiro: se o assunto do vídeo estiver nas laterais (uma gravação de tela deitada, por exemplo), use uma colagem (janela ou dispositivo navegador) em vez da tela cheia.',
          detalhes: { id, largura: pv.video.largura, altura: pv.video.altura, visivel: tratamento.visivel },
        });
      }
      if (r.plano.ampliado) {
        avisos.push({
          codigo: 'baixa-resolucao',
          mensagem: `O B-roll "${nome}" tem resolução baixa para tela cheia (${pv.video.largura}×${pv.video.altura}) e foi ampliado; pode ficar sem nitidez.`,
          detalhes: { id },
        });
      }
      if (pv.audio) {
        avisos.push({ codigo: 'audio-descartado', mensagem: `O som original do B-roll "${nome}" não entra no vídeo (D16): por cima dele fica a fala.`, detalhes: { id } });
      }
      // V09: com a cópia inteira, a folha mostra o quadro todo (o agente vê o que há nas laterais).
      const f = tratamento.inteiro
        ? await gerarFolha(join(pastaProjeto, tratamento.inteiro.arquivo), folhaAbs, { intervaloS: intervaloFolhaBroll(probe.duracaoS ?? 0), titulo: `${id}  ${nome}  (inteiro)` })
        : await gerarFolha(join(pastaProjeto, arquivo), folhaAbs, { intervaloS: intervaloFolhaBroll(probe.duracaoS ?? 0), titulo: `${id}  ${nome}` }, r.probe);
      folhas[id] = { arquivo: folhaAbs, intervaloS: f.intervaloS, quadrosLidos: f.quadrosLidos, largura: f.largura, altura: f.altura };
    } else {
      origemProbe = e.probeImagem!;
      if (e.heic) {
        arquivo = `${PASTA_EXTRAS}/${id}.jpg`;
        const c = await converterHeic(e.caminho, join(pastaProjeto, arquivo), origemProbe);
        tratamento.convertidoDe = 'heic';
        tratamento.reduzido = c.reduzido;
      } else {
        const ext = extname(e.caminho).toLowerCase() === '.jpeg' ? '.jpg' : extname(e.caminho).toLowerCase();
        arquivo = `${PASTA_EXTRAS}/${id}${ext}`;
        mkdirSync(join(pastaProjeto, PASTA_EXTRAS), { recursive: true });
        copyFileSync(e.caminho, join(pastaProjeto, arquivo));
      }
      probe = await sondarImagem(join(pastaProjeto, arquivo));
      await gerarMiniatura(join(pastaProjeto, arquivo), folhaAbs);
      folhas[id] = { arquivo: folhaAbs };
    }

    const extra: Extra = {
      id,
      tipo: e.tipo,
      arquivo,
      origem: {
        nomeOriginal: basename(e.caminho),
        caminho: e.caminho,
        recebido: copia.destino,
        sha256: e.sha256,
        bytes: statSync(e.caminho).size,
        recebidoEm: new Date().toISOString(),
        probe: origemProbe,
      },
      probe,
      folha: folhaRel,
      tratamento,
      descricao: null,
      sugestao_trecho: null,
    };
    registro.extras.push(extra);
    salvarExtras(pastaProjeto, registro);
    recebidos.push(extra);
  }
  if (!existsSync(join(pastaProjeto, ARQUIVO_EXTRAS))) salvarExtras(pastaProjeto, registro);

  return {
    dados: { projeto: nomeProjeto, extrasJson: join(pastaProjeto, ARQUIVO_EXTRAS), recebidos, repetidos, folhas },
    avisos,
  };
}

/** Grava a descrição (e a sugestão de trecho) de um extra. */
export function descreverExtra(
  pastaProjeto: string,
  id: string,
  dados: { descricao?: string; sugestao?: SugestaoTrecho | null },
): Extra {
  const registro = lerExtras(pastaProjeto);
  const x = registro.extras.find((e) => e.id === id);
  if (!x) {
    throw new ErroUso('extra-inexistente', `Não há extra "${id}" neste projeto.`, {
      dica: registro.extras.length ? `Extras do projeto: ${registro.extras.map((e) => e.id).join(', ')}.` : 'Receba os extras antes com `seueditor extras receber`.',
      detalhes: { id, existentes: registro.extras.map((e) => e.id) },
    });
  }
  if (dados.descricao !== undefined) x.descricao = dados.descricao;
  if (dados.sugestao !== undefined) x.sugestao_trecho = dados.sugestao;
  if (x.tipo === 'broll' && x.sugestao_trecho?.modo && !modoValeParaBroll(x.sugestao_trecho.modo)) {
    throw new ErroUso('modo-invalido', `O ${id} é um B-roll: ele entra em tela cheia (D16) ou numa colagem (janela, dispositivo, pilha, feed), nunca como card sobreposto nem no zoom-em-detalhe.`, { dica: 'Use --modo tela_cheia, janela, dispositivo, pilha ou feed, ou deixe sem --modo.' });
  }
  x.descritoEm = new Date().toISOString();
  salvarExtras(pastaProjeto, registro);
  return x;
}

