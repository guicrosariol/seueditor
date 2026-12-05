// Decupagem técnica e cortes (T08, D14, D15).
//
// Princípio (decisão do dono no T07): as bordas das palavras do whisper erram
// ±0,1–0,3 s (às vezes mais). As palavras dizem O QUE se fala e onde,
// aproximadamente; a envoltória de energia (os `silencios` medidos no T07)
// diz ONDE cortar. Nenhum corte cai dentro de fala (energia acima do limiar).
//
// Etapas (tudo puro, testável sem motor):
//   1. `analisarClipe`: ilhas de fala = trechos entre os silêncios medidos;
//      ilhas fracas ou curtas (estalo, ruído) viram parte da pausa. Cada
//      palavra é ancorada numa ilha (`ancorarPalavras`, programação dinâmica
//      que respeita a ordem, a distância e a pontuação) e seus tempos são
//      encaixados dentro dela.
//   2. `sugerirCortesClipe`: candidatos (silêncio, pausa dramática, tropeço,
//      retake, fala não transcrita), cada um com o intervalo a remover. As
//      bordas caem dentro da pausa, com o respiro, no ponto de menor energia
//      da grade de quadros (`escolherPonto`).
//   3. `montarTimeline`: aplica as decisões (ou as sugestões), une os clipes
//      na ordem de envio e gera o mapa de tempo e a transcrição remapeada.
//   4. `paraEditado` / `paraOriginal`: mapa de tempo, funções puras.

import type { Mensagem } from './cli.ts';
import type { ParametrosCortes } from './aprendizado.ts';
import type { Envoltoria, Palavra, TranscricaoClipe } from './transcricao.ts';

// ------------------------------------------------------------------ constantes

export const VERSAO_CORTES = 1;
export const ARQUIVO_CORTES = 'cortes.json';
export const ARQUIVO_TIMELINE = 'timeline.json';

/** Grade das bordas de corte: os trechos têm um número inteiro de quadros (D20: 30 fps). */
export const FPS_TIMELINE = 30;
/** Micro-fade de áudio em cada junção, para evitar clique (aplicado no T16/T17). */
export const CROSSFADE_MS = 10;

/** Ilha com pico abaixo de `limiar + isto` (dB) é ruído (estalo, respiração fraca), não fala. */
export const RUIDO_ACIMA_LIMIAR_DB = 15;
/** Ilha mais curta que isto é ruído. */
export const ILHA_MIN_S = 0.05;
/** Quanto a borda pode andar além do respiro, procurando o ponto de menor energia. */
export const FOLGA_AJUSTE_S = 0.05;
/** Raio em que o nível tem de ficar abaixo do limiar em volta de uma borda (o crossfade). */
export const RAIO_BORDA_S = 0.01;

/** Retake: a 1ª tentativa tem no máximo estas palavras e começa até este tempo antes da 2ª. */
export const RETAKE_MAX_PALAVRAS = 8;
export const RETAKE_MAX_S = 6;

/**
 * Pausa dramática: a pausa (≥ `silencio_min_ms`) vem depois de uma pergunta
 * ("?"), de reticências/dois-pontos ou de uma palavra de virada. Como o tempo
 * das palavras é aproximado, vale a pausa que encosta (com folga de 0,3 s) no
 * vão entre essa palavra e a seguinte.
 */
export const VIRADAS = ['mas', 'porem', 'so que', 'e ai', 'ai', 'resultado', 'spoiler', 'adivinha', 'surpresa', 'olha so', 'sabe o que'];
export const FOLGA_PAUSA_DRAMATICA_S = 0.3;

/**
 * Muletas e interjeições. Uma ilha só com estas palavras (com ao menos uma
 * que não seja "e") é candidata a tropeço.
 */
export const MULETAS = [
  'é', 'eh', 'éh', 'ah', 'ãh', 'ã', 'ãã', 'hã', 'hãã', 'ahn', 'han', 'hum', 'humm', 'hmm', 'hm', 'uh', 'uhm',
  'tipo', 'né', 'então', 'assim', 'bom', 'enfim', 'ok', 'tá', 'aí', 'sabe', 'e',
];

// ------------------------------------------------------------------ tipos

export type Intervalo = { inicio: number; fim: number };

export type Ilha = Intervalo & {
  /** Maior nível da envoltória na ilha, em dBFS. */
  picoDb: number;
  /** Índices das palavras ancoradas nela: [primeira, última], ou `null`. */
  palavras: [number, number] | null;
};

/** Pausa entre duas ilhas de fala (ou entre a borda do clipe e uma ilha). */
export type Lacuna = Intervalo & {
  /** Índice da ilha antes da pausa (`null`: começo do clipe). */
  antes: number | null;
  /** Índice da ilha depois (`null`: fim do clipe). */
  depois: number | null;
};

export type AnaliseClipe = {
  clipe: string;
  duracaoS: number;
  /** Duração arredondada para baixo na grade de quadros: o fim útil do clipe. */
  duracaoUtilS: number;
  limiarDb: number;
  ilhas: Ilha[];
  /** Ilhas descartadas como ruído (ficam dentro das pausas). */
  ruidos: (Intervalo & { picoDb: number })[];
  lacunas: Lacuna[];
  /** Ilha de cada palavra (índice em `ilhas`; -1 se o clipe não tem fala). */
  ilhaDaPalavra: number[];
  /** Tempos de cada palavra encaixados na sua ilha. */
  palavrasAncoradas: Intervalo[];
};

export type TipoCandidato = 'silencio' | 'pausa-dramatica' | 'tropeco' | 'retake' | 'fala-nao-transcrita';
export type Acao = 'cortar' | 'manter';

export const TIPOS_CANDIDATO: readonly TipoCandidato[] = ['silencio', 'pausa-dramatica', 'tropeco', 'retake', 'fala-nao-transcrita'];
export const PREFIXO_ID: Record<TipoCandidato, string> = {
  silencio: 'sil',
  'pausa-dramatica': 'pd',
  tropeco: 'tr',
  retake: 'rt',
  'fala-nao-transcrita': 'fnt',
};

export type Decisao = { acao: Acao; motivo?: string; em: string };

