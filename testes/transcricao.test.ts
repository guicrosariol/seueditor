// T07: transcrição com tempo por palavra.
//
// Unidades: parse do JSON do whisper (fixtures pequenas), agrupamento de
// tokens BPE em palavras, envoltória/silêncios e realinhamento com sinais
// sintéticos. Integração: `seueditor transcrever` num projeto com um vídeo
// sintético curto (tom + silêncio), só para validar o encanamento; pula com
// mensagem clara se o motor não tiver whisper, modelo ou ffmpeg. O corpus
// real não é usado aqui.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { binarioDisponivel, executarBinario, pastaMotor, resolverRecurso } from '../pacote/scripts/motor.ts';
import type { Projeto } from '../pacote/scripts/projeto.ts';
import {
  agruparPalavras,
  detectarSilencios,
  envoltoriaRms,
  lerSaidaWhisper,
  lerWav,
  montarSegmentos,
  realinharPalavras,
  type Envoltoria,
  type Palavra,
  type TranscricaoClipe,
} from '../pacote/scripts/transcricao.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

function temModelo(): boolean {
  try {
    resolverRecurso('modelo');
    return true;
  } catch {
    return false;
  }
}
const TEM_MOTOR = binarioDisponivel('whisper-cli') && binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe') && temModelo();
const PULAR = TEM_MOTOR
  ? false
  : `sem whisper-cli, modelo ou ffmpeg em ${pastaMotor()}/runtime. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.`;

// ------------------------------------------------------------------ fixtures

type TokenFixture = { text: string; from: number; to: number; p: number };

/** JSON no formato de `whisper-cli -ojf` (só os campos que usamos). */
function jsonWhisper(segmentos: { from: number; to: number; text: string; tokens: TokenFixture[] }[], idioma = 'pt'): string {
  return JSON.stringify({
    params: { language: 'auto' },
    result: { language: idioma },
    transcription: segmentos.map((s) => ({
      offsets: { from: s.from, to: s.to },
      text: s.text,
      tokens: s.tokens.map((t) => ({ text: t.text, offsets: { from: t.from, to: t.to }, p: t.p, t_dtw: -1 })),
    })),
  });
}

const FIXTURE = jsonWhisper([
  {
    from: 0,
    to: 2000,
    text: ' Bom, o Cloud Code é horrível.',
    tokens: [
      { text: '[_BEG_]', from: 0, to: 0, p: 0.9 },
      { text: ' Bom', from: 100, to: 400, p: 0.5 },
      { text: ',', from: 600, to: 900, p: 0.6 },
      { text: ' o', from: 950, to: 1000, p: 0.7 },
      { text: ' Cloud', from: 1000, to: 1200, p: 0.8 },
      { text: ' Code', from: 1200, to: 1300, p: 0.9 },
      { text: ' é', from: 1300, to: 1350, p: 0.9 },
      { text: ' horr', from: 1400, to: 1600, p: 0.98 },
      { text: 'ível', from: 1600, to: 1800, p: 0.99 },
      { text: '.', from: 1900, to: 1950, p: 0.4 },
      { text: '[_TT_100]', from: 2000, to: 2000, p: 0.5 },
    ],
  },
  {
    from: 2000,
    to: 3000,
    text: ' "Tchau" (sério)?',
    tokens: [
      { text: ' "', from: 2000, to: 2000, p: 0.9 },
      { text: 'T', from: 2100, to: 2200, p: 0.9 },
      { text: 'chau', from: 2200, to: 2400, p: 0.9 },
      { text: '"', from: 2400, to: 2400, p: 0.9 },
      { text: ' (', from: 2500, to: 2500, p: 0.9 },
      { text: 's', from: 2500, to: 2600, p: 0.1 },
      { text: 'ério', from: 2600, to: 2800, p: 0.2 },
      { text: ')?', from: 2800, to: 2900, p: 0.9 },
    ],
  },
]);

