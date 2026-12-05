import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { executarCli, type Comando, type Envelope } from '../pacote/scripts/cli.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';

const CLI = fileURLToPath(new URL('../pacote/scripts/seueditor.ts', import.meta.url));

function rodar(...args: string[]) {
  const r = spawnSync(process.execPath, [CLI, ...args], { encoding: 'utf8' });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
}

function envelope(stdout: string): Envelope {
  const linhas = stdout.trim().split('\n');
  assert.equal(linhas.length, 1, 'o envelope deve ocupar uma linha');
  const e = JSON.parse(linhas[0]!) as Envelope;
  assert.deepEqual(Object.keys(e).sort(), ['avisos', 'dados', 'erros', 'ok']);
  return e;
}

describe('CLI seueditor (processo real)', () => {
  it('--help lista os subcomandos', () => {
    const r = rodar('--help');
    assert.equal(r.codigo, 0);
    assert.match(r.stdout, /Subcomandos:/);
    assert.match(r.stdout, /versao/);
  });

  it('versao --json devolve o envelope padrão', () => {
    const r = rodar('versao', '--json');
    assert.equal(r.codigo, 0);
    const e = envelope(r.stdout);
    assert.equal(e.ok, true);
    assert.deepEqual(e.erros, []);
    assert.deepEqual(e.avisos, []);
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    assert.deepEqual(e.dados, { seueditor: pkg.version, node: process.versions.node });
  });

  it('versao sem --json escreve texto legível', () => {
    const saida = execFileSync(process.execPath, [CLI, 'versao'], { encoding: 'utf8' });
    assert.match(saida, /^Seu Editor \d+\.\d+\.\d+\nNode /);
  });

  it('subcomando desconhecido sai com 2 e envelope de erro', () => {
    const r = rodar('inexistente', '--json');
    assert.equal(r.codigo, 2);
    const e = envelope(r.stdout);
    assert.equal(e.ok, false);
    assert.equal(e.dados, null);
    assert.equal(e.erros[0]?.codigo, 'comando-desconhecido');
    assert.match(e.erros[0]!.mensagem, /desconhecido/);
  });

  it('subcomando desconhecido sem --json escreve erro em PT-BR no stderr', () => {
    const r = rodar('inexistente');
    assert.equal(r.codigo, 2);
    assert.equal(r.stdout, '');
    assert.match(r.stderr, /^Erro: Subcomando desconhecido/);
  });

  it('sem subcomando sai com 2', () => {
    assert.equal(rodar().codigo, 2);
  });

  it('opção desconhecida sai com 2', () => {
    const r = rodar('versao', '--nao-existe', '--json');
    assert.equal(r.codigo, 2);
    assert.equal(envelope(r.stdout).erros[0]?.codigo, 'opcao-desconhecida');
  });
});

describe('executarCli (registro de subcomandos)', () => {
  const chamadas: unknown[] = [];
  const comandos: Comando[] = [
    {
      nome: 'motor',
      descricao: 'Grupo de teste.',
      subcomandos: [
        {
          nome: 'verificar',
          descricao: 'Subcomando aninhado.',
          opcoes: [
            { nome: 'detalhado', descricao: 'Booleano.' },
            { nome: 'saida', descricao: 'Texto.', tipo: 'texto' },
          ],
          executar(ctx) {
            chamadas.push(ctx);
            return { dados: { args: ctx.args, opcoes: ctx.opcoes }, avisos: [{ codigo: 'x', mensagem: 'cuidado' }] };
          },
        },
      ],
    },
    {
      nome: 'falha',
      descricao: 'Sempre falha.',
      executar() {
        throw new ErroSeuEditor('quebrou', 'Algo quebrou.', { dica: 'Tente de novo.' });
      },
    },
    {
      nome: 'explode',
      descricao: 'Erro inesperado.',
      executar() {
        throw new TypeError('boom');
      },
    },
  ];

  async function executar(...argv: string[]) {
    let stdout = '';
    let stderr = '';
    const codigo = await executarCli(argv, comandos, {
      stdout: (t) => (stdout += t),
      stderr: (t) => (stderr += t),
    });
    return { codigo, stdout, stderr };
  }

  it('resolve subcomandos aninhados com args e opções', async () => {
    const r = await executar('motor', 'verificar', 'a', '--detalhado', '--saida=x.json', 'b', '--json');
    assert.equal(r.codigo, 0);
    const e = envelope(r.stdout);
    assert.deepEqual(e.dados, { args: ['a', 'b'], opcoes: { detalhado: true, saida: 'x.json' } });
    assert.deepEqual(e.avisos, [{ codigo: 'x', mensagem: 'cuidado' }]);
  });

  it('aceita opção de texto separada por espaço', async () => {
    const r = await executar('motor', 'verificar', '--saida', 'y', '--json');
    assert.deepEqual(envelope(r.stdout).dados, { args: [], opcoes: { saida: 'y' } });
  });

  it('a ajuda lista os subcomandos aninhados pelo nome completo', async () => {
    const r = await executar('--help');
    assert.equal(r.codigo, 0);
    assert.match(r.stdout, /motor verificar/);
    const json = envelope((await executar('--help', '--json')).stdout);
    const nomes = (json.dados as { comandos: { nome: string }[] }).comandos.map((c) => c.nome);
    assert.deepEqual(nomes, ['motor verificar', 'falha', 'explode']);
  });

  it('grupo sem subcomando sai com 2', async () => {
    const r = await executar('motor', '--json');
    assert.equal(r.codigo, 2);
    assert.equal(envelope(r.stdout).erros[0]?.codigo, 'comando-ausente');
  });

  it('subcomando aninhado desconhecido sai com 2', async () => {
    const r = await executar('motor', 'xyz', '--json');
    assert.equal(r.codigo, 2);
    assert.match(envelope(r.stdout).erros[0]!.dica!, /seueditor motor --help/);
  });

  it('opção de texto sem valor sai com 2', async () => {
    const r = await executar('motor', 'verificar', '--saida', '--json');
    assert.equal(r.codigo, 2);
  });

  it('ErroSeuEditor vira item de erros e sai com 1', async () => {
    const r = await executar('falha', '--json');
    assert.equal(r.codigo, 1);
    assert.deepEqual(envelope(r.stdout), {
      ok: false,
      dados: null,
      erros: [{ codigo: 'quebrou', mensagem: 'Algo quebrou.', dica: 'Tente de novo.' }],
      avisos: [],
    });
    const texto = await executar('falha');
    assert.equal(texto.stderr, 'Erro: Algo quebrou.\nDica: Tente de novo.\n');
  });

  it('erro inesperado sai com 1 e código erro-inesperado', async () => {
    const r = await executar('explode', '--json');
    assert.equal(r.codigo, 1);
    assert.equal(envelope(r.stdout).erros[0]?.codigo, 'erro-inesperado');
  });
});

describe('versão', () => {
  it('pacote/versao.json acompanha o package.json', () => {
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'));
    const pacote = JSON.parse(readFileSync(new URL('../pacote/versao.json', import.meta.url), 'utf8'));
    assert.equal(pacote.versao, pkg.version);
  });
});
