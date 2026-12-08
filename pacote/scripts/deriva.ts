// Deriva da câmera (V20 `movimento.punch_in.modo: "deriva"`, ligado no V22 — Diário de Cinema): em vez
// do punch-in nos cortes, um zoom lento e contínuo em cada plano (1 → `escala` em `periodoS`, linear),
// que recomeça em 1 a cada corte. Vale na pessoa (os vídeos `[data-seueditor-camera]`) e em cada B-roll
// em tela cheia. Só sai quando o estilo pede `deriva`: os estilos com `seco` (todos os de antes) não mudam.

/** Planos da edição [início, fim) em segundos, partidos nas junções (cortes e trocas de clipe). */
export function planosDaEdicao(juncoes: readonly { t: number }[], duracaoS: number): [number, number][] {
  const ts = [...new Set(juncoes.map((j) => Math.round(j.t * 1000) / 1000))].filter((t) => t > 0.001 && t < duracaoS - 0.001).sort((a, b) => a - b);
  const bordas = [0, ...ts, duracaoS];
  const out: [number, number][] = [];
  for (let i = 1; i < bordas.length; i++) if (bordas[i]! - bordas[i - 1]! > 1e-3) out.push([bordas[i - 1]!, bordas[i]!]);
  return out;
}

/** Escala no fim de um plano de `durS` segundos: cresce `escala − 1` a cada `periodoS` e para em `escala`. */
export function escalaFinalDeriva(durS: number, escala: number, periodoS: number): number {
  return 1 + (escala - 1) * Math.min(1, durS / Math.max(0.001, periodoS));
}

/** Linhas da timeline GSAP da raiz com a deriva de `alvo` (seletor CSS) em cada plano. */
export function animDeriva(planos: readonly [number, number][], alvo: string, escala: number, periodoS: number, adiantoS = 0): string[] {
  if (escala <= 1 || !planos.length) return [];
  return planos.map(([a, b], i) => {
    const ini = Math.max(0, a - (a > 0 ? adiantoS : 0));
    const fim = escalaFinalDeriva(b - a, escala, periodoS);
    return `tl.fromTo(${JSON.stringify(alvo)}, { scale: 1 }, { scale: ${fim.toFixed(5)}, duration: ${(b - ini).toFixed(4)}, ease: 'none'${i ? ', immediateRender: false' : ''} }, ${ini.toFixed(4)});`;
  });
}
