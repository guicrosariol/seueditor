// Resolução dos componentes do runtime portátil (D7).
//
// Os scripts do Seu Editor SEMPRE usam os binários de `.motor/runtime/` e
// NUNCA os do PATH. A pasta `.motor` fica em:
//
//   <Documentos>/Seu Editor/.motor        (Documentos = ~/Documents no macOS)
//
// A variável de ambiente `SEUEDITOR_MOTOR` sobrescreve o caminho da pasta
// `.motor` (desenvolvimento e testes). Sem ela, `SEUEDITOR_PASTA` (veja
// pastas.ts) muda a pasta de trabalho e, com ela, a `.motor`.
//
// Layout de `.motor/runtime/` (instalado por `instalador/runtime.sh` no macOS
// ou `instalador/runtime.ps1` no Windows):
//
//   macOS:
//     runtime/node/bin/node
//     runtime/ffmpeg/ffmpeg, runtime/ffmpeg/ffprobe
//     runtime/whisper/whisper-cli
//     runtime/chrome/chrome-headless-shell-mac-arm64/chrome-headless-shell
//   Windows:
//     runtime/node/node.exe
//     runtime/ffmpeg/ffmpeg.exe, runtime/ffmpeg/ffprobe.exe
//     runtime/whisper/whisper-cli.exe
//     runtime/chrome/chrome-headless-shell-win64/chrome-headless-shell.exe
//   Comuns:
//     runtime/modelos/ggml-large-v3-turbo-q5_0.bin
//     runtime/hyperframes/node_modules/hyperframes/bin/hyperframes.mjs
//     runtime/mediapipe/node_modules/@mediapipe/tasks-vision/
//     runtime/mediapipe/modelos/<modelo>
//     runtime/.instalado/<componente>
//
// Este é o ÚNICO módulo que pode criar processos (spawn). Todo o resto usa
// `executarBinario()`, `executarHyperframes()`, `abrirChrome()` ou `encerrarArvorePid()`.

import { spawn, type SpawnOptions } from 'node:child_process';
import { accessSync, closeSync, constants, openSync, readFileSync, readSync, statSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ErroSeuEditor } from './erros.ts';
import { pastaSeuEditor, type Ambiente } from './pastas.ts';

export { pastaDocumentos, pastaSeuEditor } from './pastas.ts';

/** Executáveis do runtime. */
export type Componente = 'node' | 'ffmpeg' | 'ffprobe' | 'whisper-cli' | 'chrome';

export const COMPONENTES: readonly Componente[] = ['node', 'ffmpeg', 'ffprobe', 'whisper-cli', 'chrome'];

/** Arquivos do runtime que não são executáveis. */
export type Recurso = 'modelo' | 'hyperframes' | 'mediapipe';

export const RECURSOS: readonly Recurso[] = ['modelo', 'hyperframes', 'mediapipe'];

