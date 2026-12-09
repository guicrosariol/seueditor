// Teste cego: depois do realinhamento e dos cortes, "E o preço?" ficava com duração zero e a palavra ativa piscava.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { redistribuirTempos } from '../pacote/scripts/legenda.ts';

describe('redistribuirTempos: palavras curtas não piscam', () => {
  it('"E o preço?" no mesmo instante, com pausa antes: cada palavra fica com pelo menos 0,1 s', () => {
    const r = redistribuirTempos([
      { texto: 'reais.', inicio: 32.2, fim: 32.703 },
      { texto: 'E', inicio: 33.933, fim: 33.933 },
      { texto: 'o', inicio: 33.933, fim: 33.933 },
      { texto: 'preço?', inicio: 33.933, fim: 33.933 },
      { texto: 'A', inicio: 34.2, fim: 34.5 },
    ]);
    for (const p of r.slice(1, 4)) assert.ok(p.fim - p.inicio >= 0.099, `${p.texto}: ${p.fim - p.inicio}`);
    assert.ok(r[1]!.inicio >= 32.703);
    assert.ok(r[3]!.fim <= 34.2 + 1e-9);
  });

  it('palavra curta colada nas vizinhas pega tempo da que sobra, sem invadir', () => {
    const r = redistribuirTempos([
      { texto: 'transformar', inicio: 54.3, fim: 54.81 },
      { texto: 'ou', inicio: 54.81, fim: 54.836 },
      { texto: 'Claude', inicio: 54.836, fim: 55.3 },
    ]);
    assert.ok(r[1]!.fim - r[1]!.inicio >= 0.099);
    assert.equal(r[0]!.fim, r[1]!.inicio);
    assert.equal(r[1]!.fim, r[2]!.inicio);
    assert.ok(r[0]!.fim - r[0]!.inicio >= 0.1 && r[2]!.fim - r[2]!.inicio >= 0.1);
  });
});
