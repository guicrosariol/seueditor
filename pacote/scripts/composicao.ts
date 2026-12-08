// Montador da composição (T16): timeline + plano editorial → projeto do
// HyperFrames em `projetos/<p>/composicao/`.
//
//   composicao/
//   ├── index.html                 raiz 1080×1920, 30 fps
//   ├── assets/
//   │   ├── base.mp4               vídeo editado (os trechos da timeline), sem áudio
//   │   ├── audio-timeline.wav     áudio editado (fade de 10 ms nas junções), ou
//   │   ├── audio-final.wav        a mixagem do T17, quando existir
//   │   ├── pessoa/<hash>.webm     recorte da pessoa (VP9 com alfa) de cada bloco de máscara
//   │   ├── extras/<id>.<ext>      prints e B-rolls
//   │   ├── estilo.css, fontes/, gsap.min.js, seueditor-bloco.js
//   └── blocos/<id>/bloco.html     uma pasta por instância (nível 2: cópia editável)
//
// Recomposição incremental: os arquivos caros (base.mp4, áudio, recortes)
// só são refeitos quando a chave (hash das entradas: trechos da timeline,
// arquivos de origem e parâmetros de codificação) muda. Mudar só o visual
// (parâmetros, blocos, extras, legenda) reescreve HTML e não toca em cortes,
// rastreamento nem vídeo. O manifesto fica em `trabalho/composicao/manifesto.json`.

import { createHash } from 'node:crypto';
import { existsSync, linkSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, unlinkSync, copyFileSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { extname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Mensagem } from './cli.ts';
import type { ValorAprendizado } from './aprendizado.ts';
import { lerCatalogoMotion } from './catalogo.ts';
import { ARQUIVO_TIMELINE, type Timeline } from './cortes.ts';
import { analisarDensidade, camerasForaDaTelaCheia, eventosDensidade, metaDensidade, type ResumoDensidade } from './densidade.ts';
import {
  ARQUIVO_DECUPAGEM,
  ARQUIVO_PLANO,
  erroDecupagemInvalida,
  gerarPlanoMd,
  lerJsonDecupagem,
  validarDecupagem,
  type EventoResolvido,
  type ExtraResolvido,
  type PlanoResolvido,
} from './decupagem.ts';
import { ErroSeuEditor } from './erros.ts';
import { CONTORNO_TITULO_PX, tipoLegenda, variaveisCss, type Estilo, type TipoLegenda } from './estilo.ts';
import { LIMIARES_ACABAMENTO } from './qa-acabamento.ts';
import {
  configDoEstilo,
  FOLGA_CONTRASTE,
  palavrasDaTimeline,
  planejarLegenda,
  quebrasDaTimeline,
  rostoDaEdicaoEm,
  type BlocoAtivo,
  type BlocoTexto,
  type ContrasteLegenda,
  type FundoLegenda,
  type PlanoLegenda,
  type TrechoAncora,
} from './legenda.ts';
import {
  ADIANTO_S,
  FPS,
  escAttr,
  escHtml,
  escreverSeMudou,
  estiloParaComposicao,
  gerarRecortePessoa,
  gravarAssetsEstilo,
  htmlComInstancia,
  jsonScript,
  padroesDaCena,
  valoresDaInstancia,
  type EstiloComposicao,
  type SegmentoRecorte,
} from './montagem.ts';
import { executarBinario, executarHyperframes } from './motor.ts';
import { pastaSeuEditor } from './pastas.ts';
import { cinzaDeHex, corHex, LIMIARES_QA, linear, luminanciaComVeu, luminanciaHex, percentilCinza, razaoContraste } from './qa.ts';
import { amostrarCinza, fotografarComposicao, quadrosCinza } from './qa-medicao.ts';
import { caminhoNormalizado, lerProjeto, type Clipe, type Projeto } from './projeto.ts';
import {
  areaLivreEm,
  cinzaComLayout,
  easingLayout,
  htmlLayout,
  LAYOUT_DO_ESTILO,
  MIN_ENQUADRAMENTO,
  quadroLayout,
  quadrosDeLayout,
  quadrosTransicao,
  resolverLayouts,
  rostoNaTela,
  segmentoEm,
  segmentosDoPlano,
  trechosDoEstilo,
  vaziosNaAreaLivre,
  LAYOUTS_COM_AREA_LIVRE,
  TRANSICOES_SO_TELA_CHEIA,
  type HtmlLayout,
  type NomeLayout,
  type PlanoLayout,
} from './layout.ts';
import { COR_PADRAO, hexParaRgb, htmlLooks, type HtmlLooks, type Look, type TrechoLookResolvido } from './looks.ts';
import { avaliarLeitura, caixaColagemTelaCheia, cssColagem, ehModoColagem, faixaLegendaColagem, htmlColagem, LIMIARES_LEITURA, planejarColagem, type ImagemCinza, type MidiaColagem, type PlanoColagem } from './colagem.ts';
import { avaliarTrecho, lerRosto, type AmostraRosto, type ArquivoRosto, type Caixa, type Zonas } from './rastreamento.ts';
import { gravarJson } from './transcricao.ts';
import { preencherMarcasLousa } from './lousa.ts';
import { convexo, derivaDoPlano, lerCantos, LIMIAR_PLANO_CENARIO_PX } from './plano-cenario.ts';
import { animDeriva, derivaDaCamera, escalaDeriva, planosDaEdicao, planosDeriva } from './deriva.ts';
import { prepararFotosFita } from './caderno-de-receita.ts';
import { lerPerfil, textoCredencial } from './perfil.ts';
import { conferirArtigosDeLei, conferirTextosNaFala, credencialOab, preencherPausasFolhas } from './autos.ts';
import { avisosNumerosForaDaFala, limparCotacoes } from './mercado.ts';
import {
  AFASTAMENTO_PX,
  aparaParaTexto,
  metricasLetra,
  ampliacaoDaFonte,
  avaliarRecorte,
  contornosDoTrecho,
  ehBlocoContorno,
  ehBlocoFundo,
  ehBlocoRecorte,
  LIMIARES_RECORTE,
  lerMascaraDoTrecho,
  resumirTrecho,
  BLOCOS_V07,
  type AvaliacaoRecorte,
  type ContornoTrecho,
} from './efeitos-mascara.ts';
import { faixaHorizontal, LARGURA_QUADRO } from './faixa.ts';
import { videosExecucao } from './execucao-placar.ts';
import { LEGENDA_OCULTA_POR_PADRAO, pausasPreservadas } from './sessao.ts';

export const PASTA_COMPOSICAO = 'composicao';
export const PASTA_TRABALHO_COMPOSICAO = 'trabalho/composicao';
/** Mixagem final do T17 (voz + música + SFX, já normalizada), na raiz do projeto. */
export const ARQUIVO_AUDIO_FINAL = 'audio-final.wav';
/** V12: eventos do plano que a composição tira por cair fora da tela cheia (o `mixar` não toca os SFX deles). */
export const ARQUIVO_EVENTOS_FORA = 'trabalho/eventos-fora-da-tela-cheia.json';
export type EventosForaDaTela = { versao: 1; eventos: { id: string; bloco: string | null; quadros: [number, number] }[] };
/** Muda quando a codificação dos arquivos caros muda (invalida o cache). */
const VERSAO_CACHE = 1;
/** Codificação do vídeo base (entra na chave do cache). Keyframe a cada 0,5 s: o preview busca rápido. */
const CODIFICACAO_BASE = ['-c:v', 'libx264', '-preset', 'veryfast', '-crf', '16', '-g', '15', '-pix_fmt', 'yuv420p'];
/** Uma instância de legenda cobre no máximo 60 s (CONTRATO 2.12). */
const MAX_LEGENDA_S = 60;

/** Ordem de pintura (contrato 2.13 e 2.9). */
export const Z = {
  base: 1,
  camera: 5,
  extraTelaCheia: 10,
  cenaTelaCheia: 12,
  spotlight: 20,
  sobreposto: 30,
  recorte: 31,
  extraSobreposto: 33,
  callout: 35,
  telaCheia: 38,
  legenda: 40,
} as const;

/** Altura do quadro (px). */
const A_QUADRO = 1920;
const q2s = (q: number) => Number((q / FPS).toFixed(6));
const f4 = (t: number) => t.toFixed(4);
const sha = (x: unknown) => createHash('sha256').update(typeof x === 'string' ? x : JSON.stringify(x)).digest('hex');

// ------------------------------------------------------------ entradas

export function lerTimeline(pasta: string, projeto: Pick<Projeto, 'pasta'>): Timeline {
  const arquivo = join(pasta, ARQUIVO_TIMELINE);
  if (!existsSync(arquivo)) {
    throw new ErroSeuEditor('timeline-ausente', `O projeto "${projeto.pasta}" ainda não tem ${ARQUIVO_TIMELINE}.`, {
      dica: `Rode \`seueditor cortes sugerir --projeto ${projeto.pasta}\` e \`seueditor cortes timeline --projeto ${projeto.pasta}\`.`,
    });
  }
  const tl = JSON.parse(readFileSync(arquivo, 'utf8')) as Timeline;
  if (tl.versao !== 1 || !Array.isArray(tl.trechos) || !tl.trechos.length) {
    throw new ErroSeuEditor('timeline-invalida', `${arquivo} não tem trechos.`, { dica: `Gere de novo com \`seueditor cortes timeline --projeto ${projeto.pasta}\`.` });
  }
  return tl;
}

export function rostoDoClipe(pasta: string, clipe: Clipe): ArquivoRosto | null {
  const rel = clipe.rastreamento?.estado === 'pronto' ? clipe.rastreamento.rosto : null;
  if (!rel) return null;
  const arquivo = join(pasta, ...rel.split('/'));
  return existsSync(arquivo) ? lerRosto(arquivo) : null;
}

function mascaraDoClipe(pasta: string, clipe: Clipe): string | null {
  const rel = clipe.rastreamento?.estado === 'pronto' ? clipe.rastreamento.mascara : null;
  if (!rel) return null;
  const arquivo = join(pasta, ...rel.split('/'));
  return existsSync(arquivo) ? arquivo : null;
}

/** Identidade barata de um arquivo para a chave do cache (caminho, tamanho e data). */
function idArquivo(arquivo: string): { arquivo: string; bytes: number; mtimeMs: number } {
  const s = statSync(arquivo);
  return { arquivo, bytes: s.size, mtimeMs: Math.round(s.mtimeMs) };
}

/** Liga (link físico) ou copia `de` em `para`, trocando o que houver lá. */
function ligarArquivo(de: string, para: string): void {
  mkdirSync(join(para, '..'), { recursive: true });
  try {
    const a = statSync(de);
    const b = statSync(para);
    if (a.ino === b.ino && a.dev === b.dev) return;
    unlinkSync(para);
  } catch {
    // destino não existe
  }
  try {
    linkSync(de, para);
  } catch {
    copyFileSync(de, para);
  }
}

// ------------------------------------------------------------ geometria

type Tokens = Map<string, string>;
const num = (tk: Tokens, nome: string, padrao: number) => {
  const n = parseFloat(tk.get(nome) ?? '');
  return Number.isFinite(n) ? n : padrao;
};

/**
 * Zona do quadro em px (mesma conta de `SeuEditor.zona`, contrato 2.8). A faixa horizontal é
 * simétrica em volta do centro do quadro (`faixaHorizontal`, V11); `lateral` usa a safe assimétrica.
 */
export function zonaPx(nome: string, tk: Tokens, lateral = false): Caixa | null {
  const A = 1920;
  const topo = num(tk, '--safe-topo', 240);
  const base = A - num(tk, '--safe-base', 440);
  const { x: esq, w } = faixaHorizontal(num(tk, '--safe-esquerda', 64), num(tk, '--safe-direita', 150), lateral);
  const terco = (base - topo) / 3;
  switch (nome) {
    case 'tela-cheia':
      return { x: 0, y: 0, w: LARGURA_QUADRO, h: A };
    case 'cena-tela-cheia': {
      // V10: mesma conta do SeuEditor.zona (motion/seueditor-bloco.js): a faixa da legenda fica no pé da safe area.
      const faixa = num(tk, '--legenda-max-linhas', 2) * num(tk, '--legenda-tamanho', 84) * 1.25 + 2 * num(tk, '--espaco-sm', 16);
      const fim = base - faixa - num(tk, '--espaco-md', 32);
      return { x: esq, y: topo, w, h: Math.max(terco, fim - topo) };
    }
    case 'terco-superior':
      return { x: esq, y: topo, w, h: terco };
    case 'centro':
      return { x: esq, y: topo + terco, w, h: terco };
    case 'terco-inferior':
      return { x: esq, y: topo + 2 * terco, w, h: terco };
    case 'acima-da-legenda': {
      const linha = (num(tk, '--legenda-linha-base', 68) / 100) * A;
      const alt = num(tk, '--legenda-max-linhas', 2) * num(tk, '--legenda-tamanho', 84) * 1.1;
      const fim = linha - alt / 2 - num(tk, '--espaco-md', 32);
      const h = (base - topo) / 4;
      return { x: esq, y: Math.max(topo, fim - h), w, h: Math.min(h, fim - topo) };
    }
    default:
      return null;
  }
}

/**
 * Correção visual (V20): blocos de credencial, aviso e carimbo nunca cobrem o rosto. Altura mínima
 * da faixa livre de cada um (px), a mesma que o bloco passa a `SeuEditor.foraDoRosto`.
 */
export const ALTURA_FORA_DO_ROSTO: Readonly<Record<string, number>> = {
  'assinatura-profissional': 150,
  'assinatura-oab': 260,
  'carimbo-medico': 220,
  'carimbo-decisao': 200,
  'carimbo-pr': 360,
  // Correção visual 2.
  'cta-arroba': 260,
  'carimbo-prancha': 280,
};

/**
 * União (px) da zona do rosto (com cabelo) de `inicio` a `fim` (s), amostrada a cada 0,1 s como
 * `SeuEditor.foraDoRosto`; null sem rosto no trecho.
 */
export function rostoNoTrecho(rosto: Pick<ArquivoRosto, 'amostras'> | null, inicio: number, fim: number): Caixa | null {
  if (!rosto) return null;
  let u: { x0: number; y0: number; x1: number; y1: number } | null = null;
  const passos = Math.max(1, Math.ceil((fim - inicio) / 0.1));
  for (let k = 0; k <= passos; k++) {
    const z = rostoDaEdicaoEmArquivoZonas(rosto, inicio + Math.min(fim - inicio, k * 0.1));
    const zr = z?.rosto;
    if (!zr) continue;
    const c = { x0: zr.x * LARGURA_QUADRO, y0: zr.y * 1920, x1: (zr.x + zr.w) * LARGURA_QUADRO, y1: (zr.y + zr.h) * 1920 };
    u = u ? { x0: Math.min(u.x0, c.x0), y0: Math.min(u.y0, c.y0), x1: Math.max(u.x1, c.x1), y1: Math.max(u.y1, c.y1) } : c;
  }
  return u ? { x: u.x0, y: u.y0, w: u.x1 - u.x0, h: u.y1 - u.y0 } : null;
}

/**
 * A zona `z`, ou, se ela cruza o rosto `u` (px), a faixa livre abaixo do queixo (no pé da safe area,
 * com pelo menos `altMin`) ou o topo da safe area acima da cabeça. Mesma conta de
 * `SeuEditor.foraDoRosto` (motion/seueditor-bloco.js).
 */
export function zonaForaDoRosto(z: Caixa, u: Caixa | null, tk: Tokens, altMin: number): Caixa {
  if (!u) return z;
  if (!(z.y < u.y + u.h && u.y < z.y + z.h && z.x < u.x + u.w && u.x < z.x + z.w)) return z;
  const topo = num(tk, '--safe-topo', 240);
  const base = 1920 - num(tk, '--safe-base', 440);
  const folga = 24;
  const abaixoH = base - (u.y + u.h + folga);
  const acimaH = u.y - folga - topo;
  if (abaixoH >= altMin) {
    const h = Math.min(z.h, abaixoH);
    return { x: z.x, y: base - h, w: z.w, h };
  }
  if (acimaH >= altMin) return { x: z.x, y: topo, w: z.w, h: Math.min(z.h, acimaH) };
  if (abaixoH > acimaH) return { x: z.x, y: base - altMin, w: z.w, h: altMin };
  return { x: z.x, y: topo, w: z.w, h: altMin };
}

/** Curva cubic-bezier do CSS (x → y), como `SeuEditor.easing`. */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (x: number) => number {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const sx = (t: number) => ((ax * t + bx) * t + cx) * t;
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

function easingDoToken(tk: Tokens, nome: string, padrao: string): (x: number) => number {
  const v = tk.get(nome) ?? padrao;
  const m = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(v);
  return m ? cubicBezier(+m[1]!, +m[2]!, +m[3]!, +m[4]!) : (x) => x;
}

type Transformacao = { scale: number; x: number; y: number };

/**
 * Transformação do punch-in no instante `t` da edição (a conta do bloco
 * `punch-in-olhos`, portada para o Node), para levar as zonas do rosto à
 * tela durante o zoom (legenda e QA).
 */
export function transformacaoPunchIn(e: Pick<EventoResolvido, 'quadros' | 'parametros'>, tk: Tokens, rosto: Pick<ArquivoRosto, 'amostras'> | null): (t: number) => Transformacao | null {
  const W = 1080;
  const H = 1920;
  const Q = 1 / FPS;
  const inicio = e.quadros[0] / FPS;
  const dur = (e.quadros[1] - e.quadros[0]) / FPS;
  const base = Math.max(1.01, num(tk, '--punch-in-escala', 1.12));
  const fator = ({ estilo: 1, leve: 0.6, forte: 1.6 } as Record<string, number>)[String(e.parametros.intensidade ?? 'estilo')] ?? 1;
  const S = 1 + (base - 1) * fator;
  // V28: `punch_in.modo: deriva` do estilo (zoom lento e linear, 1 → escala, no evento), a curva de deriva.ts.
  const deriva = (tk.get('--punch-in-modo') ?? 'seco').trim() === 'deriva';
  const seco = e.parametros.modo !== 'suave' && !deriva;
  const ePadrao = easingDoToken(tk, '--easing-padrao', 'cubic-bezier(0.65, 0, 0.35, 1)');
  const escala = (tl: number) =>
    deriva ? escalaDeriva(tl, S, Math.max(Q, dur - Q)) : seco ? S * (1 + 0.03 * Math.min(1, tl / dur)) : 1 + (S - 1) * ePadrao(Math.min(1, tl / Math.max(Q, dur - Q)));
  const ALVO = { x: W / 2, y: H * 0.4 };
  // A cada quadro o bloco repete o último olho visto; aqui o mesmo, percorrendo do início.
  const cache = new Map<number, Transformacao>();
  let ultimo = { x: W / 2, y: H * 0.4 };
  let qFeito = -1;
  const calcular = (q: number): Transformacao => {
    const tl = q * Q;
    const r = rosto ? rostoDaEdicaoEmArquivo(rosto, inicio + tl) : null;
    if (r?.detectado && r.olhos) ultimo = { x: r.olhos.centro.x * W, y: r.olhos.centro.y * H };
    const s = escala(tl);
    const o = ultimo;
    const p = Math.min(1, Math.max(0, (s - 1) / (S - 1 || 1)));
    const tx = o.x + (ALVO.x - o.x) * 0.5 * p;
    const ty = o.y + (ALVO.y - o.y) * 0.5 * p;
    return { scale: s, x: Math.min(0, Math.max(W * (1 - s), tx - o.x * s)), y: Math.min(0, Math.max(H * (1 - s), ty - o.y * s)) };
  };
  return (t) => {
    const q = Math.round((t - inicio) * FPS);
    if (q < 0 || q >= e.quadros[1] - e.quadros[0]) return null;
    for (let k = qFeito + 1; k <= q; k++) cache.set(k, calcular(k));
    qFeito = Math.max(qFeito, q);
    return cache.get(q) ?? null;
  };
}

/** Amostra (com interpolação) do rosto da edição já montado. */
function rostoDaEdicaoEmArquivo(rosto: Pick<ArquivoRosto, 'amostras'>, t: number): AmostraRosto | null {
  const a = rosto.amostras;
  if (!a.length) return null;
  let lo = 0;
  let hi = a.length - 1;
  if (t <= a[0]!.t) return a[0]!;
  if (t >= a[hi]!.t) return a[hi]!;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m]!.t <= t) lo = m;
    else hi = m;
  }
  const p = a[lo]!;
  const q = a[hi]!;
  if (!(p.detectado && q.detectado && p.olhos && q.olhos)) return (t - p.t < q.t - t ? p : q);
  const f = (t - p.t) / (q.t - p.t);
  const mix = (u: number, v: number) => u + (v - u) * f;
  return { ...p, t, olhos: { esquerdo: p.olhos.esquerdo, direito: p.olhos.direito, centro: { x: mix(p.olhos.centro.x, q.olhos.centro.x), y: mix(p.olhos.centro.y, q.olhos.centro.y) } } };
}

