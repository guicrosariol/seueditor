// Realinhamento da transcrição pela re-transcrição do áudio cortado.
//
// Caso real (criativos IMG_8484/IMG_8475, iPhone HDR): o whisper devolveu
// "Esse é o vídeo que eu gravei e esse" inteiro em 6,00 s, com duração zero,
// e a legenda saiu até ~1 s fora de sincronia. A re-transcrição do
// `cortes conferir` (em tempo editado) acertou os tempos. Aqui o caso é
// reproduzido com um JSON do whisper sintético, sem motor.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { paraEditado, type Timeline, type Trecho } from '../pacote/scripts/cortes.ts';
import {
  alinharTextos,
  estenderCurtas,
  palavrasDaRetranscricao,
  pesoPar,
  realinharPorRetranscricao,
  type PalavraTempo,
} from '../pacote/scripts/realinhamento-retranscricao.ts';
import { detectarSilencios, envoltoriaRms, type Palavra, type TranscricaoClipe } from '../pacote/scripts/transcricao.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const TAXA = 16_000;

/** JSON de `whisper-cli -ojf` com um token por palavra (tempos em segundos). */
function jsonWhisper(palavras: PalavraTempo[]): string {
  const ms = (s: number) => Math.round(s * 1000);
  return JSON.stringify({
    result: { language: 'pt' },
    transcription: [
      {
        offsets: { from: ms(palavras[0]!.inicio), to: ms(palavras[palavras.length - 1]!.fim) },
        text: palavras.map((p) => p.texto).join(' '),
        tokens: [
          { text: '[_BEG_]', offsets: { from: 0, to: 0 }, p: 1 },
          ...palavras.map((p) => ({ text: ` ${p.texto}`, offsets: { from: ms(p.inicio), to: ms(p.fim) }, p: 0.9 })),
        ],
      },
    ],
  });
}

function palavra(texto: string, inicio: number, fim: number, extra: Partial<Palavra> = {}): Palavra {
  return { texto, inicio, fim, confianca: 0.9, segmento: 0, ...extra };
}

/** As palavras do caso real, com o tempo certo (original) de cada uma. */
const VERDADE: [string, number, number][] = [
  ['Essa', 0.3, 0.32], ['edição', 0.32, 0.75], ['foi', 0.75, 0.93], ['feita', 0.99, 1.3], ['por', 1.35, 1.56],
  ['Cloud.', 1.56, 1.9],
  // corte de 3,2 s a 6,1 s (retake)
  ['Esse', 6.18, 6.24], ['é', 6.24, 6.3], ['o', 6.3, 6.36], ['vídeo', 6.36, 6.49], ['que', 6.51, 6.64], ['eu', 6.75, 6.78],
  ['gravei', 6.78, 7.12], ['e', 7.12, 7.21], ['esse', 7.21, 7.4], ['foi', 7.4, 7.57], ['o', 7.57, 7.62], ['vídeo', 7.62, 7.82],
  ['que', 7.94, 8.08], ['saiu.', 8.08, 8.5],
];

/** O que o whisper devolveu: o trecho do meio amontoado em 6,00 s e o resto deslocado. */
function transcricaoComErro(): Palavra[] {
  return VERDADE.map(([texto, inicio, fim], k) => {
    if (k >= 6 && k <= 14) return palavra(texto, 6, 6);
    if (k > 14) return palavra(texto, inicio - 1.15, fim - 1.15);
    return palavra(texto, inicio, fim);
  });
}

const TRECHOS: Trecho[] = [
  { indice: 0, clipe: 'clipe-01', inicio: 0.2, fim: 3.2, editadoInicio: 0, editadoFim: 3, quadros: [6, 96], crossfade_ms: 10 },
  { indice: 1, clipe: 'clipe-01', inicio: 6.1, fim: 9.333333, editadoInicio: 3, editadoFim: 6.233333, quadros: [183, 280], crossfade_ms: 10 },
];

/** A re-transcrição: os tempos certos, em tempo editado, com "Claude" no lugar de "Cloud". */
function retranscricao(): PalavraTempo[] {
  return VERDADE.map(([texto, inicio, fim]) => {
    const t = TRECHOS.find((x) => inicio >= x.inicio && inicio < x.fim)!;
    return { texto: texto === 'Cloud.' ? 'Claude.' : texto, inicio: inicio - t.inicio + t.editadoInicio, fim: fim - t.inicio + t.editadoInicio };
  });
}

