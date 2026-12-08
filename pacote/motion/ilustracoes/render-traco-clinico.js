/* Render `traco-clinico` das ilustrações (V23, estilo Prontuário).
 *
 * Colado na cena depois de base.js e cena.js pelo `seueditor cena criar` quando o estilo do plano tem
 * `tokens.ilustracoes.render: "traco-clinico"` (B.registrarRender + B.usarRender, o ponto único dos
 * renders desde a integração V21–V29). Nos outros estilos a ilustração sai `chapado`, como sempre.
 *
 * O desenho vira um traço fino de prontuário: contornos em `--cor-acento-2` (azul de exame),
 * preenchimentos num azul quase branco proporcional ao tom original (o papel aparece), sem a arte
 * de fundo da ilustração (o fundo é o papel milimetrado do estilo), e as partes acendem em
 * `--cor-acento` (verde-cirúrgico) como no chapado. Os rótulos com linha-guia saem em mono
 * (`--fonte-numeros`), como um campo de laudo.
 *
 * Determinístico: só reescreve atributos do SVG uma vez, na montagem.
 */
B.registrarRender('traco-clinico', (function () {
  'use strict';

  function dist(a, b) {
    return Math.sqrt((a[0] - b[0]) * (a[0] - b[0]) + (a[1] - b[1]) * (a[1] - b[1]) + (a[2] - b[2]) * (a[2] - b[2]));
  }
  function igual(a, b) {
    return dist(B.rgb(a), B.rgb(b)) < 6;
  }

  return {
    /** A paleta antes do desenho: o azul de exame (o traço de base sai azul, em `traco`). */
    paleta: function (P, SE) {
      P.azul = SE.token('--cor-acento-2', '#2F6FB2');
      P.clinico = true;
    },
    traco: function (P) {
      return P.azul;
    },
    /** Sem arte de fundo: o fundo da tela cheia é o papel do estilo. */
    semFundo: true,
    /** Reescreve o desenho já montado (ctx.g) em traço clínico. */
    desenho: function (ctx) {
      var P = ctx.cor;
      var azul = P.azul;
      var sup = B.rgb(P.sup), tinta = B.rgb(P.tinta);
      var span = Math.max(1, dist(sup, tinta));
      var protegidas = [P.acento, P.alerta, P.sucesso, P.acento2];
      function tomDe(c) {
        return Math.max(0, Math.min(1, dist(B.rgb(c), sup) / span));
      }
      function protegida(c) {
        for (var i = 0; i < protegidas.length; i++) if (igual(c, protegidas[i])) return true;
        return false;
      }
      function cor(c) {
        return !!c && c !== 'none' && c !== 'transparent' && c.indexOf('url(') < 0 && c !== 'currentColor';
      }
      var els = ctx.g.querySelectorAll('path, rect, circle, ellipse, polygon, polyline, line');
      for (var i = 0; i < els.length; i++) {
        var e = els[i];
        if (e.closest('defs')) continue;
        var fill = e.getAttribute('fill');
        var stroke = e.getAttribute('stroke');
        var sw = parseFloat(e.getAttribute('stroke-width') || '0') || 0;
        if (cor(fill) && !protegida(fill)) {
          var t = tomDe(fill);
          e.setAttribute('fill', t >= 0.6 ? azul : B.mix(P.sup, azul, 0.06 + 0.42 * t));
        }
        if (cor(stroke) && !protegida(stroke)) {
          var ts = tomDe(stroke);
          if (sw > 14) {
            // Traço grosso que faz as vezes de preenchimento (braços, pernas): o de fora vira o contorno.
            e.setAttribute('stroke', ts >= 0.4 ? azul : B.mix(P.sup, azul, 0.06 + 0.42 * ts));
          } else {
            e.setAttribute('stroke', azul);
            e.setAttribute('stroke-width', String(Math.max(1.5, sw * 0.72)));
          }
        }
      }
      ctx.g.setAttribute('data-render', 'traco-clinico');
      // Rótulos em mono, como os campos de um laudo (a cor e o fundo continuam os da cena).
      var css = document.createElement('style');
      css.textContent =
        '#' + ctx.ID + ' .rotulo .principal, #' + ctx.ID + ' .rotulo .detalhe, #' + ctx.ID + ' .texto-desenho, #' + ctx.ID + ' .selo {' +
        'font-family: var(--fonte-numeros, "IBM Plex Mono", monospace); letter-spacing: 0.01em; }' +
        '#' + ctx.ID + ' .rotulo .principal { font-weight: var(--peso-numeros-forte, 600); }';
      ctx.raiz.appendChild(css);
    },
  };
})());
