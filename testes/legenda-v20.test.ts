// Legenda do V20: entrada, disposição, âncora, tipo `composicao` e o QA `legenda-composicao`.
import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { carregarEstilo, type Estilo } from '../pacote/scripts/estilo.ts';
import { configDoEstilo, marcarPapeis, papeisComposicao, papeisDaFrase, planejarLegenda, type PalavraLegenda } from '../pacote/scripts/legenda.ts';
import { analisarLegendaComposicao } from '../pacote/scripts/qa.ts';
import type { Zonas } from '../pacote/scripts/rastreamento.ts';

const base = () => structuredClone(carregarEstilo('dinamico-creator').estilo) as Estilo;
const comLegenda = (extra: Record<string, unknown>): Estilo => {
  const e = base();
  Object.assign(e.camera_e_legenda.legenda, extra);
  return e;
};
const falar = (texto: string, inicio = 0.5, passo = 0.3): PalavraLegenda[] =>
  texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));

describe('legenda V20: nada muda nos estilos de antes', () => {
  for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) {
    it(`${id}: a config e o plano não ganham campos do V20`, () => {
      const e = carregarEstilo(id).estilo;
      const cfg = configDoEstilo(e);
      for (const k of ['entrada', 'disposicao', 'ancora', 'composicao']) assert.equal(k in cfg, false, k);
      const plano = planejarLegenda({ palavras: falar('isso aqui mudou a minha vida inteira de verdade'), duracaoS: 5, config: cfg });
      for (const k of ['entrada', 'disposicao', 'ancora', 'composicao']) assert.equal(k in plano, false, k);
      assert.ok(plano.frases.every((f) => f.palavras.every((p) => !('papel' in p))));
    });
  }
});

describe('legenda V20: entrada, disposição e âncora', () => {
  it('entrada e disposição vão do estilo para o plano', () => {
    const cfg = configDoEstilo(comLegenda({ entrada_palavra: 'fantasma', disposicao: 'escada' }));
    const plano = planejarLegenda({ palavras: falar('e para ser honesta a decisão foi minha'), duracaoS: 4, config: cfg });
    assert.equal(plano.entrada, 'fantasma');
    assert.equal(plano.disposicao, 'escada');
    // Escada: até 3 palavras por linha.
    assert.ok(plano.frases.every((f) => f.linhas.every((l) => l.split(' ').length <= 3)));
  });

  it('valores padrão (seca, linha, safe) não entram no plano', () => {
    const cfg = configDoEstilo(comLegenda({ entrada_palavra: 'seca', disposicao: 'linha', ancora: 'safe' }));
    for (const k of ['entrada', 'disposicao', 'ancora']) assert.equal(k in cfg, false, k);
  });

  const zonas: Zonas = { rosto: { x: 0.3, y: 0.25, w: 0.4, h: 0.28 }, olhos: { x: 0.35, y: 0.33, w: 0.3, h: 0.04 }, boca: { x: 0.43, y: 0.45, w: 0.14, h: 0.03 } } as Zonas;
  it('peito: a frase fica logo abaixo do queixo', () => {
    const cfg = configDoEstilo(comLegenda({ ancora: 'peito' }));
    const plano = planejarLegenda({ palavras: falar('olha só isso'), duracaoS: 3, config: cfg, zonasEm: () => zonas });
    const f = plano.frases[0]!;
    const queixo = (zonas.rosto!.y + zonas.rosto!.h) * 1920;
    assert.ok(f.caixa.y >= queixo, `${f.caixa.y} >= ${queixo}`);
    assert.ok(f.caixa.y - queixo < 120, 'perto do queixo');
  });

  it('arco-cabeca: a frase fica acima da cabeça', () => {
    const cfg = configDoEstilo(comLegenda({ ancora: 'arco-cabeca' }));
    const plano = planejarLegenda({ palavras: falar('olha só isso'), duracaoS: 3, config: cfg, zonasEm: () => zonas });
    const f = plano.frases[0]!;
    assert.ok(f.caixa.y + f.caixa.h <= zonas.rosto!.y * 1920, 'acima do rosto');
  });

  it('sem rosto, a âncora cai na linha de base do estilo', () => {
    const plano = planejarLegenda({ palavras: falar('olha só isso'), duracaoS: 3, config: configDoEstilo(comLegenda({ ancora: 'peito' })) });
    const ref = planejarLegenda({ palavras: falar('olha só isso'), duracaoS: 3, config: configDoEstilo(base()) });
    assert.equal(plano.frases[0]!.caixa.y, ref.frases[0]!.caixa.y);
  });
});

