// Texto preso ao cenário (V20): cantos, homografia (matrix3d) e a deriva do quadro.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { convexo, derivaDoPlano, lerCantos, LIMIAR_PLANO_CENARIO_PX, matrizCenario, type Ponto } from '../pacote/scripts/plano-cenario.ts';

/** Aplica o matrix3d (coluna principal) a um ponto (x, y, 0, 1) e divide por w. */
function aplicar(m: string, x: number, y: number): Ponto {
  const n = m.replace(/^matrix3d\(|\)$/g, '').split(',').map(Number);
  const X = n[0]! * x + n[4]! * y + n[12]!;
  const Y = n[1]! * x + n[5]! * y + n[13]!;
  const W = n[3]! * x + n[7]! * y + n[15]!;
  return { x: X / W, y: Y / W };
}

describe('plano-cenario: cantos', () => {
  it('lê 4 pares em % e converte para px', () => {
    assert.deepEqual(lerCantos('10 50, 90 50, 100 80, 0 80'), [
      { x: 108, y: 960 },
      { x: 972, y: 960 },
      { x: 1080, y: 1536 },
      { x: 0, y: 1536 },
    ]);
  });
  it('recusa o que não são 4 pares de 0 a 100', () => {
    for (const t of ['', '10 50, 90 50, 100 80', '10 50, 90 50, 100 80, 0 80, 5 5', '10 50, 90 50, 120 80, 0 80', 'a b, c d, e f, g h']) assert.equal(lerCantos(t), null, t);
  });
  it('convexo: trapézio sim; cantos trocados (laço) não', () => {
    assert.equal(convexo(lerCantos('18 58, 82 58, 96 76, 4 76')!), true);
    assert.equal(convexo(lerCantos('18 58, 82 58, 4 76, 96 76')!), false);
  });
});

describe('plano-cenario: matrix3d', () => {
  it('leva os 4 cantos da placa aos 4 cantos da superfície (mesa em perspectiva)', () => {
    const cantos = lerCantos('18 58, 82 58, 96 76, 4 76')!;
    const m = matrizCenario(1080, 400, cantos);
    const src = [[0, 0], [1080, 0], [1080, 400], [0, 400]] as const;
    src.forEach(([x, y], i) => {
      const p = aplicar(m, x, y);
      assert.ok(Math.abs(p.x - cantos[i]!.x) < 0.01 && Math.abs(p.y - cantos[i]!.y) < 0.01, `canto ${i}: ${JSON.stringify(p)}`);
    });
    // Perspectiva de verdade: o meio da placa não cai no meio do quadrilátero (a parte de trás encolhe).
    const meio = aplicar(m, 540, 200);
    assert.ok(meio.y < (cantos[0]!.y + cantos[3]!.y) / 2, 'o centro sobe (fica mais longe)');
  });
  it('o retângulo para ele mesmo dá a identidade', () => {
    const m = matrizCenario(100, 50, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }, { x: 0, y: 50 }]);
    assert.equal(m, 'matrix3d(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1)');
  });
  it('três cantos alinhados não passam no convexo (o compor desliga o bloco antes da conta)', () => {
    assert.equal(convexo([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 100, y: 0 }, { x: 0, y: 50 }]), false);
  });
});

describe('plano-cenario: deriva do quadro', () => {
  const L = 108;
  const A = 192;
  /** Textura determinística deslocada (dx, dy) px. */
  const imagem = (dx: number, dy: number) => {
    const a = new Uint8Array(L * A);
    for (let y = 0; y < A; y++) for (let x = 0; x < L; x++) a[y * L + x] = (((x - dx) * 37 + (y - dy) * 91 + (((x - dx) * (y - dy)) % 13) * 17) & 255) >>> 0;
    return a;
  };
  it('câmera parada: deriva zero', () => {
    assert.equal(derivaDoPlano([imagem(0, 0), imagem(0, 0), imagem(0, 0)], L, A), 0);
  });
  it('câmera andando 3 px numa imagem de 108 de largura: 30 px no quadro de 1080, acima do limiar', () => {
    const d = derivaDoPlano([imagem(0, 0), imagem(1, 0), imagem(3, 0)], L, A);
    assert.equal(d, 30);
    assert.ok(d > LIMIAR_PLANO_CENARIO_PX);
  });
  it('uma amostra só: deriva zero', () => {
    assert.equal(derivaDoPlano([imagem(0, 0)], L, A), 0);
  });
  it('com os cantos: a pessoa que anda no meio do quadro não conta, a câmera que anda conta', () => {
    // Pessoa: a faixa central (y 60–150) muda de lugar entre as amostras; a mesa (y ≥ 160) fica parada.
    const comPessoa = (desloc: number, camera = 0) => {
      const a = imagem(camera, 0);
      const p = imagem(desloc, desloc);
      for (let y = 60; y < 150; y++) for (let x = 0; x < L; x++) a[y * L + x] = p[y * L + x]!;
      return a;
    };
    const mesa: Ponto[] = [{ x: 100, y: 1620 }, { x: 980, y: 1620 }, { x: 1060, y: 1880 }, { x: 20, y: 1880 }];
    const tripe = [comPessoa(0), comPessoa(4), comPessoa(-3)];
    assert.equal(derivaDoPlano(tripe, L, A, 6, mesa), 0);
    assert.ok(derivaDoPlano([comPessoa(0, 0), comPessoa(4, 2)], L, A, 6, mesa) > LIMIAR_PLANO_CENARIO_PX);
  });
});
