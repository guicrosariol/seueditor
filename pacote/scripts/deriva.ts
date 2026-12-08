// Deriva da câmera (V20 `movimento.punch_in.modo: "deriva"`): um zoom lento, linear e contínuo
// (1 → `escala`), que nunca passa da escala do estilo. Implementação única desde a integração V21–V30:
//   - com `punch_in.duracao_ms` ≥ DERIVA_CAMERA_MIN_MS (V22, Diário de Cinema: 6000), é a câmera inteira:
//     em cada plano da edição (recomeça em 1 a cada corte), na pessoa (`[data-seueditor-camera]`) e em
//     cada B-roll em tela cheia, com período `duracao_ms`;
//   - com `duracao_ms` curto (V28, Planta Baixa: 240, a duração do punch-in suave), a deriva fica só nos
//     eventos `punch-in-olhos`, com o próprio evento como período (`transformacaoPunchIn` e o bloco).
// A curva é sempre `escalaDeriva`. Os estilos com `seco` (todos os de antes) não mudam.

/** Abaixo deste período a deriva não vai para a câmera inteira (fica nos punch-ins). */
export const DERIVA_CAMERA_MIN_MS = 1000;

/** A curva da deriva: escala no instante `t` (s) de um plano, linear até `escala` em `periodoS`. */
export function escalaDeriva(t: number, escala: number, periodoS: number): number {
  return 1 + (escala - 1) * Math.min(1, Math.max(0, t) / Math.max(0.001, periodoS));
}

/** A deriva da câmera inteira do estilo, ou null (sem deriva, ou deriva só nos punch-ins). */
export function derivaDaCamera(pi: { escala: number; duracao_ms: number; modo?: string }): { escala: number; periodoS: number } | null {
  if (pi.modo !== 'deriva' || pi.duracao_ms < DERIVA_CAMERA_MIN_MS) return null;
  return { escala: pi.escala, periodoS: pi.duracao_ms / 1000 };
}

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
  return escalaDeriva(durS, escala, periodoS);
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
