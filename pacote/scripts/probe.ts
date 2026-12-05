// Probe reutilizável de vídeo (ffprobe do runtime).
//
// `sondar(arquivo)` devolve um resumo estável do arquivo: dimensões efetivas
// (já com a rotação e o SAR aplicados), fps, VFR, duração, codec, bit depth,
// cor (transfer/primaries/matriz), HDR, Dolby Vision e áudio.
//
// `interpretarProbe()` é a parte pura (sem processos), usada nos testes.

import { statSync } from 'node:fs';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario } from './motor.ts';

export type Orientacao = 'vertical' | 'horizontal' | 'quadrado';

/** `hlg` (arib-std-b67) ou `pq` (smpte2084). `null` = SDR. */
export type TipoHdr = 'hlg' | 'pq' | null;

export type DolbyVision = {
  perfil: number;
  nivel: number | null;
  /** `dv_bl_signal_compatibility_id`: 1 = HDR10, 2 = SDR, 4 = HLG, 0 = sem camada compatível. */
  compatibilidade: number | null;
};

export type CorVideo = {
  /** `color_transfer` do ffprobe (ex.: `bt709`, `arib-std-b67`, `smpte2084`), ou `null` se ausente. */
  transfer: string | null;
  /** `color_primaries` (ex.: `bt709`, `bt2020`). */
  primaries: string | null;
  /** `color_space`, a matriz (ex.: `bt709`, `bt2020nc`). */
  matriz: string | null;
  /** `color_range`: `tv` (limitada) ou `pc` (cheia). */
  faixa: string | null;
};

export type IntervaloQuadros = {
  /** Menor, maior e mediana do intervalo entre quadros consecutivos, em segundos. */
  minS: number;
  maxS: number;
  medianaS: number;
};

export type ProbeStreamVideo = {
  indice: number;
  codec: string;
  perfil: string | null;
  /** Dimensões gravadas no arquivo (antes da rotação). */
  larguraCodificada: number;
  alturaCodificada: number;
  /** Rotação de exibição em graus, normalizada para 0, 90, 180 ou 270. */
  rotacao: number;
  /** Proporção do pixel (SAR) como número (1 = pixel quadrado). */
  sar: number;
  /** Dimensões de exibição: com rotação e SAR aplicados. */
  largura: number;
  altura: number;
  orientacao: Orientacao;
  /** `r_frame_rate` (fps nominal). */
  fps: number;
  /** `avg_frame_rate` (fps médio real). */
  fpsMedio: number;
  /** `true` se o intervalo entre quadros varia (taxa variável). */
  vfr: boolean;
  intervaloQuadros: IntervaloQuadros | null;
  /** Número de quadros (do contêiner ou contado nos pacotes). */
  quadros: number | null;
  pixFmt: string | null;
  bitDepth: number;
  cor: CorVideo;
  hdr: TipoHdr;
  dolbyVision: DolbyVision | null;
  /** Tipos de side data da faixa de vídeo (ex.: `Display Matrix`, `DOVI configuration record`). */
  sideData: string[];
};

export type ProbeStreamAudio = {
  indice: number;
  codec: string;
  taxaAmostragem: number | null;
  canais: number | null;
  duracaoS: number | null;
};

export type ProbeVideo = {
  arquivo: string;
  bytes: number;
  /** Nome do contêiner segundo o ffprobe (ex.: `mov,mp4,m4a,3gp,3g2,mj2`). */
  formato: string;
  duracaoS: number;
  video: ProbeStreamVideo;
  /** Primeira faixa de áudio, ou `null` se o arquivo não tem áudio. */
  audio: ProbeStreamAudio | null;
};

/** O arquivo não pôde ser lido pelo ffprobe ou não tem vídeo. */
export class ErroProbe extends ErroSeuEditor {}

// ------------------------------------------------------------------ ffprobe

type JsonFfprobe = {
  streams?: Record<string, unknown>[];
  format?: Record<string, unknown>;
};

