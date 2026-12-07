// Efeitos com máscara e rastreamento (V07): o que o compositor prepara para os
// blocos que usam o recorte da pessoa.
//
//   fundo-trocado    a pessoa recortada (ou em silhueta) sobre um fundo novo
//   contorno-pessoa  traço (tracejado ou de luz) seguindo a borda da pessoa
//   texto-contorno   a frase correndo por um caminho tirado da borda da pessoa
//   clones-pessoa    cópias da pessoa recortada, deslocadas no espaço e no tempo
//   hud-rastreamento mira, confiança e coordenadas do rosto (só o rosto.json)
//
// Duas coisas moram aqui:
//
// 1. **Qualidade do recorte no trecho** (`avaliarRecorte`): decide, antes de
//    gerar o recorte, se o efeito pode usar a máscara. Cai na versão sem
//    recorte (ou desliga) quando a fonte é ampliada demais (o WhatsApp), quando
//    a conferência da gravação (V14) acusou `fundo-confunde-mascara` no clipe,
//    quando a pessoa some no trecho ou quando a máscara do próprio trecho passa
//    dos limiares do V14 (ilhas, excesso ao lado da cabeça, tremor, borda incerta).
// 2. **Contorno da pessoa** (`contornoAberto`, `contornosDoTrecho`): a borda
//    externa da máscara, por quadro, como uma curva aberta que sobe pelo lado
//    esquerdo, passa por cima da cabeça e desce pelo direito (sem a borda do
//    quadro), suavizada ao longo da curva e no tempo e afastada para fora.
//
// Tudo é puro, menos `lerMascaraDoTrecho` (ffmpeg do motor).

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { LIMIARES_GRAVACAO, mascaraConfunde, resumirMascara, type ResumoMascara } from './conferencia-gravacao.ts';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario } from './motor.ts';
import type { ArquivoRosto, Ponto } from './rastreamento.ts';

/** Blocos que precisam do recorte da pessoa (máscara) para o efeito completo. */
export const BLOCOS_RECORTE = ['fundo-trocado', 'contorno-pessoa', 'texto-contorno', 'clones-pessoa'] as const;
/** Blocos que recebem o contorno da pessoa por quadro (`#seueditor-efeitos`). */
export const BLOCOS_CONTORNO = ['contorno-pessoa', 'texto-contorno'] as const;
/** Blocos que ficam no fundo (abaixo dos cards e textos): z-index das cenas de tela cheia. */
export const BLOCOS_FUNDO = ['fundo-trocado', 'clones-pessoa'] as const;
/** Todos os blocos do V07. */
export const BLOCOS_V07 = [...BLOCOS_RECORTE, 'hud-rastreamento'] as const;

export const ehBlocoRecorte = (b: string | null | undefined): boolean => !!b && (BLOCOS_RECORTE as readonly string[]).includes(b);
export const ehBlocoContorno = (b: string | null | undefined): boolean => !!b && (BLOCOS_CONTORNO as readonly string[]).includes(b);
export const ehBlocoFundo = (b: string | null | undefined): boolean => !!b && (BLOCOS_FUNDO as readonly string[]).includes(b);

const L = 1080;
const A = 1920;

export const LIMIARES_RECORTE = {
  /**
   * Ampliação máxima da fonte (1080 ÷ menor lado do vídeo original). O WhatsApp (576×1024)
   * fica em 1,875: a borda do recorte sai borrada e as mãos meio transparentes (folhas do
   * V07). 720p (1,5) ainda passa.
   */
  ampliacaoMax: 1.5,
  /** Fração mínima dos quadros do trecho com pessoa na máscara. */
  fracaoComPessoaMin: 0.9,
  /** Área mínima da pessoa (fração do quadro) para o quadro contar como "com pessoa". */
  areaPessoaMin: 0.03,
  /** Resolução em que a máscara do trecho é lida (1/4 do quadro; o contorno sai em px de 1080×1920). */
  largura: 270,
  altura: 480,
  /** Pontos de cada contorno (reamostrado por comprimento). */
  pontos: 200,
  /** Meia janela da média ao longo da curva, em pontos da borda a 270×480 (~6 × 4 px = 24 px de cada lado). */
  janelaCurva: 6,
  /** Sigma da suavização no tempo, em quadros (0,1 s). */
  sigmaTempoQ: 3,
} as const;

