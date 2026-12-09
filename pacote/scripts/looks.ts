// Looks de cor (V06): a cor da imagem muda num trecho de virada (R2 "moody",
// R3 P&B e vermelho, R4 frio). Também são os looks das cópias da grade (V05).
//
//   pb          preto e branco com um pouco de contraste (estilizado)
//   tinta       monocromático numa cor do estilo, ex.: vermelho (estilizado)
//   moody       menos exposição, menos saturação e vinheta (parcial: pele protegida)
//   quente      puxa para o laranja (parcial)
//   frio        sombras azuladas, pele quase intacta (parcial)
//   flash-cor   banho rápido de uma cor do estilo que se apaga (estilizado, curto)
//   contraste   mais contraste e saturação (só na grade, V05)
//
// Onde é aplicado: no Chrome, como um filtro SVG (`feColorMatrix` + `feComponentTransfer`,
// em sRGB) no embrulho `.look-v` de cada vídeo da pessoa (vídeo base, recortes da pessoa e
// cópias da grade). O vídeo base não é refeito: trocar de look só reescreve o HTML.
// A entrada e a saída são quadro a quadro: cada quadro da transição troca para um filtro
// estático de intensidade k/PASSOS (o Chrome não refaz um filtro SVG quando um atributo
// muda; CONTRATO, V04). A vinheta do moody fica dentro do próprio filtro (`feImage` +
// multiplicação), então o recorte da pessoa recebe a mesma vinheta que o vídeo base.
//
// Tudo aqui é puro: `aplicarLook` reproduz em JS o que o filtro faz com uma cor, e o teste
// da pele (máscara do T09) e a folha comparativa usam a mesma conta.

export const LOOKS = ['nenhum', 'pb', 'tinta', 'moody', 'quente', 'frio', 'flash-cor', 'contraste'] as const;
export type Look = (typeof LOOKS)[number];
/** Looks que o plano escolhe por trecho (`looks.trechos[].look`). */
export const LOOKS_TRECHO = ['pb', 'tinta', 'moody', 'quente', 'frio', 'flash-cor'] as const;
export type LookTrecho = (typeof LOOKS_TRECHO)[number];
/** Looks das cópias da grade (V05): um estado parado, sem o pulso do flash. */
export const LOOKS_GRADE = ['nenhum', 'pb', 'tinta', 'moody', 'quente', 'frio', 'contraste'] as const;
/** Looks parciais: a imagem continua "natural" e a pele não pode ficar verde nem cinza. */
export const LOOKS_PARCIAIS: readonly Look[] = ['moody', 'quente', 'frio', 'contraste'];
/** Looks que usam uma cor do estilo. */
export const LOOKS_COM_COR: readonly Look[] = ['tinta', 'flash-cor'];

/** Degraus de intensidade das transições (um filtro estático por degrau). */
export const PASSOS = 12;
const FPS = 30;

export type Rgb = [number, number, number];
/** Matriz 4×5 do `feColorMatrix` (linhas R, G, B, A; colunas R, G, B, A, deslocamento). */
export type Matriz = number[];
/** Tabelas do `feComponentTransfer` (type="table") por canal; null = identidade. */
export type Tabelas = { r: number[]; g: number[]; b: number[] } | null;

export type DefinicaoLook = {
  look: Look;
  matriz: Matriz;
  tabelas: Tabelas;
  /** Escurecimento máximo das bordas (0 = sem vinheta). */
  vinheta: number;
  /** Cor usada (tinta e flash-cor), em hex. */
  cor: string | null;
};

// ------------------------------------------------------------ matrizes

const IDENT: Matriz = [1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0];
/** Pesos de luminância Rec. 709 (os mesmos do `saturate` do CSS/SVG). */
const LR = 0.2126;
const LG = 0.7152;
const LB = 0.0722;

/** Composição: aplica `a` e depois `b`. */
function compor(b: Matriz, a: Matriz): Matriz {
  const out: number[] = [];
  for (let i = 0; i < 4; i++) {
    for (let j = 0; j < 5; j++) {
      let v = j === 4 ? b[i * 5 + 4]! : 0;
      for (let k = 0; k < 4; k++) v += b[i * 5 + k]! * (j < 4 ? a[k * 5 + j]! : a[k * 5 + 4]!);
      out.push(v);
    }
  }
  return out;
}

