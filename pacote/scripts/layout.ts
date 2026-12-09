// Layouts do vídeo da pessoa (V05): o vídeo deixa de ser só o fundo e vira um
// elemento do quadro. Seis estados, escolhidos por trecho no plano
// (`decupagem.json` → `layout`) ou herdados do estilo (`layout_padrao`):
//
//   tela-cheia        o vídeo ocupa o quadro (v1)
//   janela            cartão com cantos e sombra sobre o fundo do estilo
//   metade-inferior   tela dividida: pessoa embaixo, metade de cima livre
//   metade-superior   tela dividida: pessoa em cima, metade de baixo livre
//   grade             2 a 4 cópias (com looks e rótulos opcionais)
//   pip               janelinha no canto, por cima de tudo (até de prints e B-rolls)
//
// Tudo aqui é puro e determinístico: o `compor` monta o HTML e a animação a
// partir do plano de layout, e a legenda, as zonas e o QA usam a mesma
// geometria (`janelasEm`). Cada cópia do vídeo é uma `JanelaVideo`: a caixa na
// tela e o recorte do quadro original (mesma proporção), escolhido para
// conter a cabeça (zona `rosto` do rosto.json) do trecho inteiro.

import { declaracaoTextura } from './texturas.ts';
import { filtroCss, LOOKS_GRADE } from './looks.ts';
import type { AmostraRosto, ArquivoRosto, Caixa, Ponto, Zonas } from './rastreamento.ts';
import { faixaHorizontal } from './faixa.ts';

export const LAYOUTS = ['tela-cheia', 'janela', 'metade-inferior', 'metade-superior', 'grade', 'pip'] as const;
export type NomeLayout = (typeof LAYOUTS)[number];
/** Looks das cópias da grade: os mesmos filtros dos looks por trecho (V06, `looks.ts`). */
export const LOOKS = LOOKS_GRADE;
export type Look = (typeof LOOKS_GRADE)[number];

/** Layout do estilo (`camera_e_legenda.layout_padrao`, V03/V15) no vocabulário do plano. */
export const LAYOUT_DO_ESTILO: Readonly<Record<string, NomeLayout>> = {
  'tela-cheia': 'tela-cheia',
  'dividida-grafico-em-cima': 'metade-inferior',
  'janela-fundo-claro': 'janela',
};

const L = 1080;
const A = 1920;
const FPS = 30;
/** Linha da divisão da tela dividida e da grade. */
export const DIVISAO_PX = 960;
/** V19: margem do card da pessoa no `metade-inferior` com `cartao` (lados, base e abaixo da divisão). */
export const MARGEM_CARTAO = 40;
/** Folga entre as células da grade. */
const VAO_GRADE = 12;
/** Janela: 3:4, centrada; o topo fica abaixo do terço superior útil (os blocos cabem em cima). */
const JANELA = { w: 780, h: 1040 };
/** PIP: 3:4, no canto de baixo à esquerda (o lado direito é dos botões da plataforma), com zoom 1,5 no rosto. */
const PIP = { w: 360, h: 480, zoom: 1.5 };
/** Folga acima da cabeça dentro do recorte (fração da altura do recorte). */
const FOLGA_CABECA = 0.06;
/** Fração mínima das amostras com a cabeça inteira no recorte para o enquadramento valer. */
export const MIN_ENQUADRAMENTO = 0.95;

/** Trecho do plano (`layout.trechos[]`), já no quadro. */
export type TrechoLayoutPlano = {
  /** D27: o que muda aqui, em palavras simples para o criador (vai para a proposta). */
  sugestao?: string;
  inicio: number;
  fim: number;
  layout: NomeLayout;
  /** Grade: quantas cópias (2 a 4; padrão 4). */
  copias?: number;
  /** Look de cada cópia, na ordem (grade). Padrão: todas `nenhum`. */
  looks?: Look[];
  /** Rótulo de cada cópia (grade; ex.: ["EDITADO", "ORIGINAL"]). */
  rotulos?: string[];
  /** `animada` (padrão): o vídeo desliza do estado anterior; `seca`: troca no corte. */
  transicao?: 'animada' | 'seca';
  /** V11: a frase que a troca de layout ilustra (como na transcrição, dentro do trecho). Obrigatória no plano. */
  fala?: string;
  /** V11: por que este layout ilustra esta frase. Obrigatória no plano. */
  nota?: string;
  /** V19 (só `metade-inferior`): a pessoa num card arredondado com margem, não colada nas bordas. */
  cartao?: boolean;
  /** V19: id da cena contínua que abriu este trecho sozinha (não veio do plano). */
  daCena?: string;
};

export type TrechoLayoutResolvido = TrechoLayoutPlano & { quadros: [number, number]; /** Veio do `layout_padrao` do estilo (não do plano). */ doEstilo?: boolean };

export type JanelaVideo = { tela: Caixa; recorte: Caixa; raio: number };

export type EstadoLayout = {
  layout: NomeLayout;
  copias: JanelaVideo[];
  looks: Look[];
  rotulos: string[];
  /** Área livre para os blocos (`zona: "area-livre"`), em px; null sem área livre. */
  areaLivre: Caixa | null;
  /** Linha-base preferida da legenda (fração da altura) neste layout, ou null (a do estilo). */
  linhaBase: number | null;
  /** O cartão com sombra (`--sombra-card`) atrás de cada cópia. */
  sombra: boolean;
  /** z-index do vídeo (o PIP fica acima de prints, B-rolls e cenas em tela cheia). */
  z: number;
};

export type SegmentoLayout = {
  q0: number;
  q1: number;
  origem: 'plano' | 'padrao';
  estado: EstadoLayout;
  /** Quadros de transição no começo do segmento (0 = troca seca). */
  transicaoQ: number;
  /** Amostras do rosto no trecho e quantas ficaram com a cabeça inteira no recorte da cópia 1. */
  enquadramento: { amostras: number; inteiras: number; fracao: number } | null;
};

export type PlanoLayout = {
  versao: 1;
  padrao: NomeLayout;
  /** Algum segmento fora da tela cheia (sem isso, a composição é a da v1). */
  ativo: boolean;
  segmentos: SegmentoLayout[];
};

