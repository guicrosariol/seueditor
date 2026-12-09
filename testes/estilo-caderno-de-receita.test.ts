// V26: estilo Caderno de Receita. JSON, fontes (Fraunces com o eixo SOFT, Caveat), consumidores dos
// campos do V20 (eixos de fonte, `looks.proteger: "comida"`, `som.respeitar_ambiente`), blocos no
// catálogo, ilustrações com render aquarela, marcas da lista de ingredientes (erro ≤ 1 quadro), SFX
// dos parâmetros, regras de QA do estilo e, no Chrome do motor, o tique no quadro da palavra.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { carregarEstilo, gerarCss, validarEstilo, variacaoCss, variacaoDoEstilo } from '../pacote/scripts/estilo.ts';
import { chaveFamilia, fontesDoEstilo, LICENCAS_CONHECIDAS, urlCssGoogle } from '../pacote/scripts/fontes.ts';
import { CORES_COMIDA, deltaE, definirLook, hexParaRgb, aplicarLook, medirComida, svgLooks } from '../pacote/scripts/looks.ts';
import { AMBIENTE, atenuacaoAmbienteDb, atenuarNosTrechos, trechosAmbienteForte } from '../pacote/scripts/ambiencia-cozinha.ts';
import { marcasDasAncoras, parametrosComMarcas, sfxExtrasCaderno } from '../pacote/scripts/caderno-de-receita.ts';
import { analisarCadernoDeReceita, falaDeDieta, perfilDeNutricao } from '../pacote/scripts/qa-caderno-de-receita.ts';
import { arquivoRender, codigoIlustracao, conferirRotulosNaFala, lerIlustracoes, textosDaCena } from '../pacote/scripts/ilustracoes.ts';
import { TEXTO_DO_BLOCO_COM_FUNDO } from '../pacote/scripts/composicao.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { gravarAssets, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const FPS = 30;
const ID = 'caderno-de-receita';
const caderno = carregarEstilo(ID).estilo;
const BASE4 = ['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono'];
const BLOCOS = ['lista-ingredientes', 'timer-cozinha', 'medida-caseira', 'foto-fita', 'rotulo-bancada', 'pagina-virando', 'dica-da-vo'];

describe('caderno-de-receita.json', () => {
  it('valida no schema, com as cores, o render aquarela e os campos do V20 ligados', () => {
    const bruto = JSON.parse(readFileSync(new URL('../pacote/estilos/caderno-de-receita.json', import.meta.url), 'utf8'));
    assert.deepEqual(validarEstilo(bruto), []);
    assert.equal(caderno.id, ID);
    const c = caderno.tokens.cores;
    assert.equal(c.fundo, '#FFF8EC');
    assert.equal(c.acento, '#E4572E');
    assert.equal(c.acento_2, '#4F7942');
    assert.equal(caderno.tokens.ilustracoes?.render, 'aquarela');
    assert.equal(caderno.tokens.ornamento, 'fita-adesiva');
    assert.equal(caderno.tokens.textura, 'papel-pautado');
    assert.equal(caderno.camera_e_legenda.looks?.proteger, 'comida');
    assert.deepEqual(caderno.camera_e_legenda.looks?.sugeridos, ['quente']);
    assert.equal(caderno.som.respeitar_ambiente, true);
    assert.equal(caderno.som.sfx.intensidade, 'sutil');
  });

  it('pede Fraunces (com SOFT = 100) e Caveat, as duas OFL', () => {
    const pedidos = fontesDoEstilo(caderno);
    const fraunces = pedidos.find((p) => p.familia === 'Fraunces')!;
    assert.deepEqual(fraunces.eixos, { SOFT: 100 });
    assert.ok(pedidos.some((p) => p.familia === 'Caveat'));
    assert.equal(LICENCAS_CONHECIDAS['Fraunces'], 'OFL-1.1');
    assert.equal(LICENCAS_CONHECIDAS['Caveat'], 'OFL-1.1');
    assert.equal(chaveFamilia(fraunces), 'Fraunces [SOFT=100]');
    assert.equal(chaveFamilia({ familia: 'Caveat' }), 'Caveat');
  });
});

