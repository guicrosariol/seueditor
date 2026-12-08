// Mercado (V25, estilo Pregão): as contas e as listas que os blocos de finanças usam.
//
// - `jurosCompostos`: a curva de um investimento ano a ano (aporte inicial, aporte mensal, taxa ao
//   ano e prazo). É a mesma conta que o bloco `juros-compostos` faz no navegador (o teste compara os
//   dois e os confere com a fórmula de valor futuro da planilha, =VF).
// - `somaExtrato`: o saldo do bloco `extrato` (saldo inicial + lançamentos), também conferido.
// - `setaDaPalavra`: palavras de alta e queda da legenda (`setas_mercado`).
// - Faixa de cotações: um número só vai para a tela se estiver na fala ou no plano
//   (`limparCotacoes`, chamado pelo `compor`; `analisarCotacoes`, conferido de novo no QA).

import type { PalavraLegenda } from './legenda.ts';
import type { ItemQa } from './qa.ts';

// ------------------------------------------------------------ juros compostos

export type EntradaJuros = { aporte_inicial: number; aporte_mensal: number; taxa_anual: number; anos: number };
export type AnoJuros = { ano: number; saldo: number; investido: number; juros: number };
export type CurvaJuros = { taxaMensal: number; anos: AnoJuros[]; saldoFinal: number; investidoFinal: number; jurosFinal: number };

/** Igual ao `normalizarPalavra` da legenda (cópia local: a legenda importa este arquivo). */
function normalizarPalavra(s: string): string {
  return s.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}

const centavos = (x: number) => Math.round(x * 100) / 100;

/**
 * Juros compostos mês a mês: a taxa ao ano (`taxa_anual`, em %) vira a taxa mensal equivalente
 * (1 + a)^(1/12) − 1; o aporte inicial rende desde o mês 1 e cada aporte mensal entra no fim do mês
 * (como `=VF(taxa_mensal; meses; -aporte_mensal; -aporte_inicial; 0)` na planilha). Devolve o saldo,
 * o total investido e os juros no fim de cada ano (ano 0 = o aporte inicial), em centavos.
 */
export function jurosCompostos(e: EntradaJuros): CurvaJuros {
  const p0 = Math.max(0, Number(e.aporte_inicial) || 0);
  const pm = Math.max(0, Number(e.aporte_mensal) || 0);
  const anos = Math.max(1, Math.min(60, Math.round(Number(e.anos) || 1)));
  const i = Math.pow(1 + Math.max(-99, Number(e.taxa_anual) || 0) / 100, 1 / 12) - 1;
  let saldo = p0;
  const out: AnoJuros[] = [{ ano: 0, saldo: centavos(p0), investido: centavos(p0), juros: 0 }];
  for (let ano = 1; ano <= anos; ano++) {
    for (let m = 0; m < 12; m++) saldo = saldo * (1 + i) + pm;
    const investido = p0 + pm * 12 * ano;
    out.push({ ano, saldo: centavos(saldo), investido: centavos(investido), juros: centavos(saldo - investido) });
  }
  const ult = out[out.length - 1]!;
  return { taxaMensal: i, anos: out, saldoFinal: ult.saldo, investidoFinal: ult.investido, jurosFinal: ult.juros };
}

/** Valor futuro pela fórmula fechada (a da planilha): P·(1+i)^n + A·[(1+i)^n − 1]/i. */
export function valorFuturo(e: EntradaJuros): number {
  const i = Math.pow(1 + e.taxa_anual / 100, 1 / 12) - 1;
  const n = Math.round(e.anos) * 12;
  const f = Math.pow(1 + i, n);
  return e.aporte_inicial * f + (i === 0 ? e.aporte_mensal * n : (e.aporte_mensal * (f - 1)) / i);
}

// ------------------------------------------------------------ extrato

/** "1.234,56", "-89,90", "+3.500", "R$ 12,00", "−5" → número; null se não é valor. */
export function valorBR(s: string): number | null {
  const t = String(s).replace(/\s+/g, '').replace(/^R\$/i, '').replace(/[−–]/g, '-');
  const m = /^([+-]?)(?:R\$)?(\d{1,3}(?:\.\d{3})+|\d+)(?:,(\d{1,2}))?$/.exec(t);
  if (!m) return null;
  const v = Number(m[2]!.replace(/\./g, '')) + (m[3] ? Number(m[3].padEnd(2, '0')) / 100 : 0);
  return m[1] === '-' ? -v : v;
}

