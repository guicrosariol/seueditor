// V12 — Sound design denso: família mais próxima, plano de som a partir do plano editorial,
// hierarquia, rodízio de variantes, limite de SFX por segundo, ducking da trilha sob os SFX,
// teto sob a voz, cobertura e relação voz/resto.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { FAMILIAS_SFX, type FamiliaSfx, type Sfx, type SfxBloco } from '../pacote/scripts/catalogo.ts';
import { lerPadroes } from '../pacote/scripts/cenas.ts';
import type { PlanoResolvido } from '../pacote/scripts/decupagem.ts';
import type { Estilo } from '../pacote/scripts/estilo.ts';
import { ducksDosSfx, eventosForaDaTela, nivelTrilhaDb, ordemRodizio, planejarSfx, type ParametrosSfx } from '../pacote/scripts/mixagem.ts';
import { ARQUIVO_EVENTOS_FORA } from '../pacote/scripts/composicao.ts';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import {
  coberturaSfx,
  eventosSomDoPlano,
  FAMILIAS_PROXIMAS,
  indicePrincipal,
  nivelDuckSfx,
  REGRAS_SOM,
  relacaoVozResto,
  resolverFamilia,
} from '../pacote/scripts/sfx-denso.ts';

const ESTILO: Estilo['som']['sfx'] = { volume_db: -16, intensidade: 'moderada', familias: ['pop-seco', 'whoosh-curto', 'impacto-grave', 'tick-sutil', 'click-ui'], intervalo_min_ms: 400 };

function sfx(id: string, familia: FamiliaSfx, pico = 0.01, dur = 0.3): Sfx {
  return {
    id,
    familia,
    arquivo: `sfx/${id}.wav`,
    duracao_s: dur,
    pico_s: pico,
    loudness: { integrado_lufs: -20, pico_dbtp: -3 },
    licenca: { id: 'CC0-1.0', nome: 'x', url: 'https://x', redistribuicao_permitida: true },
    fonte: 'https://x',
    analise: { analisador: 'x', versao: '1', gerado_em: '2026-12-07T00:00:00Z' },
  };
}
const ACERVO = [
  ...['a', 'b', 'c', 'd'].map((k) => sfx(`pop-${k}`, 'pop-seco')),
  ...['a', 'b'].map((k) => sfx(`whoosh-${k}`, 'whoosh-curto', 0.2, 0.4)),
  sfx('impacto-a', 'impacto-grave', 0.01, 1),
  sfx('tick-a', 'tick-sutil'),
  sfx('click-a', 'click-ui'),
];
const params = (x: Partial<ParametrosSfx> = {}): ParametrosSfx => ({ eventos: [], transicoes: [], catalogo: ACERVO, estilo: ESTILO, semente: 's', duracaoS: 60, regras: REGRAS_SOM.intenso, ...x });
const ev = (id: string, q0: number, sfx: SfxBloco[], q1 = q0 + 90) => ({ id, quadros: [q0, q1] as [number, number], sfx });

describe('V12: família mais próxima', () => {
  it('toda família tem vizinhas, só do vocabulário, sem apontar para si mesma', () => {
    for (const f of FAMILIAS_SFX) {
      const v = FAMILIAS_PROXIMAS[f];
      assert.ok(v.length >= 2, f);
      for (const x of v) {
        assert.ok((FAMILIAS_SFX as readonly string[]).includes(x), `${f} → ${x}`);
        assert.notEqual(x, f);
      }
    }
  });
  it('com o acervo atual (sem as famílias novas), toda família cai numa que o Creator usa', () => {
    const atual = new Set(['pop-seco', 'whoosh-curto', 'whoosh-longo', 'swoosh-texto', 'impacto-grave', 'tick-sutil', 'click-ui', 'riser', 'flash-estalo', 'glitch', 'ding-positivo', 'erro-seco']);
    for (const f of FAMILIAS_SFX) assert.ok(resolverFamilia(f, atual, ESTILO.familias), f);
    assert.deepEqual(resolverFamilia('tecla-ui', atual, ESTILO.familias), { pedida: 'tecla-ui', familia: 'click-ui', substituicao: 'sem-som' });
    assert.deepEqual(resolverFamilia('notificacao', atual, ESTILO.familias), { pedida: 'notificacao', familia: 'pop-seco', substituicao: 'sem-som' });
    assert.deepEqual(resolverFamilia('glitch', atual, ESTILO.familias), { pedida: 'glitch', familia: 'whoosh-curto', substituicao: 'fora-do-estilo' });
    assert.deepEqual(resolverFamilia('pop-seco', atual, ESTILO.familias), { pedida: 'pop-seco', familia: 'pop-seco', substituicao: null });
    // Editorial (sem pop-seco): o pop vira tick.
    assert.equal(resolverFamilia('pop-seco', atual, ['whoosh-curto', 'whoosh-longo', 'impacto-grave', 'tick-sutil', 'click-ui'])?.familia, 'tick-sutil');
  });
});