function transformarCaixa(c: Caixa | null, tr: Transformacao): Caixa | null {
  if (!c) return null;
  const x = (c.x * 1080 * tr.scale + tr.x) / 1080;
  const y = (c.y * 1920 * tr.scale + tr.y) / 1920;
  return { x, y, w: c.w * tr.scale, h: c.h * tr.scale };
}

// ------------------------------------------------------------ rosto da edição

const SEM_ROSTO = (t: number): AmostraRosto => ({
  t, detectado: false, confianca: null, interpolado: false, caixa: null, olhos: null, pontos: null, rotacao: null, zonas: null, pessoa: null,
});

export type RostoEdicao = ArquivoRosto & { origem: { clipe: string; inicio_s: number; fim_s: number; deslocamento_s: number }[] };

/**
 * Rosto da edição (contrato 2.5): amostras a 10 Hz no tempo editado, mais as
 * duas pontas de cada junção (o último quadro do trecho anterior e o primeiro
 * do seguinte), para a interpolação nunca atravessar um corte. Nos extras em
 * tela cheia a pessoa não aparece: `detectado: false` e `pessoa: null`.
 */
export function montarRostoEdicao(
  tl: Timeline,
  rostos: Record<string, ArquivoRosto>,
  extrasTelaCheia: readonly [number, number][],
  comMascara: boolean,
  /** Quadros a mais (V05: as pontas e as transições dos layouts), para a interpolação seguir a geometria. */
  extraQuadros: readonly number[] = [],
): RostoEdicao | null {
  const algum = Object.values(rostos)[0];
  if (!algum) return null;
  const quadros = Math.round(tl.duracaoS * FPS);
  const tempos = new Set<number>();
  for (let k = 0; k * 3 < quadros; k++) tempos.add(k * 3);
  for (const x of tl.trechos) {
    const q = Math.round(x.editadoInicio * FPS);
    if (q > 0) tempos.add(q - 1);
    tempos.add(q);
  }
  for (const [a, b] of extrasTelaCheia) {
    tempos.add(a);
    if (a > 0) tempos.add(a - 1);
    if (b < quadros) tempos.add(b);
    tempos.add(b - 1);
  }
  for (const q of extraQuadros) tempos.add(q);
  tempos.add(quadros - 1);
  const amostras: AmostraRosto[] = [...tempos]
    .filter((q) => q >= 0 && q < quadros)
    .sort((a, b) => a - b)
    .map((q) => {
      const t = q2s(q);
      if (extrasTelaCheia.some(([a, b]) => q >= a && q < b)) return SEM_ROSTO(t);
      const a = rostoDaEdicaoEm(tl, rostos, t);
      return a ? { ...a, t } : SEM_ROSTO(t);
    });
  return {
    ...algum,
    clipe: null,
    duracao_s: q2s(quadros),
    quadros,
    amostragem_hz: 10,
    mascara: comMascara ? { arquivo: 'assets/pessoa/', fps: FPS, largura: 1080, altura: 1920 } : null,
    origem: tl.trechos.map((x) => ({ clipe: x.clipe, inicio_s: x.editadoInicio, fim_s: x.editadoFim, deslocamento_s: Number((x.inicio - x.editadoInicio).toFixed(6)) })),
    amostras,
  } as RostoEdicao;
}

// ------------------------------------------------------------ arquivos caros

type Manifesto = {
  versao: 1;
  base?: { chave: string; arquivo: string };
  audio?: { chave: string; arquivo: string };
  pessoa?: Record<string, string>;
  /** Nível de cada instância montada (para não apagar uma cópia editável). */
  niveis?: Record<string, number>;
  /** Duração dos B-rolls por identidade do arquivo. */
  duracoes?: Record<string, number>;
  /** Largura e altura dos prints por identidade do arquivo. */
  dimensoes?: Record<string, { w: number; h: number }>;
  /** Fundo da legenda (quadros do base.mp4 em cinza), pela chave do base. */
  fundo?: { chave: string; arquivo: string; passo: number; largura: number; altura: number; quadros: number };
  /** Fotos do fundo composto (prints e cenas em tela cheia, sem a legenda), pela chave da página. */
  fundoComposto?: { chave: string; arquivo: string; largura: number; altura: number; quadros: number[] };
};

function lerManifesto(arquivo: string): Manifesto {
  try {
    const m = JSON.parse(readFileSync(arquivo, 'utf8')) as Manifesto;
    return m.versao === 1 ? m : { versao: 1 };
  } catch {
    return { versao: 1 };
  }
}

/** Trechos da timeline com o arquivo normalizado e os quadros na edição. */
export type TrechoMidia = { clipe: string; video: string; mascara: string | null; midiaQ: number; edQ0: number; edQ1: number };

export function trechosMidia(pasta: string, projeto: Projeto, tl: Timeline): TrechoMidia[] {
  const porId = new Map(projeto.clipes.map((c) => [c.id, c]));
  return tl.trechos.map((x) => {
    const clipe = porId.get(x.clipe);
    const video = clipe ? caminhoNormalizado(pasta, clipe) : null;
    if (!clipe || !video || !existsSync(video)) {
      throw new ErroSeuEditor('clipe-nao-normalizado', `A timeline usa ${x.clipe}, que não tem cópia normalizada.`, {
        dica: `Rode \`seueditor normalizar --projeto ${projeto.pasta}\` e gere a timeline de novo.`,
      });
    }
    const edQ0 = Math.round(x.editadoInicio * FPS);
    return { clipe: x.clipe, video, mascara: mascaraDoClipe(pasta, clipe), midiaQ: x.quadros[0], edQ0, edQ1: edQ0 + (x.quadros[1] - x.quadros[0]) };
  });
}

/** Começo de leitura um quarto de quadro antes do quadro: o `-ss` preciso do ffmpeg mantém o quadro `q` e descarta o anterior. */
const ssQuadro = (q: number) => Math.max(0, (q - 0.25) / FPS).toFixed(5);

// ------------------------------------------------------------ fundo da legenda

/** A cada quantos quadros o fundo da legenda é amostrado (6 por segundo). */
export const PASSO_FUNDO_LEGENDA = 5;
/** Resolução do fundo da legenda em cinza (1/8 do quadro; o QA mede em 1/4). */
export const DIMS_FUNDO_LEGENDA = { largura: 135, altura: 240 } as const;
const ARQUIVO_FUNDO = 'fundo-legenda.cinza';

// ------------------------------------------------------------ blocos de texto

/**
 * Blocos de texto sem fundo próprio e o parâmetro com o texto que eles mostram (em geral, o
 * que está sendo dito). Usados para o reforço de legibilidade (`fundo`) e, junto com
 * `TEXTO_DO_BLOCO_COM_FUNDO`, para a legenda sumir quando o bloco repete a fala.
 */
export const TEXTO_DO_BLOCO: Readonly<Record<string, string>> = {
  'enfase-palavra': 'palavra',
  'gancho-cinetico': 'texto',
  'texto-atras-pessoa': 'texto',
  // V04
  'gancho-cartaz': 'texto',
  'palavra-riscada': 'riscada',
  'titulo-impacto': 'texto',
  'texto-glitch': 'texto',
  'texto-neon': 'texto',
  'frase-desfoque': 'frase',
  'circulo-desenhado': 'palavra',
  'sublinhado-desenhado': 'frase',
  'seta-desenhada': 'texto',
  'texto-espalhado': 'palavra',
  // V07: sem o parâmetro `fundo` (o texto já tem contorno e corre em volta da pessoa; o reforço
  // só vale nos blocos que têm `fundo`).
  'texto-contorno': 'texto',
  // V16: blocos inspirados no Prompt Motion Pro (listas: as palavras juntas, na ordem).
  'palavra-por-batida': 'palavras',
  'palavra-pendulo': 'palavras',
  'palavra-rolante': 'final',
  'texto-decodifica': 'texto',
  'frase-reorganiza': 'depois',
  'logo-revelacao': 'nome',
  // V30: a linha calma do Sessão (a frase, quando há).
  'linha-calma': 'frase',
};

/**
 * Blocos sem fundo próprio que mostram a fala em vários parâmetros (por isso ficam em
 * `TEXTO_DO_BLOCO_COM_FUNDO`, para a comparação com a fala) mas têm o reforço `fundo` que o
 * compor resolve como os de `TEXTO_DO_BLOCO`. V16: o número gigante (sem card).
 */
export const REFORCO_SEM_FUNDO: ReadonlySet<string> = new Set(['numero-gigante', 'valor-brilho']);

/**
 * Blocos com fundo próprio que mostram a fala (lista, card de número, CTA) e os parâmetros
 * cujo texto conta para dizer que o bloco repete a fala. No card de número, o valor entra
 * como aparece na tela ("R$ 68 mil": prefixo, número no formato brasileiro e sufixo).
 */
export const TEXTO_DO_BLOCO_COM_FUNDO: Readonly<Record<string, readonly string[]>> = {
  'lista-progressiva': ['titulo', 'itens'],
  'card-numero': ['prefixo', 'valor', 'sufixo', 'rotulo'],
  'cta-arroba': ['chamada', 'botao'],
  // V04
  'rotulo-pilula': ['texto'],
  'palavra-roleta': ['final'],
  'numero-pontos': ['rotulo'],
  'moldura-tracejada': ['rotulo'],
  // V08: interfaces recriadas, com o texto que vem da fala.
  'prompt-digitando': ['texto'],
  'comentario-cta': ['chamada', 'palavra'],
  notificacao: ['titulo', 'texto'],
  'card-app': ['nome', 'descricao'],
  'cursor-clique': ['botao'],
  'menu-lateral': ['itens'],
  // V16: o número gigante entra como o card de número (o valor como aparece na tela).
  'numero-gigante': ['prefixo', 'valor', 'sufixo', 'rotulo'],
  'fitas-cruzadas': ['texto', 'texto_2'],
  'card-vidro': ['titulo', 'texto'],
  'pilula-morph': ['titulo', 'texto', 'botao'],
  // V21 (Estúdio Noir): o valor com brilho (sem card, reforço como o número gigante) e as telas cheias claras.
  'valor-brilho': ['valor', 'complemento'],
  prancheta: ['titulo', 'complemento', 'complemento_troca'],
  'quadro-emoldurado': ['titulo', 'legenda'],
  // V26 (Caderno de Receita): o texto dito que os blocos do caderno escrevem.
  'lista-ingredientes': ['titulo', 'itens', 'quantidades'],
  'medida-caseira': ['quantidade', 'gramas'],
  'foto-fita': ['legendas'],
  'rotulo-bancada': ['texto'],
  'pagina-virando': ['titulo'],
  'dica-da-vo': ['texto'],
  // V30: exclusivos do Sessão que mostram a fala.
  'pergunta-para-voce': ['pergunta', 'apoio'],
  'nomeando-emocao': ['emocao', 'vizinhas'],
  'exercicio-passos': ['titulo', 'passos', 'tempos'],
};

/**
 * V21: telas cheias claras em que a legenda branca do estilo não se lê e o próprio bloco escreve a fala
 * (título e complemento): a legenda some enquanto elas estão na tela (`legenda: "auto"` vira `ocultar`).
 */
export const OCULTAM_LEGENDA: ReadonlySet<string> = new Set(['prancheta', 'quadro-emoldurado']);
/** V21: blocos com o parâmetro `imagem` (extra do usuário), ligado pelo `compor` em assets/imagens/. */
export const BLOCOS_COM_IMAGEM: ReadonlySet<string> = new Set(['prancheta', 'quadro-emoldurado']);

/** Número no formato brasileiro, como o card de número mostra (12.000 · 2,5). */
function numeroBr(valor: number, casas: number): string {
  const [inteiro, frac] = valor.toFixed(Math.max(0, Math.min(2, Math.round(casas)))).split('.');
  return inteiro!.replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (frac ? ',' + frac : '');
}

/** Texto que o bloco mostra na tela, para comparar com a fala (null se o bloco não mostra texto da fala). */
export function textoQueRepete(bloco: string | null, parametros: Readonly<Record<string, unknown>>): string | null {
  if (!bloco) return null;
  const um = TEXTO_DO_BLOCO[bloco];
  if (um) {
    const v = parametros[um];
    if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string').map((x) => x.trim()).filter(Boolean).join(' ') || null;
    return typeof v === 'string' ? v.split('\n').map((x) => x.trim()).filter(Boolean).join(' ') || null : null;
  }
  const varios = TEXTO_DO_BLOCO_COM_FUNDO[bloco];
  if (!varios) return null;
  const partes: string[] = [];
  for (const k of varios) {
    const v = parametros[k];
    if (k === 'valor' && typeof v === 'number') partes.push(numeroBr(v, Number(parametros.casas_decimais) || 0));
    else if (Array.isArray(v)) partes.push(...v.filter((x): x is string => typeof x === 'string'));
    else if (typeof v === 'string') partes.push(...v.split('\n'));
  }
  const texto = partes.map((x) => x.trim()).filter(Boolean).join(' ');
  return texto || null;
}

/** Véu que o bloco já põe atrás do texto sem reforço (opacidade): o escurecimento do texto atrás da pessoa (0,58 ou 0,42 no fallback, ×0,75 na base da tinta). */
function veuProprio(bloco: string | null, rastreamentoOk: boolean): number {
  if (bloco === 'texto-atras-pessoa') return (rastreamentoOk ? 0.58 : 0.42) * 0.75;
  return 0;
}

/**
 * Blocos de texto da edição para a legenda (`planejarLegenda({ blocosTexto })`): os eventos
 * que mostram texto da fala (`textoQueRepete`: ênfase, gancho, texto atrás da pessoa, lista,
 * card de número e CTA), os prints (o texto é a `descricao` do extra) e qualquer evento ou
 * extra com `legenda` no plano.
 */
export function blocosTextoDoPlano(
  eventos: readonly Pick<EventoResolvido, 'id' | 'bloco' | 'quadros' | 'parametros' | 'legenda'>[],
  extras: readonly Pick<ExtraResolvido, 'id' | 'tipo' | 'quadros' | 'descricao' | 'legenda'>[] = [],
): BlocoTexto[] {
  const out: BlocoTexto[] = [];
  for (const e of eventos) {
    const texto = textoQueRepete(e.bloco, e.parametros);
    // V21 (`OCULTAM_LEGENDA`) e V30 (`LEGENDA_OCULTA_POR_PADRAO`, o respire-comigo): blocos que escondem a
    // legenda por padrão; o `legenda` do evento (V26: "ocultar"; ou "manter") sempre vence.
    const ocultaPorPadrao = !!e.bloco && (OCULTAM_LEGENDA.has(e.bloco) || LEGENDA_OCULTA_POR_PADRAO.has(e.bloco));
    const modo = (e.legenda ?? 'auto') === 'auto' && ocultaPorPadrao ? 'ocultar' : (e.legenda ?? 'auto');
    if (texto === null && modo === 'auto') continue;
    const soFrases = !!e.bloco && e.bloco in TEXTO_DO_BLOCO_COM_FUNDO;
    out.push({ id: e.id, inicio: e.quadros[0] / FPS, fim: e.quadros[1] / FPS, texto, modo, ...(soFrases ? { soFrases } : {}) });
  }
  for (const x of extras) {
    const texto = x.tipo === 'print' && x.descricao ? x.descricao : null;
    if (texto === null && (x.legenda ?? 'auto') === 'auto') continue;
    out.push({ id: x.id, inicio: x.quadros[0] / FPS, fim: x.quadros[1] / FPS, texto, modo: x.legenda ?? 'auto' });
  }
  return out;
}

export type DecisaoReforco = { contraste: number | null; fundo: 'tarja' | 'nenhum' };

/**
 * Mínimo de contraste do reforço automático (correção visual): só a palavra grande da ênfase, sem
 * frase de apoio, leva o contorno do estilo (`contorno_titulo_px`); com contorno de pelo menos 3 px
 * ela vale o mínimo antigo do QA (1,5:1). Todo o resto (gancho, frase de apoio, texto sem contorno)
 * precisa de 3:1 contra o fundo (o `contraste-texto` do QA de acabamento): a sombra não conta.
 */
export function minimoReforco(tokens: Pick<Estilo['tokens'], 'tipografia'>, bloco: string | null, parametros: Record<string, unknown>): number {
  const soContorno = bloco === 'enfase-palavra' && !String(parametros.apoio ?? '').trim();
  return soContorno && (tokens.tipografia?.contorno_titulo_px ?? CONTORNO_TITULO_PX) >= 3 ? LIMIARES_QA.contrasteMinBlocoTexto : LIMIARES_ACABAMENTO.contrasteMin;
}

/**
 * Reforço automático (`fundo: "auto"`): o pior contraste estimado do texto (cor `luminanciaTexto`)
 * com o fundo sob `caixa` nos quadros amostrados (percentil 90 para texto claro e 10 para texto
 * escuro, como o QA de acabamento), já com o véu próprio
 * do bloco. Abaixo do mínimo do QA × a folga da legenda, liga a tarja.
 */
export function decidirReforco(
  imagens: readonly Uint8Array[],
  dims: { largura: number; altura: number },
  caixa: Caixa,
  opcoes: { luminanciaTexto: number; veu: number; cinzaVeu: number; minimo?: number },
): DecisaoReforco {
  let pior: number | null = null;
  // Texto claro: o pior fundo é o mais claro (percentil 90); texto escuro, o mais escuro (10).
  const p = opcoes.luminanciaTexto >= 0.4 ? 0.9 : 0.1;
  for (const img of imagens) {
    const v = percentilCinza(img, dims.largura, dims.altura, caixa, p);
    if (v === null) continue;
    const c = razaoContraste(opcoes.luminanciaTexto, luminanciaComVeu(v, opcoes.veu, opcoes.cinzaVeu));
    if (pior === null || c < pior) pior = c;
  }
  const alvo = (opcoes.minimo ?? LIMIARES_QA.contrasteMinBlocoTexto) * FOLGA_CONTRASTE;
  return { contraste: pior === null ? null : Math.round(pior * 100) / 100, fundo: pior !== null && pior < alvo ? 'tarja' : 'nenhum' };
}

/**
 * Cor do texto no cenário (correção visual): entre o texto, o acento, o fundo e o contorno do estilo, a que tem
 * o melhor pior-caso de contraste com a superfície sob `caixa` (percentis 10 e 90 dos quadros, sem
 * sombra). Branco numa parede clara vira a cor escura do estilo.
 */
export function corNoCenario(imagens: readonly Uint8Array[], dims: { largura: number; altura: number }, caixa: Caixa, tk: Tokens): 'texto' | 'acento' | 'fundo' | 'contorno' {
  const p10: number[] = [];
  const p90: number[] = [];
  for (const img of imagens) {
    const a = percentilCinza(img, dims.largura, dims.altura, caixa, 0.1);
    const b = percentilCinza(img, dims.largura, dims.altura, caixa, 0.9);
    if (a !== null) p10.push(a);
    if (b !== null) p90.push(b);
  }
  if (!p10.length || !p90.length) return 'texto';
  const escuro = linear(Math.min(...p10));
  const claro = linear(Math.max(...p90));
  let melhor: { cor: 'texto' | 'acento' | 'fundo' | 'contorno'; c: number } = { cor: 'texto', c: -1 };
  for (const [cor, token] of [['texto', '--cor-texto'], ['acento', '--cor-acento'], ['fundo', '--cor-fundo'], ['contorno', '--cor-contorno']] as const) {
    const hex = corHex(resolverToken(tk, token));
    if (!hex) continue;
    const l = luminanciaHex(hex);
    const c = Math.min(razaoContraste(l, escuro), razaoContraste(l, claro));
    // O texto do estilo vence se já passa de 3:1 (a cor pedida pelo estilo).
    if (cor === 'texto' && c >= LIMIARES_ACABAMENTO.contrasteMin) return 'texto';
    if (c > melhor.c) melhor = { cor, c };
  }
  return melhor.cor;
}

