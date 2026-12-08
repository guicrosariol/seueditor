// Colagem com o material de apoio (V09): os prints, as gravações de tela e os
// vídeos curtos que o criador manda (extras do T10) entram como elementos
// desenhados com os tokens do estilo, em cinco modos novos de extra:
//
//   janela            o print ou a gravação num cartão (cantos e sombra do estilo)
//   dispositivo       moldura genérica de celular (padrão) ou de navegador
//   pilha             2 a 4 prints (ou vídeos) empilhados, entrando um a um
//   feed              mural de 2 a 9 vídeos curtos (ou prints), como uma grade de Reels
//   zoom-em-detalhe   o print num cartão e depois a aproximação de uma região
//                     (células da grade do T10, ex.: "C5:F8"), com destaque
//
// Onde: num trecho com o vídeo em tela cheia (ou em grade), a colagem cobre a
// tela com o fundo do estilo e usa a safe zone inteira, de cima até a faixa da
// legenda, que desce para o pé da safe zone (a pessoa sai, a legenda fica). Num trecho com layout que tem área livre
// (janela, metade-inferior, metade-superior, pip; V05), a colagem fica na área
// livre e a pessoa continua no quadro.
//
// Sem distorção: o print e a gravação são encaixados inteiros (`contain`); só os
// ladrilhos do feed são recortados (`cover`, 9:16, como thumbnails). Quando a
// mídia deitada deixaria faixas vazias, a janela ocupa a caixa toda e as faixas
// mostram a própria mídia desfocada. Com `regiao`, a mídia aproxima na linha
// apontada (o enquadramento final não corta texto nas bordas: o `compor` passa
// os pixels do print). B-roll sempre sem o áudio original (D16).
//
// Tudo aqui é puro e determinístico: o `compor` passa as dimensões das mídias
// e a caixa; o cronograma (e os SFX) dependem só do modo, do número de itens e
// da duração, então o `mixar` calcula os mesmos instantes sem ler a mídia.

import { declaracaoTextura } from './texturas.ts';
import type { SfxBloco } from './catalogo.ts';
import { ErroSeuEditor } from './erros.ts';
import { DIVISOES_GRADE_PRINT, planejarGrade } from './folha.ts';
import type { Caixa } from './rastreamento.ts';
import { faixaHorizontal } from './faixa.ts';

export const MODOS_COLAGEM = ['janela', 'dispositivo', 'pilha', 'feed', 'zoom-em-detalhe'] as const;
export type ModoColagem = (typeof MODOS_COLAGEM)[number];
export const ehModoColagem = (modo: string | undefined | null): modo is ModoColagem => !!modo && (MODOS_COLAGEM as readonly string[]).includes(modo);

/** Número de mídias (o `arquivo` mais os `mais_arquivos`) aceito em cada modo. */
export const ITENS_COLAGEM: Readonly<Record<ModoColagem, readonly [number, number]>> = {
  janela: [1, 1],
  dispositivo: [1, 1],
  'zoom-em-detalhe': [1, 1],
  pilha: [2, 4],
  feed: [2, 9],
};

/** Duração mínima recomendada (s) de cada modo; abaixo disso o plano avisa `colagem-curta`. */
export const DURACAO_MIN_COLAGEM: Readonly<Record<ModoColagem, number>> = {
  janela: 1.5,
  dispositivo: 1.5,
  'zoom-em-detalhe': 2.4,
  pilha: 2.2,
  feed: 1.8,
};

/**
 * Leitura do print na tela: a largura mostrada dividida pela largura que ele teria aberto no
 * celular (1080 px para mídia em pé, 1920 px para mídia deitada, vista com o celular de lado).
 * 1 = o texto do print no mesmo tamanho da tela original. No zoom vale a leitura depois da
 * aproximação. O feed é mural (thumbnails) e não entra na conta.
 */
export const LIMIARES_LEITURA = { falha: 0.25, aviso: 0.35 } as const;

const L = 1080;
const A = 1920;
const FPS = 30;
/** Duração da aproximação do zoom (s). */
export const ZOOM_S = 0.6;
/** Folga em volta da região aproximada (fração do lado da região). */
const FOLGA_ZOOM = 0.12;
/** Aproximação máxima e mínima do zoom. */
const ZOOM_MAX = 4;
const ZOOM_MIN = 1.25;
/** Aproximação na região em janela/dispositivo: discreta (a mídia é o assunto, o destaque aponta). */
const ZOOM_MIN_DESTAQUE = 1.15;
const ZOOM_MAX_DESTAQUE = 2.5;
const FOLGA_DESTAQUE = 0.06;
/** Padding vertical da caixa da legenda (px), para a faixa da legenda na colagem. */
const PAD_LEGENDA = 14;
/** A mídia preenche a janela (com o fundo desfocado) quando deixaria mais que isso da altura vazio. */
const SOBRA_MAX = 0.2;
/** Margem interna da caixa (px), para a sombra do cartão (a dura do Pop/Cor desloca 10 px). */
const MARGEM = 16;
/** V24 (Autos): borda de papel em volta da mídia presa (grampo, clipe) e o giro da folha. */
export const BORDA_PAPEL = 22;
export const BORDA_PAPEL_CLIPE = 46;
export const GIRO_GRAMPO = -1.6;
export const GIRO_CLIPE = 1.2;
/** Rótulo (pílula) acima da colagem: altura e vão (px). */
const ROTULO_H = 64;
const ROTULO_VAO = 24;
export const ROTULO_MAX = 40;
/** Giro (graus) de cada cartão da pilha, na ordem. */
const GIROS_PILHA = [-4, 3, -2.5, 4.5];
/** Atraso entre os ladrilhos do feed (quadros). */
const PASSO_FEED_Q = 2;
/** Vão entre os ladrilhos do feed (px). */
const VAO_FEED = 14;

type Tokens = ReadonlyMap<string, string>;
const num = (tk: Tokens, nome: string, padrao: number) => {
  const n = parseFloat(tk.get(nome) ?? '');
  return Number.isFinite(n) ? n : padrao;
};
const r1 = (x: number) => Math.round(x * 10) / 10;
const cx = (c: Caixa): Caixa => ({ x: r1(c.x), y: r1(c.y), w: r1(c.w), h: r1(c.h) });
/** Segundos arredondados ao quadro. */
const Q = (s: number) => Math.round(s * FPS) / FPS;
const limitar = (v: number, a: number, b: number) => Math.min(Math.max(v, a), Math.max(a, b));

// ------------------------------------------------------------ região (grade do T10)

/** `"C5"`, `"C5:F8"` ou `"C5-F8"` → células de canto. `null` se o formato não vale. */
export function lerRegiao(texto: string): { c0: string; l0: number; c1: string; l1: number } | null {
  const m = texto.trim().toUpperCase().match(/^([A-Z]+)(\d+)(?:\s*[:\-–]\s*([A-Z]+)(\d+))?$/);
  if (!m) return null;
  return { c0: m[1]!, l0: Number(m[2]), c1: m[3] ?? m[1]!, l1: m[4] ? Number(m[4]) : Number(m[2]) };
}

/**
 * Região em px da mídia (largura × altura) a partir das células da grade (`folha --grade`): a do
 * T10 num vídeo; num print (`print: true`), a grade fina (`DIVISOES_GRADE_PRINT`), a mesma que o
 * `folha` desenha sobre uma imagem.
 */
