// Estilo Autos (V24, direito): regras próprias do estilo que o compor, o mixar e o QA usam.
//
// - Texto de lei só com fonte: o `artigo-de-lei` mostra o texto do artigo apenas quando o plano diz
//   que ele veio do roteiro ou de um arquivo do usuário (`texto_fonte`). Sem isso, o compor tira o
//   texto e avisa `texto-de-lei-sem-fonte` (o bloco mostra a referência e o resumo). O agente nunca
//   escreve texto de lei de memória.
// - Credencial no formato da OAB ("OAB/SP 123.456") na `assinatura-oab`.
// - Som de tecla na legenda datilografada: no máximo uma tecla por palavra, a −30 dB da voz.
// - QA do estilo: carimbos demais (um a cada 8 s, no máximo) e o artigo sem texto nem resumo.
//
// - Texto fora da fala (V11): os textos dos blocos do Autos (carimbo, quesitos, prazo, título da folha,
//   artigo) têm de sair da fala; o compor avisa `texto-fora-da-fala` com as palavras que não foram ditas.
//
// Tudo só avisa; nada aqui reescreve a fala.

import type { Mensagem } from './cli.ts';
import type { Credencial } from './perfil.ts';
import { conferirRotulosNaFala } from './ilustracoes.ts';
import type { ItemQa } from './qa.ts';

/** Blocos exclusivos do Autos. */
export const BLOCOS_AUTOS = ['artigo-de-lei', 'carimbo-decisao', 'prazo-calendario', 'folha-dos-autos', 'folha-passando', 'quesitos', 'assinatura-oab'] as const;

type EventoParametros = { id: string; bloco?: string | null; parametros: Record<string, unknown>; quadros?: readonly [number, number] };

/**
 * Texto de lei só com fonte declarada. Para cada `artigo-de-lei` com `texto` e sem `texto_fonte`
 * ("roteiro" ou "arquivo"), tira o texto do evento e devolve o aviso. Sem resumo, avisa também.
 */
export function conferirArtigosDeLei(eventos: EventoParametros[]): Mensagem[] {
  const avisos: Mensagem[] = [];
  for (const e of eventos) {
    if (e.bloco !== 'artigo-de-lei') continue;
    const texto = String(e.parametros.texto ?? '').trim();
    const fonte = e.parametros.texto_fonte;
    const comFonte = fonte === 'roteiro' || fonte === 'arquivo';
    if (texto && !comFonte) {
      e.parametros = { ...e.parametros, texto: '' };
      avisos.push({
        codigo: 'texto-de-lei-sem-fonte',
        mensagem: `${e.id}: o texto do artigo foi recusado porque o plano não diz de onde ele veio; o bloco mostra só a referência e o resumo.`,
        dica: 'Copie o texto do roteiro ou do arquivo que o usuário mandou e ponha `"texto_fonte": "roteiro"` (ou "arquivo"). Nunca escreva texto de lei de memória: sem a fonte, use `resumo` (uma paráfrase curta).',
        detalhes: { evento: e.id },
      });
    }
    const resumo = String(e.parametros.resumo ?? '').trim();
    if (!(comFonte && texto) && !resumo) {
      avisos.push({
        codigo: 'artigo-sem-texto',
        mensagem: `${e.id}: o artigo de lei sai só com a referência (sem texto com fonte e sem resumo).`,
        dica: 'Ponha um `resumo` curto (o que o artigo garante, nas palavras da fala).',
        detalhes: { evento: e.id },
      });
    }
  }
  return avisos;
}

