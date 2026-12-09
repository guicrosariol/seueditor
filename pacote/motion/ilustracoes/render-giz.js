/* Render `giz` das ilustrações (V29, Lousa): o mesmo desenho do V18, refeito como giz na lousa.
 *
 * Colado só quando o estilo pede (`tokens.ilustracoes.render: "giz"`), com B.registrarRender +
 * B.usarRender (o ponto único dos renders desde a integração V21–V29); `cena.js` chama o `desenho(ctx)`
 * depois de o desenho ser criado. Nos outros estilos as ilustrações saem chapadas, como no V18.
 *
 * O que muda:
 *   - preenchimentos viram hachura de giz (traços diagonais na cor da área, clareada para o giz,
 *     sobre um véu fraco da mesma cor); as áreas que a cena acende ficam cheias de giz;
 *   - traços ficam claros (giz), com ponta redonda;
 *   - tudo passa pelo filtro de giz (borda irregular e falhas de pó), com semente fixa;
 *   - rótulos sem a pílula: texto escrito na fonte manuscrita do estilo, na cor de acento.
 * Determinístico: sem relógio, sem acaso, sem rede.
 */
B.registrarRender('giz', { desenho: function (ctx) {
  'use strict';
  var P = ctx.cor, SE = ctx.SE, defs = ctx.defs;
  var s = ctx.escala > 0 ? ctx.escala : 1;
  var id = 'giz-' + (ctx.idDesenho || ctx.ID);
  var tinta = P.tinta;

  // Filtro de giz do desenho (mais forte que o do texto): borda irregular e pó.
  var f = B.el('filter', { id: id + '-f', x: '-5%', y: '-5%', width: '110%', height: '110%', 'color-interpolation-filters': 'sRGB' }, defs);
  B.el('feTurbulence', { type: 'fractalNoise', baseFrequency: (0.8 / s).toFixed(3), numOctaves: 2, seed: 13, result: 'r' }, f);
  B.el('feDisplacementMap', { in: 'SourceGraphic', in2: 'r', scale: (3 / s).toFixed(2), xChannelSelector: 'R', yChannelSelector: 'G', result: 'd' }, f);
  B.el('feTurbulence', { type: 'fractalNoise', baseFrequency: (1.7 / s).toFixed(3) + ' ' + (1.0 / s).toFixed(3), numOctaves: 1, seed: 29, result: 'g' }, f);
  var ct = B.el('feComponentTransfer', { in: 'g', result: 'm' }, f);
  B.el('feFuncA', { type: 'discrete', tableValues: '0.1 0.5 0.85 1 1 1 1' }, ct);
  B.el('feComposite', { in: 'd', in2: 'm', operator: 'in' }, f);

  // Cor de giz: a cor do desenho puxada para o branco do giz (o giz nunca é escuro na lousa).
  function giz(c, quanto) {
    var luzC = B.luz(c), luzT = B.luz(tinta);
    var falta = Math.max(0, Math.min(1, (luzT * 0.55 - luzC) / Math.max(1e-6, luzT)));
    return B.mix(c, tinta, Math.min(0.9, (quanto || 0.25) + falta));
  }
  var gradientes = {};
  defs.querySelectorAll('linearGradient, radialGradient').forEach(function (gr) { gradientes[gr.id] = gr.tagName.toLowerCase(); });
  function corDoGradiente(url) {
    var m = /url\(#([^)]+)\)/.exec(url);
    var gr = m && defs.querySelector('#' + CSS.escape(m[1]));
    var stop = gr && gr.querySelector('stop');
    return stop ? stop.getAttribute('stop-color') : P.tom(0.5);
  }

  // Hachuras (uma por cor): traços diagonais a ~9 px na tela, sobre um véu da mesma cor.
  var hachuras = {};
  var n = 0;
  function hachura(cor) {
    if (hachuras[cor]) return hachuras[cor];
    var passo = 9 / s, larg = 2.3 / s;
    var pid = id + '-h' + n++;
    var pat = B.el('pattern', { id: pid, patternUnits: 'userSpaceOnUse', width: passo.toFixed(2), height: passo.toFixed(2), patternTransform: 'rotate(' + (n % 2 ? 38 : -42) + ')' }, defs);
    B.el('rect', { x: 0, y: 0, width: passo.toFixed(2), height: passo.toFixed(2), fill: cor, opacity: 0.16 }, pat);
    B.el('line', { x1: 0, y1: 0, x2: 0, y2: passo.toFixed(2), stroke: cor, 'stroke-width': larg.toFixed(2), opacity: 0.85 }, pat);
    hachuras[cor] = 'url(#' + pid + ')';
    return hachuras[cor];
  }

  var formas = ctx.g.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line');
  formas.forEach(function (el) {
    if (el.closest('defs, pattern, mask, clipPath')) return;
    var fill = el.getAttribute('fill');
    var stroke = el.getAttribute('stroke');
    if (fill && fill !== 'none' && fill !== 'transparent') {
      var m = /url\(#([^)]+)\)/.exec(fill);
      // Brilhos (gradiente radial) ficam: são a luz que acende a parte.
      if (!(m && gradientes[m[1]] === 'radialgradient')) {
        var base = m ? corDoGradiente(fill) : fill;
        var cg = giz(base, 0.22);
        el.setAttribute('fill', hachura(cg));
        // Contorno de giz nas áreas sem traço (o giz desenha a borda).
        if (!stroke || stroke === 'none') {
          el.setAttribute('stroke', cg);
          el.setAttribute('stroke-width', (2.4 / s).toFixed(2));
          el.setAttribute('stroke-linejoin', 'round');
        }
      }
    }
    if (stroke && stroke !== 'none') {
      var sm = /url\(#([^)]+)\)/.exec(stroke);
      el.setAttribute('stroke', giz(sm ? corDoGradiente(stroke) : stroke, 0.2));
      el.setAttribute('stroke-linecap', 'round');
    }
  });
  ctx.g.setAttribute('filter', 'url(#' + id + '-f)');
  if (ctx.svgFundo) {
    ctx.svgFundo.setAttribute('filter', 'url(#' + id + '-f)');
    ctx.svgFundo.style.opacity = '0.55';
  }
  // Linhas-guia dos rótulos: traço de giz (o SVG das linhas inteiro passa pelo filtro do texto).
  if (SE.giz && SE.giz.filtros) {
    SE.giz.filtros();
    if (ctx.linhas) ctx.linhas.style.filter = 'url(#se-texto-giz)';
  }
  // Rótulos a giz: sem a pílula, na fonte manuscrita, em giz amarelo; o anterior fica em giz branco.
  var css = document.createElement('style');
  css.textContent =
    '#' + ctx.ID + ' .rotulo{background:transparent !important;box-shadow:none !important;color:' + P.acento + ';padding:4px 10px;filter:url(#se-texto-giz);}' +
    '#' + ctx.ID + ' .rotulo .principal{font-family:var(--fonte-manuscrita, var(--fonte-corpo, sans-serif));font-weight:var(--peso-manuscrita-forte, 400);font-size:max(44px, var(--tamanho-rotulo, 40px));}' +
    '#' + ctx.ID + ' .texto-desenho{font-family:var(--fonte-manuscrita, var(--fonte-corpo, sans-serif));filter:url(#se-texto-giz);}' +
    '#' + ctx.ID + ' .selo{border-style:dashed;}';
  ctx.raiz.appendChild(css);
  return { modo: 'giz', hachuras: n };
} });
