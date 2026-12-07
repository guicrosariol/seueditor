// T17: mixagem (voz, trilha com ducking, SFX e master).
//
// Sem motor: o plano de som puro (regiões de fala, envoltória com ducking,
// mini-silêncio e fades, escolha e alinhamento da trilha, loop, plano de SFX
// com o adianto do host, intervalo mínimo e determinismo), as contas de PCM e
// os erros de uso da CLI. Com o motor de desenvolvimento (ffmpeg): a mixagem de
// um projeto sintético pequeno com um catálogo de som sintético (medições de
// loudness, pico, duração, ducking e o transiente do SFX no áudio final),
// determinismo byte a byte, a música do usuário (D17), o catálogo vazio sem
// música (avisos, sem falha), o `compor` ligando o audio-final.wav e o limite
// de tempo do ffmpeg.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Faixa, Sfx } from '../pacote/scripts/catalogo.ts';
import { executarCli, type Envelope } from '../pacote/scripts/cli.ts';
import { comandos } from '../pacote/scripts/comandos/index.ts';
import { comporProjeto } from '../pacote/scripts/composicao.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import { carregarEstilo, type Estilo } from '../pacote/scripts/estilo.ts';
import {
  amostrarEnvoltoria,
  aplicarEnvoltoria,
  escolherTrilha,
  instantesNaEdicao,
  instanteSfx,
  interpretarLoudnorm,
  mixarProjeto,
  montarTrilha,
  nivelTrilhaDb,
  planejarSfx,
  planejarTrilha,
  recortarRegioes,
  regioesDeFala,
  segmentosTrilha,
  silencioNoFim,
  somarEm,
  type ParametrosEnvoltoria,
  type ParametrosSfx,
} from '../pacote/scripts/mixagem.ts';
import { binarioDisponivel, executarBinario } from '../pacote/scripts/motor.ts';
import { interpretarEbur128 } from '../pacote/scripts/musica.ts';
import { gerarCatalogoTeste } from './sintese-sfx.ts';
import { escreverWav, RECEITAS, sintetizar } from './sintese-musica.ts';
import { detectarTransiente, lerWav } from './transiente.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const comMotor = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe');
const semMotor = comMotor ? false : 'sem o motor de desenvolvimento (testes/saidas/.motor)';

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-t17-'));
process.env.SEUEDITOR_PASTA = tmp;
after(() => rmSync(tmp, { recursive: true, force: true }));

const FPS = 30;
const QUADRO = 1 / FPS;

// ============================================================ puro

const SFX_ESTILO: Estilo['som']['sfx'] = { volume_db: -16, intensidade: 'moderada', familias: ['pop-seco', 'whoosh-curto', 'impacto-grave', 'tick-sutil'], intervalo_min_ms: 400 };

function sfx(id: string, familia: Sfx['familia'], pico = 0.02): Sfx {
  return {
    id,
    familia,
    arquivo: `sfx/${id}.wav`,
    duracao_s: 0.3,
    pico_s: pico,
    loudness: { integrado_lufs: -20, pico_dbtp: -3 },
    licenca: { id: 'CC0-1.0', nome: 'x', url: 'https://x', redistribuicao_permitida: true },
    fonte: 'https://x',
    analise: { analisador: 'x', versao: '1', gerado_em: '2026-12-05T00:00:00Z' },
  };
}
const CATALOGO_SFX = [sfx('pop-a', 'pop-seco'), sfx('pop-b', 'pop-seco', 0.03), sfx('whoosh-a', 'whoosh-curto', 0.3), sfx('impacto-a', 'impacto-grave', 0.01)];

function paramsSfx(extra: Partial<ParametrosSfx> = {}): ParametrosSfx {
  return { eventos: [], transicoes: [], catalogo: CATALOGO_SFX, estilo: SFX_ESTILO, semente: 'semente', duracaoS: 30, ...extra };
}

describe('regioesDeFala', () => {
  it('dá folga às palavras e junta as próximas', () => {
    const r = regioesDeFala(
      [
        { inicio: 1.0, fim: 1.3 },
        { inicio: 1.4, fim: 1.8 },
        { inicio: 3.0, fim: 3.2 },
      ],
      10,
      0.4,
    );
    assert.deepEqual(r, [
      [0.95, 1.88],
      [2.95, 3.28],
    ]);
  });
  it('ignora palavras sem duração e prende na edição', () => {
    assert.deepEqual(regioesDeFala([{ inicio: 0.01, fim: 0.01 }, { inicio: 0.02, fim: 0.5 }, { inicio: 9.9, fim: 10 }], 10, 0.4), [
      [0, 0.58],
      [9.85, 10],
    ]);
  });
});

