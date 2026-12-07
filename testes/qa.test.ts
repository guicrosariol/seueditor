// T18: QA automático e autocorreção.
//
// 1. Regras puras (qa.ts) com medições sintéticas: cada regra acusa o que deve,
//    com instante e camada, e deixa passar o que não deve (entrada de bloco,
//    texto atrás da pessoa, palavra sem duração do whisper...).
// 2. Erros de uso da CLI.
// 3. Projeto com defeitos plantados (ferramentas/t18/plantar.ts): o QA aponta
//    cada defeito no tempo e na camada esperados (critério 1).
// 4. Projeto limpo (img-8415 do corpus): passa sem falhas (critério 2).
//
// 3 e 4 usam os projetos de testes/saidas/trabalho (fora do git) e o motor de
// desenvolvimento; sem eles, pulam com o motivo.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { planejarFolha } from '../pacote/scripts/folha.ts';
import { binarioDisponivel } from '../pacote/scripts/motor.ts';
import {
  agruparQuadros,
  analisarAudio,
  analisarContraste,
  analisarCortesPalavra,
  analisarLegendaSincronia,
  analisarMp4,
  analisarRitmo,
  analisarSfx,
  analisarVisual,
  instantesDeRisco,
  LIMIARES_QA,
  luminanciaFundo,
  luminanciaHex,
  medirPcm,
  razaoContraste,
  resumir,
  safeEfetiva,
  zonaNaTela,
  type CaixaMedida,
  type EntradaMp4,
  type ItemQa,
  type MedicaoVisual,
  type QuadroMedido,
} from '../pacote/scripts/qa.ts';
import type { Zonas } from '../pacote/scripts/rastreamento.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const TRABALHO = join(RAIZ, 'testes', 'saidas', 'trabalho');
const EVIDENCIAS = join(RAIZ, 'testes', 'saidas', 't18');
const LIMPO = '2026-12-05-img-8415';
const PLANTADO = '2026-12-05-img-8415-defeitos';
const TEM_MOTOR = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe') && binarioDisponivel('chrome');
const semProjeto = (p: string) =>
  !TEM_MOTOR
    ? `sem o motor de desenvolvimento em ${MOTOR_DEV} (ffmpeg, ffprobe, Chrome)`
    : !existsSync(join(TRABALHO, 'projetos', p, 'composicao', 'index.html'))
      ? `sem o projeto ${p} em testes/saidas/trabalho (rode ferramentas/t16/preparar-projeto.ts${p === PLANTADO ? ' e ferramentas/t18/plantar.ts' : ''})`
      : false;

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-t18-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

function cli(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { encoding: 'utf8', env: { ...process.env, ...env }, timeout: 600_000 });
  return { codigo: r.status, env: JSON.parse(r.stdout.trim().split('\n').at(-1)!) as Envelope<any>, stderr: r.stderr };
}

const de = (itens: readonly ItemQa[], regra: string) => itens.filter((i) => i.regra === regra);
const falhas = (itens: readonly ItemQa[], regra: string) => de(itens, regra).filter((i) => i.estado === 'falha');

// ------------------------------------------------------------ medição sintética

const FPS = 30;
const SAFE = safeEfetiva(null); // 64/240/150/440
/** Olhos em y 576–672, boca em y 768–864 (px), rosto 300–800 × 400–1000. */
const ZONAS: Zonas = {
  rosto: { x: 300 / 1080, y: 400 / 1920, w: 500 / 1080, h: 600 / 1920 },
  olhos: { x: 378 / 1080, y: 576 / 1920, w: 324 / 1080, h: 96 / 1920 },
  boca: { x: 460 / 1080, y: 768 / 1920, w: 160 / 1080, h: 96 / 1920 },
};

type Caixas = (q: number) => CaixaMedida[];
const caixa = (instancia: string, bloco: string | null, papel: string, x: number, y: number, w: number, h: number): CaixaMedida => ({ instancia, bloco, papel, x, y, w, h, opacidade: 1 });

function medicao(n: number, caixas: Caixas, extra: Partial<MedicaoVisual> = {}, camera?: (q: number) => QuadroMedido['camera']): MedicaoVisual {
  return {
    quadros: Array.from({ length: n }, (_, q) => ({ q, caixas: caixas(q), camera: camera?.(q) ?? null })),
    passo: 1,
    instancias: [],
    avisosBlocos: [],
    tokens: {},
    erros: [],
    tempoS: 0,
    ...extra,
  };
}

const visual = (m: MedicaoVisual, zonas: Zonas | null = ZONAS) => analisarVisual({ medicao: m, fps: FPS, zonasEm: () => zonas, safe: SAFE, fraseEm: () => 'f001' });