type Tokens = ReadonlyMap<string, string>;
const num = (tk: Tokens, nome: string, padrao: number) => {
  const n = parseFloat(tk.get(nome) ?? '');
  return Number.isFinite(n) ? n : padrao;
};
const r2 = (x: number) => Math.round(x * 100) / 100;
const cx = (c: Caixa): Caixa => ({ x: r2(c.x), y: r2(c.y), w: r2(c.w), h: r2(c.h) });

/** Segmentos [q0, q1) do layout ao longo da edição: os trechos do plano e, entre eles, o padrão. */
export function segmentosDoPlano(trechos: readonly TrechoLayoutResolvido[], padrao: NomeLayout, quadros: number): { q0: number; q1: number; origem: 'plano' | 'padrao'; trecho: TrechoLayoutPlano }[] {
  const ord = [...trechos].sort((a, b) => a.quadros[0] - b.quadros[0]);
  const out: { q0: number; q1: number; origem: 'plano' | 'padrao'; trecho: TrechoLayoutPlano }[] = [];
  let q = 0;
  const vazio = (a: number, b: number) => {
    if (b > a) out.push({ q0: a, q1: b, origem: 'padrao', trecho: { inicio: a / FPS, fim: b / FPS, layout: padrao } });
  };
  for (const t of ord) {
    const a = Math.max(q, Math.min(quadros, t.quadros[0]));
    const b = Math.min(quadros, t.quadros[1]);
    if (b <= a) continue;
    vazio(q, a);
    out.push({ q0: a, q1: b, origem: t.doEstilo ? 'padrao' : 'plano', trecho: t });
    q = b;
  }
  vazio(q, quadros);
  return out;
}

/**
 * Folga (quadros) entre o conteúdo da área livre e o layout dividido (V11, decisão provisória: 0,3 s).
 * O layout com área livre abre no máximo isso antes do conteúdo entrar e fecha no máximo isso depois
 * de ele sair; um buraco maior que isso entre dois blocos volta para tela cheia. O QA reprova a área
 * livre vazia por mais que isso (`layout-area-vazia`).
 */
export const FOLGA_LAYOUT_Q = 9;
/** Buraco máximo (quadros) entre dois blocos para o layout do estilo não fechar e abrir de novo. */
export const JUNTAR_LAYOUT_Q = FOLGA_LAYOUT_Q;
/** Trecho mínimo de layout (quadros); abaixo disso o plano avisa `layout-curto`. */
export const MIN_TRECHO_LAYOUT_Q = 30;
/** Transições que mexem na imagem do vídeo (V11): só valem na tela cheia; num layout o `compor` as tira (`transicao-fora-da-tela-cheia`). */
export const TRANSICOES_SO_TELA_CHEIA = ['zoom-impacto', 'borrao-movimento'] as const;
/** Layouts com área livre (a parte do quadro sem a pessoa, onde os blocos ficam). */
export const LAYOUTS_COM_AREA_LIVRE: readonly NomeLayout[] = ['metade-inferior', 'metade-superior', 'janela', 'pip'];

/**
 * Trechos do `layout_padrao` do estilo (V05, sem `layout.padrao` no plano): o layout do estilo só
 * vale enquanto um bloco ocupa a área livre (V11: área livre nunca vazia). V13: abre junto com o
 * bloco (o vídeo anda para o lugar enquanto o bloco entra) e começa a fechar uma transição antes do
 * fim dele (o vídeo volta enquanto o bloco sai): a área livre nunca aparece sem o bloco. Antes abria
 * até a folga antes e fechava depois da saída, e a metade vazia aparecia na folha (0:06 e 0:14). Blocos com buraco menor que `juntar` (padrão: a folga) viram um trecho só;
 * buraco maior volta para tela cheia. Uma sobra de tela cheia menor que a folga até o começo, o
 * fim ou um trecho do plano é engolida. Trecho menor que `minimo` só cresce dentro da folga.
 * Os trechos do plano vencem: o do estilo só preenche o que eles não cobrem.
 */
export function trechosDoEstilo(
  blocos: readonly [number, number][],
  layout: NomeLayout,
  explicitos: readonly TrechoLayoutResolvido[],
  quadros: number,
  opcoes: { transicaoQ: number; juntar?: number; minimo?: number; folga?: number },
): TrechoLayoutResolvido[] {
  if (layout === 'tela-cheia' || !blocos.length) return [];
  const folga = opcoes.folga ?? FOLGA_LAYOUT_Q;
  const juntar = opcoes.juntar ?? folga;
  const minimo = opcoes.minimo ?? MIN_TRECHO_LAYOUT_Q;
  const antes = 0;
  const fecho = opcoes.transicaoQ;
  const exp = explicitos.map((t) => [Math.max(0, t.quadros[0]), Math.min(quadros, t.quadros[1])] as [number, number]).filter(([a, b]) => b > a).sort((a, b) => a[0] - b[0]);
  // Faixas livres (fora dos trechos do plano).
  const livres: [number, number][] = [];
  let q = 0;
  for (const [a, b] of exp) {
    if (a > q) livres.push([q, a]);
    q = Math.max(q, b);
  }
  if (q < quadros) livres.push([q, quadros]);
  const out: TrechoLayoutResolvido[] = [];
  for (const [l0, l1] of livres) {
    // Juntar e engolir pelo vazio real (do fim de um bloco ao começo do outro), sem contar a abertura.
    const brutos = blocos
      .map(([a, b]) => [Math.max(l0, a), Math.min(l1, b)] as [number, number])
      .filter(([a, b]) => b > a)
      .sort((x, y) => x[0] - y[0]);
    const juntos: [number, number][] = [];
    for (const r of brutos) {
      const u = juntos[juntos.length - 1];
      if (u && r[0] - u[1] <= juntar) u[1] = Math.max(u[1], r[1]);
      else juntos.push([r[0], r[1]]);
    }
    // A abertura (até `antes`) mais o que se engole antes do bloco nunca passa da folga, e a tela
    // cheia entre dois trechos dura pelo menos a folga (senão a abertura encolhe).
    const abertura: number[] = [];
    let fimAnt = l0;
    for (const r of juntos) {
      const a = r[0];
      if (a - l0 <= folga) {
        r[0] = l0;
        abertura.push(folga);
      } else {
        const ab = Math.min(antes, Math.max(0, a - fimAnt - folga));
        r[0] = a - ab;
        abertura.push(ab);
      }
      fimAnt = r[1];
      if (l1 - r[1] <= folga) r[1] = l1;
      else r[1] = Math.max(r[0] + 1, r[1] - fecho);
    }
    // Curto: cresce só dentro da folga e sem engolir a tela cheia até o vizinho.
    juntos.forEach((r, i) => {
      if (r[1] - r[0] >= minimo) return;
      const falta = minimo - (r[1] - r[0]);
      const prox = juntos[i + 1]?.[0] ?? l1 + folga;
      const depois = Math.max(0, Math.min(folga, prox - r[1] - folga, falta));
      r[1] = Math.min(l1, r[1] + depois);
      const ant = (juntos[i - 1]?.[1] ?? l0 - folga) + folga;
      if (r[0] > l0) r[0] = Math.min(r[0], Math.max(l0, ant, r[0] - Math.max(0, Math.min(folga - abertura[i]!, falta - depois))));
    });
    for (const r of juntos) {
      const u = out[out.length - 1];
      if (u && u.quadros[1] >= r[0]) {
        u.quadros[1] = Math.max(u.quadros[1], r[1]);
        u.fim = u.quadros[1] / FPS;
        continue;
      }
      out.push({ inicio: r[0] / FPS, fim: r[1] / FPS, layout, quadros: [r[0], r[1]], doEstilo: true });
    }
  }
  return out;
}

