// T21, critério 2: queda de rede no meio da instalação do runtime.
//
// Nada é baixado de verdade: `SEUEDITOR_TESTE_SERVIDOR` aponta o runtime.sh
// para um servidor HTTP local (127.0.0.1) que serve um "Node" falso (um
// tarball pequeno com um stub que responde a versão fixada). O servidor pode
// estar fora do ar (porta fechada), derrubar a conexão no meio do arquivo ou
// servir normalmente, respeitando `Range` (retomada do curl -C -).
//
// SEGURANÇA: HOME, a pasta de trabalho e o .motor ficam numa pasta temporária.

import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash, randomBytes } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { VERSOES_ESPERADAS } from '../pacote/scripts/motor.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const RUNTIME_SH = join(RAIZ, 'pacote', 'instalador', 'runtime.sh');
const INSTALAR_SH = join(RAIZ, 'pacote', 'instalar.sh');
const pular = process.platform !== 'darwin' || process.arch !== 'arm64' ? 'só roda no macOS Apple Silicon (D5)' : false;

let temp: string;
let tarball: Buffer;
let sha: string;

/** Tarball no formato do nodejs.org: node-vX/bin/node (stub) + um enchimento para ter o que retomar. */
function criarNodeFalso(pasta: string): void {
  const raiz = join(pasta, 'fonte', `node-v${VERSOES_ESPERADAS.node}-darwin-arm64`);
  mkdirSync(join(raiz, 'bin'), { recursive: true });
  writeFileSync(join(raiz, 'bin', 'node'), `#!/bin/sh\necho "v${VERSOES_ESPERADAS.node}"\n`);
  chmodSync(join(raiz, 'bin', 'node'), 0o755);
  writeFileSync(join(raiz, 'enchimento.bin'), randomBytes(3 * 1024 * 1024)); // não comprime: o .tar.gz fica com ~3 MB
  const arq = join(pasta, 'node.tar.gz');
  const r = spawnSync('/usr/bin/tar', ['-czf', arq, '-C', join(pasta, 'fonte'), `node-v${VERSOES_ESPERADAS.node}-darwin-arm64`]);
  assert.equal(r.status, 0, String(r.stderr));
  tarball = readFileSync(arq);
  sha = createHash('sha256').update(tarball).digest('hex');
}

type Modo = 'cair' | 'normal';
type Servidor = { url: string; ranges: (string | null)[]; fechar: () => Promise<void> };

/** Servidor do teste. `cair`: manda metade do node.tar.gz e derruba a conexão. */
async function subirServidor(modo: Modo, porta = 0): Promise<Servidor> {
  const ranges: (string | null)[] = [];
  const srv: Server = createServer((req, res) => {
    if (req.url === '/index.json') {
      res.writeHead(200, { 'content-type': 'application/json' });
      res.end('[]');
      return;
    }
    if (req.url !== '/node.tar.gz') {
      res.writeHead(404);
      res.end();
      return;
    }
    const range = req.headers.range ?? null;
    ranges.push(range);
    if (modo === 'cair') {
      res.writeHead(200, { 'content-length': tarball.length, 'content-type': 'application/gzip' });
      res.write(tarball.subarray(0, Math.floor(tarball.length / 2)), () => {
        setTimeout(() => req.socket.destroy(), 50);
      });
      return;
    }
    const m = range ? /^bytes=(\d+)-$/.exec(range) : null;
    const inicio = m ? Number(m[1]) : 0;
    if (m) {
      res.writeHead(206, {
        'content-length': tarball.length - inicio,
        'content-range': `bytes ${inicio}-${tarball.length - 1}/${tarball.length}`,
        'accept-ranges': 'bytes',
      });
    } else {
      res.writeHead(200, { 'content-length': tarball.length, 'accept-ranges': 'bytes' });
    }
    res.end(tarball.subarray(inicio));
  });
  await new Promise<void>((ok) => srv.listen(porta, '127.0.0.1', ok));
  const p = (srv.address() as AddressInfo).port;
  return {
    url: `http://127.0.0.1:${p}`,
    ranges,
    fechar: () => new Promise((ok) => { srv.closeAllConnections(); srv.close(() => ok()); }),
  };
}

/** Uma porta livre que fica fechada (ninguém escuta nela). */
async function portaFechada(): Promise<number> {
  const s = await subirServidor('normal');
  const porta = Number(s.url.split(':').at(-1));
  await s.fechar();
  return porta;
}

/** Roda o runtime.sh de forma assíncrona (o servidor do teste roda neste processo). */
function rodar(script: string, args: string[], env: Record<string, string>, shell = '/bin/sh'): Promise<{ codigo: number | null; stdout: string; stderr: string }> {
  return new Promise((ok) => {
    const p = spawn(shell, [script, ...args], { env: { PATH: '/usr/bin:/bin', ...env } });
    let stdout = '';
    let stderr = '';
    p.stdout.on('data', (d) => (stdout += d));
    p.stderr.on('data', (d) => (stderr += d));
    p.on('close', (codigo) => ok({ codigo, stdout, stderr }));
  });
}

before(() => {
  temp = mkdtempSync(join(tmpdir(), 'seueditor-rede-'));
  criarNodeFalso(temp);
});
after(() => rmSync(temp, { recursive: true, force: true }));