describe('QA: regras visuais (medição sintética)', () => {
  it('safe area efetiva = a maior entre a das plataformas e a do estilo', () => {
    assert.deepEqual(SAFE, { topo: 240, base: 440, esquerda: 64, direita: 150 });
    assert.deepEqual(safeEfetiva({ topo: 300, base: 100, esquerda: 80, direita: 80 }), { topo: 300, base: 440, esquerda: 80, direita: 150 });
  });

  it('zonas do rosto seguem a câmera (punch-in)', () => {
    const z = zonaNaTela(ZONAS.olhos, { escala: 1.2, x: -108, y: -192 })!;
    assert.ok(Math.abs(z.x - (378 * 1.2 - 108)) < 1e-6 && Math.abs(z.y - (576 * 1.2 - 192)) < 1e-6);
    assert.ok(Math.abs(z.w - 324 * 1.2) < 1e-6);
    assert.deepEqual(zonaNaTela(ZONAS.boca, null), { x: 460, y: 768, w: 160, h: 96 });
  });

  it('agrupa quadros contíguos (com folga de um passo)', () => {
    assert.deepEqual(agruparQuadros([1, 2, 3, 5, 9, 10]), [[1, 5], [9, 10]]);
    assert.deepEqual(agruparQuadros([0, 2, 4, 10], 2), [[0, 4], [10, 10]]);
  });

  it('legenda na safe zone: falha na camada legenda com o trecho; invasão de 5 quadros (entrada) não conta', () => {
    const m = medicao(150, (q) => {
      const cs = [caixa('gancho', 'gancho-cinetico', 'bloco', 100, 260, 600, 200)];
      // 30–59: faixa da legenda desce até 1560 (a base da safe é 1480).
      if (q >= 30 && q < 60) cs.push(caixa('legenda-1', null, 'legenda', 200, 1400, 600, 160));
      else cs.push(caixa('legenda-1', null, 'legenda', 200, 1100, 600, 160));
      // 100–104: um bloco entra deslizando de fora da safe (166 ms).
      if (q >= 100 && q < 105) cs.push(caixa('e02', 'card-numero', 'bloco', 100, 100, 600, 100));
      return cs;
    });
    const it = falhas(visual(m), 'safe-zone');
    assert.equal(it.length, 1, JSON.stringify(it));
    assert.equal(it[0]!.camada, 'legenda');
    assert.equal(it[0]!.instancia, 'legenda-1');
    assert.equal(it[0]!.inicio, 1);
    assert.equal(it[0]!.fim, 2);
    assert.equal(it[0]!.medidas!.lado, 'base');
    assert.equal(it[0]!.medidas!.excessoPx, 80);
    assert.equal(it[0]!.medidas!.frase, 'f001');
  });

  it('bloco sobre olhos e boca: falha na camada plano; texto atrás da pessoa e a folga da legenda não contam', () => {
    const m = medicao(
      60,
      (q) => [
        caixa('e08', 'card-numero', 'bloco', 300, 600, 500, 250), // olhos e boca
        caixa('e09', 'texto-atras-pessoa', 'bloco', 200, 500, 700, 200), // atrás da pessoa (recorte)
        // Faixa da legenda (com folga) encosta nos olhos, mas a tinta não.
        caixa('legenda-1', null, 'legenda', 200, 660, 700, 100),
        caixa('legenda-1', null, 'legenda-texto', 220, 690, 660, 60),
        ...(q < 3 ? [] : []),
      ],
      { instancias: [
        { id: 'e08', tipo: 'bloco', bloco: 'card-numero', inicio: 0, fim: 2, z: 1, fallback: null },
        { id: 'e09', tipo: 'bloco', bloco: 'texto-atras-pessoa', inicio: 0, fim: 2, z: 1, fallback: null },
      ] },
    );
    const it = visual(m);
    const r = falhas(it, 'rosto');
    assert.deepEqual(r.map((i) => `${i.instancia}/${i.medidas!.zona}/${i.camada}`).sort(), ['e08/boca/plano', 'e08/olhos/plano']);
    assert.ok(r.every((i) => i.inicio === 0 && i.fim === 2));
    // 500×250 sobre o rosto 500×600: 250/600 > 30% → aviso rosto-coberto.
    const cob = de(it, 'rosto-coberto').filter((i) => i.estado === 'aviso');
    assert.deepEqual(cob.map((i) => i.instancia), ['e08']);
  });

  it('a tinta da legenda sobre a boca é falha na camada legenda', () => {
    const m = medicao(30, () => [caixa('g', 'gancho-cinetico', 'bloco', 100, 260, 300, 100), caixa('legenda-1', null, 'legenda-texto', 400, 780, 300, 60)]);
    const r = falhas(visual(m), 'rosto');
    assert.equal(r.length, 1);
    assert.equal(r[0]!.camada, 'legenda');
    assert.equal(r[0]!.medidas!.zona, 'boca');
  });

  it('texto atrás da pessoa que caiu no fallback (sem recorte) volta a contar', () => {
    const m = medicao(30, () => [caixa('e09', 'texto-atras-pessoa', 'bloco', 200, 560, 700, 150)], {
      instancias: [{ id: 'e09', tipo: 'bloco', bloco: 'texto-atras-pessoa', inicio: 0, fim: 1, z: 1, fallback: 'sem-mascara' }],
    });
    assert.equal(falhas(visual(m), 'rosto').length, 1);
  });

  it('callout ancorado ao rosto pode encostar no rosto (sem aviso de cobertura)', () => {
    const m = medicao(30, () => [caixa('e10', 'callout-rosto', 'bloco', 300, 400, 500, 170)], {
      instancias: [{ id: 'e10', tipo: 'bloco', bloco: 'callout-rosto', inicio: 0, fim: 1, z: 1, fallback: null }],
    });
    const it = visual(m);
    assert.equal(de(it, 'rosto-coberto').filter((i) => i.estado !== 'ok').length, 0);
    assert.equal(falhas(it, 'rosto').length, 0);
  });

  it('colisão legenda × bloco, blocos sobrepostos e disputa de atenção', () => {
    const m = medicao(30, () => [
      caixa('legenda-1', null, 'legenda', 200, 1200, 600, 150),
      caixa('e01', 'card-numero', 'bloco', 100, 1150, 700, 100), // encosta na legenda
      caixa('e02', 'lista-checklist', 'bloco', 100, 260, 800, 450), // grande
      caixa('e03', 'comparacao-mito-verdade', 'bloco', 450, 600, 500, 450), // grande (11%), sobre e02
    ]);
    const it = visual(m, null);
    assert.deepEqual(falhas(it, 'colisao-legenda').map((i) => [i.instancia, i.camada]), [['e01', 'plano']]);
    assert.deepEqual(falhas(it, 'colisao-blocos').map((i) => [i.instancia, i.medidas!.outra]), [['e02', 'e03']]);
    const d = falhas(it, 'disputa-atencao');
    assert.equal(d.length, 1);
    assert.deepEqual(d[0]!.medidas!.instancias, ['e02', 'e03']);
  });

  it('gancho medido: nada além da legenda nos 3 primeiros segundos é falha; câmera conta', () => {
    const so = medicao(120, () => [caixa('legenda-1', null, 'legenda', 200, 1100, 600, 150)]);
    const g = de(visual(so), 'gancho-medido')[0]!;
    assert.equal(g.estado, 'falha');
    assert.equal(g.camada, 'plano');
    const cam = medicao(120, () => [caixa('legenda-1', null, 'legenda', 200, 1100, 600, 150)], {}, (q) => (q > 20 && q < 40 ? { escala: 1.1, x: -54, y: -96 } : null));
    assert.equal(de(visual(cam), 'gancho-medido')[0]!.estado, 'ok');
  });

  it('flash em tela cheia não conta como invasão; fallback do rastreamento vira aviso', () => {
    const m = medicao(30, () => [caixa('e05', 'flash', 'tela-cheia', 0, 0, 1080, 1920)], {
      instancias: [{ id: 'e06', tipo: 'bloco', bloco: 'callout-rosto', inicio: 0.5, fim: 1, z: 1, fallback: 'fixo' }],
      avisosBlocos: [{ instancia: 'e06', bloco: 'callout-rosto', codigo: 'sem-rosto', mensagem: 'sem rosto', fallback: 'fixo' }],
    });
    const it = visual(m, null);
    assert.equal(falhas(it, 'safe-zone').length, 0);
    const fb = de(it, 'fallback-rastreamento');
    assert.equal(fb.length, 1);
    assert.equal(fb[0]!.estado, 'aviso');
    assert.equal(fb[0]!.camada, 'rastreamento');
    assert.equal(fb[0]!.inicio, 0.5);
  });
});