describe('envoltória da trilha (ducking, mini-silêncio, fades)', () => {
  const base: ParametrosEnvoltoria = {
    duracaoS: 20,
    regioes: [
      [2, 5],
      [8, 9],
    ],
    falaDb: -22,
    pausaDb: -12,
    ducking: true,
    ataqueS: 0.06,
    liberacaoS: 0.3,
    fadeEntradaS: 0.3,
    fadeSaidaS: 1.2,
    silencios: [],
  };
  const quase = (a: number, b: number, tol = 0.05) => assert.ok(Math.abs(a - b) <= tol, `${a} ≠ ${b}`);
  it('fala no nível de fala, pausa no de pausa, rampas de ataque e liberação', () => {
    quase(nivelTrilhaDb(base, 3), -22);
    quase(nivelTrilhaDb(base, 6.5), -12);
    quase(nivelTrilhaDb(base, 2 - 0.03), -17); // meio do ataque de 60 ms
    quase(nivelTrilhaDb(base, 5 + 0.15), -17); // meio da liberação de 300 ms
    quase(nivelTrilhaDb(base, 2 - 0.061), -12);
    quase(nivelTrilhaDb(base, 5.31), -12);
  });
  it('correção por região só desce a música', () => {
    const p = { ...base, correcoes: [-4, 3] };
    quase(nivelTrilhaDb(p, 3), -26);
    quase(nivelTrilhaDb(p, 8.5), -22);
  });
  it('sem ducking, a trilha fica no nível de fala o tempo todo', () => {
    quase(nivelTrilhaDb({ ...base, ducking: false }, 6.5), -22);
  });
  it('mini-silêncio de 200 ms antes do instante, com volta no instante', () => {
    const p = { ...base, silencios: [7] };
    assert.ok(nivelTrilhaDb(p, 6.9) <= -80);
    assert.ok(nivelTrilhaDb(p, 6.82) <= -80);
    quase(nivelTrilhaDb(p, 7), -12);
    quase(nivelTrilhaDb(p, 6.7), -12);
  });
  it('fades de entrada e saída', () => {
    assert.ok(nivelTrilhaDb(base, 0) <= -80);
    quase(nivelTrilhaDb(base, 0.15), -12 - 6.02);
    quase(nivelTrilhaDb(base, 20 - 0.6), -12 - 6.02);
    assert.ok(nivelTrilhaDb(base, 20) <= -80);
  });
  it('amostrarEnvoltoria cobre a duração e aplicarEnvoltoria interpola o ganho', () => {
    const env = amostrarEnvoltoria(base, 0.005);
    assert.equal(env.length, Math.ceil(20 / 0.005) + 2);
    const pcm = new Float32Array(48000 * 2 * 4).fill(1);
    aplicarEnvoltoria(pcm, amostrarEnvoltoria({ ...base, duracaoS: 4, fadeEntradaS: 0, fadeSaidaS: 0, regioes: [] }), 0.005, 12);
    quase(pcm[2 * 48000]!, 1, 1e-3); // −12 + 12 = 0 dB
  });
});

