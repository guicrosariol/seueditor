// Tipos de legenda (V02): `palavra-ativa`, `mista` e `caixa-progressiva`. Schema e tokens,
// plano e aprendizado escolhendo o tipo, configuração e plano da legenda (caixa com padding,
// escala do "legenda menor", contraste contra a caixa), QA (contraste e texto na borda da caixa)
// e, no Chrome do motor, a caixa progressiva: palavra futura apagada, passada e atual acesas,
// caixa do mesmo tamanho ao longo da frase e texto dentro dela com folga, nos dois estilos.
// A parte no Chrome é pulada sem o motor de desenvolvimento.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { aplicarAprendizado } from '../pacote/scripts/aprendizado.ts';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { validarDecupagem, gerarPlanoMd, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { PASTA_ESTILOS_BASE, progressivaEfetiva, tipoLegenda, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { caixaTexto, configDoEstilo, estimadorContraste, planejarLegenda, type PalavraLegenda, type PlanoLegenda } from '../pacote/scripts/legenda.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { analisarContraste, analisarTextoNaBorda, LIMIARES_QA, luminanciaHex, type QuadroMedido } from '../pacote/scripts/qa.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const ler = (id: string): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, `${id}.json`), 'utf8')) as Estilo;
const editorial = () => ler('editorial');
const creator = () => ler('dinamico-creator');
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));

function falar(texto: string, inicio = 0.5, passo = 0.35): PalavraLegenda[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));
}

// ---------------------------------------------------------------- estilo

describe('tipos de legenda: schema e tokens', () => {
  it('o tipo padrão: Creator palavra-ativa, Editorial caixa-progressiva; sem `tipo`, a fonte mista decide (v1)', () => {
    assert.equal(tipoLegenda(creator().camera_e_legenda.legenda), 'palavra-ativa');
    assert.equal(tipoLegenda(editorial().camera_e_legenda.legenda), 'caixa-progressiva');
    const semTipo = editorial();
    delete semTipo.camera_e_legenda.legenda.tipo;
    assert.equal(tipoLegenda(semTipo.camera_e_legenda.legenda), 'mista');
    assert.equal(creator().camera_e_legenda.legenda.tipo, undefined, 'o Creator não ganhou campo novo');
  });

  it('o schema aceita os três tipos e recusa outro; a progressiva confere cor e peso', () => {
    for (const tipo of ['palavra-ativa', 'mista', 'caixa-progressiva'] as const) {
      const e = creator();
      e.camera_e_legenda.legenda.tipo = tipo;
      assert.deepEqual(validarEstilo(e), [], tipo);
    }
    const ruim = creator() as unknown as { camera_e_legenda: { legenda: Record<string, unknown> } };
    ruim.camera_e_legenda.legenda.tipo = 'karaoke';
    assert.ok(validarEstilo(ruim).some((p) => p.caminho.includes('tipo')));
    const cor = editorial();
    cor.camera_e_legenda.legenda.progressiva!.fundo = 'roxo';
    assert.deepEqual(validarEstilo(cor).map((p) => p.caminho), ['camera_e_legenda.legenda.progressiva.fundo']);
    const peso = editorial();
    peso.camera_e_legenda.legenda.progressiva!.peso = 700;
    assert.deepEqual(validarEstilo(peso).map((p) => p.caminho), ['camera_e_legenda.legenda.progressiva.peso']);
  });

  it('tokens: o Editorial resolve a caixa na serifa, verde-garrafa translúcido e filete dourado', () => {
    const e = vars(editorial());
    assert.equal(e.get('--legenda-tipo'), 'caixa-progressiva');
    assert.equal(e.get('--legenda-mista'), '0');
    assert.equal(e.get('--legenda-caixa-fonte'), 'var(--fonte-display)');
    assert.equal(e.get('--legenda-caixa-peso'), '400');
    assert.equal(e.get('--legenda-caixa-caixa'), 'none');
    assert.equal(e.get('--legenda-caixa-tamanho'), '1.25');
    assert.equal(e.get('--legenda-caixa-cor'), 'var(--cor-superficie)');
    assert.equal(e.get('--legenda-caixa-opacidade'), '0.88');
    assert.equal(e.get('--legenda-caixa-raio'), 'var(--raio-medio)');
    assert.equal(e.get('--legenda-opacidade-futura'), '0.4');
    assert.equal(e.get('--legenda-transicao-palavra'), '180ms');
    assert.equal(e.get('--legenda-caixa-filete'), 'color-mix(in srgb, var(--cor-acento) 55%, transparent)');
    // A fonte mista continua disponível (tipo `mista` por vídeo).
    assert.equal(e.get('--legenda-ativa-fonte'), 'var(--fonte-display)');
    assert.equal(e.get('--legenda-ativa-estilo'), 'italic');
  });

  it('tokens: o Creator tem a caixa com os padrões (superfície, raio médio, sem filete) e o resto igual', () => {
    const c = vars(creator());
    assert.equal(c.get('--legenda-tipo'), 'palavra-ativa');
    assert.equal(c.get('--legenda-mista'), '0');
    assert.equal(c.get('--legenda-caixa-fonte'), 'var(--fonte-legenda)');
    assert.equal(c.get('--legenda-caixa-peso'), '900');
    assert.equal(c.get('--legenda-caixa-caixa'), 'uppercase');
    assert.equal(c.get('--legenda-caixa-cor'), 'var(--cor-superficie)');
    assert.equal(c.get('--legenda-caixa-filete'), 'transparent');
    const pr = progressivaEfetiva(creator().camera_e_legenda.legenda);
    assert.equal(pr.padding_x_px, Math.round(0.42 * 84));
    assert.equal(pr.padding_y_px, Math.round(0.2 * 84));
  });
});

