// Rastreamento de rosto (T09, D18): funções puras sobre as medidas que a
// página do MediaPipe devolve (`rastreamento/rastreador.js`).
//
// Fluxo: medidas brutas por quadro amostrado (~10 Hz) → lacunas curtas
// preenchidas por interpolação → suavização One Euro bidirecional → amostras
// do `rosto.json` com zonas proibidas derivadas. `rostoEm`/`amostraEm`
// consultam o rosto em qualquer instante (interpolação linear entre amostras).
//
// Formato do arquivo: `pacote/motion/CONTRATO.md`, seção 2.5.

import { readFileSync } from 'node:fs';
import { ErroSeuEditor } from './erros.ts';

export const VERSAO_ROSTO = 1;
export const PASTA_RASTREAMENTO = 'rastreamento';
/** Amostras por segundo do Face Landmarker (a cada 3 quadros a 30 fps). */
export const AMOSTRAGEM_HZ = 10;
/** Lacunas de detecção de até este tamanho são preenchidas por interpolação. */
export const MAX_LACUNA_S = 0.5;

export type Ponto = { x: number; y: number };
export type Caixa = { x: number; y: number; w: number; h: number };
export type Rotacao = { yaw: number; pitch: number; roll: number };

/** Medidas de um rosto num quadro, como a página devolve (coordenadas 0–1). */
export type MedidaRosto = {
  caixa: Caixa;
  olhoEsquerdo: Ponto;
  olhoDireito: Ponto;
  nariz: Ponto;
  boca: Ponto;
  queixo: Ponto;
  testa: Ponto;
  /** Caixa dos contornos dos olhos e das sobrancelhas. */
  caixaOlhos: Caixa;
  /** Caixa do contorno dos lábios. */
  caixaBoca: Caixa;
  rotacao: Rotacao;
  /** Score do detector de rosto (BlazeFace), ou `null` se ele não achou o rosto que a malha seguiu. */
  confianca: number | null;
};

/** Resultado bruto da página para um quadro amostrado. */
export type MedidaBruta = { quadro: number; rosto: MedidaRosto | null };

/** Caixa da pessoa (máscara) num quadro, com a fração da área ocupada. */
export type CaixaPessoa = Caixa & { area?: number };

/** Cada zona vem cortada no quadro 0–1; `null` quando cai toda fora dele (ex.: boca abaixo da borda). */
export type Zonas = {
  /** Rosto expandido (cabelo, orelhas, queixo): nada de legenda ou gráfico aqui. */
  rosto: Caixa | null;
  /** Olhos e sobrancelhas. */
  olhos: Caixa | null;
  /** Boca. */
  boca: Caixa | null;
};

export type AmostraRosto = {
  t: number;
  detectado: boolean;
  confianca: number | null;
  interpolado: boolean;
  caixa: Caixa | null;
  olhos: { esquerdo: Ponto; direito: Ponto; centro: Ponto } | null;
  pontos: { nariz: Ponto; boca: Ponto; queixo: Ponto; testa: Ponto } | null;
  rotacao: Rotacao | null;
  zonas: Zonas | null;
  pessoa: { caixa: Caixa } | null;
};

export type ParametrosOneEuro = {
  /** Corte mínimo (Hz): menor = mais suave parado. */
  minCutoff: number;
  /** Quanto o corte sobe com a velocidade (s/unidade): maior = menos atraso em movimento. */
  beta: number;
  /** Corte do filtro da derivada (Hz). */
  dCutoff: number;
};

/**
 * Parâmetros medidos no corpus (LEIAME, T09): coordenadas normalizadas a
 * 10 Hz. Ângulos usam os mesmos parâmetros com a velocidade em graus/s
 * dividida por 100 (`ESCALA_ANGULOS`).
 */
export const PARAMETROS_ONE_EURO: ParametrosOneEuro = { minCutoff: 0.6, beta: 6, dCutoff: 1 };
const ESCALA_ANGULOS = 100;

/**
 * Margens das zonas proibidas, em frações da caixa da malha (`w`, `h`). A
 * malha vai do meio da testa ao queixo e não cobre cabelo nem orelhas.
 */
export const MARGENS_ZONAS = {
  rosto: { lados: 0.18, topo: 0.4, base: 0.12 },
  olhos: { lados: 0.06, vertical: 0.05 },
  boca: { lados: 0.08, vertical: 0.06 },
} as const;

