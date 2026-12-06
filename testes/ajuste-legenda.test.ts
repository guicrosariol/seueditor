// Correções do ciclo de ajuste do T24 (terceira rodada):
// (1) "legenda menor" reduz todas as frases na mesma proporção (o encaixe na largura é feito no
//     tamanho do estilo e o ajuste do usuário vira uma escala; a medida no Chrome fica em legenda.test.ts);
// (2) no modo `frases`, só saem as palavras repetidas e as que ficam entre elas ("jeito," fica);
// (3) o `compor` informa as preferências do aprendizado que mudaram a legenda e o visual.

import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { aplicarAprendizado } from '../pacote/scripts/aprendizado.ts';
import { ajustesDoCompor } from '../pacote/scripts/composicao.ts';
import { carregarEstilo } from '../pacote/scripts/estilo.ts';
import { caixaTexto, configDoEstilo, escalaLegenda, planejarLegenda, type PalavraLegenda } from '../pacote/scripts/legenda.ts';

const estilo = carregarEstilo('dinamico-creator').estilo;
const cfg = configDoEstilo(estilo);

describe('legenda menor (T24): o ajuste do usuário vira escala sobre o encaixe', () => {
  const menor = configDoEstilo({ ...estilo, camera_e_legenda: { ...estilo.camera_e_legenda, legenda: { ...estilo.camera_e_legenda.legenda, tamanho_px: 76 } } }, 30, { tamanhoReferenciaPx: 84 });

  it('sem ajuste, a escala é 1 e o plano não muda (nada de `escala` na tipografia)', () => {
    assert.equal(escalaLegenda(cfg), 1);
    const p = planejarLegenda({ palavras: [{ texto: 'Oi', inicio: 0.2, fim: 0.5 }], duracaoS: 2, config: cfg });
    assert.equal(p.tipografia.escala, undefined);
  });

  it('com tamanho_px 76 sobre 84, a tipografia leva a escala 76/84', () => {
    const p = planejarLegenda({ palavras: [{ texto: 'Oi', inicio: 0.2, fim: 0.5 }], duracaoS: 2, config: menor });
    assert.equal(p.tipografia.tamanhoPx, 76);
    assert.ok(Math.abs(p.tipografia.escala! - 76 / 84) < 1e-6);
  });

  it('a caixa estimada (colisão e contraste) reduz na mesma proporção, também nas linhas compridas', () => {
    for (const linha of ['OI', 'A GENTE', 'PEQUENO E ACHA', 'MARCENARIA ATÉ O', 'ESPAÇAMENTO CONTÍNUO']) {
      const a = caixaTexto([linha], cfg).w - 2 * cfg.folgaX;
      const b = caixaTexto([linha], menor).w - 2 * menor.folgaX;
      assert.ok(Math.abs(b / a - 76 / 84) < 0.01, `${linha}: ${a} → ${b}`);
    }
  });
});

/** Fala real do fim do IMG_8416 (timeline do caso 2), com o CTA "Me manda uma mensagem / CHAMA NO DM". */
const FIM_8416: PalavraLegenda[] = [
  ['e', 26.103, 26.193], ['a', 26.193, 26.233], ['obra', 26.323, 26.483], ['toda', 26.767, 26.877], ['saiu', 26.877, 27.247], ['por', 27.247, 27.277],
  ['68', 27.727, 28.057], ['mil', 28.147, 28.417], ['reais', 28.417, 28.717], ['em', 28.937, 29.017], ['45', 29.097, 29.667], ['dias.', 29.667, 30.047],
  ['Se', 30.773, 30.773], ['você', 30.773, 30.773], ['tem', 30.773, 30.773], ['um', 30.773, 30.823], ['apartamento', 30.823, 31.103], ['pequeno', 31.403, 31.713],
  ['e', 31.763, 31.773], ['acha', 31.773, 31.973], ['que', 31.973, 32.123], ['não', 32.123, 32.273], ['tem', 32.273, 32.423], ['jeito,', 32.423, 32.663],
  ['me', 32.773, 32.873], ['manda', 32.873, 33.093], ['uma', 33.273, 33.273], ['mensagem.', 33.323, 33.783],
].map(([texto, inicio, fim]) => ({ texto: texto as string, inicio: inicio as number, fim: fim as number }));
const CTA = { id: 'e09-cta', inicio: 920 / 30, fim: 1016 / 30, texto: 'Me manda uma mensagem CHAMA NO DM', soFrases: true };

