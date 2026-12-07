// Catalogação do acervo de som (T12, D2, D23).
//
// Lê a curadoria (ferramentas/som/curadoria.json: id, título, artista, arquivo
// de origem, URL, licença, clima, energia, família, notas), normaliza cada
// arquivo baixado e grava no pacote:
//   - pacote/som/faixas/<id>.mp3: MP3 192 kb/s CBR, 48 kHz, estéreo, em −14 LUFS
//     integrado e true peak ≤ −1 dBTP (limitador com sobreamostragem 4× só
//     quando o ganho empurraria o pico acima disso);
//   - pacote/som/sfx/<id>.wav: WAV PCM 16 bit, 48 kHz (mono se a fonte for
//     mono), silêncio do começo cortado com 5 ms de folga antes do ataque,
//     cauda abaixo de −60 dB do pico aparada, pico verdadeiro em −3 dBTP
//     (ganho único: a dinâmica fica intacta);
//   - pacote/som/catalogo.json: faixas medidas pelo T11 (`analisarArquivo` +
//     `paraFaixa`) e SFX com `pico_s` (transiente) e loudness medidos aqui,
//     validado por `validarCatalogoSom`;
//   - pacote/som/LICENCAS.md: licença, fonte, URL, atribuição, data e SHA-256
//     do original de cada arquivo.
// E o relatório da catalogação (medições, suspeita de voz, tamanhos) em
// testes/saidas/t12/catalogacao.json. Suspeita de voz nas faixas: uma
// heurística espectral (centro do estéreo na banda da voz) e o whisper do
// runtime (texto variado = voz; música sem voz só gera frase repetida).
// A ferramenta não remove nada: marca nas notas para o dono ouvir.
//
// Os arquivos baixados são dados não confiáveis: só são lidos pelo ffmpeg do
// runtime (decodificação para PCM) e copiados depois de reencodados. Nada que
// veio no download é executado.
//
// Uso (na raiz):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/catalogar-som.ts \
//     [--curadoria ferramentas/som/curadoria.json] [--pacote pacote/som] [--relatorio testes/saidas/t12/catalogacao.json] [--sem-whisper]
//     [--so-sfx testes/saidas/t12/catalogacao.json]   (V12: refaz só os SFX; as faixas ficam)

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { deflateRawSync } from 'node:zlib';
import { validarCatalogoSom, type CatalogoSom, type Clima, type FamiliaSfx, type Faixa, type Licenca, type Sfx } from '../pacote/scripts/catalogo.ts';
import { executarBinario, resolverRecurso } from '../pacote/scripts/motor.ts';
import { analisarArquivo, ANALISADOR, interpretarEbur128, paraFaixa, VERSAO_ANALISADOR, type AnaliseMusica } from '../pacote/scripts/musica.ts';

export const RAIZ = fileURLToPath(new URL('../', import.meta.url));
export const VERSAO_CATALOGADOR = '0.1.0';
export const CATALOGADOR = 'ferramentas/catalogar-som.ts';

// ---------------------------------------------------------------- curadoria

export type OrigemPacote = { pacote: string; arquivo: string };
export type ItemCuradoria = {
  id: string;
  titulo: string;
  artista: string;
  /** Caminho relativo à pasta `baixados`, ou um arquivo dentro de um pacote extraído. */
  origem: string | OrigemPacote;
  metodo: string;
  fonte: string;
  licenca: string;
  notas?: string;
};
export type FaixaCuradoria = ItemCuradoria & { clima: Clima[]; energia: 1 | 2 | 3 | 4 | 5 };
export type SfxCuradoria = ItemCuradoria & {
  familia: FamiliaSfx;
  pico?: ModoPico;
  /** V12: trecho [início, fim] (s) do original que vira o SFX (arquivo com vários sons, ou cauda longa). */
  trecho?: [number, number];
  /** V12: fades [entrada, saída] (s, cosseno) aplicados ao trecho, antes do recorte automático. */
  fade?: [number, number];
  /** V12: data do download deste item (padrão: `baixado_em` da curadoria). */
  baixado_em?: string;
};
export type Curadoria = {
  versao: 1;
  baixados: string;
  baixado_em: string;
  referencias: { faixa_lufs: number; faixa_pico_dbtp: number; faixa_mp3_kbps: number; sfx_pico_dbtp: number; taxa_hz: number };
  licencas: Record<string, Licenca>;
  metodos: Record<string, string>;
  pacotes: Record<string, { titulo: string; zip: string; extraido: string; url: string }>;
  faixas: FaixaCuradoria[];
  sfx: SfxCuradoria[];
  fora?: { item: string; motivo: string }[];
};

// ---------------------------------------------------------------- funções puras (testadas)

export type ModoPico = 'ataque' | 'maximo';

/** Famílias cujo ponto de sincronia é o máximo do envelope (sopros e subidas); as demais usam o ataque. */
export const FAMILIAS_PICO_MAXIMO: readonly FamiliaSfx[] = ['whoosh-curto', 'whoosh-longo', 'swoosh-texto', 'riser'];

export function modoPico(familia: FamiliaSfx, forcado?: ModoPico): ModoPico {
  return forcado ?? (FAMILIAS_PICO_MAXIMO.includes(familia) ? 'maximo' : 'ataque');
}

/** Soma dos canais (PCM intercalado) em mono. */
export function paraMono(pcm: Float32Array, canais: number): Float32Array {
  if (canais === 1) return pcm;
  const n = Math.floor(pcm.length / canais);
  const m = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    let x = 0;
    for (let c = 0; c < canais; c++) x += pcm[i * canais + c]!;
    m[i] = x / canais;
  }
  return m;
}

/**
 * Instante (s) do transiente de um SFX, já recortado.
 * - `ataque`: primeira diferença (realça o ataque) em blocos de 1 ms; a força
 *   de cada bloco é a energia dele menos a média dos 10 anteriores. Vence o
 *   bloco mais forte entre os que chegam a até 20 dB do bloco mais alto (um
 *   ruído baixo no começo não ganha). O instante é o início do bloco.
 * - `maximo`: o máximo do envelope RMS de 20 ms (passo de 1 ms), para sopros
 *   e subidas, cujo "ponto" é onde o som está mais forte.
 */
