// Estilo-base Editorial (V02): schema, tokens resolvidos, fontes (com itálico), a
// listagem com "quando usar" e, no Chrome do motor, a legenda mista e o destaque
// itálico do gancho. A parte no Chrome é pulada sem o motor de desenvolvimento; a
// conferência das fontes reais, sem o cache de fontes do motor.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { aplicarMarca, gerarCss, PASTA_ESTILOS_BASE, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { baixarFontes, facesEmCache, fontesDoEstilo, lerManifesto, urlCssGoogle, type Buscar } from '../pacote/scripts/fontes.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda, type PlanoLegenda } from '../pacote/scripts/legenda.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const CLI = fileURLToPath(new URL('../pacote/scripts/seueditor.ts', import.meta.url));
const ler = (id: string): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, `${id}.json`), 'utf8')) as Estilo;
const editorial = (): Estilo => ler('editorial');
const creator = (): Estilo => ler('dinamico-creator');
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));
const temp = mkdtempSync(join(tmpdir(), 'seueditor-editorial-'));
after(() => rmSync(temp, { recursive: true, force: true }));

// ---------------------------------------------------------------- estilo

describe('estilo Editorial (V02): JSON e tokens', () => {
  it('valida no schema e nas regras entre campos', () => {
    assert.deepEqual(validarEstilo(editorial()), []);
    assert.equal(editorial().id, 'editorial');
    assert.ok((editorial().quando_usar ?? '').length > 40, 'tem "quando_usar" para o agente');
  });

  it('o Creator continua válido e sem os campos novos (são todos opcionais)', () => {
    const c = creator();
    assert.deepEqual(validarEstilo(c), []);
    assert.equal(c.tokens.tipografia, undefined);
    assert.equal(c.movimento.desfoque_entrada_px, undefined);
    assert.equal(c.camera_e_legenda.legenda.fonte_ativa, undefined);
  });

  it('tokens resolvidos: o Editorial liga destaque itálico, desfoque e a legenda em caixa (a mista fica disponível); o Creator fica no padrão', () => {
    const e = vars(editorial());
    assert.equal(e.get('--cor-fundo'), '#0E2A1F');
    assert.equal(e.get('--cor-acento'), '#D2AC5B');
    assert.match(e.get('--fonte-display')!, /^"Instrument Serif"/);
    assert.match(e.get('--fonte-legenda')!, /^"Inter Tight"/);
    assert.equal(e.get('--destaque-estilo'), 'italico');
    assert.equal(e.get('--destaque-caixa'), 'lowercase');
    assert.equal(e.get('--contorno-titulo'), '0px');
    assert.equal(e.get('--desfoque-entrada'), '16px');
    assert.equal(e.get('--duracao-entrada'), '520ms');
    assert.equal(e.get('--legenda-tipo'), 'caixa-progressiva');
    assert.equal(e.get('--legenda-mista'), '0');
    assert.equal(e.get('--legenda-ativa-fonte'), 'var(--fonte-display)');
    assert.equal(e.get('--legenda-ativa-estilo'), 'italic');
    assert.equal(e.get('--legenda-ativa-peso'), '400');
    assert.equal(e.get('--legenda-ativa-tamanho'), '1.45');

    const c = vars(creator());
    assert.equal(c.get('--destaque-estilo'), 'tarja');
    assert.equal(c.get('--destaque-caixa'), 'uppercase');
    assert.equal(c.get('--contorno-titulo'), '6px');
    assert.equal(c.get('--desfoque-entrada'), '0px');
    assert.equal(c.get('--legenda-mista'), '0');
    assert.equal(c.get('--legenda-tipo'), 'palavra-ativa');
  });

  it('o CSS do Editorial tem exatamente as variáveis de TOKENS.md, na mesma ordem', () => {
    const doc = [...readFileSync(join(PASTA_ESTILOS_BASE, 'TOKENS.md'), 'utf8').matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map((m) => m[1]!);
    const noCss = [...gerarCss(editorial()).matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]!);
    assert.deepEqual(noCss, doc);
  });

  it('regras entre campos: peso e itálico da palavra ativa, destaque itálico sem fonte itálica', () => {
    const semPeso = editorial();
    semPeso.camera_e_legenda.legenda.peso_ativa = 700;
    assert.deepEqual(validarEstilo(semPeso).map((p) => p.caminho), ['camera_e_legenda.legenda.peso_ativa']);
    const semItalico = editorial();
    delete semItalico.tokens.fontes.display.italico;
    assert.deepEqual(validarEstilo(semItalico).map((p) => p.caminho).sort(), ['camera_e_legenda.legenda.italico_ativa', 'tokens.tipografia.destaque']);
  });

  it('marca com outra serifa: herda o itálico e ajusta o peso da palavra ativa', () => {
    const { estilo } = aplicarMarca(editorial(), { cores: {}, fontes: { display: { familia: 'Playfair Display', pesos: [500, 700] } } });
    assert.equal(estilo.tokens.fontes.display.italico, true);
    assert.equal(estilo.camera_e_legenda.legenda.peso_ativa, 500);
    assert.deepEqual(validarEstilo(estilo), []);
  });

  it('som: só climas e famílias de SFX do acervo do pacote, sem o pop-seco do Creator', () => {
    const acervo = JSON.parse(readFileSync(join(RAIZ, 'pacote', 'som', 'catalogo.json'), 'utf8')) as { faixas: { clima: string | string[] }[]; sfx: { familia: string }[] };
    const s = editorial().som;
    assert.ok(!s.sfx.familias.includes('pop-seco'));
    for (const c of s.musica.climas) assert.ok(acervo.faixas.some((f) => ([] as string[]).concat(f.clima).includes(c)), `clima ${c} sem faixa no acervo`);
    for (const f of s.sfx.familias) assert.ok(acervo.sfx.some((x) => x.familia === f), `família ${f} sem SFX no acervo`);
  });
});

