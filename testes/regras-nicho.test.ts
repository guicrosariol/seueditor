// Regras de nicho e credencial profissional (V20).
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { RegrasConteudo } from '../pacote/scripts/estilo.ts';
import { analisarPerfil, textoCredencial } from '../pacote/scripts/perfil.ts';
import { analisarRegrasNicho, credencialAusente, verificarRegras } from '../pacote/scripts/regras-nicho.ts';

const REGRAS: RegrasConteudo = {
  conselho: 'CRM',
  norma: 'Resolução CFM nº 2.336/2023',
  proibidos: [
    { id: 'promessa', termos: ['garantido', '100%', 'sem risco', 'cura'], mensagem: 'Promessa de resultado.' },
    { id: 'sensacionalismo', termos: ['milagre', 'nunca mais'], mensagem: 'Sensacionalismo.' },
  ],
  exigidos: ['credencial', 'aviso'],
  aviso_padrao: 'Conteúdo informativo. Não substitui uma consulta.',
};
const falar = (texto: string) => texto.split(' ').map((t, i) => ({ texto: t, inicio: i * 0.4, fim: i * 0.4 + 0.35 }));

describe('regras de nicho: termos', () => {
  it('acha o termo de uma e de várias palavras, sem acento, caixa nem pontuação, com o tempo', () => {
    const o = verificarRegras(REGRAS, falar('Esse tratamento é GARANTIDA, sem RISCO nenhum e você nunca mais sente dor'));
    assert.deepEqual(o.map((x) => x.codigo), ['regra-nicho-promessa', 'regra-nicho-promessa', 'regra-nicho-sensacionalismo']);
    assert.equal(o[0]!.termo, 'garantido');
    assert.equal(o[1]!.inicio, 4 * 0.4);
    assert.match(o[2]!.mensagem, /Sensacionalismo\. Trecho em 3,6 s: "…/);
  });
  it('roteiro em texto (sem tempo) também', () => {
    const o = verificarRegras(REGRAS, 'resultado 100% em uma semana'.split(' '));
    assert.equal(o.length, 1);
    assert.equal(o[0]!.inicio, undefined);
  });
  it('sem falso positivo numa fala correta', () => {
    assert.deepEqual(verificarRegras(REGRAS, falar('cada caso é um caso: converse com seu médico antes de mudar o tratamento')), []);
  });
  it('palavra curta só casa inteira ("cura" não casa "curativo")', () => {
    assert.deepEqual(verificarRegras(REGRAS, falar('troque o curativo todo dia')), []);
    assert.equal(verificarRegras(REGRAS, falar('isso cura')).length, 1);
  });
  it('estilo sem regras: nada', () => {
    assert.deepEqual(verificarRegras(undefined, falar('garantido')), []);
  });
});

describe('credencial no perfil.md', () => {
  const perfil = (linhas: string) => analisarPerfil(`## Marca\n- nome: Dra. Ana\n${linhas}`).marca;
  it('lê conselho com UF, registro, especialidade e RQE', () => {
    const m = perfil('- conselho: crm/sp\n- registro: 123456\n- especialidade: Cardiologia\n- rqe: 7890');
    assert.deepEqual(m.credencial, { conselho: 'CRM', uf: 'SP', registro: '123456', especialidade: 'Cardiologia', rqe: '7890' });
    assert.equal(textoCredencial(m.credencial), 'CRM-SP 123456 · RQE 7890');
  });
  it('UF à parte e OAB', () => {
    assert.equal(textoCredencial(perfil('- conselho: OAB\n- uf: rj\n- registro: 98.765').credencial), 'OAB-RJ 98.765');
  });
  it('conselho desconhecido avisa; UF inexistente é erro', () => {
    const r = analisarPerfil('## Marca\n- conselho: XYZ-SP\n- registro: 1');
    assert.ok(r.avisos.some((a) => a.codigo === 'perfil-conselho-desconhecido'));
    assert.throws(() => analisarPerfil('## Marca\n- conselho: CRM-ZZ'), /UF "ZZ"/);
  });
  it('sem credencial: textoCredencial vazio e o aviso só quando o estilo exige', () => {
    assert.equal(textoCredencial(undefined), '');
    assert.match(credencialAusente(REGRAS, { conselho: 'CRM' })!, /registro/);
    assert.equal(credencialAusente({ ...REGRAS, exigidos: [] }, undefined), null);
    assert.equal(credencialAusente(REGRAS, { conselho: 'CRM', uf: 'SP', registro: '1' }), null);
  });
});

describe('QA das regras de nicho', () => {
  it('só avisos: termos, credencial, assinatura e aviso padrão', () => {
    const itens = analisarRegrasNicho({ regras: REGRAS, palavras: falar('resultado garantido'), credencial: undefined, eventos: [] });
    assert.ok(itens.every((i) => i.estado === 'aviso'));
    assert.deepEqual(itens.map((i) => i.regra), ['regra-nicho-promessa', 'credencial-ausente', 'assinatura-ausente', 'aviso-padrao-ausente']);
  });
  it('tudo certo: um ok', () => {
    const itens = analisarRegrasNicho({
      regras: REGRAS,
      palavras: falar('converse com seu médico'),
      credencial: { conselho: 'CRM', uf: 'SP', registro: '1' },
      eventos: [{ bloco: 'assinatura-profissional', parametros: {} }, { bloco: 'assinatura-profissional', parametros: { modo: 'aviso' } }],
    });
    assert.deepEqual(itens.map((i) => i.estado), ['ok']);
  });
  it('estilo sem regras: nenhum item', () => {
    assert.deepEqual(analisarRegrasNicho({ regras: undefined, palavras: falar('garantido'), credencial: undefined, eventos: [] }), []);
  });
});
