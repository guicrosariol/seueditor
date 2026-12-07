// V05: layouts do vídeo da pessoa (scripts/layout.ts) e o campo `layout` do plano.
//
// Puro (sem motor): segmentos do plano e o padrão do estilo, geometria de cada layout,
// recorte pela cabeça, transição quadro a quadro, rosto levado à tela, fundo em cinza
// composto, marcação/animação (sem transform no CSS, para o lint do HyperFrames) e a
// validação do `layout` no decupagem.json.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { ocupaAreaLivre } from '../pacote/scripts/composicao.ts';
import { carregarEstilo } from '../pacote/scripts/estilo.ts';
import {
  amostraNaTela,
  cinzaComLayout,
  DIVISAO_PX,
  estadoDoLayout,
  alvosAreaLivre,
  htmlLayout,
  LAYOUT_DO_ESTILO,
  limitesCabeca,
  quadroLayout,
  resolverLayouts,
  rostoNaTela,
  segmentosDoPlano,
  transformacaoCopia,
  trechosDoEstilo,
  vaziosNaAreaLivre,
  FOLGA_LAYOUT_Q,
  type PlanoLayout,
} from '../pacote/scripts/layout.ts';
import type { AmostraRosto } from '../pacote/scripts/rastreamento.ts';

const tk = new Map<string, string>([
  ['--safe-topo', '240px'],
  ['--safe-base', '440px'],
  ['--safe-esquerda', '64px'],
  ['--safe-direita', '150px'],
  ['--espaco-md', '32px'],
  ['--legenda-max-linhas', '1'],
  ['--legenda-tamanho', '56px'],
  ['--duracao-entrada', '220ms'],
  ['--raio-grande', '28px'],
]);

/** Amostra com a cabeça (zona rosto) em px do quadro original. */
function amostra(t: number, x0: number, y0: number, x1: number, y1: number): AmostraRosto {
  const c = { x: x0 / 1080, y: y0 / 1920, w: (x1 - x0) / 1080, h: (y1 - y0) / 1920 };
  const malha = { x: c.x + c.w * 0.15, y: c.y + c.h * 0.3, w: c.w * 0.7, h: c.h * 0.6 };
  return {
    t, detectado: true, confianca: 0.9, interpolado: false, caixa: malha,
    olhos: { esquerdo: { x: 0.42, y: malha.y + 0.05 }, direito: { x: 0.58, y: malha.y + 0.05 }, centro: { x: 0.5, y: malha.y + 0.05 } },
    pontos: null, rotacao: null,
    zonas: { rosto: c, olhos: { x: malha.x, y: malha.y + 0.03, w: malha.w, h: 0.04 }, boca: { x: malha.x + 0.05, y: malha.y + malha.h - 0.06, w: malha.w - 0.1, h: 0.04 } },
    pessoa: null,
  };
}

/** Rosto de 10 s, a 10 Hz, com a cabeça em 300–780 × 700–1500 px. */
const rosto = { amostras: Array.from({ length: 100 }, (_, i) => amostra(i / 10, 300, 700, 780, 1500)) };

function plano(trechos: { inicio: number; fim: number; layout: string; copias?: number; rotulos?: string[] }[], padrao = 'tela-cheia'): PlanoLayout {
  const segs = segmentosDoPlano(
    trechos.map((t) => ({ ...t, layout: t.layout as never, quadros: [Math.round(t.inicio * 30), Math.round(t.fim * 30)] as [number, number] })),
    padrao as never,
    300,
  );
  return resolverLayouts(segs, padrao as never, rosto, tk);
}

