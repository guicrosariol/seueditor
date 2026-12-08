// Correções do T24 (terceira rodada), lacuna 3: o QA `texto-na-borda` confere, em todos os
// quadros, se o texto dos blocos com fundo próprio (`data-qa-card`, CONTRATO 2.7) fica dentro
// do card com folga. Parte pura (regra) e parte no Chrome do motor (os blocos de verdade, com
// o card de número contando quadro a quadro e o teste negativo com a correção revertida).

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION, type BlocoMotion } from '../pacote/scripts/catalogo.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { analisarTextoNaBorda, LIMIARES_QA, type CardMedido, type QuadroMedido } from '../pacote/scripts/qa.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const cat = lerCatalogoMotion();
const porId = new Map(cat.blocos.map((b) => [b.id, b]));
const html = (b: BlocoMotion) => readFileSync(join(PASTA_MOTION, b.caminho, 'bloco.html'), 'utf8');

const card = (texto: { x: number; w: number }, pad = 56): CardMedido => ({
  instancia: 'e08', bloco: 'card-numero', papel: 'card',
  card: { x: 100, y: 500, w: 800, h: 300 },
  texto: { x: texto.x, y: 540, w: texto.w, h: 200 },
  padding: { esq: pad, dir: pad, topo: 32, base: 32 },
});

describe('QA texto-na-borda (regra)', () => {
  it('aprova texto com folga e reprova o que passa de 50% do padding, com o pior quadro', () => {
    const ok: QuadroMedido[] = [{ q: 10, caixas: [], camera: null, cards: [card({ x: 156, w: 688 })] }];
    assert.equal(analisarTextoNaBorda(ok, 30)[0]!.estado, 'ok');
    // Folga de 10 px à direita no quadro 41 (mínimo 28) e de 20 px no 42.
    const ruim: QuadroMedido[] = [
      { q: 40, caixas: [], camera: null, cards: [card({ x: 156, w: 688 })] },
      { q: 41, caixas: [], camera: null, cards: [card({ x: 156, w: 734 })] },
      { q: 42, caixas: [], camera: null, cards: [card({ x: 156, w: 724 })] },
    ];
    const r = analisarTextoNaBorda(ruim, 30);
    assert.equal(r.length, 1);
    assert.equal(r[0]!.estado, 'falha');
    assert.equal(r[0]!.regra, 'texto-na-borda');
    assert.equal(r[0]!.instancia, 'e08');
    assert.equal(r[0]!.t, +(41 / 30).toFixed(3));
    assert.equal(r[0]!.medidas!.lado, 'direita');
    assert.equal(r[0]!.medidas!.quadros, 2);
    assert.equal(LIMIARES_QA.textoNaBordaFracaoPadding, 0.5);
  });

  it('sem card na medição: ok', () => {
    assert.equal(analisarTextoNaBorda([{ q: 0, caixas: [], camera: null }], 30)[0]!.estado, 'ok');
  });
});

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return 'sem HyperFrames (GSAP)';
  }
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.id = inst + '-host'; host.setAttribute('data-composition-id', inst + '-host'); host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
// Todos os quadros do bloco: as medidas de SeuEditor.qa.bordas(t), no formato do QA.
window.medir = function (inst, dur) {
  var out = [];
  for (var q = 0; q < Math.round(dur * 30); q++) {
    window.__timelines[inst].seek(q / 30 + 0.0005, false);
    out.push({ q: q, caixas: [], camera: null, cards: SeuEditor.qa.bordas(q / 30) });
  }
  return out;
};
</script></body></html>`;

describe('QA texto-na-borda nos blocos (Chrome do motor)', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-borda-'));
    gravarAssets(MARCAS[0]!, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  async function medir(texto: string, valores: Record<string, unknown>): Promise<QuadroMedido[]> {
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(texto)}, 'inst', ${JSON.stringify(valores)})`);
    assert.ok(ok);
    await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
    return pagina.evaluate<QuadroMedido[]>(`window.medir('inst', ${Number(valores.duracao_s)})`);
  }
  const exemplo = (b: BlocoMotion, dur: number, troca: Record<string, unknown> = {}) => {
    const v: Record<string, unknown> = { duracao_s: dur, inicio_s: 0, zona: b.zona_padrao === 'ancorado-rosto' ? 'ancorado-rosto' : 'terco-superior' };
    for (const [id, p] of Object.entries(b.parametros)) v[id] = Array.isArray(p.exemplo) ? p.exemplo.join('\n') : p.exemplo;
    return { ...v, ...troca };
  };

  it('blocos com fundo próprio marcados: o exemplo passa em todos os quadros (sem falso positivo)', async () => {
    const casos: [string, Record<string, unknown>][] = [
      ['card-numero', {}],
      ['card-numero', { valor: 68, prefixo: 'R$', sufixo: 'mil', rotulo: 'em 45 dias de obra' }],
      ['card-numero', { valor: 111111, prefixo: '', sufixo: '', rotulo: '' }],
      ['lista-progressiva', {}],
      ['antes-depois', {}],
      ['cta-arroba', { arroba: '@seueditor' }],
      ['gancho-cinetico', { fundo: 'tarja' }],
      ['enfase-palavra', { fundo: 'tarja' }],
    ];
    for (const [id, troca] of casos) {
      const b = porId.get(id)!;
      const qs = await medir(html(b), exemplo(b, 3, troca));
      const com = qs.filter((q) => q.cards?.length).length;
      assert.ok(com > 30, `${id}: só ${com} quadros com card medido`);
      const r = analisarTextoNaBorda(qs, 30);
      assert.equal(r[0]!.estado, 'ok', `${id} ${JSON.stringify(troca)}: ${r[0]!.mensagem}`);
    }
  });

  it('integração V21–V30: numero-gigante com tarja mede só os algarismos à vista (a fita que rola fica fora)', async () => {
    const b = porId.get('numero-gigante')!;
    for (const troca of [{ fundo: 'tarja' }, { fundo: 'tarja', valor: 987654, rotulo: 'pessoas' }]) {
      const qs = await medir(html(b), exemplo(b, 3, troca));
      assert.ok(qs.filter((q) => q.cards?.length).length > 30, JSON.stringify(troca));
      const r = analisarTextoNaBorda(qs, 30);
      assert.equal(r[0]!.estado, 'ok', `${JSON.stringify(troca)}: ${r[0]!.mensagem}`);
    }
  });

  it('negativo: com a correção do card de número revertida (largura medida só no valor final), o QA reprova no meio da contagem', async () => {
    const b = porId.get('card-numero')!;
    const atual = html(b);
    // A correção (commit 664bbe6) mede todos os textos da contagem; a versão antiga media só o valor final.
    const revertido = atual.replace('for (var i = 0; i < textos.length; i++) {', 'for (var i = textos.length - 1; i < textos.length; i++) {');
    assert.notEqual(revertido, atual, 'o trecho da correção mudou: atualize o teste');
    const v = exemplo(b, 3, { valor: 111111, prefixo: '', sufixo: '', rotulo: '' });
    assert.equal(analisarTextoNaBorda(await medir(atual, v), 30)[0]!.estado, 'ok');
    const r = analisarTextoNaBorda(await medir(revertido, v), 30);
    assert.equal(r[0]!.estado, 'falha', r[0]!.mensagem);
    // Durante a contagem (0,20 a 1,20 s), não no valor final.
    assert.ok(r[0]!.t! > 0.2 && r[0]!.t! < 1.2, `t = ${r[0]!.t}`);
    assert.match(String(r[0]!.medidas!.lado), /esquerda|direita/);
  });
});