/** Caminho de cada binário por plataforma, relativo a `.motor/runtime/`. */
export function caminhosRuntime(
  plataforma: NodeJS.Platform = process.platform,
): Readonly<Record<Componente, readonly string[]>> {
  if (plataforma === 'win32') {
    return {
      node: ['node', 'node.exe'],
      ffmpeg: ['ffmpeg', 'ffmpeg.exe'],
      ffprobe: ['ffmpeg', 'ffprobe.exe'],
      'whisper-cli': ['whisper', 'whisper-cli.exe'],
      chrome: ['chrome', 'chrome-headless-shell-win64', 'chrome-headless-shell.exe'],
    };
  }
  return {
    node: ['node', 'bin', 'node'],
    ffmpeg: ['ffmpeg', 'ffmpeg'],
    ffprobe: ['ffmpeg', 'ffprobe'],
    'whisper-cli': ['whisper', 'whisper-cli'],
    chrome: ['chrome', 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'],
  };
}

/** Caminho de cada binário na plataforma atual, relativo a `.motor/runtime/`. */
export const CAMINHOS_RUNTIME: Readonly<Record<Componente, readonly string[]>> = caminhosRuntime();

/** Caminho de cada recurso, relativo a `.motor/runtime/`. */
export const CAMINHOS_RECURSOS: Readonly<Record<Recurso, readonly string[]>> = {
  modelo: ['modelos', 'ggml-large-v3-turbo-q5_0.bin'],
  hyperframes: ['hyperframes', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'],
  mediapipe: ['mediapipe', 'node_modules', '@mediapipe', 'tasks-vision', 'vision_bundle.mjs'],
};

/**
 * Modelos do MediaPipe (T09), em `runtime/mediapipe/modelos/`, com o tamanho
 * exato em bytes (o SHA-256 é conferido pelo instalador). URLs e checksums em
 * `instalador/runtime.sh`.
 */
export const MODELOS_MEDIAPIPE = {
  rosto: { arquivo: 'face_landmarker.task', bytes: 3_758_596 },
  mascara: { arquivo: 'selfie_segmenter.tflite', bytes: 249_537 },
  detector: { arquivo: 'blaze_face_short_range.tflite', bytes: 229_746 },
} as const;

export type ModeloMediapipe = keyof typeof MODELOS_MEDIAPIPE;

/**
 * Versões fixadas pelo instalador (`pacote/instalador/runtime.sh`). Um teste
 * garante que as duas fontes concordam.
 */
export const VERSOES_ESPERADAS: Readonly<Record<Componente | Recurso, string>> = {
  node: '22.23.5',
  ffmpeg: '9.1',
  ffprobe: '9.1',
  'whisper-cli': '1.9.6',
  modelo: 'ggml-large-v3-turbo-q5_0',
  hyperframes: '0.10.15',
  chrome: '158.0.8127.88',
  mediapipe: '1.2.3',
};

/** Tamanho exato do modelo, em bytes (o SHA-256 é conferido pelo instalador). */
export const TAMANHO_MODELO = 574_041_195;

const DICA_INSTALAR =
  'Rode `seueditor motor verificar` para ver o que falta e refaça a instalação do Seu Editor (skill `seueditor-instalar`).';

export type MotivoErroMotor = 'ausente' | 'nao-executavel';

/** Componente do runtime ausente ou inutilizável. Código `binario-ausente` ou `binario-nao-executavel`. */
export class ErroMotor extends ErroSeuEditor {
  readonly componente: Componente | Recurso;
  readonly caminhoEsperado: string;
  readonly motivo: MotivoErroMotor;

  constructor(componente: Componente | Recurso, caminhoEsperado: string, motivo: MotivoErroMotor) {
    const mensagem =
      motivo === 'ausente'
        ? `O componente "${componente}" do motor não foi encontrado. Caminho esperado: ${caminhoEsperado}`
        : `O componente "${componente}" do motor existe, mas não pode ser executado: ${caminhoEsperado}`;
    super(motivo === 'ausente' ? 'binario-ausente' : 'binario-nao-executavel', mensagem, {
      dica: DICA_INSTALAR,
      detalhes: { componente, caminhoEsperado },
    });
    this.name = 'ErroMotor';
    this.componente = componente;
    this.caminhoEsperado = caminhoEsperado;
    this.motivo = motivo;
  }
}

/** Pasta `.motor`, ou o valor de `SEUEDITOR_MOTOR` quando definido. */
export function pastaMotor(env: Ambiente = process.env): string {
  const sobrescrita = env.SEUEDITOR_MOTOR?.trim();
  return sobrescrita ? resolve(sobrescrita) : join(pastaSeuEditor(env), '.motor');
}

/** Pasta `.motor/runtime`. */
export function pastaRuntime(env: Ambiente = process.env): string {
  return join(pastaMotor(env), 'runtime');
}

/** Caminho absoluto onde o binário do componente deve estar (sem verificar se existe). */
export function caminhoEsperado(
  componente: Componente,
  env: Ambiente = process.env,
  plataforma: NodeJS.Platform = process.platform,
): string {
  return join(pastaRuntime(env), ...caminhosRuntime(plataforma)[componente]);
}

/** Caminho absoluto onde o recurso deve estar (sem verificar se existe). */
export function caminhoRecurso(recurso: Recurso, env: Ambiente = process.env): string {
  return join(pastaRuntime(env), ...CAMINHOS_RECURSOS[recurso]);
}

function ehArquivo(caminho: string): boolean {
  try {
    return statSync(caminho).isFile();
  } catch {
    return false;
  }
}

function ehExecutavelWindows(caminho: string): boolean {
  let fd: number | undefined;
  try {
    accessSync(caminho, constants.R_OK);
    fd = openSync(caminho, 'r');
    const cab = Buffer.alloc(2);
    const lidos = readSync(fd, cab, 0, 2, 0);
    // Executável PE do Windows começa com a assinatura DOS 'MZ' (0x4d, 0x5a).
    return lidos === 2 && cab[0] === 0x4d && cab[1] === 0x5a;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        closeSync(fd);
      } catch {
        // ignora erro ao fechar
      }
    }
  }
}

