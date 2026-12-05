// Análise de música (T11, D17): duração, loudness (EBU R128), curva de
// energia, BPM aproximado com confiança e viradas/drops, para o agente
// escolher e alinhar a trilha sem ouvir.
//
// Divisão:
// - `analisarArquivo(caminho)`: a única parte com processos. Um ffprobe
//   (streams, duração, tags) e um ffmpeg que, numa passada, mede o ebur128 e
//   decodifica o primeiro áudio em PCM float mono 11025 Hz num arquivo
//   temporário. Ambos com `-nostdin` e limite de tempo.
// - Funções puras (testáveis sem ffmpeg): `envoltoriaOnsets`, `estimarBpm`,
//   `energiaFina`, `curvaEnergia`, `detectarViradas`, `interpretarEbur128`,
//   `curvaLufs`, `nivelEnergia`, `analisarPcm` e `paraFaixa` (converte para o
//   formato de `som/catalogo.json`).
//
// Reuso: a ferramenta de catalogação do acervo (T12) chama `analisarArquivo`
// + `paraFaixa`; a música do usuário (`seueditor musica receber`) também.

import { mkdtempSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join } from 'node:path';
import type { Clima, Faixa, Licenca } from './catalogo.ts';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario } from './motor.ts';
import { slugificar } from './projeto.ts';

export const ANALISADOR = 'seueditor musica analisar';
export const VERSAO_ANALISADOR = '0.1.0';

/** Taxa do PCM analisado. Bumbo, caixa e chimbal cabem com folga abaixo de 5,5 kHz. */
export const TAXA_ANALISE = 11025;
/** Janela da curva de energia e da curva de LUFS (o pedido do T11: ~0,5 s). */
export const JANELA_CURVA_S = 0.5;
/** Abaixo disto a análise de andamento não é confiável o bastante para virar `bpm`. */
export const CONFIANCA_MINIMA_BPM = 0.35;

const FFT_N = 512;
const FFT_SALTO = 64; // 11025 / 64 = 172,27 quadros de onset por segundo
const PISO_DB = -90;
const BPM_MIN = 50;
const BPM_MAX = 220;

// ---------------------------------------------------------------- tipos

export type Virada = {
  /** Instante da mudança, em segundos desde o início do arquivo. */
  t: number;
  /** Diferença de energia entre os 2 s depois e os 2 s antes, em dB (positiva ao subir). */
  intensidadeDb: number;
  direcao: 'sobe' | 'desce';
};

export type Drop = {
  t: number;
  /** Salto de energia, em dB. */
  intensidadeDb: number;
};

export type AnaliseBpm = {
  /** Andamento confiável, ou `null` quando a confiança fica abaixo de `CONFIANCA_MINIMA_BPM`. */
  valor: number | null;
  /** Melhor estimativa, mesmo sem confiança (para depuração e curadoria). */
  estimado: number | null;
  /** 0 a 1: clareza do pulso (autocorrelação da envoltória de onsets nos múltiplos do período). */
  confianca: number;
  /** Outras leituras plausíveis (dobro, metade, 3/2...), da mais forte para a mais fraca. */
  candidatos: { bpm: number; forca: number }[];
};

export type AnalisePcm = {
  duracaoS: number;
  bpm: AnaliseBpm;
  /** Energia RMS em dBFS por janela de `JANELA_CURVA_S` (−90 = silêncio). */
  energiaDb: number[];
  viradas: Virada[];
  drops: Drop[];
  /** O drop de maior salto, ou `null`. */
  dropPrincipal: Drop | null;
  /** 1 a 5, estimativa provisória (a curadoria pode corrigir). */
  nivelEnergia: 1 | 2 | 3 | 4 | 5;
};

export type Loudness = {
  integradoLufs: number;
  picoDbtp: number;
  lraLu: number;
  /** LUFS momentâneo (400 ms) médio por janela de `JANELA_CURVA_S`, de −70 a 0. */
  curvaLufs: number[];
};

export type MetadadosArquivo = {
  titulo: string | null;
  artista: string | null;
  formato: string;
  codec: string;
  canais: number;
  taxaHz: number;
  temVideo: boolean;
};

export type AnaliseMusica = {
  analisador: string;
  versao: string;
  geradoEm: string;
  arquivo: string;
  bytes: number;
  duracaoS: number;
  metadados: MetadadosArquivo;
  loudness: Loudness;
  energia: { janelaS: number; db: number[]; lufs: number[]; nivel: 1 | 2 | 3 | 4 | 5 };
  bpm: AnaliseBpm;
  viradas: Virada[];
  drops: Drop[];
  dropPrincipal: Drop | null;
  /** Tempo de análise (ffmpeg + TS), em segundos. */
  tempoS: number;
};