describe('QA: contraste da legenda', () => {
  it('luminância e razão WCAG', () => {
    assert.equal(luminanciaHex('#FFFFFF'), 1);
    assert.equal(luminanciaHex('#000000'), 0);
    assert.equal(razaoContraste(1, 0), 21);
    const cinza = new Uint8Array(270 * 480).fill(20);
    for (let y = 0; y < 48; y++) for (let x = 0; x < 270; x++) cinza[y * 270 + x] = 255; // topo branco (192 px do quadro)
    assert.equal(luminanciaFundo(cinza, 270, 480, { x: 0, y: 0, w: 1080, h: 150 }), 1);
    assert.ok(luminanciaFundo(cinza, 270, 480, { x: 0, y: 1000, w: 1080, h: 200 })! < 0.01);
  });

  it('texto branco sobre fundo claro: falha com o pior instante; com contorno o mínimo é 1,5, sem ele 3', () => {
    const amostras = [
      { frase: 'f001', inicio: 0, fim: 2, t: 0.5, luminanciaFundo: 0.02 },
      { frase: 'f002', inicio: 2, fim: 4, t: 2.5, luminanciaFundo: 0.4 },
      { frase: 'f002', inicio: 2, fim: 4, t: 3.5, luminanciaFundo: 0.85 }, // camisa branca
    ];
    const com = analisarContraste(amostras, { texto: '#FFFFFF', ativa: '#FFD400', contornoPx: 6 });
    assert.equal(com.length, 1);
    assert.equal(com[0]!.instancia, 'f002');
    assert.equal(com[0]!.t, 3.5);
    assert.equal(com[0]!.camada, 'legenda');
    assert.equal(com[0]!.medidas!.minimo, LIMIARES_QA.contrasteMinComContorno);
    const sem = analisarContraste(amostras.slice(0, 2), { texto: '#FFFFFF', ativa: '#FFD400', contornoPx: 0 });
    assert.deepEqual(sem.map((i) => i.instancia), ['f002']); // 1,05/0,45 = 2,3 < 3 (com contorno passaria)
  });
});

