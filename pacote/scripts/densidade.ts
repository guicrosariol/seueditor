// Ritmo denso (V11): a densidade de eventos visuais do plano editorial.
//
// O estilo diz o nível (`movimento.ritmo.densidade`: calmo, padrao ou intenso) e
// o plano pode trocar o nível ou a meta (`ritmo` no decupagem.json). Daqui saem:
// - a meta de cada nível (eventos por minuto, maior trecho parado, distância
//   mínima entre dois usos do mesmo bloco, respiro depois das viradas);
// - a lista de eventos visuais do plano, cada um numa camada (texto, câmera,
//   cor, UI e cena), com a chave usada para medir repetição;
// - a análise (itens do QA, regra a regra) e o resumo (eventos/min, camadas);
// - a faixa da linha do tempo (texto por segundo e PNG) para olhar o ritmo.
//
// Tudo é puro (sem Chrome nem ffmpeg), menos `salvarFaixaPng`.
//
// Evento visual = um item do plano que muda a tela e que o agente pôs ali por
// causa de uma frase: um bloco ou cena, um extra, um trecho de layout ou um
// trecho de look. Os cortes da edição não contam (são da fala, não do plano),
// nem o que o estilo abre sozinho (o `layout_padrao`).

import { ehCenaContinua, tempoDasEtapas } from './explicacao-continua.ts';
import type { CatalogoMotion } from './catalogo.ts';
import type { PlanoResolvido } from './decupagem.ts';
import { BLOCOS_V07 } from './efeitos-mascara.ts';
import { TRANSICOES_SO_TELA_CHEIA, type NomeLayout } from './layout.ts';
import { batidasDoBloco, type MovimentoSessao } from './sessao.ts';
import { arred, type ItemQa } from './qa.ts';
import { criarImagem, desenharTexto, medirTexto, pintarRetangulo, type Cor, type ImagemRgb } from './texto-bitmap.ts';
import { batidasDasEtapas } from './qa-planta-baixa.ts';

export const NIVEIS_DENSIDADE = ['calmo', 'padrao', 'intenso'] as const;
export type NivelDensidade = (typeof NIVEIS_DENSIDADE)[number];
export const DENSIDADE_PADRAO: NivelDensidade = 'padrao';

export type ParametrosDensidade = {
  /** Faixa-alvo [mín, máx] de eventos visuais por minuto. */
  eventosPorMin: [number, number];
  /** Maior trecho sem nenhum evento começando (aviso acima; falha acima do dobro). */
  paradoMaxS: number;
  /** Distância mínima entre dois começos do mesmo bloco (aviso abaixo; falha abaixo da metade). */
  repeticaoMinS: number;
  /** Depois de uma virada (ou transição), nada novo começa antes disso. */
  respiroViradaS: number;
};

/**
 * Metas de cada nível (decisão provisória do V11). `intenso` é o ritmo das referências
 * (R1–R5: 38 a 60 eventos/min, média ~51; um evento a cada 1 a 2 s). `padrao` é o ritmo
 * da v1 com um pouco mais de folga para cima (~17/min; um evento a cada 2 a 4 s).
 * `calmo` é para vídeo de conversa, depoimento ou aula, com respiros longos.
 */
export const METAS_DENSIDADE: Record<NivelDensidade, ParametrosDensidade> = {
  calmo: { eventosPorMin: [6, 15], paradoMaxS: 8, repeticaoMinS: 20, respiroViradaS: 1.5 },
  padrao: { eventosPorMin: [15, 30], paradoMaxS: 5, repeticaoMinS: 12, respiroViradaS: 1 },
  intenso: { eventosPorMin: [25, 60], paradoMaxS: 3, repeticaoMinS: 8, respiroViradaS: 0.5 },
};

/** Limiares da análise que não dependem do nível. */
export const LIMIARES_DENSIDADE = {
  /** Fora da faixa de eventos/min por mais que esta fração = falha (dentro dela, aviso). */
  foraDaFaixaFalha: 0.2,
  /** Gráficos (texto, UI, cena, extra) ao mesmo tempo: este número ou mais por mais de `poluidoMinS` = falha. */
  graficosJuntosFalha: 3,
  poluidoMinS: 0.2,
  /** Dois gráficos juntos por mais que isso = aviso (disputa de atenção). */
  doisGraficosAvisoS: 1,
  /** Entradas amontoadas: este número ou mais de eventos começando dentro de `janelaEntradasS` = aviso. */
  entradasJuntas: 4,
  janelaEntradasS: 1,
  /** Mesmo lugar da tela: este número de gráficos seguidos na mesma zona = aviso. */
  mesmoLugarSeguidos: 3,
  /** ...quando todos começam dentro desta janela. */
  mesmoLugarJanelaS: 10,
  /** Começos a menos disso de uma virada contam como parte dela (não pedem respiro). */
  juntoDaViradaS: 0.1,
} as const;

export type MetaDensidade = ParametrosDensidade & {
  nivel: NivelDensidade;
  /** De onde veio o nível: o plano (`ritmo.densidade`), o estilo ou o padrão do produto. */
  origem: 'plano' | 'estilo' | 'padrao';
};

/** O `ritmo` do plano (decupagem.json). */
export type RitmoPlano = { densidade?: NivelDensidade; eventos_por_min?: [number, number] };

export const ehNivelDensidade = (v: unknown): v is NivelDensidade => typeof v === 'string' && (NIVEIS_DENSIDADE as readonly string[]).includes(v);

/** Meta efetiva: o nível do plano vence o do estilo; a faixa do plano vence a do nível. */
export function metaDensidade(nivelEstilo: NivelDensidade | null | undefined, ritmoPlano?: RitmoPlano | null): MetaDensidade {
  const nivel = ritmoPlano?.densidade ?? nivelEstilo ?? DENSIDADE_PADRAO;
  const origem: MetaDensidade['origem'] = ritmoPlano?.densidade ? 'plano' : nivelEstilo ? 'estilo' : 'padrao';
  const base = METAS_DENSIDADE[nivel];
  return { ...base, eventosPorMin: ritmoPlano?.eventos_por_min ? [...ritmoPlano.eventos_por_min] : [...base.eventosPorMin], nivel, origem };
}