/** Afastamento (px, para fora da pessoa) da curva de cada bloco. */
export const AFASTAMENTO_PX: Readonly<Record<string, number>> = { 'contorno-pessoa': 16, 'texto-contorno': 30 };

// ------------------------------------------------------------ qualidade do recorte

export type CodigoRecorte = 'mascara-ausente' | 'fonte-baixa-resolucao' | 'gravacao-confunde-mascara' | 'pessoa-ausente' | 'mascara-ruim-no-trecho';

export type AvaliacaoRecorte = {
  ok: boolean;
  codigo: CodigoRecorte | null;
  mensagem: string;
  medidas: { ampliacao: number | null; fracaoComPessoa: number | null; mascara: ResumoMascara | null; gravacao: string[] };
};

/**
 * O recorte da pessoa serve para um efeito neste trecho? O primeiro critério que falhar,
 * nesta ordem: sem máscara, fonte ampliada demais, conferência da gravação com
 * `fundo-confunde-mascara`, pessoa ausente em parte do trecho, máscara ruim no próprio trecho.
 */
export function avaliarRecorte(e: {
  /** 1080 ÷ menor lado do vídeo original (null se desconhecido). */
  ampliacao: number | null;
  /** Problemas da conferência da gravação (V14) dos clipes do trecho. */
  problemasGravacao: readonly string[];
  /** Resumo da máscara do trecho (90×160 a 15 fps, como no V14); null sem máscara. */
  resumo: ResumoMascara | null;
  /** Fração dos quadros do trecho com pessoa (área ≥ `areaPessoaMin`). */
  fracaoComPessoa: number | null;
}): AvaliacaoRecorte {
  const medidas = { ampliacao: e.ampliacao, fracaoComPessoa: e.fracaoComPessoa, mascara: e.resumo, gravacao: [...e.problemasGravacao] };
  const falha = (codigo: CodigoRecorte, mensagem: string): AvaliacaoRecorte => ({ ok: false, codigo, mensagem, medidas });
  if (!e.resumo) return falha('mascara-ausente', 'Não há máscara da pessoa neste trecho (rode `seueditor rastrear`).');
  if (e.ampliacao !== null && e.ampliacao > LIMIARES_RECORTE.ampliacaoMax) {
    return falha('fonte-baixa-resolucao', `O vídeo original é pequeno (ampliado ${e.ampliacao.toFixed(2)}×): a borda do recorte sai borrada no cabelo e nas mãos.`);
  }
  if (e.problemasGravacao.includes('fundo-confunde-mascara')) {
    return falha('gravacao-confunde-mascara', 'A conferência da gravação acusou que o fundo confunde a máscara neste clipe.');
  }
  if (e.fracaoComPessoa !== null && e.fracaoComPessoa < LIMIARES_RECORTE.fracaoComPessoaMin) {
    return falha('pessoa-ausente', `A pessoa aparece na máscara em só ${Math.round(e.fracaoComPessoa * 100)}% dos quadros do trecho.`);
  }
  if (mascaraConfunde(e.resumo)) {
    return falha('mascara-ruim-no-trecho', 'A máscara do trecho tem pedaços soltos, excesso ao lado da cabeça, tremor ou borda incerta acima dos limites da conferência da gravação.');
  }
  return { ok: true, codigo: null, mensagem: 'Recorte bom no trecho.', medidas };
}

/** Ampliação da fonte de um clipe: 1080 ÷ menor lado do original (null sem probe). */
export function ampliacaoDaFonte(probe: { video?: { largura?: number; altura?: number } | null } | null | undefined): number | null {
  const v = probe?.video;
  if (!v?.largura || !v?.altura) return null;
  return Math.round((L / Math.min(v.largura, v.altura)) * 1000) / 1000;
}

/**
 * Resume os quadros do trecho (a `largura × altura` e 30 fps) como a conferência da gravação:
 * reduz por ponto a 90×160 e a 15 fps e chama `resumirMascara`. Devolve também a fração dos
 * quadros com pessoa.
 */