describe('layout: segmentos e padrão do estilo', () => {
  it('preenche os vãos com o padrão e marca a origem', () => {
    const p = plano([{ inicio: 2, fim: 4, layout: 'janela' }], 'metade-inferior');
    assert.deepEqual(p.segmentos.map((s) => [s.q0, s.q1, s.estado.layout, s.origem]), [
      [0, 60, 'metade-inferior', 'padrao'],
      [60, 120, 'janela', 'plano'],
      [120, 300, 'metade-inferior', 'padrao'],
    ]);
    assert.equal(p.ativo, true);
  });

  it('só tela cheia: plano inativo (a composição fica a da v1)', () => {
    assert.equal(plano([]).ativo, false);
    assert.equal(plano([{ inicio: 1, fim: 2, layout: 'tela-cheia' }]).ativo, false);
  });

  it('layout_padrao dos estilos: Tech/Mono = metade-inferior, Pop/Cor = janela, Creator sem layout', () => {
    assert.equal(LAYOUT_DO_ESTILO[carregarEstilo('tech-mono').estilo.camera_e_legenda.layout_padrao!], 'metade-inferior');
    assert.equal(LAYOUT_DO_ESTILO[carregarEstilo('pop-cor').estilo.camera_e_legenda.layout_padrao!], 'janela');
    assert.equal(carregarEstilo('dinamico-creator').estilo.camera_e_legenda.layout_padrao, undefined);
  });
});

describe('layout: padrão do estilo só onde há bloco (rodada 2)', () => {
  const q = (a: number, b: number) => [Math.round(a * 30), Math.round(b * 30)] as [number, number];
  const comEstilo = (blocos: [number, number][], explicitos: { inicio: number; fim: number; layout: string }[] = [], quadros = 1800) => {
    const exp = explicitos.map((t) => ({ ...t, layout: t.layout as never, quadros: q(t.inicio, t.fim) }));
    const est = trechosDoEstilo(blocos, 'metade-inferior', exp, quadros, { transicaoQ: 10 });
    return { est, segs: segmentosDoPlano([...exp, ...est], 'tela-cheia', quadros) };
  };

  it('sem blocos, o vídeo fica em tela cheia mesmo no Tech/Mono', () => {
    const { est, segs } = comEstilo([]);
    assert.deepEqual(est, []);
    assert.deepEqual(segs.map((s) => [s.q0, s.q1, s.trecho.layout]), [[0, 1800, 'tela-cheia']]);
    assert.equal(resolverLayouts(segs, 'tela-cheia', rosto, tk).ativo, false);
  });

  it('blocos que não ocupam a área livre (callout, punch-in, texto atrás, barra) não abrem o layout', () => {
    const base = { zonaFinal: 'terco-superior', usaRastreamento: null, bloco: 'card-numero' } as const;
    assert.equal(ocupaAreaLivre({ ...base, camadaFinal: 'sobreposto' }), true);
    assert.equal(ocupaAreaLivre({ ...base, camadaFinal: 'camera', zonaFinal: 'tela-cheia', bloco: 'punch-in-olhos' }), false);
    assert.equal(ocupaAreaLivre({ ...base, camadaFinal: 'sobreposto', zonaFinal: 'ancorado-rosto', usaRastreamento: 'rosto', bloco: 'callout-rosto' }), false);
    assert.equal(ocupaAreaLivre({ ...base, camadaFinal: 'sobreposto', usaRastreamento: 'mascara', bloco: 'texto-atras-pessoa' }), false);
    assert.equal(ocupaAreaLivre({ ...base, camadaFinal: 'sobreposto', bloco: 'barra-progresso' }), false);
  });

  it('V13: o layout abre junto com o bloco e começa a fechar uma transição antes do fim dele; no resto, tela cheia', () => {
    const { segs } = comEstilo([q(20, 24)]);
    assert.deepEqual(segs.map((s) => [s.q0, s.q1, s.trecho.layout, s.origem]), [
      [0, 600, 'tela-cheia', 'padrao'],
      [600, 710, 'metade-inferior', 'padrao'],
      [710, 1800, 'tela-cheia', 'padrao'],
    ]);
  });

  it('V11: dois blocos com buraco até a folga (0,3 s) viram um trecho só; buraco maior volta para tela cheia', () => {
    assert.equal(FOLGA_LAYOUT_Q, 9);
    assert.deepEqual(comEstilo([q(20, 23), [698, 810]]).est.map((t) => t.quadros), [[600, 800]]);
    assert.deepEqual(comEstilo([q(20, 23), q(24, 27)]).est.map((t) => t.quadros), [[600, 680], [720, 800]]);
  });

  it('V11: o layout do estilo nunca deixa a área livre vazia por mais que a folga', () => {
    const blocos: [number, number][] = [q(0.5, 2), q(2.6, 3.4), q(3.5, 6), q(9, 9.4), q(20, 21)];
    const { est } = comEstilo(blocos);
    for (const t of est) assert.deepEqual(vaziosNaAreaLivre(t.quadros, blocos), [], JSON.stringify(t.quadros));
  });

  it('V11: vaziosNaAreaLivre acha os buracos da área livre maiores que a folga', () => {
    assert.deepEqual(vaziosNaAreaLivre([0, 300], [[0, 100], [105, 200]]), [[200, 300]]);
    assert.deepEqual(vaziosNaAreaLivre([0, 300], [[20, 100], [130, 295]]), [[0, 20], [100, 130]]);
    assert.deepEqual(vaziosNaAreaLivre([0, 300], [[5, 295]]), []);
  });

  it('sobra curta até o começo ou um trecho do plano é engolida; trecho curto é estendido; o plano vence', () => {
    const { est } = comEstilo([q(0.2, 2), q(10, 10.3), q(10.7, 10.95)], [{ inicio: 11, fim: 15, layout: 'tela-cheia' }]);
    assert.deepEqual(est.map((t) => t.quadros), [[0, 50], [291, 310], [319, 330]]);
    // Bloco dentro de um trecho do plano: o plano manda, o estilo não entra.
    assert.deepEqual(comEstilo([q(12, 14)], [{ inicio: 11, fim: 15, layout: 'tela-cheia' }]).est, []);
    // Curto: cresce só dentro da folga (bloco de 6 quadros: 9 antes, 9 depois).
    assert.deepEqual(comEstilo([q(5, 5.2)]).est.map((t) => t.quadros), [[141, 160]]);
  });

  it('o layout.padrao explícito do plano vale no vídeo todo', () => {
    const segs = segmentosDoPlano([], 'metade-inferior', 1800);
    assert.deepEqual(segs.map((s) => [s.q0, s.q1, s.trecho.layout]), [[0, 1800, 'metade-inferior']]);
  });
});

