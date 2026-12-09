// QA automático (T18): tipos, limiares e regras puras (testáveis com casos
// sintéticos). As medições (Chrome, ffmpeg) ficam em `qa-medicao.ts`; a
// orquestração e o relatório, em `comandos/qa.ts`.
//
// Cada regra devolve itens `{ id, regra, categoria, estado, ... }`: um item
// `ok` quando a regra passa inteira, ou um item `falha`/`aviso` por trecho com
// problema (com tempo, camada a corrigir e instância).

import type { Caixa, Zonas } from './rastreamento.ts';
import { BLOCOS_PRANCHETA } from './qa-estudio-noir.ts';

/** Telas cheias opacas que mostram a pessoa só em janelas (cópias do vídeo): o rosto rastreado não está na tela. */
const BLOCOS_TELA_SEM_PESSOA: ReadonlySet<string> = new Set(['execucao-certa-errada']);
import { BLOCOS_PAGINA_CADERNO } from './qa-caderno-de-receita.ts';

// ------------------------------------------------------------ tipos

export type EstadoQa = 'ok' | 'falha' | 'aviso';
export type CategoriaQa = 'visual' | 'ritmo' | 'sincronia' | 'audio' | 'mp4';
/**
 * Camada do pipeline onde a correção acontece (de onde recompor):
 * `cortes` (timeline), `plano` (decupagem.json: eventos, zonas, parâmetros,
 * extras), `legenda` (plano da legenda, recomposto pelo `compor`),
 * `rastreamento`, `mixagem` (audio-final), `composicao` (recompor sem mudar
 * nada) e `render` (renderizar de novo).
 */
export type CamadaQa = 'cortes' | 'plano' | 'legenda' | 'rastreamento' | 'mixagem' | 'composicao' | 'render';

/**
 * Regras de QA dos estilos de nicho que conferem o CONTEÚDO de um bloco (número da fala, fonte da lei,
 * selo de ilustrativo, mecânica do bloco). O estilo é acabamento: o bloco entra em qualquer estilo, e
 * essas regras vão junto. As demais regras de cada estilo (vermelho escasso, looks, credencial do
 * nicho) são de direção e valem só no estilo delas.
 */
export const REGRAS_DE_BLOCO: ReadonlySet<string> = new Set([
  'valor-fora-da-fala', 'mito-fato-sem-fonte', 'antes-depois-sem-nota', 'linha-ecg-fora-do-corte',
  'noir-prancheta-sem-objeto',
  'autos-texto-de-lei-sem-fonte', 'autos-carimbos-seguidos',
  'caderno-dica-da-vo-repetida', 'caderno-lista-sem-tique',
  'placar-cronometro-curto', 'placar-carimbo-repetido',
  'planta-numero-fora-da-fala', 'planta-carimbo-ordem',
  'sessao-respire-com-corte',
]);

export type ItemQa = {
  id: string;
  regra: string;
  categoria: CategoriaQa;
  estado: EstadoQa;
  /** Instante mais representativo (o pior quadro) em tempo editado (s). */
  t?: number;
  inicio?: number;
  fim?: number;
  camada?: CamadaQa;
  instancia?: string;
  bloco?: string | null;
  mensagem: string;
  dica?: string;
  medidas?: Record<string, unknown>;
};

export type CaixaMedida = {
  instancia: string | null;
  bloco: string | null;
  papel: string;
  x: number;
  y: number;
  w: number;
  h: number;
  opacidade: number;
  /** Texto sem fundo próprio (`data-qa-fundo`, CONTRATO 2.7): opacidade do véu escuro atrás dele. */
  fundo?: number;
  /** Cor calculada do texto (`rgb(...)`), quando `fundo` existe. */
  cor?: string;
};
/** Texto dentro de um card (`data-qa-card`, CONTRATO 2.7), na diagramação: a caixa do card, a do texto e o padding exigido (px). */
export type CardMedido = {
  instancia: string | null;
  bloco: string | null;
  papel: string;
  card: Caixa;
  texto: Caixa;
  padding: { esq: number; dir: number; topo: number; base: number };
};
export type QuadroMedido = { q: number; caixas: CaixaMedida[]; camera: { escala: number; x: number; y: number } | null; cards?: CardMedido[] };
export type InstanciaMedida = { id: string; tipo: string; bloco: string | null; inicio: number; fim: number; z: number; fallback: string | null };
/** V11: caixa do conteúdo visível de um bloco num quadro (`__qaConteudo`), para `desequilibrio-horizontal`. */
export type ConteudoMedido = { instancia: string; bloco: string | null; q: number; caixa: Caixa; /** Centro de massa horizontal (px): cada elemento visível pesa pela área. */ centroMassaX: number };
export type MedicaoVisual = {
  quadros: QuadroMedido[];
  passo: number;
  instancias: InstanciaMedida[];
  avisosBlocos: { instancia: string; bloco: string; codigo: string; mensagem: string; fallback: string }[];
  tokens: Record<string, string>;
  erros: string[];
  /** V11: conteúdo de cada bloco no quadro a 60% dele. */
  conteudos?: ConteudoMedido[];
  /** V25: menor tamanho efetivo (px) de cada família vigiada (`min_px`), a cada 3 quadros. */
  fontes?: { q: number; familia: string; px: number; instancia: string | null }[];
  /** Alvos das etapas dos blocos (`data-qa-etapa`), cada um no quadro em que já deveria aparecer. */
  etapas?: EtapaMedida[];
  tempoS: number;
};
/**
 * Alvo de uma etapa de bloco (`data-qa-etapa="<t>"` e `data-qa-etapa-acao`, CONTRATO 2.7), medido no
 * quadro `q` (início do bloco + t + `ATRASO_ETAPA_QA_S`, limitado ao último quadro do bloco).
 */
export type EtapaMedida = {
  instancia: string;
  bloco: string | null;
  /** Segundos desde o início do bloco. */
  t: number;
  acao: string;
  q: number;
  /** Opacidade efetiva (produto até a raiz; 0 se algum ancestral está escondido). */
  opacidade: number;
  caixa: Caixa;
  /** O `[data-qa-card]` mais próximo que contém o alvo, ou null. */
  card: Caixa | null;
};
/** Quanto depois do tempo da etapa o alvo já tem de estar no quadro (s). */
export const ATRASO_ETAPA_QA_S = 0.6;

export type Safe = { topo: number; base: number; esquerda: number; direita: number };

// ------------------------------------------------------------ limiares

/**
 * Limiares do QA (decisões provisórias do T18; documentados no LEIAME). Os de
 * ritmo vêm do estilo quando ele tem o valor (`movimento.ritmo`).
 */
export const LIMIARES_QA = {
  /** Safe area das plataformas (Reels/TikTok/Shorts), px no 1080×1920. O QA usa a maior entre esta e a do estilo. */
  safePlataforma: { topo: 240, base: 440, esquerda: 64, direita: 150 } as Safe,
  /** Quanto uma caixa pode passar da safe area (arredondamento do layout). */
  toleranciaSafePx: 2,
  /** Interseção mínima, nos dois eixos, para contar colisão ou sobreposição com o rosto (antisserrilhado). */
  sobreposicaoMinPx: 4,
  /** Duração mínima de uma invasão/colisão: acima da entrada do Creator (260 ms), para não acusar o deslize de entrada e saída. Estilos de entrada mais lenta sobem esse piso (ver `entradaMs`). */
  persistenciaMinS: 0.3,
  /** Fração da zona do rosto coberta por um bloco que gera aviso (sem cobrir olhos nem boca). */
  coberturaRostoAviso: 0.3,
  /** Bloco "grande": área (caixa envolvente) de pelo menos 10% do quadro. */
  blocoGrandeFracao: 0.1,
  /** Dois blocos grandes juntos por mais que isso disputam atenção (a troca entre blocos seguidos dura menos). */
  disputaMinS: 0.2,
  /** Contraste mínimo (WCAG) entre a cor do texto da legenda e o fundo (percentil 90 da luminância), com contorno. */
  contrasteMinComContorno: 1.5,
  /** Sem contorno (ou contorno < `contornoMinPx`): o mínimo do WCAG para texto grande. */
  contrasteMinSemApoio: 3,
  contornoMinPx: 3,
  /**
   * Legenda em caixa (`caixa-progressiva`, V02): o contraste é do texto contra a caixa (misturada
   * com o fundo, se translúcida). O mínimo do WCAG para texto grande.
   */
  contrasteMinComCaixa: 3,
  /**
   * Contraste mínimo do texto dos blocos sem fundo próprio (ênfase, gancho, texto atrás da
   * pessoa) com o vídeo, já com o véu de reforço: o mesmo da legenda com contorno (texto display
   * grande com contorno ou sombra dura). Mesma métrica (percentil 90 da luminância sob a caixa).
   */
  contrasteMinBlocoTexto: 1.5,
  /**
   * Texto na borda do card: a folga entre o texto e a borda de um bloco com fundo próprio
   * (`data-qa-card`) tem de ser pelo menos esta fração do padding declarado, em cada lado e em
   * todos os quadros medidos (menos 1 px de arredondamento).
   */
  textoNaBordaFracaoPadding: 0.5,
  textoNaBordaTolPx: 1,
  /** Gancho: algum elemento visual (bloco, extra ou câmera) começa nos primeiros 3 s. */
  ganchoS: 3,
  /** Motion pesado seguido: aviso acima de `max_motion_seguido_s` do estilo, falha acima dele + 2 s (o "8–10 s" do planejamento). */
  motionPesadoTolS: 2,
  maxMotionPadraoS: 8,
  /** Um respiro só conta se tiver pelo menos isso sem motion pesado. */
  respiroMinS: 1,
  /** Estático: sem corte, bloco, extra ou câmera por mais de 2× o maior `intervalo_corte_s` do estilo (falha) ou 1,5× (aviso). */
  estaticoFalhaFator: 2,
  estaticoAvisoFator: 1.5,
  intervaloCortePadraoS: 4,
  /** Borda de corte dentro de uma palavra por mais que isso (dos dois lados) = corte no meio da palavra. */
  bordaPalavraTolS: 0.03,
  /**
   * Folga extra quando a conferência (`cortes conferir`) confirma a borda (nível até `bordaQuaseSilencioDb` acima
   * do limiar de silêncio, ou re-transcrição sem diferença ali): o whisper erra a ponta da palavra em até ~0,1 s
   * (V13: "genérico" acabava 53 ms antes; "chata", 80 ms antes).
   */
  bordaPalavraFolgaConfirmadaS: 0.1,
  /** Borda até tantos dB acima do limiar de silêncio do clipe é vale entre palavras (conferência). */
  bordaQuaseSilencioDb: 6,
  /** A palavra ativa da legenda pode entrar até 0,1 s antes da palavra ou sair até 0,1 s depois. */
  legendaJanelaTolS: 0.1,
  /** Legenda `composicao` (V20): fonte mínima, na tela, da palavra de ligação (px). */
  composicaoLigacaoMinPx: 30,
  /** Áudio (D20). */
  lufsAlvo: -14,
  lufsTol: 1,
  picoMaxDbtp: -1,
  /** Clipping: pelo menos 3 amostras seguidas com |x| ≥ 0,999 (−0,01 dBFS). */
  clippingLimiar: 0.999,
  clippingMinAmostras: 3,
  /** Silêncio: RMS abaixo de −60 dBFS em janelas de 50 ms. */
  silencioDb: -60,
  silencioFinalAvisoS: 0.5,
  silencioFinalFalhaS: 1,
  /** Voz acima da trilha (T17). */
  duckingMinDb: 18,
  /** MP4: duração igual à da timeline (± 1 quadro). */
  duracaoTolQuadros: 1,
} as const;

// ------------------------------------------------------------ utilidades

export const arred = (x: number, casas = 3) => Number(x.toFixed(casas));

function intersecao(a: Caixa, b: Caixa): { w: number; h: number } {
  return {
    w: Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)),
    h: Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y)),
  };
}

/** Zona normalizada (0–1) em px na tela, com a transformação da câmera (punch-in). */
export function zonaNaTela(z: Caixa | null, camera: QuadroMedido['camera'], quadro = { largura: 1080, altura: 1920 }): Caixa | null {
  if (!z) return null;
  const s = camera?.escala ?? 1;
  return { x: z.x * quadro.largura * s + (camera?.x ?? 0), y: z.y * quadro.altura * s + (camera?.y ?? 0), w: z.w * quadro.largura * s, h: z.h * quadro.altura * s };
}

/** Safe area efetiva: a maior entre a das plataformas e a do estilo. */
export function safeEfetiva(estilo: Partial<Safe> | null | undefined): Safe {
  const p = LIMIARES_QA.safePlataforma;
  return {
    topo: Math.max(p.topo, estilo?.topo ?? 0),
    base: Math.max(p.base, estilo?.base ?? 0),
    esquerda: Math.max(p.esquerda, estilo?.esquerda ?? 0),
    direita: Math.max(p.direita, estilo?.direita ?? 0),
  };
}

