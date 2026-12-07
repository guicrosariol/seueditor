/**
 * V11, rodada 3: teto de looks por vídeo, afinidade bloco × estilo e equilíbrio horizontal.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { tetoLooks, validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { analisarDensidade, metaDensidade, type EventoDensidade } from '../pacote/scripts/densidade.ts';
import { analisarEquilibrio, CENTRO_QUADRO_X, LIMIAR_DESEQUILIBRIO } from '../pacote/scripts/qa.ts';
import { faixaHorizontal } from '../pacote/scripts/faixa.ts';
import { zonaPx } from '../pacote/scripts/composicao.ts';
import { caixaColagemTelaCheia } from '../pacote/scripts/colagem.ts';
import { PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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

describe('V11: desequilibrio-horizontal (contra o centro do quadro)', () => {
  const zona = { x: 150, y: 240, w: 780, h: 660 };
  const amostra = (x: number, w: number, centroMassaX?: number) => ({ instancia: 'b1', bloco: 'lista-progressiva', t: 1, conteudo: { x, y: 300, w, h: 200 }, centroMassaX, zona });

  it('limiar: 2% da largura do quadro (~22 px) em volta de 540', () => {
    assert.equal(CENTRO_QUADRO_X, 540);
    assert.equal(LIMIAR_DESEQUILIBRIO, 0.02);
  });

  it('caixa e massa no centro do quadro: ok', () => {
    const r = analisarEquilibrio([amostra(240, 600, 540)]);
    assert.equal(r.length, 1);
    assert.equal(r[0]!.estado, 'ok');
  });

  it('centrado na safe assimétrica (centro em 497 px): falha', () => {
    const r = analisarEquilibrio([amostra(64, 866, 497)]);
    assert.equal(r[0]!.estado, 'falha');
    assert.equal(r[0]!.regra, 'desequilibrio-horizontal');
    assert.match(r[0]!.mensagem, /esquerda/);
    assert.equal((r[0]!.medidas as { desvioCaixaPx: number }).desvioCaixaPx, -43);
  });

  it('caixa centrada com a massa à esquerda (lista curta numa caixa larga): falha', () => {
    const r = analisarEquilibrio([amostra(150, 780, 540 - 40)]);
    assert.equal(r[0]!.estado, 'falha');
    assert.ok(Math.abs((r[0]!.medidas as { desvioCaixaPx: number }).desvioCaixaPx) < 1);
  });

  it('até 21 px do centro: ok', () => {
    assert.equal(analisarEquilibrio([amostra(150 + 21, 780, 540 + 21)])[0]!.estado, 'ok');
    assert.equal(analisarEquilibrio([amostra(150 + 23, 780, 540 + 23)])[0]!.estado, 'falha');
  });

  it('os blocos laterais por natureza vêm marcados no catálogo', () => {
    for (const id of ['callout-rosto', 'seta-desenhada', 'cursor-clique']) assert.equal(catalogo.blocos.find((b) => b.id === id)!.lateral, true, id);
    assert.ok(!catalogo.blocos.find((b) => b.id === 'lista-progressiva')!.lateral);
  });
});

describe('V11: faixa horizontal simétrica', () => {
  const tk = new Map([['--safe-esquerda', '64'], ['--safe-direita', '150']]);

  it('centrados: margem max(esquerda, direita) dos dois lados (150 a 930); lateral: a safe assimétrica', () => {
    assert.deepEqual(faixaHorizontal(64, 150), { x: 150, w: 780 });
    assert.deepEqual(faixaHorizontal(64, 150, true), { x: 64, w: 866 });
    assert.deepEqual(faixaHorizontal(200, 80), { x: 200, w: 680 });
  });

  it('zonas, área livre do layout e colagem ficam no centro do quadro', () => {
    for (const nome of ['terco-superior', 'centro', 'terco-inferior', 'acima-da-legenda', 'cena-tela-cheia']) {
      const z = zonaPx(nome, tk)!;
      assert.equal(z.x + z.w / 2, 540, nome);
    }
    const lat = zonaPx('terco-superior', tk, true)!;
    assert.deepEqual([lat.x, lat.w], [64, 866]);
    const c = caixaColagemTelaCheia(tk);
    assert.equal(c.x + c.w / 2, 540);
  });

  it('o runtime dos blocos (SeuEditor.faixaHorizontal) faz a mesma conta', () => {
    const js = readFileSync(join(PASTA_MOTION, 'seueditor-bloco.js'), 'utf8');
    const corpo = /function faixaHorizontal\(lateral\) \{[\s\S]*?\n  \}/.exec(js);
    assert.ok(corpo, 'faixaHorizontal no seueditor-bloco.js');
    for (const [se, sd] of [[64, 150], [200, 80], [100, 100]] as const) {
      const numero = (nome: string) => (nome === '--safe-esquerda' ? se : sd);
      const f = new Function('numero', 'LARGURA', `${corpo![0]}; return [faixaHorizontal(false), faixaHorizontal(true)];`) as (n: typeof numero, l: number) => { x: number; w: number }[];
      const [sim, lat] = f(numero, 1080);
      assert.deepEqual(sim, faixaHorizontal(se, sd));
      assert.deepEqual(lat, faixaHorizontal(se, sd, true));
    }
  });
});