// ------------------------------------------------------------------ parse e agrupamento

describe('lerSaidaWhisper', () => {
  it('lê idioma, segmentos e tokens (sem os especiais), com tempos em segundos', () => {
    const s = lerSaidaWhisper(FIXTURE);
    assert.equal(s.idioma, 'pt');
    assert.equal(s.segmentos.length, 2);
    assert.equal(s.segmentos[0]!.texto, 'Bom, o Cloud Code é horrível.');
    assert.equal(s.segmentos[0]!.tokens.length, 9);
    assert.deepEqual(
      s.segmentos[0]!.tokens.map((t) => t.texto),
      [' Bom', ',', ' o', ' Cloud', ' Code', ' é', ' horr', 'ível', '.'],
    );
    assert.equal(s.segmentos[0]!.tokens[0]!.inicio, 0.1);
    assert.equal(s.segmentos[0]!.tokens[0]!.fim, 0.4);
  });

  it('junta caractere UTF-8 partido entre dois tokens (bytes crus no JSON)', () => {
    // "é" = C3 A9; o whisper pode gravar cada byte num token. O JSON fica inválido em UTF-8.
    const antes = Buffer.from('{"result":{"language":"pt"},"transcription":[{"offsets":{"from":0,"to":1000},"text":" caf', 'latin1');
    const e = Buffer.from([0xc3, 0xa9]);
    const meio = Buffer.from('","tokens":[{"text":" caf","offsets":{"from":0,"to":300},"p":0.9},{"text":"', 'latin1');
    const t1 = Buffer.from([0xc3]);
    const meio2 = Buffer.from('","offsets":{"from":300,"to":350},"p":0.8},{"text":"', 'latin1');
    const t2 = Buffer.from([0xa9]);
    const fim = Buffer.from('","offsets":{"from":350,"to":400},"p":0.8}]}]}', 'latin1');
    const bytes = Buffer.concat([antes, e, meio, t1, meio2, t2, fim]);
    const s = lerSaidaWhisper(bytes);
    assert.equal(s.segmentos[0]!.texto, 'café');
    const palavras = agruparPalavras(s.segmentos);
    assert.equal(palavras.length, 1);
    assert.equal(palavras[0]!.texto, 'café');
    assert.equal(palavras[0]!.fim, 0.4);
  });

  it('rejeita JSON inválido ou sem transcription', () => {
    assert.throws(() => lerSaidaWhisper('{'), { name: 'ErroSeuEditor' });
    assert.throws(() => lerSaidaWhisper('{"result":{}}'), /transcription/);
  });
});

describe('agruparPalavras', () => {
  const palavras = agruparPalavras(lerSaidaWhisper(FIXTURE).segmentos);

  it('espaço inicial abre palavra; pontuação cola na anterior; abertura cola na seguinte', () => {
    assert.deepEqual(
      palavras.map((p) => p.texto),
      ['Bom,', 'o', 'Cloud', 'Code', 'é', 'horrível.', '"Tchau"', '(sério)?'],
    );
  });

  it('o tempo da palavra ignora os tokens de pontuação', () => {
    const bom = palavras[0]!;
    assert.equal(bom.inicio, 0.1);
    assert.equal(bom.fim, 0.4); // a vírgula (0,6–0,9) não estica a palavra
    const horrivel = palavras[5]!;
    assert.equal(horrivel.inicio, 1.4);
    assert.equal(horrivel.fim, 1.8);
  });

  it('confiança = média geométrica dos tokens com letra; marca baixa confiança', () => {
    const horrivel = palavras[5]!;
    assert.ok(Math.abs(horrivel.confianca - Math.sqrt(0.98 * 0.99)) < 0.002);
    assert.equal(horrivel.baixaConfianca, undefined);
    const serio = palavras[7]!;
    assert.ok(Math.abs(serio.confianca - Math.sqrt(0.1 * 0.2)) < 0.002);
    assert.equal(serio.baixaConfianca, true);
  });

  it('segmentos apontam para as palavras deles', () => {
    const segs = montarSegmentos(lerSaidaWhisper(FIXTURE).segmentos, palavras);
    assert.deepEqual(segs[0]!.palavras, [0, 5]);
    assert.deepEqual(segs[1]!.palavras, [6, 7]);
    assert.equal(segs[0]!.inicio, 0.1);
    assert.equal(segs[1]!.fim, 2.8);
  });
});