export function resumirTrecho(quadros: readonly Uint8Array[], largura: number, altura: number, rosto: Pick<ArquivoRosto, 'amostras'> | null): { resumo: ResumoMascara; fracaoComPessoa: number } {
  const G = LIMIARES_GRAVACAO;
  const w = G.mascaraLargura;
  const h = G.mascaraAltura;
  const passo = Math.max(1, Math.round(30 / G.mascaraFps));
  const sel = quadros.filter((_, i) => i % passo === 0);
  const bytes = new Uint8Array(sel.length * w * h);
  sel.forEach((q, k) => {
    for (let y = 0; y < h; y++) {
      const sy = Math.min(altura - 1, Math.floor(((y + 0.5) * altura) / h));
      for (let x = 0; x < w; x++) {
        const sx = Math.min(largura - 1, Math.floor(((x + 0.5) * largura) / w));
        bytes[k * w * h + y * w + x] = q[sy * largura + sx]!;
      }
    }
  });
  let com = 0;
  for (const q of quadros) {
    let n = 0;
    for (let i = 0; i < q.length; i++) if (q[i]! >= G.mascaraCorte) n++;
    if (n / q.length >= LIMIARES_RECORTE.areaPessoaMin) com++;
  }
  return { resumo: resumirMascara(bytes, w, h, rosto), fracaoComPessoa: quadros.length ? Math.round((com / quadros.length) * 1000) / 1000 : 0 };
}

// ------------------------------------------------------------ contorno

/** Só o maior componente conexo (vizinhança 4) da máscara binária. */
export function maiorComponente(bin: Uint8Array, w: number, h: number): Uint8Array {
  const rot = new Int32Array(w * h);
  let melhor = 0;
  let melhorN = 0;
  let id = 0;
  const pilha: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (!bin[i] || rot[i]) continue;
    id++;
    let n = 0;
    rot[i] = id;
    pilha.push(i);
    while (pilha.length) {
      const p = pilha.pop()!;
      n++;
      const x = p % w;
      const y = (p - x) / w;
      if (x > 0 && bin[p - 1] && !rot[p - 1]) (rot[p - 1] = id), pilha.push(p - 1);
      if (x < w - 1 && bin[p + 1] && !rot[p + 1]) (rot[p + 1] = id), pilha.push(p + 1);
      if (y > 0 && bin[p - w] && !rot[p - w]) (rot[p - w] = id), pilha.push(p - w);
      if (y < h - 1 && bin[p + w] && !rot[p + w]) (rot[p + w] = id), pilha.push(p + w);
    }
    if (n > melhorN) (melhorN = n), (melhor = id);
  }
  const out = new Uint8Array(w * h);
  if (melhor) for (let i = 0; i < w * h; i++) if (rot[i] === melhor) out[i] = 1;
  return out;
}

// Vizinhos em sentido horário na tela (y para baixo), a partir do leste.
const DX = [1, 1, 0, -1, -1, -1, 0, 1];
const DY = [0, 1, 1, 1, 0, -1, -1, -1];

/**
 * Borda externa (Moore) do componente, em sentido horário na tela, começando no pixel mais
 * alto (e mais à esquerda): vai pelo topo para a direita, desce o lado direito, volta pela
 * base e sobe o lado esquerdo.
 */
export function bordaExterna(bin: Uint8Array, w: number, h: number): Ponto[] {
  let s = -1;
  for (let i = 0; i < w * h; i++) if (bin[i]) { s = i; break; }
  if (s < 0) return [];
  const fg = (x: number, y: number) => x >= 0 && y >= 0 && x < w && y < h && bin[y * w + x] === 1;
  const sx = s % w;
  const sy = (s - sx) / w;
  let px = sx;
  let py = sy;
  let d = 4; // o anterior (fundo) está a oeste
  const out: Ponto[] = [{ x: px, y: py }];
  const max = 4 * w * h;
  for (let passos = 0; passos < max; passos++) {
    let achou = false;
    for (let k = 1; k <= 8; k++) {
      const dd = (d + k) % 8;
      const nx = px + DX[dd]!;
      const ny = py + DY[dd]!;
      if (fg(nx, ny)) {
        // O novo "anterior" é o vizinho examinado antes deste, visto do novo pixel.
        const prev = (d + k - 1) % 8;
        const bx = px + DX[prev]!;
        const by = py + DY[prev]!;
        px = nx;
        py = ny;
        d = direcao(bx - px, by - py);
        achou = true;
        break;
      }
    }
    if (!achou) break; // pixel isolado
    if (px === sx && py === sy) break;
    out.push({ x: px, y: py });
  }
  return out;
}

