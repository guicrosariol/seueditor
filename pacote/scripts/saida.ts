// Prévia e render da composição (T16; D19, D20).
//
// - Prévia: o servidor de preview do HyperFrames (Studio) em localhost, em
//   segundo plano (`preview --background`); para com `previa --parar`. O
//   estado fica em `trabalho/composicao/previa.json` e na config do HyperFrames
//   (dentro do `.motor`).
// - Rascunho: `render --quality draft` em 1080×1920 (o CLI não renderiza em
//   540; spike T05). Fica em `projetos/<p>/previa/rascunho.mp4`.
// - Final (D20): `render --crf 18` (H.264 High, 1080×1920, 30 fps) e o áudio
//   trocado pelo nosso: `audio-final.wav` do T17 (ou o da timeline) em AAC-LC
//   48 kHz estéreo 192 kb/s, com `-nostdin` e limite de tempo. Grava em
//   `prontos/<projeto>-vN.mp4` sem sobrescrever versões anteriores.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { join } from 'node:path';
import { ARQUIVO_TIMELINE } from './cortes.ts';
import { ARQUIVO_DECUPAGEM } from './decupagem.ts';
import { ARQUIVO_AUDIO_FINAL, PASTA_COMPOSICAO, PASTA_TRABALHO_COMPOSICAO } from './composicao.ts';
import type { Mensagem } from './cli.ts';
import { ErroSeuEditor, ErroUso } from './erros.ts';
import { executarBinario, executarHyperframes } from './motor.ts';
import { pastaProntos } from './pastas.ts';
import { gravarJson } from './transcricao.ts';

export const PORTA_PREVIA = 3017;
export const PASTA_PREVIA = 'previa';

// ------------------------------------------------------------ composição pronta?

export function exigirComposicao(pasta: string, nomeProjeto: string): { comp: string; avisos: Mensagem[] } {
  const comp = join(pasta, PASTA_COMPOSICAO);
  const index = join(comp, 'index.html');
  if (!existsSync(index)) {
    throw new ErroSeuEditor('composicao-ausente', `O projeto "${nomeProjeto}" ainda não tem composição.`, {
      dica: `Rode \`seueditor compor ${nomeProjeto}\` antes.`,
    });
  }
  const avisos: Mensagem[] = [];
  const tIndex = statSync(index).mtimeMs;
  const mudados = [ARQUIVO_DECUPAGEM, ARQUIVO_TIMELINE, ARQUIVO_AUDIO_FINAL].filter((f) => {
    try {
      return statSync(join(pasta, f)).mtimeMs > tIndex + 1;
    } catch {
      return false;
    }
  });
  if (mudados.length) {
    avisos.push({
      codigo: 'composicao-desatualizada',
      mensagem: `${mudados.join(', ')} mudou depois da última composição.`,
      dica: `Rode \`seueditor compor ${nomeProjeto}\` para incluir as mudanças.`,
    });
  }
  return { comp, avisos };
}

// ------------------------------------------------------------ prévia

export type EstadoPrevia = {
  estado: 'iniciada' | 'ja-rodando' | 'parada' | 'nao-rodando';
  url: string | null;
  porta: number | null;
  pid: number | null;
  log: string | null;
};

type RespostaHf = { ok?: boolean; result?: { state?: string; port?: number; pid?: number; studioUrl?: string; serverUrl?: string; logPath?: string }; error?: { message?: string; code?: string } };

function lerRespostaHf(stdout: string): RespostaHf | null {
  const i = stdout.indexOf('{');
  if (i < 0) return null;
  try {
    return JSON.parse(stdout.slice(i)) as RespostaHf;
  } catch {
    return null;
  }
}

/** Sobe o preview do HyperFrames em segundo plano e devolve a URL (localhost). */
/** A porta está livre para ouvir em localhost? (Teste cego: outra prévia ou outro app na 3017.) */
export function portaEstaLivre(porta: number): Promise<boolean> {
  return new Promise((ok) => {
    const s = createServer();
    s.once('error', () => ok(false));
    s.listen({ port: porta, host: '127.0.0.1', exclusive: true }, () => s.close(() => ok(true)));
  });
}

