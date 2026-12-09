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
import {
  fonteDoPapel,
  papelEfetivo,
  progressivaEfetiva,
  refCor,
  tipoLegenda,
  type AncoraLegenda,
  type EntradaPalavra,
  type Estilo,
  type PapelPalavra,
  type TipoLegenda,
} from './estilo.ts';
import { linear, luminanciaComVeu, razaoContraste } from './qa.ts';
import { amostraEm, type AmostraRosto, type ArquivoRosto, type Caixa, type Zonas } from './rastreamento.ts';
import { faixaHorizontal } from './faixa.ts';
import { setaDaPalavra } from './mercado.ts';

export const VERSAO_LEGENDA = 1;

/** Prefixos que ficam na mesma linha da palavra seguinte (moeda + número). */
const PREFIXOS_COLADOS = /^(R\$|US\$|U\$|\$|€|£|nº|n°)$/i;
/** Pontuação que encerra a frase. */
const FIM_DE_FRASE = /[.!?…]["')\]]*$/;
/** Pontuação removida do fim da palavra na tela (mantém `?` e `!`). */
const PONTUACAO_FINAL = /[.,;:…]+$/;

export type ConfigLegenda = {
  /**
   * Tipo de legenda (V02). Na `caixa-progressiva`, a folga (`folgaX`, `folgaY`) é o padding da caixa
   * e a altura da frase já inclui a caixa inteira. Ausente: `palavra-ativa`.
   */
  tipo?: TipoLegenda;
  /** Largura média de um caractere (fração do tamanho da fonte), para estimar a largura do texto. Padrão: 0,68 (caixa alta). */
  larguraCaractere?: number;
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
  /**
   * Tamanho do estilo antes do ajuste do usuário (`tamanho_px` do aprendizado). O encaixe na
   * largura é calculado neste tamanho e o ajuste vira uma escala (`tamanhoPx / tamanhoReferenciaPx`)
   * sobre o resultado: "legenda menor" reduz todas as linhas na mesma proporção, inclusive as
   * compridas, que já encolhiam para caber. Padrão: `tamanhoPx` (escala 1).
   */
  tamanhoReferenciaPx?: number;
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
  /** V20: como cada palavra aparece (ausente = `seca`, como antes). */
  entrada?: EntradaPalavra;
  /** V20: arranjo das linhas (ausente = `linha`). */
  disposicao?: 'escada' | 'pilha';
  /** V20: onde a legenda mora (ausente = `safe`): `peito` (abaixo do queixo), `arco-cabeca` (acima da cabeça), `topo`. */
  ancora?: Exclude<AncoraLegenda, 'safe'>;
  /** V20: legenda `composicao`: no máximo `maxPalavras` por frase e o desenho de cada papel. */
  composicao?: { maxPalavras: number; papeis: Record<PapelPalavra, PapelComposicao> };
  /** V24: o estilo tem `tokens.tipografia.marca_texto`: as palavras marcadas como `chave` no plano ganham o marca-texto. */
  marcaTexto?: true;
  /** V25 (Pregão): números na fonte `numeros`, setas de alta e queda e a cor das palavras futuras (LED apagado). */
  mercado?: PlanoMercado;
  /**
   * V22: âncora por trecho (`legenda.trechos[]` do plano), em quadros [q0, q1). A frase que começa
   * dentro de um trecho usa a âncora dele; `cenario` leva os 4 cantos da superfície (o bloco projeta a
   * frase nela). As bordas dos trechos quebram a frase.
   */
  trechosAncora?: TrechoAncora[];
  /** V22: a frase inteira sai num fade desta duração (ms), em vez de sumir seca. */
  saidaMs?: number;
  /** V27 (só quando o estilo liga): a legenda em itálico. */
  italico?: true;
  /** V27 (só quando o estilo liga): `font-family` das palavras com algarismos (`var(--fonte-numeros)`). */
  fonteNumeros?: string;
  /** V30: fora da `composicao` (linear ou caixa progressiva), o desenho da palavra de emoção marcada no plano (`legenda.papeis`, papel `emocao`); só com `legenda.composicao.emocao` no estilo. */
  emocaoMarcada?: PapelComposicao;
};

/** Trecho do plano com outra âncora da legenda (V22). `cantos`: "x y, x y, x y, x y" em % (só `cenario`). */
export type TrechoAncora = {
  q0: number;
  q1: number;
  ancora: AncoraLegenda;
  cantos?: string;
  /** Correção visual 2 (só `cenario`): cor da frase na superfície (CSS, ex.: `var(--cor-fundo)`), medida pelo compor. */
  cor?: string;
};

/** V25: o que a legenda do Pregão acrescenta (cores já em CSS, ex.: `var(--cor-led-apagado)`). */
export type PlanoMercado = { numeros: boolean; setas: boolean; corFutura: string | null };

/** Desenho de um papel de palavra na legenda `composicao` (V20), já resolvido para o CSS do bloco. */
export type PapelComposicao = {
  fonte: string;
  peso: number;
  tamanhoPct: number;
  caixa: 'alta' | 'baixa' | 'original';
  italico: boolean;
  cor: string | null;
  /** V21: `text-shadow` do brilho (`var(--brilho-destaque)`); só sai quando o estilo pede (`brilho: true`). */
  brilho?: string;
  /** V21: a palavra fica sozinha na linha dela (`linha_propria: true`). */
  linhaPropria?: true;
};

/** Padrões dos papéis da `composicao` (R7): ligação pequena, chave grande e pesada, emoção manuscrita, virada condensada. */
const PADRAO_COMPOSICAO: Record<PapelPalavra, { fonte: 'display' | 'corpo' | 'manuscrita'; peso: number; tamanho_pct: number; caixa: 'alta' | 'baixa' | 'original'; italico: boolean }> = {
  ligacao: { fonte: 'corpo', peso: 500, tamanho_pct: 55, caixa: 'baixa', italico: false },
  normal: { fonte: 'display', peso: 700, tamanho_pct: 100, caixa: 'original', italico: false },
  chave: { fonte: 'display', peso: 900, tamanho_pct: 160, caixa: 'alta', italico: false },
  emocao: { fonte: 'manuscrita', peso: 400, tamanho_pct: 140, caixa: 'original', italico: false },
  virada: { fonte: 'display', peso: 900, tamanho_pct: 150, caixa: 'alta', italico: true },
};

const pesoMaisPerto = (pesos: readonly number[], alvo: number) => pesos.reduce((m, p) => (Math.abs(p - alvo) < Math.abs(m - alvo) ? p : m), pesos[0] ?? alvo);
const corCss = (c: string | undefined) => (!c ? null : c.startsWith('#') ? c : `var(--cor-${c.replace(/_/g, '-')})`);

/** Os papéis da `composicao` do estilo, com os padrões e as fontes de reserva (V20). */
/** Menor fonte legível da palavra de ligação na composição (px no quadro de 1080). */
const LIGACAO_MIN_PX = 36;

export function papeisComposicao(estilo: Estilo): Record<PapelPalavra, PapelComposicao> {
  const doEstilo = estilo.camera_e_legenda.legenda.composicao ?? {};
  const out = {} as Record<PapelPalavra, PapelComposicao>;
  for (const papel of Object.keys(PADRAO_COMPOSICAO) as PapelPalavra[]) {
    const d = PADRAO_COMPOSICAO[papel];
    const e = (doEstilo as Partial<Record<PapelPalavra, Record<string, unknown>>>)[papel] ?? {};
    const fonte = (e.fonte as typeof d.fonte | undefined) ?? d.fonte;
    const f = fonteDoPapel(estilo, fonte);
    out[papel] = {
      fonte: `var(--fonte-${papelEfetivo(estilo, fonte)})`,
      peso: typeof e.peso === 'number' ? e.peso : pesoMaisPerto(f.pesos, d.peso),
      tamanhoPct: typeof e.tamanho_pct === 'number' ? e.tamanho_pct : d.tamanho_pct,
      caixa: (e.caixa as PapelComposicao['caixa'] | undefined) ?? d.caixa,
      italico: typeof e.italico === 'boolean' ? e.italico : d.italico && !!f.italico,
      cor: corCss(e.cor as string | undefined),
      // V21: os dois só entram no plano quando o estilo liga (os estilos de antes ficam iguais).
      ...(e.brilho === true ? { brilho: 'var(--brilho-destaque, none)' } : {}),
      ...(e.linha_propria === true ? { linhaPropria: true as const } : {}),
    };
  }
  return out;
}

/**
 * V21: com um papel de `linhaPropria` (Estúdio Noir: a palavra de emoção), a palavra desse papel sai
 * sozinha na linha dela, partindo a linha em antes / ela / depois. As linhas dos outros papéis ficam.
 */
export function separarLinhasProprias(linhas: readonly (readonly number[])[], papelDe: (k: number) => PapelPalavra | undefined, papeis: Record<PapelPalavra, PapelComposicao>): number[][] {
  const out: number[][] = [];
  for (const l of linhas) {
    let atual: number[] = [];
    for (const k of l) {
      const p = papelDe(k);
      if (p && papeis[p]?.linhaPropria) {
        if (atual.length) out.push(atual);
        out.push([k]);
        atual = [];
      } else atual.push(k);
    }
    if (atual.length) out.push(atual);
  }
  return out;
}

/**
 * Configuração a partir do estilo (`camera_e_legenda.legenda`, safe area, permanência mínima).
 * `tipo`: o tipo escolhido para o vídeo (plano); sem ele, o do estilo (`legenda.tipo`, com o aprendizado).
 * Na `caixa-progressiva`, o tamanho é `tamanho_px × progressiva.tamanho_pct` e a folga é o padding da
 * caixa, os dois na mesma escala do ajuste do usuário (`tamanhoReferenciaPx`).
 */
export function configDoEstilo(estilo: Estilo, fps = 30, opcoes: { tamanhoReferenciaPx?: number; tipo?: TipoLegenda | null } = {}): ConfigLegenda {
  const leg = estilo.camera_e_legenda.legenda;
  const sa = estilo.tokens.safe_area;
  const linhaBase = leg.posicao === 'centro' ? 0.5 : leg.linha_base_pct / 100;
  const tipo = opcoes.tipo ?? tipoLegenda(leg);
  const ref = opcoes.tamanhoReferenciaPx ?? leg.tamanho_px;
  let tamanhoPx = leg.tamanho_px;
  let tamanhoReferenciaPx = ref;
  let folgaX = 20;
  let folgaY = Math.ceil(leg.tamanho_px * 0.14);
  let larguraCaractere = LARGURA_CARACTERE;
  if (tipo === 'caixa-progressiva') {
    // Padding do estilo no tamanho de referência, na escala do ajuste ("legenda menor" encolhe a caixa junto).
    const pr = progressivaEfetiva({ ...leg, tamanho_px: ref });
    const escala = ref > 0 ? leg.tamanho_px / ref : 1;
    const fator = pr.tamanho_pct / 100;
    tamanhoPx = leg.tamanho_px * fator;
    tamanhoReferenciaPx = ref * fator;
    folgaX = Math.round(pr.padding_x_px * escala);
    folgaY = Math.round(pr.padding_y_px * escala);
    if (pr.caixa !== 'alta') larguraCaractere = LARGURA_CARACTERE_MINUSCULA;
    // V24 (Autos): a Courier Prime é mono (0,6 em por letra, minúscula ou não): a estimativa de
    // proporcional deixava a caixa estreita. Só para ela; os outros estilos não mudam.
    if (/courier/i.test(estilo.tokens.fontes.legenda?.familia ?? '')) larguraCaractere = LARGURA_CARACTERE_MONO;
  }
  // V20: entrada, disposição e âncora só entram na config quando o estilo pede algo diferente do de antes.
  const v20: Partial<ConfigLegenda> = {};
  if (leg.entrada_palavra && leg.entrada_palavra !== 'seca') v20.entrada = leg.entrada_palavra;
  if (leg.disposicao && leg.disposicao !== 'linha') v20.disposicao = leg.disposicao;
  if (leg.ancora && leg.ancora !== 'safe' && leg.ancora !== 'cenario') v20.ancora = leg.ancora;
  if (estilo.tokens.tipografia?.marca_texto === true) v20.marcaTexto = true;
  // V25: números, setas e LED apagado só entram quando o estilo pede (os de antes não mudam).
  const corFutura = tipo === 'caixa-progressiva' ? (leg.progressiva?.cor_futura ?? null) : null;
  if (leg.numeros_destaque || leg.setas_mercado || corFutura) {
    v20.mercado = { numeros: !!leg.numeros_destaque, setas: !!leg.setas_mercado, corFutura: corFutura ? refCor(corFutura) : null };
  }
  if (typeof leg.saida_ms === 'number' && leg.saida_ms > 0) v20.saidaMs = leg.saida_ms;
  // V27: itálico e números na fonte `numeros` (Placar); só entram quando o estilo liga.
  if (leg.italico === true) v20.italico = true;
  if (leg.fonte_numeros === true) v20.fonteNumeros = 'var(--fonte-numeros)';
  let maxPalavrasLinha = leg.max_palavras_por_linha;
  let maxLinhas = leg.max_linhas;
  let alturaLinha = ALTURA_LINHA;
  // V30 (Sessão): a palavra de emoção marcada troca de fonte também na legenda linear e na caixa progressiva.
  if (tipo !== 'composicao' && leg.composicao?.emocao) v20.emocaoMarcada = papeisComposicao(estilo).emocao;
  if (tipo === 'composicao') {
    // Composição (R7): poucas palavras por linha, a frase em até 3 linhas e espaço para a chave (1,6×).
    const papeis = papeisComposicao(estilo);
    // A ligação padrão (55 %) numa legenda pequena (ex.: Tech/Mono, 51 px) ficaria abaixo do mínimo
    // legível do QA (30 px, `LIMIARES_QA.composicaoLigacaoMinPx`): sobe só o padrão. Um
    // `tamanho_pct` escrito no estilo fica como está, e o QA avisa se ele for pequeno demais.
    if (typeof (leg.composicao as { ligacao?: { tamanho_pct?: unknown } } | undefined)?.ligacao?.tamanho_pct !== 'number') {
      papeis.ligacao = { ...papeis.ligacao, tamanhoPct: Math.max(papeis.ligacao.tamanhoPct, Math.ceil((LIGACAO_MIN_PX / tamanhoPx) * 100)) };
    }
    v20.composicao = { maxPalavras: leg.composicao?.max_palavras ?? 7, papeis };
    maxPalavrasLinha = Math.min(maxPalavrasLinha, 3);
    maxLinhas = Math.max(maxLinhas, 3);
    alturaLinha = ALTURA_LINHA * Math.max(1, ...Object.values(papeis).map((p) => p.tamanhoPct / 100)) * 0.9;
    larguraCaractere = LARGURA_CARACTERE_MINUSCULA;
  } else if (v20.disposicao === 'escada') {
    // Escada (R6): 1 a 3 palavras por linha, em até 3 degraus.
    maxPalavrasLinha = Math.min(maxPalavrasLinha, 3);
    maxLinhas = Math.max(maxLinhas, 3);
  }
  return {
    tipo,
    larguraCaractere,
    fps,
    quadro: { largura: 1080, altura: 1920 },
    safe: { topo: sa.topo, base: sa.base, esquerda: sa.esquerda, direita: sa.direita },
    maxCharsLinha: leg.max_chars_por_linha,
    maxCharsPalavra: Math.max(leg.max_chars_por_linha, 22),
    maxPalavrasLinha,
    maxLinhas,
    tamanhoPx,
    tamanhoReferenciaPx,
    alturaLinha,
    folgaX,
    folgaY,
    linhaBase: leg.posicao === 'terco-superior-safe' ? Math.min(linhaBase, 0.32) : linhaBase,
    pausaQuebraS: 0.45,
    segurarS: 0.5,
    permanenciaMinS: estilo.movimento.duracoes_ms.permanencia_min / 1000,
    minPalavraS: 0.1,
    margemBocaPx: 16,
    margemOlhosPx: 8,
    margemBlocoPx: estilo.tokens.espacamentos.sm,
    ...v20,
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
      // Peso mínimo de 3 caracteres: "E" e "o" não ficam com 1 quadro só (a palavra ativa piscaria).
      const pesos = grupo.map((p) => Math.max(3, tamanho(textoExibido(p.texto))));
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
  // Segunda passada: a palavra que ficou curta pega tempo da pausa antes dela e, se ainda faltar,
  // da vizinha que tem sobra, sem deixar a vizinha abaixo de `minS` (primeiro a seguinte, depois a anterior).
  for (let k = 0; k < n; k++) {
    const p = out[k]!;
    let falta = minS - (p.fim - p.inicio);
    if (falta <= 1e-6) continue;
    // Pausa antes dela: começa um pouco antes (a palavra acende no silêncio, não pisca).
    const fimAnt = k > 0 ? out[k - 1]!.fim : 0;
    if (p.inicio - fimAnt > 1e-6) {
      const d = Math.min(falta, p.inicio - fimAnt);
      p.inicio = r3(p.inicio - d);
      p.ajustada = true;
      falta -= d;
      if (falta <= 1e-6) continue;
    }
    const prox = out[k + 1];
    if (prox && Math.abs(prox.inicio - p.fim) < 1e-6) {
      const sobra = prox.fim - prox.inicio - minS;
      const d = Math.min(falta, Math.max(0, sobra));
      if (d > 1e-6) {
        p.fim = r3(p.fim + d);
        prox.inicio = p.fim;
        p.ajustada = true;
        prox.ajustada = true;
        falta -= d;
      }
    }
    const ant = out[k - 1];
    if (falta > 1e-6 && ant && Math.abs(ant.fim - p.inicio) < 1e-6) {
      const sobra = ant.fim - ant.inicio - minS;
      const d = Math.min(falta, Math.max(0, sobra));
      if (d > 1e-6) {
        p.inicio = r3(p.inicio - d);
        ant.fim = p.inicio;
        p.ajustada = true;
        ant.ajustada = true;
      }
    }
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
  /** Papel da palavra na legenda `composicao` (V20). */
  papel?: PapelPalavra;
  /** V24: palavra-chave marcada no plano (`legenda.papeis`, papel `chave`) num estilo com marca-texto. */
  marca?: true;
  /** V25: palavra de alta ou de queda (▲/▼, com `mercado.setas`). */
  seta?: 'alta' | 'queda';
};

// ------------------------------------------------------------ papéis da composição (V20)

/** Palavras de ligação em PT-BR (artigos, preposições, contrações, conectivos, pronomes átonos). */
const LIGACAO = new Set(
  ('o a os as um uma uns umas de do da dos das em no na nos nas num numa por pelo pela pelos pelas para pra pro pras pros ' +
    'com sem sob sobre ao aos a e ou mas que se como quando onde porque pois nem ja me te lhe lhes vos nos se eu tu ele ela ' +
    'eles elas voce voces meu minha seu sua isso isto aquilo esse essa este esta e eh foi era sao ser ter tem tinha la ai aqui ' +
    'ate entao tambem mais muito muita bem so').split(' '),
);
/** Palavras de sentimento (raiz comparável, sem acento). */
const EMOCAO = /^(amo|amor|ama|amei|medo|raiva|saudade|feliz|felicidade|triste|tristeza|alegria|odeio|odio|sonho|sonhei|coragem|dor|paz|orgulho|vergonha|culpa|esperanca|ansiedade|ansios[oa]|choro|chorei|chorar|lindo|linda|incrivel|apaixon\w*|emocion\w*|sinto|senti|sentimento|coracao|alma|vida|liberdade|livre|gratidao|grat[oa]|solidao|sozinh[oa]|cansad[oa]|cansaco|feliz\w*)$/;
/** Palavras que viram o rumo da frase. */
const VIRADA = /^(nunca|jamais|nada|tudo|sempre|ninguem|finalmente|mudou|mudar|mudei|virou|acabou|nao|porem|contudo|entretanto|mesmo|ainda|zero|primeira|ultima)$/;

/**
 * Papel de cada palavra de uma frase da `composicao` (V20): uma `virada`, uma `emocao` e uma `chave`
 * no máximo; `ligacao` para os conectivos; `normal` no resto. `marcados`: papéis que o agente deu.
 */
export function papeisDaFrase(textos: readonly string[], marcados: readonly (PapelPalavra | undefined)[] = []): PapelPalavra[] {
  const chaves = textos.map((t) => normalizarPalavra(t));
  const out: PapelPalavra[] = chaves.map((c) => (LIGACAO.has(c) ? 'ligacao' : 'normal'));
  const unico = (papel: PapelPalavra, teste: (c: string, i: number) => boolean) => {
    if (marcados.includes(papel)) return;
    const i = chaves.findIndex((c, k) => out[k] === 'normal' && !marcados[k] && teste(c, k));
    if (i >= 0) out[i] = papel;
  };
  unico('virada', (c) => VIRADA.test(c));
  unico('emocao', (c) => EMOCAO.test(c));
  // Chave: um número, senão a palavra mais longa (a primeira, no empate).
  if (!marcados.includes('chave')) {
    let melhor = -1;
    chaves.forEach((c, k) => {
      if (out[k] !== 'normal' || marcados[k]) return;
      const nota = (/\d/.test(c) ? 100 : 0) + c.length;
      const notaMelhor = melhor < 0 ? -1 : (/\d/.test(chaves[melhor]!) ? 100 : 0) + chaves[melhor]!.length;
      if (nota > notaMelhor) melhor = k;
    });
    if (melhor >= 0 && (chaves[melhor]!.length >= 3 || /\d/.test(chaves[melhor]!))) out[melhor] = 'chave';
  }
  marcados.forEach((m, k) => {
    if (m) out[k] = m;
  });
  return out;
}

/** Papel que o agente deu a uma palavra (plano: `legenda.papeis`); `inicio` desempata palavras repetidas. */
export type PapelMarcado = { palavra: string; papel: PapelPalavra; inicio?: number };

/** Liga cada marcação à palavra de mesmo texto (a de início mais perto, ou a primeira livre). */
export function marcarPapeis(palavras: readonly PalavraLegenda[], marcas: readonly PapelMarcado[]): Map<number, PapelPalavra> {
  const out = new Map<number, PapelPalavra>();
  const chaves = palavras.map((p) => normalizarPalavra(p.texto));
  for (const m of marcas) {
    const alvo = normalizarPalavra(m.palavra);
    const ids = chaves.map((c, i) => (c === alvo && !out.has(i) ? i : -1)).filter((i) => i >= 0);
    if (!ids.length) continue;
    const i = m.inicio === undefined ? ids[0]! : ids.reduce((a, b) => (Math.abs(palavras[b]!.inicio - m.inicio!) < Math.abs(palavras[a]!.inicio - m.inicio!) ? b : a));
    out.set(i, m.papel);
  }
  return out;
}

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
  /** V22: âncora desta frase (de um trecho de `legenda.trechos`); só sai quando o plano troca a âncora. */
  ancora?: AncoraLegenda;
  /** V22: cantos da superfície (âncora `cenario`), "x y, ..." em % do quadro. */
  cantos?: string;
  /** Correção visual 2: cor da frase projetada no cenário (CSS), quando a do estilo não lê na superfície. */
  cor?: string;
};

export type PlanoLegenda = {
  versao: typeof VERSAO_LEGENDA;
  /** Tipo de legenda que o bloco desenha (V02): vence o `--legenda-tipo` do estilo. Ausente: o do estilo. */
  tipo?: TipoLegenda;
  fps: number;
  duracaoS: number;
  quadros: number;
  /**
   * `escala`: ajuste do usuário sobre o tamanho do estilo (`tamanhoPx / tamanhoReferenciaPx`). O bloco
   * encaixa cada linha na largura no tamanho do estilo e multiplica o resultado por ela (ausente = 1).
   */
  tipografia: { tamanhoPx: number; alturaLinha: number; folgaX: number; folgaY: number; larguraMax: number; minimoPx: number; escala?: number };
  /** V20 (só quando diferem do padrão): entrada da palavra, disposição das linhas, âncora e os papéis da `composicao`. */
  entrada?: EntradaPalavra;
  disposicao?: 'escada' | 'pilha';
  ancora?: Exclude<AncoraLegenda, 'safe'>;
  composicao?: Record<PapelPalavra, PapelComposicao>;
  /** V25: legenda do Pregão (só quando o estilo pede). */
  mercado?: PlanoMercado;
  /** V22: fade de saída da frase (ms). */
  saidaMs?: number;
  /** V27 (só quando o estilo liga): legenda em itálico e a fonte das palavras com algarismos. */
  italico?: true;
  fonteNumeros?: string;
  /** V30: desenho da palavra de emoção marcada na `caixa-progressiva` (ausente = sem troca). */
  emocao?: PapelComposicao;
  frases: FrasePlano[];
  /** Trechos em que a legenda some porque um bloco de texto repete a fala (ou o plano mandou). */
  ocultas?: Ocultacao[];
  avisos: { codigo: string; mensagem: string; frase?: string }[];
};

/**
 * Âncora da legenda (V20): o centro preferido da frase pelo rosto do trecho (mediana dos quadros).
 * `peito`: logo abaixo do queixo; `arco-cabeca`: logo acima da cabeça; `topo`: no alto da safe zone.
 * Sem rosto no trecho, `null` (fica a linha de base do estilo).
 */
function linhaBaseDaAncora(q0: number, q1: number, h: number, e: EntradaLegenda): number | null {
  const cfg = e.config;
  const H = cfg.quadro.altura;
  if (!cfg.ancora) return null;
  if (cfg.ancora === 'topo') return (cfg.safe.topo + h / 2 + cfg.folgaY) / H;
  if (!e.zonasEm) return null;
  const ys: number[] = [];
  for (let q = q0; q < q1; q += Math.max(1, Math.floor((q1 - q0) / 8))) {
    const r = e.zonasEm(q / cfg.fps)?.rosto;
    if (r) ys.push(cfg.ancora === 'peito' ? r.y + r.h : r.y);
  }
  if (!ys.length) return null;
  ys.sort((a, b) => a - b);
  const y = ys[Math.floor(ys.length / 2)]! * H;
  const folga = cfg.margemBocaPx * 2;
  return cfg.ancora === 'peito' ? (y + folga + h / 2) / H : (y - folga - h / 2) / H;
}

/** V22: o trecho de âncora em que a frase começa (quadro `q0`), ou null. */
function trechoAncoraEm(cfg: ConfigLegenda, q0: number): TrechoAncora | null {
  return cfg.trechosAncora?.find((t) => q0 >= t.q0 && q0 < t.q1) ?? null;
}

/** V22: campos da frase com âncora de trecho (só saem dentro de um trecho). */
function ancoraDaFrase(tr: TrechoAncora | null): Pick<FrasePlano, 'ancora' | 'cantos' | 'cor'> {
  if (!tr) return {};
  return tr.ancora === 'cenario' && tr.cantos ? { ancora: 'cenario', cantos: tr.cantos, ...(tr.cor ? { cor: tr.cor } : {}) } : { ancora: tr.ancora };
}

/**
 * V22: linha de base pela âncora de um trecho. `safe`: a do estilo; `cenario`: o centro dos cantos
 * (a caixa reservada fica sobre a superfície; o bloco projeta a frase nela); as outras, como a do estilo.
 */
function linhaBaseDoTrecho(tr: TrechoAncora, q0: number, q1: number, h: number, e: EntradaLegenda): number | null {
  if (tr.ancora === 'safe') return null;
  if (tr.ancora === 'cenario') {
    const ys = (tr.cantos ?? '').split(/[,;]/).map((p) => Number(p.trim().split(/\s+/)[1])).filter((y) => Number.isFinite(y));
    return ys.length === 4 ? (Math.min(...ys) + Math.max(...ys)) / 200 : null;
  }
  return linhaBaseDaAncora(q0, q1, h, { ...e, config: { ...e.config, ancora: tr.ancora } });
}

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
  /** Papéis que o agente deu às palavras da `composicao` (V20; plano `legenda.papeis`). */
  papeis?: readonly PapelMarcado[];
  /** Instantes que sempre quebram a frase (ex.: troca de clipe). */
  quebras?: readonly number[];
  /**
   * Fundo sob a legenda (quadros do vídeo base em cinza) e o contraste pedido. Com ele, o
   * custo de cada posição soma o déficit de contraste: a legenda sai de cima de roupa ou
   * parede clara sozinha. Sem ele (ou com a posição fixada no plano), só rosto e blocos contam.
   */
  contraste?: ContrasteLegenda | null;
  /**
   * Blocos de texto na tela (ênfase, gancho, texto atrás da pessoa, lista, card de número,
   * CTA, prints) e eventos com `legenda` forçada no plano. Enquanto um bloco que repete a fala está na tela, a
   * legenda some (não mostra as frases desse trecho) e volta quando ele sai.
   */
  blocosTexto?: readonly BlocoTexto[];
  /**
   * Linha-base preferida de uma frase (quadros [q0, q1)), em fração da altura, ou null para a do
   * estilo (V05: na tela dividida e na grade, a linha da divisão).
   */
  linhaBaseEm?: ((q0: number, q1: number) => number | null) | null;
  /**
   * Instantes (s) em que a frase sai da tela, mesmo segurando (V05: troca de layout, quando o
   * rosto muda de lugar). Também quebram a frase. A frase não passa do próximo, salvo se a última
   * palavra começa depois dele.
   */
  cortes?: readonly number[];
};

/**
 * Bloco de texto que pode repetir a fala: intervalo [inicio, fim) (s), o texto que ele
 * mostra (null se não mostra texto comparável, ex.: punch-in) e o modo do plano.
 */
export type BlocoTexto = {
  id: string;
  inicio: number;
  fim: number;
  texto: string | null;
  modo?: 'auto' | 'manter' | 'ocultar';
  /** Bloco com fundo próprio (lista, card de número, CTA): fica na tela enquanto a pessoa fala de outras coisas, então só somem as frases com as palavras repetidas (modo `frases`). */
  soFrases?: boolean;
};

/** Trecho em que a legenda some por causa de um bloco (vai no plano da legenda, informativo). */
export type Ocultacao = {
  evento: string;
  /** `janela`: saem as palavras faladas durante o bloco (e as repetidas); `frases`: só as frases que têm as palavras repetidas (bloco bem mais longo que elas). */
  modo: 'janela' | 'frases';
  motivo: 'repete-fala' | 'plano';
  inicio: number;
  fim: number;
  /** Palavras da fala que o bloco repete. */
  palavras: string[];
  /** Quantas frases sumiram ou foram encurtadas. */
  frases: number;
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
  /** Contraste mínimo do QA (`LIMIARES_QA.contrasteMinComContorno` com contorno, `contrasteMinComCaixa` com caixa). */
  minimo: number;
  /**
   * Caixa atrás da frase (`caixa-progressiva`): cinza (0–255) da cor e opacidade. O contraste passa a
   * ser do texto contra a caixa (misturada com o fundo, se for translúcida), não contra o vídeo.
   */
  caixa?: { cinza: number; opacidade: number } | null;
};

export type FraseBruta = { indices: number[]; linhas: number[][] };

/**
 * Correção visual: a frase em 2+ linhas não termina com uma palavra sozinha embaixo de uma linha de
 * 3+ palavras ("E se eu / fosse" vira "E se / eu fosse"). A última palavra da linha de cima desce
 * enquanto a de baixo couber (caracteres e palavras por linha) e continuar menor que a de cima.
 */
export function equilibrarLinhas(f: FraseBruta, largura: (linha: number[]) => number, cfg: Pick<ConfigLegenda, 'maxCharsLinha' | 'maxPalavrasLinha'>): FraseBruta {
  if (f.linhas.length < 2) return f;
  const linhas = f.linhas.map((l) => [...l]);
  const ult = linhas[linhas.length - 1]!;
  const pen = linhas[linhas.length - 2]!;
  while (ult.length === 1 && pen.length >= 3) {
    const nova = [pen[pen.length - 1]!, ...ult];
    if (largura(nova) > cfg.maxCharsLinha || nova.length > cfg.maxPalavrasLinha) break;
    ult.unshift(pen.pop()!);
  }
  return { ...f, linhas };
}

/** Agrupa as palavras em frases curtas. Puro; exportado para teste. */
export function agruparFrases(palavras: readonly PalavraLegenda[], cfg: ConfigLegenda, quebras: readonly number[] = []): FraseBruta[] {
  const frases: FraseBruta[] = [];
  let atual: FraseBruta | null = null;
  const textoLinha = (l: number[]) => l.map((k) => textoExibido(palavras[k]!.texto)).join(' ');
  const fechar = () => {
    if (atual && atual.indices.length) frases.push(equilibrarLinhas(atual, (l) => tamanho(textoLinha(l)), cfg));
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
    // Composição (V20): no máximo `maxPalavras` por frase; a frase longa vira duas composições.
    if (atual && cfg.composicao && (atual as FraseBruta).indices.length >= cfg.composicao.maxPalavras) fechar();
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

// ------------------------------------------------------------ blocos que repetem a fala

/** Texto comparável: sem acento, sem caixa e sem pontuação (`Apê,` → `ape`, `2.0` → `20`, `M²` → `m2`). */
export function normalizarPalavra(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Palavras que não contam para dizer que um bloco repete a fala. */
const PALAVRAS_VAZIAS = new Set(
  'uma uns umas que com por pra pro para dos das nos nas num numa mas sem seu sua seus suas meu minha teu tua ele ela eles elas isso isto esse essa este esta aqui ali la tem ter foi era sao sou vai vou the and'.split(' '),
);
/** Multiplicadores falados ou escritos depois de um número ("68 mil", "2,5 mi", "10k"). */
const MULTIPLICADORES: Readonly<Record<string, number>> = { mil: 1e3, k: 1e3, mi: 1e6, milhao: 1e6, milhoes: 1e6, bi: 1e9, bilhao: 1e9, bilhoes: 1e9 };
/** Números por extenso que o whisper às vezes escreve (o "um" fica de fora: é artigo quase sempre). */
const NUMEROS_ESCRITOS: Readonly<Record<string, number>> = { dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10 };

/** Número de uma palavra ("68", "68.000", "2,5", "R$68", "68mil", "três"), com o multiplicador colado; null se não é número. */
function numeroDaPalavra(s: string): { texto: string; valor: number; mult: number | null } | null {
  const t = s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/^r\$/, '').replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (NUMEROS_ESCRITOS[t] !== undefined) return { texto: String(NUMEROS_ESCRITOS[t]), valor: NUMEROS_ESCRITOS[t]!, mult: null };
  const m = /^(\d+(?:[.,]\d+)*)([a-z]*)$/.exec(t);
  if (!m || (m[2] && MULTIPLICADORES[m[2]] === undefined)) return null;
  const num = m[1]!;
  // Formato brasileiro: ponto de milhar (68.000) e vírgula decimal (2,5); "2.5" sem grupos de 3 vira decimal.
  const valor = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(num) ? parseFloat(num.replace(/\./g, '').replace(',', '.')) : parseFloat(num.replace(/\.(?=.*[.,])/g, '').replace(',', '.'));
  return Number.isFinite(valor) ? { texto: num.replace(/[.,]/g, ''), valor, mult: m[2] ? MULTIPLICADORES[m[2]]! : null } : null;
}

/**
 * Chave de comparação de cada palavra de uma sequência: o texto normalizado
 * (`normalizarPalavra`) ou, nos números, o valor por extenso em algarismos. Número seguido
 * de multiplicador ("68 mil", "68mil", "2,5 mi") vira o valor ("68000", "2500000"), e o
 * multiplicador recebe a mesma chave; assim "R$ 68 mil", "68.000" e "68 mil reais" batem.
 */
export function chavesComparaveis(palavras: readonly string[]): string[] {
  const out = palavras.map((p) => normalizarPalavra(p));
  for (let i = 0; i < palavras.length; i++) {
    const n = numeroDaPalavra(palavras[i]!);
    if (!n) continue;
    let mult = n.mult;
    const prox = i + 1 < palavras.length ? normalizarPalavra(palavras[i + 1]!) : '';
    const multProx = mult === null && MULTIPLICADORES[prox] !== undefined && !numeroDaPalavra(palavras[i + 1]!) ? MULTIPLICADORES[prox]! : null;
    if (multProx !== null) mult = multProx;
    const chave = mult !== null ? String(Math.round(n.valor * mult * 100) / 100) : n.texto;
    out[i] = chave;
    if (multProx !== null) out[i + 1] = chave;
  }
  return out;
}

const significativa = (n: string) => !!n && (/\d/.test(n) || (n.length >= 3 && !PALAVRAS_VAZIAS.has(n)));

/** Palavras significativas de um texto de bloco (com 3 letras ou mais, ou com número), já como chaves de `chavesComparaveis`. */
export function palavrasSignificativas(texto: string): string[] {
  const out: string[] = [];
  for (const n of chavesComparaveis(texto.split(/\s+/).filter(Boolean))) {
    if (significativa(n) && !out.includes(n)) out.push(n);
  }
  return out;
}

/** Folga antes e depois do bloco em que a fala ainda conta como "a mesma" (o bloco costuma entrar na palavra ou logo depois). */
const FOLGA_REPETE_ANTES_S = 0.6;
const FOLGA_REPETE_DEPOIS_S = 0.3;
/**
 * Bloco bem mais longo que as palavras repetidas: se ele dura mais que o trecho das palavras
 * mais 2 × isto, esconder a janela inteira deixaria um buraco; somem só as frases com as palavras.
 */
const BURACO_S = 1.5;

export type Repeticao = { evento: string; modo: 'janela' | 'frases'; motivo: 'repete-fala' | 'plano'; inicio: number; fim: number; indices: number[]; palavras: string[] };

/**
 * Quais blocos repetem a fala. Um bloco repete se pelo menos metade das palavras
 * significativas do texto dele (e no mínimo uma) aparece na fala durante o bloco
 * (com 0,6 s de folga antes e 0,3 s depois), comparando sem acento, caixa e pontuação, e os
 * números pelo valor (`chavesComparaveis`: "R$ 68 mil", "68.000" e "68 mil reais" batem).
 * `modo: 'manter'` nunca esconde; `'ocultar'` esconde a janela mesmo sem repetir.
 */
export function blocosQueRepetem(palavras: readonly PalavraLegenda[], blocos: readonly BlocoTexto[]): Repeticao[] {
  const out: Repeticao[] = [];
  const chaves = chavesComparaveis(palavras.map((p) => p.texto));
  for (const b of blocos) {
    const modo = b.modo ?? 'auto';
    if (modo === 'manter') continue;
    const dentro = palavras
      .map((p, i) => ({ p, i }))
      .filter(({ p }) => p.fim > b.inicio - FOLGA_REPETE_ANTES_S && p.inicio < b.fim + FOLGA_REPETE_DEPOIS_S);
    const alvo = b.texto ? palavrasSignificativas(b.texto) : [];
    const achadas = alvo.filter((a) => dentro.some(({ i }) => chaves[i] === a));
    const repete = alvo.length > 0 && achadas.length >= Math.max(1, Math.ceil(alvo.length / 2));
    if (!repete && modo !== 'ocultar') continue;
    const indices = repete ? dentro.filter(({ i }) => achadas.includes(chaves[i]!)).map(({ i }) => i) : [];
    let tipo: Repeticao['modo'] = 'janela';
    if (indices.length) {
      const ini = Math.min(...indices.map((i) => palavras[i]!.inicio));
      const fim = Math.max(...indices.map((i) => palavras[i]!.fim));
      // `ocultar` no plano força a janela (some tudo enquanto o bloco está na tela).
      if (modo !== 'ocultar' && (b.soFrases || b.fim - b.inicio > fim - ini + 2 * BURACO_S)) tipo = 'frases';
    }
    out.push({
      evento: b.id,
      modo: tipo,
      motivo: repete ? 'repete-fala' : 'plano',
      inicio: b.inicio,
      fim: b.fim,
      indices,
      palavras: indices.map((i) => textoExibido(palavras[i]!.texto)),
    });
  }
  return out;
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

/** Faixa horizontal da legenda: simétrica em volta do centro do quadro (V11; `faixaHorizontal`). */
function faixaX(cfg: ConfigLegenda): { x: number; w: number } {
  return faixaHorizontal(cfg.safe.esquerda, cfg.safe.direita, false, cfg.quadro.largura);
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
/** Idem, em caixa baixa ou original (minúsculas são mais estreitas). */
const LARGURA_CARACTERE_MINUSCULA = 0.56;
/** V24: fonte mono da legenda (Courier Prime): 0,6 em de avanço e uma folga. */
const LARGURA_CARACTERE_MONO = 0.63;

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
  const caixa = c.caixa ?? null;
  const lin = Array.from({ length: 256 }, (_, v) => (caixa ? luminanciaComVeu(v, caixa.opacidade, caixa.cinza) : linear(v)));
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

/** Escala do ajuste do usuário sobre o tamanho do estilo (1 sem ajuste). */
export function escalaLegenda(cfg: Pick<ConfigLegenda, 'tamanhoPx' | 'tamanhoReferenciaPx'>): number {
  const ref = cfg.tamanhoReferenciaPx;
  return ref && ref > 0 ? cfg.tamanhoPx / ref : 1;
}

/**
 * Caixa horizontal aproximada do texto de uma frase com a folga (centrada na faixa, como o CSS do bloco).
 * Na `caixa-progressiva` a folga é o padding: é a caixa desenhada atrás da frase. Texto:
 * a linha mais comprida no tamanho do estilo, limitada à largura útil (o bloco encolhe a fonte
 * até caber), vezes a escala do ajuste do usuário. Exportada para teste.
 */
export function caixaTexto(linhas: readonly string[], cfg: ConfigLegenda): { x: number; w: number } {
  const faixa = faixaX(cfg);
  const maior = Math.max(1, ...linhas.map((l) => tamanho(l)));
  const escala = escalaLegenda(cfg);
  const ref = cfg.tamanhoPx / escala;
  const texto = Math.min(maior * (cfg.larguraCaractere ?? LARGURA_CARACTERE) * ref, faixa.w - 2 * cfg.folgaX) * escala;
  const w = Math.min(faixa.w, Math.ceil(texto + 2 * cfg.folgaX));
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
  // V30: na caixa progressiva, só o papel `emocao` vale (o resto dos papéis é da `composicao`; V24: `chave` do marca-texto).
  const papeisPedidos = cfg.composicao || cfg.marcaTexto ? e.papeis ?? [] : cfg.emocaoMarcada ? (e.papeis ?? []).filter((m) => m.papel === 'emocao') : [];
  const marcados = papeisPedidos.length ? marcarPapeis(palavras, papeisPedidos) : new Map<number, PapelPalavra>();
  if (cfg.composicao || cfg.marcaTexto || cfg.emocaoMarcada) {
    const achadas = new Set(palavras.map((p) => normalizarPalavra(p.texto)));
    for (const m of papeisPedidos) {
      if (!achadas.has(normalizarPalavra(m.palavra))) avisos.push({ codigo: 'papel-sem-palavra', mensagem: `O papel ${m.papel} de "${m.palavra}" (legenda.papeis) não achou essa palavra na fala.` });
    }
  }
  // V22: as bordas dos trechos de âncora também quebram a frase (a frase não muda de lugar no meio).
  const bordasAncora = (cfg.trechosAncora ?? []).flatMap((t) => [t.q0 / fps, t.q1 / fps]).filter((t) => t > 0 && t < e.duracaoS);
  const cortesQ = [...(e.cortes ?? []), ...bordasAncora].map((c) => Math.round(c * fps));
  const brutas = agruparFrases(palavras, cfg, [...(e.quebras ?? []), ...(e.cortes ?? []), ...bordasAncora].sort((a, b) => a - b));

  // Quadro de cada palavra: estritamente crescente (cada palavra fica ativa pelo menos um quadro).
  const quadroPalavra: number[] = [];
  let ultimo = -1;
  for (const p of palavras) {
    const q = Math.max(Math.round(p.inicio * fps), ultimo + 1);
    quadroPalavra.push(q);
    ultimo = q;
  }

  // Blocos de texto que repetem a fala: a legenda some no trecho do bloco e volta quando ele sai.
  // Modo `janela`: saem as palavras faladas dentro do bloco e as repetidas (mesmo um pouco antes);
  // o que sobra de cada frase vira frase(s) menor(es). Modo `frases`: saem só as palavras repetidas
  // e as que ficam entre elas (mais as miúdas coladas nas pontas, dentro da frase, como "me" em
  // "me manda uma mensagem"); o resto da frase fica (o resto do bloco tem legenda).
  const repeticoes = blocosQueRepetem(palavras, e.blocosTexto ?? []);
  const chaves = chavesComparaveis(palavras.map((p) => p.texto));
  // Modo `frases`: as palavras repetidas e as que ficam entre duas repetidas faladas a menos de
  // 2 × BURACO_S uma da outra (a fala da lista inteira some, não só os itens).
  const nucleos = repeticoes.map((r) => {
    const out = new Set<number>();
    const ids = [...r.indices].sort((x, y) => x - y);
    ids.forEach((i, n) => {
      out.add(i);
      const prox = ids[n + 1];
      if (prox !== undefined && palavras[prox]!.inicio - palavras[i]!.fim < 2 * BURACO_S) for (let j = i + 1; j < prox; j++) out.add(j);
    });
    return out;
  });
  const ocultas: Ocultacao[] = repeticoes.map((r) => ({ evento: r.evento, modo: r.modo, motivo: r.motivo, inicio: r.inicio, fim: r.fim, palavras: r.palavras, frases: 0 }));
  const janelas = repeticoes.map((r) => [Math.round(r.inicio * fps), Math.round(r.fim * fps)] as [number, number]);
  const visiveis: FraseBruta[] = [];
  /** Pedaços de frases partidas por um bloco no modo `frases` (para a regra da permanência mínima). */
  const sobras = new Set<FraseBruta>();
  for (const b of brutas) {
    const sai = new Set<number>();
    let partidaPorFrases = false;
    repeticoes.forEach((r, k) => {
      const [a, z] = janelas[k]!;
      const antes = sai.size;
      if (r.modo === 'frases') {
        const pos = b.indices.map((i, n) => (nucleos[k]!.has(i) ? n : -1)).filter((n) => n >= 0);
        if (pos.length) {
          let ini = pos[0]!;
          let fim = pos[pos.length - 1]!;
          while (ini > 0 && !significativa(chaves[b.indices[ini - 1]!]!)) ini--;
          while (fim < b.indices.length - 1 && !significativa(chaves[b.indices[fim + 1]!]!)) fim++;
          for (let n = ini; n <= fim; n++) sai.add(b.indices[n]!);
          partidaPorFrases = true;
        }
      } else {
        for (const i of b.indices) if (r.indices.includes(i) || (quadroPalavra[i]! >= a && quadroPalavra[i]! < z)) sai.add(i);
      }
      if (sai.size > antes) ocultas[k]!.frases++;
    });
    if (!sai.size) {
      visiveis.push(b);
      continue;
    }
    // O que sobra, em trechos de palavras seguidas (antes e depois do bloco).
    let run: number[] = [];
    const fecharRun = () => {
      if (!run.length) return;
      const set = new Set(run);
      const sobra: FraseBruta = { indices: run, linhas: b.linhas.map((l) => l.filter((k) => set.has(k))).filter((l) => l.length) };
      visiveis.push(sobra);
      if (partidaPorFrases) sobras.add(sobra);
      run = [];
    };
    for (const i of b.indices) {
      if (sai.has(i)) fecharRun();
      else run.push(i);
    }
    fecharRun();
  }
  // Sobra de frase partida no modo `frases` (ex.: "JEITO," antes de "me manda uma mensagem"): fica
  // na tela pelo menos a permanência mínima; se a próxima frase chega antes disso, sai também.
  const minQuadros = Math.round(cfg.permanenciaMinS * fps);
  for (let k = visiveis.length - 1; k >= 0; k--) {
    if (!sobras.has(visiveis[k]!)) continue;
    const q0 = quadroPalavra[visiveis[k]!.indices[0]!]!;
    const prox = visiveis[k + 1];
    const qProx = prox ? quadroPalavra[prox.indices[0]!]! : quadros;
    if (Math.min(qProx, quadros) - q0 < minQuadros) visiveis.splice(k, 1);
  }
  /** Fim da frase limitado pelo começo do próximo bloco que esconde a legenda. */
  const limiteJanela = (q0: number) => Math.min(Infinity, ...janelas.filter(([a], k) => repeticoes[k]!.modo === 'janela' && a > q0).map(([a]) => a));
  // Sobra que ficaria na tela menos que a permanência mínima antes de um bloco (ex.: "ALGUMAS"
  // piscando antes de "SKILLS"): sai também.
  for (let k = visiveis.length - 1; k >= 0; k--) {
    const q0 = quadroPalavra[visiveis[k]!.indices[0]!]!;
    if (limiteJanela(q0) - q0 < minQuadros) visiveis.splice(k, 1);
  }

  // 1ª passada: tempos e candidatas de cada frase.
  type Prep = { b: FraseBruta; q0: number; q1: number; h: number; linhas: string[]; cands: Candidato[] };
  const preps: Prep[] = [];
  // V21: papel com linha própria (a palavra de emoção do Estúdio Noir) quebra a linha antes da altura da frase.
  const comLinhaPropria = cfg.composicao && Object.values(cfg.composicao.papeis).some((p) => p.linhaPropria);
  // Correção visual 2: a frase longa sem nenhuma posição livre (blocos em cima, rosto no meio) é
  // dividida ao meio (no tempo) e cada metade procura posição de novo: duas frases baixas cabem onde
  // uma de 3 linhas não cabia, em vez de cair sobre os olhos.
  const metades = (b: FraseBruta): [FraseBruta, FraseBruta] => {
    const meio = Math.ceil(b.indices.length / 2);
    const a = new Set(b.indices.slice(0, meio));
    const parte = (dentro: (k: number) => boolean): FraseBruta => ({
      indices: b.indices.filter(dentro),
      linhas: b.linhas.map((l) => l.filter(dentro)).filter((l) => l.length > 0),
    });
    return [parte((k) => a.has(k)), parte((k) => !a.has(k))];
  };
  const fila = [...visiveis];
  for (let i = 0; i < fila.length; i++) {
    const b = fila[i]!;
    if (comLinhaPropria && b.indices.length > 1) {
      const ps = papeisDaFrase(b.indices.map((k) => palavras[k]!.texto), b.indices.map((k) => marcados.get(k)));
      const de = new Map(b.indices.map((k, n) => [k, ps[n]!]));
      b.linhas = separarLinhasProprias(b.linhas, (k) => de.get(k), cfg.composicao!.papeis);
    }
    const primeira = b.indices[0]!;
    const ultima = b.indices[b.indices.length - 1]!;
    const q0 = quadroPalavra[primeira]!;
    if (q0 >= quadros) {
      avisos.push({ codigo: 'frase-fora', mensagem: `A frase que começa em "${palavras[primeira]!.texto}" fica depois do fim (${e.duracaoS} s).` });
      continue;
    }
    const proxima = fila[i + 1];
    const qProx = proxima ? Math.min(quadros, quadroPalavra[proxima.indices[0]!]!) : quadros;
    const qUltima = quadroPalavra[ultima]!;
    let q1 = Math.round((palavras[ultima]!.fim + cfg.segurarS) * fps);
    q1 = Math.max(q1, q0 + Math.round(cfg.permanenciaMinS * fps), qUltima + 1);
    q1 = Math.min(q1, qProx, quadros, limiteJanela(q0), ...cortesQ.filter((c) => c > q0));
    if (q1 <= qUltima) q1 = Math.min(quadros, qUltima + 1);
    const linhas =
      b.indices.length === 1
        ? partesPalavra(textoExibido(palavras[b.indices[0]!]!.texto), cfg.maxCharsPalavra)
        : b.linhas.map((l) => l.map((k) => textoExibido(palavras[k]!.texto)).join(' '));
    const h = alturaFrase(linhas.length, cfg);
    const est = e.contraste ? estimadorContraste(e.contraste, q0, q1, caixaTexto(linhas, cfg), cfg) : null;
    const tr = trechoAncoraEm(cfg, q0);
    const lb = e.linhaBaseEm?.(q0, q1) ?? (tr ? linhaBaseDoTrecho(tr, q0, q1, h, e) : linhaBaseDaAncora(q0, q1, h, e));
    const cands = candidatos(h, obstaculos(q0, q1, e), lb === null ? cfg : { ...cfg, linhaBase: lb }, est, e.contraste?.minimo ?? 0);
    if (b.indices.length >= 4 && linhas.length >= 2 && cands.length && cands.every((c) => c.cruzamento > 0)) {
      fila.splice(i, 1, ...metades(b));
      i--;
      continue;
    }
    preps.push({ b, q0, q1, h, linhas, cands });
  }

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
    const papeis = cfg.composicao ? papeisDaFrase(b.indices.map((k) => palavras[k]!.texto), b.indices.map((k) => marcados.get(k))) : null;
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
      if (papeis) w.papel = papeis[n]!;
      else if (cfg.marcaTexto && marcados.get(k) === 'chave') w.marca = true;
      else if (cfg.emocaoMarcada && marcados.get(k) === 'emocao') w.papel = 'emocao';
      if (cfg.mercado?.setas) {
        const seta = setaDaPalavra(p.texto);
        if (seta) w.seta = seta;
      }
      else if (cfg.emocaoMarcada && marcados.get(k) === 'emocao') w.papel = 'emocao';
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
      ...ancoraDaFrase(trechoAncoraEm(cfg, q0)),
    });
  });
  return {
    versao: VERSAO_LEGENDA,
    ...(cfg.tipo ? { tipo: cfg.tipo } : {}),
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
      ...(Math.abs(escalaLegenda(cfg) - 1) > 1e-9 ? { escala: Math.round(escalaLegenda(cfg) * 1e6) / 1e6 } : {}),
    },
    ...(cfg.entrada ? { entrada: cfg.entrada } : {}),
    ...(cfg.disposicao ? { disposicao: cfg.disposicao } : {}),
    ...(cfg.ancora ? { ancora: cfg.ancora } : {}),
    ...(cfg.composicao ? { composicao: cfg.composicao.papeis } : {}),
    ...(cfg.mercado ? { mercado: cfg.mercado } : {}),
    ...(cfg.saidaMs ? { saidaMs: cfg.saidaMs } : {}),
    ...(cfg.italico ? { italico: true as const } : {}),
    ...(cfg.fonteNumeros ? { fonteNumeros: cfg.fonteNumeros } : {}),
    ...(cfg.emocaoMarcada ? { emocao: cfg.emocaoMarcada } : {}),
    frases,
    ...(ocultas.length ? { ocultas } : {}),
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