export function detectarPico(mono: Float32Array, taxa: number, modo: ModoPico): number {
  const bloco = Math.max(1, Math.round(taxa * 0.001));
  const nb = Math.floor(mono.length / bloco);
  if (nb < 2) return 0;
  if (modo === 'maximo') {
    const janela = 20;
    const e = new Float64Array(nb);
    for (let b = 0; b < nb; b++) {
      let s = 0;
      for (let j = 0; j < bloco; j++) s += mono[b * bloco + j]! ** 2;
      e[b] = s;
    }
    let melhor = 0;
    let melhorV = -1;
    let acc = 0;
    for (let b = 0; b < nb; b++) {
      acc += e[b]!;
      if (b >= janela) acc -= e[b - janela]!;
      // Centro da janela de 20 ms.
      if (acc > melhorV) {
        melhorV = acc;
        melhor = Math.max(0, b - janela / 2);
      }
    }
    return arred((melhor * bloco) / taxa, 4);
  }
  const energia = new Float64Array(nb);
  let anterior = 0;
  for (let b = 0; b < nb; b++) {
    let s = 0;
    for (let j = 0; j < bloco; j++) {
      const x = mono[b * bloco + j]!;
      s += (x - anterior) ** 2;
      anterior = x;
    }
    energia[b] = 10 * Math.log10(s / bloco + 1e-14);
  }
  let max = -Infinity;
  for (const v of energia) max = Math.max(max, v);
  const HIST = 10;
  let melhor = 0;
  let melhorF = -Infinity;
  for (let b = 0; b < nb; b++) {
    if (energia[b]! < max - 20) continue;
    let m = 0;
    for (let k = b - HIST; k < b; k++) m += k >= 0 ? energia[k]! : -140;
    const forca = energia[b]! - m / HIST;
    if (forca > melhorF) {
      melhorF = forca;
      melhor = b;
    }
  }
  return arred((melhor * bloco) / taxa, 4);
}

export type Recorte = { inicio: number; fim: number; inicioS: number; cortadoNoInicioS: number; cortadoNoFimS: number };

/**
 * Onde recortar um SFX (amostras, por canal): começa `folgaS` antes da
 * primeira amostra que chega a `limiarInicioDb` do pico (o ataque fica
 * inteiro) e termina `caudaS` depois da última que chega a `limiarFimDb`.
 */
export function recorteSfx(mono: Float32Array, taxa: number, opcoes: { limiarInicioDb?: number; limiarFimDb?: number; folgaS?: number; caudaS?: number } = {}): Recorte {
  const { limiarInicioDb = -40, limiarFimDb = -60, folgaS = 0.005, caudaS = 0.02 } = opcoes;
  let pico = 0;
  for (const x of mono) pico = Math.max(pico, Math.abs(x));
  const n = mono.length;
  if (pico === 0) return { inicio: 0, fim: n, inicioS: 0, cortadoNoInicioS: 0, cortadoNoFimS: 0 };
  const li = pico * 10 ** (limiarInicioDb / 20);
  const lf = pico * 10 ** (limiarFimDb / 20);
  let primeiro = 0;
  while (primeiro < n && Math.abs(mono[primeiro]!) < li) primeiro++;
  let ultimo = n - 1;
  while (ultimo > 0 && Math.abs(mono[ultimo]!) < lf) ultimo--;
  const inicio = Math.max(0, primeiro - Math.round(folgaS * taxa));
  const fim = Math.min(n, ultimo + 1 + Math.round(caudaS * taxa));
  return { inicio, fim, inicioS: arred(inicio / taxa, 4), cortadoNoInicioS: arred(inicio / taxa, 4), cortadoNoFimS: arred((n - fim) / taxa, 4) };
}

/** Recorta o PCM intercalado, com rampa (cosseno) de `rampaS` no começo e no fim, que só pega a folga e a cauda. */
export function aplicarRecorte(pcm: Float32Array, canais: number, r: Recorte, taxa: number, rampaS = 0.004): Float32Array {
  const out = pcm.slice(r.inicio * canais, r.fim * canais);
  const n = out.length / canais;
  const ri = Math.min(Math.round(rampaS * taxa), r.inicio > 0 ? Math.round(0.005 * taxa) : 0, n);
  const rf = Math.min(Math.round(rampaS * taxa), n);
  for (let i = 0; i < ri; i++) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / ri);
    for (let c = 0; c < canais; c++) out[i * canais + c]! *= g;
  }
  for (let i = 0; i < rf; i++) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / rf);
    for (let c = 0; c < canais; c++) out[(n - 1 - i) * canais + c]! *= g;
  }
  return out;
}

/**
 * V12: o trecho [inicioS, fimS] de um PCM intercalado, com fades de cosseno (s) na entrada e
 * na saída. Sem trecho, devolve o PCM inteiro (só com os fades, se houver).
 */
export function aplicarTrecho(pcm: Float32Array, canais: number, taxa: number, trecho?: readonly [number, number], fade: readonly [number, number] = [0, 0]): Float32Array {
  const n = pcm.length / canais;
  const i0 = trecho ? Math.max(0, Math.min(n, Math.round(trecho[0] * taxa))) : 0;
  const i1 = trecho ? Math.max(i0, Math.min(n, Math.round(trecho[1] * taxa))) : n;
  const out = pcm.slice(i0 * canais, i1 * canais);
  const m = i1 - i0;
  const fi = Math.min(m, Math.round(fade[0] * taxa));
  const fo = Math.min(m, Math.round(fade[1] * taxa));
  for (let i = 0; i < fi; i++) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / fi);
    for (let c = 0; c < canais; c++) out[i * canais + c]! *= g;
  }
  for (let i = 0; i < fo; i++) {
    const g = 0.5 - 0.5 * Math.cos((Math.PI * i) / fo);
    for (let c = 0; c < canais; c++) out[(m - 1 - i) * canais + c]! *= g;
  }
  return out;
}

