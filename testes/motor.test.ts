import assert from 'node:assert/strict';
import { chmodSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import {
  COMPONENTES,
  ErroMotor,
  binarioDisponivel,
  caminhoEsperado,
  executarBinario,
  pastaMotor,
  pastaRuntime,
  resolverBinario,
} from '../pacote/scripts/motor.ts';

let motor: string;
let anterior: string | undefined;

function criarBinario(componente: (typeof COMPONENTES)[number], conteudo: string, modo = 0o755) {
  const caminho = caminhoEsperado(componente);
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, conteudo);
  chmodSync(caminho, modo);
  return caminho;
}

before(() => {
  anterior = process.env.SEUEDITOR_MOTOR;
  motor = mkdtempSync(join(tmpdir(), 'seueditor-motor-'));
  process.env.SEUEDITOR_MOTOR = motor;
});

after(() => {
  if (anterior === undefined) delete process.env.SEUEDITOR_MOTOR;
  else process.env.SEUEDITOR_MOTOR = anterior;
  rmSync(motor, { recursive: true, force: true });
});

describe('motor.ts', () => {
  it('usa Documentos/Seu Editor/.motor por padrão', () => {
    assert.equal(pastaMotor({}), join(homedir(), 'Documents', 'Seu Editor', '.motor'));
    assert.equal(pastaMotor({ SEUEDITOR_MOTOR: '  ' }), join(homedir(), 'Documents', 'Seu Editor', '.motor'));
  });

  it('SEUEDITOR_MOTOR sobrescreve a pasta .motor', () => {
    assert.equal(pastaMotor(), motor);
    assert.equal(pastaRuntime(), join(motor, 'runtime'));
    assert.equal(caminhoEsperado('ffmpeg'), join(motor, 'runtime', 'ffmpeg', 'ffmpeg'));
    assert.equal(caminhoEsperado('node'), join(motor, 'runtime', 'node', 'bin', 'node'));
  });

  it('falha com mensagem clara em PT-BR quando o binário não existe', () => {
    assert.throws(
      () => resolverBinario('ffprobe'),
      (erro: unknown) => {
        assert.ok(erro instanceof ErroMotor);
        assert.equal(erro.codigo, 'binario-ausente');
        assert.equal(erro.componente, 'ffprobe');
        assert.equal(erro.caminhoEsperado, join(motor, 'runtime', 'ffmpeg', 'ffprobe'));
        assert.match(erro.message, /componente "ffprobe" do motor não foi encontrado/);
        assert.ok(erro.message.includes(erro.caminhoEsperado));
        assert.match(erro.dica ?? '', /seueditor motor verificar/);
        return true;
      },
    );
    assert.equal(binarioDisponivel('ffprobe'), false);
  });

  it('nunca recorre ao PATH', () => {
    // `node` certamente está no PATH desta máquina, mas não no runtime temporário.
    assert.throws(() => resolverBinario('node'), ErroMotor);
  });

  it('falha quando o arquivo existe mas não é executável', () => {
    criarBinario('whisper-cli', '#!/bin/sh\n', 0o644);
    assert.throws(
      () => resolverBinario('whisper-cli'),
      (erro: unknown) => erro instanceof ErroMotor && erro.codigo === 'binario-nao-executavel',
    );
  });

  it('resolve o binário quando ele existe', () => {
    const caminho = criarBinario('ffmpeg', '#!/bin/sh\necho ok\n');
    assert.equal(resolverBinario('ffmpeg'), caminho);
    assert.equal(binarioDisponivel('ffmpeg'), true);
  });

  it('executarBinario roda sem shell, com PATH vazio, e devolve a saída', async () => {
    criarBinario('ffprobe', '#!/bin/sh\necho "args:$1|$2"\necho "path:[$PATH]"\necho erro >&2\nexit 3\n');
    const r = await executarBinario('ffprobe', ['um dois', '$HOME']);
    assert.equal(r.codigo, 3);
    assert.equal(r.stdout, 'args:um dois|$HOME\npath:[]\n');
    assert.equal(r.stderr, 'erro\n');
  });

  it('executarBinario repassa o stdin', async () => {
    criarBinario('node', '#!/bin/sh\n/bin/cat\n');
    const r = await executarBinario('node', [], { entrada: 'olá' });
    assert.equal(r.codigo, 0);
    assert.equal(r.stdout, 'olá');
  });

  it('executarBinario lança ErroMotor quando o binário não existe', async () => {
    await assert.rejects(executarBinario('chrome', []), ErroMotor);
  });
});