describe('layout: geometria e enquadramento', () => {
  const cab = limitesCabeca(rosto.amostras);

  it('metade-inferior: vídeo na metade de baixo, área livre em cima, legenda na divisão, cabeça inteira', () => {
    const e = estadoDoLayout({ inicio: 0, fim: 1, layout: 'metade-inferior' }, tk, cab);
    const c = e.copias[0]!;
    assert.deepEqual(c.tela, { x: 0, y: DIVISAO_PX, w: 1080, h: 960 });
    assert.equal(c.recorte.w / c.recorte.h, c.tela.w / c.tela.h);
    assert.ok(c.recorte.y <= 700 && c.recorte.y + c.recorte.h >= 1500, JSON.stringify(c.recorte));
    assert.equal(e.linhaBase, 0.5);
    assert.ok(e.areaLivre && e.areaLivre.y === 240 && e.areaLivre.y + e.areaLivre.h < DIVISAO_PX - 28);
  });

  it('janela: cartão 3:4 com cantos e sombra abaixo do terço superior; PIP no canto, acima dos extras', () => {
    const j = estadoDoLayout({ inicio: 0, fim: 1, layout: 'janela' }, tk, cab);
    assert.equal(j.sombra, true);
    assert.equal(j.copias[0]!.raio, 28);
    assert.ok(Math.abs(j.copias[0]!.tela.w / j.copias[0]!.tela.h - 0.75) < 0.01);
    assert.ok(j.areaLivre!.h >= 413, 'cabe um bloco do tamanho de um terço');
    const p = estadoDoLayout({ inicio: 0, fim: 1, layout: 'pip' }, tk, cab);
    assert.ok(p.z > 33 && p.z < 35);
    const r = p.copias[0]!.recorte;
    assert.ok(r.x <= 300 && r.x + r.w >= 780 && r.y <= 700 && r.y + r.h >= 1500, 'o zoom do PIP não corta a cabeça');
  });

  it('grade: 2, 3 e 4 cópias sem sobreposição; looks e rótulos por cópia', () => {
    for (const n of [2, 3, 4]) {
      const e = estadoDoLayout({ inicio: 0, fim: 1, layout: 'grade', copias: n, looks: ['pb'], rotulos: ['ANTES'] }, tk, cab);
      assert.equal(e.copias.length, n);
      for (let a = 0; a < n; a++) for (let b = a + 1; b < n; b++) {
        const x = e.copias[a]!.tela;
        const y = e.copias[b]!.tela;
        assert.ok(!(x.x < y.x + y.w && y.x < x.x + x.w && x.y < y.y + y.h && y.y < x.y + x.h), `cópias ${a} e ${b} de ${n}`);
      }
      assert.equal(e.looks[0], 'pb');
      assert.equal(e.looks[1], 'nenhum');
      assert.equal(e.rotulos[0], 'ANTES');
    }
  });

  it('enquadramento medido por trecho: 100% com a cabeça parada', () => {
    const p = plano([{ inicio: 0, fim: 5, layout: 'metade-superior' }]);
    assert.deepEqual(p.segmentos[0]!.enquadramento, { amostras: 50, inteiras: 50, fracao: 1 });
  });
});