export function regiaoNaMidia(texto: string, largura: number, altura: number, print = false): Caixa {
  const r = lerRegiao(texto);
  const grade = planejarGrade(largura, altura, print ? DIVISOES_GRADE_PRINT : 9);
  const col = (c: string) => grade.rotulosColunas.indexOf(c);
  const erro = () =>
    new ErroSeuEditor('regiao-invalida', `A região "${texto}" não existe na grade desta mídia (${grade.rotulosColunas[0]}–${grade.rotulosColunas.at(-1)} × 1–${grade.linhas}).`, {
      dica: 'Gere a grade da mídia com `seueditor folha <arquivo> --grade` e aponte células que existem (ex.: "C5" ou "C5:F8").',
      detalhes: { regiao: texto, colunas: grade.colunas, linhas: grade.linhas },
    });
  if (!r) throw erro();
  const a = col(r.c0);
  const b = col(r.c1);
  if (a < 0 || b < 0 || r.l0 < 1 || r.l1 < 1 || r.l0 > grade.linhas || r.l1 > grade.linhas) throw erro();
  const [x0, x1] = [Math.min(a, b), Math.max(a, b) + 1];
  const [y0, y1] = [Math.min(r.l0, r.l1) - 1, Math.max(r.l0, r.l1)];
  const cw = largura / grade.colunas;
  const ch = altura / grade.linhas;
  return { x: x0 * cw, y: y0 * ch, w: (x1 - x0) * cw, h: (y1 - y0) * ch };
}

// ------------------------------------------------------------ cronograma e SFX

export type CronogramaColagem = {
  /** Instante (s, desde o início do extra, no quadro) em que cada item começa a entrar. */
  entradas: number[];
  /** Começo da aproximação (zoom-em-detalhe). */
  zoomS: number | null;
  /** Entrada do destaque da região. */
  destaqueS: number | null;
};

/** Cronograma determinístico: só depende do modo, do número de itens, da duração e de haver região. */
export function cronogramaColagem(modo: ModoColagem, itens: number, duracaoS: number, temRegiao: boolean): CronogramaColagem {
  const n = Math.max(1, itens);
  if (modo === 'feed') return { entradas: Array.from({ length: n }, (_, k) => (k * PASSO_FEED_Q) / FPS), zoomS: null, destaqueS: null };
  if (modo === 'pilha') {
    // Um cartão a cada 0,5–0,9 s, todos dentro da primeira metade (o último fica pelo menos 0,8 s na tela).
    const passo = n > 1 ? Q(limitar((duracaoS * 0.5) / (n - 1), 0.5, 0.9)) : 0;
    const p = n > 1 && passo * (n - 1) > duracaoS - 0.8 ? Q(Math.max(0.4, (duracaoS - 0.8) / (n - 1))) : passo;
    return { entradas: Array.from({ length: n }, (_, k) => Q(k * p)), zoomS: null, destaqueS: null };
  }
  // Zoom-em-detalhe, e janela/dispositivo com região: mostra a mídia, aproxima na região e destaca.
  if (modo === 'zoom-em-detalhe' || temRegiao) {
    const zoomS = Q(limitar(duracaoS * 0.3, 0.6, duracaoS - ZOOM_S - 0.8));
    return { entradas: [0], zoomS, destaqueS: Q(zoomS + ZOOM_S) };
  }
  return { entradas: [0], zoomS: null, destaqueS: null };
}

/** Família do "pop" de cada item: a primeira que o estilo usa. */
function familiaPop(familias: readonly string[]): SfxBloco['familia'] {
  return ((['pop-seco', 'click-ui', 'tick-sutil'] as const).find((f) => familias.includes(f)) ?? 'pop-seco') as SfxBloco['familia'];
}

/**
 * SFX da colagem, no mesmo formato dos blocos (`t` desde o início do extra, que cai no quadro
 * da entrada): whoosh na entrada, pop em cada cartão da pilha, whoosh na aproximação do zoom e
 * pop no destaque. Famílias fora do estilo são descartadas pelo `mixar`, como nos blocos.
 */
export function sfxDaColagem(x: { modo: string; quadros: readonly [number, number]; itens: number; regiao?: string | null }, familias: readonly string[]): SfxBloco[] {
  if (!ehModoColagem(x.modo)) return [];
  const dur = (x.quadros[1] - x.quadros[0]) / FPS;
  const c = cronogramaColagem(x.modo, x.itens, dur, !!x.regiao);
  const pop = familiaPop(familias);
  const out: SfxBloco[] = [{ t: 0, familia: 'whoosh-curto', ganho_db: -18 }];
  if (x.modo === 'pilha') for (const t of c.entradas.slice(1)) out.push({ t, familia: pop, ganho_db: -14 });
  if (c.zoomS !== null) out.push({ t: c.zoomS, familia: 'whoosh-curto', ganho_db: -16 });
  if (c.destaqueS !== null) out.push({ t: c.destaqueS, familia: pop, ganho_db: -14 });
  return out;
}


// ------------------------------------------------------------ linhas de texto do print

/** Diferença entre vizinhos que conta como borda de letra (0–255). */
const DIF_TINTA = 40;
/** Meia-largura (px da mídia) da faixa vazia exigida numa borda vertical do zoom (o vão entre letras é menor). */
const BANDA_CORTE = 8;
/** Largura (px da mídia) das faixas verticais em que as linhas de texto são procuradas. */
const FAIXA_TEXTO = 64;

/** A linha `y` da imagem tem letra (bordas na horizontal) entre as colunas x0 e x1? Fora da imagem: vazia. */
export function linhaTemTinta(img: ImagemCinza, y: number, x0: number, x1: number): boolean {
  const yy = Math.round(y);
  if (yy < 0 || yy >= img.altura) return false;
  const a = Math.max(1, Math.floor(x0));
  const b = Math.min(img.largura - 1, Math.ceil(x1));
  const o = yy * img.largura;
  let n = 0;
  for (let x = a; x <= b; x++) if (Math.abs(img.px[o + x]! - img.px[o + x - 1]!) > DIF_TINTA && ++n >= 2) return true;
  return false;
}

/** A coluna `x` tem letra (bordas na vertical) entre as linhas y0 e y1? Fora da imagem: vazia. */
export function colunaTemTinta(img: ImagemCinza, x: number, y0: number, y1: number): boolean {
  const xx = Math.round(x);
  if (xx < 0 || xx >= img.largura) return false;
  const a = Math.max(1, Math.floor(y0));
  const b = Math.min(img.altura - 1, Math.ceil(y1));
  let n = 0;
  for (let y = a; y <= b; y++) if (Math.abs(img.px[y * img.largura + xx]! - img.px[(y - 1) * img.largura + xx]!) > DIF_TINTA && ++n >= 1) return true;
  return false;
}

/**
 * O texto que a região aponta, em px da mídia: as linhas de texto que ficam pelo menos metade
 * dentro dela e, na horizontal, as palavras dessas linhas a partir da região (até um vão largo,
 * como o entre duas colunas de uma tabela). `null` se a região não tem texto.
 */
export function textoDaRegiao(img: ImagemCinza, r: Caixa): Caixa | null {
  const xa = r.x;
  const xb = r.x + r.w;
  const y0 = Math.max(0, Math.floor(r.y - r.h));
  const y1 = Math.min(img.altura - 1, Math.ceil(r.y + 2 * r.h));
  const linhas: [number, number][] = [];
  let ini = -1;
  let vao = 0;
  for (let y = y0; y <= y1 + 1; y++) {
    const t = y <= y1 && linhaTemTinta(img, y, xa, xb);
    if (t) {
      if (ini < 0) ini = y;
      vao = 0;
    } else if (ini >= 0 && ++vao > 5) {
      linhas.push([ini, y - vao]);
      ini = -1;
      vao = 0;
    }
  }
  const dentro = linhas.filter(([a, b]) => Math.min(b + 1, r.y + r.h) - Math.max(a, r.y) >= 0.5 * (b + 1 - a));
  if (!dentro.length) return null;
  const ta = Math.min(...dentro.map((l) => l[0]));
  const tb = Math.max(...dentro.map((l) => l[1])) + 1;
  // Colunas com letra na faixa dessas linhas; estende para os lados até um vão de 2% da largura (o vão entre palavras; a calha entre colunas de uma tabela, ou entre a foto e o texto, é maior).
  const vaoMax = Math.max(12, img.largura * 0.02);
  const tem = (x: number) => colunaTemTinta(img, x, ta, tb - 1);
  let xi = -1;
  let xf = -1;
  for (let x = Math.floor(xa); x <= Math.ceil(xb); x++) if (tem(x)) (xi < 0 && (xi = x), (xf = x));
  if (xi < 0) return null;
  for (let x = xi - 1, v = 0; x >= 0 && v <= vaoMax; x--) tem(x) ? ((xi = x), (v = 0)) : v++;
  for (let x = xf + 1, v = 0; x < img.largura && v <= vaoMax; x++) tem(x) ? ((xf = x), (v = 0)) : v++;
  return { x: xi, y: ta, w: xf + 1 - xi, h: tb - ta };
}