// ------------------------------------------------------------ eventos

export const CAMADAS_DENSIDADE = ['texto', 'camera', 'cor', 'ui-cena'] as const;
export type CamadaDensidade = (typeof CAMADAS_DENSIDADE)[number];
export const NOME_CAMADA: Record<CamadaDensidade, string> = { texto: 'texto', camera: 'câmera e layout', cor: 'cor', 'ui-cena': 'UI e cena' };

export type EventoDensidade = {
  id: string;
  origem: 'evento' | 'extra' | 'layout' | 'look';
  camada: CamadaDensidade;
  /** O "bloco" para a regra de repetição: `bloco:<id>`, `cena:<padrão>`, `extra:<modo>`, `layout:<nome>`, `look:<nome>`. */
  chave: string;
  inicio: number;
  fim: number;
  /** Onde fica na tela (zona do bloco, modo do extra); null nas camadas que pegam a tela toda. */
  lugar: string | null;
  /** Ocupa a atenção como gráfico (texto, UI, cena, extra) — entra na conta de poluição. */
  grafico: boolean;
  /** Virada de sentido (tipo de momento `virada`) ou transição: pede respiro depois. */
  virada: boolean;
  fala: string | null;
  nota: string | null;
  /**
   * Entradas internas presas a palavras (s, tempo editado): as `marcas` de uma cena de nível 3
   * (cada item entra na palavra dele). Contam como mudança visual para o "parado", não somam
   * eventos por minuto.
   */
  batidas?: number[];
};

/** Blocos do catálogo que não são texto: o resto das funções de texto (gancho, ênfase, número, lista, comparação, CTA) fica em `texto`. */
const CAMADA_POR_FUNCAO: Record<string, CamadaDensidade> = {
  enquadramento: 'camera',
  transicao: 'camera',
  overlay_ambiente: 'cor',
  ui_mockup: 'ui-cena',
  broll_grafico: 'ui-cena',
};
/** Exceções pelo id do bloco. */
const CAMADA_POR_BLOCO: Record<string, CamadaDensidade> = { 'barra-progresso': 'ui-cena' };

const FPS = 30;
const s = (q: number) => q / FPS;


/** As `marcas` de uma cena (s desde o começo dela, número ou lista "0.1, 2.4") no tempo editado, dentro do evento. */
function batidasDaCena(parametros: Record<string, unknown>, inicio: number, fim: number): number[] {
  const m = parametros.marcas;
  const lista = Array.isArray(m) ? m : typeof m === 'string' ? m.split(/[\n,;]+/) : [];
  return lista
    .map((x) => Number(typeof x === 'string' ? x.trim() : x))
    .filter((x) => Number.isFinite(x) && x >= 0)
    .map((x) => inicio + x)
    .filter((t) => t < fim);
}

/** Layouts com área livre: neles, os blocos das zonas de terço vão para a área sem a pessoa. */
const COM_AREA_LIVRE: readonly NomeLayout[] = ['metade-inferior', 'metade-superior', 'janela'];
const ZONAS_DE_TERCO = ['terco-superior', 'centro', 'terco-inferior', 'acima-da-legenda', 'area-livre'];
/** Lados que alguns blocos escolhem (callout, pílula): contam como outro lugar da tela. */
const LADOS = ['esquerda', 'direita'];

/**
 * Os eventos visuais do plano, em ordem de começo. `layoutEstilo` é o layout que o estilo abre
 * sozinho onde um bloco ocupa a área livre (Tech/Mono: `metade-inferior`; Pop/Cor: `janela`):
 * com ele, o lugar de um bloco de terço é a `area-livre`, como no vídeo.
 */
