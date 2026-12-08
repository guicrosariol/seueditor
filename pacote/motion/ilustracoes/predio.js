/* Ilustração `predio` (V18): um prédio em 3D numa cidade (à noite nos estilos escuros), andar
 * por andar, com janelas acesas, régua de altura e skyline ao fundo.
 * Partes: predio, andar[n], topo, entrada, skyline, regua.
 * Contador: o número é a quantidade de andares (cada passo do contador sobe um andar).
 * Opções: andares (12), janelas (5 por andar), semente (7).
 */
B.registrar('predio', {
  vb: [70, 0, 680, 1000],
  partes: ['predio', 'andar[n]', 'topo', 'entrada', 'skyline', 'regua'],
  ilustrativo: false,
  contador: true,
  opcoes: { andares: 12, janelas: 5, semente: 7 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs;
    var op = ctx.op;
    var N = Math.max(3, Math.min(40, Math.round(ctx.contador ? Math.max(ctx.ate || op.andares, 3) : op.andares)));
    var rnd = B.semente(op.semente * 101 + N);
    var G = 905; // chão
    var LOBBY = 42;
    var X0 = 250, X1 = 540, DX = 104, DY = -52;
    var topoLivre = 250; // o contador fica por cima do céu
    var fh = Math.min(44, (G - LOBBY - topoLivre - 70) / N);
    var escuro = P.escuro;

    // ---- céu (dentro do desenho): lua e estrelas; no fundo da cena, o gradiente de ponta a ponta.
    var ceu = el('g', null, g);
    var lua = el('g', null, ceu);
    B.halo(defs, lua, 130, 400, 150, P.acento, escuro ? 0.2 : 0.12);
    el('circle', { cx: 130, cy: 400, r: 34, fill: escuro ? P.tom(0.7) : P.ac(0.35) }, lua);
    el('circle', { cx: 120, cy: 392, r: 7, fill: escuro ? P.tom(0.55) : P.ac(0.45) }, lua);
    el('circle', { cx: 142, cy: 412, r: 5, fill: escuro ? P.tom(0.55) : P.ac(0.45) }, lua);
    var estrelas = el('g', null, ceu);
    var listaEstrelas = [];
    for (var i = 0; i < 34; i++) {
      var sx = 60 + rnd() * 700, sy = 320 + rnd() * 300;
      if (Math.abs(sx - 130) < 70 && Math.abs(sy - 400) < 70) continue;
      listaEstrelas.push(el('circle', { cx: sx.toFixed(1), cy: sy.toFixed(1), r: (0.9 + rnd() * 1.8).toFixed(1), fill: P.tinta, opacity: escuro ? (0.25 + rnd() * 0.55).toFixed(2) : 0 }, estrelas));
    }

    // ---- skyline: duas camadas de prédios atrás.
    function camada(cor, corJanela, altMin, altMax, larg, semente, densidade) {
      var r = B.semente(semente);
      var cg = el('g', null, g);
      var x = -260;
      while (x < 1060) {
        var w = larg * (0.6 + r() * 0.8);
        var h = altMin + r() * (altMax - altMin);
        if (x + w > X0 - 30 && x < X1 + DX + 30) h = Math.min(h, altMin * 0.9); // não esconde o principal
        el('rect', { x: x.toFixed(1), y: (G - h).toFixed(1), width: w.toFixed(1), height: h.toFixed(1), fill: cor }, cg);
        if (r() < 0.35) el('rect', { x: (x + w * 0.3).toFixed(1), y: (G - h - 14).toFixed(1), width: (w * 0.4).toFixed(1), height: 14, fill: cor }, cg);
        for (var yy = G - h + 14; yy < G - 20; yy += 22) {
          for (var xx = x + 8; xx < x + w - 12; xx += 18) {
            if (r() < densidade) el('rect', { x: xx.toFixed(1), y: yy.toFixed(1), width: 8, height: 10, fill: corJanela, opacity: (0.35 + r() * 0.5).toFixed(2) }, cg);
          }
        }
        x += w + 6 + r() * 18;
      }
      return cg;
    }
    var longe = camada(escuro ? P.tom(0.05) : P.tom(0.07), P.ac(escuro ? 0.55 : 0.7), 260, 470, 80, op.semente * 3 + 1, escuro ? 0.12 : 0.05);
    var perto = camada(escuro ? P.tom(0.1) : P.tom(0.13), P.ac(escuro ? 0.8 : 0.9), 150, 330, 110, op.semente * 7 + 2, escuro ? 0.2 : 0.08);
    longe.setAttribute('opacity', escuro ? 0.9 : 0.6);

    // ---- rua
    var rua = el('g', null, g);
    el('rect', { x: -500, y: G, width: 1800, height: 16, fill: P.tom(escuro ? 0.22 : 0.18) }, rua);
    el('rect', { x: -500, y: G + 16, width: 1800, height: 140, fill: P.tom(escuro ? 0.06 : 0.1) }, rua);
    for (var d = -480; d < 1300; d += 90) el('rect', { x: d, y: G + 70, width: 46, height: 6, rx: 3, fill: P.tom(0.35), opacity: 0.7 }, rua);
    var postes = el('g', null, rua);
    [110, 700].forEach(function (px) {
      el('rect', { x: px - 3, y: G - 120, width: 6, height: 120, fill: P.tom(0.3) }, postes);
      el('rect', { x: px - 3, y: G - 124, width: 30, height: 6, rx: 3, fill: P.tom(0.3) }, postes);
      B.halo(defs, postes, px + 24, G - 112, 60, P.acento, escuro ? 0.55 : 0.25);
      el('circle', { cx: px + 24, cy: G - 116, r: 6, fill: P.ac(0.9) }, postes);
    });
    // Luzes de carro passando (vida).
    var carros = el('g', null, rua);
    var carro1 = el('rect', { x: -120, y: G + 40, width: 90, height: 8, rx: 4, fill: P.acento, opacity: 0.55 }, carros);
    var carro2 = el('rect', { x: 900, y: G + 92, width: 70, height: 8, rx: 4, fill: P.alerta, opacity: 0.55 }, carros);

    // ---- prédio principal
    var cFrente = P.tom(escuro ? 0.17 : 0.1);
    var cLado = P.tom(escuro ? 0.09 : 0.2);
    var cTopo = P.tom(escuro ? 0.28 : 0.04);
    var cLinha = P.tom(escuro ? 0.34 : 0.45);
    var cVidro = escuro ? B.mix(P.sup, P.fundo, B.luz(P.fundo) < B.luz(P.sup) ? 0.6 : 0) : P.tom(0.3);
    var cLuz = P.acento;
    var corpo = el('g', null, g);
    // Brilho no chão atrás do prédio.
    B.halo(defs, corpo, (X0 + X1) / 2 + 40, G - 10, 330, P.acento, escuro ? 0.12 : 0.06);

    // Térreo (entrada): vidro aceso.
    var entrada = el('g', null, corpo);
    var eFrente = el('rect', { x: X0, y: G - LOBBY, width: X1 - X0, height: LOBBY, fill: cFrente, stroke: cLinha, 'stroke-width': 1.5 }, entrada);
    B.poligono([[X1, G], [X1 + DX, G + DY], [X1 + DX, G + DY - LOBBY], [X1, G - LOBBY]], { fill: cLado, stroke: cLinha, 'stroke-width': 1.5 }, entrada);
    var porta = el('rect', { x: (X0 + X1) / 2 - 46, y: G - LOBBY + 8, width: 92, height: LOBBY - 8, fill: P.ac(escuro ? 0.75 : 0.6) }, entrada);
    el('rect', { x: (X0 + X1) / 2 - 1.5, y: G - LOBBY + 8, width: 3, height: LOBBY - 8, fill: cFrente }, entrada);
    el('rect', { x: X0 - 14, y: G - LOBBY - 6, width: X1 - X0 + 28, height: 8, fill: cTopo }, entrada);

    var andares = [];
    var janelasPorAndar = Math.max(3, Math.min(7, Math.round(op.janelas)));
    for (var k = 1; k <= N; k++) {
      var yb = G - LOBBY - (k - 1) * fh;
      var yt = yb - fh;
      var ag = el('g', { 'data-parte': 'andar[' + k + ']' }, corpo);
      var frente = el('rect', { x: X0, y: yt.toFixed(1), width: X1 - X0, height: fh.toFixed(1), fill: cFrente, stroke: cLinha, 'stroke-width': 1.2 }, ag);
      var lado = B.poligono([[X1, yb], [X1 + DX, yb + DY], [X1 + DX, yt + DY], [X1, yt]], { fill: cLado, stroke: cLinha, 'stroke-width': 1.2 }, ag);
      // Janelas da frente: vidro com luz (a sequência fixa decide quais acendem).
      var jw = (X1 - X0 - 24) / janelasPorAndar;
      var luzes = [];
      for (var j = 0; j < janelasPorAndar; j++) {
        var acesa = rnd() < 0.62;
        var jx = X0 + 12 + j * jw + 4;
        var jan = el('rect', { x: jx.toFixed(1), y: (yt + fh * 0.2).toFixed(1), width: (jw - 8).toFixed(1), height: (fh * 0.58).toFixed(1), fill: acesa ? cLuz : cVidro, opacity: acesa ? (0.7 + rnd() * 0.3).toFixed(2) : 1 }, ag);
        if (acesa) luzes.push(jan);
      }
      // Sacada (fio claro no pé do andar).
      el('rect', { x: X0 - 6, y: (yb - 3).toFixed(1), width: X1 - X0 + 12, height: 4, fill: cTopo, opacity: 0.9 }, ag);
      // Janelas do lado (paralelogramos).
      for (var s = 0; s < 2; s++) {
        var sx0 = X1 + 14 + s * 40, sx1 = sx0 + 26;
        var f0 = (sx0 - X1) / DX, f1 = (sx1 - X1) / DX;
        var acesaL = rnd() < 0.45;
        var jl = B.poligono([[sx0, yt + fh * 0.22 + DY * f0], [sx1, yt + fh * 0.22 + DY * f1], [sx1, yt + fh * 0.78 + DY * f1], [sx0, yt + fh * 0.78 + DY * f0]], { fill: acesaL ? B.mix(cLuz, cLado, 0.35) : B.mix(cVidro, cLado, 0.3) }, ag);
        if (acesaL) luzes.push(jl);
      }
      andares.push({ g: ag, frente: frente, lado: lado, luzes: luzes, yb: yb, yt: yt, corFrente: cFrente });
    }

    // Topo: laje, caixa-d'água e antena (sobe com o último andar visível).
    var topo = el('g', { 'data-parte': 'topo' }, corpo);
    var yTop = G - LOBBY;
    var laje = B.poligono([[X0 - 8, yTop], [X1 + 8, yTop], [X1 + DX + 8, yTop + DY], [X0 + DX - 8, yTop + DY]], { fill: cTopo, stroke: cLinha, 'stroke-width': 1.5 }, topo);
    el('rect', { x: X0 - 8, y: yTop - 10, width: X1 - X0 + 16, height: 10, fill: cFrente, stroke: cLinha, 'stroke-width': 1.2 }, topo);
    var caixa = B.poligono([[X0 + 70, yTop - 10 + DY * 0.4], [X0 + 150, yTop - 10 + DY * 0.4], [X0 + 150, yTop - 60 + DY * 0.4], [X0 + 70, yTop - 60 + DY * 0.4]], { fill: cLado, stroke: cLinha, 'stroke-width': 1.2 }, topo);
    el('rect', { x: X1 - 40, y: yTop - 90, width: 4, height: 80, fill: cLinha }, topo);
    var piscaAntena = el('circle', { cx: X1 - 38, cy: yTop - 94, r: 6, fill: P.alerta }, topo);
    void caixa;
    void laje;

    // Contorno do prédio inteiro (acende na parte "predio").
    var contorno = el('path', { fill: 'none', stroke: P.acento, 'stroke-width': 5, 'stroke-linejoin': 'round', opacity: 0 }, corpo);
    function desenharContorno(n) {
      var ytop = G - LOBBY - n * fh;
      contorno.setAttribute('d', B.caminho([[X0, G], [X0, ytop], [X0 + DX, ytop + DY], [X1 + DX, ytop + DY], [X1 + DX, G + DY], [X1, G]], false) + ' M' + X1 + ' ' + G + ' L' + X1 + ' ' + ytop + ' L' + X0 + ' ' + ytop + ' M' + X1 + ' ' + ytop + ' L' + (X1 + DX) + ' ' + (ytop + DY));
    }
    desenharContorno(N);

    // Régua de altura (à esquerda): marca cada andar; o marcador sobe junto.
    var regua = el('g', null, g);
    var RX = X0 - 58;
    var reguaLinha = el('line', { x1: RX, y1: G - LOBBY, x2: RX, y2: G - LOBBY - N * fh, stroke: P.tom(0.4), 'stroke-width': 2 }, regua);
    for (var r2 = 0; r2 <= N; r2++) el('line', { x1: RX - (r2 % 5 === 0 ? 14 : 8), y1: (G - LOBBY - r2 * fh).toFixed(1), x2: RX, y2: (G - LOBBY - r2 * fh).toFixed(1), stroke: P.tom(0.4), 'stroke-width': 2 }, regua);
    var marcador = el('g', null, regua);
    B.poligono([[RX + 4, G - LOBBY], [RX + 24, G - LOBBY - 11], [RX + 24, G - LOBBY + 11]], { fill: P.acento }, marcador);

    function alturaTopo(n) { return -n * fh; }

    var estado = { visiveis: N };
    function mostrarAndar(tl, k, t, d) {
      var a = andares[k - 1];
      if (!a) return;
      tl.set(a.g, { opacity: 1 }, t);
      B.escalar(tl, a.g, (X0 + X1 + DX) / 2, a.yb, [1, 0.001], [1, 1], t, d, 'back.out(1.6)');
      if (a.luzes.length) tl.fromTo(a.luzes, { opacity: 0 }, { opacity: 0.95, duration: 0.12, stagger: 0.02, ease: 'none', immediateRender: false }, t + d * 0.5);
    }

    return {
      ancoraTopo: function () { return G - LOBBY - N * fh; },
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'andar') {
          var n = Math.max(1, Math.min(N, parseInt(p.id, 10) || N));
          var a = andares[n - 1];
          return { alvos: [a.frente], ponto: [X1 + DX * 0.5, (a.yb + a.yt) / 2 + DY * 0.5], lado: 'dir', tipo: 'preencher' };
        }
        if (p.tipo === 'predio') return { alvos: [contorno], ponto: [X1 + DX, G - LOBBY - N * fh * 0.55 + DY], lado: 'dir', tipo: 'contorno' };
        if (p.tipo === 'topo') return { alvos: [laje], ponto: [(X0 + X1 + DX) / 2, G - LOBBY - N * fh + DY / 2 - 10], lado: 'dir', tipo: 'preencher' };
        if (p.tipo === 'entrada') return { alvos: [porta, eFrente], ponto: [(X0 + X1) / 2, G - LOBBY / 2], lado: 'esq', tipo: 'preencher' };
        if (p.tipo === 'skyline') return { alvos: [perto], ponto: [120, G - 200], lado: 'esq', tipo: 'opacidade' };
        if (p.tipo === 'regua') return { alvos: [reguaLinha], ponto: [RX, G - LOBBY - N * fh / 2], lado: 'esq', tipo: 'traco' };
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo([longe, perto], { y: 60, opacity: 0 }, { y: 0, opacity: function (i) { return i === 0 ? (escuro ? 0.9 : 0.6) : 1; }, duration: d * 0.9, ease: 'power3.out', stagger: 0.06, immediateRender: false }, t);
        tl.fromTo(lua, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: d, ease: 'power2.out', immediateRender: false }, t);
        tl.fromTo(rua, { opacity: 0 }, { opacity: 1, duration: d * 0.5, ease: 'none', immediateRender: false }, t);
        B.escalar(tl, entrada, 400, G, [1, 0.001], [1, 1], t + 0.05, 0.16);
        tl.fromTo(regua, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + 0.1);
        var ini = ctx.contador ? Math.max(1, Math.min(N, Math.round(ctx.de || 1))) : N;
        estado.visiveis = ini;
        // Os primeiros andares sobem em cascata durante a entrada.
        andares.forEach(function (a, i) {
          if (i < ini) mostrarAndar(tl, i + 1, t + 0.12 + (i * (d - 0.25)) / Math.max(1, ini), 0.16);
          else tl.set(a.g, { opacity: 0 }, 0);
        });
        tl.set(topo, { y: alturaTopo(0) }, 0);
        tl.fromTo(topo, { y: alturaTopo(0) }, { y: alturaTopo(ini), duration: d - 0.1, ease: 'power1.inOut', immediateRender: false }, t + 0.12);
        tl.set(marcador, { y: alturaTopo(0) }, 0);
        tl.fromTo(marcador, { y: alturaTopo(0) }, { y: alturaTopo(ini), duration: d - 0.1, ease: 'power1.inOut', immediateRender: false }, t + 0.12);
      },
      contar: function (tl, passos) {
        // Cada passo do contador (um andar a mais) sobe um andar, o topo e o marcador da régua.
        passos.forEach(function (p) {
          var n = Math.max(1, Math.min(N, Math.round(p.v)));
          if (n <= estado.visiveis) return;
          for (var k2 = estado.visiveis + 1; k2 <= n; k2++) mostrarAndar(tl, k2, p.t, 0.2);
          tl.to(topo, { y: alturaTopo(n), duration: 0.2, ease: 'back.out(1.4)' }, p.t);
          tl.to(marcador, { y: alturaTopo(n), duration: 0.2, ease: 'back.out(1.4)' }, p.t);
          estado.visiveis = n;
        });
      },
      destacar: function (tl, nome, t) {
        var pt = this.parte(nome);
        if (!pt) return;
        if (pt.tipo === 'contorno') {
          tl.fromTo(contorno, { opacity: 0 }, { opacity: 1, duration: 0.18, ease: 'power2.out', immediateRender: false }, t);
        } else if (pt.tipo === 'opacidade') {
          tl.to(pt.alvos, { opacity: 1, duration: 0.2 }, t);
        } else if (pt.tipo === 'traco') {
          tl.to(pt.alvos, { stroke: P.acento, strokeWidth: 4, duration: 0.2, ease: 'power2.out' }, t);
        } else {
          B.acender(tl, pt.alvos, t, P.acento);
        }
      },
      vida: function (tl, t0, t1) {
        var dur = Math.max(0.5, t1 - t0);
        tl.fromTo(carro1, { x: 0 }, { x: 1100, duration: dur, ease: 'none', immediateRender: false }, t0);
        tl.fromTo(carro2, { x: 0 }, { x: -1100, duration: dur * 1.2, ease: 'none', immediateRender: false }, t0);
        // A antena pisca (tempos fixos).
        for (var tt = t0 + 0.4; tt < t1; tt += 1.0) {
          tl.set(piscaAntena, { opacity: 0.15 }, tt);
          tl.set(piscaAntena, { opacity: 1 }, tt + 0.5);
        }
        // Estrelas cintilam (umas poucas, em tempos fixos).
        listaEstrelas.slice(0, 8).forEach(function (s, i) {
          var base = parseFloat(s.getAttribute('opacity')) || 0;
          if (!base) return;
          for (var tt2 = t0 + 0.2 + i * 0.13; tt2 < t1; tt2 += 0.9 + (i % 3) * 0.3) {
            tl.to(s, { opacity: base * 0.3, duration: 0.25, ease: 'sine.inOut' }, tt2);
            tl.to(s, { opacity: base, duration: 0.25, ease: 'sine.inOut' }, tt2 + 0.25);
          }
        });
        void estrelas;
      },
      fundo: function (svg, cor) {
        // De ponta a ponta: céu em degradê (fundo → superfície) e a cidade distante no pé.
        var d2 = B.el('defs', { 'data-id': 'fundo' }, svg);
        B.el('rect', { x: 0, y: 0, width: 1080, height: 1920, fill: B.linear(d2, [[0, cor.sup], [0.6, cor.tom(cor.escuro ? 0.07 : 0.04)], [1, cor.sup]]) }, svg);
        B.halo(d2, svg, 860, 380, 520, cor.acento, cor.escuro ? 0.1 : 0.06);
      },
    };
  },
});
