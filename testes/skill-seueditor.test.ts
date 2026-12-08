// T19: skill `seueditor` (frontmatter, referências, comandos citados) e o
// subagente opcional. Sem motor: só lê os arquivos e o registro de comandos.

import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Comando } from '../pacote/scripts/cli.ts';
import { comandos } from '../pacote/scripts/comandos/index.ts';
import { gerarAgente, HOSTS, lerAgentes } from '../pacote/instalador/agentes.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SKILL = join(RAIZ, 'pacote', 'skills', 'seueditor');
const REFERENCIAS = ['direcao-editorial.md', 'sistema-de-estilos.md', 'composicao-hibrida.md', 'checklist-qa.md', 'extras.md', 'ajustes-e-memoria.md', 'gravacao.md'];
const texto = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
// V24+: as regras de direção de cada estilo ficam em references/estilos/<id>.md (entram na conferência).
const pastaEstilosRef = join(SKILL, 'references', 'estilos');
const arquivos = [
  join(SKILL, 'SKILL.md'),
  ...readdirSync(join(SKILL, 'references')).filter((f) => f.endsWith('.md')).map((f) => join(SKILL, 'references', f)),
  ...(existsSync(pastaEstilosRef) ? readdirSync(pastaEstilosRef).filter((f) => f.endsWith('.md')).map((f) => join(pastaEstilosRef, f)) : []),
];

