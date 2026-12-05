// Ferramenta interna (T07): monta a tabela em Markdown da amostra gerada por
// `amostra-transcricao.ts`.
//
//   node ferramentas/amostra-tabela.ts [saida-dir]   → imprime o Markdown no stdout

import { readFileSync } from 'node:fs';
import { join } from 'node:path';

type Linha = {
  clipe: string;
  i: number;
  tipo: string;
  texto: string;
  lado: 'inicio' | 'fim';
  cru: number;
  realinhado: number;
  energia: number;
  criterioEnergia: string;
  ambiguo: boolean;
  ouvido: string;
  ouvidoOk: boolean;
};

const dir = process.argv[2] ?? 'testes/saidas/t07';
const linhas = JSON.parse(readFileSync(join(dir, 'amostra.json'), 'utf8')) as Linha[];
const ms = (x: number) => Math.round(x * 1000);
const curto = (t: string, lado: string) => {
  const ps = t.split(' ');
  return (lado === 'inicio' ? ps.slice(0, 4).join(' ') + (ps.length > 4 ? '…' : '') : (ps.length > 4 ? '…' : '') + ps.slice(-4).join(' ')).replace(/\|/g, '/');
};

const out: string[] = [];
out.push('| clipe | # | palavra | tipo | borda | whisper | realinhado | medida (energia) | erro whisper (ms) | erro realinhado (ms) | re-transcrição na borda realinhada |');
out.push('| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |');
for (const l of linhas) {
  out.push(
    `| ${l.clipe} | ${l.i} | ${l.texto} | ${l.tipo} | ${l.lado} | ${l.cru.toFixed(2)} | ${l.realinhado.toFixed(2)} | ${l.energia.toFixed(2)} (${l.criterioEnergia}${l.ambiguo ? ', ambígua' : ''}) | ${ms(l.cru - l.energia)} | ${ms(l.realinhado - l.energia)} | ${l.ouvidoOk ? 'ok' : 'não'}: "${curto(l.ouvido, l.lado)}" |`,
  );
}
const resumo = (xs: number[]) => {
  const a = xs.map(Math.abs).sort((x, y) => x - y);
  return {
    media: Math.round(a.reduce((s, x) => s + x, 0) / a.length),
    mediana: a[Math.floor(a.length / 2)]!,
    max: a[a.length - 1]!,
    ok: `${a.filter((x) => x <= 80).length}/${a.length}`,
  };
};
out.push('', '## Resumo (erro absoluto contra a borda medida pela energia)', '');
out.push('| clipe | conjunto | bordas | variante | média (ms) | mediana (ms) | máximo (ms) | ≤ 80 ms |');
out.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
for (const clipe of [...new Set(linhas.map((l) => l.clipe)), 'todos']) {
  for (const conjunto of ['todas', 'junto a pausa', 'sem pausa']) {
    const ls = linhas.filter(
      (l) =>
        (clipe === 'todos' || l.clipe === clipe) &&
        (conjunto === 'todas' || (conjunto === 'junto a pausa') === (l.criterioEnergia === 'limiar')),
    );
    if (!ls.length) continue;
    for (const [nome, campo] of [['whisper', 'cru'], ['realinhado', 'realinhado']] as const) {
      const r = resumo(ls.map((l) => ms(l[campo] - l.energia)));
      out.push(`| ${clipe} | ${conjunto} | ${ls.length} | ${nome} | ${r.media} | ${r.mediana} | ${r.max} | ${r.ok} |`);
    }
  }
}
const ok = linhas.filter((l) => l.ouvidoOk).length;
out.push('', `Re-transcrição na borda realinhada começando/terminando pela palavra: ${ok} de ${linhas.length}.`);
console.log(out.join('\n'));