/**
 * Linhas de texto entre y0 e y1 (olhando as colunas x0–x1): as faixas de linhas com letra que
 * têm no máximo `altMax` px. Faixas mais altas são imagem (foto, botão grande), que pode ser
 * cortada na borda; texto não. Devolve 1 nas linhas de texto (índice = y − y0).
 */
export function mascaraTexto(img: ImagemCinza, x0: number, x1: number, y0: number, y1: number): Uint8Array {
  const a = Math.max(0, Math.floor(y0));
  const b = Math.min(img.altura - 1, Math.ceil(y1));
  const out = new Uint8Array(Math.max(0, Math.ceil(y1) - Math.floor(y0) + 1));
  const altMax = Math.max(80, 0.06 * Math.max(img.largura, img.altura));
  let ini = -1;
  let vao = 0;
  const fechar = (fim: number) => {
    if (fim - ini + 1 <= altMax) for (let y = ini; y <= fim; y++) out[y - Math.floor(y0)] = 1;
  };
  for (let y = a; y <= b + 1; y++) {
    const t = y <= b && linhaTemTinta(img, y, x0, x1);
    if (t) {
      if (ini < 0) ini = y;
      vao = 0;
    } else if (ini >= 0 && ++vao > 5) {
      fechar(y - vao);
      ini = -1;
      vao = 0;
    }
  }
  if (ini >= 0) fechar(b);
  return out;
}

/** Geometria do zoom: a vista (janela) e a mídia dentro dela, em px da tela; `k` = px da tela por px da mídia. */
type GeoZoom = { vw: number; vh: number; mx: number; my: number; mw: number; mh: number; k: number };

/** Translação (origem 0 0) que põe o ponto `c` da mídia (px da tela, relativo a ela) no centro da vista. */
function transladar(g: GeoZoom, s: number, c: { x: number; y: number }): { x: number; y: number } {
  const eixo = (v: number, m: number, tam: number, centro: number) =>
    s * tam >= v ? limitar(v / 2 - m - s * centro, v - s * tam - m, -m) : (v - s * tam) / 2 - m;
  return { x: eixo(g.vw, g.mx, g.mw, c.x), y: eixo(g.vh, g.my, g.mh, c.y) };
}

/**
 * Zoom na região `alvo` (px da mídia): a maior escala (entre `min` e `max`) que mostra o alvo com
 * folga, centrado. Com os pixels do print, o enquadramento final é empurrado (e, se preciso,
 * afastado um pouco) até as quatro bordas caírem fora das letras: nenhuma linha cortada ao meio.
 */
export function zoomNaRegiao(g: GeoZoom, alvo: Caixa, opcoes: { min: number; max: number; folga: number; img?: ImagemCinza }): { escala: number; x: number; y: number } {
  const at = { x: alvo.x * g.k, y: alvo.y * g.k, w: alvo.w * g.k, h: alvo.h * g.k };
  const s0 = limitar(Math.min(g.vw / (at.w * (1 + 2 * opcoes.folga)), g.vh / (at.h * (1 + 2 * opcoes.folga))), opcoes.min, opcoes.max);
  const img = opcoes.img;
  const centro = { x: at.x + at.w / 2, y: at.y + at.h / 2 };
  if (!img) return { escala: s0, ...transladar(g, s0, centro) };
  // Afasta aos poucos (até a escala mínima) até achar um enquadramento sem letra cortada.
  for (let f = 1; s0 * f >= Math.min(opcoes.min, s0) - 1e-9; f -= 0.04) {
    const s = Math.max(1, s0 * f);
    const t = transladar(g, s, centro);
    // Vista em px da mídia.
    const pm = s * g.k;
    const u0 = (-g.mx - t.x) / pm;
    const v0 = (-g.my - t.y) / pm;
    const uw = g.vw / pm;
    const vh = g.vh / pm;
    const cobreX = s * g.mw >= g.vw;
    const cobreY = s * g.mh >= g.vh;
    // Linhas de texto na faixa que a busca pode percorrer, por faixas verticais de FAIXA_TEXTO px
    // (uma foto ao lado de uma tabela não junta as linhas da tabela num bloco só).
    const ya = v0 - vh * 0.3;
    const yb = v0 + vh * 1.3;
    const xa = Math.max(0, Math.floor((u0 - uw * 0.3) / FAIXA_TEXTO) * FAIXA_TEXTO);
    const xb = Math.min(img.largura, u0 + uw * 1.3);
    const faixas: Uint8Array[] = [];
    for (let x = xa; x < xb; x += FAIXA_TEXTO) faixas.push(mascaraTexto(img, x, Math.min(img.largura - 1, x + FAIXA_TEXTO), ya, yb));
    const iy = (y: number) => Math.round(y) - Math.floor(ya);
    const textoEm = (x: number, y: number) => faixas[Math.floor((x - xa) / FAIXA_TEXTO)]?.[iy(y)] === 1;
    const linhaCortaTexto = (y: number, x0: number, x1: number) => {
      for (let k = Math.max(0, Math.floor((x0 - xa) / FAIXA_TEXTO)); k <= Math.floor((x1 - xa) / FAIXA_TEXTO) && k < faixas.length; k++) if (faixas[k]![iy(y)] === 1) return true;
      return false;
    };
    // Desloca até 25% da vista, com o alvo inteiro dentro (4 px de folga) e sem sair da mídia.
    const busca = (ini: number, tam: number, a0: number, a1: number, limite: number, vazia: (p: number) => boolean): number | null => {
      const max = Math.round(tam * 0.25);
      for (let d = 0; d <= max; d++) {
        for (const sinal of d ? [1, -1] : [1]) {
          const p = ini + sinal * d;
          if (a0 - 4 < p || a1 + 4 > p + tam) continue;
          if (p < 0 || p + tam > limite) continue;
          if (vazia(p) && vazia(p + tam - 1)) return p;
        }
      }
      return null;
    };
    const nv = cobreY ? busca(v0, vh, alvo.y, alvo.y + alvo.h, img.altura, (y) => !linhaCortaTexto(y, u0, u0 + uw)) : v0;
    if (nv === null) continue;
    // Borda cortando texto: alguma coluna a até BANDA_CORTE px dela tem borda de letra (na
    // vertical) numa linha de texto da vista. A faixa pega o corte entre duas letras da palavra.
    const colunaCortaTexto = (x: number) => {
      for (let xx = Math.round(x) - BANDA_CORTE; xx <= Math.round(x) + BANDA_CORTE; xx++) {
        if (xx < 0 || xx >= img.largura) continue;
        for (let y = Math.max(1, Math.ceil(nv)); y < Math.min(img.altura, nv + vh); y++) {
          if (textoEm(xx, y) && textoEm(xx, y - 1) && Math.abs(img.px[y * img.largura + xx]! - img.px[(y - 1) * img.largura + xx]!) > DIF_TINTA) return true;
        }
      }
      return false;
    };
    const nu = cobreX ? busca(u0, uw, alvo.x, alvo.x + alvo.w, img.largura, (x) => !colunaCortaTexto(x)) : u0;
    if (nu === null) continue;
    return { escala: s, x: -g.mx - nu * pm, y: -g.my - nv * pm };
  }
  return { escala: s0, ...transladar(g, s0, centro) };
}

// ------------------------------------------------------------ geometria

export type MidiaColagem = {
  /** Caminho servido na composição (assets/extras/...). */
  src: string;
  tipo: 'print' | 'video';
  largura: number;
  altura: number;
  /** Vídeo: segundo do arquivo em que o trecho começa. */
  midiaInicio?: number;
  descricao?: string;
  /** Print: os pixels em cinza (mesmas dimensões), para o destaque e o zoom acharem as linhas de texto. */
  cinza?: ImagemCinza;
};