export function eventosDensidade(
  plano: PlanoResolvido,
  catalogo: Pick<CatalogoMotion, 'blocos'>,
  opcoes: { layoutEstilo?: NomeLayout | null; descartados?: ReadonlySet<string>; brollPorFrase?: boolean; movimento?: MovimentoSessao | null } = {},
): EventoDensidade[] {
  const porId = new Map(catalogo.blocos.map((b) => [b.id, b]));
  const out: EventoDensidade[] = [];
  const trechosPlano = (plano.layout?.trechos ?? []).filter((t) => !t.doEstilo);
  /** O lugar em que o bloco aparece: a zona do plano, trocada pela área livre do layout ativo. */
  const lugarFinal = (zona: string, q: number, sobreposto: boolean, parametros: Record<string, unknown>): string => {
    let lugar = zona;
    if (sobreposto && ZONAS_DE_TERCO.includes(zona)) {
      const t = trechosPlano.find((x) => q >= x.quadros[0] && q < x.quadros[1]);
      const ativo = t ? t.layout : plano.layout?.padrao ?? opcoes.layoutEstilo ?? 'tela-cheia';
      if (COM_AREA_LIVRE.includes(ativo)) lugar = 'area-livre';
      else if (zona === 'area-livre') lugar = 'terco-superior';
    }
    const lado = [parametros.lado, parametros.alinhamento].find((v) => typeof v === 'string' && LADOS.includes(v));
    return lado ? `${lugar}:${lado as string}` : lugar;
  };
  for (const e of plano.eventos) {
    // O que a composição tirou (punch-in fora da tela cheia) não aparece no vídeo: não conta.
    if (opcoes.descartados?.has(e.id)) continue;
    const def = e.def ?? (e.bloco ? porId.get(e.bloco) ?? null : null);
    let camada: CamadaDensidade;
    if (e.nivel === 3 || !def) camada = 'ui-cena';
    else if (e.camadaFinal === 'camera') camada = 'camera';
    else camada = CAMADA_POR_BLOCO[def.id] ?? CAMADA_POR_FUNCAO[def.funcao] ?? 'texto';
    const telaCheia = e.camadaFinal === 'tela_cheia' || e.zonaFinal === 'tela-cheia';
    // V19: explicação contínua: cada etapa é um evento visual (entra na âncora dela, vai até a próxima).
    if (e.nivel === 3 && ehCenaContinua(e)) {
      const ts = tempoDasEtapas(e);
      const q0 = s(e.quadros[0]);
      const q1 = s(e.quadros[1]);
      (e.etapas ?? []).forEach((et, k) => {
        out.push({
          id: `${e.id}#${k + 1}`,
          origem: 'evento',
          camada: 'ui-cena',
          chave: `cena:${e.padrao ?? 'explicacao-continua'}/${e.id}#${k + 1}`,
          inicio: Math.min(q1, q0 + ts[k]!),
          fim: k + 1 < ts.length ? Math.min(q1, q0 + ts[k + 1]!) : q1,
          lugar: telaCheia ? 'tela-cheia' : 'area-livre',
          grafico: true,
          virada: false,
          fala: et.fala?.trim() || null,
          nota: et.nota?.trim() || e.nota?.trim() || null,
        });
      });
      continue;
    }
    out.push({
      id: e.id,
      origem: 'evento',
      camada,
      // V18: nas cenas com ilustração, o recurso é o desenho (prédio, mapa e planta seguidos não se repetem).
      chave: def ? `bloco:${def.id}` : `cena:${e.padrao ?? e.cena ?? e.id}${typeof e.parametros?.ilustracao === 'string' ? `/${e.parametros.ilustracao}` : ''}`,
      inicio: s(e.quadros[0]),
      fim: s(e.quadros[1]),
      lugar: camada === 'camera' || camada === 'cor' ? null : telaCheia ? 'tela-cheia' : lugarFinal(e.zonaFinal, e.quadros[0], e.camadaFinal === 'sobreposto' && e.usaRastreamento !== 'mascara' && e.bloco !== 'barra-progresso', e.parametros),
      grafico: camada === 'texto' || camada === 'ui-cena',
      virada: e.tipo_momento === 'virada' || def?.funcao === 'transicao',
      fala: e.fala?.trim() || null,
      nota: e.nota?.trim() || null,
      ...(e.nivel === 3 ? { batidas: batidasDaCena(e.parametros, s(e.quadros[0]), s(e.quadros[1])) } : {}),
      // V28: as etapas da planta (mudanças de estado na palavra) contam como as marcas de uma cena.
      ...(def?.id === 'planta-desenhando' ? { batidas: batidasDasEtapas(e.parametros, s(e.quadros[0]), s(e.quadros[1])) } : {}),
      // V30: passos e fases dos blocos do Sessão mudam a tela por dentro.
      ...(e.nivel !== 3 && batidasDoBloco(e.bloco, e.parametros, s(e.quadros[0]), s(e.quadros[1]), opcoes.movimento).length
        ? { batidas: batidasDoBloco(e.bloco, e.parametros, s(e.quadros[0]), s(e.quadros[1]), opcoes.movimento) }
        : {}),
    });
  }
  for (const x of plano.extras) {
    out.push({
      id: x.id,
      origem: 'extra',
      camada: 'ui-cena',
      // V22: no estilo com B-roll de história por frase (`gravacao.broll_por_frase`), cada plano
      // diferente é um recurso diferente: só repete o mesmo arquivo de B-roll.
      chave: opcoes.brollPorFrase && x.tipo === 'broll' && x.modo === 'tela_cheia' ? `extra:${x.modo}:${x.arquivo}` : `extra:${x.modo}`,
      inicio: s(x.quadros[0]),
      fim: s(x.quadros[1]),
      lugar: x.modo === 'sobreposto' ? x.zona ?? 'terco-superior' : x.modo === 'tela_cheia' ? 'tela-cheia' : `colagem`,
      grafico: true,
      virada: false,
      fala: x.descricao?.trim() || null,
      nota: x.descricao?.trim() || null,
    });
  }
  (plano.layout?.trechos ?? [])
    .filter((t) => !t.doEstilo)
    .forEach((t, i) => {
      out.push({
        id: `layout-${i + 1}-${t.layout}`,
        origem: 'layout',
        camada: 'camera',
        chave: `layout:${t.layout}`,
        inicio: s(t.quadros[0]),
        fim: s(t.quadros[1]),
        lugar: null,
        grafico: false,
        virada: false,
        fala: t.fala?.trim() || null,
        nota: t.nota?.trim() || null,
      });
    });
  (plano.looks ?? []).forEach((t, i) => {
    out.push({
      id: `look-${i + 1}-${t.look}`,
      origem: 'look',
      camada: 'cor',
      chave: `look:${t.look}`,
      inicio: s(t.quadros[0]),
      fim: s(t.quadros[1]),
      lugar: null,
      grafico: false,
      virada: false,
      fala: t.fala?.trim() || null,
      nota: t.nota?.trim() || null,
    });
  });
  return out.sort((a, b) => a.inicio - b.inicio || a.id.localeCompare(b.id));
}

/** Segmento de layout resolvido (o `PlanoLayout` da composição), só o que a regra usa. */
export type SegmentoLayoutDensidade = { q0: number; q1: number; transicaoQ: number; estado: { layout: NomeLayout } };

/** Blocos que a composição tira fora da tela cheia, além do punch-in: transições na imagem (V11) e efeitos V07. */
const SO_TELA_CHEIA: readonly string[] = [...TRANSICOES_SO_TELA_CHEIA, ...BLOCOS_V07];

/**
 * Eventos que a composição tira por cair fora da tela cheia (num layout, ou na transição que volta
 * para a tela cheia): punch-in (`camera-fora-da-tela-cheia`), transições que mexem na imagem
 * (`transicao-fora-da-tela-cheia`) e efeitos de máscara (`efeito-fora-da-tela-cheia`), como no `compor`.
 */