function saturacao(s: number): Matriz {
  return [
    LR + (1 - LR) * s, LG - LG * s, LB - LB * s, 0, 0,
    LR - LR * s, LG + (1 - LG) * s, LB - LB * s, 0, 0,
    LR - LR * s, LG - LG * s, LB + (1 - LB) * s, 0, 0,
    0, 0, 0, 1, 0,
  ];
}

function ganhos(r: number, g: number, b: number): Matriz {
  return [r, 0, 0, 0, 0, 0, g, 0, 0, 0, 0, 0, b, 0, 0, 0, 0, 0, 1, 0];
}

/** Cinza (luminância) multiplicado pela cor `t` em cada canal. */
function monocromatico(t: Rgb, peso = 1): Matriz {
  const linha = (c: number) => [LR * c * peso, LG * c * peso, LB * c * peso, 0, 0];
  return [...linha(t[0]), ...linha(t[1]), ...linha(t[2]), 0, 0, 0, 1, 0];
}

function curva(pontos: number[]): number[] {
  return pontos.map((v) => Math.round(Math.min(1, Math.max(0, v)) * 10000) / 10000);
}

/** Contraste em volta do cinza médio, como tabela de 5 pontos. */
function contraste(c: number): number[] {
  return curva([0, 0.25, 0.5, 0.75, 1].map((x) => 0.5 + (x - 0.5) * c));
}

export function hexParaRgb(hex: string): Rgb | null {
  const m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return null;
  const h = m[1]!.length === 3 ? m[1]!.split('').map((c) => c + c).join('') : m[1]!;
  return [parseInt(h.slice(0, 2), 16) / 255, parseInt(h.slice(2, 4), 16) / 255, parseInt(h.slice(4, 6), 16) / 255];
}

/** Cor padrão de cada look com cor (vermelho de R3 e salmão de R3). */
export const COR_PADRAO: Readonly<Record<'tinta' | 'flash-cor', string>> = { tinta: '#C8372D', 'flash-cor': '#FF7A59' };

/**
 * Definição de um look com intensidade total. `cor` (hex) só vale em `tinta` e `flash-cor`.
 * Os parâmetros dos looks parciais foram ajustados no corpus para a pele continuar pele
 * (teste `looks.test.ts` e folha `testes/saidas/v06/`).
 */
export function definirLook(look: Look, cor: string | null = null, proteger: 'pele' | 'comida' = 'pele'): DefinicaoLook {
  // V26: com `looks.proteger: "comida"` (Caderno de Receita), os looks parciais são limitados para o
  // tomate, a alface e o chocolate não mudarem de cor (veja `protegerComida`).
  if (proteger === 'comida' && LOOKS_PARCIAIS.includes(look)) return protegerComida(definirLook(look, cor));
  const corLook = look === 'tinta' || look === 'flash-cor' ? (hexParaRgb(cor ?? '') ? cor! : COR_PADRAO[look]) : null;
  const base = { look, tabelas: null as Tabelas, vinheta: 0, cor: corLook ? corLook.toUpperCase() : null };
  switch (look) {
    case 'nenhum':
      return { ...base, matriz: IDENT };
    case 'pb': {
      const c = contraste(1.14);
      return { ...base, matriz: saturacao(0), tabelas: { r: c, g: c, b: c } };
    }
    case 'tinta': {
      // A cor normalizada pelo canal mais forte: as luzes ficam na cor, as sombras no preto.
      const rgb = hexParaRgb(corLook!)!;
      const m = Math.max(...rgb, 1e-6);
      const t: Rgb = [rgb[0] / m, rgb[1] / m, rgb[2] / m];
      const c = contraste(1.1);
      return { ...base, matriz: monocromatico(t, 1.08), tabelas: { r: c, g: c, b: c } };
    }
    case 'moody': {
      // Saturação 0,85 e a exposição cai ~20% nos meios-tons e nas luzes; as sombras quase não
      // caem (senão a pele escura perde a cor). A pele perde brilho, não a cor.
      const t = curva([0, 0.205, 0.415, 0.63, 0.84]);
      return { ...base, matriz: saturacao(0.85), tabelas: { r: t, g: t, b: t }, vinheta: 0.42 };
    }
    case 'quente':
      return { ...base, matriz: compor(saturacao(1.0), ganhos(1.035, 1.0, 0.925)) };
    case 'frio':
      // Divisão de tons: as sombras puxam para o azul-petróleo; meios-tons e luzes quase intactos.
      return {
        ...base,
        matriz: IDENT,
        tabelas: {
          r: curva([0, 0.115, 0.24, 0.365, 0.487, 0.612, 0.737, 0.862, 0.985]),
          g: curva([0.012, 0.13, 0.255, 0.38, 0.505, 0.63, 0.755, 0.88, 0.998]),
          b: curva([0.045, 0.15, 0.268, 0.393, 0.52, 0.645, 0.77, 0.885, 0.998]),
        },
      };
    case 'flash-cor': {
      // Banho de cor: 55% da imagem vira a cor (com a luz da imagem), 45% fica a original.
      const rgb = hexParaRgb(corLook!)!;
      const a = 0.55;
      const mono = monocromatico(rgb, 0.9);
      const m = IDENT.map((v, i) => v * (1 - a) + mono[i]! * a);
      // Um pouco da cor também nas sombras (lift), como o banho do R3.
      for (let c = 0; c < 3; c++) m[c * 5 + 4] = a * 0.22 * rgb[c]!;
      m[18] = 1;
      return { ...base, matriz: m };
    }
    case 'contraste': {
      const c = contraste(1.14);
      return { ...base, matriz: saturacao(1.15), tabelas: { r: c, g: c, b: c } };
    }
  }
}