describe('escolha e alinhamento da trilha', () => {
  const faixa = (id: string, clima: Faixa['clima'], energia: Faixa['energia'], extra: Partial<Faixa> = {}): Faixa =>
    ({ id, titulo: id, artista: 'x', arquivo: `${id}.wav`, origem: 'acervo', clima, energia, bpm: 120, duracao_s: 60, viradas_s: [], drops_s: [], loudness: { integrado_lufs: -14, pico_dbtp: -1, curva: { janela_s: 3, lufs: Array(20).fill(-14) } }, analise: { analisador: 'x', versao: '1', gerado_em: '2026-12-05T00:00:00Z' }, ...extra }) as Faixa;
  it('sorteia entre as compatíveis (um clima em comum e energia ±1); ignora exemplos; vazio dá null', () => {
    const fs = [faixa('calma', ['calmo'], 1), faixa('pulso', ['energetico', 'pulso-forte'], 4), faixa('quase', ['energetico'], 4), faixa('longe', ['moderno'], 1), faixa('exemplo', ['energetico', 'pulso-forte', 'moderno'], 4, { exemplo: true })];
    const crit = { climas: ['energetico', 'pulso-forte', 'moderno'], energia: 4 };
    const e = escolherTrilha(fs, { ...crit, semente: 's' });
    assert.deepEqual(e?.compativeis, ['pulso', 'quase']);
    assert.ok(['pulso', 'quase'].includes(e!.faixa.id));
    assert.equal(e?.criterio, 'compativel');
    const vistas = new Set(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'].map((s) => escolherTrilha(fs, { ...crit, semente: s })!.faixa.id));
    assert.deepEqual([...vistas].sort(), ['pulso', 'quase'], 'projetos diferentes variam entre as compatíveis (e só entre elas)');
    // Sem compatível: a de maior pontuação.
    const p = escolherTrilha([faixa('calma', ['calmo'], 1), faixa('longe', ['moderno'], 1)], { ...crit, semente: 's' })!;
    assert.equal(p.faixa.id, 'longe');
    assert.equal(p.criterio, 'pontuacao');
    assert.equal(escolherTrilha([], { climas: ['calmo'], energia: 2, semente: 's' }), null);
  });
  it('o plano pode pedir a faixa pelo id; id inexistente ou de exemplo dá null', () => {
    const fs = [faixa('calma', ['calmo'], 1), faixa('pulso', ['energetico'], 4), faixa('exemplo', ['energetico'], 4, { exemplo: true })];
    const e = escolherTrilha(fs, { climas: ['energetico'], energia: 4, semente: 's', id: 'calma' })!;
    assert.equal(e.faixa.id, 'calma');
    assert.equal(e.criterio, 'plano');
    assert.equal(escolherTrilha(fs, { climas: ['energetico'], energia: 4, semente: 's', id: 'nao-existe' }), null);
    assert.equal(escolherTrilha(fs, { climas: ['energetico'], energia: 4, semente: 's', id: 'exemplo' }), null);
  });
  it('acervo real: o Creator tem várias faixas compatíveis e os projetos do T24 não saem todos com a mesma', () => {
    const cat = JSON.parse(readFileSync(join(RAIZ, 'pacote', 'som', 'catalogo.json'), 'utf8')) as { faixas: Faixa[] };
    const climas = carregarEstilo('dinamico-creator').estilo.som.musica.climas;
    const projetos = ['2026-12-06-img-8415', '2026-12-06-img-8416', '2026-12-06-img-8415-e-8416', '2026-12-06-whatsapp', '2026-12-06-reforma-com-extras'];
    const escolhas = projetos.map((s) => escolherTrilha(cat.faixas, { climas, energia: 4, semente: s })!);
    assert.ok(escolhas[0]!.compativeis.length >= 5, `compatíveis: ${escolhas[0]!.compativeis.join(', ')}`);
    assert.ok(escolhas.every((e) => e.criterio === 'compativel' && e.compativeis.includes(e.faixa.id)));
    assert.ok(new Set(escolhas.map((e) => e.faixa.id)).size >= 3, `trilhas: ${escolhas.map((e) => e.faixa.id).join(', ')}`);
  });
  it('empate é decidido pela semente, sempre igual', () => {
    const fs = [faixa('a', ['calmo'], 2), faixa('b', ['calmo'], 2), faixa('c', ['calmo'], 2)];
    const ids = new Set<string>();
    for (const s of ['x', 'y', 'z', 'w', 'q']) {
      const um = escolherTrilha(fs, { climas: ['calmo'], energia: 2, semente: s })!.faixa.id;
      assert.equal(escolherTrilha(fs, { climas: ['calmo'], energia: 2, semente: s })!.faixa.id, um);
      ids.add(um);
    }
    assert.ok(ids.size > 1, 'sementes diferentes deveriam variar o desempate');
  });
  it('segmentos cobrem a edição com crossfade e repetem a partir do ponto de loop', () => {
    const s = segmentosTrilha(5, 30, 10, 70, 0.4);
    assert.deepEqual(s[0], { faixaIni: 5, faixaFim: 30, editIni: 0 });
    assert.equal(s[1]!.faixaIni, 10);
    assert.ok(Math.abs(s[1]!.editIni - 24.6) < 1e-9);
    const ultimo = s.at(-1)!;
    assert.ok(Math.abs(ultimo.editIni + ultimo.faixaFim - ultimo.faixaIni - 70) < 1e-9);
    assert.deepEqual(segmentosTrilha(0, 100, 0, 40), [{ faixaIni: 0, faixaFim: 40, editIni: 0 }]);
  });
  it('alinha o drop ao CTA (antes do gancho) e confere pelo mapa da faixa', () => {
    const f = { duracao_s: 60, viradas_s: [8, 20], drops_s: [20] };
    const p = planejarTrilha(f, 30, [
      { t: 0.1, tipo: 'gancho', evento: 'g' },
      { t: 12, tipo: 'cta', evento: 'c' },
    ]);
    assert.equal(p.inicioS, 8);
    assert.equal(p.alinhamento?.ancora.tipo, 'cta');
    assert.equal(p.alinhamento?.ponto.tipo, 'drop');
    assert.deepEqual(instantesNaEdicao(p.segmentos, 20), [12]);
  });
  it('alinha num trecho repetido quando a faixa é curta', () => {
    const f = { duracao_s: 30, viradas_s: [6, 18], drops_s: [18] };
    const p = planejarTrilha(f, 70, [{ t: 50, tipo: 'cta', evento: 'c' }]);
    assert.ok(p.alinhamento, 'deveria alinhar');
    assert.ok(p.repeticoes >= 1);
    assert.ok(instantesNaEdicao(p.segmentos, p.alinhamento!.ponto.faixaS).some((t) => Math.abs(t - 50) < 1e-3));
    const fim = p.segmentos.at(-1)!;
    assert.ok(Math.abs(fim.editIni + (fim.faixaFim - fim.faixaIni) - 70) < 1e-6);
  });
  it('sem âncora ou sem ponto, começa do início', () => {
    assert.equal(planejarTrilha({ duracao_s: 60, viradas_s: [10], drops_s: [] }, 30, []).inicioS, 0);
    assert.equal(planejarTrilha({ duracao_s: 60, viradas_s: [], drops_s: [] }, 30, [{ t: 3, tipo: 'cta', evento: 'c' }]).alinhamento, null);
  });
});

describe('plano de SFX', () => {
  it('instante absoluto: início do quadro menos 0,5 ms (host), ou a partir do fim', () => {
    assert.equal(Number(instanteSfx([30, 90], { t: 0.3 }).toFixed(6)), 1.2995);
    assert.equal(instanteSfx([0, 60], { t: 0 }), 0);
    assert.equal(Number(instanteSfx([30, 90], { t: 0.2, ancora: 'fim' }).toFixed(6)), 2.8);
  });
  it('alinha o pico do arquivo, aplica o nível e troca a família sem som ou fora do estilo pela mais próxima (V12)', () => {
    const p = planejarSfx(
      paramsSfx({
        eventos: [
          { id: 'e1', quadros: [30, 90], sfx: [{ t: 0, familia: 'whoosh-curto', ganho_db: -18 }, { t: 0.5, familia: 'impacto-grave', ganho_db: -12 }] },
          { id: 'e2', quadros: [150, 180], sfx: [{ t: 0, familia: 'tick-sutil', ganho_db: -10 }, { t: 0.4, familia: 'riser', ganho_db: -10 }] },
          { id: 'e3', quadros: [300, 330], sfx: [{ t: 0, familia: 'erro-seco', ganho_db: -10 }] },
        ],
      }),
    );
    const w = p.disparos.find((d) => d.id === 'e1#0')!;
    assert.equal(w.sfx, 'whoosh-a');
    assert.equal(w.t, 0.9995);
    assert.equal(w.inicioS, Number((0.9995 - 0.3).toFixed(6)));
    assert.equal(w.nivelDb, -18);
    // tick-sutil (sem som) → pop-seco; riser (sem som) → whoosh-curto; erro-seco → impacto-grave.
    const fam = Object.fromEntries(p.disparos.map((d) => [d.id, [d.familiaPedida, d.familia]]));
    assert.deepEqual(fam['e2#0'], ['tick-sutil', 'pop-seco']);
    assert.deepEqual(fam['e2#1'], ['riser', 'whoosh-curto']);
    assert.deepEqual(fam['e3#0'], ['erro-seco', 'impacto-grave']);
    assert.deepEqual(p.descartados, []);
    assert.deepEqual(p.familiasSemSom, ['erro-seco', 'riser', 'tick-sutil']);
    assert.deepEqual(p.substituicoes.map((x) => [x.pedida, x.usada, x.motivo]), [
      ['erro-seco', 'impacto-grave', 'sem-som'],
      ['riser', 'whoosh-curto', 'sem-som'],
      ['tick-sutil', 'pop-seco', 'sem-som'],
    ]);
  });
  it('descarta quando nenhuma família próxima tem som no estilo', () => {
    const p = planejarSfx(paramsSfx({ catalogo: [sfx('ding-a', 'ding-positivo')], eventos: [{ id: 'e', quadros: [30, 60], sfx: [{ t: 0, familia: 'tecla-ui', ganho_db: -10 }, { t: 0.2, familia: 'ding-positivo', ganho_db: -10 }] }] }));
    assert.deepEqual(p.disparos, []);
    assert.deepEqual(p.descartados.map((d) => [d.id, d.motivo]), [['e#0', 'familia-sem-som'], ['e#1', 'familia-fora-do-estilo']]);
  });
  it('respeita o intervalo mínimo: 400 ms passa; menos que isso fica o mais alto', () => {
    const lista = { id: 'lista', quadros: [30, 120] as [number, number], sfx: [0, 0.4, 0.8, 1.2].map((t) => ({ t, familia: 'pop-seco' as const, ganho_db: -18 })) };
    assert.equal(planejarSfx(paramsSfx({ eventos: [lista] })).disparos.length, 4);
    const perto = planejarSfx(
      paramsSfx({
        eventos: [
          { id: 'a', quadros: [30, 60], sfx: [{ t: 0, familia: 'pop-seco', ganho_db: -18 }] },
          { id: 'b', quadros: [36, 60], sfx: [{ t: 0, familia: 'impacto-grave', ganho_db: -12 }] },
          { id: 'c', quadros: [42, 60], sfx: [{ t: 0, familia: 'pop-seco', ganho_db: -20 }] },
        ],
      }),
    );
    assert.deepEqual(perto.disparos.map((d) => d.id), ['b#0']);
    assert.deepEqual(perto.descartados.map((d) => d.motivo), ['intervalo-minimo', 'intervalo-minimo']);
  });
  it('transições ganham whoosh; volume e intensidade do estilo deslocam o nível; nenhuma desliga', () => {
    const tr = [{ id: 'juncao-1', t: 5, tipo: 'juncao-clipe' as const }];
    const p = planejarSfx(paramsSfx({ transicoes: tr, estilo: { ...SFX_ESTILO, volume_db: -20, intensidade: 'forte' } }));
    assert.equal(p.disparos[0]?.familia, 'whoosh-curto');
    assert.equal(p.disparos[0]?.nivelDb, -18 - 4 + 3);
    assert.equal(planejarSfx(paramsSfx({ transicoes: tr, estilo: { ...SFX_ESTILO, intensidade: 'nenhuma' } })).disparos.length, 0);
  });
  it('é determinístico pela semente e não repete o arquivo anterior da família', () => {
    const ev = [{ id: 'l', quadros: [30, 300] as [number, number], sfx: [0, 0.5, 1, 1.5, 2, 2.5].map((t) => ({ t, familia: 'pop-seco' as const, ganho_db: -18 })) }];
    const a = planejarSfx(paramsSfx({ eventos: ev })).disparos.map((d) => d.sfx);
    assert.deepEqual(planejarSfx(paramsSfx({ eventos: ev })).disparos.map((d) => d.sfx), a);
    for (let i = 1; i < a.length; i++) assert.notEqual(a[i], a[i - 1]);
    const outras = ['s1', 's2', 's3', 's4'].map((s) => planejarSfx(paramsSfx({ eventos: ev, semente: s })).disparos[0]!.sfx);
    assert.ok(new Set([a[0], ...outras]).size > 1);
  });
  it('descarta SFX depois do fim do bloco ou fora da edição', () => {
    const p = planejarSfx(paramsSfx({ duracaoS: 2, eventos: [{ id: 'e', quadros: [45, 60], sfx: [{ t: 0.8, familia: 'pop-seco', ganho_db: -10 }] }, { id: 'f', quadros: [60, 90], sfx: [{ t: 0.5, familia: 'pop-seco', ganho_db: -10 }] }] }));
    assert.deepEqual(p.descartados.map((d) => d.motivo).sort(), ['depois-do-fim-do-bloco', 'fora-da-edicao']);
  });
});

describe('PCM e leitura de saídas do ffmpeg', () => {
  it('somarEm corta o começo negativo e o fim', () => {
    const dest = new Float32Array(10);
    somarEm(dest, Float32Array.from([1, 1, 2, 2, 3, 3, 4, 4]), -1, 0.5);
    assert.deepEqual([...dest], [1, 1, 1.5, 1.5, 2, 2, 0, 0, 0, 0]);
    const d2 = new Float32Array(4);
    somarEm(d2, Float32Array.from([1, 1, 2, 2, 3, 3]), 1, 1);
    assert.deepEqual([...d2], [0, 0, 1, 1]);
  });
  it('montarTrilha cola os segmentos com crossfade de potência constante', () => {
    const taxa = 100;
    const faixa = new Float32Array(2 * 300).fill(1);
    const out = montarTrilha(faixa, segmentosTrilha(0, 3, 1, 5, 0.2), 500, 0.2, taxa);
    assert.equal(out.length, 1000);
    assert.equal(out[0], 1);
    const meio = 290; // dentro do crossfade (2,8–3,0 s)
    assert.ok(out[2 * meio]! > 1 && out[2 * meio]! <= Math.SQRT2 + 1e-6);
    assert.equal(out[2 * 499], 1);
  });
  it('recortarRegioes junta os trechos', () => {
    const pcm = Float32Array.from({ length: 20 }, (_, i) => i);
    assert.deepEqual([...recortarRegioes(pcm, [[0, 0.02], [0.05, 0.07]], 100)], [0, 1, 2, 3, 10, 11, 12, 13]);
  });
  it('interpretarLoudnorm e silencioNoFim', () => {
    assert.equal(interpretarLoudnorm('x\n[Parsed_loudnorm_0 @ 0x1] \n{\n\t"input_i" : "-20.1",\n\t"normalization_type" : "linear"\n}\n[out]')?.input_i, '-20.1');
    assert.equal(interpretarLoudnorm('nada'), null);
    assert.equal(silencioNoFim('silence_start: 1\nsilence_end: 2 | silence_duration: 1\nsilence_start: 9.2\n', 10), 0.8);
    assert.equal(silencioNoFim('silence_start: 1\nsilence_end: 2\n', 10), 0);
  });
});

// ============================================================ CLI: erros de uso

describe('CLI mixar: erros de uso', () => {
  const nome = '2026-12-05-uso-t17';
  const semTl = '2026-12-05-sem-timeline';
  before(() => {
    for (const p of [nome, semTl]) {
      mkdirSync(join(tmp, 'projetos', p), { recursive: true });
      writeFileSync(join(tmp, 'projetos', p, 'projeto.json'), JSON.stringify({ versao: 1, nome: p, slug: p, pasta: p, criadoEm: '', atualizadoEm: '', clipes: [] }));
    }
    writeFileSync(
      join(tmp, 'projetos', nome, 'timeline.json'),
      JSON.stringify({ versao: 1, projeto: nome, fps: 30, crossfade_ms: 10, duracaoS: 1, trechos: [{ indice: 0, clipe: 'clipe-01', inicio: 0, fim: 1, editadoInicio: 0, editadoFim: 1, quadros: [0, 30], crossfade_ms: 10 }], juncoes: [], clipes: [], transcricao: { palavras: [] } }),
    );
  });
  function cli(...args: string[]): { codigo: number | null; env: Envelope } {
    const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { encoding: 'utf8', env: { ...process.env, SEUEDITOR_PASTA: tmp } });
    return { codigo: r.status, env: JSON.parse(r.stdout) as Envelope };
  }
  const casos: [string, () => string[], string, number][] = [
    ['sem projeto', () => ['mixar'], 'projeto-ausente', 2],
    ['argumento a mais', () => ['mixar', nome, 'outro'], 'argumento-inesperado', 2],
    ['projeto que não existe', () => ['mixar', 'nao-existe-t17'], 'projeto-inexistente', 1],
    ['projeto sem timeline', () => ['mixar', semTl], 'timeline-ausente', 1],
    ['estilo que não existe', () => ['mixar', nome, '--estilo', 'nao-existe'], 'estilo-inexistente', 1],
    ['catálogo que não existe', () => ['mixar', nome, '--catalogo', join(tmp, 'nao-existe.json')], 'catalogo-inexistente', 1],
    ['--semente vazia', () => ['mixar', nome, '--semente', ' '], 'argumento-invalido', 2],
  ];
  for (const [titulo, args, codigo, saida] of casos) {
    it(titulo, () => {
      const r = cli(...args());
      assert.equal(r.env.ok, false);
      assert.equal(r.env.erros[0]?.codigo, codigo, JSON.stringify(r.env.erros));
      assert.equal(r.codigo, saida);
    });
  }
});