describe('QA: ritmo', () => {
  it('gancho, motion pesado (aviso acima do máximo, falha acima de máximo + 2 s) e estático', () => {
    const it = analisarRitmo({
      duracaoS: 60,
      juncoes: [30],
      eventos: [
        { id: 'a', inicio: 4, fim: 8, pesado: true, tipo: 'card' },
        { id: 'b', inicio: 8.5, fim: 13.5, pesado: true, tipo: 'lista' }, // a+b: 9,5 s sem respiro → aviso
        { id: 'c', inicio: 15, fim: 26, pesado: true, tipo: 'comparacao' }, // 11 s → falha
      ],
      maxMotionSeguidoS: 8,
      intervaloCorteMaxS: 4,
    });
    assert.equal(de(it, 'gancho')[0]!.estado, 'falha');
    const mo = de(it, 'motion-pesado');
    assert.deepEqual(mo.map((i) => [i.estado, i.inicio, i.fim]), [['aviso', 4, 13.5], ['falha', 15, 26]]);
    // Livres: 0–4 (4 s), 13,5–15, 26–30 (junção), 30–60 → 30 s: falha (> 8 s).
    const est = de(it, 'estatico');
    assert.deepEqual(est.map((i) => [i.estado, i.inicio, i.fim, i.camada]), [['falha', 30, 60, 'plano']]);
  });

  it('estático entre 1,5× e 2× o intervalo de corte é aviso', () => {
    const it = analisarRitmo({ duracaoS: 10, juncoes: [], eventos: [{ id: 'g', inicio: 0, fim: 3, pesado: false, tipo: 'gancho' }], intervaloCorteMaxS: 4 });
    assert.deepEqual(de(it, 'estatico').map((i) => i.estado), ['aviso']); // 7 s: > 6, < 8
    assert.equal(de(it, 'gancho')[0]!.estado, 'ok');
  });
});

