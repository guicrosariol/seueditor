// Regras de QA do estilo Planta Baixa (V28). Chamado pelo `qa` quando o estilo do plano é o
// `planta-baixa` (comandos/qa.ts).
//
// - `planta-ilustrativo` (falha): toda planta, mapa ou prédio desenhado leva o selo "ilustrativo"
//   neste estilo (obrigatório, não só o padrão da ilustração). A cena com `ilustrativo: "nao"` (ou o
//   prédio no `auto`, que sai sem selo) reprova: o desenho não é a planta do imóvel.
// - `planta-numero-fora-da-fala` (aviso): número de um bloco do estilo (ficha, cota, planta, carimbo...)
//   que não aparece na fala. O ticket aceita valores "passados no plano", por isso é aviso, não falha.
// - `planta-carimbo-ordem` (aviso): as pranchas do carimbo sobem de 1 em 1 e o total não muda.

import type { ItemQa } from './qa.ts';
import { normalizarPalavra } from './legenda.ts';

export const ID_PLANTA_BAIXA = 'planta-baixa';

/** Ilustrações que precisam do selo "ilustrativo" neste estilo e o selo padrão de cada uma (V18). */
export const ILUSTRACOES_COM_SELO: Readonly<Record<string, boolean>> = { planta: true, mapa: true, predio: false, 'corte-fachada': true };

/** Blocos do estilo cujos textos têm números que precisam sair da fala (e os parâmetros lidos). */
export const BLOCOS_COM_NUMERO: Readonly<Record<string, readonly string[]>> = {
  'ficha-imovel': ['titulo', 'linhas'],
  cota: ['texto', 'rotulo'],
  'planta-desenhando': ['titulo', 'etapas'],
  'rosa-dos-ventos': ['texto', 'nota'],
  moodboard: ['itens'],
};

export type EventoPlanta = {
  id: string;
  bloco?: string | null;
  nivel?: number | null;
  quadros: readonly [number, number] | number[];
  parametros?: Readonly<Record<string, unknown>>;
};
export type PalavraFala = { texto: string; inicio: number };

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/**
 * As mudanças de estado da planta (`etapas` do planta-desenhando, "<segundos> <ação> ...") no tempo
 * editado, dentro do evento: a planta que muda na palavra conta como mudança visual para o "parado"
 * da densidade (como as `marcas` de uma cena de nível 3).
 */
export function batidasDasEtapas(parametros: Readonly<Record<string, unknown>> | undefined, inicio: number, fim: number): number[] {
  const m = parametros?.etapas;
  const linhas = Array.isArray(m) ? m.map(String) : typeof m === 'string' ? m.split('\n') : [];
  return linhas
    .map((l) => Number(/^\s*(\d+(?:[.,]\d+)?)\s/.exec(l)?.[1]?.replace(',', '.') ?? NaN))
    .filter((x) => Number.isFinite(x) && x >= 0)
    .map((x) => inicio + x)
    .filter((t) => t < fim);
}

/** Números de um texto (com milhar e decimal pt-BR), como texto canônico: "1.200" → "1200", "3,5" → "3,5". */
export function numerosDoTexto(txt: string): string[] {
  return [...txt.matchAll(/\d{1,3}(?:\.\d{3})+(?:,\d+)?|\d+(?:,\d+)?/g)].map((m) => m[0].replace(/\./g, ''));
}

/** Texto visível de um parâmetro (listas viram linhas; nas etapas da planta sai o tempo e a ação). */
function textosDoParametro(bloco: string, nome: string, valor: unknown): string[] {
  const linhas = Array.isArray(valor) ? valor.map(String) : typeof valor === 'string' ? valor.split('\n') : [];
  if (bloco === 'planta-desenhando' && nome === 'etapas') {
    return linhas.map((l) => /^\s*\d+(?:[.,]\d+)?\s+(?:rotulo\s+[1-5]|titulo|cota)\s+(.*)$/.exec(l)?.[1] ?? '').filter(Boolean);
  }
  if (bloco === 'moodboard' && nome === 'itens') return linhas.map((l) => l.split('|')[0] ?? '');
  return linhas;
}

