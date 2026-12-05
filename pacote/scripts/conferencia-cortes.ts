// Conferência dos cortes (T08): monta o ÁUDIO editado a partir da timeline
// (ffmpeg do motor, trechos com micro-fade e concat), re-transcreve com o
// whisper e compara com a transcrição remapeada; confere que cada borda de
// corte caiu em energia abaixo do limiar, no original e no áudio editado.
//
// As funções puras (`compararPalavras`, `conferirBordas`, `filtroConcat`) são
// testadas sem motor.

import { readFileSync } from 'node:fs';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario } from './motor.ts';
import { RUIDO_ACIMA_LIMIAR_DB, arred, nivelEm, normalizarPalavra, paraOriginal, type PalavraEditada, type Timeline } from './cortes.ts';
import { envoltoriaRms, lerWav, transcreverVideo, type Envoltoria, type Palavra } from './transcricao.ts';

/** Filtro do ffmpeg que recorta os trechos (um input por clipe), aplica o fade e concatena. */
export function filtroConcat(tl: Pick<Timeline, 'trechos' | 'crossfade_ms'>, indiceEntrada: Map<string, number>): string {
  const fade = tl.crossfade_ms / 1000;
  const partes: string[] = [];
  tl.trechos.forEach((t, k) => {
    const dur = t.fim - t.inicio;
    const f = Math.min(fade, dur / 2);
    partes.push(
      `[${indiceEntrada.get(t.clipe)}:a]atrim=start=${t.inicio}:end=${t.fim},asetpts=PTS-STARTPTS,` +
        `afade=t=in:st=0:d=${f},afade=t=out:st=${arred(dur - f)}:d=${f}[t${k}]`,
    );
  });
  partes.push(`${tl.trechos.map((_, k) => `[t${k}]`).join('')}concat=n=${tl.trechos.length}:v=0:a=1[saida]`);
  return partes.join(';');
}

/** Monta o WAV editado (16 kHz mono) a partir dos WAVs de trabalho de cada clipe. */
export async function montarAudioEditado(tl: Timeline, wavs: Map<string, string>, destino: string): Promise<void> {
  const clipes = [...new Set(tl.trechos.map((t) => t.clipe))];
  const indice = new Map(clipes.map((c, i) => [c, i]));
  const args = ['-nostdin', '-hide_banner', '-loglevel', 'error', '-y'];
  for (const c of clipes) args.push('-i', wavs.get(c)!);
  args.push('-filter_complex', filtroConcat(tl, indice), '-map', '[saida]', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', destino);
  const r = await executarBinario('ffmpeg', args);
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('falha-montar-audio', 'Não consegui montar o áudio editado.', { detalhes: { stderr: r.stderr.slice(-2000) } });
  }
}

export type BordaConferida = {
  clipe: string;
  /** Tempo original da borda. */
  t: number;
  lado: 'saida' | 'entrada';
  nivelDb: number;
  ok: boolean;
};

/** Nível (±10 ms) em cada borda de corte interna, no áudio original. Fim/início do clipe não contam. */
export function conferirBordas(tl: Timeline, envs: Map<string, { env: Envoltoria; limiarDb: number; duracaoUtilS: number }>): BordaConferida[] {
  const out: BordaConferida[] = [];
  for (const c of tl.clipes) {
    const e = envs.get(c.clipe);
    if (!e) continue;
    for (const r of c.removidos) {
      if (r.inicio > 1e-6) {
        const nivelDb = arred(nivelEm(e.env, r.inicio), 1);
        out.push({ clipe: c.clipe, t: r.inicio, lado: 'saida', nivelDb, ok: nivelDb < e.limiarDb });
      }
      if (r.fim < e.duracaoUtilS - 1e-6) {
        const nivelDb = arred(nivelEm(e.env, r.fim), 1);
        out.push({ clipe: c.clipe, t: r.fim, lado: 'entrada', nivelDb, ok: nivelDb < e.limiarDb });
      }
    }
  }
  return out;
}

export type Diferenca =
  | { tipo: 'faltando'; esperado: string; t: number; clipe: string; pertoDeJuncao: boolean }
  | {
      tipo: 'sobrando';
      obtido: string;
      t: number;
      pertoDeJuncao: boolean;
      /** Onde fica no clipe original: fala que a re-transcrição ouviu e a transcrição não tem (ex.: retake que o whisper apagou). */
      original?: { clipe: string; t: number } | null;
    }
  | { tipo: 'trocada'; esperado: string; obtido: string; t: number; pertoDeJuncao: boolean };