/**
 * Caminho absoluto do binário do componente dentro de `.motor/runtime`.
 * Lança `ErroMotor` se ele não existe ou não é executável. Nunca consulta o PATH.
 */
export function resolverBinario(componente: Componente, env: Ambiente = process.env): string {
  const caminho = caminhoEsperado(componente, env);
  if (!ehArquivo(caminho)) throw new ErroMotor(componente, caminho, 'ausente');
  if (process.platform === 'win32') {
    if (!ehExecutavelWindows(caminho)) throw new ErroMotor(componente, caminho, 'nao-executavel');
    return caminho;
  }
  try {
    accessSync(caminho, constants.X_OK);
  } catch {
    throw new ErroMotor(componente, caminho, 'nao-executavel');
  }
  return caminho;
}

/** Caminho absoluto do recurso. Lança `ErroMotor` (`binario-ausente`) se ele não existe. */
export function resolverRecurso(recurso: Recurso, env: Ambiente = process.env): string {
  const caminho = caminhoRecurso(recurso, env);
  if (!ehArquivo(caminho)) throw new ErroMotor(recurso, caminho, 'ausente');
  return caminho;
}

/** `true` se o binário do componente existe e é executável. */
export function binarioDisponivel(componente: Componente, env: Ambiente = process.env): boolean {
  try {
    resolverBinario(componente, env);
    return true;
  } catch {
    return false;
  }
}

/** Versão do HyperFrames instalado (do package.json dele), ou `null`. */
export function versaoHyperframes(env: Ambiente = process.env): string | null {
  const pkg = join(pastaRuntime(env), 'hyperframes', 'node_modules', 'hyperframes', 'package.json');
  try {
    const versao = (JSON.parse(readFileSync(pkg, 'utf8')) as { version?: unknown }).version;
    return typeof versao === 'string' ? versao : null;
  } catch {
    return null;
  }
}

/** Pasta do pacote `@mediapipe/tasks-vision` (JS em `vision_bundle.mjs`, WASM em `wasm/`). */
export function pastaTasksVision(env: Ambiente = process.env): string {
  return join(pastaRuntime(env), 'mediapipe', 'node_modules', '@mediapipe', 'tasks-vision');
}

/** Pasta dos modelos do MediaPipe. */
export function pastaModelosMediapipe(env: Ambiente = process.env): string {
  return join(pastaRuntime(env), 'mediapipe', 'modelos');
}

/** Versão do `@mediapipe/tasks-vision` instalado, ou `null`. */
export function versaoMediapipe(env: Ambiente = process.env): string | null {
  try {
    const versao = (JSON.parse(readFileSync(join(pastaTasksVision(env), 'package.json'), 'utf8')) as { version?: unknown })
      .version;
    return typeof versao === 'string' ? versao : null;
  } catch {
    return null;
  }
}

