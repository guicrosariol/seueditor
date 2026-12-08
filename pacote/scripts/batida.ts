// Cortar na batida (V27, estilo Placar): `movimento.ritmo.cortar_na_batida: true`.
//
// Os cortes e as entradas dos blocos saem da fala (o plano editorial não muda). O que se move é a
// música: o mixer desloca o começo da trilha em menos de meia batida para que a grade de batidas da
// faixa caia no maior número possível desses instantes (cortes da timeline e entradas dos eventos), com
// tolerância de 2 quadros. A fase da grade sai do áudio da própria faixa (fluxo espectral do `musica.ts`,
// no BPM do catálogo): o pulso que mais bate de `fase + k × período`.
//
// Só roda quando o estilo liga o campo e a faixa tem BPM; os outros estilos não mudam (o mixer nem chama).

import { envoltoriaOnsets } from './musica.ts';
import { segmentosTrilha, type PlanoTrilha } from './mixagem.ts';

/** Tolerância de acerto (quadros a 30 fps). */
export const TOLERANCIA_QUADROS = 2;
/**
 * Atraso do golpe em relação ao quadro de onset (s): o fluxo espectral do `musica.ts` marca o começo
 * da janela de 512 amostras (a 12 kHz, 42,7 ms), e o golpe já aparece nela quando entra pelo fim; o
 * pico sai ~40 ms antes do golpe (medido com cliques sintéticos a 120 e 140 bpm, ±2 ms).
 */
export const VIES_ONSET_S = 0.04;

/**
 * Fase da batida (s, de 0 até o período): o deslocamento φ que maximiza a soma do fluxo espectral em
 * φ + k × (60 / bpm), com ±1 quadro de onset de folga. `forca`: a média nos pulsos dividida pela média
 * geral (1 = nenhum pulso; 2 ou mais = grade nítida).
 */
export function faseDaBatida(onsets: ArrayLike<number>, fpsOnset: number, bpm: number): { faseS: number; forca: number } {
  const n = onsets.length;
  const periodo = 60 / bpm;
  const passos = Math.max(1, Math.round(periodo * fpsOnset));
  let media = 0;
  for (let i = 0; i < n; i++) media += onsets[i]!;
  media = n ? media / n : 0;
  let melhor = { faseS: 0, forca: 0 };
  if (!(media > 0) || !(bpm > 0)) return melhor;
  let melhorSoma = -1;
  for (let p = 0; p < passos; p++) {
    const faseS = p / fpsOnset;
    let soma = 0;
    let cont = 0;
    for (let t = faseS; t * fpsOnset < n - 1; t += periodo) {
      const i = Math.round(t * fpsOnset);
      soma += Math.max(onsets[i - 1] ?? 0, onsets[i]!, onsets[i + 1] ?? 0);
      cont++;
    }
    if (cont && soma > melhorSoma) {
      melhorSoma = soma;
      melhor = { faseS, forca: soma / cont / media };
    }
  }
  return melhor;
}

/** Erro (s, com sinal) de um instante `x` (no tempo da faixa) para a batida mais próxima. */
export function erroParaBatida(x: number, faseS: number, bpm: number): number {
  const periodo = 60 / bpm;
  const r = (((x - faseS) % periodo) + periodo) % periodo;
  return r > periodo / 2 ? r - periodo : r;
}

export type AcertoBatida = { t: number; erroQuadros: number; naBatida: boolean };
export type DeslocamentoBatida = { deslocamentoS: number; inicioS: number; acertos: AcertoBatida[]; naBatida: number };

/**
 * Escolhe o deslocamento do começo da trilha (|δ| ≤ meia batida, começo ≥ 0) que põe mais instantes
 * da edição (`instantes`, s, todos na 1ª passagem da faixa) a até `tolQuadros` de uma batida.
 * Desempate: o primeiro instante (o gancho) na batida, depois a soma dos erros, depois o menor |δ|.
 */
export function escolherDeslocamento(
  instantes: readonly number[],
  o: { inicioS: number; faseS: number; bpm: number; fps: number; tolQuadros?: number },
): DeslocamentoBatida {
  const periodo = 60 / o.bpm;
  const tol = (o.tolQuadros ?? TOLERANCIA_QUADROS) + 1e-6;
  const ts = [...new Set(instantes.map((t) => Math.round(t * 1e4) / 1e4))].filter((t) => t >= 0).sort((a, b) => a - b);
  const avaliar = (delta: number) => {
    const ini = o.inicioS + delta;
    const acertos = ts.map((t) => {
      const erroQuadros = Math.round(erroParaBatida(ini + t, o.faseS, o.bpm) * o.fps * 100) / 100;
      return { t, erroQuadros, naBatida: Math.abs(erroQuadros) <= tol };
    });
    return { delta, ini, acertos, n: acertos.filter((a) => a.naBatida).length, soma: acertos.reduce((s, a) => s + Math.abs(a.erroQuadros), 0) };
  };
  const cands = [avaliar(0)];
  for (const t of ts) {
    // δ que põe `t` exatamente numa batida (o menor em módulo).
    let d = -erroParaBatida(o.inicioS + t, o.faseS, o.bpm);
    if (o.inicioS + d < 0) d += periodo;
    if (Math.abs(d) <= periodo / 2 + 1e-9 && o.inicioS + d >= 0) cands.push(avaliar(d));
  }
  cands.sort(
    (a, b) =>
      b.n - a.n ||
      Number(b.acertos[0]?.naBatida ?? false) - Number(a.acertos[0]?.naBatida ?? false) ||
      a.soma - b.soma ||
      Math.abs(a.delta) - Math.abs(b.delta),
  );
  const c = cands[0]!;
  const r4 = (x: number) => Math.round(x * 1e4) / 1e4;
  return { deslocamentoS: r4(c.delta), inicioS: r4(c.ini), acertos: c.acertos, naBatida: c.n };
}