/** WAV PCM 16 bit (com arredondamento e saturação). */
export function wavS16(pcm: Float32Array, canais: number, taxa: number): Buffer {
  const dados = Buffer.alloc(pcm.length * 2);
  for (let i = 0; i < pcm.length; i++) dados.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(pcm[i]! * 32767))), i * 2);
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0, 'ascii');
  cab.writeUInt32LE(36 + dados.length, 4);
  cab.write('WAVE', 8, 'ascii');
  cab.write('fmt ', 12, 'ascii');
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20);
  cab.writeUInt16LE(canais, 22);
  cab.writeUInt32LE(taxa, 24);
  cab.writeUInt32LE(taxa * canais * 2, 28);
  cab.writeUInt16LE(canais * 2, 32);
  cab.writeUInt16LE(16, 34);
  cab.write('data', 36, 'ascii');
  cab.writeUInt32LE(dados.length, 40);
  return Buffer.concat([cab, dados]);
}

function fft(re: Float64Array, im: Float64Array): void {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const ang = (-2 * Math.PI) / len;
    const wr = Math.cos(ang);
    const wi = Math.sin(ang);
    for (let i = 0; i < n; i += len) {
      let cr = 1;
      let ci = 0;
      for (let k = 0; k < len / 2; k++) {
        const a = i + k;
        const b = a + len / 2;
        const tr = re[b]! * cr - im[b]! * ci;
        const ti = re[b]! * ci + im[b]! * cr;
        re[b] = re[a]! - tr;
        im[b] = im[a]! - ti;
        re[a] = re[a]! + tr;
        im[a] = im[a]! + ti;
        const ncr = cr * wr - ci * wi;
        ci = cr * wi + ci * wr;
        cr = ncr;
      }
    }
  }
}

export type IndicioVoz = {
  /** Mediana, nos quadros com som, do excesso de centro (meio/lado) na faixa da voz sobre o das bandas vizinhas (dB). */
  centroVozDb: number;
  /** Fração dos quadros com som em que a faixa da voz (300–3400 Hz) está ≥ 6 dB mais centrada que as vizinhas. */
  fracaoCentrada: number;
  /** Fração da energia do meio que está entre 300 e 3400 Hz. */
  fracaoBandaVoz: number;
  /** Modulação silábica: energia de 3–8 Hz no envelope da banda da voz, relativa a 0,5–16 Hz. */
  modulacaoSilabica: number;
  /** Lado/meio global (dB): perto de −∞ quando a faixa é (quase) mono, e aí o critério de centro não vale. */
  ladoSobreMeioDb: number;
  suspeita: boolean;
  motivo: string;
};

/**
 * Heurística simples de voz numa faixa (canto ou fala), para a curadoria
 * OUVIR, não para decidir. A voz principal costuma estar seca e no centro do
 * estéreo, com energia entre 300 e 3400 Hz que sobe e desce no ritmo das
 * sílabas (3–8 Hz). Por quadro (FFT 2048 a 16 kHz, salto de 512), mede a
 * razão meio/lado na banda da voz e nas vizinhas (100–300 Hz e 4–7 kHz); a
 * voz deixa a banda dela bem mais centrada que o resto do arranjo. Também
 * mede a modulação silábica do envelope da banda.
 * Suspeita: banda da voz ≥ 6 dB mais centrada que as vizinhas em ≥ 25% dos
 * quadros, ou (em faixa quase mono, onde o centro não diz nada) modulação
 * silábica ≥ 0,45. Instrumentos solo centrados (sintetizador, piano) também
 * disparam: por isso é "suspeita".
 * Calibração (T12, fala real injetada no centro a 0, −6 e −12 dB): só pega
 * a voz em arranjos com pouco conteúdo no centro (1 de 8 faixas). Fica como
 * medida registrada; a segunda opinião que decide é `transcreverMusica`.
 */
