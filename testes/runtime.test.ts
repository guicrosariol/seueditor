// Runtime portátil (T04): `motor verificar`, ausência de dependência do PATH
// e coerência entre as versões fixadas no instalador e no motor.ts.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  closeSync,
  existsSync,
  ftruncateSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import type { ResultadoVerificacao } from '../pacote/scripts/comandos/motor.ts';
import {
  CAMINHOS_RECURSOS,
  CAMINHOS_RUNTIME,
  MODELOS_MEDIAPIPE,
  TAMANHO_MODELO,
  VERSOES_ESPERADAS,
  ambienteHyperframes,
  caminhoEsperado,
  type Componente,
} from '../pacote/scripts/motor.ts';
import { gerarPeStub } from './pe-stub.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const RUNTIME_SH = join(RAIZ, 'pacote', 'instalador', 'runtime.sh');
const ehWin = process.platform === 'win32';

/** Saída de `--version` de cada binário falso. */
const VERSOES_STUB: Record<Componente, string> = {
  node: `v${VERSOES_ESPERADAS.node}`,
  ffmpeg: `ffmpeg version ${VERSOES_ESPERADAS.ffmpeg}-teste Copyright (c) 2000-2026 the FFmpeg developers`,
  ffprobe: `ffprobe version ${VERSOES_ESPERADAS.ffprobe}-teste Copyright (c) 2000-2026 the FFmpeg developers`,
  'whisper-cli': `whisper.cpp version: ${VERSOES_ESPERADAS['whisper-cli']}`,
  chrome: `Google Chrome for Testing ${VERSOES_ESPERADAS.chrome}`,
};

function escrever(caminho: string, conteudo: string | Buffer, modo = 0o644) {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, conteudo);
  chmodSync(caminho, modo);
}

/** Cria um `.motor` falso, com binários-stub nativos da plataforma atual (funcionam com PATH vazio). */
function criarMotorFalso(pasta: string, opcoes: { sem?: Componente[]; versoes?: Partial<Record<Componente, string>> } = {}) {
  const runtime = join(pasta, 'runtime');
  for (const [nome, partes] of Object.entries(CAMINHOS_RUNTIME) as [Componente, readonly string[]][]) {
    if (opcoes.sem?.includes(nome)) continue;
    const versao = opcoes.versoes?.[nome] ?? VERSOES_STUB[nome];
    const stub = ehWin ? gerarPeStub(`${versao}\n`) : `#!/bin/sh\necho "${versao}"\n`;
    escrever(join(runtime, ...partes), stub, 0o755);
  }
  // modelo: arquivo esparso com o tamanho exato (não ocupa disco)
  const modelo = join(runtime, ...CAMINHOS_RECURSOS.modelo);
  mkdirSync(dirname(modelo), { recursive: true });
  const fd = openSync(modelo, 'w');
  ftruncateSync(fd, TAMANHO_MODELO);
  closeSync(fd);
  const hf = join(runtime, ...CAMINHOS_RECURSOS.hyperframes);
  escrever(hf, '#!/usr/bin/env node\n');
  escrever(join(dirname(dirname(hf)), 'package.json'), JSON.stringify({ version: VERSOES_ESPERADAS.hyperframes }));
  // MediaPipe: pacote npm (bundle, WASM, package.json) e modelos esparsos com o tamanho fixado
  const mp = join(runtime, ...CAMINHOS_RECURSOS.mediapipe);
  escrever(mp, '');
  escrever(join(dirname(mp), 'wasm', 'vision_wasm_internal.wasm'), '');
  escrever(join(dirname(mp), 'package.json'), JSON.stringify({ version: VERSOES_ESPERADAS.mediapipe }));
  for (const m of Object.values(MODELOS_MEDIAPIPE)) {
    const arquivo = join(runtime, 'mediapipe', 'modelos', m.arquivo);
    mkdirSync(dirname(arquivo), { recursive: true });
    const fdm = openSync(arquivo, 'w');
    ftruncateSync(fdm, m.bytes);
    closeSync(fdm);
  }
  return runtime;
}

