// Índice de técnicas do banco de referências (V01).
//
// Lê as fichas `docs/v2/referencias/<id>.md` (todas, menos README.md e as que
// começam com `_`) e o catálogo de técnicas do README.md, e gera:
//   - a contagem de eventos por referência (detectados × classificados);
//   - o índice de técnicas ordenado por frequência, com os estilos em que cada
//     técnica aparece;
//   - a proposta de prioridade: as técnicas que ainda não existem na v1, com as
//     transversais (2 ou mais estilos) primeiro.
// Com `--escrever`, substitui no README.md os trechos entre os marcadores
// `<!-- contagem:inicio -->`/`fim`, `<!-- indice:inicio -->`/`fim` e
// `<!-- prioridade:inicio -->`/`fim`.
//
// Formato que a ficha precisa ter (veja `_modelo.md`):
//   **Estilo:** <família>
//   **Duração:** <segundos> s
//   uma tabela de eventos cujo cabeçalho tem as colunas `Camada` e `Técnicas`;
//   na coluna `Técnicas`, os ids do catálogo entre crases; um evento que não
//   deu para classificar leva `não classificado` nessa coluna.
// Formato do catálogo (README.md, entre `<!-- catalogo:inicio -->` e `fim`):
//   | id | técnica | classificação | ticket |, com o id entre crases.

import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

export type Classificacao = 'bloco existente' | 'bloco novo' | 'cena sob medida' | 'gravação';
export type ItemCatalogo = { id: string; nome: string; classificacao: string; ticket: string };
export type EventoFicha = { tecnicas: string[]; camada: string; classificado: boolean };
export type Ficha = { id: string; estilo: string; duracaoS: number; eventos: EventoFicha[] };
export type LinhaIndice = {
  id: string;
  nome: string;
  classificacao: string;
  ticket: string;
  estilos: string[];
  referencias: string[];
  ocorrencias: number;
};

function celulas(linha: string): string[] {
  const t = linha.trim().replace(/^\|/, '').replace(/\|$/, '');
  return t.split('|').map((c) => c.trim());
}

const ehSeparador = (linha: string) => /^\|\s*:?-{3,}/.test(linha.trim());
const ids = (texto: string) => [...texto.matchAll(/`([a-z0-9][a-z0-9-]*)`/g)].map((m) => m[1]!);
const num = (texto: string) => Number(texto.replace(',', '.'));

/** Lê uma ficha de referência (markdown). */
export function lerFicha(texto: string, id: string): Ficha {
  const estilo = /\*\*Estilo:\*\*\s*(.+)/.exec(texto)?.[1]?.trim() ?? '';
  const duracao = /\*\*Duração:\*\*\s*([\d.,]+)\s*s/.exec(texto)?.[1];
  const eventos: EventoFicha[] = [];
  const linhas = texto.split('\n');
  for (let i = 0; i < linhas.length; i++) {
    const cab = linhas[i]!;
    if (!cab.trim().startsWith('|') || !linhas[i + 1] || !ehSeparador(linhas[i + 1]!)) continue;
    const nomes = celulas(cab).map((c) => c.toLowerCase());
    const iTec = nomes.indexOf('técnicas');
    const iCam = nomes.indexOf('camada');
    if (iTec < 0 || iCam < 0) continue;
    for (let j = i + 2; j < linhas.length && linhas[j]!.trim().startsWith('|'); j++) {
      const c = celulas(linhas[j]!);
      const celTec = c[iTec] ?? '';
      const tecnicas = ids(celTec);
      eventos.push({ tecnicas, camada: c[iCam] ?? '', classificado: tecnicas.length > 0 && !/não classificado/i.test(celTec) });
      i = j;
    }
  }
  return { id, estilo, duracaoS: duracao ? num(duracao) : 0, eventos };
}

/** Lê o catálogo de técnicas do README (entre os marcadores `catalogo`). */
export function lerCatalogo(readme: string): ItemCatalogo[] {
  const bloco = entreMarcadores(readme, 'catalogo');
  if (bloco === null) return [];
  const itens: ItemCatalogo[] = [];
  for (const linha of bloco.split('\n')) {
    if (!linha.trim().startsWith('|') || ehSeparador(linha)) continue;
    const c = celulas(linha);
    const id = ids(c[0] ?? '')[0];
    if (!id) continue;
    itens.push({ id, nome: c[1] ?? '', classificacao: c[2] ?? '', ticket: c[3] ?? '' });
  }
  return itens;
}

export function entreMarcadores(texto: string, nome: string): string | null {
  const ini = texto.indexOf(`<!-- ${nome}:inicio -->`);
  const fim = texto.indexOf(`<!-- ${nome}:fim -->`);
  if (ini < 0 || fim < ini) return null;
  return texto.slice(ini + `<!-- ${nome}:inicio -->`.length, fim);
}

export function trocarMarcadores(texto: string, nome: string, conteudo: string): string {
  const a = `<!-- ${nome}:inicio -->`;
  const b = `<!-- ${nome}:fim -->`;
  const ini = texto.indexOf(a);
  const fim = texto.indexOf(b);
  if (ini < 0 || fim < ini) throw new Error(`Marcadores "${nome}" ausentes no README.`);
  return texto.slice(0, ini + a.length) + '\n' + conteudo.trim() + '\n' + texto.slice(fim);
}

