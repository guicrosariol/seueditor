// Estilo Pregão (V25, finanças): o JSON e as fontes (Doto com mínimo de 64 px e a regra de QA
// `fonte-minima-familia`), as contas mostradas na tela (juros compostos contra a fórmula de
// valor futuro da planilha em 5 casos, extrato), o mesmo cálculo no bloco e em scripts/mercado.ts
// (o trecho entre os marcadores @calculo de cada bloco roda aqui), a faixa de cotações que nunca
// mostra número fora da fala e do plano, as regras de nicho (CVM), a legenda de mercado (números
// em Doto, setas de alta e queda, palavras futuras em LED apagado), o catálogo, o render `led` das
// ilustrações e, no Chrome do motor, os 6 blocos exclusivos deterministas e com a conta certa na
// tela. A parte no Chrome é pulada sem o motor de desenvolvimento ou sem as fontes em cache.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { carregarEstilo, PASTA_ESTILOS_BASE, validarEstilo, type Estilo } from '../pacote/scripts/estilo.ts';
import { fontesDoEstilo, LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { codigoIlustracao, lerIlustracoes } from '../pacote/scripts/ilustracoes.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda } from '../pacote/scripts/legenda.ts';
import {
  analisarCotacoes,
  analisarNumerosDaFala,
  avisosNumerosForaDaFala,
  cotacoesDoIndex,
  jurosCompostos,
  lerItemCotacao,
  limparCotacoes,
  numerosDoTexto,
  setaDaPalavra,
  somaExtrato,
  valorBR,
  valorFuturo,
} from '../pacote/scripts/mercado.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { analisarFonteMinima, familiasMinimas } from '../pacote/scripts/qa-fontes.ts';
import { verificarRegras } from '../pacote/scripts/regras-nicho.ts';
import { caminhoGsap, gravarAssets, RAIZ, type Marca } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const pregao = (): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, 'pregao.json'), 'utf8')) as Estilo;
const EXCLUSIVOS = ['letreiro-led', 'faixa-cotacoes', 'candle-grafico', 'juros-compostos', 'placa-partida', 'extrato'];
const cat = lerCatalogoMotion();
const htmlBloco = (id: string) => readFileSync(join(PASTA_MOTION, cat.blocos.find((b) => b.id === id)!.caminho, 'bloco.html'), 'utf8');
const falar = (texto: string, inicio = 0.5, passo = 0.3): PalavraLegenda[] =>
  texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));

/** As funções do trecho @calculo de um bloco, rodadas fora do navegador. */
function calculoDoBloco<T>(id: string, nomes: string[]): T {
  const m = /\/\/ @calculo-inicio[^\n]*\n([\s\S]*?)\/\/ @calculo-fim/.exec(htmlBloco(id));
  assert.ok(m, `${id}: sem os marcadores @calculo`);
  return new Function(`${m[1]}\nreturn { ${nomes.join(', ')} };`)() as T;
}

// ---------------------------------------------------------------- estilo e fontes

