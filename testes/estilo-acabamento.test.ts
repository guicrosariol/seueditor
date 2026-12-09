/**
 * O estilo é acabamento, não cardápio (decisão de 2026-12-09): qualquer bloco entra em qualquer estilo
 * com o acabamento do estilo ativo; só os efeitos de caráter forte têm lista de estilos; a assinatura
 * do estilo tem teto; o QA avisa pouca variedade; as regras de conteúdo dos blocos vão com o bloco.
 */
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { ESTILOS_CONHECIDOS, validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { analisarVariedade, tetoAssinatura, type EventoVariedade } from '../pacote/scripts/densidade.ts';
import { lerIlustracoes } from '../pacote/scripts/ilustracoes.ts';
import { lerPadroes } from '../pacote/scripts/cenas.ts';
import { REGRAS_DE_BLOCO } from '../pacote/scripts/qa.ts';

const catalogo = lerCatalogoMotion();
const EFEITOS_FORTES = ['glitch-rgb', 'rasgo-papel', 'grao-filme', 'scanlines', 'titulo-impacto', 'texto-glitch', 'texto-neon', 'texto-espalhado', 'contorno-pessoa', 'clones-pessoa', 'hud-rastreamento', 'fitas-cruzadas'];

const validar = (estilo: string, ev: Record<string, unknown>) =>
  validarDecupagem({ versao: 1, estilo, eventos: [ev] } as unknown as Decupagem, { catalogo, duracaoS: 20, pastaProjeto: '/tmp' });
const evento = (bloco: string, parametros: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id: 'e1', tipo_momento: 'numero_dado', zona: 'terco-superior', inicio: 1, fim: 3.5, bloco, nivel: 1, parametros,
  fala: 'a obra custou 68 mil em 45 dias', nota: 'O custo e o prazo da obra.', ...extra,
});

describe('catálogo: estilo como acabamento', () => {
  it('só os 12 efeitos fortes têm lista de estilos; os blocos de nicho têm estilo_origem', () => {
    const comLista = catalogo.blocos.filter((b) => b.estilos).map((b) => b.id).sort();
    assert.deepEqual(comLista, [...EFEITOS_FORTES].sort());
    const deNicho = catalogo.blocos.filter((b) => b.estilo_origem);
    assert.equal(deNicho.length, 55);
    for (const b of deNicho) assert.ok(ESTILOS_CONHECIDOS.includes(b.estilo_origem!), b.id);
  });

  it('a trava dos efeitos fortes vale nos 13 estilos do pacote', () => {
    assert.equal(ESTILOS_CONHECIDOS.length, 13);
    const r = validar('estudio-noir', evento('glitch-rgb', {}, { tipo_momento: 'transicao', zona: null }));
    assert.ok(r.problemas.some((p) => /não combina com o estilo estudio-noir/.test(p.mensagem)), JSON.stringify(r.problemas));
  });

  it('um bloco desenhado para um estilo entra em outro sem forcar_estilo', () => {
    const r = validar('estudio-noir', evento('ficha-imovel', { titulo: 'A obra', linhas: ['Custo|R$ 68 mil', 'Prazo|45 dias'] }));
    assert.ok(!r.problemas.some((p) => /não combina/.test(p.mensagem)), JSON.stringify(r.problemas));
    assert.ok(!r.avisos.some((a) => a.codigo === 'bloco-forcado-no-estilo'));
  });

  it('cenas e ilustrações não têm filtro por estilo', () => {
    assert.deepEqual(lerPadroes().filter((p) => p.estilos).map((p) => p.id), []);
    assert.deepEqual(lerIlustracoes().filter((i) => i.estilos).map((i) => i.id), []);
  });

  it('as regras de conteúdo dos blocos estão separadas das de direção do estilo', () => {
    for (const r of ['valor-fora-da-fala', 'planta-numero-fora-da-fala', 'autos-texto-de-lei-sem-fonte', 'mito-fato-sem-fonte']) assert.ok(REGRAS_DE_BLOCO.has(r), r);
    for (const r of ['noir-vermelho-excesso', 'noir-pranchetas-seguidas', 'look-fora-do-estilo', 'rqe-ausente', 'sessao-look-bloqueado']) assert.ok(!REGRAS_DE_BLOCO.has(r), r);
  });
});

describe('variedade e assinatura (QA, avisos)', () => {
  const ev = (i: number, recurso: string, origem: string | null = null, camera = false): EventoVariedade => ({ id: `e${i}`, inicio: i * 5, recurso, camera, origem });
  const regra = (itens: ReturnType<typeof analisarVariedade>, r: string) => itens.find((x) => x.regra === r)!;

  it('teto da assinatura: 1 a cada 30 s', () => {
    assert.equal(tetoAssinatura(20), 1);
    assert.equal(tetoAssinatura(57.6), 2);
    assert.equal(tetoAssinatura(90), 3);
  });

  it('a edição Noir de 57 s com 4 pranchetas e 2 valores avisa assinatura-excesso', () => {
    const eventos = [
      ev(0, 'gancho-cinetico'), ev(1, 'prancheta', 'estudio-noir'), ev(2, 'valor-brilho', 'estudio-noir'), ev(3, 'prancheta', 'estudio-noir'),
      ev(4, 'cena:ilustracao-contador'), ev(5, 'prancheta', 'estudio-noir'), ev(6, 'valor-brilho', 'estudio-noir'), ev(7, 'prancheta', 'estudio-noir'),
      ev(8, 'lista-progressiva'), ev(9, 'enfase-palavra'), ev(10, 'cta-arroba'), ev(11, 'punch-in-olhos', null, true),
    ];
    const r = analisarVariedade(eventos, 57.6, 'estudio-noir');
    assert.equal(regra(r, 'assinatura-excesso').estado, 'aviso');
    assert.match(regra(r, 'assinatura-excesso').mensagem, /6 blocos de assinatura do estilo estudio-noir/);
    // Em outro estilo, a prancheta é só mais um bloco: não conta como assinatura.
    assert.equal(regra(analisarVariedade(eventos, 57.6, 'dinamico-creator'), 'assinatura-excesso').estado, 'ok');
  });

  it('pouca variedade avisa; câmera não conta', () => {
    const repetido = [ev(0, 'prancheta'), ev(1, 'valor-brilho'), ev(2, 'prancheta'), ev(3, 'valor-brilho'), ev(4, 'prancheta'), ev(5, 'prancheta'), ev(6, 'punch-in-olhos', null, true)];
    const r = regra(analisarVariedade(repetido, 40, null), 'densidade-variedade');
    assert.equal(r.estado, 'aviso');
    assert.match(r.mensagem, /2 tipo\(s\) de recurso em 6 eventos/);
    const variado = ['a', 'b', 'c', 'd', 'a', 'e'].map((x, i) => ev(i, x));
    assert.equal(regra(analisarVariedade(variado, 40, null), 'densidade-variedade').estado, 'ok');
    // Com menos de 6 eventos, não avalia.
    assert.equal(regra(analisarVariedade(repetido.slice(0, 4), 40, null), 'densidade-variedade').estado, 'ok');
  });
});
