// Estilo Lousa (V29, educação): o JSON e os tokens, os 7 blocos exclusivos no catálogo, as regras
// da Lousa (conta errada recusada, escrita a giz sincronizada com a fala até 0,3 s, banca/ano só do
// roteiro, SFX nas marcas), o render `giz` das ilustrações (só quando o estilo pede) e, no Chrome
// do motor, os blocos montados de verdade: determinismo, a escrita palavra a palavra nas marcas e
// a conta errada que não aparece. A parte no Chrome é pulada sem o motor de desenvolvimento.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { ESTILOS_CONHECIDOS } from '../pacote/scripts/decupagem.ts';
import { gerarCss, luminancia, PASTA_ESTILOS_BASE, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { facesEmCache, fontesDoEstilo } from '../pacote/scripts/fontes.ts';
import { arquivoRender, codigoIlustracao, ilustracaoPorId } from '../pacote/scripts/ilustracoes.ts';
import {
  analisarLousa,
  ATRASO_MAX_ESCRITA_S,
  atrasosEscrita,
  BLOCOS_LOUSA,
  conferirConta,
  janelasEscrita,
  marcasEscrita,
  preencherMarcasLousa,
  problemasLousa,
  questaoSemFonte,
  sfxLousa,
} from '../pacote/scripts/lousa.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { caminhoGsap, catalogo, gravarAssets, RAIZ, valoresExemplo, type Marca } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const ler = (id: string): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, `${id}.json`), 'utf8')) as Estilo;
const lousa = (): Estilo => ler('lousa');
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
/** Fala sintética: palavras com tempos absolutos (s). */
const falar = (texto: string, inicio: number, passo = 0.42) =>
  texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.85 }));

// ---------------------------------------------------------------- estilo

describe('estilo Lousa (V29): JSON e tokens', () => {
  it('valida no schema; paleta de lousa verde com giz amarelo e rosa; fontes de giz e legenda Lexend', () => {
    const e = lousa();
    assert.deepEqual(validarEstilo(e), []);
    assert.equal(e.id, 'lousa');
    const c = e.tokens.cores as Record<string, string>;
    assert.equal(c.fundo, '#2E4A3B');
    assert.equal(c.acento, '#F4D35E');
    assert.equal(c.acento_2, '#F28CA0');
    assert.equal(c.texto, '#F2F0E6');
    assert.ok(contraste(c.texto!, c.fundo!) >= 7, 'giz branco na lousa');
    assert.ok(contraste(c.acento!, c.fundo!) >= 4.5, 'giz amarelo na lousa');
    assert.equal(e.tokens.fontes.display.familia, 'Cabin Sketch');
    assert.equal(e.tokens.fontes.corpo.familia, 'Patrick Hand');
    assert.equal(e.tokens.fontes.legenda.familia, 'Lexend');
    const leg = e.camera_e_legenda.legenda as unknown as Record<string, unknown>;
    assert.equal(leg.tamanho_px, 54);
    assert.equal(e.camera_e_legenda.layout_padrao, 'dividida-grafico-em-cima');
  });

  it('contrato V20 ligado: textura quadro-giz, ornamento giz, texto a giz, moldura de madeira e render giz das ilustrações', () => {
    const e = lousa();
    const t = e.tokens as unknown as Record<string, any>;
    assert.equal(t.textura, 'quadro-giz');
    assert.equal(t.ornamento, 'giz');
    assert.equal(t.tipografia.textura_texto, 'giz');
    assert.equal(t.moldura, 'madeira');
    assert.equal(t.ilustracoes.render, 'giz');
    const v = vars(e);
    assert.equal(v.get('--textura-texto'), 'giz');
    assert.equal(v.get('--moldura'), 'madeira');
  });

  it('os outros estilos continuam com as ilustrações chapadas e sem texto a giz', () => {
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) {
      assert.equal(arquivoRender(ler(id).tokens.ilustracoes?.render), null, id);
      assert.notEqual(vars(ler(id)).get('--textura-texto'), 'giz', id);
    }
  });

  it('o render giz tem arquivo próprio (motion/ilustracoes/render-giz.js)', () => {
    assert.equal(arquivoRender('giz'), 'render-giz.js');
  });

  it('a Lousa é um estilo conhecido do plano (afinidade dos blocos)', () => {
    assert.ok(ESTILOS_CONHECIDOS.includes('lousa'));
  });
});

// ---------------------------------------------------------------- catálogo