// ------------------------------------------------------------ proteção de comida (V26)

/**
 * Cores de referência da comida (sRGB): vermelhos (tomate, pimentão, morango), verdes (alface,
 * manjericão, limão), marrons (chocolate, pão, carne assada) e amarelos (gema, queijo). Medidas
 * em fotos de bancada do corpus e de referência; a folha de teste é `ferramentas/v26/comida.ts`.
 */
export const CORES_COMIDA: Readonly<Record<string, string>> = {
  tomate: '#D8321E',
  'tomate-maduro': '#B5261A',
  morango: '#C9243A',
  pimentao: '#E04A1F',
  alface: '#6FA83A',
  manjericao: '#3F7A2C',
  limao: '#8DBE3C',
  chocolate: '#4A2C1D',
  'chocolate-ao-leite': '#7B4A2E',
  'pao-assado': '#B97A3F',
  gema: '#F2A81D',
  queijo: '#F3D27A',
};

/** Limites da proteção de comida: ΔE (CIE76, Lab) e giro de matiz (graus a*b*) em cada cor de referência. */
export const LIMITES_COMIDA = { deltaEMax: 5.5, giroMax: 6 } as const;

/** ΔE (CIE76) entre duas cores sRGB. */
export function deltaE(a: Rgb, b: Rgb): number {
  const x = rgbParaLab(a);
  const y = rgbParaLab(b);
  return Math.hypot(x.l - y.l, x.a - y.a, x.b - y.b);
}

/** Pior ΔE e pior giro de matiz do look nas cores de comida (só as com croma > 12 contam no giro). */
export function medirComida(d: DefinicaoLook): { deltaE: number; giro: number; pior: string } {
  let pior = { deltaE: 0, giro: 0, pior: '' };
  for (const [nome, hex] of Object.entries(CORES_COMIDA)) {
    const c = hexParaRgb(hex)!;
    const depois = aplicarLook(c, d);
    const e = deltaE(c, depois);
    const m0 = medirCor(c);
    const m1 = medirCor(depois);
    let giro = Math.abs(m1.matiz - m0.matiz);
    if (giro > 180) giro = 360 - giro;
    if (m0.croma <= 12) giro = 0;
    if (e > pior.deltaE) pior = { ...pior, deltaE: e, pior: nome };
    if (giro > pior.giro) pior = { ...pior, giro };
  }
  return pior;
}

/**
 * O look parcial com a maior intensidade (passos de 1/64) em que nenhuma cor de comida passa de
 * `LIMITES_COMIDA`: o quente continua quente, mas o tomate não vira laranja nem a salada fica amarela;
 * o moody escurece bem menos a comida. Intensidade 1 se o look já cabe.
 */
export function protegerComida(d: DefinicaoLook): DefinicaoLook {
  const cabe = (x: DefinicaoLook) => {
    const m = medirComida(x);
    return m.deltaE <= LIMITES_COMIDA.deltaEMax && m.giro <= LIMITES_COMIDA.giroMax;
  };
  if (cabe(d)) return d;
  let melhor = 0;
  for (let i = 64; i >= 1; i--) {
    if (cabe(interpolarLook(d, i / 64))) {
      melhor = i / 64;
      break;
    }
  }
  return interpolarLook(d, melhor);
}