export function camerasForaDaTelaCheia(
  eventos: readonly { id: string; camadaFinal: string; quadros: [number, number]; bloco?: string | null }[],
  segmentos: readonly SegmentoLayoutDensidade[] | null | undefined,
): Set<string> {
  const fora = (q0: number, q1: number) =>
    (segmentos ?? []).some((x) => (x.estado.layout !== 'tela-cheia' ? x.q0 < q1 && q0 < x.q1 : x.q0 < q1 && q0 < x.q0 + x.transicaoQ));
  const soTelaCheia = (e: { camadaFinal: string; bloco?: string | null }) => e.camadaFinal === 'camera' || (!!e.bloco && SO_TELA_CHEIA.includes(e.bloco));
  return new Set(eventos.filter((e) => soTelaCheia(e) && fora(e.quadros[0], e.quadros[1])).map((e) => e.id));
}

// ------------------------------------------------------------ análise

export type ResumoDensidade = {
  nivel: NivelDensidade;
  origem: MetaDensidade['origem'];
  meta: [number, number];
  duracaoS: number;
  eventos: number;
  /** Looks do plano (não contam para a meta nem para o parado). */
  looks: number;
  eventosPorMin: number;
  porCamada: Record<CamadaDensidade, number>;
  /** Fração de cada camada no total (0 a 1). */
  fracaoCamada: Record<CamadaDensidade, number>;
  maiorParadoS: number;
  /** Menor distância entre dois começos do mesmo bloco (s), ou null se nada se repete. */
  menorRepeticaoS: number | null;
  maxGraficosJuntos: number;
  semMotivo: string[];
};

export type ResultadoDensidade = { itens: ItemQa[]; resumo: ResumoDensidade };

const fmt = (t: number) => `${t.toFixed(2).replace('.', ',')} s`;
const num = (x: number, casas = 1) => x.toFixed(casas).replace('.', ',');

function ok(regra: string, mensagem: string, medidas?: Record<string, unknown>): ItemQa {
  return { id: regra, regra, categoria: 'ritmo', estado: 'ok', mensagem, ...(medidas ? { medidas } : {}) };
}

/**
 * Regras de densidade do plano (categoria `ritmo`, camada `plano`):
 * - `densidade-eventos`: eventos/min dentro da meta do nível;
 * - `densidade-parado`: trecho sem nenhum evento entrando ou saindo (nem item de cena entrando na
 *   sua palavra, as `marcas` do nível 3) acima do limite do nível; looks não contam;
 * - `densidade-repeticao`: o mesmo bloco (ou look, layout, modo de extra) de novo antes de N s;
 * - `densidade-poluido`: gráficos demais juntos ou entradas amontoadas;
 * - `densidade-mesmo-lugar`: gráficos seguidos sempre no mesmo lugar da tela;
 * - `densidade-respiro`: nada novo logo depois de uma virada;
 * - `densidade-sem-motivo`: evento sem `fala` ou sem `nota` (densidade não é enfeite).
 */
/**
 * `opcoes.pausas` (V30, Sessão com `movimento.respiracao`): as pausas que o corte manteve
 * (`pausasPreservadas`); o tempo delas não conta como "parado" (o respiro é intencional).
 */