// ============================================================ com o motor

async function ffmpeg(args: string[]): Promise<string> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args], { timeoutMs: 120_000 });
  assert.equal(r.codigo, 0, r.stderr.slice(-1500));
  return r.stderr;
}

/** "Voz" sintética: rajadas harmônicas (150 Hz) nas palavras, com ruído de fundo baixo. */
function vozSintetica(palavras: readonly [number, number][], duracaoS: number): { esquerda: Float32Array; direita: Float32Array } {
  const sr = 44100;
  const n = Math.round(duracaoS * sr);
  const L = new Float32Array(n);
  let s = 12345;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
  for (let i = 0; i < n; i++) L[i] = 0.001 * rnd();
  for (const [a, b] of palavras) {
    for (let i = Math.round(a * sr); i < Math.round(b * sr); i++) {
      const t = i / sr;
      const env = Math.sin((Math.PI * (t - a)) / (b - a));
      let v = 0;
      for (let k = 1; k <= 8; k++) v += Math.sin(2 * Math.PI * 150 * k * t) / k;
      L[i] = L[i]! + 0.25 * env * v + 0.02 * env * rnd();
    }
  }
  return { esquerda: L, direita: L.slice() };
}

/** Palavras no tempo do clipe (6 s); a timeline corta 2,5–3,0 s. */
const PALAVRAS_CLIPE: [number, number][] = [
  [0.3, 0.7], [0.8, 1.2], [1.3, 1.7], [3.4, 3.8], [3.9, 4.3], [5.2, 5.6], [5.7, 5.95],
];
const paraEditado = (t: number) => (t >= 3 ? t - 0.5 : t);