export function indicioVoz(estereo: Float32Array, taxa: number): IndicioVoz {
  const N = 2048;
  const salto = 512;
  const n = Math.floor(estereo.length / 2);
  const binHz = taxa / N;
  const faixa = (a: number, b: number) => [Math.ceil(a / binHz), Math.floor(b / binHz)] as const;
  const [v0, v1] = faixa(300, 3400);
  const [b0, b1] = faixa(100, 300);
  const [a0, a1] = faixa(4000, 7000);
  const janela = new Float64Array(N);
  for (let i = 0; i < N; i++) janela[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1));
  const quadros: { ex: number; energia: number }[] = [];
  const envoltoria: number[] = [];
  let somaVoz = 0;
  let somaMeio = 0;
  let somaLado = 0;
  const reM = new Float64Array(N);
  const imM = new Float64Array(N);
  const reS = new Float64Array(N);
  const imS = new Float64Array(N);
  for (let p = 0; p + N <= n; p += salto) {
    for (let i = 0; i < N; i++) {
      const l = estereo[(p + i) * 2]!;
      const r = estereo[(p + i) * 2 + 1]!;
      reM[i] = ((l + r) / 2) * janela[i]!;
      reS[i] = ((l - r) / 2) * janela[i]!;
      imM[i] = 0;
      imS[i] = 0;
    }
    fft(reM, imM);
    fft(reS, imS);
    const soma = (re: Float64Array, im: Float64Array, a: number, b: number) => {
      let s = 0;
      for (let k = a; k <= b; k++) s += re[k]! ** 2 + im[k]! ** 2;
      return s;
    };
    const mv = soma(reM, imM, v0, v1);
    const sv = soma(reS, imS, v0, v1);
    const mo = soma(reM, imM, b0, b1) + soma(reM, imM, a0, a1);
    const so = soma(reS, imS, b0, b1) + soma(reS, imS, a0, a1);
    const mt = soma(reM, imM, 1, N / 2 - 1);
    const st = soma(reS, imS, 1, N / 2 - 1);
    somaVoz += mv;
    somaMeio += mt;
    somaLado += st;
    const eps = 1e-12;
    const ex = 10 * Math.log10((mv + eps) / (sv + eps)) - 10 * Math.log10((mo + eps) / (so + eps));
    quadros.push({ ex, energia: mt });
    envoltoria.push(10 * Math.log10(mv + eps));
  }
  const energias = quadros.map((q) => q.energia).sort((a, b) => a - b);
  const limiar = (energias[Math.floor(energias.length * 0.5)] ?? 0) * 0.05;
  const ativos = quadros.filter((q) => q.energia > limiar);
  const exs = ativos.map((q) => q.ex).sort((a, b) => a - b);
  const centroVozDb = exs.length ? exs[Math.floor(exs.length / 2)]! : 0;
  const fracaoCentrada = exs.length ? exs.filter((x) => x >= 6).length / exs.length : 0;
  const ladoSobreMeioDb = 10 * Math.log10((somaLado + 1e-12) / (somaMeio + 1e-12));
  // Modulação silábica: espectro do envelope (dB, sem média) em blocos de 8 s.
  const fps = taxa / salto;
  const M = 256; // ~8 s a 31,25 quadros/s
  let silabica = 0;
  let total = 0;
  for (let p = 0; p + M <= envoltoria.length; p += M / 2) {
    const re = new Float64Array(M);
    const im = new Float64Array(M);
    let media = 0;
    for (let i = 0; i < M; i++) media += envoltoria[p + i]!;
    media /= M;
    for (let i = 0; i < M; i++) re[i] = (envoltoria[p + i]! - media) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (M - 1)));
    fft(re, im);
    for (let k = 1; k < M / 2; k++) {
      const hz = (k * fps) / M;
      const e = re[k]! ** 2 + im[k]! ** 2;
      if (hz >= 0.5 && hz <= 16) total += e;
      if (hz >= 3 && hz <= 8) silabica += e;
    }
  }
  const modulacaoSilabica = total ? silabica / total : 0;
  const quaseMono = ladoSobreMeioDb < -25;
  let suspeita = false;
  let motivo = 'banda da voz não se destaca no centro';
  if (!quaseMono && fracaoCentrada >= 0.25) {
    suspeita = true;
    motivo = `banda da voz ≥ 6 dB mais centrada que as vizinhas em ${Math.round(fracaoCentrada * 100)}% do tempo`;
  } else if (quaseMono && modulacaoSilabica >= 0.45) {
    suspeita = true;
    motivo = `faixa quase mono com modulação silábica alta (${modulacaoSilabica.toFixed(2)})`;
  } else if (quaseMono) {
    motivo = 'faixa quase mono: só a modulação silábica conta, e ela é baixa';
  }
  return {
    centroVozDb: arred(centroVozDb, 1),
    fracaoCentrada: arred(fracaoCentrada, 3),
    fracaoBandaVoz: arred(somaVoz / (somaMeio || 1), 3),
    modulacaoSilabica: arred(modulacaoSilabica, 3),
    ladoSobreMeioDb: arred(ladoSobreMeioDb, 1),
    suspeita,
    motivo,
  };
}

export type TranscricaoMusica = {
  segmentos: number;
  /** Palavras distintas (minúsculas, sem descrições entre *, [ ou parênteses). */
  palavrasDistintas: number;
  /** Fração dos segmentos iguais ao texto mais repetido. */
  repeticao: number;
  idioma: string | null;
  amostra: string;
  suspeita: boolean;
};

/**
 * Segunda opinião sobre voz: o whisper do runtime transcreve a faixa. Em
 * música sem voz ele "alucina" uma frase curta repetida ("Thank you." ×9) ou
 * uma descrição ("*music*"); com voz (calibrado com fala injetada a −6 e
 * −12 dB sob a música), sai texto variado. Suspeita: ≥ 12 palavras
 * distintas e o texto mais repetido em menos da metade dos segmentos.
 */