// ---------------------------------------------------------------- utilidades

const arred = (v: number, casas = 2) => {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
};
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const paraDb = (potencia: number) => (potencia > 1e-9 ? 10 * Math.log10(potencia) : PISO_DB);

function mediana(v: ArrayLike<number>): number {
  const a = Array.from(v).sort((x, y) => x - y);
  if (!a.length) return 0;
  const m = a.length >> 1;
  return a.length % 2 ? a[m]! : (a[m - 1]! + a[m]!) / 2;
}

function percentil(v: ArrayLike<number>, p: number): number {
  const a = Array.from(v).sort((x, y) => x - y);
  if (!a.length) return 0;
  return a[Math.min(a.length - 1, Math.max(0, Math.round((p / 100) * (a.length - 1))))]!;
}

/** FFT radix-2 iterativa, no lugar. `n` potência de 2. */
function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      let t = re[i]!;
      re[i] = re[j]!;
      re[j] = t;
      t = im[i]!;
      im[i] = im[j]!;
      im[j] = t;
    }
  }
  for (let tam = 2; tam <= n; tam <<= 1) {
    const ang = (-2 * Math.PI) / tam;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += tam) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < tam / 2; k++) {
        const a = i + k;
        const b = a + tam / 2;
        const xr = re[b]! * cr - im[b]! * ci;
        const xi = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - xr;
        im[b] = im[a]! - xi;
        re[a] = re[a]! + xr;
        im[a] = im[a]! + xi;
        const t = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = t;
      }
    }
  }
}

// ---------------------------------------------------------------- onsets e BPM

/**
 * Envoltória de onsets: fluxo espectral com compressão logarítmica,
 * retificado, menos a média local (~0,4 s) e retificado de novo.
 * Devolve um valor por salto (`taxa / FFT_SALTO` por segundo).
 */
export function envoltoriaOnsets(amostras: Float32Array, taxa: number): { valores: Float64Array; fps: number } {
  const fps = taxa / FFT_SALTO;
  const quadros = Math.max(0, Math.floor((amostras.length - FFT_N) / FFT_SALTO) + 1);
  const bins = FFT_N / 2;
  const janela = new Float64Array(FFT_N);
  for (let i = 0; i < FFT_N; i++) janela[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / FFT_N);
  const re = new Float64Array(FFT_N);
  const im = new Float64Array(FFT_N);
  let anterior = new Float64Array(bins);
  let atual = new Float64Array(bins);
  const fluxo = new Float64Array(quadros);
  for (let q = 0; q < quadros; q++) {
    const ini = q * FFT_SALTO;
    for (let i = 0; i < FFT_N; i++) {
      re[i] = amostras[ini + i]! * janela[i]!;
      im[i] = 0;
    }
    fft(re, im);
    let soma = 0;
    for (let k = 1; k < bins; k++) {
      const mag = Math.log1p(100 * Math.hypot(re[k]!, im[k]!));
      atual[k] = mag;
      if (q > 0) {
        const d = mag - anterior[k]!;
        if (d > 0) soma += d;
      }
    }
    fluxo[q] = soma;
    const t = anterior;
    anterior = atual;
    atual = t;
  }
  // Tira a média local (remove a tendência de seções mais cheias).
  const meio = Math.max(1, Math.round(0.2 * fps));
  const acum = new Float64Array(quadros + 1);
  for (let i = 0; i < quadros; i++) acum[i + 1] = acum[i]! + fluxo[i]!;
  const valores = new Float64Array(quadros);
  for (let i = 0; i < quadros; i++) {
    const a = Math.max(0, i - meio);
    const b = Math.min(quadros, i + meio + 1);
    const m = (acum[b]! - acum[a]!) / (b - a);
    valores[i] = Math.max(0, fluxo[i]! - m);
  }
  return { valores, fps };
}

/** Autocorrelação normalizada (ac[0] = 1) da série sem média, até `maxLag`. */
export function autocorrelacao(v: ArrayLike<number>, maxLag: number): Float64Array {
  const n = v.length;
  let media = 0;
  for (let i = 0; i < n; i++) media += v[i]!;
  media = n ? media / n : 0;
  const x = new Float64Array(n);
  for (let i = 0; i < n; i++) x[i] = v[i]! - media;
  const ac = new Float64Array(maxLag + 1);
  for (let lag = 0; lag <= maxLag && lag < n; lag++) {
    let s = 0;
    for (let i = 0; i + lag < n; i++) s += x[i]! * x[i + lag]!;
    // Compensa a sobreposição menor nos lags grandes.
    ac[lag] = (s / (n - lag)) * n;
  }
  const zero = ac[0]! || 1;
  for (let i = 0; i <= maxLag; i++) ac[i] = ac[i]! / zero;
  return ac;
}