function direcao(dx: number, dy: number): number {
  for (let i = 0; i < 8; i++) if (DX[i] === dx && DY[i] === dy) return i;
  return 4;
}

/** Média móvel ao longo de uma curva aberta (janela ±k, encolhendo nas pontas). */
export function suavizarAoLongo(p: readonly Ponto[], k: number): Ponto[] {
  if (k <= 0 || p.length < 3) return p.map((x) => ({ ...x }));
  return p.map((_, i) => {
    const r = Math.min(k, i, p.length - 1 - i);
    let sx = 0;
    let sy = 0;
    for (let j = i - r; j <= i + r; j++) (sx += p[j]!.x), (sy += p[j]!.y);
    return { x: sx / (2 * r + 1), y: sy / (2 * r + 1) };
  });
}

/** Reamostra uma curva aberta em `n` pontos igualmente espaçados pelo comprimento. */
export function reamostrar(p: readonly Ponto[], n: number): Ponto[] {
  if (p.length === 0) return [];
  if (p.length === 1) return Array.from({ length: n }, () => ({ ...p[0]! }));
  const acum = [0];
  for (let i = 1; i < p.length; i++) acum.push(acum[i - 1]! + Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y));
  const total = acum.at(-1)!;
  const out: Ponto[] = [];
  let j = 0;
  for (let k = 0; k < n; k++) {
    const alvo = (total * k) / (n - 1);
    while (j < p.length - 2 && acum[j + 1]! < alvo) j++;
    const seg = acum[j + 1]! - acum[j]!;
    const f = seg > 0 ? Math.min(1, Math.max(0, (alvo - acum[j]!) / seg)) : 0;
    out.push({ x: p[j]!.x + (p[j + 1]!.x - p[j]!.x) * f, y: p[j]!.y + (p[j + 1]!.y - p[j]!.y) * f });
  }
  return out;
}

/**
 * Contorno aberto da pessoa num quadro da máscara (`w × h`, 0–255): a borda externa do maior
 * componente, sem os pedaços que correm na borda do quadro nem abaixo de `yLimite` (fração da
 * altura; a faixa da legenda e da interface), no trecho contínuo mais longo, orientado do
 * lado esquerdo para o direito, por cima da cabeça. Em coordenadas de 1080×1920. null sem pessoa.
 */
export function contornoAberto(quadro: Uint8Array, w: number, h: number, opcoes: { corte?: number; yLimite?: number } = {}): Ponto[] | null {
  const corte = opcoes.corte ?? LIMIARES_GRAVACAO.mascaraCorte;
  const bin = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) bin[i] = quadro[i]! >= corte ? 1 : 0;
  const comp = maiorComponente(bin, w, h);
  const borda = bordaExterna(comp, w, h);
  if (borda.length < 8) return null;
  const yLim = (opcoes.yLimite ?? 1) * h;
  const fora = (p: Ponto) => p.x <= 0 || p.y <= 0 || p.x >= w - 1 || p.y >= h - 1 || p.y > yLim;
  // Trecho contínuo mais longo dentro do quadro (a borda é circular).
  const n = borda.length;
  const dentro = borda.map((p) => !fora(p));
  if (dentro.every(Boolean)) {
    // Pessoa inteira dentro do quadro (raro): abre a curva no ponto mais baixo.
    let k = 0;
    for (let i = 1; i < n; i++) if (borda[i]!.y > borda[k]!.y) k = i;
    const run = [...borda.slice(k), ...borda.slice(0, k)];
    return escalar(run, w, h);
  }
  const inicio = dentro.findIndex((v, i) => v && !dentro[(i - 1 + n) % n]);
  if (inicio < 0) return null;
  let melhor: Ponto[] = [];
  for (let s = 0; s < n; s++) {
    const i0 = (inicio + s) % n;
    if (!dentro[i0] || dentro[(i0 - 1 + n) % n]) continue;
    const run: Ponto[] = [];
    for (let j = i0; dentro[j % n] && run.length < n; j++) run.push(borda[j % n]!);
    if (run.length > melhor.length) melhor = run;
  }
  if (melhor.length < 8) return null;
  // Do lado esquerdo para o direito (o traçado horário já vem assim; confere pelas pontas).
  if (melhor[0]!.x > melhor.at(-1)!.x) melhor.reverse();
  return escalar(melhor, w, h);
}