describe('blocos exclusivos da Lousa (V29) no catálogo', () => {
  it('os 7 blocos estão no fim do catálogo, só para a Lousa, com bloco.html', () => {
    const cat = catalogo();
    const ids = cat.blocos.map((b) => b.id);
    // Juntos, depois dos blocos de antes (integração: os de outros estilos de nicho podem vir depois).
    const pos = ids.indexOf(BLOCOS_LOUSA[0]);
    assert.deepEqual(ids.slice(pos, pos + BLOCOS_LOUSA.length), [...BLOCOS_LOUSA]);
    assert.ok(pos > ids.indexOf('assinatura-profissional'));
    for (const id of BLOCOS_LOUSA) {
      const b = cat.blocos.find((x) => x.id === id)!;
      assert.equal(b.estilo_origem, 'lousa', id);
      assert.ok(existsSync(join(PASTA_MOTION, b.caminho, 'bloco.html')), id);
    }
    assert.equal(cat.blocos.find((b) => b.id === 'apagador')!.funcao, 'transicao');
  });
});

// ---------------------------------------------------------------- regras

describe('regras da Lousa (V29)', () => {
  it('conta-armada: confere passo a passo e recusa a conta errada (conta-incorreta)', () => {
    assert.equal(conferirConta(['3x + 5 = 20', '3x = 15', 'x = 5']).codigo, 'conta-ok');
    const r = conferirConta(['3x + 5 = 20', '3x = 15', 'x = 6']);
    assert.equal(r.ok, false);
    assert.equal(r.codigo, 'conta-incorreta');
    assert.equal(conferirConta(['128', '+47', '175'], { armada: true, operacao: 'soma' }).ok, true);
    assert.equal(conferirConta(['128', '+47', '176'], { armada: true, operacao: 'soma' }).codigo, 'conta-incorreta');
    assert.equal(conferirConta(['1,5 + 2,5 = 4']).ok, true, 'vírgula decimal brasileira');
  });

  it('o plano com conta errada é recusado; o certo passa', () => {
    const ev = { id: 'e1', bloco: 'conta-armada', inicio: 1, fim: 4, parametros: { passos: ['2 + 2 = 5'] } };
    const p = problemasLousa(ev, 'eventos[0]');
    assert.equal(p.problemas.length, 1);
    assert.match(p.problemas[0]!.mensagem, /^conta-incorreta:/);
    assert.equal(problemasLousa({ ...ev, parametros: { passos: ['2 + 2 = 4'] } }, 'eventos[0]').problemas.length, 0);
  });

  it(`escrita-giz: cada palavra dita termina até ${ATRASO_MAX_ESCRITA_S} s depois do fim da palavra falada`, () => {
    const inicio = 10;
    const fala = falar('a crase é a mais a', inicio + 0.3, 0.32);
    const palavras = ['Crase', '=', 'a', '+', 'a'];
    const j = marcasEscrita(palavras, fala, inicio, 3.0);
    const atrasos = atrasosEscrita(palavras, j, fala, inicio);
    assert.ok(atrasos.some((x) => x !== null), 'casou com a fala');
    for (const a of atrasos) if (a !== null) assert.ok(a <= ATRASO_MAX_ESCRITA_S + 1e-9, `atraso ${a}`);
    // Janelas em ordem, dentro do bloco, mínimo de 2 quadros.
    for (let i = 0; i < j.length; i++) {
      assert.ok(j[i]![1] - j[i]![0] >= 2 / 30 - 1e-9);
      assert.ok(j[i]![1] <= 3.0);
      if (i) assert.ok(j[i]![0] >= j[i - 1]![1] - 1e-9);
    }
    // Fala rápida demais: ainda assim no máximo 0,3 s de atraso.
    const rapida = falar('equação do segundo grau', inicio + 0.25, 0.12);
    const pr = ['Equação', 'do', '2º', 'grau'];
    for (const a of atrasosEscrita(pr, marcasEscrita(pr, rapida, inicio, 2.4), rapida, inicio)) if (a !== null) assert.ok(a <= ATRASO_MAX_ESCRITA_S + 1e-9, `rápida: ${a}`);
    // Sem fala: ritmo de ~12 caracteres por segundo.
    const s = janelasEscrita(['Crase'], 0.2, 5);
    assert.ok(Math.abs(s[0]![1] - s[0]![0] - 5 / 12) < 0.04);
  });

  it('o compor preenche as marcas da escrita a partir da transcrição; o QA mede a sincronia', () => {
    const fala = falar('olha a crase aqui', 2.0, 0.4);
    const ev = { id: 'g1', bloco: 'escrita-giz', quadros: [60, 150] as const, parametros: { texto: 'crase' } as Record<string, unknown> };
    const m = preencherMarcasLousa(ev, fala);
    assert.ok(m && typeof m.marcas === 'string');
    const itens = analisarLousa([{ ...ev, parametros: { ...ev.parametros, ...m } }], fala);
    const sinc = itens.find((x) => x.id === 'escrita-giz-sincronia');
    assert.ok(sinc, 'item de sincronia');
    assert.notEqual(sinc!.estado, 'falha');
    // Marcas atrasadas de propósito: falha.
    const ruim = analisarLousa([{ ...ev, parametros: { texto: 'crase', marcas: '2.0 2.9' } }], fala).find((x) => x.id === 'escrita-giz-sincronia');
    assert.equal(ruim!.estado, 'falha');
  });

  it('questao-sem-fonte: banca e ano só quando estão na fala', () => {
    assert.deepEqual(questaoSemFonte({ banca: 'FGV', ano: '2023' }, 'essa caiu na FGV em 2023'), []);
    assert.deepEqual(questaoSemFonte({ banca: 'FGV', ano: '2023' }, 'essa questão é clássica'), ['banca', 'ano']);
    assert.deepEqual(questaoSemFonte({}, 'qualquer coisa'), []);
    const p = problemasLousa({ id: 'q', bloco: 'questao-prova', inicio: 0, fim: 4, fala: 'qual frase usa a crase?', parametros: { banca: 'Cespe', ano: '2019' } }, 'eventos[1]');
    assert.equal(p.problemas.length, 0, 'aviso, não recusa');
    assert.equal(p.avisos[0]?.codigo, 'questao-sem-fonte');
  });

  it('SFX nas marcas, só com famílias do acervo atual (giz e apagador dependem do acervo)', () => {
    const s = sfxLousa('escrita-giz', { marcas: '0.2 0.6\n0.7 0.9\n1.4 1.8' }, 3)!;
    assert.ok(s.length >= 2);
    assert.equal(s[0]!.familia, 'swoosh-texto');
    assert.equal(s.at(-1)!.familia, 'tick-sutil');
    const q = sfxLousa('questao-prova', { alternativas: ['a', 'b', 'c'], marcas: '0.5\n1.0\n1.5\n2.6' }, 4)!;
    assert.ok(q.some((x) => x.familia === 'ding-positivo' && Math.abs(x.t - 2.6) < 0.04));
    assert.equal(sfxLousa('selo-cai-na-prova', { texto: 'PEGADINHA' }, 2)![0]!.familia, 'erro-seco');
    assert.equal(sfxLousa('selo-cai-na-prova', { texto: 'CAI NA PROVA' }, 2), null, 'fica o SFX do catálogo');
    assert.equal(sfxLousa('card-numero', {}, 2), null);
    const familias = new Set(['swoosh-texto', 'tick-sutil', 'ding-positivo', 'erro-seco', 'papel', 'impacto-grave']);
    for (const b of catalogo().blocos.filter((x) => (BLOCOS_LOUSA as readonly string[]).includes(x.id))) for (const x of b.sfx) assert.ok(familias.has(x.familia), `${b.id}: ${x.familia}`);
  });
});

