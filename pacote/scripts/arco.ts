// Arco emocional (V20, ligado no V22 — Diário de Cinema): o plano marca o tom de cada trecho
// (`arco[]`: baixo, neutro, alto) e ele guia a cor e a trilha, sem o agente escrever um look por trecho.
//
// - Looks (`looksDoArco`): `frio` (dessaturado) nos trechos baixos e um `quente` leve no último trecho
//   alto (o plano final de virada). Neutro e os outros altos ficam com a imagem natural. Não cobre um
//   look que o plano já escreveu e respeita o teto de looks do V11 (`tetoLooks`): os baixos mais longos
//   e o alto final entram primeiro; o que não cabe sai com o aviso `arco-looks-teto`.
// - Trilha (`ganhoArcoDb`, `ancoraViradaDoArco`): a trilha desce `ARCO_BAIXO_DB` nos trechos baixos
//   (rampas de `ARCO_RAMPA_S`) e o `mixar` alinha a virada/drop da faixa ao começo do último trecho
//   alto (a "entrada de percussão na virada"). Seleção de trecho da faixa, sem gerar música.
//
// Só tem efeito quando o plano traz `arco` (hoje, só o Diário de Cinema usa): os outros estilos não mudam.

import type { TrechoArco } from './decupagem.ts';
import type { TrechoLookResolvido } from './looks.ts';

export type TrechoArcoResolvido = TrechoArco & { quadros: [number, number] };

/** Quanto a trilha desce nos trechos baixos (dB). */
export const ARCO_BAIXO_DB = -4;
/** Rampa da descida da trilha nas bordas do trecho baixo (s). */
export const ARCO_RAMPA_S = 0.6;

/** Os looks que o arco pede, já dentro do teto e sem cobrir os do plano. */
export function looksDoArco(
  arco: readonly TrechoArcoResolvido[],
  doPlano: readonly Pick<TrechoLookResolvido, 'quadros' | 'look'>[],
  teto: number,
): { looks: TrechoLookResolvido[]; fora: TrechoArcoResolvido[] } {
  const livre = (q: [number, number]) => !doPlano.some((l) => l.quadros[0] < q[1] && q[0] < l.quadros[1]);
  const dur = (t: TrechoArcoResolvido) => t.quadros[1] - t.quadros[0];
  const baixos = arco.filter((t) => t.tom === 'baixo').sort((a, b) => dur(b) - dur(a) || a.quadros[0] - b.quadros[0]);
  const altos = arco.filter((t) => t.tom === 'alto').sort((a, b) => a.quadros[0] - b.quadros[0]);
  const ultimoAlto = altos.at(-1);
  // Prioridade: o baixo mais longo, o alto final, depois os outros baixos.
  const fila = [...baixos.slice(0, 1), ...(ultimoAlto ? [ultimoAlto] : []), ...baixos.slice(1)].filter((t) => livre(t.quadros));
  const vagas = Math.max(0, teto - doPlano.filter((l) => l.look !== 'flash-cor').length);
  const entram = fila.slice(0, vagas);
  const looks: TrechoLookResolvido[] = entram
    .sort((a, b) => a.quadros[0] - b.quadros[0])
    .map((t) => ({
      inicio: t.inicio,
      fim: t.fim,
      quadros: t.quadros,
      look: t.tom === 'baixo' ? 'frio' : 'quente',
      transicao: 'animada',
      fala: t.nota ?? `arco: ${t.tom}`,
      nota: `Arco emocional (${t.tom}): ${t.tom === 'baixo' ? 'frio dessaturado no trecho baixo' : 'quente leve na virada final'}.`,
    }));
  return { looks, fora: fila.slice(vagas) };
}

/** Ganho extra da trilha (dB, ≤ 0) no instante `t` pelo arco: desce nos trechos baixos, com rampa. */
export function ganhoArcoDb(arco: readonly Pick<TrechoArco, 'inicio' | 'fim' | 'tom'>[], t: number): number {
  let g = 0;
  for (const a of arco) {
    if (a.tom !== 'baixo') continue;
    const r = Math.min(ARCO_RAMPA_S, (a.fim - a.inicio) / 2);
    let f = 0;
    if (t >= a.inicio && t <= a.fim) f = Math.min(1, (t - a.inicio) / Math.max(1e-6, r), (a.fim - t) / Math.max(1e-6, r));
    if (f > 0) g = Math.min(g, ARCO_BAIXO_DB * f);
  }
  return g;
}

/** Soma o ganho do arco a uma envoltória amostrada a cada `passoS` (dB, no lugar). */
export function aplicarArcoNaEnvoltoria(env: Float32Array, arco: readonly Pick<TrechoArco, 'inicio' | 'fim' | 'tom'>[], passoS: number): void {
  if (!arco.some((a) => a.tom === 'baixo')) return;
  for (let k = 0; k < env.length; k++) env[k] = env[k]! + ganhoArcoDb(arco, k * passoS);
}

/** Instante (s) da virada do arco: o começo do último trecho alto, ou null. */
export function viradaDoArco(arco: readonly Pick<TrechoArco, 'inicio' | 'tom'>[]): number | null {
  const altos = arco.filter((a) => a.tom === 'alto').sort((a, b) => a.inicio - b.inicio);
  return altos.length ? altos.at(-1)!.inicio : null;
}