/** Linha do extrato: "12/03 | Mercado | -89,90". */
export type LinhaExtrato = { data: string; descricao: string; valor: number };

export function lerLinhaExtrato(s: string): LinhaExtrato | null {
  const partes = String(s).split('|').map((x) => x.trim());
  if (partes.length !== 3) return null;
  const v = valorBR(partes[2]!);
  return v === null ? null : { data: partes[0]!, descricao: partes[1]!, valor: v };
}

/** Saldo final do extrato em centavos (sem erro de ponto flutuante). */
export function somaExtrato(saldoInicial: number, linhas: readonly string[]): number {
  let c = Math.round(saldoInicial * 100);
  for (const l of linhas) {
    const x = lerLinhaExtrato(l);
    if (x) c += Math.round(x.valor * 100);
  }
  return c / 100;
}

// ------------------------------------------------------------ setas da legenda

/** Palavras de alta e de queda (normalizadas, sem acento). Uma palavra fora daqui fica sem seta. */
export const TERMOS_ALTA = [
  'subiu', 'sobe', 'subir', 'subindo', 'subiram', 'alta', 'altas', 'lucro', 'lucros', 'lucrou', 'valorizou', 'valorizacao', 'disparou', 'dispara',
  'cresceu', 'cresce', 'crescimento', 'ganho', 'ganhos', 'ganhou', 'rendeu', 'rentabilidade', 'maxima', 'recorde', 'avancou', 'saltou', 'positivo',
] as const;
export const TERMOS_QUEDA = [
  'caiu', 'cai', 'cair', 'caindo', 'cairam', 'queda', 'quedas', 'prejuizo', 'prejuizos', 'desvalorizou', 'desvalorizacao', 'despencou', 'derreteu',
  'perdeu', 'perda', 'perdas', 'minima', 'negativo', 'recuou', 'recuo', 'crash', 'quebrou', 'afundou', 'tombou',
] as const;
const ALTA = new Set<string>(TERMOS_ALTA);
const QUEDA = new Set<string>(TERMOS_QUEDA);

export function setaDaPalavra(texto: string): 'alta' | 'queda' | null {
  const k = normalizarPalavra(texto);
  return ALTA.has(k) ? 'alta' : QUEDA.has(k) ? 'queda' : null;
}

// ------------------------------------------------------------ números da fala e da faixa

const EXTENSO: Readonly<Record<string, number>> = {
  dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14,
  quinze: 15, vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100,
  duzentos: 200, trezentos: 300, quinhentos: 500, mil: 1000,
};
const MULT: Readonly<Record<string, number>> = { mil: 1e3, k: 1e3, mi: 1e6, milhao: 1e6, milhoes: 1e6, bi: 1e9, bilhao: 1e9, bilhoes: 1e9 };

/** Valor de um número escrito ("13,75", "1.000", "4.2", "500"), sem símbolo; null se não é número. */
function valorNumero(t: string): number | null {
  if (!/^\d+(?:[.,]\d+)*$/.test(t)) return null;
  const v = /^\d{1,3}(\.\d{3})+(,\d+)?$/.test(t) ? parseFloat(t.replace(/\./g, '').replace(',', '.')) : parseFloat(t.replace(/\.(?=.*[.,])/g, '').replace(',', '.'));
  return Number.isFinite(v) ? v : null;
}

const chaveValor = (v: number) => String(Math.round(v * 1e4) / 1e4);

/**
 * Os números de um texto (pedaços só de algarismos, com vírgula ou ponto; "R$", "%" e "+/−" saem;
 * "PETR4" e "IPCA" não são números). Com um multiplicador logo depois ("2 mil", "1,5 mi"), entra
 * também o valor multiplicado. Por extenso, os de uma palavra ("quinhentos", "dez").
 */