describe('QA: sincronia', () => {
  const palavras = [
    { clipe: 'clipe-01', indice: 0, texto: 'músculo', inicio: 10.0, fim: 10.5 },
    { clipe: 'clipe-01', indice: 1, texto: 'frontal', inicio: 10.6, fim: 11.1 },
  ];

  it('borda de corte dentro da palavra: falha na camada cortes com o candidato; na pausa ou na tolerância passa', () => {
    const it = analisarCortesPalavra(
      [
        { t: 5, clipe: 'clipe-01', lado: 'saida', tOriginal: 10.3, candidato: 'rt-01-m1' },
        { t: 5, clipe: 'clipe-01', lado: 'entrada', tOriginal: 10.55 }, // pausa
        { t: 7, clipe: 'clipe-01', lado: 'saida', tOriginal: 11.08 }, // 20 ms do fim: tolerância
      ],
      palavras,
    );
    assert.equal(it.length, 1);
    assert.equal(it[0]!.camada, 'cortes');
    assert.equal(it[0]!.t, 5);
    assert.equal(it[0]!.medidas!.candidato, 'rt-01-m1');
    assert.match(it[0]!.dica!, /--candidato rt-01-m1 --acao manter/);
    assert.equal(analisarCortesPalavra([{ t: 1, clipe: 'clipe-01', lado: 'saida', tOriginal: 10.55 }], palavras)[0]!.estado, 'ok');
  });

  it('borda confirmada pela conferência perto da ponta da palavra passa; no meio da palavra ou sem conferência, falha (V13)', () => {
    const perto = { t: 5, clipe: 'clipe-01', lado: 'saida' as const, tOriginal: 10.45 }; // 50 ms antes do fim de "músculo"
    const meio = { t: 6, clipe: 'clipe-01', lado: 'entrada' as const, tOriginal: 10.85 };
    const cortada = [{ clipe: 'clipe-01', indice: 0, texto: 'músculo', tEditado: 5 }];
    // Sem conferência: o whisper manda.
    assert.equal(analisarCortesPalavra([perto], palavras, cortada).filter((i) => i.estado === 'falha').length, 1);
    // Conferência confirmou a borda: o whisper errou a ponta; nem a borda nem a marca da timeline falham.
    assert.equal(analisarCortesPalavra([perto], palavras, cortada, () => true)[0]!.estado, 'ok');
    // Confirmação no meio da palavra não basta (pausa dentro da palavra é corte de verdade).
    assert.equal(analisarCortesPalavra([meio], palavras, [], () => true)[0]!.estado, 'falha');
    // A folga confirmada vai até 0,1 s da ponta ("chata" acabava 80 ms antes); mais longe, falha.
    assert.equal(analisarCortesPalavra([{ ...perto, tOriginal: 10.41 }], palavras, [], () => true)[0]!.estado, 'ok');
    assert.equal(analisarCortesPalavra([{ ...perto, tOriginal: 10.38 }], palavras, [], () => true)[0]!.estado, 'falha');
    // Borda não confirmada: falha mesmo perto da ponta.
    assert.equal(analisarCortesPalavra([perto], palavras, [], () => false)[0]!.estado, 'falha');
  });

  it('palavra ativa fora da fala; palavra sem duração usa a janela das vizinhas; texto diferente = legenda desatualizada', () => {
    const fala = [
      { texto: 'o', inicio: 1.0, fim: 1.2 },
      { texto: 'tal', inicio: 1.3, fim: 1.3 }, // sem duração (whisper)
      { texto: 'botox', inicio: 1.3, fim: 1.8 },
    ];
    const ok = analisarLegendaSincronia(
      [
        { frase: 'f1', texto: 'o', quadro: 30, indice: 0 },
        { frase: 'f1', texto: 'tal', quadro: 41, indice: 1 }, // 1,367 s: entre 1,2 e 1,8
        { frase: 'f1', texto: 'botox', quadro: 39, indice: 2 },
      ],
      fala,
      30,
    );
    assert.equal(ok[0]!.estado, 'ok');
    const atrasada = analisarLegendaSincronia([{ frase: 'f2', texto: 'botox', quadro: 60, indice: 2 }], fala, 30);
    assert.equal(atrasada[0]!.estado, 'falha');
    assert.equal(atrasada[0]!.camada, 'legenda');
    assert.equal(atrasada[0]!.instancia, 'f2');
    const velha = analisarLegendaSincronia([{ frase: 'f3', texto: 'outra', quadro: 30, indice: 0 }], fala, 30);
    assert.equal(velha[0]!.id, 'legenda-desatualizada');
    assert.equal(velha[0]!.camada, 'composicao');
  });

  it('SFX fora do evento ou fora do quadro vira aviso', () => {
    const ev = new Map([['e1', { inicio: 2, fim: 3 }]]);
    assert.equal(analisarSfx([{ id: 's1', evento: 'e1', t: 2 - 0.0005 + 0 }], ev, 30)[0]!.estado, 'ok');
    const r = analisarSfx([{ id: 's2', evento: 'e1', t: 5 }, { id: 's3', evento: null, t: 1.017 }], ev, 30);
    assert.deepEqual(r.map((i) => [i.instancia ?? null, i.estado]), [['e1', 'aviso'], [null, 'aviso']]);
  });
});