/** Imagem em tons de cinza, 1 byte por pixel, linha a linha. */
export type ImagemCinza = { largura: number; altura: number; px: Uint8Array };

export type EntradaColagem = {
  id: string;
  modo: ModoColagem;
  quadros: [number, number];
  itens: MidiaColagem[];
  /** Região (células da grade) do destaque ou do zoom. */
  regiao?: string | null;
  /** Dispositivo: celular (padrão) ou navegador. Janela (V24, Autos): `grampo` ou `clipe` (folha de papel presa). */
  moldura?: 'celular' | 'navegador' | 'grampo' | 'clipe';
  rotulo?: string | null;
  /** Movimento lento depois da entrada (padrão: leve). */
  movimento?: 'leve' | 'nenhum';
  /** Caixa disponível (px): a da tela cheia (`caixaColagemTelaCheia`) ou a área livre do layout. */
  caixa: Caixa;
  /** A colagem cobre a tela (fundo do estilo) ou fica na área livre do layout. */
  cobre: boolean;
};

export type ItemColagem = {
  src: string;
  tipo: 'print' | 'video';
  midiaInicio: number;
  /** Caixa externa do item na tela (cartão, moldura ou ladrilho), antes do giro. */
  quadro: Caixa;
  /** Caixa da mídia na tela (dentro do quadro), no estado inicial (antes do zoom). */
  tela: Caixa;
  /** Janela por onde a mídia aparece, relativa ao quadro (a tela do celular, a área abaixo da barra do navegador, o cartão). */
  vista?: Caixa;
  /** As faixas da vista que a mídia não cobre mostram a própria mídia desfocada. */
  fundo?: boolean;
  /** `contain`: a mídia inteira, sem distorcer; `cover`: recortada (ladrilho do feed). */
  encaixe: 'contain' | 'cover';
  giro: number;
  entradaS: number;
  /** Leitura do print (veja `LIMIARES_LEITURA`); null no feed. */
  leitura: number | null;
  largura: number;
  altura: number;
  /** Moldura do dispositivo, relativa ao quadro: a tela do celular (com raio e ilha) ou a barra do navegador. */
  celular?: { tela: Caixa; raio: number; raioExterno: number; ilha: { w: number; h: number; topo: number } };
  barra?: number;
  /** V24: janela com borda de papel e o prendedor (`grampo` ou `clipe`), relativa ao quadro. */
  papel?: { prendedor: 'grampo' | 'clipe'; borda: number };
};

export type PlanoColagem = {
  id: string;
  modo: ModoColagem;
  moldura: 'celular' | 'navegador' | 'grampo' | 'clipe' | null;
  cobre: boolean;
  inicioS: number;
  duracaoS: number;
  /** Caixa disponível e a ocupada (união dos itens e do rótulo), em px. */
  caixa: Caixa;
  ocupada: Caixa;
  rotulo: { texto: string; linha: Caixa } | null;
  itens: ItemColagem[];
  /** Zoom: transformação da mídia dentro da vista (origem 0 0) no fim da aproximação. */
  zoom: { inicioS: number; duracaoS: number; escala: number; x: number; y: number } | null;
  /** Destaque da região: caixa relativa ao cartão (px), no estado final. */
  destaque: { inicioS: number; caixa: Caixa } | null;
  movimento: boolean;
  /** Menor leitura entre os itens que contam (null no feed). */
  leitura: number | null;
};

/**
 * Faixa da legenda enquanto uma colagem cobre a tela: no pé da safe zone (a colagem usa o resto).
 * `linhaBase`: o centro da faixa em fração da altura (o `linhaBaseEm` da legenda).
 */
export function faixaLegendaColagem(tk: Tokens): { y: number; h: number; linhaBase: number } {
  const base = A - num(tk, '--safe-base', 440);
  const h = Math.round(num(tk, '--legenda-max-linhas', 2) * num(tk, '--legenda-tamanho', 84) * 1.1 + 2 * PAD_LEGENDA);
  return { y: base - h, h, linhaBase: Math.round(((base - h / 2) / A) * 10000) / 10000 };
}

/** Caixa da colagem em tela cheia: a safe zone inteira, de cima até a faixa da legenda (com o espaço médio). */
export function caixaColagemTelaCheia(tk: Tokens): Caixa {
  const topo = num(tk, '--safe-topo', 240);
  // Faixa simétrica em volta do centro do quadro (V11; `faixaHorizontal`).
  const { x: esq, w } = faixaHorizontal(num(tk, '--safe-esquerda', 64), num(tk, '--safe-direita', 150));
  const fim = faixaLegendaColagem(tk).y - num(tk, '--espaco-md', 32) + MARGEM;
  return { x: esq, y: topo, w, h: Math.max(200, fim - topo) };
}

/** Maior caixa com a proporção `prop` (w/h) dentro de w × h, centrada em `c`. */
function encaixar(c: Caixa, prop: number): Caixa {
  const w = Math.min(c.w, c.h * prop);
  const h = w / prop;
  return { x: c.x + (c.w - w) / 2, y: c.y + (c.h - h) / 2, w, h };
}

/** Leitura (fração do tamanho original) de uma mídia mostrada com `larguraTela` px de largura. */
export function leituraDe(m: { largura: number; altura: number }, larguraTela: number): number {
  const referencia = m.largura > m.altura ? 1920 : 1080;
  return Math.round((larguraTela / referencia) * 1000) / 1000;
}

/** Bezel, raio e ilha do celular genérico para uma tela de largura `w`. */
function celular(w: number) {
  const bezel = Math.round(Math.max(10, w * 0.04));
  return { bezel, raio: Math.round(w * 0.13) + bezel, ilha: { w: Math.round(w * 0.3), h: Math.round(Math.max(14, w * 0.075)), topo: Math.round(Math.max(8, w * 0.03)) } };
}
/** Barra do navegador genérico para uma janela de largura `w`. */
const barraNavegador = (w: number) => Math.round(limitar(w * 0.065, 34, 56));