/** Correção visual 2: blocos cujo texto principal sai na cor de acento (a palavra nova da `palavra-riscada`): o reforço mede também o acento. */
export const BLOCOS_TEXTO_ACENTO: ReadonlySet<string> = new Set(['palavra-riscada']);

/** Correção visual 2: blocos de texto direto sobre o cenário (sem placa) que ganham `cor` medida no fundo. */
export const BLOCOS_COR_NO_CENARIO: ReadonlySet<string> = new Set(['texto-no-cenario', 'texto-no-plano', 'texto-em-arco', 'palavras-na-parede']);

/**
 * Área (px) em que o texto do bloco de cenário cai, para medir o fundo (`corNoCenario`): os cantos
 * (texto no cenário/no plano), a região das palavras na parede (presa à safe e a 640 px, como o bloco)
 * ou o arco acima da cabeça (pelo rosto `u` do trecho; sem rosto, o terço de cima). Null sem área.
 */
export function caixaDoTextoNoCenario(bloco: string, parametros: Record<string, unknown>, u: Caixa | null, tk: Tokens): Caixa | null {
  const topo = num(tk, '--safe-topo', 240);
  if (bloco === 'texto-no-cenario' || bloco === 'texto-no-plano') {
    const c = lerCantos(String(parametros.cantos ?? ''));
    if (!c) return null;
    const xs = c.map((p) => p.x);
    const ys = c.map((p) => p.y);
    const y0 = Math.max(Math.min(...ys), topo);
    const y1 = Math.max(...ys);
    return y1 - y0 > 8 ? { x: Math.min(...xs), y: y0, w: Math.max(...xs) - Math.min(...xs), h: y1 - y0 } : null;
  }
  if (bloco === 'palavras-na-parede') {
    let n4 = String(parametros.regiao ?? '').trim().split(/[\s,;]+/).map(Number);
    if (n4.length !== 4 || n4.some((x) => !Number.isFinite(x))) n4 = [12, 16, 74, 30];
    const sB = num(tk, '--safe-base', 440), sE = num(tk, '--safe-esquerda', 64), sD = num(tk, '--safe-direita', 150);
    let x0 = Math.max(sE, (n4[0]! / 100) * LARGURA_QUADRO), y0 = Math.max(topo, (n4[1]! / 100) * 1920);
    let x1 = Math.min(LARGURA_QUADRO - sD, ((n4[0]! + n4[2]!) / 100) * LARGURA_QUADRO), y1 = Math.min(1920 - sB, ((n4[1]! + n4[3]!) / 100) * 1920);
    if (x1 - x0 < 200) { x0 = sE; x1 = LARGURA_QUADRO - sD; }
    if (x1 - x0 > 640) { const cx = (x0 + x1) / 2; x0 = cx - 320; x1 = cx + 320; }
    if (y1 - y0 < 160) { y0 = topo; y1 = topo + 420; }
    return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  }
  if (bloco === 'texto-em-arco') {
    if (!u) return { x: 140, y: topo, w: 800, h: 420 };
    const cx = u.x + u.w / 2;
    const r = 1.4 * u.w;
    const y0 = Math.max(topo, u.y - r);
    return { x: Math.max(0, cx - r), y: y0, w: Math.min(LARGURA_QUADRO, cx + r) - Math.max(0, cx - r), h: Math.max(80, u.y + u.h * 0.3 - y0) };
  }
  return null;
}

/** Valor de um token CSS, seguindo `var(--outro)`. */
function resolverToken(tk: Tokens, nome: string): string | null {
  let v = tk.get(nome) ?? null;
  for (let i = 0; i < 8 && v; i++) {
    const m = /^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i.exec(v.trim());
    if (!m) break;
    v = tk.get(m[1]!) ?? m[2] ?? null;
  }
  return v ? v.trim() : null;
}

/**
 * Fundo sob a legenda para o custo de contraste: quadros do vídeo base (um a cada
 * `PASSO_FUNDO_LEGENDA`, em cinza 135×240, guardados em `trabalho/composicao/` pela chave
 * do base) e, nos B-rolls em tela cheia, os quadros do B-roll (como o QA mede).
 */
async function fundoDaLegenda(
  pasta: string,
  base: { arquivo: string; chave: string },
  plano: { extras: readonly { tipo: string; modo: string; caminho: string; quadros: [number, number]; midia_inicio?: number }[] },
  total: number,
  manifesto: Manifesto,
  arqManifesto: string,
): Promise<FundoComBase> {
  const { largura, altura } = DIMS_FUNDO_LEGENDA;
  const tam = largura * altura;
  const chaveBase = base.chave;
  const trabalho = join(pasta, ...PASTA_TRABALHO_COMPOSICAO.split('/'));
  const arqFundo = join(trabalho, ARQUIVO_FUNDO);
  let dados: Uint8Array;
  let quadros: number[];
  const m = manifesto.fundo;
  if (m && m.chave === chaveBase && m.passo === PASSO_FUNDO_LEGENDA && m.largura === largura && m.altura === altura && existsSync(arqFundo) && statSync(arqFundo).size === m.quadros * tam) {
    dados = new Uint8Array(readFileSync(arqFundo));
    quadros = Array.from({ length: m.quadros }, (_, i) => i * PASSO_FUNDO_LEGENDA);
  } else {
    const a = await amostrarCinza(base.arquivo, PASSO_FUNDO_LEGENDA, DIMS_FUNDO_LEGENDA);
    dados = a.dados;
    quadros = a.quadros;
    mkdirSync(trabalho, { recursive: true });
    writeFileSync(arqFundo, dados);
    manifesto.fundo = { chave: chaveBase, arquivo: ARQUIVO_FUNDO, passo: PASSO_FUNDO_LEGENDA, largura, altura, quadros: quadros.length };
    gravarJson(arqManifesto, manifesto);
  }
  const imagem = (i: number) => dados.subarray(i * tam, (i + 1) * tam);
  // B-roll em tela cheia: o fundo é o B-roll (quadro da mídia = quadro da edição − início + midia_inicio).
  const brolls = plano.extras.filter((x) => x.tipo === 'broll' && x.modo === 'tela_cheia' && existsSync(x.caminho));
  const deBroll = new Map<number, Uint8Array>();
  for (const b of brolls) {
    const pedidos = new Map<number, number>();
    for (let q = Math.ceil(b.quadros[0] / PASSO_FUNDO_LEGENDA) * PASSO_FUNDO_LEGENDA; q < Math.min(b.quadros[1], total); q += PASSO_FUNDO_LEGENDA) {
      pedidos.set(q, Math.round(q - b.quadros[0] + (b.midia_inicio ?? 0) * FPS));
    }
    if (!pedidos.size) continue;
    const lidos = await quadrosCinza(b.caminho, [...pedidos.values()], DIMS_FUNDO_LEGENDA);
    for (const [q, qf] of pedidos) {
      const img = lidos.get(qf);
      if (img) deBroll.set(q, img);
    }
  }
  const emBroll = (q: number) => brolls.some((b) => q >= b.quadros[0] && q < b.quadros[1]);
  return {
    largura,
    altura,
    base: (q: number) => (q % PASSO_FUNDO_LEGENDA === 0 && q / PASSO_FUNDO_LEGENDA < quadros.length ? imagem(q / PASSO_FUNDO_LEGENDA) : null),
    amostras(q0, q1) {
      const out: Uint8Array[] = [];
      const primeiro = Math.ceil(q0 / PASSO_FUNDO_LEGENDA);
      for (let i = primeiro; i * PASSO_FUNDO_LEGENDA < q1 && i < quadros.length; i++) {
        const q = i * PASSO_FUNDO_LEGENDA;
        const img = emBroll(q) ? deBroll.get(q) : imagem(i);
        if (img) out.push(img);
      }
      // Frase mais curta que o passo: o quadro amostrado mais perto do meio dela.
      if (!out.length && quadros.length) {
        const i = Math.min(quadros.length - 1, Math.round((q0 + q1) / 2 / PASSO_FUNDO_LEGENDA));
        const q = i * PASSO_FUNDO_LEGENDA;
        const img = emBroll(q) ? deBroll.get(q) : imagem(i);
        if (img) out.push(img);
      }
      return out;
    },
  };
}

/** Fundo da legenda com acesso ao quadro do vídeo base (sem o B-roll), para compor o layout. */
type FundoComBase = FundoLegenda & { base: (q: number) => Uint8Array | null };

/**
 * Fundo da legenda com o layout do vídeo (V05): nos quadros fora da tela cheia, a tela composta
 * em cinza (o fundo do estilo e as cópias do vídeo base, `cinzaComLayout`). Nos trechos cobertos
 * por um extra ou uma cena em tela cheia fica o que já havia (no PIP, com a janelinha por cima).
 */
export function fundoComLayout(f: FundoComBase, plano: PlanoLayout, ease: (x: number) => number, cinzaFundo: number, cobertos: readonly [number, number][]): FundoLegenda {
  const P = PASSO_FUNDO_LEGENDA;
  const dims = { largura: f.largura, altura: f.altura };
  const em = (q: number): readonly Uint8Array[] => {
    const orig = f.amostras(q, q + 1);
    const g = quadroLayout(plano, q, ease);
    const b = f.base(q);
    if (!g || !b || !orig.length || (g.segmento.estado.layout === 'tela-cheia' && !g.emTransicao)) return orig;
    if (cobertos.some(([a, z]) => q >= a && q < z)) return g.segmento.estado.layout === 'pip' ? [cinzaComLayout(b, dims, g, cinzaFundo, orig[0])] : orig;
    return [cinzaComLayout(b, dims, g, cinzaFundo)];
  };
  return {
    largura: f.largura,
    altura: f.altura,
    amostras(q0, q1) {
      const out: Uint8Array[] = [];
      for (let q = Math.ceil(q0 / P) * P; q < q1; q += P) out.push(...em(q));
      if (!out.length) return em(Math.round((q0 + q1) / 2 / P) * P);
      return out;
    },
  };
}

/** Partes de [a, b) fora dos intervalos dados. */
/**
 * O bloco ocupa a área livre de um layout (V05)? Sim para os blocos sobrepostos de zona fixa
 * (cards, listas, gancho, ênfase, CTA...). Não para câmera, tela cheia, os que seguem o rosto
 * (callout, `ancorado-rosto`), os que dependem da máscara da pessoa (texto atrás da pessoa) e a
 * barra de progresso (um filete que atravessa o vídeo) e o carimbo de prancha (V28, selo no canto).
 */
export function ocupaAreaLivre(e: Pick<EventoResolvido, 'camadaFinal' | 'zonaFinal' | 'usaRastreamento' | 'bloco'>): boolean {
  if (e.camadaFinal !== 'sobreposto') return false;
  if (e.zonaFinal === 'ancorado-rosto' || e.zonaFinal === 'tela-cheia') return false;
  if (e.usaRastreamento === 'mascara') return false;
  // V24: o canto "fls. NN" da folha-dos-autos é ambiente, como a barra (não abre a janela).
  // V28: o carimbo de prancha é um selo no canto, sobre o vídeo (não abre o layout do estilo).
  return e.bloco !== 'barra-progresso' && e.bloco !== 'folha-dos-autos' && e.bloco !== 'carimbo-prancha';
}

/** A colagem (V09) cobre a tela no quadro `q`? Sim com o vídeo em tela cheia ou em grade (layouts sem área livre). */
export function colagemCobreNoLayout(segs: readonly { q0: number; q1: number; trecho: { layout: NomeLayout } }[], q: number): boolean {
  const s = segs.find((x) => q >= x.q0 && q < x.q1) ?? segs.at(-1);
  const l = s?.trecho.layout ?? 'tela-cheia';
  return l === 'tela-cheia' || l === 'grade';
}

export function subtrairIntervalos([a, b]: readonly [number, number], fora: readonly (readonly [number, number])[]): [number, number][] {
  let partes: [number, number][] = [[a, b]];
  for (const [x, y] of fora) {
    partes = partes.flatMap(([p, q]): [number, number][] => (y <= p || x >= q ? [[p, q]] : [...(x > p ? [[p, x] as [number, number]] : []), ...(y < q ? [[y, q] as [number, number]] : [])]));
  }
  return partes.filter(([p, q]) => q > p);
}

/**
 * Trechos em que algo cobre a tela inteira e vira o fundo da legenda, além do B-roll: prints
 * em tela cheia e cenas ou blocos em tela cheia (menos as transições, como o flash, que duram
 * um instante e não são fundo de leitura).
 */
export function trechosFundoComposto(
  plano: { eventos: readonly Pick<EventoResolvido, 'id' | 'camadaFinal' | 'def' | 'quadros'>[]; extras: readonly Pick<ExtraResolvido, 'id' | 'tipo' | 'modo' | 'quadros'>[] },
  /** Colagem (V09): as que cobrem a tela (fundo do estilo); padrão: todas. As da área livre ficam sobre o vídeo e o fundo é o dele. */
  colagemCobre: (id: string) => boolean = () => true,
): { id: string; tipo: 'print' | 'cena' | 'colagem'; quadros: [number, number] }[] {
  const out: { id: string; tipo: 'print' | 'cena' | 'colagem'; quadros: [number, number] }[] = [];
  for (const x of plano.extras) if (x.tipo === 'print' && x.modo === 'tela_cheia') out.push({ id: x.id, tipo: 'print', quadros: x.quadros });
  for (const x of plano.extras) if (ehModoColagem(x.modo) && colagemCobre(x.id)) out.push({ id: x.id, tipo: 'colagem', quadros: x.quadros });
  for (const e of plano.eventos) if (e.camadaFinal === 'tela_cheia' && e.def?.funcao !== 'transicao') out.push({ id: e.id, tipo: 'cena', quadros: e.quadros });
  return out.sort((a, b) => a.quadros[0] - b.quadros[0]);
}

/** O fundo da legenda com as fotos do fundo composto (`fotografarComposicao`) nos trechos de print ou cena em tela cheia. */
export function comFundoComposto(f: FundoLegenda, trechos: readonly [number, number][], imagens: ReadonlyMap<number, Uint8Array>): FundoLegenda {
  if (!trechos.length) return f;
  const P = PASSO_FUNDO_LEGENDA;
  const dentro = (q: number) => trechos.some(([a, b]) => q >= a && q < b);
  const em = (q: number): readonly Uint8Array[] => {
    if (!dentro(q)) return f.amostras(q, q + 1);
    const img = imagens.get(q);
    return img ? [img] : [];
  };
  return {
    largura: f.largura,
    altura: f.altura,
    amostras(q0, q1) {
      const out: Uint8Array[] = [];
      for (let q = Math.ceil(q0 / P) * P; q < q1; q += P) out.push(...em(q));
      if (!out.length) {
        // Frase mais curta que o passo: o quadro amostrado mais perto do meio dela.
        const q = Math.round((q0 + q1) / 2 / P) * P;
        return dentro(q) ? em(q) : f.amostras(q0, q1);
      }
      return out;
    },
  };
}

const ARQUIVO_FUNDO_COMPOSTO = 'fundo-composto.cinza';

/**
 * Fotos do fundo composto (prints e cenas em tela cheia) nos quadros do fundo da legenda
 * (um a cada `PASSO_FUNDO_LEGENDA`), sem a legenda, em cinza `DIMS_FUNDO_LEGENDA`. Guardadas em
 * `trabalho/composicao/` pela chave da página (o index sem a legenda, os blocos e os extras).
 */
async function fundoComposto(
  pasta: string,
  comp: string,
  trechos: readonly { quadros: [number, number] }[],
  html: string,
  manifesto: Manifesto,
  arqManifesto: string,
  progresso: (m: string) => void,
): Promise<{ imagens: Map<number, Uint8Array>; tempoS: number }> {
  const t0 = performance.now();
  const P = PASSO_FUNDO_LEGENDA;
  const qs: number[] = [];
  for (const { quadros: [a, b] } of trechos) for (let q = Math.ceil(a / P) * P; q < b; q += P) qs.push(q);
  const lista = [...new Set(qs)].sort((x, y) => x - y);
  const srcs = [...new Set([...html.matchAll(/(?:data-composition-src|src)="([^"]+)"/g)].map((m) => m[1]!))].sort();
  const ids = srcs.map((s) => {
    const arq = join(comp, ...s.split('/'));
    if (!existsSync(arq)) return [s, null];
    return [s, s.endsWith('.html') ? sha(readFileSync(arq, 'utf8')) : idArquivo(arq)];
  });
  const chave = sha({ v: VERSAO_CACHE, html, ids, lista, dims: DIMS_FUNDO_LEGENDA });
  const { largura, altura } = DIMS_FUNDO_LEGENDA;
  const tam = largura * altura;
  const trabalho = join(pasta, ...PASTA_TRABALHO_COMPOSICAO.split('/'));
  const arq = join(trabalho, ARQUIVO_FUNDO_COMPOSTO);
  const m = manifesto.fundoComposto;
  const imagens = new Map<number, Uint8Array>();
  if (m && m.chave === chave && existsSync(arq) && statSync(arq).size === m.quadros.length * tam) {
    const dados = new Uint8Array(readFileSync(arq));
    m.quadros.forEach((q, i) => imagens.set(q, dados.subarray(i * tam, (i + 1) * tam)));
    return { imagens, tempoS: 0 };
  }
  progresso(`Fotografando o fundo dos prints e cenas em tela cheia (${lista.length} quadros)...`);
  const fotos = await fotografarComposicao(comp, join(trabalho, 'fundo-composto'), lista, DIMS_FUNDO_LEGENDA, { html });
  rmSync(join(trabalho, 'fundo-composto'), { recursive: true, force: true });
  const feitos = lista.filter((q) => fotos.has(q));
  const dados = new Uint8Array(feitos.length * tam);
  feitos.forEach((q, i) => {
    dados.set(fotos.get(q)!, i * tam);
    imagens.set(q, dados.subarray(i * tam, (i + 1) * tam));
  });
  mkdirSync(trabalho, { recursive: true });
  writeFileSync(arq, dados);
  manifesto.fundoComposto = { chave, arquivo: ARQUIVO_FUNDO_COMPOSTO, largura, altura, quadros: feitos };
  gravarJson(arqManifesto, manifesto);
  return { imagens, tempoS: (performance.now() - t0) / 1000 };
}

async function ffmpeg(args: string[], timeoutMs: number, contexto: string): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { timeoutMs });
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('ffmpeg-falhou', `O ffmpeg falhou ao gerar ${contexto}${r.sinal ? ` (encerrado: ${r.sinal}, limite de ${Math.round(timeoutMs / 1000)} s)` : ''}.`, {
      detalhes: { stderr: r.stderr.slice(-2000) },
    });
  }
}

/** Vídeo base: os trechos da timeline em sequência, quadro a quadro, sem áudio. */
async function gerarBase(trechos: readonly TrechoMidia[], destino: string): Promise<void> {
  const entradas: string[] = [];
  const filtros: string[] = [];
  trechos.forEach((x, i) => {
    const n = x.edQ1 - x.edQ0;
    entradas.push('-ss', ssQuadro(x.midiaQ), '-t', ((n + 2) / FPS).toFixed(5), '-i', x.video);
    filtros.push(`[${i}:v]trim=end_frame=${n},setpts=PTS-STARTPTS[v${i}]`);
  });
  const n = trechos.length;
  filtros.push(n > 1 ? `${trechos.map((_, i) => `[v${i}]`).join('')}concat=n=${n}:v=1:a=0,format=yuv420p[v]` : '[v0]format=yuv420p[v]');
  const total = trechos.reduce((s, x) => s + x.edQ1 - x.edQ0, 0);
  const tmp = destino + '.tmp.mp4';
  await ffmpeg(
    [
      ...entradas,
      '-filter_complex', filtros.join(';'),
      '-map', '[v]', '-an', '-r', String(FPS), '-frames:v', String(total),
      ...CODIFICACAO_BASE,
      '-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709', '-color_range', 'tv',
      '-movflags', '+faststart', tmp,
    ],
    Math.max(180_000, (total / FPS) * 4000),
    'o vídeo base',
  );
  rmSync(destino, { force: true });
  linkSync(tmp, destino);
  rmSync(tmp, { force: true });
}

