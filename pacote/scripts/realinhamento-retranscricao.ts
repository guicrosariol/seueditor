// Realinhamento da transcrição pela re-transcrição do áudio cortado.
//
// O whisper às vezes devolve várias palavras seguidas com duração zero, todas
// no mesmo instante (ex.: "Esse é o vídeo que eu gravei e esse" inteiro em
// 6,00 s), errando o tempo em até ~1 s; a legenda sai fora de sincronia. O
// `cortes conferir` re-transcreve o áudio editado, clipe a clipe
// (`trabalho/cortes/retranscricao-<clipe>.whisper.json`, em tempo editado a
// partir do primeiro trecho do clipe), e nessa segunda passada os tempos
// quase sempre vêm certos. Aqui:
//   1. os tokens da re-transcrição viram palavras (`agruparPalavras`), com o
//      realinhamento às pausas do próprio áudio editado, e as palavras de
//      duração quase zero são estendidas até a seguinte;
//   2. as palavras mantidas na timeline são alinhadas por texto (LCS sobre o
//      texto normalizado, tolerando trocas parecidas como Cloud/Claude);
//   3. o tempo editado vira tempo original pelos `timeline.trechos` (sem
//      atravessar uma junção);
//   4. só troca a palavra com desvio > `desvioMinS` ou duração quase zero, e
//      no fim garante ordem e nenhuma sobreposição.
//
// Tudo aqui é puro (sem motor); o comando é `transcricao realinhar`.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { arred, normalizarPalavra, type Timeline, type Trecho } from './cortes.ts';
import { agruparPalavras, detectarSilencios, envoltoriaRms, lerSaidaWhisper, lerWav, realinharPalavras, type Palavra } from './transcricao.ts';

export type PalavraTempo = { texto: string; inicio: number; fim: number };

/** Abaixo disto (s) a palavra da re-transcrição é estendida até a seguinte. */
export const DURACAO_MIN_RETRANSCRICAO_S = 0.06;
/** Teto da extensão de uma palavra curta da re-transcrição (s). */
export const EXTENSAO_MAX_S = 0.6;
/** Teto da duração de uma palavra trocada (s). */
export const DURACAO_MAX_S = 1.2;

export type OpcoesRealinharPorRetranscricao = {
  /** Só troca palavras cujo início muda mais que isto (s). Padrão 0,25. */
  desvioMinS?: number;
  /** Palavras com duração abaixo disto (s) são trocadas mesmo com desvio pequeno. Padrão 0,05. */
  duracaoQuaseZeroS?: number;
  /** Desvio acima disto (s) é tido como alinhamento errado e ignorado. Padrão 5. */
  desvioMaxS?: number;
};

/**
 * Palavras da re-transcrição a partir do JSON cru do whisper (e do WAV, para
 * o realinhamento às pausas, como no `transcrever`). Palavras de duração
 * quase zero são estendidas até o início da seguinte (no máximo
 * `EXTENSAO_MAX_S`). Tempos como no arquivo (relativos ao WAV re-transcrito).
 */
export function palavrasDaRetranscricao(json: Buffer | string, wav?: Buffer): PalavraTempo[] {
  let palavras = agruparPalavras(lerSaidaWhisper(json).segmentos).filter((p) => normalizarPalavra(p.texto));
  if (wav) {
    const { taxa, amostras } = lerWav(wav);
    palavras = realinharPalavras(palavras, detectarSilencios(envoltoriaRms(amostras, taxa)).silencios).palavras;
  }
  return estenderCurtas(palavras.map((p) => ({ texto: p.texto, inicio: p.inicio, fim: p.fim })));
}

/** Estende as palavras de duração < `DURACAO_MIN_RETRANSCRICAO_S` até a seguinte. */
export function estenderCurtas(palavras: PalavraTempo[]): PalavraTempo[] {
  const out = palavras.map((p) => ({ ...p }));
  for (let k = 0; k < out.length; k++) {
    const w = out[k]!;
    if (w.fim - w.inicio >= DURACAO_MIN_RETRANSCRICAO_S) continue;
    const nx = out[k + 1];
    w.fim = nx ? Math.max(w.fim, Math.min(nx.inicio, w.inicio + EXTENSAO_MAX_S)) : w.inicio + 0.3;
    if (w.fim - w.inicio < DURACAO_MIN_RETRANSCRICAO_S) w.fim = w.inicio + DURACAO_MIN_RETRANSCRICAO_S;
    w.fim = arred(w.fim, 3);
  }
  return out;
}

function levenshtein(a: string, b: string): number {
  const ant = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    let diag = ant[0]!;
    ant[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const t = ant[j]!;
      ant[j] = Math.min(ant[j]! + 1, ant[j - 1]! + 1, diag + (a[i - 1] === b[j - 1] ? 0 : 1));
      diag = t;
    }
  }
  return ant[b.length]!;
}