export type ArquivoRosto = {
  versao: typeof VERSAO_ROSTO;
  clipe: string | null;
  quadro: { largura: number; altura: number };
  duracao_s: number;
  fps: number;
  quadros: number;
  amostragem_hz: number;
  modelo: {
    rosto: string;
    mascara: string;
    detector: string;
    tasksVision: string;
    delegate: 'CPU' | 'GPU';
  };
  suavizacao: {
    metodo: 'one-euro-bidirecional';
    parametros: ParametrosOneEuro & { escalaAngulos: number };
    maxLacuna_s: number;
  };
  zonas: { margens: typeof MARGENS_ZONAS };
  mascara: { arquivo: string; fps: number; largura: number; altura: number } | null;
  resumo: ResumoRosto;
  amostras: AmostraRosto[];
  geradoEm: string;
};

export type ResumoRosto = {
  amostras: number;
  detectadas: number;
  interpoladas: number;
  /** Fração das amostras com rosto (detectado ou interpolado). */
  fracaoComRosto: number;
  /** União das zonas `rosto` de todas as amostras com rosto, ou `null`. */
  uniaoZonaRosto: Caixa | null;
  /** Mediana da caixa do rosto, ou `null`. */
  caixaMediana: Caixa | null;
};

// ------------------------------------------------------------ One Euro

/** Filtro One Euro (Casiraghi, Roussel e Vogel, 2012) para uma série escalar. */
export class FiltroOneEuro {
  readonly parametros: ParametrosOneEuro;
  private xAnterior: number | null = null;
  private dxAnterior = 0;
  private tAnterior = 0;

  constructor(parametros: ParametrosOneEuro = PARAMETROS_ONE_EURO) {
    this.parametros = parametros;
  }

  private static alfa(corte: number, dt: number): number {
    const tau = 1 / (2 * Math.PI * corte);
    return 1 / (1 + tau / dt);
  }

  /** Filtra o valor `x` no instante `t` (segundos, crescente). */
  filtrar(x: number, t: number): number {
    if (this.xAnterior === null) {
      this.xAnterior = x;
      this.tAnterior = t;
      this.dxAnterior = 0;
      return x;
    }
    const dt = Math.max(1e-6, Math.abs(t - this.tAnterior));
    const dx = (x - this.xAnterior) / dt;
    const aD = FiltroOneEuro.alfa(this.parametros.dCutoff, dt);
    const dxSuave = aD * dx + (1 - aD) * this.dxAnterior;
    const corte = this.parametros.minCutoff + this.parametros.beta * Math.abs(dxSuave);
    const a = FiltroOneEuro.alfa(corte, dt);
    const suave = a * x + (1 - a) * this.xAnterior;
    this.xAnterior = suave;
    this.dxAnterior = dxSuave;
    this.tAnterior = t;
    return suave;
  }

  reiniciar(): void {
    this.xAnterior = null;
    this.dxAnterior = 0;
  }
}

/**
 * Suaviza uma série com One Euro nos dois sentidos e tira a média, o que
 * cancela o atraso do filtro causal (o processamento é offline).
 */
export function suavizarSerie(
  valores: readonly number[],
  tempos: readonly number[],
  parametros: ParametrosOneEuro = PARAMETROS_ONE_EURO,
  bidirecional = true,
): number[] {
  const ida = new FiltroOneEuro(parametros);
  const frente = valores.map((v, i) => ida.filtrar(v, tempos[i]!));
  if (!bidirecional) return frente;
  const volta = new FiltroOneEuro(parametros);
  const tras: number[] = new Array(valores.length);
  for (let i = valores.length - 1; i >= 0; i -= 1) tras[i] = volta.filtrar(valores[i]!, tempos[i]!);
  return frente.map((v, i) => (v + tras[i]!) / 2);
}

// ------------------------------------------------------------ vetor de medidas

type Vetor = number[];

const PONTOS_MEDIDA = ['olhoEsquerdo', 'olhoDireito', 'nariz', 'boca', 'queixo', 'testa'] as const;
const CAIXAS_MEDIDA = ['caixa', 'caixaOlhos', 'caixaBoca'] as const;
/** Índices do vetor que são ângulos (no fim). */
const N_ANGULOS = 3;

function achatar(m: MedidaRosto): Vetor {
  const v: Vetor = [];
  for (const c of CAIXAS_MEDIDA) v.push(m[c].x, m[c].y, m[c].w, m[c].h);
  for (const p of PONTOS_MEDIDA) v.push(m[p].x, m[p].y);
  v.push(m.rotacao.yaw, m.rotacao.pitch, m.rotacao.roll);
  return v;
}

