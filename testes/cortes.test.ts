// T08: decupagem técnica e cortes.
//
// Unidades com sinais e transcrições sintéticas: mapa de tempo (ida e volta,
// vários clipes, bordas exatas, tempo dentro de corte), silêncio com respiro,
// silencio_min_ms maior ⇒ menos cortes, retake, tropeço, pausa dramática,
// fala não transcrita, merge do aprendizado.md. Integração: `cortes sugerir`,
// `decidir` e `timeline` num projeto sintético (WAV gerado aqui, sem motor).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lerAjustesCortes, mesclarCortes, type ParametrosCortes } from '../pacote/scripts/aprendizado.ts';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { compararPalavras, filtroConcat } from '../pacote/scripts/conferencia-cortes.ts';
import {
  FPS_TIMELINE,
  analisarClipe,
  ancorarPalavras,
  corteManual,
  decisoesNaoUsadas,
  escolherPonto,
  intervaloRemovido,
  montarTimeline,
  nivelEm,
  normalizarPalavra,
  numerarCandidatos,
  paraEditado,
  paraOriginal,
  sugerirCortesClipe,
  type ArquivoCortes,
  type Candidato,
  type Timeline,
} from '../pacote/scripts/cortes.ts';
import { detectarSilencios, envoltoriaRms, type Envoltoria, type Palavra, type TranscricaoClipe } from '../pacote/scripts/transcricao.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const TAXA = 16_000;

const PADRAO: ParametrosCortes = {
  silencio_min_ms: 400,
  respiro_ms: 120,
  manter_ultima_tentativa: true,
  remover_tropecos: true,
  preservar_pausa_dramatica: true,
  pausa_dramatica_max_ms: 700,
};

// ------------------------------------------------------------------ sinais sintéticos