// ------------------------------------------------------------------ áudio sintético

/** Envoltória a partir de uma lista de trechos [inicio, fim, dB]; o resto é ruído a -70 dB. */
function envoltoriaSintetica(duracaoS: number, trechos: [number, number, number][]): Envoltoria {
  const n = Math.round(duracaoS / 0.01);
  const db = new Float64Array(n).fill(-70);
  for (const [a, b, v] of trechos) for (let j = Math.round(a / 0.01); j < Math.round(b / 0.01); j++) db[j] = v;
  return { db, janelaS: 0.01, duracaoS };
}

function palavra(texto: string, inicio: number, fim: number): Palavra {
  return { texto, inicio, fim, confianca: 1, segmento: 0 };
}

describe('envoltória e silêncios', () => {
  it('lerWav + envoltoriaRms medem o nível em janelas de 10 ms', () => {
    const taxa = 16000;
    const amostras = new Int16Array(taxa); // 1 s: 0,5 s de seno a -6 dBFS de pico, 0,5 s de silêncio
    for (let i = 0; i < taxa / 2; i++) amostras[i] = Math.round(16384 * Math.sin((2 * Math.PI * 440 * i) / taxa));
    const dados = Buffer.from(amostras.buffer);
    const cab = Buffer.alloc(44);
    cab.write('RIFF', 0, 'ascii');
    cab.writeUInt32LE(36 + dados.length, 4);
    cab.write('WAVEfmt ', 8, 'ascii');
    cab.writeUInt32LE(16, 16);
    cab.writeUInt16LE(1, 20);
    cab.writeUInt16LE(1, 22);
    cab.writeUInt32LE(taxa, 24);
    cab.writeUInt32LE(taxa * 2, 28);
    cab.writeUInt16LE(2, 32);
    cab.writeUInt16LE(16, 34);
    cab.write('data', 36, 'ascii');
    cab.writeUInt32LE(dados.length, 40);
    const wav = lerWav(Buffer.concat([cab, dados]));
    assert.equal(wav.taxa, taxa);
    const env = envoltoriaRms(wav.amostras, wav.taxa);
    assert.equal(env.db.length, 100);
    assert.ok(Math.abs(env.db[10]! - -9) < 0.5, `seno a -6 dB de pico ≈ -9 dBFS RMS (veio ${env.db[10]})`);
    assert.ok(env.db[80]! < -100);
  });

  it('detectarSilencios usa limiar relativo ao ruído e duração mínima', () => {
    const env = envoltoriaSintetica(3, [
      [0.5, 1.0, -20],
      [1.1, 1.5, -20], // pausa de 100 ms: não conta
      [2.0, 2.6, -25],
    ]);
    const a = detectarSilencios(env);
    assert.equal(a.pisoDb, -70);
    assert.equal(a.limiarDb, -58);
    assert.deepEqual(a.silencios, [
      { inicio: 0, fim: 0.5 },
      { inicio: 1.5, fim: 2 },
      { inicio: 2.6, fim: 3 },
    ]);
  });

});

