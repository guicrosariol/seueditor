// Legenda palavra-ativa (T13, D22 bloco 1): prepara os dados que o bloco
// `motion/blocos/legenda-palavra-ativa` desenha.
//
// Tudo aqui é puro e determinístico: recebe as palavras (no tempo da edição ou
// de uma instância), as zonas do rosto por instante, os blocos ativos e o
// estilo, e devolve o plano: frases curtas (limite de caracteres, palavras e
// linhas), o quadro em que cada palavra fica ativa e a caixa de cada frase,
// escolhida para não cruzar a safe area, a boca, os olhos nem os blocos e,
// quando o fundo é conhecido (quadros do vídeo base), para cair num fundo
// com contraste (a mesma medida do `contraste-legenda` do QA).
//
// O compositor (T15/T16) chama `planejarLegenda()` e injeta o resultado no
// index.html em `<script type="application/json" id="seueditor-legenda">`
// (como o rosto da edição, CONTRATO 2.5); o bloco lê com `SeuEditor.legenda()`.

import { paraOriginal, type Timeline } from './cortes.ts';
import type { Estilo } from './estilo.ts';
import { linear, razaoContraste } from './qa.ts';
import { amostraEm, type AmostraRosto, type ArquivoRosto, type Caixa, type Zonas } from './rastreamento.ts';

export const VERSAO_LEGENDA = 1;

