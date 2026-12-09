// Estilo Planta Baixa (V28, imóveis e arquitetura): o JSON e a variante blueprint validam, fontes OFL
// do Google Fonts (Jost e Architects Daughter), os campos do V20 ligados só aqui (papel-manteiga, cota,
// render `traco-tecnico`, filete acima e abaixo, punch-in em deriva), os 7 blocos exclusivos no
// catálogo, as regras de QA do estilo (selo ilustrativo, número fora da fala, ordem dos carimbos) e as
// etapas da planta contando como mudança visual na densidade. Sem Chrome: os blocos no Chrome são
// conferidos pelo blocos.test.ts (safe zones, transbordo, SFX).

import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { transformacaoPunchIn } from '../pacote/scripts/composicao.ts';
import { PASTA_ESTILOS_BASE, progressivaEfetiva, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { arquivoRender, codigoIlustracao, ilustracaoPorId } from '../pacote/scripts/ilustracoes.ts';
import { analisarPlantaBaixa, batidasDasEtapas, ID_PLANTA_BAIXA, numerosDoTexto, type EventoPlanta } from '../pacote/scripts/qa-planta-baixa.ts';

const ler = (arq: string): Estilo => JSON.parse(readFileSync(arq, 'utf8')) as Estilo;
const planta = (): Estilo => ler(join(PASTA_ESTILOS_BASE, 'planta-baixa.json'));
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));
const BLOCOS_V28 = ['planta-desenhando', 'cota', 'rosa-dos-ventos', 'carimbo-prancha', 'ficha-imovel', 'traco-lapiseira', 'moodboard'];

describe('estilo Planta Baixa (V28): JSON e tokens', () => {
  it('valida no schema, e a variante blueprint (escura) também', () => {
    assert.deepEqual(validarEstilo(planta()), []);
    const blue = ler(join(PASTA_ESTILOS_BASE, 'variantes', 'planta-baixa-blueprint.json'));
    assert.deepEqual(validarEstilo(blue), []);
    assert.equal(blue.id, 'planta-baixa-blueprint');
  });

  it('fontes do Google Fonts com licença OFL (Jost e Architects Daughter)', () => {
    const e = planta();
    const familias = new Set(Object.values(e.tokens.fontes).map((f) => (f as { familia: string }).familia));
    assert.deepEqual([...familias].sort(), ['Architects Daughter', 'Jost']);
    for (const f of familias) assert.equal(LICENCAS_CONHECIDAS[f], 'OFL-1.1', f);
  });

  it('liga os campos do V20 que o ticket usa: papel-manteiga, cota, traço técnico, deriva e o filete acima e abaixo', () => {
    const e = planta();
    const v = vars(e);
    assert.equal(e.tokens.textura, 'papel-manteiga');
    assert.equal(e.tokens.ornamento, 'cota');
    assert.equal(e.tokens.ilustracoes?.render, 'traco-tecnico');
    assert.equal(v.get('--punch-in-modo'), 'deriva');
    assert.equal(v.get('--ornamento'), 'cota');
    assert.equal(v.get('--legenda-caixa-filete-lado'), 'acima-abaixo');
    assert.equal(progressivaEfetiva(e.camera_e_legenda.legenda).filete_lado, 'acima-abaixo');
    assert.ok(e.regras_conteudo?.proibidos?.some((p) => p.id === 'preco-a-partir-de'));
  });

  it('os outros estilos não ligam deriva nem o filete acima e abaixo (regressão)', () => {
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) {
      const v = vars(ler(join(PASTA_ESTILOS_BASE, `${id}.json`)));
      assert.notEqual(v.get('--punch-in-modo'), 'deriva', id);
      assert.notEqual(v.get('--legenda-caixa-filete-lado'), 'acima-abaixo', id);
    }
  });
});

describe('punch-in em deriva (V28)', () => {
  const ev = { quadros: [0, 90] as [number, number], parametros: {} };
  it('com deriva, a escala sobe linear de 1 até a do estilo; sem deriva, o seco segue igual', () => {
    const deriva = transformacaoPunchIn(ev, new Map([['--punch-in-escala', '1.06'], ['--punch-in-modo', 'deriva']]), null);
    const a = deriva(0)!, m = deriva(1.5)!, b = deriva(2.9)!;
    assert.ok(Math.abs(a.scale - 1) < 0.002, `começa em 1 (${a.scale})`);
    assert.ok(m.scale > 1.02 && m.scale < 1.04, `meio do caminho (${m.scale})`);
    assert.ok(b.scale > 1.055, `chega na escala (${b.scale})`);
    const seco = transformacaoPunchIn(ev, new Map([['--punch-in-escala', '1.06']]), null);
    assert.ok(seco(0)!.scale >= 1.06, 'o seco entra já na escala');
  });
});

