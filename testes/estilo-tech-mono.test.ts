// Estilo-base Tech/Mono (V03): schema, tokens resolvidos, os campos novos (textura `grade-sutil`,
// `icones`, `layout_padrao`) opcionais e sem efeito no Creator e no Editorial, fontes (Space Grotesk,
// Inter e JetBrains Mono, só do Google Fonts), a listagem com "quando usar" e, no Chrome do motor,
// a legenda (etiqueta mono numa caixa grafite, uma linha, até 3 palavras, futuras apagadas) e o
// gancho (texto grafite, destaque em tarja laranja, placa clara). A parte no Chrome é pulada sem o
// motor de desenvolvimento; a conferência das fontes reais, sem o cache de fontes do motor.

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
const tech = (): Estilo => ler('tech-mono');
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const temp = mkdtempSync(join(tmpdir(), 'seueditor-tech-mono-'));
after(() => rmSync(temp, { recursive: true, force: true }));

// ---------------------------------------------------------------- estilo

describe('estilo Tech/Mono (V03): JSON e tokens', () => {
  it('valida no schema e nas regras entre campos, com "quando_usar" para o agente', () => {
    assert.deepEqual(validarEstilo(tech()), []);
    assert.equal(tech().id, 'tech-mono');
    assert.ok((tech().quando_usar ?? '').length > 40);
  });

  it('fundo claro com grade, ícones de linha, tela dividida como layout preferido', () => {
    const t = tech();
    assert.ok(luminancia(t.tokens.cores.fundo) > 0.8, 'fundo claro');
    assert.ok(luminancia(t.tokens.cores.texto) < 0.02, 'texto grafite');
    assert.equal(t.tokens.textura, 'grade-sutil');
    assert.equal(t.tokens.icones, 'linha');
    assert.equal(t.camera_e_legenda.layout_padrao, 'dividida-grafico-em-cima');
  });

  it('os campos novos são opcionais: Creator e Editorial continuam válidos e sem eles', () => {
    for (const id of ['dinamico-creator', 'editorial']) {
      const e = ler(id);
      assert.deepEqual(validarEstilo(e), [], id);
      assert.equal(e.tokens.icones, undefined, id);
      assert.equal(e.camera_e_legenda.layout_padrao, undefined, id);
      assert.equal(vars(e).get('--textura'), 'nenhuma', id);
    }
    const ruim = tech() as unknown as { tokens: Record<string, unknown>; camera_e_legenda: Record<string, unknown> };
    ruim.tokens.icones = 'emoji';
    ruim.camera_e_legenda.layout_padrao = 'grade';
    assert.deepEqual(validarEstilo(ruim).map((p) => p.caminho).sort(), ['camera_e_legenda.layout_padrao', 'tokens.icones']);
  });

  it('contraste: grafite no branco, branco no acento, texto suave e acento legíveis nos cards', () => {
    const c = tech().tokens.cores;
    assert.ok(contraste(c.texto, c.superficie) >= 7);
    assert.ok(contraste(c.texto, c.fundo) >= 7);
    assert.ok(contraste(c.sobre_acento, c.acento) >= 3, 'branco sobre o laranja (tarja, botão)');
    assert.ok(contraste(c.texto_suave, c.superficie) >= 4.5);
    assert.ok(contraste(c.acento, c.superficie) >= 3, 'número em acento no card');
    // Legenda: branco na caixa grafite (opacidade 0,92 sobre qualquer vídeo continua escura).
    const leg = tech().camera_e_legenda.legenda;
    const pr = progressivaEfetiva(leg);
    assert.ok(contraste(c[leg.cor_inativa]!, c[pr.fundo]!) >= 7);
  });

  it('tokens resolvidos: legenda caixa-progressiva mono de uma linha, placa clara, tarja e movimento curto', () => {
    const e = vars(tech());
    assert.equal(e.get('--cor-fundo'), '#F2F1EE');
    assert.equal(e.get('--cor-acento'), '#D4552B');
    assert.match(e.get('--fonte-display')!, /^"Space Grotesk"/);
    assert.match(e.get('--fonte-corpo')!, /^"Inter"/);
    assert.match(e.get('--fonte-legenda')!, /^"JetBrains Mono"/);
    assert.equal(e.get('--textura'), 'grade-sutil');
    assert.equal(e.get('--destaque-estilo'), 'tarja');
    assert.equal(e.get('--contorno-titulo'), '0px');
    assert.equal(e.get('--reforco-texto-cor'), 'var(--cor-superficie)');
    assert.equal(e.get('--desfoque-entrada'), '0px');
    assert.equal(e.get('--duracao-entrada'), '220ms');
    assert.equal(e.get('--legenda-tipo'), 'caixa-progressiva');
    assert.equal(e.get('--legenda-max-linhas'), '1');
    assert.equal(e.get('--legenda-max-palavras'), '3');
    assert.equal(e.get('--legenda-caixa-fonte'), 'var(--fonte-legenda)');
    assert.equal(e.get('--legenda-caixa-caixa'), 'uppercase');
    assert.equal(e.get('--legenda-caixa-cor'), 'var(--cor-texto)');
    assert.equal(e.get('--legenda-cor-inativa'), 'var(--cor-superficie)');
    assert.equal(e.get('--legenda-caixa-raio'), 'var(--raio-pequeno)');
    assert.equal(e.get('--legenda-caixa-filete'), 'transparent');
    assert.equal(tipoLegenda(tech().camera_e_legenda.legenda), 'caixa-progressiva');
  });

  it('o CSS do Tech/Mono tem exatamente as variáveis de TOKENS.md, na mesma ordem', () => {
    const doc = [...readFileSync(join(PASTA_ESTILOS_BASE, 'TOKENS.md'), 'utf8').matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map((m) => m[1]!);
    const noCss = [...gerarCss(tech()).matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]!);
    assert.deepEqual(noCss, doc);
  });

  it('marca com outro acento e outra mono: as cores da legenda e da placa acompanham, o tipo fica', () => {
    const { estilo } = aplicarMarca(tech(), { cores: { acento: '#7C3AED' }, fontes: { legenda: { familia: 'IBM Plex Mono', pesos: [500, 600] } } });
    assert.deepEqual(validarEstilo(estilo), []);
    assert.equal(estilo.tokens.cores.sobre_acento, '#FFFFFF');
    // Peso 700 pedido pela legenda e pela caixa: vai para o mais perto que a fonte tem.
    assert.equal(estilo.camera_e_legenda.legenda.peso, 600);
    assert.equal(estilo.camera_e_legenda.legenda.progressiva!.peso, 600);
    assert.equal(tipoLegenda(estilo.camera_e_legenda.legenda), 'caixa-progressiva');
  });

  it('som: só climas e famílias de SFX do acervo do pacote, com cliques de interface', () => {
    const acervo = JSON.parse(readFileSync(join(RAIZ, 'pacote', 'som', 'catalogo.json'), 'utf8')) as { faixas: { clima: string | string[] }[]; sfx: { familia: string }[] };
    const s = tech().som;
    assert.ok(s.sfx.familias.includes('click-ui'));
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

describe('fontes do Tech/Mono (V03)', () => {
  it('pedidos: Space Grotesk, Inter e JetBrains Mono, sem itálico', () => {
    assert.deepEqual(fontesDoEstilo(tech()), [
      { familia: 'Space Grotesk', pesos: [500, 700] },
      { familia: 'Inter', pesos: [500, 700] },
      { familia: 'JetBrains Mono', pesos: [500, 700] },
    ]);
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
    const pedidos = fontesDoEstilo(tech());
    const r1 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r1.familias.map((f) => f.estado), ['baixada', 'baixada', 'baixada']);
    assert.ok(chamadas.every((u) => /^https:\/\/fonts\.(googleapis|gstatic)\.com\//.test(u)));
    const m = lerManifesto(pasta);
    for (const f of ['Space Grotesk', 'Inter', 'JetBrains Mono']) assert.equal(m.familias[f]?.licenca, 'OFL-1.1', f);
    const n = chamadas.length;
    const r2 = await baixarFontes(pedidos, { pasta, buscar });
    assert.deepEqual(r2.familias.map((f) => f.estado), ['ja-em-cache', 'ja-em-cache', 'ja-em-cache']);
    assert.equal(chamadas.length, n, 'segunda vez não acessa a rede');
    assert.deepEqual(facesEmCache(pedidos, pasta).faltando, []);
  });

  const cacheReal = join(pastaMotor(), 'cache', 'fontes');
  const temReal = existsSync(join(cacheReal, 'manifesto.json')) && !!lerManifesto(cacheReal).familias['JetBrains Mono'];
  it('cache real do motor: faces presentes, OFL, origem fonts.gstatic.com e SHA-256 conferem', { skip: temReal ? false : 'sem as fontes do Tech/Mono no cache do motor (rode `seueditor estilo fontes tech-mono`)' }, () => {
    const pedidos = fontesDoEstilo(tech());
    assert.deepEqual(facesEmCache(pedidos, cacheReal).faltando, []);
    const m = lerManifesto(cacheReal);
    for (const familia of ['Space Grotesk', 'JetBrains Mono']) {
      const fam = m.familias[familia]!;
      assert.equal(fam.licenca, 'OFL-1.1', familia);
      for (const f of fam.faces) {
        assert.match(f.url, /^https:\/\/fonts\.gstatic\.com\//, `${familia}: origem`);
        const sha = createHash('sha256').update(readFileSync(join(cacheReal, f.arquivo))).digest('hex');
        assert.equal(sha, f.sha256, `${familia} ${f.subconjunto}`);
      }
    }
  });
});

// ---------------------------------------------------------------- CLI

describe('seueditor estilo listar (V03)', () => {
  it('lista o Tech/Mono com o "quando usar"', () => {
    const r = spawnSync(process.execPath, [CLI, 'estilo', 'listar', '--json'], {
      encoding: 'utf8',
      env: { ...process.env, SEUEDITOR_PASTA: join(temp, 'pasta'), SEUEDITOR_MOTOR: join(temp, 'motor') },
    });
    assert.equal(r.status, 0, r.stderr);
    const env = JSON.parse(r.stdout) as { ok: boolean; dados: { estilos: { id: string; valido: boolean; quandoUsar: string }[] } };
    const e = env.dados.estilos.find((x) => x.id === 'tech-mono');
    assert.ok(e?.valido);
    assert.match(e!.quandoUsar, /tecnologia/);
    assert.deepEqual(['dinamico-creator', 'editorial', 'tech-mono'].filter((id) => env.dados.estilos.some((x) => x.id === id)).length, 3);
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
  if (!existsSync(join(cache, 'manifesto.json')) || facesEmCache(fontesDoEstilo(tech()), cache).faltando.length) return 'sem as fontes do Tech/Mono no cache do motor';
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
    familia: cs.fontFamily, caixa: cs.textTransform, cor: cs.color,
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
    familia: getComputedStyle(titulo).fontFamily, cor: getComputedStyle(titulo).color,
    tarja: tarja ? getComputedStyle(tarja).backgroundColor : null,
    corDestaque: rotulo ? getComputedStyle(rotulo).color : null,
    placa: reforco ? getComputedStyle(reforco).backgroundColor : null,
    placaVisivel: reforco ? getComputedStyle(reforco).display !== 'none' && parseFloat(getComputedStyle(reforco).opacity) > 0 : false,
  };
};
</script></body></html>`;

function falar(texto: string, inicio = 0.5, passo = 0.35): PalavraLegenda[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));
}

type EstadoLegenda = { progressiva: boolean; linhas: number; palavras: number; op: number[]; familia: string; caixa: string; cor: string; fundo: string; transborda: boolean };

describe('Tech/Mono no Chrome (V03): legenda em etiqueta mono e gancho', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  const marca = MARCAS.find((m) => m.id === 'tech-mono')!;
  const estilo = tech();
  const cfg = configDoEstilo(estilo, 30);
  const palavras = falar('Conecte o assistente ao seu canal e ele escreve o roteiro, edita o vídeo e responde os comentários por você.');
  const plano: PlanoLegenda = planejarLegenda({ palavras, duracaoS: 12, config: cfg });
  const fut = progressivaEfetiva(estilo.camera_e_legenda.legenda).opacidade_futura;
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  const bloco = (id: string) => readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8');

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-tech-mono-chrome-'));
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

  it('legenda: etiquetas de uma linha e até 3 palavras, JetBrains Mono em caixa alta, branco na caixa grafite, futuras apagadas', async () => {
    assert.equal(plano.tipo ?? 'caixa-progressiva', 'caixa-progressiva');
    assert.ok(plano.frases.length >= 5, `frases curtas (${plano.frases.length})`);
    await montar('legenda-palavra-ativa', { duracao_s: 12, inicio_s: 0, zona: 'terco-inferior' }, plano);
    for (const f of plano.frases) {
      const p = f.palavras[0]!;
      const e = await pagina.evaluate<EstadoLegenda>(`window.legenda('b', ${(p.quadro + 1) / 30})`);
      assert.ok(e.progressiva, `${f.id}: sem a caixa`);
      assert.equal(e.linhas, 1, `${f.id}: uma linha`);
      assert.ok(e.palavras <= 3, `${f.id}: ${e.palavras} palavras`);
      assert.match(e.familia, /^"?JetBrains Mono"?/);
      assert.equal(e.caixa, 'uppercase');
      assert.equal(e.cor, 'rgb(255, 255, 255)');
      assert.equal(e.fundo, 'rgb(22, 22, 26)');
      assert.equal(e.transborda, false, `${f.id}: o texto passou da caixa`);
      if (e.palavras > 1) assert.ok(Math.abs(e.op[e.palavras - 1]! - fut) < 0.01, `${f.id}: a última palavra ainda não dita devia estar apagada (${e.op})`);
    }
  });

  it('gancho: Space Grotesk grafite, destaque em tarja laranja com texto branco, sobre a placa clara', async () => {
    await montar('gancho-cinetico', { duracao_s: 2.4, inicio_s: 0, zona: 'terco-superior', texto: 'A IA já edita seu vídeo', destaque: 'edita', fundo: 'tarja' });
    const g = await pagina.evaluate<{ familia: string; cor: string; tarja: string; corDestaque: string; placa: string; placaVisivel: boolean }>(`window.gancho('b', 1.5)`);
    assert.match(g.familia, /^"?Space Grotesk"?/);
    assert.equal(g.cor, 'rgb(22, 22, 26)');
    assert.equal(g.tarja, 'rgb(212, 85, 43)');
    assert.equal(g.corDestaque, 'rgb(255, 255, 255)');
    assert.ok(g.placaVisivel, 'a placa de reforço aparece');
    assert.match(g.placa, /255, 255, 255|srgb 1 1 1/, `placa clara (${g.placa})`);
  });
});
