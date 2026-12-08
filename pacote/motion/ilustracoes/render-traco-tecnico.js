/* Render `traco-tecnico` das ilustrações (V28, Planta Baixa): desenho técnico a lapiseira sobre o
 * papel-manteiga. Traço grafite fino e constante, sem preenchimento chapado (as faces viram papel,
 * que só esconde o que fica atrás), e o acento terracota só no que acende (o "projeto novo").
 *
 * Colado pelo `seueditor cena criar` depois de base.js e cena.js quando o estilo tem
 * `tokens.ilustracoes.render: "traco-tecnico"` (API do V21: B.registrarRender). Determinístico, sem rede.
 */
B.registrarRender('traco-tecnico', {
  /** Grafite e papel do estilo; o acento fica (terracota), o 2º acento é a vegetação (sálvia). */
  paleta: function (P, SE) {
    P.tinta = SE.token('--cor-texto', '#2B2B2B');
    P.suave = SE.token('--cor-texto-suave', '#7C7666');
  },
  /** Traço de lapiseira: o grafite do estilo, um pouco aberto. */
  traco: function (P) {
    return P.tinta;
  },
  /**
   * Acabamento: toda forma com preenchimento vira papel (a superfície, quase opaca) com contorno
   * grafite de 1,3 px; gradientes e sombras somem. O que está no acento (ou no 2º acento) continua
   * no acento, mais leve: é o que a fala destaca. Os tweens de `fill` das partes que acendem partem
   * do papel e chegam ao acento, como antes.
   */
  desenho: function (ctx) {
    var P = ctx.P;
    var svg = ctx.svg;
    var papel = P.sup;
    var acentos = [String(P.acento).toLowerCase(), String(P.acento2).toLowerCase()];
    var formas = svg.querySelectorAll('polygon, path, rect, circle, ellipse, polyline, line');
    Array.prototype.forEach.call(formas, function (f) {
      if (f.closest('defs') || f.closest('mask') || f.closest('clipPath')) return;
      var fill = (f.getAttribute('fill') || '').toLowerCase();
      var stroke = (f.getAttribute('stroke') || '').toLowerCase();
      var ehAcento = acentos.indexOf(fill) >= 0;
      var ehLinha = f.tagName === 'line' || f.tagName === 'polyline' || fill === 'none';
      if (ehLinha) {
        // Linhas: grafite (as de acento ficam no acento), espessura de lapiseira.
        if (stroke && stroke !== 'none' && acentos.indexOf(stroke) < 0) f.setAttribute('stroke', P.tinta);
      } else if (ehAcento) {
        f.setAttribute('fill-opacity', '0.55');
        f.setAttribute('stroke', fill);
      } else if (fill) {
        f.setAttribute('fill', papel);
        f.setAttribute('fill-opacity', '0.92');
        f.setAttribute('stroke', P.tinta);
      } else {
        return;
      }
      f.setAttribute('vector-effect', 'non-scaling-stroke');
      var w = parseFloat(f.getAttribute('stroke-width') || '0');
      f.setAttribute('stroke-width', String(w > 2.2 ? 2 : 1.3));
      f.removeAttribute('filter');
    });
    // Sombras e brilhos pintados em camadas próprias saem (o desenho técnico não tem luz).
    Array.prototype.forEach.call(svg.querySelectorAll('[filter]'), function (e) {
      if (!e.closest('defs')) e.removeAttribute('filter');
    });
    svg.style.filter = 'none';
    var fio = document.getElementById(ctx.ID + '-fio');
    if (fio) fio.style.background = P.tinta;
  },
});