const escalar = (p: readonly Ponto[], w: number, h: number): Ponto[] => p.map((q) => ({ x: ((q.x + 0.5) * L) / w, y: ((q.y + 0.5) * A) / h }));

/** Desloca a curva `d` px ao longo da normal (para fora da pessoa, pela orientação esquerda → cabeça → direita). */
export function deslocar(p: readonly Ponto[], d: number): Ponto[] {
  return p.map((q, i) => {
    const a = p[Math.max(0, i - 1)]!;
    const b = p[Math.min(p.length - 1, i + 1)]!;
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const n = Math.hypot(dx, dy) || 1;
    // Normal (dy, −dx): subindo pelo lado esquerdo aponta para a esquerda (fora da pessoa).
    return { x: q.x + (dy / n) * d, y: q.y + (-dx / n) * d };
  });
}

export type ContornoTrecho = {
  /** Pontos por quadro. */
  pontos: number;
  /** Afastamento usado (px). */
  afastamento: number;
  /** Um contorno por quadro do trecho: [x0, y0, x1, y1, ...] em px inteiros de 1080×1920. */
  quadros: number[][];
  /** Quadros em que a máscara não tinha pessoa (preenchidos com o vizinho mais próximo). */
  vazios: number;
};

/**
 * Contornos do trecho, prontos para o bloco: por quadro, `contornoAberto` suavizado ao longo
 * da curva e reamostrado; depois suavizado no tempo (gaussiana centrada, σ = `sigmaTempoQ`
 * quadros, sem atraso: o bloco conhece o trecho inteiro) e afastado `afastamento` px para fora.
 */
export function contornosDoTrecho(quadros: readonly Uint8Array[], w: number, h: number, opcoes: { afastamento: number; yLimite?: number; pontos?: number; sigmaQ?: number; janela?: number }): ContornoTrecho | null {
  const n = opcoes.pontos ?? LIMIARES_RECORTE.pontos;
  const janela = opcoes.janela ?? LIMIARES_RECORTE.janelaCurva;
  const brutos = quadros.map((q) => {
    const c = contornoAberto(q, w, h, { yLimite: opcoes.yLimite });
    return c ? reamostrar(suavizarAoLongo(c, janela), n) : null;
  });
  const validos = brutos.map((c, i) => (c ? i : -1)).filter((i) => i >= 0);
  if (!validos.length) return null;
  const cheios = brutos.map((c, i) => {
    if (c) return c;
    let k = validos[0]!;
    for (const v of validos) if (Math.abs(v - i) < Math.abs(k - i)) k = v;
    return brutos[k]!;
  });
  const sigma = opcoes.sigmaQ ?? LIMIARES_RECORTE.sigmaTempoQ;
  const raio = Math.ceil(3 * sigma);
  const pesos = Array.from({ length: 2 * raio + 1 }, (_, j) => Math.exp(-((j - raio) ** 2) / (2 * sigma * sigma)));
  const out: number[][] = [];
  for (let f = 0; f < cheios.length; f++) {
    const media: Ponto[] = [];
    for (let k = 0; k < n; k++) {
      let sx = 0;
      let sy = 0;
      let sw = 0;
      for (let j = -raio; j <= raio; j++) {
        const g = f + j;
        if (g < 0 || g >= cheios.length) continue;
        const wgt = pesos[j + raio]!;
        sx += cheios[g]![k]!.x * wgt;
        sy += cheios[g]![k]!.y * wgt;
        sw += wgt;
      }
      media.push({ x: sx / sw, y: sy / sw });
    }
    const final = suavizarAoLongo(deslocar(media, opcoes.afastamento), 2);
    out.push(final.flatMap((p) => [Math.round(p.x), Math.round(p.y)]));
  }
  return { pontos: n, afastamento: opcoes.afastamento, quadros: out, vazios: brutos.length - validos.length };
}

/**
 * Tremor do contorno: deslocamento mediano (px) de cada ponto entre quadros seguidos, menos o
 * movimento médio da curva (o corpo andando não conta). Para os testes e as folhas.
 */
