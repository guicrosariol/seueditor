// V01: ferramenta de referências (ferramentas/referencia.ts).
//
// Funções puras com dados feitos à mão e, com o ffmpeg do motor, um vídeo
// sintético de 6 s com cortes conhecidos (1,5 s, 3,2 s e 5,0 s; o primeiro
// trecho tem movimento, para provar que movimento não vira corte) e cliques
// conhecidos (0,7 / 2,1 / 2,9 / 4,4 / 5,6 s) sobre um tom grave constante,
// mais um tom que entra devagar (3,5–4,0 s), que não pode virar transiente.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  agitacaoPorSegundo,
  analisarReferencia,
  detectarCortes,
  detectarEventos,
  detectarTransientes,
  interpretarScdet,
  trechosAgitados,
  type Analise,
} from '../ferramentas/referencia.ts';
import { binarioDisponivel, executarBinario, pastaMotor } from '../pacote/scripts/motor.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const TEM_FFMPEG = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe');
const PULAR = TEM_FFMPEG ? false : `sem ffmpeg/ffprobe em ${pastaMotor()}/runtime (defina SEUEDITOR_MOTOR).`;

const CORTES = [1.5, 3.2, 5.0];
const CLIQUES = [0.7, 2.1, 2.9, 4.4, 5.6];

describe('referencia: funções puras', () => {
  it('lê a saída do scdet', () => {
    const q = interpretarScdet('frame:0 pts:0 pts_time:0\nlavfi.scd.mafd=0.000\nlavfi.scd.score=0.000\nframe:1 pts:512 pts_time:0.0333\nlavfi.scd.mafd=40.5\nlavfi.scd.score=38.2\n');
    assert.deepEqual(q, [
      { t: 0, mafd: 0, score: 0 },
      { t: 0.0333, mafd: 40.5, score: 38.2 },
    ]);
  });

  it('detecta eventos acima do limiar e funde os próximos (fica o maior)', () => {
    const q = [0, 0.1, 0.2, 0.3, 0.4, 1.0, 1.1].map((t, i) => ({ t, mafd: 0, score: [50, 1, 12, 30, 2, 11, 3][i]! }));
    // O primeiro quadro nunca é corte; 0,2 e 0,3 se fundem (fica 0,3).
    assert.deepEqual(detectarEventos(q, 10, 0.2), [
      { t: 0.3, score: 30 },
      { t: 1, score: 11 },
    ]);
  });

  it('corte é um salto de mafd sobre o movimento do trecho, não o movimento em si', () => {
    // 0–1 s: movimento constante alto (mafd 9) não é corte; 1,5 s: salto para 30; 1,6 s: rebote, fundido.
    const q = Array.from({ length: 90 }, (_, i) => ({ t: i / 30, mafd: i < 30 ? 9 : i === 45 ? 30 : i === 48 ? 20 : i === 70 ? 7 : 1, score: 0 }));
    assert.deepEqual(detectarCortes(q), [{ t: 1.5, score: 30 }]);
  });

  it('agitação por segundo e trechos mais agitados sem sobreposição', () => {
    const q = Array.from({ length: 100 }, (_, i) => ({ t: i / 10, mafd: i >= 40 && i < 70 ? 10 : 1, score: 0 }));
    const a = agitacaoPorSegundo(q, 10);
    assert.equal(a.length, 10);
    assert.equal(a[5], 10);
    assert.equal(a[0], 1);
    const tr = trechosAgitados(a, 3, 2);
    assert.deepEqual(tr[0], { inicioS: 0, fimS: 3, agitacao: 1 });
    assert.deepEqual(tr[1], { inicioS: 4, fimS: 7, agitacao: 10 });
  });

  it('acha cliques num PCM sintético e ignora tom constante e subida lenta', () => {
    const taxa = 48000;
    const pcm = new Float32Array(taxa * 3);
    for (let i = 0; i < pcm.length; i++) {
      const t = i / taxa;
      let x = 0.05 * Math.sin(2 * Math.PI * 200 * t);
      x += 0.2 * Math.min(1, Math.max(0, (t - 1.5) / 0.5)) * Math.sin(2 * Math.PI * 1000 * t);
      for (const c of [0.5, 2.5]) if (t >= c) x += 0.6 * Math.exp(-(t - c) * 300) * Math.sin(2 * Math.PI * 3000 * (t - c));
      pcm[i] = x;
    }
    const tr = detectarTransientes(pcm, taxa);
    assert.equal(tr.length, 2, JSON.stringify(tr));
    assert.ok(Math.abs(tr[0]!.t - 0.5) < 0.012);
    assert.ok(Math.abs(tr[1]!.t - 2.5) < 0.012);
  });
});

