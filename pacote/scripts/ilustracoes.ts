// Ilustrações temáticas (V18, DV6): desenhos vetoriais em código (SVG + GSAP), sem IA e sem rede.
//
// - `motion/ilustracoes/ilustracoes.json`: o catálogo (id, quando usar, partes, opções, afinidade
//   com os estilos, selo "ilustrativo" por padrão).
// - `codigoIlustracao(id)`: o código que vai dentro da cena (base.js + cena.js + <id>.js), embrulhado
//   numa função; a cena não pode carregar arquivo de fora (contrato: sem <script src>).
// - `htmlComIlustracao(html, id)`: troca o marcador `/*@ilustracao*/` do padrão pelo código.
// - `conferirRotulosNaFala(...)`: a regra do V18: todo texto que a cena escreve na tela sai da fala.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { PASTA_MOTION } from './catalogo.ts';
import { normalizarPalavra } from './legenda.ts';

export const PASTA_ILUSTRACOES = join(PASTA_MOTION, 'ilustracoes');
export const MARCADOR_ILUSTRACAO = '/*@ilustracao*/';
/** Padrões de cena que levam uma ilustração (e cujos rótulos têm de estar na fala). */
export const PADROES_COM_ILUSTRACAO = ['ilustracao-rotulada', 'ilustracao-contador'] as const;

export type Ilustracao = {
  id: string;
  arquivo: string;
  nome: string;
  quando: string;
  partes: string[];
  opcoes: Record<string, string>;
  /** Selo "ilustrativo" ligado por padrão (mapa, planta, anatomia). */
  ilustrativo: boolean;
  /** Aceita o padrão `ilustracao-contador` (o desenho muda com o número). */
  contador: string | null;
  estilos: string[];
  exemplo: { padrao: string; fala: string; parametros: Record<string, unknown> };
};

export function lerIlustracoes(): Ilustracao[] {
  const j = JSON.parse(readFileSync(join(PASTA_ILUSTRACOES, 'ilustracoes.json'), 'utf8')) as { ilustracoes: Ilustracao[] };
  return j.ilustracoes;
}

export function ilustracaoPorId(id: string): Ilustracao | null {
  return lerIlustracoes().find((i) => i.id === id) ?? null;
}

/**
 * Arquivo do render de ilustração do estilo (`tokens.ilustracoes.render`, V20/V21): `render-<modo>.js`
 * nesta pasta. Ponto de extensão por nome: cada estilo acrescenta o seu arquivo. `chapado` (o padrão)
 * e modos sem arquivo não colam nada (o desenho sai como no V18).
 */
export function arquivoRender(render: string | null | undefined): string | null {
  if (!render || render === 'chapado' || !/^[a-z0-9-]+$/.test(render)) return null;
  const f = `render-${render}.js`;
  return existsSync(join(PASTA_ILUSTRACOES, f)) ? f : null;
}

/** O código que vai dentro da cena: define `SEUEDITOR_ILUSTRACAO` = { id, def, cena(cfg) }. `render`: o modo do estilo (V21). */
export function codigoIlustracao(id: string, render?: string | null): string {
  const il = ilustracaoPorId(id);
  if (!il) throw new Error(`Ilustração desconhecida: ${id}`);
  const ler = (f: string) => readFileSync(join(PASTA_ILUSTRACOES, f), 'utf8');
  const arqRender = arquivoRender(render);
  return [
    `/* ilustracao: ${id} (V18; motion/ilustracoes/${il.arquivo}, colado pelo seueditor cena criar) */`,
    'var SEUEDITOR_ILUSTRACAO = (function () {',
    ler('base.js'),
    ler('cena.js'),
    ...(arqRender ? [`/* render: ${render} (motion/ilustracoes/${arqRender}) */`, ler(arqRender), `B.usarRender(${JSON.stringify(render)});`] : []),
    ler(il.arquivo),
    `var def = B.obter(${JSON.stringify(id)});`,
    'return { id: def.id, def: def, cena: function (cfg) { return B.cena(def, cfg); } };',
    '})();',
  ].join('\n');
}

/** O padrão com a ilustração colada no marcador (ou, se a cena já tem uma, trocada). */
export function htmlComIlustracao(html: string, id: string, render?: string | null): string {
  const codigo = codigoIlustracao(id, render);
  if (html.includes(MARCADOR_ILUSTRACAO)) return html.replace(MARCADOR_ILUSTRACAO, () => codigo);
  // Até o `return` do embrulho (o base.js e os renders também terminam em `})();`): V23.
  const re = /\/\* ilustracao: [\w-]+ [\s\S]*?\nvar SEUEDITOR_ILUSTRACAO = \(function \(\) \{[\s\S]*?\nreturn \{ id: def\.id, def: def, cena: function \(cfg\) \{ return B\.cena\(def, cfg\); \} \};\n\}\)\(\);/;
  if (re.test(html)) return html.replace(re, () => codigo);
  throw new Error('A cena não tem o marcador da ilustração (/*@ilustracao*/).');
}