/**
 * Entradas e grafo do ffmpeg do áudio da timeline: os trechos em sequência, com
 * fade de `crossfade_ms` em cada junção (sem sobrepor), a 48 kHz estéreo no
 * formato de amostra dado. A saída do grafo é `[a]`. Também usado pela mixagem (T17).
 */
export function grafoAudioTimeline(trechos: readonly TrechoMidia[], tl: Pick<Timeline, 'trechos' | 'crossfade_ms'>, formato: 's16' | 'flt' = 's16'): { entradas: string[]; filtros: string[] } {
  const entradas: string[] = [];
  const filtros: string[] = [];
  const n = trechos.length;
  trechos.forEach((x, i) => {
    const q = x.edQ1 - x.edQ0;
    const amostras = q * 1600; // 48000 / 30
    const dur = q / FPS;
    const cf = (tl.trechos[i]?.crossfade_ms ?? tl.crossfade_ms ?? 0) / 1000;
    entradas.push('-ss', (x.midiaQ / FPS).toFixed(6), '-t', (dur + 0.2).toFixed(5), '-i', x.video);
    const fades: string[] = [];
    if (cf > 0 && i > 0) fades.push(`afade=t=in:st=0:d=${cf}`);
    if (cf > 0 && i < n - 1) fades.push(`afade=t=out:st=${(dur - cf).toFixed(6)}:d=${cf}`);
    filtros.push(`[${i}:a]aresample=48000,aformat=sample_fmts=${formato}:channel_layouts=stereo,atrim=end_sample=${amostras},asetpts=PTS-STARTPTS${fades.length ? ',' + fades.join(',') : ''}[a${i}]`);
  });
  filtros.push(n > 1 ? `${trechos.map((_, i) => `[a${i}]`).join('')}concat=n=${n}:v=0:a=1[a]` : '[a0]anull[a]');
  return { entradas, filtros };
}

/** Áudio da timeline: os trechos em sequência, com fade de `crossfade_ms` em cada junção (sem sobrepor). */
async function gerarAudioTimeline(trechos: readonly TrechoMidia[], tl: Timeline, destino: string): Promise<void> {
  const { entradas, filtros } = grafoAudioTimeline(trechos, tl);
  const tmp = destino + '.tmp.wav';
  await ffmpeg([...entradas, '-filter_complex', filtros.join(';'), '-map', '[a]', '-c:a', 'pcm_s16le', '-ar', '48000', '-ac', '2', tmp], 180_000, 'o áudio da timeline');
  rmSync(destino, { force: true });
  linkSync(tmp, destino);
  rmSync(tmp, { force: true });
}

/** Segmentos de mídia (vídeo e máscara) que formam os quadros [q0, q1) da edição. */
export function segmentosDaEdicao(trechos: readonly TrechoMidia[], q0: number, q1: number): (SegmentoRecorte & { clipe: string })[] {
  const out: (SegmentoRecorte & { clipe: string })[] = [];
  for (const x of trechos) {
    const a = Math.max(q0, x.edQ0);
    const b = Math.min(q1, x.edQ1);
    if (b <= a) continue;
    if (!x.mascara) return [];
    out.push({ clipe: x.clipe, video: x.video, mascara: x.mascara, midia: (x.midiaQ + (a - x.edQ0) - 0.25) / FPS, quadros: b - a });
  }
  return out;
}

async function duracaoMidia(arquivo: string): Promise<number> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', arquivo], { timeoutMs: 30_000 });
  const d = parseFloat(r.stdout.trim());
  if (r.codigo !== 0 || !Number.isFinite(d)) throw new ErroSeuEditor('extra-ilegivel', `Não consegui ler a duração de ${arquivo}.`, { detalhes: { stderr: r.stderr.slice(-500) } });
  return d;
}

async function dimensoesImagem(arquivo: string): Promise<{ w: number; h: number }> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height', '-of', 'csv=p=0', arquivo], { timeoutMs: 30_000 });
  const [w, h] = r.stdout.trim().split(',').map(Number);
  if (r.codigo !== 0 || !w || !h) throw new ErroSeuEditor('extra-ilegivel', `Não consegui ler a imagem ${arquivo}.`, { detalhes: { stderr: r.stderr.slice(-500) } });
  return { w, h };
}

/**
 * Pixels em cinza de um print, ou do quadro `t` (s) de um vídeo (V09: o destaque e o zoom da
 * colagem acham as linhas de texto e não cortam letra na borda).
 */
async function cinzaDaImagem(arquivo: string, w: number, h: number, t: number | null = null): Promise<ImagemCinza | null> {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-cinza-'));
  try {
    const saida = join(tmp, 'cinza.raw');
    const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...(t !== null ? ['-ss', t.toFixed(3)] : []), '-i', arquivo, '-frames:v', '1', '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', saida], { timeoutMs: 60_000 });
    if (r.codigo !== 0 || !existsSync(saida)) return null;
    const px = new Uint8Array(readFileSync(saida));
    return px.length === w * h ? { largura: w, altura: h, px } : null;
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------ montagem

export type OpcoesCompor = {
  /** Estilo (id ou caminho); padrão: o do plano, ou dinamico-creator. */
  estilo?: string;
  /** perfil.md com a marca; padrão: `<Seu Editor>/perfil.md` se existir. */
  perfil?: string | null;
  /** aprendizado.md (T19); padrão: o da pasta Seu Editor, se existir; `null` ignora. */
  aprendizado?: string | null;
  /** Roda `hyperframes lint` no fim (padrão: sim). */
  lint?: boolean;
  aoProgresso?: (mensagem: string) => void;
};

export type InstanciaMontada = {
  id: string;
  tipo: 'bloco' | 'cena' | 'extra' | 'legenda';
  bloco: string | null;
  nivel: 1 | 2 | 3 | null;
  inicio: number;
  fim: number;
  zona: string | null;
  z: number;
  arquivo: string;
  /** Nível 2: a cópia já existia e foi mantida. */
  preservado?: boolean;
  rastreamento?: { ok: boolean; codigo: string | null };
};

export type DadosCompor = {
  projeto: string;
  pasta: string;
  composicao: string;
  index: string;
  plano: string;
  duracaoS: number;
  quadros: number;
  estilo: string;
  perfil: string | null;
  audio: { origem: 'audio-final' | 'timeline'; arquivo: string };
  instancias: InstanciaMontada[];
  legenda: { tipo: TipoLegenda; frases: number; desvios: number; semSaida: number; ocultas: NonNullable<PlanoLegenda['ocultas']>; avisos: PlanoLegenda['avisos'] } | null;
  /**
   * Preferências do `aprendizado.md` que mudaram o visual e a legenda neste compor (como o
   * `dados.aprendizado` do `mixar` para o áudio): id, valor efetivo e o valor do estilo.
   */
  aprendizado: { id: string; valor: ValorAprendizado; anterior: unknown }[];
  /** Reforço de legibilidade decidido para os blocos de texto com `fundo: "auto"`. */
  reforcos?: { evento: string; bloco: string; contrasteEstimado: number | null; fundo: 'tarja' | 'nenhum' }[];
  /** Layout do vídeo (V05), só quando algum trecho sai da tela cheia. */
  layout?: { padrao: NomeLayout; segmentos: { inicio: number; fim: number; layout: NomeLayout; origem: 'plano' | 'padrao'; transicaoS: number; enquadramento: PlanoLayout['segmentos'][number]['enquadramento'] }[] };
  /** Colagem do material de apoio (V09): modo, onde ficou (cobrindo a tela ou na área livre) e a leitura. */
  colagem?: { id: string; modo: string; moldura: string | null; cobre: boolean; inicio: number; fim: number; ocupada: Caixa; leitura: number | null; itens: number }[];
  /** Ritmo (V11): eventos visuais por minuto e por camada, contra a meta do nível de densidade. */
  densidade: ResumoDensidade;
  /** Looks de cor por trecho (V06): no filtro do Chrome, sem refazer o vídeo base. */
  looks?: { trechos: { inicio: number; fim: number; look: string; cor: string | null; transicao: 'animada' | 'seca' }[]; trocasDeFiltro: number };
  reaproveitados: { base: boolean; audio: boolean; pessoa: { arquivo: string; reaproveitado: boolean }[] };
  lint: { ok: boolean; erros: number; avisos: number; achados: { codigo: string; severidade: string; mensagem: string }[] } | null;
  tempos: { totalS: number; baseS: number; audioS: number; pessoaS: number; fundoCompostoS: number; lintS: number };
};

export type ResultadoCompor = { dados: DadosCompor; avisos: Mensagem[] };