/**
 * Pedaços (quadros) de um trecho com área livre sem nenhum bloco nela por mais que a `folga`
 * (V11, `layout-area-vazia`): os buracos do trecho fora dos blocos, mais longos que a folga.
 */
export function vaziosNaAreaLivre(trecho: readonly [number, number], blocos: readonly (readonly [number, number])[], folga = FOLGA_LAYOUT_Q): [number, number][] {
  const cobertos = blocos
    .map(([a, b]) => [Math.max(trecho[0], a), Math.min(trecho[1], b)] as [number, number])
    .filter(([a, b]) => b > a)
    .sort((x, y) => x[0] - y[0]);
  const out: [number, number][] = [];
  let q = trecho[0];
  for (const [a, b] of cobertos) {
    if (a > q) out.push([q, a]);
    q = Math.max(q, b);
  }
  if (trecho[1] > q) out.push([q, trecho[1]]);
  return out.filter(([a, b]) => b - a > folga);
}

/** Caixas da tela de cada cópia, por layout (px). */
function telasDoLayout(nome: NomeLayout, copias: number, tk: Tokens, cartao = false): Caixa[] {
  const esq = num(tk, '--safe-esquerda', 64);
  const base = A - num(tk, '--safe-base', 440);
  const topo = num(tk, '--safe-topo', 240);
  switch (nome) {
    case 'tela-cheia':
      return [{ x: 0, y: 0, w: L, h: A }];
    case 'metade-inferior':
      if (cartao) return [{ x: MARGEM_CARTAO, y: DIVISAO_PX + MARGEM_CARTAO, w: L - 2 * MARGEM_CARTAO, h: A - DIVISAO_PX - 2 * MARGEM_CARTAO }];
      return [{ x: 0, y: DIVISAO_PX, w: L, h: A - DIVISAO_PX }];
    case 'metade-superior':
      return [{ x: 0, y: 0, w: L, h: DIVISAO_PX }];
    case 'janela': {
      // Topo da janela logo abaixo do terço superior útil + o espaço médio: os blocos cabem em cima.
      const y = Math.round(topo + (base - topo) / 3 + num(tk, '--espaco-md', 32));
      const h = Math.min(JANELA.h, A - y - 60);
      const w = Math.round((h * 3) / 4);
      return [{ x: Math.round((L - w) / 2), y, w, h }];
    }
    case 'pip':
      return [{ x: esq, y: base - PIP.h, w: PIP.w, h: PIP.h }];
    case 'grade': {
      const g = VAO_GRADE / 2;
      const cima = { x: 0, y: 0, w: L, h: DIVISAO_PX - g };
      const baixo = { x: 0, y: DIVISAO_PX + g, w: L, h: A - DIVISAO_PX - g };
      const meia = (c: Caixa, lado: 0 | 1): Caixa => ({ x: lado ? L / 2 + g : 0, y: c.y, w: L / 2 - g, h: c.h });
      if (copias <= 2) return [cima, baixo];
      if (copias === 3) return [cima, meia(baixo, 0), meia(baixo, 1)];
      return [meia(cima, 0), meia(cima, 1), meia(baixo, 0), meia(baixo, 1)];
    }
  }
}

/** Limites robustos da cabeça (zona `rosto`) no trecho, em px do quadro original. */
export type LimitesCabeca = { x0: number; y0: number; x1: number; y1: number; centroX: number } | null;

function percentil(v: number[], p: number): number {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]!;
}

export function limitesCabeca(amostras: readonly AmostraRosto[]): LimitesCabeca {
  const zs = amostras.filter((a) => a.detectado && a.zonas?.rosto).map((a) => a.zonas!.rosto!);
  if (!zs.length) return null;
  return {
    x0: percentil(zs.map((z) => z.x * L), 0),
    y0: percentil(zs.map((z) => z.y * A), 0),
    x1: percentil(zs.map((z) => (z.x + z.w) * L), 1),
    y1: percentil(zs.map((z) => (z.y + z.h) * A), 1),
    centroX: percentil(zs.map((z) => (z.x + z.w / 2) * L), 0.5),
  };
}

/**
 * Recorte do quadro original para uma caixa da tela: mesma proporção da caixa, largura
 * `L / zoom` (ou a altura inteira, se a caixa for mais estreita que o quadro), centrado na
 * cabeça na horizontal e com a cabeça (com a folga de cima) no topo do recorte.
 */