describe('eixos de fonte (V20 → V26: o estilo fontes baixa com o eixo e o CSS aplica)', () => {
  it('a URL do Google Fonts fixa o eixo em cada instância (minúsculas antes, depois maiúsculas)', () => {
    const fraunces = fontesDoEstilo(caderno).find((p) => p.familia === 'Fraunces')!;
    const url = decodeURIComponent(urlCssGoogle(fraunces));
    assert.match(url, /family=Fraunces:ital,wght,SOFT@0,400,100;0,600,100;0,700,100;0,900,100;1,400,100/);
    // Sem eixos, a URL é a de antes.
    const caveat = fontesDoEstilo(caderno).find((p) => p.familia === 'Caveat')!;
    assert.doesNotMatch(decodeURIComponent(urlCssGoogle(caveat)), /SOFT/);
  });

  it('font-variation-settings só no estilo com eixos; os 4 estilos de antes não mudam', () => {
    assert.equal(variacaoCss({ SOFT: 100, WONK: 1 }), '"SOFT" 100, "WONK" 1');
    assert.equal(variacaoDoEstilo(caderno), '"SOFT" 100');
    const css = gerarCss(caderno);
    assert.match(css, /font-variation-settings: "SOFT" 100/);
    for (const id of BASE4) {
      const e = carregarEstilo(id).estilo;
      assert.equal(variacaoDoEstilo(e), null, id);
      assert.doesNotMatch(gerarCss(e), /font-variation-settings/, id);
    }
  });
});

describe('looks com proteção de comida (V20 → V26)', () => {
  it('o quente protegido mantém tomate, alface e chocolate com ΔE ≤ 6 (critério do ticket)', () => {
    const d = definirLook('quente', null, 'comida');
    for (const nome of ['tomate', 'alface', 'chocolate']) {
      const c = hexParaRgb(CORES_COMIDA[nome]!)!;
      assert.ok(deltaE(c, aplicarLook(c, d)) <= 6, nome);
    }
    const m = medirComida(d);
    assert.ok(m.deltaE <= 6 && m.giro <= 6, JSON.stringify(m));
  });

  it('sem `proteger: "comida"`, os looks são os de antes (proteção de pele)', () => {
    for (const look of ['quente', 'moody', 'contraste', 'frio', 'pb'] as const) {
      assert.deepEqual(definirLook(look, null, 'pele'), definirLook(look), look);
    }
    assert.equal(svgLooks([{ look: 'quente', cor: null }]), svgLooks([{ look: 'quente', cor: null }], 'pele'));
    assert.notEqual(svgLooks([{ look: 'moody', cor: null }], 'comida'), svgLooks([{ look: 'moody', cor: null }]));
    // Os looks que não são parciais (pb, tinta) não mudam com a proteção.
    assert.deepEqual(definirLook('pb', null, 'comida'), definirLook('pb'));
  });
});

describe('trilha que respeita o ambiente (som.respeitar_ambiente)', () => {
  const taxa = 8000;
  /** 6 s estéreo: fala em 0–2 s, fritura forte em 3–5 s, silêncio no resto. */
  function audio(): Float32Array {
    const n = 6 * taxa;
    const pcm = new Float32Array(n * 2);
    let s = 7;
    const ruido = () => ((s = (s * 16807) % 2147483647) / 2147483647) * 2 - 1;
    for (let i = 0; i < n; i++) {
      const t = i / taxa;
      const v = t < 2 ? 0.3 * Math.sin(2 * Math.PI * 220 * t) : t >= 3 && t < 5 ? 0.12 * ruido() : 0.0005 * ruido();
      pcm[2 * i] = v;
      pcm[2 * i + 1] = v;
    }
    return pcm;
  }
  it('acha o som forte fora da fala (com o alcance para os lados) e ignora o silêncio', () => {
    const tr = trechosAmbienteForte(audio(), taxa, [[0, 2]], -14);
    assert.equal(tr.length, 1);
    assert.ok(tr[0]![0] <= 3 - AMBIENTE.alcanceS + 0.3 && tr[0]![1] >= Math.min(6, 5 + AMBIENTE.alcanceS) - 0.3, JSON.stringify(tr));
    assert.deepEqual(trechosAmbienteForte(audio(), taxa, [[0, 6]], -14), []);
    // Um estalo curto (0,3 s) entre frases não baixa a trilha.
    const pcm = audio();
    for (let i = 3 * taxa; i < 6 * taxa; i++) pcm[2 * i] = pcm[2 * i + 1] = i < 3.3 * taxa ? 0.2 : 0;
    assert.deepEqual(trechosAmbienteForte(pcm, taxa, [[0, 2]], -14), []);
  });
  it('baixa a trilha de −24 para −30 dB nos trechos, com rampa, e não mexe fora deles', () => {
    assert.equal(atenuacaoAmbienteDb(-24), -6);
    assert.equal(atenuacaoAmbienteDb(-32), 0);
    const pcm = new Float32Array(6 * taxa * 2).fill(1);
    atenuarNosTrechos(pcm, [[2, 4]], taxa, -6);
    const g = 10 ** (-6 / 20);
    assert.ok(Math.abs(pcm[2 * 3 * taxa]! - g) < 1e-6);
    assert.equal(pcm[0], 1);
    assert.equal(pcm[2 * (6 * taxa - 1)], 1);
    const meioRampa = pcm[2 * Math.round((2 - AMBIENTE.rampaS / 2) * taxa)]!;
    assert.ok(meioRampa < 1 && meioRampa > g);
  });
  it('só o Caderno de Receita liga o campo', () => {
    for (const id of BASE4) assert.ok(!carregarEstilo(id).estilo.som.respeitar_ambiente, id);
  });
});