function conferirOrdem(palavras: Palavra[]): void {
  for (let k = 0; k < palavras.length; k++) {
    assert.ok(palavras[k]!.fim >= palavras[k]!.inicio, `#${k} fim antes do início`);
    if (k) assert.ok(palavras[k]!.inicio >= palavras[k - 1]!.fim - 1e-9, `#${k} sobrepõe a anterior`);
  }
}

describe('realinhamento pela re-transcrição: partes', () => {
  it('pesoPar tolera trocas parecidas (Cloud/Claude), não palavras curtas diferentes', () => {
    assert.equal(pesoPar('cloud', 'cloud'), 3);
    assert.equal(pesoPar('cloud', 'claude'), 2);
    assert.equal(pesoPar('repare', 'repara'), 2);
    assert.equal(pesoPar('o', 'a'), 0);
    assert.equal(pesoPar('video', 'gravei'), 0);
  });

  it('alinharTextos prefere o par exato e pula o que sobra dos dois lados', () => {
    const pares = alinharTextos([['essa'], ['edicao'], ['foi'], ['cloud']], ['essa', 'ah', 'edicao', 'claude']);
    assert.deepEqual(pares, [[0, 0], [1, 2], [3, 3]]);
  });

  it('estenderCurtas leva a palavra de duração zero até a seguinte (com teto)', () => {
    const r = estenderCurtas([{ texto: 'e', inicio: 1, fim: 1 }, { texto: 'eu', inicio: 1.2, fim: 1.4 }, { texto: 'fui', inicio: 3, fim: 3 }]);
    assert.deepEqual(r.map((p) => [p.inicio, p.fim]), [[1, 1.2], [1.2, 1.4], [3, 3.3]]);
  });

  it('palavrasDaRetranscricao lê o JSON cru do whisper (tokens com espaço abrem palavra)', () => {
    const r = palavrasDaRetranscricao(jsonWhisper(retranscricao()));
    assert.equal(r.length, VERDADE.length);
    assert.equal(r[5]!.texto, 'Claude.');
    assert.equal(r[6]!.inicio, 3.08);
  });
});

describe('realinhamento pela re-transcrição: caso "Esse é o vídeo que eu gravei e esse" em 6,00 s', () => {
  const antes = transcricaoComErro();
  const mantidas = antes.map((_, k) => k);
  const obtidas = palavrasDaRetranscricao(jsonWhisper(retranscricao()));
  const r = realinharPorRetranscricao(antes, mantidas, obtidas, TRECHOS);

  it('as palavras amontoadas voltam ao tempo certo (±10 ms), em tempo original', () => {
    for (let k = 6; k < VERDADE.length; k++) {
      assert.ok(Math.abs(r.palavras[k]!.inicio - VERDADE[k]![1]) < 0.011, `${VERDADE[k]![0]}: ${r.palavras[k]!.inicio} ≠ ${VERDADE[k]![1]}`);
    }
    assert.equal(r.alinhadas, VERDADE.length, 'Cloud/Claude também alinha');
  });

  it('só troca o que estava errado e guarda o tempo antigo em `original`', () => {
    const trocadas = new Set(r.trocadas.map((t) => t.indice));
    for (let k = 6; k < VERDADE.length; k++) assert.ok(trocadas.has(k), `#${k} devia mudar`);
    for (let k = 1; k < 5; k++) assert.deepEqual(r.palavras[k], antes[k], `#${k} estava certa`);
    assert.deepEqual(r.palavras[6]!.original, { inicio: 6, fim: 6 });
    assert.equal(r.palavras[6]!.realinhadoPorRetranscricao, true);
    assert.equal(r.palavras[2]!.realinhadoPorRetranscricao, undefined);
  });

  it('palavras em ordem, sem sobreposição e sem duração zero', () => {
    conferirOrdem(r.palavras);
    for (const p of r.palavras.slice(6)) assert.ok(p.fim - p.inicio >= 0.03, `${p.texto} ${p.inicio}-${p.fim}`);
  });

  it('mantém o `original` que já existia (realinhamento do transcrever)', () => {
    const comOriginal = antes.map((p, k) => (k === 7 ? { ...p, original: { inicio: 5.9, fim: 6.1 } } : p));
    const x = realinharPorRetranscricao(comOriginal, mantidas, obtidas, TRECHOS);
    assert.deepEqual(x.palavras[7]!.original, { inicio: 5.9, fim: 6.1 });
  });

  it('palavras removidas na timeline não mudam (e cedem lugar se ficarem fora de ordem)', () => {
    const comRetake = [...antes.slice(0, 6), palavra('Esse', 4.0, 4.3), ...antes.slice(6)];
    const mant = comRetake.map((_, k) => k).filter((k) => k !== 6);
    const x = realinharPorRetranscricao(comRetake, mant, obtidas, TRECHOS);
    assert.deepEqual(x.palavras[6], comRetake[6]);
    assert.ok(Math.abs(x.palavras[7]!.inicio - 6.18) < 0.011);
    conferirOrdem(x.palavras);
  });

  it('vizinha confirmada que ficaria fora de ordem também é trocada', () => {
    // "e" de duração zero (troca) logo antes de "eu" adiantado só 0,2 s (abaixo do desvio mínimo).
    const pal = [palavra('precisava', 0.3, 0.6), palavra('e', 0.6, 0.61), palavra('me', 0.7, 0.8), palavra('entregou', 0.9, 1.3)];
    const ob = [{ texto: 'precisava', inicio: 0.3, fim: 0.75 }, { texto: 'e', inicio: 0.9, fim: 0.95 }, { texto: 'me', inicio: 0.93, fim: 1.0 }, { texto: 'entregou', inicio: 1.05, fim: 1.3 }];
    const tr: Trecho[] = [{ ...TRECHOS[0]!, inicio: 0, fim: 2, editadoInicio: 0, editadoFim: 2 }];
    const x = realinharPorRetranscricao(pal, [0, 1, 2, 3], ob, tr);
    assert.deepEqual(x.palavras.map((p) => p.inicio), [0.3, 0.9, 0.93, 1.05]);
    conferirOrdem(x.palavras);
  });

  it('nada a trocar quando a transcrição já bate', () => {
    const certa = VERDADE.map(([t, a, b]) => palavra(t, a, b));
    const x = realinharPorRetranscricao(certa, mantidas, obtidas, TRECHOS);
    assert.equal(x.trocadas.length, 0);
  });
});

