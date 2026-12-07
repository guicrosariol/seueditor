// Estilo-base Pop/Cor (V15): schema, tokens resolvidos, os campos novos (`tokens.ornamento`, `reforco_texto.modo` e o
// valor `janela-fundo-claro` de `layout_padrao`) opcionais e fora do CSS, contraste (o acento
// verde-limão só aparece sobre preto ou com texto preto), fontes (Archivo, só do Google Fonts), a
// listagem com "quando usar" e, no Chrome do motor, a legenda (etiqueta preta de uma linha com o
// texto verde-limão, até 3 palavras, futuras apagadas), o gancho (destaque em tarja verde-limão
// com texto preto, placa preta) e o card de número (card preto, número verde-limão, sombra dura).
// A parte no Chrome é pulada sem o motor de desenvolvimento; a das fontes reais, sem o cache.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { aplicarMarca, gerarCss, luminancia, PASTA_ESTILOS_BASE, progressivaEfetiva, tipoLegenda, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { baixarFontes, facesEmCache, fontesDoEstilo, lerManifesto, type Buscar } from '../pacote/scripts/fontes.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda, type PlanoLegenda } from '../pacote/scripts/legenda.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const CLI = fileURLToPath(new URL('../pacote/scripts/seueditor.ts', import.meta.url));
const ler = (id: string): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, `${id}.json`), 'utf8')) as Estilo;
const pop = (): Estilo => ler('pop-cor');
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** Cor `frente` com opacidade `op` sobre `atras` (mistura em sRGB, como o navegador). */
const sobre = (frente: string, op: number, atras: string) => {
  const rgb = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const [f, a] = [rgb(frente), rgb(atras)];
  return '#' + f.map((c, i) => Math.round(c * op + a[i]! * (1 - op)).toString(16).padStart(2, '0')).join('');
};
const temp = mkdtempSync(join(tmpdir(), 'seueditor-pop-cor-'));
after(() => rmSync(temp, { recursive: true, force: true }));

// ---------------------------------------------------------------- estilo