/** Valor e posição (com interpolação parabólica) do máximo de `ac` em [a, b]. */
function picoEntre(ac: Float64Array, a: number, b: number): { pos: number; valor: number } {
  const ini = Math.max(1, Math.floor(a));
  const fim = Math.min(ac.length - 2, Math.ceil(b));
  let melhor = ini;
  for (let i = ini; i <= fim; i++) if (ac[i]! > ac[melhor]!) melhor = i;
  const y0 = ac[melhor - 1]!;
  const y1 = ac[melhor]!;
  const y2 = ac[melhor + 1]!;
  const den = y0 - 2 * y1 + y2;
  const desloc = den < 0 ? limitar((0.5 * (y0 - y2)) / den, -0.5, 0.5) : 0;
  return { pos: melhor + desloc, valor: y1 - 0.25 * (y0 - y2) * desloc };
}

const MULTIPLOS = [1, 2, 3, 4] as const;

/**
 * Estima o andamento a partir da envoltória de onsets.
 *
 * Para cada período candidato (50–220 BPM), soma a autocorrelação nos
 * múltiplos 1–4 do período (um "pente"): o pulso verdadeiro aparece em todos.
 * Uma preferência suave (log-normal em torno de 120 BPM, 1 oitava) escolhe
 * entre dobro e metade. O período é refinado pelos picos interpolados nos
 * múltiplos. A confiança é o pente médio no período escolhido menos a
 * mediana do pente em todos os períodos, reescalada para 0–1.
 */
export function estimarBpm(onsets: ArrayLike<number>, fps: number): AnaliseBpm {
  const vazio: AnaliseBpm = { valor: null, estimado: null, confianca: 0, candidatos: [] };
  const lagMin = Math.floor((60 * fps) / BPM_MAX);
  const lagMax = Math.ceil((60 * fps) / BPM_MIN);
  const maxLag = lagMax * MULTIPLOS[MULTIPLOS.length - 1]! + 2;
  if (onsets.length < maxLag * 1.5) return vazio;
  let energia = 0;
  for (let i = 0; i < onsets.length; i++) energia += onsets[i]!;
  if (energia <= 1e-9) return vazio;

  const ac = autocorrelacao(onsets, maxLag);
  const pente = new Float64Array(lagMax + 1);
  for (let lag = lagMin; lag <= lagMax; lag++) {
    let s = 0;
    for (const k of MULTIPLOS) s += picoEntre(ac, k * lag - k * 0.5, k * lag + k * 0.5).valor;
    pente[lag] = s / MULTIPLOS.length;
  }
  const preferencia = (lag: number) => {
    const bpm = (60 * fps) / lag;
    const oit = Math.log2(bpm / 120);
    return Math.exp(-0.5 * oit * oit);
  };

  // Máximos locais do pente, ponderados pela preferência.
  const picos: { lag: number; forca: number; pente: number }[] = [];
  for (let lag = lagMin + 1; lag < lagMax; lag++) {
    if (pente[lag]! >= pente[lag - 1]! && pente[lag]! >= pente[lag + 1]! && pente[lag]! > 0) {
      picos.push({ lag, forca: pente[lag]! * preferencia(lag), pente: pente[lag]! });
    }
  }
  if (!picos.length) return vazio;
  picos.sort((a, b) => b.forca - a.forca);
  const escolhido = picos[0]!;

  // Refinamento: período estimado por cada múltiplo, ponderado pelo pico.
  let somaP = 0;
  let somaW = 0;
  for (const k of MULTIPLOS) {
    const p = picoEntre(ac, k * escolhido.lag - k, k * escolhido.lag + k);
    if (p.valor <= 0) continue;
    somaP += (p.pos / k) * p.valor * k;
    somaW += p.valor * k;
  }
  const periodo = somaW > 0 ? somaP / somaW : escolhido.lag;
  const estimado = arred((60 * fps) / periodo, 1);

  const fundo = mediana(Array.from(pente.subarray(lagMin, lagMax + 1)));
  const confianca = arred(limitar((escolhido.pente - fundo) / 0.25, 0, 1), 2);

  const candidatos: { bpm: number; forca: number }[] = [];
  for (const p of picos) {
    const bpm = arred((60 * fps) / p.lag, 1);
    if (candidatos.some((c) => Math.abs(c.bpm - bpm) / bpm < 0.04)) continue;
    candidatos.push({ bpm, forca: arred(p.forca, 3) });
    if (candidatos.length === 4) break;
  }
  const valorFinal = confianca >= CONFIANCA_MINIMA_BPM ? limitar(Math.round(estimado * 10) / 10, 40, 240) : null;
  return { valor: valorFinal, estimado, confianca, candidatos };
}