/** Prefixos que ficam na mesma linha da palavra seguinte (moeda + número). */
const PREFIXOS_COLADOS = /^(R\$|US\$|U\$|\$|€|£|nº|n°)$/i;
/** Pontuação que encerra a frase. */
const FIM_DE_FRASE = /[.!?…]["')\]]*$/;
/** Pontuação removida do fim da palavra na tela (mantém `?` e `!`). */
const PONTUACAO_FINAL = /[.,;:…]+$/;

export type ConfigLegenda = {
  fps: number;
  quadro: { largura: number; altura: number };
  /** Safe area em px (topo, base, esquerda, direita): a interface do app cobre essas faixas. */
  safe: { topo: number; base: number; esquerda: number; direita: number };
  maxCharsLinha: number;
  /** Palavra (ou URL) maior que isto fica sozinha numa frase, partida em linhas de até esse tamanho. */
  maxCharsPalavra: number;
  maxPalavrasLinha: number;
  maxLinhas: number;
  /** Tamanho da fonte em px e altura de linha (múltiplo da fonte, igual ao CSS do bloco). */
  tamanhoPx: number;
  alturaLinha: number;
  /** Folga interna da caixa da frase (px), que cobre o contorno e a escala da palavra ativa. */
  folgaX: number;
  folgaY: number;
  /** Centro preferido da legenda, em fração da altura (`linha_base_pct` / 100). */
  linhaBase: number;
  /** Pausa entre palavras que quebra a frase (s). */
  pausaQuebraS: number;
  /** Quanto a frase fica na tela depois da última palavra, se a próxima não vier antes (s). */
  segurarS: number;
  /** Tempo mínimo de uma frase na tela (s), limitado pelo início da próxima. */
  permanenciaMinS: number;
  /** Duração mínima de uma palavra depois da redistribuição (s). */
  minPalavraS: number;
  /** Folgas (px) ao redor das zonas proibidas. */
  margemBocaPx: number;
  margemOlhosPx: number;
  margemBlocoPx: number;
};

/** Configuração a partir do estilo (`camera_e_legenda.legenda`, safe area, permanência mínima). */
export function configDoEstilo(estilo: Estilo, fps = 30): ConfigLegenda {
  const leg = estilo.camera_e_legenda.legenda;
  const sa = estilo.tokens.safe_area;
  const linhaBase = leg.posicao === 'centro' ? 0.5 : leg.linha_base_pct / 100;
  return {
    fps,
    quadro: { largura: 1080, altura: 1920 },
    safe: { topo: sa.topo, base: sa.base, esquerda: sa.esquerda, direita: sa.direita },
    maxCharsLinha: leg.max_chars_por_linha,
    maxCharsPalavra: Math.max(leg.max_chars_por_linha, 22),
    maxPalavrasLinha: leg.max_palavras_por_linha,
    maxLinhas: leg.max_linhas,
    tamanhoPx: leg.tamanho_px,
    alturaLinha: ALTURA_LINHA,
    folgaX: 20,
    folgaY: Math.ceil(leg.tamanho_px * 0.14),
    linhaBase: leg.posicao === 'terco-superior-safe' ? Math.min(linhaBase, 0.32) : linhaBase,
    pausaQuebraS: 0.45,
    segurarS: 0.5,
    permanenciaMinS: estilo.movimento.duracoes_ms.permanencia_min / 1000,
    minPalavraS: 0.1,
    margemBocaPx: 16,
    margemOlhosPx: 8,
    margemBlocoPx: estilo.tokens.espacamentos.sm,
  };
}

/** Altura de linha do CSS do bloco (`line-height: 1.16`). */
export const ALTURA_LINHA = 1.16;

// ------------------------------------------------------------ palavras

export type PalavraLegenda = { texto: string; inicio: number; fim: number };
export type PalavraAjustada = PalavraLegenda & { ajustada?: true };

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** Texto como aparece na tela: sem pontuação final (`tela.` → `tela`), mantendo `?`, `!` e números (`2.0`, `1.250.000,00`). */
export function textoExibido(texto: string): string {
  const t = texto.trim();
  const limpo = t.replace(PONTUACAO_FINAL, '');
  return limpo === '' ? t : limpo;
}

const tamanho = (s: string) => [...s].length;

const CORTE_PREFERIDO = /[\/.\-_@?&=:]/;

/**
 * Parte uma palavra maior que `max` em pedaços de até `max` caracteres, de
 * tamanhos parecidos. Corta depois de `/ . - _ ? & = :` (ou antes de `@`) se houver
 * um perto do ponto ideal; senão, entre sílabas (vogal | consoante + vogal) ou seco, com
 * hífen entre duas letras.
 */
export function partesPalavra(texto: string, max: number): string[] {
  const c = [...texto];
  if (c.length <= max) return [texto];
  for (let n = Math.ceil(c.length / max); ; n++) {
    const partes = partir(c, n, max);
    if (partes.every((x) => [...x].length <= max) || n >= c.length) return partes;
  }
}

function partir(c: string[], n: number, max: number): string[] {
  const partes: string[] = [];
  let ini = 0;
  for (let i = 1; i < n; i++) {
    const restante = c.length - ini;
    const alvo = ini + Math.ceil(restante / (n - i + 1));
    let corte = -1;
    for (let d = 0; d <= 6 && corte < 0; d++) {
      for (const pos of [alvo - d, alvo + d]) {
        if (pos <= ini || pos >= c.length || pos - ini > max - 1) continue;
        if (CORTE_PREFERIDO.test(c[pos - 1]!) || c[pos] === '@') {
          corte = pos;
          break;
        }
      }
    }
    if (corte < 0) {
      // Sem pontuação perto: corta entre sílabas (vogal | consoante + vogal), senão seco.
      const vogal = (x: string | undefined) => x !== undefined && /[aeiouáéíóúâêôãõày]/i.test(x);
      let pos = Math.min(alvo, ini + max - 1);
      for (let d = 0; d <= 4; d++) {
        const achou = [alvo - d, alvo + d].find((q) => q > ini + 1 && q <= ini + max - 1 && q < c.length - 1 && vogal(c[q - 1]) && !vogal(c[q]) && vogal(c[q + 1]));
        if (achou !== undefined) {
          pos = achou;
          break;
        }
      }
      const letra = (x: string | undefined) => x !== undefined && /\p{L}/u.test(x);
      partes.push(c.slice(ini, pos).join('') + (letra(c[pos - 1]) && letra(c[pos]) ? '-' : ''));
      ini = pos;
    } else {
      partes.push(c.slice(ini, corte).join(''));
      ini = corte;
    }
  }
  partes.push(c.slice(ini).join(''));
  return partes;
}

/**
 * Redistribui as palavras com duração zero (ou menor que `minS`) do whisper, de
 * forma determinística. Palavras que começam no mesmo instante formam um grupo;
 * o grupo ocupa do seu início até o maior fim (ou, se não der `minS` por palavra,
 * até o início da próxima palavra e depois para trás, na pausa antes dele), e o
 * intervalo é dividido entre as palavras na proporção do número de caracteres.
 * Nunca invade a palavra anterior nem a seguinte. As palavras mexidas saem com `ajustada: true`.
 */
export function redistribuirTempos(palavras: readonly PalavraLegenda[], minS = 0.1): PalavraAjustada[] {
  const out: PalavraAjustada[] = palavras.map((p) => ({ texto: p.texto, inicio: p.inicio, fim: Math.max(p.inicio, p.fim) }));
  const n = out.length;
  let i = 0;
  while (i < n) {
    let j = i;
    while (j + 1 < n && out[j + 1]!.inicio <= out[i]!.inicio + 1e-6) j++;
    const grupo = out.slice(i, j + 1);
    const curta = grupo.some((p) => p.fim - p.inicio < minS - 1e-9);
    if (!curta) {
      i = j + 1;
      continue;
    }
    const precisa = grupo.length * minS;
    let ini = out[i]!.inicio;
    let fim = Math.max(...grupo.map((p) => p.fim));
    const prox = j + 1 < n ? out[j + 1]!.inicio : Infinity;
    const anterior = i > 0 ? out[i - 1]!.fim : 0;
    if (fim - ini < precisa) fim = Math.max(fim, Math.min(prox, ini + precisa));
    if (fim - ini < precisa) ini = Math.max(anterior, Math.min(ini, fim - precisa));
    if (fim > ini) {
      const pesos = grupo.map((p) => Math.max(1, tamanho(textoExibido(p.texto))));
      const total = pesos.reduce((a, b) => a + b, 0);
      let t = ini;
      grupo.forEach((p, k) => {
        const novoIni = r3(t);
        t = k === grupo.length - 1 ? fim : t + ((fim - ini) * pesos[k]!) / total;
        const novoFim = r3(t);
        if (novoIni !== p.inicio || novoFim !== p.fim) {
          p.inicio = novoIni;
          p.fim = novoFim;
          p.ajustada = true;
        }
      });
    }
    i = j + 1;
  }
  return out;
}

// ------------------------------------------------------------ frases

export type PalavraPlano = {
  texto: string;
  /** Texto na tela (sem pontuação final; palavra enorme partida com `\n`). A caixa alta é do CSS (`--legenda-caixa`). */
  exibido: string;
  /** Índice na lista de entrada. */
  indice: number;
  inicio: number;
  fim: number;
  /** Quadro em que a palavra fica ativa (`round(inicio × fps)`, empurrado +1 se colidir com a anterior). */
  quadro: number;
  /** Primeiro quadro em que ela deixa de ser ativa (a próxima palavra, ou o fim da frase). */
  quadroFim: number;
  /** Linha da frase (0 = de cima). */
  linha: number;
  ajustada?: true;
};

export type Motivo = 'preferida' | 'desvio' | 'sem-saida';

export type FrasePlano = {
  id: string;
  /** Primeiro quadro (= quadro da 1ª palavra) e quadro do fim (exclusivo). */
  quadroInicio: number;
  quadroFim: number;
  inicio: number;
  fim: number;
  linhas: string[];
  palavras: PalavraPlano[];
  /** Faixa reservada para a frase (px do quadro 1080×1920): largura da área útil, altura das linhas. */
  caixa: Caixa;
  /** `preferida`: na linha-base do estilo; `desvio`: mudou para fugir de boca/olhos/rosto/bloco ou de um fundo sem contraste; `sem-saida`: nenhuma posição livre. */
  motivo: Motivo;
  /** Fração média da caixa sobre a zona do rosto (0–1), só informativa. */
  sobreRosto: number;
  /** Contraste estimado do texto com o fundo (pior quadro amostrado), quando o fundo é conhecido. */
  contraste?: number;
};

export type PlanoLegenda = {
  versao: typeof VERSAO_LEGENDA;
  fps: number;
  duracaoS: number;
  quadros: number;
  tipografia: { tamanhoPx: number; alturaLinha: number; folgaX: number; folgaY: number; larguraMax: number; minimoPx: number };
  frases: FrasePlano[];
  avisos: { codigo: string; mensagem: string; frase?: string }[];
};

/** Zonas do rosto em px no instante `t`, ou `null` sem rosto. */
export type ZonasEm = (t: number) => Zonas | null;

/** Bloco ativo que a legenda não pode cobrir: caixa em px no intervalo [inicio, fim) (s). */
export type BlocoAtivo = { id?: string; inicio: number; fim: number; caixa: Caixa };

export type EntradaLegenda = {
  palavras: readonly PalavraLegenda[];
  duracaoS: number;
  config: ConfigLegenda;
  /** Zonas do rosto (coordenadas 0–1, como no rosto.json) por instante. */
  zonasEm?: ZonasEm | null;
  blocos?: readonly BlocoAtivo[];
  /** Instantes que sempre quebram a frase (ex.: troca de clipe). */
  quebras?: readonly number[];
  /**
   * Fundo sob a legenda (quadros do vídeo base em cinza) e o contraste pedido. Com ele, o
   * custo de cada posição soma o déficit de contraste: a legenda sai de cima de roupa ou
   * parede clara sozinha. Sem ele (ou com a posição fixada no plano), só rosto e blocos contam.
   */
  contraste?: ContrasteLegenda | null;
};

/**
 * Quadros do fundo em cinza (0–255), `largura`×`altura`, representando o quadro 1080×1920.
 * `amostras(q0, q1)` devolve as imagens amostradas no intervalo [q0, q1) de quadros (pode
 * ser vazio: aquele trecho não conta).
 */
export type FundoLegenda = { largura: number; altura: number; amostras: (q0: number, q1: number) => readonly Uint8Array[] };

export type ContrasteLegenda = {
  fundo: FundoLegenda;
  /** Luminância relativa (WCAG, 0–1) da cor do texto da legenda. */
  luminanciaTexto: number;
  /** Contraste mínimo do QA (`LIMIARES_QA.contrasteMinComContorno` com contorno). */
  minimo: number;
};

type FraseBruta = { indices: number[]; linhas: number[][] };

/** Agrupa as palavras em frases curtas. Puro; exportado para teste. */
export function agruparFrases(palavras: readonly PalavraLegenda[], cfg: ConfigLegenda, quebras: readonly number[] = []): FraseBruta[] {
  const frases: FraseBruta[] = [];
  let atual: FraseBruta | null = null;
  const textoLinha = (l: number[]) => l.map((k) => textoExibido(palavras[k]!.texto)).join(' ');
  const fechar = () => {
    if (atual && atual.indices.length) frases.push(atual);
    atual = null;
  };
  for (let k = 0; k < palavras.length; k++) {
    const p = palavras[k]!;
    const ant = k > 0 ? palavras[k - 1]! : null;
    if (atual && ant) {
      const pausa = p.inicio - ant.fim > cfg.pausaQuebraS;
      const fimFrase = FIM_DE_FRASE.test(ant.texto.trim());
      const virgula = /,$/.test(ant.texto.trim()) && (atual as FraseBruta).indices.length >= 2;
      const corte = quebras.some((q) => q > ant.inicio + 1e-6 && q <= p.inicio + 1e-6);
      const colado = PREFIXOS_COLADOS.test(ant.texto.trim());
      if (!colado && (pausa || fimFrase || virgula || corte)) fechar();
    }
    // Palavra enorme (URL, termo técnico): frase só dela, partida em linhas (partesPalavra).
    if (tamanho(textoExibido(p.texto)) > cfg.maxCharsPalavra) {
      fechar();
      frases.push({ indices: [k], linhas: [[k]] });
      continue;
    }
    if (!atual) atual = { indices: [], linhas: [[]] };
    const f: FraseBruta = atual;
    const linha = f.linhas[f.linhas.length - 1]!;
    const proxima = k + 1 < palavras.length ? palavras[k + 1]! : null;
    // Um prefixo (R$) só entra numa linha se a palavra seguinte couber junto.
    const unidade = PREFIXOS_COLADOS.test(p.texto.trim()) && proxima ? `${textoExibido(p.texto)} ${textoExibido(proxima.texto)}` : textoExibido(p.texto);
    const colado = ant !== null && PREFIXOS_COLADOS.test(ant.texto.trim()) && linha.length > 0 && linha[linha.length - 1] === k - 1;
    const cabe = linha.length === 0 || colado || (tamanho(textoLinha(linha)) + 1 + tamanho(unidade) <= cfg.maxCharsLinha && linha.length < cfg.maxPalavrasLinha);
    if (cabe) linha.push(k);
    else if (f.linhas.length < cfg.maxLinhas) f.linhas.push([k]);
    else {
      fechar();
      atual = { indices: [], linhas: [[k]] };
    }
    atual!.indices.push(k);
  }
  fechar();
  return frases;
}

// ------------------------------------------------------------ posição

type Px = { x: number; y: number; w: number; h: number };
const emPx = (c: Caixa | null, cfg: ConfigLegenda, margem: number): Px | null =>
  c ? { x: c.x * cfg.quadro.largura - margem, y: c.y * cfg.quadro.altura - margem, w: c.w * cfg.quadro.largura + 2 * margem, h: c.h * cfg.quadro.altura + 2 * margem } : null;
const cruza = (a: Px, b: Px) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const sobreposicaoY = (a: Px, b: Px) => (a.x < b.x + b.w && b.x < a.x + a.w ? Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)) : 0);

