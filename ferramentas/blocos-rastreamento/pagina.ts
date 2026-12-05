// Página de medida dos blocos com rastreamento (T15), usada pela ferramenta
// (blocos-rastreamento.ts) e pelo teste (testes/blocos-rastreamento.test.ts).
//
// Monta um bloco como o HyperFrames monta (template, `__BLOCO__` trocado pelo id
// da instância, variáveis por instância em getVariables()), com o rosto da
// edição em window.__seueditorRosto e, opcionalmente, um recorte da pessoa
// (data-seueditor-pessoa) para os blocos de máscara. Precisa de
// assets/estilo.css, assets/gsap.min.js e assets/seueditor-bloco.js ao lado.

export const PAGINA_MEDIDA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}
.recorte{position:absolute;left:0;top:0;width:1080px;height:1920px;z-index:31}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
// opcoes: { recorte: true } monta um recorte da pessoa (div) para a instância.
window.montar = function (texto, inst, valores, rosto, opcoes) {
  opcoes = opcoes || {};
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorAvisos = [];
  window.__seueditorTrajetorias = {};
  window.__seueditorRosto = rosto || null;
  if (opcoes.recorte) {
    var r = document.createElement('div'); r.className = 'recorte'; r.id = inst + '-pessoa';
    r.setAttribute('data-seueditor-pessoa', inst); main.appendChild(r);
  }
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.id = inst + '-host'; host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
// Estado no instante t (tempo local; +0,5 ms como o compositor): opacidade efetiva e caixa de cada elemento.
window.estado = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var raiz = document.getElementById(inst);
  var els = [raiz].concat(Array.prototype.slice.call(raiz.querySelectorAll('*')));
  return els.map(function (e) {
    var r = e.getBoundingClientRect();
    var o = 1;
    for (var p = e; p && p.nodeType === 1; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.display === 'none') { o = 0; break; }
      o *= parseFloat(cs.opacity);
    }
    var v = getComputedStyle(e).getPropertyValue('--_x');
    return [o, r.left, r.top, r.width, r.height, v ? parseFloat(v) : 0];
  });
};
window.caixas = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  return SeuEditor.qa.caixas(t);
};
// Caixas de QA em todos os quadros [0, n).
window.percorrer = function (inst, n) {
  var out = [];
  for (var q = 0; q < n; q++) out.push(window.caixas(inst, q / 30));
  return out;
};
window.trajetoria = function (inst) {
  var f = window.__seueditorTrajetorias && window.__seueditorTrajetorias[inst];
  return f ? f() : null;
};
window.avisos = function () { return SeuEditor.qa.avisos(); };
window.recorteVisivel = function (inst) {
  var r = document.getElementById(inst + '-pessoa');
  return r ? getComputedStyle(r).opacity !== '0' : null;
};
// Caixa da tinta do título (texto atrás da pessoa), em px do quadro.
window.caixaTitulo = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var e = document.getElementById(inst + '-titulo');
  var r = e.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height, fonte: parseFloat(getComputedStyle(e).fontSize), fallback: document.getElementById(inst).getAttribute('data-seueditor-fallback') };
};
</script></body></html>`;