describe('estilo Pregão (V25): JSON, fontes e tamanho mínimo', () => {
  it('valida no schema e nas regras entre campos; telão preto com âmbar de LED', () => {
    const e = pregao();
    assert.deepEqual(validarEstilo(e), []);
    assert.equal(e.id, 'pregao');
    assert.ok((e.quando_usar ?? '').length > 40);
    assert.equal(e.tokens.cores.fundo, '#0A0A0A');
    assert.equal(e.tokens.cores.acento, '#FFB000');
    assert.equal(e.tokens.textura, 'led-escuro');
    assert.equal(e.tokens.ilustracoes?.render, 'led');
    assert.equal(e.camera_e_legenda.legenda.entrada_palavra, 'led');
  });

  it('fontes do Google Fonts com licença OFL conhecida (Doto inclusive); números em Doto com mínimo de 64 px', () => {
    const e = pregao();
    const familias = fontesDoEstilo(e).map((f) => f.familia);
    for (const f of ['Chivo', 'Chivo Mono', 'Doto']) {
      assert.ok(familias.includes(f), f);
      assert.equal(LICENCAS_CONHECIDAS[f], 'OFL-1.1', f);
    }
    assert.equal(e.tokens.fontes.numeros?.familia, 'Doto');
    assert.equal(e.tokens.fontes.numeros?.min_px, 64);
    assert.deepEqual(familiasMinimas(e), { Doto: 64 });
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) assert.deepEqual(familiasMinimas(carregarEstilo(id).estilo), {}, id);
  });

  it('QA fonte-minima-familia: reprova a Doto abaixo de 64 px por 0,3 s ou mais; entrada curta e tamanho certo passam', () => {
    const min = { Doto: 64 };
    const amostras = (q0: number, q1: number, px: number, instancia = 'b1') => {
      const out = [];
      for (let q = q0; q <= q1; q += 3) out.push({ q, familia: 'Doto', px, instancia });
      return out;
    };
    const ok = analisarFonteMinima([...amostras(0, 60, 64), ...amostras(0, 60, 96, 'b2')], 30, min);
    assert.deepEqual(ok.map((i) => i.estado), ['ok']);
    // Entrada que cresce de 50 px por 6 quadros (0,2 s): passa.
    assert.deepEqual(analisarFonteMinima([...amostras(0, 3, 50), ...amostras(6, 60, 64)], 30, min).map((i) => i.estado), ['ok']);
    const ruim = analisarFonteMinima([...amostras(0, 30, 48), ...amostras(33, 60, 64)], 30, min);
    assert.equal(ruim.length, 1);
    assert.equal(ruim[0]!.estado, 'falha');
    assert.equal(ruim[0]!.regra, 'fonte-minima-familia');
    assert.equal(ruim[0]!.instancia, 'b1');
    assert.equal((ruim[0]!.medidas as { px: number }).px, 48);
    assert.deepEqual(analisarFonteMinima(amostras(0, 30, 10), 30, {}), []);
  });
});

// ---------------------------------------------------------------- contas

// Valores de referência da planilha: =VF((1+a)^(1/12)-1; anos*12; -aporte_mensal; -aporte_inicial; 0),
// conferidos à parte (não saem do código testado).
const PLANILHA: { e: { aporte_inicial: number; aporte_mensal: number; taxa_anual: number; anos: number }; vf: number; investido: number }[] = [
  { e: { aporte_inicial: 0, aporte_mensal: 500, taxa_anual: 10, anos: 10 }, vf: 99931.93, investido: 60000 },
  { e: { aporte_inicial: 1000, aporte_mensal: 0, taxa_anual: 12, anos: 5 }, vf: 1762.34, investido: 1000 },
  { e: { aporte_inicial: 0, aporte_mensal: 500, taxa_anual: 0, anos: 10 }, vf: 60000, investido: 60000 },
  { e: { aporte_inicial: 10000, aporte_mensal: 1000, taxa_anual: 13.75, anos: 20 }, vf: 1257452.77, investido: 250000 },
  { e: { aporte_inicial: 5000, aporte_mensal: 250, taxa_anual: 6.5, anos: 1 }, vf: 8413.36, investido: 8000 },
];

