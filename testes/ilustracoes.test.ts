// Ilustrações temáticas (V18): a biblioteca em pacote/motion/ilustracoes/, os padrões
// ilustracao-rotulada e ilustracao-contador, `cena criar --ilustracao` e a regra de que todo
// rótulo sai da fala. As partes no Chrome (7 ilustrações × 4 estilos, determinismo, a parte na
// marca da fala e o custo) são puladas sem o motor.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { avaliarCusto, conferirHtmlCena, criarCena, lerPadroes, PASTA_PADROES_CENA, validarCena } from '../pacote/scripts/cenas.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import { codigoIlustracao, conferirRotulosNaFala, htmlComIlustracao, ilustracaoDaCena, lerIlustracoes, MARCADOR_ILUSTRACAO, PASTA_ILUSTRACOES, textosDaCena } from '../pacote/scripts/ilustracoes.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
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

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-ilustracoes-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

// V26: as ilustrações dos estilos de nicho (afinidade só com o estilo delas) têm testes próprios.
const BASE4 = ['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono'];
const ilustracoes = lerIlustracoes().filter((i) => i.estilos.some((e) => BASE4.includes(e)));
const padroes = lerPadroes();
const htmlPadrao = (id: string) => readFileSync(join(PASTA_PADROES_CENA, padroes.find((p) => p.id === id)!.arquivo), 'utf8');
const lista = (x: unknown) => (Array.isArray(x) ? x.join('\n') : x);