// ---------------------------------------------------------------- ilustrações

describe('ilustrações de aula e render giz (V29)', () => {
  it('globo, célula e eixo-gráfico estão no catálogo das ilustrações e valem na Lousa', () => {
    for (const id of ['globo', 'celula', 'eixo-grafico']) {
      const il = ilustracaoPorId(id);
      assert.ok(il, id);
      assert.equal(il!.estilos, undefined, id); // sem filtro por estilo
    }
  });

  it('o código colado na cena traz o render giz só quando o estilo pede (B.registrarRender, integração)', () => {
    const cod = codigoIlustracao('globo', 'giz');
    assert.match(cod, /B\.registrarRender\('giz'/);
    assert.match(cod, /B\.usarRender\("giz"\)/);
    assert.doesNotMatch(codigoIlustracao('globo'), /registrarRender\('giz'/);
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
  if (!existsSync(join(cache, 'manifesto.json')) || facesEmCache(fontesDoEstilo(lousa()), cache).faltando.length) return 'sem as fontes da Lousa no cache do motor (rode `seueditor estilo fontes lousa`)';
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#556}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.__erros = [];
window.addEventListener('error', function (e) { window.__erros.push(String(e.message)); });
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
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
</script></body></html>`;

describe('blocos da Lousa no Chrome (V29)', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  const marca: Marca = { id: 'lousa', nome: 'Lousa', perfil: null, estilo: 'lousa' };
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  const html = (id: string) => readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8');

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-lousa-chrome-'));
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

  async function montar(id: string, extra: Record<string, unknown> = {}): Promise<void> {
    const b = catalogo().blocos.find((x) => x.id === id)!;
    const v = valoresExemplo(b, { duracao_s: 3.6, inicio_s: 0, zona: b.zona_padrao, ...extra });
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(html(id))}, 'b', ${JSON.stringify(v)})`);
    assert.ok(ok, `${id}: o bloco não registrou a timeline (${await pagina.evaluate('JSON.stringify(window.__erros)')})`);
    await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
  }
  /**
   * Estado do quadro no instante t: o DOM inteiro (estilos em linha, atributos do SVG) e o estilo
   * calculado do que anima. Compara-se o estado, não os pixels: o Chrome pode variar 1 nível de cor
   * no antisserrilhado do filtro de giz conforme o histórico de pintura, com o mesmo DOM.
   */
  async function foto(t: number): Promise<string> {
    const estado = await pagina.evaluate<string>(`window.__timelines.b.seek(${t}, false); document.getElementById('main').outerHTML + Array.prototype.map.call(document.querySelectorAll('#main *'), function (e) { var c = getComputedStyle(e); return c.opacity + c.clipPath + c.transform + c.visibility + c.display; }).join(';')`);
    return createHash('sha256').update(estado).digest('hex');
  }

  it('os 7 blocos montam sem erro e são determinísticos (mesmo instante, mesmo estado, em qualquer ordem de busca)', async () => {
    for (const id of BLOCOS_LOUSA) {
      await montar(id, id === 'apagador' ? { duracao_s: 1.2 } : {});
      const ts = id === 'apagador' ? [0.3, 0.7] : [0.12, 1.5];
      const a = [await foto(ts[0]!), await foto(ts[1]!)];
      const b = [await foto(ts[0]!), await foto(ts[1]!)];
      assert.deepEqual(b, a, id);
      assert.notEqual(a[0], a[1], `${id}: anima`);
      assert.deepEqual(await pagina.evaluate('window.__erros'), [], id);
    }
  });

  it('escrita-giz: cada palavra aparece na sua marca (nem antes, toda depois)', async () => {
    await montar('escrita-giz', { texto: 'Crase = a + a', marcas: '0.3 0.8\n1.0 1.1\n1.4 1.6\n1.8 1.9\n2.2 2.4' });
    const clip = (t: number) => pagina.evaluate<string[]>(`window.__timelines.b.seek(${t}, false); Array.prototype.map.call(document.querySelectorAll('#b .se-giz-palavra'), function (p) { return getComputedStyle(p).clipPath + '|' + getComputedStyle(p).opacity; })`);
    const antes = await clip(0.25);
    const meio = await clip(1.2);
    const fim = await clip(3.0);
    assert.equal(antes.length, 5);
    assert.ok(antes.every((c) => /\|0$/.test(c) || /104%/.test(c)), `nada escrito antes: ${antes}`);
    assert.ok(!/104%/.test(meio[0]!) && !/\|0$/.test(meio[0]!), `1ª palavra escrita em 1,2 s: ${meio[0]}`);
    assert.ok(/\|0$/.test(meio[4]!) || /104%/.test(meio[4]!), `última ainda não: ${meio[4]}`);
    assert.ok(fim.every((c) => !/104%/.test(c) && !/\|0$/.test(c)), `tudo escrito no fim: ${fim}`);
  });

  it('conta-armada errada não aparece na tela e avisa conta-incorreta', async () => {
    await montar('conta-armada', { passos: '2 + 2 = 5', armada: false });
    const r = await pagina.evaluate<{ avisos: { codigo: string }[]; visivel: boolean }>(`window.__timelines.b.seek(2, false); ({ avisos: SeuEditor.qa.avisos(), visivel: (function () { var q = document.getElementById('b-quadro'); var r = q.getBoundingClientRect(); return r.width > 0 && r.height > 0; })() })`);
    assert.ok(r.avisos.some((a) => a.codigo === 'conta-incorreta'), JSON.stringify(r.avisos));
    assert.equal(r.visivel, false);
  });
});