describe('QA: áudio', () => {
  /** 3 s estéreo a 48 kHz: seno 0,3; de 1,0 a 1,5 s estourado (+12 dB, cortado em 1); depois de 1,8 s, silêncio. */
  function pcm(): Float32Array {
    const taxa = 48000;
    const a = new Float32Array(taxa * 3 * 2);
    for (let i = 0; i < taxa * 3; i++) {
      const t = i / taxa;
      let v = t < 1.8 ? 0.3 * Math.sin(2 * Math.PI * 220 * t) : 0;
      if (t >= 1 && t < 1.5) v = Math.max(-1, Math.min(1, v * 4));
      a[2 * i] = v;
      a[2 * i + 1] = v;
    }
    return a;
  }

  it('mede clipping, pico por janela e silêncio no fim', () => {
    const m = medirPcm(pcm(), 48000, 2);
    assert.equal(m.picoAmostraDbfs, 0);
    assert.equal(m.clipping.length, 1);
    assert.ok(Math.abs(m.clipping[0]!.inicio - 1) < 0.01 && Math.abs(m.clipping[0]!.fim - 1.5) < 0.01, JSON.stringify(m.clipping));
    assert.equal(m.acimaDoPico.length, 1);
    assert.ok(m.acimaDoPico[0]!.inicio >= 0.9 && m.acimaDoPico[0]!.fim <= 1.6, JSON.stringify(m.acimaDoPico));
    assert.ok(Math.abs(m.silencioFinalS - 1.2) < 0.06, String(m.silencioFinalS));
  });

  it('loudness fora do alvo, pico localizado e clipping na camada mixagem; silêncio no fim na camada cortes', () => {
    const it = analisarAudio({ fonte: 'x.mp4', medidas: medirPcm(pcm(), 48000, 2), loudness: { lufs: -11.5, picoDbtp: 1.2 }, ducking: { diferencaDb: 12 } });
    assert.equal(falhas(it, 'loudness')[0]!.camada, 'mixagem');
    const pk = falhas(it, 'pico');
    assert.equal(pk.length, 1);
    assert.ok(pk[0]!.inicio! >= 0.9 && pk[0]!.fim! <= 1.6);
    assert.equal(falhas(it, 'clipping')[0]!.camada, 'mixagem');
    const s = falhas(it, 'silencio-final')[0]!;
    assert.equal(s.camada, 'cortes');
    assert.equal(de(it, 'ducking')[0]!.estado, 'aviso');
  });

  it('áudio dentro da D20 passa', () => {
    const taxa = 48000;
    const a = new Float32Array(taxa * 2);
    for (let i = 0; i < taxa; i++) a[2 * i] = a[2 * i + 1] = 0.3 * Math.sin(2 * Math.PI * 220 * (i / taxa));
    const it = analisarAudio({ fonte: 'x', medidas: medirPcm(a, taxa, 2), loudness: { lufs: -14.2, picoDbtp: -1.6 }, ducking: { diferencaDb: 22 } });
    assert.ok(it.every((i) => i.estado === 'ok'), JSON.stringify(it.filter((i) => i.estado !== 'ok')));
  });
});

describe('QA: MP4', () => {
  const bom = (): EntradaMp4 => ({
    arquivo: 'x.mp4',
    duracaoTimelineS: 10,
    fps: 30,
    sondagem: {
      video: { codec: 'h264', fpsNominal: '30/1', fpsMedio: '30/1', duracaoS: 10, quadros: 300 },
      audio: { codec: 'aac', taxa: 48000, canais: 2, duracaoS: 10.01 },
      intervalos: [0.033333],
      pacotes: 300,
      decodificacao: { ok: true, erros: '' },
    },
    d20: { ok: true, problemas: [] },
  });

  it('conforme: tudo ok', () => {
    assert.ok(analisarMp4(bom()).every((i) => i.estado === 'ok'));
  });

  it('VFR, duração fora de ±1 quadro, sem áudio, corrompido e fora da D20: falhas na camada render', () => {
    const e = bom();
    e.sondagem.intervalos = [0.033333, 0.041667];
    e.sondagem.video!.duracaoS = 10.1;
    e.sondagem.audio = null;
    e.sondagem.decodificacao = { ok: false, erros: 'Invalid NAL unit' };
    e.d20 = { ok: false, problemas: ['perfil Main'] };
    const it = analisarMp4(e);
    assert.deepEqual(it.filter((i) => i.estado === 'falha').map((i) => i.regra).sort(), ['d20', 'mp4-audio', 'mp4-duracao', 'mp4-fps', 'mp4-integro']);
    assert.ok(it.every((i) => i.estado === 'ok' || i.camada === 'render'));
  });
});