export function tremorContorno(c: Pick<ContornoTrecho, 'quadros' | 'pontos'>): number {
  const v: number[] = [];
  for (let f = 1; f < c.quadros.length; f++) {
    const a = c.quadros[f - 1]!;
    const b = c.quadros[f]!;
    let mx = 0;
    let my = 0;
    for (let k = 0; k < c.pontos; k++) (mx += b[2 * k]! - a[2 * k]!), (my += b[2 * k + 1]! - a[2 * k + 1]!);
    mx /= c.pontos;
    my /= c.pontos;
    for (let k = 0; k < c.pontos; k++) v.push(Math.hypot(b[2 * k]! - a[2 * k]! - mx, b[2 * k + 1]! - a[2 * k + 1]! - my));
  }
  if (!v.length) return 0;
  v.sort((x, y) => x - y);
  return v[v.length >> 1]!;
}

// ------------------------------------------------------------ texto no contorno (V07, rodada 2)

/**
 * Modelo das letras do `texto-contorno` (caixa alta, `letter-spacing: 0.06em`, `dy = -14`):
 * cada letra é um retângulo apoiado no caminho, `dy` px para fora dele. Conservador: avanço e
 * altura acima do medido nas fontes dos 4 estilos (Inter/Archivo/Space Grotesk/Instrument Sans em
 * caixa alta ficam em 0,62–0,74 em de avanço e 0,70–0,73 em de altura de maiúscula), mais o
 * contorno de 6 px do texto.
 */
export type MetricasLetra = { avanco: number; largura: number; altura: number; dy: number };
export function metricasLetra(tamanhoFontePx: number): MetricasLetra {
  const avanco = tamanhoFontePx * 0.8;
  return { avanco, largura: avanco * 0.92, altura: tamanhoFontePx * 0.76 + 6, dy: 14 };
}

/** Uma caixa de letra orientada: centro, eixo ao longo (u) e meias medidas. */
export type CaixaLetra = { cx: number; cy: number; ux: number; uy: number; meiaL: number; meiaA: number };

/** Ponto e tangente no comprimento `s` de uma curva (pontos e comprimento acumulado). */
function noComprimento(p: readonly Ponto[], acum: readonly number[], s: number): { x: number; y: number; tx: number; ty: number } {
  let j = 0;
  while (j < p.length - 2 && acum[j + 1]! < s) j++;
  const a = p[j]!;
  const b = p[j + 1]!;
  const seg = acum[j + 1]! - acum[j]! || 1;
  const f = Math.min(1, Math.max(0, (s - acum[j]!) / seg));
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, tx: (b.x - a.x) / seg, ty: (b.y - a.y) / seg };
}

const acumulado = (p: readonly Ponto[]): number[] => {
  const acum = [0];
  for (let i = 1; i < p.length; i++) acum.push(acum[i - 1]! + Math.hypot(p[i]!.x - p[i - 1]!.x, p[i]!.y - p[i - 1]!.y));
  return acum;
};

/**
 * Caixas das letras com centros nos comprimentos `centros` (px ao longo do caminho), como o
 * `textPath` do SVG as põe: cada letra gira com a tangente no seu centro e sobe `dy` para fora
 * (a normal (ty, −tx) aponta para fora da pessoa, como em `deslocar`).
 */
export function caixasDasLetras(caminho: readonly Ponto[], centros: readonly number[], m: MetricasLetra): CaixaLetra[] {
  const acum = acumulado(caminho);
  return centros.map((s) => {
    const q = noComprimento(caminho, acum, s);
    const n = Math.hypot(q.tx, q.ty) || 1;
    const ux = q.tx / n;
    const uy = q.ty / n;
    const sobe = m.dy + m.altura / 2;
    return { cx: q.x + uy * sobe, cy: q.y - ux * sobe, ux, uy, meiaL: m.largura / 2, meiaA: m.altura / 2 };
  });
}

/**
 * Separação de duas caixas orientadas (eixos separadores): > 0 é a folga (px) no melhor eixo;
 * ≤ 0 é sobreposição.
 */