/** Plano geométrico da colagem (puro). */
export function planejarColagem(e: EntradaColagem, tk: Tokens): PlanoColagem {
  const ini = e.quadros[0] / FPS;
  const dur = (e.quadros[1] - e.quadros[0]) / FPS;
  const crono = cronogramaColagem(e.modo, e.itens.length, dur, !!e.regiao);
  const rotuloTexto = (e.rotulo ?? '').trim().slice(0, ROTULO_MAX);
  // Caixa útil: menos a margem da sombra e, com rótulo, a faixa dele em cima.
  let K: Caixa = { x: e.caixa.x + MARGEM, y: e.caixa.y + MARGEM, w: e.caixa.w - 2 * MARGEM, h: e.caixa.h - 2 * MARGEM };
  let rotulo: PlanoColagem['rotulo'] = null;
  if (rotuloTexto) {
    rotulo = { texto: rotuloTexto, linha: cx({ x: e.caixa.x, y: e.caixa.y, w: e.caixa.w, h: ROTULO_H }) };
    K = { x: K.x, y: e.caixa.y + ROTULO_H + ROTULO_VAO, w: K.w, h: e.caixa.y + e.caixa.h - MARGEM - (e.caixa.y + ROTULO_H + ROTULO_VAO) };
  }
  const itens: ItemColagem[] = [];
  let zoom: PlanoColagem['zoom'] = null;
  let destaque: PlanoColagem['destaque'] = null;
  const papel = e.modo === 'janela' && (e.moldura === 'grampo' || e.moldura === 'clipe') ? e.moldura : null;
  const moldura = e.modo === 'dispositivo' ? (e.moldura === 'navegador' ? 'navegador' : 'celular') : papel;
  const base = (m: MidiaColagem, k: number) => ({ src: m.src, tipo: m.tipo, midiaInicio: m.midiaInicio ?? 0, largura: m.largura, altura: m.altura, entradaS: crono.entradas[k] ?? 0, giro: 0 });

  if (e.modo === 'janela' || e.modo === 'zoom-em-detalhe' || e.modo === 'dispositivo') {
    const m = e.itens[0]!;
    const prop = m.largura / m.altura;
    let quadro: Caixa;
    let vista: Caixa; // relativa ao quadro
    let extra: Partial<ItemColagem> = {};
    if (moldura === 'celular') {
      // Celular genérico: a tela tem a proporção da mídia em pé (entre 9:21 e 9:16); fora disso,
      // a tela fica 9:19,5 e a mídia entra inteira dentro dela (faixas, sem distorcer).
      const propTela = prop >= 9 / 21 && prop <= 9 / 16 ? prop : 9 / 19.5;
      let wt = Math.min(K.w, K.h * propTela);
      for (let i = 0; i < 3; i++) {
        const b = celular(wt).bezel;
        wt = Math.min(K.w - 2 * b, (K.h - 2 * b) * propTela);
      }
      const c = celular(wt);
      const ht = wt / propTela;
      quadro = { x: K.x + (K.w - wt - 2 * c.bezel) / 2, y: K.y + (K.h - ht - 2 * c.bezel) / 2, w: wt + 2 * c.bezel, h: ht + 2 * c.bezel };
      vista = { x: c.bezel, y: c.bezel, w: wt, h: ht };
      extra = { celular: { tela: cx(vista), raio: c.raio - c.bezel, raioExterno: c.raio, ilha: c.ilha } };
    } else {
      // Janela, zoom e navegador: a mídia inteira; se ela deixaria faixas vazias grandes (mídia
      // deitada numa caixa alta), a janela ocupa a caixa toda e as faixas mostram a mídia desfocada.
      // No zoom-em-detalhe, a janela é sempre a caixa toda (o zoom preenche a janela).
      // V24: com papel (grampo ou clipe), a mídia fica dentro de uma borda de papel; o clipe pede mais em cima.
      const bp = papel ? BORDA_PAPEL : 0;
      const bt = papel === 'clipe' ? BORDA_PAPEL_CLIPE : bp;
      const K0 = K;
      if (papel) K = { x: K.x + bp, y: K.y + bt, w: K.w - 2 * bp, h: K.h - bt - bp };
      const hb = moldura === 'navegador' ? barraNavegador(K.w) : 0;
      const util = { x: K.x, y: K.y + hb, w: K.w, h: K.h - hb };
      const contida = encaixar(util, prop);
      const preencher = e.modo === 'zoom-em-detalhe' || util.h - contida.h > SOBRA_MAX * K.h;
      if (preencher) {
        quadro = { ...K };
      } else {
        // Do tamanho da mídia (o navegador ganha a barra em cima).
        let w = Math.min(K.w, (K.h - hb) * prop);
        for (let i = 0; i < 3 && hb; i++) w = Math.min(K.w, (K.h - barraNavegador(w)) * prop);
        const hbw = hb ? barraNavegador(w) : 0;
        const h = hbw + w / prop;
        quadro = { x: K.x + (K.w - w) / 2, y: K.y + (K.h - h) / 2, w, h };
      }
      const hbq = moldura === 'navegador' ? barraNavegador(quadro.w) : 0;
      vista = { x: 0, y: hbq, w: quadro.w, h: quadro.h - hbq };
      if (moldura === 'navegador') extra = { barra: r1(hbq) };
      if (papel) {
        quadro = { x: quadro.x - bp, y: quadro.y - bt, w: quadro.w + 2 * bp, h: quadro.h + bt + bp };
        vista = { x: bp, y: bt, w: quadro.w - 2 * bp, h: quadro.h - bt - bp };
        extra = { papel: { prendedor: papel, borda: bp } };
        K = K0;
      }
    }
    const vistaAbs = { x: quadro.x + vista.x, y: quadro.y + vista.y, w: vista.w, h: vista.h };
    const tela = encaixar(vistaAbs, prop);
    const fundo = tela.w < vistaAbs.w - 2 || tela.h < vistaAbs.h - 2;
    const item: ItemColagem = {
      ...base(m, 0),
      quadro: cx(quadro),
      tela: cx(tela),
      vista: cx(vista),
      ...(fundo && !extra.celular ? { fundo: true } : {}),
      encaixe: 'contain',
      leitura: leituraDe(m, tela.w),
      ...extra,
      // V24: a folha presa entra levemente torta.
      ...(papel ? { giro: papel === 'grampo' ? GIRO_GRAMPO : GIRO_CLIPE } : {}),
    };
    itens.push(item);
    if (e.regiao) {
      const r = regiaoNaMidia(e.regiao, m.largura, m.altura, m.tipo === 'print');
      // O texto que a região aponta (com os pixels do print); sem eles, a própria região.
      const alvo = (m.cinza && textoDaRegiao(m.cinza, r)) ?? r;
      const k = tela.w / m.largura;
      const g: GeoZoom = { vw: vista.w, vh: vista.h, mx: tela.x - vistaAbs.x, my: tela.y - vistaAbs.y, mw: tela.w, mh: tela.h, k };
      const detalhe = e.modo === 'zoom-em-detalhe';
      const z = zoomNaRegiao(g, alvo, {
        min: detalhe ? ZOOM_MIN : ZOOM_MIN_DESTAQUE,
        max: detalhe ? ZOOM_MAX : ZOOM_MAX_DESTAQUE,
        folga: detalhe ? FOLGA_ZOOM : FOLGA_DESTAQUE,
        ...(m.cinza ? { img: m.cinza } : {}),
      });
      zoom = { inicioS: crono.zoomS!, duracaoS: ZOOM_S, escala: Math.round(z.escala * 1000) / 1000, x: r1(z.x), y: r1(z.y) };
      item.leitura = leituraDe(m, tela.w * z.escala);
      // Destaque justo no texto, no estado final (px da vista), relativo ao quadro.
      const pm = z.escala * k;
      const pad = 10;
      const d = recortarCaixa({ x: g.mx + z.x + alvo.x * pm - pad, y: g.my + z.y + alvo.y * pm - pad, w: alvo.w * pm + 2 * pad, h: alvo.h * pm + 2 * pad }, vista.w, vista.h);
      destaque = { inicioS: crono.destaqueS!, caixa: cx({ ...d, x: d.x + vista.x, y: d.y + vista.y }) };
    }
  } else if (e.modo === 'pilha') {
    // Cartões do mesmo tamanho-alvo, deslocados em diagonal e girados; a escala final faz a
    // união (com o giro) caber em K.
    const n = e.itens.length;
    const caixaAlvo = { w: K.w * 0.86, h: K.h * 0.94 };
    const passo = { x: K.w * 0.06, y: K.h * 0.045 };
    const brutos = e.itens.map((m, k) => {
      const prop = m.largura / m.altura;
      const w = Math.min(caixaAlvo.w, caixaAlvo.h * prop);
      const h = w / prop;
      const cxk = (k - (n - 1) / 2) * passo.x;
      const cyk = (k - (n - 1) / 2) * passo.y;
      return { m, w, h, cxk, cyk, giro: GIROS_PILHA[k % GIROS_PILHA.length]! };
    });
    // A borda do cartão (8 px) fica por fora da mídia, que mantém a proporção exata.
    const borda = 8;
    const env = (s: number) => {
      let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      for (const b of brutos) {
        const a = (Math.abs(b.giro) * Math.PI) / 180;
        const w = b.w * s + 2 * borda;
        const h = b.h * s + 2 * borda;
        const bw = w * Math.cos(a) + h * Math.sin(a);
        const bh = w * Math.sin(a) + h * Math.cos(a);
        x0 = Math.min(x0, b.cxk * s - bw / 2);
        x1 = Math.max(x1, b.cxk * s + bw / 2);
        y0 = Math.min(y0, b.cyk * s - bh / 2);
        y1 = Math.max(y1, b.cyk * s + bh / 2);
      }
      return { x0, y0, x1, y1 };
    };
    let s = 1;
    const escalar = () => {
      for (let i = 0; i < 4; i++) {
        const e1 = env(s);
        s *= Math.min(1, K.w / (e1.x1 - e1.x0), K.h / (e1.y1 - e1.y0));
      }
    };
    escalar();
    // Cartões deitados numa caixa alta: a escala para na largura e sobra altura. Espalha a pilha na
    // vertical (cada cartão ainda cobre pelo menos 20% do anterior) até ocupar ~90% da altura.
    const hMin = Math.min(...brutos.map((b) => b.h));
    if (n > 1 && env(s).y1 - env(s).y0 < (1 - SOBRA_MAX / 2) * K.h) {
      const alvoH = 0.9 * K.h;
      const atual = env(s);
      const py = Math.min(0.8 * hMin, passo.y + (alvoH - (atual.y1 - atual.y0)) / s / (n - 1));
      brutos.forEach((b, k) => (b.cyk = (k - (n - 1) / 2) * py));
      escalar();
    }
    const es = env(s);
    // Centro da união no centro de K.
    const ox = K.x + K.w / 2 - (es.x0 + es.x1) / 2;
    const oy = K.y + K.h / 2 - (es.y0 + es.y1) / 2;
    brutos.forEach((b, k) => {
      const w = b.w * s + 2 * borda;
      const h = b.h * s + 2 * borda;
      const quadro = { x: ox + b.cxk * s - w / 2, y: oy + b.cyk * s - h / 2, w, h };
      const tela = { x: quadro.x + borda, y: quadro.y + borda, w: b.w * s, h: b.h * s };
      itens.push({ ...base(b.m, k), giro: b.giro, quadro: cx(quadro), tela: cx(tela), encaixe: 'contain', leitura: leituraDe(b.m, tela.w) });
    });
  } else {
    // Feed: grade de ladrilhos 9:16 (recortados), o maior tamanho que cabe em K.
    const n = e.itens.length;
    let melhor = { cols: 1, linhas: n, w: 0 };
    for (let cols = 1; cols <= 4; cols++) {
      const linhas = Math.ceil(n / cols);
      const w = Math.min((K.w - (cols - 1) * VAO_FEED) / cols, ((K.h - (linhas - 1) * VAO_FEED) / linhas) * (9 / 16));
      if (w > melhor.w + 0.5) melhor = { cols, linhas, w };
    }
    const w = melhor.w;
    // O ladrilho já é recortado (cover): se sobra altura, ele cresce até 9:20 para ocupar a caixa.
    const hCabe = (K.h - (melhor.linhas - 1) * VAO_FEED) / melhor.linhas;
    const h = limitar(hCabe, (w * 16) / 9, (w * 20) / 9);
    const totalH = melhor.linhas * h + (melhor.linhas - 1) * VAO_FEED;
    const y0 = K.y + (K.h - totalH) / 2;
    e.itens.forEach((m, k) => {
      const linha = Math.floor(k / melhor.cols);
      const naLinha = Math.min(melhor.cols, n - linha * melhor.cols);
      const larguraLinha = naLinha * w + (naLinha - 1) * VAO_FEED;
      const col = k - linha * melhor.cols;
      const quadro = { x: K.x + (K.w - larguraLinha) / 2 + col * (w + VAO_FEED), y: y0 + linha * (h + VAO_FEED), w, h };
      itens.push({ ...base(m, k), quadro: cx(quadro), tela: cx(quadro), encaixe: 'cover', leitura: null });
    });
  }

  const caixas = [...itens.map((i) => girada(i.quadro, i.giro)), ...(rotulo ? [rotulo.linha] : [])];
  const x0 = Math.min(...caixas.map((c) => c.x));
  const y0 = Math.min(...caixas.map((c) => c.y));
  const ocupada = cx({ x: x0, y: y0, w: Math.max(...caixas.map((c) => c.x + c.w)) - x0, h: Math.max(...caixas.map((c) => c.y + c.h)) - y0 });
  const leituras = itens.map((i) => i.leitura).filter((v): v is number => v !== null);
  return {
    id: e.id,
    modo: e.modo,
    moldura,
    cobre: e.cobre,
    inicioS: ini,
    duracaoS: dur,
    caixa: cx(e.caixa),
    ocupada,
    rotulo,
    itens,
    zoom,
    destaque,
    // O movimento lento não combina com o zoom nem com o destaque (a caixa do destaque não escala).
    movimento: e.movimento !== 'nenhum' && e.modo !== 'feed' && e.modo !== 'zoom-em-detalhe' && !destaque,
    leitura: leituras.length ? Math.min(...leituras) : null,
  };
}