export function analisarDensidade(eventos: readonly EventoDensidade[], duracaoS: number, meta: MetaDensidade, opcoes: { pausas?: readonly [number, number][] } = {}): ResultadoDensidade {
  const L = LIMIARES_DENSIDADE;
  const itens: ItemQa[] = [];
  const ev = [...eventos].sort((a, b) => a.inicio - b.inicio);
  // V11, rodada 3: look é recurso raro (teto por vídeo) e não conta para a meta nem para o "parado".
  const contam = ev.filter((e) => e.origem !== 'look');
  const minutos = Math.max(duracaoS, 1e-6) / 60;
  const porMin = contam.length / minutos;
  const [mn, mx] = meta.eventosPorMin;
  const nomeNivel = `${meta.nivel}${meta.origem === 'plano' ? ' (do plano)' : ''}`;

  // Camadas.
  const porCamada = Object.fromEntries(CAMADAS_DENSIDADE.map((c) => [c, 0])) as Record<CamadaDensidade, number>;
  for (const e of contam) porCamada[e.camada]++;
  const fracaoCamada = Object.fromEntries(CAMADAS_DENSIDADE.map((c) => [c, contam.length ? arred(porCamada[c] / contam.length, 3) : 0])) as Record<CamadaDensidade, number>;
  const camadasTxt = CAMADAS_DENSIDADE.map((c) => `${NOME_CAMADA[c]} ${porCamada[c]}`).join(', ');

  // Eventos por minuto.
  if (porMin < mn - 1e-9 || porMin > mx + 1e-9) {
    const abaixo = porMin < mn;
    const falha = abaixo ? porMin < mn * (1 - L.foraDaFaixaFalha) : porMin > mx * (1 + L.foraDaFaixaFalha);
    itens.push({
      id: 'densidade-eventos', regra: 'densidade-eventos', categoria: 'ritmo', estado: falha ? 'falha' : 'aviso', camada: 'plano', inicio: 0, fim: arred(duracaoS),
      mensagem: `${num(porMin)} eventos visuais por minuto (${contam.length} em ${fmt(duracaoS)}, sem contar os looks); a meta do ritmo ${nomeNivel} é de ${mn} a ${mx} por minuto.`,
      dica: abaixo
        ? 'Ache mais momentos na fala que merecem ilustração (números, nomes, listas, viradas, perguntas, ênfases) e ponha um evento ligado a cada um. Não espalhe efeitos sem motivo.'
        : 'Tire os eventos com o motivo mais fraco (a frase menos importante) ou junte dois eventos da mesma ideia num só.',
      medidas: { eventos: contam.length, eventosPorMin: arred(porMin, 2), meta: [mn, mx], nivel: meta.nivel, porCamada },
    });
  } else {
    itens.push(ok('densidade-eventos', `${num(porMin)} eventos visuais por minuto (${contam.length}: ${camadasTxt}; looks não contam); meta do ritmo ${nomeNivel}: ${mn} a ${mx}.`, { eventos: contam.length, eventosPorMin: arred(porMin, 2), meta: [mn, mx], nivel: meta.nivel, porCamada }));
  }

  // Parado: trechos sem nenhum evento começando (nem item de cena entrando na sua palavra).
  // A entrada e a saída de um evento mudam a tela (V11, rodada 3: a saída também conta).
  const marcas = [0, ...contam.flatMap((e) => [e.inicio, e.fim, ...(e.batidas ?? [])]), duracaoS].sort((a, b) => a - b);
  let maiorParado = 0;
  const parados: ItemQa[] = [];
  for (let i = 1; i < marcas.length; i++) {
    const a = marcas[i - 1]!;
    const b = marcas[i]!;
    const pausa = (opcoes.pausas ?? []).reduce((acc, [x, y]) => acc + Math.max(0, Math.min(b, y) - Math.max(a, x)), 0);
    const d = b - a - pausa;
    maiorParado = Math.max(maiorParado, d);
    if (d > meta.paradoMaxS + 1e-6) {
      const falha = d > meta.paradoMaxS * 2 + 1e-6;
      parados.push({
        id: `densidade-parado@${arred(a)}`, regra: 'densidade-parado', categoria: 'ritmo', estado: falha ? 'falha' : 'aviso', camada: 'plano',
        t: arred((a + b) / 2), inicio: arred(a), fim: arred(b),
        mensagem: `Trecho parado: ${num(d)} s sem nenhum evento visual novo, de ${fmt(a)} a ${fmt(b)} (no ritmo ${meta.nivel}, até ${num(meta.paradoMaxS)} s).`,
        dica: 'Leia a fala desse trecho e ache o que ilustrar (um número, um nome, uma lista, uma pergunta, uma ênfase). Câmera (punch-in, layout) e cor (look) também valem, sempre com a frase que pede.',
        medidas: { duracaoS: arred(d, 2), limiteS: meta.paradoMaxS, ...(pausa > 0 ? { pausasS: arred(pausa, 2) } : {}) },
      });
    }
  }
  itens.push(...(parados.length ? parados : [ok('densidade-parado', `Nenhum trecho parado (o maior tem ${num(maiorParado)} s; limite ${num(meta.paradoMaxS)} s).`, { maiorS: arred(maiorParado, 2), limiteS: meta.paradoMaxS })]));

  // Repetição do mesmo bloco.
  const porChave = new Map<string, EventoDensidade[]>();
  for (const e of ev) porChave.set(e.chave, [...(porChave.get(e.chave) ?? []), e]);
  let menorRep: number | null = null;
  const repeticoes: ItemQa[] = [];
  for (const [chave, lista] of porChave) {
    for (let i = 1; i < lista.length; i++) {
      const a = lista[i - 1]!;
      const b = lista[i]!;
      const d = b.inicio - a.inicio;
      menorRep = menorRep === null ? d : Math.min(menorRep, d);
      if (d < meta.repeticaoMinS - 1e-6) {
        const falha = d < meta.repeticaoMinS / 2 - 1e-6;
        const nome = chave.replace(/^[a-z]+:/, '');
        repeticoes.push({
          id: `densidade-repeticao@${arred(b.inicio)}`, regra: 'densidade-repeticao', categoria: 'ritmo', estado: falha ? 'falha' : 'aviso', camada: 'plano',
          t: arred(b.inicio), inicio: arred(a.inicio), fim: arred(b.fim), instancia: b.id,
          mensagem: `"${nome}" se repete em ${num(d)} s (${a.id} em ${fmt(a.inicio)} e ${b.id} em ${fmt(b.inicio)}); no ritmo ${meta.nivel}, o mesmo recurso só volta depois de ${num(meta.repeticaoMinS, 0)} s.`,
          dica: 'Troque um dos dois por outro recurso que ilustre a mesma frase (outro bloco de texto, outra camada: câmera, cor, UI ou cena), ou afaste os dois.',
          medidas: { chave, distanciaS: arred(d, 2), minimoS: meta.repeticaoMinS, eventos: [a.id, b.id] },
        });
      }
    }
  }
  itens.push(...(repeticoes.length ? repeticoes : [ok('densidade-repeticao', menorRep === null ? 'Nenhum recurso repetido.' : `Nenhum recurso repetido antes de ${num(meta.repeticaoMinS, 0)} s (a menor distância é ${num(menorRep)} s).`, { menorS: menorRep === null ? null : arred(menorRep, 2), minimoS: meta.repeticaoMinS })]));

  // Poluído: gráficos demais juntos e entradas amontoadas.
  const graficos = ev.filter((e) => e.grafico);
  const pontos = [...new Set(graficos.flatMap((e) => [e.inicio, e.fim]))].sort((a, b) => a - b);
  let maxJuntos = 0;
  const trechosJuntos: { a: number; b: number; ids: string[] }[] = [];
  for (let i = 1; i < pontos.length; i++) {
    const a = pontos[i - 1]!;
    const b = pontos[i]!;
    const meio = (a + b) / 2;
    const ativos = graficos.filter((e) => e.inicio <= meio && e.fim > meio).map((e) => e.id);
    maxJuntos = Math.max(maxJuntos, ativos.length);
    const u = trechosJuntos.at(-1);
    if (ativos.length >= 2) {
      if (u && Math.abs(u.b - a) < 1e-6 && u.ids.length === ativos.length && u.ids.every((x) => ativos.includes(x))) u.b = b;
      else trechosJuntos.push({ a, b, ids: ativos });
    }
  }
  const poluidos: ItemQa[] = [];
  for (const t of trechosJuntos) {
    const d = t.b - t.a;
    const falha = t.ids.length >= L.graficosJuntosFalha && d > L.poluidoMinS + 1e-6;
    const aviso = !falha && (t.ids.length >= L.graficosJuntosFalha || d > L.doisGraficosAvisoS + 1e-6);
    if (!falha && !aviso) continue;
    poluidos.push({
      id: `densidade-poluido@${arred(t.a)}`, regra: 'densidade-poluido', categoria: 'ritmo', estado: falha ? 'falha' : 'aviso', camada: 'plano',
      t: arred((t.a + t.b) / 2), inicio: arred(t.a), fim: arred(t.b), instancia: t.ids[0],
      mensagem: `Trecho poluído: ${t.ids.length} gráficos ao mesmo tempo por ${num(d)} s (${t.ids.join(', ')}), de ${fmt(t.a)} a ${fmt(t.b)}.`,
      dica: 'Um gráfico por vez: termine um antes do outro começar. Para manter o ritmo, troque um deles por câmera (punch-in, layout) ou cor (look) da mesma frase.',
      medidas: { graficos: t.ids, duracaoS: arred(d, 2) },
    });
  }
  let fimJanelaAnterior = -Infinity;
  for (let i = 0; i < ev.length; i++) {
    const janela = ev.filter((e) => e.inicio >= ev[i]!.inicio && e.inicio < ev[i]!.inicio + L.janelaEntradasS);
    if (janela.length >= L.entradasJuntas && ev[i]!.inicio >= fimJanelaAnterior) {
      fimJanelaAnterior = ev[i]!.inicio + L.janelaEntradasS;
      poluidos.push({
        id: `densidade-entradas@${arred(ev[i]!.inicio)}`, regra: 'densidade-poluido', categoria: 'ritmo', estado: 'aviso', camada: 'plano',
        t: arred(ev[i]!.inicio), inicio: arred(ev[i]!.inicio), fim: arred(ev[i]!.inicio + L.janelaEntradasS), instancia: ev[i]!.id,
        mensagem: `${janela.length} eventos começam em menos de ${num(L.janelaEntradasS)} s (${janela.map((e) => e.id).join(', ')}), a partir de ${fmt(ev[i]!.inicio)}.`,
        dica: 'Espalhe as entradas pelas palavras da frase (cada uma na palavra que ela ilustra) ou tire uma.',
        medidas: { entradas: janela.map((e) => e.id) },
      });
    }
  }
  poluidos.sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0));
  itens.push(...(poluidos.length ? poluidos : [ok('densidade-poluido', `Nada poluído (no máximo ${maxJuntos} gráfico(s) ao mesmo tempo).`, { maxGraficosJuntos: maxJuntos })]));

  // Mesmo lugar da tela, seguidos.
  const lugares: ItemQa[] = [];
  // A área livre de um layout (tela dividida, janela) é o palco dos gráficos (R1): lá eles trocam
  // no mesmo lugar de propósito. A regra vale para os gráficos por cima da pessoa.
  const comLugar = graficos.filter((e) => e.lugar && !e.lugar.startsWith('area-livre'));
  for (let i = 0; i + L.mesmoLugarSeguidos <= comLugar.length; i++) {
    const seq = comLugar.slice(i, i + L.mesmoLugarSeguidos);
    if (seq.every((e) => e.lugar === seq[0]!.lugar) && seq.at(-1)!.inicio - seq[0]!.inicio <= L.mesmoLugarJanelaS) {
      if (lugares.length && (lugares.at(-1)!.fim ?? 0) > seq[0]!.inicio) continue;
      lugares.push({
        id: `densidade-mesmo-lugar@${arred(seq[0]!.inicio)}`, regra: 'densidade-mesmo-lugar', categoria: 'ritmo', estado: 'aviso', camada: 'plano',
        t: arred(seq[0]!.inicio), inicio: arred(seq[0]!.inicio), fim: arred(seq.at(-1)!.fim), instancia: seq[0]!.id,
        mensagem: `${L.mesmoLugarSeguidos} gráficos seguidos no mesmo lugar (${seq[0]!.lugar}): ${seq.map((e) => e.id).join(', ')}.`,
        dica: 'Alterne o lado da tela: outra zona (centro, acima da legenda, ancorado no rosto, área livre de um layout) ou o lado do callout.',
        medidas: { lugar: seq[0]!.lugar, eventos: seq.map((e) => e.id) },
      });
    }
  }
  itens.push(...(lugares.length ? lugares : [ok('densidade-mesmo-lugar', 'Os gráficos alternam o lugar da tela.')]));

  // Respiro depois das viradas.
  const respiros: ItemQa[] = [];
  for (const v of ev.filter((e) => e.virada)) {
    const limite = v.fim + meta.respiroViradaS;
    const invasores = ev.filter((e) => e !== v && e.grafico && e.inicio > v.inicio + L.juntoDaViradaS && e.inicio < limite - 1e-6);
    if (!invasores.length) continue;
    respiros.push({
      id: `densidade-respiro@${arred(v.inicio)}`, regra: 'densidade-respiro', categoria: 'ritmo', estado: 'aviso', camada: 'plano',
      t: arred(invasores[0]!.inicio), inicio: arred(v.inicio), fim: arred(limite), instancia: invasores[0]!.id,
      mensagem: `Sem respiro depois da virada ${v.id}: ${invasores.map((e) => e.id).join(', ')} começa antes de ${fmt(limite)} (${num(meta.respiroViradaS)} s depois do fim dela).`,
      dica: 'Deixe a virada assentar: comece o próximo gráfico um pouco depois, ou faça-o entrar junto com a virada.',
      medidas: { virada: v.id, eventos: invasores.map((e) => e.id), respiroS: meta.respiroViradaS },
    });
  }
  itens.push(...(respiros.length ? respiros : [ok('densidade-respiro', `Respiro depois das viradas (${ev.filter((e) => e.virada).length}).`)]));

  // Sem motivo: densidade não é enfeite.
  const semMotivo = ev.filter((e) => e.origem !== 'extra' && (!e.fala || !e.nota));
  for (const e of semMotivo) {
    itens.push({
      id: `densidade-sem-motivo@${e.id}`, regra: 'densidade-sem-motivo', categoria: 'ritmo', estado: 'aviso', camada: 'plano',
      t: arred(e.inicio), inicio: arred(e.inicio), fim: arred(e.fim), instancia: e.id,
      mensagem: `${e.id} não tem ${!e.fala && !e.nota ? '"fala" nem "nota"' : !e.fala ? '"fala"' : '"nota"'}: sem a frase e o motivo, o evento é enfeite.`,
      dica: 'Escreva no plano a frase que ele ilustra ("fala", como na transcrição) e por que este recurso ilustra esta frase ("nota"). Se não houver motivo, tire o evento.',
    });
  }
  if (!semMotivo.length) itens.push(ok('densidade-sem-motivo', `Todos os ${ev.length} eventos têm fala e motivo.`));

  return {
    itens,
    resumo: {
      nivel: meta.nivel,
      origem: meta.origem,
      meta: [mn, mx],
      duracaoS: arred(duracaoS, 3),
      eventos: contam.length,
      looks: ev.length - contam.length,
      eventosPorMin: arred(porMin, 2),
      porCamada,
      fracaoCamada,
      maiorParadoS: arred(maiorParado, 2),
      menorRepeticaoS: menorRep === null ? null : arred(menorRep, 2),
      maxGraficosJuntos: maxJuntos,
      semMotivo: semMotivo.map((e) => e.id),
    },
  };
}

