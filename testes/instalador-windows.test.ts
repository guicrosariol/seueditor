// Integração Windows real, sempre com perfil, hosts e motor dentro de testes/saidas.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

const raiz = fileURLToPath(new URL('..', import.meta.url));
const powershell = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
let base: string;
let contador = 0;
const escrever = (p: string, texto: string) => { mkdirSync(dirname(p), { recursive: true }); writeFileSync(p, texto); };

describe('instalador Windows', { skip: process.platform !== 'win32' }, () => {
  before(() => {
    const saidas = join(raiz, 'testes', 'saidas', 'w04');
    mkdirSync(saidas, { recursive: true });
    base = mkdtempSync(join(saidas, 'execucao-'));
  });
  after(() => { rmSync(base, { recursive: true, force: true }); });

  function ambiente(hosts: string[] = ['codex'], node = true) {
    const home = join(base, `usuário com espaços ${contador++}`);
    const local = join(home, 'AppData', 'Local');
    const roaming = join(home, 'AppData', 'Roaming');
    const apps = join(home, 'aplicativos');
    const motor = join(home, 'Documents', 'Seu Editor', '.motor');
    mkdirSync(apps, { recursive: true });
    for (const host of hosts) {
      const marcador = host === 'claude' ? join(apps, 'Programs', 'Claude') : host === 'codex' ? join(home, '.codex') : join(home, '.gemini', 'antigravity');
      mkdirSync(marcador, { recursive: true });
    }
    if (node) {
      mkdirSync(join(motor, 'runtime', 'node'), { recursive: true });
      copyFileSync(process.execPath, join(motor, 'runtime', 'node', 'node.exe'));
    }
    const env = { ...process.env, HOME: home, USERPROFILE: home, LOCALAPPDATA: local, APPDATA: roaming,
      CODEX_HOME: join(home, '.codex'), SEUEDITOR_APLICATIVOS: apps, SEUEDITOR_PASTA: join(home, 'Documents', 'Seu Editor'),
      SEUEDITOR_MOTOR: motor, SEUEDITOR_PERMITIR_ADMIN: '1', SEUEDITOR_TESTE_INTERROMPER: '', PATH: '' };
    return { home, motor, env };
  }
  function pacote(versao = '1.0.0') {
    const destino = join(base, `pacote ${contador++}`);
    mkdirSync(destino);
    for (const item of ['scripts', 'agentes', 'skills', 'motion', 'estilos']) cpSync(join(raiz, 'pacote', item), join(destino, item), { recursive: true });
    for (const item of ['instalar.ps1', 'instalar.cmd', 'instalar.sh', 'instalador/agentes.ts', 'instalador/runtime.ps1']) {
      mkdirSync(dirname(join(destino, item)), { recursive: true });
      copyFileSync(join(raiz, 'pacote', item), join(destino, item));
    }
    escrever(join(destino, 'versao.json'), JSON.stringify({ versao }));
    return destino;
  }
  function instalar(p: string, a: ReturnType<typeof ambiente>, args = ['--sem-runtime'], extra = {}) {
    const r = spawnSync(powershell, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', join(p, 'instalar.ps1'), ...args],
      { env: { ...a.env, ...extra }, encoding: 'utf8', timeout: 60_000 });
    return { ...r, saida: `${r.stdout ?? ''}${r.stderr ?? ''}` };
  }
  const registro = (a: ReturnType<typeof ambiente>) => JSON.parse(readFileSync(join(a.motor, 'instalado.json'), 'utf8'));

  it('detecta os três hosts e instala skills e subagentes com PATH vazio', () => {
    const a = ambiente(['claude', 'codex', 'antigravity']);
    const r = instalar(pacote(), a);
    assert.equal(r.status, 0, r.saida);
    assert.deepEqual(registro(a).hosts.map((h: { id: string }) => h.id), ['claude', 'codex', 'antigravity']);
    for (const pasta of ['.claude/skills', '.agents/skills', '.gemini/config/skills']) assert.ok(existsSync(join(a.home, pasta, 'seueditor', 'SKILL.md')));
    assert.ok(existsSync(join(a.home, '.codex', 'agents', 'seueditor-qa-visual.toml')));
    assert.ok(!existsSync(`${a.motor}.trava`));
  });
  it('sem host retorna 4 e --host força instalação sem app detectado', () => {
    const a = ambiente([]);
    const p = pacote();
    assert.equal(instalar(p, a).status, 4);
    const r = instalar(p, a, ['--sem-runtime', '--host', 'antigravity']);
    assert.equal(r.status, 0, r.saida);
    assert.deepEqual(registro(a).hosts.map((h: { id: string }) => h.id), ['antigravity']);
  });
  it('atualiza preservando os dados, cache e downloads e retoma de dentro do motor', () => {
    const a = ambiente();
    const inicial = instalar(pacote(), a);
    assert.equal(inicial.status, 0, inicial.saida);
    const arquivos = ['perfil.md', 'aprendizado.md', 'estilos/meu.json', 'recebidos/original.mov', 'projetos/p/plano.json', 'prontos/final.mp4'];
    for (const arq of arquivos) escrever(join(a.env.SEUEDITOR_PASTA, arq), `intacto:${arq}`);
    escrever(join(a.motor, '.baixando', 'arquivo.parcial'), 'parcial');
    escrever(join(a.motor, 'cache', 'fonte.woff2'), 'cache');
    const atualizado = instalar(pacote('2.0.0'), a);
    assert.equal(atualizado.status, 0, atualizado.saida);
    assert.equal(registro(a).versaoAnterior, '1.0.0');
    for (const arq of arquivos) assert.equal(readFileSync(join(a.env.SEUEDITOR_PASTA, arq), 'utf8'), `intacto:${arq}`);
    assert.equal(readFileSync(join(a.motor, '.baixando', 'arquivo.parcial'), 'utf8'), 'parcial');
    assert.equal(readFileSync(join(a.motor, 'cache', 'fonte.woff2'), 'utf8'), 'cache');
    const interno = instalar(a.motor, a);
    assert.equal(interno.status, 0, interno.saida);
    assert.match(interno.saida, /reaproveitando/);
  });
  it('recupera uma interrupção na troca e remove a trava órfã', () => {
    const a = ambiente();
    assert.equal(instalar(pacote(), a).status, 0);
    const p = pacote('2.0.0');
    const interrompido = instalar(p, a, ['--sem-runtime'], { SEUEDITOR_TESTE_INTERROMPER: 'troca' });
    assert.notEqual(interrompido.status, 0);
    assert.ok(existsSync(`${a.motor}.antigo`));
    const r = instalar(p, a);
    assert.equal(r.status, 0, r.saida);
    assert.match(r.saida, /Recuperei/);
    assert.equal(registro(a).versao, '2.0.0');
    assert.ok(existsSync(join(a.motor, 'runtime', 'node', 'node.exe')));
  });
  it('recusa trava viva e argumento inválido com código 1', () => {
    const a = ambiente();
    escrever(`${a.motor}.trava/pid`, `${process.pid}`);
    const p = pacote();
    const r = instalar(p, a);
    assert.equal(r.status, 1, r.saida);
    assert.match(r.saida, /em andamento/);
    assert.equal(readFileSync(`${a.motor}.trava/pid`, 'utf8'), `${process.pid}`);
    assert.equal(instalar(p, a, ['--host', 'errado']).status, 1);
  });
  it('runtime incompleto retorna 3 sem baixar nada', () => {
    const a = ambiente(['codex'], false);
    const p = pacote();
    escrever(join(p, 'instalador', 'runtime.ps1'), 'exit 3\r\n');
    const r = instalar(p, a, []);
    assert.equal(r.status, 3, r.saida);
    assert.equal(registro(a).runtime, 'incompleto');
  });
  it('lançador CMD funciona com espaços, acentos e PATH vazio', () => {
    const a = ambiente();
    const r = instalar(pacote(), a);
    assert.equal(r.status, 0, r.saida);
    const cmd = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'cmd.exe');
    const cli = spawnSync(cmd, ['/d', '/s', '/c', `""${join(a.motor, 'bin', 'seueditor.cmd')}" --help"`], { env: a.env, windowsVerbatimArguments: true, encoding: 'utf8', timeout: 20_000 });
    assert.equal(cli.status, 0, `${cli.stdout}${cli.stderr}`);
    assert.match(cli.stdout, /Seu Editor|seueditor/);
    assert.ok(!readFileSync(join(a.motor, 'bin', 'seueditor'), 'utf8').includes('\r'));
  });
  it('não remove caminhos externos inseridos no manifesto antigo', () => {
    const a = ambiente();
    const p = pacote();
    assert.equal(instalar(p, a).status, 0);
    const externo = join(a.home, '.agents', 'preservar', 'segredo.txt');
    escrever(externo, 'intacto');
    escrever(join(a.motor, 'instalado-arquivos.txt'), `${join(a.home, '.agents', 'skills')}\\..\\preservar\n`);
    const r = instalar(p, a);
    assert.equal(r.status, 0, r.saida);
    assert.equal(readFileSync(externo, 'utf8'), 'intacto');
  });
});