describe('modo frases (T24): só saem as palavras repetidas e as que ficam entre elas', () => {
  it('IMG_8416: "jeito," fica na legenda; "me manda uma mensagem" sai (o CTA mostra)', () => {
    const p = planejarLegenda({ palavras: FIM_8416, duracaoS: 34.5, config: cfg, blocosTexto: [CTA] });
    const ditas = p.frases.flatMap((f) => f.palavras.map((w) => w.exibido.toLowerCase()));
    assert.ok(ditas.includes('jeito'), ditas.join(' '));
    for (const w of ['me', 'manda', 'uma', 'mensagem']) assert.ok(!ditas.includes(w), `"${w}" devia sair: ${ditas.join(' ')}`);
    // "jeito" não pisca: fica pelo menos a permanência mínima.
    const f = p.frases.find((x) => x.palavras.some((w) => w.exibido.toLowerCase() === 'jeito'))!;
    assert.ok(f.quadroFim - f.quadroInicio >= Math.round(cfg.permanenciaMinS * 30), `${f.quadroInicio}–${f.quadroFim}`);
    assert.equal(p.ocultas!.find((o) => o.evento === 'e09-cta')!.frases, 1);
  });

  it('a palavra entre duas repetidas sai junto; as de fora das pontas ficam', () => {
    const fala = 'Hoje eu falo de tempo e foco agora mesmo'.split(' ').map((t, i) => ({ texto: t, inicio: 1 + i * 0.3, fim: 1.27 + i * 0.3 }));
    const p = planejarLegenda({ palavras: fala, duracaoS: 8, config: { ...cfg, maxCharsLinha: 40, maxPalavrasLinha: 8 }, blocosTexto: [{ id: 'b', inicio: 0.5, fim: 7, texto: 'TEMPO FOCO', soFrases: true }] });
    const ditas = p.frases.flatMap((f) => f.palavras.map((w) => w.exibido.toLowerCase()));
    assert.deepEqual(ditas, ['hoje', 'eu', 'falo', 'agora', 'mesmo']);
  });

  it('lista falada em várias frases: o que fica entre os itens sai junto (nada de "TODO APARTAMENTO" solto)', () => {
    const fala = 'Aí vieram três decisões. Piso único em todo apartamento, marcenaria até o teto e iluminação indireta. Depois veio a obra.'
      .split(' ')
      .map((t, i) => ({ texto: t, inicio: 1 + i * 0.3, fim: 1.27 + i * 0.3 }));
    const lista = { id: 'lista', inicio: 2.2, fim: 7, texto: '3 DECISÕES Piso único Marcenaria até o teto Iluminação indireta', soFrases: true };
    const p = planejarLegenda({ palavras: fala, duracaoS: 10, config: cfg, blocosTexto: [lista] });
    const ditas = p.frases.flatMap((f) => f.palavras.map((w) => w.exibido.toLowerCase()));
    assert.deepEqual(ditas, ['aí', 'vieram', 'depois', 'veio', 'a', 'obra']); // "três" = 3 de "3 DECISÕES"
    assert.equal(p.ocultas![0]!.modo, 'frases');
  });

  it('"legenda": "ocultar" no plano força a janela mesmo em bloco com fundo próprio', () => {
    const fala = 'Então a obra toda saiu por 68 mil reais em 45 dias de trabalho, e ficou ótima.'.split(' ').map((t, i) => ({ texto: t, inicio: 1 + i * 0.3, fim: 1.27 + i * 0.3 }));
    const card = { id: 'card', inicio: 2.8, fim: 5.5, texto: 'R$ 68 mil em 45 dias de obra', soFrases: true, modo: 'ocultar' as const };
    const p = planejarLegenda({ palavras: fala, duracaoS: 8, config: cfg, blocosTexto: [card] });
    assert.equal(p.ocultas![0]!.modo, 'janela');
    for (const f of p.frases) assert.ok(f.quadroFim <= Math.round(2.8 * 30) || f.quadroInicio >= Math.round(5.5 * 30), `${f.id} ${f.linhas.join(' / ')} na janela do card`);
  });

  it('sobra que ficaria menos que a permanência mínima antes da próxima frase sai (não pisca)', () => {
    // "olha" sobra de "olha mensagem." e a frase seguinte começa 0,3 s depois: a sobra piscaria.
    const palavras = [
      { texto: 'olha', inicio: 1, fim: 1.1 },
      { texto: 'mensagem.', inicio: 1.12, fim: 1.25 },
      { texto: 'Depois', inicio: 1.3, fim: 1.6 },
      { texto: 'vem', inicio: 1.6, fim: 1.9 },
    ];
    const p = planejarLegenda({ palavras, duracaoS: 4, config: cfg, blocosTexto: [{ id: 'b', inicio: 0.5, fim: 3.5, texto: 'MENSAGEM', soFrases: true }] });
    const ditas = p.frases.flatMap((f) => f.palavras.map((w) => w.exibido.toLowerCase()));
    assert.deepEqual(ditas, ['depois', 'vem']);
  });
});

describe('compor (T24): dados.aprendizado com as preferências da legenda e do visual', () => {
  it('lista legenda/* e visual/punch_in.escala com o valor efetivo; deixa de fora o áudio e o que é do agente', () => {
    const r = aplicarAprendizado(estilo, {
      audio: { 'musica.volume_fala_db': -26 },
      legenda: { tamanho_px: 76, caixa: 'baixa' },
      visual: { 'punch_in.escala': 1.2, 'punch_in.ativo': false },
    });
    assert.deepEqual(ajustesDoCompor({ aprendizado: { arquivo: 'x', aplicados: r.aplicados } }), [
      { id: 'legenda/tamanho_px', valor: 76, anterior: 84 },
      { id: 'legenda/caixa', valor: 'baixa', anterior: estilo.camera_e_legenda.legenda.caixa },
      { id: 'visual/punch_in.escala', valor: 1.2, anterior: estilo.movimento.punch_in.escala },
    ]);
    assert.deepEqual(ajustesDoCompor({}), []);
  });
});
