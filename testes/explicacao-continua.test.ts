// Explicação contínua (V19): o evento com `etapas[]` (até 8, cada uma com fala, início e estado),
// a validação de cada fala contra o áudio, a regra de ritmo `explicacao-continua` (fora do
// `motion-pesado` quando cumpre; `densidade-parado` dentro da cena) e, no Chrome do motor, o
// contador que parte do valor da etapa anterior sem passar por zero e o estado que entra no quadro
// da âncora (≤ 1 quadro). As partes no Chrome são puladas sem o motor.

import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { conferirHtmlCena, criarCena, lerPadroes, PASTA_PADROES_CENA, validarCena } from '../pacote/scripts/cenas.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import { eventosDensidade } from '../pacote/scripts/densidade.ts';
import { validarDecupagem, type EventoResolvido } from '../pacote/scripts/decupagem.ts';
import { analisarCenasContinuas, ehCenaContinua, LIMITES_CONTINUA, medirCenaContinua, type EtapaPlano } from '../pacote/scripts/explicacao-continua.ts';
import { codigoIlustracoes, htmlComIlustracoes, ilustracoesDaCena } from '../pacote/scripts/ilustracoes.ts';
import { estadoDoLayout } from '../pacote/scripts/layout.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { analisarRitmo } from '../pacote/scripts/qa.ts';
import { gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
function falta(): string | false {
  if (!binarioDisponivel('chrome')) return 'sem Chrome no motor';
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();
const PULAR = FALTA ? `${FALTA}. Instale o motor de desenvolvimento ou defina SEUEDITOR_MOTOR.` : false;

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-continua-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const FPS = 30;
const htmlPadrao = () => readFileSync(join(PASTA_PADROES_CENA, lerPadroes().find((p) => p.id === 'explicacao-continua')!.arquivo), 'utf8');

// ------------------------------------------------------------ projeto sintético (8 frases, 1,8 s cada)

const FRASES = [
  'esse é o residencial Aurora',
  '18 andares em Pinheiros',
  'olha onde ele fica',
  'a 4 minutos do metrô',
  'por dentro 72 metros quadrados',
  'da suíte e varandas',
  'e o preço',
  'a partir de 1 milhão e 100',
];
const T0 = 0.5;
const PASSO = 1.8;
const PALAVRAS = FRASES.flatMap((f, k) => f.split(' ').map((texto, i) => ({ texto, inicio: Number((T0 + k * PASSO + i * 0.22).toFixed(3)), fim: Number((T0 + k * PASSO + i * 0.22 + 0.2).toFixed(3)) })));
const inicioFrase = (k: number) => Number((T0 + k * PASSO).toFixed(3));
const ESTADOS: Record<string, unknown>[] = [
  { titulo: 'Residencial Aurora', ilustracao: 'predio', selo: 'imóvel ilustrativo' },
  { contador: { de: 11, ate: 18, rotulo: 'andares', detalhe: 'em Pinheiros' } },
  { ilustracao: 'mapa', destacar: ['pino'] },
  { rotulos: [{ parte: 'rota', texto: '4 minutos' }, { parte: 'destino', texto: 'Metrô' }] },
  { ilustracao: 'planta', contador: { de: 54, ate: 72, sufixo: ' m²' } },
  { rotulos: [{ parte: 'comodo[suite1]', texto: 'Suíte' }, { parte: 'comodo[varanda]', texto: 'Varandas' }] },
  { contador: { de: 710000, ate: 710000, compacto: true, prefixo: 'R$', etiqueta: true } },
  { contador: { ate: 1100000, compacto: true, prefixo: 'R$', detalhe: 'a partir de', etiqueta: true } },
];
const etapas8 = (): EtapaPlano[] => FRASES.map((fala, k) => ({ fala, inicio: inicioFrase(k), estado: ESTADOS[k]! }));
const FIM = Number((T0 + FRASES.length * PASSO).toFixed(3));

const NOME = '2026-12-08-continua';
const pasta = join(tmp, 'se', 'projetos', NOME);
const evento = (etapas: EtapaPlano[], extra: Record<string, unknown> = {}) => ({
  id: 'c1-imovel', tipo_momento: 'explicacao', inicio: T0, fim: FIM, bloco: null, nivel: 3, padrao: 'explicacao-continua', camada: 'sobreposto', zona: 'area-livre',
  fala: FRASES.join('. '), nota: 'O mesmo imóvel, frase a frase.', cena: 'cenas/c1-imovel.html', parametros: {}, etapas, ...extra,
});
const decupagem = (ev: Record<string, unknown>) => ({ versao: 1, projeto: NOME, estilo: 'editorial', resumo: 'teste V19', legenda: { ativa: true }, eventos: [ev], extras: [] });
const gravarDec = (d: unknown) => writeFileSync(join(pasta, 'decupagem.json'), JSON.stringify(d, null, 2));
const validar = (ev: Record<string, unknown>) => validarDecupagem(decupagem(ev), { catalogo: lerCatalogoMotion(), duracaoS: 16, pastaProjeto: pasta, palavras: PALAVRAS });

before(() => {
  mkdirSync(join(pasta, 'cenas'), { recursive: true });
  writeFileSync(join(pasta, 'cenas', 'c1-imovel.html'), htmlComIlustracoes(htmlPadrao(), ['predio', 'mapa', 'planta']));
  writeFileSync(join(pasta, 'projeto.json'), JSON.stringify({ versao: 1, nome: 'continua', slug: 'continua', pasta: NOME, criadoEm: '', atualizadoEm: '', clipes: [] }));
  writeFileSync(join(pasta, 'timeline.json'), JSON.stringify({
    versao: 1, projeto: NOME, fps: 30, crossfade_ms: 10, duracaoOriginalS: 16, duracaoS: 16,
    trechos: [{ indice: 0, clipe: 'clipe-01', inicio: 0, fim: 16, editadoInicio: 0, editadoFim: 16, quadros: [0, 480], crossfade_ms: 10 }],
    juncoes: [], clipes: [],
    transcricao: { palavras: PALAVRAS },
  }));
});

describe('plano: etapas da explicação contínua (V19)', () => {
  it('8 etapas com fala ouvida são aceitas; o evento ganha o parâmetro etapas e abre o layout com card', () => {
    const v = validar(evento(etapas8()));
    assert.deepEqual(v.problemas, []);
    const e = v.plano!.eventos[0]!;
    assert.ok(ehCenaContinua(e));
    const etapas = JSON.parse(String(e.parametros.etapas)) as { t: number; estado: unknown }[];
    assert.equal(etapas.length, 8);
    assert.equal(e.zonaFinal, 'area-livre');
    const t = v.plano!.layout!.trechos.find((x) => (x as { daCena?: string }).daCena === 'c1-imovel');
    assert.ok(t, 'trecho de layout aberto pela cena');
    assert.equal(t!.layout, 'metade-inferior');
    assert.equal(t!.cartao, true);
    assert.deepEqual(t!.quadros, e.quadros, 'abre na 1ª etapa e fecha no fim da última');
  });
  it('9 etapas: recusado', () => {
    const et = etapas8();
    const ult = et.pop()!;
    et.push({ fala: 'a partir de', inicio: ult.inicio, estado: { contador: { ate: 1, rotulo: 'a partir de' } } });
    et.push({ fala: '1 milhão e 100', inicio: Number((ult.inicio + 3 * 0.22).toFixed(3)), estado: { contador: { ate: 1100000, compacto: true, prefixo: 'R$', etiqueta: true } } });
    assert.equal(et.length, 9);
    const v = validar(evento(et));
    assert.equal(v.plano, null);
    assert.ok(v.problemas.some((p) => p.caminho.includes('etapas')), JSON.stringify(v.problemas));
  });
  it('etapa sem fala: recusada (cena-continua-sem-fala)', () => {
    const et = etapas8();
    delete et[3]!.fala;
    const v = validar(evento(et));
    assert.equal(v.plano, null);
    const p = v.problemas.find((x) => x.caminho === 'eventos[0].etapas[3].fala');
    assert.ok(p, JSON.stringify(v.problemas));
    assert.match(p!.mensagem, /cena-continua-sem-fala/);
  });
  it('fala da etapa que não é a que se ouve no trecho dela: recusada', () => {
    const et = etapas8();
    et[2]!.fala = 'e o preço';
    const v = validar(evento(et));
    assert.equal(v.plano, null);
    const p = v.problemas.find((x) => x.caminho === 'eventos[0].etapas[2].fala');
    assert.ok(p, JSON.stringify(v.problemas));
    assert.match(p!.mensagem, /não é a que se ouve/);
  });
  it('o cena validar recusa a cena com etapa sem fala ou com fala que não se ouve (antes de medir)', async () => {
    for (const mexer of [(et: EtapaPlano[]) => delete et[3]!.fala, (et: EtapaPlano[]) => (et[2]!.fala = 'e o preço')]) {
      const et = etapas8();
      mexer(et);
      gravarDec(decupagem(evento(et)));
      await assert.rejects(validarCena(pasta, 'c1-imovel'), (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'cena-invalida' && /etapa|não é a que se ouve/.test(e.message));
    }
    gravarDec(decupagem(evento(etapas8())));
  });
  it('estado vazio, ilustração desconhecida e etapas fora de ordem: recusados', () => {
    const et = etapas8();
    et[1]!.estado = {};
    et[2]!.estado = { ilustracao: 'nave' };
    et[5]!.inicio = et[4]!.inicio - 0.5;
    const caminhos = validar(evento(et)).problemas.map((p) => p.caminho);
    assert.ok(caminhos.includes('eventos[0].etapas[1].estado'), caminhos.join(', '));
    assert.ok(caminhos.includes('eventos[0].etapas[2].estado.ilustracao'), caminhos.join(', '));
    assert.ok(caminhos.includes('eventos[0].etapas[5].inicio'), caminhos.join(', '));
  });
  it('cena criar cola as ilustrações de todas as etapas e grava uma marca por etapa (na âncora)', () => {
    gravarDec(decupagem(evento(etapas8(), { cena: undefined })));
    const r = criarCena(pasta, 'c1-imovel', { forcar: true });
    assert.equal(r.dados.escrito, true);
    const html = readFileSync(r.dados.arquivo, 'utf8');
    assert.deepEqual(ilustracoesDaCena(html), ['predio', 'mapa', 'planta']);
    assert.deepEqual(conferirHtmlCena(html).filter((x) => x.estado !== 'ok').map((x) => x.mensagem), []);
    assert.equal(r.dados.marcas!.length, 8);
    // A 1ª palavra significativa de cada frase, 0,05 s antes, no quadro.
    assert.equal(r.dados.marcas![1], Number((Math.round((inicioFrase(1) - T0 - 0.05) * FPS) / FPS).toFixed(3)));
    const marcas = (JSON.parse(readFileSync(join(pasta, 'decupagem.json'), 'utf8')) as { eventos: { parametros: { marcas: number[] } }[] }).eventos[0]!.parametros.marcas;
    assert.equal(marcas.length, 8);
  });
  it('o código colado é determinístico e sem rede', () => {
    const c = codigoIlustracoes(['predio', 'mapa', 'planta', 'rosto-anatomia']);
    assert.equal(c, codigoIlustracoes(['predio', 'mapa', 'planta', 'rosto-anatomia']));
    assert.doesNotMatch(c, /Math\.random|Date\.now|new Date|performance\.now|setTimeout|setInterval|requestAnimationFrame|fetch\(|XMLHttpRequest|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
  });
});

describe('layout com card (V19)', () => {
  it('metade-inferior com cartao: a pessoa num card com margem e cantos; a área livre desce até a legenda na borda do card', () => {
    const tk = new Map<string, string>([['--legenda-max-linhas', '1'], ['--legenda-tamanho', '84'], ['--raio-grande', '40']]);
    const sem = estadoDoLayout({ inicio: 0, fim: 1, layout: 'metade-inferior' }, tk, null);
    const com = estadoDoLayout({ inicio: 0, fim: 1, layout: 'metade-inferior', cartao: true }, tk, null);
    assert.deepEqual(com.copias[0]!.tela, { x: 40, y: 1000, w: 1000, h: 880 });
    assert.equal(com.copias[0]!.raio, 40);
    assert.equal(com.sombra, true);
    assert.equal(com.linhaBase, 1000 / 1920);
    assert.ok(com.areaLivre!.h > sem.areaLivre!.h);
    // Centralizada na faixa simétrica (V11): margem igual dos dois lados.
    assert.equal(com.areaLivre!.x + com.areaLivre!.w / 2, 540);
  });
});

// ------------------------------------------------------------ ritmo e QA

function resolvido(etapas: EtapaPlano[], inicio = T0, fim = FIM): EventoResolvido {
  const v = validar(evento(etapas, { inicio, fim }));
  assert.deepEqual(v.problemas, []);
  return v.plano!.eventos[0]!;
}

describe('regra de ritmo explicacao-continua (V19)', () => {
  it('a cena contínua que cumpre a regra (≤ 20 s, toda etapa com fala, mudança a cada ≤ 3 s) não dá motion-pesado', () => {
    const e = resolvido(etapas8());
    const m = medirCenaContinua(e);
    assert.equal(m.cumpre, true, JSON.stringify(m));
    assert.ok(m.duracaoS > 8, 'mais longa que o motion pesado seguido do estilo');
    const ritmo = (pesado: boolean) => analisarRitmo({ duracaoS: 16, juncoes: [], eventos: [{ id: e.id, inicio: e.quadros[0] / FPS, fim: e.quadros[1] / FPS, pesado, tipo: 'cena' }], maxMotionSeguidoS: 6, intervaloCorteMaxS: null });
    assert.deepEqual(ritmo(!m.cumpre).filter((x) => x.regra === 'motion-pesado' && x.estado !== 'ok'), []);
    // A mesma cena contada como motion pesado reprovaria (é o que a regra tira da conta).
    assert.ok(ritmo(true).some((x) => x.regra === 'motion-pesado' && x.estado !== 'ok'));
    const itens = analisarCenasContinuas([e], []);
    assert.deepEqual(itens.filter((x) => x.estado !== 'ok'), []);
    assert.ok(itens.some((x) => x.regra === 'explicacao-continua' && x.estado === 'ok'));
  });
  it('etapa com mais de 3 s sem mudança: aviso densidade-parado dentro da cena (e sai da exceção)', () => {
    // 4 etapas, a 3ª ocupando o trecho de 3 frases (5,4 s sem nada novo).
    const et = etapas8();
    const quatro = [et[0]!, et[1]!, { ...et[2]!, fala: [FRASES[2], FRASES[3], FRASES[4]].join(' '), estado: { ilustracao: 'mapa' } }, et[5]!];
    const e = resolvido(quatro, T0, inicioFrase(6));
    const itens = analisarCenasContinuas([e], []);
    const parado = itens.find((x) => x.regra === 'densidade-parado');
    assert.equal(parado?.estado, 'aviso', JSON.stringify(itens));
    assert.ok((parado!.medidas as { duracaoS: number }).duracaoS > LIMITES_CONTINUA.paradoMaxS);
    assert.equal(medirCenaContinua(e).cumpre, false);
  });
  it('mais de 20 s: falha; 3 cenas em menos de 60 s: falha; sem respiro de 1 s depois: aviso (tela cheia depois não conta)', () => {
    const e = resolvido(etapas8());
    const longa = { ...e, quadros: [e.quadros[0], e.quadros[0] + 21 * FPS] as [number, number] };
    assert.ok(analisarCenasContinuas([longa], []).some((x) => x.regra === 'explicacao-continua' && x.estado === 'falha'));
    const em = (s: number) => ({ ...e, id: `c${s}`, quadros: [e.quadros[0] + s * FPS, e.quadros[1] + s * FPS] as [number, number] });
    assert.ok(analisarCenasContinuas([em(0), em(18), em(36)], []).some((x) => x.regra === 'explicacao-continua' && x.estado === 'falha'));
    const fim = e.quadros[1] / FPS;
    const viz = (telaCheia: boolean) => [{ id: 'b1', inicio: fim + 0.4, fim: fim + 2, telaCheia, leve: false }];
    assert.ok(analisarCenasContinuas([e], viz(false)).some((x) => x.regra === 'explicacao-continua' && x.estado === 'aviso'));
    assert.deepEqual(analisarCenasContinuas([e], viz(true)).filter((x) => x.estado !== 'ok'), []);
  });
  it('etapa sem fala no QA: falha cena-continua-sem-fala', () => {
    const e = resolvido(etapas8());
    const sem = { ...e, etapas: e.etapas!.map((x, k) => (k === 4 ? { ...x, fala: '' } : x)) };
    const it = analisarCenasContinuas([sem], []).find((x) => x.regra === 'cena-continua-sem-fala');
    assert.equal(it?.estado, 'falha');
  });
  it('densidade: cada etapa é um evento visual (o layout aberto pela cena não conta)', () => {
    const v = validar(evento(etapas8()));
    const ev = eventosDensidade(v.plano!, lerCatalogoMotion());
    assert.equal(ev.filter((x) => x.id.startsWith('c1-imovel#')).length, 8);
    assert.equal(ev.filter((x) => x.origem === 'layout').length, 0);
    assert.equal(new Set(ev.map((x) => x.chave)).size, ev.length, 'etapas não contam como repetição');
  });
});

// ------------------------------------------------------------ Chrome: contador encadeado e quadro da âncora

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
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

/** "R$ 710 mil" → 710000; "R$ 1,1 mi" → 1100000; "72 m²" → 72; "1.234" → 1234. */
function valor(texto: string): number {
  const t = texto.replace('R$', '').replace('m²', '').trim();
  const n = (s: string) => Number(s.replace(/\./g, '').replace(',', '.'));
  if (/mi$/.test(t)) return Math.round(n(t.replace(/mi$/, '').trim()) * 1e6);
  if (/mil$/.test(t)) return Math.round(n(t.replace(/mil$/, '').trim()) * 1e3);
  return n(t);
}

describe('no Chrome: contador encadeado e estado na âncora (V19)', { skip: PULAR }, () => {
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  // Marcas fora da grade de quadros, como as da fala.
  const T = [0.313, 2.013, 3.719, 5.52, 7.307, 9.013];
  const ETAPAS = [
    { t: T[0], estado: { ilustracao: 'predio', titulo: 'Residencial Aurora', contador: { ate: 11, rotulo: 'andares' } } },
    { t: T[1], estado: { contador: { ate: 18, rotulo: 'andares' } } },
    { t: T[2], estado: { ilustracao: 'planta', contador: { ate: 54, sufixo: ' m²' } } },
    { t: T[3], estado: { contador: { ate: 72, sufixo: ' m²' }, destacar: ['moveis'] } },
    { t: T[4], estado: { contador: { ate: 710000, compacto: true, prefixo: 'R$', etiqueta: true } } },
    { t: T[5], estado: { contador: { ate: 1100000, compacto: true, prefixo: 'R$', detalhe: 'a partir de', etiqueta: true } } },
  ];
  const DUR = 11;
  before(async () => {
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920 });
    const dir = join(tmp, 'chrome');
    mkdirSync(dir, { recursive: true });
    gravarAssets(MARCAS.find((m) => m.id === 'editorial') ?? MARCAS[0]!, join(dir, 'assets'));
    writeFileSync(join(dir, 'pagina.html'), PAGINA);
    await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
    const html = htmlComIlustracoes(htmlPadrao(), ['predio', 'planta']);
    const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify({ duracao_s: DUR, inicio_s: 0, zona: 'area-livre', etapas: JSON.stringify(ETAPAS) })})`);
    assert.ok(ok, 'sem timeline');
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
  });
  after(async () => {
    await nav?.close();
  });
  const noQuadro = async (q: number) =>
    p.evaluate<{ etapa: string | null; pilula: string; etiqueta: string; etqVisivel: boolean; erros: string[] }>(`(function () {
      window.__timelines.inst.seek(${q / FPS}, false);
      var g = function (id) { return document.getElementById(id); };
      return { etapa: g('inst-painel').getAttribute('data-etapa'), pilula: g('inst-num').textContent, etiqueta: g('inst-etq-num').textContent, etqVisivel: parseFloat(getComputedStyle(g('inst-etiqueta')).opacity) > 0.5,
        erros: (window.SeuEditor.qa.avisos() || []).map(function (a) { return a.codigo; }) };
    })()`);

  it('cada etapa entra no quadro da âncora (≤ 1 quadro): data-etapa muda exatamente ali', async () => {
    for (let k = 0; k < T.length; k++) {
      const q = Math.round(T[k]! * FPS);
      const antes = await noQuadro(q - 1);
      const no = await noQuadro(q);
      assert.equal(no.etapa, String(k + 1), `etapa ${k + 1} no quadro ${q}`);
      assert.notEqual(antes.etapa, String(k + 1), `etapa ${k + 1} antes do quadro ${q}`);
    }
  });

  it('contador de etapas seguidas parte do valor anterior e nunca passa por zero (11→18, 54→72, 710 mil→1,1 mi)', async () => {
    const casos = [
      { k: 1, de: 11, ate: 18, campo: 'pilula' as const },
      { k: 3, de: 54, ate: 72, campo: 'pilula' as const },
      { k: 5, de: 710000, ate: 1100000, campo: 'etiqueta' as const },
    ];
    for (const c of casos) {
      const q0 = Math.round(T[c.k]! * FPS);
      const q1 = c.k + 1 < T.length ? Math.round(T[c.k + 1]! * FPS) : Math.round(DUR * FPS) - 12;
      const vistos: number[] = [];
      for (let q = q0 - 1; q < q1; q++) {
        const r = await noQuadro(q);
        vistos.push(valor(r[c.campo]));
      }
      assert.equal(vistos[0], c.de, `antes da âncora: o valor da etapa anterior (${vistos.slice(0, 4).join(', ')})`);
      assert.equal(vistos.at(-1), c.ate, `fim da etapa: ${vistos.slice(-4).join(', ')}`);
      assert.ok(vistos.every((x) => Number.isFinite(x) && x > 0), `nunca zero: ${vistos.join(', ')}`);
      assert.ok(vistos.every((x) => x >= c.de - 1e-6 && x <= c.ate + 1e-6), `dentro de ${c.de}→${c.ate}: ${vistos.join(', ')}`);
      for (let i = 1; i < vistos.length; i++) assert.ok(vistos[i]! >= vistos[i - 1]! - 1e-6, `sem voltar: ${vistos.join(', ')}`);
    }
    const fim = await noQuadro(Math.round(T[5]! * FPS) + 45);
    assert.equal(fim.etiqueta.replace(/\s+/g, ' '), 'R$ 1,1 mi');
    assert.equal(fim.etqVisivel, true);
    assert.deepEqual(fim.erros, []);
  });

  it('o primeiro contador de uma ilustração (sem etapa anterior na mesma unidade) também não começa em zero', async () => {
    const r = await noQuadro(Math.round(T[2]! * FPS));
    assert.ok(valor(r.pilula) > 0, r.pilula);
  });
});

// ------------------------------------------------------------ Chrome: render do estilo nos desenhos da cena contínua

describe('no Chrome: o render do estilo acaba cada desenho da cena contínua (V19 × V21)', { skip: PULAR }, () => {
  const RENDERS = ['pb-sombra', 'traco-clinico', 'traco-tecnico', 'led', 'aquarela', 'giz', 'contorno-neon'] as const;
  const ETAPAS = [
    { t: 0.3, estado: { ilustracao: 'predio', titulo: 'Residencial Aurora', contador: { ate: 18, rotulo: 'andares' } } },
    { t: 2.0, estado: { ilustracao: 'planta', destacar: ['moveis'] } },
  ];
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  const dir = join(tmp, 'chrome-render');
  before(async () => {
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920 });
    mkdirSync(dir, { recursive: true });
    gravarAssets(MARCAS.find((m) => m.id === 'editorial') ?? MARCAS[0]!, join(dir, 'assets'));
    writeFileSync(join(dir, 'pagina.html'), PAGINA);
  });
  after(async () => {
    await nav?.close();
  });
  const montar = async (render: string | null) => {
    await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
    const html = htmlComIlustracoes(htmlPadrao(), ['predio', 'planta'], render);
    const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify({ duracao_s: 5, inicio_s: 0, zona: 'area-livre', etapas: JSON.stringify(ETAPAS) })})`);
    assert.ok(ok, `sem timeline (${render})`);
    return p.evaluate<{ desenhos: string[]; repetidos: string[]; avisos: string[] }>(`(function () {
      window.__timelines.inst.seek(3, false);
      var ids = {}, rep = [];
      Array.prototype.forEach.call(document.querySelectorAll('[id]'), function (el) { if (ids[el.id]) rep.push(el.id); ids[el.id] = 1; });
      return {
        desenhos: Array.prototype.map.call(document.querySelectorAll('#inst .ilustracao svg.desenho'), function (s) { return s.outerHTML; }),
        repetidos: rep,
        avisos: (window.SeuEditor.qa.avisos() || []).map(function (a) { return a.codigo; }),
      };
    })()`);
  };
  it('cada render muda os 2 desenhos, sem id repetido na página e sem aviso', async () => {
    const chapado = await montar(null);
    assert.equal(chapado.desenhos.length, 2);
    for (const render of RENDERS) {
      const r = await montar(render);
      assert.equal(r.desenhos.length, 2, render);
      assert.deepEqual(r.repetidos, [], `${render}: ids repetidos`);
      assert.deepEqual(r.avisos, [], `${render}: avisos`);
      r.desenhos.forEach((d, i) => assert.notEqual(d, chapado.desenhos[i], `${render}: o desenho ${i + 1} ficou igual ao chapado`));
    }
  });
});