/** Áudio estéreo intercalado (48 kHz) → mono a 12 kHz (média de 4 amostras), só do trecho pedido. */
export function monoParaAnalise(pcmEstereo: Float32Array, taxa: number, iniS: number, fimS: number): { amostras: Float32Array; taxa: number } {
  const fator = 4;
  const total = Math.floor(pcmEstereo.length / 2);
  const a = Math.max(0, Math.floor(iniS * taxa));
  const b = Math.min(total, Math.ceil(fimS * taxa));
  const n = Math.max(0, Math.floor((b - a) / fator));
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = 0; k < fator; k++) {
      const j = a + i * fator + k;
      s += pcmEstereo[2 * j]! + pcmEstereo[2 * j + 1]!;
    }
    out[i] = s / (2 * fator);
  }
  return { amostras: out, taxa: taxa / fator };
}

export type RelatorioBatida = {
  bpm: number;
  faseS: number;
  forca: number;
  deslocamentoS: number;
  inicioAntesS: number;
  inicioS: number;
  naBatida: number;
  instantes: number;
  acertos: AcertoBatida[];
};

/**
 * O plano da trilha com o começo deslocado para a batida (segmentos e alinhamento refeitos), e o
 * relatório. `instantes`: cortes e entradas da edição (s). Só os da 1ª passagem da faixa contam.
 */
export function cortarNaBatida(
  pt: PlanoTrilha,
  faixaPcm: Float32Array,
  o: { taxa: number; bpm: number; duracaoFaixaS: number; duracaoEdicaoS: number; instantes: readonly number[]; fps: number; crossfadeS: number },
): { plano: PlanoTrilha; relatorio: RelatorioBatida } {
  const periodo = 60 / o.bpm;
  // A fase sai do trecho que a edição usa (com uma batida de folga de cada lado), em tempo da faixa.
  const iniA = Math.max(0, pt.inicioS - periodo);
  const fimA = Math.min(o.duracaoFaixaS, pt.inicioS + o.duracaoEdicaoS + periodo);
  const mono = monoParaAnalise(faixaPcm, o.taxa, iniA, fimA);
  const { valores, fps: fpsOnset } = envoltoriaOnsets(mono.amostras, mono.taxa);
  const f = faseDaBatida(valores, fpsOnset, o.bpm);
  const faseS = (((iniA + f.faseS + VIES_ONSET_S) % periodo) + periodo) % periodo;
  const seg0 = pt.segmentos[0]!;
  const fim1 = seg0.faixaFim - seg0.faixaIni;
  const instantes = o.instantes.filter((t) => t >= 0 && t < Math.min(fim1, o.duracaoEdicaoS) - periodo);
  const d = escolherDeslocamento(instantes, { inicioS: pt.inicioS, faseS, bpm: o.bpm, fps: o.fps });
  let plano = pt;
  if (d.deslocamentoS !== 0) {
    const inicioLoop = Math.max(0, pt.loopIniS - o.crossfadeS);
    const segmentos = segmentosTrilha(d.inicioS, o.duracaoFaixaS, inicioLoop, o.duracaoEdicaoS, o.crossfadeS);
    const alinhamento = pt.alinhamento ? { ...pt.alinhamento, tEdicaoS: Math.round((pt.alinhamento.tEdicaoS - d.deslocamentoS) * 1e4) / 1e4 } : null;
    plano = { ...pt, inicioS: d.inicioS, segmentos, repeticoes: segmentos.length - 1, alinhamento };
  }
  return {
    plano,
    relatorio: {
      bpm: o.bpm,
      faseS: Math.round(faseS * 1e4) / 1e4,
      forca: Math.round(f.forca * 100) / 100,
      deslocamentoS: d.deslocamentoS,
      inicioAntesS: pt.inicioS,
      inicioS: d.inicioS,
      naBatida: d.naBatida,
      instantes: d.acertos.length,
      acertos: d.acertos,
    },
  };
}

/** Os instantes de corte da edição (s): as junções da timeline e a entrada de cada evento do plano. */
export function instantesDeCorte(tl: { juncoes: readonly { t: number }[] }, plano: { eventos: readonly { quadros: readonly number[] }[] } | null, fps = 30): number[] {
  const ts = [...tl.juncoes.map((j) => j.t), ...(plano?.eventos ?? []).map((e) => e.quadros[0]! / fps)];
  return [...new Set(ts.map((t) => Math.round(t * 1e4) / 1e4))].sort((a, b) => a - b);
}