const fmt = (t: number) => `${t.toFixed(2).replace('.', ',')} s`;

// ------------------------------------------------------------ ocorrências → trechos

type Ocorrencia = { q: number; valor: number; medidas: Record<string, unknown> };

/** Agrupa quadros (com folga de 1 passo) em trechos contíguos. */
export function agruparQuadros(quadros: readonly number[], passo = 1): [number, number][] {
  const qs = [...new Set(quadros)].sort((a, b) => a - b);
  const out: [number, number][] = [];
  for (const q of qs) {
    const ult = out.at(-1);
    if (ult && q - ult[1] <= passo * 2) ult[1] = q;
    else out.push([q, q]);
  }
  return out;
}

class Coletor {
  private mapa = new Map<string, { base: Omit<ItemQa, 'id' | 'estado' | 'mensagem' | 't' | 'inicio' | 'fim'> & { estado: EstadoQa }; oc: Ocorrencia[] }>();
  add(chave: string, base: Omit<ItemQa, 'id' | 'mensagem' | 't' | 'inicio' | 'fim'>, oc: Ocorrencia): void {
    let g = this.mapa.get(chave);
    if (!g) {
      g = { base, oc: [] };
      this.mapa.set(chave, g);
    }
    g.oc.push(oc);
  }
  /** Trechos com duração ≥ `minS`; `mensagem` monta o texto de cada um. */
  trechos(
    fps: number,
    passo: number,
    minS: number,
    mensagem: (base: Omit<ItemQa, 'id' | 'mensagem'>, pior: Ocorrencia, ini: number, fim: number) => { mensagem: string; dica?: string },
  ): ItemQa[] {
    const itens: ItemQa[] = [];
    for (const [chave, g] of this.mapa) {
      for (const [q0, q1] of agruparQuadros(g.oc.map((o) => o.q), passo)) {
        const durS = (q1 - q0 + passo) / fps;
        if (durS + 1e-9 < minS) continue;
        const dentro = g.oc.filter((o) => o.q >= q0 && o.q <= q1);
        const pior = dentro.reduce((a, b) => (b.valor > a.valor ? b : a));
        const ini = arred(q0 / fps);
        const fim = arred((q1 + passo) / fps);
        const base = { ...g.base, t: arred(pior.q / fps), inicio: ini, fim, medidas: { ...g.base.medidas, ...pior.medidas, quadros: dentro.length } };
        const m = mensagem(base, pior, ini, fim);
        itens.push({ id: `${chave}@${ini}`, ...base, ...m });
      }
    }
    return itens.sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0));
  }
}

function itemOk(regra: string, categoria: CategoriaQa, mensagem: string, medidas?: Record<string, unknown>): ItemQa {
  return { id: regra, regra, categoria, estado: 'ok', mensagem, ...(medidas ? { medidas } : {}) };
}

// ------------------------------------------------------------ visual

export type EntradaVisual = {
  medicao: MedicaoVisual;
  fps: number;
  /** Zonas do rosto da edição (0–1, sem a câmera) no instante t. */
  zonasEm: (t: number) => Zonas | null;
  safe: Safe;
  /** Frase da legenda visível no instante t (para o relatório). */
  fraseEm?: (t: number) => string | null;
  /**
   * Duração da entrada do estilo (ms). Estilos de entrada lenta (Editorial: 520 ms)
   * deslizam por mais tempo; a persistência mínima passa a ser entrada + 1 quadro,
   * nunca abaixo de `LIMIARES_QA.persistenciaMinS`.
   */
  entradaMs?: number;
};

const ehLegenda = (c: CaixaMedida) => c.papel === 'legenda' || c.papel === 'legenda-texto';

/** Instância de uma caixa: prints marcados na raiz (`main`) viram o extra ativo no instante. */
function normalizarCaixas(m: MedicaoVisual, q: QuadroMedido, fps: number): (CaixaMedida & { instancia: string })[] {
  const t = q.q / fps;
  const extras = m.instancias.filter((i) => i.tipo === 'extra' && t >= i.inicio - 1e-6 && t < i.fim - 1e-6);
  return q.caixas.map((c) => {
    if (c.instancia && c.instancia !== 'main') return c as CaixaMedida & { instancia: string };
    const x = extras.find((i) => i.bloco === c.papel) ?? extras[0];
    return { ...c, instancia: x?.id ?? c.instancia ?? 'main', bloco: x ? `extra-${x.bloco}` : c.bloco };
  });
}

/**
 * V10: a legenda não atravessa a entrada nem a saída de uma cena em tela cheia (nem de uma colagem que
 * cobre a tela): a frase que começa sobre o fundo da cena e termina sobre a pessoa fica solta (a
 * posição e o fundo mudam no meio dela). Uma frase atravessa a troca quando começa pelo menos 2 quadros
 * antes e termina pelo menos 2 quadros depois dela.
 */
export function analisarLegendaNasTrocas(
  frases: readonly { id: string; quadroInicio: number; quadroFim: number; linhas?: readonly string[] }[],
  trocas: readonly { q: number; instancia: string; lado: 'entrada' | 'saida' }[],
  fps: number,
): ItemQa[] {
  const ruins: { frase: string; texto: string; troca: (typeof trocas)[number]; antesS: number; depoisS: number }[] = [];
  for (const t of trocas) {
    for (const f of frases) {
      if (f.quadroInicio <= t.q - 2 && f.quadroFim >= t.q + 2) ruins.push({ frase: f.id, texto: (f.linhas ?? []).join(' '), troca: t, antesS: (t.q - f.quadroInicio) / fps, depoisS: (f.quadroFim - t.q) / fps });
    }
  }
  if (!trocas.length) return [];
  const p = ruins[0];
  return [{
    id: 'legenda-troca-tela-cheia',
    regra: 'legenda-troca-tela-cheia',
    categoria: 'visual',
    estado: ruins.length ? 'falha' : 'ok',
    camada: 'legenda',
    ...(p ? { instancia: p.troca.instancia, t: p.troca.q / fps, inicio: (p.troca.q / fps) - p.antesS, fim: (p.troca.q / fps) + p.depoisS } : {}),
    mensagem: p
      ? `A legenda atravessa a ${p.troca.lado} da tela cheia ${p.troca.instancia} em ${(p.troca.q / fps).toFixed(2).replace('.', ',')} s: a frase ${p.frase}${p.texto ? ` ("${p.texto}")` : ''} segue ${p.depoisS.toFixed(2).replace('.', ',')} s depois da troca${ruins.length > 1 ? ` (e mais ${ruins.length - 1})` : ''}.`
      : `Nenhuma frase da legenda atravessa a entrada ou a saída das ${trocas.length / 2} tela(s) cheia(s).`,
    ...(p ? { dica: 'Componha de novo (`seueditor compor`): o plano da legenda quebra a frase na troca. Se persistir, ajuste o início ou o fim da cena para a pausa da fala.' } : {}),
    ...(ruins.length ? { medidas: { frases: ruins.map((r) => ({ frase: r.frase, instancia: r.troca.instancia, lado: r.troca.lado, antesS: Number(r.antesS.toFixed(3)), depoisS: Number(r.depoisS.toFixed(3)) })) } } : {}),
  }];
}