/** Monta (ou atualiza) `projetos/<p>/composicao/` a partir da timeline e do `decupagem.json`. */
export async function comporProjeto(pasta: string, opcoes: OpcoesCompor = {}): Promise<ResultadoCompor> {
  const t0 = performance.now();
  const progresso = opcoes.aoProgresso ?? (() => {});
  const projeto = lerProjeto(pasta);
  const tl = lerTimeline(pasta, projeto);
  const catalogo = lerCatalogoMotion();
  const arqDecupagem = join(pasta, ARQUIVO_DECUPAGEM);
  const v = validarDecupagem(lerJsonDecupagem(arqDecupagem), { catalogo, duracaoS: tl.duracaoS, pastaProjeto: pasta, palavras: tl.transcricao.palavras });
  if (!v.plano) throw erroDecupagemInvalida(arqDecupagem, v.problemas);
  const plano = v.plano;
  const avisos: Mensagem[] = [...v.avisos];
  escreverSeMudou(join(pasta, ARQUIVO_PLANO), gerarPlanoMd(plano, { projeto: projeto.pasta, duracaoS: tl.duracaoS }));

  // Estilo e marca.
  const perfilPadrao = join(pastaSeuEditor(), 'perfil.md');
  const perfil = opcoes.perfil !== undefined ? opcoes.perfil : existsSync(perfilPadrao) ? perfilPadrao : null;
  const estilo: EstiloComposicao = estiloParaComposicao(opcoes.estilo ?? plano.estilo, perfil, { aprendizado: opcoes.aprendizado });
  avisos.push(...estilo.avisos);
  const tk: Tokens = new Map(variaveisCss(estilo.estilo, estilo.marca).map((x) => [x.nome, x.valor]));

  const comp = join(pasta, PASTA_COMPOSICAO);
  const assets = join(comp, 'assets');
  const arqManifesto = join(pasta, ...PASTA_TRABALHO_COMPOSICAO.split('/'), 'manifesto.json');
  const manifesto = lerManifesto(arqManifesto);
  mkdirSync(assets, { recursive: true });
  const quadros = Math.round(tl.duracaoS * FPS);
  const duracaoS = q2s(quadros);

  // Rastreamento.
  const rostos: Record<string, ArquivoRosto> = {};
  for (const c of projeto.clipes) {
    const r = rostoDoClipe(pasta, c);
    if (r) rostos[c.id] = r;
  }
  const usados = [...new Set(tl.trechos.map((x) => x.clipe))];
  const semRosto = usados.filter((c) => !rostos[c]);
  if (semRosto.length && plano.eventos.some((e) => e.usaRastreamento)) {
    avisos.push({
      codigo: 'sem-rastreamento',
      mensagem: `Sem rastreamento em ${semRosto.join(', ')}: punch-in, blocos que seguem o rosto e o desvio da legenda não funcionam nesses trechos.`,
      dica: `Rode \`seueditor rastrear --projeto ${projeto.pasta}\`.`,
    });
  }
  const trechos = trechosMidia(pasta, projeto, tl);
  const comMascara = trechos.every((x) => x.mascara);

  // Layout do vídeo (V05): o do plano, senão o do estilo. Só tela cheia = a composição da v1.
  // O `layout.padrao` do plano vale no vídeo todo (o agente pediu). O `layout_padrao` do estilo só
  // vale onde um bloco ocupa a área livre (trechosDoEstilo); no resto, tela cheia.
  const layoutDoEstilo: NomeLayout = LAYOUT_DO_ESTILO[estilo.estilo.camera_e_legenda.layout_padrao ?? 'tela-cheia'] ?? 'tela-cheia';
  const padraoLayout: NomeLayout = plano.layout?.padrao ?? 'tela-cheia';
  const trechosPlano = plano.layout?.trechos ?? [];
  const trechosEstilo = plano.layout?.padrao
    ? []
    : trechosDoEstilo(
        [
          ...plano.eventos.filter((e) => ocupaAreaLivre(e)).map((e) => e.quadros),
          ...plano.extras.filter((x) => x.modo === 'sobreposto').map((x) => x.quadros),
        ],
        layoutDoEstilo,
        trechosPlano,
        quadros,
        { transicaoQ: quadrosTransicao(tk, Infinity) },
      );
  const segsLayout = segmentosDoPlano([...trechosPlano, ...trechosEstilo], padraoLayout, quadros);
  const algumLayout = segsLayout.some((x) => x.trecho.layout !== 'tela-cheia');
  // No PIP a pessoa aparece por cima dos extras em tela cheia: o rosto continua lá.
  const pips = segsLayout.filter((x) => x.trecho.layout === 'pip').map((x) => [x.q0, x.q1] as [number, number]);
  // Colagem (V09): cobre a tela num trecho em tela cheia (ou grade); com layout de área livre, fica nela.
  const colagemCobre = new Map(plano.extras.filter((x) => ehModoColagem(x.modo)).map((x) => [x.id, colagemCobreNoLayout(segsLayout, x.quadros[0])]));
  // V10: uma cena sob medida em tela cheia cobre a pessoa como um print (sem rosto para desviar).
  const telaCheia = [
    ...plano.extras.filter((x) => x.modo === 'tela_cheia' || colagemCobre.get(x.id) === true).flatMap((x) => subtrairIntervalos(x.quadros, pips)),
    ...plano.eventos.filter((e) => e.nivel === 3 && e.camadaFinal === 'tela_cheia').flatMap((e) => subtrairIntervalos(e.quadros, pips)),
  ];
  const rostoOriginal = montarRostoEdicao(tl, rostos, telaCheia, comMascara, algumLayout ? quadrosDeLayout(segsLayout, quadrosTransicao(tk, Infinity)) : []);
  const planoLayout: PlanoLayout = resolverLayouts(segsLayout, padraoLayout, rostoOriginal, tk);
  const easeLayout = easingLayout(tk);
  // Ritmo (V11): densidade do plano contra a meta do nível (o QA repete a conta com as mesmas regras).
  // Os punch-ins que a composição tira (fora da tela cheia) não contam.
  const foraDaTela = planoLayout.ativo ? camerasForaDaTelaCheia(plano.eventos, planoLayout.segmentos) : new Set<string>();
  // V12: o `mixar` não toca os SFX dos eventos que a composição tira (punch-in, efeito V07 e
  // transição na imagem fora da tela cheia). Vai para um arquivo, com os quadros de cada um.
  gravarJson(join(pasta, ARQUIVO_EVENTOS_FORA), {
    versao: 1,
    eventos: plano.eventos.filter((e) => foraDaTela.has(e.id)).map((e) => ({ id: e.id, bloco: e.bloco ?? null, quadros: e.quadros })),
  } satisfies EventosForaDaTela);
  const densidade = analisarDensidade(
    eventosDensidade(plano, catalogo, {
      layoutEstilo: layoutDoEstilo,
      descartados: planoLayout.ativo ? foraDaTela : undefined,
      brollPorFrase: estilo.estilo.gravacao?.broll_por_frase === true,
      movimento: estilo.estilo.movimento,
    }),
    tl.duracaoS,
    metaDensidade(estilo.estilo.movimento.ritmo.densidade, plano.ritmo),
    // V30: as pausas que o corte manteve não são "parado" (só com `movimento.respiracao`).
    { pausas: pausasPreservadas(estilo.estilo.movimento, tl.transcricao.palavras, estilo.estilo.cortes.silencio_min_ms) },
  );
  for (const i of densidade.itens.filter((x) => x.estado !== 'ok')) {
    avisos.push({ codigo: i.regra, mensagem: i.mensagem, ...(i.dica ? { dica: i.dica } : {}), detalhes: { estado: i.estado, ...(i.instancia ? { evento: i.instancia } : {}) } });
  }
  // Rosto na tela (contrato 2.5): passa pela cópia 1 do layout. É o que os blocos, a legenda e o QA usam.
  const rosto = rostoOriginal && planoLayout.ativo ? rostoNaTela(rostoOriginal, planoLayout, easeLayout) : rostoOriginal;
  /** Zona em px no quadro `q` (a `area-livre` vem do layout). */
  const caixaZona = (nome: string, q: number): Caixa | null => (nome === 'area-livre' ? areaLivreEm(planoLayout, q) ?? zonaPx('terco-superior', tk) : zonaPx(nome, tk));
  const zonasExtras = new Map<string, string>();
  if (planoLayout.ativo) {
    // Fora da tela cheia: um segmento em layout, ou a transição que leva à tela cheia.
    const foraDaTelaCheia = (q0: number, q1: number) =>
      planoLayout.segmentos.some((x) => (x.estado.layout !== 'tela-cheia' ? x.q0 < q1 && q0 < x.q1 : x.q0 < q1 && q0 < x.q0 + x.transicaoQ));
    // Punch-in só na tela cheia: num layout, o vídeo já está recortado e a câmera brigaria com ele.
    const semCamera = plano.eventos.filter((e) => e.camadaFinal === 'camera' && foraDaTelaCheia(e.quadros[0], e.quadros[1]));
    for (const e of semCamera) {
      avisos.push({
        codigo: 'camera-fora-da-tela-cheia',
        mensagem: `${e.id} (${e.bloco}) cai num trecho com o vídeo em layout (${segmentoEm(planoLayout, e.quadros[0])?.estado.layout}): o punch-in só vale na tela cheia e ficou de fora.`,
        dica: 'Mova o punch-in para um trecho em tela-cheia ou tire-o do plano.',
        detalhes: { evento: e.id },
      });
    }
    plano.eventos = plano.eventos.filter((e) => !semCamera.includes(e));
    // V07 (decisão provisória): os efeitos com recorte e o HUD só valem na tela cheia; num layout
    // o vídeo já é um elemento recortado e o efeito brigaria com ele.
    const v07 = BLOCOS_V07 as readonly string[];
    const foraV07 = plano.eventos.filter((e) => !!e.bloco && v07.includes(e.bloco) && foraDaTelaCheia(e.quadros[0], e.quadros[1]));
    for (const e of foraV07) {
      avisos.push({
        codigo: 'efeito-fora-da-tela-cheia',
        mensagem: `${e.id} (${e.bloco}) cai num trecho com o vídeo em layout (${segmentoEm(planoLayout, e.quadros[0])?.estado.layout}): os efeitos com recorte e o HUD só valem na tela cheia e ficaram de fora.`,
        dica: 'Mova o efeito para um trecho em tela-cheia ou tire-o do plano.',
        detalhes: { evento: e.id },
      });
    }
    plano.eventos = plano.eventos.filter((e) => !foraV07.includes(e));
    // V11: as transições que mexem na imagem do vídeo (zoom, borrão) quase não aparecem com o vídeo
    // recortado num layout: só valem na tela cheia, como o punch-in.
    const foraTransicao = plano.eventos.filter((e) => !!e.bloco && (TRANSICOES_SO_TELA_CHEIA as readonly string[]).includes(e.bloco) && foraDaTelaCheia(e.quadros[0], e.quadros[1]));
    for (const e of foraTransicao) {
      avisos.push({
        codigo: 'transicao-fora-da-tela-cheia',
        mensagem: `${e.id} (${e.bloco}) cai ${segmentoEm(planoLayout, e.quadros[0])?.estado.layout === 'tela-cheia' ? 'na volta de um layout para a tela cheia' : `num trecho com o vídeo em layout (${segmentoEm(planoLayout, e.quadros[0])?.estado.layout})`}: essa transição mexe na imagem da pessoa e quase não aparece fora da tela cheia, então ficou de fora.`,
        dica: 'Mova a transição para um corte em tela-cheia ou troque por flash-transicao, glitch-rgb ou rasgo-papel.',
        detalhes: { evento: e.id },
      });
    }
    plano.eventos = plano.eventos.filter((e) => !foraTransicao.includes(e));
    // V11: área livre de um trecho de layout do plano sem bloco por mais que a folga (0,3 s).
    const ocupam: [number, number][] = [
      ...plano.eventos.filter((e) => ocupaAreaLivre(e)).map((e) => e.quadros),
      ...plano.extras.filter((x) => x.modo === 'sobreposto' || (ehModoColagem(x.modo) && colagemCobre.get(x.id) === false)).map((x) => x.quadros),
    ];
    for (const seg of planoLayout.segmentos) {
      if (!seg.estado.areaLivre || !(LAYOUTS_COM_AREA_LIVRE as readonly string[]).includes(seg.estado.layout)) continue;
      const vazios = vaziosNaAreaLivre([seg.q0, seg.q1], ocupam);
      if (!vazios.length) continue;
      const fmt = (q: number) => (q / FPS).toFixed(2).replace('.', ',');
      avisos.push({
        codigo: 'layout-area-vazia',
        mensagem: `O trecho ${seg.estado.layout} de ${fmt(seg.q0)} a ${fmt(seg.q1)} s deixa a área livre sem bloco em ${vazios.map(([a, b]) => `${fmt(a)}–${fmt(b)} s`).join(', ')}: layout dividido com metade vazia não ajuda a contar a fala.`,
        dica: 'Faça o trecho de layout começar e acabar com o bloco (até 0,3 s de folga), ou divida-o e volte para tela-cheia no buraco.',
        detalhes: { inicio: seg.q0 / FPS, fim: seg.q1 / FPS, layout: seg.estado.layout, vazios: vazios.map(([a, b]) => [a / FPS, b / FPS]) },
      });
    }
    // Blocos de zona fixa: num layout, vão para a área livre (a não ser que a zona pedida não cubra o vídeo).
    const zonaNoLayout = (id: string, zonaPedida: string | null, zonaFinal: string, q: number): string => {
      const seg = segmentoEm(planoLayout, q);
      if (!seg || seg.estado.layout === 'tela-cheia') return zonaFinal;
      const c = zonaPx(zonaFinal, tk);
      const cobre = !!c && seg.estado.copias.some((j) => c.x < j.tela.x + j.tela.w && j.tela.x < c.x + c.w && c.y < j.tela.y + j.tela.h && j.tela.y < c.y + c.h);
      if (zonaPedida !== null && !cobre) return zonaFinal;
      if (!seg.estado.areaLivre) return zonaFinal;
      if (zonaPedida !== null) {
        avisos.push({
          codigo: 'zona-trocada-pelo-layout',
          mensagem: `${id}: a zona "${zonaPedida}" cobre o vídeo no layout ${seg.estado.layout}; o bloco foi para a área livre.`,
          dica: 'Use "zona": null (a área livre do layout) ou outra zona fora do vídeo.',
          detalhes: { evento: id, layout: seg.estado.layout },
        });
      }
      return 'area-livre';
    };
    for (const e of plano.eventos) {
      if (e.camadaFinal !== 'sobreposto' || e.zonaFinal === 'ancorado-rosto' || e.zonaFinal === 'tela-cheia') continue;
      e.zonaFinal = zonaNoLayout(e.id, e.zona, e.zonaFinal, e.quadros[0]) as typeof e.zonaFinal;
      const a = segmentoEm(planoLayout, e.quadros[0])!;
      const b = segmentoEm(planoLayout, e.quadros[1] - 1)!;
      if (a !== b && a.estado.layout !== b.estado.layout) {
        avisos.push({ codigo: 'bloco-cruza-layout', mensagem: `${e.id} começa em ${a.estado.layout} e termina em ${b.estado.layout}: a zona segue o layout do começo.`, dica: 'Alinhe o fim do bloco com a troca de layout.', detalhes: { evento: e.id } });
      }
    }
    for (const x of plano.extras) {
      if (x.modo === 'sobreposto') zonasExtras.set(x.id, zonaNoLayout(x.id, x.zona ?? null, x.zona ?? 'terco-superior', x.quadros[0]));
    }
    for (const sg of planoLayout.segmentos) {
      if (sg.enquadramento && sg.enquadramento.amostras > 0 && sg.enquadramento.fracao < MIN_ENQUADRAMENTO) {
        avisos.push({
          codigo: 'layout-rosto-cortado',
          mensagem: `No trecho ${(sg.q0 / FPS).toFixed(2)}–${(sg.q1 / FPS).toFixed(2)} s (${sg.estado.layout}) a cabeça fica inteira em só ${Math.round(sg.enquadramento.fracao * 100)}% dos quadros: a pessoa se mexe mais do que o recorte comporta.`,
          dica: 'Use janela ou tela-cheia nesse trecho, ou encurte o trecho.',
          detalhes: { inicio: sg.q0 / FPS, fim: sg.q1 / FPS, layout: sg.estado.layout, enquadramento: sg.enquadramento },
        });
      }
    }
  }
  // Looks de cor (V06): filtro SVG no Chrome, no embrulho de cada vídeo da pessoa. A cor de tinta e
  // flash vem do trecho, senão do estilo (`camera_e_legenda.looks`), senão o padrão do looks.ts.
  const looksEstilo = estilo.estilo.camera_e_legenda.looks;
  const corDoLook = (look: Look, pedida: string | undefined, onde: string): string | null => {
    if (look !== 'tinta' && look !== 'flash-cor') return null;
    const ref = pedida ?? (look === 'tinta' ? looksEstilo?.cor_tinta : looksEstilo?.cor_flash);
    if (!ref) return COR_PADRAO[look];
    const hex = ref.startsWith('#') ? (hexParaRgb(ref) ? ref.toUpperCase() : null) : corHex(resolverToken(tk, `--cor-${ref.replace(/_/g, '-')}`));
    if (hex) return hex;
    avisos.push({ codigo: 'look-cor-desconhecida', mensagem: `${onde}: a cor "${ref}" não existe no estilo; o ${look} usa ${COR_PADRAO[look]}.`, dica: 'Use o nome de uma cor do estilo (alerta, acento, acento_2...) ou #RRGGBB.' });
    return COR_PADRAO[look];
  };
  const trechosLook: (TrechoLookResolvido & { corHex: string | null })[] = (plano.looks ?? []).map((t, i) => ({ ...t, corHex: corDoLook(t.look, t.cor, `looks.trechos[${i}]`) }));
  const corTinta = corDoLook('tinta', undefined, 'estilo');
  const usosGrade = planoLayout.ativo ? planoLayout.segmentos.flatMap((x) => x.estado.looks.map((look) => ({ look: look as Look, cor: look === 'tinta' ? corTinta : null }))) : [];
  // V26: `looks.proteger: "comida"` limita os looks parciais nas cores da comida (só quando o estilo liga).
  const looksHtml: HtmlLooks | null = htmlLooks(trechosLook, quadros, { adiantoS: ADIANTO_S, usosGrade, ...(looksEstilo?.proteger === 'comida' ? { proteger: 'comida' as const } : {}) });
  const layoutHtml: HtmlLayout | null = planoLayout.ativo ? htmlLayout(planoLayout, tk, { trilhaRotulos: 80, adiantoS: ADIANTO_S, corTinta, grampo: estilo.estilo.camera_e_legenda.moldura_janela === 'grampo' }) : null;

  // Blocos com rastreamento: a mesma decisão do bloco no render (CONTRATO 2.13).
  const avaliacoes = new Map<string, ReturnType<typeof avaliarTrecho>>();
  for (const e of plano.eventos) {
    if (!e.usaRastreamento) continue;
    const ini = e.quadros[0] / FPS;
    const dur = (e.quadros[1] - e.quadros[0]) / FPS;
    const a = avaliarTrecho(rosto, ini, ini + dur, e.usaRastreamento);
    avaliacoes.set(e.id, a);
    if (!a.ok) {
      avisos.push({
        codigo: 'bloco-sem-rastreamento',
        mensagem: `${e.id} (${e.bloco}): ${a.mensagem} O bloco vai usar a versão segura.`,
        dica: 'Escolha outro trecho ou outro bloco, ou aceite o fallback.',
        detalhes: { instancia: e.id, bloco: e.bloco, motivo: a.codigo, medidas: a.medidas },
      });
    }
  }

  // Efeitos com máscara (V07): qualidade do recorte no trecho e contorno da pessoa. Com o recorte
  // ruim, o recorte não é gerado e o bloco cai na versão sem recorte (ou se desliga), com aviso.
  const efeitos: Record<string, { recorte: Pick<AvaliacaoRecorte, 'ok' | 'codigo' | 'mensagem'>; contorno?: ContornoTrecho }> = {};
  const recorteRuim = new Set<string>();
  {
    const eventosV07 = plano.eventos.filter((e) => ehBlocoRecorte(e.bloco));
    let gravacao: Map<string, string[]> | null = null;
    if (eventosV07.length) {
      gravacao = new Map();
      const arq = join(pasta, 'trabalho', 'gravacao.json');
      if (existsSync(arq)) {
        try {
          const g = JSON.parse(readFileSync(arq, 'utf8')) as { clipes?: { clipe: string; problemas?: string[] }[] };
          for (const c of g.clipes ?? []) gravacao.set(c.clipe, c.problemas ?? []);
        } catch {
          /* gravação ilegível: segue sem ela */
        }
      }
    }
    const porClipe = new Map(projeto.clipes.map((c) => [c.id, c]));
    const yLimite = (A_QUADRO - (parseFloat(resolverToken(tk, '--safe-base') ?? '') || 440)) / A_QUADRO;
    for (const e of eventosV07) {
      const segs = segmentosDaEdicao(trechos, e.quadros[0], e.quadros[1]);
      const rast = avaliacoes.get(e.id);
      let av: AvaliacaoRecorte;
      let quadrosMascara: Uint8Array[] = [];
      if (!segs.length) {
        av = avaliarRecorte({ ampliacao: null, problemasGravacao: [], resumo: null, fracaoComPessoa: null });
      } else {
        progresso(`Medindo o recorte da pessoa de ${e.id}...`);
        quadrosMascara = await lerMascaraDoTrecho(segs.map((x) => ({ mascara: x.mascara, midia: x.midia, quadros: x.quadros })));
        const ini = e.quadros[0] / FPS;
        const rostoTrecho = rostoOriginal ? { amostras: rostoOriginal.amostras.filter((a) => a.t >= ini - 0.2 && a.t <= e.quadros[1] / FPS + 0.2).map((a) => ({ ...a, t: a.t - ini })) } : null;
        const r = resumirTrecho(quadrosMascara, LIMIARES_RECORTE.largura, LIMIARES_RECORTE.altura, rostoTrecho);
        const clipes = [...new Set(segs.map((x) => x.clipe))];
        const amps = clipes.map((c) => ampliacaoDaFonte(porClipe.get(c)?.probe)).filter((x): x is number => x !== null);
        av = avaliarRecorte({
          ampliacao: amps.length ? Math.max(...amps) : null,
          problemasGravacao: clipes.flatMap((c) => gravacao?.get(c) ?? []),
          resumo: r.resumo,
          fracaoComPessoa: r.fracaoComPessoa,
        });
      }
      // O rastreamento do trecho (rosto e caixa da pessoa) também tem de servir.
      if (av.ok && rast && !rast.ok) av = { ...av, ok: false, codigo: 'mascara-ruim-no-trecho', mensagem: `O rastreamento do trecho falhou (${rast.codigo}).` };
      efeitos[e.id] = { recorte: { ok: av.ok, codigo: av.codigo, mensagem: av.mensagem } };
      if (!av.ok) {
        recorteRuim.add(e.id);
        const fallback = e.bloco === 'fundo-trocado' ? 'janela' : ehBlocoContorno(e.bloco) ? 'elipse-cabeca' : 'desligado';
        avisos.push({
          codigo: 'efeito-sem-recorte',
          mensagem: `${e.id} (${e.bloco}): ${av.mensagem} O efeito caiu na versão sem recorte (${fallback}).`,
          dica: 'Aceite a versão sem recorte, troque o efeito por um bloco sem máscara ou escolha outro trecho. Se o problema for a gravação, oriente o criador (guia de gravação).',
          detalhes: { instancia: e.id, bloco: e.bloco, motivo: av.codigo, fallback, medidas: av.medidas },
        });
        continue;
      }
      if (ehBlocoContorno(e.bloco)) {
        const c = contornosDoTrecho(quadrosMascara, LIMIARES_RECORTE.largura, LIMIARES_RECORTE.altura, { afastamento: AFASTAMENTO_PX[e.bloco!] ?? 16, yLimite });
        if (c && e.bloco === 'texto-contorno') {
          // Só o pedaço do caminho em que as letras não se encostam (rodada 2 do V07).
          const fonte = (parseFloat(resolverToken(tk, '--tamanho-corpo') ?? '') || 46) * 0.85;
          efeitos[e.id]!.contorno = aparaParaTexto(c, metricasLetra(fonte));
        } else if (c) efeitos[e.id]!.contorno = c;
      }
    }
  }

  // Arquivos caros, reaproveitados pela chave.
  const tempos = { totalS: 0, baseS: 0, audioS: 0, pessoaS: 0, fundoCompostoS: 0, lintS: 0 };
  const idsFontes = Object.fromEntries([...new Set(trechos.map((x) => x.video))].map((f) => [f, idArquivo(f)]));
  const chaveBase = sha({ v: VERSAO_CACHE, cod: CODIFICACAO_BASE.join(' '), trechos: trechos.map((x) => [x.video, x.midiaQ, x.edQ1 - x.edQ0]), idsFontes });
  const arqBase = join(assets, 'base.mp4');
  const reaproveitouBase = manifesto.base?.chave === chaveBase && existsSync(arqBase);
  if (!reaproveitouBase) {
    progresso(`Gerando o vídeo base (${trechos.length} trechos, ${duracaoS.toFixed(1)} s)...`);
    const t = performance.now();
    await gerarBase(trechos, arqBase);
    tempos.baseS = (performance.now() - t) / 1000;
    manifesto.base = { chave: chaveBase, arquivo: 'assets/base.mp4' };
    gravarJson(arqManifesto, manifesto);
  }
  // V26: as fotos da `foto-fita` (quadros congelados do vídeo editado, ou extras do usuário) em assets/imagens/.
  if (plano.eventos.some((e) => e.bloco === 'foto-fita')) {
    const r = await prepararFotosFita(plano.eventos, { pasta, assets, base: arqBase, duracaoS, ffmpeg: (args) => ffmpeg(args, 60_000, 'a foto da foto-fita'), ligar: ligarArquivo });
    avisos.push(...r.avisos);
  }
  // Fundo do vídeo (quadros do base em cinza), medido uma vez: legenda e reforço dos blocos de texto.
  let fundoMedido: Promise<FundoLegenda> | null = null;
  const obterFundo = () => {
    if (!fundoMedido) {
      progresso('Medindo o fundo do vídeo (legenda e blocos de texto)...');
      fundoMedido = fundoDaLegenda(pasta, { arquivo: arqBase, chave: chaveBase }, plano, quadros, manifesto, arqManifesto).then((f) =>
        planoLayout.ativo
          ? fundoComLayout(f, planoLayout, easeLayout, cinzaDeHex(corHex(resolverToken(tk, '--cor-fundo')) ?? '#0A0A0F'), [
              ...plano.extras.filter((x) => x.modo === 'tela_cheia').map((x) => x.quadros),
              ...plano.eventos.filter((e) => e.camadaFinal === 'tela_cheia' && e.def?.funcao !== 'transicao').map((e) => e.quadros),
            ])
          : f,
      );
    }
    return fundoMedido;
  };

  // Reforço de legibilidade dos blocos de texto sem fundo próprio (`fundo: "auto"` → tarja ou nenhum).
  const reforcos: NonNullable<DadosCompor['reforcos']> = [];
  for (const e of plano.eventos) {
    if (!e.bloco || !(TEXTO_DO_BLOCO[e.bloco] || REFORCO_SEM_FUNDO.has(e.bloco)) || !e.def?.parametros.fundo) continue;
    const pedido = typeof e.parametros.fundo === 'string' ? e.parametros.fundo : 'auto';
    if (pedido !== 'auto') continue;
    const ok = avaliacoes.get(e.id)?.ok ?? true;
    const caixa = e.bloco === 'texto-atras-pessoa' || (e.bloco && ALTURA_FORA_DO_ROSTO[e.bloco]) ? caixaDoBloco(e, tk, rosto, ok, caixaZona) : caixaZona(e.zonaFinal, e.quadros[0]);
    let decisao: DecisaoReforco = { contraste: null, fundo: 'nenhum' };
    if (caixa && caixa.w > 0 && caixa.h > 0) {
      const fundo = await obterFundo();
      const corTexto = e.bloco === 'texto-atras-pessoa' && e.parametros.cor === 'acento' ? '--cor-acento' : '--cor-texto';
      // V02: com o destaque em itálico (Editorial), o apoio da ênfase e o destaque do gancho ficam na
      // cor de acento: a tarja liga se qualquer uma das duas cores ficar sem contraste.
      const cores = [corTexto];
      if (resolverToken(tk, '--destaque-estilo') === 'italico' && (e.bloco === 'enfase-palavra' || e.bloco === 'gancho-cinetico')) cores.push('--cor-acento');
      if (e.bloco && BLOCOS_TEXTO_ACENTO.has(e.bloco)) cores.push('--cor-acento');
      const imagens = fundo.amostras(e.quadros[0], e.quadros[1]);
      for (const cor of cores) {
        const d = decidirReforco(imagens, fundo, caixa, {
          luminanciaTexto: luminanciaHex(resolverToken(tk, cor) ?? '#FFFFFF'),
          veu: veuProprio(e.bloco, ok),
          cinzaVeu: cinzaDeHex(corHex(resolverToken(tk, '--reforco-texto-cor')) ?? corHex(resolverToken(tk, '--cor-fundo')) ?? '#0A0A0F'),
          minimo: minimoReforco(estilo.estilo.tokens, e.bloco, e.parametros),
        });
        if (decisao.contraste === null || (d.contraste !== null && d.contraste < decisao.contraste)) decisao = { contraste: d.contraste, fundo: decisao.fundo };
        if (d.fundo === 'tarja') decisao = { contraste: decisao.contraste, fundo: 'tarja' };
      }
    }
    // V15: o estilo pode pedir a tarja sempre (Pop/Cor); a medida fica no relatório.
    if (estilo.estilo.tokens.reforco_texto?.modo === 'sempre') decisao = { contraste: decisao.contraste, fundo: 'tarja' };
    e.parametros = { ...e.parametros, fundo: decisao.fundo };
    reforcos.push({ evento: e.id, bloco: e.bloco, contrasteEstimado: decisao.contraste, fundo: decisao.fundo });
  }

  // Lousa (V29): as marcas dos blocos de giz (escrita, esquema, questão) saem da fala, se o plano não trouxe.
  for (const e of plano.eventos) {
    const m = preencherMarcasLousa(e, tl.transcricao.palavras);
    if (m) e.parametros = { ...e.parametros, ...m };
  }

  // Assinatura profissional (V20): o que o plano deixou vazio vem do perfil.md (nome, credencial)
  // e do estilo (aviso padrão).
  // V23: o carimbo-medico (Prontuário) recebe o mesmo preenchimento, com a especialidade à parte.
  if (plano.eventos.some((e) => e.bloco === 'assinatura-profissional' || e.bloco === 'carimbo-medico')) {
    const marcaPerfil = perfil ? lerPerfil(perfil).marca : null;
    const rc = estilo.estilo.regras_conteudo;
    for (const e of plano.eventos) {
      if (e.bloco !== 'assinatura-profissional' && e.bloco !== 'carimbo-medico') continue;
      const vazio = (k: string) => typeof e.parametros[k] !== 'string' || !String(e.parametros[k]).trim();
      const extra: Record<string, string> = {};
      if (e.bloco === 'carimbo-medico') {
        const cred = textoCredencial(marcaPerfil?.credencial);
        if (vazio('nome') && marcaPerfil?.nome) extra.nome = marcaPerfil.nome;
        if (vazio('credencial') && cred) extra.credencial = cred;
        if (vazio('especialidade') && marcaPerfil?.credencial?.especialidade) extra.especialidade = marcaPerfil.credencial.especialidade;
      } else if (e.parametros.modo === 'aviso') {
        if (vazio('texto') && rc?.aviso_padrao) extra.texto = rc.aviso_padrao;
      } else {
        if (vazio('nome') && marcaPerfil?.nome) extra.nome = marcaPerfil.nome;
        const cred = textoCredencial(marcaPerfil?.credencial);
        if (vazio('credencial') && cred) extra.credencial = marcaPerfil?.credencial?.especialidade ? `${cred} · ${marcaPerfil.credencial.especialidade}` : cred;
      }
      if (Object.keys(extra).length) e.parametros = { ...e.parametros, ...extra };
    }
  }
  // Estilo Autos (V24): a `assinatura-oab` recebe nome e credencial do perfil.md ("OAB/SP 123.456"),
  // e o `artigo-de-lei` só mostra o texto com fonte declarada (roteiro ou arquivo do usuário).
  if (plano.eventos.some((e) => e.bloco === 'assinatura-oab')) {
    const marcaPerfil = perfil ? lerPerfil(perfil).marca : null;
    for (const e of plano.eventos) {
      if (e.bloco !== 'assinatura-oab') continue;
      const vazio = (k: string) => typeof e.parametros[k] !== 'string' || !String(e.parametros[k]).trim();
      const extra: Record<string, string> = {};
      if (vazio('nome') && marcaPerfil?.nome) extra.nome = marcaPerfil.nome;
      const cred = credencialOab(marcaPerfil?.credencial);
      if (vazio('credencial') && cred) extra.credencial = cred;
      if (Object.keys(extra).length) e.parametros = { ...e.parametros, ...extra };
    }
  }
  avisos.push(...conferirArtigosDeLei(plano.eventos));
  avisos.push(...conferirTextosNaFala(plano.eventos, tl.transcricao.palavras));
  if (plano.eventos.some((e) => e.bloco === 'folha-dos-autos')) {
    preencherPausasFolhas(plano.eventos, plano.extras, new Map(lerCatalogoMotion().blocos.map((b) => [b.id, b])));
  }

  // V21: a imagem do usuário nos blocos que levam uma (prancheta, quadro emoldurado): caminho absoluto ou
  // relativo ao projeto, ligada em assets/imagens/<evento>.<ext>; o parâmetro passa a apontar para lá.
  {
    const pastaImagens = join(assets, 'imagens');
    const vivas = new Set<string>();
    for (const e of plano.eventos) {
      if (!e.bloco || !BLOCOS_COM_IMAGEM.has(e.bloco)) continue;
      const bruto = typeof e.parametros.imagem === 'string' ? e.parametros.imagem.trim() : '';
      if (!bruto || bruto.startsWith('assets/')) continue;
      const arq = isAbsolute(bruto) ? bruto : resolve(pasta, bruto);
      if (!existsSync(arq)) {
        avisos.push({ codigo: 'imagem-inexistente', mensagem: `${e.id}: não achei a imagem "${bruto}"; o bloco sai sem ela.`, dica: 'Use o caminho do arquivo em recebidos/ (absoluto ou relativo à pasta do projeto).' });
        e.parametros = { ...e.parametros, imagem: '' };
        continue;
      }
      const nome = `${e.id}${extname(arq).toLowerCase()}`;
      vivas.add(nome);
      ligarArquivo(arq, join(pastaImagens, nome));
      e.parametros = { ...e.parametros, imagem: `assets/imagens/${nome}` };
    }
    if (existsSync(pastaImagens)) for (const f of readdirSync(pastaImagens)) if (!vivas.has(f)) rmSync(join(pastaImagens, f), { force: true });
  }

  // Faixa de cotações (V25): número que não está na fala nem em outro bloco do plano sai do item.
  avisos.push(...limparCotacoes(plano.eventos, tl.transcricao.palavras));
  avisos.push(...avisosNumerosForaDaFala(plano.eventos, tl.transcricao.palavras));

  // Texto preso ao cenário (V20): os cantos precisam formar um quadrilátero e a câmera precisa estar
  // parada no trecho (o texto não segue o cenário). Sem isso, o bloco sai sem texto (cantos vazios).
  for (const e of plano.eventos) {
    // V26: o rótulo na bancada também; V28: a `cota` com `cantos` (opcional) mede um trecho do vídeo parado.
    if (e.bloco !== 'texto-no-cenario' && e.bloco !== 'rotulo-bancada' && !(e.bloco === 'cota' && String(e.parametros.cantos ?? '').trim())) continue;
    const cantos = lerCantos(String(e.parametros.cantos ?? ''));
    if (!cantos || !convexo(cantos)) {
      avisos.push({ codigo: 'plano-cenario-cantos', mensagem: `${e.id}: os cantos "${String(e.parametros.cantos ?? '')}" não formam um quadrilátero (4 pares "x y" em %, na ordem em cima à esquerda, em cima à direita, embaixo à direita, embaixo à esquerda).`, dica: 'Marque os cantos de novo numa folha de quadros do trecho (`seueditor folha`).', detalhes: { evento: e.id } });
      e.parametros = { ...e.parametros, cantos: '' };
      continue;
    }
    const fundo = await obterFundo();
    const todas = fundo.amostras(e.quadros[0], e.quadros[1]);
    const passo = Math.max(1, Math.floor(todas.length / 8));
    const deriva = derivaDoPlano(todas.filter((_, i) => i % passo === 0), fundo.largura, fundo.altura, 6, cantos);
    if (deriva > LIMIAR_PLANO_CENARIO_PX) {
      avisos.push({
        codigo: 'plano-cenario-instavel',
        mensagem: `${e.id}: a câmera anda ${deriva.toFixed(0)} px no trecho (limite ${LIMIAR_PLANO_CENARIO_PX} px); o texto no cenário foi desligado, porque não acompanharia a superfície.`,
        dica: 'Use um trecho com a câmera parada (tripé) ou troque por um bloco sobreposto comum.',
        detalhes: { evento: e.id, derivaPx: Number(deriva.toFixed(1)) },
      });
      e.parametros = { ...e.parametros, cantos: '' };
      continue;
    }
  }
  // Correção visual: sem `cor` no plano, o texto direto sobre o cenário (no cenário, no plano, em arco,
  // palavras na parede) usa a cor do estilo que lê no fundo medido sob a área dele.
  for (const e of plano.eventos) {
    if (!e.bloco || !BLOCOS_COR_NO_CENARIO.has(e.bloco) || e.parametros.cor !== undefined) continue;
    if (e.bloco === 'texto-no-cenario' && !String(e.parametros.cantos ?? '').trim()) continue;
    const caixa = caixaDoTextoNoCenario(e.bloco, e.parametros, rostoNoTrecho(rosto, e.quadros[0] / FPS, e.quadros[1] / FPS), tk);
    if (!caixa) continue;
    const fundo = await obterFundo();
    e.parametros = { ...e.parametros, cor: corNoCenario(fundo.amostras(e.quadros[0], e.quadros[1]), fundo, caixa, tk) };
  }

  // Áudio: a mixagem do T17 se existir; senão, o áudio da timeline.
  const arqFinalProjeto = join(pasta, ARQUIVO_AUDIO_FINAL);
  let audio: DadosCompor['audio'];
  let reaproveitouAudio = true;
  if (existsSync(arqFinalProjeto)) {
    ligarArquivo(arqFinalProjeto, join(assets, ARQUIVO_AUDIO_FINAL));
    audio = { origem: 'audio-final', arquivo: `assets/${ARQUIVO_AUDIO_FINAL}` };
    const d = await duracaoMidia(arqFinalProjeto);
    if (Math.abs(d - duracaoS) > 1 / FPS + 1e-3) {
      avisos.push({
        codigo: 'audio-final-duracao',
        mensagem: `O ${ARQUIVO_AUDIO_FINAL} dura ${d.toFixed(3)} s e a edição ${duracaoS.toFixed(3)} s.`,
        dica: 'Gere a mixagem de novo a partir da timeline atual (T17).',
      });
    }
    rmSync(join(assets, 'audio-timeline.wav'), { force: true });
  } else {
    const chaveAudio = sha({ v: VERSAO_CACHE, trechos: trechos.map((x) => [x.video, x.midiaQ, x.edQ1 - x.edQ0]), cf: tl.trechos.map((x) => x.crossfade_ms), idsFontes });
    const arqAudio = join(assets, 'audio-timeline.wav');
    if (!(manifesto.audio?.chave === chaveAudio && existsSync(arqAudio))) {
      progresso('Gerando o áudio da timeline...');
      const t = performance.now();
      await gerarAudioTimeline(trechos, tl, arqAudio);
      tempos.audioS = (performance.now() - t) / 1000;
      manifesto.audio = { chave: chaveAudio, arquivo: 'assets/audio-timeline.wav' };
      gravarJson(arqManifesto, manifesto);
      reaproveitouAudio = false;
    }
    rmSync(join(assets, ARQUIVO_AUDIO_FINAL), { force: true });
    audio = { origem: 'timeline', arquivo: 'assets/audio-timeline.wav' };
  }

  // Recortes da pessoa (um por bloco de máscara), endereçados pelo conteúdo.
  const pessoa = new Map<string, string>();
  const pessoaInfo: DadosCompor['reaproveitados']['pessoa'] = [];
  const idsMascara = Object.fromEntries([...new Set(trechos.map((x) => x.mascara).filter((x): x is string => !!x))].map((f) => [f, idArquivo(f)]));
  /** Quadros de folga antes do bloco no recorte dos clones (V07): o atraso das cópias. */
  const leadClones = new Map<string, number>();
  for (const e of plano.eventos.filter((x) => x.usaRastreamento === 'mascara')) {
    if (recorteRuim.has(e.id)) continue;
    let q0 = e.quadros[0];
    if (e.bloco === 'clones-pessoa') {
      const n = Math.min(3, Math.max(1, Math.round(Number(e.parametros.copias) || 2)));
      const atraso = Math.min(0.6, Math.max(0, Number(e.parametros.atraso_s ?? 0.2) || 0));
      const lead = Math.min(q0, Math.round(atraso * n * FPS));
      leadClones.set(e.id, lead);
      q0 -= lead;
    }
    const segs = segmentosDaEdicao(trechos, q0, e.quadros[1]);
    if (!segs.length) continue;
    const refinar = ehBlocoRecorte(e.bloco);
    const chave = sha({ v: VERSAO_CACHE, segs: segs.map((s) => [s.video, s.mascara, s.midia.toFixed(5), s.quadros]), idsFontes, idsMascara, ...(refinar ? { refinar: 1 } : {}) }).slice(0, 16);
    const rel = `assets/pessoa/${chave}.webm`;
    const arq = join(comp, ...rel.split('/'));
    const existe = existsSync(arq);
    if (!existe) {
      progresso(`Gerando o recorte da pessoa de ${e.id}...`);
      const t = performance.now();
      await gerarRecortePessoa(segs, arq + '.tmp.webm', { timeoutMs: 300_000, refinar });
      rmSync(arq, { force: true });
      linkSync(arq + '.tmp.webm', arq);
      rmSync(arq + '.tmp.webm', { force: true });
      tempos.pessoaS += (performance.now() - t) / 1000;
    }
    pessoa.set(e.id, rel);
    pessoaInfo.push({ arquivo: rel, reaproveitado: existe });
  }
  // Recortes que nenhum bloco usa mais.
  const pastaPessoa = join(assets, 'pessoa');
  if (existsSync(pastaPessoa)) {
    const vivos = new Set([...pessoa.values()].map((r) => r.split('/').at(-1)));
    for (const f of readdirSync(pastaPessoa)) if (!vivos.has(f)) rmSync(join(pastaPessoa, f), { force: true });
  }
  manifesto.pessoa = Object.fromEntries(pessoa);

  // Estilo, GSAP e ajudante.
  gravarAssetsEstilo(estilo, assets, perfil);

  // Blocos, cenas e legenda.
  const pastaBlocos = join(comp, 'blocos');
  mkdirSync(pastaBlocos, { recursive: true });
  const instancias: InstanciaMontada[] = [];
  const hosts: string[] = [];
  const niveis: Record<string, number> = {};
  let trilha = 10;
  for (const e of [...plano.eventos].sort((a, b) => a.quadros[0] - b.quadros[0] || a.id.localeCompare(b.id))) {
    const arquivo = join(pastaBlocos, e.id, 'bloco.html');
    let preservado = false;
    if (e.nivel === 2 && existsSync(arquivo) && manifesto.niveis?.[e.id] === 2) preservado = true;
    else escreverSeMudou(arquivo, htmlComInstancia(e.origemHtml, e.id));
    niveis[e.id] = e.nivel;
    const ini = e.quadros[0] / FPS;
    const dur = (e.quadros[1] - e.quadros[0]) / FPS;
    const z = zDoEvento(e);
    const valores = valoresDaInstancia(e.def ?? (e.nivel === 3 ? padroesDaCena(e.origemHtml) : null), e.parametros, { duracao_s: q2s(e.quadros[1] - e.quadros[0]), inicio_s: q2s(e.quadros[0]), zona: e.zonaFinal });
    // V27: as duas cópias do vídeo da execução certa × errada, logo abaixo do bloco ([] nos outros).
    hosts.push(...videosExecucao(e, { fps: FPS, duracaoEdicaoS: duracaoS, z, tempo: `data-start="${f4(Math.max(0, ini - ADIANTO_S))}" data-duration="${f4(dur + (ini > 0 ? ADIANTO_S : 0))}"`, trilha: () => trilha++ }));
    hosts.push(
      `      <div id="${e.id}" data-composition-id="${e.id}" data-composition-src="blocos/${e.id}/bloco.html" class="clip" style="z-index: ${z}"` +
        ` data-start="${f4(Math.max(0, ini - ADIANTO_S))}" data-duration="${f4(dur + (ini > 0 ? ADIANTO_S : 0))}" data-track-index="${trilha++}" data-width="1080" data-height="1920"\n` +
        `           data-variable-values='${escAttr(JSON.stringify(valores))}'></div>`,
    );
    const rel = pessoa.get(e.id);
    if (rel) {
      // Clones (V07): cópias do recorte logo acima do bloco e abaixo do recorte principal. O recorte
      // começa `lead` quadros antes do bloco; a cópia k mostra a pessoa k × atraso antes.
      const lead = leadClones.get(e.id) ?? 0;
      const dataMedia = (q: number) => (q / FPS).toFixed(4);
      const tempo = `data-start="${f4(Math.max(0, ini - ADIANTO_S))}" data-duration="${f4(dur + (ini > 0 ? ADIANTO_S : 0))}"`;
      const embrulhar = (video: string, idEmbrulho: string, zz: number) => {
        const comLook = looksHtml ? looksHtml.embrulhar(video, layoutHtml ? null : zz) : video;
        return layoutHtml ? layoutHtml.embrulhar(comLook, idEmbrulho, zz) : comLook;
      };
      let zPessoa = z + 1;
      if (e.bloco === 'clones-pessoa') {
        const n = Math.min(3, Math.max(1, Math.round(Number(e.parametros.copias) || 2)));
        const passo = n ? Math.floor(lead / n) : 0;
        for (let k = n; k >= 1; k--) {
          const video =
            `      <video id="${e.id}-clone${k}" class="clip pessoa" data-seueditor-clone="${e.id}" data-clone="${k}" src="${rel}" muted playsinline style="z-index: ${z + 1}"` +
            ` ${tempo} data-media-start="${dataMedia(Math.max(0, lead - k * passo))}" data-track-index="${trilha++}"></video>`;
          hosts.push(embrulhar(video, `${e.id}-clone${k}-layout`, z + 1));
        }
        zPessoa = z + 2;
      }
      // Recorte da pessoa logo acima do bloco, no mesmo intervalo (contrato 2.6 e 2.13).
      const video =
        `      <video id="${e.id}-pessoa" class="clip pessoa" data-seueditor-pessoa="${e.id}" data-seueditor-camera src="${rel}" muted playsinline style="z-index: ${zPessoa}"` +
        ` ${tempo} data-media-start="${dataMedia(lead)}" data-track-index="${trilha++}"></video>`;
      // Com layout, o recorte vai no mesmo embrulho da cópia 1 (mesma geometria do vídeo base).
      // Com look, o recorte leva o mesmo filtro do vídeo base (dentro do embrulho do layout, se houver).
      hosts.push(embrulhar(video, `${e.id}-pessoa-layout`, zPessoa));
    }
    const av = avaliacoes.get(e.id);
    instancias.push({
      id: e.id,
      tipo: e.nivel === 3 ? 'cena' : 'bloco',
      bloco: e.bloco,
      nivel: e.nivel,
      inicio: q2s(e.quadros[0]),
      fim: q2s(e.quadros[1]),
      zona: e.zonaFinal,
      z,
      arquivo: `blocos/${e.id}/bloco.html`,
      ...(preservado ? { preservado } : {}),
      ...(av ? { rastreamento: { ok: av.ok, codigo: av.codigo } } : {}),
    });
  }
  const legendas: string[] = [];
  if (plano.legenda) {
    const n = Math.max(1, Math.ceil(duracaoS / MAX_LEGENDA_S - 1e-9));
    for (let k = 0; k < n; k++) {
      const qa = Math.round((k * quadros) / n);
      const qb = Math.round(((k + 1) * quadros) / n);
      const id = `legenda-${k + 1}`;
      escreverSeMudou(join(pastaBlocos, id, 'bloco.html'), htmlComInstancia(arquivoLegenda(), id));
      niveis[id] = 1;
      const valores = { duracao_s: q2s(qb - qa), inicio_s: q2s(qa), zona: 'terco-inferior' };
      legendas.push(
        `      <div id="${id}" data-composition-id="${id}" data-composition-src="blocos/${id}/bloco.html" class="clip" style="z-index: ${Z.legenda}"` +
          ` data-start="${f4(qa / FPS)}" data-duration="${f4((qb - qa) / FPS)}" data-track-index="${90 + k}" data-width="1080" data-height="1920"\n` +
          `           data-variable-values='${escAttr(JSON.stringify(valores))}'></div>`,
      );
      instancias.push({ id, tipo: 'legenda', bloco: 'legenda-palavra-ativa', nivel: 1, inicio: q2s(qa), fim: q2s(qb), zona: 'terco-inferior', z: Z.legenda, arquivo: `blocos/${id}/bloco.html` });
    }
  }
  // Pastas de instâncias que saíram do plano (uma cópia editável fica, com aviso).
  for (const d of readdirSync(pastaBlocos)) {
    if (niveis[d] !== undefined) continue;
    if (manifesto.niveis?.[d] === 2) {
      niveis[d] = 2;
      avisos.push({ codigo: 'copia-orfa', mensagem: `A cópia editável blocos/${d}/ não está mais no plano e foi mantida (não entra no vídeo).`, dica: 'Apague a pasta se não precisar mais dela.' });
      continue;
    }
    rmSync(join(pastaBlocos, d), { recursive: true, force: true });
  }
  manifesto.niveis = niveis;

  // Extras.
  const extras: string[] = [];
  const animExtras: string[] = [];
  // V22/V30: `punch_in.modo: "deriva"` (Diário de Cinema, Sessão): zoom lento e contínuo em cada plano da
  // pessoa, fora dos efeitos de câmera e das telas cheias (V30); só com período longo (com o curto, do V28,
  // a deriva fica nos punch-ins). Uma implementação só: deriva.ts.
  const derivaEstilo = derivaDaCamera(estilo.estilo.movimento.punch_in);
  if (derivaEstilo) {
    const bloqueios = plano.eventos.filter((e) => e.camadaFinal === 'camera' || e.camadaFinal === 'tela_cheia').map((e): [number, number] => [e.quadros[0] / FPS, e.quadros[1] / FPS]);
    animExtras.push(...animDeriva(planosDeriva(planosDaEdicao(tl.juncoes, duracaoS), bloqueios), '[data-seueditor-camera]', derivaEstilo.escala, derivaEstilo.periodoS, ADIANTO_S));
  }
  const pastaExtras = join(assets, 'extras');
  mkdirSync(pastaExtras, { recursive: true });
  const vivosExtras = new Set<string>();
  manifesto.duracoes ??= {};
  const colagens: PlanoColagem[] = [];
  const dimsDe = async (arquivo: string) => {
    const id = JSON.stringify(idArquivo(arquivo));
    manifesto.dimensoes ??= {};
    return manifesto.dimensoes[id] ?? (manifesto.dimensoes[id] = await dimensoesImagem(arquivo));
  };
  const conferirBrollCurto = async (id: string, arquivo: string, midiaInicio: number, durS: number) => {
    const chave = JSON.stringify(idArquivo(arquivo));
    const d = manifesto.duracoes![chave] ?? (manifesto.duracoes![chave] = await duracaoMidia(arquivo));
    const precisa = midiaInicio + durS;
    if (precisa > d + 1e-3) {
      avisos.push({
        codigo: 'broll-curto',
        mensagem: `${id}: o vídeo ${arquivo.split('/').pop()} tem ${d.toFixed(2)} s e o plano usa até ${precisa.toFixed(2)} s; o último quadro fica parado.`,
        dica: 'Encurte o extra ou mude "midia_inicio".',
      });
    }
  };
  for (const x of plano.extras) {
    if (ehModoColagem(x.modo)) {
      // Colagem (V09): cada mídia ligada em assets/extras/<id>[-k].<ext>. Vídeo fora de 9:16 usa a
      // cópia inteira (`<id>.inteiro.mp4`, sem o recorte central) quando existe; o feed usa a 9:16.
      const fontes = [{ caminho: x.caminho, tipo: x.tipo }, ...(x.mais ?? [])];
      const midias: MidiaColagem[] = [];
      for (let k = 0; k < fontes.length; k++) {
        const f = fontes[k]!;
        const inteiro = f.tipo === 'broll' ? f.caminho.replace(/\.mp4$/i, '.inteiro.mp4') : null;
        const arquivo = inteiro && x.modo !== 'feed' && inteiro !== f.caminho && existsSync(inteiro) ? inteiro : f.caminho;
        const nome = `${x.id}${k ? `-${k}` : ''}${extname(arquivo).toLowerCase()}`;
        vivosExtras.add(nome);
        ligarArquivo(arquivo, join(pastaExtras, nome));
        const d = await dimsDe(arquivo);
        const durS = (x.quadros[1] - x.quadros[0]) / FPS;
        if (f.tipo === 'broll') await conferirBrollCurto(x.id, arquivo, x.midia_inicio ?? 0, durS);
        // Com região, os pixels do print (o zoom não corta texto e o destaque fica justo na linha).
        // No vídeo, o último quadro do trecho (numa gravação de tela, o texto vai se acumulando).
        const quadroFinal = x.regiao && f.tipo === 'broll' ? Math.max(0, (x.midia_inicio ?? 0) + durS - 0.1) : null;
        const cinza = x.regiao && k === 0 ? await cinzaDaImagem(arquivo, d.w, d.h, quadroFinal) : null;
        midias.push({ src: `assets/extras/${nome}`, tipo: f.tipo === 'broll' ? 'video' : 'print', largura: d.w, altura: d.h, midiaInicio: x.midia_inicio ?? 0, ...(cinza ? { cinza } : {}) });
      }
      const cobre = colagemCobre.get(x.id) !== false;
      const area = cobre ? null : areaLivreEm(planoLayout, x.quadros[0]);
      const caixa = area ?? caixaColagemTelaCheia(tk);
      const pc = planejarColagem(
        { id: x.id, modo: x.modo, quadros: x.quadros, itens: midias, regiao: x.regiao ?? null, moldura: x.moldura, rotulo: x.rotulo ?? null, movimento: x.movimento, caixa, cobre: cobre || !area },
        tk,
      );
      colagens.push(pc);
      const z = pc.cobre ? Z.extraTelaCheia : Z.extraSobreposto;
      const r = htmlColagem(pc, { z, trilha, adiantoS: ADIANTO_S });
      trilha += r.trilhas;
      extras.push(r.html);
      animExtras.push(...r.anim);
      instancias.push({ id: x.id, tipo: 'extra', bloco: `colagem-${x.modo}`, nivel: null, inicio: q2s(x.quadros[0]), fim: q2s(x.quadros[1]), zona: pc.cobre ? 'tela-cheia' : 'area-livre', z, arquivo: midias.map((m) => m.src).join(', ') });
      const estado = avaliarLeitura(pc);
      if (estado !== 'ok') {
        const pct = Math.round((pc.leitura ?? 0) * 100);
        avisos.push({
          codigo: estado === 'falha' ? 'colagem-ilegivel' : 'colagem-pequena',
          mensagem: `${x.id} (${x.modo}${pc.cobre ? '' : ', na área livre'}): o texto da mídia aparece a ${pct}% do tamanho da tela original (mínimo ${Math.round(LIMIARES_LEITURA[estado === 'falha' ? 'falha' : 'aviso'] * 100)}%).`,
          dica: pc.modo === 'zoom-em-detalhe' ? 'Aponte uma região menor (menos células) para o zoom aproximar mais.' : 'Use o zoom-em-detalhe no trecho que importa, menos mídias na pilha, ou a colagem em tela cheia (sem layout no trecho).',
          detalhes: { extra: x.id, leitura: pc.leitura, itens: pc.itens.map((i) => ({ src: i.src, leitura: i.leitura })) },
        });
      }
      if (!pc.cobre && segmentoEm(planoLayout, x.quadros[1] - 1)?.estado.layout !== segmentoEm(planoLayout, x.quadros[0])?.estado.layout) {
        avisos.push({ codigo: 'colagem-cruza-layout', mensagem: `${x.id} começa num layout e termina em outro: a colagem fica na área livre do começo.`, dica: 'Alinhe o fim do extra com a troca de layout.', detalhes: { extra: x.id } });
      }
      continue;
    }
    const nome = `${x.id}${extname(x.caminho).toLowerCase()}`;
    vivosExtras.add(nome);
    ligarArquivo(x.caminho, join(pastaExtras, nome));
    let dims: { w: number; h: number } | null = null;
    if (x.tipo === 'print') {
      const id = JSON.stringify(idArquivo(x.caminho));
      manifesto.dimensoes ??= {};
      dims = manifesto.dimensoes[id] ?? (manifesto.dimensoes[id] = await dimensoesImagem(x.caminho));
    }
    const r = montarExtra(x, `assets/extras/${nome}`, tk, trilha, dims, caixaZona(zonasExtras.get(x.id) ?? x.zona ?? 'terco-superior', x.quadros[0]));
    trilha += 2;
    if (x.tipo === 'broll') {
      const id = JSON.stringify(idArquivo(x.caminho));
      const d = manifesto.duracoes[id] ?? (manifesto.duracoes[id] = await duracaoMidia(x.caminho));
      const precisa = (x.midia_inicio ?? 0) + (x.quadros[1] - x.quadros[0]) / FPS;
      if (precisa > d + 1e-3) {
        avisos.push({
          codigo: 'broll-curto',
          mensagem: `${x.id}: o B-roll tem ${d.toFixed(2)} s e o plano usa até ${precisa.toFixed(2)} s; o último quadro fica parado.`,
          dica: 'Encurte o extra ou mude "midia_inicio".',
        });
      }
    }
    // V22: com o arco emocional no plano, o look do trecho também cobre o B-roll em tela cheia.
    extras.push(plano.arco?.length && looksHtml && x.tipo === 'broll' && x.modo === 'tela_cheia' ? looksHtml.embrulhar(r.html.trim(), r.z) : r.html);
    animExtras.push(...r.anim);
    // V22: deriva (zoom lento contínuo) também no B-roll em tela cheia.
    if (derivaEstilo && x.tipo === 'broll' && x.modo === 'tela_cheia') animExtras.push(...animDeriva([[q2s(x.quadros[0]), q2s(x.quadros[1])]], `#${x.id}`, derivaEstilo.escala, derivaEstilo.periodoS));
    instancias.push({ id: x.id, tipo: 'extra', bloco: null, nivel: null, inicio: q2s(x.quadros[0]), fim: q2s(x.quadros[1]), zona: x.modo === 'tela_cheia' ? 'tela-cheia' : zonasExtras.get(x.id) ?? x.zona ?? 'terco-superior', z: r.z, arquivo: `assets/extras/${nome}` });
  }
  for (const f of readdirSync(pastaExtras)) if (!vivosExtras.has(f)) rmSync(join(pastaExtras, f), { force: true });

  // Legenda, desviando dos blocos e do rosto (com o zoom do punch-in).
  let planoLegenda: PlanoLegenda | null = null;
  if (plano.legenda) {
    const cameras = plano.eventos.filter((e) => e.camadaFinal === 'camera').map((e) => transformacaoPunchIn(e, tk, rostoOriginal));
    const zonasEm = (t: number): Zonas | null => {
      const a = rosto ? rostoDaEdicaoEmArquivoZonas(rosto, t) : null;
      if (!a) return null;
      for (const tr of cameras) {
        const x = tr(t);
        if (x) return { rosto: transformarCaixa(a.rosto, x), olhos: transformarCaixa(a.olhos, x), boca: transformarCaixa(a.boca, x) };
      }
      return a;
    };
    const cenasTelaCheia = plano.eventos.filter((e) => e.nivel === 3 && e.camadaFinal === 'tela_cheia');
    const blocos: BlocoAtivo[] = [];
    for (const e of plano.eventos) {
      // V10: a cena sob medida em tela cheia também ocupa área (a legenda fica abaixo dela).
      if (e.camadaFinal !== 'sobreposto' && !(e.nivel === 3 && e.camadaFinal === 'tela_cheia')) continue;
      const c = caixaDoBloco(e, tk, rosto, avaliacoes.get(e.id)?.ok ?? true, caixaZona);
      if (c) blocos.push({ id: e.id, inicio: e.quadros[0] / FPS, fim: e.quadros[1] / FPS, caixa: c });
    }
    for (const x of plano.extras) {
      if (x.modo !== 'sobreposto') continue;
      const c = caixaZona(zonasExtras.get(x.id) ?? x.zona ?? 'terco-superior', x.quadros[0]);
      if (c) blocos.push({ id: x.id, inicio: x.quadros[0] / FPS, fim: x.quadros[1] / FPS, caixa: c });
    }
    // Colagem (V09): a legenda desvia da área ocupada (ela fica embaixo, no fundo do estilo).
    for (const c of colagens) blocos.push({ id: c.id, inicio: c.inicioS, fim: c.inicioS + c.duracaoS, caixa: c.ocupada });
    // Posição: fixada no plano (só deste vídeo) ou escolhida também pelo contraste do fundo.
    // "Legenda menor/maior" (aprendizado `tamanho_px`) vira escala sobre o encaixe no tamanho do estilo.
    const ajusteTamanho = estilo.aprendizado?.aplicados.find((a) => a.id === 'legenda/tamanho_px');
    // Tipo de legenda (V02): o do plano (só deste vídeo) vence o do aprendizado, que vence o do estilo.
    const tipo = plano.legendaTipo ?? tipoLegenda(estilo.estilo.camera_e_legenda.legenda);
    const config = configDoEstilo(estilo.estilo, FPS, { tipo, ...(typeof ajusteTamanho?.anterior === 'number' ? { tamanhoReferenciaPx: ajusteTamanho.anterior } : {}) });
    // Âncora só deste vídeo (V20): vence a do estilo (`safe` desliga).
    if (plano.legendaAncora) {
      if (plano.legendaAncora === 'safe') delete config.ancora;
      else config.ancora = plano.legendaAncora;
    }
    // V22: âncora por trecho (`legenda.trechos`), com a `cenario` projetada nos cantos.
    if (plano.legendaTrechos?.length) {
      const trechos: TrechoAncora[] = [];
      for (const t of plano.legendaTrechos) {
        const tr: TrechoAncora = { q0: t.quadros[0], q1: t.quadros[1], ancora: t.ancora, ...(t.cantos ? { cantos: t.cantos } : {}) };
        // Correção visual 2: a frase projetada no cenário vem na cor do estilo que lê na superfície.
        if (t.ancora === 'cenario' && t.cantos) {
          const caixa = caixaDoTextoNoCenario('texto-no-cenario', { cantos: t.cantos }, null, tk);
          if (caixa) {
            const f = await obterFundo();
            const cor = corNoCenario(f.amostras(t.quadros[0], t.quadros[1]), f, caixa, tk);
            if (cor !== 'texto') tr.cor = `var(--cor-${cor})`;
          }
        }
        trechos.push(tr);
      }
      config.trechosAncora = trechos;
    }
    let contraste: ContrasteLegenda | null = null;
    if (plano.legendaLinhaBasePct !== null) {
      config.linhaBase = plano.legendaLinhaBasePct / 100;
    } else {
      let fundo = await obterFundo();
      // Print ou cena em tela cheia: o fundo é a imagem composta (fotografada sem a legenda).
      const compostos = trechosFundoComposto(plano, (id) => colagemCobre.get(id) !== false);
      if (compostos.length) {
        const r = await fundoComposto(pasta, comp, compostos, montarIndex({ duracaoS, quadros, rosto, planoLegenda: null, audio: audio.arquivo, hosts, legendas: [], extras, animExtras, titulo: projeto.nome, layout: layoutHtml ? { html: layoutHtml, plano: planoLayout } : null, looks: looksHtml, efeitos, colagem: colagens.length ? { css: cssColagem(tk), planos: colagens } : null }), manifesto, arqManifesto, progresso);
        fundo = comFundoComposto(fundo, compostos.map((x) => x.quadros), r.imagens);
        tempos.fundoCompostoS = r.tempoS;
      }
      const contornoPx = parseFloat(resolverToken(tk, '--legenda-contorno-largura') ?? '0') || 0;
      // Com caixa (caixa-progressiva), o contraste é do texto contra a caixa: o fundo quase não pesa
      // e não empurra a legenda (só se a caixa for bem translúcida).
      const corCaixa = tipo === 'caixa-progressiva' ? corHex(resolverToken(tk, '--legenda-caixa-cor') ?? '') : null;
      const opCaixa = parseFloat(resolverToken(tk, '--legenda-caixa-opacidade') ?? '');
      contraste = {
        fundo,
        luminanciaTexto: luminanciaHex(resolverToken(tk, '--legenda-cor-inativa') ?? resolverToken(tk, '--cor-texto') ?? '#FFFFFF'),
        minimo:
          tipo === 'caixa-progressiva'
            ? LIMIARES_QA.contrasteMinComCaixa
            : contornoPx >= LIMIARES_QA.contornoMinPx
              ? LIMIARES_QA.contrasteMinComContorno
              : LIMIARES_QA.contrasteMinSemApoio,
        ...(tipo === 'caixa-progressiva' ? { caixa: { cinza: cinzaDeHex(corCaixa ?? '#1A1A24'), opacidade: Number.isFinite(opCaixa) ? opCaixa : 0.9 } } : {}),
      };
    }
    planoLegenda = planejarLegenda({
      palavras: palavrasDaTimeline(tl),
      duracaoS,
      config,
      zonasEm,
      blocos,
      // Layout (V05): a troca de layout quebra a frase e a tira da tela (o rosto muda de lugar).
      quebras: quebrasDaTimeline(tl),
      // Colagem que cobre a tela (V09) e cena sob medida em tela cheia (V10): começo e fim também
      // quebram a frase (a legenda muda de altura e de fundo; não atravessa a troca).
      ...(planoLayout.ativo || colagens.some((c) => c.cobre) || cenasTelaCheia.length
        ? {
            cortes: [
              ...(planoLayout.ativo ? planoLayout.segmentos.filter((x, i) => i > 0 && x.estado.layout !== planoLayout.segmentos[i - 1]!.estado.layout).map((x) => q2s(x.q0)) : []),
              ...colagens.filter((c) => c.cobre).flatMap((c) => [q2s(Math.round(c.inicioS * FPS)), q2s(Math.round((c.inicioS + c.duracaoS) * FPS))]),
              ...cenasTelaCheia.flatMap((e) => [q2s(e.quadros[0]), q2s(e.quadros[1])]),
            ].sort((a, b) => a - b),
          }
        : {}),
      contraste,
      blocosTexto: blocosTextoDoPlano(plano.eventos, plano.extras),
      ...(plano.legendaPapeis?.length ? { papeis: plano.legendaPapeis } : {}),
      // Layout (V05): na tela dividida e na grade a legenda prefere a linha da divisão.
      // Colagem que cobre a tela (V09): a legenda desce para a faixa do pé da safe zone.
      ...((planoLayout.ativo || colagens.some((c) => c.cobre)) && plano.legendaLinhaBasePct === null
        ? {
            linhaBaseEm: (q0: number, q1: number) => {
              const meio = Math.floor((q0 + q1 - 1) / 2);
              const naColagem = colagens.some((c) => c.cobre && meio >= Math.round(c.inicioS * FPS) && meio < Math.round((c.inicioS + c.duracaoS) * FPS));
              if (naColagem) return faixaLegendaColagem(tk).linhaBase;
              return planoLayout.ativo ? (segmentoEm(planoLayout, meio)?.estado.linhaBase ?? null) : null;
            },
          }
        : {}),
    });
    for (const a of planoLegenda.avisos) avisos.push({ codigo: a.codigo, mensagem: a.mensagem, ...(a.frase ? { detalhes: { frase: a.frase } } : {}) });
  }

  // index.html.
  const indice = montarIndex({ duracaoS, quadros, rosto, planoLegenda, audio: audio.arquivo, hosts, legendas, extras, animExtras, titulo: projeto.nome, layout: layoutHtml ? { html: layoutHtml, plano: planoLayout } : null, looks: looksHtml, efeitos, colagem: colagens.length ? { css: cssColagem(tk), planos: colagens } : null });
  const arqIndex = join(comp, 'index.html');
  escreverSeMudou(arqIndex, indice);
  // A data do index marca a composição como em dia com o plano, a timeline e o
  // audio-final (`exigirComposicao`), mesmo quando o texto não mudou (T18: o
  // áudio entra por link e o index fica igual depois de um `mixar`).
  const agora = new Date();
  utimesSync(arqIndex, agora, agora);
  gravarJson(arqManifesto, manifesto);

  // Lint do HyperFrames (os achados viram avisos).
  let lint: DadosCompor['lint'] = null;
  if (opcoes.lint !== false) {
    const t = performance.now();
    lint = await rodarLint(comp);
    tempos.lintS = (performance.now() - t) / 1000;
    for (const a of lint.achados.filter((x) => x.severidade === 'error')) avisos.push({ codigo: 'lint-hyperframes', mensagem: `${a.codigo}: ${a.mensagem}` });
  }

  tempos.totalS = (performance.now() - t0) / 1000;
  for (const k of Object.keys(tempos) as (keyof typeof tempos)[]) tempos[k] = Number(tempos[k].toFixed(2));
  return {
    dados: {
      projeto: projeto.pasta,
      pasta,
      composicao: comp,
      index: arqIndex,
      plano: join(pasta, ARQUIVO_PLANO),
      duracaoS,
      quadros,
      estilo: estilo.estilo.id,
      perfil,
      audio,
      instancias,
      legenda: planoLegenda
        ? {
            tipo: planoLegenda.tipo ?? 'palavra-ativa',
            frases: planoLegenda.frases.length,
            desvios: planoLegenda.frases.filter((f) => f.motivo === 'desvio').length,
            semSaida: planoLegenda.frases.filter((f) => f.motivo === 'sem-saida').length,
            ocultas: planoLegenda.ocultas ?? [],
            avisos: planoLegenda.avisos,
          }
        : null,
      aprendizado: ajustesDoCompor(estilo),
      reforcos,
      densidade: densidade.resumo,
      ...(planoLayout.ativo
        ? {
            layout: {
              padrao: padraoLayout,
              segmentos: planoLayout.segmentos.map((x) => ({ inicio: q2s(x.q0), fim: q2s(x.q1), layout: x.estado.layout, origem: x.origem, transicaoS: q2s(x.transicaoQ), enquadramento: x.enquadramento })),
            },
          }
        : {}),
      ...(looksHtml && trechosLook.length
        ? { looks: { trechos: trechosLook.map((t) => ({ inicio: q2s(t.quadros[0]), fim: q2s(t.quadros[1]), look: t.look, cor: t.corHex, transicao: t.transicao ?? 'animada' })), trocasDeFiltro: looksHtml.trocas } }
        : {}),
      ...(colagens.length
        ? { colagem: colagens.map((c) => ({ id: c.id, modo: c.modo, moldura: c.moldura, cobre: c.cobre, inicio: c.inicioS, fim: q2s(Math.round((c.inicioS + c.duracaoS) * FPS)), ocupada: c.ocupada, leitura: c.leitura, itens: c.itens.length })) }
        : {}),
      reaproveitados: { base: reaproveitouBase, audio: reaproveitouAudio, pessoa: pessoaInfo },
      lint,
      tempos,
    },
    avisos,
  };
}