export type Comparacao = {
  esperadas: number;
  obtidas: number;
  iguais: number;
  diferencas: Diferenca[];
  /** Mediana de |início re-transcrito − início remapeado| nas palavras iguais (s). */
  desvioMedianoS: number | null;
  desvioMaximoS: number | null;
};

/**
 * Alinha (Levenshtein por palavra normalizada) a transcrição remapeada com a
 * re-transcrição do áudio editado. `juncoes` são os tempos editados das
 * junções: diferença a até `raioJuncao` de uma delas é marcada (suspeita de
 * sílaba engolida no corte).
 */
export function compararPalavras(
  esperadas: Pick<PalavraEditada, 'texto' | 'inicio' | 'fim' | 'clipe'>[],
  obtidas: Pick<Palavra, 'texto' | 'inicio' | 'fim'>[],
  juncoes: number[] = [],
  raioJuncao = 0.3,
): Comparacao {
  const ea = esperadas.map((p) => normalizarPalavra(p.texto));
  const ob = obtidas.map((p) => normalizarPalavra(p.texto));
  const n = ea.length;
  const m = ob.length;
  const d = Array.from({ length: n + 1 }, () => new Int32Array(m + 1));
  for (let i = 0; i <= n; i++) d[i]![0] = i;
  for (let j = 0; j <= m; j++) d[0]![j] = j;
  for (let i = 1; i <= n; i++) {
    for (let j = 1; j <= m; j++) {
      const igual = ea[i - 1] === ob[j - 1] ? 0 : 1;
      d[i]![j] = Math.min(d[i - 1]![j]! + 1, d[i]![j - 1]! + 1, d[i - 1]![j - 1]! + igual);
    }
  }
  const perto = (t: number) => juncoes.some((x) => Math.abs(x - t) <= raioJuncao);
  const diferencas: Diferenca[] = [];
  const desvios: number[] = [];
  let i = n;
  let j = m;
  let iguais = 0;
  while (i > 0 || j > 0) {
    if (i > 0 && j > 0 && d[i]![j] === d[i - 1]![j - 1]! + (ea[i - 1] === ob[j - 1] ? 0 : 1)) {
      const e = esperadas[i - 1]!;
      const o = obtidas[j - 1]!;
      if (ea[i - 1] === ob[j - 1]) {
        iguais++;
        desvios.push(Math.abs(o.inicio - e.inicio));
      } else {
        diferencas.push({ tipo: 'trocada', esperado: e.texto, obtido: o.texto, t: e.inicio, pertoDeJuncao: perto(e.inicio) || perto(e.fim) });
      }
      i--;
      j--;
    } else if (i > 0 && d[i]![j] === d[i - 1]![j]! + 1) {
      const e = esperadas[i - 1]!;
      diferencas.push({ tipo: 'faltando', esperado: e.texto, t: e.inicio, clipe: e.clipe, pertoDeJuncao: perto(e.inicio) || perto(e.fim) });
      i--;
    } else {
      const o = obtidas[j - 1]!;
      diferencas.push({ tipo: 'sobrando', obtido: o.texto, t: o.inicio, pertoDeJuncao: perto(o.inicio) || perto(o.fim) });
      j--;
    }
  }
  diferencas.reverse();
  desvios.sort((a, b) => a - b);
  return {
    esperadas: n,
    obtidas: m,
    iguais,
    diferencas,
    desvioMedianoS: desvios.length ? arred(desvios[Math.floor(desvios.length / 2)]!, 3) : null,
    desvioMaximoS: desvios.length ? arred(desvios[desvios.length - 1]!, 3) : null,
  };
}

export type ResultadoConferencia = {
  audio: string;
  duracaoAudioS: number;
  duracaoTimelineS: number;
  bordas: { total: number; ok: number; falhas: BordaConferida[] };
  /**
   * Nível (±30 ms) em cada junção do áudio editado. `ok`: abaixo do limiar de
   * silêncio; `falhas`: acima dele (pode ser estalo/ruído dentro do respiro);
   * `comFala`: acima de limiar + `RUIDO_ACIMA_LIMIAR_DB` (nível de fala: corte ruim).
   */
  juncoes: { total: number; ok: number; falhas: { t: number; nivelDb: number; limiarDb: number }[]; comFala: { t: number; nivelDb: number; limiarDb: number }[] };
  /** Re-transcrição clipe a clipe do áudio editado (tempos já no editado). `desvioMedianoS` é a mediana das medianas por clipe. */
  retranscricao: (Comparacao & { texto: string; arquivo: string; porClipe: Record<string, Comparacao> }) | null;
};

