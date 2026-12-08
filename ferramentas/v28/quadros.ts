// Folhas de quadros dos blocos do V28 (Planta Baixa), sem render: monta um bloco no Chrome do motor
// sobre um quadro do vídeo da prova, posiciona a timeline em alguns instantes e fotografa. Serve para
// a autocrítica visual dos blocos novos e para medir o custo (tempo de montagem e de seek).
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v28/quadros.ts \
//     --bloco planta-desenhando [--valores '{"etapas":"..."}'] [--dur 8] [--instantes 0.2,1,2,4] \
//     [--zona terco-superior] [--estilo planta-baixa] [--video <mp4>] [--t0 5] [--saida <png>]
// Saída: <saida> (os quadros lado a lado, 360×640 cada) e, ao lado, <saida>.json (transbordas, caixas, custo).

import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { lerCatalogoMotion } from '../../pacote/scripts/catalogo.ts';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { gravarAssets, htmlDoBloco, RAIZ, valoresExemplo } from '../vitrine/montagem.ts';

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}
#cam{position:absolute;left:0;top:0;width:1080px;height:1920px;background:#777 center/cover no-repeat}</style></head>
<body><div id="main" data-composition-id="main"><div id="cam" data-seueditor-camera></div></div>
<script>
window.montar = function (html, inst, valores) {
  var main = document.getElementById('main');
  window.__timelines = {};
  var t = document.createElement('template'); t.innerHTML = html;
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) { if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true)); });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
window.transborda = function (inst) {
  var raiz = document.getElementById(inst);
  return Array.prototype.slice.call(raiz.querySelectorAll('*')).filter(function (e) {
    var temTexto = Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    if (!temTexto || getComputedStyle(e).display === 'none' || e.namespaceURI !== 'http://www.w3.org/1999/xhtml') return false;
    return e.scrollWidth > e.clientWidth + 2;
  }).map(function (e) { return e.id + '.' + e.className + ' ' + e.scrollWidth + ' > ' + e.clientWidth; });
};
// Correção visual 2: texto cuja caixa (Range) sai do card/tarja em que mora (fundo ou borda visível).
window.foraDaCaixa = function (inst) {
  var raiz = document.getElementById(inst), out = [];
  Array.prototype.forEach.call(raiz.querySelectorAll('*'), function (e) {
    var nos = Array.prototype.filter.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    if (!nos.length) return;
    var o = 1;
    for (var a = e; a && a.nodeType === 1; a = a.parentElement) { var c0 = getComputedStyle(a); if (c0.display === 'none' || c0.visibility === 'hidden') { o = 0; break; } o *= parseFloat(c0.opacity); }
    if (o < 0.5) return;
    var pai = null;
    for (var p = e; p && p !== raiz; p = p.parentElement) {
      if (!p.hasAttribute('data-qa-card') && !p.hasAttribute('data-qa-caixa')) continue;
      var papel = p.getAttribute('data-qa-caixa') || 'card';
      if (papel === 'tela-cheia' || papel === 'texto' || papel === 'legenda') continue;
      var cs = getComputedStyle(p), m = /rgba?\(([^)]+)\)/.exec(cs.backgroundColor), al = m ? (m[1].split(/[ ,\/]+/).length >= 4 ? parseFloat(m[1].split(/[ ,\/]+/)[3]) : 1) : 0;
      if (al >= 0.5 || parseFloat(cs.borderLeftWidth) > 0) { pai = p; break; }
    }
    if (!pai) return;
    var x0 = Infinity, x1 = -Infinity;
    nos.forEach(function (t) { var rg = document.createRange(); rg.selectNodeContents(t); var r = rg.getBoundingClientRect(); if (r.width > 0) { x0 = Math.min(x0, r.left); x1 = Math.max(x1, r.right); } });
    var pr = pai.getBoundingClientRect();
    var ex = Math.max(pr.left - x0, x1 - pr.right);
    if (ex > 2) out.push((e.id || e.className) + ' ' + Math.round(ex) + ' px');
  });
  return out;
};
</script></body></html>`;

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  if (r.codigo !== 0) throw new Error(r.stderr);
}

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      bloco: { type: 'string' },
      valores: { type: 'string', default: '{}' },
      dur: { type: 'string', default: '' },
      instantes: { type: 'string', default: '' },
      zona: { type: 'string', default: '' },
      estilo: { type: 'string', default: 'planta-baixa' },
      video: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v28', 'se', 'projetos', '2026-12-08-prova-planta', 'normalizados', 'clipe-01.mp4') },
      t0: { type: 'string', default: '5' },
      saida: { type: 'string', default: '' },
    },
  });
  const b = lerCatalogoMotion().blocos.find((x) => x.id === values.bloco);
  if (!b) throw new Error(`bloco desconhecido: ${values.bloco}`);
  const dur = Number(values.dur || b.duracao_recomendada_s[1]);
  const instantes = values.instantes ? values.instantes.split(',').map(Number) : [0.1, 0.5, 1, 2, 3, dur * 0.7, dur - 0.4];
  const saida = values.saida || join(RAIZ, 'testes', 'saidas', 'v28', 'quadros', `${b.id}.png`);
  mkdirSync(dirname(saida), { recursive: true });
  const temp = mkdtempSync(join(tmpdir(), 'v28-quadros-'));
  try {
    gravarAssets({ id: values.estilo!, nome: values.estilo!, perfil: null, estilo: values.estilo! }, join(temp, 'assets'));
    writeFileSync(join(temp, 'pagina.html'), PAGINA);
    const fundo = join(temp, 'fundo.png');
    if (existsSync(values.video!)) await ffmpeg(['-ss', values.t0!, '-i', values.video!, '-frames:v', '1', fundo]);
    const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    const fotos: string[] = [];
    const medidas: Record<string, unknown> = {};
    try {
      const p = await nav.newPage();
      await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
      await p.goto(pathToFileURL(join(temp, 'pagina.html')).href, { waitUntil: 'load' });
      if (existsSync(fundo)) await p.evaluate(`document.getElementById('cam').style.backgroundImage = 'url(${pathToFileURL(fundo).href})'; 0`);
      const v: Record<string, unknown> = { ...valoresExemplo(b), duracao_s: dur, inicio_s: 0, zona: values.zona || b.zona_padrao, ...(JSON.parse(values.valores!) as Record<string, unknown>) };
      for (const [k, x] of Object.entries(v)) if (Array.isArray(x)) v[k] = x.join('\n');
      const t0 = performance.now();
      const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(htmlDoBloco(b, 'inst'))}, 'inst', ${JSON.stringify(v)})`);
      if (!ok) throw new Error('o bloco não registrou a timeline');
      await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
      medidas.montagemMs = Math.round(performance.now() - t0);
      medidas.transborda = await p.evaluate('window.transborda("inst")');
      const seeks: number[] = [];
      for (const [i, t] of instantes.entries()) {
        const s0 = performance.now();
        await p.evaluate(`window.__timelines.inst.seek(${t + 0.0005}, false); 0`);
        seeks.push(performance.now() - s0);
        const fora = await p.evaluate<string[]>('window.foraDaCaixa("inst")');
        if (fora.length) medidas[`fora@${t}`] = fora;
        medidas[`caixas@${t}`] = await p.evaluate(`SeuEditor.qa.caixas(${t}).map(function (c) { return [c.papel, Math.round(c.x), Math.round(c.y), Math.round(c.w), Math.round(c.h), +c.opacidade.toFixed(2)]; })`);
        const bruto = join(temp, `b${i}.png`);
        await p.screenshot({ path: bruto, clip: { x: 0, y: 0, width: 1080, height: 1920 } });
        const f = join(temp, `f${i}.png`);
        await ffmpeg(['-i', bruto, '-vf', `scale=360:640,drawtext=text='${t.toFixed(2)}s':x=8:y=8:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6`, f]);
        fotos.push(f);
      }
      medidas.seekMedioMs = Math.round(seeks.reduce((a, x) => a + x, 0) / seeks.length);
      medidas.erros = await p.evaluate('JSON.stringify(SeuEditor.qa.avisos())');
    } finally {
      await nav.close();
    }
    if (fotos.length === 1) await ffmpeg(['-i', fotos[0]!, saida]);
    else await ffmpeg([...fotos.flatMap((f) => ['-i', f]), '-filter_complex', `${fotos.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${fotos.length}`, saida]);
    writeFileSync(`${saida}.json`, JSON.stringify(medidas, null, 1));
    console.log(saida, JSON.stringify({ transborda: medidas.transborda, fora: Object.fromEntries(Object.entries(medidas).filter(([k]) => k.startsWith('fora@'))), montagemMs: medidas.montagemMs, seekMedioMs: medidas.seekMedioMs }));
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}

await principal();
