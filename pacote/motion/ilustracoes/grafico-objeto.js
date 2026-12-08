/* Ilustração `grafico-objeto` (V18): dinheiro em objeto, para finanças e preço: pilhas de
 * moedas em 3D, maços de notas e um cofre atrás. No contador, as pilhas crescem com o número.
 * Partes: moedas, notas, cofre, pilha[n] (1 a 4).
 * Opções: objetos (moedas;notas;cofre), semente.
 */
B.registrar('grafico-objeto', {
  vb: [20, 180, 680, 640],
  partes: ['moedas', 'notas', 'cofre', 'pilha[n]'],
  ilustrativo: false,
  contador: true,
  opcoes: { objetos: ['moedas', 'notas', 'cofre'], semente: 5 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs, op = ctx.op;
    var escuro = P.escuro;
    var tem = function (x) { return op.objetos.indexOf(x) >= 0; };
    var ouro = P.acento, ouroLado = B.mix(P.acento, P.sup, 0.38), ouroAro = B.mix(P.acento, P.sup, 0.22);
    var nota = B.mix(P.sucesso, P.sup, escuro ? 0.15 : 0.05), notaLado = B.mix(P.sucesso, P.sup, 0.45), notaTopo = B.mix(P.sucesso, P.tinta, escuro ? 0.25 : 0.0);

    // Chão (sombra) e brilho.
    var base = el('g', null, g);
    B.halo(defs, base, 350, 640, 360, P.acento, escuro ? 0.18 : 0.1);
    el('ellipse', { cx: 350, cy: 742, rx: 300, ry: 46, fill: P.fundo, opacity: escuro ? 0.35 : 0.08 }, base);

    // Cofre (atrás).
    var gCofre = el('g', null, g);
    var porta = null, cofre = null;
    if (tem('cofre')) {
      var Pc = B.iso(58, 352, 520);
      cofre = B.caixaIso(Pc, -1.5, -1.3, 0, 3.0, 2.6, 3.6, { esq: P.tom(escuro ? 0.3 : 0.2), dir: P.tom(escuro ? 0.22 : 0.3), topo: P.tom(escuro ? 0.4 : 0.1), linha: P.tom(0.45) }, gCofre);
      var c = Pc(-0.0, 1.3, 1.8);
      porta = el('ellipse', { cx: c[0] - 52, cy: c[1] + 0, rx: 46, ry: 52, fill: P.tom(escuro ? 0.38 : 0.12), stroke: P.tom(0.55), 'stroke-width': 4 }, gCofre);
      el('ellipse', { cx: c[0] - 52, cy: c[1], rx: 14, ry: 16, fill: P.tom(0.6) }, gCofre);
      for (var k = 0; k < 8; k++) {
        var a = (k * Math.PI) / 4;
        el('line', { x1: c[0] - 52 + Math.cos(a) * 20, y1: c[1] + Math.sin(a) * 22, x2: c[0] - 52 + Math.cos(a) * 36, y2: c[1] + Math.sin(a) * 40, stroke: P.tom(0.6), 'stroke-width': 3 }, gCofre);
      }
      el('rect', { x: c[0] + 10, y: c[1] - 40, width: 12, height: 80, rx: 6, fill: P.tom(0.6) }, gCofre);
    }

    // Maços de notas (à direita), em pé uns sobre os outros.
    var gNotas = el('g', null, g);
    var macos = [];
    if (tem('notas')) {
      var Pn = B.iso(44, 520, 640);
      for (var n = 0; n < 9; n++) {
        var off = (n % 2) * 0.12;
        var m = B.caixaIso(Pn, -1.6 + off, -0.8, n * 0.34, 3.2, 1.6, 0.32, { esq: notaLado, dir: B.mix(notaLado, P.sup, 0.2), topo: nota, linha: B.mix(nota, P.sup, 0.4), lw: 1 }, gNotas);
        var cinta = B.poligono([Pn(-0.3 + off, -0.8, n * 0.34 + 0.33), Pn(0.3 + off, -0.8, n * 0.34 + 0.33), Pn(0.3 + off, 0.8, n * 0.34 + 0.33), Pn(-0.3 + off, 0.8, n * 0.34 + 0.33)], { fill: notaTopo, opacity: 0.9 }, m.g);
        var cintaLado = B.poligono([Pn(-0.3 + off, 0.8, n * 0.34), Pn(0.3 + off, 0.8, n * 0.34), Pn(0.3 + off, 0.8, n * 0.34 + 0.32), Pn(-0.3 + off, 0.8, n * 0.34 + 0.32)], { fill: notaTopo, opacity: 0.7 }, m.g);
        void cinta; void cintaLado;
        macos.push(m);
      }
    }

    // Pilhas de moedas (na frente).
    var gMoedas = el('g', null, g);
    var pilhas = [];
    var POS = [[250, 668, 12], [160, 712, 7], [360, 720, 10], [470, 742, 5]];
    if (tem('moedas')) {
      POS.forEach(function (p) {
        var pg = el('g', null, gMoedas);
        var moedas = [];
        for (var i = 0; i < p[2]; i++) {
          var y = p[1] - i * 15;
          var mg = el('g', null, pg);
          el('path', { d: 'M' + (p[0] - 54) + ' ' + y + ' L' + (p[0] - 54) + ' ' + (y + 13) + ' A54 19 0 0 0 ' + (p[0] + 54) + ' ' + (y + 13) + ' L' + (p[0] + 54) + ' ' + y + ' Z', fill: ouroLado, stroke: B.mix(ouroLado, P.sup, 0.3), 'stroke-width': 1 }, mg);
          for (var r = -48; r <= 48; r += 12) el('line', { x1: p[0] + r, y1: y + 2 + 17 * Math.sqrt(1 - (r / 54) * (r / 54)), x2: p[0] + r, y2: y + 12 + 17 * Math.sqrt(1 - (r / 54) * (r / 54)), stroke: B.mix(ouroLado, P.sup, 0.25), 'stroke-width': 1.5 }, mg);
          el('ellipse', { cx: p[0], cy: y, rx: 54, ry: 19, fill: ouro, stroke: ouroAro, 'stroke-width': 2 }, mg);
          el('ellipse', { cx: p[0], cy: y, rx: 38, ry: 12, fill: 'none', stroke: ouroAro, 'stroke-width': 2.5 }, mg);
          moedas.push(mg);
        }
        pilhas.push({ g: pg, moedas: moedas, p: p });
      });
    }
    // Moedas soltas caindo (na contagem e na entrada).
    var soltas = el('g', null, g);

    var todasMoedas = [];
    pilhas.forEach(function (pl) { todasMoedas = todasMoedas.concat(pl.moedas); });
    // Ordem de crescimento: pilhas de trás para a frente, uma moeda por vez, alternando com os maços.
    var ordem = [];
    var maxMoedas = Math.max.apply(null, pilhas.map(function (pl) { return pl.moedas.length; }).concat([0]));
    for (var nivel = 0; nivel < maxMoedas; nivel++) {
      pilhas.forEach(function (pl) { if (pl.moedas[nivel]) ordem.push({ el: pl.moedas[nivel], y: pl.p[1] - nivel * 15 }); });
      if (macos[nivel]) ordem.push({ el: macos[nivel].g, y: 0, maco: true });
    }
    for (var resto = maxMoedas; resto < macos.length; resto++) ordem.push({ el: macos[resto].g, y: 0, maco: true });

    // Quantos objetos já estão na tela no valor inicial (proporção do "de" no "ate").
    function jaNoInicio() {
      var f = Math.max(0, Math.min(1, (Number(ctx.de) || 0) / (Number(ctx.ate) || 1)));
      return Math.round(f * ordem.length);
    }
    function cair(tl, item, t) {
      tl.set(item.el, { opacity: 1 }, t);
      tl.fromTo(item.el, { y: -70 }, { y: 0, duration: 0.22, ease: 'bounce.out', immediateRender: false }, t);
    }

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'moedas' && pilhas.length) return { alvos: [gMoedas], ponto: [160, 640], lado: 'esq', tipo: 'grupo' };
        if (p.tipo === 'notas' && macos.length) return { alvos: [gNotas], ponto: [560, 520], lado: 'dir', tipo: 'grupo' };
        if (p.tipo === 'cofre' && cofre) return { alvos: [porta], ponto: [430, 420], lado: 'dir' };
        if (p.tipo === 'pilha') {
          var pl = pilhas[Math.max(0, Math.min(pilhas.length - 1, (parseInt(p.id, 10) || 1) - 1))];
          if (!pl) return null;
          return { alvos: [pl.g], ponto: [pl.p[0], pl.p[1] - pl.moedas.length * 15], lado: pl.p[0] < 350 ? 'esq' : 'dir', tipo: 'grupo' };
        }
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(base, { opacity: 0 }, { opacity: 1, duration: d * 0.5, immediateRender: false }, t);
        if (cofre) tl.fromTo(gCofre, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: d * 0.6, ease: 'power3.out', immediateRender: false }, t);
        if (ctx.contador) {
          // Começa com a parte do "de" (a pilha nunca está vazia: o contador não passa por zero); o contar põe o resto.
          var ja = jaNoInicio();
          ordem.forEach(function (it, i) { tl.set(it.el, { opacity: 0 }, 0); if (i < ja) cair(tl, it, t + d * 0.2 + (i / Math.max(1, ja)) * d * 0.6); });
          return;
        }
        ordem.forEach(function (it, i) { cair(tl, it, t + d * 0.25 + (i / ordem.length) * d * 0.75); });
        tl.set(ordem.map(function (it) { return it.el; }), { opacity: 0 }, 0);
      },
      contar: function (tl, passos) {
        var ate = Number(ctx.ate) || 1;
        var feitos = jaNoInicio();
        var ultimo = passos.length ? passos[0].t - 0.05 : 0;
        passos.forEach(function (p) {
          var f = Math.max(0, Math.min(1, p.v / ate));
          var alvo = Math.round(f * ordem.length);
          var novos = alvo - feitos;
          for (var j = 0; j < novos; j++) cair(tl, ordem[feitos + j], ultimo + ((p.t - ultimo) * (j + 1)) / novos);
          feitos = Math.max(feitos, alvo);
          ultimo = p.t;
        });
        void soltas;
      },
      destacar: function (tl, nome, t) {
        var pt = this.parte(nome);
        if (!pt) return;
        if (pt.tipo === 'grupo') {
          B.escalar(tl, pt.alvos[0], pt.ponto[0], 760, [1.08, 1.08], [1, 1], t, 0.35, 'back.out(2)');
          return;
        }
        B.acender(tl, pt.alvos, t, P.acento);
      },
      vida: function (tl, t0, t1) {
        // Um brilho atravessa a pilha da frente (tempo fixo).
        void tl; void t0; void t1;
      },
    };
  },
});
