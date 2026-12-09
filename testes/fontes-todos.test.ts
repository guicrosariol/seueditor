// Fontes de todos os estilos na instalação (teste cego): uma entrada por família, com a união dos pesos.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { carregarEstilo, listarEstilos } from '../pacote/scripts/estilo.ts';
import { chaveFamilia, fontesDoEstilo, juntarPedidos } from '../pacote/scripts/fontes.ts';

describe('estilo fontes --todos', () => {
  it('junta as famílias de vários estilos sem repetir e com todos os pesos', () => {
    const r = juntarPedidos([
      [{ familia: 'Inter', pesos: [400, 700] }, { familia: 'Fraunces', pesos: [600], eixos: { SOFT: 100 } }],
      [{ familia: 'Inter', pesos: [500, 700], italico: true }, { familia: 'Fraunces', pesos: [400] }],
    ]);
    assert.deepEqual(r.find((p) => p.familia === 'Inter'), { familia: 'Inter', pesos: [400, 500, 700], italico: true });
    // Fraunces com eixo é outra instância no cache: fica separada.
    assert.equal(r.filter((p) => p.familia === 'Fraunces').length, 2);
  });

  it('cobre todas as famílias de todos os estilos base', () => {
    const listas = listarEstilos().map((x) => fontesDoEstilo(carregarEstilo(x.id).estilo));
    const todos = juntarPedidos(listas);
    const chaves = new Set(todos.map(chaveFamilia));
    for (const l of listas) for (const p of l) assert.ok(chaves.has(chaveFamilia(p)), p.familia);
    assert.ok(listarEstilos().length >= 13);
  });

  it('o instalador baixa as fontes depois do runtime e registra no instalado.json', () => {
    const sh = readFileSync(new URL('../pacote/instalar.sh', import.meta.url), 'utf8');
    assert.match(sh, /estilo fontes --todos/);
    assert.match(sh, /"fontes": "\$FONTES_ESTADO"/);
  });
});