describe('QA: folhas de risco e resumo', () => {
  it('agrupa falhas, gancho, transições e rastreamento em instantes de quadro', () => {
    const itens: ItemQa[] = [
      { id: 'a', regra: 'rosto', categoria: 'visual', estado: 'falha', t: 5.01, inicio: 4, fim: 7, instancia: 'e08', mensagem: '' },
      { id: 'b', regra: 'corte-palavra', categoria: 'sincronia', estado: 'falha', t: 12, inicio: 12, fim: 12, mensagem: '' },
      { id: 'c', regra: 'loudness', categoria: 'audio', estado: 'ok', mensagem: '' },
    ];
    const g = instantesDeRisco({ itens, duracaoS: 20, fps: 30, juncoes: [12], transicoes: [{ t: 15, motivo: 'entrada x01' }], rastreamento: [{ id: 'e07', inicio: 2, fim: 4, bloco: 'callout-rosto' }] });
    assert.deepEqual(g.map((x) => x.nome), ['problemas', 'gancho', 'transicoes', 'rastreamento']);
    const p = g[0]!.instantes;
    assert.deepEqual(p.map((x) => x.t), [4.1, 5, 6.9, 12]);
    assert.ok(p.every((x) => Math.abs(x.t * 30 - Math.round(x.t * 30)) < 1e-6));
    assert.deepEqual(g[1]!.instantes.map((x) => x.t), [0, 0.5, 1, 1.5, 2, 2.5]);
    assert.equal(g[2]!.instantes.length, 4);
    assert.deepEqual(g[3]!.instantes.map((x) => x.t), [2.1, 3, 3.9]);
    const r = resumir(itens);
    assert.equal(r.aprovado, false);
    assert.equal(r.falhas, 2);
    assert.equal(r.porCategoria.audio.ok, 1);
  });

  it('folha com instantes avulsos: ordena, tira repetidos e decodifica só o trecho', () => {
    const p = planejarFolha({ duracaoS: 60, largura: 1080, altura: 1920 }, { instantes: [30, 2.5, 30, 70, 10], larguraCelula: 270 });
    assert.deepEqual(p.tempos, [2.5, 10, 30]);
    assert.equal(p.intervaloS, 0);
    assert.equal(p.inicioS, 2.5);
    assert.ok(Math.abs(p.fimS - 30.1) < 1e-9);
    assert.equal(p.quadros.length, 3);
    assert.throws(() => planejarFolha({ duracaoS: 10, largura: 1080, altura: 1920 }, { instantes: [20] }), /instantes/);
  });
});

// ------------------------------------------------------------ CLI

describe('qa: erros de uso', () => {
  it('sem projeto, --versao sem --final e versão inválida saem com código 2', () => {
    const pasta = join(tmp, 'uso');
    mkdirSync(pasta, { recursive: true });
    const a = cli(['qa'], { SEUEDITOR_PASTA: pasta });
    assert.equal(a.codigo, 2);
    assert.equal(a.env.erros[0]?.codigo, 'projeto-ausente');
    const b = cli(['qa', 'x', '--versao', 'v2'], { SEUEDITOR_PASTA: pasta });
    assert.equal(b.codigo, 2);
    assert.equal(b.env.erros[0]?.codigo, 'opcoes-conflitantes');
    const c = cli(['qa', 'x', '--final', '--versao', 'dois'], { SEUEDITOR_PASTA: pasta });
    assert.equal(c.codigo, 2);
    assert.equal(c.env.erros[0]?.codigo, 'versao-invalida');
  });

  it('projeto sem composição sai com código 1', () => {
    const pasta = join(tmp, 'sem-comp');
    mkdirSync(join(pasta, 'projetos', 'p1'), { recursive: true });
    writeFileSync(join(pasta, 'projetos', 'p1', 'projeto.json'), JSON.stringify({ versao: 1, nome: 'p1', slug: 'p1', pasta: 'p1', clipes: [] }));
    const a = cli(['qa', 'p1'], { SEUEDITOR_PASTA: pasta });
    assert.equal(a.codigo, 1, JSON.stringify(a.env));
    assert.equal(a.env.erros[0]?.codigo, 'composicao-ausente');
    assert.match(a.env.erros[0]?.dica ?? '', /compor p1/);
  });

  it('versão final inexistente', { skip: semProjeto(LIMPO) }, () => {
    const r = cli(['qa', LIMPO, '--final', '--versao', 'v99', '--sem-folhas'], { SEUEDITOR_PASTA: TRABALHO });
    assert.equal(r.codigo, 1);
    assert.equal(r.env.erros[0]?.codigo, 'final-inexistente');
    assert.match(r.env.erros[0]?.dica ?? '', /v1/);
  });
});

// ------------------------------------------------------------ critérios 1 e 2

type Esperado = { defeitos: { defeito: string; regra: string; camada: string; instancia?: string; inicio?: number; fim?: number; t?: number }[] };