describe('juros compostos e extrato: calculados de verdade', () => {
  type Juros = { jurosCompostos: typeof jurosCompostos; reais: (x: number, casas: number) => string };
  const bloco = calculoDoBloco<Juros>('juros-compostos', ['jurosCompostos', 'reais']);

  for (const [k, caso] of PLANILHA.entries()) {
    it(`caso ${k + 1}: R$ ${caso.e.aporte_inicial} + R$ ${caso.e.aporte_mensal}/mês a ${caso.e.taxa_anual}% a.a. por ${caso.e.anos} anos = R$ ${caso.vf}`, () => {
      const c = jurosCompostos(caso.e);
      assert.equal(c.saldoFinal, caso.vf, 'saldo final = planilha');
      assert.equal(c.investidoFinal, caso.investido);
      assert.equal(c.jurosFinal, Math.round((caso.vf - caso.investido) * 100) / 100);
      assert.ok(Math.abs(valorFuturo(caso.e) - caso.vf) < 0.006, 'fórmula fechada');
      assert.equal(c.anos.length, caso.e.anos + 1);
      // Ano a ano, a curva bate com a fórmula fechada daquele prazo.
      for (const a of c.anos.slice(1)) assert.ok(Math.abs(a.saldo - valorFuturo({ ...caso.e, anos: a.ano })) < 0.006, `ano ${a.ano}`);
      // O bloco faz exatamente a mesma conta.
      assert.deepEqual(bloco.jurosCompostos(caso.e), c);
    });
  }

  it('o bloco escreve os reais no formato brasileiro', () => {
    assert.equal(bloco.reais(99931.93, 0), 'R$ 99.932');
    assert.equal(bloco.reais(1257452.77, 2), 'R$ 1.257.452,77');
    assert.equal(bloco.reais(-89.9, 2), '−R$ 89,90');
  });

  it('extrato: valores brasileiros, soma em centavos, a mesma no bloco', () => {
    type Extrato = { valorBR: typeof valorBR; somaExtrato: typeof somaExtrato };
    const b = calculoDoBloco<Extrato>('extrato', ['valorBR', 'somaExtrato', 'lerLinhaExtrato']);
    for (const [s, v] of [['+3.500,00', 3500], ['-1.400,00', -1400], ['−612,4', -612.4], ['R$ 12,00', 12], ['500', 500], ['0,1', 0.1], ['abc', null], ['1.23', null]] as const) {
      assert.equal(valorBR(s), v, s);
      assert.equal(b.valorBR(s), v, `bloco: ${s}`);
    }
    const linhas = ['05/03 | Salário | +3.500,00', '06/03 | Aluguel | -1.400,00', '08/03 | Mercado | -612,40', '10/03 | Investimento | -500,00', 'linha torta'];
    assert.equal(somaExtrato(0, linhas), 987.6);
    assert.equal(b.somaExtrato(0, linhas), 987.6);
    // 0,1 + 0,2 em centavos (sem o erro do ponto flutuante).
    assert.equal(somaExtrato(0, ['a | b | 0,10', 'a | b | 0,20']), 0.3);
    assert.equal(b.somaExtrato(1000.05, ['a | b | -0,05']), 1000);
  });
});

// ---------------------------------------------------------------- faixa de cotações