/**
 * Confere o MediaPipe (pacote + modelos com o tamanho fixado) e devolve as
 * pastas. Lança `ErroMotor` (`binario-ausente`) com o primeiro arquivo que falta.
 */
export function resolverMediapipe(env: Ambiente = process.env): { tasksVision: string; modelos: string } {
  resolverRecurso('mediapipe', env);
  const tasksVision = pastaTasksVision(env);
  const wasm = join(tasksVision, 'wasm', 'vision_wasm_internal.wasm');
  if (!ehArquivo(wasm)) throw new ErroMotor('mediapipe', wasm, 'ausente');
  const modelos = pastaModelosMediapipe(env);
  for (const m of Object.values(MODELOS_MEDIAPIPE)) {
    const arquivo = join(modelos, m.arquivo);
    let tamanho = -1;
    try {
      tamanho = statSync(arquivo).size;
    } catch {
      tamanho = -1;
    }
    if (tamanho !== m.bytes) throw new ErroMotor('mediapipe', arquivo, 'ausente');
  }
  return { tasksVision, modelos };
}

/** Página do Chrome aberta por `abrirChrome()` (só o que o Seu Editor usa do Puppeteer). */
export type PaginaChrome = {
  goto(url: string, opcoes?: { waitUntil?: string; timeout?: number }): Promise<unknown>;
  evaluate<T>(funcao: string | ((...args: never[]) => T | Promise<T>), ...args: unknown[]): Promise<T>;
  waitForFunction(funcao: string, opcoes?: { timeout?: number }): Promise<unknown>;
  setRequestInterception(ligado: boolean): Promise<void>;
  setViewport(v: { width: number; height: number; deviceScaleFactor?: number }): Promise<void>;
  screenshot(opcoes: { path?: string; type?: 'png' | 'jpeg'; clip?: { x: number; y: number; width: number; height: number; scale?: number }; captureBeyondViewport?: boolean }): Promise<unknown>;
  on(evento: string, ouvinte: (valor: never) => void): unknown;
  close(): Promise<void>;
};

export type NavegadorChrome = {
  newPage(): Promise<PaginaChrome>;
  close(): Promise<void>;
};

/**
 * Copia o ambiente removendo qualquer variante de `PATH` (no Windows a chave
 * costuma ser `Path`) e fixando `PATH: ''`, para que nenhum filho dependa do
 * PATH do usuário, preservando variáveis de sistema (`SystemRoot`, `TEMP` etc.).
 */
export function ambienteSemPath(extra?: Ambiente): Ambiente {
  const limpo: Ambiente = {};
  for (const [chave, valor] of Object.entries(process.env)) {
    if (chave.toUpperCase() !== 'PATH') limpo[chave] = valor;
  }
  if (extra) {
    for (const [chave, valor] of Object.entries(extra)) {
      if (chave.toUpperCase() !== 'PATH') limpo[chave] = valor;
    }
  }
  return { ...limpo, PATH: '' };
}

/**
 * Abre o Chrome headless do motor com o puppeteer-core que vem junto do
 * HyperFrames (`runtime/hyperframes/node_modules/puppeteer-core`). O filho
 * roda com `PATH` vazio. Feche sempre com `close()` (em `finally`).
 */