describe('realinharPalavras (conservador)', () => {
  const pausas = [
    { inicio: 0, fim: 0.5 },
    { inicio: 1.2, fim: 2.0 },
    { inicio: 2.6, fim: 3.0 },
  ];

  it('início dentro da pausa vai para o fim dela; fim dentro da pausa vai para o começo', () => {
    const { palavras, resumo } = realinharPalavras(
      [palavra('bom', 0.3, 0.9), palavra('dia', 0.9, 1.5), palavra('gente', 2.05, 2.55)],
      pausas,
    );
    assert.equal(palavras[0]!.inicio, 0.5);
    assert.equal(palavras[0]!.fim, 0.9);
    assert.equal(palavras[1]!.fim, 1.2);
    assert.deepEqual(palavras[0]!.original, { inicio: 0.3, fim: 0.9 });
    assert.ok(resumo.bordas >= 3);
    assert.deepEqual(palavras.map((p) => p.texto), ['bom', 'dia', 'gente']);
  });

  it('puxa início logo após a pausa e fim logo antes dela', () => {
    const { palavras } = realinharPalavras([palavra('bom', 0.6, 1.1), palavra('gente', 2.1, 2.5)], pausas);
    assert.equal(palavras[0]!.inicio, 0.5); // 0,1 s depois da pausa
    assert.equal(palavras[0]!.fim, 1.2); // 0,1 s antes da pausa
    assert.equal(palavras[1]!.inicio, 2.0);
    assert.equal(palavras[1]!.fim, 2.6);
  });

  it('não puxa se a palavra vizinha está do mesmo lado da pausa', () => {
    // "dia" começa 0,1 s depois da pausa, mas "bom" (anterior) também está depois dela.
    const { palavras } = realinharPalavras([palavra('bom', 2.0, 2.05), palavra('dia', 2.1, 2.5)], pausas);
    assert.equal(palavras[1]!.inicio, 2.1);
  });

  it('palavra que atravessa a pausa perde a sobra pequena', () => {
    const { palavras } = realinharPalavras([palavra('motion', 1.15, 2.4)], pausas);
    assert.equal(palavras[0]!.inicio, 2.0);
    assert.equal(palavras[0]!.fim, 2.4);
  });

  it('palavra inteira (ou quase) dentro da pausa fica como está e é contada', () => {
    const inteira = realinharPalavras([palavra('ok', 0.8, 1.0), palavra('perdida', 1.3, 1.7)], pausas);
    assert.deepEqual([inteira.palavras[1]!.inicio, inteira.palavras[1]!.fim], [1.3, 1.7]);
    assert.equal(inteira.resumo.dentroDePausa, 1);
    // "quase": aparar deixaria 0,1 s (< 40% de 0,85 s) → não mexe.
    const quase = realinharPalavras([palavra('quase', 1.1, 1.95)], pausas);
    assert.deepEqual([quase.palavras[0]!.inicio, quase.palavras[0]!.fim], [1.1, 1.95]);
    assert.equal(quase.resumo.dentroDePausa, 1);
  });

  it('sem pausas ou sem palavras não muda nada', () => {
    assert.deepEqual(realinharPalavras([], pausas).palavras, []);
    const p = [palavra('a', 0.1, 0.2)];
    assert.deepEqual(realinharPalavras(p, []).palavras, p);
  });

  it('com silêncios medidos de uma envoltória sintética', () => {
    const env = envoltoriaSintetica(3, [
      [0.5, 1.2, -20],
      [2.0, 2.6, -20],
    ]);
    const { silencios } = detectarSilencios(env);
    const { palavras } = realinharPalavras([palavra('bom', 0.3, 0.7), palavra('dia', 0.7, 1.4), palavra('gente', 1.85, 2.5)], silencios);
    assert.deepEqual(palavras.map((p) => [p.inicio, p.fim]), [[0.5, 0.7], [0.7, 1.2], [2.0, 2.6]]);
  });
});

// ------------------------------------------------------------------ integração