describe('faixa de cotações: nenhum número fora da fala e do plano', () => {
  type Faixa = { lerItemCotacao: typeof lerItemCotacao };
  const bloco = calculoDoBloco<Faixa>('faixa-cotacoes', ['lerItemCotacao', 'temNumero']);

  it('o bloco lê o item igual a scripts/mercado.ts', () => {
    const casos = ['SELIC ▲ 13,75%', 'DÓLAR ▼', 'IPCA 4,2%', 'POUPANÇA ▼', 'PETR4 ▲ R$ 38,50', 'BITCOIN ↑ +12%', 'JUROS', 'S&P 500 ▼ −2,1%', 'IBOV ▲ 130 mil'];
    for (const s of casos) assert.deepEqual(bloco.lerItemCotacao(s), lerItemCotacao(s), s);
    assert.deepEqual(lerItemCotacao('SELIC ▲ 13,75%'), { rotulo: 'SELIC', seta: 'alta', valor: '13,75%' });
    assert.deepEqual(lerItemCotacao('PETR4 ▼'), { rotulo: 'PETR4', seta: 'queda', valor: '' });
    assert.deepEqual(lerItemCotacao('S&P 500 ▼ −2,1%'), { rotulo: 'S&P', seta: 'queda', valor: '500 −2,1%' });
  });

  it('números da fala: algarismos, "mil"/"mi", por extenso; código de ativo não é número', () => {
    assert.deepEqual(numerosDoTexto('a selic está em 13,75% ao ano'), [13.75]);
    assert.ok(numerosDoTexto('quinhentos reais por mês').includes(500));
    assert.ok(numerosDoTexto('2 mil').includes(2000));
    assert.deepEqual(numerosDoTexto('PETR4 e IPCA'), []);
  });

  it('o compor tira o valor sem fonte (aviso cotacao-sem-fonte) e o QA nunca acha número fora da fala depois', () => {
    const fala = falar('a selic subiu para 13,75% e o dólar caiu enquanto o ipca ficou em 4,2% ao ano');
    const eventos = [
      { id: 'faixa', bloco: 'faixa-cotacoes', parametros: { itens: ['SELIC ▲ 13,75%', 'DÓLAR ▼ 5,10', 'IPCA 4,2%', 'CDI 13,65%', 'POUPANÇA ▼ R$ 500'] } },
      { id: 'juros', bloco: 'juros-compostos', parametros: { aporte_mensal: 500, taxa_anual: 10, anos: 10 } },
    ];
    // Antes: a faixa tem 5,10 e 13,65 (inventados); 500 vem de outro bloco do plano.
    const antes = analisarCotacoes(eventos, fala);
    assert.deepEqual(antes.map((i) => i.estado), ['falha', 'falha']);
    const avisos = limparCotacoes(eventos, fala);
    assert.deepEqual(avisos.map((a) => a.codigo), ['cotacao-sem-fonte', 'cotacao-sem-fonte']);
    assert.deepEqual(eventos[0]!.parametros.itens, ['SELIC ▲ 13,75%', 'DÓLAR ▼', 'IPCA 4,2%', 'CDI', 'POUPANÇA ▼ R$ 500']);
    assert.deepEqual(analisarCotacoes(eventos, fala).map((i) => i.estado), ['ok']);
    // De novo não muda nada.
    assert.deepEqual(limparCotacoes(eventos, fala), []);
  });

  it('itens aleatórios: depois do compor, todo número que sobra está na fala ou no plano', () => {
    const fala = falar('o ibovespa caiu 2,5% hoje e a selic segue em 10,5% com o dólar a 5 reais');
    let s = 7;
    const rnd = () => ((s = (s * 48271) % 2147483647) / 2147483647);
    const valores = ['2,5%', '10,5%', '5', '5,0', '3,1%', '99', '13,75%', 'R$ 5', '+2,5%', '1.000'];
    for (let k = 0; k < 40; k++) {
      const itens = Array.from({ length: 4 }, (_, i) => `ATIVO${i} ${rnd() > 0.5 ? '▲' : '▼'} ${valores[Math.floor(rnd() * valores.length)]}`);
      const ev = [{ id: 'f', bloco: 'faixa-cotacoes', parametros: { itens } }];
      limparCotacoes(ev, fala);
      assert.deepEqual(analisarCotacoes(ev, fala).map((i) => i.estado), ['ok'], itens.join(' | '));
    }
  });

  it('o QA lê os itens montados no index (data-variable-values), não os do plano', () => {
    const valores = { itens: 'SELIC ▲ 13,75%\nDÓLAR ▼', duracao_s: 5 };
    const attr = JSON.stringify(valores).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
    const index = `<div id="faixa" data-composition-id="faixa" data-composition-src="blocos/faixa/bloco.html" class="clip"\n           data-variable-values='${attr}'></div>`;
    const ev = cotacoesDoIndex(index, [{ id: 'faixa', bloco: 'faixa-cotacoes', parametros: { itens: ['SELIC ▲ 99%'] } }]);
    assert.equal(ev[0]!.parametros.itens, 'SELIC ▲ 13,75%\nDÓLAR ▼');
    assert.deepEqual(analisarCotacoes(ev, falar('a selic em 13,75%')).map((i) => i.estado), ['ok']);
  });
});