export async function abrirChrome(
  opcoes: { args?: readonly string[]; timeoutMs?: number } = {},
  env: Ambiente = process.env,
): Promise<NavegadorChrome> {
  const chrome = resolverBinario('chrome', env);
  const pastaHf = join(pastaRuntime(env), 'hyperframes');
  let caminhoPuppeteer: string;
  try {
    caminhoPuppeteer = createRequire(join(pastaHf, 'package.json')).resolve('puppeteer-core');
  } catch {
    throw new ErroMotor('hyperframes', join(pastaHf, 'node_modules', 'puppeteer-core'), 'ausente');
  }
  const modulo = (await import(pathToFileURL(caminhoPuppeteer).href)) as {
    default: { launch(o: Record<string, unknown>): Promise<NavegadorChrome> };
  };
  return await modulo.default.launch({
    executablePath: chrome,
    headless: 'shell',
    args: [...(opcoes.args ?? [])],
    env: ambienteSemPath(),
    timeout: opcoes.timeoutMs ?? 60_000,
    protocolTimeout: 600_000,
    handleSIGINT: true,
    handleSIGTERM: true,
    handleSIGHUP: true,
  });
}

/**
 * Variáveis que fazem o HyperFrames usar só o runtime: o Chrome headless e o
 * ffmpeg/ffprobe de `.motor/runtime` e o cache dentro de `.motor/cache`.
 * O HyperFrames procura o navegador em HYPERFRAMES_BROWSER_PATH (ou nos
 * aliases PRODUCER_HEADLESS_SHELL_PATH e PUPPETEER_EXECUTABLE_PATH) antes de
 * olhar o cache dele ou o Chrome do sistema.
 *
 * Também desliga a telemetria (PostHog), a checagem e a instalação automática
 * de atualizações, e muda a pasta de configuração (padrão: ~/.hyperframes) para
 * dentro do `.motor` (spike T05, docs/spikes/hyperframes.md).
 */
export function ambienteHyperframes(env: Ambiente = process.env): Record<string, string> {
  const chrome = caminhoEsperado('chrome', env);
  return {
    HYPERFRAMES_BROWSER_PATH: chrome,
    PRODUCER_HEADLESS_SHELL_PATH: chrome,
    PUPPETEER_EXECUTABLE_PATH: chrome,
    PUPPETEER_SKIP_DOWNLOAD: '1',
    HYPERFRAMES_FFMPEG_PATH: caminhoEsperado('ffmpeg', env),
    HYPERFRAMES_FFPROBE_PATH: caminhoEsperado('ffprobe', env),
    HYPERFRAMES_CACHE_DIR: join(pastaMotor(env), 'cache', 'hyperframes'),
    HYPERFRAMES_CONFIG_DIR: join(pastaMotor(env), 'cache', 'hyperframes-config'),
    HYPERFRAMES_NO_TELEMETRY: '1',
    DO_NOT_TRACK: '1',
    HYPERFRAMES_NO_UPDATE_CHECK: '1',
    HYPERFRAMES_NO_AUTO_INSTALL: '1',
  };
}

export type OpcoesExecucao = {
  cwd?: string;
  /** Variáveis extras. Por padrão o filho herda o ambiente com `PATH` vazio. */
  env?: Ambiente;
  /** Texto ou bytes enviados ao stdin, ou um stream ligado ao stdin (ex.: quadros da máscara, T09). */
  entrada?: string | Buffer | NodeJS.ReadableStream;
  /** Encerra o processo depois desse tempo (ms). */
  timeoutMs?: number;
  signal?: AbortSignal;
  /** Recebe cada pedaço do stdout assim que chega (ex.: `-progress pipe:1` do ffmpeg). */
  aoStdout?: (texto: string) => void;
};

export type ResultadoExecucao = {
  /** Código de saída, ou `null` se o processo terminou por sinal. */
  codigo: number | null;
  sinal: NodeJS.Signals | null;
  stdout: string;
  stderr: string;
};

/**
 * Executa um binário do runtime (sem shell) e espera terminar.
 * O filho roda com `PATH` vazio, para que nada dependa do PATH do sistema.
 * Não lança erro por código de saída diferente de zero: confira `codigo`.
 * Lança `ErroMotor` se o binário não existe.
 */
export async function executarBinario(
  componente: Componente,
  args: readonly string[],
  opcoes: OpcoesExecucao = {},
): Promise<ResultadoExecucao> {
  return await executarCaminho(componente, resolverBinario(componente), args, opcoes);
}