/** O look com intensidade `f` (0 = imagem original, 1 = look inteiro). */
export function interpolarLook(d: DefinicaoLook, f: number): DefinicaoLook {
  const k = Math.min(1, Math.max(0, f));
  const mix = (a: number, b: number) => a + (b - a) * k;
  const tab = (t: number[]) => t.map((v, i) => mix(i / (t.length - 1), v));
  return {
    ...d,
    matriz: d.matriz.map((v, i) => mix(IDENT[i]!, v)),
    tabelas: d.tabelas ? { r: tab(d.tabelas.r), g: tab(d.tabelas.g), b: tab(d.tabelas.b) } : null,
    vinheta: d.vinheta * k,
  };
}

// ------------------------------------------------------------ modelo (o que o filtro faz com uma cor)

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

function tabela(t: number[], c: number): number {
  const n = t.length - 1;
  const k = Math.min(n - 1, Math.floor(c * n));
  return t[k]! + (c * n - k) * (t[k + 1]! - t[k]!);
}

/**
 * Cor (sRGB 0–1) depois do look, como o Chrome calcula (`color-interpolation-filters="sRGB"`):
 * matriz, corte em [0, 1], tabelas. Sem a vinheta (que depende da posição; veja `vinhetaEm`).
 */
export function aplicarLook(rgb: Rgb, d: DefinicaoLook): Rgb {
  const m = d.matriz;
  const out: number[] = [];
  for (let i = 0; i < 3; i++) out.push(clamp01(m[i * 5]! * rgb[0] + m[i * 5 + 1]! * rgb[1] + m[i * 5 + 2]! * rgb[2] + m[i * 5 + 3]! + m[i * 5 + 4]!));
  if (!d.tabelas) return out as Rgb;
  return [clamp01(tabela(d.tabelas.r, out[0]!)), clamp01(tabela(d.tabelas.g, out[1]!)), clamp01(tabela(d.tabelas.b, out[2]!))];
}

/** Raio interno (sem escurecer) e externo (escurecimento total) da vinheta, em fração da meia-diagonal. */
const VINHETA = { interno: 0.45, externo: 1.0 };

/** Fator da vinheta (multiplica a cor) no ponto normalizado (x, y) do quadro. */
export function vinhetaEm(x: number, y: number, forca: number): number {
  const dx = (x - 0.5) / 0.5;
  const dy = (y - 0.5) / 0.5;
  const r = Math.sqrt(dx * dx + dy * dy) / Math.SQRT2;
  const t = clamp01((r - VINHETA.interno) / (VINHETA.externo - VINHETA.interno));
  return 1 - forca * t * t * (3 - 2 * t);
}

// ------------------------------------------------------------ pele (CIELAB)

/** sRGB (0–1) → CIELAB (D65). */
export function rgbParaLab(rgb: Rgb): { l: number; a: number; b: number } {
  const lin = rgb.map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  const x = (0.4124 * lin[0]! + 0.3576 * lin[1]! + 0.1805 * lin[2]!) / 0.95047;
  const y = 0.2126 * lin[0]! + 0.7152 * lin[1]! + 0.0722 * lin[2]!;
  const z = (0.0193 * lin[0]! + 0.1192 * lin[1]! + 0.9505 * lin[2]!) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 * t + 16) / 116);
  return { l: 116 * f(y) - 16, a: 500 * (f(x) - f(y)), b: 200 * (f(y) - f(z)) };
}

export type MedidaPele = {
  /** Ângulo de matiz no plano a*b* (graus). Pele fica em ~25–70°; verde passa de ~90°. */
  matiz: number;
  /** Croma C*ab. Pele fica em ~12–35; abaixo de ~8 parece cinza. */
  croma: number;
  luminosidade: number;
};