describe('legenda V20: composição', () => {
  it('heurística em PT-BR: conectivos viram ligação, uma chave, uma emoção, uma virada', () => {
    const p = papeisDaFrase(['E', 'para', 'ser', 'honesta,', 'a', 'decisão', 'nunca', 'foi', 'medo']);
    assert.deepEqual(p.slice(0, 3), ['ligacao', 'ligacao', 'ligacao']);
    assert.equal(p[4], 'ligacao');
    assert.equal(p.filter((x) => x === 'chave').length, 1);
    assert.equal(p[6], 'virada');
    assert.equal(p[8], 'emocao');
    assert.equal(p.filter((x) => x === 'emocao').length, 1);
  });

  it('número vira a chave', () => {
    const p = papeisDaFrase(['ganhei', '30', 'mil', 'reais']);
    assert.equal(p[1], 'chave');
  });

  it('o papel marcado pelo agente vence a heurística (e tira o automático do mesmo papel)', () => {
    const p = papeisDaFrase(['a', 'decisão', 'mudou', 'tudo'], [undefined, undefined, 'chave', undefined]);
    assert.equal(p[2], 'chave');
    assert.equal(p.filter((x) => x === 'chave').length, 1);
  });

  it('marcarPapeis liga a palavra pelo texto e desempata pelo início', () => {
    const ws = falar('tudo mudou e tudo ficou');
    const m = marcarPapeis(ws, [{ palavra: 'Tudo', papel: 'virada', inicio: ws[3]!.inicio }]);
    assert.deepEqual([...m.entries()], [[3, 'virada']]);
  });

  it('tipo composicao: até 7 palavras por frase, papéis no plano e o desenho de cada papel', () => {
    const cfg = configDoEstilo(base(), 30, { tipo: 'composicao' });
    const texto = 'e para ser bem honesta com você a decisão de largar tudo mudou a minha vida inteira';
    const plano = planejarLegenda({ palavras: falar(texto, 0.2, 0.2), duracaoS: 6, config: cfg });
    assert.equal(plano.tipo, 'composicao');
    assert.ok(plano.composicao);
    assert.ok(plano.frases.length >= 2);
    for (const f of plano.frases) {
      assert.ok(f.palavras.length <= 7, `${f.id}: ${f.palavras.length}`);
      assert.ok(f.palavras.every((p) => p.papel));
    }
    assert.deepEqual(analisarLegendaComposicao(plano).map((i) => i.estado), ['ok']);
  });

  it('papeisComposicao: padrões, reserva da manuscrita e o que o estilo define', () => {
    const e = comLegenda({ composicao: { chave: { tamanho_pct: 180, cor: 'acento' } } });
    const p = papeisComposicao(e);
    assert.equal(p.chave.tamanhoPct, 180);
    assert.equal(p.chave.cor, 'var(--cor-acento)');
    // Sem fonte manuscrita, a emoção usa a display (reserva do V20).
    assert.equal(p.emocao.fonte, 'var(--fonte-display)');
    assert.equal(p.ligacao.fonte, 'var(--fonte-corpo)');
  });

  it('QA: ligação ilegível, foco duplo e papel sem palavra', () => {
    const cfg = configDoEstilo(comLegenda({ composicao: { ligacao: { tamanho_pct: 20 } } }), 30, { tipo: 'composicao' });
    const plano = planejarLegenda({ palavras: falar('a decisão foi minha'), duracaoS: 3, config: cfg, papeis: [{ palavra: 'inexistente', papel: 'chave' }] });
    plano.frases[0]!.palavras.forEach((p) => (p.papel = 'chave'));
    const itens = analisarLegendaComposicao(plano);
    const ids = itens.map((i) => i.id);
    assert.ok(ids.includes('legenda-composicao/ligacao'));
    assert.ok(ids.includes(`legenda-composicao/${plano.frases[0]!.id}`));
    assert.ok(ids.includes('legenda-composicao/papel-sem-palavra'));
  });

  it('legenda pequena (Tech/Mono): a ligação padrão sobe até 30 px; a escrita no estilo fica', () => {
    const e = structuredClone(carregarEstilo('tech-mono').estilo) as Estilo;
    e.camera_e_legenda.legenda.tipo = 'composicao';
    const cfg = configDoEstilo(e);
    const px = cfg.tamanhoPx * (cfg.composicao!.papeis.ligacao.tamanhoPct / 100);
    assert.ok(px >= 30, String(px));
    const plano = planejarLegenda({ palavras: falar('e a decisão foi minha'), duracaoS: 3, config: cfg });
    assert.deepEqual(analisarLegendaComposicao(plano).map((i) => i.estado), ['ok']);
    (e.camera_e_legenda.legenda as Record<string, unknown>).composicao = { ligacao: { tamanho_pct: 40 } };
    const explicito = planejarLegenda({ palavras: falar('e a decisão foi minha'), duracaoS: 3, config: configDoEstilo(e) });
    assert.ok(analisarLegendaComposicao(explicito).some((i) => i.id === 'legenda-composicao/ligacao'));
  });
  it('QA não roda fora da composição', () => {
    const plano = planejarLegenda({ palavras: falar('a decisão foi minha'), duracaoS: 3, config: configDoEstilo(base()) });
    assert.deepEqual(analisarLegendaComposicao(plano), []);
  });
});
