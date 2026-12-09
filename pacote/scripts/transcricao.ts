// Transcrição com timestamps por palavra (T07, D13).
//
// Fluxo por clipe normalizado:
//   1. ffmpeg do motor extrai o áudio em WAV PCM 16 kHz mono
//      (`projetos/<p>/trabalho/transcricao/clipe-NN.wav`);
//   2. whisper-cli do motor (large-v3-turbo q5) transcreve com `-ojf`
//      (JSON completo, com cada token, seu tempo e sua probabilidade);
//   3. os tokens BPE são agrupados em palavras (`agruparPalavras`);
//   4. a envoltória RMS (janelas de 10 ms) do mesmo WAV dá os silêncios
//      (`detectarSilencios`), gravados junto (servem aos cortes do T08);
//   5. realinhamento conservador (padrão; `--sem-realinhar` desliga): bordas
//      que conflitam com uma pausa medida, ou coladas nela, vão para a borda da
//      pausa (`realinharPalavras`). A medição que decidiu isso está em
//      `pacote/scripts/LEIAME.md` (seção T07).
//
// Tudo o que é puro (parse, agrupamento, envoltória, silêncios,
// realinhamento) não depende do motor e é testado sem whisper.

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario, resolverBinario, resolverRecurso, VERSOES_ESPERADAS } from './motor.ts';

// ------------------------------------------------------------------ tipos

/** Taxa do WAV de trabalho (a que o whisper exige). */
export const TAXA_AUDIO = 16_000;

/** Duração de cada janela da envoltória RMS. */
export const JANELA_ENVOLTORIA_S = 0.01;

/** Abaixo deste valor (0–1) a palavra é marcada com `baixaConfianca: true`. */
export const LIMIAR_BAIXA_CONFIANCA = 0.5;

/**
 * Opções do whisper-cli (além de modelo, arquivo e idioma). Só `-ojf`: os
 * tempos por token do whisper.cpp já vêm no JSON completo. A medição do T07
 * (LEIAME) descartou `-dtw large.v3.turbo`, `-ml 1 -sow`, `-wt`, `-mc 0` e busca
 * gulosa: nenhum melhorou as bordas de forma consistente.
 */
export const OPCOES_WHISPER = ['-ojf'] as const;

/** Token do whisper (só os de texto; os especiais `[_BEG_]`, `[_TT_..]` são descartados). */
export type TokenWhisper = {
  /** Texto do token. Pode ser um pedaço de caractere UTF-8 (veja `bytes`). */
  texto: string;
  /** Bytes originais do token (um caractere acentuado pode vir partido em dois tokens). */
  bytes: Buffer;
  inicio: number;
  fim: number;
  /** Probabilidade do token (0–1). */
  p: number;
};

export type SegmentoWhisper = {
  inicio: number;
  fim: number;
  texto: string;
  tokens: TokenWhisper[];
};

export type SaidaWhisper = {
  /** Idioma do resultado (`pt`, `en`...), detectado ou forçado. */
  idioma: string;
  segmentos: SegmentoWhisper[];
};

export type Palavra = {
  /** Texto como o whisper ouviu, com a pontuação colada (ex.: `"horrível,"`). Só muda por `transcricao corrigir` (T19). */
  texto: string;
  /** Só depois de `transcricao corrigir`: o texto original do whisper. */
  textoWhisper?: string;
  /** Segundos, relativos ao início do clipe normalizado. */
  inicio: number;
  fim: number;
  /** Média geométrica das probabilidades dos tokens com letras ou números (0–1). */
  confianca: number;
  /** `confianca < LIMIAR_BAIXA_CONFIANCA`. Só presente quando `true`. */
  baixaConfianca?: true;
  /** Índice do segmento do whisper (em `segmentos`). */
  segmento: number;
  /** Só com realinhamento: as bordas originais do whisper, quando mudaram. */
  original?: { inicio: number; fim: number };
  /** Tempo trocado pelo da re-transcrição do áudio cortado (`transcricao realinhar`). */
  realinhadoPorRetranscricao?: true;
};

export type Segmento = {
  /** Segundos, relativos ao início do clipe normalizado. */
  inicio: number;
  fim: number;
  texto: string;
  /** Índices em `palavras`: [primeira, ultima] (inclusive). `null` se o segmento não tem palavras. */
  palavras: [number, number] | null;
};