/** Altura da faixa de uma frase com `n` linhas (px). */
export function alturaFrase(n: number, cfg: ConfigLegenda): number {
  return Math.ceil(n * cfg.tamanhoPx * cfg.alturaLinha + 2 * cfg.folgaY);
}

/** Faixa horizontal da legenda: a largura útil (entre as safe areas laterais). */
function faixaX(cfg: ConfigLegenda): { x: number; w: number } {
  return { x: cfg.safe.esquerda, w: cfg.quadro.largura - cfg.safe.esquerda - cfg.safe.direita };
}

/** Pesos do custo da posição (provisórios, T13). */
const PESO_ROSTO = 1;
/** Custo de mudar de posição entre frases seguidas (menos de 1 s entre elas), por fração da altura. */
const PESO_MUDANCA = 1.5;
const PASSO_PX = 4;
/** Custo por unidade de contraste abaixo do alvo (domina rosto e distância: legibilidade primeiro). */
const PESO_CONTRASTE = 10;
/**
 * Folga sobre o mínimo do QA: a estimativa usa a caixa aproximada do texto e quadros
 * amostrados (não exatamente os do QA), então mira um pouco acima.
 */
export const FOLGA_CONTRASTE = 1.2;
/** Percentil da luminância do fundo (o mesmo do QA). */
const PERCENTIL_FUNDO = 0.9;
/** Largura média de um caractere da legenda em caixa alta (fração do tamanho da fonte), para estimar a largura do texto. */
const LARGURA_CARACTERE = 0.68;