describe('biblioteca de ilustrações (V18)', () => {
  it('tem as 7 ilustrações do V18 (e as dos estilos de nicho), cada uma com arquivo, partes, exemplo e afinidade', () => {
    const V18 = ['corpo', 'grafico-objeto', 'mapa', 'planta', 'predio', 'produto', 'rosto-anatomia'];
    for (const id of V18) assert.ok(ilustracoes.some((i) => i.id === id), `falta ${id}`);
    assert.equal(new Set(ilustracoes.map((i) => i.id)).size, ilustracoes.length, 'ids repetidos');
    for (const i of ilustracoes) {
      assert.ok(existsSync(join(PASTA_ILUSTRACOES, i.arquivo)), i.arquivo);
      assert.ok(i.partes.length > 0, i.id);
      // As 7 do V18 valem para os 4 estilos de base; os de nicho (V21+) acrescentam o id deles nas que usam.
      // As novas (V23+) têm a afinidade que o estilo delas escolheu (pelo menos um estilo).
      if (V18.includes(i.id)) for (const e of ['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono']) assert.ok(i.estilos.includes(e), `${i.id}: ${e}`);
      else assert.ok(i.estilos.length > 0, i.id);
      assert.ok(['ilustracao-rotulada', 'ilustracao-contador'].includes(i.exemplo.padrao), i.id);
      // O exemplo do catálogo respeita a própria regra: os rótulos saem da fala.
      assert.ok(conferirRotulosNaFala(textosDaCena(i.exemplo.padrao, i.exemplo.parametros), i.exemplo.fala).ok, i.id);
    }
    const porId = Object.fromEntries(ilustracoes.map((i) => [i.id, i]));
    // Selo "ilustrativo" ligado por padrão no mapa, na planta e na anatomia.
    for (const id of ['mapa', 'planta', 'rosto-anatomia']) assert.equal(porId[id]!.ilustrativo, true, id);
  });

  for (const i of ilustracoes) {
    it(`${i.id}: o código colado é determinístico e sem rede (sem relógio, acaso, timers nem URL)`, () => {
      const c = codigoIlustracao(i.id);
      assert.equal(c, codigoIlustracao(i.id));
      assert.doesNotMatch(c, /Math\.random|Date\.now|new Date|performance\.now|setTimeout|setInterval|requestAnimationFrame|fetch\(|XMLHttpRequest|https?:\/\/(?!www\.w3\.org\/2000\/svg)/);
      for (const padrao of ['ilustracao-rotulada', 'ilustracao-contador']) {
        if (padrao === 'ilustracao-contador' && !i.contador) continue;
        const html = htmlComIlustracao(htmlPadrao(padrao), i.id);
        assert.equal(ilustracaoDaCena(html), i.id);
        const itens = conferirHtmlCena(html);
        assert.deepEqual(itens.filter((x) => x.estado !== 'ok').map((x) => `${x.regra}: ${x.mensagem}`), [], `${i.id} em ${padrao}`);
      }
    });
  }

  it('trocar a ilustração troca só o bloco colado (o marcador some, o resto da cena fica)', () => {
    const base = htmlPadrao('ilustracao-rotulada');
    assert.ok(base.includes(MARCADOR_ILUSTRACAO));
    const a = htmlComIlustracao(base + '\n<!-- mexido -->', 'mapa');
    const b = htmlComIlustracao(a, 'planta');
    assert.equal(ilustracaoDaCena(b), 'planta');
    assert.match(b, /mexido/);
    assert.equal((b.match(/var SEUEDITOR_ILUSTRACAO/g) ?? []).length, 1);
  });
});

describe('rótulo tem de estar na fala', () => {
  const FALA = 'Por dentro, 72 metros quadrados da suíte e varandas gourmet.';
  it('aceita radical, número e unidade por símbolo', () => {
    assert.ok(conferirRotulosNaFala(['72 m²', 'Suíte', 'Varanda gourmet'], FALA).ok);
    assert.ok(conferirRotulosNaFala(['R$ 1,1 mi', 'a partir de'], 'E o preço? A partir de 1 milhão e 100.').ok);
    assert.ok(conferirRotulosNaFala(['O famoso 11'], 'O corrugador faz o famoso 11.').ok);
    assert.ok(conferirRotulosNaFala(['-', ''], FALA).ok, 'sem rótulo não conta');
  });
  it('recusa palavra ou número que não se ouve', () => {
    const r = conferirRotulosNaFala(['Piscina', '90 m²', 'Suíte master'], FALA);
    assert.equal(r.ok, false);
    assert.deepEqual(r.fora.map((f) => f.texto), ['Piscina', '90 m²', 'Suíte master']);
  });
  it('textosDaCena: rótulos, detalhes e título na rotulada; rótulo e detalhe no contador', () => {
    assert.deepEqual(textosDaCena('ilustracao-rotulada', { rotulos: ['A', '-'], detalhes: 'B', titulo: 'C' }), ['A', '-', 'B', 'C']);
    assert.deepEqual(textosDaCena('ilustracao-contador', { rotulo: 'andares', detalhe: 'em Pinheiros', de: 1 }), ['andares', 'em Pinheiros']);
  });
});

// ------------------------------------------------------------ projeto sintético

const pastaSe = join(tmp, 'se');
const NOME = '2026-12-07-ilustracoes';
const pasta = join(pastaSe, 'projetos', NOME);
const FALA = ['Por', 'dentro,', '72', 'metros', 'quadrados', 'da', 'suíte', 'e', 'varandas', 'gourmet.'];
const PALAVRAS = FALA.map((texto, i) => ({ texto, inicio: 0.4 + i * 0.35, fim: 0.4 + i * 0.35 + 0.3 }));
const CENA = {
  id: 'c1-planta', tipo_momento: 'explicacao', inicio: 0.2, fim: 4.4, bloco: null, nivel: 3, camada: 'tela_cheia', zona: 'tela-cheia', padrao: 'ilustracao-rotulada',
  parametros: { partes: ['planta', 'comodo[suite1]', 'comodo[varanda]'], rotulos: ['72 m²', 'Suíte', 'Varanda gourmet'], ancoras: ['72', 'suíte', 'varandas'] },
  fala: 'Por dentro, 72 metros quadrados da suíte e varandas gourmet.',
  nota: 'A planta acende cada cômodo quando ele é dito.',
};
const decupagem = (evento: Record<string, unknown>) => ({ versao: 1, projeto: NOME, estilo: 'editorial', resumo: 'teste V18', legenda: { ativa: true }, eventos: [evento], extras: [] });
const gravarDec = (d: unknown) => writeFileSync(join(pasta, 'decupagem.json'), JSON.stringify(d, null, 2));
const lerDec = () => JSON.parse(readFileSync(join(pasta, 'decupagem.json'), 'utf8')) as { eventos: Record<string, unknown>[] };

before(() => {
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'projeto.json'), JSON.stringify({ versao: 1, nome: 'ilustracoes', slug: 'ilustracoes', pasta: NOME, criadoEm: '', atualizadoEm: '', clipes: [] }));
  writeFileSync(join(pasta, 'timeline.json'), JSON.stringify({
    versao: 1, projeto: NOME, fps: 30, crossfade_ms: 10, duracaoOriginalS: 5, duracaoS: 5,
    trechos: [{ indice: 0, clipe: 'clipe-01', inicio: 0, fim: 5, editadoInicio: 0, editadoFim: 5, quadros: [0, 150], crossfade_ms: 10 }],
    juncoes: [], clipes: [],
    transcricao: { palavras: PALAVRAS },
  }));
});