/** Caixa alinhada aos eixos de `c` girada `giro` graus em volta do centro. */
function girada(c: Caixa, giro: number): Caixa {
  if (!giro) return c;
  const a = (Math.abs(giro) * Math.PI) / 180;
  const w = c.w * Math.cos(a) + c.h * Math.sin(a);
  const h = c.w * Math.sin(a) + c.h * Math.cos(a);
  return { x: c.x + c.w / 2 - w / 2, y: c.y + c.h / 2 - h / 2, w, h };
}

/** Corta a caixa ao retângulo [0, w] × [0, h]. */
function recortarCaixa(c: Caixa, w: number, h: number): Caixa {
  const x0 = Math.max(0, c.x);
  const y0 = Math.max(0, c.y);
  const x1 = Math.min(w, c.x + c.w);
  const y1 = Math.min(h, c.y + c.h);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0) };
}

/** Estado da leitura de um plano de colagem. */
export function avaliarLeitura(p: Pick<PlanoColagem, 'leitura'>): 'ok' | 'aviso' | 'falha' {
  if (p.leitura === null) return 'ok';
  if (p.leitura < LIMIARES_LEITURA.falha) return 'falha';
  if (p.leitura < LIMIARES_LEITURA.aviso) return 'aviso';
  return 'ok';
}

// ------------------------------------------------------------ HTML e animação

const px = (v: number) => `${r1(v)}px`;
const pos = (c: Caixa) => `left: ${px(c.x)}; top: ${px(c.y)}; width: ${px(c.w)}; height: ${px(c.h)}`;
const f4 = (t: number) => t.toFixed(4);

