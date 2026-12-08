// Explicação contínua (V19): uma cena de nível 3 que acompanha várias frases seguidas e muda de
// estado em cada uma (`etapas[]` no evento, padrão `explicacao-continua`).
//
// - `conferirEtapas`: as regras do plano (até 8 etapas, cada uma com a sua fala, ouvida no trecho
//   dela; em ordem e dentro do evento; um estado que muda algo visível; ilustrações do catálogo).
// - `tempoDasEtapas` e `parametroEtapas`: o quadro da âncora de cada etapa (as `marcas` que o
//   `cena criar` calcula) e o JSON que a cena recebe no parâmetro `etapas`.
// - `layoutDaCena`: o trecho de layout que a cena abre sozinha (metade-inferior com a pessoa num
//   card arredondado embaixo), do início da 1ª etapa ao fim da última.
// - `analisarCenasContinuas`: a regra de ritmo `explicacao-continua` (teto de 20 s, 2 por ~60 s,
//   respiro de 1 s depois), `cena-continua-sem-fala` e o `densidade-parado` medido dentro da cena
//   (alguma mudança a cada 3 s no máximo). Quem cumpre a regra sai da conta do `motion-pesado`.
//
// Tudo é puro (sem Chrome nem ffmpeg).

import type { EventoResolvido, PalavraFalada } from './decupagem.ts';
import { conferirFala, FALA_MIN_FRACAO } from './decupagem.ts';
import type { TrechoLayoutResolvido } from './layout.ts';
import { normalizarPalavra, palavrasSignificativas } from './legenda.ts';
import type { ItemQa } from './qa.ts';

export const PADRAO_EXPLICACAO_CONTINUA = 'explicacao-continua';

/** Limites da regra `explicacao-continua` (V19; decisões provisórias em docs/v2/tickets/V19). */
export const LIMITES_CONTINUA = {
  /** Etapas por cena. */
  maxEtapas: 8,
  minEtapas: 2,
  /** Cada etapa muda algo visível em até isto (sem tela parada dentro da cena). */
  paradoMaxS: 3,
  /** Teto de uma cena contínua. */
  maxDuracaoS: 20,
  /** Cenas contínuas por janela de `janelaS`. */
  maxPorJanela: 2,
  janelaS: 60,
  /** Respiro depois da cena (só a pessoa e a legenda), a não ser que o próximo seja tela cheia. */
  respiroS: 1,
} as const;

export type EtapaPlano = {
  fala?: string;
  inicio: number;
  ancora?: string;
  estado: Record<string, unknown>;
  nota?: string;
};

type EventoComEtapas = { id: string; inicio: number; fim: number; nivel: number; padrao?: string; etapas?: EtapaPlano[]; parametros: Record<string, unknown>; fala?: string; nota?: string };

export const ehCenaContinua = (e: { etapas?: unknown; nivel?: number }): boolean => Array.isArray(e.etapas) && e.etapas.length > 0;

const FPS = 30;
const Q = 1 / FPS;
const fmt = (t: number) => `${t.toFixed(2).replace('.', ',')} s`;
const arred = (x: number, casas = 2) => Math.round(x * 10 ** casas) / 10 ** casas;

/** Chaves do `estado` que a cena entende. */
export const CHAVES_ESTADO = ['ilustracao', 'opcoes', 'titulo', 'selo', 'contador', 'destacar', 'rotulos', 'zoom'] as const;

export type ProblemaEtapa = { caminho: string; codigo: 'obrigatorio' | 'valor' | 'intervalo' | 'referencia' | 'maximo'; mensagem: string };

/** Fim do trecho de fala da etapa k: o início da próxima, ou o fim do evento. */
export function fimDaEtapa(ev: Pick<EventoComEtapas, 'fim' | 'etapas'>, k: number): number {
  const prox = ev.etapas?.[k + 1];
  return prox ? prox.inicio : ev.fim;
}