describe('seueditor cena criar --ilustracao', () => {
  before(() => gravarDec(decupagem(CENA)));
  it('cola a ilustração na cena, grava parametros.ilustracao e as marcas (uma por parte)', () => {
    const r = criarCena(pasta, 'c1-planta', { ilustracao: 'planta' });
    assert.equal(r.dados.escrito, true);
    const html = readFileSync(join(pasta, 'cenas', 'c1-planta.html'), 'utf8');
    assert.equal(ilustracaoDaCena(html), 'planta');
    assert.doesNotMatch(html, /<script src/);
    const ev = lerDec().eventos[0]! as { parametros: { ilustracao: string; marcas: number[] } };
    assert.equal(ev.parametros.ilustracao, 'planta');
    assert.equal(ev.parametros.marcas.length, 3);
    assert.deepEqual(r.avisos.filter((a) => a.codigo === 'rotulo-fora-da-fala'), []);
  });
  it('outra ilustração troca só o código colado; sem ilustração, desconhecida ou sem contador: erro de uso', () => {
    const r = criarCena(pasta, 'c1-planta', { ilustracao: 'mapa' });
    assert.equal(r.dados.escrito, true);
    assert.equal(ilustracaoDaCena(readFileSync(join(pasta, 'cenas', 'c1-planta.html'), 'utf8')), 'mapa');
    const codigo = (f: () => unknown) => { try { f(); return null; } catch (e) { return e instanceof ErroSeuEditor ? e.codigo : String(e); } };
    gravarDec(decupagem({ ...CENA, id: 'c2', cena: undefined }));
    assert.equal(codigo(() => criarCena(pasta, 'c2')), 'ilustracao-ausente');
    assert.equal(codigo(() => criarCena(pasta, 'c2', { ilustracao: 'nave' })), 'ilustracao-desconhecida');
    assert.equal(codigo(() => criarCena(pasta, 'c2', { padrao: 'ilustracao-contador', ilustracao: 'rosto-anatomia' })), 'ilustracao-sem-contador');
    assert.equal(codigo(() => criarCena(pasta, 'c2', { padrao: 'antes-depois', ilustracao: 'mapa' })), 'ilustracao-sem-padrao');
  });
  it('rótulo fora da fala: aviso já no criar', () => {
    gravarDec(decupagem({ ...CENA, parametros: { ...CENA.parametros, rotulos: ['72 m²', 'Suíte', 'Piscina'] } }));
    const r = criarCena(pasta, 'c1-planta', { ilustracao: 'planta' });
    assert.ok(r.avisos.some((a) => a.codigo === 'rotulo-fora-da-fala' && /Piscina/.test(a.mensagem)), JSON.stringify(r.avisos));
  });
});