function escAttr(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
function escHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/** `trilhas`: quantas trilhas do HyperFrames a colagem usou (o host e cada vídeo). */
export type HtmlColagem = { html: string; anim: string[]; z: number; trilhas: number };

/**
 * Marcação e animação da colagem. Na raiz: o host `#<id>` (`.clip` com o tempo do extra, o fundo
 * do estilo quando cobre a tela, `data-seueditor-extra="colagem"` para o QA) e a cena
 * `#<id>-cena` (sem tempo, mostrada e escondida pelo GSAP com `autoAlpha`), com os itens.
 * Os `<video>` têm o próprio tempo (`.clip`, `muted`: o áudio original nunca entra, D16).
 */
export function htmlColagem(p: PlanoColagem, opcoes: { z: number; trilha: number; adiantoS: number }): HtmlColagem {
  const ini = p.inicioS;
  const fim = ini + p.duracaoS;
  const quando = (t: number) => f4(Math.max(0, t - opcoes.adiantoS));
  const tempoClip = (k: number) => `data-start="${quando(ini)}" data-duration="${f4(p.duracaoS + (ini > 0 ? opcoes.adiantoS : 0))}" data-track-index="${k}"`;
  let trilha = opcoes.trilha;
  const host = `      <div id="${p.id}" class="clip colagem-host${p.cobre ? ' colagem-fundo' : ''}" aria-hidden="true" style="z-index: ${opcoes.z}" ${tempoClip(trilha++)} data-seueditor-extra="colagem"></div>`;
  const linhas: string[] = [];
  const anim: string[] = [];
  const sel = (s: string) => `'#${s}'`;
  const easeE = "window.SeuEditor.easing('--easing-entrada')";
  const easeP = "window.SeuEditor.easing('--easing-padrao')";
  const dEntrada = 0.42;

  // Mídia (img ou vídeo com o próprio tempo).
  const midia = (it: ItemColagem, k: number, idMidia: string) => {
    const estilo = `object-fit: ${it.encaixe}; object-position: ${it.encaixe === 'cover' && it.tipo === 'print' ? '50% 0%' : '50% 50%'}`;
    if (it.tipo === 'video') {
      return `<video id="${idMidia}-v" class="clip colagem-video" src="${it.src}" muted playsinline style="${estilo}" ${tempoClip(trilha++)} data-media-start="${f4(it.midiaInicio)}"></video>`;
    }
    return `<img id="${idMidia}-i" class="colagem-img" src="${it.src}" alt="" style="${estilo}" />`;
  };

  p.itens.forEach((it, k) => {
    const idItem = `${p.id}-i${k}`;
    const idMidia = `${p.id}-m${k}`;
    // Posição da mídia relativa ao quadro do item.
    // A borda CSS da pilha (8 px) já desloca os filhos posicionados: a mídia fica em 0, 0 por dentro dela.
    const bordaCss = p.modo === 'pilha' ? 8 : 0;
    const rel = { x: it.tela.x - it.quadro.x - bordaCss, y: it.tela.y - it.quadro.y - bordaCss, w: it.tela.w, h: it.tela.h };
    let dentro = '';
    let raioQuadro = '';
    if (it.barra !== undefined) {
      const hb = it.barra;
      const d = Math.round(hb * 0.24);
      dentro +=
        `<div class="colagem-navegador-barra" style="height: ${px(hb)}">` +
        [0, 1, 2].map((i) => `<span class="colagem-navegador-ponto" style="left: ${px(hb * 0.42 + i * d * 1.7)}; top: ${px(hb / 2 - d / 2)}; width: ${px(d)}; height: ${px(d)}"></span>`).join('') +
        `<span class="colagem-navegador-endereco" style="left: ${px(hb * 0.42 + 3 * d * 1.7 + hb * 0.3)}; right: ${px(hb * 0.42)}; top: ${px(hb * 0.22)}; height: ${px(hb * 0.56)}"></span>` +
        `</div>`;
    }
    if (it.vista) {
      // A vista recorta a mídia (e o zoom dela); as faixas que sobram mostram a mídia desfocada.
      const v = it.vista;
      const relV = { x: it.tela.x - it.quadro.x - v.x, y: it.tela.y - it.quadro.y - v.y, w: it.tela.w, h: it.tela.h };
      let fundo = '';
      if (it.fundo) {
        fundo =
          it.tipo === 'video'
            ? `<video id="${idMidia}-f" class="clip colagem-video colagem-desfoque" src="${it.src}" muted playsinline ${tempoClip(trilha++)} data-media-start="${f4(it.midiaInicio)}"></video>`
            : `<img class="colagem-desfoque" src="${it.src}" alt="" />`;
      }
      const c = it.celular;
      if (c) raioQuadro = `; border-radius: ${px(c.raioExterno)}`;
      dentro +=
        `<div class="colagem-vista${c ? ' colagem-celular-tela' : ''}" style="${pos(v)}${c ? `; border-radius: ${px(c.raio)}` : ''}">` +
        fundo +
        `<div id="${idMidia}" class="colagem-midia" style="${pos(relV)}">${midia(it, k, idMidia)}</div>` +
        (c ? `<div class="colagem-celular-ilha" style="left: ${px((c.tela.w - c.ilha.w) / 2)}; top: ${px(c.ilha.topo)}; width: ${px(c.ilha.w)}; height: ${px(c.ilha.h)}"></div>` : '') +
        `</div>`;
    } else {
      dentro += `<div id="${idMidia}" class="colagem-midia" style="${pos(rel)}">${midia(it, k, idMidia)}</div>`;
    }
    // V24: na folha presa (grampo, clipe), o destaque é um marca-texto sob a linha citada.
    if (p.destaque && k === 0) dentro += `<div id="${p.id}-destaque" class="colagem-destaque${it.papel ? ' colagem-marca' : ''}" style="${pos(p.destaque.caixa)}"></div>`;
    if (it.papel) dentro += prendedor(it);
    const classe =
      p.modo === 'dispositivo'
        ? p.moldura === 'celular'
          ? 'colagem-celular'
          : 'colagem-navegador'
        : p.modo === 'pilha'
          ? 'colagem-cartao colagem-pilha'
          : p.modo === 'feed'
            ? 'colagem-ladrilho'
            : it.papel
              ? 'colagem-cartao colagem-papel'
              : 'colagem-cartao';
    linhas.push(`        <div id="${idItem}" class="colagem-item ${classe}" data-qa-caixa="colagem" style="${pos(it.quadro)}${raioQuadro}; z-index: ${k + 1}">${dentro}</div>`);

    // Entrada de cada item (no quadro do cronograma) e o movimento lento depois dela.
    // V11: a colagem que cobre a tela não pode abrir num quadro só com o fundo (a pessoa saiu e
    // nada entrou): o primeiro item (e os ladrilhos do feed) já entram visíveis, só com o movimento.
    const t0 = ini + it.entradaS;
    const op0 = p.cobre && (k === 0 || p.modo === 'feed') ? 1 : 0;
    if (p.modo === 'feed') {
      anim.push(`tl.fromTo(${sel(idItem)}, { opacity: ${op0}, y: 40, scale: 0.9 }, { opacity: 1, y: 0, scale: 1, duration: 0.3, ease: ${easeE} }, ${f4(t0)});`);
    } else if (p.modo === 'pilha') {
      anim.push(`tl.fromTo(${sel(idItem)}, { opacity: ${op0}, y: 60, scale: 0.88, rotation: ${r1(it.giro * 1.8)} }, { opacity: 1, y: 0, scale: 1, rotation: ${it.giro}, duration: ${dEntrada}, ease: ${easeE} }, ${f4(t0)});`);
    } else if (it.giro) {
      // V24: a folha presa entra já torta (o giro fica no GSAP: o lint recusa transform no CSS).
      anim.push(`tl.fromTo(${sel(idItem)}, { opacity: ${op0}, y: 70, scale: 0.92, rotation: ${r1(it.giro * 2.5)} }, { opacity: 1, y: 0, scale: 1, rotation: ${it.giro}, duration: ${dEntrada}, ease: ${easeE} }, ${f4(t0)});`);
    } else {
      anim.push(`tl.fromTo(${sel(idItem)}, { opacity: ${op0}, y: 70, scale: 0.92 }, { opacity: 1, y: 0, scale: 1, duration: ${dEntrada}, ease: ${easeE} }, ${f4(t0)});`);
    }
    const resto = fim - (t0 + dEntrada);
    if (p.movimento && resto > 0.3) {
      anim.push(`tl.fromTo(${sel(idMidia)}, { scale: 1, transformOrigin: '50% 50%' }, { scale: 1.04, transformOrigin: '50% 50%', duration: ${f4(resto)}, ease: 'none', immediateRender: false }, ${f4(t0 + dEntrada)});`);
    }
  });
  if (p.zoom) {
    anim.push(`tl.fromTo('#${p.id}-m0', { x: 0, y: 0, scale: 1 }, { x: ${p.zoom.x}, y: ${p.zoom.y}, scale: ${p.zoom.escala}, duration: ${p.zoom.duracaoS}, ease: ${easeP} }, ${f4(ini + p.zoom.inicioS)});`);
  }
  if (p.destaque && p.itens[0]?.papel) {
    // V24: o marca-texto passa da esquerda para a direita em 240 ms.
    anim.push(`tl.fromTo('#${p.id}-destaque', { opacity: 0.85, scaleX: 0, transformOrigin: '0% 50%' }, { opacity: 0.85, scaleX: 1, transformOrigin: '0% 50%', duration: 0.24, ease: 'none' }, ${f4(ini + p.destaque.inicioS)});`);
  } else if (p.destaque) {
    anim.push(`tl.fromTo('#${p.id}-destaque', { opacity: 0, scale: 1.12 }, { opacity: 1, scale: 1, duration: 0.25, ease: ${easeE} }, ${f4(ini + p.destaque.inicioS)});`);
  }
  if (p.rotulo) {
    linhas.unshift(
      `        <div class="colagem-rotulo-linha" style="${pos(p.rotulo.linha)}"><span id="${p.id}-rotulo" class="colagem-rotulo" data-qa-caixa="rotulo-colagem" data-qa-card>${escHtml(p.rotulo.texto)}</span></div>`,
    );
    anim.push(`tl.fromTo('#${p.id}-rotulo', { opacity: 0, y: -24 }, { opacity: 1, y: 0, duration: 0.3, ease: ${easeE} }, ${f4(ini)});`);
  }
  // Cena: aparece no quadro do início e some no fim (a colagem que cobre a tela sai no corte;
  // a da área livre se apaga nos últimos 0,2 s).
  anim.unshift(`tl.set('#${p.id}-cena', { autoAlpha: 1 }, ${quando(ini)});`);
  if (!p.cobre) {
    const saida = Math.min(0.2, p.duracaoS / 4);
    anim.push(`tl.to('#${p.id}-cena', { opacity: 0, duration: ${f4(saida)}, ease: 'power2.in' }, ${f4(fim - saida)});`);
  }
  anim.push(`tl.set('#${p.id}-cena', { autoAlpha: 0 }, ${quando(fim)});`);
  const cena = `      <div id="${p.id}-cena" class="colagem-cena" data-colagem="${escAttr(p.modo)}" style="z-index: ${opcoes.z + 1}">\n${linhas.join('\n')}\n      </div>`;
  return { html: `${host}\n${cena}`, anim, z: opcoes.z, trilhas: trilha - opcoes.trilha };
}

/**
 * Prendedor da folha (V24): o grampo atravessa a borda de papel no canto de cima à esquerda (duas
 * pernas e a coroa, em metal); o clipe é um clipe de papel desenhado em SVG no meio da borda de cima,
 * por cima da mídia. Dentro do quadro (o item recorta o que passa dele).
 */
function prendedor(it: ItemColagem): string {
  const b = it.papel!.borda;
  if (it.papel!.prendedor === 'grampo') {
    return `<span class="colagem-grampo" style="left: ${px(b + 18)}; top: ${px(b - 9)}"></span>`;
  }
  const w = 54;
  const h = 128;
  return (
    `<svg class="colagem-clipe" viewBox="0 0 54 128" style="left: ${px(it.quadro.w * 0.42 - w / 2)}; top: ${px(4)}; width: ${px(w)}; height: ${px(h)}" aria-hidden="true">` +
    `<path d="M14 40 L14 106 A13 13 0 0 0 40 106 L40 18 A13 13 0 0 0 14 18 L14 30 M24 30 L24 98 A3 3 0 0 0 30 98 L30 40"/></svg>`
  );
}

/** A textura do estilo também no papel da folha presa (só as texturas de papel do V20). */
function declaracaoTexturaPapel(tk: Tokens): string {
  const t = (tk.get('--textura') ?? '').trim();
  return t === 'papel-oficio' || t === 'papel-pautado' || t === 'papel-manteiga' || t === 'linho' ? declaracaoTextura(t) : '';
}

/** CSS da colagem (entra no `index.html` só quando há colagem). */
export function cssColagem(tk: Tokens): string {
  // Textura do estilo (V03 `grade-sutil`; V20 as outras): as variáveis `--textura-*` de texturas.ts.
  const textura = declaracaoTextura((tk.get('--textura') ?? '').trim());
  return [
    `      .colagem-host { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; pointer-events: none; }`,
    `      .colagem-fundo { background-color: var(--cor-fundo, #0A0A0F);${textura} }`,
    `      .colagem-cena { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; opacity: 0; visibility: hidden; pointer-events: none; }`,
    `      .colagem-item { position: absolute; box-sizing: border-box; overflow: hidden; }`,
    `      .colagem-cartao { border-radius: var(--raio-grande, 32px); background: var(--cor-superficie, #111114); box-shadow: var(--sombra-card, 0 18px 48px rgba(0, 0, 0, 0.45)); }`,
    `      .colagem-pilha { border: 8px solid var(--cor-texto, #FFFFFF); border-radius: var(--raio-medio, 20px); }`,
    `      .colagem-ladrilho { border-radius: var(--raio-medio, 20px); background: var(--cor-superficie, #111114); box-shadow: var(--sombra-card, 0 18px 48px rgba(0, 0, 0, 0.45)); }`,
    `      .colagem-celular { background: #111114; box-shadow: var(--sombra-card, 0 18px 48px rgba(0, 0, 0, 0.45)), inset 0 0 0 2px #2A2A30; }`,
    `      .colagem-celular-tela { position: absolute; overflow: hidden; background: #000; }`,
    `      .colagem-celular-ilha { position: absolute; border-radius: 999px; background: #000; }`,
    `      .colagem-navegador { border-radius: var(--raio-medio, 20px); background: var(--cor-superficie, #111114); box-shadow: var(--sombra-card, 0 18px 48px rgba(0, 0, 0, 0.45)); }`,
    `      .colagem-navegador-barra { position: absolute; left: 0; top: 0; right: 0; background: color-mix(in srgb, var(--cor-superficie, #111114) 88%, var(--cor-texto, #FFFFFF)); }`,
    `      .colagem-navegador-ponto { position: absolute; border-radius: 50%; background: color-mix(in srgb, var(--cor-texto, #FFFFFF) 40%, transparent); }`,
    `      .colagem-navegador-endereco { position: absolute; border-radius: 999px; background: color-mix(in srgb, var(--cor-texto, #FFFFFF) 14%, transparent); }`,
    `      .colagem-vista { position: absolute; overflow: hidden; }`,
    `      .colagem-desfoque { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; object-fit: cover; filter: blur(28px) brightness(0.72) saturate(1.1); transform: scale(1.15); }`,
    `      .colagem-midia { position: absolute; overflow: hidden; transform-origin: 0px 0px; }`,
    `      .colagem-midia > img, .colagem-midia > video { position: absolute; left: 0; top: 0; width: 100%; height: 100%; display: block; }`,
    `      .colagem-destaque { position: absolute; box-sizing: border-box; border: 6px solid var(--cor-acento, #FFE14D); border-radius: var(--raio-pequeno, 12px); box-shadow: 0 0 0 4000px rgba(0, 0, 0, 0.38); opacity: 0; }`,
    `      .colagem-rotulo-linha { position: absolute; text-align: center; }`,
    // V24 (Autos): folha presa por grampo ou clipe; o destaque vira marca-texto.
    `      .colagem-papel { border-radius: var(--raio-pequeno, 12px); background-color: var(--cor-superficie, #111114);${declaracaoTexturaPapel(tk)} }`,
    `      .colagem-grampo { position: absolute; width: 104px; height: 16px; z-index: 5; border-radius: 3px; rotate: -16deg; background: linear-gradient(180deg, #F4F4F6 0%, #A9ABB3 45%, #6C6F78 100%); box-shadow: 0 2px 3px rgba(0, 0, 0, 0.35), inset 0 -2px 0 rgba(0, 0, 0, 0.2); }`,
    `      .colagem-clipe { position: absolute; z-index: 5; overflow: visible; }`,
    `      .colagem-clipe path { fill: none; stroke: #9EA1AA; stroke-width: 5; stroke-linecap: round; filter: drop-shadow(0 2px 2px rgba(0, 0, 0, 0.35)); }`,
    `      .colagem-destaque.colagem-marca { border: 0; border-radius: 3px 9px 4px 11px / 9px 4px 10px 3px; background: var(--cor-acento, #FFE14D); mix-blend-mode: multiply; box-shadow: none; }`,
    `      .colagem-rotulo { display: inline-block; padding: 12px 26px; border-radius: var(--raio-pilula, 999px); background: var(--legenda-caixa-cor, var(--cor-superficie, #111114));`,
    `        color: var(--legenda-cor-inativa, var(--cor-texto, #FFFFFF)); font-family: var(--fonte-corpo, sans-serif); font-weight: 800; font-size: 34px; line-height: 40px; white-space: nowrap; opacity: 0; }`,
  ].join('\n');
}
