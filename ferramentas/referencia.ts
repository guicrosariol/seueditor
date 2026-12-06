// Banco de referências (V01): mede um vídeo de referência (ou um render da v1)
// e gera, numa pasta, o material para decompô-lo à mão.
//
// Saída em `<pasta>/` (padrão: testes/saidas/referencias-v2/<id>/):
//   folha-1fps[-N].png     folha de quadros a 1 quadro/s (T10), em blocos de 60 s;
//   densa-<ini>-<fim>.png  folhas a 6 quadros/s nos 3 trechos mais agitados;
//   cortes[-N].png         quadro antes (t − 0,15 s) e depois (t + 0,1 s) de cada corte;
//   espectrograma.png      espectrograma do áudio (escala de frequência log, com legenda);
//   analise.json           tudo o que foi medido (o mesmo `dados` do --json).
//
// MÉTODOS (documentados aqui e em docs/v2/referencias/README.md)
//
// Cortes. O vídeo é reduzido para 180×320 e passa pelo filtro `scdet` do
// ffmpeg, que dá, para cada quadro, o `mafd` (diferença absoluta média em
// relação ao quadro anterior, 0–100) e o `score` = min(mafd, |mafd − mafd
// anterior|). Um corte é um quadro com `mafd ≥ MAFD_CORTE` (8) e que salta
// `SALTO_CORTE` (6) acima da mediana do `mafd` dos 15 quadros anteriores
// (0,5 s: o "movimento normal" do trecho), com no mínimo
// `DISTANCIA_MIN_CORTE_S` (0,3 s) entre cortes (fica o maior). Calibrado à mão
// nas 5 referências: o critério do próprio `scdet` (score ≥ 10) perdia os
// cortes de R2, que têm 2–3 quadros de transição e imagens de tom parecido.
// Pega cortes secos, trocas de tela inteira (também quando só metade muda,
// no layout dividido), flashes e punch-ins secos; NÃO pega dissoluções
// lentas nem gráficos que entram animados, e pode perder um corte entre duas
// imagens de brilho quase igual. Para os gráficos há as "mudanças": quadros
// com `score ≥ LIMIAR_MUDANCA` (4) a ≥ 0,3 s uma da outra, um proxy grosseiro
// de evento visual (entradas secas de gráficos, trocas de tela).
//
// Agitação. Média do `mafd` por segundo. Os trechos de `JANELA_DENSA_S` (3 s)
// com maior agitação, sem sobreposição, recebem folhas densas.
//
// Loudness. `ebur128=peak=true` do ffmpeg: LUFS integrado, LRA e pico real.
//
// Transientes (proxy de SFX). Áudio em mono, 48 kHz → primeira diferença
// (pré-ênfase: realça ataques e agudos) → energia em blocos de 5 ms (dB).
// Um bloco é transiente quando, ao mesmo tempo:
//   - sobe ≥ `SUBIDA_MIN_DB` (12 dB) acima da mediana dos 150 ms anteriores;
//   - sobe ≥ `SUBIDA_RAPIDA_DB` (6 dB) em relação a 10 ms antes (ataque curto);
//   - está a no máximo `PISO_REL_DB` (30 dB) abaixo do percentil 99 do arquivo;
//   - é o máximo local de força em ±10 ms;
//   - está a ≥ `REFRATARIO_S` (100 ms) do transiente anterior.
// "Fortes" são os de força ≥ `FORTE_DB` (20 dB). O método conta também
// plosivas e ataques da fala e da música: é comparativo (referência × v1, ambas
// com voz), não uma contagem exata de SFX.
//
// Uso (na raiz do repositório):
//   node ferramentas/referencia.ts <video> [--saida <pasta>] [--id <id>] [--sem-folhas] [--json]
//   node ferramentas/referencia.ts indice [--pasta docs/v2/referencias] [--escrever] [--json]
// O segundo regenera a contagem de eventos, o índice de técnicas e a proposta
// de prioridade no README do banco (veja ferramentas/referencia-indice.ts).
// Sem SEUEDITOR_MOTOR, usa o motor de desenvolvimento em testes/saidas/.motor.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

export const RAIZ = fileURLToPath(new URL('../', import.meta.url));
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