/**
 * As regras do plano para as etapas (o `cena validar` e o `compor` recusam o evento com problema):
 * nível 3 e padrão `explicacao-continua`; cada etapa com `fala` (cena-continua-sem-fala), ouvida
 * no trecho dela; em ordem e dentro do evento; estado com alguma chave conhecida; ilustração do catálogo.
 */
export function conferirEtapas(ev: EventoComEtapas, c: string, ctx: { palavras?: readonly PalavraFalada[]; ilustracoes: readonly string[] }): ProblemaEtapa[] {
  const out: ProblemaEtapa[] = [];
  const etapas = ev.etapas ?? [];
  if (!etapas.length) return out;
  if (ev.nivel !== 3) out.push({ caminho: `${c}.etapas`, codigo: 'valor', mensagem: `\`${c}\` (${ev.id}): "etapas" só vale numa cena de nível 3 (padrão ${PADRAO_EXPLICACAO_CONTINUA}).` });
  if (ev.padrao && ev.padrao !== PADRAO_EXPLICACAO_CONTINUA) out.push({ caminho: `${c}.padrao`, codigo: 'valor', mensagem: `\`${c}\` (${ev.id}): uma cena com "etapas" usa o padrão ${PADRAO_EXPLICACAO_CONTINUA} (recebido: ${ev.padrao}).` });
  if (etapas.length > LIMITES_CONTINUA.maxEtapas) out.push({ caminho: `${c}.etapas`, codigo: 'maximo', mensagem: `\`${c}\` (${ev.id}) tem ${etapas.length} etapas; o máximo é ${LIMITES_CONTINUA.maxEtapas}. Junte frases do mesmo estado ou divida em duas cenas.` });
  let ant = -Infinity;
  etapas.forEach((et, k) => {
    const ce = `${c}.etapas[${k}]`;
    if (!String(et.fala ?? '').trim()) {
      out.push({ caminho: `${ce}.fala`, codigo: 'obrigatorio', mensagem: `cena-continua-sem-fala: a etapa ${k + 1} de \`${c}\` (${ev.id}) não tem "fala". Toda etapa nasce de uma frase (como está na transcrição, entre o início dela e o da próxima).` });
    } else if (ctx.palavras) {
      const f = conferirFala(String(et.fala), ctx.palavras, et.inicio, fimDaEtapa(ev, k));
      if (f.fracao < FALA_MIN_FRACAO) {
        out.push({ caminho: `${ce}.fala`, codigo: 'valor', mensagem: `\`${ce}\` (${ev.id}): a fala "${et.fala}" não é a que se ouve de ${fmt(et.inicio)} a ${fmt(fimDaEtapa(ev, k))} ("${f.ouvido}"); faltam ${f.faltando.join(', ')}. Ajuste o início da etapa ou a fala.` });
      }
    }
    if (et.inicio < ev.inicio - Q / 2 || et.inicio >= ev.fim) out.push({ caminho: `${ce}.inicio`, codigo: 'intervalo', mensagem: `\`${ce}\` (${ev.id}) começa em ${fmt(et.inicio)}, fora do evento (${fmt(ev.inicio)} a ${fmt(ev.fim)}).` });
    if (et.inicio < ant + Q - 1e-6) out.push({ caminho: `${ce}.inicio`, codigo: 'intervalo', mensagem: `\`${ce}\` (${ev.id}) começa em ${fmt(et.inicio)}, antes da etapa anterior terminar de começar (${fmt(ant)}): as etapas vêm em ordem.` });
    ant = et.inicio;
    const estado = et.estado && typeof et.estado === 'object' ? et.estado : {};
    const chaves = Object.keys(estado).filter((x) => (CHAVES_ESTADO as readonly string[]).includes(x));
    const estranhas = Object.keys(estado).filter((x) => !(CHAVES_ESTADO as readonly string[]).includes(x));
    if (!chaves.length) out.push({ caminho: `${ce}.estado`, codigo: 'valor', mensagem: `\`${ce}\` (${ev.id}) não muda nada na tela: o "estado" precisa de ${CHAVES_ESTADO.join(', ')}.` });
    if (estranhas.length) out.push({ caminho: `${ce}.estado`, codigo: 'valor', mensagem: `\`${ce}\` (${ev.id}): o estado não conhece ${estranhas.map((x) => `"${x}"`).join(', ')} (vale: ${CHAVES_ESTADO.join(', ')}).` });
    if (typeof estado.ilustracao === 'string' && estado.ilustracao && !ctx.ilustracoes.includes(estado.ilustracao)) {
      out.push({ caminho: `${ce}.estado.ilustracao`, codigo: 'referencia', mensagem: `\`${ce}\` (${ev.id}): a ilustração "${estado.ilustracao}" não existe (${ctx.ilustracoes.join(', ')}).` });
    }
    const cont = estado.contador as Record<string, unknown> | null | undefined;
    if (cont && (typeof cont !== 'object' || !Number.isFinite(Number(cont.ate)))) out.push({ caminho: `${ce}.estado.contador`, codigo: 'valor', mensagem: `\`${ce}\` (${ev.id}): o contador precisa de "ate" (o número da fala).` });
  });
  if (etapas[0] && Math.abs(etapas[0].inicio - ev.inicio) > 1 + 1e-6) {
    out.push({ caminho: `${c}.etapas[0].inicio`, codigo: 'intervalo', mensagem: `\`${c}\` (${ev.id}): a 1ª etapa começa ${fmt(etapas[0].inicio - ev.inicio)} depois do evento; o painel abre vazio. Comece o evento na 1ª etapa.` });
  }
  return out;
}