// ---------------------------------------------------------------- fontes

const CSS_GOOGLE = (familia: string, tuplas: [number, number][]) =>
  tuplas
    .flatMap(([ital, p]) =>
      ['latin-ext', 'latin'].map(
        (sub) => `/* ${sub} */
@font-face {
  font-family: '${familia}';
  font-style: ${ital ? 'italic' : 'normal'};
  font-weight: ${p};
  font-display: block;
  src: url(https://fonts.gstatic.com/s/x/v1/${sub}-${ital ? 'i' : 'n'}${p}.woff2) format('woff2');
  unicode-range: U+0000-00FF;
}`,
      ),
    )
    .join('\n');

/** Google falso: `Sem Italico` recusa o eixo ital com 400, como o real. */
function fetchFalso() {
  const chamadas: string[] = [];
  const buscar: Buscar = async (url) => {
    chamadas.push(url);
    const u = new URL(url);
    if (u.hostname === 'fonts.googleapis.com') {
      const [familia, eixo] = u.searchParams.get('family')!.split(':') as [string, string];
      if (eixo.startsWith('ital,wght@')) {
        if (familia === 'Sem Italico') return new Response('<html>', { status: 400 });
        const tuplas = eixo.replace('ital,wght@', '').split(';').map((t) => t.split(',').map(Number) as [number, number]);
        return new Response(CSS_GOOGLE(familia, tuplas), { status: 200 });
      }
      const pesos = eixo.replace('wght@', '').split(';').map(Number);
      return new Response(CSS_GOOGLE(familia, pesos.map((p) => [0, p])), { status: 200 });
    }
    return new Response(Buffer.concat([Buffer.from('wOF2'), Buffer.from(url)]), { status: 200 });
  };
  return { buscar, chamadas };
}

