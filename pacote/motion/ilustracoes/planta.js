/* Ilustração `planta` (V18): a planta de um apartamento em vista isométrica, em corte (paredes
 * baixas na frente), com móveis simples, cômodos que acendem e a metragem.
 * Partes: planta, comodo[suite1], comodo[suite2], comodo[sala], comodo[cozinha], comodo[varanda],
 * comodo[banho1], comodo[banho2], moveis (V19: com "moveis" pedida, a planta entra vazia e se
 * mobília quando a parte acende).
 * Contador: m² (os cômodos aparecem um a um conforme a metragem soma).
 * Opções: semente.
 */
B.registrar('planta', {
  vb: [-8, 145, 820, 810],
  partes: ['planta', 'comodo[suite1]', 'comodo[suite2]', 'comodo[sala]', 'comodo[cozinha]', 'comodo[varanda]', 'comodo[banho1]', 'comodo[banho2]', 'moveis'],
  ilustrativo: true,
  selo: 'Planta ilustrativa',
  contador: true,
  opcoes: { semente: 1 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs;
    var escuro = P.escuro;
    var LX = 10, LY = 7.2;
    var S = 58;
    var ANG = 42;
    var Pp = B.iso(S, 400 - ((LX - LY) * Math.cos((ANG * Math.PI) / 180) * S) / 2, 200, ANG);
    var H = 0.8, HF = 0.3, E = 0.16; // altura da parede de trás, da frente (corte) e espessura

    var comodos = [
      { id: 'suite1', x: 0, y: 0, w: 3.6, d: 3.6 },
      { id: 'banho1', x: 3.6, y: 0, w: 1.6, d: 1.8 },
      { id: 'banho2', x: 3.6, y: 1.8, w: 1.6, d: 1.8 },
      { id: 'suite2', x: 5.2, y: 0, w: 3.4, d: 3.6 },
      { id: 'cozinha', x: 8.6, y: 0, w: 1.4, d: 3.6 },
      { id: 'sala', x: 0, y: 3.6, w: 6.6, d: 3.6 },
      { id: 'varanda', x: 6.6, y: 3.6, w: 3.4, d: 3.6 },
    ];

    // ---- laje (sombra + espessura).
    var laje = el('g', null, g);
    var sombra = B.poligono([Pp(0.4, 0.6, -0.5), Pp(LX + 0.6, 0.6, -0.5), Pp(LX + 0.6, LY + 0.8, -0.5), Pp(0.4, LY + 0.8, -0.5)], { fill: P.fundo, opacity: escuro ? 0.35 : 0.12 }, laje);
    B.caixaIso(Pp, -0.15, -0.15, -0.3, LX + 0.3, LY + 0.3, 0.3, { esq: P.tom(escuro ? 0.22 : 0.18), dir: P.tom(escuro ? 0.3 : 0.12), topo: P.tom(0.1) }, laje);
    void sombra;

    // ---- pisos dos cômodos.
    var pisos = el('g', null, g);
    comodos.forEach(function (c, i) {
      var tom = c.id === 'varanda' ? B.mix(P.tom(escuro ? 0.14 : 0.06), P.acento, 0.18) : c.id.indexOf('banho') === 0 || c.id === 'cozinha' ? P.tom(escuro ? 0.17 : 0.09) : P.tom(escuro ? 0.1 + (i % 2) * 0.02 : 0.04 + (i % 2) * 0.02);
      c.cor = tom;
      c.piso = B.poligono([Pp(c.x, c.y, 0), Pp(c.x + c.w, c.y, 0), Pp(c.x + c.w, c.y + c.d, 0), Pp(c.x, c.y + c.d, 0)], { fill: tom, stroke: P.tom(escuro ? 0.22 : 0.2), 'stroke-width': 1 }, pisos);
      c.area = c.w * c.d;
      // Ladrilho no banheiro e na cozinha; deque na varanda.
      if (c.id.indexOf('banho') === 0 || c.id === 'cozinha') {
        for (var gx = c.x + 0.6; gx < c.x + c.w; gx += 0.6) el('line', { x1: Pp(gx, c.y, 0)[0], y1: Pp(gx, c.y, 0)[1], x2: Pp(gx, c.y + c.d, 0)[0], y2: Pp(gx, c.y + c.d, 0)[1], stroke: P.tom(escuro ? 0.22 : 0.15), 'stroke-width': 1 }, pisos);
        for (var gy = c.y + 0.6; gy < c.y + c.d; gy += 0.6) el('line', { x1: Pp(c.x, gy, 0)[0], y1: Pp(c.x, gy, 0)[1], x2: Pp(c.x + c.w, gy, 0)[0], y2: Pp(c.x + c.w, gy, 0)[1], stroke: P.tom(escuro ? 0.22 : 0.15), 'stroke-width': 1 }, pisos);
      }
      if (c.id === 'varanda') {
        for (var dy = c.y + 0.3; dy < c.y + c.d; dy += 0.3) el('line', { x1: Pp(c.x, dy, 0)[0], y1: Pp(c.x, dy, 0)[1], x2: Pp(c.x + c.w, dy, 0)[0], y2: Pp(c.x + c.w, dy, 0)[1], stroke: B.mix(c.cor, P.fundo, 0.35), 'stroke-width': 1.2 }, pisos);
      }
    });
    // Brilho do cômodo aceso (por cima do piso, embaixo dos móveis).
    var acesos = el('g', null, g);
    comodos.forEach(function (c) {
      c.luz = B.poligono([Pp(c.x + 0.05, c.y + 0.05, 0.01), Pp(c.x + c.w - 0.05, c.y + 0.05, 0.01), Pp(c.x + c.w - 0.05, c.y + c.d - 0.05, 0.01), Pp(c.x + 0.05, c.y + c.d - 0.05, 0.01)], { fill: P.acento, opacity: 0 }, acesos);
    });

    // ---- paredes e móveis (caixas), do fundo para a frente.
    var caixas = [];
    var cP = { esq: P.tom(escuro ? 0.3 : 0.22), dir: P.tom(escuro ? 0.42 : 0.12), topo: P.tom(escuro ? 0.7 : 0.55), linha: P.tom(escuro ? 0.5 : 0.45), lw: 0.8 };
    function parede(x0, y0, x1, y1, h) {
      var hor = y0 === y1;
      caixas.push({ x: Math.min(x0, x1) - (hor ? 0 : E / 2), y: Math.min(y0, y1) - (hor ? E / 2 : 0), w: hor ? Math.abs(x1 - x0) : E, d: hor ? E : Math.abs(y1 - y0), h: h, cores: cP, tipo: 'parede' });
    }
    // Paredes de trás (altas) e da frente (baixas, em corte).
    parede(0, 0, LX, 0, H);
    parede(0, 0, 0, LY, H);
    parede(LX, 0, LX, 3.6, HF);
    parede(0, LY, 6.6, LY, HF);
    // Internas (com vãos de porta).
    parede(3.6, 0, 3.6, 3.6, H);
    parede(5.2, 0, 5.2, 3.6, H);
    parede(3.6, 1.8, 5.2, 1.8, H);
    parede(0, 3.6, 2.8, 3.6, H);
    parede(3.6, 3.6, 4.4, 3.6, H);
    parede(5.2, 3.6, 7.6, 3.6, H);
    parede(8.6, 0, 8.6, 2.4, H);
    // Varanda: guarda-corpo de vidro (fino, translúcido) e a porta de correr.
    var vidro = { esq: B.alfa(P.acento2, 0.25), dir: B.alfa(P.acento2, 0.35), topo: P.tom(0.6), linha: B.alfa(P.tinta, 0.4), lw: 0.8 };
    caixas.push({ x: LX - E / 2, y: 3.6, w: E, d: LY - 3.6, h: 0.55, cores: vidro, tipo: 'vidro' });
    caixas.push({ x: 6.6, y: LY - E / 2, w: LX - 6.6, d: E, h: 0.55, cores: vidro, tipo: 'vidro' });
    caixas.push({ x: 6.6 - E / 2, y: 4.4, w: E, d: 2.2, h: 0.8, cores: vidro, tipo: 'vidro' });
    // Móveis.
    var cM = { esq: P.tom(escuro ? 0.26 : 0.16), dir: P.tom(escuro ? 0.34 : 0.08), topo: P.tom(escuro ? 0.48 : 0.02), linha: P.tom(escuro ? 0.4 : 0.35), lw: 0.8 };
    var cCama = { esq: P.tom(escuro ? 0.3 : 0.14), dir: P.tom(escuro ? 0.4 : 0.07), topo: P.tom(escuro ? 0.62 : 0.0), linha: P.tom(escuro ? 0.45 : 0.3), lw: 0.8 };
    var cTec = { esq: B.mix(P.tom(0.3), P.acento2, 0.3), dir: B.mix(P.tom(0.4), P.acento2, 0.3), topo: B.mix(P.tom(0.55), P.acento2, 0.35), linha: P.tom(0.4), lw: 0.8 };
    function movel(x, y, w, d, h, cores, z) { caixas.push({ x: x, y: y, w: w, d: d, h: h, z: z || 0, cores: cores, tipo: 'movel' }); }
    movel(0.5, 0.5, 2.0, 2.2, 0.28, cCama); // cama suíte 1
    movel(0.5, 0.5, 0.45, 2.2, 0.55, cM); // cabeceira
    movel(1.0, 2.9, 1.6, 0.4, 0.3, cTec); // banco
    movel(5.7, 0.5, 2.0, 2.2, 0.28, cCama); // cama suíte 2
    movel(5.7, 0.5, 0.45, 2.2, 0.55, cM);
    movel(3.8, 0.2, 0.5, 0.7, 0.4, cM); // pia banho 1
    movel(4.5, 2.6, 0.5, 0.8, 0.4, cM); // pia banho 2
    movel(8.75, 0.2, 1.1, 2.2, 0.42, cM); // bancada da cozinha
    movel(0.4, 6.2, 2.8, 0.7, 0.32, cTec); // sofá
    movel(0.4, 6.75, 2.8, 0.2, 0.6, cTec); // encosto
    movel(1.2, 4.9, 1.2, 0.8, 0.12, cM); // mesa de centro
    movel(4.0, 4.4, 1.6, 1.0, 0.36, cM); // mesa de jantar
    movel(7.6, 4.7, 1.4, 1.1, 0.36, cM); // mesa da varanda
    movel(9.1, 3.8, 0.7, 0.9, 0.5, cM); // churrasqueira (gourmet)
    caixas.sort(function (a, b) { return a.x + a.w / 2 + a.y + a.d / 2 - (b.x + b.w / 2 + b.y + b.d / 2); });
    var gCaixas = el('g', null, g);
    var paredes = [], moveis = [];
    caixas.forEach(function (c) {
      var cx = B.caixaIso(Pp, c.x, c.y, c.z || 0, c.w, c.d, c.h, c.cores, gCaixas);
      c.g = cx.g;
      c.yBase = Pp(c.x + c.w, c.y + c.d, 0)[1];
      c.xBase = Pp(c.x + c.w, c.y + c.d, 0)[0];
      (c.tipo === 'movel' ? moveis : paredes).push(c);
    });
    // Plantas na varanda (círculos).
    var plantas = el('g', null, g);
    [[9.6, 6.7], [7.0, 6.8]].forEach(function (p) {
      var c = Pp(p[0], p[1], 0.55);
      el('ellipse', { cx: c[0], cy: c[1], rx: 15, ry: 11, fill: B.mix(P.sup, P.sucesso, escuro ? 0.55 : 0.5) }, plantas);
    });

    // ---- contorno da planta (acende em "planta") e cotas.
    var contorno = el('path', { d: B.caminho([Pp(0, 0, 0), Pp(LX, 0, 0), Pp(LX, LY, 0), Pp(0, LY, 0)], true), fill: 'none', stroke: P.acento, 'stroke-width': 5, 'stroke-linejoin': 'round', opacity: 0 }, g);
    var cotaA = Pp(0, LY + 0.7, 0), cotaB = Pp(LX, LY + 0.7, 0), cotaC = Pp(LX + 0.7, 0, 0), cotaD = Pp(LX + 0.7, LY, 0);
    var cotas = el('g', { opacity: 0 }, g);
    el('line', { x1: cotaA[0], y1: cotaA[1], x2: cotaB[0], y2: cotaB[1], stroke: P.acento, 'stroke-width': 2.5 }, cotas);
    el('line', { x1: cotaC[0], y1: cotaC[1], x2: cotaD[0], y2: cotaD[1], stroke: P.acento, 'stroke-width': 2.5 }, cotas);
    [cotaA, cotaB, cotaC, cotaD].forEach(function (p) { el('circle', { cx: p[0], cy: p[1], r: 5, fill: P.acento }, cotas); });

    // V19: com a parte "moveis" pedida, a planta entra vazia (só pisos e paredes) e os móveis
    // entram quando a parte acende (a planta "se mobília" na fala).
    var vazia = (ctx.partes || []).some(function (n) { return B.nomeParte(n).tipo === 'moveis'; });
    function mobiliar(tl, t, d) {
      moveis.forEach(function (c, i) {
        tl.fromTo(c.g, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t + (i / moveis.length) * d);
        B.escalar(tl, c.g, c.xBase, c.yBase, [1, 0.3], [1, 1], t + (i / moveis.length) * d, 0.25, 'back.out(2)');
      });
      tl.fromTo(plantas, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + d * 0.6);
    }

    function porId(id) { return comodos.filter(function (c) { return c.id === id; })[0] || null; }

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        // O rótulo da metragem fica na cota da direita, abaixo dela (fora da planta).
        if (p.tipo === 'planta') return { alvos: [contorno], ponto: Pp(LX + 0.7, LY * 0.5, 0), lado: 'baixo' };
        if (p.tipo === 'moveis') return { alvos: [gCaixas], ponto: Pp(2.2, 5.3, 0.3), lado: 'baixo' };
        if (p.tipo === 'comodo') {
          var id = p.id.replace(/[^a-z0-9]/g, '');
          if (id === 'suite') id = 'suite1';
          if (id === 'banho' || id === 'banheiro') id = 'banho1';
          var c = porId(id);
          if (!c) return null;
          var centro = Pp(c.x + c.w / 2, c.y + c.d / 2, 0);
          return { alvos: [c.luz], ponto: centro, lado: c.id === 'varanda' || c.id === 'sala' ? 'baixo' : centro[0] < 400 ? 'esq' : 'dir', comodo: c };
        }
        return null;
      },
      entrar: function (tl, t, d) {
        B.escalar(tl, laje, 400, 400, [0.7, 0.7], [1, 1], t, d * 0.5, 'power3.out');
        tl.fromTo(laje, { opacity: 0 }, { opacity: 1, duration: d * 0.3, immediateRender: false }, t);
        if (ctx.contador) tl.set(pisos, { opacity: 1 }, 0);
        else tl.fromTo(pisos, { opacity: 0 }, { opacity: 1, duration: d * 0.3, immediateRender: false }, t + d * 0.15);
        if (ctx.contador) comodos.forEach(function (c) { tl.set(c.piso, { opacity: 0.25 }, 0); });
        // As paredes sobem do piso; os móveis entram depois.
        paredes.forEach(function (c, i) { B.escalar(tl, c.g, c.xBase, c.yBase, [1, 0.001], [1, 1], t + d * 0.25 + (i / paredes.length) * d * 0.35, 0.28, 'power3.out'); });
        if (vazia) {
          moveis.forEach(function (c) { tl.set(c.g, { opacity: 0 }, 0); });
          tl.set(plantas, { opacity: 0 }, 0);
          return;
        }
        moveis.forEach(function (c, i) {
          tl.fromTo(c.g, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t + d * 0.55 + (i / moveis.length) * d * 0.4);
          B.escalar(tl, c.g, c.xBase, c.yBase, [1, 0.3], [1, 1], t + d * 0.55 + (i / moveis.length) * d * 0.4, 0.25, 'back.out(2)');
        });
        tl.fromTo(plantas, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + d);
      },
      contar: function (tl, passos) {
        // Os cômodos acendem na ordem em que a área soma (de 0 até o total).
        var de = Number(ctx.de) || 0, ate = Number(ctx.ate) || 72;
        var ordem = ['sala', 'varanda', 'suite1', 'suite2', 'cozinha', 'banho1', 'banho2'].map(porId);
        var total = ordem.reduce(function (s, c) { return s + c.area; }, 0);
        var acum = 0;
        var limiares = ordem.map(function (c) { acum += c.area; return de + ((ate - de) * acum) / total; });
        var feito = 0;
        passos.forEach(function (p) {
          while (feito < ordem.length && p.v >= limiares[feito] - 1e-6) {
            var c = ordem[feito];
            tl.to(c.piso, { opacity: 1, duration: 0.15 }, p.t);
            tl.fromTo(c.luz, { opacity: 0.7 }, { opacity: 0, duration: 0.5, ease: 'power2.out', immediateRender: false }, p.t);
            feito++;
          }
        });
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'moveis') {
          mobiliar(tl, t, 0.6);
          return;
        }
        if (p.tipo === 'planta') {
          tl.fromTo(contorno, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t);
          tl.fromTo(cotas, { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, t);
          return;
        }
        var pt = this.parte(nome);
        if (!pt) return;
        tl.fromTo(pt.alvos, { opacity: 0 }, { opacity: escuro ? 0.8 : 0.65, duration: 0.2, ease: 'power2.out', immediateRender: false }, t);
      },
    };
  },
});