/** Chaves do Visual que o `compor` aplica sozinho (as outras são do agente ou do QA). */
const VISUAL_DO_COMPOR = new Set(['visual/punch_in.escala']);

/** Ajustes do aprendizado aplicados que mexem no que o `compor` desenha: a legenda inteira e o punch-in. */
export function ajustesDoCompor(e: Pick<EstiloComposicao, 'aprendizado'>): DadosCompor['aprendizado'] {
  return (e.aprendizado?.aplicados ?? [])
    .filter((a) => a.id.startsWith('legenda/') || VISUAL_DO_COMPOR.has(a.id))
    .map((a) => ({ id: a.id, valor: a.valor, anterior: a.anterior }));
}

function arquivoLegenda(): string {
  return join(fileURLToPath(new URL('../motion/', import.meta.url)), 'blocos', 'legenda-palavra-ativa', 'bloco.html');
}

/** Zonas do rosto da edição no instante `t` (interpolação linear das caixas). */
function rostoDaEdicaoEmArquivoZonas(rosto: Pick<ArquivoRosto, 'amostras'>, t: number): Zonas | null {
  const a = rosto.amostras;
  if (!a.length) return null;
  let lo = 0;
  let hi = a.length - 1;
  if (t <= a[0]!.t) return a[0]!.detectado ? a[0]!.zonas : null;
  if (t >= a[hi]!.t) return a[hi]!.detectado ? a[hi]!.zonas : null;
  while (hi - lo > 1) {
    const m = (lo + hi) >> 1;
    if (a[m]!.t <= t) lo = m;
    else hi = m;
  }
  const p = a[lo]!;
  const q = a[hi]!;
  if (!p.detectado || !q.detectado || !p.zonas || !q.zonas) {
    const perto = t - p.t < q.t - t ? p : q;
    return perto.detectado ? perto.zonas : null;
  }
  const f = (t - p.t) / (q.t - p.t);
  const mix = (u: Caixa | null, v: Caixa | null): Caixa | null =>
    u && v ? { x: u.x + (v.x - u.x) * f, y: u.y + (v.y - u.y) * f, w: u.w + (v.w - u.w) * f, h: u.h + (v.h - u.h) * f } : f < 0.5 ? u : v;
  return { rosto: mix(p.zonas.rosto, q.zonas.rosto), olhos: mix(p.zonas.olhos, q.zonas.olhos), boca: mix(p.zonas.boca, q.zonas.boca) };
}