function desachatar(v: Vetor, confianca: number | null): MedidaRosto {
  let i = 0;
  const caixa = (): Caixa => ({ x: v[i++]!, y: v[i++]!, w: v[i++]!, h: v[i++]! });
  const ponto = (): Ponto => ({ x: v[i++]!, y: v[i++]! });
  const caixas = { caixa: caixa(), caixaOlhos: caixa(), caixaBoca: caixa() };
  const pontos = {
    olhoEsquerdo: ponto(),
    olhoDireito: ponto(),
    nariz: ponto(),
    boca: ponto(),
    queixo: ponto(),
    testa: ponto(),
  };
  const rotacao = { yaw: v[i++]!, pitch: v[i++]!, roll: v[i++]! };
  return { ...caixas, ...pontos, rotacao, confianca };
}

function lerp(a: number, b: number, f: number): number {
  return a + (b - a) * f;
}

// ------------------------------------------------------------ zonas

const entre01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Corta a caixa no quadro 0–1 (os dois cantos presos a [0, 1]) e arredonda
 * os cantos a 4 casas, de modo que `x + w` e `y + h` nunca passem de 1.
 * Devolve `null` se não sobra área (a caixa cai toda fora do quadro).
 */
export function limitarCaixa(c: Caixa): Caixa | null {
  const x0 = r4(entre01(c.x));
  const y0 = r4(entre01(c.y));
  const x1 = r4(entre01(c.x + c.w));
  const y1 = r4(entre01(c.y + c.h));
  if (!(x1 > x0) || !(y1 > y0)) return null;
  return { x: x0, y: y0, w: r4(x1 - x0), h: r4(y1 - y0) };
}

/** Como `limitarCaixa`, mas sem `null`: uma caixa fora do quadro vira uma caixa de tamanho 0 na borda. */
function limitar(c: Caixa): Caixa {
  return (
    limitarCaixa(c) ?? { x: r4(entre01(c.x)), y: r4(entre01(c.y)), w: 0, h: 0 }
  );
}

/** Zonas proibidas derivadas das medidas (normalizadas 0–1, dentro do quadro). */
export function derivarZonas(m: Pick<MedidaRosto, 'caixa' | 'caixaOlhos' | 'caixaBoca'>): Zonas {
  const { caixa, caixaOlhos, caixaBoca } = m;
  const z = MARGENS_ZONAS;
  return {
    rosto: limitarCaixa({
      x: caixa.x - caixa.w * z.rosto.lados,
      y: caixa.y - caixa.h * z.rosto.topo,
      w: caixa.w * (1 + 2 * z.rosto.lados),
      h: caixa.h * (1 + z.rosto.topo + z.rosto.base),
    }),
    olhos: limitarCaixa({
      x: caixaOlhos.x - caixa.w * z.olhos.lados,
      y: caixaOlhos.y - caixa.h * z.olhos.vertical,
      w: caixaOlhos.w + 2 * caixa.w * z.olhos.lados,
      h: caixaOlhos.h + 2 * caixa.h * z.olhos.vertical,
    }),
    boca: limitarCaixa({
      x: caixaBoca.x - caixa.w * z.boca.lados,
      y: caixaBoca.y - caixa.h * z.boca.vertical,
      w: caixaBoca.w + 2 * caixa.w * z.boca.lados,
      h: caixaBoca.h + 2 * caixa.h * z.boca.vertical,
    }),
  };
}

// ------------------------------------------------------------ montagem

const r4 = (n: number) => Math.round(n * 1e4) / 1e4;
const r1 = (n: number) => Math.round(n * 10) / 10;
const r3 = (n: number) => Math.round(n * 1e3) / 1e3;
const rPonto = (p: Ponto): Ponto => ({ x: r4(p.x), y: r4(p.y) });

function amostraDe(t: number, m: MedidaRosto, interpolado: boolean, pessoa: Caixa | null): AmostraRosto {
  const centro = {
    x: (m.olhoEsquerdo.x + m.olhoDireito.x) / 2,
    y: (m.olhoEsquerdo.y + m.olhoDireito.y) / 2,
  };
  const zonas = derivarZonas(m);
  return {
    t: r3(t),
    detectado: true,
    confianca: m.confianca === null ? null : r3(m.confianca),
    interpolado,
    caixa: limitar(m.caixa),
    olhos: { esquerdo: rPonto(m.olhoEsquerdo), direito: rPonto(m.olhoDireito), centro: rPonto(centro) },
    pontos: { nariz: rPonto(m.nariz), boca: rPonto(m.boca), queixo: rPonto(m.queixo), testa: rPonto(m.testa) },
    rotacao: { yaw: r1(m.rotacao.yaw), pitch: r1(m.rotacao.pitch), roll: r1(m.rotacao.roll) },
    zonas,
    pessoa: pessoa ? { caixa: limitar(pessoa) } : null,
  };
}