/** A primeira porta livre a partir de `inicio` (tenta 40). */
export async function portaLivre(inicio = PORTA_PREVIA): Promise<number> {
  for (let p = inicio; p < inicio + 40; p++) if (await portaEstaLivre(p)) return p;
  throw new ErroSeuEditor('sem-porta-livre', `As portas de ${inicio} a ${inicio + 39} estão ocupadas.`, {
    dica: 'Pare prévias antigas com `seueditor previa <projeto> --parar` ou escolha uma porta com --porta.',
  });
}

export async function iniciarPrevia(pasta: string, comp: string, porta = PORTA_PREVIA): Promise<EstadoPrevia> {
  const r = await executarHyperframes(['preview', comp, '--background', '--no-open', '--json', '--port', String(porta)], { cwd: comp, timeoutMs: 120_000 });
  const j = lerRespostaHf(r.stdout);
  const res = j?.result;
  if (r.codigo !== 0 || !j?.ok || !res?.studioUrl) {
    throw new ErroSeuEditor('previa-falhou', `O preview do HyperFrames não subiu${j?.error?.message ? `: ${j.error.message}` : '.'}`, {
      dica: `Confira se a porta ${porta} está livre (ou use --porta) e rode \`seueditor previa --parar\` antes de tentar de novo.`,
      detalhes: { stdout: r.stdout.slice(-1500), stderr: r.stderr.slice(-1500) },
    });
  }
  const estado: EstadoPrevia = {
    estado: res.state === 'started' ? 'iniciada' : 'ja-rodando',
    // O Studio responde em 127.0.0.1; a URL com "localhost" abre no navegador do usuário.
    url: res.studioUrl.replace('127.0.0.1', 'localhost'),
    porta: res.port ?? porta,
    pid: res.pid ?? null,
    log: res.logPath ?? null,
  };
  gravarJson(join(pasta, ...PASTA_TRABALHO_COMPOSICAO.split('/'), 'previa.json'), { ...estado, iniciadaEm: new Date().toISOString() });
  return estado;
}

/** Para o preview em segundo plano deste projeto. */
export async function pararPrevia(pasta: string, comp: string): Promise<EstadoPrevia> {
  const arqEstado = join(pasta, ...PASTA_TRABALHO_COMPOSICAO.split('/'), 'previa.json');
  const antes = await estadoPrevia(comp);
  if (antes.estado === 'nao-rodando') {
    rmSync(arqEstado, { force: true });
    return { ...antes, estado: 'nao-rodando' };
  }
  const r = await executarHyperframes(['preview', comp, '--stop', '--json'], { cwd: comp, timeoutMs: 60_000 });
  const j = lerRespostaHf(r.stdout);
  if (!j?.ok) {
    // O HyperFrames 0.10.15 às vezes não consegue provar que o processo é dele
    // ("preview ownership could not be proven"), mesmo logo depois de subir. Se o
    // pid na porta é o que esta CLI gravou ao subir a prévia, encerramos nós mesmos.
    const gravado = lerPidGravado(arqEstado);
    if (antes.pid && gravado === antes.pid) await encerrarPid(antes.pid);
  }
  const depois = await estadoPrevia(comp);
  if (depois.estado !== 'nao-rodando') {
    throw new ErroSeuEditor('previa-nao-parou', `Não consegui parar a prévia (pid ${depois.pid ?? '?'}, porta ${depois.porta ?? '?'})${j?.error?.message ? `: ${j.error.message}` : '.'}`, {
      dica: 'Feche o processo pelo Monitor de Atividade (ou `kill <pid>` no terminal) e rode `seueditor previa --estado` para conferir.',
      detalhes: { pid: depois.pid, porta: depois.porta },
    });
  }
  rmSync(arqEstado, { force: true });
  return { estado: 'parada', url: null, porta: antes.porta, pid: antes.pid, log: null };
}

