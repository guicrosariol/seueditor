/* Render `led` das ilustrações (V25, estilo Pregão): o desenho vira pontos acesos de painel.
 *
 * Colado depois de base.js e cena.js pelo `seueditor cena criar` quando o estilo do plano tem
 * `tokens.ilustracoes.render: "led"` (scripts/ilustracoes.ts), com B.registrarRender + B.usarRender (o
 * ponto único dos renders desde a integração V21–V29).
 * - paletaFinal(P): tudo em tons do acento (o âmbar do LED) sobre o painel escuro: o traço, os tons
 *   (superfície → acento) e o texto; sucesso e alerta continuam (painéis de cotação têm verde e
 *   vermelho).
 * - desenho(ctx): o desenho passa por uma máscara de pontos redondos (grade fixa, ~13 px na tela) e,
 *   atrás dele, a mesma grade fica visível apagada (acento misturado ao fundo), como num painel
 *   real; um brilho leve (um drop-shadow num grupo em volta do desenho aceso, o único filtro da cena) faz os pontos acenderem.
 * Determinístico: só geometria fixa, sem acaso.
 */
B.registrarRender('led', {
  paletaFinal: function (P) {
    var sup = P.fundo;
    P.sup = sup;
    P.escuro = true;
    P.tinta = P.acento;
    P.suave = B.mix(sup, P.acento, 0.55);
    P.tom = function (f) { return B.mix(sup, P.acento, 0.15 + 0.85 * f); };
    P.ac = function (f) { return B.mix(sup, P.acento, f); };
    P.traco = B.mix(sup, P.acento, 0.85);
  },
  desenho: function (ctx) {
    var el = B.el, defs = ctx.defs, g = ctx.g, vb = ctx.vb, P = ctx.P;
    var id = (defs.getAttribute('data-id') || 'x') + '-led';
    // Passo da grade no viewBox: ~13 px na tela, qualquer que seja a escala do desenho.
    var passo = 13 / Math.max(0.05, ctx.escala || 1);
    var r = passo * 0.36;
    function grade(nome, cor) {
      var pt = el('pattern', { id: id + '-' + nome, x: vb[0], y: vb[1], width: passo, height: passo, patternUnits: 'userSpaceOnUse' }, defs);
      el('circle', { cx: passo / 2, cy: passo / 2, r: r, fill: cor }, pt);
      return 'url(#' + id + '-' + nome + ')';
    }
    // Máscara: só os pontos da grade deixam o desenho passar.
    var mascara = el('mask', { id: id + '-mascara', maskUnits: 'userSpaceOnUse', x: vb[0], y: vb[1], width: vb[2], height: vb[3] }, defs);
    el('rect', { x: vb[0], y: vb[1], width: vb[2], height: vb[3], fill: grade('branco', '#ffffff') }, mascara);
    g.setAttribute('mask', 'url(#' + id + '-mascara)');
    // Os halos (gradiente radial) acenderiam um campo inteiro de pontos: no painel eles somem.
    Array.prototype.forEach.call(g.querySelectorAll('[fill^="url("]'), function (e) { e.style.display = 'none'; });
    // Painel apagado atrás (antes do desenho, no mesmo SVG).
    var apagado = el('rect', { x: vb[0], y: vb[1], width: vb[2], height: vb[3], fill: grade('apagado', B.mix(P.fundo, P.acento, 0.07)), 'data-led': 'painel' });
    g.parentNode.insertBefore(apagado, g);
    // O brilho vai num grupo em volta do desenho aceso (a máscara corta antes, o brilho vem depois);
    // o painel apagado fica de fora, senão cada ponto apagado ganharia um halo cheio de acento.
    var aceso = el('g', { 'data-led': 'aceso' });
    g.parentNode.insertBefore(aceso, g);
    aceso.appendChild(g);
    aceso.style.filter = 'drop-shadow(0 0 4px ' + B.alfa(P.acento, 0.5) + ')';
    return { painel: apagado };
  },
});