/**
 * A palavra da âncora da etapa: `ancora`, ou a primeira palavra significativa da fala. Na 1ª etapa,
 * sem `ancora`, a primeira palavra da fala: o painel abre com o primeiro estado já montado (abrir o
 * painel vazio e esperar a palavra deixa a área livre sem conteúdo, `layout-area-vazia`).
 */
export function ancoraDaEtapa(et: Pick<EtapaPlano, 'fala' | 'ancora'>, indice = 1): string {
  if (et.ancora?.trim()) return et.ancora.trim();
  if (indice === 0) return String(et.fala ?? '').trim().split(/\s+/)[0] ?? '';
  const sig = palavrasSignificativas(String(et.fala ?? ''));
  return sig[0] ?? String(et.fala ?? '').trim().split(/\s+/)[0] ?? '';
}

/**
 * Quadro da âncora de cada etapa (s desde o começo da cena): a palavra da âncora ouvida no trecho
 * da etapa (com 0,3 s de folga antes), um pouco antes de ela começar (o olho chega antes do ouvido).
 * Âncora não ouvida: o início da etapa.
 */
export function marcasDasEtapas(ev: EventoComEtapas, palavras: readonly PalavraFalada[], antecipaS = 0.05): { marcas: number[]; faltando: string[]; achadas: { etapa: number; ancora: string; palavra: string; t: number }[] } {
  const marcas: number[] = [];
  const faltando: string[] = [];
  const achadas: { etapa: number; ancora: string; palavra: string; t: number }[] = [];
  const noQ = (t: number) => Math.round(t * FPS) / FPS;
  let ant = -Q;
  (ev.etapas ?? []).forEach((et, k) => {
    const a = ancoraDaEtapa(et, k);
    const alvo = normalizarPalavra(a.split(/\s+/)[0] ?? '');
    const fim = fimDaEtapa(ev, k);
    const janela = palavras.filter((p) => p.inicio >= et.inicio - 0.3 && p.inicio < fim);
    const p = janela.find((x) => {
      const n = normalizarPalavra(x.texto);
      return !!alvo && (n === alvo || (alvo.length >= 4 && n.startsWith(alvo)));
    });
    let t: number;
    if (p) {
      t = noQ(Math.max(0, p.inicio - ev.inicio - antecipaS));
      achadas.push({ etapa: k, ancora: a, palavra: p.texto, t });
    } else {
      faltando.push(`${k + 1}: ${a}`);
      t = noQ(Math.max(0, et.inicio - ev.inicio));
    }
    t = Math.max(t, noQ(ant + Q));
    marcas.push(Number(t.toFixed(3)));
    ant = t;
  });
  return { marcas, faltando, achadas };
}