type Obstaculos = { duros: Px[][]; rosto: (Px | null)[] };

function obstaculos(q0: number, q1: number, e: EntradaLegenda): Obstaculos {
  const cfg = e.config;
  const duros: Px[][] = [];
  const rosto: (Px | null)[] = [];
  for (let q = q0; q < q1; q++) {
    const t = q / cfg.fps;
    const z = e.zonasEm ? e.zonasEm(t) : null;
    const d: Px[] = [];
    const boca = emPx(z?.boca ?? null, cfg, cfg.margemBocaPx);
    const olhos = emPx(z?.olhos ?? null, cfg, cfg.margemOlhosPx);
    if (boca) d.push(boca);
    if (olhos) d.push(olhos);
    for (const b of e.blocos ?? []) {
      if (t >= b.inicio - 1e-9 && t < b.fim - 1e-9) d.push({ x: b.caixa.x - cfg.margemBlocoPx, y: b.caixa.y - cfg.margemBlocoPx, w: b.caixa.w + 2 * cfg.margemBlocoPx, h: b.caixa.h + 2 * cfg.margemBlocoPx });
    }
    duros.push(d);
    rosto.push(emPx(z?.rosto ?? null, cfg, 0));
  }
  return { duros, rosto };
}

type Candidato = { y: number; centro: number; custo: number; cruzamento: number; rosto: number; preferido: boolean; contraste: number | null };