export function recorteParaTela(tela: Caixa, zoom: number, cabeca: LimitesCabeca): Caixa {
  const prop = tela.w / tela.h;
  let w = L / Math.max(1, zoom);
  let h = w / prop;
  if (h > A) {
    h = A;
    w = A * prop;
  }
  if (w > L) {
    w = L;
    h = w / prop;
  }
  const lim = (v: number, max: number) => Math.min(Math.max(0, v), Math.max(0, max));
  if (!cabeca) return cx({ x: lim((L - w) / 2, L - w), y: lim((A - h) * 0.3, A - h), w, h });
  // Na horizontal: a cabeça do trecho inteiro, se couber; senão, centrado na posição mediana.
  const x = lim(cabeca.x1 - cabeca.x0 <= w ? (cabeca.x0 + cabeca.x1) / 2 - w / 2 : cabeca.centroX - w / 2, L - w);
  let y = lim(cabeca.y0 - FOLGA_CABECA * h, A - h);
  // Cabeça mais alta que o recorte: centra (corta igual em cima e embaixo; o enquadramento acusa).
  if (cabeca.y1 > y + h) y = lim(cabeca.y1 - h + FOLGA_CABECA * h * 0.5, A - h);
  if (cabeca.y0 < y) y = lim((cabeca.y0 + cabeca.y1) / 2 - h / 2, A - h);
  return cx({ x, y, w, h });
}

/** Estado de um layout no trecho, com os recortes escolhidos pela cabeça. */
export function estadoDoLayout(t: TrechoLayoutPlano, tk: Tokens, cabeca: LimitesCabeca): EstadoLayout {
  const nome = t.layout;
  const n = nome === 'grade' ? Math.min(4, Math.max(2, Math.round(t.copias ?? 4))) : 1;
  const cartao = nome === 'metade-inferior' && t.cartao === true;
  const telas = telasDoLayout(nome, n, tk, cartao);
  // PIP: zoom de até 1,5 no rosto, menor se a cabeça (com folga) não couber no recorte.
  const zoom =
    nome === 'pip' && cabeca
      ? Math.max(1, Math.min(PIP.zoom, L / Math.max((cabeca.x1 - cabeca.x0) * 1.08, (cabeca.y1 - cabeca.y0) * (1 + 3 * FOLGA_CABECA) * (PIP.w / PIP.h))))
      : nome === 'pip'
        ? PIP.zoom
        : 1;
  const raioGrande = num(tk, '--raio-grande', 40);
  const raio = nome === 'janela' || cartao ? raioGrande : nome === 'pip' ? Math.round(raioGrande * 0.6) : nome === 'grade' ? num(tk, '--raio-pequeno', 12) : 0;
  const copias = telas.map((tela) => ({ tela: cx(tela), recorte: nome === 'tela-cheia' ? { x: 0, y: 0, w: L, h: A } : recorteParaTela(tela, zoom, cabeca), raio }));
  // Área livre na faixa simétrica em volta do centro do quadro (V11; `faixaHorizontal`).
  const { x: esq, w } = faixaHorizontal(num(tk, '--safe-esquerda', 64), num(tk, '--safe-direita', 150));
  const topo = num(tk, '--safe-topo', 240);
  const base = A - num(tk, '--safe-base', 440);
  const esp = num(tk, '--espaco-md', 32);
  const meiaLegenda = (num(tk, '--legenda-max-linhas', 2) * num(tk, '--legenda-tamanho', 84) * 1.1) / 2;
  let areaLivre: Caixa | null = null;
  // V19: com o card, a legenda fica na borda de cima dele e a área livre desce até ela.
  const divisao = cartao ? DIVISAO_PX + MARGEM_CARTAO : DIVISAO_PX;
  if (nome === 'metade-inferior') areaLivre = { x: esq, y: topo, w, h: divisao - meiaLegenda - esp - topo };
  else if (nome === 'metade-superior') {
    const y = DIVISAO_PX + meiaLegenda + esp;
    areaLivre = { x: esq, y, w, h: base - y };
  } else if (nome === 'janela' || nome === 'pip') areaLivre = { x: esq, y: topo, w, h: copias[0]!.tela.y - esp - topo };
  const looks = copias.map((_, i) => t.looks?.[i] ?? 'nenhum');
  const rotulos = nome === 'grade' ? copias.map((_, i) => (t.rotulos?.[i] ?? '').trim()) : [];
  return {
    layout: nome,
    copias,
    looks,
    rotulos,
    areaLivre: areaLivre && areaLivre.h > 0 ? cx(areaLivre) : null,
    linhaBase: nome === 'metade-inferior' || nome === 'metade-superior' || nome === 'grade' ? divisao / A : null,
    sombra: nome === 'janela' || nome === 'pip' || nome === 'grade' || cartao,
    z: nome === 'pip' ? Z_PIP : 1,
  };
}

/** z-index do vídeo no PIP: acima dos prints e B-rolls em tela cheia (10), das cenas (12) e dos cards (33); abaixo do callout (35). */
export const Z_PIP = 34;

/**
 * Quadros de transição: até a folga do layout (V11: 0,3 s; antes era ~1,5 × a entrada do estilo,
 * até 0,6 s), até 40% do trecho. Assim a abertura antes do bloco e o fechamento depois dele nunca
 * deixam a área livre vazia por mais que a folga.
 */
export function quadrosTransicao(tk: Tokens, durQ: number): number {
  const ms = num(tk, '--duracao-entrada', 300);
  const s = Math.min(FOLGA_LAYOUT_Q / FPS, Math.max(0.2, (ms / 1000) * 1.5));
  return Math.max(0, Math.min(Math.round(s * FPS), Math.floor(durQ * 0.4)));
}

const mesmaGeometria = (a: EstadoLayout, b: EstadoLayout) => JSON.stringify(a.copias) === JSON.stringify(b.copias);

/** Cabeça inteira (zona `rosto`, px do original) dentro do recorte. */
function cabecaDentro(z: Caixa, r: Caixa): boolean {
  const tol = 2;
  return z.x * L >= r.x - tol && z.y * A >= r.y - tol && (z.x + z.w) * L <= r.x + r.w + tol && (z.y + z.h) * A <= r.y + r.h + tol;
}

/**
 * Plano de layout da edição: segmentos com estado, transição e enquadramento medido.
 * `rosto`: o rosto da edição no quadro ORIGINAL (antes do layout).
 */
