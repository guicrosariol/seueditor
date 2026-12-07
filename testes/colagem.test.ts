// V09: colagem com o material de apoio. Sem motor: região da grade do T10, cronograma e SFX no
// quadro, geometria dos 5 modos (dentro da caixa, sem distorcer), leitura, HTML (vídeo mudo e com
// tempo próprio, nada de transform no CSS), validação do plano, SFX no mixar, cópia inteira do
// B-roll e o fundo composto. A prova renderizada fica em testes/saidas/v09/.

import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import {
  avaliarLeitura,
  caixaColagemTelaCheia,
  faixaLegendaColagem,
  textoDaRegiao,
  linhaTemTinta,
  colunaTemTinta,
  type ImagemCinza,
  cronogramaColagem,
  htmlColagem,
  ITENS_COLAGEM,
  leituraDe,
  lerRegiao,
  LIMIARES_LEITURA,
  MODOS_COLAGEM,
  planejarColagem,
  regiaoNaMidia,
  sfxDaColagem,
  type EntradaColagem,
  type MidiaColagem,
  type ModoColagem,
} from '../pacote/scripts/colagem.ts';
import { colagemCobreNoLayout, trechosFundoComposto } from '../pacote/scripts/composicao.ts';
import { gerarPlanoMd, validarDecupagem, type Decupagem, type ExtraPlano } from '../pacote/scripts/decupagem.ts';
import { dimensoesInteiro, paraDecupagem, planejarBrollInteiro, type Extra } from '../pacote/scripts/extras.ts';
import { eventosSomColagem, instanteSfx } from '../pacote/scripts/mixagem.ts';
import type { ProbeVideo } from '../pacote/scripts/probe.ts';
import type { Caixa } from '../pacote/scripts/rastreamento.ts';

const FPS = 30;
const tk = new Map<string, string>([
  ['--safe-topo', '240px'],
  ['--safe-base', '440px'],
  ['--safe-esquerda', '64px'],
  ['--safe-direita', '150px'],
  ['--legenda-max-linhas', '1'],
  ['--legenda-tamanho', '50px'],
  ['--espaco-md', '32px'],
]);
const CAIXA = caixaColagemTelaCheia(tk);
const AREA_PIP: Caixa = { x: 64, y: 240, w: 866, h: 728 };

const print = (w: number, h: number, n = 0): MidiaColagem => ({ src: `assets/extras/p${n}.png`, tipo: 'print', largura: w, altura: h });
const video = (w: number, h: number, n = 0): MidiaColagem => ({ src: `assets/extras/v${n}.mp4`, tipo: 'video', largura: w, altura: h });

function entrada(modo: ModoColagem, itens: MidiaColagem[], extra: Partial<EntradaColagem> = {}): EntradaColagem {
  return { id: 'x1', modo, quadros: [90, 90 + 120], itens, caixa: CAIXA, cobre: true, ...extra };
}

const dentro = (c: Caixa, k: Caixa, tol = 0.6) => c.x >= k.x - tol && c.y >= k.y - tol && c.x + c.w <= k.x + k.w + tol && c.y + c.h <= k.y + k.h + tol;
const noQuadro = (t: number) => Math.abs(t * FPS - Math.round(t * FPS)) < 1e-6;

describe('colagem: região na grade do T10', () => {
  it('lê célula e intervalo, em qualquer ordem e caixa', () => {
    assert.deepEqual(lerRegiao('C5'), { c0: 'C', l0: 5, c1: 'C', l1: 5 });
    assert.deepEqual(lerRegiao('c5:f8'), { c0: 'C', l0: 5, c1: 'F', l1: 8 });
    assert.deepEqual(lerRegiao('F8-C5'), { c0: 'F', l0: 8, c1: 'C', l1: 5 });
    assert.equal(lerRegiao('5C'), null);
    assert.equal(lerRegiao(''), null);
  });

  it('converte para px da mídia (deitada: 16 colunas × 9 linhas; em pé: 9 × 16)', () => {
    // 1920×1080: células de 120×120.
    assert.deepEqual(regiaoNaMidia('B2:C3', 1920, 1080), { x: 120, y: 120, w: 240, h: 240 });
    assert.deepEqual(regiaoNaMidia('C3:B2', 1920, 1080), { x: 120, y: 120, w: 240, h: 240 });
    const r = regiaoNaMidia('A1', 1080, 1920);
    assert.equal(r.w, 120);
    assert.equal(r.h, 120);
    assert.throws(() => regiaoNaMidia('Q1', 1920, 1080), (e: Error & { codigo?: string }) => e.codigo === 'regiao-invalida');
    assert.throws(() => regiaoNaMidia('A10', 1920, 1080), (e: Error & { codigo?: string }) => e.codigo === 'regiao-invalida');
  });
});