describe('seueditor cena validar com ilustração (Chrome do motor)', { skip: PULAR }, () => {
  it('a planta do exemplo passa; um rótulo fora da fala reprova a cena', async () => {
    gravarDec(decupagem(CENA));
    criarCena(pasta, 'c1-planta', { ilustracao: 'planta', forcar: true });
    const { relatorio: ok } = await validarCena(pasta, 'c1-planta');
    assert.equal(ok.resumo.falhas, 0, JSON.stringify(ok.itens.filter((i) => i.estado === 'falha')));
    const regra = Object.fromEntries(ok.itens.map((i) => [i.regra, i]));
    assert.equal(regra['cena-rotulos-fala']?.estado, 'ok');
    assert.equal(regra['cena-ilustracao']?.estado, 'ok');

    gravarDec(decupagem({ ...CENA, cena: 'cenas/c1-planta.html', parametros: { ...(lerDec().eventos[0]!.parametros as object), rotulos: ['72 m²', 'Suíte', 'Piscina'] } }));
    const { relatorio: r } = await validarCena(pasta, 'c1-planta');
    const falha = r.itens.find((i) => i.regra === 'cena-rotulos-fala');
    assert.equal(falha?.estado, 'falha', JSON.stringify(falha));
    assert.match(falha!.mensagem, /Piscina/);
  });
  it('rótulos que se cruzam em algum quadro reprovam a cena (cena-rotulos-sobrepostos); os do padrão não se cruzam', async () => {
    gravarDec(decupagem({ ...CENA, cena: 'cenas/c1-planta.html' }));
    criarCena(pasta, 'c1-planta', { ilustracao: 'planta', forcar: true });
    const { relatorio: ok } = await validarCena(pasta, 'c1-planta');
    assert.equal(ok.itens.find((i) => i.regra === 'cena-rotulos-sobrepostos')?.estado, 'ok');
    // Todos os rótulos no mesmo lugar (o CSS vence a posição calculada).
    const arq = join(pasta, 'cenas', 'c1-planta.html');
    writeFileSync(arq, readFileSync(arq, 'utf8').replace('<style>', '<style>\n    #__BLOCO__ .rotulo { left: 300px !important; top: 600px !important; }'));
    const { relatorio: r } = await validarCena(pasta, 'c1-planta');
    const item = r.itens.find((i) => i.regra === 'cena-rotulos-sobrepostos');
    assert.equal(item?.estado, 'falha', JSON.stringify(item));
    criarCena(pasta, 'c1-planta', { ilustracao: 'planta', forcar: true });
  });
});

