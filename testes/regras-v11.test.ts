/**
 * V11, rodada 3: teto de looks por vídeo, afinidade bloco × estilo e equilíbrio horizontal.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { tetoLooks, validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { analisarDensidade, metaDensidade, type EventoDensidade } from '../pacote/scripts/densidade.ts';
import { analisarEquilibrio, LIMIAR_DESEQUILIBRIO } from '../pacote/scripts/qa.ts';

const catalogo = lerCatalogoMotion();

describe('V11: teto de looks', () => {
  const trecho = (inicio: number, look: string) => ({
    inicio,
    fim: look === 'flash-cor' ? inicio + 0.5 : inicio + 2,
    look,
    fala: 'qualquer coisa',
    nota: 'Virada forte de registro.',
  });
  const validar = (trechos: unknown[], duracaoS = 60) =>
    validarDecupagem({ versao: 1, eventos: [], looks: { trechos } } as unknown as Decupagem, { catalogo, duracaoS, pastaProjeto: '/tmp' });

  it('2 trechos e 2 flashes por minuto (arredondado, no mínimo 1 min)', () => {
    assert.deepEqual(tetoLooks(30), { trechos: 2, flashes: 2 });
    assert.deepEqual(tetoLooks(60), { trechos: 2, flashes: 2 });
    assert.deepEqual(tetoLooks(125), { trechos: 4, flashes: 4 });
  });

  it('acima do teto é problema (o compor recusa); flash conta à parte', () => {
    assert.deepEqual(validar([trecho(1, 'pb'), trecho(10, 'tinta'), trecho(20, 'flash-cor'), trecho(30, 'flash-cor')]).problemas, []);
    const tres = validar([trecho(1, 'pb'), trecho(10, 'tinta'), trecho(20, 'frio')]);
    assert.ok(tres.problemas.some((p) => p.caminho === 'looks.trechos' && p.codigo === 'maximo'), JSON.stringify(tres.problemas));
    const flashes = validar([trecho(1, 'flash-cor'), trecho(10, 'flash-cor'), trecho(20, 'flash-cor')]);
    assert.ok(flashes.problemas.some((p) => p.caminho === 'looks.trechos' && /flash-cor/.test(p.mensagem)), JSON.stringify(flashes.problemas));
  });

  it('os looks não contam para a meta de eventos por minuto', () => {
    const ev = (inicio: number, origem: 'evento' | 'look'): EventoDensidade => ({
      id: `${origem}${inicio}`,
      origem,
      camada: origem === 'look' ? 'cor' : 'texto',
      chave: `${origem}:${inicio}`,
      inicio,
      fim: inicio + 0.6,
      lugar: null,
      grafico: origem !== 'look',
      virada: false,
      fala: 'x',
      nota: 'y',
    });
    const eventos = [0, 6, 12, 18, 24].map((t) => ev(t, 'evento'));
    const comLooks = [...eventos, ...[3, 9, 15, 21, 27].map((t) => ev(t, 'look'))];
    const a = analisarDensidade(eventos, 30, metaDensidade('intenso'));
    const b = analisarDensidade(comLooks, 30, metaDensidade('intenso'));
    assert.equal(a.resumo.eventosPorMin, b.resumo.eventosPorMin);
    assert.equal(b.resumo.eventos, 5);
    assert.equal(b.resumo.looks, 5);
  });
});

describe('V11: afinidade bloco × estilo', () => {
  const evento = (extra: Record<string, unknown> = {}) => ({
    id: 'e1',
    tipo_momento: 'enfase_palavra',
    zona: 'centro',
    inicio: 1,
    fim: 2.5,
    bloco: 'texto-neon',
    nivel: 1,
    parametros: { texto: 'AGORA' },
    fala: 'agora',
    nota: 'A palavra de virada.',
    ...extra,
  });
  const validar = (estilo: string, ev: Record<string, unknown>) =>
    validarDecupagem({ versao: 1, estilo, eventos: [ev] } as unknown as Decupagem, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' });

  it('o catálogo declara a afinidade: neon só em Creator e Pop/Cor', () => {
    const neon = catalogo.blocos.find((b) => b.id === 'texto-neon')!;
    assert.deepEqual([...(neon.estilos ?? [])].sort(), ['dinamico-creator', 'pop-cor']);
  });

  it('bloco fora do estilo é recusado', () => {
    const r = validar('tech-mono', evento());
    assert.ok(r.problemas.some((p) => p.caminho === 'eventos[0].bloco' && /não combina com o estilo tech-mono/.test(p.mensagem)), JSON.stringify(r.problemas));
  });

  it('no estilo dele, passa sem aviso', () => {
    const r = validar('pop-cor', evento());
    assert.ok(!r.problemas.some((p) => /não combina/.test(p.mensagem)), JSON.stringify(r.problemas));
    assert.ok(!r.avisos.some((a) => a.codigo === 'bloco-forcado-no-estilo'));
  });

  it('forcar_estilo com nota passa com aviso; sem nota, é problema', () => {
    const com = validar('tech-mono', evento({ forcar_estilo: true }));
    assert.ok(!com.problemas.some((p) => /não combina|força o bloco/.test(p.mensagem)), JSON.stringify(com.problemas));
    assert.ok(com.avisos.some((a) => a.codigo === 'bloco-forcado-no-estilo'));
    const sem = validar('tech-mono', evento({ forcar_estilo: true, nota: '' }));
    assert.ok(sem.problemas.some((p) => p.caminho === 'eventos[0].nota'), JSON.stringify(sem.problemas));
  });
});

describe('V11: desequilibrio-horizontal', () => {
  const zona = { x: 64, y: 240, w: 866, h: 660 };
  const amostra = (x: number, w: number, centroMassaX?: number) => ({ instancia: 'b1', bloco: 'lista-progressiva', t: 1, conteudo: { x, y: 300, w, h: 200 }, centroMassaX, zona });

  it('caixa centrada e massa centrada: ok', () => {
    const r = analisarEquilibrio([amostra(164, 666, 497)]);
    assert.equal(r.length, 1);
    assert.equal(r[0]!.estado, 'ok');
  });

  it('caixa encostada à esquerda: falha', () => {
    const r = analisarEquilibrio([amostra(64, 500)]);
    assert.equal(r[0]!.estado, 'falha');
    assert.equal(r[0]!.regra, 'desequilibrio-horizontal');
    assert.match(r[0]!.mensagem, /esquerda/);
  });

  it('caixa centrada com a massa à esquerda (lista curta numa caixa larga): falha', () => {
    const massa = 497 - 866 * (LIMIAR_DESEQUILIBRIO + 0.04);
    const r = analisarEquilibrio([amostra(64, 866, massa)]);
    assert.equal(r[0]!.estado, 'falha');
    assert.ok(Math.abs((r[0]!.medidas as { desvioCaixa: number }).desvioCaixa) < 0.01);
  });

  it('dentro do limiar (6% da largura da zona): ok', () => {
    const r = analisarEquilibrio([amostra(64 + 866 * 0.05 * 2, 866 - 866 * 0.05 * 2 * 1)]);
    assert.equal(r[0]!.estado, 'ok');
  });

  it('os blocos laterais por natureza vêm marcados no catálogo', () => {
    for (const id of ['callout-rosto', 'seta-desenhada', 'cursor-clique']) assert.equal(catalogo.blocos.find((b) => b.id === id)!.lateral, true, id);
    assert.ok(!catalogo.blocos.find((b) => b.id === 'lista-progressiva')!.lateral);
  });
});