/** Regras visuais sobre as caixas medidas quadro a quadro no Chrome. */
export function analisarVisual(e: EntradaVisual): ItemQa[] {
  const L = LIMIARES_QA;
  const { medicao: m, fps, safe } = e;
  const passo = m.passo;
  const persistencia = Math.max(L.persistenciaMinS, (e.entradaMs ?? 0) / 1000 + 1 / fps);
  const W = 1080;
  const H = 1920;
  const area = { x: safe.esquerda, y: safe.topo, w: W - safe.esquerda - safe.direita, h: H - safe.topo - safe.base };
  const atras = new Set(
    m.instancias.filter((i) => i.bloco === 'texto-atras-pessoa' && !i.fallback && !m.avisosBlocos.some((a) => a.instancia === i.id)).map((i) => i.id),
  );
  const callouts = new Set(m.instancias.filter((i) => i.bloco === 'callout-rosto').map((i) => i.id));
  const blocoDe = new Map(m.instancias.map((i) => [i.id, i.bloco]));

  const safeC = new Coletor();
  // V11: pelos lados, sem persistência mínima: uma entrada que desliza ou cresce para fora da safe
  // (texto cortado na borda por alguns quadros) já é falha.
  const safeLadoC = new Coletor();
  const rostoC = new Coletor();
  const cobertoC = new Coletor();
  const colLeg = new Coletor();
  const colBlo = new Coletor();
  const disputa = new Coletor();
  let ganchoQuadros = 0;

  for (const q of m.quadros) {
    const t = q.q / fps;
    const todas = normalizarCaixas(m, q, fps);
    const caixas = todas.filter((c) => c.papel !== 'tela-cheia');
    // V21/V26: uma tela cheia opaca que tira a pessoa (prancheta do Estúdio Noir, página do Caderno de Receita)
    // esconde o rosto: nada a proteger.
    // Correção visual 2: a execução certa × errada (Placar) também: fundo opaco e a pessoa só dentro das janelas.
    const semPessoa = todas.some((c) => c.papel === 'tela-cheia' && c.opacidade >= 0.95 && !!c.bloco && (BLOCOS_PRANCHETA.has(c.bloco) || BLOCOS_PAGINA_CADERNO.has(c.bloco) || BLOCOS_TELA_SEM_PESSOA.has(c.bloco)));
    const frase = e.fraseEm?.(t) ?? null;
    if (t < L.ganchoS && (q.camera || caixas.some((c) => !ehLegenda(c)))) ganchoQuadros++;

    // Safe zone (a faixa inteira da legenda, com a folga: a interface da plataforma cobre a caixa).
    for (const c of caixas) {
      if (c.papel === 'legenda-texto') continue;
      const excesso = {
        esquerda: area.x - c.x,
        topo: area.y - c.y,
        direita: c.x + c.w - (area.x + area.w),
        base: c.y + c.h - (area.y + area.h),
      };
      const [lado, px] = Object.entries(excesso).reduce((a, b) => (b[1] > a[1] ? b : a));
      if (px > L.toleranciaSafePx) {
        const leg = ehLegenda(c);
        (lado === 'esquerda' || lado === 'direita' ? safeLadoC : safeC).add(
          `safe-zone/${c.instancia}/${lado}`,
          {
            regra: 'safe-zone', categoria: 'visual', estado: 'falha', camada: leg ? 'legenda' : 'plano', instancia: c.instancia, bloco: c.bloco,
            medidas: { lado, safe },
          },
          { q: q.q, valor: px, medidas: { excessoPx: arred(px, 1), caixa: caixaPx(c), ...(leg && frase ? { frase } : {}) } },
        );
      }
    }

    // Rosto: olhos e boca (com a câmera). Legenda pela tinta (linhas, sem a folga);
    // texto atrás da pessoa (com o recorte) fica atrás dela e não conta.
    const z = semPessoa ? null : e.zonasEm(t);
    if (z) {
      const zonas = { olhos: zonaNaTela(z.olhos, q.camera), boca: zonaNaTela(z.boca, q.camera), rosto: zonaNaTela(z.rosto, q.camera) };
      for (const c of caixas) {
        // A marca no rosto (cena V10: o traço e a linha guia) é desenhada sobre o rosto de propósito.
        if (c.papel === 'legenda' || c.papel === 'marca-rosto' || atras.has(c.instancia)) continue;
        const leg = c.papel === 'legenda-texto';
        for (const alvo of ['olhos', 'boca'] as const) {
          const zz = zonas[alvo];
          if (!zz) continue;
          const i = intersecao(c, zz);
          if (i.w >= L.sobreposicaoMinPx && i.h >= L.sobreposicaoMinPx) {
            rostoC.add(
              `rosto/${c.instancia}/${alvo}`,
              { regra: 'rosto', categoria: 'visual', estado: 'falha', camada: leg ? 'legenda' : 'plano', instancia: c.instancia, bloco: c.bloco, medidas: { zona: alvo } },
              { q: q.q, valor: i.w * i.h, medidas: { sobreposicaoPx: { w: arred(i.w, 1), h: arred(i.h, 1) }, caixa: caixaPx(c), zonaPx: caixaPx(zz), ...(leg && frase ? { frase } : {}) } },
            );
          }
        }
        // Bloco cobrindo boa parte do rosto (aviso). O callout é ancorado ao rosto: pode encostar.
        if (!leg && !callouts.has(c.instancia) && zonas.rosto) {
          const i = intersecao(c, zonas.rosto);
          const frac = (i.w * i.h) / Math.max(1, zonas.rosto.w * zonas.rosto.h);
          if (frac >= L.coberturaRostoAviso) {
            cobertoC.add(
              `rosto-coberto/${c.instancia}`,
              { regra: 'rosto-coberto', categoria: 'visual', estado: 'aviso', camada: 'plano', instancia: c.instancia, bloco: c.bloco },
              { q: q.q, valor: frac, medidas: { fracaoRosto: arred(frac, 2), caixa: caixaPx(c) } },
            );
          }
        }
      }
    }

    // Colisões: legenda × bloco e bloco × bloco.
    const legendas = caixas.filter((c) => c.papel === 'legenda');
    const blocos = caixas.filter((c) => !ehLegenda(c));
    for (const l of legendas) {
      for (const b of blocos) {
        const i = intersecao(l, b);
        if (i.w >= L.sobreposicaoMinPx && i.h >= L.sobreposicaoMinPx) {
          colLeg.add(
            `colisao-legenda/${b.instancia}`,
            { regra: 'colisao-legenda', categoria: 'visual', estado: 'falha', camada: 'plano', instancia: b.instancia, bloco: b.bloco, medidas: { legenda: l.instancia } },
            { q: q.q, valor: i.w * i.h, medidas: { sobreposicaoPx: { w: arred(i.w, 1), h: arred(i.h, 1) }, caixaBloco: caixaPx(b), caixaLegenda: caixaPx(l), ...(frase ? { frase } : {}) } },
          );
        }
      }
    }
    for (let a = 0; a < blocos.length; a++) {
      for (let b = a + 1; b < blocos.length; b++) {
        const A = blocos[a]!;
        const B = blocos[b]!;
        if (A.instancia === B.instancia) continue;
        // O recorte da pessoa e o texto atrás dela se sobrepõem por definição.
        const i = intersecao(A, B);
        if (i.w >= L.sobreposicaoMinPx && i.h >= L.sobreposicaoMinPx) {
          const [p, s] = [A.instancia, B.instancia].sort();
          colBlo.add(
            `colisao-blocos/${p}+${s}`,
            { regra: 'colisao-blocos', categoria: 'visual', estado: 'falha', camada: 'plano', instancia: p, bloco: blocoDe.get(p!) ?? null, medidas: { outra: s } },
            { q: q.q, valor: i.w * i.h, medidas: { sobreposicaoPx: { w: arred(i.w, 1), h: arred(i.h, 1) } } },
          );
        }
      }
    }

    // Mais de um bloco grande ao mesmo tempo.
    const env = new Map<string, Caixa>();
    for (const b of blocos) {
      const v = env.get(b.instancia);
      if (!v) env.set(b.instancia, { x: b.x, y: b.y, w: b.w, h: b.h });
      else {
        const x0 = Math.min(v.x, b.x);
        const y0 = Math.min(v.y, b.y);
        env.set(b.instancia, { x: x0, y: y0, w: Math.max(v.x + v.w, b.x + b.w) - x0, h: Math.max(v.y + v.h, b.y + b.h) - y0 });
      }
    }
    const grandes = [...env].filter(([, c]) => (c.w * c.h) / (W * H) >= L.blocoGrandeFracao).map(([id]) => id).sort();
    if (grandes.length >= 2) {
      disputa.add(
        `disputa/${grandes.join('+')}`,
        { regra: 'disputa-atencao', categoria: 'visual', estado: 'falha', camada: 'plano', instancia: grandes[0]!, bloco: blocoDe.get(grandes[0]!) ?? null, medidas: { instancias: grandes } },
        { q: q.q, valor: grandes.length, medidas: {} },
      );
    }
  }

  const itens: ItemQa[] = [];
  const quem = (b: Omit<ItemQa, 'id' | 'mensagem'>) => (b.camada === 'legenda' ? `A legenda${b.medidas?.frase ? ` (${b.medidas.frase})` : ''}` : `O bloco ${b.instancia}${b.bloco ? ` (${b.bloco})` : ''}`);
  const msgSafe = (b: Omit<ItemQa, 'id' | 'mensagem'>, p: Ocorrencia, i: number, f: number) => ({
    mensagem: `${quem({ ...b, medidas: { ...b.medidas, ...p.medidas } })} invade a safe zone (${b.medidas?.lado}) em ${arred(Number(p.medidas.excessoPx), 0)} px de ${fmt(i)} a ${fmt(f)}.`,
    dica: b.camada === 'legenda'
      ? 'Componha de novo (`seueditor compor`): o plano da legenda fica dentro da safe area. Se persistir, confira `tokens.safe_area` e `camera_e_legenda.legenda.linha_base_pct` do estilo.'
      : 'No decupagem.json, troque a `zona` do evento (ou encurte o texto do parâmetro) e componha de novo. Se só a entrada sai pelo lado (o texto cresce ou desliza de fora), é defeito do bloco: a entrada tem de começar dentro da safe.',
  });
  const sf = [...safeC.trechos(fps, passo, persistencia, msgSafe), ...safeLadoC.trechos(fps, passo, passo / fps, msgSafe)].sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0));
  const ro = rostoC.trechos(fps, passo, persistencia, (b, p, i, f) => ({
    mensagem: `${quem({ ...b, medidas: { ...b.medidas, ...p.medidas } })} cobre ${b.medidas?.zona === 'boca' ? 'a boca' : 'os olhos'} de ${fmt(i)} a ${fmt(f)}.`,
    dica: b.camada === 'legenda'
      ? 'Componha de novo: o plano da legenda desvia da boca e dos olhos. Se não houver posição livre (aviso `legenda-sem-posicao-livre` do compor), libere espaço: mova ou encurte o bloco do mesmo trecho no decupagem.json.'
      : 'No decupagem.json, mude a `zona` do evento para longe do rosto (ex.: `terco-superior`), mude o trecho ou troque o bloco, e componha de novo.',
  }));
  const co = cobertoC.trechos(fps, passo, persistencia, (b, p, i, f) => ({
    mensagem: `O bloco ${b.instancia} cobre ${Math.round(Number(p.medidas.fracaoRosto) * 100)}% da zona do rosto de ${fmt(i)} a ${fmt(f)}.`,
    dica: 'Confira na folha de risco; se tampar a pessoa, mude a `zona` do evento.',
  }));
  const cl = colLeg.trechos(fps, passo, persistencia, (b, _p, i, f) => ({
    mensagem: `A legenda colide com o bloco ${b.instancia} de ${fmt(i)} a ${fmt(f)}.`,
    dica: 'Componha de novo (a legenda desvia da zona dos blocos). Se o bloco sai da própria zona, reduza o texto ou mude a `zona` no decupagem.json.',
  }));
  const cb = colBlo.trechos(fps, passo, persistencia, (b, _p, i, f) => ({
    mensagem: `Os blocos ${b.instancia} e ${b.medidas?.outra} se sobrepõem de ${fmt(i)} a ${fmt(f)}.`,
    dica: 'No decupagem.json, separe os dois no tempo ou ponha cada um numa zona.',
  }));
  const di = disputa.trechos(fps, passo, L.disputaMinS, (b, _p, i, f) => ({
    mensagem: `Mais de um bloco grande disputa a atenção (${(b.medidas?.instancias as string[]).join(', ')}) de ${fmt(i)} a ${fmt(f)}.`,
    dica: 'No decupagem.json, deixe um bloco principal por vez: encurte um deles ou separe no tempo.',
  }));
  const grupos: [string, string, ItemQa[]][] = [
    ['safe-zone', 'Nada essencial invade a safe zone.', sf],
    ['rosto', 'Nenhum bloco nem legenda cobre olhos ou boca.', ro],
    ['rosto-coberto', 'Nenhum bloco cobre boa parte do rosto.', co],
    ['colisao-legenda', 'A legenda não colide com os blocos.', cl],
    ['colisao-blocos', 'Os blocos não se sobrepõem.', cb],
    ['disputa-atencao', 'Um bloco grande por vez.', di],
  ];
  for (const [regra, ok, lista] of grupos) itens.push(...(lista.length ? lista : [itemOk(regra, 'visual', ok)]));
  const ganchoS = (ganchoQuadros * passo) / fps;
  itens.push(
    ganchoQuadros > 0
      ? itemOk('gancho-medido', 'ritmo', `Há elemento visual nos primeiros ${L.ganchoS} s (${arred(ganchoS, 2)} s com bloco, extra ou câmera).`)
      : {
          id: 'gancho-medido', regra: 'gancho-medido', categoria: 'ritmo', estado: 'falha', t: 0, inicio: 0, fim: L.ganchoS, camada: 'plano',
          mensagem: `Nenhum bloco, extra ou movimento de câmera aparece nos primeiros ${L.ganchoS} s.`,
          dica: 'Ponha um evento de gancho (ex.: `gancho-cinetico`, punch-in seco) começando antes de 3 s no decupagem.json.',
        },
  );
  if (m.erros.length) {
    itens.push({ id: 'erros-pagina', regra: 'erros-pagina', categoria: 'visual', estado: 'aviso', camada: 'composicao', mensagem: `A página da composição teve erros de script: ${m.erros.slice(0, 3).join(' | ')}`, dica: 'Rode `seueditor compor` de novo e confira o lint.' });
  }
  for (const a of m.avisosBlocos) {
    itens.push({
      id: `fallback/${a.instancia}`, regra: 'fallback-rastreamento', categoria: 'visual', estado: 'aviso', camada: 'rastreamento', instancia: a.instancia, bloco: a.bloco,
      ...trechoDaInstancia(m, a.instancia),
      mensagem: `${a.instancia} (${a.bloco}) caiu na versão segura (${a.fallback}): ${a.mensagem}`,
      dica: 'Escolha outro trecho (com o rosto estável) ou outro bloco no decupagem.json, ou aceite o fallback.',
    });
  }
  return itens;
}

function trechoDaInstancia(m: MedicaoVisual, id: string): { inicio?: number; fim?: number; t?: number } {
  const i = m.instancias.find((x) => x.id === id);
  return i ? { inicio: arred(i.inicio), fim: arred(i.fim), t: arred(i.inicio) } : {};
}

const caixaPx = (c: Caixa) => ({ x: arred(c.x, 1), y: arred(c.y, 1), w: arred(c.w, 1), h: arred(c.h, 1) });

// ------------------------------------------------------------ contraste