/** As regras do Planta Baixa sobre o plano e a fala. */
export function analisarPlantaBaixa(e: { eventos: readonly EventoPlanta[]; palavras: readonly PalavraFala[]; fps: number }): ItemQa[] {
  const itens: ItemQa[] = [];
  const fps = e.fps;

  // Selo ilustrativo.
  for (const ev of e.eventos) {
    const il = String(ev.parametros?.ilustracao ?? '');
    if (!(il in ILUSTRACOES_COM_SELO)) continue;
    const pedido = String(ev.parametros?.ilustrativo ?? 'auto');
    const comSelo = pedido === 'sim' || (pedido !== 'nao' && ILUSTRACOES_COM_SELO[il]);
    if (comSelo) continue;
    itens.push({
      id: 'planta-ilustrativo',
      regra: 'planta-ilustrativo',
      categoria: 'visual',
      estado: 'falha',
      camada: 'plano',
      t: r3(ev.quadros[0]! / fps),
      instancia: ev.id,
      mensagem: `${ev.id}: a ilustração "${il}" sai sem o selo "ilustrativo". No Planta Baixa todo desenho de imóvel leva o selo (o desenho não é a planta do imóvel).`,
      dica: 'Ponha "ilustrativo": "sim" nos parâmetros da cena.',
      medidas: { ilustracao: il, ilustrativo: pedido },
    });
  }

  // Números fora da fala.
  const falados = new Set(e.palavras.flatMap((p) => numerosDoTexto(p.texto)));
  const extenso = new Set(e.palavras.map((p) => normalizarPalavra(p.texto)));
  for (const ev of e.eventos) {
    const params = ev.bloco ? BLOCOS_COM_NUMERO[ev.bloco] : undefined;
    if (!params) continue;
    const fora = new Set<string>();
    for (const nome of params) {
      for (const txt of textosDoParametro(ev.bloco!, nome, ev.parametros?.[nome])) {
        for (const n of numerosDoTexto(txt)) if (!falados.has(n) && !extenso.has(n)) fora.add(n);
      }
    }
    if (!fora.size) continue;
    itens.push({
      id: 'planta-numero-fora-da-fala',
      regra: 'planta-numero-fora-da-fala',
      categoria: 'visual',
      estado: 'aviso',
      camada: 'plano',
      t: r3(ev.quadros[0]! / fps),
      instancia: ev.id,
      bloco: ev.bloco ?? null,
      mensagem: `${ev.id} (${ev.bloco}): ${[...fora].join(', ')} não aparece na fala. Metragem, preço e prazo na tela só se foram ditos (ou passados no plano pelo criador).`,
      dica: 'Confira com o criador ou tire o número do bloco.',
      medidas: { numeros: [...fora] },
    });
  }

  // Ordem dos carimbos.
  const carimbos = e.eventos.filter((ev) => ev.bloco === 'carimbo-prancha').sort((a, b) => a.quadros[0]! - b.quadros[0]!);
  for (let i = 1; i < carimbos.length; i++) {
    const a = carimbos[i - 1]!, b = carimbos[i]!;
    const pa = Number(a.parametros?.prancha ?? 1), pb = Number(b.parametros?.prancha ?? 1);
    const ta = Number(a.parametros?.total ?? 0), tb = Number(b.parametros?.total ?? 0);
    if (pb === pa + 1 && ta === tb) continue;
    itens.push({
      id: 'planta-carimbo-ordem',
      regra: 'planta-carimbo-ordem',
      categoria: 'ritmo',
      estado: 'aviso',
      camada: 'plano',
      t: r3(b.quadros[0]! / fps),
      instancia: b.id,
      bloco: 'carimbo-prancha',
      mensagem: `${b.id}: o carimbo vai da prancha ${pa}${ta ? `/${ta}` : ''} (${a.id}) para a ${pb}${tb ? `/${tb}` : ''}. As pranchas sobem de 1 em 1, com o mesmo total.`,
      dica: 'Numere as seções em ordem (1, 2, 3) e use o mesmo total em todos os carimbos.',
    });
  }

  if (!itens.length) {
    itens.push({ id: 'planta-baixa', regra: 'planta-baixa', categoria: 'visual', estado: 'ok', mensagem: 'Planta Baixa: selo ilustrativo nos desenhos, números da fala e carimbos em ordem.' });
  }
  return itens;
}