/** Eventos visuais do plano para a variedade: o recurso de cada um (bloco ou padrão de cena) e a origem dele. */
export type EventoVariedade = { id: string; inicio: number; recurso: string; camera: boolean; origem?: string | null };

/** Teto da assinatura do estilo: no máximo 1 bloco dele a cada estes segundos (2 num vídeo de 1 min). */
export const ASSINATURA_A_CADA_S = 30;
/** Variedade mínima: tipos de recurso diferentes / eventos visuais (sem câmera), a partir de 6 eventos. */
export const VARIEDADE_MIN = 0.5;

/** Quantos blocos de assinatura do estilo cabem no vídeo. */
export function tetoAssinatura(duracaoS: number): number {
  return Math.max(1, Math.round(duracaoS / ASSINATURA_A_CADA_S));
}

/** Os eventos do plano para `analisarVariedade` (câmera, transição, ambiente e CTA não contam: são estrutura). */
export function eventosVariedade(plano: PlanoResolvido, catalogo: Pick<CatalogoMotion, 'blocos'>, descartados?: ReadonlySet<string>): EventoVariedade[] {
  const porId = new Map(catalogo.blocos.map((b) => [b.id, b]));
  return plano.eventos
    .filter((e) => !descartados?.has(e.id))
    .map((e) => {
      const def = e.bloco ? porId.get(e.bloco) ?? null : null;
      const recurso = e.bloco ?? (e.padrao ? `cena:${e.padrao}` : `cena:${e.id}`);
      // Câmera, transição, ambiente e CTA são estrutura do vídeo, não explicação: ficam fora da
      // variedade e do teto da assinatura (o carimbo do Prontuário no começo e no fim, a faixa de cotações).
      const camera = e.camadaFinal === 'camera' || ['enquadramento', 'transicao', 'overlay_ambiente', 'cta'].includes(def?.funcao ?? '');
      return { id: e.id, inicio: s(e.quadros[0]), recurso, camera, origem: def?.estilo_origem ?? null };
    })
    .sort((a, b) => a.inicio - b.inicio);
}