// ---------------------------------------------------------------- energia, viradas e drops

/** Passo da energia fina usada para localizar viradas (s). */
export const PASSO_FINO_S = 0.05;

/** Corte do passa-baixa usado para achar drops (entrada de bumbo e baixo). */
export const CORTE_GRAVES_HZ = 150;

/** Passa-baixa de 4ª ordem (dois biquads RBJ, Q = 0,707). */
export function passaBaixa(amostras: Float32Array, taxa: number, corteHz: number): Float32Array {
  const w0 = (2 * Math.PI * corteHz) / taxa;
  const alfa = Math.sin(w0) / (2 * Math.SQRT1_2);
  const cos = Math.cos(w0);
  const a0 = 1 + alfa;
  const b0 = (1 - cos) / 2 / a0;
  const b1 = (1 - cos) / a0;
  const a1 = (-2 * cos) / a0;
  const a2 = (1 - alfa) / a0;
  let entrada = amostras;
  for (let passada = 0; passada < 2; passada++) {
    const saida = new Float32Array(entrada.length);
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (let i = 0; i < entrada.length; i++) {
      const x = entrada[i]!;
      const y = b0 * x + b1 * x1 + b0 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = x;
      y2 = y1;
      y1 = y;
      saida[i] = y;
    }
    entrada = saida;
  }
  return entrada;
}

/** Potência média (linear) por passo de `PASSO_FINO_S`. */
export function energiaFina(amostras: Float32Array, taxa: number): Float64Array {
  const passo = Math.max(1, Math.round(PASSO_FINO_S * taxa));
  const n = Math.ceil(amostras.length / passo);
  const p = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const a = i * passo;
    const b = Math.min(amostras.length, a + passo);
    let s = 0;
    for (let j = a; j < b; j++) s += amostras[j]! * amostras[j]!;
    p[i] = b > a ? s / (b - a) : 0;
  }
  return p;
}

/** Curva em dBFS (RMS) por janela de `janelaS`, a partir da energia fina. */
export function curvaEnergia(potenciaFina: ArrayLike<number>, duracaoS: number, janelaS = JANELA_CURVA_S): number[] {
  const n = Math.max(1, Math.ceil(duracaoS / janelaS - 1e-9));
  const porJanela = janelaS / PASSO_FINO_S;
  const curva: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = Math.round(i * porJanela);
    const b = Math.min(potenciaFina.length, Math.round((i + 1) * porJanela));
    let s = 0;
    for (let j = a; j < b; j++) s += potenciaFina[j]!;
    curva.push(arred(b > a ? paraDb(s / (b - a)) : PISO_DB, 1));
  }
  return curva;
}

export type OpcoesViradas = {
  /** Lado de cada janela de comparação (s). Padrão 2. */
  ladoS?: number;
  /** Salto mínimo para contar como virada (dB). Padrão 4. */
  minimoDb?: number;
  /** Salto mínimo para um drop (dB). Padrão 5. */
  minimoDropDb?: number;
  /** Separação mínima entre viradas (s). Padrão 2. */
  separacaoS?: number;
};

/**
 * Viradas e drops a partir da energia fina.
 *
 * Em cada instante, compara a potência média dos `ladoS` seguintes com a dos
 * `ladoS` anteriores (em dB). Os máximos locais de |diferença| acima de
 * `minimoDb` (4 dB), separados por `separacaoS`, são viradas. Um drop é uma virada
 * para cima de pelo menos `minimoDropDb` que chega perto do trecho mais alto
 * da faixa (até 4 dB abaixo do percentil 90 da energia em janelas de `ladoS`).
 */