export function resolverLayouts(
  segs: ReturnType<typeof segmentosDoPlano>,
  padrao: NomeLayout,
  rosto: Pick<ArquivoRosto, 'amostras'> | null,
  tk: Tokens,
): PlanoLayout {
  const out: SegmentoLayout[] = [];
  for (const s of segs) {
    const amostras = rosto ? rosto.amostras.filter((a) => a.t >= s.q0 / FPS - 1e-6 && a.t < s.q1 / FPS - 1e-6) : [];
    const estado = estadoDoLayout(s.trecho, tk, limitesCabeca(amostras));
    const ant = out.at(-1);
    const seca = s.trecho.transicao === 'seca' || !ant || mesmaGeometria(ant.estado, estado);
    let enquadramento: SegmentoLayout['enquadramento'] = null;
    if (estado.layout !== 'tela-cheia') {
      const com = amostras.filter((a) => a.detectado && a.zonas?.rosto);
      const inteiras = com.filter((a) => cabecaDentro(a.zonas!.rosto!, estado.copias[0]!.recorte)).length;
      enquadramento = { amostras: com.length, inteiras, fracao: com.length ? Math.round((inteiras / com.length) * 1000) / 1000 : 1 };
    }
    out.push({ q0: s.q0, q1: s.q1, origem: s.origem, estado, transicaoQ: seca ? 0 : quadrosTransicao(tk, s.q1 - s.q0), enquadramento });
  }
  return { versao: 1, padrao, ativo: out.some((s) => s.estado.layout !== 'tela-cheia'), segmentos: out };
}

// ------------------------------------------------------------ geometria no tempo

/** Curva cubic-bezier do CSS (x → y). */
export function curvaBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx3 = 3 * x1;
  const bx = 3 * (x2 - x1) - cx3;
  const ax = 1 - cx3 - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx3) * t;
  const sy = (t: number) => ((ay * t + by) * t + cy) * t;
  return (x) => {
    if (x <= 0) return 0;
    if (x >= 1) return 1;
    let lo = 0;
    let hi = 1;
    let t = x;
    for (let i = 0; i < 40; i++) {
      const v = sx(t);
      if (Math.abs(v - x) < 1e-7) break;
      if (v < x) lo = t;
      else hi = t;
      t = (lo + hi) / 2;
    }
    return sy(t);
  };
}

/** Easing das transições: `--easing-padrao` do estilo. */
export function easingLayout(tk: Tokens): (x: number) => number {
  const v = tk.get('--easing-padrao') ?? 'cubic-bezier(0.65, 0, 0.35, 1)';
  const m = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(v);
  return m ? curvaBezier(+m[1]!, +m[2]!, +m[3]!, +m[4]!) : (x) => x;
}

const mix = (a: number, b: number, f: number) => a + (b - a) * f;
const mixCaixa = (a: Caixa, b: Caixa, f: number): Caixa => ({ x: mix(a.x, b.x, f), y: mix(a.y, b.y, f), w: mix(a.w, b.w, f), h: mix(a.h, b.h, f) });

/** Cópia visível num quadro: geometria e se aparece. */
export type CopiaNoQuadro = JanelaVideo & { visivel: boolean; look: Look };
export type QuadroLayout = { segmento: SegmentoLayout; copias: CopiaNoQuadro[]; sombra: boolean; z: number; emTransicao: boolean };

export function segmentoEm(plano: Pick<PlanoLayout, 'segmentos'>, q: number): SegmentoLayout | null {
  const s = plano.segmentos;
  if (!s.length) return null;
  for (const x of s) if (q >= x.q0 && q < x.q1) return x;
  return q < s[0]!.q0 ? s[0]! : s.at(-1)!;
}

/** Número máximo de cópias na edição. */
export function maxCopias(plano: Pick<PlanoLayout, 'segmentos'>): number {
  return Math.max(1, ...plano.segmentos.map((s) => s.estado.copias.length));
}

/**
 * Geometria do quadro `q`: as cópias (até `maxCopias`), interpoladas na transição do segmento
 * a partir do estado anterior (uma cópia que nasce sai da cópia 1 anterior; uma que some
 * volta para a cópia 1 nova). O 1º quadro do segmento já se move; o último da transição chega.
 */
export function quadroLayout(plano: Pick<PlanoLayout, 'segmentos'>, q: number, ease: (x: number) => number = (x) => x): QuadroLayout | null {
  const seg = segmentoEm(plano, q);
  if (!seg) return null;
  const n = maxCopias(plano);
  const i = plano.segmentos.indexOf(seg);
  const ant = i > 0 ? plano.segmentos[i - 1]! : null;
  const k = q - seg.q0;
  const emTransicao = !!ant && seg.transicaoQ > 0 && k >= 0 && k < seg.transicaoQ;
  const f = emTransicao ? ease((k + 1) / seg.transicaoQ) : 1;
  const novo = seg.estado;
  const copias: CopiaNoQuadro[] = [];
  for (let c = 0; c < n; c++) {
    const para = novo.copias[c] ?? novo.copias[0]!;
    const de = emTransicao ? (ant!.estado.copias[c] ?? ant!.estado.copias[0]!) : para;
    const visivel = c < novo.copias.length || (emTransicao && c < ant!.estado.copias.length);
    copias.push({ tela: mixCaixa(de.tela, para.tela, f), recorte: mixCaixa(de.recorte, para.recorte, f), raio: mix(de.raio, para.raio, f), visivel, look: novo.looks[c] ?? 'nenhum' });
  }
  return { segmento: seg, copias, sombra: novo.sombra || (emTransicao && ant!.estado.sombra), z: emTransicao ? Math.max(novo.z, ant!.estado.z) : novo.z, emTransicao };
}

/** Escala, translação e recorte (coordenadas do vídeo de 1080×1920) de uma cópia. */
export function transformacaoCopia(j: JanelaVideo): { s: number; tx: number; ty: number; clip: Caixa; raioLocal: number } {
  const s = j.tela.w / j.recorte.w;
  const clip = { x: j.recorte.x, y: j.recorte.y, w: j.recorte.w, h: j.tela.h / s };
  return { s, tx: j.tela.x - j.recorte.x * s, ty: j.tela.y - j.recorte.y * s, clip, raioLocal: j.raio / s };
}

/** Ponto do quadro original (normalizado) na tela (normalizado), pela cópia. */
export function pontoNaTela(p: Ponto, j: JanelaVideo): Ponto {
  const t = transformacaoCopia(j);
  return { x: (p.x * L * t.s + t.tx) / L, y: (p.y * A * t.s + t.ty) / A };
}

