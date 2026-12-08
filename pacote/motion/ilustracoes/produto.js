/* Ilustração `produto` (V18): um produto genérico (frasco com conta-gotas, pote ou caixa) num
 * pedestal, em vidro com o conteúdo visível, rótulo liso (texto opcional) e brilhos. Sem marca.
 * Partes: produto, tampa, rotulo, conteudo, caixa.
 * Contador: o nível do conteúdo sobe junto com o número (ml, %).
 * Opções: tipo (frasco, pote, caixa), texto (no rótulo; tem de estar na fala), nivel (0 a 1).
 */
B.registrar('produto', {
  vb: [40, 40, 520, 860],
  partes: ['produto', 'tampa', 'rotulo', 'conteudo', 'caixa'],
  ilustrativo: false,
  contador: true,
  opcoes: { tipo: 'frasco', texto: '', nivel: 0.75 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs, op = ctx.op;
    var escuro = P.escuro;
    var tipo = String(op.tipo || 'frasco').toLowerCase();
    var nivel = Math.max(0.05, Math.min(1, Number(op.nivel) || 0.75));

    // Pedestal.
    var pedestal = el('g', null, g);
    B.halo(defs, pedestal, 300, 560, 330, P.acento, escuro ? 0.16 : 0.1);
    el('path', { d: 'M110 820 L110 870 A190 44 0 0 0 490 870 L490 820 Z', fill: P.tom(escuro ? 0.1 : 0.12) }, pedestal);
    el('ellipse', { cx: 300, cy: 820, rx: 190, ry: 44, fill: P.tom(escuro ? 0.2 : 0.06), stroke: P.tom(0.3), 'stroke-width': 2 }, pedestal);
    el('ellipse', { cx: 300, cy: 812, rx: 120, ry: 20, fill: P.fundo, opacity: escuro ? 0.4 : 0.12 }, pedestal);

    var prod = el('g', null, g);
    var vidro = B.linear(defs, [[0, P.tom(escuro ? 0.16 : 0.12)], [0.3, P.tom(escuro ? 0.34 : 0.04)], [0.55, P.tom(escuro ? 0.2 : 0.1)], [1, P.tom(escuro ? 0.12 : 0.18)]], 0, 0, 1, 0);
    var liquido = B.linear(defs, [[0, B.mix(P.acento2, P.sup, 0.25)], [0.4, B.mix(P.acento2, P.tinta, 0.2)], [1, B.mix(P.acento2, P.sup, 0.4)]], 0, 0, 1, 0);
    var corpoD, interior, topoLiq, fundoLiq, rotuloR, tampa = el('g', null, prod);
    if (tipo === 'pote') {
      corpoD = 'M150 560 Q 150 540 170 540 L 430 540 Q 450 540 450 560 L 450 790 Q 450 812 428 812 L 172 812 Q 150 812 150 790 Z';
      interior = { x: 166, w: 268, y0: 556, y1: 800 };
      rotuloR = { x: 150, y: 620, w: 300, h: 120 };
      el('rect', { x: 140, y: 470, width: 320, height: 76, rx: 18, fill: P.tom(escuro ? 0.5 : 0.75) }, tampa);
      el('rect', { x: 140, y: 470, width: 320, height: 20, rx: 10, fill: P.tom(escuro ? 0.62 : 0.85) }, tampa);
    } else if (tipo === 'caixa') {
      var Pp = B.iso(52, 300, 520);
      var cx = B.caixaIso(Pp, -2.2, -1.6, 0, 4.4, 3.2, 5.4, { esq: P.tom(escuro ? 0.26 : 0.1), dir: P.tom(escuro ? 0.36 : 0.04), topo: P.tom(escuro ? 0.5 : 0.0), linha: P.tom(0.4) }, prod);
      el('path', { d: B.caminho([Pp(-2.2, 1.6, 1.6), Pp(2.2, 1.6, 1.6), Pp(2.2, 1.6, 3.8), Pp(-2.2, 1.6, 3.8)], true), fill: P.acento, opacity: 0.85 }, prod);
      var faixa = el('path', { d: B.caminho([Pp(2.2, 1.6, 1.6), Pp(2.2, -1.6, 1.6), Pp(2.2, -1.6, 3.8), Pp(2.2, 1.6, 3.8)], true), fill: B.mix(P.acento, P.sup, 0.25), opacity: 0.85 }, prod);
      void faixa;
      corpoD = null;
      interior = null;
      rotuloR = null;
      tampa = cx.topo;
      g.__caixa = cx;
    } else {
      corpoD = 'M200 420 Q 200 380 250 372 L 262 372 L 262 330 L 338 330 L 338 372 L 350 372 Q 400 380 400 420 L 400 780 Q 400 812 368 812 L 232 812 Q 200 812 200 780 Z';
      interior = { x: 214, w: 172, y0: 400, y1: 798 };
      rotuloR = { x: 200, y: 520, w: 200, h: 170 };
      el('rect', { x: 250, y: 290, width: 100, height: 52, rx: 8, fill: P.tom(escuro ? 0.42 : 0.7) }, tampa);
      el('path', { d: 'M262 292 L 262 210 Q 262 150 300 150 Q 338 150 338 210 L 338 292 Z', fill: P.tom(escuro ? 0.3 : 0.6) }, tampa);
      el('rect', { x: 296, y: 336, width: 8, height: 300, fill: P.tom(escuro ? 0.5 : 0.3), opacity: 0.45 }, prod);
    }
    var conteudo = null, rotulo = null, contorno = null, brilho = null;
    var yNivel = function (f) { return interior.y1 - (interior.y1 - interior.y0) * f; };
    if (corpoD) {
      var cid = 'p-' + (defs.getAttribute('data-id') || 'x');
      var clip = el('clipPath', { id: cid }, defs);
      el('path', { d: corpoD }, clip);
      el('path', { d: corpoD, fill: vidro }, prod);
      var gl = el('g', { 'clip-path': 'url(#' + cid + ')' }, prod);
      conteudo = el('rect', { x: interior.x - 20, y: yNivel(ctx.contador ? 0.001 : nivel), width: interior.w + 40, height: 900, fill: liquido, opacity: 0.92 }, gl);
      topoLiq = el('ellipse', { cx: 300, cy: yNivel(ctx.contador ? 0.001 : nivel), rx: interior.w / 2 + 20, ry: 8, fill: B.mix(P.acento2, P.tinta, 0.45), opacity: 0.8 }, gl);
      fundoLiq = null;
      void fundoLiq;
      brilho = el('rect', { x: interior.x + 16, y: interior.y0 - 40, width: 18, height: interior.y1 - interior.y0, rx: 9, fill: P.tinta, opacity: escuro ? 0.2 : 0.5 }, gl);
      rotulo = el('rect', { x: rotuloR.x, y: rotuloR.y, width: rotuloR.w, height: rotuloR.h, fill: P.tom(escuro ? 0.88 : 0.02), opacity: 0.96 }, gl);
      el('rect', { x: rotuloR.x, y: rotuloR.y + rotuloR.h - 22, width: rotuloR.w, height: 8, fill: P.acento }, gl);
      if (!op.texto) {
        el('rect', { x: rotuloR.x + rotuloR.w * 0.2, y: rotuloR.y + 40, width: rotuloR.w * 0.6, height: 14, rx: 7, fill: P.tom(escuro ? 0.3 : 0.6) }, gl);
        el('rect', { x: rotuloR.x + rotuloR.w * 0.3, y: rotuloR.y + 68, width: rotuloR.w * 0.4, height: 10, rx: 5, fill: P.tom(escuro ? 0.5 : 0.4) }, gl);
      }
      contorno = el('path', { d: corpoD, fill: 'none', stroke: P.tom(escuro ? 0.55 : 0.45), 'stroke-width': 3 }, prod);
    }
    if (op.texto && rotuloR && ctx.texto) {
      var tx = ctx.texto([300, rotuloR.y + rotuloR.h * 0.42], String(op.texto), 0);
      tx.style.color = escuro ? P.sup : P.tinta;
      tx.style.fontSize = '36px';
      g.__textoRotulo = tx;
    }
    var realce = el('path', { d: corpoD || 'M0 0', fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g);

    // Brilhos (estrelinhas de 4 pontas) em volta.
    var estrelas = el('g', null, g);
    var lista = [[130, 360, 16], [470, 300, 22], [480, 620, 12], [120, 700, 14]].map(function (s) {
      return el('path', { d: 'M' + s[0] + ' ' + (s[1] - s[2]) + ' Q ' + s[0] + ' ' + s[1] + ' ' + (s[0] + s[2]) + ' ' + s[1] + ' Q ' + s[0] + ' ' + s[1] + ' ' + s[0] + ' ' + (s[1] + s[2]) + ' Q ' + s[0] + ' ' + s[1] + ' ' + (s[0] - s[2]) + ' ' + s[1] + ' Q ' + s[0] + ' ' + s[1] + ' ' + s[0] + ' ' + (s[1] - s[2]) + ' Z', fill: P.acento, opacity: 0 }, estrelas);
    });

    var nivelAtual = ctx.contador ? 0 : nivel;
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (tipo === 'caixa') {
          var c = g.__caixa;
          if (p.tipo === 'tampa') return { alvos: [c.topo], ponto: c.centroTopo, lado: 'dir' };
          if (p.tipo === 'produto' || p.tipo === 'caixa' || p.tipo === 'rotulo') return { alvos: [c.dir], ponto: [430, 480], lado: 'dir' };
          return null;
        }
        if (p.tipo === 'tampa') return { alvos: tampa.querySelectorAll ? Array.prototype.slice.call(tampa.children) : [tampa], ponto: [338, tipo === 'pote' ? 500 : 230], lado: 'dir' };
        if (p.tipo === 'rotulo') return { alvos: [rotulo], ponto: [rotuloR.x, rotuloR.y + rotuloR.h / 2], lado: 'esq' };
        if (p.tipo === 'conteudo') return { alvos: [conteudo], ponto: [interior.x + interior.w, yNivel(Math.min(nivel, 0.95)) + 60], lado: 'dir' };
        if (p.tipo === 'produto' || p.tipo === 'caixa') return { alvos: [realce], ponto: [400, 500], lado: 'dir', contorno: true };
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(pedestal, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t);
        tl.fromTo(prod, { opacity: 0, y: -60 }, { opacity: 1, y: 0, duration: d * 0.7, ease: 'back.out(1.4)', immediateRender: false }, t + d * 0.1);
        tl.fromTo(tampa, { y: -40 }, { y: 0, duration: d * 0.5, ease: 'back.out(2)', immediateRender: false }, t + d * 0.35);
        if (g.__textoRotulo) tl.fromTo(g.__textoRotulo, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + d * 0.6);
        lista.forEach(function (e, i) {
          tl.fromTo(e, { opacity: 0 }, { opacity: 0.9, duration: 0.2, immediateRender: false }, t + d * 0.6 + i * 0.12);
        });
      },
      contar: function (tl, passos) {
        if (!conteudo) return;
        var de = Number(ctx.de) || 0, ate = Number(ctx.ate) || 1;
        passos.forEach(function (p) {
          var f = nivel * Math.max(0, Math.min(1, (p.v - de) / Math.max(1e-6, ate - de)));
          tl.to([conteudo, topoLiq], { attr: { y: yNivel(f), cy: yNivel(f) }, duration: 0.2, ease: 'power1.out' }, p.t);
          nivelAtual = f;
        });
      },
      destacar: function (tl, nome, t) {
        var pt = this.parte(nome);
        if (!pt) return;
        if (pt.contorno) { tl.fromTo(realce, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t); return; }
        var p = B.nomeParte(nome);
        if (p.tipo === 'conteudo') {
          tl.to(pt.alvos, { fill: P.acento, duration: 0.2 }, t);
          tl.fromTo(brilho, { opacity: 0.6 }, { opacity: escuro ? 0.2 : 0.5, duration: 0.5, immediateRender: false }, t);
          return;
        }
        B.acender(tl, pt.alvos, t, P.acento);
      },
      vida: function (tl, t0, t1) {
        // As estrelinhas piscam em tempos fixos; o brilho do vidro corre devagar.
        lista.forEach(function (e, i) {
          for (var tt = t0 + 1.2 + i * 0.3; tt < t1; tt += 1.3) {
            tl.to(e, { opacity: 0.2, duration: 0.3 }, tt);
            tl.to(e, { opacity: 0.9, duration: 0.3 }, tt + 0.3);
          }
        });
        if (brilho) tl.fromTo(brilho, { x: 0 }, { x: interior.w * 0.55, duration: Math.max(0.5, t1 - t0), ease: 'sine.inOut', immediateRender: false }, t0);
        void nivelAtual;
      },
    };
  },
});