// ---------------------------------------------------------------- plano e aprendizado

describe('tipos de legenda: plano do vídeo e aprendizado', () => {
  const catalogo = lerCatalogoMotion();
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-tipos-'));
  after(() => rmSync(tmp, { recursive: true, force: true }));
  const plano = (legenda: Record<string, unknown>): Decupagem =>
    ({ versao: 1, estilo: 'dinamico-creator', legenda, eventos: [], extras: [] }) as unknown as Decupagem;
  const validar = (d: unknown) => validarDecupagem(d, { catalogo, duracaoS: 4, pastaProjeto: tmp });

  it('o decupagem.json aceita `legenda.tipo` e o plano resolvido leva o tipo', () => {
    const r = validar(plano({ ativa: true, tipo: 'caixa-progressiva' }));
    assert.deepEqual(r.problemas, []);
    assert.equal(r.plano!.legendaTipo, 'caixa-progressiva');
    assert.match(gerarPlanoMd(r.plano!, { projeto: 'x', duracaoS: 4 }), /Legenda: caixa-progressiva \(escolhida no plano\)/);
    const sem = validar(plano({ ativa: true }));
    assert.equal(sem.plano!.legendaTipo, null);
    assert.match(gerarPlanoMd(sem.plano!, { projeto: 'x', duracaoS: 4 }), /Legenda: tipo do estilo/);
    assert.ok(validar(plano({ tipo: 'karaoke' })).problemas.length > 0, 'tipo desconhecido é recusado');
  });

  it('o aprendizado `legenda/tipo` troca o tipo; valor inválido é ignorado com aviso', () => {
    const r = aplicarAprendizado(creator(), { audio: {}, legenda: { tipo: 'caixa-progressiva' }, visual: {} });
    assert.equal(tipoLegenda(r.estilo.camera_e_legenda.legenda), 'caixa-progressiva');
    assert.deepEqual(r.aplicados.map((a) => a.id), ['legenda/tipo']);
    const ruim = aplicarAprendizado(creator(), { audio: {}, legenda: { tipo: 'karaoke' }, visual: {} });
    assert.equal(tipoLegenda(ruim.estilo.camera_e_legenda.legenda), 'palavra-ativa');
    assert.equal(ruim.avisos[0]?.codigo, 'aprendizado-valor-invalido');
  });

  it('o tipo do plano vence o do estilo na configuração e vai no plano da legenda', () => {
    const palavras = falar('Cada detalhe desse projeto foi pensado para durar.');
    const cfg = configDoEstilo(creator(), 30, { tipo: 'caixa-progressiva' });
    assert.equal(cfg.tipo, 'caixa-progressiva');
    const p = planejarLegenda({ palavras, duracaoS: 6, config: cfg });
    assert.equal(p.tipo, 'caixa-progressiva');
    assert.equal(planejarLegenda({ palavras, duracaoS: 6, config: configDoEstilo(creator()) }).tipo, 'palavra-ativa');
    assert.equal(planejarLegenda({ palavras, duracaoS: 6, config: configDoEstilo(editorial(), 30, { tipo: 'mista' }) }).tipo, 'mista');
  });
});