function verificar(motor: string, path: string) {
  const env: NodeJS.ProcessEnv = { ...process.env, SEUEDITOR_MOTOR: motor, PATH: path, HOME: tmpdir() };
  delete env.Path;
  const r = spawnSync(process.execPath, [CLI, 'motor', 'verificar', '--json'], {
    encoding: 'utf8',
    env,
  });
  const envelope = JSON.parse(r.stdout.trim()) as Envelope<ResultadoVerificacao>;
  return { codigo: r.status, envelope, stderr: r.stderr };
}

let temp: string;
before(() => {
  temp = mkdtempSync(join(tmpdir(), 'seueditor-runtime-'));
});
after(() => rmSync(temp, { recursive: true, force: true }));

describe('motor verificar (PATH vazio)', () => {
  it('com todos os componentes, devolve ok:true com versão e caminho de cada um', () => {
    const motor = join(temp, 'completo');
    criarMotorFalso(motor);
    const r = verificar(motor, '');
    assert.equal(r.codigo, 0, r.stderr);
    assert.equal(r.envelope.ok, true);
    const dados = r.envelope.dados!;
    assert.equal(dados.ok, true);
    assert.equal(dados.motor, motor);
    assert.deepEqual(
      dados.componentes.map((c) => c.nome),
      ['node', 'ffmpeg', 'ffprobe', 'whisper-cli', 'modelo', 'hyperframes', 'chrome', 'mediapipe'],
    );
    for (const c of dados.componentes) {
      assert.equal(c.ok, true, `${c.nome}: ${c.erro}`);
      assert.equal(c.versao, VERSOES_ESPERADAS[c.nome]);
      assert.ok(c.caminho.startsWith(join(motor, 'runtime')), c.caminho);
      assert.ok(existsSync(c.caminho));
    }
  });

  it('com um componente faltando, devolve ok:false, sai com 1 e diz qual falta', () => {
    const motor = join(temp, 'sem-chrome');
    criarMotorFalso(motor, { sem: ['chrome'] });
    const r = verificar(motor, '');
    assert.equal(r.codigo, 1);
    assert.equal(r.envelope.ok, false);
    assert.equal(r.envelope.erros[0]?.codigo, 'motor-incompleto');
    assert.deepEqual(r.envelope.erros[0]?.detalhes, { componentes: ['chrome'] });
    const chrome = r.envelope.dados!.componentes.find((c) => c.nome === 'chrome')!;
    assert.equal(chrome.ok, false);
    assert.equal(chrome.erro, 'Não instalado.');
    assert.equal(r.envelope.dados!.componentes.filter((c) => c.ok).length, 7);
  });

  it('acusa versão diferente da fixada', () => {
    const motor = join(temp, 'versao-errada');
    criarMotorFalso(motor, { versoes: { ffmpeg: 'ffmpeg version 6.0-velho' } });
    const r = verificar(motor, '');
    assert.equal(r.envelope.ok, false);
    const ffmpeg = r.envelope.dados!.componentes.find((c) => c.nome === 'ffmpeg')!;
    assert.equal(ffmpeg.versao, '6.0');
    assert.match(ffmpeg.erro ?? '', /esperada 9\.1/);
  });

  it('nunca executa binários do PATH, mesmo quando existem lá', () => {
    // PATH aponta para binários "envenenados" que deixam um rastro se forem executados.
    const veneno = join(temp, 'veneno');
    const rastro = join(temp, 'rastro.txt');
    for (const nome of ['node', 'ffmpeg', 'ffprobe', 'whisper-cli', 'chrome', 'chrome-headless-shell', 'sh']) {
      if (ehWin) {
        escrever(join(veneno, `${nome}.exe`), gerarPeStub(`${VERSOES_STUB.node}\n`), 0o755);
        escrever(join(veneno, `${nome}.cmd`), `@echo ${nome} >> "${rastro}"\r\n`, 0o755);
      } else {
        escrever(join(veneno, nome), `#!/bin/sh\necho ${nome} >> "${rastro}"\necho "${VERSOES_STUB.node}"\n`, 0o755);
      }
    }
    const motor = join(temp, 'vazio');
    mkdirSync(motor, { recursive: true });
    const r = verificar(motor, veneno);
    assert.equal(r.envelope.ok, false);
    assert.ok(r.envelope.dados!.componentes.every((c) => !c.ok));
    assert.equal(existsSync(rastro), false, 'algum binário do PATH foi executado');
  });
});