/** Instantes (s desde o começo da cena) em que cada etapa entra: as `marcas` do plano, se batem em número; senão o início de cada etapa. */
export function tempoDasEtapas(ev: Pick<EventoComEtapas, 'inicio' | 'fim' | 'etapas' | 'parametros'>): number[] {
  const etapas = ev.etapas ?? [];
  const m = ev.parametros?.marcas;
  const lista = (Array.isArray(m) ? m : typeof m === 'string' ? m.split(/[\n,;]+/) : []).map((x) => Number(typeof x === 'string' ? x.trim() : x)).filter((x) => Number.isFinite(x));
  const usar = lista.length === etapas.length;
  return etapas.map((et, k) => Number(Math.max(0, usar ? lista[k]! : et.inicio - ev.inicio).toFixed(3)));
}

/** O parâmetro `etapas` da cena: JSON com o instante e o estado de cada etapa. */
export function parametroEtapas(ev: Pick<EventoComEtapas, 'inicio' | 'fim' | 'etapas' | 'parametros'>): string {
  const ts = tempoDasEtapas(ev);
  return JSON.stringify((ev.etapas ?? []).map((et, k) => ({ t: ts[k], estado: et.estado ?? {} })));
}

/**
 * O layout que a cena contínua abre sozinha (V19): metade-inferior com a pessoa num card
 * arredondado embaixo, do início do evento (1ª etapa) ao fim dele (última etapa). Conta como o
 * layout do estilo (`doEstilo`): não é evento de densidade nem pede SFX, e um trecho de layout do
 * plano que cruze a cena vence.
 */
export function layoutDaCena(ev: Pick<EventoComEtapas, 'id' | 'inicio' | 'fim' | 'fala'>, quadros: [number, number]): TrechoLayoutResolvido & { daCena: string } {
  return {
    inicio: ev.inicio,
    fim: ev.fim,
    layout: 'metade-inferior',
    cartao: true,
    transicao: 'animada',
    fala: ev.fala,
    nota: `Explicação contínua ${ev.id}: o painel fica em cima e a pessoa num card embaixo, da 1ª à última etapa.`,
    quadros,
    doEstilo: true,
    daCena: ev.id,
  };
}

// ------------------------------------------------------------ ritmo e QA

/** Duração da contagem de um contador que entra em `ta` numa etapa que vai até `fim` (a mesma conta de continua.js). */
export function duracaoContagem(ta: number, fim: number): number {
  return Math.max(0.5, Math.min(1.6, (fim - ta) * 0.55));
}

export type MedidaContinua = {
  id: string;
  inicio: number;
  fim: number;
  duracaoS: number;
  etapas: number;
  semFala: number[];
  /** Instantes (tempo editado) em que algo muda na cena: a entrada, cada etapa, o fim das contagens e a saída. */
  mudancas: number[];
  /** Trechos dentro da cena sem mudança por mais que `paradoMaxS`. */
  parados: [number, number][];
  /** Cumpre a regra (até 20 s, toda etapa com fala, nada parado): fora da conta do `motion-pesado`. */
  cumpre: boolean;
};