describe('lista de ingredientes: tique no quadro da palavra (erro ≤ 1 quadro)', () => {
  const palavras = [
    { texto: 'Vai', inicio: 10.0, fim: 10.2 },
    { texto: 'duas', inicio: 10.21, fim: 10.4 },
    { texto: 'xícaras', inicio: 10.41, fim: 10.8 },
    { texto: 'de', inicio: 10.81, fim: 10.9 },
    { texto: 'farinha,', inicio: 10.913, fim: 11.4 },
    { texto: 'três', inicio: 11.6, fim: 11.8 },
    { texto: 'ovos', inicio: 11.817, fim: 12.1 },
    { texto: 'e', inicio: 12.2, fim: 12.25 },
    { texto: 'leite.', inicio: 12.38, fim: 12.8 },
  ];
  it('cada âncora cai no quadro em que a palavra começa, nunca depois', () => {
    const r = marcasDasAncoras(['farinha', 'ovos', 'leite'], palavras, 10, 14);
    assert.deepEqual(r.faltando, []);
    const alvos = [10.913, 11.817, 12.38].map((t) => t - 10);
    r.marcas.forEach((m, i) => {
      assert.ok(m <= alvos[i]! + 1e-9, `marca ${m} depois da palavra ${alvos[i]}`);
      assert.ok(alvos[i]! - m < 1 / FPS, `marca ${m} a mais de 1 quadro de ${alvos[i]}`);
      assert.ok(Math.abs(m * FPS - Math.round(m * FPS)) < 1e-3, 'no quadro');
    });
  });
  it('âncora não ouvida fica para depois da anterior e é avisada; o plano troca âncoras por marcas', () => {
    const r = marcasDasAncoras(['farinha', 'manteiga'], palavras, 10, 14);
    assert.deepEqual(r.faltando, ['manteiga']);
    assert.ok(r.marcas[1]! > r.marcas[0]!);
    const p = parametrosComMarcas('lista-ingredientes', { itens: ['Farinha', 'Ovos'], ancoras: ['farinha', 'ovos'] }, palavras, 10, 14);
    assert.equal(typeof p.parametros.marcas, 'string');
    assert.equal(String(p.parametros.marcas).split('\n').length, 2);
    // Outros blocos e marcas já dadas não mudam.
    const q = { ancoras: ['x'] };
    assert.equal(parametrosComMarcas('lista-progressiva', q, palavras, 10, 14).parametros, q);
    const dadas = { ancoras: ['farinha'], marcas: '0.5' };
    assert.equal(parametrosComMarcas('lista-ingredientes', dadas, palavras, 10, 14).parametros, dadas);
  });
  it('SFX dos parâmetros: tick-sutil em cada marca, pop-seco em cada foto a mais', () => {
    assert.deepEqual(
      sfxExtrasCaderno('lista-ingredientes', { marcas: '0.9\n1.8\n9' }, 4).map((s) => [s.t, s.familia]),
      [[0.9, 'tick-sutil'], [1.8, 'tick-sutil']],
    );
    assert.deepEqual(sfxExtrasCaderno('lista-ingredientes', { marcas: '0.9', modo: 'resumo' }, 4), []);
    assert.deepEqual(sfxExtrasCaderno('foto-fita', { quadros: [1, 2, 3] }, 4).map((s) => [s.t, s.familia]), [[0.6, 'pop-seco'], [1.2, 'pop-seco']]);
    assert.deepEqual(sfxExtrasCaderno('foto-fita', { imagens: ['a.jpg'] }, 4), []);
    assert.deepEqual(sfxExtrasCaderno('card-numero', { marcas: '1' }, 4), []);
  });
});