export type OpcoesConferir = {
  wavs: Map<string, string>;
  envs: Map<string, { env: Envoltoria; limiarDb: number; duracaoUtilS: number }>;
  saida: string;
  idioma: string;
  transcrever: boolean;
};

export async function conferirTimeline(tl: Timeline, o: OpcoesConferir): Promise<ResultadoConferencia> {
  mkdirSync(o.saida, { recursive: true });
  const audio = join(o.saida, 'audio-editado.wav');
  await montarAudioEditado(tl, o.wavs, audio);
  const { taxa, amostras } = lerWav(readFileSync(audio));
  const envEd = envoltoriaRms(amostras, taxa);
  const bordas = conferirBordas(tl, o.envs);
  const limiarMax = Math.max(...[...o.envs.values()].map((e) => e.limiarDb));
  const juncoes = tl.juncoes.map((j) => {
    const lim = Math.max(o.envs.get(j.de.clipe)?.limiarDb ?? limiarMax, o.envs.get(j.para.clipe)?.limiarDb ?? limiarMax);
    const nivelDb = arred(nivelEm(envEd, j.t, 0.03), 1);
    return { t: j.t, nivelDb, limiarDb: lim, ok: nivelDb < lim, fala: nivelDb >= lim + RUIDO_ACIMA_LIMIAR_DB };
  });
  let retranscricao: ResultadoConferencia['retranscricao'] = null;
  if (o.transcrever) {
    // Um clipe por vez (como no T07): num áudio longo o whisper às vezes pula uma janela de 30 s inteira.
    const total: Comparacao & { texto: string; arquivo: string; porClipe: Record<string, Comparacao> } = {
      esperadas: 0, obtidas: 0, iguais: 0, diferencas: [], desvioMedianoS: null, desvioMaximoS: null, texto: '', arquivo: o.saida, porClipe: {},
    };
    const desvios: number[] = [];
    const textos: string[] = [];
    for (const clipe of [...new Set(tl.trechos.map((t) => t.clipe))]) {
      const trechos = tl.trechos.filter((t) => t.clipe === clipe);
      const deslocamento = trechos[0]!.editadoInicio;
      const sub = { ...tl, trechos: trechos.map((t) => ({ ...t, editadoInicio: arred(t.editadoInicio - deslocamento), editadoFim: arred(t.editadoFim - deslocamento) })) };
      const wav = join(o.saida, `audio-editado-${clipe}.wav`);
      await montarAudioEditado(sub, o.wavs, wav);
      const r = await transcreverVideo(wav, { idioma: o.idioma, realinhar: true, pastaTrabalho: o.saida, nome: `retranscricao-${clipe}` });
      const esperadas = tl.transcricao.palavras.filter((p) => p.clipe === clipe);
      const obtidas = r.palavras.map((p) => ({ ...p, inicio: arred(p.inicio + deslocamento), fim: arred(p.fim + deslocamento) }));
      const cmp = compararPalavras(esperadas, obtidas, tl.juncoes.map((j) => j.t));
      total.porClipe[clipe] = { ...cmp, diferencas: [] };
      total.esperadas += cmp.esperadas;
      total.obtidas += cmp.obtidas;
      total.iguais += cmp.iguais;
      total.diferencas.push(...cmp.diferencas.map((d) => (d.tipo === 'sobrando' ? { ...d, original: paraOriginal(tl, d.t) } : d)));
      textos.push(r.palavras.map((p) => p.texto).join(' '));
      if (cmp.desvioMedianoS !== null) desvios.push(cmp.desvioMedianoS);
      total.desvioMaximoS = Math.max(total.desvioMaximoS ?? 0, cmp.desvioMaximoS ?? 0);
    }
    desvios.sort((a, b) => a - b);
    total.desvioMedianoS = desvios.length ? desvios[Math.floor(desvios.length / 2)]! : null;
    total.texto = textos.join(' ');
    retranscricao = total;
  }
  return {
    audio,
    duracaoAudioS: arred(amostras.length / taxa, 3),
    duracaoTimelineS: tl.duracaoS,
    bordas: { total: bordas.length, ok: bordas.filter((b) => b.ok).length, falhas: bordas.filter((b) => !b.ok) },
    juncoes: {
      total: juncoes.length,
      ok: juncoes.filter((j) => j.ok).length,
      falhas: juncoes.filter((j) => !j.ok).map(({ t, nivelDb, limiarDb }) => ({ t, nivelDb, limiarDb })),
      comFala: juncoes.filter((j) => j.fala).map(({ t, nivelDb, limiarDb }) => ({ t, nivelDb, limiarDb })),
    },
    retranscricao,
  };
}