export function medirCenaContinua(e: Pick<EventoResolvido, 'id' | 'quadros' | 'etapas' | 'parametros' | 'inicio' | 'fim'>): MedidaContinua {
  const ini = e.quadros[0] / FPS;
  const fim = e.quadros[1] / FPS;
  const etapas = (e.etapas ?? []) as EtapaPlano[];
  const ts = tempoDasEtapas({ inicio: ini, fim, etapas, parametros: e.parametros }).map((t) => ini + t);
  const mudancas = [ini, ...ts, fim];
  etapas.forEach((et, k) => {
    const c = et.estado?.contador;
    if (c && typeof c === 'object') {
      const prox = k + 1 < ts.length ? ts[k + 1]! : fim;
      mudancas.push(ts[k]! + duracaoContagem(ts[k]!, prox));
    }
  });
  const ord = [...new Set(mudancas.map((t) => arred(t, 3)))].sort((a, b) => a - b);
  const parados: [number, number][] = [];
  for (let i = 1; i < ord.length; i++) if (ord[i]! - ord[i - 1]! > LIMITES_CONTINUA.paradoMaxS + 1e-6) parados.push([ord[i - 1]!, ord[i]!]);
  const semFala = etapas.map((et, k) => (String(et.fala ?? '').trim() ? -1 : k)).filter((k) => k >= 0);
  const duracaoS = fim - ini;
  return {
    id: e.id,
    inicio: ini,
    fim,
    duracaoS,
    etapas: etapas.length,
    semFala,
    mudancas: ord,
    parados,
    cumpre: duracaoS <= LIMITES_CONTINUA.maxDuracaoS + Q / 2 && !semFala.length && !parados.length && etapas.length >= LIMITES_CONTINUA.minEtapas,
  };
}

/** Evento visual para o respiro depois da cena: o que entra na tela, e se cobre a tela toda. */
export type EventoVizinho = { id: string; inicio: number; fim: number; telaCheia: boolean; leve: boolean };

/**
 * Regras da explicação contínua no QA (categoria `ritmo`, camada `plano`):
 * - `explicacao-continua`: teto de 20 s por cena (falha), no máximo 2 cenas contínuas a cada ~60 s
 *   (falha) e respiro de 1 s depois da cena (aviso), a não ser que o próximo cubra a tela toda;
 * - `cena-continua-sem-fala`: etapa sem fala (falha);
 * - `densidade-parado`: dentro da cena, mais de 3 s sem nenhuma mudança (aviso).
 */