// ------------------------------------------------------------------ CLI (projeto sintético)

function sinal(fala: [number, number][], dur: number): Int16Array {
  const n = Math.round(dur * TAXA);
  const a = new Int16Array(n);
  let semente = 12345;
  for (let i = 0; i < n; i++) {
    semente = (semente * 1103515245 + 12345) & 0x7fffffff;
    const t = i / TAXA;
    const voz = fala.some(([x, y]) => t >= x && t < y);
    a[i] = voz ? Math.round(Math.sin(2 * Math.PI * 220 * t) * 9000) : Math.round((semente / 0x7fffffff - 0.5) * 6);
  }
  return a;
}

function wav(amostras: Int16Array): Buffer {
  const b = Buffer.alloc(44 + amostras.length * 2);
  b.write('RIFF', 0, 'ascii');
  b.writeUInt32LE(36 + amostras.length * 2, 4);
  b.write('WAVEfmt ', 8, 'ascii');
  b.writeUInt32LE(16, 16);
  b.writeUInt16LE(1, 20);
  b.writeUInt16LE(1, 22);
  b.writeUInt32LE(TAXA, 24);
  b.writeUInt32LE(TAXA * 2, 28);
  b.writeUInt16LE(2, 32);
  b.writeUInt16LE(16, 34);
  b.write('data', 36, 'ascii');
  b.writeUInt32LE(amostras.length * 2, 40);
  for (let i = 0; i < amostras.length; i++) b.writeInt16LE(amostras[i]!, 44 + i * 2);
  return b;
}