describe('fontes do Editorial (V02)', () => {
  it('pedidos: Instrument Serif com itálico e Inter Tight uma vez (corpo e legenda)', () => {
    assert.deepEqual(fontesDoEstilo(editorial()), [
      { familia: 'Instrument Serif', pesos: [400], italico: true },
      { familia: 'Inter Tight', pesos: [500, 800] },
    ]);
  });

  it('URL do Google com o eixo ital (normais antes das itálicas)', () => {
    assert.equal(
      urlCssGoogle({ familia: 'Instrument Serif', pesos: [400, 700], italico: true }),
      'https://fonts.googleapis.com/css2?family=Instrument+Serif:ital,wght@0,400;0,700;1,400;1,700&display=block',
    );
    assert.equal(urlCssGoogle({ familia: 'Inter Tight', pesos: [500] }), 'https://fonts.googleapis.com/css2?family=Inter+Tight:wght@500&display=block');
  });

  it('baixa normal e itálica, é idempotente e só pede ao Google Fonts', async () => {
    const pasta = join(temp, 'cache');
    const { buscar, chamadas } = fetchFalso();
    const pedidos = fontesDoEstilo(editorial());
    const r1 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r1.familias.map((f) => f.estado), ['baixada', 'baixada']);
    assert.ok(chamadas.every((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)));
    const m = lerManifesto(pasta);
    assert.equal(m.familias['Instrument Serif']?.italico, true);
    assert.equal(m.familias['Instrument Serif']?.licenca, 'OFL-1.1');
    assert.equal(m.familias['Inter Tight']?.licenca, 'OFL-1.1');
    assert.deepEqual([...new Set(m.familias['Instrument Serif']!.faces.map((f) => f.estilo))].sort(), ['italic', 'normal']);
    const n = chamadas.length;
    const r2 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r2.familias.map((f) => f.estado), ['ja-em-cache', 'ja-em-cache']);
    assert.equal(chamadas.length, n, 'segunda vez não acessa a rede');
    const { faces, faltando } = facesEmCache(pedidos, pasta);
    assert.deepEqual(faltando, []);
    assert.ok(faces.some((f) => f.familia === 'Instrument Serif' && f.estilo === 'italic'));
    assert.ok(!faces.some((f) => f.familia === 'Inter Tight' && f.estilo === 'italic'), 'sem itálico onde não foi pedido');
  });

  it('família sem itálico: cai para as normais e marca semItalico (sem baixar de novo)', async () => {
    const pasta = join(temp, 'sem-italico');
    const { buscar, chamadas } = fetchFalso();
    const pedido = [{ familia: 'Sem Italico', pesos: [400], italico: true }];
    await baixarFontes(pedido, { pasta, buscar });
    assert.equal(lerManifesto(pasta).familias['Sem Italico']?.semItalico, true);
    const n = chamadas.length;
    const r = await baixarFontes(pedido, { pasta, buscar });
    assert.equal(r.familias[0]!.estado, 'ja-em-cache');
    assert.equal(chamadas.length, n);
    assert.deepEqual(facesEmCache(pedido, pasta).faltando, []);
  });

  const cacheReal = join(pastaMotor(), 'cache', 'fontes');
  const temReal = existsSync(join(cacheReal, 'manifesto.json')) && !!lerManifesto(cacheReal).familias['Instrument Serif'];
  it('cache real do motor: faces presentes, OFL e SHA-256 conferem', { skip: temReal ? false : 'sem as fontes do Editorial no cache do motor (rode `seueditor estilo fontes editorial`)' }, () => {
    const pedidos = fontesDoEstilo(editorial());
    assert.deepEqual(facesEmCache(pedidos, cacheReal).faltando, []);
    const m = lerManifesto(cacheReal);
    for (const familia of ['Instrument Serif', 'Inter Tight']) {
      const fam = m.familias[familia]!;
      assert.equal(fam.licenca, 'OFL-1.1', familia);
      for (const f of fam.faces) {
        assert.match(f.url, /^https:\/\/fonts\.gstatic\.com\//, `${familia}: origem`);
        const sha = createHash('sha256').update(readFileSync(join(cacheReal, f.arquivo))).digest('hex');
        assert.equal(sha, f.sha256, `${familia} ${f.estilo} ${f.subconjunto}`);
      }
    }
    assert.equal(m.familias['Instrument Serif']!.italico, true);
  });
});