/**
 * Peso do par no alinhamento: 3 se iguais (normalizados), 2 se parecidos
 * (≥ 4 letras e até um terço de diferença: Cloud/Claude, Repare/Repara), 0 se não.
 */
export function pesoPar(a: string, b: string): number {
  if (!a || !b) return 0;
  if (a === b) return 3;
  const maior = Math.max(a.length, b.length);
  if (Math.min(a.length, b.length) < 4) return 0;
  return levenshtein(a, b) <= Math.floor(maior / 3) ? 2 : 0;
}

/** Alinha duas listas de textos normalizados (LCS ponderado). Devolve os pares [i, j]. */
export function alinharTextos(a: string[][], b: string[]): [number, number][] {
  const n = a.length;
  const m = b.length;
  const peso = (i: number, j: number) => Math.max(...a[i]!.map((x) => pesoPar(x, b[j]!)));
  const L = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = n - 1; i >= 0; i--) {
    for (let j = m - 1; j >= 0; j--) {
      const w = peso(i, j);
      L[i]![j] = Math.max(L[i + 1]![j]!, L[i]![j + 1]!, w ? L[i + 1]![j + 1]! + w : 0);
    }
  }
  const pares: [number, number][] = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    const w = peso(i, j);
    if (w && L[i]![j] === L[i + 1]![j + 1]! + w) {
      pares.push([i, j]);
      i++;
      j++;
    } else if (L[i + 1]![j]! >= L[i]![j + 1]!) i++;
    else j++;
  }
  return pares;
}

/** Tempo editado → original, dentro de um trecho do clipe (`null` fora deles). */
function trechoDe(trechos: Trecho[], tEditado: number): Trecho | null {
  return trechos.find((x) => tEditado >= x.editadoInicio - 1e-6 && tEditado < x.editadoFim - 1e-6) ?? null;
}

export type PalavraRealinhada = {
  indice: number;
  texto: string;
  de: { inicio: number; fim: number };
  para: { inicio: number; fim: number };
};

export type ResultadoRealinharPorRetranscricao = {
  palavras: Palavra[];
  /** Palavras trocadas pela re-transcrição. */
  trocadas: PalavraRealinhada[];
  /** Palavras mantidas que a re-transcrição confirmou por texto. */
  alinhadas: number;
  /** Palavras mantidas na timeline (as que podiam ser alinhadas). */
  mantidas: number;
};

/**
 * Corrige os tempos de um clipe com a re-transcrição do áudio editado.
 * `mantidas`: índices (em `palavras`) que ficaram na timeline, em ordem;
 * `obtidas`: palavras da re-transcrição em tempo editado da timeline;
 * `trechos`: os trechos deste clipe. As palavras trocadas ganham
 * `realinhadoPorRetranscricao: true` e, se ainda não tinham, `original`.
 */