describe('critério 1: defeitos plantados', { skip: semProjeto(PLANTADO) }, () => {
  it('o QA aponta cada defeito no tempo e na camada certos', () => {
    const r = cli(['qa', PLANTADO, '--final'], { SEUEDITOR_PASTA: TRABALHO });
    assert.equal(r.codigo, 0, JSON.stringify(r.env.erros));
    assert.equal(r.env.ok, true);
    const d = r.env.dados as { aprovado: boolean; itens: ItemQa[]; folhas: { grupo: string; arquivo: string }[] };
    assert.equal(d.aprovado, false);
    assert.ok(r.env.avisos.some((a) => a.codigo === 'qa-reprovado'));
    const esperado = JSON.parse(readFileSync(join(EVIDENCIAS, 'plantado-esperado.json'), 'utf8')) as Esperado;
    const achados: Record<string, string> = {};
    for (const e of esperado.defeitos) {
      const candidatos = falhas(d.itens, e.regra).filter((i) => i.camada === e.camada && (!e.instancia || i.instancia === e.instancia));
      const bate = candidatos.find((i) =>
        e.t !== undefined
          ? Math.abs((i.t ?? -99) - e.t) <= 0.05
          : (i.inicio ?? -1) <= (e.fim ?? 0) + 0.1 && (i.fim ?? -1) >= (e.inicio ?? 0) - 0.1 && (i.t ?? -1) >= (e.inicio ?? 0) - 0.1 && (i.t ?? -1) <= (e.fim ?? 0) + 0.1,
      );
      assert.ok(bate, `${e.defeito}: nenhum item ${e.regra}/${e.camada} em ${e.t ?? `${e.inicio}–${e.fim}`}. Achados: ${JSON.stringify(candidatos.map((i) => [i.instancia, i.inicio, i.fim, i.t]))}`);
      achados[e.defeito] = bate.mensagem;
    }
    // O bloco sobre o rosto: olhos e boca.
    assert.deepEqual(falhas(d.itens, 'rosto').filter((i) => i.instancia === 'e08-preco').map((i) => i.medidas!.zona).sort(), ['boca', 'olhos']);
    // A safe zone acusada é a da frase movida (base), e o clipping cai no trecho estourado.
    const sf = falhas(d.itens, 'safe-zone');
    assert.ok(sf.every((i) => i.camada === 'legenda' && i.medidas!.lado === 'base'));
    assert.ok(falhas(d.itens, 'clipping').every((i) => i.inicio! >= 39.9 && i.fim! <= 44.1));
    // O MP4 em si está conforme (os defeitos são de conteúdo).
    assert.equal(d.itens.filter((i) => i.categoria === 'mp4' && i.estado !== 'ok').length, 0);
    // Folhas de risco.
    assert.ok(d.folhas.some((f) => f.grupo === 'problemas'));
    for (const f of d.folhas) assert.ok(existsSync(f.arquivo), f.arquivo);
    mkdirSync(EVIDENCIAS, { recursive: true });
    writeFileSync(join(EVIDENCIAS, 'criterio-1.json'), JSON.stringify({ achados, resumo: (r.env.dados as { resumo: unknown }).resumo }, null, 2) + '\n');
  });
});

describe('critério 2: projeto limpo', { skip: semProjeto(LIMPO) }, () => {
  it('img-8415 passa sem falhas nem avisos', () => {
    const r = cli(['qa', LIMPO, '--final'], { SEUEDITOR_PASTA: TRABALHO });
    assert.equal(r.codigo, 0, JSON.stringify(r.env.erros));
    const d = r.env.dados as { aprovado: boolean; resumo: { ok: number; falhas: number; avisos: number }; itens: ItemQa[]; final: { versao: string } };
    assert.equal(d.aprovado, true, JSON.stringify(d.itens.filter((i) => i.estado !== 'ok')));
    assert.equal(d.resumo.falhas, 0);
    // V11: o plano deste projeto é da v1 (T18), anterior ao QA de densidade. As regras de densidade
    // apontam nele só avisos verdadeiros para o ritmo padrao (trechos parados de 6 a 7 s, punch-in
    // repetido em 6 s, eventos sem "nota"); fora delas, nenhum aviso.
    const naoDensidade = d.itens.filter((i) => i.estado !== 'ok' && !i.regra.startsWith('densidade-'));
    assert.equal(naoDensidade.length, 0, JSON.stringify(naoDensidade));
    assert.ok(d.itens.filter((i) => i.regra.startsWith('densidade-')).every((i) => i.estado !== 'falha'));
    assert.ok(d.itens.some((i) => i.regra === 'densidade-eventos'));
    assert.ok(r.env.avisos.every((a) => a.codigo !== 'qa-reprovado'));
    // Todas as categorias foram conferidas.
    for (const c of ['visual', 'ritmo', 'sincronia', 'audio', 'mp4']) assert.ok(d.itens.some((i) => i.categoria === c), c);
    mkdirSync(EVIDENCIAS, { recursive: true });
    writeFileSync(join(EVIDENCIAS, 'criterio-2.json'), JSON.stringify({ final: d.final, resumo: d.resumo, itens: d.itens.map((i) => `${i.categoria}/${i.regra}: ${i.mensagem}`) }, null, 2) + '\n');
  });
});
