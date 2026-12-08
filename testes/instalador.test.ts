// Instalador multi-host (T20): `pacote/instalar.sh` e o adaptador de subagentes.
//
// SEGURANÇA: todo teste roda com HOME, SEUEDITOR_APLICATIVOS e as pastas do
// Seu Editor dentro de testes/saidas/t20/. Nada é escrito em ~/.claude,
// ~/.codex, ~/.gemini ou ~/Documents, e o runtime nunca é baixado
// (--sem-runtime; o "Node do runtime" é um link para o Node dos testes).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import {
  chmodSync,
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gerarAgente, lerAgenteNeutro, type AgenteNeutro } from '../pacote/instalador/agentes.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PACOTE = join(RAIZ, 'pacote');
const SAIDAS = join(RAIZ, 'testes', 'saidas', 't20');

let base: string;
before(() => {
  mkdirSync(SAIDAS, { recursive: true });
  base = mkdtempSync(join(SAIDAS, 'execucao-'));
});
after(() => {
  if (!process.env.SEUEDITOR_MANTER_SAIDAS) rmSync(base, { recursive: true, force: true });
});

let contador = 0;

function escrever(caminho: string, conteudo: string | Buffer) {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, conteudo);
}

const AGENTE_QA = `---
name: seueditor-qa
description: Confere um render do Seu Editor e lista problemas objetivos.
modelo: rapido
---
Você confere vídeos. Use "aspas" e barras \\ sem medo.
Nunca edite arquivos.
`;

/** Pacote falso: cópia do pacote real com versão própria, skills e agentes de exemplo. */
function criarPacote(versao: string, opcoes: { skills?: string[]; agentes?: boolean } = {}): string {
  const destino = join(base, `pacote-${versao}-${contador++}`);
  cpSync(PACOTE, destino, {
    recursive: true,
    filter: (origem) => !origem.includes(`${join('instalador', 'bin')}`),
  });
  writeFileSync(join(destino, 'versao.json'), JSON.stringify({ versao }, null, 2) + '\n');
  for (const nome of opcoes.skills ?? ['seueditor', 'seueditor-instalar']) {
    escrever(
      join(destino, 'skills', nome, 'SKILL.md'),
      `---\nname: ${nome}\ndescription: Skill de exemplo ${nome} (versão ${versao}).\n---\n\n# ${nome}\n\nVersão ${versao}.\n`,
    );
    escrever(join(destino, 'skills', nome, 'references', 'guia.md'), `Guia de ${nome}, versão ${versao}.\n`);
  }
  if (opcoes.agentes !== false) escrever(join(destino, 'agentes', 'seueditor-qa.md'), AGENTE_QA);
  return destino;
}

interface Ambiente {
  home: string;
  aplicativos: string;
  pasta: string;
  motor: string;
}

type HostSimulado = 'claude' | 'codex' | 'antigravity';

/** HOME falso com os marcadores de detecção dos hosts pedidos. */
function criarAmbiente(hosts: HostSimulado[], opcoes: { node?: boolean } = {}): Ambiente {
  const raiz = join(base, `ambiente-${contador++}`);
  const home = join(raiz, 'home');
  const aplicativos = join(raiz, 'Applications');
  mkdirSync(home, { recursive: true });
  mkdirSync(aplicativos, { recursive: true });
  // Um marcador diferente por host, para cobrir as três formas de detecção.
  if (hosts.includes('claude')) mkdirSync(join(aplicativos, 'Claude.app', 'Contents'), { recursive: true });
  if (hosts.includes('codex')) mkdirSync(join(home, '.codex'), { recursive: true });
  if (hosts.includes('antigravity')) mkdirSync(join(home, '.gemini', 'antigravity'), { recursive: true });
  const pasta = join(home, 'Documents', 'Seu Editor');
  const motor = join(pasta, '.motor');
  if (opcoes.node !== false) {
    // "Runtime" já instalado: o Node é o dos testes, e um arquivo representa o resto.
    mkdirSync(join(motor, 'runtime', 'node', 'bin'), { recursive: true });
    symlinkSync(process.execPath, join(motor, 'runtime', 'node', 'bin', 'node'));
    escrever(join(motor, 'runtime', '.instalado', 'node'), 'v22.23.5 e7131995');
    escrever(join(motor, 'runtime', 'modelos', 'modelo.bin'), Buffer.from(Array.from({ length: 4096 }, (_, i) => (i * 31) % 256)));
    escrever(join(motor, 'cache', 'hyperframes', 'x.txt'), 'cache');
  }
  return { home, aplicativos, pasta, motor };
}