describe('render traco-tecnico e ilustrações', () => {
  it('o render é achado pelo arquivoRender e entra no código da ilustração', () => {
    const arq = arquivoRender('traco-tecnico');
    assert.equal(arq, 'render-traco-tecnico.js');
    assert.match(readFileSync(join(PASTA_MOTION, 'ilustracoes', arq!), 'utf8'), /registrarRender\('traco-tecnico'/);
    assert.match(codigoIlustracao('planta', 'traco-tecnico'), /registrarRender\('traco-tecnico'/);
  });
  it('planta, mapa e prédio aceitam o estilo', () => {
    for (const id of ['planta', 'mapa', 'predio']) assert.ok(ilustracaoPorId(id)?.estilos?.includes(ID_PLANTA_BAIXA), id);
  });
});

describe('blocos exclusivos no catálogo', () => {
  it('os 7 blocos estão no catálogo, só para o Planta Baixa, com o bloco.html', () => {
    const cat = lerCatalogoMotion();
    for (const id of BLOCOS_V28) {
      const b = cat.blocos.find((x) => x.id === id);
      assert.ok(b, id);
      assert.deepEqual(b!.estilos, [ID_PLANTA_BAIXA], id);
      assert.ok(existsSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html')), id);
    }
    const ids = cat.blocos.map((b) => b.id);
    // Integração V21–V30: juntos, depois dos blocos da base (o Sessão, V30, entra depois deles).
    const pos = ids.indexOf(BLOCOS_V28[0]!);
    assert.deepEqual(ids.slice(pos, pos + BLOCOS_V28.length), BLOCOS_V28, 'juntos no catálogo');
    assert.ok(pos > ids.indexOf('assinatura-profissional'));
  });
  it('a planta leva o selo "Planta ilustrativa" sempre', () => {
    assert.match(readFileSync(join(PASTA_MOTION, 'blocos', 'planta-desenhando', 'bloco.html'), 'utf8'), /Planta ilustrativa/);
  });
  it('o painel de materiais tem granito, azulejo, cimento e tijolinho, aceita cor em hex e o nome como a fala diz', () => {
    const html = readFileSync(join(PASTA_MOTION, 'blocos', 'moodboard', 'bloco.html'), 'utf8');
    for (const a of ['granito', 'azulejo', 'cimento', 'tijolinho']) assert.match(html, new RegExp(`\\b${a}: '`), a);
    assert.match(html, /'cimento-queimado': 'cimento'/);
    assert.match(html, /HEX\.test\(am\)/);
    const item = lerCatalogoMotion().blocos.find((b) => b.id === 'moodboard')!.parametros.itens!;
    assert.match(item.descricao ?? '', /#hex/);
    assert.match(item.descricao ?? '', /tijolinho/);
  });
});

describe('QA do Planta Baixa', () => {
  const palavras = 'Esse apartamento tinha 42 metros quadrados e a obra saiu por 68 mil reais em 45 dias'.split(' ').map((texto, i) => ({ texto, inicio: i * 0.3 }));
  const ev = (id: string, bloco: string | null, inicio: number, parametros: Record<string, unknown>): EventoPlanta => ({ id, bloco, quadros: [inicio * 30, inicio * 30 + 90], parametros });

  it('plano limpo: um item ok', () => {
    const itens = analisarPlantaBaixa({ fps: 30, palavras, eventos: [ev('a', 'ficha-imovel', 1, { linhas: ['Saiu por|R$ 68 mil', 'Em|45 dias'] }), ev('b', 'carimbo-prancha', 0, { projeto: 'Apto', prancha: 1, total: 2 }), ev('c', 'carimbo-prancha', 5, { projeto: 'Apto', prancha: 2, total: 2 })] });
    assert.deepEqual(itens.map((i) => i.estado), ['ok']);
  });

  it('planta ou mapa sem o selo ilustrativo reprova; o prédio no auto também', () => {
    const itens = analisarPlantaBaixa({ fps: 30, palavras, eventos: [ev('p', null, 0, { ilustracao: 'planta', ilustrativo: 'nao' }), ev('q', null, 4, { ilustracao: 'predio' }), ev('r', null, 8, { ilustracao: 'mapa' })] });
    const falhas = itens.filter((i) => i.regra === 'planta-ilustrativo');
    assert.deepEqual(falhas.map((i) => i.instancia), ['p', 'q']);
    assert.ok(falhas.every((i) => i.estado === 'falha'));
  });

  it('número que não está na fala vira aviso (metragem, preço, prazo)', () => {
    const itens = analisarPlantaBaixa({ fps: 30, palavras, eventos: [ev('f', 'ficha-imovel', 0, { linhas: ['Área|120 m²', 'Prazo|45 dias'] }), ev('p', 'planta-desenhando', 3, { etapas: ['0 cota 42 m²', '2.5 rotulo 1 Sala|18 m²'] })] });
    const av = itens.filter((i) => i.regra === 'planta-numero-fora-da-fala');
    assert.deepEqual(av.map((i) => [i.instancia, i.estado, (i.medidas as { numeros: string[] }).numeros]), [['f', 'aviso', ['120']], ['p', 'aviso', ['18']]]);
  });

  it('carimbos fora de ordem ou com outro total viram aviso', () => {
    const itens = analisarPlantaBaixa({ fps: 30, palavras, eventos: [ev('a', 'carimbo-prancha', 0, { prancha: 1, total: 3 }), ev('b', 'carimbo-prancha', 4, { prancha: 3, total: 3 })] });
    assert.deepEqual(itens.map((i) => i.regra), ['planta-carimbo-ordem']);
  });

  it('números pt-BR: milhar com ponto e decimal com vírgula', () => {
    assert.deepEqual(numerosDoTexto('R$ 1.200,50 em 3,5 meses e 45 dias'), ['1200,50', '3,5', '45']);
  });

  it('as etapas da planta contam como mudança visual (densidade), no tempo do vídeo', () => {
    assert.deepEqual(batidasDasEtapas({ etapas: ['0 cota 42 m²', '2.4 demolir parede', '5,5 remover', 'sem tempo', '30 luz'] }, 2, 14), [2, 4.4, 7.5]);
  });
});