describe('colagem: cronograma e SFX no quadro', () => {
  it('todos os instantes caem num quadro e dentro do extra', () => {
    for (const modo of MODOS_COLAGEM) {
      const [, max] = ITENS_COLAGEM[modo];
      for (const dur of [1.5, 2.5, 4, 6]) {
        const c = cronogramaColagem(modo, max, dur, true);
        for (const t of [...c.entradas, c.zoomS ?? 0, c.destaqueS ?? 0]) {
          assert.ok(noQuadro(t), `${modo} ${dur}: ${t}`);
          assert.ok(t >= 0 && t < dur, `${modo} ${dur}: ${t}`);
        }
      }
    }
  });

  it('pilha: um cartão a cada 0,4 s ou mais; zoom: o destaque vem depois da aproximação', () => {
    const p = cronogramaColagem('pilha', 4, 3, false);
    for (let k = 1; k < p.entradas.length; k++) assert.ok(p.entradas[k]! - p.entradas[k - 1]! >= 0.4 - 1e-9);
    const z = cronogramaColagem('zoom-em-detalhe', 1, 3.6, true);
    assert.ok(z.zoomS! >= 0.6);
    assert.ok(Math.abs(z.destaqueS! - z.zoomS! - 0.6) < 1e-9);
  });

  it('SFX: whoosh na entrada, pop por cartão, whoosh no zoom e pop no destaque, no quadro da animação', () => {
    const familias = ['pop-seco', 'whoosh-curto'];
    const pilha = sfxDaColagem({ modo: 'pilha', quadros: [300, 390], itens: 3 }, familias);
    assert.deepEqual(pilha.map((s) => s.familia), ['whoosh-curto', 'pop-seco', 'pop-seco']);
    const zoom = sfxDaColagem({ modo: 'zoom-em-detalhe', quadros: [300, 400], itens: 1, regiao: 'C5' }, familias);
    assert.deepEqual(zoom.map((s) => s.familia), ['whoosh-curto', 'whoosh-curto', 'pop-seco']);
    // Editorial não tem pop-seco: cai no click-ui.
    // Janela com região: aproxima (whoosh) e destaca (pop); o Editorial não tem pop-seco: cai no click-ui.
    assert.deepEqual(sfxDaColagem({ modo: 'janela', quadros: [0, 90], itens: 1, regiao: 'A1' }, ['whoosh-curto', 'click-ui']).map((x) => x.familia), ['whoosh-curto', 'whoosh-curto', 'click-ui']);
    assert.deepEqual(sfxDaColagem({ modo: 'tela_cheia', quadros: [0, 90], itens: 1 }, familias), []);
    // O instante do mixar (host 0,5 ms antes) cai no quadro da entrada do cartão.
    const c = cronogramaColagem('pilha', 3, 3, false);
    pilha.slice(1).forEach((s, i) => {
      const t = instanteSfx([300, 390], s);
      assert.ok(Math.abs((t + 0.0005) * FPS - Math.round((t + 0.0005) * FPS)) < 0.05);
      assert.ok(Math.abs(t + 0.0005 - (10 + c.entradas[i + 1]!)) < 1e-6);
    });
  });

  it('o mixar soma os SFX dos extras em colagem (e só deles)', () => {
    const ev = eventosSomColagem(
      [
        { id: 'a', modo: 'tela_cheia', quadros: [0, 60] },
        { id: 'b', modo: 'feed', quadros: [60, 150], mais_arquivos: ['x.mp4', 'y.mp4', 'z.mp4'] },
      ],
      ['whoosh-curto', 'pop-seco'],
    );
    assert.equal(ev.length, 1);
    assert.equal(ev[0]!.id, 'b');
    assert.equal(ev[0]!.sfx.length, 1);
  });
});

