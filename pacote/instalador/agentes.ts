// Adaptador de subagentes (T20, D4): converte as definições neutras de
// `agentes/*.md` para o formato de cada host. As fontes dos formatos estão em
// `docs/hosts.md`.
//
// Uso (chamado pelo `instalar.sh` com o Node do runtime):
//
//   node agentes.ts --origem <pasta agentes/> --host <claude|codex|antigravity> --destino <pasta>
//
// Escreve um arquivo por agente e imprime no stdout o caminho de cada arquivo
// ou pasta criado, um por linha (o instalador guarda a lista para remover
// agentes que saírem do pacote numa atualização). Erros vão para o stderr,
// com saída 1.
//
// Definição neutra (`agentes/<nome>.md`):
//
//   ---
//   name: seueditor-qa             # obrigatório: minúsculas, dígitos e hífens; igual ao nome do arquivo
//   description: Quando usar...    # obrigatório: uma linha
//   modelo: herdar                 # opcional: herdar (padrão) | rapido | forte
//   ---
//   Instruções do subagente (Markdown), em PT-BR.
//
// As ferramentas não são declaradas: o subagente herda as do host (os nomes de
// ferramentas mudam de host para host; um nome errado trava o subagente no
// Antigravity).

import { mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export type Host = 'claude' | 'codex' | 'antigravity';
export const HOSTS: readonly Host[] = ['claude', 'codex', 'antigravity'];

export type Modelo = 'herdar' | 'rapido' | 'forte';
const MODELOS: readonly Modelo[] = ['herdar', 'rapido', 'forte'];

export interface AgenteNeutro {
  nome: string;
  descricao: string;
  modelo: Modelo;
  instrucoes: string;
}

/** Um arquivo gerado: caminho relativo à pasta de agentes do host e conteúdo. */
export interface ArquivoAgente {
  /** Relativo à pasta de destino (ex.: `seueditor-qa.md`, `seueditor-qa/agent.md`). */
  caminho: string;
  /** O que o instalador registra e remove (o arquivo, ou a pasta do agente no Antigravity). */
  entrada: string;
  conteudo: string;
}

const NOME_VALIDO = /^[a-z0-9][a-z0-9-]*$/;
const AVISO = 'Gerado pelo instalador do Seu Editor. Não edite: a próxima atualização sobrescreve.';

function semAspas(valor: string): string {
  const v = valor.trim();
  if (v.length >= 2 && ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'")))) {
    return v.slice(1, -1);
  }
  return v;
}

/** Lê uma definição neutra. `origem` só aparece nas mensagens de erro. */
export function lerAgenteNeutro(texto: string, origem = 'agente'): AgenteNeutro {
  const linhas = texto.replace(/\r\n/g, '\n').split('\n');
  if (linhas[0] !== '---') throw new Error(`${origem}: o arquivo precisa começar com um frontmatter (---).`);
  const fim = linhas.indexOf('---', 1);
  if (fim < 0) throw new Error(`${origem}: o frontmatter não foi fechado com ---.`);
  const campos: Record<string, string> = {};
  for (const linha of linhas.slice(1, fim)) {
    if (!linha.trim() || linha.trim().startsWith('#')) continue;
    const m = /^([A-Za-z_][\w-]*):\s*(.*)$/.exec(linha);
    if (!m) throw new Error(`${origem}: linha inválida no frontmatter: "${linha}".`);
    campos[m[1]!] = semAspas(m[2]!.replace(/\s+#.*$/, ''));
  }
  const nome = campos.name ?? '';
  const descricao = campos.description ?? '';
  const modelo = (campos.modelo || 'herdar') as Modelo;
  if (!NOME_VALIDO.test(nome)) throw new Error(`${origem}: "name" ausente ou inválido (use minúsculas, dígitos e hífens).`);
  if (!descricao) throw new Error(`${origem}: "description" é obrigatório.`);
  if (!MODELOS.includes(modelo)) throw new Error(`${origem}: "modelo" deve ser ${MODELOS.join(', ')}.`);
  const instrucoes = linhas.slice(fim + 1).join('\n').trim();
  if (!instrucoes) throw new Error(`${origem}: faltam as instruções do subagente depois do frontmatter.`);
  return { nome, descricao, modelo, instrucoes };
}

/** String YAML entre aspas duplas (o JSON é um subconjunto válido). */
const yaml = (s: string) => JSON.stringify(s);

/** String básica do TOML (mesmos escapes do JSON para o que JSON.stringify gera). */
const tomlBasica = (s: string) => JSON.stringify(s);

/** String multilinha básica do TOML (`"""`), escapando `\` e `"`. */
function tomlMultilinha(s: string): string {
  return `"""\n${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}\n"""`;
}

/** Converte um agente neutro para o formato do host. */
export function gerarAgente(agente: AgenteNeutro, host: Host): ArquivoAgente {
  const { nome, descricao, modelo, instrucoes } = agente;
  switch (host) {
    case 'claude': {
      // ~/.claude/agents/<nome>.md: frontmatter YAML (name, description, model) + prompt.
      const modeloClaude = { herdar: 'inherit', rapido: 'haiku', forte: 'opus' }[modelo];
      const conteudo = [
        '---',
        `name: ${nome}`,
        `description: ${yaml(descricao)}`,
        `model: ${modeloClaude}`,
        '---',
        `<!-- ${AVISO} -->`,
        '',
        instrucoes,
        '',
      ].join('\n');
      return { caminho: `${nome}.md`, entrada: `${nome}.md`, conteudo };
    }
    case 'codex': {
      // ~/.codex/agents/<nome>.toml: name, description, developer_instructions (+ esforço).
      const linhas = [
        `# ${AVISO}`,
        `name = ${tomlBasica(nome)}`,
        `description = ${tomlBasica(descricao)}`,
      ];
      if (modelo === 'rapido') linhas.push('model_reasoning_effort = "low"');
      if (modelo === 'forte') linhas.push('model_reasoning_effort = "high"');
      linhas.push(`developer_instructions = ${tomlMultilinha(instrucoes)}`, '');
      return { caminho: `${nome}.toml`, entrada: `${nome}.toml`, conteudo: linhas.join('\n') };
    }
    case 'antigravity': {
      // ~/.gemini/config/agents/<nome>/agent.md: frontmatter (name, description, model, ...) + prompt.
      const modeloAg = { herdar: 'inherit', rapido: 'flash', forte: 'pro' }[modelo];
      const conteudo = [
        '---',
        `name: ${nome}`,
        `description: ${yaml(descricao)}`,
        `model: ${modeloAg}`,
        'mainAgent: false',
        'subagent: true',
        '---',
        `<!-- ${AVISO} -->`,
        '',
        instrucoes,
        '',
      ].join('\n');
      return { caminho: join(nome, 'agent.md'), entrada: nome, conteudo };
    }
  }
}

/** Lê todas as definições de `origem` (ignora LEIAME.md e arquivos ocultos). */
export function lerAgentes(origem: string): AgenteNeutro[] {
  let nomes: string[];
  try {
    nomes = readdirSync(origem);
  } catch {
    return [];
  }
  return nomes
    .filter((n) => n.endsWith('.md') && !n.startsWith('.') && n.toUpperCase() !== 'LEIAME.MD')
    .sort()
    .map((n) => {
      const agente = lerAgenteNeutro(readFileSync(join(origem, n), 'utf8'), n);
      if (`${agente.nome}.md` !== n) throw new Error(`${n}: o "name" (${agente.nome}) precisa ser igual ao nome do arquivo.`);
      return agente;
    });
}

/**
 * Escreve os agentes do host em `destino`. Cada arquivo é gravado num
 * temporário e renomeado, para nunca deixar um agente pela metade.
 * Devolve as entradas criadas (relativas a `destino`).
 */
export function instalarAgentes(origem: string, host: Host, destino: string): string[] {
  const arquivos = lerAgentes(origem).map((a) => gerarAgente(a, host));
  mkdirSync(destino, { recursive: true });
  for (const arq of arquivos) {
    const final = join(destino, arq.caminho);
    mkdirSync(dirname(final), { recursive: true });
    const tmp = join(dirname(final), `.${basename(final)}.seueditor-tmp`);
    writeFileSync(tmp, arq.conteudo);
    renameSync(tmp, final);
  }
  return arquivos.map((a) => a.entrada);
}

function principal(args: string[]): number {
  const valor = (flag: string) => {
    const i = args.indexOf(flag);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const origem = valor('--origem');
  const host = valor('--host') as Host | undefined;
  const destino = valor('--destino');
  if (!origem || !destino || !host || !HOSTS.includes(host)) {
    process.stderr.write('Uso: node agentes.ts --origem <pasta> --host <claude|codex|antigravity> --destino <pasta>\n');
    return 2;
  }
  try {
    for (const entrada of instalarAgentes(origem, host, destino)) process.stdout.write(`${join(destino, entrada)}\n`);
    return 0;
  } catch (erro) {
    process.stderr.write(`ERRO: ${(erro as Error).message}\n`);
    return 1;
  }
}

const executadoDireto = process.argv[1] !== undefined && resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (executadoDireto) process.exitCode = principal(process.argv.slice(2));