describe('juros compostos e extrato: números só da fala (V11)', () => {
  it('a conta com números ditos passa; com número inventado, o compor avisa e o QA reprova', () => {
    const fala = falar('quanto rende quinhentos reais por mês em 10 anos a 10% ao ano e a obra saiu por 68 mil');
    const ok = [
      { id: 'j', bloco: 'juros-compostos', parametros: { aporte_inicial: 0, aporte_mensal: 500, taxa_anual: 10, anos: 10 } },
      { id: 'x', bloco: 'extrato', parametros: { saldo_inicial: 0, linhas: ['01/03 | Obra | -68.000,00'] } },
    ];
    assert.deepEqual(analisarNumerosDaFala(ok, fala).map((i) => i.estado), ['ok']);
    assert.deepEqual(avisosNumerosForaDaFala(ok, fala), []);
    const ruim = [
      { id: 'j', bloco: 'juros-compostos', parametros: { aporte_inicial: 2000, aporte_mensal: 500, taxa_anual: 12, anos: 10 } },
      { id: 'x', bloco: 'extrato', parametros: { saldo_inicial: 0, linhas: ['01/03 | Demolição | -9.500,00', '02/03 | Obra | -68.000,00'] } },
    ];
    const q = analisarNumerosDaFala(ruim, fala);
    assert.deepEqual(q.map((i) => [i.estado, i.instancia]), [['falha', 'j'], ['falha', 'x']]);
    assert.deepEqual(avisosNumerosForaDaFala(ruim, fala).map((a) => [a.codigo, a.detalhes.numeros]), [['numero-sem-fonte', [12, 2000]], ['numero-sem-fonte', [-9500]]]);
    assert.deepEqual(analisarNumerosDaFala([{ id: 'c', bloco: 'card-numero', parametros: { valor: 3 } }], fala), []);
  });
});

// ---------------------------------------------------------------- regras de nicho

describe('regras de nicho (CVM)', () => {
  const rc = pregao().regras_conteudo!;

  it('dispara num roteiro com "compre PETR4" e "renda garantida"; o aviso padrão existe', () => {
    const fala = falar('se você quer renda garantida compre PETR4 agora porque ela vai subir');
    const o = verificarRegras(rc, fala);
    const codigos = new Set(o.map((x) => x.regra));
    assert.ok(codigos.has('recomendacao'), JSON.stringify(o));
    assert.ok(codigos.has('promessa'), JSON.stringify(o));
    assert.ok(o.some((x) => /compre/i.test(x.termo)));
    assert.ok(o.some((x) => /renda garantida/i.test(x.termo)));
    assert.equal(rc.conselho, 'CVM');
    assert.match(rc.aviso_padrao ?? '', /Não é recomendação de investimento/);
    assert.ok(rc.exigidos?.includes('aviso'));
  });

  it('explicação sem recomendação nem promessa passa', () => {
    const fala = falar('quanto rende quinhentos reais por mês em dez anos com juros compostos a dez por cento ao ano');
    assert.deepEqual(verificarRegras(rc, fala), []);
  });
});

// ---------------------------------------------------------------- legenda

describe('legenda de mercado: números em Doto, setas e LED apagado', () => {
  it('o Pregão liga números, setas e a cor das palavras futuras; os outros estilos não', () => {
    const cfg = configDoEstilo(carregarEstilo('pregao').estilo);
    assert.deepEqual(cfg.mercado, { numeros: true, setas: true, corFutura: 'var(--cor-texto-suave)' });
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) assert.equal(configDoEstilo(carregarEstilo(id).estilo).mercado, undefined, id);
  });

  it('palavras de alta e queda ganham a seta no plano', () => {
    assert.equal(setaDaPalavra('Subiu'), 'alta');
    assert.equal(setaDaPalavra('prejuízo,'), 'queda');
    assert.equal(setaDaPalavra('dólar'), null);
    const cfg = configDoEstilo(carregarEstilo('pregao').estilo);
    const plano = planejarLegenda({ palavras: falar('o dólar caiu e a bolsa subiu hoje'), duracaoS: 4, config: cfg });
    const setas = plano.frases.flatMap((f) => f.palavras).filter((p) => p.seta).map((p) => [p.texto.toLowerCase(), p.seta]);
    assert.deepEqual(setas, [['caiu', 'queda'], ['subiu', 'alta']]);
    assert.deepEqual(plano.mercado, cfg.mercado);
  });
});