export function medirCor(rgb: Rgb): MedidaPele {
  const { l, a, b } = rgbParaLab(rgb);
  let h = (Math.atan2(b, a) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { matiz: h, croma: Math.hypot(a, b), luminosidade: l };
}

/** Média (em Lab) de um conjunto de cores de pele. */
export function medirPele(cores: readonly Rgb[]): MedidaPele {
  let sa = 0;
  let sb = 0;
  let sl = 0;
  for (const c of cores) {
    const { l, a, b } = rgbParaLab(c);
    sa += a;
    sb += b;
    sl += l;
  }
  const n = Math.max(1, cores.length);
  let h = (Math.atan2(sb / n, sa / n) * 180) / Math.PI;
  if (h < 0) h += 360;
  return { matiz: h, croma: Math.hypot(sa / n, sb / n), luminosidade: sl / n };
}

/** Limites da proteção de pele dos looks parciais. */
export const LIMITES_PELE = {
  /** Matiz da pele depois do look (graus a*b*): abaixo é magenta, acima é amarelo-esverdeado. */
  matizMin: 20,
  matizMax: 75,
  /** Quanto o matiz pode girar. */
  giroMax: 10,
  /** Croma depois / croma antes: abaixo disso a pele fica cinza. */
  cromaMin: 0.7,
  /** E também não pode saturar demais (pele "laranja"): até 135% do croma original, ou até
   * +10 de croma numa pele muito clara (pouco croma de partida, a razão engana). */
  cromaMax: 1.35,
  cromaAumentoMax: 10,
} as const;

export type AvaliacaoPele = { antes: MedidaPele; depois: MedidaPele; giro: number; razaoCroma: number; ok: boolean; motivo: string | null };

export function avaliarPele(cores: readonly Rgb[], d: DefinicaoLook): AvaliacaoPele {
  const antes = medirPele(cores);
  const depois = medirPele(cores.map((c) => aplicarLook(c, d)));
  return julgarPele(antes, depois);
}

export function julgarPele(antes: MedidaPele, depois: MedidaPele): AvaliacaoPele {
  let giro = depois.matiz - antes.matiz;
  if (giro > 180) giro -= 360;
  if (giro < -180) giro += 360;
  const razaoCroma = antes.croma > 0 ? depois.croma / antes.croma : 1;
  const L = LIMITES_PELE;
  const motivo =
    depois.matiz > L.matizMax && depois.matiz < 200 ? `a pele fica esverdeada/amarelada (matiz ${depois.matiz.toFixed(0)}°)` :
    depois.matiz < L.matizMin || depois.matiz >= 200 ? `a pele fica magenta (matiz ${depois.matiz.toFixed(0)}°)` :
    Math.abs(giro) > L.giroMax ? `a matiz da pele gira ${giro.toFixed(1)}°` :
    razaoCroma < L.cromaMin ? `a pele perde cor (croma ${Math.round(razaoCroma * 100)}% do original): fica cinza` :
    razaoCroma > L.cromaMax && depois.croma - antes.croma > L.cromaAumentoMax ? `a pele satura demais (croma ${Math.round(razaoCroma * 100)}% do original)` :
    null;
  return { antes, depois, giro, razaoCroma, ok: motivo === null, motivo };
}

// ------------------------------------------------------------ filtros SVG

const n4 = (v: number) => String(Math.round(v * 10000) / 10000);

/** Chave do filtro: look + cor (sem o #). */
export function chaveLook(look: Look, cor: string | null): string {
  return look === 'tinta' || look === 'flash-cor' ? `${look}-${(cor ?? COR_PADRAO[look]).replace('#', '').toLowerCase()}` : look;
}

/** Id do filtro de um look no degrau `k` (1..PASSOS). */
export function idFiltro(look: Look, cor: string | null, k: number = PASSOS): string {
  return `look-${chaveLook(look, cor)}-${k}`;
}

/** Valor de `filter` (CSS) de um look num degrau; `none` para nenhum/0. */
export function filtroCss(look: Look, cor: string | null, k: number = PASSOS): string {
  return look === 'nenhum' || k <= 0 ? 'none' : `url(#${idFiltro(look, cor, k)})`;
}

/** Imagem da vinheta (branco no centro, preto na borda), para o `feImage`. */
function imagemVinheta(): string {
  // Gradiente radial na caixa do elemento (objectBoundingBox): elipse com a proporção do quadro.
  const paradas = Array.from({ length: 9 }, (_, i) => {
    const r = i / 8;
    const t = clamp01((r - VINHETA.interno) / (VINHETA.externo - VINHETA.interno));
    const v = Math.round((1 - t * t * (3 - 2 * t)) * 255);
    return `<stop offset='${(r * 100).toFixed(1)}%' stop-color='rgb(${v},${v},${v})'/>`;
  }).join('');
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='1080' height='1920' viewBox='0 0 1080 1920' preserveAspectRatio='none'><defs><radialGradient id='v' cx='50%' cy='50%' r='70.71%'>${paradas}</radialGradient></defs><rect width='1080' height='1920' fill='url(#v)'/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`;
}

function filtroSvg(id: string, d: DefinicaoLook): string {
  const partes = [`<feColorMatrix type="matrix" values="${d.matriz.map(n4).join(' ')}" result="m"/>`];
  if (d.tabelas) {
    const t = d.tabelas;
    partes.push(`<feComponentTransfer result="t"><feFuncR type="table" tableValues="${t.r.map(n4).join(' ')}"/><feFuncG type="table" tableValues="${t.g.map(n4).join(' ')}"/><feFuncB type="table" tableValues="${t.b.map(n4).join(' ')}"/></feComponentTransfer>`);
  }
  if (d.vinheta > 0) {
    // Multiplica pela vinheta: k1·cor·vinheta + k2·cor (com k1 = força, k2 = 1 − força). O alfa da
    // vinheta é 1, então o alfa do recorte da pessoa se mantém.
    partes.push(`<feImage href="${imagemVinheta()}" x="0" y="0" width="1080" height="1920" preserveAspectRatio="none" result="v"/>`);
    partes.push(`<feComposite in="${d.tabelas ? 't' : 'm'}" in2="v" operator="arithmetic" k1="${n4(d.vinheta)}" k2="${n4(1 - d.vinheta)}" k3="0" k4="0"/>`);
  }
  return `<filter id="${id}" x="0%" y="0%" width="100%" height="100%" color-interpolation-filters="sRGB">${partes.join('')}</filter>`;
}

export type UsoLook = { look: Look; cor: string | null };

/**
 * `<svg>` (sem tamanho, fora da tela) com os filtros dos looks usados, em todos os degraus.
 * A vinheta do moody é um `feImage` (gradiente radial em data: URI, no tamanho do quadro).
 */
export function svgLooks(usos: readonly UsoLook[], proteger: 'pele' | 'comida' = 'pele'): string {
  const vistos = new Set<string>();
  const filtros: string[] = [];
  for (const u of usos) {
    if (u.look === 'nenhum') continue;
    const chave = chaveLook(u.look, u.cor);
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    const d = definirLook(u.look, u.cor, proteger);
    for (let k = 1; k <= PASSOS; k++) filtros.push(`        ${filtroSvg(idFiltro(u.look, u.cor, k), interpolarLook(d, k / PASSOS))}`);
  }
  if (!filtros.length) return '';
  return `      <svg id="looks-filtros" width="0" height="0" aria-hidden="true" style="position: absolute; left: 0; top: 0; width: 0; height: 0; overflow: hidden">\n        <defs>\n${filtros.join('\n')}\n        </defs>\n      </svg>`;
}

// ------------------------------------------------------------ trechos do plano

/** Trecho do plano (`looks.trechos[]`). */
export type TrechoLookPlano = {
  /** D27: o que muda aqui, em palavras simples para o criador (vai para a proposta). */
  sugestao?: string;
  inicio: number;
  fim: number;
  look: LookTrecho;
  /** Tinta e flash-cor: nome de uma cor do estilo (`alerta`, `acento_2`...) ou hex. Padrão: a do estilo. */
  cor?: string;
  /** `animada` (padrão): o look entra e sai em ~0,3 s; `seca`: liga e desliga no corte. */
  transicao?: 'animada' | 'seca';
  /** V11: a frase que o look ilustra (como na transcrição, dentro do trecho). Obrigatória. */
  fala?: string;
  /** V11: por que este look ilustra esta frase. Obrigatória. */
  nota?: string;
};
export type TrechoLookResolvido = TrechoLookPlano & { quadros: [number, number] };

/** Duração máxima recomendada do flash de cor (s); acima disso o plano avisa. */
export const FLASH_MAX_S = 1.5;
/** Quadros para a cor do flash chegar ao máximo. */
const FLASH_SUBIDA_Q = 2;

/** Quadros de entrada/saída de um look animado (~0,3 s, até 30% do trecho). */
export function quadrosTransicaoLook(durQ: number): number {
  return Math.max(1, Math.min(9, Math.floor(durQ * 0.3)));
}

const suave = (x: number) => x * x * (3 - 2 * x);

/** Intensidade (0–1) do look no quadro `k` do trecho de `durQ` quadros. */
export function intensidadeLook(look: Look, k: number, durQ: number, transicao: 'animada' | 'seca' = 'animada'): number {
  if (k < 0 || k >= durQ) return 0;
  if (look === 'flash-cor') {
    // Sobe em 2 quadros e se apaga devagar até o fim do trecho.
    if (k < FLASH_SUBIDA_Q) return (k + 1) / (FLASH_SUBIDA_Q + 1);
    const resto = Math.max(1, durQ - FLASH_SUBIDA_Q);
    return 1 - suave((k - FLASH_SUBIDA_Q + 1) / resto) * 0.999;
  }
  if (transicao === 'seca') return 1;
  const n = quadrosTransicaoLook(durQ);
  if (k < n) return suave((k + 1) / (n + 1));
  if (k >= durQ - n) return suave((durQ - k) / (n + 1));
  return 1;
}

/** Degrau (0..PASSOS) do look no quadro global `q`, pelos trechos. */
export type QuadroLook = { trecho: TrechoLookResolvido; look: LookTrecho; cor: string | null; k: number; f: number } | null;

export function lookEm(trechos: readonly (TrechoLookResolvido & { corHex: string | null })[], q: number): QuadroLook {
  for (const t of trechos) {
    if (q < t.quadros[0] || q >= t.quadros[1]) continue;
    const f = intensidadeLook(t.look, q - t.quadros[0], t.quadros[1] - t.quadros[0], t.transicao);
    return { trecho: t, look: t.look, cor: t.corHex, k: Math.round(f * PASSOS), f };
  }
  return null;
}

export type HtmlLooks = {
  /** `<svg>` com os filtros (vai logo no começo do `#main`). */
  svg: string;
  /** Embrulha um vídeo da pessoa no `.look-v` (com z-index fora do layout; sem, dentro do embrulho do layout). */
  embrulhar: (video: string, z: number | null) => string;
  anim: string[];
  css: string;
  /** Trocas de filtro (para o relatório e o teste de custo). */
  trocas: number;
};

/**
 * Marcação e animação dos looks: cada vídeo da pessoa fica num `<div class="look-v">` e a
 * timeline da raiz troca o `filter` de todos (`.look-v`) em cada quadro em que o degrau muda
 * (meio milissegundo antes, como a legenda e o layout). Fora dos trechos: `none`.
 * Sem trechos (e sem looks na grade), devolve null e a página não muda.
 */
export function htmlLooks(
  trechos: readonly (TrechoLookResolvido & { corHex: string | null })[],
  quadros: number,
  opcoes: { adiantoS: number; usosGrade?: readonly UsoLook[]; proteger?: 'pele' | 'comida' },
): HtmlLooks | null {
  const usosGrade = (opcoes.usosGrade ?? []).filter((u) => u.look !== 'nenhum');
  if (!trechos.length && !usosGrade.length) return null;
  const usos: UsoLook[] = [...trechos.map((t) => ({ look: t.look as Look, cor: t.corHex })), ...usosGrade];
  const anim: string[] = [];
  const quando = (q: number) => Math.max(0, q / FPS - opcoes.adiantoS).toFixed(4);
  let atual = 'none';
  let trocas = 0;
  const ord = [...trechos].sort((a, b) => a.quadros[0] - b.quadros[0]);
  let inicial = 'none';
  for (const t of ord) {
    for (let q = t.quadros[0]; q <= Math.min(quadros, t.quadros[1]); q++) {
      const g = lookEm(ord, q);
      const v = g ? filtroCss(g.look, g.cor, g.k) : 'none';
      if (v === atual) continue;
      if (q === 0) inicial = v;
      else {
        anim.push(`tl.set('.look-v', { filter: ${JSON.stringify(v)} }, ${quando(q)});`);
        trocas++;
      }
      atual = v;
    }
  }
  const embrulhar = (video: string, z: number | null) =>
    `      <div class="look-v" style="${z === null ? '' : `z-index: ${z}; `}filter: ${inicial}">\n  ${video}\n      </div>`;
  const css = `      .look-v { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; }`;
  return { svg: svgLooks(usos, opcoes.proteger), embrulhar, anim, css, trocas };
}