/**
 * Estimador do contraste de uma frase: o pior (menor) contraste entre o texto e o
 * percentil 90 da luminância do fundo sob a faixa [y, y + h) da caixa estimada do
 * texto, em todos os quadros amostrados da frase. Pré-calcula, por quadro, os
 * histogramas acumulados por linha da imagem (256 níveis) só nas colunas do texto.
 */
export function estimadorContraste(c: ContrasteLegenda, q0: number, q1: number, xTexto: { x: number; w: number }, cfg: Pick<ConfigLegenda, 'quadro'>): ((y: number, h: number) => number) | null {
  const imgs = c.fundo.amostras(q0, q1);
  if (!imgs.length) return null;
  const { largura: W, altura: A } = c.fundo;
  const sx = W / cfg.quadro.largura;
  const sy = A / cfg.quadro.altura;
  const x0 = Math.max(0, Math.floor(xTexto.x * sx));
  const x1 = Math.min(W, Math.ceil((xTexto.x + xTexto.w) * sx));
  const acumulados = imgs.map((img) => {
    const acc = new Int32Array((A + 1) * 256);
    for (let r = 0; r < A; r++) {
      const base = (r + 1) * 256;
      acc.set(acc.subarray(r * 256, r * 256 + 256), base);
      for (let x = x0; x < x1; x++) acc[base + img[r * W + x]!]!++;
    }
    return acc;
  });
  const lin = Array.from({ length: 256 }, (_, v) => linear(v));
  return (y, h) => {
    const r0 = Math.max(0, Math.floor(y * sy));
    const r1 = Math.min(A, Math.ceil((y + h) * sy));
    let pior = 0;
    for (const acc of acumulados) {
      const n = (r1 - r0) * (x1 - x0);
      if (n <= 0) continue;
      const alvo = PERCENTIL_FUNDO * n;
      let soma = 0;
      for (let v = 0; v < 256; v++) {
        soma += acc[r1 * 256 + v]! - acc[r0 * 256 + v]!;
        if (soma >= alvo) {
          if (lin[v]! > pior) pior = lin[v]!;
          break;
        }
      }
    }
    return razaoContraste(c.luminanciaTexto, pior);
  };
}