interface Execucao {
  status: number | null;
  sinal: NodeJS.Signals | null;
  saida: string;
}

function instalar(pacote: string, amb: Ambiente, args: string[] = ['--sem-runtime'], extra: Record<string, string> = {}): Execucao {
  const env: Record<string, string> = {
    HOME: amb.home,
    SEUEDITOR_APLICATIVOS: amb.aplicativos,
    PATH: '/usr/bin:/bin',
    ...extra,
  };
  const r = spawnSync('/bin/bash', [join(pacote, 'instalar.sh'), ...args], { env, encoding: 'utf8' });
  return { status: r.status, sinal: r.signal, saida: `${r.stdout}${r.stderr}` };
}

/** Mapa caminho relativo -> sha256 (ou destino do link) de toda a árvore. */
function arvore(pasta: string, ignorar: (rel: string) => boolean = () => false): Record<string, string> {
  const mapa: Record<string, string> = {};
  if (!existsSync(pasta)) return mapa;
  const andar = (dir: string) => {
    for (const nome of readdirSync(dir).sort()) {
      const caminho = join(dir, nome);
      const rel = relative(pasta, caminho);
      if (ignorar(rel)) continue;
      const st = lstatSync(caminho);
      if (st.isSymbolicLink()) mapa[rel] = `link:${readlinkSync(caminho)}`;
      else if (st.isDirectory()) {
        mapa[`${rel}/`] = 'dir';
        andar(caminho);
      } else mapa[rel] = createHash('sha256').update(readFileSync(caminho)).digest('hex');
    }
  };
  andar(pasta);
  return mapa;
}

const lerJson = (caminho: string) => JSON.parse(readFileSync(caminho, 'utf8'));

const PASTAS_SKILLS: Record<HostSimulado, string[]> = {
  claude: ['.claude', 'skills'],
  codex: ['.agents', 'skills'],
  antigravity: ['.gemini', 'config', 'skills'],
};
const ARQUIVO_AGENTE: Record<HostSimulado, string[]> = {
  claude: ['.claude', 'agents', 'seueditor-qa.md'],
  codex: ['.codex', 'agents', 'seueditor-qa.toml'],
  antigravity: ['.gemini', 'config', 'agents', 'seueditor-qa', 'agent.md'],
};

/** Dados do usuário simulados (D8), incluindo binários. */
function criarDadosUsuario(pasta: string) {
  escrever(join(pasta, 'perfil.md'), '# Minha marca\n\nNome: Fulana\n@: @fulana\n');
  escrever(join(pasta, 'aprendizado.md'), '- Prefere cortes mais secos.\n');
  escrever(join(pasta, 'estilos', 'meu-estilo.json'), '{"nome":"meu"}\n');
  escrever(join(pasta, 'recebidos', 'video.mov'), Buffer.from(Array.from({ length: 10_000 }, (_, i) => (i * 7) % 256)));
  escrever(join(pasta, 'projetos', '2026-12-04-tema', 'timeline.json'), '{"cortes":[]}\n');
  escrever(join(pasta, 'projetos', '2026-12-04-tema', 'plano.md'), 'plano\n');
  escrever(join(pasta, 'prontos', 'tema-v1.mp4'), Buffer.from([0, 0, 0, 24, 102, 116, 121, 112]));
}
const dadosUsuario = (pasta: string) => arvore(pasta, (rel) => rel === '.motor' || rel.startsWith('.motor'));