function amostraVazia(t: number, pessoa: Caixa | null): AmostraRosto {
  return {
    t: r3(t),
    detectado: false,
    confianca: null,
    interpolado: false,
    caixa: null,
    olhos: null,
    pontos: null,
    rotacao: null,
    zonas: null,
    pessoa: pessoa ? { caixa: limitar(pessoa) } : null,
  };
}

export type OpcoesMontagem = {
  fps: number;
  parametros?: ParametrosOneEuro;
  maxLacunaS?: number;
  /** Caixa da pessoa por quadro do vídeo (da máscara), quando houver. */
  pessoas?: ReadonlyMap<number, Caixa | null>;
};

/**
 * Transforma as medidas brutas (uma por quadro amostrado, em ordem) nas
 * amostras do `rosto.json`: preenche lacunas de até `maxLacunaS` por
 * interpolação linear (`interpolado: true`; confiança = a menor das vizinhas),
 * suaviza cada trecho contínuo com One Euro bidirecional (o filtro recomeça
 * depois de cada lacuna longa) e deriva as zonas.
 */
export function montarAmostras(brutas: readonly MedidaBruta[], opcoes: OpcoesMontagem): AmostraRosto[] {
  const { fps } = opcoes;
  const parametros = opcoes.parametros ?? PARAMETROS_ONE_EURO;
  const maxLacuna = opcoes.maxLacunaS ?? MAX_LACUNA_S;
  const n = brutas.length;
  const tempos = brutas.map((b) => b.quadro / fps);
  const pessoaDe = (q: number) => opcoes.pessoas?.get(q) ?? null;

  // 1. Preenche lacunas curtas.
  const medidas: (MedidaRosto | null)[] = brutas.map((b) => b.rosto);
  const interpolado: boolean[] = new Array(n).fill(false);
  let ultimo = -1;
  for (let i = 0; i < n; i += 1) {
    if (!brutas[i]!.rosto) continue;
    if (ultimo >= 0 && i - ultimo > 1 && tempos[i]! - tempos[ultimo]! <= maxLacuna + 1e-9) {
      const a = brutas[ultimo]!.rosto!;
      const b = brutas[i]!.rosto!;
      const va = achatar(a);
      const vb = achatar(b);
      const conf = a.confianca === null || b.confianca === null ? null : Math.min(a.confianca, b.confianca);
      for (let k = ultimo + 1; k < i; k += 1) {
        const f = (tempos[k]! - tempos[ultimo]!) / (tempos[i]! - tempos[ultimo]!);
        medidas[k] = desachatar(
          va.map((x, j) => lerp(x, vb[j]!, f)),
          conf,
        );
        interpolado[k] = true;
      }
    }
    ultimo = i;
  }

  // 2. Suaviza cada trecho contínuo.
  const suaves: (MedidaRosto | null)[] = new Array(n).fill(null);
  let i = 0;
  while (i < n) {
    if (!medidas[i]) {
      i += 1;
      continue;
    }
    let fim = i;
    while (fim + 1 < n && medidas[fim + 1]) fim += 1;
    const vetores = medidas.slice(i, fim + 1).map((m) => achatar(m!));
    const ts = tempos.slice(i, fim + 1);
    const dims = vetores[0]!.length;
    const colunas: number[][] = [];
    for (let d = 0; d < dims; d += 1) {
      const angulo = d >= dims - N_ANGULOS;
      const serie = vetores.map((v) => (angulo ? v[d]! / ESCALA_ANGULOS : v[d]!));
      const s = suavizarSerie(serie, ts, parametros);
      colunas.push(angulo ? s.map((x) => x * ESCALA_ANGULOS) : s);
    }
    for (let k = i; k <= fim; k += 1) {
      suaves[k] = desachatar(
        colunas.map((c) => c[k - i]!),
        medidas[k]!.confianca,
      );
    }
    i = fim + 1;
  }

  // 3. Amostras.
  return brutas.map((b, k) =>
    suaves[k] ? amostraDe(tempos[k]!, suaves[k]!, interpolado[k]!, pessoaDe(b.quadro)) : amostraVazia(tempos[k]!, pessoaDe(b.quadro)),
  );
}

