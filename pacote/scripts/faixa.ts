// Faixa horizontal das zonas (V11, rodada 4; decisão provisória e reversível).
//
// A safe area do 9:16 é assimétrica (--safe-esquerda 64, --safe-direita 150: os botões da
// direita no Reels/TikTok). Centralizar um bloco nessa faixa põe o centro em ~497 px, 43 px à
// esquerda do centro do quadro (540), e o dono vê "um espaço maior na direita". Para blocos,
// cenas, colagens, área livre dos layouts e legenda, a faixa é simétrica em volta do centro do
// quadro: margem = max(safe-esquerda, safe-direita) dos dois lados (x de 150 a 930). Os blocos
// laterais por natureza (`lateral` no catálogo: callout, seta, cursor, menu, HUD...) continuam
// com a safe assimétrica.
//
// O runtime dos blocos (motion/seueditor-bloco.js, `faixaHorizontal`) faz a mesma conta; um teste
// garante que os dois batem.

export const LARGURA_QUADRO = 1080;

/** Faixa horizontal útil (x, largura) em px. `lateral`: a safe assimétrica, sem espelhar. */
export function faixaHorizontal(safeEsquerda: number, safeDireita: number, lateral = false, largura: number = LARGURA_QUADRO): { x: number; w: number } {
  if (lateral) return { x: safeEsquerda, w: largura - safeEsquerda - safeDireita };
  const m = Math.max(safeEsquerda, safeDireita);
  return { x: m, w: largura - 2 * m };
}
