// V31, teste de escolha: passa os roteiros de testes/v31/roteiros-escolha.json pelo fluxo normal da
// skill (o comando `estilo sugerir --texto ... --json`, sem perfil) e confere a primeira sugestão
// contra o estilo esperado. Os ambíguos só registram a sugestão, a alternativa e o motivo.
//
// Uso: SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v31/escolha.ts [--saida testes/saidas/v31/escolha]

import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { RAIZ } from '../vitrine/montagem.ts';

type Roteiro = { id: string; esperado: string | null; ambiguo?: string; texto: string };
type Sugestao = { id: string; nome: string; pontos: number; motivo: string };

const { values } = parseArgs({ options: { saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v31', 'escolha') } } });
const saida = values.saida!;
mkdirSync(saida, { recursive: true });
const { roteiros } = JSON.parse(readFileSync(join(RAIZ, 'testes', 'v31', 'roteiros-escolha.json'), 'utf8')) as { roteiros: Roteiro[] };
// Uma pasta do usuário vazia: sem perfil.md, a escolha vem só do roteiro.
const pastaUsuario = mkdtempSync(join(tmpdir(), 'seueditor-v31-'));
const linhas: string[] = [];
const resultado: unknown[] = [];
let certos = 0;
let comEsperado = 0;
try {
  for (const r of roteiros) {
    const saidaCli = execFileSync(process.execPath, [join(RAIZ, 'pacote', 'scripts', 'seueditor.ts'), 'estilo', 'sugerir', '--texto', r.texto, '--json'], {
      encoding: 'utf8',
      env: { ...process.env, SEUEDITOR_PASTA: pastaUsuario },
    });
    const env = JSON.parse(saidaCli.trim().split('\n').pop()!) as { ok: boolean; dados: { sugestoes?: Sugestao[] } & Record<string, unknown> };
    const sugestoes = (env.dados.sugestoes ?? []) as Sugestao[];
    const primeira = sugestoes[0];
    const ok = r.esperado ? primeira?.id === r.esperado : null;
    if (r.esperado) {
      comEsperado++;
      if (ok) certos++;
    }
    resultado.push({ ...r, sugestoes });
    linhas.push(
      `| ${r.id} | ${r.esperado ?? `ambíguo: ${r.ambiguo}`} | ${primeira ? `\`${primeira.id}\` (${primeira.pontos})` : '—'} | ${sugestoes[1] ? `\`${sugestoes[1].id}\` (${sugestoes[1].pontos})` : '—'} | ${primeira?.motivo ?? ''} | ${ok === null ? '—' : ok ? 'certo' : '**errado**'} |`,
    );
  }
} finally {
  rmSync(pastaUsuario, { recursive: true, force: true });
}
writeFileSync(join(saida, 'resultado.json'), JSON.stringify({ certos, total: comEsperado, roteiros: resultado }, null, 2) + '\n');
writeFileSync(
  join(saida, 'resultado.md'),
  `# Teste de escolha (V31)\n\nFluxo: \`seueditor estilo sugerir --texto <roteiro> --json\`, sem perfil (a skill confirma depois pela árvore de \`references/sistema-de-estilos.md\`).\n\n**${certos} de ${comEsperado}** com o estilo esperado na primeira sugestão (meta: 12 de 14).\n\n| Roteiro | Esperado | 1ª sugestão (pontos) | Alternativa | Motivo | Resultado |\n| --- | --- | --- | --- | --- | --- |\n${linhas.join('\n')}\n`,
);
console.log(`${certos}/${comEsperado} certos; ${join(saida, 'resultado.md')}`);
