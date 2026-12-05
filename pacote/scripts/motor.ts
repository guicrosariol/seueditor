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
// Layout de `.motor/runtime/` (instalado por `instalador/runtime.sh`):
//
//   runtime/node/bin/node                                   Node 22 LTS (distribuição oficial inteira)
//   runtime/ffmpeg/ffmpeg                                   ffmpeg estático
//   runtime/ffmpeg/ffprobe                                  ffprobe estático
//   runtime/whisper/whisper-cli                             whisper.cpp com Metal embutido
//   runtime/modelos/ggml-large-v3-turbo-q5_0.bin            modelo de transcrição
//   runtime/hyperframes/node_modules/hyperframes/bin/hyperframes.mjs   HyperFrames (npm ci)
//   runtime/chrome/chrome-headless-shell-mac-arm64/chrome-headless-shell  Chrome headless
//   runtime/.instalado/<componente>                         marcas de instalação (versão + checksum)
//
// Este é o ÚNICO módulo que pode criar processos (spawn). Todo o resto usa
// `executarBinario()` ou `executarHyperframes()`.

import { spawn, type SpawnOptions } from 'node:child_process';
import { accessSync, constants, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ErroSeuEditor } from './erros.ts';
import { pastaSeuEditor, type Ambiente } from './pastas.ts';

export { pastaDocumentos, pastaSeuEditor } from './pastas.ts';

/** Executáveis do runtime. */
export type Componente = 'node' | 'ffmpeg' | 'ffprobe' | 'whisper-cli' | 'chrome';

export const COMPONENTES: readonly Componente[] = ['node', 'ffmpeg', 'ffprobe', 'whisper-cli', 'chrome'];

/** Arquivos do runtime que não são executáveis. */
export type Recurso = 'modelo' | 'hyperframes';

export const RECURSOS: readonly Recurso[] = ['modelo', 'hyperframes'];

/** Caminho de cada binário, relativo a `.motor/runtime/`. */
export const CAMINHOS_RUNTIME: Readonly<Record<Componente, readonly string[]>> = {
  node: ['node', 'bin', 'node'],
  ffmpeg: ['ffmpeg', 'ffmpeg'],
  ffprobe: ['ffmpeg', 'ffprobe'],
  'whisper-cli': ['whisper', 'whisper-cli'],
  chrome: ['chrome', 'chrome-headless-shell-mac-arm64', 'chrome-headless-shell'],
};

/** Caminho de cada recurso, relativo a `.motor/runtime/`. */
export const CAMINHOS_RECURSOS: Readonly<Record<Recurso, readonly string[]>> = {
  modelo: ['modelos', 'ggml-large-v3-turbo-q5_0.bin'],
  hyperframes: ['hyperframes', 'node_modules', 'hyperframes', 'bin', 'hyperframes.mjs'],
};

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
export function caminhoEsperado(componente: Componente, env: Ambiente = process.env): string {
  return join(pastaRuntime(env), ...CAMINHOS_RUNTIME[componente]);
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

/**
 * Caminho absoluto do binário do componente dentro de `.motor/runtime`.
 * Lança `ErroMotor` se ele não existe ou não é executável. Nunca consulta o PATH.
 */
export function resolverBinario(componente: Componente, env: Ambiente = process.env): string {
  const caminho = caminhoEsperado(componente, env);
  if (!ehArquivo(caminho)) throw new ErroMotor(componente, caminho, 'ausente');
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
  /** Texto ou bytes enviados ao stdin. */
  entrada?: string | Buffer;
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
    env: { ...process.env, PATH: '', ...opcoes.env },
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
    filho.stdin?.end(opcoes.entrada);
  });
}