export function avaliarTranscricao(textos: readonly string[], idioma: string | null = null): TranscricaoMusica {
  const limpos = textos.map((t) => t.replace(/\*[^*]*\*|\[[^\]]*\]|\([^)]*\)|♪/g, ' ').trim().toLowerCase()).filter((t) => /\p{L}/u.test(t));
  const palavras = new Set(limpos.flatMap((t) => t.split(/[^\p{L}']+/u).filter((p) => p.length > 1)));
  const contagem = new Map<string, number>();
  for (const t of limpos) contagem.set(t, (contagem.get(t) ?? 0) + 1);
  const maior = Math.max(0, ...contagem.values());
  const repeticao = limpos.length ? maior / limpos.length : 0;
  return {
    segmentos: textos.length,
    palavrasDistintas: palavras.size,
    repeticao: arred(repeticao, 2),
    idioma,
    amostra: textos.join(' | ').slice(0, 160),
    suspeita: palavras.size >= 12 && repeticao < 0.5,
  };
}

export function arred(v: number, casas: number): number {
  const f = 10 ** casas;
  return Math.round(v * f) / f;
}

export function sha256(caminho: string): string {
  return createHash('sha256').update(readFileSync(caminho)).digest('hex');
}

// ---------------------------------------------------------------- processos

async function ffmpeg(args: string[], timeoutMs = 300_000): Promise<string> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args], { timeoutMs });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou (${args.join(' ').slice(0, 200)}): ${r.stderr.slice(-800)}`);
  return r.stderr;
}

async function sondar(caminho: string): Promise<{ codec: string; taxa: number; canais: number; kbps: number | null; duracaoS: number }> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-select_streams', 'a:0', '-show_entries', 'stream=codec_name,sample_rate,channels,bit_rate:format=duration,bit_rate', '-of', 'json', caminho], { timeoutMs: 30_000 });
  if (r.codigo !== 0) throw new Error(`ffprobe falhou em ${caminho}: ${r.stderr.slice(-400)}`);
  const j = JSON.parse(r.stdout) as { streams: { codec_name: string; sample_rate: string; channels: number; bit_rate?: string }[]; format: { duration: string; bit_rate?: string } };
  const s = j.streams[0]!;
  const br = Number(s.bit_rate ?? j.format.bit_rate);
  return { codec: s.codec_name, taxa: Number(s.sample_rate), canais: s.channels, kbps: Number.isFinite(br) ? Math.round(br / 1000) : null, duracaoS: arred(Number(j.format.duration), 3) };
}

async function decodificar(caminho: string, destino: string, taxa: number, canais: number): Promise<Float32Array> {
  await ffmpeg(['-i', caminho, '-map', '0:a:0', '-ac', String(canais), '-ar', String(taxa), '-f', 'f32le', destino]);
  const b = readFileSync(destino);
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}

/** Transcreve um áudio com o whisper do runtime (idioma automático) e avalia o texto. */
export async function transcreverMusica(caminho: string, temp: string): Promise<TranscricaoMusica> {
  const wav = join(temp, `whisper-${basename(caminho)}.wav`);
  await ffmpeg(['-i', caminho, '-map', '0:a:0', '-ac', '1', '-ar', '16000', '-c:a', 'pcm_s16le', wav]);
  const saida = join(temp, `whisper-${basename(caminho)}`);
  const r = await executarBinario('whisper-cli', ['-m', resolverRecurso('modelo'), '-f', wav, '-l', 'auto', '-ojf', '-of', saida, '-np'], { timeoutMs: 600_000 });
  if (r.codigo !== 0) throw new Error(`whisper falhou em ${caminho}: ${r.stderr.slice(-400)}`);
  const j = JSON.parse(readFileSync(`${saida}.json`, 'utf8')) as { result?: { language?: string }; transcription?: { text: string }[] };
  return avaliarTranscricao((j.transcription ?? []).map((s) => s.text.trim()), j.result?.language ?? null);
}

/** ebur128 de um arquivo (com `apad` de 0,5 s para que sons curtos tenham janelas momentâneas inteiras). */
async function medirEbur(caminho: string): Promise<ReturnType<typeof interpretarEbur128>> {
  return interpretarEbur128(await ffmpeg(['-i', caminho, '-map', '0:a:0', '-af', 'apad=pad_dur=0.5,ebur128=peak=true', '-f', 'null', '-']));
}

// ---------------------------------------------------------------- catalogação

type RelatorioOrigem = { arquivo: string; sha256: string; bytes: number; zip?: { arquivo: string; sha256: string; bytes: number }; formato: Awaited<ReturnType<typeof sondar>> };

type RelatorioFaixa = {
  id: string;
  origem: RelatorioOrigem;
  antes: { integradoLufs: number; picoDbtp: number; lraLu: number };
  ganhoDb: number;
  limitador: boolean;
  tentativas: number;
  depois: { integradoLufs: number; picoDbtp: number; lraLu: number; bytes: number; formato: Awaited<ReturnType<typeof sondar>> };
  bpm: AnaliseMusica['bpm'];
  energiaT11: number;
  energiaCuradoria: number;
  viradas: number;
  drops: number;
  dropPrincipal: AnaliseMusica['dropPrincipal'];
  voz: IndicioVoz;
  transcricao: TranscricaoMusica | null;
  suspeitaDeVoz: boolean;
};

type RelatorioSfx = {
  id: string;
  familia: FamiliaSfx;
  origem: RelatorioOrigem;
  recorte: Recorte;
  modoPico: ModoPico;
  picoS: number;
  ganhoDb: number;
  antesPicoDbtp: number;
  depois: { duracaoS: number; picoDbtp: number; loudnessLufs: number; medida: 'integrado' | 'maior-momentaneo'; canais: number; bytes: number };
};

function caminhoOrigem(c: Curadoria, base: string, o: string | OrigemPacote): { arquivo: string; zip?: string } {
  if (typeof o === 'string') return { arquivo: join(base, o) };
  const p = c.pacotes[o.pacote];
  if (!p) throw new Error(`Pacote desconhecido na curadoria: ${o.pacote}`);
  return { arquivo: join(base, p.extraido, o.arquivo), zip: join(base, p.zip) };
}

function infoOrigem(arquivo: string, zip: string | undefined, formato: Awaited<ReturnType<typeof sondar>>): RelatorioOrigem {
  const r: RelatorioOrigem = { arquivo: relative(RAIZ, arquivo), sha256: sha256(arquivo), bytes: statSync(arquivo).size, formato };
  if (zip) r.zip = { arquivo: relative(RAIZ, zip), sha256: sha256(zip), bytes: statSync(zip).size };
  return r;
}

async function catalogarFaixa(c: Curadoria, base: string, f: FaixaCuradoria, pastaSom: string, temp: string, agora: string, whisper: boolean): Promise<{ faixa: Faixa; rel: RelatorioFaixa }> {
  const { arquivo } = caminhoOrigem(c, base, f.origem);
  const formato = await sondar(arquivo);
  const origem = infoOrigem(arquivo, undefined, formato);
  const antes = await analisarArquivo(arquivo, { pastaTemporaria: temp });
  const destinoRel = `faixas/${f.id}.mp3`;
  const destino = join(pastaSom, destinoRel);
  const ref = c.referencias;
  let ganho = ref.faixa_lufs - antes.loudness.integradoLufs;
  let depois: AnaliseMusica | null = null;
  let limitador = false;
  let tentativas = 0;
  // Até 3 passadas: o MP3 e o limitador mexem um pouco no integrado.
  for (; tentativas < 3; tentativas++) {
    limitador = antes.loudness.picoDbtp + ganho > ref.faixa_pico_dbtp - 1;
    const limite = 10 ** ((ref.faixa_pico_dbtp - 1) / 20);
    const filtro = limitador
      ? `volume=${ganho.toFixed(2)}dB,aresample=192000,alimiter=limit=${limite.toFixed(4)}:level=0:latency=1:attack=1:release=60,aresample=${ref.taxa_hz}`
      : `volume=${ganho.toFixed(2)}dB,aresample=${ref.taxa_hz}`;
    await ffmpeg([
      '-i', arquivo, '-map', '0:a:0', '-map_metadata', '-1', '-af', filtro, '-ac', '2', '-ar', String(ref.taxa_hz),
      '-c:a', 'libmp3lame', '-b:a', `${ref.faixa_mp3_kbps}k`, '-id3v2_version', '3', '-write_xing', '1',
      '-metadata', `title=${f.titulo}`, '-metadata', `artist=${f.artista}`, '-metadata', 'comment=CC0 1.0 - veja LICENCAS.md', destino,
    ]);
    depois = await analisarArquivo(destino, { pastaTemporaria: temp });
    const erro = ref.faixa_lufs - depois.loudness.integradoLufs;
    if (Math.abs(erro) <= 0.3 && depois.loudness.picoDbtp <= ref.faixa_pico_dbtp) break;
    ganho += erro;
    if (depois.loudness.picoDbtp > ref.faixa_pico_dbtp) ganho -= 0.2;
  }
  const a = depois!;
  const faixa = paraFaixa(a, {
    id: f.id,
    titulo: f.titulo,
    artista: f.artista,
    arquivo: destinoRel,
    origem: 'acervo',
    clima: f.clima,
    energia: f.energia,
    licenca: c.licencas[f.licenca]!,
    fonte: f.fonte,
  });
  // Voz: na fonte (estéreo original a 16 kHz).
  const pcm = await decodificar(arquivo, join(temp, `${f.id}-voz.f32`), 16000, 2);
  const voz = indicioVoz(pcm, 16000);
  const transcricao = whisper ? await transcreverMusica(arquivo, temp) : null;
  const motivos = [voz.suspeita ? voz.motivo : null, transcricao?.suspeita ? `o whisper transcreveu ${transcricao.palavrasDistintas} palavras distintas` : null].filter(Boolean);
  const notas = [f.notas, motivos.length ? `SUSPEITA DE VOZ (${motivos.join('; ')}): ouvir antes de usar.` : null, a.bpm.valor === null ? 'Sem pulso estável no T11 (bpm null).' : null].filter(Boolean).join(' ');
  if (notas) faixa.notas = notas;
  faixa.analise = { analisador: ANALISADOR, versao: VERSAO_ANALISADOR, gerado_em: agora, revisado_a_mao: false };
  return {
    faixa,
    rel: {
      id: f.id,
      origem,
      antes: { integradoLufs: antes.loudness.integradoLufs, picoDbtp: antes.loudness.picoDbtp, lraLu: antes.loudness.lraLu },
      ganhoDb: arred(ganho, 2),
      limitador,
      tentativas: tentativas + 1,
      depois: { integradoLufs: a.loudness.integradoLufs, picoDbtp: a.loudness.picoDbtp, lraLu: a.loudness.lraLu, bytes: statSync(destino).size, formato: await sondar(destino) },
      bpm: a.bpm,
      energiaT11: a.energia.nivel,
      energiaCuradoria: f.energia,
      viradas: a.viradas.length,
      drops: a.drops.length,
      dropPrincipal: a.dropPrincipal,
      voz,
      transcricao,
      suspeitaDeVoz: motivos.length > 0,
    },
  };
}

async function catalogarSfx(c: Curadoria, base: string, s: SfxCuradoria, pastaSom: string, temp: string, agora: string): Promise<{ sfx: Sfx; rel: RelatorioSfx }> {
  const { arquivo, zip } = caminhoOrigem(c, base, s.origem);
  const formato = await sondar(arquivo);
  const origem = infoOrigem(arquivo, zip, formato);
  const taxa = c.referencias.taxa_hz;
  const canais = formato.canais === 1 ? 1 : 2;
  const bruto = aplicarTrecho(await decodificar(arquivo, join(temp, `${s.id}.f32`), taxa, canais), canais, taxa, s.trecho, s.fade);
  const monoBruto = paraMono(bruto, canais);
  const recorte = recorteSfx(monoBruto, taxa);
  const cortado = aplicarRecorte(bruto, canais, recorte, taxa);
  // Pico verdadeiro do recorte (ebur128 sobre WAV float).
  const tmpWav = join(temp, `${s.id}-recorte.wav`);
  writeFileSync(tmpWav, wavFloat(cortado, canais, taxa));
  const antes = await medirEbur(tmpWav);
  const antesPico = antes.picoDbtp ?? -70;
  let ganhoDb = c.referencias.sfx_pico_dbtp - antesPico;
  const destinoRel = `sfx/${s.id}.wav`;
  const destino = join(pastaSom, destinoRel);
  let med = antes;
  for (let i = 0; i < 2; i++) {
    const g = 10 ** (ganhoDb / 20);
    const final = cortado.map((x) => x * g);
    writeFileSync(destino, wavS16(final, canais, taxa));
    med = await medirEbur(destino);
    const erro = c.referencias.sfx_pico_dbtp - (med.picoDbtp ?? -70);
    if (Math.abs(erro) <= 0.1) break;
    ganhoDb += erro;
  }
  const duracaoS = arred(cortado.length / canais / taxa, 4);
  const modo = modoPico(s.familia, s.pico);
  const picoS = Math.min(duracaoS, detectarPico(paraMono(cortado, canais), taxa, modo));
  const maiorM = med.momentaneo.reduce((m, [, v]) => Math.max(m, v), -120);
  const curto = duracaoS < 0.4 || med.integradoLufs === null || !Number.isFinite(med.integradoLufs);
  const lufs = arred(Math.max(-70, Math.min(0, curto ? maiorM : med.integradoLufs!)), 1);
  const picoDbtp = arred(Math.max(-70, Math.min(6, med.picoDbtp ?? -70)), 1);
  const licenca = c.licencas[s.licenca]!;
  const sfx: Sfx = {
    id: s.id,
    familia: s.familia,
    arquivo: destinoRel,
    duracao_s: duracaoS,
    pico_s: picoS,
    loudness: { integrado_lufs: lufs, pico_dbtp: picoDbtp },
    licenca,
    fonte: s.fonte,
    analise: { analisador: CATALOGADOR, versao: VERSAO_CATALOGADOR, gerado_em: agora, revisado_a_mao: false },
  };
  const corte = s.trecho ? `Trecho ${s.trecho[0]}–${s.trecho[1]} s do original.` : null;
  const notas = [`"${s.titulo}" por ${s.artista}.`, s.notas, corte, `Pico pelo ${modo === 'ataque' ? 'ataque' : 'máximo do envelope'}.`].filter(Boolean).join(' ');
  sfx.notas = notas;
  return {
    sfx,
    rel: {
      id: s.id,
      familia: s.familia,
      origem,
      recorte,
      modoPico: modo,
      picoS,
      ganhoDb: arred(ganhoDb, 2),
      antesPicoDbtp: antesPico,
      depois: { duracaoS, picoDbtp, loudnessLufs: lufs, medida: curto ? 'maior-momentaneo' : 'integrado', canais, bytes: statSync(destino).size },
    },
  };
}

function wavFloat(pcm: Float32Array, canais: number, taxa: number): Buffer {
  const dados = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0, 'ascii');
  cab.writeUInt32LE(36 + dados.length, 4);
  cab.write('WAVE', 8, 'ascii');
  cab.write('fmt ', 12, 'ascii');
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(3, 20);
  cab.writeUInt16LE(canais, 22);
  cab.writeUInt32LE(taxa, 24);
  cab.writeUInt32LE(taxa * canais * 4, 28);
  cab.writeUInt16LE(canais * 4, 32);
  cab.writeUInt16LE(32, 34);
  cab.write('data', 36, 'ascii');
  cab.writeUInt32LE(dados.length, 40);
  return Buffer.concat([cab, dados]);
}

// ---------------------------------------------------------------- tamanho e licenças

export type Tamanho = { arquivos: number; bytes: number; bytesZip: number };

/** Bytes dos arquivos e estimativa no ZIP (deflate nível 9 de cada arquivo, como o `zip -9`). */
export function medirTamanho(pasta: string): Tamanho {
  let arquivos = 0;
  let bytes = 0;
  let bytesZip = 0;
  if (!existsSync(pasta)) return { arquivos, bytes, bytesZip };
  for (const nome of readdirSync(pasta)) {
    const c = join(pasta, nome);
    if (!statSync(c).isFile() || nome.startsWith('.')) continue;
    const b = readFileSync(c);
    arquivos++;
    bytes += b.length;
    bytesZip += Math.min(b.length, deflateRawSync(b, { level: 9 }).length);
  }
  return { arquivos, bytes, bytesZip };
}

const mb = (b: number) => `${(b / 1e6).toFixed(1)} MB`;

export function gerarLicencas(c: Curadoria, faixas: RelatorioFaixa[], sfx: RelatorioSfx[], tamanhos: { faixas: Tamanho; sfx: Tamanho }): string {
  const porId = new Map<string, ItemCuradoria>([...c.faixas, ...c.sfx].map((i) => [i.id, i]));
  const linhas: string[] = [];
  linhas.push('# Licenças do acervo de som');
  linhas.push('');
  linhas.push(`Gerado por \`${CATALOGADOR}\` a partir de \`ferramentas/som/curadoria.json\` (T12; D2, D23). Não edite à mão: mude a curadoria e rode a ferramenta de novo.`);
  linhas.push('');
  linhas.push('Todos os arquivos desta pasta estão sob **CC0 1.0 Universal** (domínio público): podem ser usados, modificados e redistribuídos, inclusive em produto pago e em vídeos comerciais, **sem obrigação de crédito**. Os autores estão citados abaixo por cortesia e para facilitar uma contestação de Content ID: no YouTube, material em domínio público não pode servir de referência do Content ID.');
  linhas.push('');
  linhas.push('- Licença: https://creativecommons.org/publicdomain/zero/1.0/');
  linhas.push(`- Data do download: ${c.baixado_em} (T12); a de cada item está na tabela (V12: 2026-12-07).`);
  linhas.push('- O SHA-256 é o do arquivo **original** baixado (antes da normalização). Nos pacotes da Kenney, vale o do arquivo extraído e o do ZIP oficial (tabela no fim).');
  linhas.push(`- Normalização: trilhas em MP3 ${c.referencias.faixa_mp3_kbps} kb/s, ${c.referencias.taxa_hz / 1000} kHz, ${c.referencias.faixa_lufs} LUFS; SFX em WAV 16 bit, ${c.referencias.taxa_hz / 1000} kHz, pico em ${c.referencias.sfx_pico_dbtp} dBTP, com o silêncio do começo cortado.`);
  linhas.push(`- Tamanho: trilhas ${mb(tamanhos.faixas.bytes)} (${tamanhos.faixas.arquivos} arquivos), SFX ${mb(tamanhos.sfx.bytes)} (${tamanhos.sfx.arquivos} arquivos).`);
  linhas.push('');
  linhas.push('## Como foi baixado');
  linhas.push('');
  for (const [k, v] of Object.entries(c.metodos)) linhas.push(`- **${k}:** ${v}`);
  linhas.push('');
  linhas.push('## Trilhas (`faixas/`)');
  linhas.push('');
  linhas.push('| Arquivo | Título | Autor | Licença | Fonte | Atribuição | Baixado em | SHA-256 do original |');
  linhas.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of faixas) {
    const i = porId.get(r.id)! as FaixaCuradoria;
    const l = c.licencas[i.licenca]!;
    linhas.push(`| \`faixas/${r.id}.mp3\` | ${i.titulo} | ${i.artista} | ${l.id} | ${i.fonte} | ${l.atribuicao ?? 'não exigida'} | ${c.baixado_em} | \`${r.origem.sha256}\` |`);
  }
  linhas.push('');
  linhas.push('## SFX (`sfx/`)');
  linhas.push('');
  linhas.push('| Arquivo | Título original | Autor | Licença | Fonte | Atribuição | Baixado em | SHA-256 do original |');
  linhas.push('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of sfx) {
    const i = porId.get(r.id)!;
    const l = c.licencas[i.licenca]!;
    const titulo = typeof i.origem === 'string' ? i.titulo : `${i.titulo} (\`${basename(i.origem.arquivo)}\`, pacote ${c.pacotes[i.origem.pacote]!.titulo})`;
    linhas.push(`| \`sfx/${r.id}.wav\` | ${titulo} | ${i.artista} | ${l.id} | ${i.fonte} | ${l.atribuicao ?? 'não exigida'} | ${(i as SfxCuradoria).baixado_em ?? c.baixado_em} | \`${r.origem.sha256}\` |`);
  }
  linhas.push('');
  linhas.push('## Pacotes da Kenney (ZIP oficial)');
  linhas.push('');
  linhas.push('| Pacote | Página | SHA-256 do ZIP | Bytes |');
  linhas.push('| --- | --- | --- | --- |');
  const zips = new Map<string, { sha256: string; bytes: number }>();
  for (const r of sfx) if (r.origem.zip) zips.set(r.origem.zip.arquivo, r.origem.zip);
  const vistos = new Set<string>();
  for (const p of Object.values(c.pacotes)) {
    const z = zips.get(relative(RAIZ, join(RAIZ, c.baixados, p.zip)));
    if (z && !vistos.has(`${p.url}|${z.sha256}`)) {
      vistos.add(`${p.url}|${z.sha256}`);
      linhas.push(`| ${p.titulo} | ${p.url} | \`${z.sha256}\` | ${z.bytes} |`);
    }
  }
  linhas.push('');
  linhas.push('O `License.txt` de cada pacote diz: "License: (Creative Commons Zero, CC0)" e "free to use in personal, educational and commercial projects".');
  linhas.push('');
  return linhas.join('\n');
}