/** Índice ordenado por frequência: estilos, referências, ocorrências (desc), depois id. */
export function montarIndice(fichas: readonly Ficha[], catalogo: readonly ItemCatalogo[]): { linhas: LinhaIndice[]; desconhecidos: string[] } {
  const porId = new Map(catalogo.map((c) => [c.id, c]));
  const acum = new Map<string, { estilos: Set<string>; refs: Set<string>; n: number }>();
  const desconhecidos = new Set<string>();
  for (const f of fichas) {
    for (const e of f.eventos) {
      for (const t of new Set(e.tecnicas)) {
        if (!porId.has(t)) desconhecidos.add(`${f.id}:${t}`);
        const a = acum.get(t) ?? { estilos: new Set(), refs: new Set(), n: 0 };
        a.estilos.add(f.estilo);
        a.refs.add(f.id);
        a.n++;
        acum.set(t, a);
      }
    }
  }
  const linhas = [...acum.entries()].map(([id, a]) => {
    const c = porId.get(id);
    return {
      id,
      nome: c?.nome ?? '?',
      classificacao: c?.classificacao ?? '?',
      ticket: c?.ticket ?? '?',
      estilos: [...a.estilos].sort(),
      referencias: [...a.refs].sort(),
      ocorrencias: a.n,
    };
  });
  linhas.sort((x, y) => y.estilos.length - x.estilos.length || y.referencias.length - x.referencias.length || y.ocorrencias - x.ocorrencias || x.id.localeCompare(y.id));
  return { linhas, desconhecidos: [...desconhecidos].sort() };
}

const naV1 = (l: LinhaIndice) => l.classificacao.toLowerCase().startsWith('bloco existente');

/** As `n` técnicas mais frequentes que não existem na v1 (nem são gravação), transversais primeiro. */
export function prioridade(linhas: readonly LinhaIndice[], n = 10): LinhaIndice[] {
  return linhas.filter((l) => !naV1(l) && !l.classificacao.toLowerCase().startsWith('gravação')).slice(0, n);
}

const fmt = (v: number) => v.toFixed(1).replace('.', ',');

export function tabelaContagem(fichas: readonly Ficha[]): string {
  const ls = ['| Referência | Estilo | Duração (s) | Eventos detectados | Classificados | % | Eventos gráficos (texto ou gráfico) | Gráficos/min | Eventos/min |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |'];
  let tot = 0;
  let cls = 0;
  for (const f of fichas) {
    const d = f.eventos.length;
    const c = f.eventos.filter((e) => e.classificado).length;
    const g = f.eventos.filter((e) => /gráfico|texto/i.test(e.camada)).length;
    tot += d;
    cls += c;
    ls.push(`| ${f.id} | ${f.estilo} | ${fmt(f.duracaoS)} | ${d} | ${c} | ${d ? Math.round((100 * c) / d) : 0}% | ${g} | ${fmt((g * 60) / (f.duracaoS || 1))} | ${fmt((d * 60) / (f.duracaoS || 1))} |`);
  }
  ls.push(`| **Total** | | | **${tot}** | **${cls}** | **${tot ? Math.round((100 * cls) / tot) : 0}%** | | | |`);
  return ls.join('\n');
}

export function tabelaIndice(linhas: readonly LinhaIndice[]): string {
  const ls = ['| # | Técnica | Estilos | Nº de estilos | Referências | Ocorrências | Classificação | Ticket |', '| ---: | --- | --- | ---: | --- | ---: | --- | --- |'];
  linhas.forEach((l, i) => ls.push(`| ${i + 1} | \`${l.id}\` ${l.nome} | ${l.estilos.join(', ')} | ${l.estilos.length} | ${l.referencias.join(', ')} | ${l.ocorrencias} | ${l.classificacao} | ${l.ticket} |`));
  return ls.join('\n');
}

export function tabelaPrioridade(linhas: readonly LinhaIndice[]): string {
  const ls = ['| # | Técnica | Alcance | Estilos | Ocorrências | Classificação | Ticket |', '| ---: | --- | --- | --- | ---: | --- | --- |'];
  linhas.forEach((l, i) => ls.push(`| ${i + 1} | \`${l.id}\` ${l.nome} | ${l.estilos.length >= 2 ? 'transversal' : 'específica'} | ${l.estilos.join(', ')} | ${l.ocorrencias} | ${l.classificacao} | ${l.ticket} |`));
  return ls.join('\n');
}

/** Lê a pasta do banco, monta tudo e (opcionalmente) reescreve o README. */
export function gerarIndice(pasta: string, escrever: boolean): { fichas: Ficha[]; linhas: LinhaIndice[]; prioridade: LinhaIndice[]; desconhecidos: string[]; markdown: string } {
  const readmeArq = join(pasta, 'README.md');
  let readme = readFileSync(readmeArq, 'utf8');
  const catalogo = lerCatalogo(readme);
  const fichas = readdirSync(pasta)
    .filter((n) => n.endsWith('.md') && n !== 'README.md' && !n.startsWith('_'))
    .sort()
    .map((n) => lerFicha(readFileSync(join(pasta, n), 'utf8'), basename(n, '.md')));
  const { linhas, desconhecidos } = montarIndice(fichas, catalogo);
  const prio = prioridade(linhas);
  const contagem = tabelaContagem(fichas);
  const indice = tabelaIndice(linhas);
  const tPrio = tabelaPrioridade(prio);
  if (escrever) {
    readme = trocarMarcadores(readme, 'contagem', contagem);
    readme = trocarMarcadores(readme, 'indice', indice);
    readme = trocarMarcadores(readme, 'prioridade', tPrio);
    writeFileSync(readmeArq, readme);
  }
  return { fichas, linhas, prioridade: prio, desconhecidos, markdown: [contagem, indice, tPrio].join('\n\n') };
}