describe('estilo Pop/Cor (V15): JSON e tokens', () => {
  it('valida no schema e nas regras entre campos, com "quando_usar" para o agente', () => {
    assert.deepEqual(validarEstilo(pop()), []);
    assert.equal(pop().id, 'pop-cor');
    assert.ok((pop().quando_usar ?? '').length > 40);
  });

  it('paleta: fundo claro, preto, branco e um acento verde-limão; rabisco e janela registrados para o V04/V05', () => {
    const p = pop();
    const c = p.tokens.cores;
    assert.ok(luminancia(c.fundo) > 0.8, 'fundo claro (telas cheias)');
    assert.ok(luminancia(c.superficie) < 0.01, 'cards pretos');
    assert.ok(luminancia(c.texto) > 0.95, 'texto branco');
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.acento.slice(i, i + 2), 16)) as [number, number, number];
    assert.ok(g > r && r > b && g > 200 && b < 90, `acento verde-limão (${c.acento})`);
    assert.equal(p.tokens.ornamento, 'rabisco');
    assert.equal(p.camera_e_legenda.layout_padrao, 'janela-fundo-claro');
    assert.equal(p.tokens.textura, 'nenhuma');
    assert.equal(p.tokens.reforco_texto?.modo, 'sempre', 'placa preta sempre atrás dos títulos sem fundo próprio');
  });

  it('os campos novos (ornamento, janela, placa sempre) são opcionais; só o ornamento entra no CSS (V04); Creator, Editorial e Tech/Mono continuam sem eles', () => {
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono']) {
      const e = ler(id);
      assert.deepEqual(validarEstilo(e), [], id);
      assert.equal(e.tokens.ornamento, undefined, id);
      assert.notEqual(e.camera_e_legenda.layout_padrao, 'janela-fundo-claro', id);
    }
    // V04 (decisão provisória): o ornamento sai em `--ornamento` (padrão `nenhum`), lido pelos blocos de
    // traço à mão. O layout padrão continua fora do CSS.
    assert.match(gerarCss(pop()), /--ornamento: rabisco;/);
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono']) assert.match(gerarCss(ler(id)), /--ornamento: nenhum;/, id);
    const sem = pop();
    delete sem.tokens.ornamento;
    delete sem.camera_e_legenda.layout_padrao;
    assert.deepEqual(validarEstilo(sem), []);
    assert.equal(gerarCss(sem), gerarCss(pop()).replace('--ornamento: rabisco;', '--ornamento: nenhum;'));
    // A placa sempre ligada (`reforco_texto.modo`) também não muda o CSS.
    const auto = pop();
    auto.tokens.reforco_texto!.modo = 'auto';
    assert.equal(gerarCss(auto), gerarCss(pop()));
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono']) assert.equal(ler(id).tokens.reforco_texto?.modo, undefined, id);
    const ruim = pop() as unknown as { tokens: Record<string, unknown> & { reforco_texto: Record<string, unknown> }; camera_e_legenda: Record<string, unknown> };
    ruim.tokens.reforco_texto.modo = 'nunca';
    ruim.tokens.ornamento = 'glitter';
    ruim.camera_e_legenda.layout_padrao = 'grade';
    assert.deepEqual(validarEstilo(ruim).map((x) => x.caminho).sort(), ['camera_e_legenda.layout_padrao', 'tokens.ornamento', 'tokens.reforco_texto.modo']);
  });

  it('contraste: o verde-limão só aparece sobre preto ou com texto preto; placa e legenda resolvem a parede clara', () => {
    const p = pop();
    const c = p.tokens.cores;
    assert.ok(contraste(c.texto, c.superficie) >= 7, 'branco no card preto');
    assert.ok(contraste(c.acento, c.superficie) >= 7, 'número e título em verde-limão no card preto');
    assert.ok(contraste(c.sobre_acento, c.acento) >= 7, 'preto na tarja verde-limão');
    assert.ok(contraste(c.texto_suave, c.superficie) >= 4.5, 'rótulos no card');
    for (const k of ['sucesso', 'alerta'] as const) assert.ok(contraste(c.fundo, c[k]) >= 4.5, `etiqueta antes/depois: off-white sobre ${k}`);
    // Placa de reforço (preta a 82%) sobre uma parede branca: o texto branco continua legível.
    const placa = sobre(c[p.tokens.reforco_texto!.cor as 'superficie'], p.tokens.reforco_texto!.opacidade!, '#FFFFFF');
    assert.ok(contraste(c.texto, placa) >= 7, `branco na placa sobre parede branca (${placa})`);
    // Legenda: verde-limão na etiqueta preta, mesmo sobre parede branca; a palavra ainda não dita fica apagada, mas legível.
    const leg = p.camera_e_legenda.legenda;
    const pr = progressivaEfetiva(leg);
    const caixa = sobre(c[pr.fundo as 'superficie'], pr.opacidade_fundo, '#FFFFFF');
    const cor = c[leg.cor_inativa as 'acento'];
    assert.equal(cor, c.acento, 'o texto da legenda é o acento');
    assert.ok(contraste(cor, caixa) >= 7, `legenda na caixa (${caixa})`);
    const apagada = sobre(cor, pr.opacidade_futura, caixa);
    assert.ok(contraste(apagada, caixa) >= 3 && contraste(apagada, caixa) < contraste(cor, caixa) / 2, `palavra futura apagada (${apagada})`);
  });

  it('tokens resolvidos: Archivo, tarja verde-limão, placa preta, sombra dura, entradas rápidas com passo além do alvo, legenda caixa-progressiva', () => {
    const e = vars(pop());
    assert.equal(e.get('--cor-fundo'), '#F3F1EA');
    assert.equal(e.get('--cor-superficie'), '#111111');
    assert.equal(e.get('--cor-acento'), '#C8F031');
    for (const papel of ['display', 'corpo', 'legenda']) assert.match(e.get(`--fonte-${papel}`)!, /^"Archivo"/);
    assert.equal(e.get('--peso-display-forte'), '900');
    assert.equal(e.get('--destaque-estilo'), 'tarja');
    assert.equal(e.get('--contorno-titulo'), '5px', 'contorno preto nas palavras grandes (legíveis sobre a marca verde-limão)');
    assert.equal(e.get('--reforco-texto-cor'), 'var(--cor-superficie)');
    assert.equal(e.get('--sombra-card'), '10px 10px 0 var(--cor-acento)');
    assert.equal(e.get('--desfoque-entrada'), '0px');
    assert.equal(e.get('--duracao-entrada'), '220ms');
    // Entrada com passo além do alvo (o y2 da curva passa de 1): a escala cresce e assenta.
    const y1 = Number(/cubic-bezier\(\s*[\d.]+\s*,\s*([\d.]+)/.exec(e.get('--easing-entrada')!)![1]);
    assert.ok(y1 > 1, `entrada com overshoot (${e.get('--easing-entrada')})`);
    assert.equal(e.get('--legenda-tipo'), 'caixa-progressiva');
    assert.equal(e.get('--legenda-max-linhas'), '1');
    assert.equal(e.get('--legenda-max-palavras'), '3');
    assert.equal(e.get('--legenda-caixa-fonte'), 'var(--fonte-legenda)');
    assert.equal(e.get('--legenda-caixa-caixa'), 'uppercase');
    assert.equal(e.get('--legenda-caixa-cor'), 'var(--cor-superficie)');
    assert.equal(e.get('--legenda-cor-inativa'), 'var(--cor-acento)');
    assert.equal(e.get('--legenda-caixa-filete'), 'transparent');
    assert.equal(tipoLegenda(pop().camera_e_legenda.legenda), 'caixa-progressiva');
  });

  it('o CSS do Pop/Cor tem exatamente as variáveis de TOKENS.md, na mesma ordem', () => {
    const doc = [...readFileSync(join(PASTA_ESTILOS_BASE, 'TOKENS.md'), 'utf8').matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map((m) => m[1]!);
    const noCss = [...gerarCss(pop()).matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]!);
    assert.deepEqual(noCss, doc);
  });

  it('marca com outro acento: a sombra dura, a tarja e a legenda acompanham; o tipo fica', () => {
    const { estilo } = aplicarMarca(pop(), { cores: { acento: '#FF3D7F' }, fontes: {} });
    assert.deepEqual(validarEstilo(estilo), []);
    const e = vars(estilo);
    assert.equal(e.get('--cor-acento'), '#FF3D7F');
    assert.equal(e.get('--sombra-card'), '10px 10px 0 var(--cor-acento)');
    assert.equal(e.get('--legenda-cor-inativa'), 'var(--cor-acento)');
    assert.equal(tipoLegenda(estilo.camera_e_legenda.legenda), 'caixa-progressiva');
  });

  it('som: só climas e famílias de SFX do acervo do pacote, com pops e swooshes', () => {
    const acervo = JSON.parse(readFileSync(join(RAIZ, 'pacote', 'som', 'catalogo.json'), 'utf8')) as { faixas: { clima: string | string[] }[]; sfx: { familia: string }[] };
    const s = pop().som;
    assert.ok(s.sfx.familias.includes('pop-seco') && s.sfx.familias.includes('swoosh-texto'));
    for (const c of s.musica.climas) assert.ok(acervo.faixas.some((f) => ([] as string[]).concat(f.clima).includes(c)), `clima ${c} sem faixa no acervo`);
    for (const f of s.sfx.familias) assert.ok(acervo.sfx.some((x) => x.familia === f), `família ${f} sem SFX no acervo`);
  });
});