describe('layout: transição e rosto na tela', () => {
  it('a transição anda desde o 1º quadro do segmento e chega no último; as cópias nascem da cópia 1', () => {
    const p = plano([{ inicio: 1, fim: 3, layout: 'grade', copias: 4 }]);
    const s = p.segmentos[1]!;
    assert.ok(s.transicaoQ >= 9 && s.transicaoQ <= 18);
    const antes = quadroLayout(p, 29)!;
    const q0 = quadroLayout(p, 30)!;
    const fim = quadroLayout(p, 30 + s.transicaoQ - 1)!;
    assert.equal(antes.copias[0]!.tela.w, 1080);
    assert.ok(q0.copias[0]!.tela.w < 1080 && q0.copias[0]!.tela.w > 540, 'o 1º quadro já se move');
    assert.deepEqual(fim.copias.map((c) => c.tela), s.estado.copias.map((c) => c.tela));
    assert.equal(antes.copias[3]!.visivel, false);
    assert.equal(q0.copias[3]!.visivel, true);
  });

  it('rosto na tela: a cabeça vai para a metade de baixo e as zonas ficam dentro da caixa', () => {
    const p = plano([], 'metade-inferior');
    const r = rostoNaTela(rosto, p, (x) => x);
    const z = r.amostras[10]!.zonas!.rosto!;
    assert.ok(z.y * 1920 >= DIVISAO_PX - 1, JSON.stringify(z));
    assert.ok((z.y + z.h) * 1920 <= 1920 + 1);
    // Tela cheia: a amostra fica a mesma.
    const tc = plano([]);
    assert.equal(rostoNaTela(rosto, tc, (x) => x), rosto);
  });

  it('amostraNaTela segue a escala da janela', () => {
    const e = estadoDoLayout({ inicio: 0, fim: 1, layout: 'janela' }, tk, limitesCabeca(rosto.amostras));
    const a = amostraNaTela(rosto.amostras[0]!, e.copias[0]!);
    const s = transformacaoCopia(e.copias[0]!).s;
    assert.ok(Math.abs(a.zonas!.rosto!.w - rosto.amostras[0]!.zonas!.rosto!.w * s) < 1e-3);
  });
});