describe('seueditor transcrever (integração)', { skip: PULAR }, () => {
  const pasta = mkdtempSync(join(tmpdir(), 'seueditor-t07-'));
  after(() => rmSync(pasta, { recursive: true, force: true }));
  const env = { ...process.env, SEUEDITOR_PASTA: pasta };

  function cli(...args: string[]) {
    const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { env, encoding: 'utf8', timeout: 300_000 });
    return { codigo: r.status, envelope: JSON.parse(r.stdout.trim().split('\n').pop()!) as Envelope<Record<string, unknown>> };
  }

  it('transcreve um vídeo sintético e grava transcricoes/, o índice e o projeto.json', async () => {
    // Vertical curto: 0,5 s de silêncio, 1 s de tom, 1 s de silêncio (o encanamento é o que importa).
    const video = join(pasta, 'sintetico.mp4');
    const r = await executarBinario('ffmpeg', [
      '-nostdin', '-hide_banner', '-loglevel', 'error', '-y',
      '-f', 'lavfi', '-i', 'color=c=gray:s=270x480:r=30:d=2.5',
      '-f', 'lavfi', '-i', "aevalsrc='if(between(t,0.5,1.5),0.3*sin(2*PI*300*t),0)':s=48000:d=2.5",
      '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', video,
    ]);
    assert.equal(r.codigo, 0, r.stderr);
    assert.equal(cli('receber', video, '--projeto', 'teste t07').codigo, 0);
    assert.equal(cli('normalizar', '--projeto', 'teste t07').codigo, 0);

    const t = cli('transcrever', '--projeto', 'teste t07', '--idioma', 'pt');
    assert.equal(t.codigo, 0, JSON.stringify(t.envelope.erros));
    const dados = t.envelope.dados as { pasta: string; indice: string; clipes: { id: string; estado: string; idioma: string }[] };
    assert.equal(dados.clipes[0]!.estado, 'pronto');
    assert.equal(dados.clipes[0]!.idioma, 'pt');

    const arquivo = JSON.parse(readFileSync(join(dados.pasta, 'transcricoes', 'clipe-01.json'), 'utf8')) as TranscricaoClipe;
    assert.equal(arquivo.clipe, 'clipe-01');
    assert.equal(arquivo.idioma, 'pt');
    assert.ok(Array.isArray(arquivo.palavras) && Array.isArray(arquivo.segmentos));
    assert.ok(Math.abs(arquivo.duracaoS - 2.5) < 0.1);
    // Silêncio inicial e final detectados na envoltória.
    assert.ok(arquivo.silencios.some((s) => s.inicio === 0 && Math.abs(s.fim - 0.5) < 0.05), JSON.stringify(arquivo.silencios));
    assert.ok(existsSync(join(dados.pasta, 'trabalho', 'transcricao', 'clipe-01.wav')));
    assert.ok(existsSync(dados.indice));

    const projeto = JSON.parse(readFileSync(join(dados.pasta, 'projeto.json'), 'utf8')) as Projeto;
    const info = projeto.clipes[0]!.transcricao!;
    assert.equal(info.estado, 'pronto');
    assert.equal(info.caminho, 'transcricoes/clipe-01.json');
    assert.equal(info.opcoes!.idioma, 'pt');
    assert.ok(typeof info.tempoS === 'number');

    // Segunda execução: já pronto.
    const de_novo = cli('transcrever', '--projeto', 'teste t07', '--idioma', 'pt');
    assert.equal((de_novo.envelope.dados as typeof dados).clipes[0]!.estado, 'ja-pronto');
  });

  it('erros de uso: projeto ausente, idioma inválido, opções conflitantes', () => {
    assert.equal(cli('transcrever').codigo, 2);
    const idioma = cli('transcrever', '--projeto', 'teste t07', '--idioma', 'português');
    assert.equal(idioma.codigo, 2);
    assert.equal(idioma.envelope.erros[0]!.codigo, 'idioma-invalido');
    assert.equal(cli('transcrever', '--projeto', 'teste t07', '--realinhar', '--sem-realinhar').codigo, 2);
  });
});
