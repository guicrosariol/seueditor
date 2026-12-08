// Fundo da gravação × estilo (V20): `fundo-claro-para-estilo`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { avisoFundoParaEstilo, type ResultadoGravacao } from '../pacote/scripts/conferencia-gravacao.ts';

const clipe = (id: string, quadroMediana: number | null) => ({ clipe: id, medidas: { luz: quadroMediana === null ? null : { quadroMediana } }, problemas: [] }) as unknown as ResultadoGravacao;
const NOIR = { id: 'estudio-noir', nome: 'Estúdio Noir', gravacao: { fundo_max_luminancia: 0.35 } };

describe('fundo da gravação para o estilo (V20)', () => {
  it('avisa só os clipes acima do limite do estilo', () => {
    const m = avisoFundoParaEstilo([clipe('clipe-01', 0.2), clipe('clipe-02', 0.6)], NOIR);
    assert.equal(m?.codigo, 'fundo-claro-para-estilo');
    assert.match(m!.mensagem, /Estúdio Noir/);
    assert.deepEqual((m!.detalhes as { clipes: Record<string, number> }).clipes, { 'clipe-02': 0.6 });
  });
  it('fundo escuro, estilo sem limite ou sem estilo: nada', () => {
    assert.equal(avisoFundoParaEstilo([clipe('clipe-01', 0.2), clipe('clipe-02', null)], NOIR), null);
    assert.equal(avisoFundoParaEstilo([clipe('clipe-01', 0.9)], { id: 'pop-cor', nome: 'Pop/Cor' }), null);
    assert.equal(avisoFundoParaEstilo([clipe('clipe-01', 0.9)], null), null);
  });
});