export function realinharPorRetranscricao(
  palavras: Palavra[],
  mantidas: number[],
  obtidas: PalavraTempo[],
  trechos: Trecho[],
  opcoes: OpcoesRealinharPorRetranscricao = {},
): ResultadoRealinharPorRetranscricao {
  const desvioMin = opcoes.desvioMinS ?? 0.25;
  const quaseZero = opcoes.duracaoQuaseZeroS ?? 0.05;
  const desvioMax = opcoes.desvioMaxS ?? 5;
  const ini = palavras.map((p) => p.inicio);
  const fim = palavras.map((p) => p.fim);
  const confiavel = palavras.map(() => false);
  const a = mantidas.map((k) => {
    const p = palavras[k]!;
    return [...new Set([normalizarPalavra(p.texto), normalizarPalavra(p.textoWhisper ?? '')].filter(Boolean))];
  });
  const b = obtidas.map((w) => normalizarPalavra(w.texto));
  const pares = alinharTextos(a, b);
  /** Tempo (original) que a re-transcrição dá a cada palavra confirmada. */
  const candidato = new Map<number, { inicio: number; fim: number }>();
  for (const [i, j] of pares) {
    const k = mantidas[i]!;
    const p = palavras[k]!;
    const w = obtidas[j]!;
    const tr = trechoDe(trechos, w.inicio);
    if (!tr) continue;
    const novoIni = arred(tr.inicio + (w.inicio - tr.editadoInicio), 3);
    const fimEd = Math.min(w.fim, w.inicio + DURACAO_MAX_S, tr.editadoFim);
    const novoFim = arred(tr.inicio + (fimEd - tr.editadoInicio), 3);
    if (novoFim <= novoIni || Math.abs(novoIni - p.inicio) > desvioMax) continue;
    confiavel[k] = true;
    candidato.set(k, { inicio: novoIni, fim: novoFim });
  }
  const trocar = (k: number) => {
    const c = candidato.get(k)!;
    ini[k] = c.inicio;
    fim[k] = c.fim;
    candidato.delete(k);
  };
  for (const [k, c] of [...candidato]) {
    const p = palavras[k]!;
    if (Math.abs(c.inicio - p.inicio) > desvioMin || p.fim - p.inicio < quaseZero) trocar(k);
  }
  // Uma vizinha confirmada que ficou fora de ordem com uma trocada também é trocada
  // (ex.: "e" de duração zero trocado para depois do "me" que estava só 0,2 s adiantado).
  for (let mudou = true; mudou; ) {
    mudou = false;
    for (const k of [...candidato.keys()]) {
      const antes = k > 0 && ini[k - 1]! > ini[k]! + 1e-6;
      const depois = k + 1 < palavras.length && ini[k]! > ini[k + 1]! + 1e-6;
      if (antes || depois) {
        trocar(k);
        mudou = true;
      }
    }
  }
  // Ordem e sobreposição. Palavras não confirmadas cedem para as confirmadas.
  const n = palavras.length;
  for (let k = 1; k < n; k++) {
    if (!confiavel[k] && ini[k]! < fim[k - 1]!) {
      ini[k] = fim[k - 1]!;
      fim[k] = Math.max(fim[k]!, ini[k]!);
    }
  }
  for (let k = n - 2; k >= 0; k--) {
    if (!confiavel[k] && fim[k]! > ini[k + 1]!) {
      fim[k] = ini[k + 1]!;
      ini[k] = Math.min(ini[k]!, fim[k]!);
    }
  }
  for (let k = 1; k < n; k++) if (ini[k]! < ini[k - 1]!) ini[k] = ini[k - 1]!;
  for (let k = 0; k < n; k++) {
    if (k + 1 < n && fim[k]! > ini[k + 1]!) fim[k] = ini[k + 1]!;
    if (fim[k]! < ini[k]!) fim[k] = ini[k]!;
  }
  const trocadas: PalavraRealinhada[] = [];
  const novas = palavras.map((p, k): Palavra => {
    const inicio = arred(ini[k]!, 3);
    const f = arred(fim[k]!, 3);
    if (inicio === p.inicio && f === p.fim) return { ...p };
    trocadas.push({ indice: k, texto: p.texto, de: { inicio: p.inicio, fim: p.fim }, para: { inicio, fim: f } });
    return { ...p, inicio, fim: f, original: p.original ?? { inicio: p.inicio, fim: p.fim }, realinhadoPorRetranscricao: true };
  });
  return { palavras: novas, trocadas, alinhadas: pares.length, mantidas: mantidas.length };
}

// ------------------------------------------------------------------ arquivos do projeto

/** `trabalho/cortes/retranscricao-<clipe>.whisper.json` (e o `.wav` ao lado), gravados pelo `cortes conferir`. */
export function arquivosRetranscricao(saida: string, clipe: string): { json: string; wav: string } {
  return { json: join(saida, `retranscricao-${clipe}.whisper.json`), wav: join(saida, `retranscricao-${clipe}.wav`) };
}

export type RealinhamentoClipe = ResultadoRealinharPorRetranscricao & { clipe: string; arquivo: string };

/**
 * Calcula o realinhamento de cada clipe da timeline que tem re-transcrição
 * em `saida`. `palavrasDe(clipe)` dá as palavras atuais de `transcricoes/<clipe>.json`.
 * Os tempos da re-transcrição são do áudio do clipe montado a partir do seu
 * primeiro trecho (como o `cortes conferir` monta).
 */
export function realinharTimeline(tl: Pick<Timeline, 'trechos' | 'transcricao'>, palavrasDe: (clipe: string) => Palavra[], saida: string, opcoes: OpcoesRealinharPorRetranscricao = {}): RealinhamentoClipe[] {
  const out: RealinhamentoClipe[] = [];
  for (const clipe of [...new Set(tl.trechos.map((t) => t.clipe))]) {
    const arq = arquivosRetranscricao(saida, clipe);
    if (!existsSync(arq.json)) continue;
    const trechos = tl.trechos.filter((t) => t.clipe === clipe);
    const deslocamento = trechos[0]!.editadoInicio;
    const obtidas = palavrasDaRetranscricao(readFileSync(arq.json), existsSync(arq.wav) ? readFileSync(arq.wav) : undefined).map((w) => ({
      ...w,
      inicio: arred(w.inicio + deslocamento, 3),
      fim: arred(w.fim + deslocamento, 3),
    }));
    const mantidas = tl.transcricao.palavras.filter((p) => p.clipe === clipe).map((p) => p.indice);
    out.push({ clipe, arquivo: arq.json, ...realinharPorRetranscricao(palavrasDe(clipe), mantidas, obtidas, trechos, opcoes) });
  }
  return out;
}