/** Luminância relativa (WCAG) de uma cor `#RRGGBB`. */
export function luminanciaHex(hex: string): number {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return 1;
  const n = parseInt(m[1]!, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map(linear);
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

/** Valor sRGB 0–255 → linear 0–1. Para luma (cinza) é a aproximação usada no fundo. */
export function linear(v: number): number {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function razaoContraste(l1: number, l2: number): number {
  const [a, b] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (a + 0.05) / (b + 0.05);
}

/** Percentil `p` (0–1) da luminância relativa dos pixels de `cinza` (w×h) dentro de `caixa` (px do quadro 1080×1920). */
export function luminanciaFundo(cinza: Uint8Array, w: number, h: number, caixa: Caixa, p = 0.9): number | null {
  const v = percentilCinza(cinza, w, h, caixa, p);
  return v === null ? null : linear(v);
}

/** Percentil `p` (0–1) do cinza (0–255) dos pixels de `cinza` (w×h) dentro de `caixa` (px do quadro 1080×1920). */
export function percentilCinza(cinza: Uint8Array, w: number, h: number, caixa: Caixa, p = 0.9): number | null {
  const sx = w / 1080;
  const sy = h / 1920;
  const x0 = Math.max(0, Math.floor(caixa.x * sx));
  const x1 = Math.min(w, Math.ceil((caixa.x + caixa.w) * sx));
  const y0 = Math.max(0, Math.floor(caixa.y * sy));
  const y1 = Math.min(h, Math.ceil((caixa.y + caixa.h) * sy));
  const hist = new Array<number>(256).fill(0);
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    hist[cinza[y * w + x]!]!++;
    n++;
  }
  if (!n) return null;
  const alvo = p * n;
  let acc = 0;
  for (let v = 0; v < 256; v++) {
    acc += hist[v]!;
    if (acc >= alvo) return v;
  }
  return 255;
}

// ------------------------------------------------------------ área livre vazia (V11)

/**
 * Limiares de `layout-area-vazia` (decisão provisória): um pixel é "conteúdo" quando se afasta mais
 * de `difCinza` da mediana da área (o fundo do estilo); a área tem conteúdo visível com pelo menos
 * `fracaoMin` dos pixels assim (`fracaoMinTela` na tela inteira sem a pessoa, onde uma cena de
 * traços finos ocupa pouco da tela). Vazia por mais que `folgaS` é falha. V13: 0,2 s (era a folga do
 * layout, 0,3 s): o dono reprova a metade vazia que aparece num quadro de 1 s da folha, e com a folga de
 * 0,3 s e sem medir as transições um vão de até ~0,6 s passava.
 */
export const LIMIARES_AREA_VAZIA = { difCinza: 24, fracaoMin: 0.015, fracaoMinTela: 0.005, folgaS: 0.2 } as const;

/** Fração dos pixels de `caixa` (px do quadro 1080×1920) que se afastam do fundo (a mediana da caixa). */
export function fracaoConteudo(cinza: Uint8Array, w: number, h: number, caixa: Caixa, dif: number = LIMIARES_AREA_VAZIA.difCinza): number | null {
  const med = percentilCinza(cinza, w, h, caixa, 0.5);
  if (med === null) return null;
  const sx = w / 1080;
  const sy = h / 1920;
  const x0 = Math.max(0, Math.floor(caixa.x * sx));
  const x1 = Math.min(w, Math.ceil((caixa.x + caixa.w) * sx));
  const y0 = Math.max(0, Math.floor(caixa.y * sy));
  const y1 = Math.min(h, Math.ceil((caixa.y + caixa.h) * sy));
  let n = 0;
  let fora = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    n++;
    if (Math.abs(cinza[y * w + x]! - med) > dif) fora++;
  }
  return n ? fora / n : null;
}

/**
 * Uma amostra (um quadro) de uma área que precisa ter conteúdo: a área livre de um layout dividido
 * (`area-livre`) ou a tela de um print, colagem ou cena que tira a pessoa (`tela-sem-pessoa`).
 * `fracao`: a de `fracaoConteudo`; `caixa`: um elemento medido que conta como conteúdo mesmo sem
 * pixel (vídeo da colagem, que sai preto na foto).
 */
export type AmostraAreaVazia = { q: number; trecho: string; tipo: 'area-livre' | 'tela-sem-pessoa'; layout?: string; fracao: number; caixa: boolean };

/**
 * `layout-area-vazia` (V11): a área livre de um layout dividido, ou a tela sem a pessoa, sem
 * conteúdo visível por mais que a folga. Medida nos quadros (fotos da composição sem a legenda),
 * em amostras a cada `passoQ` quadros. Uma falha por trecho vazio; sem nenhum, um item ok.
 */
export function analisarAreaVazia(amostras: readonly AmostraAreaVazia[], fps: number, passoQ: number, lim: { fracaoMin: number; fracaoMinTela: number; folgaS: number } = LIMIARES_AREA_VAZIA): ItemQa[] {
  const porTrecho = new Map<string, AmostraAreaVazia[]>();
  for (const a of amostras) {
    const l = porTrecho.get(a.trecho) ?? [];
    l.push(a);
    porTrecho.set(a.trecho, l);
  }
  const itens: ItemQa[] = [];
  const vazia = (a: AmostraAreaVazia) => !a.caixa && a.fracao < (a.tipo === 'tela-sem-pessoa' ? lim.fracaoMinTela : lim.fracaoMin);
  for (const [trecho, lista] of porTrecho) {
    lista.sort((a, b) => a.q - b.q);
    let ini: AmostraAreaVazia | null = null;
    let ult: AmostraAreaVazia | null = null;
    const fechar = () => {
      if (!ini || !ult) return;
      const durS = (ult.q - ini.q + passoQ) / fps;
      if (durS > lim.folgaS + 1e-6) {
        const t0 = ini.q / fps;
        const onde = ini.tipo === 'area-livre' ? `a área livre do layout ${ini.layout ?? ''}`.trim() : 'a tela sem a pessoa';
        itens.push({
          id: `layout-area-vazia@${trecho}@${arred(t0, 2)}`,
          regra: 'layout-area-vazia',
          categoria: 'visual',
          estado: 'falha',
          camada: 'plano',
          instancia: trecho,
          inicio: arred(t0, 3),
          fim: arred(t0 + durS, 3),
          t: arred(t0, 3),
          mensagem: `${onde} fica sem conteúdo de ${arred(t0, 1).toString().replace('.', ',')} a ${arred(t0 + durS, 1).toString().replace('.', ',')} s (${arred(durS, 1).toString().replace('.', ',')} s; folga ${lim.folgaS.toString().replace('.', ',')} s): só o fundo do estilo na tela.`,
          dica:
            ini.tipo === 'area-livre'
              ? 'No decupagem.json, faça o trecho de layout começar e acabar junto com o bloco da área livre (ou volte para tela-cheia no buraco), e componha de novo.'
              : 'A tela cheia sem a pessoa precisa entrar já com o print, a colagem ou a cena visível: encurte o trecho ou mude a entrada.',
          medidas: { tipo: ini.tipo, layout: ini.layout ?? null, duracaoS: arred(durS, 3), fracaoMax: arred(Math.max(...lista.filter((a) => a.q >= ini!.q && a.q <= ult!.q).map((a) => a.fracao)), 4) },
        });
      }
      ini = null;
      ult = null;
    };
    for (const a of lista) {
      if (vazia(a) && (!ult || a.q - ult.q <= passoQ)) {
        ini ??= a;
        ult = a;
      } else {
        fechar();
        if (vazia(a)) {
          ini = a;
          ult = a;
        }
      }
    }
    fechar();
  }
  if (!itens.length) {
    itens.push({
      id: 'layout-area-vazia',
      regra: 'layout-area-vazia',
      categoria: 'visual',
      estado: 'ok',
      camada: 'plano',
      mensagem: porTrecho.size
        ? `A área livre dos layouts e as telas sem a pessoa têm conteúdo visível (${porTrecho.size} trecho(s), ${amostras.length} quadros medidos).`
        : 'Nenhum layout dividido nem tela sem a pessoa para medir.',
      medidas: { trechos: porTrecho.size, amostras: amostras.length },
    });
  }
  return itens;
}

// ------------------------------------------------------------ equilíbrio horizontal (V11)

/**
 * V11 (decisão provisória, rodada 4): o centro do conteúdo de um bloco pode se afastar até 2% da
 * largura do quadro (~22 px) do centro do quadro (540 px). As zonas dos blocos centrados são
 * simétricas em volta desse centro (`faixaHorizontal`), então o centro da zona é o do quadro.
 */
export const LIMIAR_DESEQUILIBRIO = 0.02;
/** Centro horizontal do quadro 9:16 (px). */
export const CENTRO_QUADRO_X = 540;

/** Um bloco medido: a caixa do conteúdo visível (`ConteudoMedido`) e a zona onde ele fica (px). */
export type AmostraEquilibrio = { instancia: string; bloco: string | null; t: number; conteudo: Caixa; /** Centro de massa horizontal do conteúdo (px). */ centroMassaX?: number; zona: Caixa };

/**
 * `desequilibrio-horizontal` (V11): o conjunto de cada bloco ou cena fica no centro do quadro.
 * Falha quando o centro da caixa do conteúdo, ou o centro de massa dele (cada elemento visível
 * pesando pela área), se afasta do centro do quadro (540 px) mais que `limiar` × 1080 px. O centro
 * de massa pega a lista de linhas curtas alinhadas à esquerda numa caixa larga; texto alinhado à
 * esquerda dentro de um card não conta, porque o card (com fundo) domina a massa.
 * Os blocos laterais por natureza (`lateral` no catálogo, ou com `lado`/`alinhamento` escolhido
 * no plano) ficam de fora antes de chegar aqui.
 */
export function analisarEquilibrio(amostras: readonly AmostraEquilibrio[], limiar: number = LIMIAR_DESEQUILIBRIO): ItemQa[] {
  const itens: ItemQa[] = [];
  const W = 1080;
  const c0 = CENTRO_QUADRO_X;
  const tol = limiar * W;
  let pior = 0;
  for (const a of amostras) {
    const dCaixa = a.conteudo.x + a.conteudo.w / 2 - c0;
    const dMassa = a.centroMassaX !== undefined ? a.centroMassaX - c0 : 0;
    const desvio = Math.abs(dMassa) > Math.abs(dCaixa) ? dMassa : dCaixa;
    pior = Math.max(pior, Math.abs(desvio));
    if (Math.abs(desvio) <= tol + 1e-9) continue;
    const lado = desvio < 0 ? 'esquerda' : 'direita';
    itens.push({
      id: `desequilibrio-horizontal@${a.instancia}`,
      regra: 'desequilibrio-horizontal',
      categoria: 'visual',
      estado: 'falha',
      camada: 'plano',
      instancia: a.instancia,
      bloco: a.bloco,
      t: arred(a.t, 3),
      mensagem: `${a.instancia}${a.bloco ? ` (${a.bloco})` : ''} fica puxado para a ${lado}: o centro do conteúdo (caixa ou massa) está a ${Math.round(Math.abs(desvio))} px do centro do quadro (até ${Math.round(tol)} px), com ${Math.round(W - (a.conteudo.x + a.conteudo.w))} px livres à direita e ${Math.round(a.conteudo.x)} px à esquerda.`,
      dica: 'Centre o conjunto no quadro (o card ou a coluna no meio, o conteúdo usando a largura da zona). Num bloco do pacote ou numa cena criada de um padrão, isso é defeito do bloco; numa cena própria, ajuste o CSS da cena.',
      medidas: { desvioPx: arred(desvio, 1), desvioCaixaPx: arred(dCaixa, 1), desvioMassaPx: arred(dMassa, 1), toleranciaPx: arred(tol, 1), conteudo: a.conteudo, zona: a.zona },
    });
  }
  if (!itens.length) {
    itens.push({
      id: 'desequilibrio-horizontal',
      regra: 'desequilibrio-horizontal',
      categoria: 'visual',
      estado: 'ok',
      camada: 'plano',
      mensagem: amostras.length ? `${amostras.length} bloco(s) no centro do quadro (maior desvio ${Math.round(pior)} px; até ${Math.round(tol)} px).` : 'Nenhum bloco de zona fixa para medir o equilíbrio.',
      medidas: { blocos: amostras.length, maiorDesvioPx: arred(pior, 1), toleranciaPx: arred(tol, 1) },
    });
  }
  return itens;
}

/** Cinza sRGB (0–255) de uma cor `#RRGGBB` (pela luminância relativa). */
export function cinzaDeHex(hex: string): number {
  const l = luminanciaHex(hex);
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  return Math.round(Math.min(1, Math.max(0, s)) * 255);
}

/** Cor do CSS (`#RRGGBB` ou `rgb(r, g, b)`) em `#RRGGBB`; null se não entender. */
export function corHex(css: string | null | undefined): string | null {
  if (!css) return null;
  const t = css.trim();
  if (/^#[0-9a-f]{6}$/i.test(t)) return t;
  if (/^#[0-9a-f]{3}$/i.test(t)) return '#' + [...t.slice(1)].map((c) => c + c).join('');
  const m = /^rgba?\(\s*(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)[\s,]+(\d+(?:\.\d+)?)/i.exec(t);
  if (!m) return null;
  return '#' + [m[1], m[2], m[3]].map((x) => Math.round(Number(x)).toString(16).padStart(2, '0')).join('');
}

/**
 * Luminância relativa do fundo visto através de um véu escuro de opacidade `alfa` e cor
 * `cinzaVeu` (0–255), a partir do percentil do cinza do vídeo (`v`). A mistura é em sRGB, como
 * no navegador; o percentil se mantém (a mistura é monótona).
 */
export function luminanciaComVeu(v: number, alfa: number, cinzaVeu: number): number {
  const a = Math.min(1, Math.max(0, alfa));
  return linear(v * (1 - a) + cinzaVeu * a);
}

export type AmostraContraste = { frase: string; inicio: number; fim: number; t: number; luminanciaFundo: number; caixa?: Caixa };

/** Cinza sRGB (0–255) de uma luminância relativa (o inverso de `linear`). */
export function cinzaDeLuminancia(l: number): number {
  const s = l <= 0.0031308 ? l * 12.92 : 1.055 * l ** (1 / 2.4) - 0.055;
  return Math.min(255, Math.max(0, s * 255));
}

/**
 * Contraste da legenda por frase, contra o pior instante amostrado (maior luminância do fundo).
 * Com `caixa` (legenda `caixa-progressiva`, V02), o fundo do texto é a caixa: a cor dela
 * misturada com o vídeo na opacidade dela (o vídeo só pesa se a caixa for translúcida), contra
 * `contrasteMinComCaixa`.
 */
export function analisarContraste(
  amostras: readonly AmostraContraste[],
  cores: { texto: string; ativa: string; contornoPx: number; caixa?: { cor: string; opacidade: number } | null },
): ItemQa[] {
  const L = LIMIARES_QA;
  const caixa = cores.caixa ?? null;
  const comApoio = cores.contornoPx >= L.contornoMinPx;
  const minimo = caixa ? L.contrasteMinComCaixa : comApoio ? L.contrasteMinComContorno : L.contrasteMinSemApoio;
  const lt = luminanciaHex(cores.texto);
  const la = luminanciaHex(cores.ativa);
  const cinzaCaixa = caixa ? cinzaDeHex(caixa.cor) : 0;
  const atras = (l: number) => (caixa ? luminanciaComVeu(cinzaDeLuminancia(l), caixa.opacidade, cinzaCaixa) : l);
  const porFrase = new Map<string, AmostraContraste>();
  for (const a of amostras) {
    const v = porFrase.get(a.frase);
    if (!v || a.luminanciaFundo > v.luminanciaFundo) porFrase.set(a.frase, a);
  }
  const itens: ItemQa[] = [];
  let pior = Infinity;
  for (const a of porFrase.values()) {
    const lf = atras(a.luminanciaFundo);
    const c = razaoContraste(lt, lf);
    pior = Math.min(pior, c);
    if (c < minimo) {
      itens.push({
        id: `contraste-legenda/${a.frase}`, regra: 'contraste-legenda', categoria: 'visual', estado: 'falha', camada: 'legenda', instancia: a.frase,
        t: arred(a.t), inicio: arred(a.inicio), fim: arred(a.fim),
        mensagem: caixa
          ? `A legenda ${a.frase} tem contraste ${c.toFixed(2)}:1 com a caixa (mínimo ${minimo}:1) perto de ${fmt(a.t)}.`
          : `A legenda ${a.frase} tem contraste ${c.toFixed(2)}:1 com o fundo (mínimo ${minimo}:1) perto de ${fmt(a.t)}.`,
        dica: caixa
          ? 'A caixa da legenda não separa o texto do vídeo: no estilo, escureça `progressiva.fundo` ou suba `progressiva.opacidade_fundo` (ou mude a cor do texto, `cor_inativa`).'
          : comApoio
            ? 'O fundo é claro demais sob a legenda e um bloco ocupa o lugar legível: mude a `zona` do bloco desse trecho (rosto alto + roupa clara: blocos no terço inferior) e componha de novo; em último caso, fixe a altura só deste vídeo com `legenda.linha_base_pct` no decupagem.json.'
            : 'Ligue o contorno da legenda no estilo (`contorno.largura_px` ≥ 3) ou mude a cor do texto.',
        medidas: {
          ...(a.caixa ? { caixa: caixaPx(a.caixa) } : {}), contraste: arred(c, 2), contrasteAtiva: arred(razaoContraste(la, lf), 2), luminanciaFundoP90: arred(a.luminanciaFundo, 3), minimo, comContorno: comApoio,
          ...(caixa ? { comCaixa: true, luminanciaAtras: arred(lf, 3) } : {}),
        },
      });
    }
  }
  if (!itens.length) {
    itens.push(itemOk('contraste-legenda', 'visual', porFrase.size ? `Contraste da legenda ok (pior ${pior.toFixed(2)}:1${caixa ? ' contra a caixa' : ''}; mínimo ${minimo}:1).` : 'Sem legenda para medir.', {
      frases: porFrase.size, piorContraste: Number.isFinite(pior) ? arred(pior, 2) : null, minimo, comContorno: comApoio, ...(caixa ? { comCaixa: true } : {}),
    }));
  }
  return itens;
}

/** Amostra do contraste de um texto de bloco sem fundo próprio: a luminância do fundo já com o véu. */
export type AmostraContrasteBloco = {
  instancia: string;
  bloco: string | null;
  papel: string;
  inicio: number;
  fim: number;
  t: number;
  luminanciaFundo: number;
  luminanciaTexto: number;
  caixa: Caixa;
  veu: number;
};

/**
 * Contraste dos blocos de texto sem fundo próprio (CONTRATO 2.7, `data-qa-fundo`) com o vídeo,
 * pela mesma métrica da legenda: o pior instante por instância (menor contraste), contra
 * `LIMIARES_QA.contrasteMinBlocoTexto`. Blocos com fundo próprio não entram.
 */
export function analisarContrasteBlocos(amostras: readonly AmostraContrasteBloco[]): ItemQa[] {
  const minimo = LIMIARES_QA.contrasteMinBlocoTexto;
  const pior = new Map<string, { a: AmostraContrasteBloco; c: number }>();
  for (const a of amostras) {
    const c = razaoContraste(a.luminanciaTexto, a.luminanciaFundo);
    const v = pior.get(a.instancia);
    if (!v || c < v.c) pior.set(a.instancia, { a, c });
  }
  const itens: ItemQa[] = [];
  let menor = Infinity;
  for (const { a, c } of pior.values()) {
    menor = Math.min(menor, c);
    if (c >= minimo) continue;
    itens.push({
      id: `contraste-blocos/${a.instancia}`, regra: 'contraste-blocos', categoria: 'visual', estado: 'falha', camada: 'plano', instancia: a.instancia, bloco: a.bloco,
      t: arred(a.t), inicio: arred(a.inicio), fim: arred(a.fim),
      mensagem: `O texto do bloco ${a.instancia}${a.bloco ? ` (${a.bloco})` : ''} tem contraste ${c.toFixed(2)}:1 com o fundo (mínimo ${minimo}:1) perto de ${fmt(a.t)}.`,
      dica: a.veu > 0
        ? 'Mesmo com o reforço o fundo é claro demais: mude a `zona` do evento para uma área mais escura do quadro (sem pisar na legenda) e componha de novo.'
        : 'No decupagem.json, tire `"fundo": "nenhum"` do evento (o padrão `auto` liga a tarja sozinho) ou ponha `"fundo": "tarja"`, ou mude a `zona` para uma área mais escura; componha de novo.',
      medidas: { caixa: caixaPx(a.caixa), papel: a.papel, contraste: arred(c, 2), luminanciaFundoP90: arred(a.luminanciaFundo, 3), veu: arred(a.veu, 2), minimo },
    });
  }
  if (!itens.length) {
    itens.push(itemOk('contraste-blocos', 'visual', pior.size ? `Contraste dos textos de bloco ok (pior ${menor.toFixed(2)}:1; mínimo ${minimo}:1).` : 'Sem bloco de texto sem fundo próprio para medir.', {
      instancias: pior.size, piorContraste: Number.isFinite(menor) ? arred(menor, 2) : null, minimo,
      porInstancia: Object.fromEntries([...pior].map(([id, v]) => [id, { contraste: arred(v.c, 2), papel: v.a.papel, veu: arred(v.a.veu, 2) }])),
    }));
  }
  return itens;
}

// ------------------------------------------------------------ texto na borda do card

/**
 * Texto na borda (CONTRATO 2.7, `data-qa-card`): em cada quadro medido, a folga entre o texto e
 * cada lado do card tem de ser pelo menos `textoNaBordaFracaoPadding` × o padding daquele lado.
 * Uma falha por instância (o pior quadro: o maior déficit), com o trecho em que acontece.
 */
export function analisarTextoNaBorda(quadros: readonly QuadroMedido[], fps: number): ItemQa[] {
  const fr = LIMIARES_QA.textoNaBordaFracaoPadding;
  const tol = LIMIARES_QA.textoNaBordaTolPx;
  type Pior = { q: number; deficit: number; lado: string; folga: number; minimo: number; c: CardMedido; qs: number[] };
  const piores = new Map<string, Pior>();
  let medidos = 0;
  const instancias = new Set<string>();
  let legendaEmCaixa = false;
  for (const qm of quadros) {
    for (const c of qm.cards ?? []) {
      medidos++;
      if (c.bloco === 'legenda-palavra-ativa') legendaEmCaixa = true;
      const chave = `${c.instancia ?? '?'}|${c.papel}`;
      instancias.add(chave);
      const folgas = {
        esquerda: c.texto.x - c.card.x,
        direita: c.card.x + c.card.w - (c.texto.x + c.texto.w),
        topo: c.texto.y - c.card.y,
        base: c.card.y + c.card.h - (c.texto.y + c.texto.h),
      };
      const pads = { esquerda: c.padding.esq, direita: c.padding.dir, topo: c.padding.topo, base: c.padding.base };
      for (const lado of Object.keys(folgas) as (keyof typeof folgas)[]) {
        const minimo = fr * pads[lado];
        const deficit = minimo - folgas[lado];
        if (deficit <= tol) continue;
        const v = piores.get(chave);
        if (!v) piores.set(chave, { q: qm.q, deficit, lado, folga: folgas[lado], minimo, c, qs: [qm.q] });
        else {
          if (!v.qs.includes(qm.q)) v.qs.push(qm.q);
          if (deficit > v.deficit) Object.assign(v, { q: qm.q, deficit, lado, folga: folgas[lado], minimo, c });
        }
      }
    }
  }
  const itens: ItemQa[] = [];
  for (const [chave, p] of piores) {
    const ini = Math.min(...p.qs) / fps;
    const fim = (Math.max(...p.qs) + 1) / fps;
    // A caixa da legenda (`caixa-progressiva`, V02) também é medida: a frase encosta na borda dela.
    const leg = p.c.bloco === 'legenda-palavra-ativa';
    const lado = `${p.lado === 'topo' || p.lado === 'base' ? 'de' : 'da'} ${p.lado}`;
    itens.push({
      id: `texto-na-borda/${chave.replace('|', '/')}`, regra: 'texto-na-borda', categoria: 'visual', estado: 'falha', camada: leg ? 'legenda' : 'plano',
      instancia: p.c.instancia ?? undefined, bloco: p.c.bloco, t: arred(p.q / fps), inicio: arred(ini), fim: arred(fim),
      mensagem: leg
        ? `O texto da legenda (${p.c.instancia ?? '?'}) encosta na borda ${lado} da caixa: folga de ${p.folga.toFixed(1)} px (mínimo ${p.minimo.toFixed(1)} px, ${Math.round(fr * 100)}% do padding) perto de ${fmt(p.q / fps)}, em ${p.qs.length} quadro(s).`
        : `O texto do bloco ${p.c.instancia ?? '?'}${p.c.bloco ? ` (${p.c.bloco})` : ''} encosta na borda ${lado} do card: folga de ${p.folga.toFixed(1)} px (mínimo ${p.minimo.toFixed(1)} px, ${Math.round(fr * 100)}% do padding) perto de ${fmt(p.q / fps)}, em ${p.qs.length} quadro(s).`,
      dica: leg
        ? 'Componha de novo. Se persistir, é um defeito do bloco da legenda (o texto da frase não cabe na caixa): confira `progressiva.padding_x_px` e `padding_y_px` do estilo.'
        : 'Encurte o texto do evento (ou troque a zona por uma mais larga) e componha de novo. Se o texto já é curto, o bloco não está cabendo sozinho: é um defeito do bloco (numa cópia de nível 2, corrija o ajuste de tamanho).',
      medidas: { caixa: caixaPx(p.c.texto), caixaBloco: caixaPx(p.c.card), lado: p.lado, folga: arred(p.folga, 1), minimo: arred(p.minimo, 1), quadros: p.qs.length },
    });
  }
  if (!itens.length) itens.push(itemOk('texto-na-borda', 'visual', instancias.size ? `Textos dentro dos cards${legendaEmCaixa ? ' e da caixa da legenda' : ''} com folga (${instancias.size} card(s), ${medidos} medições).` : 'Sem bloco com fundo próprio para medir.', { cards: instancias.size, medicoes: medidos, fracaoPadding: fr, ...(legendaEmCaixa ? { legendaEmCaixa: true } : {}) }));
  return itens.sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0));
}

// ------------------------------------------------------------ etapas dos blocos

/**
 * Etapa invisível (CONTRATO 2.7, `data-qa-etapa`): cada alvo de uma etapa tem de estar no quadro
 * `ATRASO_ETAPA_QA_S` depois do tempo dela: opacidade efetiva > 0,05, área > 0, dentro do quadro
 * 1080×1920 e dentro do card que o contém (tolerância de 2 px). Uma falha por alvo.
 */
export function analisarEtapas(etapas: readonly EtapaMedida[] | undefined, fps: number): ItemQa[] {
  const tol = 2;
  const itens: ItemQa[] = [];
  const lista = etapas ?? [];
  const px = (v: number) => `${v.toFixed(0)} px`;
  lista.forEach((e, i) => {
    const c = e.caixa;
    let motivo: string | null = null;
    if (!(e.opacidade > 0.05)) motivo = `opacidade ${e.opacidade.toFixed(2).replace('.', ',')}`;
    else if (!(c.w > 0 && c.h > 0)) motivo = 'área zero';
    else if (c.x < -tol || c.y < -tol || c.x + c.w > 1080 + tol || c.y + c.h > 1920 + tol)
      motivo = `fora do quadro: caixa em x ${px(c.x)}, y ${px(c.y)}, ${px(c.w)} × ${px(c.h)}`;
    else if (e.card && (c.x < e.card.x - tol || c.y < e.card.y - tol || c.x + c.w > e.card.x + e.card.w + tol || c.y + c.h > e.card.y + e.card.h + tol))
      motivo = `fora do card: caixa em x ${px(c.x)}, y ${px(c.y)}; card em x ${px(e.card.x)}, y ${px(e.card.y)}, ${px(e.card.w)} × ${px(e.card.h)}`;
    if (!motivo) return;
    const ts = e.t.toFixed(2).replace(/\.?0+$/, '').replace('.', ',');
    itens.push({
      id: `etapa-invisivel/${e.instancia}/${e.acao || 'etapa'}/${i}`, regra: 'etapa-invisivel', categoria: 'visual', estado: 'falha', camada: 'plano',
      instancia: e.instancia, bloco: e.bloco, t: arred(e.q / fps), inicio: arred(e.q / fps), fim: arred((e.q + 1) / fps),
      mensagem: `${e.instancia} (${e.bloco ?? '?'}): a etapa "${e.acao}" de ${ts} s não aparece no quadro (${motivo}).`,
      dica: 'É defeito do bloco (o alvo da etapa some, sai do quadro ou do card): confira se ele mede o tamanho ao montar (o clipe ainda está escondido) ou se a animação da etapa chega a mostrá-lo. Numa cópia de nível 2, corrija; num bloco do catálogo, avise. Componha de novo e rode o QA.',
      medidas: { acao: e.acao, tEtapa: e.t, quadro: e.q, opacidade: e.opacidade, caixa: caixaPx(c), ...(e.card ? { card: caixaPx(e.card) } : {}) },
    });
  });
  if (!itens.length) itens.push(itemOk('etapa-invisivel', 'visual', lista.length ? `Todas as etapas dos blocos aparecem no quadro (${lista.length} alvo(s)).` : 'Sem bloco com etapas marcadas.', { alvos: lista.length }));
  return itens;
}

// ------------------------------------------------------------ ritmo

export type EventoRitmo = { id: string; inicio: number; fim: number; pesado: boolean; tipo: string };

export type EntradaRitmo = {
  duracaoS: number;
  juncoes: readonly number[];
  eventos: readonly EventoRitmo[];
  /** `movimento.ritmo` do estilo. */
  maxMotionSeguidoS?: number | null;
  intervaloCorteMaxS?: number | null;
};

/** Gancho nos 3 primeiros segundos (pelo plano), motion pesado seguido e trecho estático. */
export function analisarRitmo(e: EntradaRitmo): ItemQa[] {
  const L = LIMIARES_QA;
  const itens: ItemQa[] = [];
  // Gancho (plano).
  const gancho = e.eventos.filter((x) => x.inicio < L.ganchoS).sort((a, b) => a.inicio - b.inicio)[0];
  itens.push(
    gancho
      ? itemOk('gancho', 'ritmo', `Gancho: ${gancho.id} começa em ${fmt(gancho.inicio)}.`, { evento: gancho.id })
      : {
          id: 'gancho', regra: 'gancho', categoria: 'ritmo', estado: 'falha', t: 0, inicio: 0, fim: L.ganchoS, camada: 'plano',
          mensagem: `O plano não tem nenhum evento visual nos primeiros ${L.ganchoS} s.`,
          dica: 'Abra o vídeo com um `gancho-cinetico`, um punch-in seco ou um texto atrás da pessoa começando antes de 3 s.',
        },
  );
  // Motion pesado seguido.
  const max = e.maxMotionSeguidoS ?? L.maxMotionPadraoS;
  const pesados = e.eventos.filter((x) => x.pesado).sort((a, b) => a.inicio - b.inicio);
  const blocos: { inicio: number; fim: number; ids: string[] }[] = [];
  for (const x of pesados) {
    const u = blocos.at(-1);
    if (u && x.inicio - u.fim < L.respiroMinS) {
      u.fim = Math.max(u.fim, x.fim);
      u.ids.push(x.id);
    } else blocos.push({ inicio: x.inicio, fim: x.fim, ids: [x.id] });
  }
  let maiorPesado = 0;
  const motion: ItemQa[] = [];
  for (const b of blocos) {
    const d = b.fim - b.inicio;
    maiorPesado = Math.max(maiorPesado, d);
    if (d > max + 1e-6) {
      const falha = d > max + L.motionPesadoTolS;
      motion.push({
        id: `motion-pesado@${arred(b.inicio)}`, regra: 'motion-pesado', categoria: 'ritmo', estado: falha ? 'falha' : 'aviso', camada: 'plano',
        t: arred(b.inicio), inicio: arred(b.inicio), fim: arred(b.fim), instancia: b.ids[0],
        mensagem: `${arred(d, 1)} s seguidos de motion pesado (${b.ids.join(', ')}), sem respiro de ${L.respiroMinS} s (máximo ${max} s).`,
        dica: 'No decupagem.json, encurte ou tire um dos blocos do meio, ou abra um respiro de pelo menos 1 s (só a pessoa e a legenda).',
        medidas: { duracaoS: arred(d, 2), maxS: max, eventos: b.ids },
      });
    }
  }
  itens.push(...(motion.length ? motion : [itemOk('motion-pesado', 'ritmo', `Motion pesado: o maior trecho seguido tem ${arred(maiorPesado, 1)} s (máximo ${max} s).`, { maiorS: arred(maiorPesado, 2), maxS: max })]));
  // Estático: sem corte, bloco, extra ou câmera.
  const ref = e.intervaloCorteMaxS ?? L.intervaloCortePadraoS;
  const limFalha = ref * L.estaticoFalhaFator;
  const limAviso = ref * L.estaticoAvisoFator;
  const cobertos = e.eventos.map((x) => [x.inicio, x.fim] as [number, number]).sort((a, b) => a[0] - b[0]);
  const marcas = [0, ...e.juncoes, e.duracaoS].sort((a, b) => a - b);
  // Trechos livres = [0, dur] menos os eventos; dentro deles, as junções dividem.
  const livres: [number, number][] = [];
  let cursor = 0;
  for (const [a, b] of cobertos) {
    if (a > cursor) livres.push([cursor, a]);
    cursor = Math.max(cursor, b);
  }
  if (cursor < e.duracaoS) livres.push([cursor, e.duracaoS]);
  const estaticos: ItemQa[] = [];
  let maiorEst = 0;
  for (const [a, b] of livres) {
    const cortes = marcas.filter((t) => t > a && t < b);
    const pontos = [a, ...cortes, b];
    for (let i = 1; i < pontos.length; i++) {
      const s = pontos[i - 1]!;
      const f = pontos[i]!;
      const d = f - s;
      maiorEst = Math.max(maiorEst, d);
      if (d > limAviso + 1e-6) {
        const falha = d > limFalha + 1e-6;
        estaticos.push({
          id: `estatico@${arred(s)}`, regra: 'estatico', categoria: 'ritmo', estado: falha ? 'falha' : 'aviso', camada: 'plano',
          t: arred((s + f) / 2), inicio: arred(s), fim: arred(f),
          mensagem: `${arred(d, 1)} s sem nenhuma variação visual (corte, bloco, extra ou câmera) de ${fmt(s)} a ${fmt(f)} (limite ${limFalha} s).`,
          dica: 'Ponha um punch-in suave, uma ênfase ou um extra no meio do trecho (decupagem.json) e componha de novo.',
          medidas: { duracaoS: arred(d, 2), limiteAvisoS: limAviso, limiteFalhaS: limFalha },
        });
      }
    }
  }
  itens.push(...(estaticos.length ? estaticos : [itemOk('estatico', 'ritmo', `Nenhum trecho estático longo (o maior tem ${arred(maiorEst, 1)} s; limite ${limFalha} s).`, { maiorS: arred(maiorEst, 2), limiteFalhaS: limFalha })]));
  return itens;
}

// ------------------------------------------------------------ sincronia

/** Borda de corte: `candidato` é o id do cortes.json que a gerou (se achado). */
export type BordaCorte = { t: number; clipe: string; lado: 'saida' | 'entrada'; tOriginal: number; candidato?: string };
export type PalavraClipe = { clipe: string; indice: number; texto: string; inicio: number; fim: number };

/** Corte no meio de palavra: borda de corte (tempo original) dentro de uma palavra ancorada. */
export function analisarCortesPalavra(
  bordas: readonly BordaCorte[],
  palavras: readonly PalavraClipe[],
  cortadasNoMeio: readonly { clipe: string; indice: number; texto: string; tEditado: number | null }[] = [],
  /** Diz se a conferência confirma esta borda (silêncio ou re-transcrição limpa); sem conferência atual, não passe nada. */
  confirmada?: (b: BordaCorte) => boolean,
): ItemQa[] {
  const tol = LIMIARES_QA.bordaPalavraTolS;
  const folga = LIMIARES_QA.bordaPalavraFolgaConfirmadaS;
  const itens: ItemQa[] = [];
  const vistos = new Set<string>();
  const aceitas = new Set<string>();
  for (const b of bordas) {
    const p = palavras.find((w) => w.clipe === b.clipe && b.tOriginal > w.inicio && b.tOriginal < w.fim);
    if (!p) continue;
    const ponta = Math.min(b.tOriginal - p.inicio, p.fim - b.tOriginal);
    // Na tolerância, ou confirmada pela conferência a menos de `folga` da ponta (o whisper errou a ponta; a fala está inteira).
    if (ponta <= tol || ((confirmada?.(b) ?? false) && ponta <= folga)) {
      aceitas.add(`${p.clipe}#${p.indice}`);
      continue;
    }
    const chave = `${p.clipe}#${p.indice}`;
    vistos.add(chave);
    itens.push({
      id: `corte-palavra/${chave}@${arred(b.t)}`, regra: 'corte-palavra', categoria: 'sincronia', estado: 'falha', camada: 'cortes',
      t: arred(b.t), inicio: arred(b.t), fim: arred(b.t),
      mensagem: `O corte em ${fmt(b.t)} corta a palavra "${p.texto}" no meio (${p.clipe} ${p.inicio.toFixed(2)}–${p.fim.toFixed(2)} s, borda de ${b.lado} em ${b.tOriginal.toFixed(2)} s).`,
      dica: `Desfaça o corte (\`cortes decidir --candidato ${b.candidato ?? '<id>'} --acao manter\`) ou refaça-o com as bordas numa pausa (\`cortes adicionar\`); depois \`cortes timeline\`, \`compor\`, \`mixar\`, \`compor\`.`,
      medidas: { palavra: p.texto, clipe: p.clipe, indice: p.indice, palavraS: [p.inicio, p.fim], bordaOriginalS: b.tOriginal, lado: b.lado, ...(b.candidato ? { candidato: b.candidato } : {}) },
    });
  }
  for (const c of cortadasNoMeio) {
    const chave = `${c.clipe}#${c.indice}`;
    if (vistos.has(chave) || aceitas.has(chave)) continue;
    itens.push({
      id: `corte-palavra/${chave}`, regra: 'corte-palavra', categoria: 'sincronia', estado: 'falha', camada: 'cortes',
      ...(c.tEditado !== null ? { t: arred(c.tEditado), inicio: arred(c.tEditado), fim: arred(c.tEditado) } : {}),
      mensagem: `A timeline marca a palavra "${c.texto}" (${c.clipe}) como cortada no meio.`,
      dica: 'Revise o corte que atravessa a palavra e rode `cortes timeline` de novo.',
    });
  }
  return itens.length ? itens : [itemOk('corte-palavra', 'sincronia', `Nenhum corte no meio de palavra (${bordas.length} bordas conferidas).`, { bordas: bordas.length })];
}

export type PalavraPlanoQa = { frase: string; texto: string; quadro: number; indice: number };
export type PalavraFala = { texto: string; inicio: number; fim: number };

/**
 * A palavra ativa da legenda entra dentro da janela da palavra falada (± 0,1 s).
 * Palavra sem duração na transcrição (o whisper não a cronometrou; o plano da
 * legenda a redistribui, T13) tem como janela o fim da vizinha cronometrada
 * anterior até o fim da seguinte: o whisper cola as palavras sem duração no
 * começo da seguinte e a comprime (T07), então elas são faladas dentro dela.
 */
export function analisarLegendaSincronia(plano: readonly PalavraPlanoQa[], fala: readonly PalavraFala[], fps: number): ItemQa[] {
  const tol = LIMIARES_QA.legendaJanelaTolS;
  const cronometrada = (w: PalavraFala) => w.fim - w.inicio >= 0.02;
  const janela = (i: number): [number, number] => {
    const w = fala[i]!;
    if (cronometrada(w)) return [w.inicio, w.fim];
    let a = w.inicio;
    let b = w.fim;
    for (let k = i - 1; k >= 0; k--) if (cronometrada(fala[k]!)) { a = Math.min(a, fala[k]!.fim); break; }
    for (let k = i + 1; k < fala.length; k++) if (cronometrada(fala[k]!)) { b = Math.max(b, fala[k]!.fim); break; }
    return [a, b];
  };
  const ruins = new Map<string, { n: number; pior: number; t: number; palavra: string; janela: [number, number] }>();
  let desalinhadas = 0;
  for (const p of plano) {
    const w = fala[p.indice];
    if (!w || norm(w.texto) !== norm(p.texto)) {
      desalinhadas++;
      continue;
    }
    const t = p.quadro / fps;
    const [ja, jb] = janela(p.indice);
    const desvio = t < ja - tol ? ja - t : t > jb + tol ? t - jb : 0;
    if (desvio > 0) {
      const r = ruins.get(p.frase);
      if (!r || desvio > r.pior) ruins.set(p.frase, { n: (r?.n ?? 0) + 1, pior: desvio, t, palavra: p.texto, janela: [ja, jb] });
      else r.n++;
    }
  }
  const itens: ItemQa[] = [];
  for (const [frase, r] of ruins) {
    itens.push({
      id: `legenda-sincronia/${frase}`, regra: 'legenda-sincronia', categoria: 'sincronia', estado: 'falha', camada: 'legenda', instancia: frase,
      t: arred(r.t), inicio: arred(Math.min(r.t, r.janela[0])), fim: arred(Math.max(r.t, r.janela[1])),
      mensagem: `Na frase ${frase}, a palavra "${r.palavra}" acende em ${fmt(r.t)}, fora da fala (${r.janela[0].toFixed(2)}–${r.janela[1].toFixed(2)} s; ${r.n} palavra(s) fora).`,
      dica: 'Componha de novo (o plano da legenda vem da timeline). Se a timeline mudou, rode `cortes timeline` antes.',
      medidas: { desvioS: arred(r.pior), palavras: r.n },
    });
  }
  if (desalinhadas) {
    itens.push({
      id: 'legenda-desatualizada', regra: 'legenda-sincronia', categoria: 'sincronia', estado: 'falha', camada: 'composicao',
      mensagem: `${desalinhadas} palavra(s) da legenda não batem com a transcrição da timeline: o plano da legenda está desatualizado.`,
      dica: 'Rode `seueditor compor` de novo.',
    });
  }
  return itens.length ? itens : [itemOk('legenda-sincronia', 'sincronia', `As ${plano.length} palavras da legenda acendem dentro da fala (± ${tol} s).`, { palavras: plano.length })];
}

/** Legenda `composicao` (V20): o que o plano já permite conferir sem os quadros. */
export type PlanoComposicaoQa = {
  tipo?: string;
  tipografia: { tamanhoPx: number; escala?: number };
  composicao?: Record<string, { tamanhoPct: number }>;
  frases: { id: string; inicio: number; palavras: { texto: string; papel?: string }[] }[];
  avisos?: { codigo: string; mensagem: string }[];
};

/**
 * QA `legenda-composicao` (V20): a palavra de ligação legível (fonte ≥ 30 px na tela), no máximo uma
 * chave, uma emoção e uma virada por frase, até `maxPalavras` palavras, e nenhum papel marcado pelo
 * agente sem palavra na fala. Rosto, safe zone e colisão da composição são as regras de sempre (a
 * tinta da legenda entra como `legenda-texto`).
 */
export function analisarLegendaComposicao(plano: PlanoComposicaoQa, maxPalavras = 7): ItemQa[] {
  if (plano.tipo !== 'composicao' || !plano.composicao) return [];
  const itens: ItemQa[] = [];
  const escala = plano.tipografia.escala ?? 1;
  const pxLigacao = plano.tipografia.tamanhoPx * escala * ((plano.composicao.ligacao?.tamanhoPct ?? 100) / 100);
  if (pxLigacao < LIMIARES_QA.composicaoLigacaoMinPx) {
    itens.push({
      id: 'legenda-composicao/ligacao', regra: 'legenda-composicao', categoria: 'visual', estado: 'falha', camada: 'legenda',
      mensagem: `A palavra de ligação da composição sai com ${pxLigacao.toFixed(0)} px (mínimo ${LIMIARES_QA.composicaoLigacaoMinPx} px): fica ilegível no celular.`,
      dica: 'Aumente `camera_e_legenda.legenda.composicao.ligacao.tamanho_pct` (ou o `tamanho_px` da legenda) no estilo.',
      medidas: { px: arred(pxLigacao) },
    });
  }
  for (const f of plano.frases) {
    const conta = (papel: string) => f.palavras.filter((p) => p.papel === papel).length;
    const demais = ['chave', 'emocao', 'virada'].filter((papel) => conta(papel) > 1);
    if (f.palavras.length > maxPalavras || demais.length) {
      itens.push({
        id: `legenda-composicao/${f.id}`, regra: 'legenda-composicao', categoria: 'visual', estado: 'falha', camada: 'legenda', instancia: f.id, t: arred(f.inicio),
        mensagem: f.palavras.length > maxPalavras
          ? `A composição ${f.id} tem ${f.palavras.length} palavras (máximo ${maxPalavras}).`
          : `A composição ${f.id} tem mais de uma palavra com o papel ${demais.join(', ')}: a frase perde o foco.`,
        dica: 'Corrija `legenda.papeis` no decupagem.json (uma chave, uma emocao e uma virada por frase) e componha de novo.',
      });
    }
  }
  for (const a of plano.avisos ?? []) {
    if (a.codigo !== 'papel-sem-palavra') continue;
    itens.push({ id: `legenda-composicao/${a.codigo}`, regra: 'legenda-composicao', categoria: 'visual', estado: 'aviso', camada: 'legenda', mensagem: a.mensagem, dica: 'Confira a grafia da palavra em `legenda.papeis` (ela precisa estar na fala).' });
  }
  return itens.length ? itens : [itemOk('legenda-composicao', 'visual', `As ${plano.frases.length} composições da legenda estão legíveis e com um foco por frase.`, { frases: plano.frases.length })];
}

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

export type DisparoSfx = { id: string; evento: string | null; t: number };

/** SFX no quadro do evento (o pico cai num quadro, dentro do bloco). */
export function analisarSfx(disparos: readonly DisparoSfx[], eventos: ReadonlyMap<string, { inicio: number; fim: number }>, fps: number): ItemQa[] {
  const itens: ItemQa[] = [];
  for (const d of disparos) {
    const e = d.evento ? eventos.get(d.evento) : null;
    const fora = e ? d.t < e.inicio - 1 / fps || d.t > e.fim + 1 / fps : false;
    const q = (d.t + 0.0005) * fps;
    const foraDoQuadro = Math.abs(q - Math.round(q)) > 0.05;
    if (fora || foraDoQuadro) {
      itens.push({
        id: `sfx/${d.id}`, regra: 'sfx-sincronia', categoria: 'sincronia', estado: 'aviso', camada: 'mixagem', instancia: d.evento ?? undefined, t: arred(d.t),
        mensagem: fora ? `O SFX ${d.id} toca em ${fmt(d.t)}, fora do evento ${d.evento}.` : `O SFX ${d.id} não cai num quadro (${fmt(d.t)}).`,
        dica: 'Rode `seueditor mixar` de novo (o plano mudou depois da mixagem?).',
      });
    }
  }
  return itens.length ? itens : [itemOk('sfx-sincronia', 'sincronia', `${disparos.length} SFX no quadro do evento.`, { disparos: disparos.length })];
}

// ------------------------------------------------------------ áudio

export type MedidasAudio = {
  duracaoS: number;
  picoAmostraDbfs: number;
  /** Trechos com clipping (s). */
  clipping: { inicio: number; fim: number; amostras: number }[];
  /** Janelas (100 ms) com pico de amostra acima do limite de pico verdadeiro. */
  acimaDoPico: { inicio: number; fim: number; picoDbfs: number }[];
  silencioFinalS: number;
};

const db = (x: number) => (x > 0 ? 20 * Math.log10(x) : -Infinity);

/** Medidas em TS sobre o PCM float intercalado. */
export function medirPcm(amostras: Float32Array, taxa: number, canais: number, picoMaxDbtp: number = LIMIARES_QA.picoMaxDbtp): MedidasAudio {
  const L = LIMIARES_QA;
  const n = Math.floor(amostras.length / canais);
  let pico = 0;
  const clip: { inicio: number; fim: number; amostras: number }[] = [];
  let seguidas = 0;
  let inicioRun = 0;
  const fecharRun = (i: number) => {
    if (seguidas >= L.clippingMinAmostras) {
      const ini = inicioRun / taxa;
      const fim = i / taxa;
      const u = clip.at(-1);
      if (u && ini - u.fim < 0.25) {
        u.fim = fim;
        u.amostras += seguidas;
      } else clip.push({ inicio: ini, fim, amostras: seguidas });
    }
    seguidas = 0;
  };
  const janela = Math.round(taxa * 0.1);
  const limite = 10 ** (picoMaxDbtp / 20);
  const acima: MedidasAudio['acimaDoPico'] = [];
  let picoJanela = 0;
  for (let i = 0; i < n; i++) {
    let m = 0;
    for (let c = 0; c < canais; c++) m = Math.max(m, Math.abs(amostras[i * canais + c]!));
    if (m > pico) pico = m;
    if (m > picoJanela) picoJanela = m;
    if (m >= L.clippingLimiar) {
      if (seguidas === 0) inicioRun = i;
      seguidas++;
    } else if (seguidas) fecharRun(i);
    if ((i + 1) % janela === 0 || i === n - 1) {
      if (picoJanela > limite) {
        const ini = (i + 1 - janela) / taxa;
        const fim = (i + 1) / taxa;
        const u = acima.at(-1);
        if (u && ini - u.fim < 0.15) {
          u.fim = fim;
          u.picoDbfs = Math.max(u.picoDbfs, db(picoJanela));
        } else acima.push({ inicio: Math.max(0, ini), fim, picoDbfs: db(picoJanela) });
      }
      picoJanela = 0;
    }
  }
  if (seguidas) fecharRun(n);
  // Silêncio no fim: janelas de 50 ms de trás para a frente.
  const j = Math.round(taxa * 0.05);
  const limSil = 10 ** (L.silencioDb / 20);
  let silencio = 0;
  for (let fim = n; fim - j >= 0; fim -= j) {
    let s = 0;
    for (let i = fim - j; i < fim; i++) for (let c = 0; c < canais; c++) s += amostras[i * canais + c]! ** 2;
    if (Math.sqrt(s / (j * canais)) >= limSil) break;
    silencio += j / taxa;
  }
  return {
    duracaoS: n / taxa,
    picoAmostraDbfs: arred(db(pico), 2),
    clipping: clip.map((c) => ({ inicio: arred(c.inicio), fim: arred(c.fim), amostras: c.amostras })),
    acimaDoPico: acima.map((a) => ({ inicio: arred(a.inicio), fim: arred(a.fim), picoDbfs: arred(a.picoDbfs, 2) })),
    silencioFinalS: arred(silencio, 2),
  };
}

export type EntradaAudio = {
  fonte: string;
  medidas: MedidasAudio;
  loudness: { lufs: number; picoDbtp: number } | null;
  alvoLufs?: number;
  picoMaxDbtp?: number;
  ducking?: { diferencaDb: number } | null;
};

export function analisarAudio(e: EntradaAudio): ItemQa[] {
  const L = LIMIARES_QA;
  const alvo = e.alvoLufs ?? L.lufsAlvo;
  const picoMax = e.picoMaxDbtp ?? L.picoMaxDbtp;
  const m = e.medidas;
  const itens: ItemQa[] = [];
  const dicaMix = 'Rode `seueditor mixar` de novo (ele normaliza em -14 LUFS e limita o pico), depois `compor` e `renderizar` uma nova versão.';
  if (!e.loudness) {
    itens.push({ id: 'loudness', regra: 'loudness', categoria: 'audio', estado: 'falha', camada: 'mixagem', mensagem: `Não consegui medir o loudness de ${e.fonte}.`, dica: dicaMix });
  } else {
    const ok = Math.abs(e.loudness.lufs - alvo) <= L.lufsTol;
    itens.push(
      ok
        ? itemOk('loudness', 'audio', `Loudness integrado ${e.loudness.lufs} LUFS (alvo ${alvo} ± ${L.lufsTol}).`, { lufs: e.loudness.lufs })
        : { id: 'loudness', regra: 'loudness', categoria: 'audio', estado: 'falha', camada: 'mixagem', t: 0, inicio: 0, fim: arred(m.duracaoS), mensagem: `Loudness integrado ${e.loudness.lufs} LUFS, fora do alvo ${alvo} ± ${L.lufsTol}.`, dica: dicaMix, medidas: { lufs: e.loudness.lufs } },
    );
    const pk = e.loudness.picoDbtp;
    if (pk < picoMax) itens.push(itemOk('pico', 'audio', `Pico verdadeiro ${pk} dBTP (abaixo de ${picoMax}).`, { picoDbtp: pk }));
    else if (m.acimaDoPico.length) {
      for (const a of m.acimaDoPico) {
        itens.push({
          id: `pico@${a.inicio}`, regra: 'pico', categoria: 'audio', estado: 'falha', camada: 'mixagem', t: a.inicio, inicio: a.inicio, fim: a.fim,
          mensagem: `Pico de ${a.picoDbfs} dBFS de ${fmt(a.inicio)} a ${fmt(a.fim)} (pico verdadeiro do arquivo ${pk} dBTP; limite ${picoMax}).`,
          dica: dicaMix, medidas: { picoDbfs: a.picoDbfs, picoDbtp: pk },
        });
      }
    } else {
      itens.push({ id: 'pico', regra: 'pico', categoria: 'audio', estado: 'falha', camada: 'mixagem', mensagem: `Pico verdadeiro ${pk} dBTP (limite ${picoMax}).`, dica: dicaMix, medidas: { picoDbtp: pk } });
    }
  }
  if (m.clipping.length) {
    for (const c of m.clipping) {
      itens.push({
        id: `clipping@${c.inicio}`, regra: 'clipping', categoria: 'audio', estado: 'falha', camada: 'mixagem', t: c.inicio, inicio: c.inicio, fim: c.fim,
        mensagem: `Clipping (áudio estourado) de ${fmt(c.inicio)} a ${fmt(c.fim)} (${c.amostras} amostras no teto).`,
        dica: dicaMix, medidas: { amostras: c.amostras },
      });
    }
  } else itens.push(itemOk('clipping', 'audio', `Sem clipping (pico de amostra ${m.picoAmostraDbfs} dBFS).`, { picoAmostraDbfs: m.picoAmostraDbfs }));
  const s = m.silencioFinalS;
  if (s > L.silencioFinalAvisoS) {
    const falha = s > L.silencioFinalFalhaS;
    itens.push({
      id: 'silencio-final', regra: 'silencio-final', categoria: 'audio', estado: falha ? 'falha' : 'aviso', camada: 'cortes',
      t: arred(m.duracaoS - s), inicio: arred(m.duracaoS - s), fim: arred(m.duracaoS),
      mensagem: `${s} s de silêncio no fim do vídeo.`,
      dica: 'Corte o fim (o último trecho da timeline) ou estique o fechamento da trilha; depois `cortes timeline`, `compor`, `mixar`.',
      medidas: { silencioFinalS: s },
    });
  } else itens.push(itemOk('silencio-final', 'audio', `Sem silêncio no fim (${s} s).`, { silencioFinalS: s }));
  if (e.ducking) {
    const d = e.ducking.diferencaDb;
    itens.push(
      d >= L.duckingMinDb
        ? itemOk('ducking', 'audio', `Voz ${d} dB acima da trilha na fala (do audio-final.json).`, { diferencaDb: d })
        : { id: 'ducking', regra: 'ducking', categoria: 'audio', estado: 'aviso', camada: 'mixagem', mensagem: `A voz fica só ${d} dB acima da trilha na fala (mínimo ${L.duckingMinDb}; do audio-final.json).`, dica: 'Baixe `som.musica.volume_fala_db` no estilo e mixe de novo.', medidas: { diferencaDb: d } },
    );
  }
  return itens;
}

// ------------------------------------------------------------ MP4

export type EntradaMp4 = {
  arquivo: string;
  duracaoTimelineS: number;
  fps: number;
  sondagem: {
    video: { codec: string; fpsNominal: string; fpsMedio: string; duracaoS: number; quadros: number } | null;
    audio: { codec: string; taxa: number; canais: number; duracaoS: number } | null;
    intervalos: number[];
    pacotes: number;
    decodificacao: { ok: boolean; erros: string };
  };
  d20: { ok: boolean; problemas: string[] } | null;
};

export function analisarMp4(e: EntradaMp4): ItemQa[] {
  const s = e.sondagem;
  const tol = LIMIARES_QA.duracaoTolQuadros / e.fps + 1e-3;
  const itens: ItemQa[] = [];
  const dicaRender = 'Renderize uma nova versão (`seueditor renderizar`). Se repetir, recomponha antes.';
  const falha = (regra: string, mensagem: string, dica = dicaRender, medidas?: Record<string, unknown>): ItemQa => ({ id: regra, regra, categoria: 'mp4', estado: 'falha', camada: 'render', mensagem, dica, ...(medidas ? { medidas } : {}) });
  // Duração.
  const dv = s.video?.duracaoS ?? NaN;
  const da = s.audio?.duracaoS ?? NaN;
  const okDur = Math.abs(dv - e.duracaoTimelineS) <= tol && (!s.audio || Math.abs(da - e.duracaoTimelineS) <= tol);
  itens.push(okDur
    ? itemOk('mp4-duracao', 'mp4', `Duração ${dv.toFixed(3)} s = timeline (${e.duracaoTimelineS.toFixed(3)} s, ± 1 quadro).`, { videoS: dv, audioS: da })
    : falha('mp4-duracao', `Duração do MP4 (vídeo ${dv.toFixed(3)} s, áudio ${da.toFixed(3)} s) diferente da timeline (${e.duracaoTimelineS.toFixed(3)} s).`, 'Componha de novo (a composição pode estar desatualizada) e renderize uma nova versão.', { videoS: dv, audioS: da, timelineS: e.duracaoTimelineS }));
  // FPS constante.
  const esperado = `${e.fps}/1`;
  const passo = 1 / e.fps;
  const intervalosOk = s.intervalos.length > 0 && s.intervalos.every((x) => Math.abs(x - passo) < 0.0006);
  const quadrosOk = Math.abs(s.pacotes - Math.round(e.duracaoTimelineS * e.fps)) <= LIMIARES_QA.duracaoTolQuadros;
  const fpsOk = s.video?.fpsNominal === esperado && s.video?.fpsMedio === esperado && intervalosOk && quadrosOk;
  itens.push(fpsOk
    ? itemOk('mp4-fps', 'mp4', `FPS constante ${esperado} (${s.pacotes} quadros, todos a ${(passo * 1000).toFixed(2)} ms).`, { quadros: s.pacotes })
    : falha('mp4-fps', `FPS não é ${esperado} constante (nominal ${s.video?.fpsNominal}, médio ${s.video?.fpsMedio}, intervalos ${s.intervalos.slice(0, 5).join(', ')}; ${s.pacotes} quadros).`, dicaRender, { intervalos: s.intervalos.slice(0, 10), quadros: s.pacotes }));
  // Áudio presente.
  itens.push(s.audio
    ? itemOk('mp4-audio', 'mp4', `Áudio presente (${s.audio.codec} ${s.audio.taxa} Hz, ${s.audio.canais} canais).`)
    : falha('mp4-audio', 'O MP4 não tem áudio.', 'Confira o audio-final.wav, componha e renderize de novo.'));
  // Integridade.
  itens.push(s.decodificacao.ok && s.video
    ? itemOk('mp4-integro', 'mp4', 'O arquivo decodifica até o fim sem erro.')
    : falha('mp4-integro', `O arquivo não decodifica inteiro sem erro${s.decodificacao.erros ? `: ${s.decodificacao.erros.slice(0, 300)}` : '.'}`));
  // D20.
  if (e.d20) {
    itens.push(e.d20.ok
      ? itemOk('d20', 'mp4', 'Conforme a D20 (H.264 High 1080×1920 30 fps, AAC 48 kHz 192 kb/s, -14 LUFS, pico < -1 dBTP).')
      : falha('d20', `Fora da D20: ${e.d20.problemas.join('; ')}.`, dicaRender, { problemas: e.d20.problemas }));
  }
  return itens;
}

// ------------------------------------------------------------ folhas de risco

export type InstanteRisco = { t: number; motivo: string; itens: string[] };
export type GrupoRisco = { nome: string; titulo: string; instantes: InstanteRisco[] };

/**
 * Instantes para as folhas de risco: cada falha e aviso (o pior quadro e,
 * em trechos longos, o começo e o fim), os primeiros 3 s, as transições
 * (cada junção e entrada de extra/tela cheia: o quadro antes e o depois) e os
 * blocos com rastreamento (começo, meio e fim).
 */
export function instantesDeRisco(e: {
  itens: readonly ItemQa[];
  duracaoS: number;
  fps: number;
  juncoes: readonly number[];
  transicoes: readonly { t: number; motivo: string }[];
  rastreamento: readonly { id: string; inicio: number; fim: number; bloco: string }[];
}): GrupoRisco[] {
  const q = (t: number) => Math.min(Math.max(0, Math.round(t * e.fps) / e.fps), Math.max(0, e.duracaoS - 1 / e.fps));
  const unir = (lista: InstanteRisco[]): InstanteRisco[] => {
    const m = new Map<number, InstanteRisco>();
    for (const x of lista) {
      const k = arred(q(x.t), 4);
      const v = m.get(k);
      if (v) {
        if (!v.motivo.includes(x.motivo)) v.motivo += `; ${x.motivo}`;
        v.itens.push(...x.itens.filter((i) => !v.itens.includes(i)));
      } else m.set(k, { t: k, motivo: x.motivo, itens: [...x.itens] });
    }
    return [...m.values()].sort((a, b) => a.t - b.t);
  };
  const problemas: InstanteRisco[] = [];
  for (const it of e.itens) {
    if (it.estado === 'ok') continue;
    const rot = `${it.estado}: ${it.regra}${it.instancia ? ` ${it.instancia}` : ''}`;
    if (it.t !== undefined) problemas.push({ t: it.t, motivo: rot, itens: [it.id] });
    if (it.inicio !== undefined && it.fim !== undefined && it.fim - it.inicio > 1) {
      problemas.push({ t: it.inicio + 0.1, motivo: `${rot} (início)`, itens: [it.id] });
      problemas.push({ t: it.fim - 0.1, motivo: `${rot} (fim)`, itens: [it.id] });
    }
  }
  const gancho: InstanteRisco[] = [];
  for (let t = 0; t < Math.min(3, e.duracaoS); t += 0.5) gancho.push({ t, motivo: 'gancho (primeiros 3 s)', itens: [] });
  const trans: InstanteRisco[] = [];
  for (const t of e.juncoes) {
    trans.push({ t: t - 1 / e.fps, motivo: 'antes do corte', itens: [] });
    trans.push({ t, motivo: 'depois do corte', itens: [] });
  }
  for (const x of e.transicoes) {
    trans.push({ t: x.t - 1 / e.fps, motivo: `antes: ${x.motivo}`, itens: [] });
    trans.push({ t: x.t, motivo: x.motivo, itens: [] });
  }
  const rast: InstanteRisco[] = [];
  for (const r of e.rastreamento) {
    for (const [f, nome] of [[0.05, 'início'], [0.5, 'meio'], [0.95, 'fim']] as const) {
      rast.push({ t: r.inicio + (r.fim - r.inicio) * f, motivo: `${r.id} (${r.bloco}) ${nome}`, itens: [] });
    }
  }
  const grupos: GrupoRisco[] = [
    { nome: 'problemas', titulo: 'Falhas e avisos', instantes: unir(problemas) },
    { nome: 'gancho', titulo: 'Primeiros 3 s', instantes: unir(gancho) },
    { nome: 'transicoes', titulo: 'Transições', instantes: unir(trans) },
    { nome: 'rastreamento', titulo: 'Blocos com rastreamento', instantes: unir(rast) },
  ];
  return grupos.filter((g) => g.instantes.length);
}

// ------------------------------------------------------------ resumo

export type ResumoQa = { aprovado: boolean; ok: number; falhas: number; avisos: number; porCategoria: Record<CategoriaQa, { ok: number; falhas: number; avisos: number }> };

export function resumir(itens: readonly ItemQa[]): ResumoQa {
  const cats: CategoriaQa[] = ['visual', 'ritmo', 'sincronia', 'audio', 'mp4'];
  const porCategoria = Object.fromEntries(cats.map((c) => [c, { ok: 0, falhas: 0, avisos: 0 }])) as ResumoQa['porCategoria'];
  let ok = 0;
  let falhas = 0;
  let avisos = 0;
  for (const i of itens) {
    const c = porCategoria[i.categoria];
    if (i.estado === 'ok') {
      ok++;
      c.ok++;
    } else if (i.estado === 'falha') {
      falhas++;
      c.falhas++;
    } else {
      avisos++;
      c.avisos++;
    }
  }
  return { aprovado: falhas === 0, ok, falhas, avisos, porCategoria };
}