// ------------------------------------------------------------ 7 ilustrações × 4 estilos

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
// Opacidade efetiva (o elemento e os pais) de um rótulo.
window.opacidade = function (el) {
  var op = 1, a = el;
  while (a && a.id !== 'main') { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
  return op;
};
// Recursos pedidos fora de file:// (rede).
window.rede = function () { return performance.getEntriesByType('resource').map(function (r) { return r.name; }).filter(function (n) { return !/^(file|data|blob):/.test(n); }); };
</script></body></html>`;

const FPS = 30;

/** Valores do exemplo do catálogo, com as marcas fixas (sem transcrição) para medir na marca. */
function valoresExemplo(i: (typeof ilustracoes)[number], dur: number): { valores: Record<string, unknown>; marcas: number[] } {
  const { ancoras: _a, ...p } = i.exemplo.parametros as Record<string, unknown>;
  const n = i.exemplo.padrao === 'ilustracao-contador' ? 2 : (p.partes as string[]).length;
  // Marcas em instantes quaisquer (fora da grade de quadros), como as da fala.
  const marcas = Array.from({ length: n }, (_, k) => Number((0.62 + k * ((dur - 1.6) / Math.max(1, n - 1)) + 0.013).toFixed(3)));
  const valores = Object.fromEntries(Object.entries(p).map(([k, v]) => [k, lista(v)]));
  return { valores: { ...valores, duracao_s: dur, inicio_s: 0, zona: 'tela-cheia', marcas: marcas.join('\n') }, marcas };
}

describe('7 ilustrações × 4 estilos (Chrome do motor)', { skip: PULAR }, () => {
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  before(async () => {
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920 });
  });
  after(async () => {
    await nav?.close();
  });

  const montar = async (i: (typeof ilustracoes)[number], dur: number) => {
    const { valores, marcas } = valoresExemplo(i, dur);
    const html = htmlComIlustracao(htmlPadrao(i.exemplo.padrao), i.id);
    const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(valores)})`);
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 120)))');
    return { ok, marcas };
  };
  const seek = (t: number) => p.evaluate(`window.__timelines.inst.seek(${t}, false); 0`);
  const foto1 = async () => createHash('sha256').update((await p.screenshot({ type: 'png' })) as Uint8Array).digest('hex');
  // Sob carga (npm test em paralelo), o Chrome pode pintar antes de o posicionamento pós-fontes assentar:
  // tira fotos até duas seguidas serem iguais (o que muda entre montagens continua diferente).
  const foto = async () => {
    let antes = await foto1();
    for (let k = 0; k < 4; k++) {
      await p.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(0))))');
      const agora = await foto1();
      if (agora === antes) return agora;
      antes = agora;
    }
    return antes;
  };

  for (const marca of MARCAS) {
    it(`${marca.nome}: as 7 montam sem erro e sem rede; mesmo quadro dá o mesmo PNG; a parte muda na marca (≤ 1 quadro); custo dentro do V10`, async () => {
      const dir = join(tmp, 'estilos', marca.id);
      mkdirSync(dir, { recursive: true });
      gravarAssets(marca, join(dir, 'assets'));
      writeFileSync(join(dir, 'pagina.html'), PAGINA);
      await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
      const falhas: string[] = [];
      for (const i of ilustracoes) {
        const dur = 4;
        const { ok, marcas } = await montar(i, dur);
        if (!ok) {
          falhas.push(`${i.id}: sem timeline`);
          continue;
        }
        const avisos = await p.evaluate<string[]>('(window.SeuEditor.qa.avisos() || []).map(function (a) { return a.codigo; })');
        if (avisos.includes('sem-ilustracao')) falhas.push(`${i.id}: sem ilustração`);

        // Determinismo: o mesmo instante, montado de novo e visitado por outro caminho, dá o mesmo PNG.
        const t = Number((dur - 0.7).toFixed(3));
        await seek(t);
        const h1 = await foto();
        await montar(i, dur);
        await seek(1.234);
        await seek(0.1);
        await seek(t);
        const h2 = await foto();
        if (h1 !== h2) falhas.push(`${i.id}: o quadro de ${t}s muda entre duas montagens`);

        // A parte na marca: um quadro antes, o rótulo (ou o número, no contador) ainda não está; um quadro depois, está.
        const q = (s: number) => Math.round(s * FPS) / FPS;
        if (i.exemplo.padrao === 'ilustracao-rotulada') {
          for (let k = 0; k < marcas.length; k++) {
            const sel = `document.getElementById('inst-rotulo${k}')`;
            if (!(await p.evaluate<boolean>(`!!${sel}`))) continue;
            await seek(q(marcas[k]!) - 1 / FPS);
            const antes = await p.evaluate<number>(`window.opacidade(${sel})`);
            await seek(q(marcas[k]!) + 1 / FPS);
            const depois = await p.evaluate<number>(`window.opacidade(${sel})`);
            if (!(antes < 0.05 && depois > 0.05)) falhas.push(`${i.id}: rótulo ${k} fora da marca ${marcas[k]}s (antes ${antes.toFixed(2)}, depois ${depois.toFixed(2)})`);
          }
        } else {
          // O número acende (cor de acento) no quadro da 1ª marca e chega ao valor final na 2ª.
          const num = () => p.evaluate<{ texto: string; cor: string }>(`(function (e) { return { texto: e.textContent, cor: getComputedStyle(e).color }; })(document.getElementById('inst-num'))`);
          await seek(q(marcas[0]!) - 1 / FPS);
          const antes = await num();
          await seek(q(marcas[0]!) + 1 / FPS);
          const acende = await num();
          await seek(q(marcas[1]!) + 1 / FPS);
          const fim = await num();
          await seek(dur - 0.1);
          const final = await num();
          if (antes.cor === acende.cor) falhas.push(`${i.id}: o número não acende na marca ${marcas[0]}s`);
          if (antes.texto === fim.texto || fim.texto !== final.texto) falhas.push(`${i.id}: o número não chega ao fim na marca ${marcas[1]}s (${antes.texto} → ${fim.texto}; final ${final.texto})`);
        }

        // Custo: seek + quadro em 8 instantes, contra o limite do V10 (ms por quadro e a cena inteira).
        const tempos: number[] = [];
        for (let k = 0; k < 8; k++) {
          const ini = performance.now();
          await seek((dur * k) / 8);
          await p.screenshot({ type: 'png' });
          tempos.push(performance.now() - ini);
        }
        // Mediana: um quadro lento por outra coisa rodando na máquina não reprova a ilustração.
        const msPorQuadro = tempos.sort((a, b) => a - b)[4]!;
        const estado = avaliarCusto({ msPorQuadro, estimativaS: (msPorQuadro * dur * FPS) / 1000 });
        if (estado === 'falha') falhas.push(`${i.id}: custo de ${msPorQuadro.toFixed(0)} ms por quadro`);
      }
      const rede = await p.evaluate<string[]>('window.rede()');
      const erros = await p.evaluate<string[]>('window.__erros');
      assert.deepEqual([...falhas, ...rede.map((r) => `rede: ${r}`), ...erros], []);
    });
  }

  it('contador: nenhum quadro mostra zero (sem "de": ~20% do valor; com "de": parte dele, para a etapa seguinte do V19)', async () => {
    const marca = MARCAS.find((m) => m.id === 'editorial') ?? MARCAS[0]!;
    const dir = join(tmp, 'estilos', marca.id);
    if (!existsSync(join(dir, 'pagina.html'))) {
      mkdirSync(dir, { recursive: true });
      gravarAssets(marca, join(dir, 'assets'));
      writeFileSync(join(dir, 'pagina.html'), PAGINA);
    }
    await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
    const falhas: string[] = [];
    const casos: { id: string; valores: Record<string, unknown>; primeiro?: string }[] = [];
    for (const i of ilustracoes.filter((x) => x.contador)) {
      casos.push({ id: i.id, valores: { de: 0, ate: 1.1, casas_decimais: 1, prefixo: 'R$', sufixo: ' mi' } });
      casos.push({ id: i.id, valores: { ate: 18 } });
    }
    casos.push({ id: 'grafico-objeto', valores: { de: 0.7, ate: 1.1, casas_decimais: 1, prefixo: 'R$', sufixo: ' mi' }, primeiro: 'R$0,7 mi' });
    casos.push({ id: 'planta', valores: { de: 54, ate: 72, sufixo: ' m²' }, primeiro: '54 m²' });
    casos.push({ id: 'predio', valores: { de: -3, ate: 18 } });
    const dur = 3;
    for (const c of casos) {
      const html = htmlComIlustracao(htmlPadrao('ilustracao-contador'), c.id);
      const v = { duracao_s: dur, inicio_s: 0, zona: 'tela-cheia', marcas: '0.5\n2.2', ...c.valores };
      if (!(await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`))) {
        falhas.push(`${c.id}: sem timeline`);
        continue;
      }
      const textos: string[] = [];
      for (let q = 0; q < dur * FPS; q++) {
        await seek(q / FPS);
        textos.push(await p.evaluate<string>(`document.getElementById('inst-num').textContent`));
      }
      const zeros = textos.filter((t) => !/[1-9]/.test(t));
      if (zeros.length) falhas.push(`${c.id} ${JSON.stringify(c.valores)}: ${zeros.length} quadro(s) com zero ("${zeros[0]}")`);
      if (c.primeiro && textos[0]!.replace(/\s/g, '') !== c.primeiro.replace(/\s/g, '')) falhas.push(`${c.id}: começa em "${textos[0]}", não em "${c.primeiro}"`);
      if (textos.at(-1) === textos[0]) falhas.push(`${c.id}: não contou`);
    }
    assert.deepEqual(falhas, []);
  });
});