describe('referencia: vídeo sintético', { skip: PULAR }, () => {
  let tmp = '';
  let video = '';
  let a: Analise;

  before(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'seueditor-referencia-teste-'));
    video = join(tmp, 'sintetico.mp4');
    const v = [
      'testsrc2=s=360x640:r=30:d=1.5',
      'color=c=0xF0A030:s=360x640:r=30:d=1.7',
      'color=c=0x203080:s=360x640:r=30:d=1.8',
      'color=c=0xE0E0E0:s=360x640:r=30:d=1.0',
    ];
    const cliques = CLIQUES.map((c) => `0.6*gte(t\\,${c})*exp(-max(t-${c}\\,0)*300)*sin(2*PI*3000*(t-${c}))`).join('+');
    const audio = `aevalsrc='0.05*sin(2*PI*200*t)+0.15*clip((t-3.5)/0.5\\,0\\,1)*sin(2*PI*1000*t)+${cliques}':s=48000:d=6`;
    const filtro = v.map((s, i) => `${s},format=yuv420p[v${i}]`).join(';') + `;${v.map((_, i) => `[v${i}]`).join('')}concat=n=${v.length}:v=1:a=0[v]`;
    const r = await executarBinario('ffmpeg', [
      '-hide_banner', '-nostdin', '-y', '-v', 'error',
      '-filter_complex', filtro,
      '-f', 'lavfi', '-i', audio,
      '-map', '[v]', '-map', '0:a', '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '30', '-c:a', 'aac', '-b:a', '192k', '-shortest', video,
    ]);
    assert.equal(r.codigo, 0, r.stderr);
    a = (await analisarReferencia(video, { saida: join(tmp, 'saida'), id: 'sintetico' })).dados;
  });

  after(() => rmSync(tmp, { recursive: true, force: true }));

  it('acha os 3 cortes (±1 quadro) e nenhum no trecho com movimento', () => {
    assert.equal(a.cortes.total, CORTES.length, JSON.stringify(a.cortes.lista));
    for (const [i, c] of CORTES.entries()) assert.ok(Math.abs(a.cortes.lista[i]!.t - c) <= 0.034, `corte ${c}: ${a.cortes.lista[i]!.t}`);
  });

  it('acha os 5 cliques (±15 ms) e não acha a subida lenta', () => {
    const t = a.transientes!;
    assert.equal(t.total, CLIQUES.length, JSON.stringify(t.lista));
    // O AAC adiciona um atraso de alguns ms; a tolerância cobre.
    for (const [i, c] of CLIQUES.entries()) assert.ok(Math.abs(t.lista[i]!.t - c) <= 0.015, `clique ${c}: ${t.lista[i]!.t}`);
    assert.equal(t.porMinuto, 50);
  });

  it('mede a loudness e gera folhas, cortes e espectrograma', () => {
    assert.ok(a.loudness && Number.isFinite(a.loudness.integradoLufs) && Number.isFinite(a.loudness.picoDbtp));
    assert.equal(a.arquivos.folhas.length, 1);
    assert.equal(a.arquivos.densas.length, 2); // 6 s comportam só 2 janelas de 3 s sem sobreposição
    assert.equal(a.arquivos.cortes.length, 1);
    for (const f of [...a.arquivos.folhas, ...a.arquivos.densas, ...a.arquivos.cortes, a.arquivos.espectrograma!, a.arquivos.analise]) assert.ok(existsSync(f), f);
  });

  it('a CLI devolve o envelope --json', () => {
    const r = spawnSync(process.execPath, [join(RAIZ, 'ferramentas', 'referencia.ts'), video, '--saida', join(tmp, 'cli'), '--sem-folhas', '--json'], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stderr);
    const env = JSON.parse(r.stdout);
    assert.equal(env.ok, true);
    assert.deepEqual(env.erros, []);
    assert.equal(env.dados.cortes.total, 3);
    const ruim = spawnSync(process.execPath, [join(RAIZ, 'ferramentas', 'referencia.ts'), join(tmp, 'nao-existe.mp4'), '--json'], { encoding: 'utf8' });
    assert.notEqual(ruim.status, 0);
    const envRuim = JSON.parse(ruim.stdout);
    assert.equal(envRuim.ok, false);
    assert.equal(envRuim.erros[0].codigo, 'arquivo-ausente');
  });
});