describe('instalar.sh: hosts', () => {
  it('sem host: instala o motor, cria as pastas e sai com 4', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente([]);
    const r = instalar(pacote, amb);
    assert.equal(r.status, 4, r.saida);
    assert.match(r.saida, /NENHUM HOST ENCONTRADO/);
    for (const sub of ['recebidos', 'projetos', 'prontos', 'estilos']) assert.ok(existsSync(join(amb.pasta, sub)), sub);
    for (const item of ['scripts/seueditor.ts', 'estilos', 'motion/catalogo.json', 'som/catalogo.json', 'rastreamento', 'instalador/runtime.sh', 'instalador/agentes.ts', 'skills/seueditor/SKILL.md', 'instalar.sh', 'bin/seueditor']) {
      assert.ok(existsSync(join(amb.motor, item)), item);
    }
    const inst = lerJson(join(amb.motor, 'instalado.json'));
    assert.equal(inst.versao, '1.0.0');
    assert.equal(inst.modo, 'instalacao');
    assert.equal(inst.versaoAnterior, null);
    assert.deepEqual(inst.hosts, []);
    assert.deepEqual([...inst.skills].sort(), ['seueditor', 'seueditor-instalar']);
    for (const h of ['.claude', '.agents', '.gemini']) assert.ok(!existsSync(join(amb.home, h)), h);
    // O runtime pré-existente foi levado para o motor novo.
    assert.ok(existsSync(join(amb.motor, 'runtime', '.instalado', 'node')));
  });

  it('respeita SEUEDITOR_PASTA e SEUEDITOR_MOTOR', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente(['claude'], { node: false });
    const pasta = join(base, `pasta-propria-${contador++}`);
    const motor = join(base, `motor-proprio-${contador++}`);
    const r = instalar(pacote, amb, ['--sem-runtime'], { SEUEDITOR_PASTA: pasta, SEUEDITOR_MOTOR: motor });
    assert.equal(r.status, 0, r.saida);
    assert.ok(existsSync(join(pasta, 'projetos')));
    assert.ok(existsSync(join(motor, 'instalado.json')));
    assert.ok(!existsSync(join(amb.home, 'Documents')));
  });

  it('1 host: instala só no Claude', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente(['claude']);
    const r = instalar(pacote, amb);
    assert.equal(r.status, 0, r.saida);
    assert.match(r.saida, /RESULTADO: OK/);
    assert.ok(existsSync(join(amb.home, '.claude', 'skills', 'seueditor', 'SKILL.md')));
    assert.ok(existsSync(join(amb.home, '.claude', 'agents', 'seueditor-qa.md')));
    assert.ok(!existsSync(join(amb.home, '.agents')));
    assert.ok(!existsSync(join(amb.home, '.gemini', 'config')));
    const inst = lerJson(join(amb.motor, 'instalado.json'));
    assert.deepEqual(inst.hosts.map((h: { id: string }) => h.id), ['claude']);
    assert.equal(inst.hosts[0].estadoAgentes, 'gerados');
  });

  it('3 hosts: as skills aparecem nos 3, idênticas às do pacote', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente(['claude', 'codex', 'antigravity']);
    const r = instalar(pacote, amb);
    assert.equal(r.status, 0, r.saida);
    // O instalador não copia `.gitkeep` nem o `.DS_Store` que o Finder cria na pasta do pacote.
    const esperado = arvore(join(pacote, 'skills'), (rel) => rel === '.gitkeep' || rel.split('/').pop() === '.DS_Store');
    for (const host of Object.keys(PASTAS_SKILLS) as HostSimulado[]) {
      assert.deepEqual(arvore(join(amb.home, ...PASTAS_SKILLS[host])), esperado, host);
      assert.ok(existsSync(join(amb.home, ...ARQUIVO_AGENTE[host])), `agente ${host}`);
    }
    const inst = lerJson(join(amb.motor, 'instalado.json'));
    assert.deepEqual(inst.hosts.map((h: { id: string }) => h.id), ['claude', 'codex', 'antigravity']);
  });

  it('3 hosts: os subagentes saem no formato de cada host', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente(['claude', 'codex', 'antigravity']);
    assert.equal(instalar(pacote, amb).status, 0);
    const claude = readFileSync(join(amb.home, ...ARQUIVO_AGENTE.claude), 'utf8');
    assert.match(claude, /^---\nname: seueditor-qa\ndescription: "Confere um render[^\n]*"\nmodel: haiku\n---\n/);
    assert.ok(claude.includes('Você confere vídeos. Use "aspas" e barras \\ sem medo.'));

    const codex = readFileSync(join(amb.home, ...ARQUIVO_AGENTE.codex), 'utf8');
    assert.match(codex, /^# .*\nname = "seueditor-qa"\ndescription = "Confere um render[^\n]*"\nmodel_reasoning_effort = "low"\ndeveloper_instructions = """\n/m);
    assert.ok(codex.includes('Use \\"aspas\\" e barras \\\\ sem medo.'), codex);
    assert.ok(codex.trimEnd().endsWith('"""'));

    const ag = readFileSync(join(amb.home, ...ARQUIVO_AGENTE.antigravity), 'utf8');
    assert.match(ag, /^---\nname: seueditor-qa\ndescription: "Confere[^\n]*"\nmodel: flash\nmainAgent: false\nsubagent: true\n---\n/);
  });

  it('sem o Node do runtime: skills instaladas e subagentes pendentes', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente(['codex'], { node: false });
    const r = instalar(pacote, amb);
    assert.equal(r.status, 0, r.saida);
    assert.match(r.saida, /subagentes pendentes/);
    assert.ok(existsSync(join(amb.home, '.agents', 'skills', 'seueditor-instalar', 'SKILL.md')));
    assert.ok(!existsSync(join(amb.home, '.codex', 'agents')));
    assert.equal(lerJson(join(amb.motor, 'instalado.json')).hosts[0].estadoAgentes, 'pendente');
  });

  it('--host força a instalação num host não detectado', () => {
    const pacote = criarPacote('1.0.0');
    const amb = criarAmbiente([]);
    const r = instalar(pacote, amb, ['--sem-runtime', '--host', 'antigravity']);
    assert.equal(r.status, 0, r.saida);
    assert.ok(existsSync(join(amb.home, '.gemini', 'config', 'skills', 'seueditor', 'SKILL.md')));
  });
});