export function separacaoCaixas(a: CaixaLetra, b: CaixaLetra): number {
  const eixos = [
    [a.ux, a.uy],
    [-a.uy, a.ux],
    [b.ux, b.uy],
    [-b.uy, b.ux],
  ] as const;
  let melhor = -Infinity;
  const dx = b.cx - a.cx;
  const dy = b.cy - a.cy;
  for (const [ex, ey] of eixos) {
    const ra = a.meiaL * Math.abs(a.ux * ex + a.uy * ey) + a.meiaA * Math.abs(-a.uy * ex + a.ux * ey);
    const rb = b.meiaL * Math.abs(b.ux * ex + b.uy * ey) + b.meiaA * Math.abs(-b.uy * ex + b.ux * ey);
    melhor = Math.max(melhor, Math.abs(dx * ex + dy * ey) - ra - rb);
  }
  return melhor;
}

/** Menor separação entre quaisquer duas letras (todas contra todas). Infinity com menos de 2. */
export function menorSeparacao(caixas: readonly CaixaLetra[]): number {
  let menor = Infinity;
  for (let i = 0; i < caixas.length; i++) for (let j = i + 1; j < caixas.length; j++) menor = Math.min(menor, separacaoCaixas(caixas[i]!, caixas[j]!));
  return menor;
}

/** Meia janela (pontos do contorno) da suavização extra do caminho do texto. */
export const SUAVIZACAO_TEXTO = 10;

/** Folga mínima (px) entre letras para um trecho do caminho valer para o texto. */
export const FOLGA_LETRAS_PX = 2;

/**
 * Pedaço do caminho (frações [a, b] do comprimento) em que as letras cabem sem se tocar, em
 * volta do ponto mais alto: põe letras em todo o caminho (3 fases), marca as que encostam numa
 * outra (curva fechada para fora, perto do pescoço e dos ombros) e fica com o maior trecho livre
 * que contém o topo da cabeça.
 */
export function trechoLivreParaTexto(bruto: readonly Ponto[], m: MetricasLetra, folga = FOLGA_LETRAS_PX): [number, number] {
  // Mesma suavização do caminho que vai para o bloco (aparaParaTexto), para medir o que ele desenha.
  const caminho = suavizarAoLongo(bruto, 4);
  const acum = acumulado(caminho);
  const L = acum.at(-1)!;
  if (L <= 0) return [0, 0];
  let topo = 0;
  for (let i = 1; i < caminho.length; i++) if (caminho[i]!.y < caminho[topo]!.y) topo = i;
  const sTopo = acum[topo]!;
  let a = 0;
  let b = L;
  for (const fase of [0, 1 / 3, 2 / 3]) {
    const centros: number[] = [];
    for (let s = m.avanco * (0.5 + fase); s <= L - m.avanco / 2; s += m.avanco) centros.push(s);
    const cx = caixasDasLetras(caminho, centros, m);
    for (let i = 0; i < cx.length; i++) {
      let ruim = false;
      for (let j = 0; j < cx.length && !ruim; j++) if (j !== i && separacaoCaixas(cx[i]!, cx[j]!) < folga) ruim = true;
      if (!ruim) continue;
      const s = centros[i]!;
      // A letra ruim fecha o trecho do lado dela (com meia letra de margem).
      if (s <= sTopo) a = Math.max(a, s + m.avanco / 2);
      else b = Math.min(b, s - m.avanco / 2);
    }
  }
  if (b <= a) return [sTopo / L, sTopo / L];
  return [a / L, b / L];
}

/**
 * Caminho do `texto-contorno` no trecho: corta em todos os quadros as mesmas frações do
 * comprimento (a mais conservadora do trecho, para o texto não escorregar) e reamostra.
 * Devolve também o menor comprimento útil (px) entre os quadros.
 */