export function numerosDoTexto(texto: string): number[] {
  const pedacos = String(texto)
    .replace(/R\$/gi, ' ')
    .split(/[\s%+\-−–()/:;!?"'▲▼△▽↑↓]+/)
    .map((p) => p.replace(/^[.,]+|[.,]+$/g, ''))
    .filter(Boolean);
  const out: number[] = [];
  pedacos.forEach((p, k) => {
    const n = normalizarPalavra(p);
    let v = valorNumero(p);
    if (v === null && /^\d+(?:[.,]\d+)*[a-z]+$/i.test(p)) {
      const m = /^(\d+(?:[.,]\d+)*)([a-z]+)$/i.exec(p)!;
      const base = valorNumero(m[1]!);
      const mu = MULT[m[2]!.toLowerCase()];
      if (base !== null && mu) {
        out.push(base, base * mu);
        return;
      }
    }
    if (v === null && EXTENSO[n] !== undefined) v = EXTENSO[n]!;
    if (v === null) return;
    out.push(v);
    const prox = pedacos[k + 1] ? normalizarPalavra(pedacos[k + 1]!) : '';
    if (MULT[prox] && valorNumero(pedacos[k + 1]!) === null) out.push(v * MULT[prox]!);
  });
  return out;
}

/** Item da faixa: "JUROS ▲ 13,75%" → { rotulo: "JUROS", seta: "alta", valor: "13,75%" }. */
export type ItemCotacao = { rotulo: string; seta: 'alta' | 'queda' | null; valor: string };

const SETAS_ALTA = /[▲△↑]/;
const SETAS_QUEDA = /[▼▽↓]/;

/** Pedaço com número ("13,75%", "R$5,20", "+2,1%", "2mil"); "PETR4" e "IPCA" não são. Igual ao do bloco. */
function temNumero(p: string): boolean {
  const t = String(p).replace(/R\$/gi, '').replace(/[%+\-\u2212\u2013()]/g, '').replace(/^[.,]+|[.,]+$/g, '');
  return /^\d+(?:[.,]\d+)*$/.test(t) || /^\d+(?:[.,]\d+)*(mil|k|mi|bi)$/i.test(t);
}

/**
 * Lê um item da faixa (a mesma leitura do bloco `faixa-cotacoes`). A seta pode vir em qualquer
 * lugar; o valor começa no primeiro pedaço com número depois do rótulo (ou num "R$" seguido de
 * número) e vai até o fim.
 */
export function lerItemCotacao(s: string): ItemCotacao {
  const txt = String(s).trim();
  const seta = SETAS_ALTA.test(txt) ? 'alta' : SETAS_QUEDA.test(txt) ? 'queda' : null;
  const sem = txt.replace(/[▲△↑▼▽↓]/g, ' ').replace(/\s+/g, ' ').trim();
  const palavras = sem.split(' ');
  let k = -1;
  for (let i = 1; i < palavras.length; i++) {
    if (temNumero(palavras[i]!) || (/^R\$$/i.test(palavras[i]!) && palavras[i + 1] !== undefined && temNumero(palavras[i + 1]!))) {
      k = i;
      break;
    }
  }
  if (k < 0) k = palavras.length;
  return { rotulo: palavras.slice(0, k).join(' '), seta, valor: palavras.slice(k).join(' ') };
}

export function escreverItemCotacao(i: ItemCotacao): string {
  return [i.rotulo, i.seta === 'alta' ? '▲' : i.seta === 'queda' ? '▼' : '', i.valor].filter(Boolean).join(' ');
}

/** Os valores que podem ir para a tela: os números da fala e os dos parâmetros dos outros eventos do plano. */
export function numerosPermitidos(fala: readonly (PalavraLegenda | string)[], outros: readonly Record<string, unknown>[] = []): Set<string> {
  const s = new Set<string>();
  const add = (t: string) => numerosDoTexto(t).forEach((v) => s.add(chaveValor(v)));
  add(fala.map((p) => (typeof p === 'string' ? p : p.texto)).join(' '));
  for (const par of outros) {
    for (const v of Object.values(par)) {
      if (typeof v === 'number' && Number.isFinite(v)) s.add(chaveValor(v));
      else if (typeof v === 'string') add(v);
      else if (Array.isArray(v)) v.forEach((x) => (typeof x === 'string' ? add(x) : typeof x === 'number' ? s.add(chaveValor(x)) : null));
    }
  }
  return s;
}

/** Os números de um valor da faixa que não estão em `permitidos`. */
export function numerosSemFonte(valor: string, permitidos: ReadonlySet<string>): number[] {
  const vs = numerosDoTexto(valor);
  // "2 mil" dá [2, 2000]: basta um dos dois estar na fala.
  if (vs.length === 2 && vs[1] === vs[0]! * 1000) return permitidos.has(chaveValor(vs[0]!)) || permitidos.has(chaveValor(vs[1]!)) ? [] : [vs[0]!];
  return vs.filter((v) => !permitidos.has(chaveValor(v)));
}

type EventoComParametros = { id: string; bloco?: string | null; parametros: Record<string, unknown> };
const listaItens = (x: unknown): string[] => (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? x.split('\n') : []).filter((s) => s.trim());

/**
 * `compor` (V25): em cada `faixa-cotacoes`, o valor com número que não está na fala nem nos outros
 * eventos do plano sai da tela (o item fica só com a palavra e a seta). Devolve os avisos.
 */
export function limparCotacoes(eventos: EventoComParametros[], fala: readonly (PalavraLegenda | string)[]): { codigo: string; mensagem: string; dica: string; detalhes: Record<string, unknown> }[] {
  const avisos: { codigo: string; mensagem: string; dica: string; detalhes: Record<string, unknown> }[] = [];
  for (const e of eventos) {
    if (e.bloco !== 'faixa-cotacoes') continue;
    const outros = eventos.filter((x) => x !== e && x.bloco !== 'faixa-cotacoes').map((x) => x.parametros);
    const permitidos = numerosPermitidos(fala, outros);
    const itens = listaItens(e.parametros.itens);
    const novos = itens.map((s) => {
      const it = lerItemCotacao(s);
      const fora = numerosSemFonte(it.valor, permitidos);
      if (!fora.length) return s;
      avisos.push({
        codigo: 'cotacao-sem-fonte',
        mensagem: `${e.id}: o valor "${it.valor}" de "${s}" não está na fala nem no plano; o item sai só com "${escreverItemCotacao({ ...it, valor: '' })}".`,
        dica: 'A faixa só mostra número dito no vídeo (ou presente em outro bloco do plano). Fale o número ou tire-o do item.',
        detalhes: { evento: e.id, item: s, numeros: fora },
      });
      return escreverItemCotacao({ ...it, valor: '' });
    });
    if (novos.some((s, i) => s !== itens[i])) e.parametros = { ...e.parametros, itens: novos };
  }
  return avisos;
}

/** QA (V25): nenhum número da faixa de cotações fora da fala e do plano (falha: não deveria passar do `compor`). */
export function analisarCotacoes(eventos: readonly EventoComParametros[], fala: readonly (PalavraLegenda | string)[]): ItemQa[] {
  const faixas = eventos.filter((e) => e.bloco === 'faixa-cotacoes');
  if (!faixas.length) return [];
  const itens: ItemQa[] = [];
  for (const e of faixas) {
    const outros = eventos.filter((x) => x !== e && x.bloco !== 'faixa-cotacoes').map((x) => x.parametros);
    const permitidos = numerosPermitidos(fala, outros);
    for (const s of listaItens(e.parametros.itens)) {
      const fora = numerosSemFonte(lerItemCotacao(s).valor, permitidos);
      if (fora.length) {
        itens.push({
          id: `faixa-cotacoes-numero@${e.id}`,
          regra: 'faixa-cotacoes-numero',
          categoria: 'visual',
          estado: 'falha',
          camada: 'plano',
          instancia: e.id,
          mensagem: `${e.id}: "${s}" mostra ${fora.join(', ')}, que não está na fala nem no plano.`,
          dica: 'Rode o compor de novo (ele tira o número) ou fale o número no vídeo.',
        });
      }
    }
  }
  return itens.length ? itens : [{ id: 'faixa-cotacoes-numero', regra: 'faixa-cotacoes-numero', categoria: 'visual', estado: 'ok', mensagem: 'Todo número da faixa de cotações está na fala ou no plano.' }];
}

/**
 * Os parâmetros com que o `compor` montou cada faixa de cotações (o `data-variable-values` do
 * host no index.html): o QA confere o que vai para a tela, não o que o plano pediu.
 */
export function cotacoesDoIndex(index: string, eventos: readonly EventoComParametros[]): EventoComParametros[] {
  const desfazer = (s: string) => s.replace(/&lt;/g, '<').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&');
  return eventos.map((e) => {
    if (e.bloco !== 'faixa-cotacoes') return e;
    const id = e.id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const m = new RegExp(`<div id="${id}" data-composition-id="${id}"[^>]*?data-variable-values='([^']*)'`).exec(index);
    if (!m) return e;
    try {
      return { ...e, parametros: { ...e.parametros, ...(JSON.parse(desfazer(m[1]!)) as Record<string, unknown>) } };
    } catch {
      return e;
    }
  });
}

/**
 * V25: os números que o `juros-compostos` e o `extrato` mostram (ou dos quais calculam o que
 * mostram) saem da fala, como tudo na tela (V11). Juros: aporte inicial (se houver), aporte
 * mensal, taxa e prazo. Extrato: o saldo inicial (se houver) e o valor de cada lançamento. O
 * resultado da conta (saldo, juros) é derivado e não precisa estar na fala.
 */
export function numerosForaDaFala(eventos: readonly EventoComParametros[], fala: readonly (PalavraLegenda | string)[]): { evento: string; bloco: string; numeros: number[] }[] {
  const permitidos = numerosPermitidos(fala);
  const fora = (v: number) => !permitidos.has(chaveValor(Math.abs(v)));
  const out: { evento: string; bloco: string; numeros: number[] }[] = [];
  for (const e of eventos) {
    const p = e.parametros;
    let vs: number[] = [];
    if (e.bloco === 'juros-compostos') {
      vs = [Number(p.aporte_mensal), Number(p.taxa_anual), Number(p.anos)];
      if (Number(p.aporte_inicial) > 0) vs.push(Number(p.aporte_inicial));
    } else if (e.bloco === 'extrato') {
      vs = listaItens(p.linhas).map((s) => lerLinhaExtrato(s)?.valor).filter((v): v is number => typeof v === 'number');
      if (Number(p.saldo_inicial)) vs.push(Number(p.saldo_inicial));
    } else continue;
    const sem = vs.filter((v) => Number.isFinite(v) && fora(v));
    if (sem.length) out.push({ evento: e.id, bloco: e.bloco, numeros: sem });
  }
  return out;
}

/** Avisos do `compor` para `numerosForaDaFala` (o bloco sai como está; o QA reprova). */
export function avisosNumerosForaDaFala(eventos: readonly EventoComParametros[], fala: readonly (PalavraLegenda | string)[]): { codigo: string; mensagem: string; dica: string; detalhes: Record<string, unknown> }[] {
  return numerosForaDaFala(eventos, fala).map((x) => ({
    codigo: 'numero-sem-fonte',
    mensagem: `${x.evento} (${x.bloco}) usa ${x.numeros.join(', ')}, que não está na fala: seria dado inventado.`,
    dica: 'Use só números ditos no vídeo; se a fala não tem os números da conta, troque o bloco.',
    detalhes: { evento: x.evento, numeros: x.numeros },
  }));
}

/** QA (V25): `numero-sem-fonte` (falha) para juros e extrato com números fora da fala. */
export function analisarNumerosDaFala(eventos: readonly EventoComParametros[], fala: readonly (PalavraLegenda | string)[]): ItemQa[] {
  if (!eventos.some((e) => e.bloco === 'juros-compostos' || e.bloco === 'extrato')) return [];
  const fora = numerosForaDaFala(eventos, fala);
  if (!fora.length) return [{ id: 'numero-sem-fonte', regra: 'numero-sem-fonte', categoria: 'visual', estado: 'ok', mensagem: 'Os números do juros compostos e do extrato estão na fala.' }];
  return fora.map((x) => ({
    id: `numero-sem-fonte@${x.evento}`,
    regra: 'numero-sem-fonte',
    categoria: 'visual' as const,
    estado: 'falha' as const,
    camada: 'plano' as const,
    instancia: x.evento,
    bloco: x.bloco,
    mensagem: `${x.evento} (${x.bloco}) mostra uma conta com ${x.numeros.join(', ')}, que não está na fala.`,
    dica: 'Use só números ditos no vídeo; se a fala não tem os números da conta, troque o bloco.',
  }));
}
