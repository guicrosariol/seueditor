// Resolução dos binários do runtime portátil (D7).
//
// Os scripts do Seu Editor SEMPRE usam os binários de `.motor/runtime/` e
// NUNCA os do PATH. A pasta `.motor` fica em:
//
//   <Documentos>/Seu Editor/.motor        (Documentos = ~/Documents no macOS)
//
// A variável de ambiente `SEUEDITOR_MOTOR` sobrescreve o caminho da pasta
// `.motor` (desenvolvimento e testes).
//
// Layout esperado dentro de `.motor/runtime/` (veja `CAMINHOS_RUNTIME`):
//
//   runtime/node/bin/node
//   runtime/ffmpeg/ffmpeg
//   runtime/ffmpeg/ffprobe
//   runtime/whisper/whisper-cli
//   runtime/chrome/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing
//
// O caminho do Chrome é provisório e será refinado no T04 (instalação via
// Puppeteer/HyperFrames).

import { spawn, type SpawnOptions } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';
import { ErroSeuEditor } from './erros.ts';

export type Componente = 'node' | 'ffmpeg' | 'ffprobe' | 'whisper-cli' | 'chrome';

export const COMPONENTES: readonly Componente[] = ['node', 'ffmpeg', 'ffprobe', 'whisper-cli', 'chrome'];

/** Caminho de cada binário, relativo a `.motor/runtime/`. */
export const CAMINHOS_RUNTIME: Readonly<Record<Componente, readonly string[]>> = {
  node: ['node', 'bin', 'node'],
  ffmpeg: ['ffmpeg', 'ffmpeg'],
  ffprobe: ['ffmpeg', 'ffprobe'],
  'whisper-cli': ['whisper', 'whisper-cli'],
  chrome: [
    'chrome',
    'chrome-mac-arm64',
    'Google Chrome for Testing.app',
    'Contents',
    'MacOS',
    'Google Chrome for Testing',
  ],
};

const DICA_INSTALAR =
  'Rode `seueditor motor verificar` para ver o que falta e refaça a instalação do Seu Editor (skill `seueditor-instalar`).';

export type MotivoErroMotor = 'ausente' | 'nao-executavel';

/** Binário do runtime ausente ou inutilizável. Código `binario-ausente` ou `binario-nao-executavel`. */
export class ErroMotor extends ErroSeuEditor {
  readonly componente: Componente;
  readonly caminhoEsperado: string;
  readonly motivo: MotivoErroMotor;

  constructor(componente: Componente, caminhoEsperado: string, motivo: MotivoErroMotor) {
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

type Ambiente = Record<string, string | undefined>;

/** Pasta Documentos do usuário (macOS: ~/Documents). */
export function pastaDocumentos(): string {
  return join(homedir(), 'Documents');
}

/** Pasta de trabalho do usuário: `<Documentos>/Seu Editor`. */
export function pastaSeuEditor(): string {
  return join(pastaDocumentos(), 'Seu Editor');
}

/** Pasta `.motor`, ou o valor de `SEUEDITOR_MOTOR` quando definido. */
export function pastaMotor(env: Ambiente = process.env): string {
  const sobrescrita = env.SEUEDITOR_MOTOR?.trim();
  return sobrescrita ? resolve(sobrescrita) : join(pastaSeuEditor(), '.motor');
}

/** Pasta `.motor/runtime`. */
export function pastaRuntime(env: Ambiente = process.env): string {
  return join(pastaMotor(env), 'runtime');
}

/** Caminho absoluto onde o binário do componente deve estar (sem verificar se existe). */
export function caminhoEsperado(componente: Componente, env: Ambiente = process.env): string {
  return join(pastaRuntime(env), ...CAMINHOS_RUNTIME[componente]);
}

/**
 * Caminho absoluto do binário do componente dentro de `.motor/runtime`.
 * Lança `ErroMotor` se ele não existe ou não é executável. Nunca consulta o PATH.
 */
export function resolverBinario(componente: Componente, env: Ambiente = process.env): string {
  const caminho = caminhoEsperado(componente, env);
  let arquivo = false;
  try {
    arquivo = statSync(caminho).isFile();
  } catch {
    arquivo = false;
  }
  if (!arquivo) throw new ErroMotor(componente, caminho, 'ausente');
  try {
    accessSync(caminho, constants.X_OK);
  } catch {
    throw new ErroMotor(componente, caminho, 'nao-executavel');
  }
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

export type OpcoesExecucao = {
  cwd?: string;
  /** Variáveis extras. Por padrão o filho herda o ambiente com `PATH` vazio. */
  env?: Ambiente;
  /** Texto ou bytes enviados ao stdin. */
  entrada?: string | Buffer;
  /** Encerra o processo depois desse tempo (ms). */
  timeoutMs?: number;
  signal?: AbortSignal;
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
  const binario = resolverBinario(componente);
  const config: SpawnOptions = {
    shell: false,
    cwd: opcoes.cwd,
    env: { ...process.env, PATH: '', ...opcoes.env },
    stdio: ['pipe', 'pipe', 'pipe'],
    timeout: opcoes.timeoutMs,
    signal: opcoes.signal,
  };
  return await new Promise((resolver, rejeitar) => {
    const filho = spawn(binario, args, config);
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    filho.stdout?.on('data', (b: Buffer) => stdout.push(b));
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
    filho.stdin?.end(opcoes.entrada);
  });
}