export function aparaParaTexto(c: ContornoTrecho, m: MetricasLetra): ContornoTrecho & { fracoes: [number, number]; menorComprimento: number } {
  // O texto pede uma curva mais lisa que o traço: mechas do cabelo e quinas pequenas viram
  // dobras onde as letras se encostam. Média de ±SUAVIZACAO_TEXTO pontos (~±75 px) antes de medir.
  const quadros = c.quadros.map((q) => {
    const p: Ponto[] = [];
    for (let k = 0; k + 1 < q.length; k += 2) p.push({ x: q[k]!, y: q[k + 1]! });
    return suavizarAoLongo(p, SUAVIZACAO_TEXTO);
  });
  let a = 0;
  let b = 1;
  for (const p of quadros) {
    const [fa, fb] = trechoLivreParaTexto(p, m);
    a = Math.max(a, fa);
    b = Math.min(b, fb);
  }
  if (b <= a) b = a;
  let menor = Infinity;
  const out = quadros.map((p) => {
    const acum = acumulado(p);
    const L = acum.at(-1)!;
    const s0 = a * L;
    const s1 = b * L;
    const pedaco: Ponto[] = [];
    const passos = Math.max(2, c.pontos);
    for (let k = 0; k < passos; k++) {
      const q = noComprimento(p, acum, s0 + ((s1 - s0) * k) / (passos - 1));
      pedaco.push({ x: q.x, y: q.y });
    }
    menor = Math.min(menor, s1 - s0);
    // Mais suave e com 0,1 px: o textPath gira cada letra pela tangente do segmento sob ela, e
    // pontos inteiros a ~4 px um do outro fariam as letras balançarem (e encostarem) no topo.
    return suavizarAoLongo(pedaco, 4).flatMap((q) => [Math.round(q.x * 10) / 10, Math.round(q.y * 10) / 10]);
  });
  return { ...c, quadros: out, fracoes: [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000], menorComprimento: Math.round(menor) };
}

/**
 * Como o bloco põe a frase: repetições inteiras (`texto` + separador entre elas) que cabem no
 * menor comprimento útil do trecho, centradas no caminho (`text-anchor: middle` em 50%). Devolve
 * os centros das letras (px ao longo do caminho de comprimento `L`) no modelo `m`, e quantas
 * repetições couberam. Com uma repetição maior que o caminho, a fonte encolhe (`escala` < 1).
 */
export function letrasCentradas(texto: string, separador: string, menorComprimento: number, L: number, m: MetricasLetra): { reps: number; escala: number; centros: number[] } {
  const n = texto.length;
  const ns = separador.length;
  const total = (r: number) => (r * n + (r - 1) * ns) * m.avanco;
  let reps = 1;
  while (total(reps + 1) <= menorComprimento) reps++;
  const escala = total(1) > menorComprimento ? menorComprimento / total(1) : 1;
  const av = m.avanco * escala;
  const chars = reps * n + (reps - 1) * ns;
  const inicio = L / 2 - (chars * av) / 2;
  const centros: number[] = [];
  for (let r = 0; r < reps; r++) {
    const base = r * (n + ns);
    for (let i = 0; i < n; i++) if (texto[i] !== ' ') centros.push(inicio + (base + i + 0.5) * av);
    if (r < reps - 1) for (let i = 0; i < ns; i++) if (separador[i] !== ' ') centros.push(inicio + (base + n + i + 0.5) * av);
  }
  return { reps, escala, centros };
}

// ------------------------------------------------------------ leitura (motor)

/** Um trecho de um clipe: `quadros` quadros da máscara a partir de `midia` (s). */
export type SegmentoMascara = { mascara: string; midia: number; quadros: number };

/** Lê os quadros da máscara dos segmentos (em sequência), a `largura × altura`, 30 fps. */
export async function lerMascaraDoTrecho(segs: readonly SegmentoMascara[], largura: number = LIMIARES_RECORTE.largura, altura: number = LIMIARES_RECORTE.altura): Promise<Uint8Array[]> {
  const out: Uint8Array[] = [];
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-efeitos-'));
  try {
    for (const [i, s] of segs.entries()) {
      const saida = join(tmp, `m${i}.raw`);
      const r = await executarBinario(
        'ffmpeg',
        ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-ss', s.midia.toFixed(4), '-t', ((s.quadros + 2) / 30).toFixed(4), '-i', s.mascara, '-an',
          '-vf', `trim=end_frame=${s.quadros},scale=in_range=full:out_range=full,scale=${largura}:${altura}:flags=area,format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray', saida],
        { timeoutMs: 120_000 },
      );
      if (r.codigo !== 0 || !existsSync(saida)) throw new ErroSeuEditor('ffmpeg-falhou', `Não consegui ler a máscara ${s.mascara}.`, { detalhes: { stderr: r.stderr.slice(-1000) } });
      const b = new Uint8Array(readFileSync(saida));
      const tam = largura * altura;
      for (let k = 0; k + tam <= b.length && k / tam < s.quadros; k += tam) out.push(b.slice(k, k + tam));
    }
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
  return out;
}