describe('CLI: transcricao realinhar', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'seueditor-realinhar-'));
  after(() => rmSync(pasta, { recursive: true, force: true }));
  const nome = '2026-12-07-realinhar';
  const proj = join(pasta, 'projetos', nome);
  const dur = 10;
  // Fala nos tempos certos (frases contínuas); silêncio entre 2 s e 6,1 s.
  const amostras = sinal([[0.3, 1.9], [6.18, 8.5]], dur);
  const analise = detectarSilencios(envoltoriaRms(amostras, TAXA));
  const t: TranscricaoClipe = {
    versao: 1, clipe: 'clipe-01', idioma: 'pt', duracaoS: dur, modelo: 'teste', realinhado: true, realinhamento: null, limiarBaixaConfianca: 0.5,
    palavras: transcricaoComErro(),
    segmentos: [{ inicio: 0.3, fim: 7.35, texto: VERDADE.map((v) => v[0]).join(' '), palavras: [0, VERDADE.length - 1] }],
    silencios: analise.silencios, ruido: { pisoDb: analise.pisoDb, limiarDb: analise.limiarDb }, geradoEm: new Date(0).toISOString(),
  };
  mkdirSync(join(proj, 'transcricoes'), { recursive: true });
  mkdirSync(join(proj, 'trabalho', 'transcricao'), { recursive: true });
  writeFileSync(join(proj, 'transcricoes', 'clipe-01.json'), JSON.stringify(t));
  writeFileSync(join(proj, 'trabalho', 'transcricao', 'clipe-01.wav'), wav(amostras));
  writeFileSync(
    join(proj, 'projeto.json'),
    JSON.stringify({
      versao: 1, nome: 'realinhar', slug: 'realinhar', pasta: nome, criadoEm: '', atualizadoEm: '',
      clipes: [{
        id: 'clipe-01', ordem: 1, nomeOriginal: 'clipe-01.mov', origem: '/x', recebido: { caminho: 'recebidos/clipe-01.mov', sha256: '', bytes: 0, recebidoEm: '' },
        probe: {}, normalizado: { estado: 'pronto', caminho: 'normalizados/clipe-01.mp4' },
        transcricao: { estado: 'pronto', caminho: 'transcricoes/clipe-01.json', idioma: 'pt' },
      }],
    }),
  );

  function cli<T>(...args: string[]): Envelope<T> {
    const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { encoding: 'utf8', env: { ...process.env, SEUEDITOR_PASTA: pasta } });
    return JSON.parse(r.stdout) as Envelope<T>;
  }
  const lerTranscricao = () => JSON.parse(readFileSync(join(proj, 'transcricoes', 'clipe-01.json'), 'utf8')) as TranscricaoClipe;
  const lerTimeline = () => JSON.parse(readFileSync(join(proj, 'timeline.json'), 'utf8')) as Timeline;

  it('sem re-transcrição: erro claro', () => {
    assert.equal(cli('cortes', 'sugerir', '--projeto', nome).ok, true);
    assert.equal(cli('cortes', 'timeline', '--projeto', nome).ok, true);
    assert.equal(cli('transcricao', 'realinhar', '--projeto', nome).erros[0]!.codigo, 'retranscricao-ausente');
  });

  it('corrige as palavras amontoadas e pede para refazer os cortes', () => {
    // A re-transcrição que o `cortes conferir` gravaria: tempos certos, no áudio editado do clipe.
    const tl = lerTimeline();
    const desl = tl.trechos[0]!.editadoInicio;
    const ob = VERDADE.map(([texto, a, b]) => ({ texto, inicio: paraEditado(tl, 'clipe-01', a, { encaixar: 'proximo' })! - desl, fim: paraEditado(tl, 'clipe-01', b, { encaixar: 'proximo' })! - desl }));
    mkdirSync(join(proj, 'trabalho', 'cortes'), { recursive: true });
    writeFileSync(join(proj, 'trabalho', 'cortes', 'retranscricao-clipe-01.whisper.json'), jsonWhisper(ob));

    const sim = cli<{ palavras: number; simulado: boolean }>('transcricao', 'realinhar', '--projeto', nome, '--simular');
    assert.equal(sim.ok, true, JSON.stringify(sim.erros));
    assert.ok(sim.dados!.palavras >= 9, `${sim.dados!.palavras}`);
    assert.equal(lerTranscricao().palavras[6]!.inicio, 6, 'simular não grava');

    const r = cli<{ palavras: number }>('transcricao', 'realinhar', '--projeto', nome);
    assert.equal(r.ok, true, JSON.stringify(r.erros));
    assert.ok(r.avisos.some((a) => a.codigo === 'cortes-desatualizados'));
    const depois = lerTranscricao();
    for (let k = 6; k <= 14; k++) assert.ok(Math.abs(depois.palavras[k]!.inicio - VERDADE[k]![1]) < 0.02, `${VERDADE[k]![0]}: ${depois.palavras[k]!.inicio}`);
    assert.deepEqual(depois.palavras[6]!.original, { inicio: 6, fim: 6 });
    assert.ok(depois.realinhadoPorRetranscricaoEm);
    assert.ok(Date.parse(depois.geradoEm) > 0);
    conferirOrdem(depois.palavras);
    assert.equal(depois.segmentos[0]!.inicio, depois.palavras[0]!.inicio);

    // Os cortes ancorados nos tempos antigos não valem mais: sugerir de novo e a timeline sai.
    assert.equal(cli('cortes', 'timeline', '--projeto', nome).erros[0]!.codigo, 'cortes-desatualizados');
    assert.equal(cli('cortes', 'sugerir', '--projeto', nome).ok, true);
    assert.equal(cli('cortes', 'timeline', '--projeto', nome).ok, true);
    const tl2 = lerTimeline();
    const esse = tl2.transcricao.palavras.find((p) => p.indice === 6)!;
    assert.ok(Math.abs(esse.inicio - paraEditado(tl2, 'clipe-01', 6.18)!) < 0.05);
  });
});