describe('blocos e ilustrações do Caderno de Receita', () => {
  const cat = lerCatalogoMotion();
  it('os 7 blocos exclusivos estão no fim do catálogo, com afinidade só com o estilo', () => {
    const ids = cat.blocos.map((b) => b.id);
    for (const id of BLOCOS) {
      const b = cat.blocos.find((x) => x.id === id);
      assert.ok(b, id);
      assert.equal(b!.estilo_origem, ID, id);
      assert.ok(existsSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html')), id);
    }
    // Juntos, depois dos blocos de antes (integração: os de outros estilos de nicho podem vir depois).
    const pos = ids.indexOf(BLOCOS[0]!);
    assert.deepEqual(ids.slice(pos, pos + BLOCOS.length), BLOCOS);
    assert.ok(pos > ids.indexOf('assinatura-profissional'));
    for (const id of ['lista-ingredientes', 'medida-caseira', 'foto-fita', 'rotulo-bancada', 'pagina-virando', 'dica-da-vo']) assert.ok(TEXTO_DO_BLOCO_COM_FUNDO[id], id);
  });
  it('os blocos que o ticket deixa fora não aceitam o estilo', () => {
    for (const id of ['glitch-rgb', 'texto-glitch', 'texto-neon', 'scanlines', 'hud-rastreamento', 'clones-pessoa', 'fitas-cruzadas']) {
      const b = cat.blocos.find((x) => x.id === id)!;
      assert.ok(b.estilos && !b.estilos.includes(ID), id);
    }
  });
  it('utensilios e ingredientes-base têm as partes nomeadas e saem com o render aquarela, sem rede', () => {
    const il = lerIlustracoes();
    const porId = Object.fromEntries(il.map((i) => [i.id, i]));
    assert.deepEqual(porId['utensilios']!.partes, ['panela', 'tampa', 'forma', 'batedor']);
    assert.deepEqual(porId['ingredientes-base']!.partes, ['ovo', 'farinha', 'leite', 'manteiga', 'tomate', 'limao']);
    assert.ok(arquivoRender('aquarela')!.endsWith('render-aquarela.js'));
    for (const id of ['utensilios', 'ingredientes-base']) {
      const i = porId[id]!;
      assert.equal(i.estilos, undefined, id); // vale em todos os estilos
      assert.ok(conferirRotulosNaFala(textosDaCena(i.exemplo.padrao, i.exemplo.parametros), i.exemplo.fala).ok, id);
      const c = codigoIlustracao(id, 'aquarela');
      assert.equal(c, codigoIlustracao(id, 'aquarela'));
      assert.match(c, /registrarRender\('aquarela'/);
      assert.doesNotMatch(c, /Math\.random|Date\.now|setTimeout|fetch\(|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
    }
  });
});

describe('QA do Caderno de Receita', () => {
  const ev = (id: string, bloco: string, parametros: Record<string, unknown> = {}) => ({ id, bloco, quadros: [30, 90] as [number, number], parametros });
  const fala = (t: string) => t.split(' ').map((texto, i) => ({ texto, inicio: i * 0.3, fim: i * 0.3 + 0.25 }));
  const regras = caderno.regras_conteudo;
  const ids = (x: { id: string; estado: string }[]) => x.filter((i) => i.estado !== 'ok').map((i) => i.id);
  it('uma dica da vó por vídeo; nunca look frio, pb nem tinta; lista sem marcas é avisada', () => {
    const r = analisarCadernoDeReceita({
      eventos: [ev('e1', 'dica-da-vo'), ev('e2', 'dica-da-vo'), ev('e3', 'lista-ingredientes', { itens: ['a'] }), ev('e4', 'lista-ingredientes', { marcas: '0.5' })],
      looks: [{ look: 'frio', quadros: [0, 60] }, { look: 'quente', quadros: [60, 90] }],
      palavras: fala('bolo de caneca fácil'),
      regras,
      fps: FPS,
    });
    assert.deepEqual(ids(r).sort(), ['caderno-dica-da-vo-repetida', 'caderno-lista-sem-tique-e3', 'caderno-look-frio']);
  });
  it('receita comum (sem dieta, perfil sem nutrição): nada de credencial nem aviso', () => {
    const r = analisarCadernoDeReceita({ eventos: [ev('e1', 'dica-da-vo')], palavras: fala('bolo de caneca com chocolate'), regras, nicho: 'culinária', fps: FPS });
    assert.deepEqual(ids(r), []);
  });
  it('perfil de nutricionista sem CRN: credencial e assinatura; fala de dieta: aviso padrão', () => {
    assert.ok(perfilDeNutricao('nutrição esportiva', undefined));
    assert.ok(perfilDeNutricao(undefined, { conselho: 'CRN-3', registro: '123' }));
    assert.ok(!perfilDeNutricao('culinária', undefined));
    const r = analisarCadernoDeReceita({ eventos: [], palavras: fala('esse bolo cabe na dieta e ajuda a emagrecer'), regras, nicho: 'nutricionista', fps: FPS });
    assert.deepEqual(ids(r).sort(), ['assinatura-ausente', 'aviso-padrao-ausente', 'credencial-ausente']);
    assert.match(r.find((i) => i.id === 'aviso-padrao-ausente')!.mensagem, /Procure um nutricionista/);
    // Com o CRN, a assinatura e o aviso no plano: tudo em ordem.
    const ok = analisarCadernoDeReceita({
      eventos: [ev('a', 'assinatura-profissional', { modo: 'credencial' }), ev('b', 'assinatura-profissional', { modo: 'aviso' })],
      palavras: fala('esse bolo cabe na dieta'),
      regras,
      nicho: 'nutricionista',
      credencial: { conselho: 'CRN-3', registro: '12345' },
      fps: FPS,
    });
    assert.deepEqual(ids(ok), []);
  });
  it('a fala de dieta é achada por palavra (low carb, calorias), não por pedaço de outra', () => {
    assert.equal(falaDeDieta(fala('receita low carb de pão'))?.termo, 'low carb');
    assert.equal(falaDeDieta(fala('poucas calorias'))?.termo, 'caloria');
    assert.equal(falaDeDieta(fala('o bolo fica fofinho e alto')), null);
  });
});

// ------------------------------------------------------------ no Chrome do motor

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  return false;
}
const PULAR = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.__erros = [];
window.addEventListener('error', function (e) { window.__erros.push(String(e.message)); });
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorAvisos = [];
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) { if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else main.appendChild(n.cloneNode(true)); });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; main.appendChild(s); });
  return !!window.__timelines[inst];
};
</script></body></html>`;

describe('lista-ingredientes no Chrome do motor: o tique aparece no quadro da marca', { skip: PULAR }, () => {
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  let tmp: string;
  before(async () => {
    tmp = mkdtempSync(join(tmpdir(), 'seueditor-caderno-'));
    gravarAssets({ id: ID, nome: ID, perfil: null, estilo: ID }, join(tmp, 'assets'));
    writeFileSync(join(tmp, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920 });
    await p.goto(pathToFileURL(join(tmp, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(tmp, { recursive: true, force: true });
  });

  it('antes da marca o tique está apagado; no quadro da marca ele já está visível', async () => {
    const html = readFileSync(join(PASTA_MOTION, 'blocos', 'lista-ingredientes', 'bloco.html'), 'utf8');
    const palavras = [
      { texto: 'farinha', inicio: 10.913, fim: 11.3 },
      { texto: 'ovos', inicio: 11.817, fim: 12.1 },
      { texto: 'leite', inicio: 12.38, fim: 12.8 },
    ];
    const { marcas } = marcasDasAncoras(['farinha', 'ovos', 'leite'], palavras, 10, 14);
    const v = { duracao_s: 4, inicio_s: 0, zona: 'terco-superior', titulo: 'Ingredientes', itens: 'Farinha\nOvos\nLeite', quantidades: '2 xícaras\n3\n1 xícara', marcas: marcas.join('\n'), modo: 'ticar' };
    assert.ok(await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`), await p.evaluate<string>('JSON.stringify(window.__erros)'));
    const tiques = (await p.evaluate<string>(`document.getElementById('inst').getAttribute('data-tiques')`)).split(',').map(Number);
    assert.equal(tiques.length, 3);
    for (const [i, m] of marcas.entries()) {
      assert.ok(Math.abs(tiques[i]! - m) < 1 / FPS / 2, `tique ${tiques[i]} ≠ marca ${m}`);
      const opac = async (t: number) =>
        p.evaluate<number>(`(function () { window.__timelines.inst.seek(${t + 0.0005}, false); var ck = document.querySelectorAll('#inst .item')[${i}].querySelector('svg path:last-child'); return parseFloat(getComputedStyle(ck).opacity); })()`);
      assert.equal(await opac(m - 1 / FPS), 0, `item ${i}: aceso antes da marca`);
      assert.equal(await opac(m), 1, `item ${i}: apagado no quadro da marca`);
    }
  });
});