describe('nenhum script usa binário do PATH', () => {
  function arquivos(pasta: string): string[] {
    return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
      const caminho = join(pasta, e.name);
      if (e.isDirectory()) return e.name === 'node_modules' ? [] : arquivos(caminho);
      return /\.(ts|mjs|js|cjs)$/.test(e.name) ? [caminho] : [];
    });
  }

  it('só pacote/scripts/motor.ts cria processos (child_process)', () => {
    const permitido = join(RAIZ, 'pacote', 'scripts', 'motor.ts');
    const violacoes = arquivos(join(RAIZ, 'pacote')).filter((arquivo) => {
      if (arquivo === permitido) return false;
      const codigo = readFileSync(arquivo, 'utf8');
      return /child_process|(?<![.\w])(spawn|spawnSync|exec|execSync|execFile|execFileSync|fork)\(/.test(codigo);
    });
    assert.deepEqual(
      violacoes.map((v) => relative(RAIZ, v)),
      [],
      'crie processos só por executarBinario()/executarHyperframes() do motor.ts',
    );
  });

  it('motor.ts executa sem shell e com PATH vazio', () => {
    const codigo = readFileSync(join(RAIZ, 'pacote', 'scripts', 'motor.ts'), 'utf8');
    assert.match(codigo, /shell: false/);
    assert.match(codigo, /PATH: ''/);
    assert.doesNotMatch(codigo, /process\.env\.PATH/);
  });

  it('os scripts de shell fixam um PATH mínimo do sistema', () => {
    for (const script of [RUNTIME_SH, join(RAIZ, 'ferramentas', 'compilar-whisper.sh')]) {
      const codigo = readFileSync(script, 'utf8');
      assert.match(codigo, /^export PATH=\/usr\/bin:\/bin:\/usr\/sbin:\/sbin$/m, script);
      assert.doesNotMatch(codigo, /\b(brew|sudo)\s/, script);
    }
  });

  it('runtime.sh é sh válido', { skip: !existsSync('/bin/sh') ? 'sem /bin/sh nesta plataforma' : false }, () => {
    const r = spawnSync('/bin/sh', ['-n', RUNTIME_SH], { encoding: 'utf8', env: { PATH: '' } });
    assert.equal(r.status, 0, r.stderr);
  });
});