export type Silencio = { inicio: number; fim: number };

export type Envoltoria = {
  /** Nível em dBFS de cada janela de `JANELA_ENVOLTORIA_S`. */
  db: Float64Array;
  janelaS: number;
  duracaoS: number;
};

// ------------------------------------------------------------------ parse do whisper

const ESPECIAL = /^\[_[A-Z]+_?\d*\]$|^<\|.*\|>$/;

function ms(x: unknown): number {
  return typeof x === 'number' && Number.isFinite(x) ? x / 1000 : 0;
}

/**
 * Lê o JSON de `whisper-cli -ojf`. Aceita o texto do arquivo ou os bytes:
 * prefira os bytes, porque o whisper grava cada token cru e um caractere
 * UTF-8 pode vir partido entre dois tokens (o JSON fica inválido em UTF-8).
 * Lendo como latin1, cada byte vira um caractere e nada se perde.
 */
export function lerSaidaWhisper(conteudo: string | Buffer): SaidaWhisper {
  const texto = typeof conteudo === 'string' ? Buffer.from(conteudo, 'utf8').toString('latin1') : conteudo.toString('latin1');
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch (erro) {
    throw new ErroSeuEditor('transcricao-invalida', 'O whisper gerou um JSON inválido.', { cause: erro });
  }
  const j = bruto as {
    result?: { language?: unknown };
    params?: { language?: unknown };
    transcription?: unknown;
  };
  if (!Array.isArray(j.transcription)) {
    throw new ErroSeuEditor('transcricao-invalida', 'O JSON do whisper não tem "transcription".');
  }
  const idioma = String(j.result?.language ?? j.params?.language ?? '').trim();
  const segmentos: SegmentoWhisper[] = [];
  for (const s of j.transcription as Record<string, unknown>[]) {
    const off = (s.offsets ?? {}) as { from?: unknown; to?: unknown };
    const tokens: TokenWhisper[] = [];
    for (const t of (Array.isArray(s.tokens) ? s.tokens : []) as Record<string, unknown>[]) {
      const latin = typeof t.text === 'string' ? t.text : '';
      if (!latin || ESPECIAL.test(latin)) continue;
      const bytes = Buffer.from(latin, 'latin1');
      const o = (t.offsets ?? {}) as { from?: unknown; to?: unknown };
      tokens.push({
        texto: bytes.toString('utf8'),
        bytes,
        inicio: ms(o.from),
        fim: ms(o.to),
        p: typeof t.p === 'number' && Number.isFinite(t.p) ? t.p : 0,
      });
    }
    segmentos.push({
      inicio: ms(off.from),
      fim: ms(off.to),
      texto: Buffer.from(typeof s.text === 'string' ? s.text : '', 'latin1').toString('utf8').trim(),
      tokens,
    });
  }
  return { idioma, segmentos };
}

// ------------------------------------------------------------------ tokens → palavras