/** Quadros amostrados de um vídeo com `quadros` quadros a `fps` (passo inteiro, ~`hz` por segundo). */
export function quadrosAmostrados(quadros: number, fps: number, hz: number = AMOSTRAGEM_HZ): number[] {
  const passo = Math.max(1, Math.round(fps / hz));
  const lista: number[] = [];
  for (let q = 0; q < quadros; q += passo) lista.push(q);
  return lista;
}

function mediana(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

export function resumir(amostras: readonly AmostraRosto[]): ResumoRosto {
  const com = amostras.filter((a) => a.detectado);
  let uniao: Caixa | null = null;
  for (const a of com) {
    const z = a.zonas?.rosto;
    if (!z) continue;
    if (!uniao) uniao = { ...z };
    else {
      const x0 = Math.min(uniao.x, z.x);
      const y0 = Math.min(uniao.y, z.y);
      const x1 = Math.max(uniao.x + uniao.w, z.x + z.w);
      const y1 = Math.max(uniao.y + uniao.h, z.y + z.h);
      uniao = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
    }
  }
  const caixas = com.map((a) => a.caixa!);
  return {
    amostras: amostras.length,
    detectadas: com.filter((a) => !a.interpolado).length,
    interpoladas: com.filter((a) => a.interpolado).length,
    fracaoComRosto: amostras.length ? r3(com.length / amostras.length) : 0,
    uniaoZonaRosto: uniao ? limitar(uniao) : null,
    caixaMediana: caixas.length
      ? limitar({
          x: mediana(caixas.map((c) => c.x)),
          y: mediana(caixas.map((c) => c.y)),
          w: mediana(caixas.map((c) => c.w)),
          h: mediana(caixas.map((c) => c.h)),
        })
      : null,
  };
}

// ------------------------------------------------------------ consulta

function misturar<T>(a: T, b: T, f: number): T {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, f) as T;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const r: Record<string, unknown> = {};
    for (const k of Object.keys(a)) {
      const va = (a as Record<string, unknown>)[k];
      const vb = (b as Record<string, unknown>)[k];
      r[k] = va === null || vb === null || vb === undefined ? va : misturar(va, vb, f);
    }
    return r as T;
  }
  return a;
}

/** Índice da última amostra com `t <= tempo` (busca binária), ou -1. */
function indiceAntes(amostras: readonly AmostraRosto[], tempo: number): number {
  let lo = 0;
  let hi = amostras.length - 1;
  if (hi < 0 || tempo < amostras[0]!.t) return -1;
  while (lo < hi) {
    const meio = (lo + hi + 1) >> 1;
    if (amostras[meio]!.t <= tempo) lo = meio;
    else hi = meio - 1;
  }
  return lo;
}

/**
 * Amostra no instante `t` (segundos do clipe, ou da edição no rosto da
 * edição), interpolada linearmente entre as duas amostras vizinhas. Fora do
 * intervalo, a amostra da ponta. Se só uma vizinha tem rosto, vale a mais
 * próxima (o rosto some ou aparece no meio do passo). `t` da saída = `t` pedido.
 */
export function amostraEm(rosto: Pick<ArquivoRosto, 'amostras'>, t: number): AmostraRosto | null {
  const a = rosto.amostras;
  if (!a.length || !Number.isFinite(t)) return null;
  const i = indiceAntes(a, t);
  if (i < 0) return { ...a[0]!, t };
  if (i >= a.length - 1) return { ...a[a.length - 1]!, t };
  const p = a[i]!;
  const q = a[i + 1]!;
  const f = q.t > p.t ? (t - p.t) / (q.t - p.t) : 0;
  if (p.detectado && q.detectado) {
    const m = misturar(p, q, f);
    return { ...m, t, detectado: true, interpolado: p.interpolado || q.interpolado };
  }
  const perto = f < 0.5 ? p : q;
  const longe = f < 0.5 ? q : p;
  const pessoa = p.pessoa && q.pessoa ? misturar(p.pessoa, q.pessoa, f) : perto.pessoa ?? longe.pessoa;
  return { ...perto, t, pessoa };
}

/** Rosto no instante `t`, interpolado, ou `null` sem rosto. Para T15/T16. */
export function rostoEm(rosto: Pick<ArquivoRosto, 'amostras'>, t: number): AmostraRosto | null {
  const a = amostraEm(rosto, t);
  return a && a.detectado ? a : null;
}

// ------------------------------------------------------------ qualidade do trecho (T15)