function lerPidGravado(arquivo: string): number | null {
  try {
    const pid = (JSON.parse(readFileSync(arquivo, 'utf8')) as { pid?: unknown }).pid;
    return typeof pid === 'number' && Number.isInteger(pid) && pid > 0 ? pid : null;
  } catch {
    return null;
  }
}

/** SIGTERM e, se o processo não sair em 5 s, SIGKILL. */
async function encerrarPid(pid: number): Promise<void> {
  const vivo = () => {
    try {
      process.kill(pid, 0);
      return true;
    } catch {
      return false;
    }
  };
  if (!vivo()) return;
  process.kill(pid, 'SIGTERM');
  for (let i = 0; i < 50 && vivo(); i++) await new Promise((ok) => setTimeout(ok, 100));
  if (vivo()) process.kill(pid, 'SIGKILL');
  for (let i = 0; i < 20 && vivo(); i++) await new Promise((ok) => setTimeout(ok, 100));
}

/** Estado do preview deste projeto. */
export async function estadoPrevia(comp: string): Promise<EstadoPrevia> {
  const r = await executarHyperframes(['preview', comp, '--status', '--json'], { cwd: comp, timeoutMs: 60_000 });
  const res = lerRespostaHf(r.stdout)?.result;
  if (res?.state === 'running' && res.studioUrl) {
    return { estado: 'ja-rodando', url: res.studioUrl.replace('127.0.0.1', 'localhost'), porta: res.port ?? null, pid: res.pid ?? null, log: null };
  }
  return { estado: 'nao-rodando', url: null, porta: null, pid: null, log: null };
}

// ------------------------------------------------------------ render

export type ResultadoRender = { arquivo: string; tempoS: number; log: string };

export async function renderHf(comp: string, destino: string, args: string[], log: string): Promise<number> {
  const t = performance.now();
  mkdirSync(join(destino, '..'), { recursive: true });
  const r = await executarHyperframes(['render', comp, '-o', destino, ...args], { cwd: comp, timeoutMs: 3 * 3600_000 });
  gravarTexto(log, `${r.stdout}\n${r.stderr}`);
  if (r.codigo !== 0 || !existsSync(destino)) {
    throw new ErroSeuEditor('render-falhou', `O render do HyperFrames falhou (código ${r.codigo ?? r.sinal}).`, {
      dica: `Veja o log em ${log}.`,
      detalhes: { log, final: (r.stderr || r.stdout).slice(-1500) },
    });
  }
  return (performance.now() - t) / 1000;
}

function gravarTexto(arquivo: string, texto: string): void {
  mkdirSync(join(arquivo, '..'), { recursive: true });
  writeFileSync(arquivo, texto);
}

/** Rascunho: `--quality draft` em 1080×1920 (D19 pedia 540p; o CLI não renderiza abaixo da composição). */
export async function renderizarRascunho(pasta: string, comp: string): Promise<ResultadoRender> {
  const destino = join(pasta, PASTA_PREVIA, 'rascunho.mp4');
  const tmp = join(pasta, PASTA_PREVIA, 'rascunho.tmp.mp4');
  const log = join(pasta, PASTA_PREVIA, 'rascunho.log');
  rmSync(tmp, { force: true });
  const tempoS = await renderHf(comp, tmp, ['--quality', 'draft'], log);
  renameSync(tmp, destino);
  return { arquivo: destino, tempoS: Number(tempoS.toFixed(1)), log };
}

/** `v1`, `v2`... */
export function lerVersao(v: string): number {
  const m = /^v([1-9][0-9]*)$/.exec(v.trim());
  if (!m) throw new ErroUso('versao-invalida', `Versão inválida: "${v}". Use v1, v2, v3...`);
  return Number(m[1]);
}

/** Versões já entregues deste projeto em `prontos/`. */
export function versoesExistentes(projeto: string, pasta = pastaProntos()): number[] {
  if (!existsSync(pasta)) return [];
  const re = new RegExp(`^${projeto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-v([1-9][0-9]*)\\.mp4$`);
  return readdirSync(pasta)
    .map((f) => re.exec(f)?.[1])
    .filter((x): x is string => !!x)
    .map(Number)
    .sort((a, b) => a - b);
}