const TEM_LETRA = /[\p{L}\p{N}]/u;
const ABERTURA = /^[("'“‘«¿¡[{-]+$/u;

function arredondar(x: number): number {
  return Math.round(x * 1000) / 1000;
}

type PalavraEmMontagem = {
  bytes: Buffer[];
  inicio: number | null;
  fim: number | null;
  logp: number;
  n: number;
  segmento: number;
};

/**
 * Junta os tokens BPE em palavras:
 * - token que começa com espaço abre palavra nova;
 * - token só de pontuação (`,` `...` `?`) cola na palavra anterior, sem
 *   mexer no tempo dela (o tempo dos tokens de pontuação é pouco confiável);
 * - pontuação de abertura com espaço (`"`, `(`, `¿`) cola na palavra seguinte;
 * - os bytes dos tokens são unidos antes de decodificar (acento partido).
 * O tempo da palavra vai do início do primeiro ao fim do último token com
 * letra ou número; a confiança é a média geométrica das probabilidades deles.
 */
export function agruparPalavras(segmentos: SegmentoWhisper[]): Palavra[] {
  const montadas: PalavraEmMontagem[] = [];
  let prefixo: Buffer[] = [];
  segmentos.forEach((seg, iSeg) => {
    for (const tk of seg.tokens) {
      const latin = tk.bytes.toString('latin1');
      const comEspaco = latin.startsWith(' ');
      const nucleo = latin.trim();
      if (!nucleo) continue;
      const temLetra = TEM_LETRA.test(tk.bytes.toString('utf8')) || tk.bytes.some((b) => b >= 0x80);
      const atual = montadas[montadas.length - 1];
      if (!temLetra) {
        // Pontuação.
        if (comEspaco && ABERTURA.test(nucleo)) prefixo.push(Buffer.from(nucleo, 'latin1'));
        else if (atual) atual.bytes.push(Buffer.from(latin.trimStart(), 'latin1'));
        else prefixo.push(Buffer.from(nucleo, 'latin1'));
        continue;
      }
      if (comEspaco || !atual || prefixo.length) {
        montadas.push({
          bytes: [...prefixo, Buffer.from(latin.trimStart(), 'latin1')],
          inicio: tk.inicio,
          fim: tk.fim,
          logp: Math.log(Math.max(tk.p, 1e-6)),
          n: 1,
          segmento: iSeg,
        });
        prefixo = [];
      } else {
        atual.bytes.push(tk.bytes);
        if (atual.inicio === null) atual.inicio = tk.inicio;
        atual.fim = tk.fim;
        atual.logp += Math.log(Math.max(tk.p, 1e-6));
        atual.n++;
      }
    }
  });
  const palavras: Palavra[] = [];
  for (const m of montadas) {
    const texto = Buffer.concat(m.bytes).toString('utf8').trim();
    if (!texto) continue;
    const inicio = m.inicio ?? 0;
    const fim = Math.max(inicio, m.fim ?? inicio);
    const confianca = Math.round(Math.exp(m.logp / Math.max(1, m.n)) * 1000) / 1000;
    const p: Palavra = { texto, inicio: arredondar(inicio), fim: arredondar(fim), confianca, segmento: m.segmento };
    if (confianca < LIMIAR_BAIXA_CONFIANCA) p.baixaConfianca = true;
    palavras.push(p);
  }
  // Pontuação de abertura sobrando no fim (raro): cola na última palavra.
  if (prefixo.length && palavras.length) {
    const ultima = palavras[palavras.length - 1]!;
    ultima.texto += Buffer.concat(prefixo).toString('utf8');
  }
  return palavras;
}

/** Segmentos com os índices das palavras de cada um. */
export function montarSegmentos(segmentos: SegmentoWhisper[], palavras: Palavra[]): Segmento[] {
  return segmentos.map((s, i) => {
    let primeira = -1;
    let ultima = -1;
    palavras.forEach((p, k) => {
      if (p.segmento !== i) return;
      if (primeira < 0) primeira = k;
      ultima = k;
    });
    const comPalavras = primeira >= 0;
    return {
      inicio: arredondar(comPalavras ? palavras[primeira]!.inicio : s.inicio),
      fim: arredondar(comPalavras ? palavras[ultima]!.fim : s.fim),
      texto: s.texto,
      palavras: comPalavras ? [primeira, ultima] : null,
    };
  });
}

/** Segmentos já montados com os tempos refeitos a partir das palavras (os índices não mudam). */
export function montarSegmentosDePalavras(segmentos: Segmento[], palavras: Palavra[]): Segmento[] {
  return segmentos.map((s) =>
    s.palavras ? { ...s, inicio: palavras[s.palavras[0]]!.inicio, fim: palavras[s.palavras[1]]!.fim } : { ...s },
  );
}

// ------------------------------------------------------------------ áudio e silêncios

/** Lê um WAV PCM 16 bits (mono ou o primeiro canal) e devolve as amostras. */
export function lerWav(bytes: Buffer): { taxa: number; amostras: Int16Array } {
  if (bytes.length < 12 || bytes.toString('ascii', 0, 4) !== 'RIFF' || bytes.toString('ascii', 8, 12) !== 'WAVE') {
    throw new ErroSeuEditor('audio-invalido', 'O áudio extraído não é um WAV válido.');
  }
  let pos = 12;
  let taxa = 0;
  let canais = 1;
  let bits = 16;
  while (pos + 8 <= bytes.length) {
    const id = bytes.toString('ascii', pos, pos + 4);
    const tam = bytes.readUInt32LE(pos + 4);
    const corpo = pos + 8;
    if (id === 'fmt ') {
      canais = bytes.readUInt16LE(corpo + 2);
      taxa = bytes.readUInt32LE(corpo + 4);
      bits = bytes.readUInt16LE(corpo + 14);
    } else if (id === 'data') {
      if (bits !== 16 || !taxa) throw new ErroSeuEditor('audio-invalido', 'O WAV extraído não é PCM 16 bits.');
      const fim = Math.min(bytes.length, corpo + tam);
      const total = Math.floor((fim - corpo) / (2 * canais));
      const amostras = new Int16Array(total);
      for (let i = 0; i < total; i++) amostras[i] = bytes.readInt16LE(corpo + i * 2 * canais);
      return { taxa, amostras };
    }
    pos = corpo + tam + (tam % 2);
  }
  throw new ErroSeuEditor('audio-invalido', 'O WAV extraído não tem dados de áudio.');
}

/** Envoltória RMS em dBFS, em janelas de `janelaS` (padrão 10 ms). */
export function envoltoriaRms(amostras: Int16Array, taxa: number, janelaS = JANELA_ENVOLTORIA_S): Envoltoria {
  const n = Math.max(1, Math.round(taxa * janelaS));
  const janelas = Math.floor(amostras.length / n);
  const db = new Float64Array(janelas);
  for (let j = 0; j < janelas; j++) {
    let soma = 0;
    for (let i = j * n; i < (j + 1) * n; i++) {
      const v = amostras[i]! / 32768;
      soma += v * v;
    }
    db[j] = 10 * Math.log10(soma / n + 1e-12);
  }
  return { db, janelaS: n / taxa, duracaoS: amostras.length / taxa };
}

function percentil(valores: Float64Array, p: number): number {
  if (valores.length === 0) return -120;
  const ordenado = Float64Array.from(valores).sort();
  const i = Math.min(ordenado.length - 1, Math.max(0, Math.round((p / 100) * (ordenado.length - 1))));
  return ordenado[i]!;
}

export type OpcoesSilencio = {
  /** Silêncio = janela abaixo de `piso + limiarDb` (padrão 12 dB). */
  limiarDb?: number;
  /** Duração mínima de um silêncio (padrão 0,15 s). */
  duracaoMinS?: number;
};

export type AnaliseSilencio = {
  /** Ruído de fundo estimado (percentil 10 da envoltória), em dBFS. */
  pisoDb: number;
  /** Nível abaixo do qual a janela conta como silêncio. */
  limiarDb: number;
  silencios: Silencio[];
};

/**
 * Silêncios pela envoltória RMS, com limiar relativo ao ruído de fundo
 * (o percentil 10), e não um dB fixo como o `silencedetect`: o nível de
 * gravação muda muito entre celulares e apps de mensagem. Se o clipe quase
 * não tem pausa (percentil 10 alto), o limiar fica no máximo 35 dB abaixo do
 * pico (percentil 99).
 */
export function detectarSilencios(env: Envoltoria, opcoes: OpcoesSilencio = {}): AnaliseSilencio {
  const relativo = opcoes.limiarDb ?? 12;
  const minimo = opcoes.duracaoMinS ?? 0.15;
  const pisoDb = percentil(env.db, 10);
  const limiarDb = Math.min(pisoDb + relativo, percentil(env.db, 99) - 35);
  const silencios: Silencio[] = [];
  let inicio = -1;
  const fechar = (fimJanela: number) => {
    const a = inicio * env.janelaS;
    const b = Math.min(env.duracaoS, fimJanela * env.janelaS);
    if (b - a >= minimo - 1e-9) silencios.push({ inicio: arredondar(a), fim: arredondar(b) });
    inicio = -1;
  };
  for (let j = 0; j < env.db.length; j++) {
    if (env.db[j]! < limiarDb) {
      if (inicio < 0) inicio = j;
    } else if (inicio >= 0) fechar(j);
  }
  if (inicio >= 0) {
    // Silêncio que vai até o fim do áudio.
    const a = inicio * env.janelaS;
    if (env.duracaoS - a >= minimo - 1e-9) silencios.push({ inicio: arredondar(a), fim: arredondar(env.duracaoS) });
  }
  return { pisoDb: Math.round(pisoDb * 10) / 10, limiarDb: Math.round(limiarDb * 10) / 10, silencios };
}

// ------------------------------------------------------------------ realinhamento

export type OpcoesRealinhamento = {
  /**
   * Distância máxima (s) entre a borda do whisper e a borda da pausa para
   * puxar o início para o fim da pausa (ou o fim para o começo dela) quando a
   * palavra vizinha está do outro lado da pausa (padrão 0,2).
   */
  puxarS?: number;
  /**
   * Trecho (s) de uma palavra antes (ou depois) de uma pausa que ela atravessa
   * abaixo do qual esse trecho é considerado erro do whisper e descartado
   * (padrão 0,15). Acima disso, a pausa é tida como pausa dentro da palavra
   * ("é... é") e nada muda.
   */
  sobraMaxS?: number;
};

/** Menor duração que sobra de uma palavra aparada numa pausa. */
export const MIN_PALAVRA_S = 0.08;

/** Contagem das mudanças feitas por `realinharPalavras`. */
export type ResumoRealinhamento = {
  /** Bordas movidas. */
  bordas: number;
  /** Palavras que o whisper pôs (quase) inteiras dentro de uma pausa (não mexidas). */
  dentroDePausa: number;
};

/**
 * Realinhamento conservador das bordas às pausas medidas (D13): só mexe em
 * borda que conflita com uma pausa ou que está colada nela, e nunca leva uma
 * palavra para o outro lado de uma pausa.
 *
 * Para cada palavra e cada pausa (silêncio ≥ 0,15 s):
 * - início dentro da pausa → vai para o fim da pausa; fim dentro da pausa →
 *   vai para o começo dela;
 * - palavra que atravessa a pausa com uma sobra pequena (< `sobraMaxS`) de um
 *   lado → a sobra é descartada (o lado maior fica);
 * - início até `puxarS` depois do fim da pausa, com a palavra anterior
 *   terminando antes ou dentro dela → o início vai para o fim da pausa
 *   (início de palavra após silêncio); o mesmo, espelhado, para o fim antes
 *   de uma pausa.
 * Palavras que o whisper pôs inteiras (ou quase: o que sobraria fora da
 * pausa teria menos de 40% da palavra ou de `MIN_PALAVRA_S`) dentro de uma
 * pausa ficam como estão (não há como saber onde elas estão de fato) e são
 * contadas no resumo.
 *
 * Não muda texto nem ordem. As palavras com borda movida ganham `original`.
 */
export function realinharPalavras(
  palavras: Palavra[],
  silencios: Silencio[],
  opcoes: OpcoesRealinhamento = {},
): { palavras: Palavra[]; resumo: ResumoRealinhamento } {
  const puxar = opcoes.puxarS ?? 0.2;
  const sobraMax = opcoes.sobraMaxS ?? 0.15;
  const n = palavras.length;
  const ini = palavras.map((p) => p.inicio);
  const fim = palavras.map((p) => p.fim);
  let dentroDePausa = 0;
  const pausas = [...silencios].sort((a, b) => a.inicio - b.inicio);
  for (let k = 0; k < n; k++) {
    for (const s of pausas) {
      const a = ini[k]!;
      const b = fim[k]!;
      if (b <= s.inicio || a >= s.fim) continue; // não se tocam
      const dentroIni = a >= s.inicio;
      const dentroFim = b <= s.fim;
      if (dentroIni && dentroFim) {
        dentroDePausa++;
        continue;
      }
      // O que sobra fora da pausa precisa ser uma palavra plausível; se não,
      // o whisper errou o lugar da palavra e não há como corrigir só aparando.
      const sobraMinima = Math.max(MIN_PALAVRA_S, 0.4 * (b - a));
      if (dentroIni) {
        if (b - s.fim >= sobraMinima) ini[k] = s.fim;
        else dentroDePausa++;
      } else if (dentroFim) {
        if (s.inicio - a >= sobraMinima) fim[k] = s.inicio;
        else dentroDePausa++;
      } else {
        // Atravessa a pausa.
        const antes = s.inicio - a;
        const depois = b - s.fim;
        if (antes < depois && antes < sobraMax) ini[k] = s.fim;
        else if (depois <= antes && depois < sobraMax) fim[k] = s.inicio;
      }
    }
  }
  // Aparar não pode deixar a palavra curta demais (várias pausas na mesma
  // palavra): nesse caso, volta ao tempo do whisper.
  for (let k = 0; k < n; k++) {
    const original = palavras[k]!.fim - palavras[k]!.inicio;
    if (fim[k]! - ini[k]! < Math.min(original, MIN_PALAVRA_S) - 1e-9) {
      ini[k] = palavras[k]!.inicio;
      fim[k] = palavras[k]!.fim;
      dentroDePausa++;
    }
  }
  // Bordas coladas numa pausa (sem conflito): início logo depois dela, fim logo antes.
  for (let k = 0; k < n; k++) {
    for (const s of pausas) {
      const anteriorAntes = k === 0 || fim[k - 1]! <= s.fim + 1e-9;
      if (anteriorAntes && ini[k]! > s.fim && ini[k]! - s.fim <= puxar && fim[k]! > s.fim) ini[k] = s.fim;
      const seguinteDepois = k === n - 1 || ini[k + 1]! >= s.inicio - 1e-9;
      if (seguinteDepois && fim[k]! < s.inicio && s.inicio - fim[k]! <= puxar && ini[k]! < s.inicio) fim[k] = s.inicio;
    }
  }
  // Ordem: inícios não decrescentes e fim ≥ início.
  for (let k = 1; k < n; k++) if (ini[k]! < ini[k - 1]!) ini[k] = ini[k - 1]!;
  let bordas = 0;
  const novas = palavras.map((p, k) => {
    const inicio = arredondar(ini[k]!);
    const f = arredondar(Math.max(ini[k]!, fim[k]!));
    if (inicio === p.inicio && f === p.fim) return { ...p };
    bordas += (inicio !== p.inicio ? 1 : 0) + (f !== p.fim ? 1 : 0);
    return { ...p, inicio, fim: f, original: { inicio: p.inicio, fim: p.fim } };
  });
  return { palavras: novas, resumo: { bordas, dentroDePausa } };
}

// ------------------------------------------------------------------ execução (motor)

export type ResultadoClipe = {
  idioma: string;
  palavras: Palavra[];
  segmentos: Segmento[];
  analise: AnaliseSilencio;
  duracaoS: number;
  /** Tempo do whisper, em segundos. */
  tempoWhisperS: number;
  /** Tempo total (extração + whisper + análise), em segundos. */
  tempoS: number;
  argsWhisper: string[];
  /** Resumo do realinhamento (`null` sem `realinhar`). */
  realinhamento: ResumoRealinhamento | null;
};

export type OpcoesTranscreverClipe = {
  /** Código do idioma (`pt`, `en`...) ou `auto`. */
  idioma: string;
  realinhar: boolean;
  /** Pasta onde ficam o WAV e o JSON cru do whisper. */
  pastaTrabalho: string;
  /** Nome base dos arquivos de trabalho (ex.: `clipe-01`). */
  nome: string;
};

/** Extrai o áudio de um vídeo em WAV PCM 16 kHz mono (ffmpeg do motor). */
export async function extrairAudio(video: string, wav: string): Promise<void> {
  mkdirSync(dirname(wav), { recursive: true });
  const temporario = `${wav}.tmp.wav`;
  const r = await executarBinario('ffmpeg', [
    '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
    '-i', video,
    '-map', '0:a:0', '-vn',
    '-ac', '1', '-ar', String(TAXA_AUDIO), '-c:a', 'pcm_s16le',
    temporario,
  ]);
  if (r.codigo !== 0) {
    rmSync(temporario, { force: true });
    throw new ErroSeuEditor('falha-extrair-audio', `Não consegui extrair o áudio de ${video}.`, {
      dica: 'Normalize o clipe de novo com `seueditor normalizar --refazer`.',
      detalhes: { video, stderr: r.stderr.slice(-2000) },
    });
  }
  renameSync(temporario, wav);
}

/** Argumentos do whisper-cli (sem o binário). */
export function argumentosWhisper(modelo: string, wav: string, saidaSemExtensao: string, idioma: string): string[] {
  return ['-m', modelo, '-f', wav, '-l', idioma, ...OPCOES_WHISPER, '-of', saidaSemExtensao, '-np'];
}

/** Transcreve um vídeo normalizado. Grava o WAV e o JSON cru em `pastaTrabalho`. */
export async function transcreverVideo(video: string, opcoes: OpcoesTranscreverClipe): Promise<ResultadoClipe> {
  resolverBinario('whisper-cli');
  resolverBinario('ffmpeg');
  const modelo = resolverRecurso('modelo');
  const inicioTotal = performance.now();
  const wav = join(opcoes.pastaTrabalho, `${opcoes.nome}.wav`);
  await extrairAudio(video, wav);

  const saidaBase = join(opcoes.pastaTrabalho, `${opcoes.nome}.whisper`);
  const args = argumentosWhisper(modelo, wav, saidaBase, opcoes.idioma);
  const inicioWhisper = performance.now();
  let r = await executarBinario('whisper-cli', args);
  // Sem acesso à GPU (Metal), o whisper aborta ao alocar o buffer (GGML_ASSERT(buffer)): é o que
  // acontece dentro do sandbox do Codex. Tenta de novo só na CPU (mais lento, mesmo resultado).
  if (r.codigo !== 0) r = await executarBinario('whisper-cli', [...args, '-ng']);
  const tempoWhisperS = (performance.now() - inicioWhisper) / 1000;
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('falha-whisper', `O whisper falhou ao transcrever ${opcoes.nome}.`, {
      dica: 'Rode `seueditor motor verificar`. Se o motor estiver completo, tente de novo.',
      detalhes: { codigo: r.codigo, sinal: r.sinal, stderr: r.stderr.slice(-2000) },
    });
  }
  let saida: SaidaWhisper;
  try {
    saida = lerSaidaWhisper(readFileSync(`${saidaBase}.json`));
  } catch (erro) {
    if (erro instanceof ErroSeuEditor) throw erro;
    throw new ErroSeuEditor('transcricao-invalida', `O whisper não gravou a transcrição de ${opcoes.nome}.`, {
      detalhes: { arquivo: `${saidaBase}.json`, stderr: r.stderr.slice(-2000) },
      cause: erro,
    });
  }
  const { taxa, amostras } = lerWav(readFileSync(wav));
  const env = envoltoriaRms(amostras, taxa);
  const analise = detectarSilencios(env);
  let palavras = agruparPalavras(saida.segmentos);
  let realinhamento: ResumoRealinhamento | null = null;
  if (opcoes.realinhar) {
    const r = realinharPalavras(palavras, analise.silencios);
    palavras = r.palavras;
    realinhamento = r.resumo;
  }
  const segmentos = montarSegmentos(saida.segmentos, palavras);
  return {
    idioma: saida.idioma || opcoes.idioma,
    palavras,
    segmentos,
    analise,
    duracaoS: arredondar(env.duracaoS),
    tempoWhisperS: Math.round(tempoWhisperS * 10) / 10,
    tempoS: Math.round(((performance.now() - inicioTotal) / 1000) * 10) / 10,
    argsWhisper: [...OPCOES_WHISPER, '-l', opcoes.idioma],
    realinhamento,
  };
}

// ------------------------------------------------------------------ arquivo de saída

export const PASTA_TRANSCRICOES = 'transcricoes';
export const ARQUIVO_INDICE_TRANSCRICAO = 'transcricao.json';
export const VERSAO_TRANSCRICAO = 1;
export const MODELO_WHISPER = VERSOES_ESPERADAS.modelo;

/** `projetos/<p>/transcricoes/clipe-NN.json`. */
export type TranscricaoClipe = {
  versao: typeof VERSAO_TRANSCRICAO;
  clipe: string;
  idioma: string;
  /** Duração do áudio do clipe normalizado, em segundos. */
  duracaoS: number;
  modelo: string;
  realinhado: boolean;
  /** Quantas bordas o realinhamento moveu e quantas palavras o whisper pôs dentro de pausa (`null` sem realinhamento). */
  realinhamento: ResumoRealinhamento | null;
  limiarBaixaConfianca: number;
  palavras: Palavra[];
  segmentos: Segmento[];
  /** Pausas medidas na envoltória RMS (para os cortes do T08). */
  silencios: Silencio[];
  ruido: { pisoDb: number; limiarDb: number };
  geradoEm: string;
  /** Quando `transcricao realinhar` trocou tempos pela re-transcrição (muda `geradoEm`: refaça os cortes). */
  realinhadoPorRetranscricaoEm?: string;
};

/** Grava um JSON de forma atômica. */
export function gravarJson(arquivo: string, dados: unknown): void {
  mkdirSync(dirname(arquivo), { recursive: true });
  const temporario = `${arquivo}.tmp`;
  writeFileSync(temporario, JSON.stringify(dados, null, 2) + '\n');
  renameSync(temporario, arquivo);
}

/** Texto corrido de uma transcrição (as palavras unidas por espaço). */
export function textoCorrido(palavras: Palavra[]): string {
  return palavras.map((p) => p.texto).join(' ');
}