async function criarProjetoSintetico(nome: string): Promise<string> {
  const pasta = join(tmp, 'projetos', nome);
  mkdirSync(join(pasta, 'normalizados'), { recursive: true });
  const wav = join(pasta, 'voz.wav');
  escreverWav(wav, vozSintetica(PALAVRAS_CLIPE, 6));
  await ffmpeg([
    '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=6', '-i', wav,
    '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-ar', '48000', '-ac', '2', '-shortest',
    join(pasta, 'normalizados', 'clipe-01.mp4'),
  ]);
  rmSync(wav);
  writeFileSync(join(pasta, 'projeto.json'), JSON.stringify({
    versao: 1, nome, slug: nome, pasta: nome, criadoEm: '', atualizadoEm: '',
    clipes: [{ id: 'clipe-01', ordem: 1, nomeOriginal: 'clipe-01.mov', origem: '/x', recebido: {}, probe: {}, normalizado: { estado: 'pronto', caminho: 'normalizados/clipe-01.mp4' } }],
  }));
  writeFileSync(join(pasta, 'timeline.json'), JSON.stringify({
    versao: 1, projeto: nome, fps: 30, crossfade_ms: 10, duracaoOriginalS: 6, duracaoS: 5.5,
    trechos: [
      { indice: 0, clipe: 'clipe-01', inicio: 0, fim: 2.5, editadoInicio: 0, editadoFim: 2.5, quadros: [0, 75], crossfade_ms: 10 },
      { indice: 1, clipe: 'clipe-01', inicio: 3, fim: 6, editadoInicio: 2.5, editadoFim: 5.5, quadros: [90, 180], crossfade_ms: 10 },
    ],
    juncoes: [{ t: 2.5, tipo: 'corte', de: { clipe: 'clipe-01', t: 2.5 }, para: { clipe: 'clipe-01', t: 3 } }],
    clipes: [],
    transcricao: { palavras: PALAVRAS_CLIPE.map(([a, b], i) => ({ texto: `p${i}`, inicio: paraEditado(a), fim: paraEditado(b), clipe: 'clipe-01', indice: i, confianca: 0.9 })), removidas: [], cortadasNoMeio: [], texto: '' },
  }));
  writeFileSync(join(pasta, 'decupagem.json'), JSON.stringify({
    versao: 1, projeto: nome, estilo: 'dinamico-creator', resumo: 'teste', legenda: { ativa: false },
    eventos: [
      { id: 'e1-gancho', tipo_momento: 'gancho', inicio: 0, fim: 2.0, bloco: 'gancho-cinetico', nivel: 1, zona: null, parametros: { texto: 'TESTE DE MIXAGEM' } },
      { id: 'e2-enfase', tipo_momento: 'enfase_palavra', inicio: 2.2, fim: 3.2, bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'PAUSA' } },
      { id: 'e3-flash', tipo_momento: 'transicao', inicio: 3.9, fim: 4.3, bloco: 'flash-transicao', nivel: 1, zona: null, parametros: {} },
      { id: 'e4-cta', tipo_momento: 'cta', inicio: 4.4, fim: 5.5, bloco: 'cta-arroba', nivel: 1, zona: null, parametros: {} },
    ],
    extras: [],
  }));
  return pasta;
}

