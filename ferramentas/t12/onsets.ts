// Contagem independente do andamento por onsets de grave, para validar o
// BPM do T11 (`musica analisar`) com música real (T12).

import { passaBaixa } from '../../pacote/scripts/musica.ts';

/**
 * Contagem independente por onsets de grave: energia abaixo de 150 Hz em
 * blocos de 10 ms, onset = subida ≥ 6 dB contra a média dos 50 ms anteriores
 * (pelo menos 0,2 s entre onsets), num trecho de 40 s do meio da faixa. O
 * andamento é 60 / mediana dos intervalos entre onsets vizinhos que ficam
 * entre 0,25 e 1,5 s (bumbo em semínima, em geral).
 */
export function bpmPorOnsets(mono: Float32Array, taxa: number): { onsets: number; intervaloMedianoS: number | null; bpm: number | null } {
  const grave = passaBaixa(mono, taxa, 150);
  const bloco = Math.round(taxa * 0.01);
  const nb = Math.floor(grave.length / bloco);
  const e = new Float64Array(nb);
  for (let b = 0; b < nb; b++) {
    let s = 0;
    for (let j = 0; j < bloco; j++) s += grave[b * bloco + j]! ** 2;
    e[b] = 10 * Math.log10(s / bloco + 1e-12);
  }
  const onsets: number[] = [];
  for (let b = 5; b < nb; b++) {
    let m = 0;
    for (let k = b - 5; k < b; k++) m += e[k]!;
    if (e[b]! - m / 5 >= 6 && (!onsets.length || b * 0.01 - onsets[onsets.length - 1]! >= 0.2)) onsets.push(b * 0.01);
  }
  const ints = onsets.slice(1).map((t, i) => t - onsets[i]!).filter((d) => d >= 0.25 && d <= 1.5).sort((a, b) => a - b);
  if (ints.length < 8) return { onsets: onsets.length, intervaloMedianoS: null, bpm: null };
  const med = ints[ints.length >> 1]!;
  return { onsets: onsets.length, intervaloMedianoS: Number(med.toFixed(3)), bpm: Number((60 / med).toFixed(1)) };
}