export function detectarViradas(potenciaFina: ArrayLike<number>, opcoes: OpcoesViradas = {}): { viradas: Virada[]; drops: Drop[] } {
  const ladoS = opcoes.ladoS ?? 2;
  const minimoDb = opcoes.minimoDb ?? 4;
  const minimoDropDb = opcoes.minimoDropDb ?? 5;
  const separacaoS = opcoes.separacaoS ?? 2;
  const n = potenciaFina.length;
  const lado = Math.round(ladoS / PASSO_FINO_S);
  if (n < 2 * lado + 1) return { viradas: [], drops: [] };
  const acum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) acum[i + 1] = acum[i]! + potenciaFina[i]!;
  const media = (a: number, b: number) => (acum[b]! - acum[a]!) / (b - a);

  const dif = new Float64Array(n);
  const depois = new Float64Array(n);
  for (let i = lado; i <= n - lado; i++) {
    const antes = paraDb(media(i - lado, i));
    const dep = paraDb(media(i, i + lado));
    dif[i] = dep - antes;
    depois[i] = dep;
  }
  const niveis: number[] = [];
  for (let i = 0; i + lado <= n; i += lado) niveis.push(paraDb(media(i, i + lado)));
  const alto = percentil(niveis, 90);

  const sep = Math.round(separacaoS / PASSO_FINO_S);
  const candidatos: number[] = [];
  for (let i = lado; i <= n - lado; i++) {
    const v = Math.abs(dif[i]!);
    if (v < minimoDb) continue;
    let maximo = true;
    for (let j = Math.max(lado, i - sep); j <= Math.min(n - lado, i + sep); j++) {
      const w = Math.abs(dif[j]!);
      if (w > v || (w === v && j < i)) {
        maximo = false;
        break;
      }
    }
    if (maximo) candidatos.push(i);
  }
  // Refinamento: a janela de 2 s acha a mudança de seção, mas o máximo dela
  // varia com a posição das batidas. O instante final é a subida (ou descida)
  // mais forte entre janelas curtas (0,3 s), de 1 s antes a 0,5 s depois.
  const curto = Math.max(1, Math.round(0.3 / PASSO_FINO_S));
  const refinar = (i: number): number => {
    const sinal = dif[i]! > 0 ? 1 : -1;
    let melhor = i;
    let valor = -Infinity;
    const a = Math.max(curto, i - Math.round(1 / PASSO_FINO_S));
    const b = Math.min(n - curto, i + Math.round(0.5 / PASSO_FINO_S));
    for (let j = a; j <= b; j++) {
      const v = sinal * (paraDb(media(j, j + curto)) - paraDb(media(j - curto, j)));
      if (v > valor) {
        valor = v;
        melhor = j;
      }
    }
    return melhor;
  };
  const viradas: Virada[] = candidatos.map((i) => ({
    t: arred(refinar(i) * PASSO_FINO_S, 2),
    intensidadeDb: arred(dif[i]!, 1),
    direcao: dif[i]! > 0 ? 'sobe' : 'desce',
  }));
  const drops: Drop[] = candidatos
    .filter((i) => dif[i]! >= minimoDropDb && depois[i]! >= alto - 4)
    .map((i) => ({ t: arred(refinar(i) * PASSO_FINO_S, 2), intensidadeDb: arred(dif[i]!, 1) }));
  return { viradas, drops };
}

/**
 * Nível de energia de 1 a 5 (provisório, a curadoria corrige): sem pulso
 * confiável fica em 1–2; com pulso, sobe com o andamento (dobrado/reduzido
 * para 80–160) e com a fração do tempo perto do trecho mais alto.
 */
export function nivelEnergia(bpm: AnaliseBpm, energiaDb: readonly number[]): 1 | 2 | 3 | 4 | 5 {
  const alto = percentil(energiaDb, 90);
  const cheio = energiaDb.length ? energiaDb.filter((v) => v >= alto - 6).length / energiaDb.length : 0;
  if (bpm.valor === null) return cheio > 0.6 && alto > -30 ? 2 : 1;
  let b = bpm.valor;
  while (b < 80) b *= 2;
  while (b >= 160) b /= 2;
  const fatorTempo = limitar((b - 80) / 60, 0, 1);
  const nivel = 2 + Math.round(3 * (0.5 * fatorTempo + 0.5 * cheio));
  return limitar(nivel, 2, 5) as 2 | 3 | 4 | 5;
}

