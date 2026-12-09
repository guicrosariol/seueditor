// D27: a proposta ao criador (o plano em palavras simples, antes de montar).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import type { Decupagem } from '../pacote/scripts/decupagem.ts';
import { gerarProposta, tempoCurto } from '../pacote/scripts/proposta.ts';
import { comandos } from '../pacote/scripts/comandos/index.ts';
import { esquemaDecupagem } from '../pacote/scripts/decupagem.ts';

const catalogo = lerCatalogoMotion().blocos;

function plano(): Decupagem {
  return {
    versao: 1,
    estilo: 'estudio-noir',
    eventos: [
      { id: 'e01', tipo_momento: 'gancho', inicio: 0.2, fim: 2.9, bloco: 'gancho-cinetico', nivel: 1, zona: null, parametros: { texto: 'CONTEÚDO 2.0' }, fala: 'Esse novo formato de conteúdo 2.0' },
      { id: 'e02', tipo_momento: 'enquadramento', inicio: 10.8, fim: 12.1, bloco: 'punch-in-olhos', nivel: 1, zona: null, parametros: {}, fala: 'Por quê?' },
      {
        id: 'c03', tipo_momento: 'explicacao', inicio: 21, fim: 36, bloco: null, nivel: 3, padrao: 'ilustracao-contador', zona: 'tela-cheia', parametros: { ilustracao: 'predio' },
        fala: 'esse é o residencial Aurora', sugestao: 'O prédio sobe andar por andar até o 18', broll_sugerido: 'a fachada do Residencial Aurora',
      },
      { id: 'e04', tipo_momento: 'enfase_palavra', inicio: 51.7, fim: 53, bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'EDITOU TUDO' }, fala: 'Eu só gravei e a IA editou tudo.' },
    ],
    looks: { trechos: [{ inicio: 51.7, fim: 52.5, look: 'flash-cor', fala: 'Eu só gravei e a IA editou tudo.', nota: 'virada' }] },
  } as Decupagem;
}

describe('proposta (D27)', () => {
  it('tempoCurto: segundos viram m:ss', () => {
    assert.equal(tempoCurto(0.2), '0:00');
    assert.equal(tempoCurto(21.9), '0:21');
    assert.equal(tempoCurto(75), '1:15');
  });

  it('uma linha por momento, em ordem, com a fala e o que entra em palavras simples', () => {
    const r = gerarProposta(plano(), catalogo, { duracaoS: 57.6, nomeEstilo: 'Estúdio Noir' });
    assert.deepEqual(r.linhas.map((l) => l.ref), ['e01', 'e02', 'c03', 'looks[0]', 'e04']);
    assert.equal(r.linhas[0]!.tipo, 'texto');
    assert.match(r.linhas[0]!.oque, /CONTEÚDO 2\.0/);
    assert.equal(r.linhas[1]!.tipo, 'camera');
    assert.equal(r.linhas[1]!.oque, 'aproxima no seu rosto');
    assert.equal(r.linhas[2]!.oque, 'O prédio sobe andar por andar até o 18');
    assert.match(r.texto, /\| Quando \| Você fala \| O que entra \|/);
    assert.match(r.texto, /estilo Estúdio Noir/);
    // Nada de id de bloco na tabela do criador.
    assert.doesNotMatch(r.texto, /gancho-cinetico|punch-in|enfase-palavra/);
  });

  it('o B-roll vira pedido, com a alternativa se o criador não mandar', () => {
    const r = gerarProposta(plano(), catalogo, { duracaoS: 57.6 });
    assert.deepEqual(r.pedidos, [{ quando: '0:21', broll: 'a fachada do Residencial Aurora', ref: 'c03' }]);
    assert.match(r.texto, /\*\*B-roll:\*\* a fachada do Residencial Aurora\. Se não tiver: O prédio sobe/);
    assert.match(r.texto, /Vídeos que deixariam melhor[^\n]*\n1\. 0:21: a fachada do Residencial Aurora/);
  });

  it('a mesma fala vira uma linha só (o que entra junto, separado por +)', () => {
    const r = gerarProposta(plano(), catalogo, { duracaoS: 57.6 });
    const linha = r.texto.split('\n').find((l) => l.includes('editou tudo'))!;
    assert.match(linha, /Cor: Flash de cor rápido \+ Texto na tela: “EDITOU TUDO”/);
    assert.equal(r.texto.split('\n').filter((l) => l.includes('editou tudo')).length, 1);
  });

  it('sem fala no evento, usa as palavras da transcrição no trecho', () => {
    const d = plano();
    delete d.eventos[1]!.fala;
    const r = gerarProposta(d, catalogo, { duracaoS: 57.6, palavras: [{ texto: 'Por', inicio: 10.84, fim: 11 }, { texto: 'quê?', inicio: 11, fim: 11.3 }] });
    assert.equal(r.linhas[1]!.fala, 'Por quê?');
  });

  it('o contrato aceita sugestao e broll_sugerido; a CLI tem o comando', () => {
    const e = esquemaDecupagem() as { $defs: Record<string, { properties: Record<string, unknown> }> };
    for (const k of ['sugestao', 'broll_sugerido']) assert.ok(e.$defs.evento!.properties[k], k);
    assert.ok(e.$defs.trechoLook!.properties.sugestao);
    assert.ok(e.$defs.trechoLayout!.properties.sugestao);
    assert.ok(comandos.some((c) => c.nome === 'proposta'));
  });
});