async function medirArquivo(arquivo: string): Promise<{ lufs: number; pico: number }> {
  const eb = interpretarEbur128(await ffmpeg(['-i', arquivo, '-af', 'ebur128=peak=true', '-f', 'null', '-']));
  return { lufs: eb.integradoLufs!, pico: eb.picoDbtp! };
}

const sha = (arq: string) => createHash('sha256').update(readFileSync(arq)).digest('hex');

describe('mixar um projeto sintético', { skip: semMotor }, () => {
  let pasta: string;
  let catalogo: string;
  let vazio: string;
  before(async () => {
    pasta = await criarProjetoSintetico('2026-12-05-mix-sintetico');
    catalogo = await gerarCatalogoTeste(join(tmp, 'catalogo-teste'));
    vazio = join(tmp, 'catalogo-vazio.json');
    writeFileSync(vazio, JSON.stringify({ versao: 1, faixas: [], sfx: [] }));
  });

  it('catálogo vazio e sem música: só a voz, com avisos claros, sem falhar', async () => {
    const r = await mixarProjeto(pasta, { catalogo: vazio });
    const codigos = r.avisos.map((a) => a.codigo);
    assert.ok(codigos.includes('sem-trilha'), codigos.join());
    assert.ok(codigos.includes('sem-sfx'), codigos.join());
    assert.equal(r.relatorio.trilha, null);
    assert.equal(r.relatorio.sfx.disparos.length, 0);
    const m = await medirArquivo(r.arquivo);
    assert.ok(Math.abs(m.lufs + 14) <= 1, `${m.lufs} LUFS`);
    assert.ok(m.pico < -1, `${m.pico} dBTP`);
  });

  let primeiro: Awaited<ReturnType<typeof mixarProjeto>>;
  it('com o catálogo sintético: −14 LUFS, pico < −1 dBTP, duração exata, trilha 18 dB abaixo da voz nas falas', async () => {
    primeiro = await mixarProjeto(pasta, { catalogo, stems: true });
    const x = primeiro.relatorio;
    const w = lerWav(readFileSync(primeiro.arquivo));
    assert.equal(w.taxa, 48000);
    assert.equal(w.canais, 2);
    assert.equal(w.pcm.length / 2, 165 * 1600);
    const m = await medirArquivo(primeiro.arquivo);
    assert.ok(Math.abs(m.lufs + 14) <= 1, `${m.lufs} LUFS`);
    assert.ok(m.pico < -1, `${m.pico} dBTP`);
    assert.equal(x.master.normalizacao, 'linear');
    assert.ok(x.medicoes.ducking && x.medicoes.ducking.diferencaDb! >= 18, JSON.stringify(x.medicoes.ducking));
    // Trilha: a energética, com o drop no CTA e o mini-silêncio antes do flash e do drop.
    assert.equal(x.trilha?.id, 'teste-quatro-128');
    assert.equal(x.trilha?.alinhamento?.ancora.tipo, 'cta');
    assert.ok(Math.abs(x.trilha!.alinhamento!.tEdicaoS - 4.4) < 1e-3);
    assert.deepEqual(x.trilha?.miniSilencios.map((s) => s.t), [3.9]); // o do drop (4,4) fica a menos de 1 s e é deduplicado
    // V12: no ritmo padrão, no máximo 3 SFX em 2 s (flash e CTA). O principal do CTA é o tick (−10 dB);
    // sai o whoosh de entrada (secundário, o mais baixo depois da hierarquia).
    assert.equal(x.sfx.disparos.length, 6);
    assert.deepEqual(x.sfx.descartados.filter((d) => d.motivo === 'limite-por-segundo').map((d) => d.id), ['e4-cta#0']);
    assert.equal(x.sfx.nivelDensidade, 'padrao');
    assert.deepEqual(x.sfx.cobertura, { eventos: 4, comSfx: 4, fracao: 1, semSfx: [] });
    // O flash pede flash-estalo, que o Creator não usa: toca o whoosh-curto.
    assert.equal(x.sfx.disparos.find((d) => d.evento === 'e3-flash')?.familia, 'whoosh-curto');
    // Voz sempre acima do resto nas falas.
    const v = x.medicoes.inteligibilidade!;
    assert.ok(v.janelas > 10 && v.fracaoAcima! >= 0.95, JSON.stringify(v));
    for (const f of ['voz', 'trilha', 'sfx']) assert.ok(existsSync(join(pasta, 'trabalho', 'mixagem', 'stems', `${f}.wav`)), f);
  });

  it('o SFX do bloco cai a ±1 quadro do pico declarado no áudio final', () => {
    const w = lerWav(readFileSync(primeiro.arquivo));
    const d = primeiro.relatorio.sfx.disparos.find((x) => x.id === 'e2-enfase#0')!;
    assert.ok(Math.abs(d.t - (66 / FPS - 0.0005)) < 1e-6);
    const tr = detectarTransiente(w.pcm, w.taxa, d.t, 0.1);
    assert.ok(Math.abs(tr.t - d.t) <= QUADRO, `transiente em ${tr.t}, pico declarado ${d.t}`);
    assert.ok(tr.forcaDb > 15, `ataque pouco nítido (${tr.forcaDb} dB)`);
  });

  it('é determinístico: a mesma entrada dá o mesmo arquivo', async () => {
    const a = sha(primeiro.arquivo);
    const r = await mixarProjeto(pasta, { catalogo });
    assert.equal(sha(r.arquivo), a);
    assert.deepEqual(r.relatorio.sfx.disparos, primeiro.relatorio.sfx.disparos);
  });

  it('o compor liga o audio-final.wav na composição', async () => {
    const c = await comporProjeto(pasta, { perfil: null, lint: false });
    assert.equal(c.dados.audio.origem, 'audio-final');
    assert.ok(!c.avisos.some((a) => a.codigo === 'audio-final-duracao'), JSON.stringify(c.avisos));
    assert.ok(existsSync(join(pasta, 'composicao', 'assets', 'audio-final.wav')));
  });

  it('a música do usuário (D17) substitui a do catálogo', async () => {
    const r0 = RECEITAS.find((r) => r.nome === 'swing-100')!;
    const wav = join(tmp, 'minha-musica.wav');
    escreverWav(wav, sintetizar(r0));
    const out: string[] = [];
    const codigo = await executarCli(['musica', 'receber', wav, '--projeto', '2026-12-05-mix-sintetico', '--json'], comandos, { stdout: (t) => out.push(t), stderr: () => {} });
    assert.equal(codigo, 0, out.join(''));
    const r = await mixarProjeto(pasta, { catalogo });
    assert.equal(r.relatorio.trilha?.origem, 'usuario');
    assert.match(r.relatorio.trilha!.id, /^usuario-/);
    const m = await medirArquivo(r.arquivo);
    assert.ok(Math.abs(m.lufs + 14) <= 1 && m.pico < -1, JSON.stringify(m));
    assert.ok(r.relatorio.medicoes.ducking!.diferencaDb! >= 18, JSON.stringify(r.relatorio.medicoes.ducking));
  });

  it('o ffmpeg que passa do limite é encerrado com tempo-esgotado', async () => {
    await assert.rejects(mixarProjeto(pasta, { catalogo, timeoutMs: 1 }), (e: unknown) => {
      assert.ok(e instanceof ErroSeuEditor);
      assert.equal(e.codigo, 'tempo-esgotado');
      assert.match(e.dica ?? '', /mixar/);
      return true;
    });
    assert.ok(!existsSync(join(pasta, 'trabalho', 'mixagem')), 'os intermediários deveriam ser apagados');
  });
});