describe('colagem: geometria dos 5 modos', () => {
  const casos: [string, EntradaColagem][] = [
    ['janela, gravação deitada', entrada('janela', [video(1920, 1080)])],
    ['janela, print em pé', entrada('janela', [print(1170, 2532)])],
    ['dispositivo celular, print em pé', entrada('dispositivo', [print(1170, 2532)], { regiao: 'B4:H6' })],
    ['dispositivo celular, vídeo deitado (faixas)', entrada('dispositivo', [video(1920, 1080)])],
    ['dispositivo navegador, gravação deitada', entrada('dispositivo', [video(1920, 1080)], { moldura: 'navegador', regiao: 'C3:F5' })],
    ['pilha de 3 prints de proporções diferentes', entrada('pilha', [print(1080, 1440, 0), print(1170, 2100, 1), print(1080, 1350, 2)], { rotulo: '3 ORÇAMENTOS' })],
    ['pilha de 4 na área livre do pip', entrada('pilha', [print(1080, 1440, 0), print(1170, 2100, 1), print(1080, 1350, 2), video(1920, 1080, 3)], { caixa: AREA_PIP, cobre: false })],
    ['feed de 4 vídeos', entrada('feed', [0, 1, 2, 3].map((k) => video(1080, 1920, k)))],
    ['feed de 9', entrada('feed', Array.from({ length: 9 }, (_, k) => video(1080, 1920, k)))],
    ['zoom-em-detalhe, print deitado', entrada('zoom-em-detalhe', [print(1920, 1080)], { regiao: 'L3:P4' })],
    ['zoom-em-detalhe, print em pé, área livre', entrada('zoom-em-detalhe', [print(1170, 2532)], { regiao: 'B9:E10', caixa: AREA_PIP, cobre: false })],
  ];

  for (const [nome, e] of casos) {
    it(`${nome}: dentro da caixa, sem distorcer`, () => {
      const p = planejarColagem(e, tk);
      assert.equal(p.itens.length, e.itens.length);
      assert.ok(dentro(p.ocupada, e.caixa), `ocupada ${JSON.stringify(p.ocupada)} fora de ${JSON.stringify(e.caixa)}`);
      for (const [k, it] of p.itens.entries()) {
        const m = e.itens[k]!;
        if (it.encaixe === 'contain') {
          // A caixa da mídia tem a proporção da mídia (até o arredondamento de 0,1 px).
          assert.ok(Math.abs(it.tela.w / it.tela.h - m.largura / m.altura) < 0.01, `${nome}: ${it.tela.w}×${it.tela.h} × ${m.largura}×${m.altura}`);
          assert.ok(it.leitura !== null);
        } else {
          assert.equal(e.modo, 'feed');
          assert.ok(it.tela.w / it.tela.h <= 9 / 16 + 0.01 && it.tela.w / it.tela.h >= 9 / 20 - 0.01);
          assert.equal(it.leitura, null);
        }
        if (!it.giro) assert.ok(dentro(it.tela, { x: it.quadro.x - 0.2, y: it.quadro.y - 0.2, w: it.quadro.w + 0.4, h: it.quadro.h + 0.4 }));
      }
      if (e.regiao) {
        assert.ok(p.destaque, 'destaque');
        assert.ok(dentro(p.destaque!.caixa, { x: 0, y: 0, w: p.itens[0]!.quadro.w, h: p.itens[0]!.quadro.h }), JSON.stringify(p.destaque));
      }
    });
  }

  it('feed: ladrilhos não se sobrepõem e entram em sequência', () => {
    const p = planejarColagem(entrada('feed', Array.from({ length: 5 }, (_, k) => video(1080, 1920, k))), tk);
    for (let a = 0; a < p.itens.length; a++) {
      for (let b = a + 1; b < p.itens.length; b++) {
        const x = p.itens[a]!.quadro;
        const y = p.itens[b]!.quadro;
        assert.ok(x.x + x.w <= y.x + 0.2 || y.x + y.w <= x.x + 0.2 || x.y + x.h <= y.y + 0.2 || y.y + y.h <= x.y + 0.2, `${a} × ${b}`);
      }
      if (a) assert.ok(p.itens[a]!.entradaS > p.itens[a - 1]!.entradaS);
    }
  });

  it('zoom: aproxima entre 1,25× e 4×, sem mostrar borda vazia, e a leitura cresce', () => {
    const p = planejarColagem(entrada('zoom-em-detalhe', [print(1920, 1080)], { regiao: 'L3:P4' }), tk);
    const it = p.itens[0]!;
    assert.ok(p.zoom);
    assert.ok(p.zoom!.escala >= 1.25 && p.zoom!.escala <= 4);
    assert.ok(p.zoom!.x <= 0 && p.zoom!.x >= it.tela.w * (1 - p.zoom!.escala) - 0.1);
    assert.ok(p.zoom!.y <= 0 && p.zoom!.y >= it.tela.h * (1 - p.zoom!.escala) - 0.1);
    assert.ok(Math.abs(it.leitura! - leituraDe({ largura: 1920, altura: 1080 }, it.tela.w * p.zoom!.escala)) < 1e-3);
    assert.equal(p.movimento, false);
    // Uma célula só: aproximação máxima.
    const max = planejarColagem(entrada('zoom-em-detalhe', [print(1920, 1080)], { regiao: 'H5' }), tk);
    assert.equal(max.zoom!.escala, 4);
  });

  it('leitura: a gravação deitada na janela em tela cheia é legível; no feed não conta', () => {
    const j = planejarColagem(entrada('janela', [video(1920, 1080)]), tk);
    assert.equal(avaliarLeitura(j), 'ok');
    assert.ok(j.leitura! >= LIMIARES_LEITURA.aviso);
    // A mesma gravação numa caixa pequena cai abaixo do mínimo.
    const pequena = planejarColagem(entrada('janela', [video(1920, 1080)], { caixa: { x: 64, y: 240, w: 400, h: 300 }, cobre: false }), tk);
    assert.equal(avaliarLeitura(pequena), 'falha');
    assert.equal(avaliarLeitura(planejarColagem(entrada('feed', [video(1080, 1920, 0), video(1080, 1920, 1)]), tk)), 'ok');
  });

  it('rótulo: fica no topo da caixa e empurra a colagem para baixo', () => {
    const com = planejarColagem(entrada('janela', [print(1170, 2532)], { rotulo: 'ANÚNCIO' }), tk);
    const sem = planejarColagem(entrada('janela', [print(1170, 2532)]), tk);
    assert.equal(com.rotulo!.linha.y, CAIXA.y);
    assert.ok(com.itens[0]!.quadro.y >= com.rotulo!.linha.y + com.rotulo!.linha.h);
    assert.ok(com.itens[0]!.quadro.h < sem.itens[0]!.quadro.h);
  });
});