// ---------------------------------------------------------------- principal

export async function catalogar(opcoes: {
  curadoria: string;
  pastaSom: string;
  relatorio: string;
  whisper?: boolean;
  /** V12: refaz só os SFX; as faixas ficam como estão no catálogo, e os dados delas para o LICENCAS.md vêm deste relatório anterior. */
  soSfx?: string | null;
}): Promise<{ catalogo: CatalogoSom; problemas: unknown[] }> {
  const c = JSON.parse(readFileSync(opcoes.curadoria, 'utf8')) as Curadoria;
  const base = resolve(RAIZ, c.baixados);
  const agora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
  const temp = mkdtempSync(join(tmpdir(), 'seueditor-catalogar-'));
  for (const sub of opcoes.soSfx ? ['sfx'] : ['faixas', 'sfx']) {
    const p = join(opcoes.pastaSom, sub);
    rmSync(p, { recursive: true, force: true });
    mkdirSync(p, { recursive: true });
  }
  const faixas: Faixa[] = [];
  const sfx: Sfx[] = [];
  const relFaixas: RelatorioFaixa[] = [];
  const relSfx: RelatorioSfx[] = [];
  try {
    if (opcoes.soSfx) {
      const atual = JSON.parse(readFileSync(join(opcoes.pastaSom, 'catalogo.json'), 'utf8')) as CatalogoSom;
      const anterior = JSON.parse(readFileSync(opcoes.soSfx, 'utf8')) as { faixas: RelatorioFaixa[] };
      faixas.push(...atual.faixas);
      relFaixas.push(...anterior.faixas);
      if (faixas.map((f) => f.id).join() !== c.faixas.map((f) => f.id).join() || relFaixas.map((f) => f.id).join() !== c.faixas.map((f) => f.id).join()) {
        throw new Error('--so-sfx: as faixas do catálogo atual, do relatório anterior e da curadoria não batem.');
      }
    }
    for (const f of opcoes.soSfx ? [] : c.faixas) {
      process.stderr.write(`faixa ${f.id}...\n`);
      const r = await catalogarFaixa(c, base, f, opcoes.pastaSom, temp, agora, opcoes.whisper ?? true);
      faixas.push(r.faixa);
      relFaixas.push(r.rel);
    }
    for (const s of c.sfx) {
      process.stderr.write(`sfx ${s.id}...\n`);
      const r = await catalogarSfx(c, base, s, opcoes.pastaSom, temp, agora);
      sfx.push(r.sfx);
      relSfx.push(r.rel);
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  const catalogo: CatalogoSom = {
    $schema: './catalogo.schema.json',
    versao: 1,
    descricao: `Acervo de trilhas e SFX do Seu Editor (D23), todo em CC0. Gerado por ${CATALOGADOR} a partir de ferramentas/som/curadoria.json; licenças e SHA-256 em LICENCAS.md.`,
    faixas,
    sfx,
  };
  const problemas = validarCatalogoSom(catalogo, { pasta: opcoes.pastaSom });
  writeFileSync(join(opcoes.pastaSom, 'catalogo.json'), JSON.stringify(catalogo, null, 2) + '\n');
  const tamanhos = { faixas: medirTamanho(join(opcoes.pastaSom, 'faixas')), sfx: medirTamanho(join(opcoes.pastaSom, 'sfx')) };
  writeFileSync(join(opcoes.pastaSom, 'LICENCAS.md'), gerarLicencas(c, relFaixas, relSfx, tamanhos));
  mkdirSync(join(opcoes.relatorio, '..'), { recursive: true });
  writeFileSync(
    opcoes.relatorio,
    JSON.stringify({ geradoEm: agora, catalogador: VERSAO_CATALOGADOR, curadoria: relative(RAIZ, opcoes.curadoria), referencias: c.referencias, tamanhos, problemas, faixas: relFaixas, sfx: relSfx, fora: c.fora ?? [] }, null, 2) + '\n',
  );
  return { catalogo, problemas };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { values } = parseArgs({
    options: {
      curadoria: { type: 'string', default: join(RAIZ, 'ferramentas', 'som', 'curadoria.json') },
      pacote: { type: 'string', default: join(RAIZ, 'pacote', 'som') },
      relatorio: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 't12', 'catalogacao.json') },
      'sem-whisper': { type: 'boolean', default: false },
      'so-sfx': { type: 'string' },
    },
  });
  const { catalogo, problemas } = await catalogar({ curadoria: resolve(values.curadoria), pastaSom: resolve(values.pacote), relatorio: resolve(values.relatorio), whisper: !values['sem-whisper'], soSfx: values['so-sfx'] ? resolve(values['so-sfx']) : null });
  console.log(`${catalogo.faixas.length} faixas, ${catalogo.sfx.length} SFX; problemas: ${problemas.length}`);
  if (problemas.length) {
    console.log(JSON.stringify(problemas, null, 2));
    process.exitCode = 1;
  }
}
