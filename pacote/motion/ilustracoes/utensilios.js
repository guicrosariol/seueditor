/* Ilustração `utensilios` (V26, Caderno de Receita): os utensílios de uma receita, desenhados como
 * num caderno (contorno de caneta e cor chapada): a panela com a tampa, a forma redonda (de bolo, com
 * furo no meio) e o batedor de arame. Cada um é uma parte com nome; destacar uma parte a circula à
 * caneta na cor de acento e a faz dar um pulinho (a tampa levanta e solta vapor).
 * Partes: panela, tampa, forma, batedor.
 * Opções: itens (quais aparecem, lista com ;), padrão panela;forma;batedor.
 */
B.registrar('utensilios', {
  vb: [0, 0, 600, 860],
  partes: ['panela', 'tampa', 'forma', 'batedor'],
  ilustrativo: false,
  contador: false,
  opcoes: { itens: 'panela;forma;batedor' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g;
    var TODOS = ['panela', 'forma', 'batedor'];
    var pedidos = String(ctx.op.itens || '').split(/[;,]/).map(function (x) { return x.trim().toLowerCase(); }).filter(function (x) { return TODOS.indexOf(x) >= 0; });
    (ctx.partes || []).forEach(function (nome) {
      var p = B.nomeParte(nome).tipo;
      if (p === 'tampa') p = 'panela';
      if (TODOS.indexOf(p) >= 0 && pedidos.indexOf(p) < 0) pedidos.push(p);
    });
    if (!pedidos.length) pedidos = TODOS.slice();
    var linha = P.traco;
    var W = 5;
    var papel = P.sup;
    var metal = B.mix(papel, P.tinta, 0.16);
    var sombra = P.tom(0.16);
    var n = pedidos.length;

    // Lugares: a panela grande em cima; a forma e o batedor embaixo, lado a lado.
    var LUG = {
      1: { panela: [300, 430, 1.5], forma: [300, 430, 1.5], batedor: [300, 430, 1.5] },
      2: { panela: [300, 250, 1.15], forma: [300, 620, 1.15], batedor: [300, 620, 1.15] },
      3: { panela: [300, 230, 1.1], forma: [175, 640, 0.9], batedor: [445, 640, 0.9] },
    }[Math.min(3, n)];
    if (n === 2 && pedidos.indexOf('panela') < 0) { LUG.forma = [300, 250, 1.15]; LUG.batedor = [300, 620, 1.15]; }

    var itens = {};
    var tampa = null, vapor = null;
    var DESENHOS = {
      panela: function (gr) {
        el('ellipse', { cx: 0, cy: 118, rx: 150, ry: 18, fill: sombra, opacity: 0.55 }, gr);
        // Alças.
        el('path', { d: 'M -150 -6 Q -196 -6 -196 22 Q -196 44 -150 40', fill: 'none', stroke: linha, 'stroke-width': W + 4, 'stroke-linecap': 'round' }, gr);
        el('path', { d: 'M 150 -6 Q 196 -6 196 22 Q 196 44 150 40', fill: 'none', stroke: linha, 'stroke-width': W + 4, 'stroke-linecap': 'round' }, gr);
        el('path', { d: 'M -150 -30 L -138 96 Q -134 116 -112 116 L 112 116 Q 134 116 138 96 L 150 -30 Z', fill: P.acento, stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        el('path', { d: 'M -130 10 L -124 80', fill: 'none', stroke: B.mix(P.acento, papel, 0.55), 'stroke-width': 12, 'stroke-linecap': 'round' }, gr);
        el('ellipse', { cx: 0, cy: -30, rx: 150, ry: 22, fill: B.mix(P.acento, P.tinta, 0.25), stroke: linha, 'stroke-width': W }, gr);
        // Tampa (grupo próprio: levanta no destaque).
        var gT = el('g', null, gr);
        el('path', { d: 'M -160 -38 Q 0 -120 160 -38 Q 0 -60 -160 -38 Z', fill: metal, stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gT);
        el('rect', { x: -26, y: -104, width: 52, height: 24, rx: 10, fill: P.tom(0.4), stroke: linha, 'stroke-width': W - 1 }, gT);
        tampa = gT;
        vapor = el('g', { opacity: 0 }, gr);
        [-60, 0, 60].forEach(function (x, i) {
          el('path', { d: 'M ' + x + ' -130 C ' + (x - 18) + ' -150, ' + (x + 18) + ' -170, ' + x + ' -196', fill: 'none', stroke: P.tom(0.45), 'stroke-width': 6, 'stroke-linecap': 'round', opacity: 0.8 - i * 0.1 }, vapor);
        });
        return [-196, -120, 196, 118];
      },
      forma: function (gr) {
        el('ellipse', { cx: 0, cy: 78, rx: 150, ry: 20, fill: sombra, opacity: 0.55 }, gr);
        el('path', { d: 'M -140 -10 L -128 60 Q 0 96 128 60 L 140 -10 Z', fill: metal, stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        // Caneluras da lateral.
        for (var k = -4; k <= 4; k++) el('path', { d: 'M ' + k * 28 + ' ' + (4 + Math.abs(k) * 1.5) + ' L ' + k * 26 + ' ' + (72 - Math.abs(k) * 3), stroke: linha, 'stroke-width': 3, opacity: 0.55 }, gr);
        el('ellipse', { cx: 0, cy: -10, rx: 140, ry: 40, fill: B.mix(metal, P.tinta, 0.08), stroke: linha, 'stroke-width': W }, gr);
        // Furo do meio (forma de pudim/bolo).
        el('path', { d: 'M -26 -12 L -22 30 Q 0 38 22 30 L 26 -12 Z', fill: B.mix(metal, papel, 0.4), stroke: linha, 'stroke-width': W - 1 }, gr);
        el('ellipse', { cx: 0, cy: -12, rx: 26, ry: 9, fill: papel, stroke: linha, 'stroke-width': W - 1 }, gr);
        return [-140, -50, 140, 96];
      },
      batedor: function (gr) {
        el('ellipse', { cx: 10, cy: 168, rx: 90, ry: 12, fill: sombra, opacity: 0.45 }, gr);
        var arames = el('g', { transform: 'rotate(-28)' }, gr);
        // Arames (laços) e o cabo.
        [52, 34, 16].forEach(function (rx) {
          el('path', { d: 'M -14 -10 C ' + -rx * 2 + ' -60, ' + -rx * 1.4 + ' -190, 0 -196 C ' + rx * 1.4 + ' -190, ' + rx * 2 + ' -60, 14 -10', fill: 'none', stroke: B.mix(metal, P.tinta, 0.35), 'stroke-width': 5, 'stroke-linecap': 'round' }, arames);
        });
        el('rect', { x: -20, y: -14, width: 40, height: 150, rx: 18, fill: P.acento2, stroke: linha, 'stroke-width': W }, arames);
        el('rect', { x: -22, y: -24, width: 44, height: 22, rx: 6, fill: metal, stroke: linha, 'stroke-width': W - 1 }, arames);
        el('circle', { cx: 0, cy: 118, r: 7, fill: papel, stroke: linha, 'stroke-width': 3 }, arames);
        return [-130, -180, 80, 150];
      },
    };

    pedidos.forEach(function (id) {
      var L = LUG[id];
      var lugar = el('g', { transform: 'translate(' + L[0] + ' ' + L[1] + ') scale(' + L[2] + ')' }, g);
      var gr = el('g', null, lugar);
      var caixa = DESENHOS[id](gr);
      var rx = (caixa[2] - caixa[0]) / 2 + 22, ry = (caixa[3] - caixa[1]) / 2 + 18;
      var cx = (caixa[0] + caixa[2]) / 2, cy = (caixa[1] + caixa[3]) / 2;
      var circ = el('path', {
        d: 'M ' + (cx - rx * 0.2) + ' ' + (cy - ry) + ' C ' + (cx + rx * 0.9) + ' ' + (cy - ry * 1.08) + ', ' + (cx + rx * 1.06) + ' ' + (cy + ry * 0.9) + ', ' + cx + ' ' + (cy + ry) +
          ' C ' + (cx - rx * 1.08) + ' ' + (cy + ry * 0.96) + ', ' + (cx - rx * 1.02) + ' ' + (cy - ry * 0.86) + ', ' + (cx + rx * 0.12) + ' ' + (cy - ry * 1.1),
        fill: 'none', stroke: P.acento, 'stroke-width': 7 / L[2], 'stroke-linecap': 'round',
      }, gr);
      B.traco100([circ]);
      var lado = L[0] >= 300 ? 'dir' : 'esq';
      itens[id] = { g: gr, circ: circ, ponto: [L[0] + (lado === 'dir' ? caixa[2] : caixa[0]) * L[2], L[1] + cy * L[2]], lado: lado };
    });

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome).tipo;
        if (p === 'tampa' && itens.panela && tampa) {
          var L = LUG.panela;
          return { alvos: [tampa], ponto: [L[0] + 160 * L[2], L[1] - 70 * L[2]], lado: 'dir' };
        }
        var it = itens[p];
        if (!it) return null;
        return { alvos: [it.circ], ponto: it.ponto, lado: it.lado };
      },
      entrar: function (tl, t, d) {
        pedidos.forEach(function (id, i) {
          tl.fromTo(itens[id].g, { opacity: 0, y: -40 }, { opacity: 1, y: 0, duration: d * 0.45, ease: 'back.out(1.6)', immediateRender: false }, t + (i * d * 0.5) / Math.max(1, n));
        });
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome).tipo;
        if (p === 'tampa' && tampa) {
          tl.to(tampa, { y: -34, duration: 0.18, ease: 'power2.out' }, t);
          tl.to(tampa, { y: 0, duration: 0.22, ease: 'bounce.out' }, t + 0.5);
          tl.fromTo(vapor, { opacity: 0, y: 10 }, { opacity: 1, y: -10, duration: 0.5, ease: 'power1.out', immediateRender: false }, t + 0.1);
          return;
        }
        var it = itens[p];
        if (!it) return;
        tl.to(it.circ, { strokeDashoffset: 0, duration: 0.35, ease: 'power1.inOut' }, t);
        tl.fromTo(it.g, { y: 0 }, { y: -18, duration: 0.14, ease: 'power2.out', yoyo: true, repeat: 1, immediateRender: false }, t);
      },
      vida: function (tl, t0, t1) {
        // O vapor da panela sobe e some em tempos fixos.
        if (!vapor) return;
        for (var tt = t0 + 0.8; tt < t1 - 0.6; tt += 1.4) {
          tl.fromTo(vapor, { opacity: 0, y: 10 }, { opacity: 0.8, y: -6, duration: 0.6, ease: 'sine.out', immediateRender: false }, tt);
          tl.to(vapor, { opacity: 0, y: -16, duration: 0.5, ease: 'sine.in' }, tt + 0.6);
        }
      },
    };
  },
});
