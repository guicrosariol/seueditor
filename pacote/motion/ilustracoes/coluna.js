/* Ilustração `coluna` (V23): a coluna vertebral de lado (a frente do corpo à esquerda), com as
 * curvas (lordose cervical, cifose torácica, lordose lombar), as 24 vértebras com o corpo e o
 * processo espinhoso, os discos entre elas, o sacro e o cóccix. As vértebras de referência saem
 * numeradas (C1, C7, T1, T12, L1, L5) e as de uma região acendem em sequência; um disco
 * acende e "salta" para trás (hérnia).
 * Partes: coluna, regiao[cervical|toracica|lombar|sacral], vertebra[c1..c7|t1..t12|l1..l5],
 * disco[c2-c3 .. l5-s1].
 * Opções: numeros (regioes: as de referência; todas; nenhum).
 */
B.registrar('coluna', {
  vb: [150, 30, 340, 1020],
  partes: ['coluna', 'regiao[cervical]', 'regiao[toracica]', 'regiao[lombar]', 'regiao[sacral]', 'vertebra[c1..c7|t1..t12|l1..l5]', 'disco[c2-c3..l5-s1]'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: { numeros: 'regioes' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g;
    var escuro = P.escuro;
    var borda = P.tom(escuro ? 0.55 : 0.55);
    var corOsso = escuro ? P.tom(0.26) : P.tom(0.08);
    var corOssoEsc = escuro ? P.tom(0.34) : P.tom(0.16);
    var corDisco = B.mix(escuro ? P.tom(0.2) : P.tom(0.06), P.acento2, escuro ? 0.4 : 0.28);

    // As vértebras: nome, região, altura do corpo, largura, comprimento do processo espinhoso.
    var lista = [];
    var k;
    for (k = 1; k <= 7; k++) lista.push({ id: 'c' + k, reg: 'cervical', h: 20, w: 40, pe: 30 });
    for (k = 1; k <= 12; k++) lista.push({ id: 't' + k, reg: 'toracica', h: 24, w: 48, pe: 40 });
    for (k = 1; k <= 5; k++) lista.push({ id: 'l' + k, reg: 'lombar', h: 32, w: 62, pe: 34 });
    var gap = { cervical: 7, toracica: 8, lombar: 11 };
    var total = 0;
    lista.forEach(function (v, i) { total += v.h + (i < lista.length - 1 ? gap[v.reg] : 0); });
    // Curvas: deslocamento (x) pela posição (0 = C1, 1 = L5): lordose cervical e lombar para a
    // frente (esquerda), cifose torácica para trás (direita).
    function bump(u, c, l) { return Math.exp(-((u - c) * (u - c)) / (2 * l * l)); }
    function curva(u) { return 300 - 26 * bump(u, 0.1, 0.08) + 34 * bump(u, 0.45, 0.16) - 40 * bump(u, 0.86, 0.1); }
    var y0 = 60;
    var esc = 760 / total;
    var y = y0;
    lista.forEach(function (v) {
      v.h *= esc;
      v.y = y + v.h / 2;
      y += v.h + gap[v.reg] * esc;
    });
    var yFim = y;
    lista.forEach(function (v) {
      var u = (v.y - y0) / (yFim - y0);
      v.x = curva(u);
      var d = (curva(Math.min(1, u + 0.01)) - curva(Math.max(0, u - 0.01))) / (0.02 * (yFim - y0));
      v.ang = (Math.atan(d) * 180) / Math.PI;
    });

    var gColuna = el('g', null, g);
    var gDiscos = el('g', null, gColuna);
    var gVert = el('g', null, gColuna);
    var vertebras = {};
    var discos = {};
    lista.forEach(function (v, i) {
      var gv = el('g', { transform: 'translate(' + v.x.toFixed(1) + ' ' + v.y.toFixed(1) + ') rotate(' + (-v.ang).toFixed(2) + ')' }, gVert);
      var w = v.w, h = v.h;
      // Processo espinhoso (para trás, à direita) e as facetas.
      var proc = el('path', { d: 'M' + (w / 2 - 4) + ' ' + (-h * 0.45) + ' L ' + (w / 2 + v.pe) + ' ' + (-h * 0.05 + (v.reg === 'toracica' ? h * 0.5 : 0)) + ' L ' + (w / 2 + v.pe - 4) + ' ' + (h * 0.4 + (v.reg === 'toracica' ? h * 0.5 : 0)) + ' L ' + (w / 2 - 4) + ' ' + (h * 0.42) + ' Z', fill: corOssoEsc, stroke: borda, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, gv);
      var corpo = el('rect', { x: -w / 2, y: -h / 2, width: w, height: h, rx: Math.min(8, h * 0.3), fill: corOsso, stroke: borda, 'stroke-width': 2.5 }, gv);
      vertebras[v.id] = { g: gv, alvos: [corpo, proc], v: v };
      var prox = lista[i + 1];
      if (prox) {
        var dy = prox.y - prox.h / 2 - (v.y + v.h / 2);
        var cx = (v.x + prox.x) / 2, cy = v.y + v.h / 2 + dy / 2;
        var gd = el('g', { transform: 'rotate(' + (-(v.ang + prox.ang) / 2).toFixed(2) + ' ' + cx.toFixed(1) + ' ' + cy.toFixed(1) + ')' }, gDiscos);
        var disco = el('rect', { x: (cx - (w + prox.w) / 4 + 2).toFixed(1), y: (cy - dy / 2 - 1).toFixed(1), width: ((w + prox.w) / 2 - 4).toFixed(1), height: (dy + 2).toFixed(1), rx: 3, fill: corDisco, stroke: B.mix(corDisco, borda, 0.5), 'stroke-width': 1.5 }, gd);
        discos[v.id + '-' + prox.id] = { el: disco, c: [cx, cy], w: (w + prox.w) / 2 };
      }
    });
    // Sacro e cóccix (inclinados para trás), com o disco L5-S1.
    var ult = lista[lista.length - 1];
    var sx = ult.x + 14, sy = ult.y + ult.h / 2 + 12 * esc;
    var SACRO = 'M' + (sx - 34) + ' ' + sy + ' L ' + (sx + 40) + ' ' + (sy - 6) + ' C ' + (sx + 66) + ' ' + (sy + 50) + ' ' + (sx + 70) + ' ' + (sy + 110) + ' ' + (sx + 50) + ' ' + (sy + 150) + ' L ' + (sx + 36) + ' ' + (sy + 152) + ' C ' + (sx + 14) + ' ' + (sy + 100) + ' ' + (sx - 18) + ' ' + (sy + 50) + ' ' + (sx - 34) + ' ' + sy + ' Z';
    var sacro = el('path', { d: SACRO, fill: corOsso, stroke: borda, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, gVert);
    var coccix = el('path', { d: 'M' + (sx + 38) + ' ' + (sy + 156) + ' C ' + (sx + 40) + ' ' + (sy + 176) + ' ' + (sx + 30) + ' ' + (sy + 192) + ' ' + (sx + 20) + ' ' + (sy + 198), fill: 'none', stroke: corOssoEsc, 'stroke-width': 10, 'stroke-linecap': 'round' }, gVert);
    // Forames sacrais (sugestão).
    for (k = 0; k < 4; k++) el('circle', { cx: sx + 18 + k * 4, cy: sy + 28 + k * 28, r: 5, fill: corOssoEsc }, gVert);
    var gd5 = el('g', { transform: 'rotate(' + (-ult.ang - 8).toFixed(2) + ' ' + ult.x.toFixed(1) + ' ' + (ult.y + ult.h / 2).toFixed(1) + ')' }, gDiscos);
    var dL5S1 = el('rect', { x: (ult.x - ult.w / 2 + 6).toFixed(1), y: (ult.y + ult.h / 2 + 1).toFixed(1), width: (ult.w - 6).toFixed(1), height: (10 * esc).toFixed(1), rx: 3, fill: corDisco, stroke: B.mix(corDisco, borda, 0.5), 'stroke-width': 1.5 }, gd5);
    discos['l5-s1'] = { el: dL5S1, c: [ult.x, ult.y + ult.h / 2 + 6 * esc], w: ult.w };

    // Números das vértebras de referência (à frente, à esquerda do corpo).
    var modoNum = String(ctx.op.numeros || 'regioes').toLowerCase();
    var numeradas = modoNum === 'todas' ? lista.map(function (v) { return v.id; }) : modoNum === 'nenhum' ? [] : ['c1', 'c7', 't1', 't12', 'l1', 'l5'];
    var textos = [];
    numeradas.forEach(function (id) {
      var v = vertebras[id].v;
      textos.push(ctx.texto([v.x - v.w / 2 - 40, v.y], id.toUpperCase()));
    });
    if (modoNum !== 'nenhum') textos.push(ctx.texto([sx - 50, sy + 70], 'S'));

    var contorno = el('g', { opacity: 0 }, g);
    lista.forEach(function (v) {
      el('rect', { x: -v.w / 2 - 3, y: -v.h / 2 - 3, width: v.w + 6, height: v.h + 6, rx: 8, fill: 'none', stroke: P.acento, 'stroke-width': 4, transform: 'translate(' + v.x.toFixed(1) + ' ' + v.y.toFixed(1) + ') rotate(' + (-v.ang).toFixed(2) + ')' }, contorno);
    });

    var regioes = { cervical: [], toracica: [], lombar: [], sacral: [] };
    lista.forEach(function (v) { regioes[v.reg].push(v.id); });
    function pontoDe(ids) {
      var a = vertebras[ids[0]].v, b = vertebras[ids[ids.length - 1]].v;
      var m = vertebras[ids[Math.floor(ids.length / 2)]].v;
      return [m.x + m.w / 2 + m.pe * 0.6, (a.y + b.y) / 2];
    }
    function chave(id) { return String(id || '').toLowerCase().replace(/[áàâã]/g, 'a').replace(/[ó]/g, 'o').replace(/[ç]/g, 'c').replace(/\s+/g, '').replace(/[–—_]/g, '-'); }
    var todos = [];
    lista.forEach(function (v) { todos = todos.concat(vertebras[v.id].alvos); });
    todos.push(sacro);

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        var id = chave(p.id);
        if (p.tipo === 'coluna') return { alvos: [contorno], ponto: [lista[10].x + 60, lista[10].y], lado: 'dir' };
        if (p.tipo === 'vertebra' && vertebras[id]) {
          var v = vertebras[id].v;
          return { alvos: vertebras[id].alvos, ponto: [v.x + v.w / 2 + v.pe * 0.5, v.y], lado: 'dir' };
        }
        if (p.tipo === 'disco') {
          var dd = discos[id];
          if (!dd) return null;
          return { alvos: [dd.el], ponto: [dd.c[0] + dd.w / 2, dd.c[1]], lado: 'dir' };
        }
        if (p.tipo === 'regiao') {
          if (id === 'sacral' || id === 'sacro') return { alvos: [sacro, coccix], ponto: [sx + 56, sy + 80], lado: 'dir' };
          if (!regioes[id] || !regioes[id].length) return null;
          return { alvos: regioes[id].reduce(function (a, x) { return a.concat(vertebras[x].alvos); }, []), ponto: pontoDe(regioes[id]), lado: 'dir' };
        }
        return null;
      },
      entrar: function (tl, t, d) {
        var gs = lista.map(function (v) { return vertebras[v.id].g; });
        tl.fromTo(gs.concat([sacro, coccix]), { opacity: 0 }, { opacity: 1, duration: 0.14, stagger: (d * 0.7) / gs.length, immediateRender: false }, t);
        tl.fromTo(gDiscos, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t + d * 0.4);
        if (textos.length) tl.fromTo(textos, { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, t + d * 0.7);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        var id = chave(p.id);
        if (p.tipo === 'coluna') {
          tl.fromTo(contorno, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t);
          return;
        }
        var x = this.parte(nome);
        if (!x) return;
        // O resto recua; a parte acende (uma região, vértebra a vértebra, de cima para baixo).
        var resto = todos.filter(function (a) { return x.alvos.indexOf(a) < 0; });
        tl.to(resto, { opacity: 0.5, duration: 0.2 }, t);
        if (p.tipo === 'disco') {
          var dd = discos[id];
          tl.to(dd.el, { fill: P.acento, opacity: 1, duration: 0.18 }, t);
          // A hérnia: o disco "salta" para trás (direita) e volta um pouco.
          B.escalar(tl, dd.el, dd.c[0] - dd.w / 2, dd.c[1], [1, 1], [1.22, 1.5], t, 0.35, 'back.out(2)');
          return;
        }
        tl.to(x.alvos, { fill: P.acento, opacity: 1, duration: 0.16, stagger: p.tipo === 'regiao' ? 0.03 : 0, ease: 'power2.out' }, t);
      },
      fundo: function (svg, cor) {
        var d2 = B.el('defs', { 'data-id': 'fundo-coluna' }, svg);
        for (var yy = 260; yy < 1500; yy += 48) for (var xx = 24; xx < 1080; xx += 48) B.el('circle', { cx: xx, cy: yy, r: 2, fill: cor.tinta, opacity: 0.07 }, svg);
        B.halo(d2, svg, 540, 800, 560, cor.acento, cor.escuro ? 0.1 : 0.06);
      },
    };
  },
});
