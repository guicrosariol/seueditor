// Runtime Windows com curl/tar reais, PE de teste e HTTP local. Nenhum download externo.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { montarZip } from '../ferramentas/gerar-zip.ts';
import { gerarPeStub } from './pe-stub.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const SCRIPT = join(RAIZ, 'pacote', 'instalador', 'runtime.ps1');
const PS = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
let base: string;
let zip: Buffer;
let sha: string;
let contador = 0;

before(() => {
  const saidas = join(RAIZ, 'testes', 'saidas', 'w03-rede');
  mkdirSync(saidas, { recursive: true });
  base = mkdtempSync(join(saidas, 'execucao-'));
  const exe = join(base, 'node.exe');
  const enchimento = join(base, 'enchimento.bin');
  writeFileSync(exe, gerarPeStub('v22.23.5\r\n'));
  writeFileSync(enchimento, randomBytes(3 * 1024 * 1024));
  zip = montarZip([
    { caminho: 'node-win-x64/node.exe', origem: exe, modo: 0o755 },
    { caminho: 'node-win-x64/enchimento.bin', origem: enchimento, modo: 0o644 },
  ], '2026-12-09').zip;
  sha = createHash('sha256').update(zip).digest('hex');
});
after(() => { if (base) rmSync(base, { recursive: true, force: true }); });

type Modo = 'normal' | 'cair' | 'corrompido' | 'sem-range';
async function servidor(modo: Modo) {
  const ranges: (string | null)[] = [];
  const srv = createServer((req, res) => {
    if (req.url === '/index.json') { res.writeHead(200); res.end('[]'); return; }
    if (req.url !== '/node.zip') { res.writeHead(404); res.end(); return; }
    const range = req.headers.range ?? null;
    ranges.push(range);
    if (modo === 'cair') {
      res.writeHead(200, { 'content-length': zip.length });
      res.write(zip.subarray(0, Math.floor(zip.length / 2)), () => setTimeout(() => req.socket.destroy(), 30));
      return;
    }
    if (modo === 'corrompido') { res.writeHead(200); res.end('arquivo corrompido'); return; }
    const inicio = modo === 'sem-range' ? 0 : Number(/^bytes=(\d+)-$/.exec(range ?? '')?.[1] ?? 0);
    if (inicio) res.writeHead(206, { 'content-length': zip.length - inicio, 'content-range': `bytes ${inicio}-${zip.length - 1}/${zip.length}`, 'accept-ranges': 'bytes' });
    else res.writeHead(200, { 'content-length': zip.length });
    res.end(zip.subarray(inicio));
  });
  await new Promise<void>((ok) => srv.listen(0, '127.0.0.1', ok));
  return {
    url: `http://127.0.0.1:${(srv.address() as AddressInfo).port}`,
    ranges,
    fechar: () => new Promise<void>((ok) => { srv.closeAllConnections(); srv.close(() => ok()); }),
  };
}

function rodar(motor: string | undefined, url: string, extra: Record<string, string> = {}) {
  return new Promise<{ codigo: number | null; stdout: string; stderr: string }>((ok, fail) => {
    const p = spawn(PS, ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', SCRIPT, ...(motor ? [motor] : [])], {
      env: { ...process.env, HOME: join(base, 'home-errado'), USERPROFILE: join(base, 'perfil'), SEUEDITOR_MOTOR: '', SEUEDITOR_PASTA: '', SEUEDITOR_PERMITIR_ADMIN: '1', SEUEDITOR_TESTE_SERVIDOR: url, SEUEDITOR_TESTE_NODE_SHA256: sha, ...extra },
      windowsHide: true,
    });
    let stdout = '', stderr = '';
    p.stdout.on('data', (d) => { stdout += d; });
    p.stderr.on('data', (d) => { stderr += d; });
    p.on('error', fail);
    p.on('close', (codigo) => ok({ codigo, stdout, stderr }));
  });
}