/** Caixa do original (normalizada) na tela, cortada na parte visível da cópia; null se cai toda fora. */
export function caixaNaTela(c: Caixa | null, j: JanelaVideo): Caixa | null {
  if (!c) return null;
  const t = transformacaoCopia(j);
  const x0 = Math.max(c.x * L, t.clip.x);
  const y0 = Math.max(c.y * A, t.clip.y);
  const x1 = Math.min((c.x + c.w) * L, t.clip.x + t.clip.w);
  const y1 = Math.min((c.y + c.h) * A, t.clip.y + t.clip.h);
  if (x1 <= x0 || y1 <= y0) return null;
  const r4 = (v: number) => Math.round(v * 10000) / 10000;
  return { x: r4((x0 * t.s + t.tx) / L), y: r4((y0 * t.s + t.ty) / A), w: r4(((x1 - x0) * t.s) / L), h: r4(((y1 - y0) * t.s) / A) };
}

/** Amostra do rosto levada à tela pela cópia 1 (a da pessoa "principal"). */
export function amostraNaTela(a: AmostraRosto, j: JanelaVideo): AmostraRosto {
  const p = (x: Ponto) => pontoNaTela(x, j);
  const zonas: Zonas | null = a.zonas ? { rosto: caixaNaTela(a.zonas.rosto, j), olhos: caixaNaTela(a.zonas.olhos, j), boca: caixaNaTela(a.zonas.boca, j) } : null;
  const caixa = caixaNaTela(a.caixa, j);
  return {
    ...a,
    detectado: a.detectado && !!caixa,
    caixa: a.detectado ? caixa : null,
    olhos: a.olhos ? { esquerdo: p(a.olhos.esquerdo), direito: p(a.olhos.direito), centro: p(a.olhos.centro) } : null,
    pontos: a.pontos ? { nariz: p(a.pontos.nariz), boca: p(a.pontos.boca), queixo: p(a.pontos.queixo), testa: p(a.pontos.testa) } : null,
    zonas,
    pessoa: a.pessoa ? (() => {
      const c = caixaNaTela(a.pessoa!.caixa, j);
      return c ? { caixa: c } : null;
    })() : null,
  };
}

/**
 * Rosto da edição na tela (CONTRATO 2.5: coordenadas depois das transformações): cada amostra
 * passa pela cópia 1 do layout no seu quadro. Na tela cheia fica igual.
 */
export function rostoNaTela<T extends Pick<ArquivoRosto, 'amostras'>>(rosto: T, plano: PlanoLayout, ease: (x: number) => number): T {
  if (!plano.ativo) return rosto;
  return {
    ...rosto,
    amostras: rosto.amostras.map((a) => {
      const g = quadroLayout(plano, Math.round(a.t * FPS), ease);
      if (!g || (g.segmento.estado.layout === 'tela-cheia' && !g.emTransicao)) return a;
      return amostraNaTela(a, g.copias[0]!);
    }),
  };
}

/** Quadros extras de amostragem do rosto: as pontas dos segmentos e cada quadro das transições. */
export function quadrosDeLayout(segs: readonly { q0: number; q1: number }[], transicaoQ: number): number[] {
  const out: number[] = [];
  for (const s of segs) {
    if (s.q0 > 0) out.push(s.q0 - 1);
    for (let k = 0; k <= transicaoQ; k++) out.push(s.q0 + k);
  }
  return out;
}

/** Área livre (zona `area-livre`) no quadro `q`, ou null. */
export function areaLivreEm(plano: Pick<PlanoLayout, 'segmentos'> | null, q: number): Caixa | null {
  if (!plano) return null;
  return segmentoEm(plano, q)?.estado.areaLivre ?? null;
}

// ------------------------------------------------------------ fundo em cinza (legenda e QA)

/**
 * Compõe em cinza o que a tela mostra num quadro com layout: o fundo do estilo (`cinzaFundo`)
 * e cada cópia visível com o quadro do vídeo base (mesma resolução `dims`, vizinho mais próximo).
 * Na tela cheia devolve o próprio quadro.
 */
export function cinzaComLayout(base: Uint8Array, dims: { largura: number; altura: number }, g: QuadroLayout, cinzaFundo: number, fundo?: Uint8Array): Uint8Array {
  const { largura: w, altura: h } = dims;
  if (g.segmento.estado.layout === 'tela-cheia' && !g.emTransicao) return base;
  const out = fundo ? new Uint8Array(fundo) : new Uint8Array(w * h).fill(Math.max(0, Math.min(255, Math.round(cinzaFundo))));
  const ex = w / L;
  const ey = h / A;
  for (const c of g.copias) {
    if (!c.visivel) continue;
    const t = transformacaoCopia(c);
    const x0 = Math.max(0, Math.floor(c.tela.x * ex));
    const y0 = Math.max(0, Math.floor(c.tela.y * ey));
    const x1 = Math.min(w, Math.ceil((c.tela.x + c.tela.w) * ex));
    const y1 = Math.min(h, Math.ceil((c.tela.y + c.tela.h) * ey));
    for (let y = y0; y < y1; y++) {
      const sy = Math.min(h - 1, Math.max(0, Math.floor((((y + 0.5) / ey - t.ty) / t.s) * ey)));
      for (let x = x0; x < x1; x++) {
        const sx = Math.min(w - 1, Math.max(0, Math.floor((((x + 0.5) / ex - t.tx) / t.s) * ex)));
        out[y * w + x] = base[sy * w + sx]!;
      }
    }
  }
  return out;
}

// ------------------------------------------------------------ HTML e animação

const px = (v: number) => `${Math.round(v * 100) / 100}px`;

/** Estilo CSS (inline) e propriedades do GSAP de uma cópia num quadro. */
function estiloCopia(c: JanelaVideo): { css: string; gsap: Record<string, string | number> } {
  const t = transformacaoCopia(c);
  const clip = `inset(${px(t.clip.y)} ${px(L - t.clip.x - t.clip.w)} ${px(A - t.clip.y - t.clip.h)} ${px(t.clip.x)} round ${px(t.raioLocal)})`;
  const s = Math.round(t.s * 1e5) / 1e5;
  return {
    css: `clip-path: ${clip}`,
    gsap: { x: Math.round(t.tx * 100) / 100, y: Math.round(t.ty * 100) / 100, scale: s, clipPath: clip },
  };
}