/**
 * O estilo é acabamento, não cardápio (2026-12-09). Duas regras de aviso, camada `plano`:
 * - `densidade-variedade`: com 6 ou mais eventos visuais, poucos tipos de recurso (o mesmo bloco
 *   repetido no vídeo inteiro): troque alguns por outros blocos do catálogo, que entram com o
 *   acabamento do estilo;
 * - `assinatura-excesso`: os blocos desenhados para o estilo ativo (`estilo_origem`) passam do teto
 *   (1 a cada 30 s, `tetoAssinatura`): a assinatura é marca, não resposta padrão.
 */
export function analisarVariedade(eventos: readonly EventoVariedade[], duracaoS: number, estilo: string | null): ItemQa[] {
  const itens: ItemQa[] = [];
  const visuais = eventos.filter((e) => !e.camera);
  const tipos = new Map<string, number>();
  for (const e of visuais) tipos.set(e.recurso, (tipos.get(e.recurso) ?? 0) + 1);
  const fracao = visuais.length ? tipos.size / visuais.length : 1;
  if (visuais.length >= 6 && fracao < VARIEDADE_MIN) {
    const repetidos = [...tipos].filter(([, n]) => n >= 3).sort((a, b) => b[1] - a[1]).map(([r, n]) => `${r} (${n}×)`);
    itens.push({
      id: 'densidade-variedade', regra: 'densidade-variedade', categoria: 'ritmo', estado: 'aviso', camada: 'plano',
      mensagem: `Pouca variedade: ${tipos.size} tipo(s) de recurso em ${visuais.length} eventos visuais${repetidos.length ? `; repetidos: ${repetidos.join(', ')}` : ''}.`,
      dica: 'Troque alguns pelo bloco que melhor conta a frase (ficha, contador, lista, cena desenhada, interface...). Qualquer bloco do catálogo entra com o acabamento do estilo.',
      medidas: { tipos: tipos.size, eventos: visuais.length, fracao: arred(fracao, 2), minimo: VARIEDADE_MIN },
    });
  } else {
    itens.push(ok('densidade-variedade', `${tipos.size} tipo(s) de recurso em ${visuais.length} eventos visuais.`, { tipos: tipos.size, eventos: visuais.length }));
  }
  if (estilo) {
    const assin = visuais.filter((e) => e.origem === estilo);
    const tetoFinal = tetoAssinatura(duracaoS);
    if (assin.length > tetoFinal) {
      itens.push({
        id: 'assinatura-excesso', regra: 'assinatura-excesso', categoria: 'ritmo', estado: 'aviso', camada: 'plano', t: arred(assin[tetoFinal]!.inicio, 2),
        mensagem: `${assin.length} blocos de assinatura do estilo ${estilo} (${[...new Set(assin.map((e) => e.recurso))].join(', ')}) em ${num(duracaoS, 0)} s; o teto é ${tetoFinal}.`,
        dica: 'Guarde a assinatura para os momentos mais fortes e use outros blocos do catálogo no resto: eles entram com o acabamento do estilo.',
        medidas: { assinatura: assin.length, teto: tetoFinal, eventos: assin.map((e) => e.id) },
      });
    } else {
      itens.push(ok('assinatura-excesso', `${assin.length} bloco(s) de assinatura do estilo (teto ${tetoFinal}).`, { assinatura: assin.length, teto: tetoFinal }));
    }
  }
  return itens;
}