/**
 * Limiares do fallback seguro dos blocos que usam o rastreamento (T15). Iguais
 * aos de `SeuEditor.avaliarRastreamento` (`motion/seueditor-bloco.js`): o
 * montador (T16) decide aqui, antes de montar, o mesmo que o bloco decide no
 * render. Calibrados no corpus: os dois iPhones e o WhatsApp passam fora da mão
 * na frente do rosto; o clipe-01 de 0,6 s a 1,9 s (mão cobrindo o rosto,
 * confiança 0,505 e saltos de até 275 px) falha.
 */
export const LIMIARES_RASTREAMENTO = {
  /** Amostras do trecho com rosto (detectado ou interpolado). */
  fracaoRosto: 0.9,
  /** Confiança do detector para a amostra contar como confiável. */
  confiancaMin: 0.6,
  /** Amostras com rosto detectado (não interpolado) e confiança ≥ `confiancaMin`. */
  fracaoConfiavel: 0.8,
  /** Maior salto do centro dos olhos, em px do quadro 1080×1920 por 0,1 s (velocidade; saltos num corte da edição não contam). */
  saltoMaxPx: 150,
  /** Amostras com a caixa da pessoa (máscara); só para `usa = "mascara"`. */
  fracaoPessoa: 0.9,
} as const;

export type CodigoRastreamento = 'rastreamento-ausente' | 'rosto-ausente' | 'confianca-baixa' | 'rastreamento-instavel' | 'mascara-ausente';

export type AvaliacaoTrecho = {
  ok: boolean;
  /** O primeiro critério que falhou, na ordem do tipo; `null` se passou. */
  codigo: CodigoRastreamento | null;
  mensagem: string | null;
  medidas: { amostras: number; fracaoRosto: number; fracaoConfiavel: number; saltoMaxPx: number; fracaoPessoa: number };
};

/**
 * O rastreamento serve para um bloco no trecho `[inicio, fim]` (segundos do
 * rosto: do clipe, ou da edição no rosto da edição)? `usa` = `usa_rastreamento`
 * do bloco. Mesmo cálculo de `SeuEditor.avaliarRastreamento` (CONTRATO.md, 2.13).
 */
export function avaliarTrecho(
  rosto: (Pick<ArquivoRosto, 'amostras' | 'mascara'> & { origem?: { inicio_s: number; fim_s: number }[] }) | null,
  inicio: number,
  fim: number,
  usa: 'rosto' | 'mascara',
): AvaliacaoTrecho {
  const L = LIMIARES_RASTREAMENTO;
  let medidas = { amostras: 0, fracaoRosto: 0, fracaoConfiavel: 0, saltoMaxPx: 0, fracaoPessoa: 0 };
  const saida = (codigo: CodigoRastreamento | null, mensagem: string | null): AvaliacaoTrecho => ({ ok: !codigo, codigo, mensagem, medidas });
  if (!rosto || !rosto.amostras.length) return saida('rastreamento-ausente', 'Sem rosto da edição (#seueditor-rosto).');
  let a = rosto.amostras.filter((x) => x.t >= inicio - 1e-6 && x.t <= fim + 1e-6);
  if (!a.length) {
    const meio = (inicio + fim) / 2;
    let melhor = rosto.amostras[0]!;
    for (const x of rosto.amostras) if (Math.abs(x.t - meio) < Math.abs(melhor.t - meio)) melhor = x;
    a = [melhor];
  }
  const n = a.length;
  let comRosto = 0;
  let confiaveis = 0;
  let comPessoa = 0;
  let salto = 0;
  // Trecho da edição (rosto.origem) de cada instante: o salto num corte não conta.
  const origem = rosto.origem ?? [];
  const trecho = (t: number) => origem.findIndex((o) => t >= o.inicio_s - 1e-6 && t < o.fim_s - 1e-6);
  let anterior: (Ponto & { t: number; k: number }) | null = null;
  for (const x of a) {
    if (x.detectado) comRosto++;
    if (x.detectado && !x.interpolado && x.confianca != null && x.confianca >= L.confiancaMin) confiaveis++;
    if (x.pessoa?.caixa) comPessoa++;
    const o = x.detectado ? x.olhos?.centro : null;
    const c = o ? { x: o.x, y: o.y, t: x.t, k: trecho(x.t) } : null;
    // Salto como velocidade em px por 0,1 s (o rosto da edição pode vir com uma amostra por quadro).
    if (c && anterior && c.k === anterior.k && c.t - anterior.t > 1e-6) {
      const d = Math.hypot((c.x - anterior.x) * 1080, (c.y - anterior.y) * 1920);
      salto = Math.max(salto, (d * 0.1) / (c.t - anterior.t));
    }
    anterior = c;
  }
  const arred = (v: number) => Math.round(v * 1000) / 1000;
  medidas = { amostras: n, fracaoRosto: arred(comRosto / n), fracaoConfiavel: arred(confiaveis / n), saltoMaxPx: Math.round(salto * 10) / 10, fracaoPessoa: arred(comPessoa / n) };
  const pct = (v: number) => Math.round(v * 100);
  if (medidas.fracaoRosto < L.fracaoRosto) return saida('rosto-ausente', `Rosto em só ${pct(medidas.fracaoRosto)}% do trecho.`);
  if (medidas.fracaoConfiavel < L.fracaoConfiavel) return saida('confianca-baixa', `Rastreamento confiável em só ${pct(medidas.fracaoConfiavel)}% do trecho.`);
  if (medidas.saltoMaxPx > L.saltoMaxPx) return saida('rastreamento-instavel', `O rosto salta ${Math.round(medidas.saltoMaxPx)} px entre duas amostras.`);
  if (usa === 'mascara' && (!rosto.mascara || medidas.fracaoPessoa < L.fracaoPessoa)) {
    return saida('mascara-ausente', rosto.mascara ? `Máscara da pessoa em só ${pct(medidas.fracaoPessoa)}% do trecho.` : 'A edição não tem máscara da pessoa (rosto.mascara = null).');
  }
  return saida(null, null);
}