describe('colagem: HTML', () => {
  it('vídeo mudo com tempo próprio, cena escondida fora do extra, nada de transform no CSS', () => {
    const p = planejarColagem(entrada('pilha', [print(1080, 1440, 0), video(1920, 1080, 1)], { rotulo: 'A & B <c>' }), tk);
    const h = htmlColagem(p, { z: 10, trilha: 20, adiantoS: 0.0005 });
    assert.match(h.html, /<div id="x1" class="clip colagem-host colagem-fundo"[^>]*data-seueditor-extra="colagem"/);
    assert.match(h.html, /<video id="x1-m1-v" class="clip colagem-video"[^>]* muted [^>]*data-start="2\.9995"/);
    assert.doesNotMatch(h.html, /data-has-audio/);
    assert.doesNotMatch(h.html, /style="[^"]*\btransform:/);
    assert.match(h.html, /A &amp; B &lt;c&gt;/);
    assert.match(h.html, /data-qa-caixa="rotulo-colagem" data-qa-card/);
    assert.equal(h.html.match(/data-qa-caixa="colagem"/g)?.length, 2);
    assert.match(h.anim[0]!, /tl\.set\('#x1-cena', \{ autoAlpha: 1 \}, 2\.9995\)/);
    assert.match(h.anim.at(-1)!, /tl\.set\('#x1-cena', \{ autoAlpha: 0 \}, 6\.9995\)/);
    // Área livre: apaga nos últimos 0,2 s.
    const area = htmlColagem(planejarColagem(entrada('janela', [print(1170, 2532)], { caixa: AREA_PIP, cobre: false }), tk), { z: 33, trilha: 20, adiantoS: 0.0005 });
    assert.doesNotMatch(area.html, /colagem-fundo/);
    assert.ok(area.anim.some((l) => /opacity: 0, duration: 0\.2000/.test(l)));
  });
  it('V11: a colagem que cobre a tela não abre num quadro só com o fundo (o primeiro item já entra visível)', () => {
    const cobre = htmlColagem(planejarColagem(entrada('pilha', [print(1080, 1440, 0), print(1080, 1440, 1)]), tk), { z: 10, trilha: 20, adiantoS: 0.0005 });
    const entradas = cobre.anim.filter((l) => /#x1-i\d|x1-i\d/.test(l) && /fromTo/.test(l) && /rotation/.test(l));
    assert.match(entradas[0]!, /\{ opacity: 1, y: 60/);
    assert.match(entradas[1]!, /\{ opacity: 0, y: 60/);
    const feed = htmlColagem(planejarColagem(entrada('feed', [video(1080, 1920, 0), video(1080, 1920, 1)]), tk), { z: 10, trilha: 20, adiantoS: 0.0005 });
    assert.ok(feed.anim.filter((l) => /y: 40, scale: 0\.9/.test(l)).every((l) => /\{ opacity: 1, y: 40/.test(l)));
    // Na área livre (não cobre), entra com fade normal.
    const area = htmlColagem(planejarColagem(entrada('janela', [print(1170, 2532)], { caixa: AREA_PIP, cobre: false }), tk), { z: 33, trilha: 20, adiantoS: 0.0005 });
    assert.ok(area.anim.some((l) => /\{ opacity: 0, y: 70/.test(l)));
  });
});

describe('colagem: onde fica (layout) e o fundo composto', () => {
  const segs = [
    { q0: 0, q1: 100, trecho: { layout: 'tela-cheia' as const } },
    { q0: 100, q1: 200, trecho: { layout: 'pip' as const } },
    { q0: 200, q1: 300, trecho: { layout: 'grade' as const } },
  ];
  it('cobre a tela em tela cheia e na grade; na área livre nos outros layouts', () => {
    assert.equal(colagemCobreNoLayout(segs, 10), true);
    assert.equal(colagemCobreNoLayout(segs, 150), false);
    assert.equal(colagemCobreNoLayout(segs, 250), true);
  });
  it('o fundo composto da legenda inclui só as colagens que cobrem a tela', () => {
    const plano = {
      eventos: [],
      extras: [
        { id: 'a', tipo: 'print' as const, modo: 'janela' as const, quadros: [0, 60] as [number, number] },
        { id: 'b', tipo: 'broll' as const, modo: 'feed' as const, quadros: [100, 160] as [number, number] },
      ],
    };
    assert.deepEqual(trechosFundoComposto(plano).map((x) => x.id), ['a', 'b']);
    assert.deepEqual(trechosFundoComposto(plano, (id) => id === 'a').map((x) => [x.id, x.tipo]), [['a', 'colagem']]);
  });
});

describe('colagem: plano (decupagem.json)', () => {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-v09-'));
  after(() => rmSync(tmp, { recursive: true, force: true }));
  mkdirSync(join(tmp, 'extras'), { recursive: true });
  for (const f of ['p1.png', 'p2.png', 'p3.png', 'v1.mp4', 'v2.mp4', 'doc.pdf']) writeFileSync(join(tmp, 'extras', f), '');
  const catalogo = lerCatalogoMotion();
  const validar = (extras: Partial<ExtraPlano>[]) =>
    validarDecupagem({ versao: 1, eventos: [], extras: extras.map((x, i) => ({ id: `x${i}`, tipo: 'print', arquivo: 'extras/p1.png', inicio: i * 3, fim: i * 3 + 2.5, ...x })) } as unknown as Decupagem, {
      catalogo,
      duracaoS: 30,
      pastaProjeto: tmp,
    });

  it('aceita os 5 modos, com vídeo nos que valem e o tipo dos mais_arquivos pela extensão', () => {
    const r = validar([
      { modo: 'janela', tipo: 'broll', arquivo: 'extras/v1.mp4' },
      { modo: 'dispositivo', moldura: 'navegador', regiao: 'C3:F5' },
      { modo: 'pilha', mais_arquivos: ['extras/p2.png', 'extras/v1.mp4'], rotulo: '3 ORÇAMENTOS' },
      { modo: 'feed', tipo: 'broll', arquivo: 'extras/v1.mp4', mais_arquivos: ['extras/v2.mp4', 'extras/p2.png'] },
      { modo: 'zoom-em-detalhe', regiao: 'B2', inicio: 12, fim: 15 },
    ]);
    assert.deepEqual(r.problemas, []);
    assert.deepEqual(r.plano!.extras[2]!.mais!.map((m) => m.tipo), ['print', 'broll']);
    const md = gerarPlanoMd(r.plano!, { projeto: 'p', duracaoS: 30 });
    assert.match(md, /colagem: dispositivo \(navegador\), região C3:F5/);
    assert.match(md, /colagem: pilha com 3 mídias/);
    assert.match(md, /colagem: feed com 3 mídias.*vídeo sem o áudio original/);
  });

  it('recusa o que não faz sentido', () => {
    const r = validar([
      { modo: 'zoom-em-detalhe' },
      { modo: 'zoom-em-detalhe', tipo: 'broll', arquivo: 'extras/v1.mp4', regiao: 'A1' },
      { modo: 'sobreposto', tipo: 'broll', arquivo: 'extras/v1.mp4' },
      { modo: 'pilha' },
      { modo: 'janela', mais_arquivos: ['extras/p2.png'] },
      { modo: 'feed', mais_arquivos: ['extras/doc.pdf'] },
      { modo: 'janela', moldura: 'celular' },
      { modo: 'pilha', mais_arquivos: ['extras/p2.png'], regiao: 'A1' },
      { modo: 'tela_cheia', rotulo: 'X' },
      { modo: 'janela', zona: 'centro' },
    ]);
    const em = (i: number, campo: string) => r.problemas.some((p) => p.caminho === `extras[${i}].${campo}`);
    assert.ok(em(0, 'regiao'), 'zoom sem região');
    assert.ok(em(1, 'modo'), 'zoom de vídeo');
    assert.ok(em(2, 'modo'), 'B-roll sobreposto');
    assert.ok(em(3, 'mais_arquivos'), 'pilha de 1');
    assert.ok(em(4, 'mais_arquivos'), 'mais_arquivos na janela');
    assert.ok(em(5, 'mais_arquivos[0]'), 'pdf no feed');
    assert.ok(em(6, 'moldura'), 'moldura fora do dispositivo');
    assert.ok(em(7, 'regiao'), 'região na pilha');
    assert.ok(em(8, 'rotulo'), 'rótulo fora da colagem');
    assert.ok(em(9, 'zona'), 'zona na colagem');
    const formato = validar([{ modo: 'janela', regiao: 'meio' }]);
    assert.ok(formato.problemas.some((p) => p.caminho === 'extras[0].regiao'), JSON.stringify(formato.problemas));
  });

  it('avisa colagem curta', () => {
    const r = validar([{ modo: 'zoom-em-detalhe', regiao: 'A1', inicio: 0, fim: 1.5 }]);
    assert.deepEqual(r.problemas, []);
    assert.ok(r.avisos.some((a) => a.codigo === 'colagem-curta'));
  });
});

describe('colagem: B-roll inteiro (T10)', () => {
  it('mantém a proporção, sem ampliar, em números pares', () => {
    assert.deepEqual(dimensoesInteiro(1920, 1080), { largura: 1920, altura: 1080 });
    assert.deepEqual(dimensoesInteiro(3840, 2160), { largura: 1920, altura: 1080 });
    assert.deepEqual(dimensoesInteiro(1170, 2532), { largura: 888, altura: 1920 });
    assert.deepEqual(dimensoesInteiro(1280, 720), { largura: 1280, altura: 720 });
  });

  it('ffmpeg sem recorte e sem áudio', () => {
    const probe = { arquivo: '/x/tela.mov', video: { indice: 0, largura: 1920, altura: 1080, hdr: null, cor: { matriz: 'bt709' } } } as unknown as ProbeVideo;
    const p = planejarBrollInteiro(probe, '/x/broll-01.inteiro.mp4');
    const vf = p.args[p.args.indexOf('-vf') + 1]!;
    assert.match(vf, /scale=1920:1080/);
    assert.doesNotMatch(vf, /crop=/);
    assert.ok(p.args.includes('-an'));
  });

  it('paraDecupagem: o B-roll aceita os modos de colagem, menos o zoom', () => {
    const x = { id: 'broll-01', tipo: 'broll', arquivo: 'extras/broll-01.mp4', descricao: null, sugestao_trecho: null } as unknown as Extra;
    assert.equal(paraDecupagem(x, 1, 3, 'janela').modo, 'janela');
    assert.equal(paraDecupagem(x, 1, 3, 'sobreposto').modo, 'tela_cheia');
    assert.equal(paraDecupagem(x, 1, 3, 'zoom-em-detalhe').modo, 'tela_cheia');
  });
});

describe('colagem: tamanho na tela cheia (rodada 2)', () => {
  const faixa = faixaLegendaColagem(tk);
  const util = { topo: 240, base: 1920 - 440 };
  const alturaUtil = util.base - util.topo;

  it('a legenda desce para o pé da safe zone e a caixa vai até logo acima dela', () => {
    assert.equal(faixa.y + faixa.h, util.base);
    assert.ok(Math.abs(faixa.linhaBase * 1920 - (util.base - faixa.h / 2)) < 1);
    assert.equal(CAIXA.y, util.topo);
    assert.ok(CAIXA.y + CAIXA.h <= faixa.y);
    assert.ok(faixa.y - (CAIXA.y + CAIXA.h) <= 32);
  });

  const reels = [0, 1, 2, 3].map((k) => video(1080, 1920, k));
  const casos: [string, EntradaColagem][] = [
    ['janela, gravação deitada', entrada('janela', [video(1920, 1080)])],
    ['janela, gravação deitada com região', entrada('janela', [video(1920, 1080)], { regiao: 'E3:L6' })],
    ['janela, print 4:3', entrada('janela', [print(1440, 1080)])],
    ['janela, print em pé', entrada('janela', [print(1170, 2532)])],
    ['dispositivo celular', entrada('dispositivo', [print(1170, 2532)], { regiao: 'A22:N23' })],
    ['dispositivo navegador, gravação', entrada('dispositivo', [video(1920, 1080)], { moldura: 'navegador' })],
    ['pilha de 3 prints em pé', entrada('pilha', [print(1080, 1440, 0), print(1170, 2100, 1), print(1080, 1350, 2)])],
    ['pilha de 3 prints deitados', entrada('pilha', [print(1920, 1080, 0), print(1920, 1080, 1), print(1600, 1000, 2)])],
    ['feed de 2', entrada('feed', reels.slice(0, 2))],
    ['feed de 4', entrada('feed', reels)],
    ['feed de 7', entrada('feed', Array.from({ length: 7 }, (_, k) => video(1080, 1920, k)))],
    ['zoom-em-detalhe, print deitado', entrada('zoom-em-detalhe', [print(1920, 1080)], { regiao: 'Q7:AF8' })],
  ];
  for (const [nome, e] of casos) {
    it(`${nome}: no máximo 15% da altura útil vazia abaixo da colagem`, () => {
      const p = planejarColagem(e, tk);
      const vazio = faixa.y - (p.ocupada.y + p.ocupada.h);
      assert.ok(vazio <= 0.15 * alturaUtil, `${nome}: ${Math.round(vazio)} px vazios (${Math.round((100 * vazio) / alturaUtil)}%)`);
      assert.ok(dentro(p.ocupada, CAIXA));
    });
  }

  it('o celular ocupa a altura da caixa; a gravação deitada ocupa a largura e as faixas ficam desfocadas', () => {
    const cel = planejarColagem(entrada('dispositivo', [print(1170, 2532)]), tk);
    assert.ok(cel.itens[0]!.quadro.h >= 0.95 * (CAIXA.h - 32));
    const jan = planejarColagem(entrada('janela', [video(1920, 1080)]), tk);
    const it0 = jan.itens[0]!;
    assert.equal(it0.fundo, true);
    assert.ok(it0.tela.w >= CAIXA.w - 32 - 0.5);
    assert.ok(Math.abs(it0.tela.w / it0.tela.h - 16 / 9) < 0.01, 'sem distorcer');
    const h = htmlColagem(jan, { z: 10, trilha: 5, adiantoS: 0.0005 });
    assert.equal(h.html.match(/<video /g)?.length, 2);
    assert.equal(h.trilhas, 3);
    assert.match(h.html, /colagem-desfoque/);
  });
});

describe('colagem: linhas de texto do print e o zoom (rodada 2)', () => {
  // Ficha sintética 1920×1080: linhas de "texto" (blocos listrados) de 40 px a cada 62 px,
  // com 2 colunas (rótulo em x 1000–1250, valor em x 1300–1450).
  function ficha(): ImagemCinza {
    const w = 1920;
    const h = 1080;
    const px = new Uint8Array(w * h).fill(255);
    for (let l = 0; l < 10; l++) {
      const y0 = 280 + l * 62;
      for (let y = y0; y < y0 + 40; y++) {
        for (const [a, b] of [[1000, 1250], [1300, 1450]] as const) for (let x = a; x < b; x++) px[y * w + x] = x % 6 < 3 ? 20 : 255;
      }
    }
    return { largura: w, altura: h, px };
  }
  const img = ficha();

  it('acha a tinta das letras e ignora o fundo liso', () => {
    assert.equal(linhaTemTinta(img, 300, 0, 1919), true);
    assert.equal(linhaTemTinta(img, 330, 0, 1919), false);
    assert.equal(colunaTemTinta(img, 1100, 0, 1079), true);
    assert.equal(colunaTemTinta(img, 1275, 0, 1079), false);
  });

  it('a região pega só a linha que fica pelo menos metade dentro dela, com as duas colunas da tabela', () => {
    // Linha 2 (y 342–381): região de 360 a 420 a pega com 22/40 e não pega a linha 3 (y 404–443, 16/40).
    const t = textoDaRegiao(img, { x: 960, y: 360, w: 600, h: 60 })!;
    assert.equal(t.y, 342);
    assert.equal(t.h, 40);
    assert.ok(t.x <= 1003 && t.x + t.w >= 1448, JSON.stringify(t));
    assert.equal(textoDaRegiao(img, { x: 100, y: 100, w: 200, h: 100 }), null);
  });

  it('o zoom-em-detalhe aproxima na linha e o enquadramento final não corta letra nas bordas', () => {
    const e = entrada('zoom-em-detalhe', [{ ...print(1920, 1080), cinza: img }], { regiao: 'Q7:AF7' });
    const p = planejarColagem(e, tk);
    const it0 = p.itens[0]!;
    const v = it0.vista!;
    const pm = (p.zoom!.escala * it0.tela.w) / 1920;
    const mx = it0.tela.x - it0.quadro.x - v.x;
    const my = it0.tela.y - it0.quadro.y - v.y;
    const u0 = (-mx - p.zoom!.x) / pm;
    const v0 = (-my - p.zoom!.y) / pm;
    const u1 = u0 + v.w / pm;
    const v1 = v0 + v.h / pm;
    for (const y of [v0, v1 - 1]) assert.equal(linhaTemTinta(img, y, Math.max(0, u0), Math.min(1920, u1)), false, `borda y=${y}`);
    for (const x of [u0, u1 - 1]) assert.equal(colunaTemTinta(img, x, Math.max(0, v0), Math.min(1080, v1)), false, `borda x=${x}`);
    // O destaque é justo na linha apontada (com 10 px de folga em volta, na tela).
    const linha = textoDaRegiao(img, regiaoNaMidia('Q7:AF7', 1920, 1080, true))!;
    const d = p.destaque!.caixa;
    assert.ok(Math.abs(d.h - (linha.h * pm + 20)) < 1, JSON.stringify({ d, linha, pm }));
    assert.ok(it0.leitura! >= 0.6);
  });

  it('o print usa a grade fina (lado curto em 18) e o vídeo a do T10', () => {
    assert.deepEqual(regiaoNaMidia('A1', 1920, 1080, true), { x: 0, y: 0, w: 60, h: 60 });
    assert.deepEqual(regiaoNaMidia('AF18', 1920, 1080, true), { x: 1860, y: 1020, w: 60, h: 60 });
    assert.deepEqual(regiaoNaMidia('A1', 1920, 1080), { x: 0, y: 0, w: 120, h: 120 });
  });
});