/** Análise completa de um PCM mono (só TS, sem processos). */
export function analisarPcm(amostras: Float32Array, taxa: number): AnalisePcm {
  const duracaoS = amostras.length / taxa;
  const { valores, fps } = envoltoriaOnsets(amostras, taxa);
  const bpm = estimarBpm(valores, fps);
  const fina = energiaFina(amostras, taxa);
  const energiaDb = curvaEnergia(fina, duracaoS);
  const { viradas, drops: dropsCheios } = detectarViradas(fina);
  // Drops pela entrada dos graves (uma subida de ruído antes do drop engana a
  // energia cheia); sem graves na faixa, vale a energia cheia.
  const graves = energiaFina(passaBaixa(amostras, taxa, CORTE_GRAVES_HZ), taxa);
  const temGraves = paraDb(percentil(graves, 90)) > -50;
  const drops = temGraves ? detectarViradas(graves, { minimoDropDb: 6 }).drops : dropsCheios;
  // Todo drop também é uma virada (a subida antes dele pode ter ocupado a vez).
  for (const d of drops) {
    if (!viradas.some((v) => Math.abs(v.t - d.t) < 0.5)) viradas.push({ t: d.t, intensidadeDb: d.intensidadeDb, direcao: 'sobe' });
  }
  viradas.sort((a, b) => a.t - b.t);
  const dropPrincipal = drops.reduce<Drop | null>((m, d) => (!m || d.intensidadeDb > m.intensidadeDb ? d : m), null);
  return { duracaoS, bpm, energiaDb, viradas, drops, dropPrincipal, nivelEnergia: nivelEnergia(bpm, energiaDb) };
}

// ---------------------------------------------------------------- ebur128

export type Ebur128 = {
  /** `[t, M]`: LUFS momentâneo a cada 100 ms. */
  momentaneo: [number, number][];
  integradoLufs: number | null;
  lraLu: number | null;
  picoDbtp: number | null;
};

/** Lê o stderr do filtro `ebur128=peak=true` (registro por quadro + resumo). */
export function interpretarEbur128(stderr: string): Ebur128 {
  const momentaneo: [number, number][] = [];
  const reQuadro = /t:\s*([\d.]+)\s+TARGET:.*?M:\s*(-?[\d.]+|-?inf|nan)/;
  for (const linha of stderr.split('\n')) {
    const m = reQuadro.exec(linha);
    if (m) {
      const v = Number(m[2]);
      momentaneo.push([Number(m[1]), Number.isFinite(v) ? v : -120]);
    }
  }
  const resumo = stderr.slice(stderr.lastIndexOf('Summary:'));
  const num = (re: RegExp) => {
    const m = re.exec(resumo);
    if (!m) return null;
    const v = Number(m[1]);
    return Number.isFinite(v) ? v : m[1]!.includes('-inf') ? -Infinity : null;
  };
  return {
    momentaneo,
    integradoLufs: stderr.includes('Summary:') ? num(/I:\s*(-?[\d.]+|-inf)\s*LUFS/) : null,
    lraLu: stderr.includes('Summary:') ? num(/LRA:\s*(-?[\d.]+)\s*LU/) : null,
    picoDbtp: stderr.includes('Summary:') ? num(/Peak:\s*(-?[\d.]+|-inf)\s*dBFS/) : null,
  };
}

/** Curva de LUFS por janela: média de potência dos momentâneos que caem em cada janela, presa em [−70, 0]. */
export function curvaLufs(momentaneo: readonly [number, number][], duracaoS: number, janelaS = JANELA_CURVA_S): number[] {
  const n = Math.max(1, Math.ceil(duracaoS / janelaS - 1e-9));
  const soma = new Float64Array(n);
  const cont = new Uint32Array(n);
  for (const [t, m] of momentaneo) {
    const i = Math.min(n - 1, Math.max(0, Math.ceil(t / janelaS - 1e-6) - 1));
    soma[i] = soma[i]! + 10 ** (m / 10);
    cont[i] = cont[i]! + 1;
  }
  const curva: number[] = [];
  let ultimo = -70;
  for (let i = 0; i < n; i++) {
    if (cont[i]) ultimo = arred(limitar(10 * Math.log10(soma[i]! / cont[i]! || 1e-12), -70, 0), 1);
    curva.push(ultimo);
  }
  return curva;
}

// ---------------------------------------------------------------- arquivo (processos)

/** Extensões aceitas sem aviso: áudio comum e vídeos (usa o primeiro áudio). */
export const EXTENSOES_AUDIO = ['.mp3', '.m4a', '.aac', '.wav', '.aif', '.aiff', '.flac', '.ogg', '.opus'];
export const EXTENSOES_VIDEO = ['.mp4', '.mov', '.m4v', '.webm', '.mkv'];

type ProbeAudio = { duracaoS: number; metadados: MetadadosArquivo };