/**
 * Área que a legenda não pode cobrir enquanto o bloco está na tela (px). Blocos de zona fixa:
 * a zona inteira. Os que seguem o rosto se posicionam pela cabeça, fora da zona:
 * - texto atrás da pessoa: do topo da safe area até um pouco abaixo do topo da cabeça
 *   (o título assenta na cabeça; mesma mediana do bloco);
 * - callout: a faixa em volta do topo da cabeça (o rótulo fica acima ou ao lado dela).
 * O spotlight é só uma vinheta (sem caixa).
 */
function caixaDoBloco(e: EventoResolvido, tk: Tokens, rosto: RostoEdicao | null, rastreamentoOk: boolean, caixaZona?: (nome: string, q: number) => Caixa | null): Caixa | null {
  if (e.bloco === 'spotlight-rosto') return null;
  const topoSafe = num(tk, '--safe-topo', 240);
  const esq = num(tk, '--safe-esquerda', 64);
  const w = 1080 - esq - num(tk, '--safe-direita', 150);
  const amostras = rosto && rastreamentoOk ? rosto.amostras.filter((a) => a.detectado && a.t >= e.quadros[0] / FPS - 1e-6 && a.t <= e.quadros[1] / FPS + 1e-6) : [];
  const mediana = (v: number[]) => [...v].sort((a, b) => a - b)[Math.floor(v.length / 2)]!;
  if (e.bloco === 'texto-atras-pessoa' && amostras.length) {
    const topos = amostras.map((a) => {
      const zr = a.zonas?.rosto ?? a.caixa!;
      const y = a.pessoa?.caixa ? a.pessoa.caixa.y : zr.y;
      return Math.min(a.caixa!.y, Math.max(zr.y - 0.05, y)) * 1920;
    });
    return { x: esq, y: topoSafe, w, h: Math.max(0, mediana(topos) + 140 - topoSafe) };
  }
  // V10: marca no rosto. O card fica acima da cabeça (pé no menor entre o fim do terço superior e o
  // topo da cabeça menos --espaco-lg) e a linha guia desce até o traço no rosto: a legenda desvia de
  // tudo, do topo do card (altura máxima ALTURA_CARD_MARCA) até um pouco abaixo do alvo (o traço
  // inteiro). Sobra a faixa entre a safe de cima e o card. Mesma conta da cena
  // (motion/cenas/marca-no-rosto.html, alvoDe e montar).
  if (e.nivel === 3 && e.padrao === 'marca-no-rosto' && amostras.length) {
    const fundo = fundoMarcaNoRosto(amostras, String((e.parametros as Record<string, unknown>).alvo ?? 'testa'));
    const terco = zonaPx('terco-superior', tk)!;
    const cabeca = Math.min(...amostras.map((a) => (a.zonas?.rosto ?? a.caixa)?.y ?? 1).map((y) => y * 1920));
    const peCard = Math.min(terco.y + terco.h, cabeca - num(tk, '--espaco-lg', 56));
    const topo = Math.max(topoSafe, peCard - ALTURA_CARD_MARCA);
    if (fundo !== null) return { x: esq, y: topo, w, h: Math.max(0, fundo - topo) };
  }
  if (e.zonaFinal === 'ancorado-rosto') {
    if (!amostras.length) return null; // fallback do callout: não desenha nada
    const zonas = amostras.map((a) => a.zonas?.rosto ?? a.caixa!);
    const topo = Math.min(...zonas.map((z) => z.y)) * 1920;
    const meio = Math.max(...zonas.map((z) => z.y + z.h / 2)) * 1920;
    const y = Math.max(topoSafe, topo - 220);
    return { x: esq, y, w, h: Math.max(0, meio - y) };
  }
  if (e.zonaFinal === 'tela-cheia') {
    // V10: a cena sob medida em tela cheia desenha na zona `cena-tela-cheia` (do topo da safe area
    // até a faixa da legenda, no pé da safe area); a legenda desvia dela e se encaixa logo abaixo.
    if (e.nivel !== 3) return null;
    return zonaPx('cena-tela-cheia', tk);
  }
  const z = caixaZona ? caixaZona(e.zonaFinal, e.quadros[0]) : zonaPx(e.zonaFinal, tk);
  // Credencial, aviso e carimbo saem do rosto (o bloco faz a mesma conta no render).
  const alt = e.bloco ? ALTURA_FORA_DO_ROSTO[e.bloco] : undefined;
  if (z && alt) return zonaForaDoRosto(z, rostoNoTrecho(rosto, e.quadros[0] / FPS, e.quadros[1] / FPS), tk, alt);
  return z;
}