// (Os imports abaixo são içados, mas motor.ts só lê SEUEDITOR_MOTOR na hora de chamar.)
import { ErroSeuEditor, ErroUso } from '../pacote/scripts/erros.ts';
import { gerarFolha, MAX_QUADROS } from '../pacote/scripts/folha.ts';
import { executarBinario } from '../pacote/scripts/motor.ts';
import { interpretarEbur128 } from '../pacote/scripts/musica.ts';
import { sondar, type ProbeVideo } from '../pacote/scripts/probe.ts';
import { gerarIndice } from './referencia-indice.ts';

export const VERSAO = '0.1.0';
export const PASTA_PADRAO = join(RAIZ, 'testes', 'saidas', 'referencias-v2');

export const MAFD_CORTE = 8;
export const SALTO_CORTE = 6;
export const HISTORICO_CORTE_QUADROS = 15;
export const LIMIAR_MUDANCA = 4;
export const DISTANCIA_MIN_CORTE_S = 0.3;
export const DISTANCIA_MIN_MUDANCA_S = 0.3;
export const JANELA_DENSA_S = 3;
export const QUADROS_POR_S_DENSA = 6;
export const TRECHOS_DENSOS = 3;

export const TAXA_AUDIO = 48000;
export const BLOCO_TRANSIENTE_S = 0.005;
export const HISTORICO_TRANSIENTE_S = 0.15;
export const SUBIDA_MIN_DB = 12;
export const SUBIDA_RAPIDA_DB = 6;
export const PISO_REL_DB = 30;
export const REFRATARIO_S = 0.1;
export const FORTE_DB = 20;

// ---------------------------------------------------------------- tipos

export type QuadroScdet = { t: number; mafd: number; score: number };
export type Evento = { t: number; score: number };
export type Transiente = { t: number; forcaDb: number };
export type Trecho = { inicioS: number; fimS: number; agitacao: number };

export type Analise = {
  versao: string;
  video: { arquivo: string; id: string; duracaoS: number; largura: number; altura: number; fps: number; temAudio: boolean };
  cortes: { criterio: string; distanciaMinS: number; total: number; porMinuto: number; lista: Evento[] };
  mudancas: { limiar: number; distanciaMinS: number; total: number; porMinuto: number; lista: Evento[] };
  agitacaoPorSegundo: number[];
  trechosAgitados: Trecho[];
  loudness: { integradoLufs: number | null; lraLu: number | null; picoDbtp: number | null } | null;
  transientes: {
    metodo: string;
    total: number;
    porMinuto: number;
    fortes: number;
    fortesPorMinuto: number;
    lista: Transiente[];
  } | null;
  arquivos: { pasta: string; folhas: string[]; densas: string[]; cortes: string[]; espectrograma: string | null; analise: string };
  tempoS: number;
};

// ---------------------------------------------------------------- funções puras

/** Lê a saída de `metadata=mode=print` depois do `scdet`. */
export function interpretarScdet(texto: string): QuadroScdet[] {
  const quadros: QuadroScdet[] = [];
  let atual: QuadroScdet | null = null;
  for (const linha of texto.split('\n')) {
    const m = /pts_time:\s*(-?[\d.e+-]+)/.exec(linha);
    if (m) {
      atual = { t: Number(m[1]), mafd: 0, score: 0 };
      quadros.push(atual);
      continue;
    }
    if (!atual) continue;
    const kv = /lavfi\.scd\.(mafd|score)=(-?[\d.]+)/.exec(linha);
    if (kv) atual[kv[1] as 'mafd' | 'score'] = Number(kv[2]);
  }
  return quadros;
}

/**
 * Quadros com `score ≥ limiar`, separados por pelo menos `distanciaMinS`
 * (num grupo próximo, fica o de maior score). O primeiro quadro nunca é corte.
 */
export function detectarEventos(quadros: readonly QuadroScdet[], limiar: number, distanciaMinS: number): Evento[] {
  const candidatos = quadros.slice(1).filter((q) => q.score >= limiar);
  const eventos: Evento[] = [];
  for (const q of candidatos) {
    const ultimo = eventos.at(-1);
    if (ultimo && q.t - ultimo.t < distanciaMinS) {
      if (q.score > ultimo.score) eventos[eventos.length - 1] = { t: q.t, score: q.score };
      continue;
    }
    eventos.push({ t: q.t, score: q.score });
  }
  return eventos.map((e) => ({ t: Number(e.t.toFixed(3)), score: Number(e.score.toFixed(2)) }));
}

