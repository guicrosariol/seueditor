// Texto em bitmap (fonte 5×7 embutida) para rotular as folhas de quadros (T10).
//
// Por que não o `drawtext` do ffmpeg: o filtro existe no ffmpeg do motor, mas
// depende do fontconfig, que no build estático não acha configuração nem
// cache (erros "Cannot load default config file") e, com `fontfile=`, exigiria
// uma fonte em disco (o cache do `estilo fontes` pode não existir ainda). Uma
// fonte em bitmap desenhada em TS não depende de nada, sai idêntica em
// qualquer máquina e deixa os testes conferirem os pixels do rótulo.
//
// Tudo aqui é puro: desenha num buffer RGB 8 bits (3 bytes por pixel).

/** Glifos 5×7: cada linha é uma string de 5 caracteres ('#' = aceso). */
const GLIFOS: Record<string, readonly string[]> = {
  '0': [' ### ', '#   #', '#  ##', '# # #', '##  #', '#   #', ' ### '],
  '1': ['  #  ', ' ##  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  '2': [' ### ', '#   #', '    #', '   # ', '  #  ', ' #   ', '#####'],
  '3': ['#####', '   # ', '  #  ', '   # ', '    #', '#   #', ' ### '],
  '4': ['   # ', '  ## ', ' # # ', '#  # ', '#####', '   # ', '   # '],
  '5': ['#####', '#    ', '#### ', '    #', '    #', '#   #', ' ### '],
  '6': ['  ## ', ' #   ', '#    ', '#### ', '#   #', '#   #', ' ### '],
  '7': ['#####', '    #', '   # ', '  #  ', ' #   ', ' #   ', ' #   '],
  '8': [' ### ', '#   #', '#   #', ' ### ', '#   #', '#   #', ' ### '],
  '9': [' ### ', '#   #', '#   #', ' ####', '    #', '   # ', ' ##  '],
  ':': ['     ', '  #  ', '  #  ', '     ', '  #  ', '  #  ', '     '],
  '.': ['     ', '     ', '     ', '     ', '     ', ' ##  ', ' ##  '],
  ',': ['     ', '     ', '     ', '     ', ' ##  ', '  #  ', ' #   '],
  '-': ['     ', '     ', '     ', '#####', '     ', '     ', '     '],
  '%': ['##   ', '##  #', '   # ', '  #  ', ' #   ', '#  ##', '   ##'],
  '/': ['     ', '    #', '   # ', '  #  ', ' #   ', '#    ', '     '],
  '×': ['     ', '#   #', ' # # ', '  #  ', ' # # ', '#   #', '     '],
  _: ['     ', '     ', '     ', '     ', '     ', '     ', '#####'],
  '(': ['   # ', '  #  ', ' #   ', ' #   ', ' #   ', '  #  ', '   # '],
  ')': [' #   ', '  #  ', '   # ', '   # ', '   # ', '  #  ', ' #   '],
  '+': ['     ', '  #  ', '  #  ', '#####', '  #  ', '  #  ', '     '],
  '=': ['     ', '     ', '#####', '     ', '#####', '     ', '     '],
  ' ': ['     ', '     ', '     ', '     ', '     ', '     ', '     '],
  s: ['     ', '     ', ' ####', '#    ', ' ### ', '    #', '#### '],
  A: [' ### ', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  B: ['#### ', '#   #', '#   #', '#### ', '#   #', '#   #', '#### '],
  C: [' ### ', '#   #', '#    ', '#    ', '#    ', '#   #', ' ### '],
  D: ['#### ', '#   #', '#   #', '#   #', '#   #', '#   #', '#### '],
  E: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#####'],
  F: ['#####', '#    ', '#    ', '#### ', '#    ', '#    ', '#    '],
  G: [' ### ', '#   #', '#    ', '# ###', '#   #', '#   #', ' ####'],
  H: ['#   #', '#   #', '#   #', '#####', '#   #', '#   #', '#   #'],
  I: [' ### ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', ' ### '],
  J: ['  ###', '   # ', '   # ', '   # ', '   # ', '#  # ', ' ##  '],
  K: ['#   #', '#  # ', '# #  ', '##   ', '# #  ', '#  # ', '#   #'],
  L: ['#    ', '#    ', '#    ', '#    ', '#    ', '#    ', '#####'],
  M: ['#   #', '## ##', '# # #', '# # #', '#   #', '#   #', '#   #'],
  N: ['#   #', '#   #', '##  #', '# # #', '#  ##', '#   #', '#   #'],
  O: [' ### ', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  P: ['#### ', '#   #', '#   #', '#### ', '#    ', '#    ', '#    '],
  Q: [' ### ', '#   #', '#   #', '#   #', '# # #', '#  # ', ' ## #'],
  R: ['#### ', '#   #', '#   #', '#### ', '# #  ', '#  # ', '#   #'],
  S: [' ####', '#    ', '#    ', ' ### ', '    #', '    #', '#### '],
  T: ['#####', '  #  ', '  #  ', '  #  ', '  #  ', '  #  ', '  #  '],
  U: ['#   #', '#   #', '#   #', '#   #', '#   #', '#   #', ' ### '],
  V: ['#   #', '#   #', '#   #', '#   #', '#   #', ' # # ', '  #  '],
  W: ['#   #', '#   #', '#   #', '# # #', '# # #', '# # #', ' # # '],
  X: ['#   #', '#   #', ' # # ', '  #  ', ' # # ', '#   #', '#   #'],
  Y: ['#   #', '#   #', ' # # ', '  #  ', '  #  ', '  #  ', '  #  '],
  Z: ['#####', '    #', '   # ', '  #  ', ' #   ', '#    ', '#####'],
};

export const GLIFO_LARGURA = 5;
export const GLIFO_ALTURA = 7;

/** Caracteres que a fonte desenha (os outros viram espaço). */
export const CARACTERES = Object.keys(GLIFOS).join('');

export type Cor = readonly [number, number, number];

/** Imagem RGB 8 bits, linha a linha, sem preenchimento. */
export type ImagemRgb = { largura: number; altura: number; dados: Uint8Array };

export function criarImagem(largura: number, altura: number, cor: Cor = [0, 0, 0]): ImagemRgb {
  const dados = new Uint8Array(largura * altura * 3);
  for (let i = 0; i < dados.length; i += 3) {
    dados[i] = cor[0];
    dados[i + 1] = cor[1];
    dados[i + 2] = cor[2];
  }
  return { largura, altura, dados };
}

/** Pinta um retângulo com opacidade `alfa` (0–1), recortado aos limites da imagem. */
export function pintarRetangulo(img: ImagemRgb, x: number, y: number, w: number, h: number, cor: Cor, alfa = 1): void {
  const x0 = Math.max(0, Math.round(x));
  const y0 = Math.max(0, Math.round(y));
  const x1 = Math.min(img.largura, Math.round(x + w));
  const y1 = Math.min(img.altura, Math.round(y + h));
  const a = Math.max(0, Math.min(1, alfa));
  for (let yy = y0; yy < y1; yy++) {
    let i = (yy * img.largura + x0) * 3;
    for (let xx = x0; xx < x1; xx++, i += 3) {
      img.dados[i] = Math.round(img.dados[i]! * (1 - a) + cor[0] * a);
      img.dados[i + 1] = Math.round(img.dados[i + 1]! * (1 - a) + cor[1] * a);
      img.dados[i + 2] = Math.round(img.dados[i + 2]! * (1 - a) + cor[2] * a);
    }
  }
}

/** Avanço horizontal de um caractere na escala dada (glifo + 1 coluna de espaço). */
export function avanco(escala: number): number {
  return (GLIFO_LARGURA + 1) * escala;
}

/** Largura e altura do texto na escala dada (sem o espaço depois do último glifo). */
export function medirTexto(texto: string, escala: number): { largura: number; altura: number } {
  const n = [...texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '')].length;
  return { largura: n ? n * avanco(escala) - escala : 0, altura: GLIFO_ALTURA * escala };
}

/** Desenha `texto` com o canto superior esquerdo em (x, y). Cada pixel do glifo vira um bloco escala×escala. */
export function desenharTexto(img: ImagemRgb, texto: string, x: number, y: number, escala: number, cor: Cor): void {
  let cx = Math.round(x);
  const cy = Math.round(y);
  for (const ch of texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '')) {
    const g = GLIFOS[ch] ?? GLIFOS[ch.toUpperCase()] ?? GLIFOS[' ']!;
    for (let gy = 0; gy < GLIFO_ALTURA; gy++) {
      const linha = g[gy]!;
      for (let gx = 0; gx < GLIFO_LARGURA; gx++) {
        if (linha[gx] === '#') pintarRetangulo(img, cx + gx * escala, cy + gy * escala, escala, escala, cor);
      }
    }
    cx += avanco(escala);
  }
}

/**
 * Rótulo: caixa escura semitransparente com o texto claro dentro (margem de
 * `escala` px em volta). Devolve a caixa desenhada.
 */
export function desenharRotulo(
  img: ImagemRgb,
  texto: string,
  x: number,
  y: number,
  escala: number,
  opcoes: { cor?: Cor; fundo?: Cor; alfaFundo?: number } = {},
): { x: number; y: number; largura: number; altura: number } {
  const { largura, altura } = medirTexto(texto, escala);
  const m = escala * 2;
  const caixa = { x: Math.round(x), y: Math.round(y), largura: largura + 2 * m, altura: altura + 2 * m };
  pintarRetangulo(img, caixa.x, caixa.y, caixa.largura, caixa.altura, opcoes.fundo ?? [0, 0, 0], opcoes.alfaFundo ?? 0.78);
  desenharTexto(img, texto, caixa.x + m, caixa.y + m, escala, opcoes.cor ?? [255, 255, 255]);
  return caixa;
}

/** Máscara (1 = aceso) do texto na escala dada, do tamanho de `medirTexto`. Útil para conferir pixels. */
export function mascaraTexto(texto: string, escala: number): { largura: number; altura: number; acesos: Uint8Array } {
  const { largura, altura } = medirTexto(texto, escala);
  const img = criarImagem(Math.max(1, largura), altura);
  desenharTexto(img, texto, 0, 0, escala, [255, 255, 255]);
  const acesos = new Uint8Array(largura * altura);
  for (let i = 0; i < acesos.length; i++) acesos[i] = img.dados[i * 3]! > 127 ? 1 : 0;
  return { largura, altura, acesos };
}