/** Altura máxima do card da marca no rosto (rótulo de 72 px + detalhe de 36 px + padding), em px. */
const ALTURA_CARD_MARCA = 190;

/**
 * Pé da área da marca no rosto (px): o ponto mais baixo do traço no trecho. Alvo como na cena:
 * acima do centro dos olhos (testa 0,75 × a distância entre os olhos; entre as sobrancelhas 0,45),
 * nos olhos, na boca ou no queixo; o traço desce até 0,35 × essa distância abaixo do alvo.
 */
export function fundoMarcaNoRosto(amostras: readonly AmostraRosto[], alvo: string): number | null {
  let fundo: number | null = null;
  for (const a of amostras) {
    const o = a.olhos;
    if (!o) continue;
    const d = Math.hypot((o.direito.x - o.esquerdo.x) * 1080, (o.direito.y - o.esquerdo.y) * 1920);
    const cy = o.centro.y * 1920;
    const p = a.pontos;
    const y =
      alvo === 'entre-sobrancelhas' ? cy - 0.45 * d
      : alvo === 'olhos' ? cy
      : alvo === 'boca' ? (p ? p.boca.y * 1920 : null)
      : alvo === 'queixo' ? (p ? p.queixo.y * 1920 : null)
      : cy - 0.75 * d;
    if (y === null) continue;
    const b = y + 0.35 * d;
    fundo = fundo === null ? b : Math.max(fundo, b);
  }
  return fundo;
}

function zDoEvento(e: EventoResolvido): number {
  if (e.camadaFinal === 'camera') return Z.camera;
  if (e.bloco === 'spotlight-rosto') return Z.spotlight;
  if (e.bloco === 'callout-rosto' || e.bloco === 'hud-rastreamento') return Z.callout;
  // V07: fundo trocado e clones ficam no fundo (os cards e textos passam por cima).
  if (ehBlocoFundo(e.bloco)) return Z.cenaTelaCheia;
  if (e.camadaFinal === 'tela_cheia') return e.nivel === 3 ? Z.cenaTelaCheia : Z.telaCheia;
  return Z.sobreposto;
}

/** Marcação e animação de um extra (D16). Tempos absolutos na timeline da raiz. */
function montarExtra(x: ExtraResolvido, src: string, tk: Tokens, trilha: number, dims: { w: number; h: number } | null, caixaZona?: Caixa | null): { html: string; anim: string[]; z: number } {
  const ini = x.quadros[0] / FPS;
  const dur = (x.quadros[1] - x.quadros[0]) / FPS;
  const tempo = (k: number) => `data-start="${f4(Math.max(0, ini - ADIANTO_S))}" data-duration="${f4(dur + (ini > 0 ? ADIANTO_S : 0))}" data-track-index="${k}"`;
  const fim = ini + dur - 1 / FPS;
  if (x.tipo === 'broll') {
    // B-roll em tela cheia, sem o áudio original (muted) e com a legenda por cima (D16).
    return {
      html: `      <video id="${x.id}" class="clip extra-broll" src="${src}" muted playsinline style="z-index: ${Z.extraTelaCheia}" ${tempo(trilha)} data-media-start="${f4(x.midia_inicio ?? 0)}" data-seueditor-extra="broll"></video>`,
      anim: [],
      z: Z.extraTelaCheia,
    };
  }
  if (x.modo === 'tela_cheia') {
    // Print em tela cheia: o próprio print desfocado ao fundo e a imagem inteira por cima, com zoom
    // lento. Duas imagens soltas na raiz (sem aninhar: o lint do HyperFrames pede um elemento por faixa).
    const anim = x.movimento === 'nenhum' ? [] : [`tl.fromTo('#${x.id}', { scale: 1 }, { scale: 1.06, duration: ${dur.toFixed(4)}, ease: 'none' }, ${ini.toFixed(4)});`];
    return {
      html:
        `      <img id="${x.id}-fundo" class="clip extra-print-fundo" src="${src}" alt="" style="z-index: ${Z.extraTelaCheia}" ${tempo(trilha)} />\n` +
        `      <img id="${x.id}" class="clip extra-print-frente" src="${src}" alt="${escAttr(x.descricao ?? 'print')}" style="z-index: ${Z.extraTelaCheia}" ${tempo(trilha + 1)} data-seueditor-extra="print" data-qa-caixa="tela-cheia" />`,
      anim,
      z: Z.extraTelaCheia,
    };
  }
  // Card sobreposto: a imagem inteira, centrada na zona (padrão: terço superior), com moldura,
  // entrada e saída curtas. O tamanho sai das dimensões do arquivo, para a moldura abraçar a imagem.
  const c = caixaZona ?? zonaPx(x.zona ?? 'terco-superior', tk)!;
  const d = dims ?? { w: c.w, h: c.h };
  const k = Math.min(c.w / d.w, c.h / d.h);
  const w = Math.round(d.w * k);
  const h = Math.round(d.h * k);
  const left = Math.round(c.x + (c.w - w) / 2);
  const top = Math.round(c.y + (c.h - h) / 2);
  const entrada = Math.min(0.3, dur / 3);
  const saida = Math.min(0.2, dur / 4);
  const anim = [
    `tl.fromTo('#${x.id}', { opacity: 0, scale: 0.86, y: 40 }, { opacity: 1, scale: 1, y: 0, duration: ${entrada.toFixed(3)}, ease: 'back.out(1.6)' }, ${ini.toFixed(4)});`,
    `tl.to('#${x.id}', { opacity: 0, scale: 0.96, duration: ${saida.toFixed(3)}, ease: 'power2.in' }, ${Math.max(ini + entrada, fim - saida).toFixed(4)});`,
  ];
  return {
    html: `      <img id="${x.id}" class="clip extra-print-card" src="${src}" alt="${escAttr(x.descricao ?? 'print')}" style="z-index: ${Z.extraSobreposto}; left: ${left}px; top: ${top}px; width: ${w}px; height: ${h}px" ${tempo(trilha)} data-seueditor-extra="print" data-qa-caixa="print" />`,
    anim,
    z: Z.extraSobreposto,
  };
}

function montarIndex(p: {
  duracaoS: number;
  quadros: number;
  rosto: RostoEdicao | null;
  planoLegenda: PlanoLegenda | null;
  audio: string;
  hosts: string[];
  legendas: string[];
  extras: string[];
  animExtras: string[];
  titulo: string;
  /** Layout do vídeo (V05); null = a página da v1, sem mudar um byte. */
  layout?: { html: HtmlLayout; plano: PlanoLayout } | null;
  /** Looks de cor (V06); null = sem embrulho nem filtro. */
  looks?: HtmlLooks | null;
  /** Dados dos efeitos com máscara (V07, `#seueditor-efeitos`); vazio = nada muda. */
  efeitos?: Record<string, unknown> | null;
  /** Colagem (V09): CSS e planos (`#seueditor-colagem`, lido pelo QA); null = nada muda. */
  colagem?: { css: string; planos: PlanoColagem[] } | null;
}): string {
  const D = f4(p.duracaoS);
  const lay = p.layout ?? null;
  const videoBase = `      <video id="base" class="clip base" data-seueditor-camera src="assets/base.mp4" muted playsinline data-start="0" data-duration="${D}" data-media-start="0" data-track-index="0"></video>`;
  // Cópias da grade: o mesmo arquivo, início e duração do vídeo base (o HyperFrames extrai os quadros uma vez só).
  const copia = (i: number) => `      <video id="base-copia-${i}" class="clip base" src="assets/base.mp4" muted playsinline data-start="0" data-duration="${D}" data-media-start="0" data-track-index="${1 + i}"></video>`;
  const lk = p.looks ?? null;
  // Look (V06): cada vídeo da pessoa num `.look-v`; com layout, por dentro do embrulho do layout.
  const comLook = (v: string, z: number) => (lk ? lk.embrulhar(v, lay ? null : z) : v);
  const videos = lay
    ? [...lay.html.antes, lay.html.embrulhar(comLook(videoBase, Z.base), 'layout-v0', 1), ...lay.html.copias((i) => comLook(copia(i), Z.base))].join('\n')
    : comLook(videoBase, Z.base);
  const anim = [...p.animExtras, ...(lay ? lay.html.anim : []), ...(lk ? lk.anim : [])];
  return `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>${escHtml(p.titulo)}</title>
    <!-- Gerado por \`seueditor compor\` a partir de timeline.json e decupagem.json. Edite o plano e componha de novo;
         só as cópias de nível 2 (blocos/<id>/bloco.html) são do agente. -->
    <link rel="stylesheet" href="assets/estilo.css" />
    <script src="assets/gsap.min.js"></script>
    <script src="assets/seueditor-bloco.js"></script>
    <script type="application/json" id="seueditor-rosto">${p.rosto ? jsonScript(p.rosto) : ''}</script>
${p.planoLegenda ? `    <script type="application/json" id="seueditor-legenda">${jsonScript(p.planoLegenda)}</script>\n` : ''}${lay ? `    <script type="application/json" id="seueditor-layout">${jsonScript(lay.plano)}</script>\n` : ''}${p.efeitos && Object.keys(p.efeitos).length ? `    <script type="application/json" id="seueditor-efeitos">${jsonScript(p.efeitos)}</script>\n` : ''}${p.colagem ? `    <script type="application/json" id="seueditor-colagem">${jsonScript(p.colagem.planos)}</script>\n` : ''}    <style>
      html, body { margin: 0; background: #000; }
      #main { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #000; }
      .base, .pessoa, .extra-broll { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; object-fit: cover; }
      .base { z-index: ${Z.base}; }
      .extra-print-fundo { position: absolute; left: -120px; top: -120px; width: 1320px; height: 2160px; object-fit: cover; filter: blur(48px) brightness(0.55); }
      .extra-print-frente { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; object-fit: contain; }
      .extra-print-card { position: absolute; display: block; object-fit: contain; box-sizing: border-box; background: var(--cor-fundo, #0A0A0F);
        border-radius: var(--raio-grande, 40px); border: 6px solid var(--cor-texto, #FFFFFF); box-shadow: var(--sombra-card, 0 18px 48px rgba(0, 0, 0, 0.45)); opacity: 0; }
${lay ? lay.html.css + '\n' : ''}${lk ? lk.css + '\n' : ''}${p.colagem ? p.colagem.css + '\n' : ''}    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${D}" data-width="1080" data-height="1920" data-fps="30">
${lk && lk.svg ? lk.svg + '\n' : ''}${videos}
      <audio id="audio" class="clip" src="${p.audio}" data-start="0" data-duration="${D}" data-track-index="1" data-volume="1"></audio>
${[...p.extras, ...p.hosts, ...(lay ? lay.html.rotulos : []), ...p.legendas].join('\n')}
    </div>
    <script>
      (function () {
        var tl = gsap.timeline({ paused: true });
        ${anim.join('\n        ')}
        window.__timelines = window.__timelines || {};
        window.__timelines['main'] = tl;
      })();
    </script>
  </body>
</html>
`;
}

// ------------------------------------------------------------ lint

export async function rodarLint(comp: string): Promise<NonNullable<DadosCompor['lint']>> {
  const r = await executarHyperframes(['lint', comp, '--json'], { cwd: comp, timeoutMs: 120_000 });
  try {
    const inicio = r.stdout.indexOf('{');
    const j = JSON.parse(r.stdout.slice(inicio)) as {
      ok?: boolean;
      errorCount?: number;
      warningCount?: number;
      findings?: { code?: string; severity?: string; message?: string }[];
    };
    const achados = (j.findings ?? []).map((f) => ({ codigo: f.code ?? '?', severidade: f.severity ?? '?', mensagem: f.message ?? '' }));
    return {
      ok: j.ok ?? achados.every((a) => a.severidade !== 'error'),
      erros: j.errorCount ?? achados.filter((a) => a.severidade === 'error').length,
      avisos: j.warningCount ?? achados.filter((a) => a.severidade === 'warning').length,
      achados,
    };
  } catch {
    return { ok: r.codigo === 0, erros: r.codigo === 0 ? 0 : 1, avisos: 0, achados: r.codigo === 0 ? [] : [{ codigo: 'lint-falhou', severidade: 'error', mensagem: (r.stderr || r.stdout).slice(-500) }] };
  }
}