// ------------------------------------------------------------ leitura e validação

export type ProblemaRosto = { caminho: string; mensagem: string };

function ehNumero(x: unknown): x is number {
  return typeof x === 'number' && Number.isFinite(x);
}

function conferirPonto(p: unknown, caminho: string, problemas: ProblemaRosto[], folga = 0.5): void {
  const o = p as Ponto | null;
  if (!o || !ehNumero(o.x) || !ehNumero(o.y)) {
    problemas.push({ caminho, mensagem: 'esperado { x, y } numérico' });
    return;
  }
  if (o.x < -folga || o.x > 1 + folga || o.y < -folga || o.y > 1 + folga) {
    problemas.push({ caminho, mensagem: `fora do quadro (${o.x}, ${o.y})` });
  }
}

/** Folga para erro de ponto flutuante (o gerador arredonda os cantos a 4 casas). */
const FOLGA_QUADRO = 1e-6;

function conferirCaixa(c: unknown, caminho: string, problemas: ProblemaRosto[], exigirArea = false): void {
  const o = c as Caixa | null;
  if (!o || ![o.x, o.y, o.w, o.h].every(ehNumero)) {
    problemas.push({ caminho, mensagem: 'esperado { x, y, w, h } numérico' });
    return;
  }
  if (
    o.w < 0 || o.h < 0 || o.x < 0 || o.y < 0 || o.x > 1 || o.y > 1 ||
    o.x + o.w > 1 + FOLGA_QUADRO || o.y + o.h > 1 + FOLGA_QUADRO
  ) {
    problemas.push({ caminho, mensagem: `caixa fora do quadro 0–1 ou com tamanho negativo (${o.x}, ${o.y}, ${o.w}, ${o.h})` });
  } else if (exigirArea && (o.w <= 0 || o.h <= 0)) {
    problemas.push({ caminho, mensagem: 'zona sem área: deveria vir null (toda fora do quadro)' });
  }
}