/** Os textos que um bloco do Autos põe na tela (os que têm de sair da fala). */
export function textosDoBlocoAutos(bloco: string, p: Readonly<Record<string, unknown>>): string[] {
  const s = (k: string) => (typeof p[k] === 'string' ? String(p[k]) : typeof p[k] === 'number' ? String(p[k]) : '');
  const lista = (k: string) => (Array.isArray(p[k]) ? (p[k] as unknown[]).map(String) : s(k).split('\n'));
  switch (bloco) {
    case 'carimbo-decisao': return [s('texto')];
    case 'quesitos': return [s('titulo'), ...lista('itens')];
    case 'prazo-calendario': return [s('dias'), s('rotulo')];
    case 'folha-passando': return [s('titulo')];
    case 'artigo-de-lei': return [
      s('norma'), s('artigo').replace(/\bart\.?(?=\s|\d|$)/gi, 'artigo'), s('resumo'), s('trecho'),
      // Texto vindo de um arquivo do usuário não precisa ser falado; o do roteiro, sim.
      ...(p.texto_fonte === 'arquivo' ? [] : [s('texto')]),
    ];
    default: return [];
  }
}

/**
 * V11: tudo o que os blocos do Autos escrevem sai da fala. Confere os textos de cada bloco contra a
 * transcrição inteira (mesmo radical; números em algarismos ou por extenso) e avisa o que não foi dito.
 */
export function conferirTextosNaFala(eventos: EventoParametros[], palavras: readonly { texto: string }[]): Mensagem[] {
  const fala = palavras.map((w) => w.texto).join(' ');
  const avisos: Mensagem[] = [];
  for (const e of eventos) {
    const textos = textosDoBlocoAutos(String(e.bloco ?? ''), e.parametros ?? {}).filter((t) => t.trim());
    if (!textos.length) continue;
    const conf = conferirRotulosNaFala(textos, fala);
    if (conf.ok) continue;
    avisos.push({
      codigo: 'texto-fora-da-fala',
      mensagem: `${e.id} (${e.bloco}): texto que não está na fala: ${conf.fora.map((f) => `"${f.texto}" (${f.faltando.join(', ')})`).join('; ')}.`,
      dica: 'Tudo na tela sai da fala: use as palavras e os números que a pessoa diz, ou troque o bloco.',
      detalhes: { evento: e.id, fora: conf.fora },
    });
  }
  return avisos;
}

/** "OAB/SP 123.456" (a forma usual na advocacia); outros conselhos ficam como o perfil.ts escreve. */
export function credencialOab(c: Credencial | undefined): string {
  if (!c?.conselho || !c.registro) return '';
  const conselho = c.conselho.trim().toUpperCase();
  if (!/^OAB\b/.test(conselho)) return `${c.conselho}${c.uf ? `-${c.uf}` : ''} ${c.registro}`;
  const digitos = c.registro.replace(/\D/g, '');
  const numero = digitos.length >= 4 && digitos === c.registro.trim() ? digitos.replace(/\B(?=(\d{3})+(?!\d))/g, '.') : c.registro.trim();
  const uf = (c.uf ?? conselho.replace(/^OAB[\s/-]*/, '')).trim().toUpperCase();
  return `OAB${uf ? `/${uf}` : ''} ${numero}`;
}

// ------------------------------------------------------------ som de tecla da legenda

/** Limites do som de tecla na legenda datilografada (ticket V24: muito baixo, para não cansar). */
export const LIMITES_TECLA = { porPalavra: 1, nivelDb: -30, intervaloMinS: 0.12 } as const;

export type TeclaLegenda = { t: number; palavra: number; nivelDb: number };

/**
 * Instantes do som de tecla na legenda: um por palavra (no início dela, quando a 1ª letra bate), a
 * `LIMITES_TECLA.nivelDb` da voz, pulando a palavra que cai a menos de `intervaloMinS` da anterior.
 * `palavras` no tempo da edição (s).
 */