export type Candidato = {
  /** Ex.: `rt-01-02` (tipo, clipe, sequência). */
  id: string;
  tipo: TipoCandidato;
  clipe: string;
  /** Trecho em questão, no tempo original do clipe (a pausa, a 1ª tentativa, a ilha...). */
  inicio: number;
  fim: number;
  /** O que sai com a ação "cortar" (bordas já ajustadas). */
  corte: Intervalo;
  /** Só pausa dramática: o excesso que sai mesmo com "manter" (a pausa fica com `pausa_dramatica_max_ms`). */
  corteSeManter?: Intervalo | null;
  /** Texto envolvido (palavras ancoradas no trecho; na pausa, a palavra antes e a depois). */
  texto: string;
  /** Índices das palavras do clipe que saem com "cortar": [primeira, última], ou `null`. */
  palavras: [number, number] | null;
  sugestao: Acao;
  motivo: string;
  /** Precisa do olhar do agente (tudo menos silêncio simples). */
  semantico: boolean;
  /** As duas bordas do corte caem em energia abaixo do limiar. */
  bordasSeguras: boolean;
  /** Gravada por `cortes decidir`. Vence a sugestão. */
  decisao: Decisao | null;
  /** Só retake: a tentativa que fica. */
  mantida?: { inicio: number; fim: number; texto: string };
  /** `agente`: marcado com `cortes adicionar` (o script não achou sozinho). Ausente: proposto pelo script. */
  origem?: 'agente';
  /** Só origem agente: o intervalo pedido, antes de encaixar as bordas na energia. */
  pedido?: Intervalo;
  /** Só origem agente: nível (dBFS, ±10 ms) em cada borda do corte. */
  niveisBordaDb?: [number, number];
  /**
   * A fala cortada não está na transcrição (o whisper a apagou) e as palavras
   * ancoradas no trecho foram ditas depois dele: na timeline elas ficam,
   * encaixadas no começo do trecho seguinte, em vez de saírem.
   */
  manterPalavras?: true;
};

export type ClipeCortes = {
  clipe: string;
  ordem: number;
  duracaoS: number;
  duracaoUtilS: number;
  limiarDb: number;
  ilhas: Ilha[];
  ruidos: (Intervalo & { picoDb: number })[];
  /** Tempos de cada palavra (mesmos índices da transcrição) encaixados na sua ilha. */
  palavrasAncoradas: [number, number][];
  /** Diagnóstico: palavras que o whisper pôs fora de qualquer ilha de fala e ilhas sem palavra. */
  observacoes: {
    palavras: number;
    /** Palavras cujo tempo do whisper estava a mais de 0,1 s da ilha em que foram ancoradas. */
    palavrasForaDeIlha: number;
    ilhasSemPalavra: number;
    /** Soma das ilhas de fala sem palavra transcrita, em segundos. */
    falaSemPalavraS: number;
  };
};

/** `projetos/<p>/cortes.json`. */
export type ArquivoCortes = {
  versao: typeof VERSAO_CORTES;
  projeto: string;
  estilo: string;
  parametros: ParametrosCortes;
  origemParametros: Record<string, 'estilo' | 'aprendizado' | 'padrao'>;
  aprendizado: string | null;
  fps: number;
  clipes: ClipeCortes[];
  candidatos: Candidato[];
  /** Decisões de candidatos que não existem nesta sugestão; voltam se o candidato reaparecer. */
  decisoesGuardadas: DecisaoGuardada[];
  geradoEm: string;
  atualizadoEm: string;
};

// ------------------------------------------------------------------ utilidades

const EPS = 1e-6;

export function arred(x: number, casas = 6): number {
  const f = 10 ** casas;
  return Math.round(x * f) / f;
}