describe('instalar.sh: atualização (D8)', () => {
  it('de A para B preserva os dados do usuário byte a byte e troca motor e skills', () => {
    const amb = criarAmbiente(['claude', 'codex', 'antigravity']);
    const a = criarPacote('1.0.0', { skills: ['seueditor', 'seueditor-instalar', 'seueditor-antiga'] });
    assert.equal(instalar(a, amb).status, 0);
    criarDadosUsuario(amb.pasta);
    const antes = dadosUsuario(amb.pasta);
    const runtimeAntes = arvore(join(amb.motor, 'runtime'));
    const cacheAntes = arvore(join(amb.motor, 'cache'));
    assert.ok(Object.keys(antes).length >= 10);

    const b = criarPacote('1.1.0');
    escrever(join(b, 'motion', 'novo-na-b.txt'), 'b\n');
    const r = instalar(b, amb);
    assert.equal(r.status, 0, r.saida);
    assert.match(r.saida, /atualizando \(versão instalada: 1\.0\.0\)/);

    assert.deepEqual(dadosUsuario(amb.pasta), antes);
    assert.deepEqual(arvore(join(amb.motor, 'runtime')), runtimeAntes);
    assert.deepEqual(arvore(join(amb.motor, 'cache')), cacheAntes);
    assert.equal(lerJson(join(amb.motor, 'versao.json')).versao, '1.1.0');
    assert.ok(existsSync(join(amb.motor, 'motion', 'novo-na-b.txt')));
    const inst = lerJson(join(amb.motor, 'instalado.json'));
    assert.equal(inst.versao, '1.1.0');
    assert.equal(inst.modo, 'atualizacao');
    assert.equal(inst.versaoAnterior, '1.0.0');
    for (const host of Object.keys(PASTAS_SKILLS) as HostSimulado[]) {
      const skills = join(amb.home, ...PASTAS_SKILLS[host]);
      assert.match(readFileSync(join(skills, 'seueditor', 'SKILL.md'), 'utf8'), /versão 1\.1\.0/);
      assert.ok(!existsSync(join(skills, 'seueditor-antiga')), `skill removida do pacote continua em ${host}`);
    }
    for (const sobra of ['.motor.novo', '.motor.antigo', '.motor.trava']) assert.ok(!existsSync(join(amb.pasta, sobra)), sobra);
  });

  it('não apaga skills do usuário nos hosts', () => {
    const amb = criarAmbiente(['claude']);
    const minha = join(amb.home, '.claude', 'skills', 'minha-skill', 'SKILL.md');
    escrever(minha, 'minha\n');
    assert.equal(instalar(criarPacote('1.0.0'), amb).status, 0);
    assert.equal(instalar(criarPacote('1.1.0'), amb).status, 0);
    assert.equal(readFileSync(minha, 'utf8'), 'minha\n');
  });

  it('uma falha na cópia não altera a instalação anterior', () => {
    const amb = criarAmbiente(['claude', 'codex']);
    assert.equal(instalar(criarPacote('1.0.0'), amb).status, 0);
    criarDadosUsuario(amb.pasta);
    const motorAntes = arvore(amb.motor);
    const dadosAntes = dadosUsuario(amb.pasta);
    const hostsAntes = [arvore(join(amb.home, '.claude')), arvore(join(amb.home, '.agents')), arvore(join(amb.home, '.codex'))];

    const b = criarPacote('1.1.0');
    const ilegivel = join(b, 'som', 'catalogo.json');
    chmodSync(ilegivel, 0o000);
    try {
      const r = instalar(b, amb);
      assert.equal(r.status, 1, r.saida);
      assert.match(r.saida, /A instalação anterior não foi alterada/);
    } finally {
      chmodSync(ilegivel, 0o644);
    }
    assert.deepEqual(arvore(amb.motor), motorAntes);
    assert.deepEqual(dadosUsuario(amb.pasta), dadosAntes);
    assert.deepEqual([arvore(join(amb.home, '.claude')), arvore(join(amb.home, '.agents')), arvore(join(amb.home, '.codex'))], hostsAntes);
    assert.ok(!existsSync(`${amb.motor}.novo`));
    assert.ok(!existsSync(`${amb.motor}.trava`));
  });

  it('uma interrupção no meio da troca é recuperada na execução seguinte', () => {
    const amb = criarAmbiente(['claude']);
    const a = criarPacote('1.0.0');
    assert.equal(instalar(a, amb).status, 0);
    criarDadosUsuario(amb.pasta);
    const motorAntes = arvore(amb.motor);
    const dadosAntes = dadosUsuario(amb.pasta);
    const runtimeAntes = arvore(join(amb.motor, 'runtime'));

    const b = criarPacote('1.1.0');
    const r = instalar(b, amb, ['--sem-runtime'], { SEUEDITOR_TESTE_INTERROMPER: 'troca' });
    assert.equal(r.sinal, 'SIGKILL', r.saida);
    // Interrompido entre os dois renames: o motor anterior está inteiro em .motor.antigo.
    assert.ok(!existsSync(amb.motor));
    assert.deepEqual(arvore(`${amb.motor}.antigo`), motorAntes);
    assert.deepEqual(dadosUsuario(amb.pasta), dadosAntes);

    // Reexecutar a versão A restaura exatamente o motor anterior...
    const ra = instalar(a, amb);
    assert.equal(ra.status, 0, ra.saida);
    assert.match(ra.saida, /Recuperei a instalação anterior/);
    const semData = (rel: string) => rel === 'instalado.json';
    const semInstalado = (mapa: Record<string, string>) => Object.fromEntries(Object.entries(mapa).filter(([rel]) => !semData(rel)));
    assert.deepEqual(arvore(amb.motor, semData), semInstalado(motorAntes));
    assert.deepEqual(arvore(join(amb.motor, 'runtime')), runtimeAntes);

    // ...e a atualização para B, refeita, termina normalmente.
    const rb = instalar(b, amb);
    assert.equal(rb.status, 0, rb.saida);
    assert.equal(lerJson(join(amb.motor, 'instalado.json')).versao, '1.1.0');
    assert.deepEqual(arvore(join(amb.motor, 'runtime')), runtimeAntes);
    assert.deepEqual(dadosUsuario(amb.pasta), dadosAntes);
    assert.ok(!existsSync(`${amb.motor}.antigo`));
  });

  it('reexecutar a mesma versão é idempotente', () => {
    const amb = criarAmbiente(['claude', 'codex', 'antigravity']);
    const pacote = criarPacote('1.0.0');
    assert.equal(instalar(pacote, amb).status, 0);
    criarDadosUsuario(amb.pasta);
    const semData = (rel: string) => rel === 'instalado.json';
    const motor1 = arvore(amb.motor, semData);
    const home1 = arvore(amb.home, (rel) => rel.startsWith('Documents'));
    const dados1 = dadosUsuario(amb.pasta);
    const inst1 = lerJson(join(amb.motor, 'instalado.json'));

    const r = instalar(pacote, amb);
    assert.equal(r.status, 0, r.saida);
    assert.deepEqual(arvore(amb.motor, semData), motor1);
    assert.deepEqual(arvore(amb.home, (rel) => rel.startsWith('Documents')), home1);
    assert.deepEqual(dadosUsuario(amb.pasta), dados1);
    const inst2 = lerJson(join(amb.motor, 'instalado.json'));
    assert.deepEqual({ ...inst2, instaladoEm: '', modo: '', versaoAnterior: '' }, { ...inst1, instaladoEm: '', modo: '', versaoAnterior: '' });
  });

  it('o motor instalado se reinstala sozinho num host instalado depois', () => {
    const amb = criarAmbiente(['claude']);
    assert.equal(instalar(criarPacote('1.0.0'), amb).status, 0);
    mkdirSync(join(amb.home, '.codex'));
    const r = instalar(amb.motor, amb);
    assert.equal(r.status, 0, r.saida);
    assert.ok(existsSync(join(amb.home, '.agents', 'skills', 'seueditor', 'SKILL.md')));
    assert.ok(existsSync(join(amb.home, '.codex', 'agents', 'seueditor-qa.toml')));
    assert.ok(existsSync(join(amb.motor, 'scripts', 'seueditor.ts')));
  });

  it('o atalho bin/seueditor roda a CLI com o Node do runtime', () => {
    const amb = criarAmbiente(['claude']);
    assert.equal(instalar(criarPacote('1.0.0'), amb).status, 0);
    const r = spawnSync(join(amb.motor, 'bin', 'seueditor'), ['--help'], {
      env: { HOME: amb.home, PATH: '/usr/bin:/bin' },
      encoding: 'utf8',
    });
    assert.equal(r.status, 0, `${r.stdout}${r.stderr}`);
    assert.match(r.stdout, /seueditor/);
  });
});