/** Caixa horizontal aproximada do texto de uma frase (centrada na faixa, como o CSS do bloco). */
function caixaTexto(linhas: readonly string[], cfg: ConfigLegenda): { x: number; w: number } {
  const faixa = faixaX(cfg);
  const maior = Math.max(1, ...linhas.map((l) => tamanho(l)));
  const w = Math.min(faixa.w, Math.ceil(maior * LARGURA_CARACTERE * cfg.tamanhoPx + 2 * cfg.folgaX));
  return { x: faixa.x + (faixa.w - w) / 2, w };
}

/**
 * Posições possíveis do topo da faixa de uma frase: de 4 em 4 px na área útil, mais a
 * preferida (linha-base do estilo). Válida = não cruza boca, olhos nem blocos em nenhum
 * quadro da frase. Custo próprio: distância da linha-base (fração da altura) + 1 × fração
 * média da faixa sobre a zona do rosto + 10 × o déficit de contraste (abaixo de 1,2 × o
 * mínimo do QA), quando o fundo é conhecido. Se nenhuma é válida, ficam só as de menor cruzamento.
 */
function candidatos(h: number, obs: Obstaculos, cfg: ConfigLegenda, contraste: ((y: number, h: number) => number) | null, minimo: number): Candidato[] {
  const { x, w } = faixaX(cfg);
  const H = cfg.quadro.altura;
  const yMin = cfg.safe.topo;
  const yMax = Math.max(yMin, H - cfg.safe.base - h);
  const preferido = Math.round(Math.min(yMax, Math.max(yMin, cfg.linhaBase * H - h / 2)));
  const ys = [preferido];
  for (let y = yMin; y <= yMax; y += PASSO_PX) if (y !== preferido) ys.push(y);
  if (!ys.includes(Math.floor(yMax))) ys.push(Math.floor(yMax));
  const alvo = minimo * FOLGA_CONTRASTE;
  const todos = ys.map((y): Candidato => {
    const caixa = { x, y, w, h };
    let cruzamento = 0;
    let rosto = 0;
    obs.duros.forEach((lista, i) => {
      for (const o of lista) if (cruza(caixa, o)) cruzamento += sobreposicaoY(caixa, o) + 1;
      const r = obs.rosto[i];
      if (r) rosto += sobreposicaoY(caixa, r) / h;
    });
    const fracRosto = obs.duros.length ? rosto / obs.duros.length : 0;
    const c = contraste ? contraste(y, h) : null;
    const deficit = c === null ? 0 : Math.max(0, alvo - c);
    return {
      y,
      centro: y + h / 2,
      custo: Math.abs(y - preferido) / H + PESO_ROSTO * fracRosto + PESO_CONTRASTE * deficit,
      cruzamento,
      rosto: fracRosto,
      preferido: y === preferido,
      contraste: c,
    };
  });
  const menor = Math.min(...todos.map((c) => c.cruzamento));
  return todos.filter((c) => c.cruzamento === menor);
}

/**
 * Escolha conjunta das posições (programação dinâmica): soma dos custos próprios +
 * 1,5 × deslocamento do centro entre frases seguidas (se a anterior terminou há menos
 * de 1 s). Assim a legenda não fica pulando entre o topo e a base por causa de uma
 * frase: só muda de lugar quando compensa. Empate: a candidata de menor índice
 * (a preferida vem primeiro). Determinístico.
 */