export function arquivoVersao(projeto: string, versao: number, pasta = pastaProntos()): string {
  return join(pasta, `${projeto}-v${versao}.mp4`);
}

/**
 * Codifica o áudio final em AAC-LC 48 kHz estéreo 192 kb/s e junta ao vídeo
 * (copiado, sem recodificar). Sempre com `-nostdin` e limite de tempo: o AAC
 * do ffmpeg 9.1 com `-b:a 192k` já travou com 100% de CPU num WAV mono quase
 * mudo (não reproduzido no T16). Se estourar o limite, tenta de novo com o
 * codificador AAC rápido (`-aac_coder fast`) antes de desistir.
 */
export async function juntarAudioAac(video: string, wav: string, destino: string, opcoes: { timeoutMs?: number } = {}): Promise<{ tentativas: number; coder: 'padrao' | 'fast' }> {
  const timeoutMs = opcoes.timeoutMs ?? 120_000;
  const variantes: { coder: 'padrao' | 'fast'; args: string[] }[] = [
    { coder: 'padrao', args: [] },
    { coder: 'fast', args: ['-aac_coder', 'fast'] },
  ];
  let ultimo = '';
  for (const [i, v] of variantes.entries()) {
    rmSync(destino, { force: true });
    const r = await executarBinario(
      'ffmpeg',
      [
        '-nostdin', '-v', 'error', '-y',
        '-i', video, '-i', wav,
        '-map', '0:v:0', '-map', '1:a:0',
        '-c:v', 'copy',
        '-c:a', 'aac', ...v.args, '-b:a', '192k', '-ar', '48000', '-ac', '2',
        '-shortest', '-movflags', '+faststart',
        destino,
      ],
      { timeoutMs },
    );
    if (r.codigo === 0 && existsSync(destino)) return { tentativas: i + 1, coder: v.coder };
    ultimo = r.sinal ? `encerrado por ${r.sinal} depois de ${Math.round(timeoutMs / 1000)} s` : r.stderr.slice(-1500);
    if (!r.sinal) break; // erro de verdade (não travamento): não adianta trocar o codificador
  }
  rmSync(destino, { force: true });
  throw new ErroSeuEditor('audio-aac-falhou', `Não consegui codificar o áudio em AAC: ${ultimo}`, {
    dica: 'Confira o WAV (48 kHz) e tente de novo; se repetir, gere o áudio de novo.',
  });
}

export type ConformidadeD20 = {
  ok: boolean;
  video: { codec: string; perfil: string; largura: number; altura: number; fps: string; pixFmt: string; quadros: number };
  audio: { codec: string; taxa: number; canais: number; kbps: number };
  duracaoS: number;
  loudness: { lufs: number; picoDbtp: number } | null;
  problemas: string[];
};

/** Mede o MP4 contra a D20 (o T18 confere de novo no QA). */
export async function conferirD20(arquivo: string): Promise<ConformidadeD20> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', arquivo], { timeoutMs: 60_000 });
  const j = JSON.parse(r.stdout) as { streams: Record<string, string | number>[]; format: { duration: string } };
  const v = j.streams.find((s) => s.codec_type === 'video') ?? {};
  const a = j.streams.find((s) => s.codec_type === 'audio') ?? {};
  const video = {
    codec: String(v.codec_name ?? ''),
    perfil: String(v.profile ?? ''),
    largura: Number(v.width ?? 0),
    altura: Number(v.height ?? 0),
    fps: String(v.avg_frame_rate ?? ''),
    pixFmt: String(v.pix_fmt ?? ''),
    quadros: Number(v.nb_frames ?? 0),
  };
  const audio = { codec: String(a.codec_name ?? ''), taxa: Number(a.sample_rate ?? 0), canais: Number(a.channels ?? 0), kbps: Math.round(Number(a.bit_rate ?? 0) / 1000) };
  const problemas: string[] = [];
  if (video.codec !== 'h264' || video.perfil !== 'High') problemas.push(`vídeo ${video.codec} ${video.perfil} (esperado H.264 High)`);
  if (video.largura !== 1080 || video.altura !== 1920) problemas.push(`resolução ${video.largura}×${video.altura} (esperado 1080×1920)`);
  if (video.fps !== '30/1') problemas.push(`fps ${video.fps} (esperado 30/1)`);
  if (audio.codec !== 'aac' || audio.taxa !== 48000) problemas.push(`áudio ${audio.codec} ${audio.taxa} Hz (esperado AAC 48 kHz)`);
  if (Math.abs(audio.kbps - 192) > 12) problemas.push(`áudio a ${audio.kbps} kb/s (esperado 192)`);
  // Loudness integrado e pico verdadeiro (EBU R128).
  let loudness: ConformidadeD20['loudness'] = null;
  const l = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-i', arquivo, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeoutMs: 120_000 });
  const mi = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(l.stderr);
  const mp = /True peak:\s*\n\s*Peak:\s*(-?[\d.]+|-inf) dBFS/.exec(l.stderr);
  if (mi) loudness = { lufs: Number(mi[1]), picoDbtp: mp ? Number(mp[1]) : NaN };
  return { ok: problemas.length === 0, video, audio, duracaoS: Number(j.format.duration), loudness, problemas };
}