// ---------------------------------------------------------------- catálogo e ilustrações

describe('catálogo e ilustrações do Pregão', () => {
  it('os 6 exclusivos estão no fim do catálogo, só no Pregão', () => {
    const ids = cat.blocos.map((b) => b.id);
    for (const id of EXCLUSIVOS) {
      const b = cat.blocos.find((x) => x.id === id);
      assert.ok(b, id);
      assert.equal(b.estilo_origem, 'pregao', id);
    }
    assert.ok(ids.indexOf('letreiro-led') > ids.indexOf('assinatura-profissional'));
  });

  it('blocos que ficam fora do Pregão não o listam; os que entram com estilos explícitos o listam', () => {
    for (const id of ['rasgo-papel', 'fitas-cruzadas', 'clones-pessoa', 'texto-neon', 'texto-espalhado']) {
      const b = cat.blocos.find((x) => x.id === id)!;
      assert.ok(!(b.estilos ?? []).includes('pregao'), id);
    }
    for (const id of ['scanlines', 'hud-rastreamento']) assert.ok(cat.blocos.find((x) => x.id === id)!.estilos!.includes('pregao'), id);
  });

  it('os blocos de número usam a fonte de números (com reserva no display)', () => {
    for (const id of ['card-numero', 'numero-gigante', 'numero-pontos']) assert.match(htmlBloco(id), /var\(--fonte-numeros, var\(--fonte-display/, id);
    assert.match(readFileSync(join(PASTA_MOTION, 'cenas', 'comparacao-numeros.html'), 'utf8'), /var\(--fonte-numeros, var\(--fonte-display/);
  });

  it('render led: colado só quando pedido; termômetro do mercado e gráfico-objeto no Pregão', () => {
    const led = codigoIlustracao('grafico-objeto', 'led');
    assert.match(led, /B\.registrarRender\('led'/);
    assert.match(led, /B\.usarRender\("led"\);/);
    assert.doesNotMatch(codigoIlustracao('grafico-objeto'), /registrarRender\('led'/);
    assert.equal(codigoIlustracao('termometro-mercado', 'led'), codigoIlustracao('termometro-mercado', 'led'));
    const il = lerIlustracoes();
    // Sem filtro por estilo: valem no Pregão e em todos os outros.
    for (const id of ['termometro-mercado', 'grafico-objeto']) assert.equal(il.find((i) => i.id === id)?.estilos, undefined, id);
  });
});

// ---------------------------------------------------------------- no Chrome do motor

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return 'sem HyperFrames (GSAP) no motor';
  }
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#000}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) { if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true)); });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
// Retrato do bloco no instante t: texto, caixas, opacidades e atributos de desenho de cada elemento.
window.retrato = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var raiz = document.getElementById(inst);
  return [raiz].concat(Array.prototype.slice.call(raiz.querySelectorAll('*'))).map(function (e) {
    var r = e.getBoundingClientRect(), cs = getComputedStyle(e);
    var c = e.nodeName === 'CANVAS' ? e.toDataURL().length + ':' + e.toDataURL().slice(-40) : '';
    var at = ['d', 'transform', 'x', 'y', 'width', 'height', 'data-final', 'data-acesa'].map(function (a) { return e.getAttribute(a) || ''; }).join(',');
    return [e.id, Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 3; }).map(function (n) { return n.textContent; }).join(''), Math.round(r.left * 10), Math.round(r.top * 10), Math.round(r.width * 10), Math.round(r.height * 10), cs.opacity, cs.transform, cs.clipPath, at, c].join('|');
  });
};
window.texto = function (id) { var e = document.getElementById(id); return e ? e.textContent : null; };
window.tamanhoNumeros = function () {
  var menor = Infinity;
  Array.prototype.forEach.call(document.querySelectorAll('#main *'), function (e) {
    var cs = getComputedStyle(e);
    if (!/Doto/.test(cs.fontFamily.split(',')[0])) return;
    if (!Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); })) return;
    menor = Math.min(menor, parseFloat(cs.fontSize));
  });
  return menor;
};
</script></body></html>`;

describe('blocos do Pregão no Chrome do motor', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  let pasta: string;
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  let semFontes: string | false = false;
  const marca: Marca = { id: 'pregao', nome: 'Pregão', perfil: null, estilo: 'pregao' };

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-pregao-'));
    try {
      gravarAssets(marca, join(pasta, 'assets'));
    } catch (erro) {
      semFontes = `fontes do Pregão fora do cache (${erro instanceof Error ? erro.message : String(erro)})`;
      return;
    }
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  const exemplo = (id: string): Record<string, unknown> => {
    const b = cat.blocos.find((x) => x.id === id)!;
    const v: Record<string, unknown> = { duracao_s: 5, inicio_s: 0, zona: b.zona_padrao };
    for (const [k, par] of Object.entries(b.parametros)) v[k] = Array.isArray(par.exemplo) ? par.exemplo.join('\n') : par.exemplo;
    return v;
  };
  async function montar(id: string, v: Record<string, unknown>): Promise<void> {
    assert.ok(await p.evaluate<boolean>(`window.montar(${JSON.stringify(htmlBloco(id))}, 'inst', ${JSON.stringify(v)})`), id);
    await p.evaluate('document.fonts.ready.then(() => true)');
  }

  it('deterministas: montados duas vezes, os 6 exclusivos ficam idênticos quadro a quadro', async (t) => {
    if (semFontes) return t.skip(semFontes);
    for (const id of EXCLUSIVOS) {
      const v = exemplo(id);
      const retratos: string[][][] = [];
      for (let k = 0; k < 2; k++) {
        await montar(id, v);
        const r: string[][] = [];
        for (const tq of [0, 0.2, 0.5, 1, 1.6, 2.5, 4.2, 4.9]) r.push(await p.evaluate<string[]>(`window.retrato('inst', ${tq})`));
        retratos.push(r);
      }
      assert.deepEqual(retratos[0], retratos[1], id);
    }
  });

  it('juros-compostos e extrato mostram na tela o saldo calculado; Doto nunca abaixo de 64 px', async (t) => {
    if (semFontes) return t.skip(semFontes);
    const e = { aporte_inicial: 0, aporte_mensal: 500, taxa_anual: 10, anos: 10 };
    await montar('juros-compostos', { ...exemplo('juros-compostos'), ...e, duracao_s: 5 });
    await p.evaluate(`window.retrato('inst', 4.5)`);
    assert.equal(await p.evaluate<string>(`window.texto('inst-saldo')`), 'R$ 99.932');
    assert.equal(await p.evaluate<string>(`window.texto('inst-juros')`), 'JUROS SOBRE JUROS R$ 39.932');
    assert.ok((await p.evaluate<number>('window.tamanhoNumeros()')) >= 64);
    await montar('extrato', { ...exemplo('extrato'), saldo_inicial: 0, linhas: '05/03 | Salário | +3.500,00\n06/03 | Aluguel | -1.400,00\n08/03 | Mercado | -612,40\n10/03 | Investimento | -500,00' });
    await p.evaluate(`window.retrato('inst', 4.5)`);
    assert.equal(await p.evaluate<string>(`window.texto('inst-saldo')`), 'R$ 987,60');
    assert.ok((await p.evaluate<number>('window.tamanhoNumeros()')) >= 64);
    await montar('faixa-cotacoes', exemplo('faixa-cotacoes'));
    await p.evaluate(`window.retrato('inst', 2)`);
    assert.ok((await p.evaluate<number>('window.tamanhoNumeros()')) >= 64);
  });
});
