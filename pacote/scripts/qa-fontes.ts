// V25: tamanho mínimo por família de fonte. Uma família com `min_px` no estilo (a Doto, de
// matriz de pontos, do Pregão: abaixo de 64 px os pontos viram borrão) nunca aparece menor na
// tela. O QA mede, a cada 3 quadros, o menor tamanho efetivo de cada família vigiada (fonte ×
// escala do elemento na tela, só texto visível) e reprova o trecho que fica abaixo do mínimo
// por 0,3 s ou mais (entradas que crescem de pequeno duram menos que isso).

import type { Estilo } from './estilo.ts';
import type { ItemQa, MedicaoVisual } from './qa.ts';

/** Quanto tempo abaixo do mínimo vira falha (s). */
export const FONTE_MINIMA_TOLERANCIA_S = 0.3;

/** Família → menor tamanho (px), das fontes do estilo que declaram `min_px`. */
export function familiasMinimas(estilo: Pick<Estilo, 'tokens'> | null | undefined): Record<string, number> {
  const out: Record<string, number> = {};
  if (!estilo) return out;
  for (const f of Object.values(estilo.tokens.fontes)) {
    if (!f || typeof f.min_px !== 'number') continue;
    out[f.familia] = Math.max(out[f.familia] ?? 0, f.min_px);
  }
  return out;
}

/**
 * Regra `fonte-minima-familia`: `falha` por trecho (família × instância) em que o menor
 * tamanho medido fica abaixo do mínimo por `FONTE_MINIMA_TOLERANCIA_S` ou mais; um item `ok`
 * quando nada fica abaixo. Sem famílias vigiadas, não devolve nada.
 */
export function analisarFonteMinima(fontes: NonNullable<MedicaoVisual['fontes']>, fps: number, minimos: Record<string, number>, passoQuadros = 3): ItemQa[] {
  if (!Object.keys(minimos).length) return [];
  const itens: ItemQa[] = [];
  const chaves = new Map<string, { familia: string; instancia: string | null; amostras: { q: number; px: number }[] }>();
  for (const f of fontes) {
    const min = minimos[f.familia];
    if (min === undefined || f.px >= min - 0.5) continue;
    const k = `${f.familia}|${f.instancia ?? ''}`;
    if (!chaves.has(k)) chaves.set(k, { familia: f.familia, instancia: f.instancia, amostras: [] });
    chaves.get(k)!.amostras.push({ q: f.q, px: f.px });
  }
  for (const { familia, instancia, amostras } of chaves.values()) {
    amostras.sort((a, b) => a.q - b.q);
    // Trechos contínuos (amostras a um passo uma da outra).
    let ini = 0;
    for (let i = 1; i <= amostras.length; i++) {
      if (i < amostras.length && amostras[i]!.q - amostras[i - 1]!.q <= passoQuadros) continue;
      const trecho = amostras.slice(ini, i);
      ini = i;
      const dur = (trecho[trecho.length - 1]!.q - trecho[0]!.q + passoQuadros) / fps;
      if (dur < FONTE_MINIMA_TOLERANCIA_S) continue;
      const pior = trecho.reduce((a, b) => (b.px < a.px ? b : a));
      const t0 = trecho[0]!.q / fps;
      itens.push({
        id: `fonte-minima-familia/${familia}/${instancia ?? '-'}@${Math.round(t0 * 100) / 100}`,
        regra: 'fonte-minima-familia',
        categoria: 'visual',
        estado: 'falha',
        camada: 'plano',
        ...(instancia ? { instancia } : {}),
        t: pior.q / fps,
        inicio: t0,
        fim: t0 + dur,
        mensagem: `A fonte ${familia} aparece com ${pior.px} px por ${dur.toFixed(1)} s; o estilo pede no mínimo ${minimos[familia]} px (abaixo disso ela fica ilegível).`,
        dica: 'Aumente o texto ou troque o bloco por um que use a fonte do corpo nesse tamanho.',
        medidas: { familia, px: pior.px, minimo: minimos[familia], duracaoS: Math.round(dur * 100) / 100 },
      });
    }
  }
  if (!itens.length) {
    itens.push({
      id: 'fonte-minima-familia',
      regra: 'fonte-minima-familia',
      categoria: 'visual',
      estado: 'ok',
      mensagem: `Fontes com tamanho mínimo respeitado: ${Object.entries(minimos).map(([f, px]) => `${f} ≥ ${px} px`).join(', ')}.`,
      medidas: { amostras: fontes.length },
    });
  }
  return itens;
}