export function teclasDaLegenda(palavras: readonly { inicio: number; fim: number }[], duracaoS: number): TeclaLegenda[] {
  const out: TeclaLegenda[] = [];
  let ultimo = -Infinity;
  palavras.forEach((p, i) => {
    const t = Math.round(p.inicio * 30) / 30;
    if (t < 0 || t >= duracaoS || t - ultimo < LIMITES_TECLA.intervaloMinS - 1e-9) return;
    out.push({ t, palavra: i, nivelDb: LIMITES_TECLA.nivelDb });
    ultimo = t;
  });
  return out;
}

/** Confere os limites (QA e testes): no máximo uma tecla por palavra e nenhuma acima do nível. */
export function teclasDentroDoLimite(teclas: readonly Pick<TeclaLegenda, 'palavra' | 'nivelDb'>[]): boolean {
  const porPalavra = new Map<number, number>();
  for (const k of teclas) porPalavra.set(k.palavra, (porPalavra.get(k.palavra) ?? 0) + 1);
  return [...porPalavra.values()].every((n) => n <= LIMITES_TECLA.porPalavra) && teclas.every((k) => k.nivelDb <= LIMITES_TECLA.nivelDb + 1e-9);
}

// ------------------------------------------------------------ QA do estilo

/** Intervalo mínimo entre dois carimbos (s): o carimbo é veredito, não pontuação. */
export const CARIMBO_INTERVALO_MIN_S = 8;

/**
 * Regras do Autos no QA (avisos): carimbos a menos de 8 s um do outro e o texto de lei sem fonte
 * que ainda estiver no plano. Só roda com o estilo `autos`.
 */
export function analisarAutos(eventos: readonly EventoParametros[], fps = 30): ItemQa[] {
  const itens: ItemQa[] = [];
  const carimbos = eventos.filter((e) => e.bloco === 'carimbo-decisao' && e.quadros).sort((a, b) => a.quadros![0] - b.quadros![0]);
  for (let i = 1; i < carimbos.length; i++) {
    const dt = (carimbos[i]!.quadros![0] - carimbos[i - 1]!.quadros![0]) / fps;
    if (dt < CARIMBO_INTERVALO_MIN_S) {
      const t = carimbos[i]!.quadros![0] / fps;
      itens.push({
        id: `autos-carimbos-seguidos@${t.toFixed(2)}`,
        regra: 'autos-carimbos-seguidos',
        categoria: 'visual',
        estado: 'aviso',
        camada: 'plano',
        t: Math.round(t * 1000) / 1000,
        mensagem: `Dois carimbos a ${dt.toFixed(1).replace('.', ',')} s um do outro (${carimbos[i - 1]!.id}, ${carimbos[i]!.id}): no Autos, o carimbo é o veredito e perde a força se repetir.`,
        dica: `Deixe pelo menos ${CARIMBO_INTERVALO_MIN_S} s entre os carimbos, ou troque um deles por um sublinhado ou um círculo de caneta.`,
      });
    }
  }
  for (const e of eventos) {
    if (e.bloco !== 'artigo-de-lei') continue;
    const fonte = e.parametros.texto_fonte;
    if (String(e.parametros.texto ?? '').trim() && fonte !== 'roteiro' && fonte !== 'arquivo') {
      itens.push({ id: `autos-texto-de-lei-sem-fonte@${e.id}`, regra: 'autos-texto-de-lei-sem-fonte', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: `${e.id}: texto de lei sem fonte (roteiro ou arquivo do usuário).`, dica: 'Ponha `texto_fonte` ou troque o texto pelo `resumo`.' });
    }
  }
  return itens.length ? itens : [{ id: 'autos', regra: 'autos', categoria: 'visual', estado: 'ok', mensagem: 'Carimbos espaçados e texto de lei só com fonte.' }];
}

// ------------------------------------------------------------ teclas na mixagem

type SfxDoCatalogo = { id: string; familia: string; arquivo: string; pico_s: number; exemplo?: boolean };
type LegendaDoIndex = { entrada?: string; fps?: number; frases?: { palavras: { quadro: number }[] }[] } | null;