describe('runtime.ps1: rede local, integridade e retomada', { skip: process.platform !== 'win32' }, () => {
  it('recusa redirecionar testes para um servidor externo', async () => {
    const r = await rodar(join(base, 'invalido'), 'http://127.0.0.1:1@exemplo.com');
    assert.equal(r.codigo, 1);
    assert.match(r.stderr, /só aceita http:\/\/127\.0\.0\.1/);
  });

  it('prefere USERPROFILE ao HOME e respeita SEUEDITOR_PASTA', async () => {
    const s = await servidor('corrompido');
    try {
      const r = await rodar(undefined, s.url);
      assert.match(r.stdout, new RegExp(join(base, 'perfil', 'Documents', 'Seu Editor', '.motor').replace(/[.*+?^${}()|[\]\\]/g, '\\$&')));
      assert.equal(existsSync(join(base, 'home-errado')), false);
      const pasta = join(base, 'pasta configurada');
      await rodar(undefined, s.url, { SEUEDITOR_PASTA: pasta });
      assert.ok(existsSync(join(pasta, '.motor', '.baixando')));
    } finally { await s.fechar(); }
  });

  it('queda guarda o parcial; retomada usa Range, verifica SHA e não baixa Node novamente', async () => {
    const motor = join(base, `motor-${contador++}`);
    const parcial = join(motor, '.baixando', 'node.zip.parcial');
    const caiu = await servidor('cair');
    try {
      const r = await rodar(motor, caiu.url);
      assert.equal(r.codigo, 1, r.stdout + r.stderr);
      assert.match(r.stderr, /a conexão caiu no meio do download de node.zip/);
      assert.ok(statSync(parcial).size > 0 && statSync(parcial).size < zip.length);
    } finally { await caiu.fechar(); }
    const antes = statSync(parcial).size;
    const voltou = await servidor('normal');
    try {
      const r = await rodar(motor, voltou.url);
      assert.match(r.stdout, /Continuando o download de node.zip/);
      assert.deepEqual(voltou.ranges, [`bytes=${antes}-`]);
      assert.equal(readFileSync(join(motor, 'runtime', '.instalado', 'node'), 'utf8'), `v22.23.5 ${sha}`);
      assert.equal(existsSync(parcial), false);
      assert.equal(r.codigo, 1);
      assert.match(r.stderr, /servidor recusou o download de ffmpeg.zip/);
      const novamente = await rodar(motor, voltou.url);
      assert.match(novamente.stdout, /Node v22.23.5: já instalado/);
      assert.equal(voltou.ranges.length, 1);
    } finally { await voltou.fechar(); }
  });

  it('SHA incorreto é rejeitado duas vezes e nunca executado', async () => {
    const motor = join(base, `motor-${contador++}`);
    const s = await servidor('corrompido');
    try {
      const r = await rodar(motor, s.url);
      assert.equal(r.codigo, 1);
      assert.match(r.stderr, /corrompido duas vezes/);
      assert.equal(s.ranges.length, 2);
      assert.equal(existsSync(join(motor, 'runtime', 'node')), false);
    } finally { await s.fechar(); }
  });

  it('servidor sem Range reinicia do zero e instala com SHA correto', async () => {
    const motor = join(base, `motor-${contador++}`);
    mkdirSync(join(motor, '.baixando'), { recursive: true });
    writeFileSync(join(motor, '.baixando', 'node.zip.parcial'), zip.subarray(0, 1024));
    const s = await servidor('sem-range');
    try {
      const r = await rodar(motor, s.url);
      assert.deepEqual(s.ranges, ['bytes=1024-', null]);
      assert.ok(existsSync(join(motor, 'runtime', 'node', 'node.exe')), r.stdout + r.stderr);
      assert.match(r.stderr, /servidor recusou o download de ffmpeg.zip/);
    } finally { await s.fechar(); }
  });
});