/** Tom de 220 Hz nos trechos de fala; ruído leve (≈ -80 dBFS) no resto. */
function sinal(fala: [number, number][], dur: number): Int16Array {
  const n = Math.round(dur * TAXA);
  const a = new Int16Array(n);
  let semente = 12345;
  for (let i = 0; i < n; i++) {
    semente = (semente * 1103515245 + 12345) & 0x7fffffff;
    const t = i / TAXA;
    const voz = fala.some(([x, y]) => t >= x && t < y);
    a[i] = voz ? Math.round(Math.sin(2 * Math.PI * 220 * t) * 9000) : Math.round(((semente / 0x7fffffff) - 0.5) * 6);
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

type PalavraSint = [texto: string, inicio: number, fim: number, confianca?: number];

/** Transcrição + envoltória coerentes: as palavras definem onde há "fala". */
function clipe(id: string, palavras: PalavraSint[], dur: number, falaExtra: [number, number][] = []) {
  const fala: [number, number][] = [...palavras.map(([, a, b]) => [a, b] as [number, number]), ...falaExtra];
  const amostras = sinal(fala, dur);
  const env = envoltoriaRms(amostras, TAXA);
  const analise = detectarSilencios(env);
  const t: TranscricaoClipe = {
    versao: 1, clipe: id, idioma: 'pt', duracaoS: dur, modelo: 'teste', realinhado: true, realinhamento: null, limiarBaixaConfianca: 0.5,
    palavras: palavras.map(([texto, inicio, fim, confianca]): Palavra => ({
      texto, inicio, fim, confianca: confianca ?? 0.95, segmento: 0, ...(confianca !== undefined && confianca < 0.5 ? { baixaConfianca: true as const } : {}),
    })),
    segmentos: [], silencios: analise.silencios, ruido: { pisoDb: analise.pisoDb, limiarDb: analise.limiarDb }, geradoEm: new Date(0).toISOString(),
  };
  return { t, env, amostras };
}

function sugerir(c: ReturnType<typeof clipe>, p: ParametrosCortes = PADRAO): { cands: Candidato[]; a: ReturnType<typeof analisarClipe> } {
  const a = analisarClipe(c.t, c.env);
  const cands = numerarCandidatos(sugerirCortesClipe(c.t, a, c.env, p), new Map([[c.t.clipe, 1]]));
  return { cands, a };
}

function timelineDe(cs: ReturnType<typeof clipe>[], p: ParametrosCortes = PADRAO): Timeline {
  const todos: Candidato[] = [];
  const entrada = cs.map((c, i) => {
    const a = analisarClipe(c.t, c.env);
    todos.push(...sugerirCortesClipe(c.t, a, c.env, p).map((x) => ({ ...x, id: '', decisao: null })));
    return { clipe: c.t.clipe, ordem: i + 1, duracaoS: c.t.duracaoS, duracaoUtilS: a.duracaoUtilS, palavras: c.t.palavras, palavrasAncoradas: a.palavrasAncoradas.map((x) => [x.inicio, x.fim] as [number, number]) };
  });
  const cands = numerarCandidatos(todos, new Map(cs.map((c, i) => [c.t.clipe, i + 1])));
  return montarTimeline({ projeto: 'teste', clipes: entrada, candidatos: cands });
}

const perto = (a: number, b: number, tol = 1e-6) => Math.abs(a - b) <= tol;

// ------------------------------------------------------------------ mapa de tempo

describe('mapa de tempo', () => {
  // Dois clipes com cortes conhecidos (sem análise de áudio).
  const cand = (id: string, clipe: string, inicio: number, fim: number): Candidato => ({
    id, tipo: 'silencio', clipe, inicio, fim, corte: { inicio, fim }, texto: '', palavras: null, sugestao: 'cortar', motivo: '', semantico: false, bordasSeguras: true, decisao: null,
  });
  const tl = montarTimeline({
    projeto: 'mapa',
    clipes: [
      { clipe: 'clipe-02', ordem: 2, duracaoS: 4, duracaoUtilS: 4, palavras: [], palavrasAncoradas: [] },
      { clipe: 'clipe-01', ordem: 1, duracaoS: 10.01, duracaoUtilS: 10, palavras: [], palavrasAncoradas: [] },
    ],
    candidatos: [cand('a', 'clipe-01', 0, 1), cand('b', 'clipe-01', 3, 5), cand('c', 'clipe-02', 2, 2.5), cand('d', 'clipe-01', 9, 10)],
  });

  it('une os clipes na ordem de envio e soma as durações', () => {
    assert.deepEqual(tl.trechos.map((t) => [t.clipe, t.inicio, t.fim, t.editadoInicio, t.editadoFim]), [
      ['clipe-01', 1, 3, 0, 2],
      ['clipe-01', 5, 9, 2, 6],
      ['clipe-02', 0, 2, 6, 8],
      ['clipe-02', 2.5, 4, 8, 9.5],
    ]);
    assert.equal(tl.duracaoS, 9.5);
    assert.deepEqual(tl.juncoes.map((j) => [j.t, j.tipo]), [[2, 'corte'], [6, 'clipe'], [8, 'corte']]);
    for (const t of tl.trechos) assert.equal(t.quadros[1] - t.quadros[0], Math.round((t.fim - t.inicio) * FPS_TIMELINE));
  });

  it('ida e volta em qualquer tempo mantido', () => {
    for (const tr of tl.trechos) {
      for (let k = 0; k <= 20; k++) {
        const t = tr.inicio + ((tr.fim - tr.inicio) * k) / 20;
        const ed = paraEditado(tl, tr.clipe, t);
        assert.notEqual(ed, null);
        const lado = k === 20 ? 'fim' : 'inicio';
        const volta = paraOriginal(tl, ed!, { lado });
        assert.equal(volta?.clipe, tr.clipe);
        assert.ok(perto(volta!.t, t), `${tr.clipe} ${t} → ${ed} → ${volta?.t}`);
      }
    }
    // E do editado para o original e de volta.
    for (let e = 0; e <= 9.5; e += 0.05) {
      const o = paraOriginal(tl, e)!;
      assert.ok(perto(paraEditado(tl, o.clipe, o.t)!, e, 1e-5));
    }
  });

  it('bordas exatas: início do trecho, junção semiaberta e fim da edição', () => {
    assert.equal(paraEditado(tl, 'clipe-01', 1), 0);
    assert.equal(paraEditado(tl, 'clipe-01', 3), 2);
    assert.equal(paraEditado(tl, 'clipe-01', 5), 2);
    assert.deepEqual(paraOriginal(tl, 2), { clipe: 'clipe-01', t: 5 });
    assert.deepEqual(paraOriginal(tl, 2, { lado: 'fim' }), { clipe: 'clipe-01', t: 3 });
    assert.deepEqual(paraOriginal(tl, 6), { clipe: 'clipe-02', t: 0 });
    assert.deepEqual(paraOriginal(tl, 6, { lado: 'fim' }), { clipe: 'clipe-01', t: 9 });
    assert.deepEqual(paraOriginal(tl, 9.5), { clipe: 'clipe-02', t: 4 });
    assert.equal(paraOriginal(tl, 9.6), null);
    assert.equal(paraOriginal(tl, -0.1), null);
  });

  it('tempo dentro de corte: null ou encaixe', () => {
    assert.equal(paraEditado(tl, 'clipe-01', 0.5), null);
    assert.equal(paraEditado(tl, 'clipe-01', 4), null);
    assert.equal(paraEditado(tl, 'clipe-01', 3.5, { encaixar: 'proximo' }), 2);
    assert.equal(paraEditado(tl, 'clipe-01', 3.4, { encaixar: 'anterior' }), 2);
    assert.equal(paraEditado(tl, 'clipe-01', 9.5, { encaixar: 'proximo' }), 6);
    assert.equal(paraEditado(tl, 'clipe-01', 9.5, { encaixar: 'seguinte' }), 6); // não há trecho depois no clipe
    assert.equal(paraEditado(tl, 'clipe-01', 0.2, { encaixar: 'proximo' }), 0);
    assert.equal(paraEditado(tl, 'clipe-02', 2.3, { encaixar: 'seguinte' }), 8);
    assert.equal(paraEditado(tl, 'clipe-09', 1), null);
  });
});

// ------------------------------------------------------------------ silêncios

describe('silêncios com respiro', () => {
  const c = clipe('clipe-01', [['Olá', 0.5, 1.5], ['gente', 2.5, 3.5], ['café', 3.8, 4.5], ['quente', 5.2, 6]], 6.5);

  it('corta só pausas acima do limite, com respiro e bordas em silêncio', () => {
    const { cands, a } = sugerir(c);
    const sil = cands.filter((x) => x.tipo === 'silencio');
    // Início (0,5 s), 1,0 s, 0,7 s e fim (0,5 s); a pausa de 0,3 s fica.
    assert.equal(sil.length, 4);
    const meio = sil.find((x) => x.inicio > 1 && x.inicio < 2)!;
    assert.ok(meio.corte.inicio >= 1.5 + 0.12 - 1e-6 && meio.corte.inicio <= 1.5 + 0.12 + 0.05 + 1 / 30, `saída ${meio.corte.inicio}`);
    assert.ok(meio.corte.fim <= 2.5 - 0.12 + 1e-6 && meio.corte.fim >= 2.5 - 0.12 - 0.05 - 1 / 30, `entrada ${meio.corte.fim}`);
    for (const x of sil) {
      assert.ok(x.bordasSeguras);
      for (const t of [x.corte.inicio, x.corte.fim]) {
        assert.ok(Math.abs(t * 30 - Math.round(t * 30)) < 1e-4, 'borda na grade de quadros');
        if (t > 0 && t < a.duracaoUtilS) assert.ok(nivelEm(c.env, t) < a.limiarDb);
      }
    }
    assert.ok(!sil.some((x) => x.inicio > 3.4 && x.fim < 3.9), 'pausa de 0,3 s não é cortada');
    const inicio = sil.find((x) => x.inicio === 0)!;
    assert.equal(inicio.corte.inicio, 0);
  });

  it('palavras mantidas não atravessam corte e a transcrição remapeada fica em ordem', () => {
    const tl = timelineDe([c]);
    assert.equal(tl.transcricao.cortadasNoMeio.length, 0);
    assert.equal(tl.transcricao.palavras.length, 4);
    const ws = tl.transcricao.palavras;
    for (let i = 1; i < ws.length; i++) assert.ok(ws[i]!.inicio >= ws[i - 1]!.fim - 1e-6);
    // A pausa cortada vira ~2 × respiro.
    assert.ok(perto(ws[1]!.inicio - ws[0]!.fim, 0.24, 0.12), `pausa ${ws[1]!.inicio - ws[0]!.fim}`);
  });

  it('silencio_min_ms maior ⇒ menos cortes e timeline mais longa', () => {
    const c2 = clipe('clipe-01', [['um', 0.2, 1], ['dois', 1.45, 2.2], ['três', 2.9, 3.6], ['quatro', 4.8, 5.5]], 5.8);
    const r = [400, 600, 1000].map((ms) => {
      const tl = timelineDe([c2], { ...PADRAO, silencio_min_ms: ms });
      return { ms, cortes: tl.clipes[0]!.removidos.length, dur: tl.duracaoS };
    });
    // Pausas internas de 0,45, 0,7 e 1,2 s (+ início e fim, sempre aparados).
    assert.deepEqual(r.map((x) => x.cortes), [5, 4, 3]);
    assert.ok(r[0]!.dur < r[1]!.dur && r[1]!.dur < r[2]!.dur, JSON.stringify(r));
  });
});

// ------------------------------------------------------------------ candidatos semânticos

describe('retakes', () => {
  it('n-grama repetido depois de pausa: corta a 1ª tentativa e fica a última', () => {
    const c = clipe('clipe-01', [
      ['A', 0.3, 0.4], ['gente', 0.4, 0.7], ['derrubou', 0.7, 1.2],
      ['a', 1.9, 2.0], ['gente', 2.0, 2.3], ['derrubou', 2.3, 2.8], ['a', 2.8, 2.9], ['parede.', 2.9, 3.4],
    ], 3.8);
    const { cands } = sugerir(c);
    const rt = cands.filter((x) => x.tipo === 'retake');
    assert.equal(rt.length, 1);
    assert.equal(rt[0]!.texto, 'A gente derrubou');
    assert.equal(rt[0]!.sugestao, 'cortar');
    assert.ok(rt[0]!.bordasSeguras);
    assert.match(rt[0]!.mantida!.texto, /^a gente derrubou a parede/);
    const tl = timelineDe([c]);
    assert.deepEqual(tl.transcricao.palavras.map((p) => p.texto), ['a', 'gente', 'derrubou', 'a', 'parede.']);
    assert.equal(tl.transcricao.removidas.length, 3);
  });

  it('palavra cortada e retomada ("pre-" / "precisava")', () => {
    const c = clipe('clipe-01', [['Ele', 0.3, 0.6], ['pre', 0.6, 0.8], ['precisava', 1.4, 2.0], ['de', 2.0, 2.1], ['30.', 2.1, 2.6]], 3);
    const rt = sugerir(c).cands.filter((x) => x.tipo === 'retake');
    assert.equal(rt.length, 1);
    assert.equal(rt[0]!.texto, 'pre');
  });

  it('repetição normalizada (acento, pontuação, caixa) e início de frase repetido', () => {
    const c = clipe('clipe-01', [
      ['Então', 0.2, 0.5], ['você', 0.5, 0.8], ['não', 0.8, 1.0], ['vai...', 1.0, 1.3],
      ['então,', 2.0, 2.3], ['Você', 2.3, 2.6], ['não', 2.6, 2.8], ['vai', 2.8, 3.0], ['acreditar.', 3.0, 3.6],
    ], 4);
    const rt = sugerir(c).cands.filter((x) => x.tipo === 'retake');
    assert.equal(rt.length, 1);
    assert.equal(rt[0]!.palavras?.join(), '0,3');
  });

  it('sem falso positivo: frase que retoma um tema longe, nem palavra repetida após ponto final', () => {
    const c = clipe('clipe-01', [
      ['Piso', 0.2, 0.5], ['único', 0.5, 0.8], ['em', 0.8, 0.9], ['todo', 0.9, 1.1], ['apartamento,', 1.1, 1.7], ['marcenaria', 1.7, 2.2],
      ['até', 2.2, 2.4], ['o', 2.4, 2.5], ['teto', 2.5, 2.8], ['e', 2.8, 2.9], ['iluminação', 2.9, 3.4], ['indireta.', 3.4, 4.0],
      ['O', 4.6, 4.7], ['piso', 4.7, 5.0], ['único', 5.0, 5.3], ['fez', 5.3, 5.5], ['diferença.', 5.5, 6.1],
      ['Ambiente', 6.6, 7.1], ['só.', 7.1, 7.4], ['Só', 8.2, 8.4], ['isso.', 8.4, 8.9],
    ], 9.3);
    assert.equal(sugerir(c).cands.filter((x) => x.tipo === 'retake').length, 0);
  });

  it('retake sem pausa segura não é sugerido para cortar', () => {
    // "eu eu" colado, sem vale de energia entre as duas.
    const c = clipe('clipe-01', [['Eu', 0.3, 0.5], ['eu', 0.5, 0.7], ['acho.', 0.7, 1.2]], 1.6);
    const rt = sugerir(c).cands.filter((x) => x.tipo === 'retake');
    assert.equal(rt.length, 1);
    assert.equal(rt[0]!.bordasSeguras, false);
    assert.equal(rt[0]!.sugestao, 'manter');
  });

  it('com manter_ultima_tentativa desligado, sugere manter', () => {
    const c = clipe('clipe-01', [['a', 0.3, 0.4], ['gente', 0.4, 0.7], ['a', 1.4, 1.5], ['gente', 1.5, 1.8], ['foi.', 1.8, 2.2]], 2.6);
    const rt = sugerir(c, { ...PADRAO, manter_ultima_tentativa: false }).cands.filter((x) => x.tipo === 'retake');
    assert.equal(rt[0]!.sugestao, 'manter');
  });
});

describe('tropeços, pausa dramática e fala não transcrita', () => {
  it('muleta isolada entre pausas é tropeço (cortar); "e" sozinho não; baixa confiança isolada fica para o agente', () => {
    const c = clipe('clipe-01', [
      ['Bom,', 0.3, 0.6], ['hoje', 1.3, 1.6], ['eu', 1.6, 1.7], ['vou', 1.7, 1.9], ['falar.', 1.9, 2.4],
      ['é', 3.0, 3.3], ['de', 4.0, 4.1], ['café.', 4.1, 4.6], ['e', 5.2, 5.35], ['tchau', 6.0, 6.3], ['xyz', 7.0, 7.3, 0.3], ['fim.', 8.0, 8.4],
    ], 8.8);
    const tr = sugerir(c).cands.filter((x) => x.tipo === 'tropeco');
    assert.deepEqual(tr.map((x) => [x.texto, x.sugestao]), [['Bom,', 'cortar'], ['é', 'cortar'], ['xyz', 'manter']]);
    const sem = sugerir(c, { ...PADRAO, remover_tropecos: false }).cands.filter((x) => x.tipo === 'tropeco');
    assert.ok(sem.every((x) => x.sugestao === 'manter'));
    const tl = timelineDe([c]);
    assert.deepEqual(tl.transcricao.removidas.map((x) => x.texto), ['Bom,', 'é']);
    assert.equal(tl.transcricao.palavras[0]!.texto, 'hoje');
  });

  it('pausa depois de pergunta é pausa dramática: manter deixa até pausa_dramatica_max_ms', () => {
    const c = clipe('clipe-01', [['Quer', 0.3, 0.6], ['ver?', 0.6, 1.0], ['Olha', 2.2, 2.5], ['só.', 2.5, 3.0]], 3.4);
    const { cands } = sugerir(c);
    const pd = cands.filter((x) => x.tipo === 'pausa-dramatica');
    assert.equal(pd.length, 1);
    assert.equal(pd[0]!.sugestao, 'manter');
    assert.ok(pd[0]!.corteSeManter);
    const tl = timelineDe([c]);
    const ws = tl.transcricao.palavras;
    const pausa = ws[2]!.inicio - ws[1]!.fim;
    assert.ok(pausa > 0.65 && pausa < 0.75 + 1 / 30, `pausa mantida ${pausa}`);
    const cortada = timelineDe([c], { ...PADRAO, preservar_pausa_dramatica: false });
    assert.ok(cortada.duracaoS < tl.duracaoS - 0.4);
  });

  it('virada só conta como última palavra antes da pausa', () => {
    const c = clipe('clipe-01', [['Tudo', 0.3, 0.6], ['certo.', 0.6, 1.0], ['Mas', 2.0, 2.3], ['não.', 2.3, 2.7], ['Só', 3.0, 3.2], ['que', 3.2, 3.4], ['não.', 4.4, 4.8]], 5.2);
    const pd = sugerir(c).cands.filter((x) => x.tipo === 'pausa-dramatica');
    assert.equal(pd.length, 1);
    assert.match(pd[0]!.motivo, /virada "que"/);
  });

  it('energia de fala sem palavra vira "fala não transcrita" (manter)', () => {
    const c = clipe('clipe-01', [['Oi', 0.3, 0.8], ['gente.', 2.2, 2.8]], 3.2, [[1.3, 1.6]]);
    const f = sugerir(c).cands.filter((x) => x.tipo === 'fala-nao-transcrita');
    assert.equal(f.length, 1);
    assert.equal(f[0]!.sugestao, 'manter');
    assert.ok(perto(f[0]!.inicio, 1.3, 0.02) && perto(f[0]!.fim, 1.6, 0.02));
  });

  it('palavra que o whisper pôs dentro da pausa é encaixada na ilha mais coerente', () => {
    const ilhas = [{ inicio: 0, fim: 1 }, { inicio: 2, fim: 3 }];
    // "preço?" termina a pergunta: fica antes da pausa mesmo com tempo no meio dela.
    assert.deepEqual(ancorarPalavras([{ texto: 'E', inicio: 0.5, fim: 0.7 }, { texto: 'preço?', inicio: 1.1, fim: 1.6 }, { texto: 'Mil.', inicio: 2.1, fim: 2.5 }], ilhas), [0, 0, 1]);
    // "Botox" começa frase depois de "?": vai para a ilha seguinte mesmo encostado na anterior (caso do corpus).
    const ilhas2 = [{ inicio: 0, fim: 1 }, { inicio: 1.65, fim: 3 }];
    assert.deepEqual(ancorarPalavras([{ texto: 'médico?', inicio: 0.5, fim: 0.9 }, { texto: 'Botox', inicio: 0.97, fim: 1.43 }, { texto: 'não', inicio: 1.7, fim: 2.0 }], ilhas2), [0, 1, 1]);
  });
});

describe('corte marcado pelo agente', () => {
  // "a explicação [vai apare-] (pausa) vai ser montada": o whisper apagou a 1ª tentativa
  // e pôs "vai ser" antes da pausa. Fala contínua de 0,3 a 1,6 s, pausa, fala de 2,2 a 3,4 s.
  const c = clipe('clipe-01', [['a', 0.3, 0.45], ['explicação', 0.45, 1.0], ['vai', 1.0, 1.3], ['ser', 1.3, 1.6], ['montada.', 2.2, 3.4]], 3.8, [[0.3, 1.6]]);
  const a = analisarClipe(c.t, c.env);

  it('borda pedida dentro da pausa vira borda com respiro; dentro da fala, vale (inseguro sem pausa)', () => {
    const m = corteManual(a, c.env, PADRAO, { inicio: 1.0, fim: 2.0 });
    assert.equal(m.seguro, false); // 1,0 s está no meio da fala contínua
    assert.ok(perto(m.corte.fim, 2.2 - 0.12, 0.06), `entrada ${m.corte.fim}`);
    const s = corteManual(a, c.env, PADRAO, { inicio: 1.7, fim: 2.1 });
    assert.equal(s.seguro, true);
    assert.ok(s.corte.inicio >= 1.6 + 0.12 - 1e-6);
  });

  it('manterPalavras: palavras ancoradas no corte ficam, encaixadas no trecho seguinte', () => {
    const m = corteManual(a, c.env, PADRAO, { inicio: 1.0, fim: 2.0 });
    const base = { tipo: 'retake' as const, clipe: 'clipe-01', inicio: 1, fim: 2, corte: m.corte, texto: '', palavras: null, sugestao: 'cortar' as const, motivo: '', semantico: true, bordasSeguras: false, decisao: { acao: 'cortar' as const, em: '' }, origem: 'agente' as const };
    const entrada = { projeto: 't', clipes: [{ clipe: 'clipe-01', ordem: 1, duracaoS: 3.8, duracaoUtilS: a.duracaoUtilS, palavras: c.t.palavras, palavrasAncoradas: a.palavrasAncoradas.map((x) => [x.inicio, x.fim] as [number, number]) }] };
    const sem = montarTimeline({ ...entrada, candidatos: [{ ...base, id: 'rt-01-m1' }] });
    assert.deepEqual(sem.transcricao.removidas.map((x) => x.texto), ['vai', 'ser']);
    const com = montarTimeline({ ...entrada, candidatos: [{ ...base, id: 'rt-01-m1', manterPalavras: true }] });
    assert.deepEqual(com.transcricao.palavras.map((x) => x.texto), ['a', 'explicação', 'vai', 'ser', 'montada.']);
    assert.equal(com.transcricao.removidas.length, 0);
    const vai = com.transcricao.palavras[2]!;
    assert.equal(vai.deslocada, true);
    assert.ok(perto(vai.inicio, com.trechos[1]!.editadoInicio));
  });
});

// ------------------------------------------------------------------ peças puras diversas

describe('auxiliares', () => {
  it('normalizarPalavra tira acento, pontuação e caixa', () => {
    assert.equal(normalizarPalavra('Você,'), 'voce');
    assert.equal(normalizarPalavra('"Não!"'), 'nao');
  });

  it('escolherPonto prefere a menor energia e só aceita abaixo do limiar', () => {
    const db = new Float64Array(100).fill(-70);
    for (let j = 40; j < 60; j++) db[j] = -20;
    for (let j = 30; j <= 36; j++) db[j] = -80;
    const env: Envoltoria = { db, janelaS: 0.01, duracaoS: 1 };
    const p = escolherPonto(env, -55, 0.3, 0.37, 0.3);
    assert.ok(p.seguro && perto(p.t, 1 / 3, 1e-6));
    const dentro = escolherPonto(env, -55, 0.45, 0.55, 0.45, { inicio: 0.45, fim: 0.55 });
    assert.equal(dentro.seguro, false);
  });

  it('decisão vence a sugestão e pausa dramática mantida remove só o excesso', () => {
    const base: Candidato = { id: 'pd-01-01', tipo: 'pausa-dramatica', clipe: 'c', inicio: 1, fim: 3, corte: { inicio: 1.1, fim: 2.9 }, corteSeManter: { inicio: 1.6, fim: 2.9 }, texto: '', palavras: null, sugestao: 'manter', motivo: '', semantico: true, bordasSeguras: true, decisao: null };
    assert.deepEqual(intervaloRemovido(base), { inicio: 1.6, fim: 2.9 });
    assert.deepEqual(intervaloRemovido({ ...base, decisao: { acao: 'cortar', em: '' } }), { inicio: 1.1, fim: 2.9 });
    assert.equal(intervaloRemovido({ ...base, tipo: 'retake', decisao: { acao: 'manter', em: '' } }), null);
  });

  it('numerarCandidatos reaproveita decisões compatíveis de uma sugestão anterior', () => {
    const c = clipe('clipe-01', [['Bom,', 0.3, 0.6], ['hoje', 1.3, 1.6], ['sim.', 1.6, 2.0]], 2.4);
    const a = analisarClipe(c.t, c.env);
    const brutos = sugerirCortesClipe(c.t, a, c.env, PADRAO);
    const primeira = numerarCandidatos(brutos, new Map([['clipe-01', 1]]));
    const tr = primeira.find((x) => x.tipo === 'tropeco')!;
    tr.decisao = { acao: 'manter', em: 'x', motivo: 'é estilo dela' };
    const segunda = numerarCandidatos(sugerirCortesClipe(c.t, a, c.env, { ...PADRAO, respiro_ms: 100 }), new Map([['clipe-01', 1]]), primeira);
    assert.equal(segunda.find((x) => x.tipo === 'tropeco')!.decisao?.acao, 'manter');
    assert.ok(segunda.filter((x) => x.tipo === 'silencio').every((x) => x.decisao === null));
    // Candidato que some (aqui: sem tropeço) guarda a decisão, que volta quando ele reaparece.
    const semTropeco = numerarCandidatos(brutos.filter((x) => x.tipo !== 'tropeco'), new Map([['clipe-01', 1]]), segunda);
    const guardadas = decisoesNaoUsadas(segunda, semTropeco);
    assert.deepEqual(guardadas.map((g) => [g.tipo, g.decisao?.acao]), [['tropeco', 'manter']]);
    const volta = numerarCandidatos(brutos, new Map([['clipe-01', 1]]), [...semTropeco, ...guardadas]);
    assert.equal(volta.find((x) => x.tipo === 'tropeco')!.decisao?.motivo, 'é estilo dela');
  });

  it('compararPalavras alinha e aponta faltas perto de junção', () => {
    const e = ['um', 'dois', 'três', 'quatro'].map((texto, i) => ({ texto, inicio: i, fim: i + 0.5, clipe: 'c' }));
    const o = [{ texto: 'Um', inicio: 0, fim: 0.5 }, { texto: 'três', inicio: 2.05, fim: 2.5 }, { texto: 'quatro.', inicio: 3, fim: 3.5 }];
    const r = compararPalavras(e, o, [1.2]);
    assert.equal(r.iguais, 3);
    assert.deepEqual(r.diferencas, [{ tipo: 'faltando', esperado: 'dois', t: 1, clipe: 'c', pertoDeJuncao: true }]);
  });

  it('filtroConcat recorta cada trecho com fade e concatena', () => {
    const f = filtroConcat(
      { crossfade_ms: 10, trechos: [
        { indice: 0, clipe: 'a', inicio: 1, fim: 2, editadoInicio: 0, editadoFim: 1, quadros: [30, 60], crossfade_ms: 10 },
        { indice: 1, clipe: 'b', inicio: 0, fim: 0.5, editadoInicio: 1, editadoFim: 1.5, quadros: [0, 15], crossfade_ms: 10 },
      ] },
      new Map([['a', 0], ['b', 1]]),
    );
    assert.match(f, /\[0:a\]atrim=start=1:end=2,asetpts=PTS-STARTPTS,afade=t=in:st=0:d=0\.01,afade=t=out:st=0\.99:d=0\.01\[t0\]/);
    assert.match(f, /\[t0\]\[t1\]concat=n=2:v=0:a=1\[saida\]$/);
  });
});

// ------------------------------------------------------------------ aprendizado.md

describe('aprendizado.md (## Cortes)', () => {
  it('lê chave: valor da seção Cortes, com comentário, e ignora o resto', () => {
    const md = [
      '# Aprendizado', '', '## Legenda', '- silencio_min_ms: 9999', '',
      '## Cortes', 'A Ana prefere cortes menos secos.', '- silencio_min_ms: 600   # pediu em 2026-12-05',
      '- respiro_ms: 150 ms (mais ar)', '- preservar_pausa_dramatica: não', '- `remover_tropecos`: sim',
      '- velocidade: 2', '- pausa_dramatica_max_ms: muito', '', '## Música', '- respiro_ms: 1',
    ].join('\n');
    const { cortes, avisos } = lerAjustesCortes(md);
    assert.deepEqual(cortes, { silencio_min_ms: 600, respiro_ms: 150, preservar_pausa_dramatica: false, remover_tropecos: true });
    assert.deepEqual(avisos.map((a) => a.codigo), ['aprendizado-chave-desconhecida', 'aprendizado-valor-invalido']);
  });

  it('aceita ### Cortes com acento/caixa e vale a última ocorrência', () => {
    const { cortes } = lerAjustesCortes('### CORTES\n- silencio_min_ms: 500\n- silencio_min_ms: 800\n');
    assert.deepEqual(cortes, { silencio_min_ms: 800 });
  });

  it('valor fora da faixa do schema é ignorado', () => {
    const { cortes, avisos } = lerAjustesCortes('## Cortes\n- silencio_min_ms: 50\n');
    assert.deepEqual(cortes, {});
    assert.equal(avisos[0]!.codigo, 'aprendizado-valor-invalido');
  });

  it('mesclarCortes: aprendizado vence o estilo e o respiro é limitado', () => {
    const estilo = { silencio_min_ms: 400, respiro_ms: 120, manter_ultima_tentativa: true, remover_tropecos: true, preservar_pausa_dramatica: true };
    const m = mesclarCortes(estilo, { silencio_min_ms: 1000 });
    assert.equal(m.parametros.silencio_min_ms, 1000);
    assert.equal(m.parametros.pausa_dramatica_max_ms, 700);
    assert.equal(m.origem.silencio_min_ms, 'aprendizado');
    assert.equal(m.origem.respiro_ms, 'estilo');
    assert.equal(m.origem.pausa_dramatica_max_ms, 'padrao');
    const r = mesclarCortes(estilo, { silencio_min_ms: 200, respiro_ms: 150 });
    assert.equal(r.parametros.respiro_ms, 99);
    assert.equal(r.avisos[0]!.codigo, 'respiro-ajustado');
  });
});

// ------------------------------------------------------------------ CLI (projeto sintético)

describe('CLI: cortes sugerir / decidir / timeline', () => {
  const pasta = mkdtempSync(join(tmpdir(), 'seueditor-t08-'));
  after(() => rmSync(pasta, { recursive: true, force: true }));
  const nome = '2026-12-05-cortes';
  const proj = join(pasta, 'projetos', nome);
  const c1 = clipe('clipe-01', [['Bom,', 0.3, 0.6], ['a', 1.4, 1.5], ['gente', 1.5, 1.8], ['a', 2.5, 2.6], ['gente', 2.6, 2.9], ['foi.', 2.9, 3.3], ['Quer', 4.6, 4.9], ['ver?', 4.9, 5.2], ['Olha.', 6.4, 6.9]], 7.4);
  const c2 = clipe('clipe-02', [['Segundo', 0.6, 1.1], ['clipe.', 1.1, 1.6], ['Tchau.', 2.6, 3.1]], 3.5);
  for (const [c, ordem] of [[c1, 1], [c2, 2]] as const) {
    mkdirSync(join(proj, 'transcricoes'), { recursive: true });
    mkdirSync(join(proj, 'trabalho', 'transcricao'), { recursive: true });
    writeFileSync(join(proj, 'transcricoes', `${c.t.clipe}.json`), JSON.stringify(c.t));
    writeFileSync(join(proj, 'trabalho', 'transcricao', `${c.t.clipe}.wav`), wav(c.amostras));
    void ordem;
  }
  const clipeJson = (id: string, ordem: number) => ({
    id, ordem, nomeOriginal: `${id}.mov`, origem: '/x', recebido: { caminho: `recebidos/${id}.mov`, sha256: '', bytes: 0, recebidoEm: '' },
    probe: {}, normalizado: { estado: 'pronto', caminho: `normalizados/${id}.mp4` },
    transcricao: { estado: 'pronto', caminho: `transcricoes/${id}.json`, idioma: 'pt' },
  });
  writeFileSync(join(proj, 'projeto.json'), JSON.stringify({ versao: 1, nome: 'cortes', slug: 'cortes', pasta: nome, criadoEm: '', atualizadoEm: '', clipes: [clipeJson('clipe-02', 2), clipeJson('clipe-01', 1)] }));

  function cli<T>(...args: string[]): Envelope<T> {
    const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { encoding: 'utf8', env: { ...process.env, SEUEDITOR_PASTA: pasta } });
    return JSON.parse(r.stdout) as Envelope<T>;
  }
  const lerCortes = () => JSON.parse(readFileSync(join(proj, 'cortes.json'), 'utf8')) as ArquivoCortes;
  const lerTimeline = () => JSON.parse(readFileSync(join(proj, 'timeline.json'), 'utf8')) as Timeline;

  it('sugerir grava cortes.json com candidatos de todos os tipos esperados', () => {
    const r = cli<{ resumo: Record<string, { candidatos: number }> }>('cortes', 'sugerir', '--projeto', nome);
    assert.equal(r.ok, true, JSON.stringify(r.erros));
    const c = lerCortes();
    assert.deepEqual(c.clipes.map((x) => x.clipe), ['clipe-01', 'clipe-02']);
    const tipos = new Set(c.candidatos.map((x) => x.tipo));
    for (const t of ['silencio', 'tropeco', 'retake', 'pausa-dramatica']) assert.ok(tipos.has(t as never), `falta ${t}`);
    for (const x of c.candidatos) assert.match(x.id, /^(sil|pd|tr|rt|fnt)-0[12]-\d\d$/);
  });

  it('timeline aplica sugestões, avisa pendências e une os clipes na ordem', () => {
    const r = cli<{ duracaoS: number }>('cortes', 'timeline', '--projeto', nome);
    assert.equal(r.ok, true);
    assert.ok(r.avisos.some((a) => a.codigo === 'candidatos-pendentes'));
    const tl = lerTimeline();
    assert.equal(tl.trechos[0]!.clipe, 'clipe-01');
    assert.equal(tl.trechos[tl.trechos.length - 1]!.clipe, 'clipe-02');
    assert.equal(tl.juncoes.filter((j) => j.tipo === 'clipe').length, 1);
    assert.deepEqual(tl.transcricao.palavras.slice(0, 3).map((p) => p.texto), ['a', 'gente', 'foi.']);
    assert.equal(tl.transcricao.cortadasNoMeio.length, 0);
  });

  it('decidir grava a decisão (uma e várias) e a timeline a respeita', () => {
    const c = lerCortes();
    const tr = c.candidatos.find((x) => x.tipo === 'tropeco')!;
    const rt = c.candidatos.find((x) => x.tipo === 'retake')!;
    const r1 = cli('cortes', 'decidir', '--projeto', nome, '--candidato', tr.id, '--acao', 'manter', '--motivo', 'abertura dela');
    assert.equal(r1.ok, true, JSON.stringify(r1.erros));
    const arq = join(pasta, 'decisoes.json');
    writeFileSync(arq, JSON.stringify([{ candidato: rt.id, acao: 'manter' }, ...c.candidatos.filter((x) => x.tipo === 'pausa-dramatica').map((x) => ({ candidato: x.id, acao: 'cortar' }))]));
    assert.equal(cli('cortes', 'decidir', '--projeto', nome, '--arquivo', arq).ok, true);
    const depois = lerCortes();
    assert.equal(depois.candidatos.find((x) => x.id === tr.id)!.decisao?.motivo, 'abertura dela');
    assert.equal(depois.candidatos.find((x) => x.id === rt.id)!.decisao?.acao, 'manter');
    cli('cortes', 'timeline', '--projeto', nome);
    const tl = lerTimeline();
    assert.deepEqual(tl.transcricao.palavras.slice(0, 6).map((p) => p.texto), ['Bom,', 'a', 'gente', 'a', 'gente', 'foi.']);
    assert.equal(tl.contagem.retake.cortados, 0);
    // Erros de uso.
    const ruim = cli('cortes', 'decidir', '--projeto', nome, '--candidato', 'xx-99-99', '--acao', 'cortar');
    assert.equal(ruim.erros[0]!.codigo, 'candidato-inexistente');
    assert.equal(cli('cortes', 'decidir', '--projeto', nome, '--candidato', tr.id, '--acao', 'talvez').erros[0]!.codigo, 'acao-invalida');
  });

  it('aprendizado.md muda silencio_min_ms, preserva decisões e alonga a timeline', () => {
    const antes = lerTimeline().duracaoS;
    writeFileSync(join(pasta, 'aprendizado.md'), '# Aprendizado\n\n## Cortes\n- silencio_min_ms: 1000\n');
    const r = cli<{ parametros: ParametrosCortes; origemParametros: Record<string, string> }>('cortes', 'sugerir', '--projeto', nome);
    assert.equal(r.ok, true);
    assert.equal(r.dados!.parametros.silencio_min_ms, 1000);
    assert.equal(r.dados!.origemParametros.silencio_min_ms, 'aprendizado');
    assert.ok(r.avisos.some((a) => a.codigo === 'decisoes-mantidas'));
    assert.equal(lerCortes().candidatos.find((x) => x.tipo === 'tropeco')!.decisao?.acao, 'manter');
    cli('cortes', 'timeline', '--projeto', nome);
    assert.ok(lerTimeline().duracaoS > antes, `${lerTimeline().duracaoS} > ${antes}`);
    const sem = cli<{ parametros: ParametrosCortes }>('cortes', 'sugerir', '--projeto', nome, '--sem-aprendizado');
    assert.equal(sem.dados!.parametros.silencio_min_ms, 400);
  });

  it('adicionar marca um corte do agente que sobrevive a uma nova sugestão', () => {
    const r = cli<{ candidato: Candidato }>('cortes', 'adicionar', '--projeto', nome, '--clipe', 'clipe-02', '--inicio', '1.8', '--fim', '2.4', '--tipo', 'tropeco', '--motivo', 'pausa com estalo');
    assert.equal(r.ok, true, JSON.stringify(r.erros));
    assert.equal(r.dados!.candidato.id, 'tr-02-m1');
    assert.equal(r.dados!.candidato.decisao?.acao, 'cortar');
    assert.equal(cli('cortes', 'adicionar', '--projeto', nome, '--clipe', 'clipe-02', '--inicio', '1', '--fim', '2').erros[0]!.codigo, 'argumento-ausente');
    assert.equal(cli('cortes', 'adicionar', '--projeto', nome, '--clipe', 'clipe-09', '--inicio', '1', '--fim', '2', '--motivo', 'x').erros[0]!.codigo, 'clipe-inexistente');
    cli('cortes', 'sugerir', '--projeto', nome);
    const c = lerCortes().candidatos.find((x) => x.id === 'tr-02-m1');
    assert.equal(c?.origem, 'agente');
    assert.equal(c?.motivo, 'pausa com estalo');
  });

  it('erros: projeto sem cortes.json e projeto ausente', () => {
    rmSync(join(proj, 'cortes.json'));
    assert.equal(cli('cortes', 'timeline', '--projeto', nome).erros[0]!.codigo, 'cortes-ausente');
    assert.equal(cli('cortes', 'sugerir').erros[0]!.codigo, 'projeto-ausente');
  });
});