/** V24 (Autos): borda de papel da foto grampeada em volta do vídeo (`moldura_janela: grampo`). */
export const BORDA_FOTO_GRAMPO = 20;

function estiloCartao(c: JanelaVideo, borda = 0): { css: string; gsap: Record<string, string | number> } {
  const t = { x: c.tela.x - borda, y: c.tela.y - borda, w: c.tela.w + 2 * borda, h: c.tela.h + 2 * borda };
  const raio = borda ? Math.min(c.raio, 4) : c.raio;
  return {
    css: `left: ${px(t.x)}; top: ${px(t.y)}; width: ${px(t.w)}; height: ${px(t.h)}; border-radius: ${px(raio)}`,
    gsap: { left: px(t.x), top: px(t.y), width: px(t.w), height: px(t.h), borderRadius: px(raio) },
  };
}

export type HtmlLayout = {
  /** Fundo do estilo e cartões (atrás do vídeo). */
  antes: string[];
  /** Embrulha um `<video>` da pessoa na cópia 1 (vídeo base e recortes da pessoa). */
  embrulhar: (video: string, id: string, z: number) => string;
  /** Cópias extras do vídeo base (grade). */
  copias: (videoBase: (i: number) => string) => string[];
  /** Rótulos da grade (clips com tempo). */
  rotulos: string[];
  /** Linhas do GSAP da raiz. */
  anim: string[];
  css: string;
};

/**
 * Marcação e animação do layout (só com `plano.ativo`). Cada cópia é um `<div class="layout-v">`
 * com `transform` (translate + scale, origem 0 0) e `clip-path` (recorte com cantos), em volta
 * do `<video>` (o punch-in transforma o vídeo; o layout, o embrulho). As trocas são `tl.set`
 * no 1º quadro de cada segmento e em cada quadro da transição (meio milissegundo antes, como
 * a legenda), então o render, a prévia e o QA veem a mesma geometria de `quadroLayout`.
 */
export function htmlLayout(
  plano: PlanoLayout,
  tk: Tokens,
  opcoes: {
    trilhaRotulos: number;
    adiantoS: number;
    /** Cor do look `tinta` na grade (hex; padrão do looks.ts). */ corTinta?: string | null;
    /** V24 (`moldura_janela: grampo`): na janela, o vídeo vira uma foto com borda de papel grampeada numa folha. */
    grampo?: boolean;
  },
): HtmlLayout {
  // Só a janela ganha o papel e o grampo (PIP e grade continuam cartões).
  const borda = (g: { layout: NomeLayout }) => (opcoes.grampo && g.layout === 'janela' ? BORDA_FOTO_GRAMPO : 0);
  const filtro = (l: Look) => filtroCss(l, l === 'tinta' ? opcoes.corTinta ?? null : null);
  const ease = easingLayout(tk);
  const n = maxCopias(plano);
  const g0 = quadroLayout(plano, 0, ease)!;
  const anim: string[] = [];
  const quando = (q: number) => Math.max(0, q / FPS - opcoes.adiantoS).toFixed(4);
  const aplicar = (q: number, g: QuadroLayout) => {
    g.copias.forEach((c, i) => {
      const e = estiloCopia(c);
      // No quadro 0, o estado inicial (o transform fica só no GSAP: o lint do HyperFrames recusa transform no CSS e no GSAP).
      const v: Record<string, string | number | boolean> = { ...e.gsap, display: c.visivel ? 'block' : 'none', filter: filtro(c.look), ...(q === 0 ? { immediateRender: true } : {}) };
      // A cópia 1 inclui os recortes da pessoa (.layout-v-0); o z-index muda só no vídeo base (PIP).
      if (i === 0) {
        anim.push(`tl.set('.layout-v-0', ${JSON.stringify(v)}, ${quando(q)});`);
        anim.push(`tl.set('#layout-v0', ${JSON.stringify({ zIndex: g.z })}, ${quando(q)});`);
      } else {
        anim.push(`tl.set('#layout-v${i}', ${JSON.stringify({ ...v, zIndex: g.z })}, ${quando(q)});`);
      }
      const k = estiloCartao(c, borda(g.segmento.estado));
      // Cartões: o estado do quadro 0 já vai no CSS (um set no 0 não pinta com a agulha parada no 0).
      if (q > 0) anim.push(`tl.set('#layout-cartao${i}', ${JSON.stringify({ ...k.gsap, display: c.visivel && g.sombra ? 'block' : 'none', zIndex: g.z })}, ${quando(q)});`);
    });
  };
  aplicar(0, g0);
  for (const s of plano.segmentos) {
    if (s.q0 === 0) continue;
    const ultimo = s.q0 + Math.max(1, s.transicaoQ);
    for (let q = s.q0; q < Math.min(ultimo, s.q1); q++) aplicar(q, quadroLayout(plano, q, ease)!);
  }
  // Cópia 1 (vídeo base e recortes da pessoa) e cartões no estado do quadro 0.
  const ini = (i: number) => g0.copias[i]!;
  const cssCopia = (i: number) => `${estiloCopia(ini(i)).css}; filter: ${filtro(ini(i).look)}; display: ${ini(i).visivel ? 'block' : 'none'}`;
  const antes = [
    `      <div id="layout-fundo" class="layout-fundo" aria-hidden="true"></div>`,
    ...Array.from(
      { length: n },
      (_, i) =>
        `      <div id="layout-cartao${i}" class="layout-cartao${opcoes.grampo ? ' layout-foto-grampo' : ''}" aria-hidden="true" style="z-index: ${g0.z}; ${estiloCartao(ini(i), borda(g0.segmento.estado)).css}; display: ${ini(i).visivel && g0.sombra ? 'block' : 'none'}">${opcoes.grampo && i === 0 ? '<span class="layout-grampo"></span>' : ''}</div>`,
    ),
  ];
  const embrulhar = (video: string, id: string, z: number) =>
    `      <div id="${id}" class="layout-v layout-v-0" style="z-index: ${id === 'layout-v0' ? g0.z : z}; ${cssCopia(0)}">\n  ${video}\n      </div>`;
  const copias = (videoBase: (i: number) => string) =>
    Array.from({ length: n - 1 }, (_, k) => k + 1).map((i) => `      <div id="layout-v${i}" class="layout-v" style="z-index: ${g0.z}; ${cssCopia(i)}">\n  ${videoBase(i)}\n      </div>`);
  // Rótulos: entram quando a grade assenta e ficam até o fim do segmento.
  const rotulos: string[] = [];
  let trilha = opcoes.trilhaRotulos;
  const topo = num(tk, '--safe-topo', 240);
  const esq = num(tk, '--safe-esquerda', 64);
  // A legenda da grade fica na divisão (`linhaBase`): o rótulo das células de baixo desce para depois dela (V13).
  const meiaLegenda = (num(tk, '--legenda-max-linhas', 2) * num(tk, '--legenda-tamanho', 84) * 1.1) / 2;
  const abaixoDaLegenda = Math.ceil(DIVISAO_PX + meiaLegenda + num(tk, '--espaco-md', 32));
  for (const s of plano.segmentos) {
    if (s.estado.layout !== 'grade') continue;
    const q0 = s.q0 + s.transicaoQ;
    if (q0 >= s.q1) continue;
    s.estado.rotulos.forEach((texto, i) => {
      if (!texto) return;
      const c = s.estado.copias[i]!.tela;
      const x = Math.max(c.x + 24, esq);
      const y = Math.max(c.y + 24, topo, c.y >= DIVISAO_PX ? abaixoDaLegenda : 0);
      if (y + 80 > c.y + c.h) return;
      const ini = q0 / FPS;
      rotulos.push(
        `      <div id="layout-rotulo-${s.q0}-${i}" class="clip layout-rotulo" data-qa-caixa="rotulo-layout" data-qa-card style="z-index: ${Math.max(36, s.estado.z + 2)}; left: ${px(x)}; top: ${px(y)}"` +
          ` data-start="${Math.max(0, ini - opcoes.adiantoS).toFixed(4)}" data-duration="${((s.q1 - q0) / FPS + (ini > 0 ? opcoes.adiantoS : 0)).toFixed(4)}" data-track-index="${trilha++}">${escHtml(texto)}</div>`,
      );
    });
  }
  // Textura do estilo (V03 `grade-sutil`; V20 as outras): as variáveis `--textura-*` de texturas.ts.
  const textura = declaracaoTextura((tk.get('--textura') ?? '').trim());
  const css = [
    `      .layout-fundo { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; z-index: 0; background-color: var(--cor-fundo, #0A0A0F);${textura} }`,
    // V24: a folha (papel do estilo) atrás da foto grampeada; o grampo atravessa a borda de cima.
    ...(opcoes.grampo
      ? [
          `      .layout-fundo { background-color: var(--cor-superficie, #F3EEE2); }`,
          `      .layout-cartao.layout-foto-grampo { background-color: var(--cor-superficie, #F3EEE2);${textura} }`,
          `      .layout-grampo { position: absolute; left: 44px; top: -7px; width: 110px; height: 16px; border-radius: 3px; rotate: -12deg; background: linear-gradient(180deg, #F4F4F6 0%, #A9ABB3 45%, #6C6F78 100%); box-shadow: 0 2px 3px rgba(0, 0, 0, 0.35), inset 0 -2px 0 rgba(0, 0, 0, 0.2); }`,
        ]
      : []),
    `      .layout-cartao { position: absolute; box-sizing: border-box; background: var(--cor-fundo, #0A0A0F); box-shadow: var(--sombra-card, 0 18px 48px rgba(0, 0, 0, 0.45)); }`,
    `      .layout-v { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; transform-origin: 0px 0px; }`,
    `      .layout-rotulo { position: absolute; padding: 10px 18px; border-radius: var(--raio-pequeno, 12px); background: var(--legenda-caixa-cor, #0A0A0F); color: var(--legenda-cor-inativa, #FFFFFF);`,
    `        font-family: var(--legenda-caixa-fonte, var(--legenda-fonte, sans-serif)); font-weight: 800; font-size: 34px; line-height: 1.1; letter-spacing: 0.04em; text-transform: uppercase; white-space: nowrap; }`,
  ].join('\n');
  return { antes, embrulhar, copias, rotulos, anim, css };
}