type Pacote = { pts: number | null; duracao: number | null };

const TIMEOUT_PROBE_MS = 120_000;

/** Roda o ffprobe do runtime e devolve o resumo do arquivo. Lança `ErroProbe` se não for um vídeo legível. */
export async function sondar(arquivo: string): Promise<ProbeVideo> {
  let bytes: number;
  try {
    const st = statSync(arquivo);
    if (!st.isFile()) throw new Error('não é um arquivo');
    bytes = st.size;
  } catch {
    throw new ErroProbe('arquivo-inexistente', `Não encontrei o arquivo "${arquivo}".`, {
      dica: 'Confira o caminho do arquivo e tente de novo.',
      detalhes: { arquivo },
    });
  }

  const r = await executarBinario(
    'ffprobe',
    ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', arquivo],
    { timeoutMs: TIMEOUT_PROBE_MS },
  );
  let json: JsonFfprobe | null = null;
  if (r.codigo === 0) {
    try {
      json = JSON.parse(r.stdout) as JsonFfprobe;
    } catch {
      json = null;
    }
  }
  if (!json) throw erroIlegivel(arquivo, r.stderr);

  const video = (json.streams ?? []).find(ehVideoReal);
  let pacotes: Pacote[] = [];
  if (video) {
    const p = await executarBinario(
      'ffprobe',
      [
        '-v', 'error',
        '-select_streams', String(numero(video.index) ?? 0),
        '-show_entries', 'packet=pts,duration',
        '-of', 'csv=p=0',
        arquivo,
      ],
      { timeoutMs: TIMEOUT_PROBE_MS },
    );
    if (p.codigo === 0) pacotes = lerPacotesCsv(p.stdout);
  }
  return interpretarProbe(json, { arquivo, bytes, pacotes });
}

function erroIlegivel(arquivo: string, stderr: string): ErroProbe {
  return new ErroProbe(
    'arquivo-invalido',
    `Não consegui ler o vídeo "${arquivo}". O arquivo pode estar corrompido, incompleto ou não ser um vídeo.`,
    {
      dica: 'Exporte o vídeo de novo (ou baixe de novo, se veio de um app de mensagens) e envie outra vez.',
      detalhes: { arquivo, ffprobe: stderr.trim().slice(0, 500) },
    },
  );
}

function lerPacotesCsv(csv: string): Pacote[] {
  const pacotes: Pacote[] = [];
  for (const linha of csv.split('\n')) {
    const t = linha.trim();
    if (!t) continue;
    const [pts, duracao] = t.split(',');
    pacotes.push({ pts: inteiro(pts), duracao: inteiro(duracao) });
  }
  return pacotes;
}

// ------------------------------------------------------------------ parte pura

/**
 * Interpreta a saída `-show_format -show_streams -of json` do ffprobe (e,
 * opcionalmente, os pacotes do vídeo, para detectar VFR). Pura: sem processos.
 */