describe('runtime.sh: queda de rede e retomada', { skip: pular }, () => {
  const motor = () => join(temp, 'motor');
  const ambiente = (servidor: string) => ({ HOME: join(temp, 'home'), SEUEDITOR_TESTE_SERVIDOR: servidor, SEUEDITOR_TESTE_NODE_SHA256: sha });
  const parcial = () => join(motor(), '.baixando', 'node.tar.gz.parcial');

  it('recusa servidor de teste fora de 127.0.0.1', async () => {
    const r = await rodar(RUNTIME_SH, [join(temp, 'outro-motor')], { ...ambiente('http://127.0.0.1:1@exemplo.com'), HOME: join(temp, 'home') });
    assert.equal(r.codigo, 1);
    assert.match(r.stderr, /só aceita http:\/\/127\.0\.0\.1/);
  });

  it('sem internet: mensagem clara, o que fazer e nada instalado', async () => {
    const porta = await portaFechada();
    const r = await rodar(RUNTIME_SH, [motor()], ambiente(`http://127.0.0.1:${porta}`));
    assert.equal(r.codigo, 1, r.stdout + r.stderr);
    assert.match(r.stdout, /\[1\/7\] Node/);
    assert.match(r.stderr, /ERRO: sem conexão com a internet/);
    assert.match(r.stderr, /O que fazer: Confira o Wi-Fi ou o cabo de rede e rode a instalação de novo\./);
    assert.equal(existsSync(join(motor(), 'runtime', 'node')), false);
  });

  it('conexão cai no meio do download: explica e guarda o pedaço baixado', async () => {
    const s = await subirServidor('cair');
    try {
      const r = await rodar(RUNTIME_SH, [motor()], ambiente(s.url));
      assert.equal(r.codigo, 1, r.stdout + r.stderr);
      assert.match(r.stdout, /Baixando node\.tar\.gz\.\.\./);
      assert.match(r.stderr, /ERRO: a conexão caiu no meio do download de node\.tar\.gz/);
      assert.match(r.stderr, /O que fazer: Confira a internet e rode a instalação de novo\. O download continua de onde parou\./);
      assert.ok(existsSync(parcial()), 'o pedaço baixado foi apagado');
      const tam = statSync(parcial()).size;
      assert.ok(tam > 0 && tam < tarball.length, `parcial com ${tam} de ${tarball.length} bytes`);
    } finally {
      await s.fechar();
    }
  });

  it('rede de volta: continua de onde parou (Range), confere o SHA-256 e instala', async () => {
    const antes = statSync(parcial()).size;
    const s = await subirServidor('normal');
    try {
      const r = await rodar(RUNTIME_SH, [motor()], ambiente(s.url));
      assert.match(r.stdout, /Continuando o download de node\.tar\.gz\.\.\./);
      assert.deepEqual(s.ranges, [`bytes=${antes}-`], 'o curl não pediu só o resto do arquivo');
      assert.ok(existsSync(join(motor(), 'runtime', 'node', 'bin', 'node')));
      assert.equal(readFileSync(join(motor(), 'runtime', '.instalado', 'node'), 'utf8'), `v${VERSOES_ESPERADAS.node} ${sha}`);
      assert.equal(existsSync(parcial()), false);
      // O ffmpeg vem depois e o servidor do teste não o tem (404): o script para com erro claro.
      assert.match(r.stdout, /\[2\/7\] ffmpeg/);
      assert.equal(r.codigo, 1);
      assert.match(r.stderr, /o servidor recusou o download de ffmpeg\.zip/);
    } finally {
      await s.fechar();
    }
  });

  it('rodar de novo não baixa o Node outra vez', async () => {
    const s = await subirServidor('normal');
    try {
      const r = await rodar(RUNTIME_SH, [motor()], ambiente(s.url));
      assert.match(r.stdout, /\[1\/7\] Node v[\d.]+: já instalado\./);
      assert.deepEqual(s.ranges, []);
    } finally {
      await s.fechar();
    }
  });
});

describe('instalar.sh sem internet: pacote instalado, runtime incompleto (código 3)', { skip: pular }, () => {
  it('a skill seueditor-instalar é indicada para retomar', async () => {
    const home = join(temp, 'home-instalar');
    mkdirSync(join(home, '.claude'), { recursive: true });
    const porta = await portaFechada();
    const r = await rodar(INSTALAR_SH, [], {
      HOME: home,
      SEUEDITOR_APLICATIVOS: join(temp, 'apps'),
      SEUEDITOR_TESTE_SERVIDOR: `http://127.0.0.1:${porta}`,
    }, '/bin/bash');
    assert.equal(r.codigo, 3, r.stdout + r.stderr);
    assert.match(r.stderr, /ERRO: sem conexão com a internet/);
    assert.match(r.stdout, /RESULTADO: PACOTE INSTALADO, RUNTIME INCOMPLETO\. Próximo passo: use a skill seueditor-instalar/);
    const instalado = JSON.parse(readFileSync(join(home, 'Documents', 'Seu Editor', '.motor', 'instalado.json'), 'utf8'));
    assert.equal(instalado.runtime, 'falhou');
    assert.ok(existsSync(join(home, '.claude', 'skills', 'seueditor-instalar', 'SKILL.md')));
  });
});
