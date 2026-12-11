import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  conferirWhisperWindows, gerarZip, lerIndiceZip, montarZip, OBRIGATORIOS,
} from '../ferramentas/gerar-zip.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
let base: string;
before(() => {
  const saidas = join(RAIZ, 'testes', 'saidas', 'w06');
  mkdirSync(saidas, { recursive: true });
  base = mkdtempSync(join(saidas, 'zip-'));
});
after(() => rmSync(base, { recursive: true, force: true }));

function escrever(arquivo: string, dados: string | Buffer) {
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, dados);
}

function pe() {
  const b = Buffer.alloc(512);
  b.write('MZ');
  b.writeUInt32LE(128, 60);
  b.write('PE\0\0', 128);
  b.writeUInt16LE(0x8664, 132);
  b.writeUInt16LE(0x20b, 152);
  return b;
}

function fontes(nome: string) {
  const dir = join(base, nome);
  const pacote = join(dir, 'pacote');
  for (const arquivo of [...OBRIGATORIOS, 'instalar.cmd', 'instalar.ps1', 'instalador/runtime.ps1']) escrever(join(pacote, arquivo), arquivo);
  escrever(join(pacote, 'versao.json'), '{"versao":"1.2.3"}');
  escrever(join(pacote, 'CHANGELOG.md'), '## [1.2.3] - 2026-12-09\n');
  escrever(join(pacote, 'som/catalogo.json'), '{"faixas":[],"sfx":[]}');
  const modelos = join(dir, 'modelos');
  let runtime = '';
  for (const k of ['ROSTO', 'MASCARA', 'DETECTOR']) {
    const dados = Buffer.from(k);
    const arquivo = `${k.toLowerCase()}.bin`;
    escrever(join(modelos, arquivo), dados);
    runtime += `MODELO_${k}_NOME=${arquivo}\nMODELO_${k}_SHA256=${createHash('sha256').update(dados).digest('hex')}\n`;
  }
  escrever(join(pacote, 'instalador/runtime.sh'), runtime);
  const whisperWindows = join(dir, 'whisper-cli.exe');
  escrever(whisperWindows, pe());
  return { pacote, modelosMediapipe: modelos, whisperWindows, saida: join(dir, 'dist'), semConferirWhisper: true };
}

describe('ZIP Windows e universal', () => {
  it('empacota CMD com CRLF mesmo quando a origem usa LF', () => {
    const lf = join(base, 'origem-lf.cmd');
    const crlf = join(base, 'origem-crlf.cmd');
    const esperado = Buffer.from('@echo off\r\nrem instalador\r\nexit /b 0\r\n');
    escrever(lf, esperado.toString().replaceAll('\r\n', '\n'));
    escrever(crlf, esperado);
    const criar = (origem: string) => montarZip([{ caminho: 'instalar.cmd', origem, modo: 0o644 }], '2026-12-10').zip;
    const a = criar(lf);
    assert.ok(a.equals(criar(crlf)), 'o ZIP depende das quebras de linha do checkout');
    const zip = join(base, 'cmd.zip');
    escrever(zip, a);
    const tar = process.platform === 'win32' ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe') : '/usr/bin/tar';
    const r = spawnSync(tar, ['-xOf', zip, 'instalar.cmd']);
    assert.equal(r.status, 0, r.stderr?.toString());
    assert.ok(r.stdout.equals(esperado), 'o CMD do ZIP precisa usar CRLF');
  });

  it('recusa arquivo truncado, assinatura PE inválida e arquitetura diferente de x64', () => {
    const exe = join(base, 'invalido.exe');
    for (const b of [Buffer.from('MZ'), Buffer.alloc(512), (() => { const b = pe(); b.writeUInt16LE(0xaa64, 132); return b; })(), (() => { const b = pe(); b.writeUInt32LE(5000, 60); return b; })()]) {
      escrever(exe, b);
      assert.throws(() => conferirWhisperWindows(exe, false), /PE.*x64/);
    }
    escrever(exe, pe());
    assert.doesNotThrow(() => conferirWhisperWindows(exe, false));
  });

  it('gera Windows reproduzível com entradas obrigatórias e sem o binário macOS', () => {
    const opts = fontes('windows');
    const a = gerarZip({ ...opts, plataforma: 'windows' });
    const b = gerarZip({ ...opts, plataforma: 'windows', saida: join(base, 'windows2') });
    assert.equal(a.relatorio.sha256, b.relatorio.sha256);
    assert.ok(readFileSync(a.relatorio.zip).equals(readFileSync(b.relatorio.zip)));
    assert.ok(a.relatorio.zip.endsWith('seueditor-1.2.3-windows.zip'));
    const nomes = lerIndiceZip(readFileSync(a.relatorio.zip)).map(e => e.caminho);
    for (const nome of ['instalar.cmd', 'instalar.ps1', 'instalador/runtime.ps1', 'instalador/bin/whisper-cli.exe']) assert.ok(nomes.includes(nome), nome);
    assert.ok(!nomes.includes('instalador/bin/whisper-cli'));
    rmSync(join(opts.pacote, 'instalar.cmd'));
    assert.throws(() => gerarZip({ ...opts, plataforma: 'windows' }), /instalar\.cmd/);
  });

  it('universal explícito exige ambos os binários; macOS não exige Windows', () => {
    const opts = fontes('universal');
    const whisper = join(base, 'universal', 'whisper-cli');
    assert.throws(() => gerarZip({ ...opts, whisper, plataforma: 'universal' }), /whisper-cli não existe/);
    const mac = Buffer.alloc(64);
    mac.writeUInt32LE(0xfeedfacf, 0);
    mac.writeUInt32LE(0x0100000c, 4);
    escrever(whisper, mac);
    const u = gerarZip({ ...opts, whisper, plataforma: 'universal' });
    assert.ok(u.relatorio.zip.endsWith('seueditor-1.2.3.zip'));
    const nomes = lerIndiceZip(readFileSync(u.relatorio.zip)).map(e => e.caminho);
    assert.ok(nomes.includes('instalador/bin/whisper-cli'));
    assert.ok(nomes.includes('instalador/bin/whisper-cli.exe'));
    rmSync(opts.whisperWindows);
    assert.throws(() => gerarZip({ ...opts, whisper, plataforma: 'universal' }), /whisper-cli\.exe não existe/);
    assert.doesNotThrow(() => gerarZip({ ...opts, whisper, plataforma: 'macos' }));
  });

  it('mantém o comando macOS legado: sem binário Windows e com o nome original do ZIP', () => {
    const opts = fontes('macos-legado');
    const whisper = join(base, 'macos-legado', 'whisper-cli');
    const mac = Buffer.alloc(64);
    mac.writeUInt32LE(0xfeedfacf, 0);
    mac.writeUInt32LE(0x0100000c, 4);
    escrever(whisper, mac);
    rmSync(opts.whisperWindows);
    for (const arquivo of ['instalar.cmd', 'instalar.ps1', 'instalador/runtime.ps1']) rmSync(join(opts.pacote, arquivo));
    const { relatorio } = gerarZip({ ...opts, whisper });
    assert.equal(relatorio.plataforma, 'macos');
    assert.ok(relatorio.zip.endsWith('seueditor-1.2.3.zip'));
    const nomes = lerIndiceZip(readFileSync(relatorio.zip)).map(e => e.caminho);
    assert.ok(nomes.includes('instalador/bin/whisper-cli'));
    assert.ok(!nomes.includes('instalador/bin/whisper-cli.exe'));
  });
});