/**
 * Cortes: `mafd ≥ MAFD_CORTE` e `mafd − mediana(mafd dos 15 quadros
 * anteriores) ≥ SALTO_CORTE`, a ≥ `DISTANCIA_MIN_CORTE_S` um do outro (num
 * grupo próximo fica o de maior mafd). O primeiro quadro nunca é corte.
 */
export function detectarCortes(quadros: readonly QuadroScdet[]): Evento[] {
  const eventos: { t: number; score: number }[] = [];
  for (let i = 1; i < quadros.length; i++) {
    const q = quadros[i]!;
    if (q.mafd < MAFD_CORTE) continue;
    const base = mediana(quadros.slice(Math.max(0, i - HISTORICO_CORTE_QUADROS), i).map((x) => x.mafd));
    if (q.mafd - base < SALTO_CORTE) continue;
    const ultimo = eventos.at(-1);
    if (ultimo && q.t - ultimo.t < DISTANCIA_MIN_CORTE_S) {
      if (q.mafd > ultimo.score) eventos[eventos.length - 1] = { t: q.t, score: q.mafd };
      continue;
    }
    eventos.push({ t: q.t, score: q.mafd });
  }
  return eventos.map((e) => ({ t: Number(e.t.toFixed(3)), score: Number(e.score.toFixed(2)) }));
}

/** Média do `mafd` em cada segundo do vídeo. */
export function agitacaoPorSegundo(quadros: readonly QuadroScdet[], duracaoS: number): number[] {
  const n = Math.max(1, Math.ceil(duracaoS - 1e-6));
  const soma = new Float64Array(n);
  const cont = new Uint32Array(n);
  for (const q of quadros) {
    const i = Math.min(n - 1, Math.max(0, Math.floor(q.t)));
    soma[i] = soma[i]! + q.mafd;
    cont[i] = cont[i]! + 1;
  }
  return Array.from(soma, (s, i) => Number((cont[i] ? s / cont[i]! : 0).toFixed(2)));
}

/** Os `n` trechos de `janelaS` segundos (inteiros) com maior agitação média, sem sobreposição, em ordem de tempo. */
export function trechosAgitados(agitacao: readonly number[], janelaS: number, n: number): Trecho[] {
  const j = Math.max(1, Math.round(janelaS));
  const janelas: Trecho[] = [];
  for (let i = 0; i + j <= agitacao.length; i++) {
    let s = 0;
    for (let k = i; k < i + j; k++) s += agitacao[k]!;
    janelas.push({ inicioS: i, fimS: i + j, agitacao: Number((s / j).toFixed(2)) });
  }
  janelas.sort((a, b) => b.agitacao - a.agitacao || a.inicioS - b.inicioS);
  const escolhidos: Trecho[] = [];
  for (const w of janelas) {
    if (escolhidos.length >= n) break;
    if (escolhidos.some((e) => w.inicioS < e.fimS && e.inicioS < w.fimS)) continue;
    escolhidos.push(w);
  }
  return escolhidos.sort((a, b) => a.inicioS - b.inicioS);
}

function mediana(v: number[]): number {
  const s = [...v].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

/** Transientes de um PCM mono (método no cabeçalho do arquivo). */
export function detectarTransientes(pcm: Float32Array, taxa: number): Transiente[] {
  const bloco = Math.max(1, Math.round(BLOCO_TRANSIENTE_S * taxa));
  const nb = Math.floor((pcm.length - 1) / bloco);
  if (nb < 4) return [];
  const e = new Float64Array(nb);
  for (let b = 0; b < nb; b++) {
    let s = 0;
    for (let j = 0; j < bloco; j++) {
      const i = 1 + b * bloco + j;
      const d = pcm[i]! - pcm[i - 1]!;
      s += d * d;
    }
    e[b] = 10 * Math.log10(s / bloco + 1e-12);
  }
  const ordenada = Array.from(e).sort((a, b) => a - b);
  const p99 = ordenada[Math.min(nb - 1, Math.floor(nb * 0.99))]!;
  const piso = p99 - PISO_REL_DB;
  const hist = Math.round(HISTORICO_TRANSIENTE_S / BLOCO_TRANSIENTE_S);
  const rapido = Math.max(1, Math.round(0.01 / BLOCO_TRANSIENTE_S));
  const forca = new Float64Array(nb).fill(-Infinity);
  for (let b = hist; b < nb; b++) {
    if (e[b]! < piso) continue;
    if (e[b]! - e[b - rapido]! < SUBIDA_RAPIDA_DB) continue;
    const f = e[b]! - mediana(Array.from(e.subarray(b - hist, b)));
    if (f >= SUBIDA_MIN_DB) forca[b] = f;
  }
  const viz = rapido;
  const refratario = Math.round(REFRATARIO_S / BLOCO_TRANSIENTE_S);
  const res: Transiente[] = [];
  let ultimo = -Infinity;
  for (let b = 0; b < nb; b++) {
    const f = forca[b]!;
    if (!Number.isFinite(f)) continue;
    let maximo = true;
    for (let k = Math.max(0, b - viz); k <= Math.min(nb - 1, b + viz); k++) {
      if (k !== b && (forca[k]! > f || (forca[k]! === f && k < b))) maximo = false;
    }
    if (!maximo || b - ultimo < refratario) continue;
    ultimo = b;
    res.push({ t: Number(((1 + b * bloco) / taxa).toFixed(3)), forcaDb: Number(f.toFixed(1)) });
  }
  return res;
}

const porMinuto = (n: number, duracaoS: number) => Number(((n * 60) / Math.max(duracaoS, 1e-6)).toFixed(1));

// ---------------------------------------------------------------- ffmpeg

async function ffmpeg(args: string[], etapa: string, timeoutMs: number): Promise<string> {
  const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', ...args], { timeoutMs });
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('falha-ffmpeg', `O ffmpeg falhou ao ${etapa}.`, { detalhes: { stderr: r.stderr.trim().slice(-1500) } });
  }
  return r.stderr;
}