export function interpretarProbe(
  json: JsonFfprobe,
  extra: { arquivo: string; bytes?: number; pacotes?: Pacote[] },
): ProbeVideo {
  const { arquivo } = extra;
  const streams = json.streams ?? [];
  const v = streams.find(ehVideoReal);
  if (!v) {
    throw new ErroProbe('sem-video', `O arquivo "${arquivo}" não tem imagem de vídeo.`, {
      dica: 'Envie um arquivo de vídeo (por exemplo, .mov ou .mp4 gravado no celular).',
      detalhes: { arquivo },
    });
  }
  const a = streams.find((s) => s.codec_type === 'audio');
  const formato = json.format ?? {};

  const larguraCodificada = numero(v.width) ?? 0;
  const alturaCodificada = numero(v.height) ?? 0;
  if (!larguraCodificada || !alturaCodificada) {
    throw new ErroProbe('arquivo-invalido', `Não consegui ler as dimensões do vídeo "${arquivo}".`, {
      dica: 'Exporte o vídeo de novo e envie outra vez.',
      detalhes: { arquivo },
    });
  }
  const rotacao = lerRotacao(v);
  const sar = lerRazao(v.sample_aspect_ratio) || 1;
  const deitado = rotacao === 90 || rotacao === 270;
  const larguraExib = Math.round(larguraCodificada * sar);
  const largura = deitado ? alturaCodificada : larguraExib;
  const altura = deitado ? larguraExib : alturaCodificada;

  const timeBase = lerRazao(v.time_base);
  const intervaloQuadros = calcularIntervalos(extra.pacotes ?? [], timeBase);
  const fps = lerRazao(v.r_frame_rate);
  const fpsMedio = lerRazao(v.avg_frame_rate);

  const cor: CorVideo = {
    transfer: textoCor(v.color_transfer),
    primaries: textoCor(v.color_primaries),
    matriz: textoCor(v.color_space),
    faixa: textoCor(v.color_range),
  };
  const dolbyVision = lerDolbyVision(v);
  const pixFmt = texto(v.pix_fmt);

  const duracaoS =
    numero(formato.duration) ?? numero(v.duration) ?? (a ? numero(a.duration) : null) ?? 0;

  return {
    arquivo,
    bytes: extra.bytes ?? numero(formato.size) ?? 0,
    formato: texto(formato.format_name) ?? 'desconhecido',
    duracaoS,
    video: {
      indice: numero(v.index) ?? 0,
      codec: texto(v.codec_name) ?? 'desconhecido',
      perfil: texto(v.profile),
      larguraCodificada,
      alturaCodificada,
      rotacao,
      sar,
      largura,
      altura,
      orientacao: orientacao(largura, altura),
      fps,
      fpsMedio,
      vfr: ehVfr(intervaloQuadros, timeBase, fps, fpsMedio),
      intervaloQuadros,
      quadros: numero(v.nb_frames) ?? (extra.pacotes?.length || null),
      pixFmt,
      bitDepth: bitDepth(pixFmt, numero(v.bits_per_raw_sample)),
      cor,
      hdr: tipoHdr(cor, dolbyVision),
      dolbyVision,
      sideData: ((v.side_data_list as Record<string, unknown>[] | undefined) ?? [])
        .map((sd) => texto(sd.side_data_type))
        .filter((t): t is string => t !== null),
    },
    audio: a
      ? {
          indice: numero(a.index) ?? 0,
          codec: texto(a.codec_name) ?? 'desconhecido',
          taxaAmostragem: numero(a.sample_rate),
          canais: numero(a.channels),
          duracaoS: numero(a.duration),
        }
      : null,
  };
}

/** Só altura > largura conta como vertical (quadrado não é vertical). */
export function orientacao(largura: number, altura: number): Orientacao {
  if (altura > largura) return 'vertical';
  if (largura > altura) return 'horizontal';
  return 'quadrado';
}

/** HDR pelo transfer; sem tag, pela camada compatível do Dolby Vision. */
export function tipoHdr(cor: CorVideo, dv: DolbyVision | null): TipoHdr {
  if (cor.transfer === 'arib-std-b67') return 'hlg';
  if (cor.transfer === 'smpte2084') return 'pq';
  if (dv && !cor.transfer) {
    if (dv.compatibilidade === 4) return 'hlg';
    if (dv.compatibilidade === 1 || dv.compatibilidade === 6) return 'pq';
  }
  return null;
}

/** Capa de álbum (PNG/JPEG embutido) não é vídeo. */
function ehVideoReal(s: Record<string, unknown>): boolean {
  if (s.codec_type !== 'video') return false;
  const disp = s.disposition as Record<string, unknown> | undefined;
  return !(disp && disp.attached_pic === 1);
}