/** Trechos de código de um Markdown: blocos cercados e `código` em linha. */
export function trechosDeCodigo(md: string): string[] {
  const trechos: string[] = [];
  const semBlocos = md.replace(/```[^\n]*\n([\s\S]*?)```/g, (_, corpo: string) => {
    trechos.push(...corpo.split('\n'));
    return '';
  });
  for (const m of semBlocos.matchAll(/`([^`\n]+)`/g)) trechos.push(m[1]!);
  return trechos;
}

/** Comandos citados: `"$CLI" <...>` e `seueditor <...>` (não `seueditor-instalar`, nem `seueditor-bloco.js`). */
export function comandosCitados(md: string): string[][] {
  const lista: string[][] = [];
  for (const trecho of trechosDeCodigo(md)) {
    for (const m of trecho.matchAll(/(?:"\$CLI"|(?<![\w/.-])seueditor)\s+([^|#\n]+)/g)) {
      const tokens = m[1]!.trim().split(/\s+/);
      if (!tokens[0] || !/^[a-z]/.test(tokens[0])) continue;
      lista.push(tokens);
    }
  }
  return lista;
}

function localizar(tokens: string[]): { comando: Comando | undefined; caminho: string[] } {
  let lista: Comando[] = comandos;
  let atual: Comando | undefined;
  const caminho: string[] = [];
  for (const t of tokens) {
    const c = lista.find((y) => y.nome === t);
    if (!c) break;
    atual = c;
    caminho.push(t);
    lista = c.subcomandos ?? [];
  }
  return { comando: atual, caminho };
}

describe('skill seueditor', () => {
  const m = /^---\n([\s\S]*?)\n---\n/.exec(texto);

  it('frontmatter válido nos 3 hosts: só name e description, name igual à pasta', () => {
    assert.ok(m, 'SKILL.md sem frontmatter');
    const campos = Object.fromEntries(
      m[1]!.split('\n').map((l) => {
        const i = l.indexOf(':');
        assert.ok(i > 0, `linha inválida no frontmatter: ${l}`);
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      }),
    );
    assert.deepEqual(Object.keys(campos).sort(), ['description', 'name']);
    assert.equal(campos.name, 'seueditor');
    assert.match(campos.name!, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.doesNotMatch(campos.name!, /claude|anthropic/);
    const d = campos.description!;
    assert.ok(d.length >= 20 && d.length <= 1024, `description com ${d.length} caracteres`);
    assert.doesNotMatch(d, /[<>]/);
    assert.doesNotMatch(d, /^["'|>]/);
  });

  it('as 7 referências existem e as citadas na SKILL.md também', () => {
    const existentes = readdirSync(join(SKILL, 'references'));
    for (const r of REFERENCIAS) assert.ok(existentes.includes(r), r);
    const citadas = new Set([...arquivos.flatMap((a) => [...readFileSync(a, 'utf8').matchAll(/references\/([a-z0-9-]+\.md)/g)].map((x) => x[1]!))]);
    for (const r of citadas) assert.ok(existsSync(join(SKILL, 'references', r)), `citada e ausente: ${r}`);
    for (const r of REFERENCIAS.filter((x) => x !== 'checklist-qa.md')) assert.ok(texto.includes(`references/${r}`), `SKILL.md não cita ${r}`);
  });

  it('o fluxo segue a ordem do ticket (receber → … → entrega)', () => {
    const ordem = ['receber', 'normalizar', 'transcrever', 'transcricao revisar', 'cortes sugerir', 'cortes conferir', 'rastrear', 'musica receber', 'decupagem.json', 'compor', 'mixar', 'qa', 'previa', 'renderizar'];
    let pos = 0;
    for (const passo of ordem) {
      const i = texto.indexOf(passo, pos);
      assert.ok(i >= 0, `"${passo}" fora de ordem ou ausente`);
      pos = i;
    }
  });

  it('todo comando citado na SKILL.md e nas references existe na CLI, com as opções usadas', () => {
    let vistos = 0;
    const usados = new Set<string>();
    for (const arq of arquivos) {
      for (const tokens of comandosCitados(readFileSync(arq, 'utf8'))) {
        const { comando, caminho } = localizar(tokens);
        assert.ok(comando?.executar, `${arq}: comando inexistente em "seueditor ${tokens.join(' ')}"`);
        usados.add(caminho.join(' '));
        for (const op of tokens.filter((t) => t.startsWith('--')).map((t) => t.slice(2).split('=')[0]!)) {
          if (op === 'json' || op === 'help') continue;
          assert.ok(comando!.opcoes?.some((o) => o.nome === op), `${arq}: opção --${op} não existe em "seueditor ${caminho.join(' ')}"`);
        }
        vistos++;
      }
    }
    assert.ok(vistos >= 40, `só ${vistos} comandos citados`);
    for (const c of ['receber', 'normalizar', 'transcrever', 'transcricao corrigir', 'cortes sugerir', 'cortes decidir', 'cortes adicionar', 'cortes timeline', 'cortes conferir', 'rastrear', 'musica receber', 'extras receber', 'extras descrever', 'compor', 'mixar', 'qa', 'previa', 'renderizar', 'aprendizado gravar', 'aprendizado esquecer', 'aprendizado listar', 'tomadas', 'conferir-gravacao']) {
      assert.ok(usados.has(c), `a skill não ensina "seueditor ${c}"`);
    }
  });

  it('o extrator acha comandos e ignora nomes parecidos', () => {
    const md = 'Use `seueditor-instalar` e `seueditor-bloco.js`.\n\n```sh\n"$CLI" qa <p> --final --json\nseueditor cortes timeline --projeto <p>\n```\nE `seueditor mixar <p>`.';
    assert.deepEqual(comandosCitados(md).map((t) => t.slice(0, 2).join(' ')), ['qa <p>', 'cortes timeline', 'mixar <p>']);
  });

  it('portável: sem recursos de um host só', () => {
    for (const arq of arquivos) {
      const t = readFileSync(arq, 'utf8');
      assert.doesNotMatch(t, /\bhooks?\b/i, `${arq} cita hook`);
      assert.doesNotMatch(t, /Artifact|~\/\.claude|~\/\.codex|~\/\.gemini|Task tool/, `${arq} cita recurso de um host`);
    }
    assert.match(texto, /funciona igual sem eles/);
  });
});

describe('subagente opcional seueditor-qa-visual', () => {
  it('a definição neutra é lida pelo adaptador e gera os 3 formatos', () => {
    const agentes = lerAgentes(join(RAIZ, 'pacote', 'agentes'));
    const qa = agentes.find((a) => a.nome === 'seueditor-qa-visual');
    assert.ok(qa, 'pacote/agentes/seueditor-qa-visual.md ausente');
    for (const host of HOSTS) assert.ok(gerarAgente(qa, host).conteudo.includes('folha de risco'));
    assert.match(texto, /seueditor-qa-visual/);
  });
});