async function sondarAudio(caminho: string): Promise<ProbeAudio> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-show_format', '-show_streams', '-of', 'json', caminho], { timeoutMs: 30_000 });
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('audio-ilegivel', `Não consegui ler "${basename(caminho)}" como áudio ou vídeo.`, {
      dica: 'Envie a música em MP3, M4A, AAC ou WAV (ou um vídeo com som).',
      detalhes: { arquivo: caminho, stderr: r.stderr.slice(-500), sinal: r.sinal },
    });
  }
  type Stream = { codec_type?: string; codec_name?: string; channels?: number; sample_rate?: string; duration?: string; disposition?: { attached_pic?: number }; tags?: Record<string, string> };
  type Json = { streams?: Stream[]; format?: { duration?: string; format_name?: string; tags?: Record<string, string> } };
  let j: Json;
  try {
    j = JSON.parse(r.stdout) as Json;
  } catch {
    throw new ErroSeuEditor('audio-ilegivel', `O ffprobe não descreveu "${basename(caminho)}".`, { detalhes: { arquivo: caminho } });
  }
  const streams = j.streams ?? [];
  const audio = streams.find((s) => s.codec_type === 'audio');
  if (!audio) {
    throw new ErroSeuEditor('sem-audio', `O arquivo "${basename(caminho)}" não tem áudio.`, {
      dica: 'Envie o arquivo da música (MP3, M4A, AAC ou WAV) ou um vídeo com som.',
      detalhes: { arquivo: caminho },
    });
  }
  const duracaoS = Number(j.format?.duration ?? audio.duration);
  const tag = (nome: string): string | null => {
    for (const fonte of [j.format?.tags, audio.tags]) {
      if (!fonte) continue;
      for (const [k, v] of Object.entries(fonte)) if (k.toLowerCase() === nome && v.trim()) return v.trim();
    }
    return null;
  };
  return {
    duracaoS: Number.isFinite(duracaoS) ? duracaoS : 0,
    metadados: {
      titulo: tag('title'),
      artista: tag('artist'),
      formato: j.format?.format_name ?? '',
      codec: audio.codec_name ?? '',
      canais: audio.channels ?? 0,
      taxaHz: Number(audio.sample_rate ?? 0),
      temVideo: streams.some((s) => s.codec_type === 'video' && !s.disposition?.attached_pic),
    },
  };
}

export type OpcoesAnalise = {
  /** Pasta para o PCM temporário (padrão: temp do sistema). Apagada no fim. */
  pastaTemporaria?: string;
};

/**
 * Analisa um arquivo de áudio (mp3, m4a/aac, wav...) ou o primeiro áudio de
 * um vídeo. Lança `arquivo-inexistente`, `sem-audio`, `audio-ilegivel`,
 * `audio-curto`, `falha-decodificar` ou `tempo-esgotado`.
 */