// ---------------------------------------------------------------- configuração e posição

describe('tipos de legenda: caixa no plano da legenda', () => {
  it('a folga é o padding da caixa, o tamanho é o da progressiva, e a altura da frase inclui a caixa', () => {
    const e = editorial();
    const cfg = configDoEstilo(e);
    assert.equal(cfg.tamanhoPx, 70 * 1.25);
    assert.equal(cfg.tamanhoReferenciaPx, 70 * 1.25);
    assert.equal(cfg.folgaX, 40);
    assert.equal(cfg.folgaY, 16);
    const p = planejarLegenda({ palavras: falar('Cada detalhe desse projeto foi pensado.'), duracaoS: 4, config: cfg });
    const f = p.frases[0]!;
    assert.equal(f.caixa.h, Math.ceil(f.linhas.length * 87.5 * 1.16 + 2 * 16));
    assert.equal(p.tipografia.folgaX, 40);
    // caixaTexto: a caixa desenhada (texto + padding dos dois lados), centrada na faixa.
    const cx = caixaTexto(['Cada detalhe'], cfg);
    assert.equal(cx.w, Math.ceil(12 * 0.56 * 87.5 + 2 * 40));
    assert.ok(Math.abs(cx.x + cx.w / 2 - (64 + (1080 - 64 - 150) / 2)) < 1e-9);
  });

  it('legenda menor (aprendizado tamanho_px) escala letra e padding na mesma proporção, nos três tipos', () => {
    for (const tipo of ['palavra-ativa', 'mista', 'caixa-progressiva'] as const) {
      const base = editorial();
      const menor = editorial();
      menor.camera_e_legenda.legenda.tamanho_px = 56;
      const a = configDoEstilo(base, 30, { tipo });
      const b = configDoEstilo(menor, 30, { tipo, tamanhoReferenciaPx: 70 });
      const escala = b.tamanhoPx / (b.tamanhoReferenciaPx ?? b.tamanhoPx);
      assert.ok(Math.abs(escala - 0.8) < 1e-9, `${tipo}: escala ${escala}`);
      assert.equal(b.tamanhoReferenciaPx, a.tamanhoPx, `${tipo}: o encaixe é no tamanho do estilo`);
      if (tipo === 'caixa-progressiva') {
        assert.equal(b.folgaX, Math.round(40 * 0.8));
        assert.equal(b.folgaY, Math.round(16 * 0.8));
        assert.ok(caixaTexto(['Cada detalhe'], b).w < caixaTexto(['Cada detalhe'], a).w);
      }
    }
  });

  it('com caixa, o contraste é contra a caixa: um fundo branco não empurra a legenda', () => {
    const W = 27;
    const A = 48;
    // Metade de baixo branca (onde a legenda prefere ficar), metade de cima escura.
    const img = new Uint8Array(W * A).map((_, i) => (Math.floor(i / W) >= A / 2 ? 255 : 20));
    const fundo = { largura: W, altura: A, amostras: () => [img] };
    const e = editorial();
    const palavras = falar('Cada detalhe desse projeto foi pensado.');
    const texto = luminanciaHex(e.tokens.cores.texto);
    const semCaixa = planejarLegenda({ palavras, duracaoS: 4, config: configDoEstilo(e, 30, { tipo: 'palavra-ativa' }), contraste: { fundo, luminanciaTexto: texto, minimo: LIMIARES_QA.contrasteMinComContorno } });
    assert.equal(semCaixa.frases[0]!.motivo, 'desvio', 'sem caixa, a legenda foge do branco');
    const comCaixa = planejarLegenda({
      palavras,
      duracaoS: 4,
      config: configDoEstilo(e),
      contraste: { fundo, luminanciaTexto: texto, minimo: LIMIARES_QA.contrasteMinComCaixa, caixa: { cinza: 60, opacidade: 0.88 } },
    });
    assert.equal(comCaixa.frases[0]!.motivo, 'preferida', 'com caixa, fica na linha-base');
    assert.ok(comCaixa.frases[0]!.contraste! > 4, `contraste contra a caixa ${comCaixa.frases[0]!.contraste}`);
    // O estimador mistura a caixa com o fundo na opacidade dela.
    const est = estimadorContraste({ fundo, luminanciaTexto: 1, minimo: 3, caixa: { cinza: 0, opacidade: 0.5 } }, 0, 1, { x: 0, w: 1080 }, { quadro: { largura: 1080, altura: 1920 } })!;
    assert.ok(est(1500, 100) > 2.5 && est(1500, 100) < 5, `branco atrás de caixa preta a 50%: ${est(1500, 100)}`);
  });
});