function lerRotacao(v: Record<string, unknown>): number {
  let graus: number | null = null;
  const lista = (v.side_data_list as Record<string, unknown>[] | undefined) ?? [];
  for (const sd of lista) {
    if (sd.side_data_type === 'Display Matrix') graus = numero(sd.rotation);
  }
  if (graus === null) {
    const tags = v.tags as Record<string, unknown> | undefined;
    graus = numero(tags?.rotate);
  }
  if (graus === null) return 0;
  const passo = Math.round(graus / 90) * 90;
  return ((passo % 360) + 360) % 360;
}

function lerDolbyVision(v: Record<string, unknown>): DolbyVision | null {
  const lista = (v.side_data_list as Record<string, unknown>[] | undefined) ?? [];
  const sd = lista.find((s) => s.side_data_type === 'DOVI configuration record');
  if (!sd) return null;
  return {
    perfil: numero(sd.dv_profile) ?? 0,
    nivel: numero(sd.dv_level),
    compatibilidade: numero(sd.dv_bl_signal_compatibility_id),
  };
}

function bitDepth(pixFmt: string | null, bitsRaw: number | null): number {
  const m = pixFmt?.match(/p(\d{2})(le|be)$/);
  if (m) return Number(m[1]);
  if (bitsRaw) return bitsRaw;
  return 8;
}

function calcularIntervalos(pacotes: Pacote[], timeBase: number): IntervaloQuadros | null {
  if (!timeBase) return null;
  const pts = pacotes
    .map((p) => p.pts)
    .filter((p): p is number => p !== null)
    .sort((x, y) => x - y);
  if (pts.length < 3) return null;
  const deltas: number[] = [];
  for (let i = 1; i < pts.length; i++) {
    const d = pts[i]! - pts[i - 1]!;
    if (d > 0) deltas.push(d);
  }
  if (deltas.length < 2) return null;
  const ordenados = [...deltas].sort((x, y) => x - y);
  return {
    minS: ordenados[0]! * timeBase,
    maxS: ordenados[ordenados.length - 1]! * timeBase,
    medianaS: ordenados[Math.floor(ordenados.length / 2)]! * timeBase,
  };
}

/**
 * VFR quando o intervalo entre quadros varia mais que o arredondamento da
 * base de tempo (2 ticks) e mais que 5% da mediana. Sem pacotes, compara o fps
 * nominal com o médio.
 */
export function ehVfr(
  intervalo: IntervaloQuadros | null,
  timeBase: number,
  fps: number,
  fpsMedio: number,
): boolean {
  if (intervalo) {
    const tolerancia = Math.max(2 * timeBase, 0.05 * intervalo.medianaS);
    return intervalo.maxS - intervalo.minS > tolerancia;
  }
  if (fps && fpsMedio) return Math.abs(fps - fpsMedio) / fps > 0.01;
  return false;
}

// ------------------------------------------------------------------ util

function texto(x: unknown): string | null {
  return typeof x === 'string' && x.trim() !== '' ? x : null;
}

function textoCor(x: unknown): string | null {
  const t = texto(x);
  return t && t !== 'unknown' && t !== 'reserved' ? t : null;
}

function numero(x: unknown): number | null {
  if (typeof x === 'number') return Number.isFinite(x) ? x : null;
  if (typeof x === 'string' && x.trim() !== '' && x !== 'N/A') {
    const n = Number(x);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function inteiro(x: string | undefined): number | null {
  if (x === undefined || x === '' || x === 'N/A') return null;
  const n = Number(x);
  return Number.isFinite(n) ? n : null;
}

/** `"30/1"` → 30; `"1:1"` → 1; inválido → 0. */
export function lerRazao(x: unknown): number {
  if (typeof x !== 'string') return 0;
  const m = x.match(/^(-?\d+(?:\.\d+)?)[/:](\d+(?:\.\d+)?)$/);
  if (!m) return numero(x) ?? 0;
  const den = Number(m[2]);
  return den ? Number(m[1]) / den : 0;
}