async function medirCenas(p: ProbeVideo, tmp: string): Promise<QuadroScdet[]> {
  const arq = join(tmp, 'scdet.txt');
  await ffmpeg(
    ['-v', 'error', '-i', p.arquivo, '-map', `0:${p.video.indice}`, '-an', '-vf', `scale=180:320,scdet=threshold=100,metadata=mode=print:file=${arq}`, '-f', 'null', '-'],
    'detectar os cortes',
    120_000 + p.duracaoS * 5000,
  );
  return interpretarScdet(readFileSync(arq, 'utf8'));
}

async function medirLoudness(p: ProbeVideo): Promise<NonNullable<Analise['loudness']>> {
  const err = await ffmpeg(['-v', 'info', '-i', p.arquivo, '-vn', '-af', 'ebur128=peak=true', '-f', 'null', '-'], 'medir a loudness', 120_000 + p.duracaoS * 3000);
  const e = interpretarEbur128(err);
  return { integradoLufs: e.integradoLufs, lraLu: e.lraLu, picoDbtp: e.picoDbtp };
}

async function lerPcmMono(p: ProbeVideo, tmp: string): Promise<Float32Array> {
  const arq = join(tmp, 'audio.f32');
  await ffmpeg(['-v', 'error', '-i', p.arquivo, '-vn', '-ac', '1', '-ar', String(TAXA_AUDIO), '-f', 'f32le', arq], 'decodificar o áudio', 120_000 + p.duracaoS * 3000);
  const b = readFileSync(arq);
  return new Float32Array(b.buffer, b.byteOffset, Math.floor(b.byteLength / 4));
}

async function espectrograma(p: ProbeVideo, saida: string): Promise<void> {
  const largura = Math.max(1200, Math.min(4000, Math.round(p.duracaoS * 40)));
  await ffmpeg(
    ['-v', 'error', '-i', p.arquivo, '-vn', '-ac', '1', '-lavfi', `showspectrumpic=s=${largura}x512:legend=1:scale=log:fscale=log:color=intensity:mode=combined`, '-frames:v', '1', saida],
    'gerar o espectrograma',
    120_000 + p.duracaoS * 3000,
  );
}

/** Divide instantes em lotes de até MAX_QUADROS (uma folha por lote). */
function lotes<T>(v: T[], n = MAX_QUADROS): T[][] {
  const r: T[][] = [];
  for (let i = 0; i < v.length; i += n) r.push(v.slice(i, i + n));
  return r;
}

// ---------------------------------------------------------------- análise

export type OpcoesReferencia = { saida?: string; id?: string; semFolhas?: boolean };