describe('V12: hierarquia, rodízio e limite por segundo', () => {
  it('um principal por evento (o mais alto); os secundários descem `secundarioDb`', () => {
    assert.equal(indicePrincipal([{ ganho_db: -18 }, { ganho_db: -12 }, { ganho_db: -12 }]), 1);
    const p = planejarSfx(params({ eventos: [ev('g', 30, [{ t: 0, familia: 'whoosh-curto', ganho_db: -18 }, { t: 0.5, familia: 'impacto-grave', ganho_db: -12 }])] }));
    const [w, i] = p.disparos;
    assert.equal(w!.papel, 'secundario');
    assert.equal(w!.nivelDb, -18 + REGRAS_SOM.intenso.secundarioDb);
    assert.equal(i!.papel, 'principal');
    assert.equal(i!.nivelDb, -12);
    assert.equal(p.disparos.filter((d) => d.papel === 'principal').length, 1);
  });
  it('no conflito de intervalo, o principal vence o secundário mesmo mais baixo', () => {
    const p = planejarSfx(
      params({
        eventos: [
          ev('a', 30, [{ t: 0, familia: 'pop-seco', ganho_db: -20 }]), // principal de a
          ev('b', 33, [{ t: 0, familia: 'pop-seco', ganho_db: -12 }, { t: 0.9, familia: 'impacto-grave', ganho_db: -10 }]),
        ],
      }),
    );
    // b#0 (pop −12, secundário de b) a 0,1 s de a#0 (principal): a#0 fica.
    assert.ok(p.disparos.some((d) => d.id === 'a#0'));
    assert.ok(p.descartados.some((d) => d.id === 'b#0' && d.motivo === 'intervalo-minimo'));
  });
  it('rodízio: nenhuma variante repete antes de todas tocarem; determinístico pela semente', () => {
    const lista = ev('l', 0, [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((t) => ({ t, familia: 'pop-seco' as const, ganho_db: -14 })), 300);
    const semLimite = { ...REGRAS_SOM.intenso, maxPorS: 10 };
    const a = planejarSfx(params({ eventos: [lista], regras: semLimite })).disparos.map((d) => d.sfx);
    assert.equal(a.length, 8);
    assert.equal(new Set(a.slice(0, 4)).size, 4);
    assert.deepEqual(a.slice(4), a.slice(0, 4));
    assert.deepEqual(planejarSfx(params({ eventos: [lista], regras: semLimite })).disparos.map((d) => d.sfx), a);
    assert.deepEqual(ordemRodizio(['x', 'y', 'z'], 's', 'pop-seco'), ordemRodizio(['z', 'y', 'x'], 's', 'pop-seco'));
  });
  it('limite por segundo: no máximo maxPorS × janelaS numa janela; saem primeiro os secundários mais baixos', () => {
    const regras = { ...REGRAS_SOM.intenso, maxPorS: 1, janelaS: 2 }; // 2 em 2 s
    const p = planejarSfx(
      params({
        regras,
        eventos: [
          ev('a', 30, [{ t: 0, familia: 'pop-seco', ganho_db: -12 }, { t: 0.5, familia: 'tick-sutil', ganho_db: -20 }]),
          ev('b', 30 + 30, [{ t: 0, familia: 'impacto-grave', ganho_db: -12 }]),
        ],
      }),
    );
    assert.deepEqual(p.disparos.map((d) => d.id), ['a#0', 'b#0']);
    assert.deepEqual(p.descartados.map((d) => [d.id, d.motivo]), [['a#1', 'limite-por-segundo']]);
    // Em qualquer janela de 2 s, no máximo 2.
    const ts = p.disparos.map((d) => d.t);
    for (const t of ts) assert.ok(ts.filter((u) => u >= t && u < t + 2).length <= 2);
  });
  it('teto sob a voz: SFX dentro de uma fala não passa de `tetoSobVozDb`', () => {
    const forte = { ...ESTILO, intensidade: 'forte' as const }; // +3 dB
    const eventos = [ev('a', 30, [{ t: 0, familia: 'impacto-grave', ganho_db: -6 }]), ev('b', 300, [{ t: 0, familia: 'impacto-grave', ganho_db: -6 }])];
    const p = planejarSfx(params({ estilo: forte, eventos, regioesFala: [[0.5, 2]] }));
    assert.equal(p.disparos[0]!.nivelDb, REGRAS_SOM.intenso.tetoSobVozDb);
    assert.equal(p.disparos[1]!.nivelDb, -3); // fora da fala: −6 + 3
  });
  it('sem regras (T17), o comportamento antigo: sem hierarquia nem limite', () => {
    const p = planejarSfx(params({ regras: undefined, eventos: [ev('g', 30, [{ t: 0, familia: 'whoosh-curto', ganho_db: -18 }, { t: 0.5, familia: 'impacto-grave', ganho_db: -12 }])] }));
    assert.equal(p.disparos[0]!.nivelDb, -18);
  });
});

describe('V12: ducking da trilha sob os SFX', () => {
  it('desce no SFX (principal inteiro, secundário pela metade), com rampa, e volta', () => {
    const r = REGRAS_SOM.intenso;
    const ducks = ducksDosSfx(
      [
        { t: 1, papel: 'principal', pico_s: 0.01 },
        { t: 5, papel: 'secundario', pico_s: 0.2 },
      ],
      [1, 0.25],
      r,
    );
    assert.deepEqual(ducks[0], { t0: 0.98, t1: 1.35, db: r.duckSfxDb });
    assert.deepEqual(ducks[1], { t0: 4.98, t1: 5.08, db: r.duckSfxDb / 2 });
    assert.equal(nivelDuckSfx(ducks, 0.5), 0);
    assert.equal(nivelDuckSfx(ducks, 1.1), r.duckSfxDb);
    assert.ok(nivelDuckSfx(ducks, 1.4) > r.duckSfxDb && nivelDuckSfx(ducks, 1.4) < 0);
    assert.equal(nivelDuckSfx(ducks, 2), 0);
    // Soma ao ducking da voz na envoltória da trilha.
    const base = { duracaoS: 10, regioes: [], falaDb: -24, pausaDb: -14, ducking: true, ataqueS: 0.1, liberacaoS: 0.3, fadeEntradaS: 0, fadeSaidaS: 0, silencios: [] };
    assert.equal(nivelTrilhaDb({ ...base, sfx: ducks }, 1.1), -14 + r.duckSfxDb);
    assert.equal(nivelTrilhaDb({ ...base, sfx: ducks }, 3), -14);
  });
});

// ------------------------------------------------------------ plano de som

function plano(x: Partial<Pick<PlanoResolvido, 'eventos' | 'extras' | 'layout'>>): Pick<PlanoResolvido, 'eventos' | 'extras' | 'layout'> {
  return { eventos: [], extras: [], layout: { padrao: null, trechos: [] }, ...x };
}
const evento = (o: Record<string, unknown>) => ({ tipo_momento: 'enfase_palavra', inicio: 0, fim: 1, nivel: 1, zona: null, parametros: {}, camadaFinal: 'sobreposto', usaRastreamento: null, zonaFinal: 'terco-superior', origemHtml: '', def: null, ...o }) as unknown as PlanoResolvido['eventos'][number];

describe('V12: plano de som a partir do plano editorial', () => {
  const padroes = Object.fromEntries(lerPadroes().map((p) => [p.id, p.sfx!]));
  it('todo padrão de cena declara SFX de entrada e de marca, de famílias do vocabulário', () => {
    for (const p of lerPadroes()) {
      assert.ok(p.sfx && p.sfx.entrada.length >= 1, p.id);
      for (const s of [...p.sfx.entrada, ...(p.sfx.marca ? [p.sfx.marca] : [])]) assert.ok((FAMILIAS_SFX as readonly string[]).includes(s.familia), `${p.id}: ${s.familia}`);
    }
  });
  it('bloco, cena com marcas, cena sem padrão, punch-in, extra sobreposto e trecho de layout', () => {
    const def = (id: string, s: SfxBloco[]) => ({ id, sfx: s });
    const out = eventosSomDoPlano(
      plano({
        eventos: [
          evento({ id: 'b1', quadros: [0, 60], def: def('enfase-palavra', [{ t: 0, familia: 'pop-seco', ganho_db: -12 }]) }),
          evento({ id: 'c1', quadros: [90, 240], nivel: 3, padrao: 'fluxo-passos', parametros: { marcas: '0, 1.2, 2.4' } }),
          evento({ id: 'c2', quadros: [300, 360], nivel: 3, parametros: { marcas: [0.5] } }),
          evento({ id: 'p1', quadros: [400, 460], def: def('punch-in-olhos', []), parametros: { modo: 'seco' } }),
          evento({ id: 'o1', quadros: [500, 600], def: def('vinheta', []) }),
        ],
        extras: [
          { id: 'x1', tipo: 'print', modo: 'sobreposto', quadros: [620, 700] },
          { id: 'x2', tipo: 'broll', modo: 'tela_cheia', quadros: [720, 800] },
        ] as unknown as PlanoResolvido['extras'],
        layout: { padrao: null, trechos: [{ layout: 'metade-inferior', quadros: [810, 900] }, { layout: 'janela', quadros: [0, 30], doEstilo: true }] as unknown as NonNullable<PlanoResolvido['layout']>['trechos'] },
      }),
      padroes,
    );
    const por = Object.fromEntries(out.map((e) => [e.id, e]));
    assert.deepEqual(Object.keys(por).sort(), ['b1', 'c1', 'c2', 'layout-1-metade-inferior', 'p1', 'x1']);
    assert.deepEqual(por.c1!.sfx.map((s) => [s.t, s.familia]), [[0, 'swoosh-texto'], [1.2, 'pop-seco'], [2.4, 'pop-seco']]);
    assert.deepEqual(por.c2!.sfx.map((s) => [s.t, s.familia]), [[0, 'whoosh-curto'], [0.5, 'pop-seco']]);
    assert.equal(por.p1!.sfx[0]!.familia, 'whoosh-curto');
    assert.equal(por.x1!.sfx[0]!.familia, 'camera');
    assert.equal(por['layout-1-metade-inferior']!.origem, 'layout');
  });
  it('punch-in (e efeito) que a composição tirou não toca SFX: o mixar lê a lista do compor, se os quadros batem', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'seueditor-v12-fora-'));
    try {
      const eventos = [evento({ id: 'p1', quadros: [0, 60] }), evento({ id: 'p2', quadros: [90, 150] }), evento({ id: 'b1', quadros: [200, 260] })];
      assert.deepEqual([...eventosForaDaTela(pasta, { eventos })], []); // sem compor: nada sai
      const arq = join(pasta, ARQUIVO_EVENTOS_FORA);
      mkdirSync(dirname(arq), { recursive: true });
      writeFileSync(arq, JSON.stringify({ versao: 1, eventos: [{ id: 'p1', bloco: 'punch-in-olhos', quadros: [0, 60] }, { id: 'p2', bloco: 'punch-in-olhos', quadros: [95, 150] }] }));
      // p2 mudou de lugar depois do compor: continua (a lista está velha para ele).
      assert.deepEqual([...eventosForaDaTela(pasta, { eventos })], ['p1']);
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
  it('cobertura: fração dos eventos com algum disparo', () => {
    const c = coberturaSfx([{ id: 'a' }, { id: 'b' }, { id: 'c' }, { id: 'd' }, { id: 'e' }], [{ evento: 'a' }, { evento: 'a' }, { evento: 'c' }, { evento: 'd' }, { evento: 'e' }, { evento: 'juncao-1' }]);
    assert.deepEqual(c, { eventos: 5, comSfx: 4, fracao: 0.8, semSfx: ['b'] });
  });
});

describe('V12: relação voz/resto nas falas', () => {
  const taxa = 8000;
  const sinal = (dur: number, amp: (t: number) => number, f = 200) => {
    const n = Math.round(dur * taxa);
    const out = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) out[2 * i] = out[2 * i + 1] = amp(i / taxa) * Math.sin((2 * Math.PI * f * i) / taxa);
    return out;
  };
  it('mede a diferença em dB por janela e acusa um SFX alto em cima da fala', () => {
    const voz = sinal(4, () => 0.3);
    const trilha = sinal(4, () => 0.3 / 10 ** (20 / 20), 90); // 20 dB abaixo
    const r1 = relacaoVozResto(voz, trilha, [[0, 4]], { taxa });
    assert.ok(Math.abs(r1.medianaDb! - 20) < 0.5, JSON.stringify(r1));
    assert.equal(r1.fracaoAcima, 1);
    // Um SFX no nível da voz entre 2 e 2,3 s: as janelas que o pegam caem abaixo do limiar.
    const comSfx = sinal(4, (t) => (t >= 2 && t < 2.3 ? 0.3 : 0.03), 90);
    const r2 = relacaoVozResto(voz, comSfx, [[0, 4]], { taxa });
    assert.ok(r2.minDb! < 5 && r2.fracaoAcima! < 1, JSON.stringify(r2));
  });
  it('janelas com a voz abaixo do piso (pausa) não contam', () => {
    const voz = sinal(2, (t) => (t < 1 ? 0.3 : 0));
    const r = relacaoVozResto(voz, sinal(2, () => 0.01, 90), [[0, 2]], { taxa });
    assert.equal(r.janelas, 10); // 17 janelas na região; as que começam em 1 s ou depois (só pausa) não contam
  });
});