export async function analisarArquivo(caminho: string, opcoes: OpcoesAnalise = {}): Promise<AnaliseMusica> {
  const inicio = performance.now();
  let bytes: number;
  try {
    const st = statSync(caminho);
    if (!st.isFile()) throw new Error('não é arquivo');
    bytes = st.size;
  } catch {
    throw new ErroSeuEditor('arquivo-inexistente', `Não encontrei o arquivo "${caminho}".`, {
      dica: 'Confira o caminho (use o caminho completo, entre aspas se tiver espaços).',
      detalhes: { arquivo: caminho },
    });
  }
  const probe = await sondarAudio(caminho);

  const temp = mkdtempSync(join(opcoes.pastaTemporaria ?? tmpdir(), 'seueditor-musica-'));
  const pcm = join(temp, 'analise.f32');
  try {
    // ~0,5 s por minuto de áudio no M4; o limite é largo, só para não travar.
    const timeoutMs = 60_000 + Math.max(0, probe.duracaoS) * 1000;
    const filtro =
      '[0:a:0]asplit=2[l][p];' +
      '[l]ebur128=peak=true[lo];' +
      `[p]aformat=channel_layouts=mono,aresample=${TAXA_ANALISE},aformat=sample_fmts=flt[po]`;
    const r = await executarBinario(
      'ffmpeg',
      ['-nostdin', '-hide_banner', '-nostats', '-i', caminho, '-filter_complex', filtro, '-map', '[lo]', '-f', 'null', '-', '-map', '[po]', '-f', 'f32le', '-y', pcm],
      { timeoutMs },
    );
    if (r.sinal) {
      throw new ErroSeuEditor('tempo-esgotado', `A análise de "${basename(caminho)}" passou do limite de ${Math.round(timeoutMs / 1000)} s.`, {
        dica: 'Tente converter a música para MP3 ou WAV e analise de novo.',
        detalhes: { arquivo: caminho, sinal: r.sinal },
      });
    }
    if (r.codigo !== 0) {
      throw new ErroSeuEditor('falha-decodificar', `Não consegui decodificar o áudio de "${basename(caminho)}".`, {
        dica: 'O arquivo pode estar corrompido. Exporte a música de novo em MP3 ou WAV.',
        detalhes: { arquivo: caminho, stderr: r.stderr.slice(-800) },
      });
    }
    const buf = readFileSync(pcm);
    const amostras = new Float32Array(buf.buffer, buf.byteOffset, Math.floor(buf.byteLength / 4));
    const duracaoS = amostras.length / TAXA_ANALISE;
    if (duracaoS < 1) {
      throw new ErroSeuEditor('audio-curto', `O áudio de "${basename(caminho)}" tem menos de 1 s (${duracaoS.toFixed(2)} s).`, {
        dica: 'Envie a música inteira.',
        detalhes: { arquivo: caminho, duracaoS },
      });
    }
    const pcmA = analisarPcm(amostras, TAXA_ANALISE);
    const eb = interpretarEbur128(r.stderr);
    const lim = (v: number | null, a: number, b: number) => arred(limitar(v === null || !Number.isFinite(v) ? a : v, a, b), 1);
    const loudness: Loudness = {
      integradoLufs: lim(eb.integradoLufs, -70, 0),
      picoDbtp: lim(eb.picoDbtp, -70, 6),
      lraLu: lim(eb.lraLu, 0, 100),
      curvaLufs: curvaLufs(eb.momentaneo, duracaoS),
    };
    return {
      analisador: ANALISADOR,
      versao: VERSAO_ANALISADOR,
      geradoEm: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      arquivo: caminho,
      bytes,
      duracaoS: arred(duracaoS, 3),
      metadados: probe.metadados,
      loudness,
      energia: { janelaS: JANELA_CURVA_S, db: pcmA.energiaDb, lufs: loudness.curvaLufs, nivel: pcmA.nivelEnergia },
      bpm: pcmA.bpm,
      viradas: pcmA.viradas,
      drops: pcmA.drops,
      dropPrincipal: pcmA.dropPrincipal,
      tempoS: arred((performance.now() - inicio) / 1000, 2),
    };
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- formato do catálogo

export type DadosFaixa = {
  /** Padrão: slug do título (ou do nome do arquivo). Na música do usuário, prefixado com `usuario-`. */
  id?: string;
  titulo?: string;
  artista?: string;
  /** Caminho gravado em `arquivo` (relativo à pasta do JSON que descreve a faixa, ou absoluto). */
  arquivo: string;
  origem: 'acervo' | 'usuario';
  /** Campos da curadoria (T12) ou do agente. Vazio na música do usuário até alguém preencher. */
  clima?: Clima[];
  energia?: 1 | 2 | 3 | 4 | 5;
  licenca?: Licenca;
  fonte?: string;
  notas?: string;
};

/**
 * Converte a análise para uma faixa no formato de `som/catalogo.json`
 * (valide com `validarFaixa` de `catalogo.ts`). `viradas_s` traz todas as
 * viradas; `drops_s`, os drops; `bpm` é `null` sem pulso confiável.
 */
export function paraFaixa(a: AnaliseMusica, d: DadosFaixa): Faixa {
  const nomeArquivo = basename(a.arquivo, extname(a.arquivo));
  const titulo = d.titulo ?? a.metadados.titulo ?? nomeArquivo;
  const base = slugificar(d.id ?? titulo) || slugificar(nomeArquivo) || 'faixa';
  const id = d.id ? slugificar(d.id) : d.origem === 'usuario' ? `usuario-${base}`.slice(0, 64).replace(/-+$/, '') : base;
  const faixa: Faixa = {
    id,
    titulo,
    artista: d.artista ?? a.metadados.artista ?? 'Desconhecido',
    arquivo: d.arquivo,
    origem: d.origem,
    clima: d.clima ?? [],
    energia: d.energia ?? a.energia.nivel,
    bpm: a.bpm.valor,
    duracao_s: arred(a.duracaoS, 2),
    viradas_s: a.viradas.map((v) => v.t),
    drops_s: a.drops.map((x) => x.t),
    loudness: {
      integrado_lufs: a.loudness.integradoLufs,
      pico_dbtp: a.loudness.picoDbtp,
      lra_lu: a.loudness.lraLu,
      curva: { janela_s: a.energia.janelaS, lufs: a.loudness.curvaLufs },
    },
    analise: { analisador: a.analisador, versao: a.versao, gerado_em: a.geradoEm, revisado_a_mao: false },
  };
  if (d.licenca) faixa.licenca = d.licenca;
  if (d.fonte) faixa.fonte = d.fonte;
  if (d.notas) faixa.notas = d.notas;
  return faixa;
}