// ------------------------------------------------------------ faixa da linha do tempo

const LETRA: Record<CamadaDensidade, string> = { texto: 'T', camera: 'C', cor: 'K', 'ui-cena': 'U' };

/**
 * Faixa em texto, um caractere por segundo e uma linha por camada: a letra da camada
 * onde um evento começa naquele segundo (o número, se mais de um), `=` enquanto um
 * evento continua, `.` vazio.
 */
export function faixaTexto(eventos: readonly EventoDensidade[], duracaoS: number): string {
  const n = Math.ceil(duracaoS - 1e-6);
  const regua = Array.from({ length: n }, (_, i) => (i % 10 === 0 ? String((i / 10) % 10) : ' ')).join('');
  const linhas = [`${'seg'.padEnd(8)}|${regua}|`];
  for (const c of CAMADAS_DENSIDADE) {
    const cel: string[] = [];
    for (let i = 0; i < n; i++) {
      const comeca = eventos.filter((e) => e.camada === c && e.inicio >= i && e.inicio < i + 1).length;
      const ativo = eventos.some((e) => e.camada === c && e.inicio < i + 1 && e.fim > i);
      cel.push(comeca > 1 ? String(Math.min(9, comeca)) : comeca === 1 ? LETRA[c] : ativo ? '=' : '.');
    }
    linhas.push(`${c.padEnd(8)}|${cel.join('')}|`);
  }
  return linhas.join('\n');
}

const COR_CAMADA: Record<CamadaDensidade, Cor> = { texto: [255, 196, 0], camera: [70, 170, 255], cor: [235, 80, 160], 'ui-cena': [80, 210, 120] };

/**
 * Faixa em imagem: uma linha por camada, cada evento como uma barra (mais clara no começo),
 * com o id curto; régua de segundos embaixo e o resumo no topo.
 */
export function faixaImagem(eventos: readonly EventoDensidade[], duracaoS: number, titulo: string, pxPorS = 36): ImagemRgb {
  const margemEsq = 150;
  const linhaH = 74;
  const topo = 46;
  const largura = Math.ceil(margemEsq + duracaoS * pxPorS + 20);
  const altura = topo + CAMADAS_DENSIDADE.length * linhaH + 40;
  const img = criarImagem(largura, altura, [16, 16, 22]);
  desenharTexto(img, titulo.toUpperCase(), 10, 12, 2, [235, 235, 235]);
  const x = (t: number) => Math.round(margemEsq + t * pxPorS);
  // Grade de segundos.
  for (let i = 0; i <= Math.ceil(duracaoS); i++) {
    const cor: Cor = i % 5 === 0 ? [70, 70, 84] : [38, 38, 48];
    pintarRetangulo(img, x(i), topo, 1, CAMADAS_DENSIDADE.length * linhaH, cor);
    if (i % 5 === 0) desenharTexto(img, String(i), x(i) - medirTexto(String(i), 2).largura / 2, topo + CAMADAS_DENSIDADE.length * linhaH + 10, 2, [170, 170, 180]);
  }
  CAMADAS_DENSIDADE.forEach((c, k) => {
    const y0 = topo + k * linhaH;
    pintarRetangulo(img, 0, y0 + linhaH - 1, largura, 1, [50, 50, 62]);
    desenharTexto(img, NOME_CAMADA[c].toUpperCase().replace('Â', 'A'), 8, y0 + linhaH / 2 - 7, 2, COR_CAMADA[c]);
    // Sub-faixas para eventos sobrepostos da mesma camada.
    const lista = eventos.filter((e) => e.camada === c).sort((a, b) => a.inicio - b.inicio);
    const fimTrilha: number[] = [];
    for (const e of lista) {
      let tr = fimTrilha.findIndex((f) => f <= e.inicio + 1e-6);
      if (tr < 0) {
        tr = fimTrilha.length;
        fimTrilha.push(0);
      }
      fimTrilha[tr] = e.fim;
      const subH = 22;
      const yy = y0 + 6 + (tr % 3) * (subH + 2);
      const x0 = x(e.inicio);
      const w = Math.max(3, x(e.fim) - x0);
      pintarRetangulo(img, x0, yy, w, subH, COR_CAMADA[c], 0.45);
      pintarRetangulo(img, x0, yy, 3, subH, COR_CAMADA[c]);
      const rotulo = e.id.replace(/^[a-z]?\d+-/, '').toUpperCase();
      const cabe = Math.floor((w - 6) / 6);
      if (cabe >= 2) desenharTexto(img, rotulo.slice(0, cabe), x0 + 5, yy + 4, 1, [255, 255, 255]);
    }
  });
  return img;
}