describe('versões fixadas', () => {
  const sh = readFileSync(RUNTIME_SH, 'utf8');
  const variavel = (nome: string) => new RegExp(`^${nome}=(.*)$`, 'm').exec(sh)?.[1];

  it('runtime.sh e motor.ts concordam', () => {
    assert.equal(variavel('NODE_VERSAO'), `v${VERSOES_ESPERADAS.node}`);
    assert.equal(variavel('FFMPEG_VERSAO'), VERSOES_ESPERADAS.ffmpeg);
    assert.equal(variavel('WHISPER_VERSAO'), VERSOES_ESPERADAS['whisper-cli']);
    assert.equal(variavel('MODELO_NOME'), `${VERSOES_ESPERADAS.modelo}.bin`);
    assert.equal(variavel('HYPERFRAMES_VERSAO'), VERSOES_ESPERADAS.hyperframes);
    assert.equal(variavel('CHROME_VERSAO'), VERSOES_ESPERADAS.chrome);
    assert.equal(variavel('MEDIAPIPE_VERSAO'), VERSOES_ESPERADAS.mediapipe);
    assert.equal(variavel('MODELO_ROSTO_NOME'), MODELOS_MEDIAPIPE.rosto.arquivo);
    assert.equal(variavel('MODELO_MASCARA_NOME'), MODELOS_MEDIAPIPE.mascara.arquivo);
    assert.equal(variavel('MODELO_DETECTOR_NOME'), MODELOS_MEDIAPIPE.detector.arquivo);
    const whisper = readFileSync(join(RAIZ, 'ferramentas', 'compilar-whisper.sh'), 'utf8');
    assert.match(whisper, new RegExp(`^WHISPER_VERSAO=${VERSOES_ESPERADAS['whisper-cli']}$`, 'm'));
  });

  it('todo download do runtime.sh tem SHA-256 fixado', () => {
    for (const nome of [
      'NODE_SHA256',
      'FFMPEG_SHA256',
      'FFPROBE_SHA256',
      'MODELO_SHA256',
      'MODELO_ROSTO_SHA256',
      'MODELO_MASCARA_SHA256',
      'MODELO_DETECTOR_SHA256',
    ]) {
      assert.match(variavel(nome) ?? '', /^[0-9a-f]{64}$/, nome);
    }
  });

  it('os modelos do MediaPipe vêm do bucket oficial, com versão na URL', () => {
    assert.equal(variavel('MEDIAPIPE_MODELOS_BASE'), 'https://storage.googleapis.com/mediapipe-models');
    for (const nome of ['MODELO_ROSTO_URL', 'MODELO_MASCARA_URL', 'MODELO_DETECTOR_URL']) {
      assert.match(variavel(nome) ?? '', /^\$MEDIAPIPE_MODELOS_BASE\/[a-z_]+\/[a-z_]+\/float16\/\d+\/\$MODELO_[A-Z]+_NOME$/, nome);
    }
  });

  it('o package-lock do MediaPipe fixa a versão e só usa o registry do npm', () => {
    const pasta = join(RAIZ, 'pacote', 'instalador', 'mediapipe');
    const pkg = JSON.parse(readFileSync(join(pasta, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies['@mediapipe/tasks-vision'], VERSOES_ESPERADAS.mediapipe);
    const lock = JSON.parse(readFileSync(join(pasta, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string; resolved?: string; integrity?: string }>;
    };
    assert.equal(lock.packages['node_modules/@mediapipe/tasks-vision']?.version, VERSOES_ESPERADAS.mediapipe);
    for (const [nome, p] of Object.entries(lock.packages)) {
      if (!nome) continue;
      assert.match(p.resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, nome);
      assert.match(p.integrity ?? '', /^sha512-/, nome);
    }
  });

  it('o package-lock do HyperFrames fixa a versão e só usa o registry do npm', () => {
    const pasta = join(RAIZ, 'pacote', 'instalador', 'hyperframes');
    const pkg = JSON.parse(readFileSync(join(pasta, 'package.json'), 'utf8'));
    assert.equal(pkg.dependencies.hyperframes, VERSOES_ESPERADAS.hyperframes);
    const lock = JSON.parse(readFileSync(join(pasta, 'package-lock.json'), 'utf8')) as {
      packages: Record<string, { version?: string; resolved?: string; integrity?: string }>;
    };
    assert.equal(lock.packages['node_modules/hyperframes']?.version, VERSOES_ESPERADAS.hyperframes);
    for (const [nome, p] of Object.entries(lock.packages)) {
      if (!nome) continue;
      assert.match(p.resolved ?? '', /^https:\/\/registry\.npmjs\.org\//, nome);
      assert.match(p.integrity ?? '', /^sha512-/, nome);
    }
  });

  it('o HyperFrames é apontado para o Chrome, o ffmpeg e o cache do motor', () => {
    const pastaM = resolve('/m');
    const env = { SEUEDITOR_MOTOR: pastaM };
    const amb = ambienteHyperframes(env);
    const chrome = caminhoEsperado('chrome', env);
    assert.equal(amb.HYPERFRAMES_BROWSER_PATH, chrome);
    assert.equal(amb.PRODUCER_HEADLESS_SHELL_PATH, chrome);
    assert.equal(amb.PUPPETEER_EXECUTABLE_PATH, chrome);
    assert.equal(amb.HYPERFRAMES_FFMPEG_PATH, caminhoEsperado('ffmpeg', env));
    assert.equal(amb.HYPERFRAMES_FFPROBE_PATH, caminhoEsperado('ffprobe', env));
    assert.equal(amb.HYPERFRAMES_CACHE_DIR, join(pastaM, 'cache', 'hyperframes'));
    assert.equal(amb.HYPERFRAMES_CONFIG_DIR, join(pastaM, 'cache', 'hyperframes-config'));
  });

  it('o HyperFrames roda sem telemetria nem atualização automática', () => {
    const amb = ambienteHyperframes({ SEUEDITOR_MOTOR: '/m' });
    assert.equal(amb.HYPERFRAMES_NO_TELEMETRY, '1');
    assert.equal(amb.DO_NOT_TRACK, '1');
    assert.equal(amb.HYPERFRAMES_NO_UPDATE_CHECK, '1');
    assert.equal(amb.HYPERFRAMES_NO_AUTO_INSTALL, '1');
  });
});