/** A ilustração colada numa cena (pelo comentário que `codigoIlustracao` deixa), ou null. */
export function ilustracaoDaCena(html: string): string | null {
  const m = /\/\* ilustracao: ([\w-]+) /.exec(html);
  return m ? m[1]! : null;
}

// ------------------------------------------------------------ rótulo × fala

const NUMEROS_EXTENSO: Record<string, number> = {
  zero: 0, um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9, dez: 10,
  onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19, vinte: 20,
  trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90, cem: 100, cento: 100, mil: 1000,
};
/** Palavras que não precisam estar na fala: artigos, preposições e unidades escritas por símbolo. */
const LIVRES = new Set([
  'a', 'o', 'as', 'os', 'de', 'da', 'do', 'das', 'dos', 'e', 'em', 'na', 'no', 'nas', 'nos', 'um', 'uma', 'com', 'por', 'para', 'pra', 'ao', 'à',
  'm', 'm2', 'm²', 'km', 'min', 'h', 's', 'r', 'r$', '%', 'mi', 'mil', 'bi', 'ml', 'kg', 'g', 'cm', 'mm', 'x', '·', '-', '–', '+',
]);

function radical(p: string): string {
  let r = p;
  for (const suf of ['oes', 'aes', 'ais', 'eis', 'es', 's']) {
    if (r.length > suf.length + 3 && r.endsWith(suf)) {
      r = r.slice(0, -suf.length);
      break;
    }
  }
  return r.slice(0, Math.max(4, Math.min(r.length, 6)));
}

function tokens(texto: string): string[] {
  return String(texto)
    .replace(/(\d)[.,](\d)/g, '$1$2')
    .split(/[\s/]+|(?<=\d)(?=[^\d\s.,])|(?<=[^\d\s.,])(?=\d)/)
    .map((x) => normalizarPalavra(x))
    .filter(Boolean);
}

export type ConferenciaRotulos = { ok: boolean; fora: { texto: string; faltando: string[] }[] };

/**
 * Cada texto (rótulo, título, detalhe) tem de sair da fala: toda palavra de conteúdo dele aparece
 * na fala (mesmo radical: "varanda" ≈ "varandas", "suíte" ≈ "suítes"); números aparecem na fala
 * em algarismos ou por extenso. Unidades por símbolo (m², R$, min) e artigos são livres. Um número
 * pequeno (1 a 9) que só numera itens iguais ("Suíte 1", "Suíte 2") vale se a palavra dele está na fala.
 */
export function conferirRotulosNaFala(textos: readonly string[], fala: string): ConferenciaRotulos {
  const falados = tokens(fala);
  const radicais = new Set(falados.map(radical));
  const numeros = new Set<number>();
  for (const f of falados) {
    if (/^\d+$/.test(f)) numeros.add(Number(f));
    else if (f in NUMEROS_EXTENSO) numeros.add(NUMEROS_EXTENSO[f]!);
  }
  const fora: ConferenciaRotulos['fora'] = [];
  for (const texto of textos) {
    if (!String(texto ?? '').trim() || String(texto).trim() === '-') continue;
    const ts = tokens(texto);
    const palavrasDoRotulo = ts.filter((t) => !/^\d+$/.test(t) && !LIVRES.has(t));
    const faltando: string[] = [];
    for (const t of ts) {
      if (LIVRES.has(t)) continue;
      if (/^\d+$/.test(t)) {
        const n = Number(t);
        if (numeros.has(n)) continue;
        // "1 milhão e 100" → 1,1 mi: aceita também se os algarismos aparecem em sequência nos números da fala.
        if (falados.filter((x) => /^\d+$/.test(x)).join('').includes(t)) continue;
        if (n >= 1 && n <= 9 && palavrasDoRotulo.length && palavrasDoRotulo.every((p) => radicais.has(radical(p)))) continue;
        faltando.push(t);
        continue;
      }
      if (t in NUMEROS_EXTENSO && numeros.has(NUMEROS_EXTENSO[t]!)) continue;
      if (!radicais.has(radical(t))) faltando.push(t);
    }
    if (faltando.length) fora.push({ texto: String(texto), faltando });
  }
  return { ok: fora.length === 0, fora };
}

/** Os textos de uma cena com ilustração que vão para a tela (e por isso têm de estar na fala). */
export function textosDaCena(padrao: string, parametros: Readonly<Record<string, unknown>>): string[] {
  const lista = (x: unknown) => (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? x.split('\n') : []);
  if (padrao === 'ilustracao-rotulada') return [...lista(parametros.rotulos), ...lista(parametros.detalhes), ...lista(parametros.titulo)].filter((s) => s.trim());
  if (padrao === 'ilustracao-contador') return [...lista(parametros.rotulo), ...lista(parametros.detalhe)].filter((s) => s.trim());
  return [];
}