export type ResultadoFinal = {
  arquivo: string;
  versao: string;
  audio: 'audio-final' | 'timeline';
  tempos: { renderS: number; audioS: number; totalS: number };
  conformidade: ConformidadeD20;
  log: string;
};

/** Render final da D20 em `prontos/<projeto>-vN.mp4`. */
export async function renderizarFinal(pasta: string, comp: string, projeto: string, versao: number, opcoes: { prontos?: string } = {}): Promise<ResultadoFinal> {
  const t0 = performance.now();
  const prontos = opcoes.prontos ?? pastaProntos();
  const destino = arquivoVersao(projeto, versao, prontos);
  if (existsSync(destino)) {
    const proxima = Math.max(versao, ...versoesExistentes(projeto, prontos)) + 1;
    throw new ErroSeuEditor('versao-existente', `Já existe ${destino}; versões entregues não são sobrescritas.`, {
      dica: `Use --versao v${proxima}.`,
      detalhes: { arquivo: destino, proxima: `v${proxima}` },
    });
  }
  const trabalho = join(pasta, ...PASTA_TRABALHO_COMPOSICAO.split('/'), 'render');
  const video = join(trabalho, `v${versao}-video.mp4`);
  const log = join(trabalho, `v${versao}.log`);
  rmSync(video, { force: true });
  const renderS = await renderHf(comp, video, ['--crf', '18'], log);
  const final = join(comp, 'assets', ARQUIVO_AUDIO_FINAL);
  const wav = existsSync(final) ? final : join(comp, 'assets', 'audio-timeline.wav');
  if (!existsSync(wav)) throw new ErroSeuEditor('audio-ausente', `A composição não tem áudio (${wav}).`, { dica: `Rode \`seueditor compor ${projeto}\` de novo.` });
  mkdirSync(prontos, { recursive: true });
  const tmp = join(prontos, `.${projeto}-v${versao}.tmp.mp4`);
  const t1 = performance.now();
  await juntarAudioAac(video, wav, tmp, { timeoutMs: 180_000 });
  const audioS = (performance.now() - t1) / 1000;
  // Outra execução pode ter criado a mesma versão enquanto este render rodava.
  if (existsSync(destino)) {
    rmSync(tmp, { force: true });
    throw new ErroSeuEditor('versao-existente', `${destino} apareceu durante o render; não sobrescrevi.`, { dica: 'Rode de novo com a próxima versão.' });
  }
  renameSync(tmp, destino);
  rmSync(video, { force: true });
  const conformidade = await conferirD20(destino);
  return {
    arquivo: destino,
    versao: `v${versao}`,
    audio: wav === final ? 'audio-final' : 'timeline',
    tempos: { renderS: Number(renderS.toFixed(1)), audioS: Number(audioS.toFixed(1)), totalS: Number(((performance.now() - t0) / 1000).toFixed(1)) },
    conformidade,
    log,
  };
}