/** Confere a estrutura de um `rosto.json` (contrato 2.5). Devolve os problemas (vazio = válido). */
export function validarRosto(dados: unknown): ProblemaRosto[] {
  const problemas: ProblemaRosto[] = [];
  const r = dados as Partial<ArquivoRosto> | null;
  if (!r || typeof r !== 'object') return [{ caminho: '', mensagem: 'não é um objeto JSON' }];
  if (r.versao !== VERSAO_ROSTO) problemas.push({ caminho: 'versao', mensagem: `esperado ${VERSAO_ROSTO}` });
  if (!r.quadro || !ehNumero(r.quadro.largura) || !ehNumero(r.quadro.altura)) {
    problemas.push({ caminho: 'quadro', mensagem: 'esperado { largura, altura }' });
  }
  if (!ehNumero(r.duracao_s) || r.duracao_s < 0) problemas.push({ caminho: 'duracao_s', mensagem: 'esperado número ≥ 0' });
  if (!ehNumero(r.amostragem_hz) || r.amostragem_hz <= 0) {
    problemas.push({ caminho: 'amostragem_hz', mensagem: 'esperado número > 0' });
  }
  if (!Array.isArray(r.amostras)) {
    problemas.push({ caminho: 'amostras', mensagem: 'esperada uma lista' });
    return problemas;
  }
  let tAnterior = -Infinity;
  r.amostras.forEach((a, i) => {
    const c = `amostras[${i}]`;
    if (!a || typeof a !== 'object') {
      problemas.push({ caminho: c, mensagem: 'esperado um objeto' });
      return;
    }
    if (!ehNumero(a.t)) problemas.push({ caminho: `${c}.t`, mensagem: 'esperado número' });
    else {
      if (a.t <= tAnterior) problemas.push({ caminho: `${c}.t`, mensagem: 'tempos fora de ordem crescente' });
      tAnterior = a.t;
    }
    if (typeof a.detectado !== 'boolean') problemas.push({ caminho: `${c}.detectado`, mensagem: 'esperado booleano' });
    if (typeof a.interpolado !== 'boolean') problemas.push({ caminho: `${c}.interpolado`, mensagem: 'esperado booleano' });
    if (a.pessoa !== null) conferirCaixa(a.pessoa?.caixa, `${c}.pessoa.caixa`, problemas);
    if (a.detectado) {
      if (a.confianca !== null && (!ehNumero(a.confianca) || a.confianca < 0 || a.confianca > 1)) {
        problemas.push({ caminho: `${c}.confianca`, mensagem: 'esperado número entre 0 e 1 ou null' });
      }
      conferirCaixa(a.caixa, `${c}.caixa`, problemas);
      conferirPonto(a.olhos?.esquerdo, `${c}.olhos.esquerdo`, problemas);
      conferirPonto(a.olhos?.direito, `${c}.olhos.direito`, problemas);
      conferirPonto(a.olhos?.centro, `${c}.olhos.centro`, problemas);
      if (a.olhos && a.olhos.esquerdo.x > a.olhos.direito.x) {
        problemas.push({ caminho: `${c}.olhos`, mensagem: 'o olho esquerdo (na imagem) deve ter o menor x' });
      }
      for (const k of ['nariz', 'boca', 'queixo', 'testa'] as const) {
        conferirPonto(a.pontos?.[k], `${c}.pontos.${k}`, problemas);
      }
      if (!a.rotacao || ![a.rotacao.yaw, a.rotacao.pitch, a.rotacao.roll].every(ehNumero)) {
        problemas.push({ caminho: `${c}.rotacao`, mensagem: 'esperado { yaw, pitch, roll } em graus' });
      }
      if (!a.zonas || typeof a.zonas !== 'object') {
        problemas.push({ caminho: `${c}.zonas`, mensagem: 'esperado { rosto, olhos, boca }' });
      } else {
        for (const z of ['rosto', 'olhos', 'boca'] as const) {
          // Zona toda fora do quadro vem null (contrato 2.5).
          if (a.zonas[z] !== null) conferirCaixa(a.zonas[z], `${c}.zonas.${z}`, problemas, true);
        }
      }
    } else {
      for (const k of ['confianca', 'caixa', 'olhos', 'pontos', 'rotacao', 'zonas'] as const) {
        if (a[k] !== null) problemas.push({ caminho: `${c}.${k}`, mensagem: 'sem rosto, deve ser null' });
      }
    }
  });
  return problemas;
}

/** Lê e valida um `rosto.json`. Lança `rosto-invalido` com os problemas. */
export function lerRosto(arquivo: string): ArquivoRosto {
  let dados: unknown;
  try {
    dados = JSON.parse(readFileSync(arquivo, 'utf8'));
  } catch (erro) {
    throw new ErroSeuEditor('rosto-invalido', `Não consegui ler ${arquivo}.`, {
      dica: 'Refaça o rastreamento com `seueditor rastrear --projeto <p> --refazer`.',
      detalhes: { arquivo, motivo: erro instanceof Error ? erro.message : String(erro) },
      cause: erro,
    });
  }
  const problemas = validarRosto(dados);
  if (problemas.length) {
    throw new ErroSeuEditor('rosto-invalido', `${arquivo} não segue o formato do rosto.json (${problemas.length} problema(s)).`, {
      dica: 'Refaça o rastreamento com `seueditor rastrear --projeto <p> --refazer`.',
      detalhes: { arquivo, problemas: problemas.slice(0, 20) },
    });
  }
  return dados as ArquivoRosto;
}
