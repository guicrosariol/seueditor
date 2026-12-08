/* Ilustração `ingredientes-base` (V26, Caderno de Receita): os ingredientes de base de uma receita,
 * desenhados como num caderno (contorno de caneta e cor chapada): ovo, saco de farinha, caixa de
 * leite, tablete de manteiga, tomate e limão, numa grade. Cada um é uma parte com nome; destacar uma
 * parte a circula à caneta na cor de acento e a faz dar um pulinho.
 * Partes: ovo, farinha, leite, manteiga, tomate, limao.
 * Opções: itens (quais aparecem e em que ordem, lista com ;), padrão os seis.
 */
B.registrar('ingredientes-base', {
  vb: [0, 0, 600, 860],
  partes: ['ovo', 'farinha', 'leite', 'manteiga', 'tomate', 'limao'],
  ilustrativo: false,
  contador: false,
  opcoes: { itens: 'ovo;farinha;leite;manteiga;tomate;limao' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs, SE = ctx.SE;
    var TODOS = ['ovo', 'farinha', 'leite', 'manteiga', 'tomate', 'limao'];
    var pedidos = String(ctx.op.itens || '').split(/[;,]/).map(function (x) { return x.trim().toLowerCase().replace('ã', 'a'); }).filter(function (x) { return TODOS.indexOf(x) >= 0; });
    // A cena pode pedir as partes que vai rotular: elas aparecem mesmo fora da lista.
    (ctx.partes || []).forEach(function (n) { var p = B.nomeParte(n).tipo; if (TODOS.indexOf(p) >= 0 && pedidos.indexOf(p) < 0) pedidos.push(p); });
    if (!pedidos.length) pedidos = TODOS.slice();
    pedidos = pedidos.slice(0, 6);
    var linha = P.traco;
    var W = 5;
    var papel = P.sup;
    var manteiga = SE.token('--cor-manteiga', B.mix(P.sup, P.acento, 0.3));
    var sombra = P.tom(0.16);

    // Grade: 1 a 2 colunas, até 3 linhas; os itens centrados em cada célula.
    var n = pedidos.length;
    var cols = n === 1 ? 1 : 2;
    var linhas = Math.ceil(n / cols);
    var celH = 860 / linhas;
    var centros = pedidos.map(function (_, i) {
      var c = i % cols, l = Math.floor(i / cols);
      var ult = l === linhas - 1 && n % cols === 1 && cols === 2;
      return [ult ? 300 : cols === 1 ? 300 : 150 + c * 300, celH * (l + 0.5)];
    });
    var esc = Math.min(1.25, celH / 280);

    var itens = {};
    function sombraDe(gr, cx, cy, rx) { el('ellipse', { cx: cx, cy: cy, rx: rx, ry: rx * 0.16, fill: sombra, opacity: 0.55 }, gr); }
    var DESENHOS = {
      ovo: function (gr) {
        sombraDe(gr, 0, 96, 70);
        el('path', { d: 'M 0 -104 C 58 -104, 84 -12, 84 30 C 84 78, 48 100, 0 100 C -48 100, -84 78, -84 30 C -84 -12, -58 -104, 0 -104 Z', fill: B.mix(papel, P.tinta, 0.05), stroke: linha, 'stroke-width': W }, gr);
        el('path', { d: 'M -46 -30 C -40 -60, -24 -78, -10 -84', fill: 'none', stroke: papel, 'stroke-width': 10, 'stroke-linecap': 'round', opacity: 0.9 }, gr);
        return [-84, -104, 84, 100];
      },
      farinha: function (gr) {
        sombraDe(gr, 0, 100, 92);
        el('path', { d: 'M -78 -70 L -70 -112 L -40 -98 L -12 -116 L 14 -98 L 44 -114 L 72 -100 L 80 -70 L 92 86 Q 92 100 78 100 L -80 100 Q -94 100 -92 86 Z', fill: B.mix(papel, P.tinta, 0.08), stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        el('path', { d: 'M -78 -70 Q 0 -58 80 -70', fill: 'none', stroke: linha, 'stroke-width': W - 1 }, gr);
        el('rect', { x: -60, y: -10, width: 122, height: 64, rx: 6, fill: P.acento, stroke: linha, 'stroke-width': W - 1 }, gr);
        // Espiga desenhada no rótulo (sem letras: o texto é da cena, da fala).
        el('path', { d: 'M 0 44 L 0 2 M 0 14 L -14 4 M 0 14 L 14 4 M 0 28 L -14 18 M 0 28 L 14 18', fill: 'none', stroke: P.sobreAcento, 'stroke-width': 4, 'stroke-linecap': 'round' }, gr);
        return [-94, -116, 92, 100];
      },
      leite: function (gr) {
        sombraDe(gr, 6, 104, 80);
        el('path', { d: 'M -62 -60 L -30 -118 L 50 -118 L 72 -60 Z', fill: B.mix(papel, P.tinta, 0.1), stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        el('rect', { x: -26, y: -134, width: 70, height: 18, rx: 3, fill: B.mix(papel, P.tinta, 0.04), stroke: linha, 'stroke-width': W - 1 }, gr);
        el('rect', { x: -62, y: -60, width: 134, height: 162, rx: 6, fill: B.mix(papel, P.tinta, 0.03), stroke: linha, 'stroke-width': W }, gr);
        el('path', { d: 'M -62 30 Q -20 10 10 30 Q 40 50 72 26 L 72 96 Q 72 102 66 102 L -56 102 Q -62 102 -62 96 Z', fill: P.acento2, opacity: 0.9 }, gr);
        el('circle', { cx: 6, cy: -16, r: 22, fill: 'none', stroke: P.acento2, 'stroke-width': 5 }, gr);
        return [-62, -134, 72, 102];
      },
      manteiga: function (gr) {
        sombraDe(gr, 0, 70, 110);
        el('path', { d: 'M -110 -6 L -40 -56 L 116 -56 L 46 -6 Z', fill: B.mix(manteiga, papel, 0.35), stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        el('path', { d: 'M -110 -6 L 46 -6 L 46 62 L -110 62 Z', fill: manteiga, stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        el('path', { d: 'M 46 -6 L 116 -56 L 116 12 L 46 62 Z', fill: B.mix(manteiga, P.tinta, 0.18), stroke: linha, 'stroke-width': W, 'stroke-linejoin': 'round' }, gr);
        // Papel aberto de um lado.
        el('path', { d: 'M -110 -6 L -110 62 L -150 74 L -146 4 Z', fill: B.mix(papel, P.tinta, 0.04), stroke: linha, 'stroke-width': W - 1, 'stroke-linejoin': 'round' }, gr);
        return [-150, -56, 116, 74];
      },
      tomate: function (gr) {
        sombraDe(gr, 0, 92, 92);
        el('path', { d: 'M 0 -66 C 70 -76, 102 -22, 96 18 C 90 70, 46 92, 0 92 C -46 92, -90 70, -96 18 C -102 -22, -70 -76, 0 -66 Z', fill: P.acento, stroke: linha, 'stroke-width': W }, gr);
        el('path', { d: 'M -54 -18 C -50 -40, -34 -52, -18 -56', fill: 'none', stroke: B.mix(P.acento, papel, 0.6), 'stroke-width': 10, 'stroke-linecap': 'round' }, gr);
        el('path', { d: 'M 0 -66 L -34 -84 L -10 -72 L -16 -100 L 4 -74 L 26 -96 L 18 -70 L 44 -78 Z', fill: P.acento2, stroke: linha, 'stroke-width': W - 2, 'stroke-linejoin': 'round' }, gr);
        el('path', { d: 'M 0 -76 Q 4 -100 16 -110', fill: 'none', stroke: linha, 'stroke-width': W }, gr);
        return [-96, -110, 96, 92];
      },
      limao: function (gr) {
        sombraDe(gr, 0, 72, 96);
        el('path', { d: 'M -104 0 C -96 -50, -50 -70, 0 -70 C 50 -70, 96 -50, 104 0 C 96 50, 50 66, 0 66 C -50 66, -96 50, -104 0 Z', fill: B.mix(P.acento2, papel, 0.18), stroke: linha, 'stroke-width': W }, gr);
        el('path', { d: 'M -104 0 L -122 -6 M 104 0 L 122 -4', fill: 'none', stroke: linha, 'stroke-width': W, 'stroke-linecap': 'round' }, gr);
        el('path', { d: 'M -56 -30 C -40 -46, -16 -52, 4 -52', fill: 'none', stroke: B.mix(P.acento2, papel, 0.7), 'stroke-width': 10, 'stroke-linecap': 'round' }, gr);
        return [-122, -70, 122, 66];
      },
    };

    pedidos.forEach(function (id, i) {
      var c = centros[i];
      // O lugar fica num <g> por fora (atributo transform); a animação mexe só no de dentro.
      var lugar = el('g', { transform: 'translate(' + c[0] + ' ' + c[1] + ') scale(' + esc.toFixed(3) + ')' }, g);
      var gr = el('g', null, lugar);
      var caixa = DESENHOS[id](gr);
      // Círculo à caneta (o destaque): uma volta aberta em volta do item.
      var rx = (caixa[2] - caixa[0]) / 2 + 28, ry = (caixa[3] - caixa[1]) / 2 + 22;
      var cx = (caixa[0] + caixa[2]) / 2, cy = (caixa[1] + caixa[3]) / 2;
      var circ = el('path', {
        d: 'M ' + (cx - rx * 0.2) + ' ' + (cy - ry) + ' C ' + (cx + rx * 0.9) + ' ' + (cy - ry * 1.08) + ', ' + (cx + rx * 1.06) + ' ' + (cy + ry * 0.9) + ', ' + cx + ' ' + (cy + ry) +
          ' C ' + (cx - rx * 1.08) + ' ' + (cy + ry * 0.96) + ', ' + (cx - rx * 1.02) + ' ' + (cy - ry * 0.86) + ', ' + (cx + rx * 0.12) + ' ' + (cy - ry * 1.1),
        fill: 'none', stroke: P.acento, 'stroke-width': 7, 'stroke-linecap': 'round',
      }, gr);
      B.traco100([circ]);
      var lado = cols === 1 ? 'dir' : c[0] > 300 ? 'dir' : 'esq';
      var px = c[0] + (lado === 'dir' ? caixa[2] : caixa[0]) * esc;
      itens[id] = { g: gr, circ: circ, ponto: [px, c[1] + ((caixa[1] + caixa[3]) / 2) * esc], lado: lado, c: c };
    });

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome).tipo.replace('ã', 'a');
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
        var p = B.nomeParte(nome).tipo.replace('ã', 'a');
        var it = itens[p];
        if (!it) return;
        tl.to(it.circ, { strokeDashoffset: 0, duration: 0.35, ease: 'power1.inOut' }, t);
        tl.fromTo(it.g, { y: 0 }, { y: -18, duration: 0.14, ease: 'power2.out', yoyo: true, repeat: 1, immediateRender: false }, t);
      },
    };
  },
});