describe('adaptador de subagentes', () => {
  const agente: AgenteNeutro = lerAgenteNeutro(AGENTE_QA);

  it('lê a definição neutra', () => {
    assert.deepEqual(agente, {
      nome: 'seueditor-qa',
      descricao: 'Confere um render do Seu Editor e lista problemas objetivos.',
      modelo: 'rapido',
      instrucoes: 'Você confere vídeos. Use "aspas" e barras \\ sem medo.\nNunca edite arquivos.',
    });
  });

  it('rejeita definições inválidas', () => {
    assert.throws(() => lerAgenteNeutro('sem frontmatter'), /frontmatter/);
    assert.throws(() => lerAgenteNeutro('---\nname: Nome Ruim\ndescription: x\n---\noi'), /name/);
    assert.throws(() => lerAgenteNeutro('---\nname: ok\n---\noi'), /description/);
    assert.throws(() => lerAgenteNeutro('---\nname: ok\ndescription: x\nmodelo: turbo\n---\noi'), /modelo/);
    assert.throws(() => lerAgenteNeutro('---\nname: ok\ndescription: x\n---\n'), /instruções/);
  });

  it('mapeia o modelo para cada host', () => {
    const forte = { ...agente, modelo: 'forte' as const };
    const herdar = { ...agente, modelo: 'herdar' as const };
    assert.match(gerarAgente(forte, 'claude').conteudo, /\nmodel: opus\n/);
    assert.match(gerarAgente(herdar, 'claude').conteudo, /\nmodel: inherit\n/);
    assert.match(gerarAgente(forte, 'codex').conteudo, /\nmodel_reasoning_effort = "high"\n/);
    assert.doesNotMatch(gerarAgente(herdar, 'codex').conteudo, /model/);
    assert.match(gerarAgente(forte, 'antigravity').conteudo, /\nmodel: pro\n/);
    assert.equal(gerarAgente(forte, 'antigravity').caminho, join('seueditor-qa', 'agent.md'));
  });

  it('escapa """ nas instruções do TOML', () => {
    const codex = gerarAgente({ ...agente, instrucoes: 'a """ b' }, 'codex').conteudo;
    assert.ok(codex.includes('a \\"\\"\\" b'));
  });
});