/**
 * Disparos do som de tecla da legenda datilografada (V24), no formato dos SFX da mixagem: só quando
 * a legenda da composição entra por `datilografia` e o estilo tem a família `tecla-ui`. Usa o som
 * `maquina-escrever` do acervo quando houver (família pedida no V24, depende do acervo); senão, a `tecla-ui`. Uma tecla
 * por palavra, no quadro da 1ª letra, a −30 dB da voz.
 */
export function disparosTeclaLegenda<F extends string>(
  legenda: LegendaDoIndex,
  familiasEstilo: readonly string[],
  catalogo: readonly SfxDoCatalogo[],
  duracaoS: number,
): { id: string; origem: 'bloco'; evento: string; t: number; familia: F; familiaPedida: F; papel: 'secundario'; sfx: string; arquivo: string; pico_s: number; inicioS: number; nivelDb: number }[] {
  if (!legenda || legenda.entrada !== 'datilografia' || !familiasEstilo.includes('tecla-ui')) return [];
  const sons = catalogo.filter((s) => !s.exemplo && s.familia === 'maquina-escrever');
  const usados = sons.length ? sons : catalogo.filter((s) => !s.exemplo && s.familia === 'tecla-ui');
  if (!usados.length) return [];
  const fps = legenda.fps ?? 30;
  const palavras = (legenda.frases ?? []).flatMap((f) => f.palavras.map((p) => ({ inicio: p.quadro / fps, fim: p.quadro / fps })));
  palavras.sort((a, b) => a.inicio - b.inicio);
  return teclasDaLegenda(palavras, duracaoS).map((k, i) => {
    const s = usados[i % usados.length]!;
    const fam = s.familia as F;
    return { id: `tecla-legenda-${String(i + 1).padStart(3, '0')}`, origem: 'bloco', evento: 'legenda', t: k.t, familia: fam, familiaPedida: fam, papel: 'secundario', sfx: s.id, arquivo: s.arquivo, pico_s: s.pico_s, inicioS: Math.round((k.t - s.pico_s) * 1e4) / 1e4, nivelDb: k.nivelDb };
  });
}

// ------------------------------------------------------------ folha dos autos

type EventoQuadros = { id: string; bloco?: string | null; quadros: readonly [number, number]; parametros: Record<string, unknown> };

/**
 * Pausas do canto "fls. NN" (V24): os trechos, relativos à `folha-dos-autos`, em que outro card
 * ocupa o alto da tela (blocos sobrepostos que não são ambiente, transição nem enquadramento, e os
 * extras). Preenche `pausas` quando o plano deixou vazio; devolve quantas folhas foram preenchidas.
 */
export function preencherPausasFolhas(
  eventos: EventoQuadros[],
  extras: readonly { quadros: readonly [number, number] }[],
  defs: ReadonlyMap<string, { camada: string; funcao: string }>,
  fps = 30,
): number {
  const FORA = new Set(['overlay_ambiente', 'transicao', 'enquadramento']);
  const cards = [
    ...eventos.filter((e) => {
      const d = e.bloco ? defs.get(e.bloco) : null;
      return !!d && d.camada === 'sobreposto' && !FORA.has(d.funcao) && e.bloco !== 'legenda-palavra-ativa';
    }),
    ...extras,
  ].map((e) => e.quadros);
  let n = 0;
  for (const f of eventos) {
    if (f.bloco !== 'folha-dos-autos' || String(f.parametros.pausas ?? '').trim()) continue;
    const [a0, a1] = f.quadros;
    const pausas = cards
      .filter(([b0, b1]) => b1 > a0 && b0 < a1)
      .map(([b0, b1]) => `${(Math.max(0, b0 - a0) / fps).toFixed(2)}-${((Math.min(a1, b1) - a0) / fps).toFixed(2)}`);
    if (pausas.length) {
      f.parametros = { ...f.parametros, pausas: pausas.join(' ') };
      n++;
    }
  }
  return n;
}