describe('referencia: índice de técnicas', () => {
  const catalogo = `<!-- catalogo:inicio -->
| id | Técnica | Classificação | Ticket |
| --- | --- | --- | --- |
| \`a\` | Técnica A | bloco novo | V08 |
| \`b\` | Técnica B | bloco existente (\`x\`) | V02 |
| \`c\` | Técnica C | cena sob medida | V10 |
| \`g\` | Gravada | gravação | V14 |
<!-- catalogo:fim -->`;
  const ficha = (estilo: string, linhas: string[]) => `# X\n\n**Estilo:** ${estilo}\n**Duração:** 30,0 s\n\n| # | Início–fim (s) | O que aparece | Camada | Técnicas | Classificação |\n| ---: | --- | --- | --- | --- | --- |\n${linhas.join('\n')}\n\nfim\n`;

  it('lê ficha e catálogo, conta eventos e ordena com as transversais primeiro', async () => {
    const { lerFicha, lerCatalogo, montarIndice, prioridade, tabelaContagem, trocarMarcadores } = await import('../ferramentas/referencia-indice.ts');
    const f1 = lerFicha(ficha('Um', ['| 1 | 0–1 | x | gráfico | `a`, `b` | — |', '| 2 | 1–2 | x | pessoa | `g` | — |', '| 3 | 2–3 | x | texto | `c` | — |']), 'R1');
    const f2 = lerFicha(ficha('Dois', ['| 1 | 0–1 | x | texto | `a` | — |', '| 2 | 1–2 | x | — | não classificado | — |', '| 3 | 2–3 | x | gráfico | `c`, `c` | — |']), 'R2');
    assert.equal(f1.estilo, 'Um');
    assert.equal(f1.duracaoS, 30);
    assert.equal(f2.eventos.length, 3);
    assert.equal(f2.eventos.filter((e) => e.classificado).length, 2);
    const cat = lerCatalogo(catalogo);
    assert.equal(cat.length, 4);
    const { linhas, desconhecidos } = montarIndice([f1, f2], cat);
    assert.deepEqual(desconhecidos, []);
    // a e c: 2 estilos; b e g: 1. Entre a e c, a ganha por ordem alfabética (mesmo nº de ocorrências: c conta 1 por evento).
    assert.deepEqual(linhas.map((l) => l.id), ['a', 'c', 'b', 'g']);
    assert.deepEqual(linhas[0]!.estilos, ['Dois', 'Um']);
    // A prioridade tira o que já existe (b) e a gravação (g).
    assert.deepEqual(prioridade(linhas).map((l) => l.id), ['a', 'c']);
    assert.match(tabelaContagem([f1, f2]), /\*\*6\*\* \| \*\*5\*\* \| \*\*83%\*\*/);
    assert.equal(trocarMarcadores('a <!-- x:inicio -->velho<!-- x:fim --> b', 'x', 'novo'), 'a <!-- x:inicio -->\nnovo\n<!-- x:fim --> b');
  });

  it('o banco do repositório está consistente: todas as técnicas no catálogo e ≥ 90% dos eventos classificados', async () => {
    const { gerarIndice } = await import('../ferramentas/referencia-indice.ts');
    const r = gerarIndice(join(RAIZ, 'docs', 'v2', 'referencias'), false);
    assert.deepEqual(r.desconhecidos, []);
    assert.ok(r.fichas.length >= 5);
    const total = r.fichas.reduce((s, f) => s + f.eventos.length, 0);
    const cls = r.fichas.reduce((s, f) => s + f.eventos.filter((e) => e.classificado).length, 0);
    assert.ok(cls / total >= 0.9, `${cls}/${total}`);
  });
});