export async function analisarReferencia(video: string, opcoes: OpcoesReferencia = {}): Promise<{ dados: Analise; avisos: { codigo: string; mensagem: string }[] }> {
  const inicio = performance.now();
  if (!existsSync(video)) throw new ErroUso('arquivo-ausente', `O arquivo "${video}" não existe.`);
  const p = await sondar(resolve(video));
  const id = opcoes.id ?? basename(video, extname(video));
  const pasta = resolve(opcoes.saida ?? join(PASTA_PADRAO, id));
  mkdirSync(pasta, { recursive: true });
  const avisos: { codigo: string; mensagem: string }[] = [];
  const D = p.duracaoS;
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-referencia-'));
  try {
    const quadros = await medirCenas(p, tmp);
    const cortes = detectarCortes(quadros);
    const mudancas = detectarEventos(quadros, LIMIAR_MUDANCA, DISTANCIA_MIN_MUDANCA_S);
    const agitacao = agitacaoPorSegundo(quadros, D);
    const trechos = trechosAgitados(agitacao, JANELA_DENSA_S, TRECHOS_DENSOS);

    let loudness: Analise['loudness'] = null;
    let transientes: Analise['transientes'] = null;
    let espec: string | null = null;
    if (p.audio) {
      loudness = await medirLoudness(p);
      const lista = detectarTransientes(await lerPcmMono(p, tmp), TAXA_AUDIO);
      const fortes = lista.filter((t) => t.forcaDb >= FORTE_DB).length;
      transientes = {
        metodo: `pré-ênfase, blocos de ${BLOCO_TRANSIENTE_S * 1000} ms, subida ≥ ${SUBIDA_MIN_DB} dB sobre a mediana de ${HISTORICO_TRANSIENTE_S * 1000} ms e ≥ ${SUBIDA_RAPIDA_DB} dB em 10 ms, piso p99 − ${PISO_REL_DB} dB, refratário ${REFRATARIO_S * 1000} ms; fortes ≥ ${FORTE_DB} dB`,
        total: lista.length,
        porMinuto: porMinuto(lista.length, D),
        fortes,
        fortesPorMinuto: porMinuto(fortes, D),
        lista,
      };
      espec = join(pasta, 'espectrograma.png');
      await espectrograma(p, espec);
    } else {
      avisos.push({ codigo: 'sem-audio', mensagem: 'O vídeo não tem áudio: sem loudness, transientes nem espectrograma.' });
    }

    const folhas: string[] = [];
    const densas: string[] = [];
    const folhasCortes: string[] = [];
    if (!opcoes.semFolhas) {
      const blocos = Math.ceil(D / MAX_QUADROS);
      for (let k = 0; k < blocos; k++) {
        const arq = join(pasta, blocos > 1 ? `folha-1fps-${k + 1}.png` : 'folha-1fps.png');
        await gerarFolha(p.arquivo, arq, { intervaloS: 1, inicioS: k * MAX_QUADROS, fimS: Math.min(D, (k + 1) * MAX_QUADROS), titulo: `${id} 1 Q/S` }, p);
        folhas.push(arq);
      }
      for (const tr of trechos) {
        const arq = join(pasta, `densa-${String(tr.inicioS).padStart(3, '0')}-${String(tr.fimS).padStart(3, '0')}.png`);
        await gerarFolha(p.arquivo, arq, { intervaloS: 1 / QUADROS_POR_S_DENSA, inicioS: tr.inicioS, fimS: Math.min(D, tr.fimS), colunas: QUADROS_POR_S_DENSA, titulo: `${id} ${QUADROS_POR_S_DENSA} Q/S` }, p);
        densas.push(arq);
      }
      const instantes = cortes.flatMap((c) => [Math.max(0, c.t - 0.15), Math.min(D - 0.05, c.t + 0.1)]);
      const grupos = lotes(instantes, 40);
      for (let k = 0; k < grupos.length; k++) {
        const arq = join(pasta, grupos.length > 1 ? `cortes-${k + 1}.png` : 'cortes.png');
        await gerarFolha(p.arquivo, arq, { instantes: grupos[k], colunas: 8, larguraCelula: 160, titulo: `${id} CORTES (ANTES/DEPOIS)` }, p);
        folhasCortes.push(arq);
      }
    }

    const arqAnalise = join(pasta, 'analise.json');
    const dados: Analise = {
      versao: VERSAO,
      video: { arquivo: p.arquivo, id, duracaoS: Number(D.toFixed(3)), largura: p.video.largura, altura: p.video.altura, fps: p.video.fps, temAudio: !!p.audio },
      cortes: { criterio: `mafd ≥ ${MAFD_CORTE} e ≥ ${SALTO_CORTE} acima da mediana dos ${HISTORICO_CORTE_QUADROS} quadros anteriores`, distanciaMinS: DISTANCIA_MIN_CORTE_S, total: cortes.length, porMinuto: porMinuto(cortes.length, D), lista: cortes },
      mudancas: { limiar: LIMIAR_MUDANCA, distanciaMinS: DISTANCIA_MIN_MUDANCA_S, total: mudancas.length, porMinuto: porMinuto(mudancas.length, D), lista: mudancas },
      agitacaoPorSegundo: agitacao,
      trechosAgitados: trechos,
      loudness,
      transientes,
      arquivos: { pasta, folhas, densas, cortes: folhasCortes, espectrograma: espec, analise: arqAnalise },
      tempoS: Number(((performance.now() - inicio) / 1000).toFixed(1)),
    };
    writeFileSync(arqAnalise, JSON.stringify(dados, null, 2) + '\n');
    return { dados, avisos };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ---------------------------------------------------------------- CLI

function resumo(a: Analise): string {
  const l = a.loudness;
  const t = a.transientes;
  return [
    `${a.video.id}: ${a.video.duracaoS.toFixed(1)} s`,
    `  cortes: ${a.cortes.total} (${a.cortes.porMinuto}/min)`,
    `  mudanças: ${a.mudancas.total} (${a.mudancas.porMinuto}/min, limiar ${a.mudancas.limiar})`,
    l ? `  loudness: ${l.integradoLufs} LUFS, pico ${l.picoDbtp} dBTP, LRA ${l.lraLu} LU` : '  sem áudio',
    t ? `  transientes: ${t.total} (${t.porMinuto}/min), fortes ${t.fortes} (${t.fortesPorMinuto}/min)` : '',
    `  pasta: ${a.arquivos.pasta}`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function principal(argv: string[]): Promise<number> {
  let json = argv.includes('--json');
  try {
    const { values, positionals } = parseArgs({
      args: argv,
      allowPositionals: true,
      options: { saida: { type: 'string' }, id: { type: 'string' }, json: { type: 'boolean' }, 'sem-folhas': { type: 'boolean' }, pasta: { type: 'string' }, escrever: { type: 'boolean' } },
    });
    json = !!values.json;
    if (positionals[0] === 'indice' && positionals.length === 1) {
      const r = gerarIndice(resolve(values.pasta ?? join(RAIZ, 'docs', 'v2', 'referencias')), !!values.escrever);
      const avisos = r.desconhecidos.map((d) => ({ codigo: 'tecnica-fora-do-catalogo', mensagem: `Técnica sem entrada no catálogo do README: ${d}` }));
      const dados = { fichas: r.fichas.map((f) => ({ id: f.id, estilo: f.estilo, duracaoS: f.duracaoS, eventos: f.eventos.length, classificados: f.eventos.filter((e) => e.classificado).length })), indice: r.linhas, prioridade: r.prioridade.map((l) => l.id) };
      if (json) process.stdout.write(JSON.stringify({ ok: true, dados, erros: [], avisos }) + '\n');
      else process.stdout.write(r.markdown + '\n' + avisos.map((a) => `aviso: ${a.mensagem}\n`).join(''));
      return 0;
    }
    if (positionals.length !== 1) throw new ErroUso('uso', 'Uso: node ferramentas/referencia.ts <video> [--saida <pasta>] [--id <id>] [--json] | indice [--pasta <pasta>] [--escrever]');
    const { dados, avisos } = await analisarReferencia(positionals[0]!, { saida: values.saida, id: values.id, semFolhas: values['sem-folhas'] });
    if (json) process.stdout.write(JSON.stringify({ ok: true, dados, erros: [], avisos }) + '\n');
    else process.stdout.write(resumo(dados) + '\n' + avisos.map((a) => `aviso: ${a.mensagem}\n`).join(''));
    return 0;
  } catch (e) {
    const erro =
      e instanceof ErroSeuEditor
        ? { codigo: e.codigo, mensagem: e.message, ...(e.dica ? { dica: e.dica } : {}), ...(e.detalhes ? { detalhes: e.detalhes } : {}) }
        : { codigo: 'erro-interno', mensagem: e instanceof Error ? e.message : String(e) };
    if (json) process.stdout.write(JSON.stringify({ ok: false, dados: null, erros: [erro], avisos: [] }) + '\n');
    else process.stderr.write(`erro: ${erro.mensagem}\n`);
    return e instanceof ErroUso ? 2 : 1;
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await principal(process.argv.slice(2));
}