// ---------------------------------------------------------------- fontes

const CSS_GOOGLE = (familia: string, pesos: number[]) =>
  pesos
    .flatMap((p) =>
      ['latin-ext', 'latin'].map(
        (sub) => `/* ${sub} */
@font-face {
  font-family: '${familia}';
  font-style: normal;
  font-weight: ${p};
  font-display: block;
  src: url(https://fonts.gstatic.com/s/x/v1/${sub}-n${p}.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`,
      ),
    )
    .join('\n');

describe('fontes do Pop/Cor (V15)', () => {
  it('um pedido só: Archivo com os pesos dos três papéis, sem itálico', () => {
    assert.deepEqual(fontesDoEstilo(pop()), [{ familia: 'Archivo', pesos: [500, 800, 900] }]);
  });

  it('baixa só do Google Fonts, registra OFL e é idempotente', async () => {
    const pasta = join(temp, 'cache');
    const chamadas: string[] = [];
    const buscar: Buscar = async (url) => {
      chamadas.push(url);
      const u = new URL(url);
      if (u.hostname === 'fonts.googleapis.com') {
        const [familia, eixo] = u.searchParams.get('family')!.split(':') as [string, string];
        return new Response(CSS_GOOGLE(familia, eixo.replace('wght@', '').split(';').map(Number)), { status: 200 });
      }
      return new Response(Buffer.concat([Buffer.from('wOF2'), Buffer.from(url)]), { status: 200 });
    };
    const pedidos = fontesDoEstilo(pop());
    const r1 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r1.familias.map((f) => f.estado), ['baixada']);
    assert.ok(chamadas.every((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)));
    assert.equal(lerManifesto(pasta).familias.Archivo?.licenca, 'OFL-1.1');
    const n = chamadas.length;
    const r2 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r2.familias.map((f) => f.estado), ['ja-em-cache']);
    assert.equal(chamadas.length, n, 'segunda vez não acessa a rede');
    assert.deepEqual(facesEmCache(pedidos, pasta).faltando, []);
  });

  const cacheReal = join(pastaMotor(), 'cache', 'fontes');
  const temReal = existsSync(join(cacheReal, 'manifesto.json')) && !!lerManifesto(cacheReal).familias.Archivo;
  it('cache real do motor: faces presentes, OFL, origem fonts.gstatic.com e SHA-256 conferem', { skip: temReal ? false : 'sem as fontes do Pop/Cor no cache do motor (rode `seueditor estilo fontes pop-cor`)' }, () => {
    assert.deepEqual(facesEmCache(fontesDoEstilo(pop()), cacheReal).faltando, []);
    const fam = lerManifesto(cacheReal).familias.Archivo!;
    assert.equal(fam.licenca, 'OFL-1.1');
    for (const f of fam.faces) {
      assert.match(f.url, /^https:\/\/fonts\.gstatic\.com\//, 'origem');
      const sha = createHash('sha256').update(readFileSync(join(cacheReal, f.arquivo))).digest('hex');
      assert.equal(sha, f.sha256, `${f.peso} ${f.subconjunto}`);
    }
  });
});