function escolherPosicoes(lista: Candidato[][], colada: boolean[], H: number): number[] {
  const n = lista.length;
  if (n === 0) return [];
  const custo: number[][] = [lista[0]!.map((c) => c.custo)];
  const de: number[][] = [lista[0]!.map(() => -1)];
  for (let i = 1; i < n; i++) {
    const ant = lista[i - 1]!;
    const cAnt = custo[i - 1]!;
    let melhorLivre = 0;
    for (let k = 1; k < ant.length; k++) if (cAnt[k]! < cAnt[melhorLivre]! - 1e-12) melhorLivre = k;
    const linha: number[] = [];
    const origem: number[] = [];
    for (const c of lista[i]!) {
      let mk = melhorLivre;
      let mv = cAnt[melhorLivre]!;
      if (colada[i]) {
        mv = Infinity;
        for (let k = 0; k < ant.length; k++) {
          const v = cAnt[k]! + (PESO_MUDANCA * Math.abs(ant[k]!.centro - c.centro)) / H;
          if (v < mv - 1e-12) {
            mv = v;
            mk = k;
          }
        }
      }
      linha.push(mv + c.custo);
      origem.push(mk);
    }
    custo.push(linha);
    de.push(origem);
  }
  const escolha: number[] = new Array(n);
  const ult = custo[n - 1]!;
  let j = 0;
  for (let k = 1; k < ult.length; k++) if (ult[k]! < ult[j]! - 1e-12) j = k;
  for (let i = n - 1; i >= 0; i--) {
    escolha[i] = j;
    j = de[i]![j]!;
  }
  return escolha;
}

// ------------------------------------------------------------ plano

/**
 * Plano da legenda. Tempos de entrada em segundos (relativos ao início da
 * composição ou da instância); saída em quadros e px. Determinístico.
 */
export function planejarLegenda(e: EntradaLegenda): PlanoLegenda {
  const cfg = e.config;
  const fps = cfg.fps;
  const quadros = Math.round(e.duracaoS * fps);
  const avisos: PlanoLegenda['avisos'] = [];
  const palavras = redistribuirTempos(e.palavras, cfg.minPalavraS);
  const brutas = agruparFrases(palavras, cfg, e.quebras ?? []);

  // Quadro de cada palavra: estritamente crescente (cada palavra fica ativa pelo menos um quadro).
  const quadroPalavra: number[] = [];
  let ultimo = -1;
  for (const p of palavras) {
    const q = Math.max(Math.round(p.inicio * fps), ultimo + 1);
    quadroPalavra.push(q);
    ultimo = q;
  }

  // 1ª passada: tempos e candidatas de cada frase.
  type Prep = { b: FraseBruta; q0: number; q1: number; h: number; linhas: string[]; cands: Candidato[] };
  const preps: Prep[] = [];
  brutas.forEach((b, i) => {
    const primeira = b.indices[0]!;
    const ultima = b.indices[b.indices.length - 1]!;
    const q0 = quadroPalavra[primeira]!;
    if (q0 >= quadros) {
      avisos.push({ codigo: 'frase-fora', mensagem: `A frase que começa em "${palavras[primeira]!.texto}" fica depois do fim (${e.duracaoS} s).` });
      return;
    }
    const proxima = brutas[i + 1];
    const qProx = proxima ? Math.min(quadros, quadroPalavra[proxima.indices[0]!]!) : quadros;
    const qUltima = quadroPalavra[ultima]!;
    let q1 = Math.round((palavras[ultima]!.fim + cfg.segurarS) * fps);
    q1 = Math.max(q1, q0 + Math.round(cfg.permanenciaMinS * fps), qUltima + 1);
    q1 = Math.min(q1, qProx, quadros);
    if (q1 <= qUltima) q1 = Math.min(quadros, qUltima + 1);
    const linhas =
      b.indices.length === 1
        ? partesPalavra(textoExibido(palavras[b.indices[0]!]!.texto), cfg.maxCharsPalavra)
        : b.linhas.map((l) => l.map((k) => textoExibido(palavras[k]!.texto)).join(' '));
    const h = alturaFrase(linhas.length, cfg);
    const est = e.contraste ? estimadorContraste(e.contraste, q0, q1, caixaTexto(linhas, cfg), cfg) : null;
    preps.push({ b, q0, q1, h, linhas, cands: candidatos(h, obstaculos(q0, q1, e), cfg, est, e.contraste?.minimo ?? 0) });
  });

  // 2ª passada: posições escolhidas juntas.
  const colada = preps.map((p, i) => i > 0 && (p.q0 - preps[i - 1]!.q1) / fps < 1);
  const escolha = escolherPosicoes(preps.map((p) => p.cands), colada, cfg.quadro.altura);

  const frases: FrasePlano[] = [];
  const { x, w: larguraFaixa } = faixaX(cfg);
  preps.forEach((pr, i) => {
    const { b, q0, q1, h } = pr;
    const c = pr.cands[escolha[i]!]!;
    const motivo: Motivo = c.cruzamento > 0 ? 'sem-saida' : c.preferido ? 'preferida' : 'desvio';
    const id = `f${String(i + 1).padStart(3, '0')}`;
    if (motivo === 'sem-saida') {
      avisos.push({ codigo: 'legenda-sem-posicao-livre', mensagem: `A frase ${id} não achou posição fora da boca, dos olhos e dos blocos; ficou na de menor cruzamento.`, frase: id });
    } else if (c.contraste !== null && e.contraste && c.contraste < e.contraste.minimo) {
      avisos.push({
        codigo: 'legenda-pouco-contraste',
        mensagem: `A frase ${id} não achou um fundo com contraste (estimado ${c.contraste.toFixed(2)}:1; mínimo ${e.contraste.minimo}:1) fora da boca, dos olhos e dos blocos.`,
        frase: id,
      });
    }
    const linhaDe = new Map<number, number>();
    b.linhas.forEach((l, n) => l.forEach((k) => linhaDe.set(k, n)));
    const pp: PalavraPlano[] = b.indices.map((k, n) => {
      const p = palavras[k]!;
      const w: PalavraPlano = {
        texto: p.texto,
        exibido: partesPalavra(textoExibido(p.texto), cfg.maxCharsPalavra).join('\n'),
        indice: k,
        inicio: p.inicio,
        fim: p.fim,
        quadro: quadroPalavra[k]!,
        quadroFim: n + 1 < b.indices.length ? quadroPalavra[b.indices[n + 1]!]! : q1,
        linha: linhaDe.get(k)!,
      };
      if (p.ajustada) w.ajustada = true;
      return w;
    });
    frases.push({
      id,
      quadroInicio: q0,
      quadroFim: q1,
      inicio: r3(q0 / fps),
      fim: r3(q1 / fps),
      linhas: pr.linhas,
      palavras: pp,
      caixa: { x, y: c.y, w: larguraFaixa, h },
      motivo,
      sobreRosto: Math.round(c.rosto * 1000) / 1000,
      ...(c.contraste !== null ? { contraste: Math.round(c.contraste * 100) / 100 } : {}),
    });
  });
  return {
    versao: VERSAO_LEGENDA,
    fps,
    duracaoS: e.duracaoS,
    quadros,
    tipografia: {
      tamanhoPx: cfg.tamanhoPx,
      alturaLinha: cfg.alturaLinha,
      folgaX: cfg.folgaX,
      folgaY: cfg.folgaY,
      larguraMax: faixaX(cfg).w,
      minimoPx: 28,
    },
    frases,
    avisos,
  };
}