// ---------------------------------------------------------------- CLI

describe('seueditor estilo listar (V02)', () => {
  it('lista o Editorial com o "quando usar"', () => {
    const r = spawnSync(process.execPath, [CLI, 'estilo', 'listar', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, SEUEDITOR_PASTA: join(temp, 'pasta'), SEUEDITOR_MOTOR: join(temp, 'motor') },
    });
    assert.equal(r.status, 0, r.stderr);
    const env = JSON.parse(r.stdout) as { ok: boolean; dados: { estilos: { id: string; valido: boolean; quandoUsar: string }[] } };
    const e = env.dados.estilos.find((x) => x.id === 'editorial');
    assert.ok(e?.valido);
    assert.match(e!.quandoUsar, /negócios/);
    assert.ok(env.dados.estilos.some((x) => x.id === 'dinamico-creator'));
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
// Palavra ativa e posição de todas as palavras visíveis no instante t.
window.legenda = function (inst, t) {
  window.__timelines[inst].seek(t, false);
  var raiz = document.getElementById(inst);
  var ativa = raiz.querySelector('.p[data-ativa="1"]');
  var cs = ativa && getComputedStyle(ativa);
  var visiveis = Array.prototype.filter.call(raiz.querySelectorAll('.frase'), function (f) { return getComputedStyle(f).opacity !== '0'; });
  // Posição de layout (offset*), sem as transformações da entrada e da escala da ativa.
  var pos = visiveis.length ? Array.prototype.map.call(visiveis[0].querySelectorAll('.p'), function (p) { return [p.offsetLeft, p.offsetTop]; }) : [];
  return {
    mista: raiz.classList.contains('mista') || !!raiz.querySelector('.mista'),
    familia: cs && cs.fontFamily, estilo: cs && cs.fontStyle, peso: cs && cs.fontWeight, caixa: cs && cs.textTransform,
    linhas: visiveis.length ? visiveis[0].querySelectorAll('.linha').length : 0,
    pos: pos,
    caixas: SeuEditor.qa.caixas(t).filter(function (c) { return c.papel === 'legenda'; }),
    transborda: visiveis.filter(function (f) { var tx = f.querySelector('.texto'); return tx.scrollWidth > f.clientWidth + 1; }).length,
  };
};
window.gancho = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var raiz = document.getElementById(inst);
  var d = raiz.querySelector('.destaque');
  var cs = d && getComputedStyle(d);
  var rotulo = d && d.querySelector('.rotulo-palavra');
  var tarja = raiz.querySelector('.tarja');
  return { estilo: cs && cs.fontStyle, caixa: cs && cs.textTransform, cor: rotulo && getComputedStyle(rotulo).color, tarja: tarja ? getComputedStyle(tarja).display !== 'none' && parseFloat(getComputedStyle(tarja).opacity) > 0 : false };
};
</script></body></html>`;

function falar(texto: string, inicio = 0.5, passo = 0.35): PalavraLegenda[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));
}

type EstadoLegenda = {
  mista: boolean;
  familia: string;
  estilo: string;
  peso: string;
  caixa: string;
  linhas: number;
  pos: [number, number][];
  caixas: { x: number; y: number; w: number; h: number }[];
  transborda: number;
};

for (const marca of [MARCAS.find((m) => m.id === 'editorial')!, MARCAS.find((m) => m.id === 'creator')!]) {
  const ehEditorial = marca.id === 'editorial';
  describe(`legenda mista (tipo do plano) e destaque itálico (V02) no Chrome: ${marca.nome}`, { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
    let pasta: string;
    let nav: NavegadorChrome;
    let pagina: PaginaChrome;
    const estilo = ler(marca.estilo ?? 'dinamico-creator');
    // A mista deixou de ser o padrão do Editorial (V02, tipos de legenda): o plano a escolhe.
    const cfg = configDoEstilo(estilo, 30, { tipo: ehEditorial ? 'mista' : 'palavra-ativa' });
    const SAFE = { esq: cfg.safe.esquerda, dir: 1080 - cfg.safe.direita, topo: cfg.safe.topo, base: 1920 - cfg.safe.base };
    const palavras = falar('Cada detalhe desse projeto foi pensado para durar décadas. O acabamento é minimalista, sem exageros. Aprovação garantida.');
    const plano: PlanoLegenda = planejarLegenda({ palavras, duracaoS: 12, config: cfg });
    const bloco = (id: string) => readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8');

    before(async () => {
      pasta = mkdtempSync(join(tmpdir(), 'seueditor-editorial-chrome-'));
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

    it(ehEditorial ? 'a palavra ativa é serifa itálica em minúsculas; a frase não se mexe quando a ativa troca' : 'sem legenda mista: a palavra ativa usa a fonte da legenda', async () => {
      await montar('legenda-palavra-ativa', { duracao_s: 12, inicio_s: 0, zona: 'terco-inferior' }, plano);
      for (const f of plano.frases) {
        const posicoes: [number, number][][] = [];
        for (const p of f.palavras) {
          const e = await pagina.evaluate<EstadoLegenda>(`window.legenda('b', ${(p.quadro + 1) / 30})`);
          assert.equal(e.mista, ehEditorial);
          if (ehEditorial) {
            assert.match(e.familia, /^"?Instrument Serif"?/, `"${p.exibido}": fonte`);
            assert.equal(e.estilo, 'italic');
            assert.equal(e.peso, '400');
            assert.equal(e.caixa, 'lowercase');
          } else {
            assert.match(e.familia, /^"?Montserrat"?/);
            assert.equal(e.estilo, 'normal');
          }
          assert.equal(e.transborda, 0, `${f.id}: não coube com "${p.exibido}" ativa`);
          const c = e.caixas[0]!;
          assert.ok(c.x >= SAFE.esq - 0.5 && c.x + c.w <= SAFE.dir + 0.5 && c.y >= SAFE.topo - 0.5 && c.y + c.h <= SAFE.base + 0.5, `${f.id}: fora da safe area ${JSON.stringify(c)}`);
          posicoes.push(e.pos);
        }
        // Mesma quebra e nenhuma palavra pula mais de 2 px enquanto a ativa troca (largura reservada e a
        // ativa sem altura de linha). Cada palavra é comparada nos instantes em que não está ativa.
        const n = posicoes[0]!.length;
        for (let i = 0; i < n; i++) {
          const inativa = posicoes.filter((pos, k) => k !== i && pos.length === n).map((pos) => pos[i]!);
          for (const [x, y] of inativa) {
            assert.ok(Math.abs(x - inativa[0]![0]) <= 2 && Math.abs(y - inativa[0]![1]) <= 2, `${f.id}: palavra ${i} pulou ${JSON.stringify(posicoes)}`);
          }
        }
      }
    });

    it(ehEditorial ? 'gancho-cinetico: destaque em itálico, minúsculas, cor de acento e sem tarja' : 'gancho-cinetico: destaque em tarja (Creator intacto)', async () => {
      await montar('gancho-cinetico', { duracao_s: 2.4, inicio_s: 0, zona: 'terco-superior', texto: 'Ninguém fala do dinheiro', destaque: 'dinheiro' });
      const g = await pagina.evaluate<{ estilo: string; caixa: string; cor: string; tarja: boolean }>(`window.gancho('b', 1.5)`);
      if (ehEditorial) {
        assert.equal(g.estilo, 'italic');
        assert.equal(g.caixa, 'lowercase');
        assert.equal(g.cor, 'rgb(210, 172, 91)');
        assert.equal(g.tarja, false);
      } else {
        assert.equal(g.estilo, 'normal');
        assert.equal(g.tarja, true);
      }
    });
  });
}
