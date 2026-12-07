// Interfaces recriadas (V08), no Chrome do motor: cada interface (e as variantes de blocos que
// já existiam) cabe na área livre dos layouts do V05 (`metade-inferior`, `metade-superior`,
// `janela`) com os textos de exemplo e no limite, sem texto transbordando; e a digitação do
// prompt e do comentário acontece nos instantes do contrato (nada antes de 0,6 s, tudo visível
// quando a digitação termina). Pulado sem o Chrome e o HyperFrames do motor de desenvolvimento.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION, type BlocoMotion } from '../pacote/scripts/catalogo.ts';
import { variaveisCss } from '../pacote/scripts/estilo.ts';
import { estadoDoLayout } from '../pacote/scripts/layout.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { estiloDaMarca, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return 'sem Chrome no motor';
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();
const PULAR = FALTA ? `${FALTA}. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.` : false;

const cat = lerCatalogoMotion();
const porId = new Map(cat.blocos.map((b) => [b.id, b]));
const html = (b: BlocoMotion) => readFileSync(join(PASTA_MOTION, b.caminho, 'bloco.html'), 'utf8');

/** Interfaces do V08 e as variantes (parâmetros além do exemplo do catálogo). */
const CASOS: { id: string; bloco: string; extra?: Record<string, unknown>; dur: number }[] = [
  { id: 'prompt-digitando', bloco: 'prompt-digitando', dur: 3.6 },
  { id: 'comentario-cta', bloco: 'comentario-cta', dur: 3.2 },
  { id: 'notificacao', bloco: 'notificacao', dur: 2.6 },
  { id: 'notificacao (mensagem)', bloco: 'notificacao', extra: { variante: 'mensagem' }, dur: 2.6 },
  { id: 'card-app', bloco: 'card-app', dur: 2.4 },
  { id: 'card-app (riscar-e-tirar)', bloco: 'card-app', extra: { risco: 'riscar-e-tirar' }, dur: 2.4 },
  { id: 'timeline-editor', bloco: 'timeline-editor', dur: 3.0 },
  { id: 'cursor-clique', bloco: 'cursor-clique', extra: { botao_depois: 'Instalado' }, dur: 2.0 },
  { id: 'menu-lateral', bloco: 'menu-lateral', dur: 2.4 },
  { id: 'lista de checagem', bloco: 'lista-progressiva', extra: { marcador: 'check' }, dur: 3.0 },
  { id: 'perfil + seguir', bloco: 'cta-arroba', extra: { botao_depois: 'SEGUINDO' }, dur: 2.4 },
];

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores, layout) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorLayout = layout;
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else main.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; main.appendChild(s); });
  return !!window.__timelines[inst];
};
window.caixas = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  return SeuEditor.qa.caixas(t).map(function (c) { return { papel: c.papel, x: c.x, y: c.y, w: c.w, h: c.h }; });
};
window.transborda = function (inst) {
  var raiz = document.getElementById(inst);
  return Array.prototype.slice.call(raiz.querySelectorAll('*')).filter(function (e) {
    var temTexto = Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    if (!temTexto || getComputedStyle(e).display === 'none') return false;
    return e.scrollWidth > e.clientWidth + 2;
  }).map(function (e) { return e.id + ' ' + e.scrollWidth + ' > ' + e.clientWidth; });
};
// Quantos caracteres da digitação estão visíveis no instante t (spans com opacidade 1 no elemento <inst>-<suf>).
window.digitados = function (inst, suf, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var el = document.getElementById(inst + '-' + suf);
  return Array.prototype.filter.call(el.querySelectorAll('span'), function (s) { return s.textContent && getComputedStyle(s).opacity === '1'; }).length;
};
</script></body></html>`;

function valores(b: BlocoMotion, dur: number, zona: string, troca: Record<string, unknown> = {}): Record<string, unknown> {
  const v: Record<string, unknown> = { duracao_s: dur, inicio_s: 0, zona };
  for (const [id, p] of Object.entries(b.parametros)) v[id] = Array.isArray(p.exemplo) ? p.exemplo.join('\n') : p.exemplo;
  return { ...v, ...troca };
}

/** Textos no limite: palavras largas até max_chars (o pior caso de largura). */
function noLimite(b: BlocoMotion): Record<string, unknown> {
  const t: Record<string, unknown> = {};
  const largo = (n: number) => Array.from({ length: n }, (_, i) => ((i + 1) % 7 === 0 ? ' ' : 'M')).join('').trimEnd().padEnd(n, 'M');
  for (const [id, p] of Object.entries(b.parametros)) {
    if (p.tipo === 'string') t[id] = largo(p.max_chars!);
    if (p.tipo === 'string_list') t[id] = Array.from({ length: p.max_itens! }, () => largo(p.max_chars!)).join('\n');
  }
  return t;
}

for (const marca of [MARCAS.find((m) => m.id === 'creator')!, MARCAS.find((m) => m.id === 'pop-cor')!]) {
  describe(`interfaces recriadas (V08) no Chrome do motor: ${marca.nome}`, { skip: PULAR }, () => {
    let pasta: string;
    let nav: NavegadorChrome;
    let pagina: PaginaChrome;
    const tk = new Map(variaveisCss(estiloDaMarca(marca).estilo).map((x) => [x.nome, x.valor]));

    before(async () => {
      pasta = mkdtempSync(join(tmpdir(), 'seueditor-interfaces-'));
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

    async function montar(b: BlocoMotion, v: Record<string, unknown>, layout: unknown = null): Promise<void> {
      const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(html(b))}, 'inst', ${JSON.stringify(v)}, ${JSON.stringify(layout)})`);
      assert.ok(ok, `${b.id}: o bloco não registrou a timeline`);
      await pagina.evaluate('document.fonts.ready.then(() => true)');
    }

    it('cabem na área livre dos layouts (metade-inferior, metade-superior, janela), com o exemplo e no limite', async () => {
      for (const nome of ['metade-inferior', 'metade-superior', 'janela']) {
        const est = estadoDoLayout({ inicio: 0, fim: 10, layout: nome } as never, tk as never, null);
        const livre = est.areaLivre!;
        assert.ok(livre, `${nome}: sem área livre`);
        const layout = { segmentos: [{ q0: 0, q1: 100000, estado: est }] };
        for (const caso of CASOS) {
          const b = porId.get(caso.bloco)!;
          for (const [rotulo, troca] of [['exemplo', {}], ['no limite', noLimite(b)]] as const) {
            await montar(b, valores(b, caso.dur, 'area-livre', { ...troca, ...caso.extra }), layout);
            const sobra = await pagina.evaluate<string[]>(`window.transborda('inst')`);
            assert.deepEqual(sobra, [], `${caso.id} (${nome}, ${rotulo}): texto não coube`);
            for (const t of [1.6, caso.dur - 0.3]) {
              const cx = await pagina.evaluate<{ papel: string; x: number; y: number; w: number; h: number }[]>(`window.caixas('inst', ${t})`);
              assert.ok(cx.length > 0, `${caso.id} (${nome}, ${rotulo}): nenhuma caixa de QA em ${t} s`);
              for (const c of cx) {
                const onde = `${caso.id} (${nome}, ${rotulo}, ${t.toFixed(2)} s, ${c.papel}): ${JSON.stringify([c.x, c.y, c.w, c.h].map(Math.round))} fora de ${JSON.stringify(livre)}`;
                assert.ok(c.x >= livre.x - 2 && c.x + c.w <= livre.x + livre.w + 2, onde);
                assert.ok(c.y >= livre.y - 2 && c.y + c.h <= livre.y + livre.h + 2, onde);
              }
            }
          }
        }
      }
    });

    it('digitação: nada antes de 0,6 s e o texto inteiro quando a digitação termina', async () => {
      const prompt = porId.get('prompt-digitando')!;
      const dur = 3.6;
      await montar(prompt, valores(prompt, dur, 'terco-superior'));
      const total = Array.from(String(prompt.parametros.texto!.exemplo)).length;
      assert.equal(await pagina.evaluate<number>(`window.digitados('inst', 'texto', 0.5)`), 0, 'prompt: caractere antes de 0,6 s');
      const meio = await pagina.evaluate<number>(`window.digitados('inst', 'texto', ${(0.6 + dur - 0.8) / 2})`);
      assert.ok(meio > 0 && meio < total, `prompt: no meio da digitação, ${meio} de ${total}`);
      assert.equal(await pagina.evaluate<number>(`window.digitados('inst', 'texto', ${dur - 0.8 + 1 / 30})`), total, 'prompt: texto incompleto no fim da digitação');

      const coment = porId.get('comentario-cta')!;
      await montar(coment, valores(coment, 3.2, 'terco-superior'));
      const palavra = Array.from(String(coment.parametros.palavra!.exemplo)).length;
      assert.equal(await pagina.evaluate<number>(`window.digitados('inst', 'digitada', 0.5)`), 0, 'comentário: caractere antes de 0,6 s');
      assert.equal(await pagina.evaluate<number>(`window.digitados('inst', 'digitada', 1.2)`), palavra, 'comentário: palavra incompleta antes do envio');
    });
  });
}
