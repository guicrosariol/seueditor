// Corte de ambiência do Estúdio Noir (V21). No corte estúdio → prancheta, a trilha perde os graves
// por 1 s (passa-alta de 300 Hz), para o ouvido sentir a troca de sala. Entra e sai em rampas curtas
// (sem estalo). Chamado pelo `mixar` (mixagem.ts) quando o estilo do plano é o `estudio-noir`.

import { BLOCOS_PRANCHETA } from './qa-estudio-noir.ts';

export const AMBIENCIA_NOIR = {
  /** Corte do passa-alta (Hz). */
  passaAltaHz: 300,
  /** Quanto tempo a trilha fica sem graves a partir da entrada da prancheta (s). */
  duracaoS: 1,
  /** Rampa de entrada e de saída do filtro (s). */
  rampaS: 0.06,
} as const;

/** Trechos (s) sem graves: o primeiro segundo de cada prancheta (ou quadro emoldurado) do plano. */
export function trechosAmbiencia(eventos: readonly { bloco?: string | null; quadros: readonly number[] }[], fps: number, duracaoS: number = AMBIENCIA_NOIR.duracaoS): [number, number][] {
  return eventos
    .filter((e) => e.bloco && BLOCOS_PRANCHETA.has(e.bloco))
    .map((e): [number, number] => {
      const a = e.quadros[0]! / fps;
      return [a, Math.min(e.quadros[1]! / fps, a + duracaoS)];
    })
    .sort((x, y) => x[0] - y[0]);
}

/** Coeficientes de um passa-alta biquad (RBJ, Q = 0,707). */
function coeficientes(fc: number, taxa: number) {
  const w = (2 * Math.PI * fc) / taxa;
  const alfa = Math.sin(w) / (2 * Math.SQRT1_2);
  const c = Math.cos(w);
  const a0 = 1 + alfa;
  return { b0: (1 + c) / 2 / a0, b1: -(1 + c) / a0, b2: (1 + c) / 2 / a0, a1: (-2 * c) / a0, a2: (1 - alfa) / a0 };
}

/**
 * Aplica o passa-alta na trilha (estéreo intercalado) só nos trechos, misturando o sinal filtrado
 * com o original em rampas de `rampaS` na entrada e na saída. Muda `pcm` no lugar.
 */
export function passaAltaNosTrechos(pcm: Float32Array, trechos: readonly (readonly [number, number])[], taxa: number, fc: number = AMBIENCIA_NOIR.passaAltaHz, rampaS: number = AMBIENCIA_NOIR.rampaS): void {
  const n = Math.floor(pcm.length / 2);
  const k = coeficientes(fc, taxa);
  const rampa = Math.max(1, Math.round(rampaS * taxa));
  const aquece = Math.round(0.1 * taxa); // o filtro roda antes da rampa para assentar
  for (const [ini, fim] of trechos) {
    const a = Math.round(ini * taxa), b = Math.round(fim * taxa);
    if (!(b > a)) continue;
    const i0 = Math.max(0, a - rampa - aquece), i1 = Math.min(n, b + rampa);
    for (let ch = 0; ch < 2; ch++) {
      let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
      for (let i = i0; i < i1; i++) {
        const x = pcm[i * 2 + ch]!;
        const y = k.b0 * x + k.b1 * x1 + k.b2 * x2 - k.a1 * y1 - k.a2 * y2;
        x2 = x1; x1 = x; y2 = y1; y1 = y;
        const molhado = i < a - rampa ? 0 : i < a ? (i - (a - rampa)) / rampa : i < b ? 1 : 1 - (i - b) / rampa;
        if (molhado > 0) pcm[i * 2 + ch] = x * (1 - molhado) + y * molhado;
      }
    }
  }
}
