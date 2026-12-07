// V11, rodada 2: layout dividido só com conteúdo na área livre. A regra do QA
// `layout-area-vazia` (medida nas fotos da composição) e a conta de conteúdo
// por pixel. Puro, sem motor: imagens sintéticas.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { analisarAreaVazia, fracaoConteudo, LIMIARES_AREA_VAZIA, type AmostraAreaVazia } from '../pacote/scripts/qa.ts';
import { FOLGA_LAYOUT_Q, quadrosTransicao, TRANSICOES_SO_TELA_CHEIA } from '../pacote/scripts/layout.ts';

const W = 270;
const H = 480;
/** Fundo liso (cinza 200) com um retângulo de "conteúdo" (cinza 40) em px do quadro 1080×1920. */
function imagem(ret: { x: number; y: number; w: number; h: number } | null): Uint8Array {
  const img = new Uint8Array(W * H).fill(200);
  if (ret) for (let y = Math.floor(ret.y / 4); y < Math.floor((ret.y + ret.h) / 4); y++) for (let x = Math.floor(ret.x / 4); x < Math.floor((ret.x + ret.w) / 4); x++) img[y * W + x] = 40;
  return img;
}
const AREA = { x: 64, y: 240, w: 952, h: 680 };

describe('layout-area-vazia (V11)', () => {
  it('fração de conteúdo: fundo liso = 0; um card ocupa a fração da área; ruído fraco do fundo não conta', () => {
    assert.equal(fracaoConteudo(imagem(null), W, H, AREA), 0);
    const f = fracaoConteudo(imagem({ x: 200, y: 300, w: 680, h: 300 }), W, H, AREA)!;
    assert.ok(f > 0.25 && f < 0.4, String(f));
    const grade = imagem(null);
    for (let x = 0; x < W; x += 10) for (let y = 0; y < H; y++) grade[y * W + x] = 212; // linhas da grade do Tech/Mono
    assert.equal(fracaoConteudo(grade, W, H, AREA), 0);
  });

  const amostras = (vazias: [number, number], de = 0, ate = 90, tipo: AmostraAreaVazia['tipo'] = 'area-livre'): AmostraAreaVazia[] => {
    const out: AmostraAreaVazia[] = [];
    for (let q = de; q < ate; q += 3) out.push({ q, trecho: 't1', tipo, layout: 'metade-inferior', fracao: q >= vazias[0] && q < vazias[1] ? 0 : 0.2, caixa: false });
    return out;
  };

  it('área livre vazia por mais que a folga (0,2 s, V13) é falha; até a folga, ok', () => {
    assert.equal(LIMIARES_AREA_VAZIA.folgaS, 0.2);
    const ok = analisarAreaVazia(amostras([0, 6]), 30, 3);
    // V13: 0,3 s vazios (0:06 do vídeo 1, com o layout abrindo antes do bloco) agora falham.
    assert.equal(analisarAreaVazia(amostras([0, 9]), 30, 3)[0]!.estado, 'falha');
    assert.deepEqual(ok.map((i) => i.estado), ['ok']);
    const falha = analisarAreaVazia(amostras([30, 60]), 30, 3);
    assert.equal(falha.length, 1);
    assert.equal(falha[0]!.estado, 'falha');
    assert.equal(falha[0]!.regra, 'layout-area-vazia');
    assert.equal(falha[0]!.inicio, 1);
    assert.equal(falha[0]!.fim, 2);
    assert.match(falha[0]!.mensagem, /área livre do layout metade-inferior/);
  });

  it('tela sem a pessoa (colagem, print, cena) sem conteúdo também falha; a caixa de um vídeo da colagem conta como conteúdo', () => {
    const tela = analisarAreaVazia(amostras([0, 30], 0, 90, 'tela-sem-pessoa'), 30, 3);
    assert.equal(tela[0]!.estado, 'falha');
    assert.match(tela[0]!.mensagem, /tela sem a pessoa/);
    const comVideo = amostras([0, 30], 0, 90, 'tela-sem-pessoa').map((a) => ({ ...a, caixa: a.q < 30 }));
    assert.deepEqual(analisarAreaVazia(comVideo, 30, 3).map((i) => i.estado), ['ok']);
    // Na tela inteira, traços finos (0,6%) já são conteúdo; na área livre, não.
    const finos = amostras([0, 0], 0, 30, 'tela-sem-pessoa').map((a) => ({ ...a, fracao: 0.006 }));
    assert.deepEqual(analisarAreaVazia(finos, 30, 3).map((i) => i.estado), ['ok']);
    assert.equal(analisarAreaVazia(finos.map((a) => ({ ...a, tipo: 'area-livre' as const })), 30, 3)[0]!.estado, 'falha');
  });

  it('cada trecho vazio vira uma falha própria; sem amostras, ok', () => {
    const duas = analisarAreaVazia([...amostras([0, 15]), ...amostras([60, 90]).map((a) => ({ ...a, trecho: 't2' }))], 30, 3);
    assert.equal(duas.filter((i) => i.estado === 'falha').length, 2);
    assert.deepEqual(analisarAreaVazia([], 30, 3).map((i) => i.estado), ['ok']);
  });

  it('a transição do layout cabe na folga; zoom e borrão só na tela cheia', () => {
    assert.ok(quadrosTransicao(new Map([['--duracao-entrada', '400ms']]), 1000) <= FOLGA_LAYOUT_Q);
    assert.deepEqual([...TRANSICOES_SO_TELA_CHEIA], ['zoom-impacto', 'borrao-movimento']);
  });
});