// ---------------------------------------------------------------- CLI

describe('seueditor estilo listar (V15)', () => {
  it('lista o Pop/Cor com o "quando usar", ao lado dos outros três', () => {
    const r = spawnSync(process.execPath, [CLI, 'estilo', 'listar', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, SEUEDITOR_PASTA: join(temp, 'pasta'), SEUEDITOR_MOTOR: join(temp, 'motor') },
    });
    assert.equal(r.status, 0, r.stderr);
    const env = JSON.parse(r.stdout) as { ok: boolean; dados: { estilos: { id: string; valido: boolean; quandoUsar: string }[] } };
    const e = env.dados.estilos.find((x) => x.id === 'pop-cor');
    assert.ok(e?.valido);
    assert.match(e!.quandoUsar, /criadores de conteúdo/);
    assert.equal(['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor'].filter((id) => env.dados.estilos.some((x) => x.id === id)).length, 4);
  });
});

// ---------------------------------------------------------------- Chrome

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return `sem HyperFrames (GSAP) em ${pastaMotor()}/runtime`;
  }
  const cache = join(pastaMotor(), 'cache', 'fontes');
  if (!existsSync(join(cache, 'manifesto.json')) || facesEmCache(fontesDoEstilo(pop()), cache).faltando.length) return 'sem as fontes do Pop/Cor no cache do motor';
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#888}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores, plano) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorLegenda = plano;
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
window.legenda = function (inst, t) {
  window.__timelines[inst].seek(t, false);
  var raiz = document.getElementById(inst);
  var frase = Array.prototype.filter.call(raiz.querySelectorAll('.frase'), function (f) { return getComputedStyle(f).opacity !== '0'; })[0];
  if (!frase) return null;
  var tx = frase.querySelector('.texto');
  var p0 = frase.querySelector('.p');
  var cs = getComputedStyle(p0);
  return {
    progressiva: !!raiz.querySelector('.caixa-progressiva'),
    linhas: frase.querySelectorAll('.linha').length,
    palavras: frase.querySelectorAll('.p').length,
    op: Array.prototype.map.call(frase.querySelectorAll('.p'), function (p) { return parseFloat(getComputedStyle(p).opacity); }),
    familia: cs.fontFamily, caixa: cs.textTransform, cor: cs.color, peso: cs.fontWeight,
    fundo: getComputedStyle(tx, '::before').backgroundColor,
    transborda: tx.scrollWidth > frase.clientWidth + 1,
  };
};
window.gancho = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var raiz = document.getElementById(inst);
  var titulo = raiz.querySelector('.titulo');
  var tarja = raiz.querySelector('.tarja');
  var reforco = raiz.querySelector('.reforco');
  var rotulo = raiz.querySelector('.destaque .rotulo-palavra');
  return {
    familia: getComputedStyle(titulo).fontFamily, peso: getComputedStyle(titulo).fontWeight, cor: getComputedStyle(titulo).color,
    tarja: tarja ? getComputedStyle(tarja).backgroundColor : null,
    corDestaque: rotulo ? getComputedStyle(rotulo).color : null,
    placa: reforco ? getComputedStyle(reforco).backgroundColor : null,
    placaVisivel: reforco ? getComputedStyle(reforco).display !== 'none' && parseFloat(getComputedStyle(reforco).opacity) > 0 : false,
  };
};
window.card = function (inst, t) {
  window.__timelines[inst].seek(t, false);
  var raiz = document.getElementById(inst);
  var card = raiz.querySelector('.card');
  var numero = raiz.querySelector('.numero');
  return { fundo: getComputedStyle(card).backgroundColor, sombra: getComputedStyle(card).boxShadow, numero: getComputedStyle(numero).color, familia: getComputedStyle(numero).fontFamily };
};
</script></body></html>`;

function falar(texto: string, inicio = 0.5, passo = 0.35): PalavraLegenda[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));
}

type EstadoLegenda = { progressiva: boolean; linhas: number; palavras: number; op: number[]; familia: string; caixa: string; cor: string; peso: string; fundo: string; transborda: boolean };

describe('Pop/Cor no Chrome (V15): legenda em etiqueta preta, gancho e card de número', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  const marca = MARCAS.find((m) => m.id === 'pop-cor')!;
  const estilo = pop();
  const cfg = configDoEstilo(estilo, 30);
  const palavras = falar('Esse novo formato de conteúdo vai aparecer cada vez mais na sua tela, montado em tempo real enquanto eu falo com você.');
  const plano: PlanoLegenda = planejarLegenda({ palavras, duracaoS: 12, config: cfg });
  const fut = progressivaEfetiva(estilo.camera_e_legenda.legenda).opacidade_futura;
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  const bloco = (id: string) => readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8');

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-pop-cor-chrome-'));
    gravarAssets(marca, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  async function montar(id: string, valores: Record<string, unknown>, p: PlanoLegenda | null = null): Promise<void> {
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(bloco(id))}, 'b', ${JSON.stringify(valores)}, ${JSON.stringify(p)})`);
    assert.ok(ok, `${id}: o bloco não registrou a timeline`);
    await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
  }

  it('legenda: etiquetas de uma linha e até 3 palavras, Archivo 800 em caixa alta, verde-limão na caixa preta, futuras apagadas', async () => {
    assert.equal(plano.tipo ?? 'caixa-progressiva', 'caixa-progressiva');
    assert.ok(plano.frases.length >= 5, `frases curtas (${plano.frases.length})`);
    await montar('legenda-palavra-ativa', { duracao_s: 12, inicio_s: 0, zona: 'terco-inferior' }, plano);
    for (const f of plano.frases) {
      const p = f.palavras[0]!;
      const e = await pagina.evaluate<EstadoLegenda>(`window.legenda('b', ${(p.quadro + 1) / 30})`);
      assert.ok(e.progressiva, `${f.id}: sem a caixa`);
      assert.equal(e.linhas, 1, `${f.id}: uma linha`);
      assert.ok(e.palavras <= 3, `${f.id}: ${e.palavras} palavras`);
      assert.match(e.familia, /^"?Archivo"?/);
      assert.equal(e.peso, '800');
      assert.equal(e.caixa, 'uppercase');
      assert.equal(e.cor, 'rgb(200, 240, 49)');
      assert.equal(e.fundo, 'rgb(17, 17, 17)');
      assert.equal(e.transborda, false, `${f.id}: o texto passou da caixa`);
      if (e.palavras > 1) assert.ok(Math.abs(e.op[e.palavras - 1]! - fut) < 0.01, `${f.id}: a última palavra ainda não dita devia estar apagada (${e.op})`);
    }
  });

  it('gancho: Archivo 900 branco, destaque em tarja verde-limão com texto preto, sobre a placa preta', async () => {
    await montar('gancho-cinetico', { duracao_s: 2.4, inicio_s: 0, zona: 'terco-superior', texto: 'O conteúdo 2.0 chegou', destaque: 'conteúdo 2.0', fundo: 'tarja' });
    const g = await pagina.evaluate<{ familia: string; peso: string; cor: string; tarja: string; corDestaque: string; placa: string; placaVisivel: boolean }>(`window.gancho('b', 1.5)`);
    assert.match(g.familia, /^"?Archivo"?/);
    assert.equal(g.peso, '900');
    assert.equal(g.cor, 'rgb(255, 255, 255)');
    assert.equal(g.tarja, 'rgb(200, 240, 49)');
    assert.equal(g.corDestaque, 'rgb(17, 17, 17)');
    assert.ok(g.placaVisivel, 'a placa de reforço aparece');
    assert.match(g.placa, /17, 17, 17|srgb 0\.06/, `placa preta (${g.placa})`);
  });

  it('card de número: card preto, número verde-limão e a sombra dura no acento', async () => {
    await montar('card-numero', { duracao_s: 2.4, inicio_s: 0, zona: 'centro', valor: 87, sufixo: '%', rotulo: 'dos vídeos' });
    const c = await pagina.evaluate<{ fundo: string; sombra: string; numero: string; familia: string }>(`window.card('b', 2.0)`);
    assert.equal(c.fundo, 'rgb(17, 17, 17)');
    assert.equal(c.numero, 'rgb(200, 240, 49)');
    assert.match(c.familia, /^"?Archivo"?/);
    assert.match(c.sombra, /rgb\(200, 240, 49\) 10px 10px 0px/);
  });
});