export function analisarCenasContinuas(eventos: readonly Pick<EventoResolvido, 'id' | 'quadros' | 'etapas' | 'parametros' | 'inicio' | 'fim'>[], vizinhos: readonly EventoVizinho[]): ItemQa[] {
  const L = LIMITES_CONTINUA;
  const cenas = eventos.filter((e) => ehCenaContinua(e)).map(medirCenaContinua).sort((a, b) => a.inicio - b.inicio);
  const itens: ItemQa[] = [];
  if (!cenas.length) return itens;
  const base = (regra: string, estado: ItemQa['estado'], m: MedidaContinua, mensagem: string, extra: Partial<ItemQa> = {}): ItemQa => ({
    id: `${regra}@${m.id}${extra.t !== undefined ? `@${extra.t}` : ''}`,
    regra,
    categoria: 'ritmo',
    estado,
    camada: 'plano',
    instancia: m.id,
    inicio: arred(m.inicio),
    fim: arred(m.fim),
    mensagem,
    ...extra,
  });
  for (const m of cenas) {
    // Teto de duração.
    if (m.duracaoS > L.maxDuracaoS + Q / 2) {
      itens.push(base('explicacao-continua', 'falha', m, `A cena contínua ${m.id} dura ${fmt(m.duracaoS)}; o teto é ${L.maxDuracaoS} s.`, { dica: 'Divida a explicação em duas cenas (com um respiro de 1 s entre elas) ou tire as frases menos importantes.', medidas: { duracaoS: arred(m.duracaoS), maxS: L.maxDuracaoS } }));
    }
    // Etapas sem fala.
    if (m.semFala.length) {
      itens.push(base('cena-continua-sem-fala', 'falha', m, `A cena contínua ${m.id} tem etapa sem fala (${m.semFala.map((k) => k + 1).join(', ')}): toda etapa nasce de uma frase.`, { dica: 'Ponha em cada etapa a "fala" (a frase como está na transcrição) ou tire a etapa.', medidas: { etapas: m.semFala.map((k) => k + 1) } }));
    } else {
      itens.push(base('cena-continua-sem-fala', 'ok', m, `As ${m.etapas} etapas de ${m.id} têm fala.`));
    }
    // Parado dentro da cena.
    for (const [a, b] of m.parados) {
      itens.push({
        ...base('densidade-parado', 'aviso', m, `Dentro da cena contínua ${m.id}: ${String(arred(b - a, 1)).replace('.', ',')} s sem nenhuma mudança, de ${fmt(a)} a ${fmt(b)} (cada etapa muda algo visível em até ${L.paradoMaxS} s).`, { t: arred((a + b) / 2) }),
        inicio: arred(a),
        fim: arred(b),
        dica: 'Quebre a frase longa em duas etapas (cada uma muda algo: um rótulo, um destaque, o zoom) ou encurte o trecho.',
        medidas: { duracaoS: arred(b - a), limiteS: L.paradoMaxS },
      });
    }
    // Respiro depois.
    const prox = vizinhos.filter((x) => x.id !== m.id && !x.leve && x.inicio >= m.fim - 1e-6 && x.inicio < m.fim + L.respiroS - 1e-6).sort((a, b) => a.inicio - b.inicio)[0];
    if (prox && !prox.telaCheia) {
      itens.push(base('explicacao-continua', 'aviso', m, `Sem respiro depois da cena contínua ${m.id}: ${prox.id} entra ${String(arred(prox.inicio - m.fim, 2)).replace('.', ',')} s depois (mínimo ${L.respiroS} s só com a pessoa e a legenda, ou um corte para tela cheia).`, { t: arred(prox.inicio), dica: `Atrase ${prox.id} para ${fmt(m.fim + L.respiroS)} ou mais, ou troque-o por algo em tela cheia.`, medidas: { respiroS: arred(prox.inicio - m.fim), minimoS: L.respiroS, proximo: prox.id } }));
    }
  }
  // Até 2 cenas contínuas por ~60 s.
  for (let i = 0; i + L.maxPorJanela < cenas.length; i++) {
    const a = cenas[i]!;
    const b = cenas[i + L.maxPorJanela]!;
    if (b.inicio - a.inicio < L.janelaS - 1e-6) {
      itens.push(base('explicacao-continua', 'falha', b, `${L.maxPorJanela + 1} cenas contínuas em menos de ${L.janelaS} s (${cenas.slice(i, i + L.maxPorJanela + 1).map((x) => x.id).join(', ')}); o teto é ${L.maxPorJanela} a cada ~${L.janelaS} s.`, { t: arred(b.inicio), dica: 'Troque uma delas por cenas soltas ou blocos: a explicação contínua é para o assunto principal.' }));
    }
  }
  if (!itens.some((x) => x.regra === 'explicacao-continua')) {
    itens.push({ id: 'explicacao-continua', regra: 'explicacao-continua', categoria: 'ritmo', estado: 'ok', mensagem: `${cenas.length} cena(s) contínua(s) dentro da regra: até ${L.maxDuracaoS} s (a maior tem ${fmt(Math.max(...cenas.map((x) => x.duracaoS)))}), até ${L.maxPorJanela} a cada ~${L.janelaS} s e com respiro depois.`, medidas: { cenas: cenas.map((x) => ({ id: x.id, duracaoS: arred(x.duracaoS), etapas: x.etapas, cumpre: x.cumpre })) } });
  }
  if (!itens.some((x) => x.regra === 'densidade-parado')) {
    // (o densidade-parado do vídeo inteiro continua no analisarDensidade; este é o de dentro das cenas)
  }
  return itens;
}