/**
 * Executa o CLI do HyperFrames com o Node do runtime, já apontado para o
 * Chrome e o ffmpeg do runtime (veja `ambienteHyperframes`).
 */
export async function executarHyperframes(
  args: readonly string[],
  opcoes: OpcoesExecucao = {},
): Promise<ResultadoExecucao> {
  const node = resolverBinario('node');
  const script = resolverRecurso('hyperframes');
  return await executarCaminho('node', node, [script, ...args], {
    ...opcoes,
    env: { ...ambienteHyperframes(), ...opcoes.env },
  });
}

async function executarCaminho(
  componente: Componente,
  binario: string,
  args: readonly string[],
  opcoes: OpcoesExecucao,
): Promise<ResultadoExecucao> {
  const config: SpawnOptions = {
    shell: false,
    cwd: opcoes.cwd,
    env: ambienteSemPath(opcoes.env),
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: opcoes.timeoutMs === undefined ? undefined : Math.ceil(opcoes.timeoutMs),
    signal: opcoes.signal,
  };
  return await new Promise((resolver, rejeitar) => {
    const filho = spawn(binario, args, config);
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    filho.stdout?.on('data', (b: Buffer) => {
      stdout.push(b);
      opcoes.aoStdout?.(b.toString('utf8'));
    });
    filho.stderr?.on('data', (b: Buffer) => stderr.push(b));
    filho.on('error', (erro) =>
      rejeitar(
        new ErroSeuEditor('falha-ao-executar', `Não foi possível executar "${componente}": ${erro.message}`, {
          detalhes: { componente, binario },
          cause: erro,
        }),
      ),
    );
    filho.on('close', (codigo, sinal) =>
      resolver({
        codigo,
        sinal,
        stdout: Buffer.concat(stdout).toString('utf8'),
        stderr: Buffer.concat(stderr).toString('utf8'),
      }),
    );
    filho.stdin?.on('error', () => {}); // o filho pode sair antes de ler o stdin
    const entrada = opcoes.entrada;
    if (entrada !== undefined && typeof entrada !== 'string' && !Buffer.isBuffer(entrada)) {
      if (filho.stdin) entrada.pipe(filho.stdin);
    } else {
      filho.stdin?.end(entrada);
    }
  });
}

/**
 * Encerra um processo em segundo plano (e seus filhos no Windows).
 * No macOS/POSIX envia SIGTERM e, após 5 s, SIGKILL; no Windows usa o
 * `taskkill.exe /T /F` do System32 (sem shell e sem PATH) com fallback para `process.kill`.
 */
export async function encerrarArvorePid(pid: number): Promise<void> {
  const vivo = () => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  if (!vivo()) return;
  if (process.platform === 'win32') {
    const raizSistema = process.env.SystemRoot?.trim() || 'C:\\Windows';
    const taskkill = join(raizSistema, 'System32', 'taskkill.exe');
    if (ehArquivo(taskkill)) {
      await new Promise<void>((ok) => {
        const filho = spawn(taskkill, ['/PID', String(pid), '/T', '/F'], {
          shell: false,
          env: ambienteSemPath(),
          stdio: 'ignore',
        });
        filho.on('error', () => ok());
        filho.on('close', () => ok());
      });
    }
    if (vivo()) {
      try {
        process.kill(pid);
      } catch {
        // já encerrou
      }
    }
    for (let i = 0; i < 20 && vivo(); i++) await new Promise((ok) => setTimeout(ok, 100));
    return;
  }
  process.kill(pid, 'SIGTERM');
  for (let i = 0; i < 50 && vivo(); i++) await new Promise((ok) => setTimeout(ok, 100));
  if (vivo()) process.kill(pid, 'SIGKILL');
  for (let i = 0; i < 20 && vivo(); i++) await new Promise((ok) => setTimeout(ok, 100));
}