/** Normaliza para comparar falas: minúsculas, sem acento, só letras e números. */
export function normalizarPalavra(texto: string): string {
  return texto
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/** Minúsculas, sem pontuação, com acento (para as muletas: "é" ≠ "e"). */
function semPontuacao(texto: string): string {
  return texto.normalize('NFC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
}

const SET_MULETAS = new Set(MULETAS.map((m) => m.normalize('NFC')));

export function ehMuleta(texto: string): boolean {
  return SET_MULETAS.has(semPontuacao(texto));
}

function pontuacaoFinal(texto: string): 'forte' | 'fraca' | null {
  const t = texto.replace(/["'”’)\]]+$/, '');
  if (/[.?!…]$/.test(t)) return 'forte';
  if (/[,;:—-]$/.test(t)) return 'fraca';
  return null;
}

/** Nível máximo da envoltória (dBFS) nas janelas que tocam [t - raio, t + raio]. */
export function nivelEm(env: Envoltoria, t: number, raio = RAIO_BORDA_S): number {
  const n = env.db.length;
  if (n === 0) return -120;
  const a = Math.max(0, Math.floor((t - raio) / env.janelaS + EPS));
  const b = Math.min(n - 1, Math.ceil((t + raio) / env.janelaS - EPS) - 1);
  let max = -Infinity;
  for (let j = a; j <= Math.max(a, b); j++) max = Math.max(max, env.db[Math.min(j, n - 1)]!);
  return max;
}

function picoEntre(env: Envoltoria, a: number, b: number): number {
  const n = env.db.length;
  let max = -Infinity;
  const ja = Math.max(0, Math.floor(a / env.janelaS + EPS));
  const jb = Math.min(n, Math.ceil(b / env.janelaS - EPS));
  for (let j = ja; j < jb; j++) max = Math.max(max, env.db[j]!);
  return Number.isFinite(max) ? max : -120;
}

export type Ponto = { t: number; seguro: boolean; nivelDb: number };

/**
 * Escolhe uma borda de corte na grade de quadros dentro de [de, ate]: o ponto
 * de menor energia cujo entorno (±`RAIO_BORDA_S`) fica abaixo do limiar.
 * Empate: o mais perto de `preferir`. Se não há ponto seguro na faixa, procura
 * em `[limite.inicio, limite.fim]` o seguro mais perto da faixa; se nem assim,
 * devolve o de menor energia com `seguro: false`.
 */
export function escolherPonto(
  env: Envoltoria,
  limiarDb: number,
  de: number,
  ate: number,
  preferir: number,
  limite: Intervalo = { inicio: de, fim: ate },
  fps = FPS_TIMELINE,
): Ponto {
  const grade = (a: number, b: number): number[] => {
    const pts: number[] = [];
    for (let k = Math.ceil(a * fps - EPS); k <= Math.floor(b * fps + EPS); k++) pts.push(arred(k / fps));
    return pts;
  };
  let pts = grade(de, ate);
  if (pts.length === 0) {
    // Faixa menor que um quadro: o quadro mais perto do meio, dentro do limite.
    const meio = (de + ate) / 2;
    pts = grade(limite.inicio, limite.fim).sort((x, y) => Math.abs(x - meio) - Math.abs(y - meio)).slice(0, 1);
    if (pts.length === 0) pts = [arred(Math.round(meio * fps) / fps)];
  }
  const avaliar = (lista: number[], alvo: number): Ponto | null => {
    let melhor: Ponto | null = null;
    for (const t of lista) {
      const nivelDb = nivelEm(env, t);
      if (nivelDb >= limiarDb) continue;
      if (
        !melhor ||
        nivelDb < melhor.nivelDb - 0.05 ||
        (Math.abs(nivelDb - melhor.nivelDb) <= 0.05 && Math.abs(t - alvo) < Math.abs(melhor.t - alvo))
      ) {
        melhor = { t, seguro: true, nivelDb };
      }
    }
    return melhor;
  };
  const naFaixa = avaliar(pts, preferir);
  if (naFaixa) return naFaixa;
  // Expande para o resto da pausa: o ponto seguro mais perto da faixa.
  const fora = grade(limite.inicio, limite.fim)
    .filter((t) => nivelEm(env, t) < limiarDb)
    .sort((x, y) => Math.abs(x - preferir) - Math.abs(y - preferir));
  if (fora.length) return { t: fora[0]!, seguro: true, nivelDb: nivelEm(env, fora[0]!) };
  let pior: Ponto = { t: pts[0]!, seguro: false, nivelDb: nivelEm(env, pts[0]!) };
  for (const t of pts) {
    const nivelDb = nivelEm(env, t);
    if (nivelDb < pior.nivelDb) pior = { t, seguro: false, nivelDb };
  }
  return pior;
}

// ------------------------------------------------------------------ ilhas e ancoragem

/** Penalidades (em segundos de distância) da ancoragem. */
const P_JUNTO_APOS_PONTO = 0.25;
const P_SEPARA_SEM_PONTUACAO = 0.15;
const P_SEPARA_APOS_VIRGULA = 0.05;

function distancia(p: Intervalo, i: Intervalo): number {
  return Math.max(0, i.inicio - p.fim, p.inicio - i.fim);
}

/**
 * Ancora cada palavra numa ilha de fala, respeitando a ordem (índices não
 * decrescentes). Custo: distância da palavra à ilha, mais uma penalidade por
 * deixar na mesma ilha duas palavras separadas por ponto final/interrogação
 * (fala costuma pausar ali) ou por separar em ilhas diferentes duas palavras
 * sem pontuação entre elas. Devolve o índice da ilha de cada palavra.
 */
export function ancorarPalavras(palavras: Pick<Palavra, 'texto' | 'inicio' | 'fim'>[], ilhas: Intervalo[]): number[] {
  const W = palavras.length;
  const K = ilhas.length;
  if (W === 0) return [];
  if (K === 0) return palavras.map(() => -1);
  const volta = new Int32Array(W * K);
  let ant = new Float64Array(K);
  for (let k = 0; k < K; k++) ant[k] = distancia(palavras[0]!, ilhas[k]!);
  for (let w = 1; w < W; w++) {
    const atual = new Float64Array(K);
    const pont = pontuacaoFinal(palavras[w - 1]!.texto);
    const pJunto = pont === 'forte' ? P_JUNTO_APOS_PONTO : 0;
    const pSepara = pont === 'forte' ? 0 : pont === 'fraca' ? P_SEPARA_APOS_VIRGULA : P_SEPARA_SEM_PONTUACAO;
    let minPrefixo = Infinity;
    let argPrefixo = -1;
    for (let k = 0; k < K; k++) {
      const junto = ant[k]! + pJunto;
      const separa = minPrefixo + pSepara;
      const custo = distancia(palavras[w]!, ilhas[k]!);
      if (junto <= separa) {
        atual[k] = junto + custo;
        volta[w * K + k] = k;
      } else {
        atual[k] = separa + custo;
        volta[w * K + k] = argPrefixo;
      }
      if (ant[k]! < minPrefixo) {
        minPrefixo = ant[k]!;
        argPrefixo = k;
      }
    }
    ant = atual;
  }
  const res = new Array<number>(W);
  let k = 0;
  for (let j = 1; j < K; j++) if (ant[j]! < ant[k]!) k = j;
  for (let w = W - 1; w >= 0; w--) {
    res[w] = k;
    if (w > 0) k = volta[w * K + k]!;
  }
  return res;
}

/** Ilhas de fala, ruídos e pausas de um clipe, e a ancoragem das palavras. */
export function analisarClipe(
  t: Pick<TranscricaoClipe, 'clipe' | 'duracaoS' | 'palavras' | 'silencios' | 'ruido'>,
  env: Envoltoria,
  fps = FPS_TIMELINE,
): AnaliseClipe {
  const duracaoS = t.duracaoS;
  const duracaoUtilS = arred(Math.floor(duracaoS * fps + EPS) / fps);
  const limiarDb = t.ruido.limiarDb;
  const brutas: Intervalo[] = [];
  let ant = 0;
  for (const s of [...t.silencios].sort((a, b) => a.inicio - b.inicio)) {
    if (s.inicio > ant + EPS) brutas.push({ inicio: ant, fim: s.inicio });
    ant = Math.max(ant, s.fim);
  }
  if (duracaoS > ant + EPS) brutas.push({ inicio: ant, fim: duracaoS });
  const ilhas: Ilha[] = [];
  const ruidos: (Intervalo & { picoDb: number })[] = [];
  for (const b of brutas) {
    const picoDb = arred(picoEntre(env, b.inicio, b.fim), 1);
    const fim = Math.min(b.fim, duracaoUtilS);
    if (fim <= b.inicio + EPS) continue;
    if (fim - b.inicio < ILHA_MIN_S || picoDb < limiarDb + RUIDO_ACIMA_LIMIAR_DB) {
      ruidos.push({ inicio: arred(b.inicio), fim: arred(fim), picoDb });
    } else {
      ilhas.push({ inicio: arred(b.inicio), fim: arred(fim), picoDb, palavras: null });
    }
  }
  const ilhaDaPalavra = ancorarPalavras(t.palavras, ilhas);
  const palavrasAncoradas: Intervalo[] = t.palavras.map((p, i) => {
    const k = ilhaDaPalavra[i]!;
    if (k < 0) return { inicio: p.inicio, fim: p.fim };
    const il = ilhas[k]!;
    const inicio = Math.min(Math.max(p.inicio, il.inicio), il.fim);
    const fim = Math.min(Math.max(p.fim, il.inicio), il.fim);
    return { inicio: arred(inicio, 3), fim: arred(Math.max(inicio, fim), 3) };
  });
  ilhaDaPalavra.forEach((k, i) => {
    if (k < 0) return;
    const il = ilhas[k]!;
    il.palavras = il.palavras ? [il.palavras[0], i] : [i, i];
  });
  const lacunas: Lacuna[] = [];
  let fimAnt = 0;
  ilhas.forEach((il, k) => {
    lacunas.push({ inicio: arred(fimAnt), fim: il.inicio, antes: k === 0 ? null : k - 1, depois: k });
    fimAnt = il.fim;
  });
  lacunas.push({ inicio: arred(fimAnt), fim: duracaoUtilS, antes: ilhas.length ? ilhas.length - 1 : null, depois: null });
  return { clipe: t.clipe, duracaoS, duracaoUtilS, limiarDb, ilhas, ruidos, lacunas, ilhaDaPalavra, palavrasAncoradas };
}

// ------------------------------------------------------------------ bordas

/** Borda de saída numa pausa: a fala anterior termina, mais o respiro. */
function bordaSaida(env: Envoltoria, a: AnaliseClipe, l: Lacuna, respiroS: number): Ponto {
  if (l.antes === null) return { t: 0, seguro: true, nivelDb: -120 };
  const d = l.fim - l.inicio;
  const r = Math.min(respiroS, d * 0.4);
  const de = l.inicio + r;
  const ate = Math.min(de + FOLGA_AJUSTE_S, l.inicio + d / 2);
  return escolherPonto(env, a.limiarDb, de, Math.max(de, ate), de, l);
}

/** Borda de entrada numa pausa: a fala seguinte começa, menos o respiro. */
function bordaEntrada(env: Envoltoria, a: AnaliseClipe, l: Lacuna, respiroS: number): Ponto {
  if (l.depois === null) return { t: a.duracaoUtilS, seguro: true, nivelDb: -120 };
  const d = l.fim - l.inicio;
  const r = Math.min(respiroS, d * 0.4);
  const ate = l.fim - r;
  const de = Math.max(ate - FOLGA_AJUSTE_S, l.fim - d / 2);
  return escolherPonto(env, a.limiarDb, Math.min(de, ate), ate, ate, l);
}

/** Ponto de corte dentro de uma ilha (sem pausa medida): o vale abaixo do limiar mais perto de `t`. */
function valeNaIlha(env: Envoltoria, a: AnaliseClipe, ilha: Ilha, t: number): Ponto {
  const de = Math.max(ilha.inicio, t - 0.3);
  const ate = Math.min(ilha.fim, t + 0.15);
  return escolherPonto(env, a.limiarDb, de, ate, t, { inicio: de, fim: ate });
}

/**
 * Corte pedido pelo agente (ex.: retake que o whisper apagou da transcrição,
 * achado pela re-transcrição do `cortes conferir`). Cada borda pedida é
 * encaixada na energia: dentro de uma pausa, vira a borda de saída/entrada
 * com respiro; dentro de uma ilha de fala, vai para o vale de menor energia
 * a até 0,15 s (seguro só se abaixo do limiar).
 */
export function corteManual(a: AnaliseClipe, env: Envoltoria, p: ParametrosCortes, pedido: Intervalo): { corte: Intervalo; seguro: boolean; niveis: [number, number] } {
  const r = p.respiro_ms / 1000;
  const lacunaEm = (t: number) => a.lacunas.find((l) => t >= l.inicio - 0.05 && t <= l.fim + 0.05 && l.fim > l.inicio);
  const ilhaEm = (t: number) =>
    a.ilhas.find((il) => t >= il.inicio && t <= il.fim) ?? { inicio: Math.max(0, t - 0.15), fim: t + 0.15, picoDb: 0, palavras: null };
  const vale = (t: number): Ponto => {
    const il = ilhaEm(t);
    const de = Math.max(il.inicio, t - 0.15);
    const ate = Math.min(il.fim, t + 0.15);
    return escolherPonto(env, a.limiarDb, de, ate, t, { inicio: de, fim: ate });
  };
  const la = lacunaEm(pedido.inicio);
  const lb = lacunaEm(pedido.fim);
  const s = pedido.inicio <= 1e-6 ? { t: 0, seguro: true, nivelDb: -120 } : la ? bordaSaida(env, a, la, r) : vale(pedido.inicio);
  const e = pedido.fim >= a.duracaoUtilS - 1e-6 ? { t: a.duracaoUtilS, seguro: true, nivelDb: -120 } : lb ? bordaEntrada(env, a, lb, r) : vale(pedido.fim);
  return { corte: { inicio: s.t, fim: Math.max(e.t, s.t) }, seguro: s.seguro && e.seguro, niveis: [arred(nivelEm(env, s.t), 1), arred(nivelEm(env, e.t), 1)] };
}

/** Palavras (índices) cujo tempo ancorado cai, pelo meio, dentro do intervalo. */
export function palavrasDentro(a: Pick<AnaliseClipe, 'palavrasAncoradas'>, iv: Intervalo): [number, number] | null {
  let ini = -1;
  let fim = -1;
  a.palavrasAncoradas.forEach((p, i) => {
    const m = (p.inicio + p.fim) / 2;
    if (m >= iv.inicio && m <= iv.fim) {
      if (ini < 0) ini = i;
      fim = i;
    }
  });
  return ini < 0 ? null : [ini, fim];
}

// ------------------------------------------------------------------ candidatos

type Bruto = Omit<Candidato, 'id' | 'decisao'>;

function textoPalavras(palavras: Palavra[], a: number, b: number): string {
  return palavras.slice(a, b + 1).map((p) => p.texto).join(' ');
}

function ehVirada(palavras: Palavra[], i: number): boolean {
  const um = normalizarPalavra(palavras[i]!.texto);
  const dois = i > 0 ? `${normalizarPalavra(palavras[i - 1]!.texto)} ${um}` : '';
  return VIRADAS.includes(um) || VIRADAS.includes(dois);
}

/** Motivo de pausa dramática para a lacuna, ou `null`. */
export function motivoPausaDramatica(palavras: Palavra[], l: Lacuna, a: Pick<AnaliseClipe, 'ilhas'>): string | null {
  // Virada: tem de ser a última palavra da ilha antes da pausa.
  const antes = l.antes === null ? null : a.ilhas[l.antes]!.palavras;
  if (antes && ehVirada(palavras, antes[1])) return `pausa depois da virada "${palavras[antes[1]]!.texto}"`;
  // Pergunta ou suspense: a pausa encosta no vão entre a palavra e a seguinte (tempos do whisper, com folga).
  for (let i = 0; i < palavras.length; i++) {
    const p = palavras[i]!;
    const texto = p.texto.replace(/["'”’)\]]+$/, '');
    let motivo: string | null = null;
    if (/\?$/.test(texto)) motivo = `pausa depois da pergunta "${p.texto}"`;
    else if (/(\.\.\.|…|:)$/.test(texto)) motivo = `pausa de suspense depois de "${p.texto}"`;
    if (!motivo) continue;
    const prox = palavras[i + 1];
    const a = p.fim - FOLGA_PAUSA_DRAMATICA_S;
    const b = (prox ? Math.max(prox.inicio, p.fim) : p.fim) + FOLGA_PAUSA_DRAMATICA_S;
    if (Math.min(b, l.fim) > Math.max(a, l.inicio)) return motivo;
  }
  return null;
}

/** Candidatos de um clipe (sem ids nem decisões). */
export function sugerirCortesClipe(
  t: Pick<TranscricaoClipe, 'clipe' | 'palavras'>,
  a: AnaliseClipe,
  env: Envoltoria,
  p: ParametrosCortes,
): Bruto[] {
  const out: Bruto[] = [];
  const palavras = t.palavras;
  const r = p.respiro_ms / 1000;
  const minS = p.silencio_min_ms / 1000;
  const lacunaAntes = (k: number) => a.lacunas[k]!; // lacuna k vem antes da ilha k
  const lacunaDepois = (k: number) => a.lacunas[k + 1]!;
  const textoIlha = (k: number | null) => {
    if (k === null) return '';
    const pr = a.ilhas[k]!.palavras;
    return pr ? textoPalavras(palavras, pr[0], pr[1]) : '';
  };

  // 1. Pausas (silêncio ou pausa dramática).
  for (const l of a.lacunas) {
    const d = l.fim - l.inicio;
    if (d <= EPS) continue;
    const antes = l.antes === null ? null : a.ilhas[l.antes]!;
    const depois = l.depois === null ? null : a.ilhas[l.depois]!;
    if (!antes && !depois) {
      out.push({
        tipo: 'silencio', clipe: a.clipe, inicio: l.inicio, fim: l.fim, corte: { inicio: 0, fim: a.duracaoUtilS },
        texto: '', palavras: null, sugestao: 'cortar', motivo: 'clipe sem fala detectada', semantico: true, bordasSeguras: true,
      });
      continue;
    }
    const borda = l.antes === null || l.depois === null;
    if (borda ? d <= r + 1 / FPS_TIMELINE : d < minS - EPS) continue;
    const s = bordaSaida(env, a, l, r);
    const e = bordaEntrada(env, a, l, r);
    if (e.t - s.t < 1 / FPS_TIMELINE - EPS) continue;
    const ultima = antes?.palavras ? palavras[antes.palavras[1]]!.texto : '';
    const primeira = depois?.palavras ? palavras[depois.palavras[0]]!.texto : '';
    const texto = [ultima, '…', primeira].filter(Boolean).join(' ').trim();
    const ms = Math.round(d * 1000);
    const motivoPd = borda ? null : motivoPausaDramatica(palavras, l, a);
    if (motivoPd) {
      const max = p.pausa_dramatica_max_ms / 1000;
      let corteSeManter: Intervalo | null = null;
      if (d > max + 1 / FPS_TIMELINE) {
        const de = l.inicio + Math.max(r, max - r);
        const sm = escolherPonto(env, a.limiarDb, de, Math.min(de + FOLGA_AJUSTE_S, e.t), de, l);
        if (e.t - sm.t >= 1 / FPS_TIMELINE - EPS) corteSeManter = { inicio: sm.t, fim: e.t };
      }
      out.push({
        tipo: 'pausa-dramatica', clipe: a.clipe, inicio: l.inicio, fim: l.fim,
        corte: { inicio: s.t, fim: e.t }, corteSeManter, texto, palavras: null,
        sugestao: p.preservar_pausa_dramatica ? 'manter' : 'cortar',
        motivo: `${motivoPd} (${ms} ms); ${p.preservar_pausa_dramatica ? `manter deixa até ${p.pausa_dramatica_max_ms} ms` : 'o estilo não preserva pausas dramáticas'}`,
        semantico: true, bordasSeguras: s.seguro && e.seguro,
      });
    } else {
      out.push({
        tipo: 'silencio', clipe: a.clipe, inicio: l.inicio, fim: l.fim, corte: { inicio: s.t, fim: e.t }, texto, palavras: null,
        sugestao: 'cortar',
        motivo: l.antes === null
          ? `silêncio de ${ms} ms no início do clipe`
          : l.depois === null
            ? `silêncio de ${ms} ms no fim do clipe`
            : `silêncio de ${ms} ms (limite ${p.silencio_min_ms} ms), respiro de ${p.respiro_ms} ms de cada lado`,
        semantico: false, bordasSeguras: s.seguro && e.seguro,
      });
    }
  }

  // 2. Ilhas: tropeço (só muletas), baixa confiança isolada, fala não transcrita.
  a.ilhas.forEach((il, k) => {
    const s = bordaSaida(env, a, lacunaAntes(k), r);
    const e = bordaEntrada(env, a, lacunaDepois(k), r);
    const corte = { inicio: s.t, fim: e.t };
    const ms = Math.round((il.fim - il.inicio) * 1000);
    if (!il.palavras) {
      out.push({
        tipo: 'fala-nao-transcrita', clipe: a.clipe, inicio: il.inicio, fim: il.fim, corte, texto: '', palavras: null,
        sugestao: 'manter',
        motivo: `${ms} ms com energia de fala (pico ${il.picoDb} dB) e nenhuma palavra transcrita: pode ser respiração, tropeço ou retake que o whisper apagou, ou palavras que ele pôs no lugar errado; entre "${textoIlha(k > 0 ? k - 1 : null)}" e "${textoIlha(k + 1 < a.ilhas.length ? k + 1 : null)}"`,
        semantico: true, bordasSeguras: s.seguro && e.seguro,
      });
      return;
    }
    const [i0, i1] = il.palavras;
    const ws = palavras.slice(i0, i1 + 1);
    const todasMuletas = ws.every((w) => ehMuleta(w.texto)) && ws.some((w) => semPontuacao(w.texto) !== 'e');
    if (todasMuletas && ws.length <= 3) {
      out.push({
        tipo: 'tropeco', clipe: a.clipe, inicio: il.inicio, fim: il.fim, corte, texto: textoPalavras(palavras, i0, i1), palavras: [i0, i1],
        sugestao: p.remover_tropecos ? 'cortar' : 'manter',
        motivo: `muleta isolada entre pausas ("${textoPalavras(palavras, i0, i1)}", ${ms} ms)`,
        semantico: true, bordasSeguras: s.seguro && e.seguro,
      });
    } else if (ws.length === 1 && ws[0]!.baixaConfianca && il.fim - il.inicio < 0.8) {
      out.push({
        tipo: 'tropeco', clipe: a.clipe, inicio: il.inicio, fim: il.fim, corte, texto: ws[0]!.texto, palavras: [i0, i1],
        sugestao: 'manter',
        motivo: `palavra isolada com baixa confiança ("${ws[0]!.texto}", ${ws[0]!.confianca}): pode ser tropeço ou palavra mal ouvida`,
        semantico: true, bordasSeguras: s.seguro && e.seguro,
      });
    }
  });

  // 3. Retakes: n-gramas repetidos em sequência (também início de frase repetido e palavra cortada).
  const norm = palavras.map((w) => normalizarPalavra(w.texto));
  const ocupado = new Set<number>();
  for (let j = 1; j < palavras.length; j++) {
    if (!norm[j]) continue;
    for (let i = Math.max(0, j - RETAKE_MAX_PALAVRAS); i < j; i++) {
      if (ocupado.has(i)) continue;
      if (palavras[j]!.inicio - palavras[i]!.inicio > RETAKE_MAX_S) continue;
      let n = 0;
      while (n < j - i && j + n < palavras.length && norm[i + n] && norm[i + n] === norm[j + n]) n++;
      // Palavra cortada: a 1ª tentativa para no meio de uma palavra ("pre-" / "precisava").
      let cortada = false;
      const fimTentativa = i + n;
      if (fimTentativa === j - 1 && j + n < palavras.length) {
        const x = norm[fimTentativa]!;
        const y = norm[j + n]!;
        if (x.length >= 2 && y.length > x.length && y.startsWith(x)) cortada = true;
      }
      const imediata = n === j - i || (cortada && n + 1 === j - i);
      const temConteudo = n >= 3 || norm.slice(i, i + n).some((w) => w.length >= 3);
      const pausaAntes = a.ilhaDaPalavra[j] !== a.ilhaDaPalavra[j - 1];
      const repeticaoSimples = n === 1 && j === i + 1 && pontuacaoFinal(palavras[i]!.texto) !== 'forte';
      const repetido2 = n >= 2 && temConteudo && (pausaAntes || imediata);
      const retomada = cortada && (pausaAntes || imediata) && (n >= 1 || norm[fimTentativa]!.length >= 3);
      if (!(repetido2 || retomada || repeticaoSimples)) continue;
      // Bordas: antes da 1ª tentativa e antes da 2ª.
      const kI = a.ilhaDaPalavra[i]!;
      const kJ = a.ilhaDaPalavra[j]!;
      if (kI < 0 || kJ < 0) continue;
      const ilhaI = a.ilhas[kI]!;
      const ilhaJ = a.ilhas[kJ]!;
      const inicioDeIlhaI = ilhaI.palavras?.[0] === i;
      const inicioDeIlhaJ = ilhaJ.palavras?.[0] === j;
      const s = inicioDeIlhaI ? bordaSaida(env, a, lacunaAntes(kI), r) : valeNaIlha(env, a, ilhaI, a.palavrasAncoradas[i]!.inicio);
      const e = inicioDeIlhaJ ? bordaEntrada(env, a, lacunaAntes(kJ), r) : valeNaIlha(env, a, ilhaJ, a.palavrasAncoradas[j]!.inicio);
      if (e.t - s.t < 1 / FPS_TIMELINE - EPS) continue;
      const seguro = s.seguro && e.seguro;
      const fimMantida = Math.min(palavras.length - 1, j + Math.max(n, 1) + (cortada ? 1 : 0) + 2);
      const repetido = palavras.slice(i, i + Math.max(n, 1)).map((w) => w.texto).join(' ');
      out.push({
        tipo: 'retake', clipe: a.clipe,
        inicio: a.palavrasAncoradas[i]!.inicio, fim: a.palavrasAncoradas[j - 1]!.fim,
        corte: { inicio: s.t, fim: e.t },
        texto: textoPalavras(palavras, i, j - 1), palavras: [i, j - 1],
        sugestao: p.manter_ultima_tentativa && seguro ? 'cortar' : 'manter',
        motivo: `${repeticaoSimples ? 'palavra repetida' : cortada ? 'palavra cortada e retomada' : 'trecho repetido'} ("${repetido}"): ${p.manter_ultima_tentativa ? 'fica a última tentativa' : 'o estilo não pede manter só a última'}${seguro ? '' : '; sem pausa segura para cortar (cortaria dentro da fala)'}`,
        semantico: true, bordasSeguras: seguro,
        mantida: { inicio: a.palavrasAncoradas[j]!.inicio, fim: a.palavrasAncoradas[fimMantida]!.fim, texto: textoPalavras(palavras, j, fimMantida) },
      });
      for (let x = i; x < j; x++) ocupado.add(x);
      break;
    }
  }

  return out.sort((x, y) => x.inicio - y.inicio || x.tipo.localeCompare(y.tipo));
}

/** Dá ids estáveis (por tipo, clipe e ordem no tempo) e reaproveita decisões de uma sugestão anterior. */
export function numerarCandidatos(brutos: Bruto[], ordemClipe: Map<string, number>, anteriores: DecisaoGuardada[] = []): Candidato[] {
  const cont = new Map<string, number>();
  const ordenados = [...brutos].sort(
    (x, y) => (ordemClipe.get(x.clipe) ?? 0) - (ordemClipe.get(y.clipe) ?? 0) || x.inicio - y.inicio,
  );
  const usados = new Set<DecisaoGuardada>();
  return ordenados.map((b) => {
    const num = String(ordemClipe.get(b.clipe) ?? 0).padStart(2, '0');
    const chave = `${PREFIXO_ID[b.tipo]}-${num}`;
    const seq = (cont.get(chave) ?? 0) + 1;
    cont.set(chave, seq);
    const id = `${chave}-${String(seq).padStart(2, '0')}`;
    const ant = anteriores.find(
      (c) => !usados.has(c) && c.decisao && c.tipo === b.tipo && c.clipe === b.clipe && sobreposicao(c, b) >= 0.5,
    );
    if (ant) usados.add(ant);
    return { id, ...b, decisao: ant?.decisao ?? null };
  });
}

/** Decisão de um candidato que sumiu numa nova sugestão (ex.: pausa abaixo de um silêncio mínimo maior). */
export type DecisaoGuardada = Pick<Candidato, 'id' | 'tipo' | 'clipe' | 'inicio' | 'fim' | 'texto' | 'decisao'>;

/** Decisões anteriores que não foram reaproveitadas (para voltarem se o candidato reaparecer). */
export function decisoesNaoUsadas(anteriores: DecisaoGuardada[], atuais: Candidato[]): DecisaoGuardada[] {
  const usadas = new Set(atuais.map((c) => c.decisao).filter(Boolean));
  return anteriores
    .filter((c) => c.decisao && !usadas.has(c.decisao))
    .map(({ id, tipo, clipe, inicio, fim, texto, decisao }) => ({ id, tipo, clipe, inicio, fim, texto, decisao }));
}

function sobreposicao(x: Intervalo, y: Intervalo): number {
  const inter = Math.min(x.fim, y.fim) - Math.max(x.inicio, y.inicio);
  const menor = Math.min(x.fim - x.inicio, y.fim - y.inicio);
  if (menor <= EPS) return Math.abs(x.inicio - y.inicio) < 0.05 ? 1 : 0;
  return Math.max(0, inter) / menor;
}

export function acaoFinal(c: Candidato): Acao {
  return c.decisao?.acao ?? c.sugestao;
}

/** O que o candidato remove com a ação final. */
export function intervaloRemovido(c: Candidato): Intervalo | null {
  if (acaoFinal(c) === 'cortar') return c.corte;
  return c.tipo === 'pausa-dramatica' ? (c.corteSeManter ?? null) : null;
}

export function resumoClipe(a: AnaliseClipe, palavras: Palavra[]): ClipeCortes['observacoes'] {
  let fora = 0;
  palavras.forEach((p, i) => {
    const k = a.ilhaDaPalavra[i]!;
    if (k >= 0 && distancia(p, a.ilhas[k]!) > 0.1) fora++;
  });
  const vazias = a.ilhas.filter((il) => !il.palavras);
  return {
    palavras: palavras.length,
    palavrasForaDeIlha: fora,
    ilhasSemPalavra: vazias.length,
    falaSemPalavraS: arred(vazias.reduce((s, il) => s + il.fim - il.inicio, 0), 3),
  };
}

// ------------------------------------------------------------------ timeline

export type Trecho = {
  indice: number;
  clipe: string;
  /** Tempo original no clipe normalizado (segundos, na grade de quadros). */
  inicio: number;
  fim: number;
  /** Tempo na edição. */
  editadoInicio: number;
  editadoFim: number;
  /** Quadros (a `fps`) no clipe: [inicio, fim). */
  quadros: [number, number];
  /** Fade de áudio em cada junção deste trecho (fade-out no fim, fade-in no começo; sem sobrepor: a duração não muda). */
  crossfade_ms: number;
};

export type Juncao = {
  /** Tempo editado da junção. */
  t: number;
  /** `corte`: dentro do mesmo clipe; `clipe`: troca de clipe. */
  tipo: 'corte' | 'clipe';
  de: { clipe: string; t: number };
  para: { clipe: string; t: number };
};

export type PalavraEditada = {
  texto: string;
  /** Tempo editado (a partir dos tempos encaixados na ilha de fala). */
  inicio: number;
  fim: number;
  clipe: string;
  /** Índice em `transcricoes/<clipe>.json`. */
  indice: number;
  confianca: number;
  baixaConfianca?: true;
  /** A palavra estava ancorada num corte `manterPalavras` e foi encaixada no começo do trecho seguinte. */
  deslocada?: true;
};

export type Timeline = {
  versao: 1;
  projeto: string;
  fps: number;
  crossfade_ms: number;
  duracaoOriginalS: number;
  duracaoS: number;
  trechos: Trecho[];
  juncoes: Juncao[];
  clipes: {
    clipe: string;
    ordem: number;
    duracaoOriginalS: number;
    duracaoEditadaS: number;
    /** Intervalos removidos (tempo original), com os candidatos que os causaram. */
    removidos: (Intervalo & { candidatos: string[] })[];
  }[];
  transcricao: {
    palavras: PalavraEditada[];
    /** Palavras que saíram de propósito (com o candidato responsável). */
    removidas: { clipe: string; indice: number; texto: string; candidatos: string[] }[];
    /** Palavras mantidas que atravessam uma borda de corte (deve ser vazio). */
    cortadasNoMeio: { clipe: string; indice: number; texto: string; inicio: number; fim: number }[];
    texto: string;
  };
  /** Candidatos semânticos ainda sem decisão (a sugestão foi aplicada). */
  pendentes: string[];
  /** Por tipo: quantos candidatos e quantos efetivamente cortados. */
  contagem: Record<TipoCandidato, { candidatos: number; cortados: number }>;
  geradoEm: string;
};

type MapaTempo = Pick<Timeline, 'trechos'>;

export type OpcoesParaEditado = {
  /**
   * Tempo dentro de um corte: `nenhum` (padrão) devolve `null`; `proximo`
   * encaixa na borda mais próxima de um trecho mantido do mesmo clipe;
   * `anterior`/`seguinte` na borda do trecho antes/depois do corte.
   */
  encaixar?: 'nenhum' | 'proximo' | 'anterior' | 'seguinte';
};

/** Tempo original de um clipe → tempo editado (`null` se caiu num corte e não há encaixe). */
export function paraEditado(tl: MapaTempo, clipe: string, t: number, opcoes: OpcoesParaEditado = {}): number | null {
  const doClipe = tl.trechos.filter((x) => x.clipe === clipe);
  for (const x of doClipe) {
    if (t >= x.inicio - EPS && t <= x.fim + EPS) {
      return arred(x.editadoInicio + Math.min(Math.max(t - x.inicio, 0), x.fim - x.inicio));
    }
  }
  const modo = opcoes.encaixar ?? 'nenhum';
  if (modo === 'nenhum' || doClipe.length === 0) return null;
  const antes = [...doClipe].reverse().find((x) => x.fim <= t + EPS);
  const depois = doClipe.find((x) => x.inicio >= t - EPS);
  const vAntes = antes ? antes.editadoFim : null;
  const vDepois = depois ? depois.editadoInicio : null;
  if (modo === 'anterior') return vAntes ?? vDepois;
  if (modo === 'seguinte') return vDepois ?? vAntes;
  if (vAntes === null) return vDepois;
  if (vDepois === null) return vAntes;
  return t - antes!.fim <= depois!.inicio - t ? vAntes : vDepois;
}

/**
 * Tempo editado → `{ clipe, t }` original. Os trechos são semiabertos
 * [início, fim): na junção vale o começo do trecho seguinte; com
 * `lado: 'fim'`, o fim do anterior. O fim da edição pertence ao último trecho.
 */
export function paraOriginal(tl: MapaTempo, tEditado: number, opcoes: { lado?: 'inicio' | 'fim' } = {}): { clipe: string; t: number } | null {
  const tr = tl.trechos;
  if (tr.length === 0) return null;
  const lado = opcoes.lado ?? 'inicio';
  const ultimo = tr[tr.length - 1]!;
  if (tEditado < tr[0]!.editadoInicio - EPS || tEditado > ultimo.editadoFim + EPS) return null;
  let achado: Trecho | undefined;
  if (lado === 'inicio') {
    achado = tr.find((x) => tEditado >= x.editadoInicio - EPS && tEditado < x.editadoFim - EPS) ?? ultimo;
  } else {
    achado = tr.find((x) => tEditado > x.editadoInicio + EPS && tEditado <= x.editadoFim + EPS) ?? tr[0]!;
  }
  return { clipe: achado.clipe, t: arred(achado.inicio + (tEditado - achado.editadoInicio)) };
}

export type EntradaTimeline = {
  projeto: string;
  /** Clipes na ordem de envio (D15). */
  clipes: { clipe: string; ordem: number; duracaoS: number; duracaoUtilS: number; palavras: Palavra[]; palavrasAncoradas: [number, number][] }[];
  candidatos: Candidato[];
  fps?: number;
  crossfadeMs?: number;
};

/** Monta a timeline: aplica decisões (ou sugestões), une os clipes e remapeia a transcrição. */
export function montarTimeline(e: EntradaTimeline): Timeline {
  const fps = e.fps ?? FPS_TIMELINE;
  const quadro = 1 / fps;
  const trechos: Trecho[] = [];
  const clipes: Timeline['clipes'] = [];
  let tEd = 0;
  const ordenados = [...e.clipes].sort((a, b) => a.ordem - b.ordem);
  for (const c of ordenados) {
    const cands = e.candidatos.filter((x) => x.clipe === c.clipe);
    const brutos = cands
      .map((x) => ({ iv: intervaloRemovido(x), id: x.id }))
      .filter((x): x is { iv: Intervalo; id: string } => x.iv !== null)
      .map((x) => ({ inicio: Math.max(0, x.iv.inicio), fim: Math.min(c.duracaoUtilS, x.iv.fim), candidatos: [x.id] }))
      .filter((x) => x.fim > x.inicio + EPS)
      .sort((a, b) => a.inicio - b.inicio);
    const removidos: (Intervalo & { candidatos: string[] })[] = [];
    for (const x of brutos) {
      const ult = removidos[removidos.length - 1];
      if (ult && x.inicio <= ult.fim + quadro * 2 - EPS) {
        ult.fim = Math.max(ult.fim, x.fim);
        ult.candidatos.push(...x.candidatos);
      } else removidos.push({ ...x, candidatos: [...x.candidatos] });
    }
    // Trechos mantidos: o complemento, sem sobras menores que 2 quadros.
    const mantidos: Intervalo[] = [];
    let ini = 0;
    for (const r of removidos) {
      if (r.inicio - ini >= quadro * 2 - EPS) mantidos.push({ inicio: ini, fim: r.inicio });
      else if (mantidos.length === 0 && r.inicio > EPS) r.inicio = 0;
      ini = Math.max(ini, r.fim);
    }
    if (c.duracaoUtilS - ini >= quadro * 2 - EPS) mantidos.push({ inicio: ini, fim: c.duracaoUtilS });
    let duracaoEditadaS = 0;
    for (const m of mantidos) {
      const qa = Math.round(m.inicio * fps);
      const qb = Math.round(m.fim * fps);
      const inicio = arred(qa / fps);
      const fim = arred(qb / fps);
      const dur = arred((qb - qa) / fps);
      trechos.push({
        indice: trechos.length, clipe: c.clipe, inicio, fim,
        editadoInicio: arred(tEd), editadoFim: arred(tEd + dur), quadros: [qa, qb], crossfade_ms: e.crossfadeMs ?? CROSSFADE_MS,
      });
      tEd = arred(tEd + dur);
      duracaoEditadaS = arred(duracaoEditadaS + dur);
    }
    clipes.push({
      clipe: c.clipe, ordem: c.ordem, duracaoOriginalS: c.duracaoS, duracaoEditadaS,
      removidos: removidos.map((r) => ({ inicio: arred(r.inicio), fim: arred(r.fim), candidatos: r.candidatos })),
    });
  }
  const juncoes: Juncao[] = [];
  for (let i = 1; i < trechos.length; i++) {
    const a = trechos[i - 1]!;
    const b = trechos[i]!;
    juncoes.push({ t: b.editadoInicio, tipo: a.clipe === b.clipe ? 'corte' : 'clipe', de: { clipe: a.clipe, t: a.fim }, para: { clipe: b.clipe, t: b.inicio } });
  }
  const tl: Timeline = {
    versao: 1, projeto: e.projeto, fps, crossfade_ms: e.crossfadeMs ?? CROSSFADE_MS,
    duracaoOriginalS: arred(ordenados.reduce((s, c) => s + c.duracaoS, 0), 3),
    duracaoS: tEd, trechos, juncoes, clipes,
    transcricao: { palavras: [], removidas: [], cortadasNoMeio: [], texto: '' },
    pendentes: e.candidatos.filter((x) => x.semantico && !x.decisao).map((x) => x.id),
    contagem: Object.fromEntries(
      TIPOS_CANDIDATO.map((tipo) => {
        const cs = e.candidatos.filter((x) => x.tipo === tipo);
        return [tipo, { candidatos: cs.length, cortados: cs.filter((x) => acaoFinal(x) === 'cortar').length }];
      }),
    ) as Timeline['contagem'],
    geradoEm: new Date().toISOString(),
  };
  // Transcrição remapeada.
  for (const c of ordenados) {
    const rem = tl.clipes.find((x) => x.clipe === c.clipe)!.removidos;
    c.palavras.forEach((p, i) => {
      const [a, b] = c.palavrasAncoradas[i] ?? [p.inicio, p.fim];
      const meio = (a + b) / 2;
      let deslocada = false;
      if (paraEditado(tl, c.clipe, meio) === null) {
        const r = rem.find((x) => meio >= x.inicio - EPS && meio <= x.fim + EPS);
        const ids = r?.candidatos ?? [];
        // Fica (deslocada) se um corte `manterPalavras` cobre a palavra.
        deslocada = e.candidatos.some((x) => {
          const iv = x.clipe === c.clipe && x.manterPalavras ? intervaloRemovido(x) : null;
          return iv !== null && meio >= iv.inicio - EPS && meio <= iv.fim + EPS;
        });
        if (!deslocada) {
          tl.transcricao.removidas.push({ clipe: c.clipe, indice: i, texto: p.texto, candidatos: ids });
          return;
        }
      }
      const dentro = !deslocada && rem.some((x) => Math.min(b, x.fim) - Math.max(a, x.inicio) > 0.02);
      if (dentro) tl.transcricao.cortadasNoMeio.push({ clipe: c.clipe, indice: i, texto: p.texto, inicio: a, fim: b });
      const ei = paraEditado(tl, c.clipe, a, { encaixar: 'seguinte' })!;
      const ef = paraEditado(tl, c.clipe, b, { encaixar: deslocada ? 'seguinte' : 'anterior' })!;
      const w: PalavraEditada = { texto: p.texto, inicio: arred(ei, 3), fim: arred(Math.max(ei, ef), 3), clipe: c.clipe, indice: i, confianca: p.confianca };
      if (p.baixaConfianca) w.baixaConfianca = true;
      if (deslocada) w.deslocada = true;
      tl.transcricao.palavras.push(w);
    });
  }
  tl.transcricao.texto = tl.transcricao.palavras.map((p) => p.texto).join(' ');
  return tl;
}

/** Avisos sobre a timeline (pendências, bordas inseguras, palavras cortadas). */
export function avisosTimeline(tl: Timeline, candidatos: Candidato[]): Mensagem[] {
  const avisos: Mensagem[] = [];
  if (tl.pendentes.length) {
    avisos.push({
      codigo: 'candidatos-pendentes',
      mensagem: `${tl.pendentes.length} candidato(s) semântico(s) sem decisão; usei a sugestão: ${tl.pendentes.join(', ')}.`,
      dica: 'Revise e grave com `seueditor cortes decidir --projeto <p> --candidato <id> --acao cortar|manter`.',
    });
  }
  const inseguros = candidatos.filter((c) => !c.bordasSeguras && intervaloRemovido(c) !== null);
  if (inseguros.length) {
    avisos.push({
      codigo: 'corte-em-fala',
      mensagem: `${inseguros.length} corte(s) aplicado(s) com borda dentro de fala: ${inseguros.map((c) => c.id).join(', ')}.`,
      dica: 'Confira com `seueditor cortes conferir`; pode engolir sílaba.',
    });
  }
  if (tl.transcricao.cortadasNoMeio.length) {
    avisos.push({
      codigo: 'palavra-cortada',
      mensagem: `${tl.transcricao.cortadasNoMeio.length} palavra(s) atravessam uma borda de corte.`,
      detalhes: { palavras: tl.transcricao.cortadasNoMeio },
    });
  }
  return avisos;
}