// ------------------------------------------------------------ edição → legenda

/** Palavras da timeline no intervalo [inicio, fim) da edição, com o tempo relativo a `inicio`. */
export function palavrasDaTimeline(tl: Pick<Timeline, 'transcricao'>, inicio = 0, fim = Infinity): PalavraLegenda[] {
  return tl.transcricao.palavras
    .filter((p) => p.inicio >= inicio - 1e-6 && p.inicio < fim - 1e-6)
    .map((p) => ({ texto: p.texto, inicio: r3(p.inicio - inicio), fim: r3(p.fim - inicio) }));
}

/** Trocas de clipe da timeline (tempo relativo a `inicio`), para quebrar a frase. */
export function quebrasDaTimeline(tl: Pick<Timeline, 'juncoes'>, inicio = 0): number[] {
  return tl.juncoes.filter((j) => j.tipo === 'clipe').map((j) => r3(j.t - inicio));
}

/**
 * Amostra do rosto da edição no instante `t` (relativo a `inicio`): leva o tempo
 * ao clipe original pela timeline (`paraOriginal`) e interpola o rosto.json
 * daquele clipe. Exato nas junções (não interpola através de um corte).
 */
export function rostoDaEdicaoEm(
  tl: Pick<Timeline, 'trechos'>,
  rostos: Readonly<Record<string, Pick<ArquivoRosto, 'amostras'>>>,
  t: number,
  inicio = 0,
): AmostraRosto | null {
  const o = paraOriginal(tl, t + inicio);
  if (!o) return null;
  const r = rostos[o.clipe];
  if (!r) return null;
  const a = amostraEm(r, o.t);
  return a ? { ...a, t } : null;
}

/** `zonasEm` para `planejarLegenda` a partir da timeline e dos rosto.json por clipe. */
export function zonasDaEdicao(tl: Pick<Timeline, 'trechos'>, rostos: Readonly<Record<string, Pick<ArquivoRosto, 'amostras'>>>, inicio = 0): ZonasEm {
  return (t) => {
    const a = rostoDaEdicaoEm(tl, rostos, t, inicio);
    return a && a.detectado ? a.zonas : null;
  };
}