function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/**
 * Quadros em que a área livre de um layout aparece na tela (V13, `layout-area-vazia`): o trecho com
 * área livre inteiro, a transição de abertura incluída, e a transição de saída (os primeiros quadros
 * do trecho seguinte, quando o layout ainda está na tela fechando). Em cada quadro, a caixa medida é
 * a área livre menos a parte que a cópia do vídeo cobre naquele quadro (na transição ela anda); a
 * caixa sai quando sobra menos de `minFracao` da área. Antes, só se media depois da transição de
 * abertura e nada da de saída: o vão do bloco que já saiu com o layout ainda aberto passava.
 */
export function alvosAreaLivre(
  plano: Pick<PlanoLayout, 'segmentos'>,
  quadros: number,
  passoQ: number,
  minFracao = 0.25,
): { q: number; segmento: SegmentoLayout; caixa: Caixa }[] {
  const out: { q: number; segmento: SegmentoLayout; caixa: Caixa }[] = [];
  const segs = plano.segmentos;
  segs.forEach((seg, i) => {
    const area = seg.estado.areaLivre;
    if (!area || !LAYOUTS_COM_AREA_LIVRE.includes(seg.estado.layout)) return;
    const prox = segs[i + 1];
    const fim = Math.min(quadros, prox && prox.transicaoQ > 0 ? seg.q1 + prox.transicaoQ : seg.q1);
    for (let q = seg.q0; q < fim; q += passoQ) {
      const g = quadroLayout(plano, q);
      const tela = g?.copias[0]?.tela;
      let caixa: Caixa = area;
      if (tela) {
        // A parte da área livre fora da tela do vídeo (acima ou abaixo dela, a que sobrar maior).
        const cima = Math.max(0, Math.min(area.y + area.h, tela.y) - area.y);
        const baixo = Math.max(0, area.y + area.h - Math.max(area.y, tela.y + tela.h));
        const cruzaX = tela.x < area.x + area.w && area.x < tela.x + tela.w;
        if (cruzaX && (cima < area.h || baixo < area.h)) caixa = cima >= baixo ? { ...area, h: cima } : { ...area, y: area.y + area.h - baixo, h: baixo };
      }
      if (caixa.h >= area.h * minFracao) out.push({ q, segmento: seg, caixa });
    }
  });
  return out;
}