// ---------------------------------------------------------------- QA

describe('tipos de legenda: QA', () => {
  const amostra = (l: number) => ({ frase: 'f001', inicio: 0, fim: 2, t: 1, luminanciaFundo: l });

  it('contraste-legenda com caixa: mede contra a caixa (mínimo do texto grande); sem caixa, contra o vídeo', () => {
    const cores = { texto: '#F3EBD8', ativa: '#D2AC5B', contornoPx: 3 };
    const branco = [amostra(1)];
    const sem = analisarContraste(branco, cores);
    assert.equal(sem[0]!.estado, 'falha');
    const com = analisarContraste(branco, { ...cores, caixa: { cor: '#163A2B', opacidade: 0.88 } });
    assert.equal(com[0]!.estado, 'ok');
    assert.equal(com[0]!.medidas!.minimo, LIMIARES_QA.contrasteMinComCaixa);
    assert.equal(com[0]!.medidas!.comCaixa, true);
    assert.match(com[0]!.mensagem, /contra a caixa/);
    // Caixa clara demais: falha, com a dica do estilo.
    const clara = analisarContraste(branco, { ...cores, caixa: { cor: '#CFC4A8', opacidade: 0.9 } });
    assert.equal(clara[0]!.estado, 'falha');
    assert.match(clara[0]!.dica!, /progressiva\.fundo/);
  });

  it('texto-na-borda vale para a caixa da legenda (camada legenda)', () => {
    const card = (texto: { x: number; w: number }) => ({
      instancia: 'legenda-1', bloco: 'legenda-palavra-ativa', papel: 'legenda',
      card: { x: 200, y: 1200, w: 600, h: 200 }, texto: { x: texto.x, y: 1216, w: texto.w, h: 168 }, padding: { esq: 40, dir: 40, topo: 16, base: 16 },
    });
    const q = (c: ReturnType<typeof card>): QuadroMedido => ({ q: 10, caixas: [], camera: null, cards: [c] });
    const ok = analisarTextoNaBorda([q(card({ x: 240, w: 520 }))], 30);
    assert.equal(ok[0]!.estado, 'ok');
    assert.match(ok[0]!.mensagem, /caixa da legenda/);
    const ruim = analisarTextoNaBorda([q(card({ x: 205, w: 560 }))], 30);
    assert.equal(ruim[0]!.estado, 'falha');
    assert.equal(ruim[0]!.camada, 'legenda');
    assert.match(ruim[0]!.mensagem, /legenda .* encosta na borda da esquerda da caixa/);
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
// Estado da frase visível no instante t: opacidade de cada palavra, caixa e folgas do texto.
window.estado = function (inst, t) {
  window.__timelines[inst].seek(t, false);
  var raiz = document.getElementById(inst);
  var frase = Array.prototype.filter.call(raiz.querySelectorAll('.frase'), function (f) { return getComputedStyle(f).opacity !== '0'; })[0];
  if (!frase) return null;
  var tx = frase.querySelector('.texto');
  var r = tx.getBoundingClientRect();
  var p0 = frase.querySelector('.p');
  return {
    progressiva: !!raiz.querySelector('.caixa-progressiva'),
    frase: frase.getAttribute('data-frase'),
    op: Array.prototype.map.call(frase.querySelectorAll('.p'), function (p) { return parseFloat(getComputedStyle(p).opacity); }),
    caixa: [r.left, r.top, r.width, r.height],
    fundo: getComputedStyle(tx, '::before').backgroundColor,
    familia: getComputedStyle(p0).fontFamily,
    bordas: SeuEditor.qa.bordas(t).filter(function (b) { return b.bloco === 'legenda-palavra-ativa'; }),
  };
};
</script></body></html>`;

type Estado = {
  progressiva: boolean;
  frase: string;
  op: number[];
  caixa: [number, number, number, number];
  fundo: string;
  familia: string;
  bordas: { card: { x: number; y: number; w: number; h: number }; texto: { x: number; y: number; w: number; h: number }; padding: { esq: number; dir: number; topo: number; base: number } }[];
};

for (const marca of [MARCAS.find((m) => m.id === 'editorial')!, MARCAS.find((m) => m.id === 'creator')!]) {
  const ehEditorial = marca.id === 'editorial';
  describe(`caixa-progressiva no Chrome: ${marca.nome}${ehEditorial ? ' (padrão do estilo)' : ' (tipo escolhido no plano)'}`, { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
    let pasta: string;
    let nav: NavegadorChrome;
    let pagina: PaginaChrome;
    const estilo = ler(marca.estilo ?? 'dinamico-creator');
    const cfg = configDoEstilo(estilo, 30, { tipo: 'caixa-progressiva' });
    const palavras = falar('Cada detalhe desse projeto foi pensado para durar décadas. O acabamento é minimalista, sem exageros.');
    const plano: PlanoLegenda = planejarLegenda({ palavras, duracaoS: 10, config: cfg });
    const fut = progressivaEfetiva(estilo.camera_e_legenda.legenda).opacidade_futura;
    const transS = progressivaEfetiva(estilo.camera_e_legenda.legenda).transicao_ms / 1000;

    before(async () => {
      pasta = mkdtempSync(join(tmpdir(), 'seueditor-tipos-chrome-'));
      gravarAssets(marca, join(pasta, 'assets'));
      writeFileSync(join(pasta, 'pagina.html'), PAGINA);
      nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
      pagina = await nav.newPage();
      await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      const bloco = readFileSync(join(PASTA_MOTION, 'blocos', 'legenda-palavra-ativa', 'bloco.html'), 'utf8');
      const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(bloco)}, 'b', ${JSON.stringify({ duracao_s: 10, inicio_s: 0, zona: 'terco-inferior' })}, ${JSON.stringify(plano)})`);
      assert.ok(ok);
      await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
    });
    after(async () => {
      await nav?.close();
      rmSync(pasta, { recursive: true, force: true });
    });

    it('futuras apagadas, passada e atual acesas, caixa do mesmo tamanho e texto dentro com folga', async () => {
      assert.ok(plano.frases.length >= 2);
      for (const f of plano.frases) {
        let caixa: number[] | null = null;
        for (const [n, p] of f.palavras.entries()) {
          // Logo depois de a palavra acender (transição completa) e ainda antes da próxima.
          const t = Math.min((p.quadroFim - 0.5) / 30, p.quadro / 30 + transS + 0.02);
          const e = await pagina.evaluate<Estado>(`window.estado('b', ${t})`);
          assert.ok(e && e.progressiva, `${f.id}: sem a caixa progressiva`);
          assert.equal(e.frase, f.id);
          e.op.forEach((o, k) => {
            if (k <= n) assert.ok(o > 0.99, `${f.id} "${p.exibido}": palavra ${k} (já dita) com opacidade ${o}`);
            else assert.ok(Math.abs(o - fut) < 0.01, `${f.id} "${p.exibido}": palavra ${k} (futura) com opacidade ${o}`);
          });
          if (caixa) e.caixa.forEach((v, k) => assert.ok(Math.abs(v - caixa![k]!) < 0.5, `${f.id}: a caixa mudou ${JSON.stringify(caixa)} → ${JSON.stringify(e.caixa)}`));
          else caixa = e.caixa;
          assert.match(e.fundo, /^rgb/, 'a caixa tem cor');
          if (ehEditorial) assert.match(e.familia, /^"?Instrument Serif"?/);
          else assert.match(e.familia, /^"?Montserrat"?/);
          // Texto dentro da caixa, com pelo menos metade do padding de cada lado (a regra do QA).
          assert.equal(e.bordas.length, 1);
          const b = e.bordas[0]!;
          const folgas = [b.texto.x - b.card.x, b.card.x + b.card.w - (b.texto.x + b.texto.w), b.texto.y - b.card.y, b.card.y + b.card.h - (b.texto.y + b.texto.h)];
          const pads = [b.padding.esq, b.padding.dir, b.padding.topo, b.padding.base];
          folgas.forEach((x, k) => assert.ok(x >= 0.5 * pads[k]! - 1, `${f.id}: folga ${k} de ${x.toFixed(1)} px (padding ${pads[k]})`));
          // Dentro da faixa planejada (e da safe area).
          assert.ok(b.card.x >= f.caixa.x - 0.5 && b.card.x + b.card.w <= f.caixa.x + f.caixa.w + 0.5, `${f.id}: caixa fora da faixa`);
          assert.ok(b.card.y >= f.caixa.y - 1 && b.card.y + b.card.h <= f.caixa.y + f.caixa.h + 1, `${f.id}: caixa mais alta que a faixa ${JSON.stringify(b.card)} ${JSON.stringify(f.caixa)}`);
        }
      }
    });

    it('a palavra acende numa transição curta: meia opacidade no meio dela, sem pular', async () => {
      const f = plano.frases[0]!;
      const p = f.palavras[1]!;
      const antes = await pagina.evaluate<Estado>(`window.estado('b', ${(p.quadro - 1) / 30})`);
      const meio = await pagina.evaluate<Estado>(`window.estado('b', ${p.quadro / 30 + transS / 2})`);
      const depois = await pagina.evaluate<Estado>(`window.estado('b', ${p.quadro / 30 + transS + 0.01})`);
      assert.ok(Math.abs(antes.op[1]! - fut) < 0.01, `antes: ${antes.op[1]}`);
      assert.ok(meio.op[1]! > fut + 0.1 && meio.op[1]! < 0.99, `meio: ${meio.op[1]}`);
      assert.ok(depois.op[1]! > 0.99, `depois: ${depois.op[1]}`);
    });
  });
}