describe('layout: fundo em cinza e marcação', () => {
  it('compõe o fundo do estilo e o vídeo na caixa da cópia', () => {
    const dims = { largura: 108, altura: 192 };
    const base = new Uint8Array(108 * 192).fill(200);
    const p = plano([], 'metade-inferior');
    const g = quadroLayout(p, 10)!;
    const out = cinzaComLayout(base, dims, g, 30);
    assert.equal(out[10 * 108 + 50], 30, 'metade de cima: fundo do estilo');
    assert.equal(out[150 * 108 + 50], 200, 'metade de baixo: vídeo');
    const tc = plano([]);
    assert.equal(cinzaComLayout(base, dims, quadroLayout(tc, 10)!, 30), base);
  });

  it('marcação: embrulho com clip-path, sem transform no CSS; sets no quadro 0 e na transição', () => {
    const p = plano([{ inicio: 2, fim: 4, layout: 'grade', copias: 2 }], 'janela');
    const h = htmlLayout(p, tk, { trilhaRotulos: 80, adiantoS: 0.0005 });
    const v = h.embrulhar('<video id="base"></video>', 'layout-v0', 1);
    assert.match(v, /class="layout-v layout-v-0"/);
    assert.match(v, /clip-path: inset\(/);
    assert.doesNotMatch(v, /transform:/);
    assert.ok(h.anim.some((l) => l.includes("tl.set('.layout-v-0'") && l.includes('"immediateRender":true') && l.endsWith(', 0.0000);')));
    assert.ok(h.anim.some((l) => l.includes("'#layout-v1'") && l.includes('1.9995')));
    assert.equal(h.copias((i) => `<video id="c${i}"></video>`).length, 1);
    assert.equal(h.antes.length, 3);
  });

  it('área livre para o QA: mede a transição de abertura e a de saída, sem a parte que o vídeo cobre (V13)', () => {
    // Antes só se media do fim da transição de abertura até o fim do trecho: o vão com o layout
    // ainda abrindo antes do bloco e fechando depois dele (0:06 e 0:14 do vídeo 1) passava.
    const p = plano([{ inicio: 2, fim: 4, layout: 'metade-inferior' }]);
    const seg = p.segmentos.find((s) => s.estado.layout === 'metade-inferior')!;
    const prox = p.segmentos[p.segmentos.indexOf(seg) + 1]!;
    assert.ok(seg.transicaoQ > 0 && prox.transicaoQ > 0);
    const alvos = alvosAreaLivre(p, 300, 1);
    const qs = alvos.map((a) => a.q);
    assert.ok(qs.includes(seg.q0 + seg.transicaoQ - 1), 'fim da transição de abertura');
    assert.ok(qs.includes(seg.q1 + 1), 'começo da transição de saída');
    assert.ok(!qs.includes(seg.q1 + prox.transicaoQ), 'depois da saída, não');
    const area = seg.estado.areaLivre!;
    const meioSaida = alvos.find((a) => a.q === seg.q1 + Math.floor(prox.transicaoQ / 2));
    assert.ok(!meioSaida || meioSaida.caixa.h < area.h, 'na saída o vídeo já cobre parte da área');
    assert.equal(alvos.find((a) => a.q === seg.q0 + seg.transicaoQ + 3)!.caixa.h, area.h);
  });

  it('grade: o rótulo das células de baixo fica abaixo da faixa da legenda, que está na divisão (V13)', () => {
    const p = plano([{ inicio: 2, fim: 4, layout: 'grade', copias: 3, rotulos: ['LIMPO', 'REVISTA', 'COLORIDO'] }]);
    const h = htmlLayout(p, tk, { trilhaRotulos: 80, adiantoS: 0.0005 });
    const tops = h.rotulos.map((r) => Number(/top: (\d+(?:\.\d+)?)px/.exec(r)![1]));
    assert.equal(tops.length, 3);
    const meiaLegenda = (1 * 56 * 1.1) / 2; // tokens do teste: 1 linha de 56 px
    assert.ok(tops[0]! < DIVISAO_PX - meiaLegenda - 57, `rótulo de cima acima da legenda (${tops[0]})`);
    for (const y of tops.slice(1)) assert.ok(y >= DIVISAO_PX + meiaLegenda, `rótulo de baixo em ${y} invade a faixa da legenda`);
  });
});

describe('decupagem.json: campo layout (V05)', () => {
  const catalogo = lerCatalogoMotion();
  const base = (layout: unknown): Decupagem =>
    ({ versao: 1, eventos: [], layout } as unknown as Decupagem);
  const validar = (d: Decupagem) => validarDecupagem(d, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' });

  it('aceita padrão e trechos e resolve os quadros', () => {
    const r = validar(
      base({
        padrao: 'janela',
        trechos: [
          {
            inicio: 1, fim: 3, layout: 'grade', copias: 2, looks: ['pb', 'nenhum'], rotulos: ['ANTES', 'DEPOIS'],
            fala: 'Olha a diferença: antes e depois da cor.', nota: 'A frase compara as duas versões; as duas cópias lado a lado mostram a comparação.',
          },
        ],
      }),
    );
    assert.deepEqual(r.problemas, []);
    assert.equal(r.plano!.layout!.padrao, 'janela');
    assert.deepEqual(r.plano!.layout!.trechos[0]!.quadros, [30, 90]);
  });

  it('recusa layout desconhecido, trechos sobrepostos, cópias fora da grade e rótulo longo', () => {
    assert.ok(validar(base({ trechos: [{ inicio: 1, fim: 2, layout: 'mosaico' }] })).problemas.length);
    assert.ok(validar(base({ trechos: [{ inicio: 1, fim: 3, layout: 'janela' }, { inicio: 2, fim: 4, layout: 'pip' }] })).problemas.some((p) => /sobrepõem/.test(p.mensagem)));
    assert.ok(validar(base({ trechos: [{ inicio: 1, fim: 3, layout: 'janela', copias: 2 }] })).problemas.some((p) => /só valem na grade/.test(p.mensagem)));
    assert.ok(validar(base({ trechos: [{ inicio: 1, fim: 3, layout: 'grade', rotulos: ['UM RÓTULO LONGO DEMAIS'] }] })).problemas.some((p) => /máximo é 16/.test(p.mensagem)));
  });

  it('V11: trecho sem fala ou sem nota é recusado; a fala tem de ser a que se ouve no trecho', () => {
    const r = validar(base({ trechos: [{ inicio: 1, fim: 3, layout: 'pip' }] }));
    assert.deepEqual(r.problemas.map((p) => p.caminho).sort(), ['layout.trechos[0].fala', 'layout.trechos[0].nota']);
    assert.match(r.problemas.find((p) => p.caminho.endsWith('.fala'))!.mensagem, /enfeite/);
    const palavras = [
      { texto: 'olha', inicio: 1.1, fim: 1.4 },
      { texto: 'esse', inicio: 1.5, fim: 1.7 },
      { texto: 'print', inicio: 1.8, fim: 2.2 },
      { texto: 'agora', inicio: 6, fim: 6.4 },
    ];
    const comFala = (fala: string) =>
      validarDecupagem(base({ trechos: [{ inicio: 1, fim: 3, layout: 'pip', fala, nota: 'O print ocupa a tela e a pessoa vai para o canto.' }] }), { catalogo, duracaoS: 10, pastaProjeto: '/tmp', palavras });
    assert.deepEqual(comFala('Olha esse print').problemas, []);
    assert.ok(comFala('Agora sim').problemas.some((p) => p.caminho === 'layout.trechos[0].fala' && /não é a que se ouve/.test(p.mensagem)));
  });

  it('trecho de menos de 1 s vira aviso; sem o campo, o plano não muda', () => {
    const r = validar(base({ trechos: [{ inicio: 1, fim: 1.5, layout: 'pip' }] }));
    assert.ok(r.avisos.some((a) => a.codigo === 'layout-curto'));
    const sem = validar({ versao: 1, eventos: [] } as unknown as Decupagem);
    assert.deepEqual(sem.plano!.layout, { padrao: null, trechos: [] });
  });
});
