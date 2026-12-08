/* Ilustração `mapa` (V18): um pedaço de bairro em perspectiva (quadras com prédios em 3D, ruas
 * com nome, uma praça), o pino no endereço, a rota desenhada pelas ruas e o ícone do destino.
 * Partes: pino, rota, destino, rua[n] (1 a 4, na ordem de `ruas`), parque.
 * Contador: minutos (a rota se desenha e o ponto anda até o destino conforme o número).
 * Opções: ruas (lista com ;), destino (metro, escola, praia, parque, hospital, mercado), semente.
 */
B.registrar('mapa', {
  vb: [0, 0, 800, 1000],
  partes: ['pino', 'rota', 'destino', 'rua[n]', 'parque'],
  ilustrativo: true,
  selo: 'Mapa ilustrativo',
  contador: true,
  opcoes: { ruas: ['Rua das Flores', 'Av. Central', 'Rua do Comércio'], destino: 'metro', semente: 3 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs, op = ctx.op;
    var rnd = B.semente(op.semente * 977 + 11);
    var escuro = P.escuro;
    var partesPedidas = (ctx.partes || []).map(function (n) { return B.nomeParte(n).tipo; });

    // ---- projeção: chão em perspectiva (u, v de 0 a 1000; v = 0 é o fundo).
    var ZN = 1, ZF = 2.05, YT = 70, YB = 990, LARG = 1380;
    function proj(u, v, h) {
      var z = ZN + (1 - v / 1000) * (ZF - ZN);
      var k = 1 / z;
      var y = YT + (YB - YT) * ((k - 1 / ZF) / (1 / ZN - 1 / ZF));
      return [400 + ((u - 500) * LARG * k) / 1000, y - (h || 0) * k];
    }
    function quad(u0, v0, u1, v1, h) { return [proj(u0, v0, h), proj(u1, v0, h), proj(u1, v1, h), proj(u0, v1, h)]; }

    var RUAS_H = [180, 470, 760]; // ruas na horizontal (v)
    var RUAS_V = [160, 500, 840]; // ruas na vertical (u)
    var LR = 46, LAV = 74; // largura da rua e da avenida (u = 500)

    // ---- chão (a cor da rua) e quadras.
    var chao = el('g', null, g);
    B.poligono(quad(-400, -60, 1400, 1100, 0), { fill: P.tom(escuro ? 0.2 : 0.16) }, chao);
    var cQuadra = P.tom(escuro ? 0.08 : 0.05);
    var cCalcada = P.tom(escuro ? 0.13 : 0.1);
    var us = [-400].concat(RUAS_V).concat([1400]);
    var vs = [-60].concat(RUAS_H).concat([1100]);
    var quadras = [];
    for (var iv = 0; iv < vs.length - 1; iv++) {
      for (var iu = 0; iu < us.length - 1; iu++) {
        var wu0 = us[iu] === 500 ? LAV / 2 : LR / 2, wu1 = us[iu + 1] === 500 ? LAV / 2 : LR / 2;
        var q = { u0: us[iu] + (iu ? wu0 : 0), u1: us[iu + 1] - (iu < us.length - 2 ? wu1 : 0), v0: vs[iv] + (iv ? LR / 2 : 0), v1: vs[iv + 1] - (iv < vs.length - 2 ? LR / 2 : 0), iu: iu, iv: iv };
        quadras.push(q);
      }
    }
    var parqueQ = quadras.filter(function (q) { return q.iu === 1 && q.iv === 2; })[0];
    var gQuadras = el('g', null, g);
    var listaPredios = [];
    var parque = null;
    quadras.forEach(function (q) {
      var gq = el('g', null, gQuadras);
      B.poligono(quad(q.u0, q.v0, q.u1, q.v1, 0), { fill: cCalcada }, gq);
      B.poligono(quad(q.u0 + 10, q.v0 + 10, q.u1 - 10, q.v1 - 10, 0), { fill: cQuadra }, gq);
      q.g = gq;
      if (q === parqueQ) {
        parque = B.poligono(quad(q.u0 + 14, q.v0 + 14, q.u1 - 14, q.v1 - 14, 0), { fill: B.mix(P.sup, P.sucesso, escuro ? 0.28 : 0.22) }, gq);
        // Árvores (círculos achatados pela perspectiva).
        for (var a = 0; a < 9; a++) {
          var tu = q.u0 + 40 + rnd() * (q.u1 - q.u0 - 80), tv = q.v0 + 40 + rnd() * (q.v1 - q.v0 - 80);
          var c = proj(tu, tv, 18), k = proj(tu + 26, tv, 18)[0] - c[0];
          el('ellipse', { cx: c[0].toFixed(1), cy: c[1].toFixed(1), rx: Math.abs(k).toFixed(1), ry: (Math.abs(k) * 0.75).toFixed(1), fill: B.mix(P.sup, P.sucesso, escuro ? 0.5 : 0.45) }, gq);
        }
        return;
      }
      // Prédios: caixas em 3D no lote (frente, lado visível e topo).
      var nu = Math.max(1, Math.round((q.u1 - q.u0) / 150)), nv = Math.max(1, Math.round((q.v1 - q.v0) / 140));
      var lu = (q.u1 - q.u0 - 20) / nu, lv = (q.v1 - q.v0 - 20) / nv;
      for (var bv = 0; bv < nv; bv++) {
        for (var bu = 0; bu < nu; bu++) {
          if (rnd() < 0.18) continue;
          var u0 = q.u0 + 14 + bu * lu + 6, u1 = u0 + lu - 16, v0 = q.v0 + 14 + bv * lv + 6, v1 = v0 + lv - 16;
          var h = (30 + rnd() * 110) * (q.iv >= 3 ? 0.45 : 1);
          var pg = el('g', null, gq);
          var base = quad(u0, v0, u1, v1, 0), topo = quad(u0, v0, u1, v1, h);
          var cx = (u0 + u1) / 2;
          var sombra = escuro ? 0.12 : 0.2;
          if (cx < 500) B.poligono([base[1], base[2], topo[2], topo[1]], { fill: P.tom(escuro ? 0.12 : 0.16) }, pg);
          else B.poligono([base[0], base[3], topo[3], topo[0]], { fill: P.tom(escuro ? 0.12 : 0.16) }, pg);
          B.poligono([base[3], base[2], topo[2], topo[3]], { fill: P.tom(escuro ? 0.17 : 0.1) }, pg);
          B.poligono(topo, { fill: P.tom(escuro ? 0.25 : 0.03), stroke: P.tom(sombra + 0.1), 'stroke-width': 1 }, pg);
          // Janelas acesas na frente (poucas).
          if (escuro && h > 60) {
            for (var w = 0; w < 3; w++) {
              if (rnd() < 0.5) continue;
              var fu = u0 + ((w + 0.5) * (u1 - u0)) / 3;
              var pj = proj(fu, v1, h * (0.3 + 0.35 * rnd()));
              el('rect', { x: (pj[0] - 3).toFixed(1), y: (pj[1] - 3).toFixed(1), width: 6, height: 6, fill: P.acento, opacity: 0.55 }, pg);
            }
          }
          listaPredios.push({ g: pg, yBase: base[2][1] });
        }
      }
    });

    // Faixas da avenida (u = 500).
    var faixas = el('g', null, g);
    for (var fv = -40; fv < 1100; fv += 60) {
      B.poligono(quad(498, fv, 502, fv + 30, 0), { fill: P.tom(0.45), opacity: 0.8 }, faixas);
    }

    // ---- ruas (para acender e nomear): a ordem de `ruas` → horizontais de perto para longe, depois a avenida.
    var ruasDef = [
      { tipo: 'h', v: 760 },
      { tipo: 'v', u: 500 },
      { tipo: 'h', v: 180 },
      { tipo: 'v', u: 840 },
    ];
    var gRuas = el('g', null, g);
    var ruas = ruasDef.map(function (r, i) {
      var w = r.tipo === 'v' && r.u === 500 ? LAV : LR;
      var pts = r.tipo === 'h' ? quad(-400, r.v - w / 2, 1400, r.v + w / 2, 0) : quad(r.u - w / 2, -60, r.u + w / 2, 1100, 0);
      var realce = B.poligono(pts, { fill: P.acento, opacity: 0 }, gRuas);
      return { def: r, realce: realce, nome: op.ruas[i] || '' };
    });

    // ---- rota (pelas ruas) e o ponto que anda.
    var PINO = [330, 760];
    var DEST = [840, 180];
    var trajeto = [[PINO[0], PINO[1]], [500, 760], [500, 180], [DEST[0], 180]];
    var rotaPts = trajeto.map(function (p) { return proj(p[0], p[1], 0); });
    var gRota = el('g', null, g);
    var rotaFundo = el('path', { d: B.caminho(rotaPts), fill: 'none', stroke: P.sup, 'stroke-width': 22, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.9 }, gRota);
    var rota = el('path', { d: B.caminho(rotaPts), fill: 'none', stroke: P.acento, 'stroke-width': 11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, gRota);
    B.traco100([rotaFundo, rota]);
    var andarilho = el('circle', { r: 13, cx: rotaPts[0][0], cy: rotaPts[0][1], fill: P.tinta, stroke: P.acento, 'stroke-width': 6, opacity: 0 }, gRota);
    // Comprimentos dos trechos (no plano da tela), para o ponto andar no mesmo ritmo do traço.
    var comp = [0];
    for (var i = 1; i < rotaPts.length; i++) comp.push(comp[i - 1] + Math.hypot(rotaPts[i][0] - rotaPts[i - 1][0], rotaPts[i][1] - rotaPts[i - 1][1]));
    var total = comp[comp.length - 1];

    // ---- destino: placa com o ícone (desenhado, sem letra).
    var pd = proj(DEST[0] + 40, DEST[1] - 50, 0);
    var gDest = el('g', null, g);
    var haloDest = B.halo(defs, gDest, pd[0], pd[1] - 40, 110, P.acento, 0);
    el('line', { x1: pd[0], y1: pd[1], x2: pd[0], y2: pd[1] - 46, stroke: P.tom(0.6), 'stroke-width': 5 }, gDest);
    var placa = el('rect', { x: pd[0] - 40, y: pd[1] - 124, width: 80, height: 80, rx: 20, fill: P.tinta, stroke: P.sup, 'stroke-width': 5 }, gDest);
    var icone = el('g', { transform: 'translate(' + (pd[0] - 40) + ' ' + (pd[1] - 124) + ')' }, gDest);
    var cIcone = P.sup;
    var tipo = String(op.destino || 'metro').toLowerCase();
    if (tipo === 'escola') {
      el('path', { d: 'M40 16 L64 30 L40 44 L16 30 Z', fill: cIcone }, icone);
      el('path', { d: 'M26 38 L26 54 Q40 64 54 54 L54 38', fill: 'none', stroke: cIcone, 'stroke-width': 5 }, icone);
    } else if (tipo === 'praia') {
      el('circle', { cx: 52, cy: 28, r: 9, fill: cIcone }, icone);
      el('path', { d: 'M12 52 Q22 44 32 52 T52 52 T72 52', fill: 'none', stroke: cIcone, 'stroke-width': 5, 'stroke-linecap': 'round' }, icone);
      el('path', { d: 'M12 64 Q22 56 32 64 T52 64 T72 64', fill: 'none', stroke: cIcone, 'stroke-width': 5, 'stroke-linecap': 'round' }, icone);
    } else if (tipo === 'parque') {
      el('circle', { cx: 40, cy: 32, r: 18, fill: cIcone }, icone);
      el('rect', { x: 37, y: 44, width: 6, height: 22, fill: cIcone }, icone);
    } else if (tipo === 'hospital') {
      el('rect', { x: 33, y: 16, width: 14, height: 48, fill: cIcone }, icone);
      el('rect', { x: 16, y: 33, width: 48, height: 14, fill: cIcone }, icone);
    } else if (tipo === 'mercado') {
      el('path', { d: 'M14 22 L24 22 L30 50 L60 50 L66 30 L27 30', fill: 'none', stroke: cIcone, 'stroke-width': 5, 'stroke-linejoin': 'round' }, icone);
      el('circle', { cx: 34, cy: 60, r: 5, fill: cIcone }, icone);
      el('circle', { cx: 56, cy: 60, r: 5, fill: cIcone }, icone);
    } else {
      // Metrô: a frente do trem nos trilhos.
      el('rect', { x: 22, y: 12, width: 36, height: 44, rx: 10, fill: cIcone }, icone);
      el('rect', { x: 28, y: 20, width: 24, height: 14, rx: 3, fill: P.tinta }, icone);
      el('circle', { cx: 31, cy: 45, r: 4, fill: P.tinta }, icone);
      el('circle', { cx: 49, cy: 45, r: 4, fill: P.tinta }, icone);
      el('path', { d: 'M28 58 L20 70 M52 58 L60 70', stroke: cIcone, 'stroke-width': 5, 'stroke-linecap': 'round' }, icone);
    }

    // ---- bordas do mapa somem na superfície (em cima e embaixo), sem corte seco.
    var y0 = proj(0, -60, 0)[1], y1 = proj(0, 1100, 0)[1];
    el('rect', { x: -400, y: y0 - 4, width: 1600, height: 170, fill: B.linear(defs, [[0, P.sup, 1], [1, P.sup, 0]]) }, g);
    el('rect', { x: -400, y: y1 - 230, width: 1600, height: 234, fill: B.linear(defs, [[0, P.sup, 0], [1, P.sup, 1]]) }, g);

    // ---- pino no endereço.
    var pp = proj(PINO[0], PINO[1] - 34, 0);
    var gPino = el('g', null, g);
    var sombraPino = el('ellipse', { cx: pp[0], cy: pp[1], rx: 26, ry: 8, fill: P.fundo, opacity: 0.45 }, gPino);
    var haloPino = B.halo(defs, gPino, pp[0], pp[1], 120, P.acento, 0);
    var anelPino = el('ellipse', { cx: pp[0], cy: pp[1], rx: 20, ry: 7, fill: 'none', stroke: P.acento, 'stroke-width': 4, opacity: 0 }, gPino);
    var pino = el('g', { transform: 'translate(' + pp[0] + ' ' + pp[1] + ')' }, gPino);
    var pinoCorpo = el('path', { d: 'M0 0 C -10 -22 -34 -42 -34 -72 A 34 34 0 1 1 34 -72 C 34 -42 10 -22 0 0 Z', fill: P.acento, stroke: P.sup, 'stroke-width': 5 }, pino);
    el('circle', { cx: 0, cy: -72, r: 13, fill: P.sup }, pino);

    // ---- nomes das ruas (texto do cenário; fica dentro da área da cena, 30 px no mínimo).
    var nomes = [];
    if (ctx.texto) {
      ruas.forEach(function (r) {
        if (!r.nome) return;
        var a, b2;
        if (r.def.tipo === 'h') {
          var uc = r.def.v === 760 ? 730 : 270;
          a = proj(uc - 60, r.def.v, 0);
          b2 = proj(uc + 60, r.def.v, 0);
        } else {
          var vc = r.def.u === 500 ? 880 : 620;
          a = proj(r.def.u, vc + 60, 0);
          b2 = proj(r.def.u, vc - 60, 0);
        }
        var ang = (Math.atan2(b2[1] - a[1], b2[0] - a[0]) * 180) / Math.PI;
        var c2 = [(a[0] + b2[0]) / 2, (a[1] + b2[1]) / 2];
        nomes.push(ctx.texto(c2, r.nome, ang));
      });
    }

    function posicaoNaRota(f) {
      var alvo = f * total;
      for (var j = 1; j < comp.length; j++) {
        if (alvo <= comp[j] || j === comp.length - 1) {
          var ff = Math.max(0, Math.min(1, (alvo - comp[j - 1]) / Math.max(1e-6, comp[j] - comp[j - 1])));
          return [rotaPts[j - 1][0] + (rotaPts[j][0] - rotaPts[j - 1][0]) * ff, rotaPts[j - 1][1] + (rotaPts[j][1] - rotaPts[j - 1][1]) * ff];
        }
      }
      return rotaPts[rotaPts.length - 1];
    }
    // A rota de f0 a f1 (fração do caminho), de t a t + d: traço e ponto juntos, quadro a quadro.
    function andar(tl, f0, f1, t, d) {
      tl.fromTo([rotaFundo, rota], { strokeDashoffset: 100 - 100 * f0 }, { strokeDashoffset: 100 - 100 * f1, duration: d, ease: 'none', immediateRender: false }, t);
      tl.set(andarilho, { opacity: 1 }, t);
      var nq = Math.max(1, Math.round(d * 30));
      for (var q2 = 0; q2 <= nq; q2++) {
        var pos = posicaoNaRota(f0 + ((f1 - f0) * q2) / nq);
        tl.set(andarilho, { attr: { cx: pos[0].toFixed(1), cy: pos[1].toFixed(1) } }, t + q2 / 30);
      }
    }
    function cairPino(tl, t) {
      tl.set(gPino, { opacity: 1 }, t);
      tl.fromTo(pino, { attr: { transform: 'translate(' + pp[0] + ' ' + (pp[1] - 220) + ')' } }, { attr: { transform: 'translate(' + pp[0] + ' ' + pp[1] + ')' }, duration: 0.36, ease: 'bounce.out', immediateRender: false }, t);
      tl.fromTo(sombraPino, { attr: { rx: 6 } }, { attr: { rx: 26 }, duration: 0.36, ease: 'power2.out', immediateRender: false }, t);
      tl.fromTo(anelPino, { opacity: 0.9, attr: { rx: 20, ry: 7 } }, { opacity: 0, attr: { rx: 110, ry: 38 }, duration: 0.7, ease: 'power2.out', immediateRender: false }, t + 0.3);
      tl.fromTo(haloPino, { opacity: 0 }, { opacity: escuro ? 0.5 : 0.3, duration: 0.3, immediateRender: false }, t);
    }
    function mostrarDestino(tl, t, forte) {
      tl.set(gDest, { opacity: 1 }, t);
      B.escalar(tl, gDest, pd[0], pd[1], [0.4, 0.4], [1, 1], t, 0.3, 'back.out(2)');
      if (forte) {
        tl.to(placa, { fill: P.acento, duration: 0.2 }, t);
        tl.fromTo(haloDest, { opacity: 0 }, { opacity: escuro ? 0.6 : 0.35, duration: 0.3, immediateRender: false }, t);
      }
    }
    var estado = { rota: 0 };

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'pino') return { alvos: [pinoCorpo], ponto: [pp[0], pp[1] - 72], lado: 'esq' };
        if (p.tipo === 'destino') return { alvos: [placa], ponto: [pd[0], pd[1] - 84], lado: 'esq' };
        if (p.tipo === 'rota') { var m = proj(500, 520, 0); return { alvos: [rota], ponto: m, lado: 'dir' }; }
        if (p.tipo === 'parque') return { alvos: parque ? [parque] : [], ponto: proj((parqueQ.u0 + parqueQ.u1) / 2, (parqueQ.v0 + parqueQ.v1) / 2, 0), lado: 'esq' };
        if (p.tipo === 'rua') {
          var n = parseInt(p.id, 10);
          var r = isFinite(n) ? ruas[n - 1] : ruas.filter(function (x) { return x.nome.toLowerCase() === p.id; })[0];
          if (!r) return null;
          var pt = r.def.tipo === 'h' ? proj(r.def.v === 760 ? 730 : 270, r.def.v, 0) : proj(r.def.u, r.def.u === 500 ? 880 : 620, 0);
          return { alvos: [r.realce], ponto: pt, lado: pt[0] < 400 ? 'esq' : 'dir', realce: r.realce };
        }
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(chao, { opacity: 0 }, { opacity: 1, duration: d * 0.4, ease: 'none', immediateRender: false }, t);
        tl.fromTo(gQuadras, { opacity: 0 }, { opacity: 1, duration: d * 0.4, ease: 'none', immediateRender: false }, t);
        // Os prédios crescem do chão, do fundo para a frente.
        var n = listaPredios.length;
        listaPredios.forEach(function (pr, i) {
          var cx = 400;
          B.escalar(tl, pr.g, cx, pr.yBase, [1, 0.001], [1, 1], t + 0.1 + (i / Math.max(1, n)) * d * 0.6, 0.3, 'power3.out');
        });
        tl.fromTo(faixas, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + d * 0.5);
        nomes.forEach(function (nm, i) { tl.fromTo(nm, { opacity: 0 }, { opacity: 1, duration: 0.3, immediateRender: false }, t + d * 0.6 + i * 0.08); });
        tl.set(gPino, { opacity: 0 }, 0);
        tl.set(gDest, { opacity: 0 }, 0);
        if (partesPedidas.indexOf('pino') < 0) cairPino(tl, t + d * 0.7);
        if (partesPedidas.indexOf('destino') < 0) mostrarDestino(tl, t + d * 0.8, false);
        if (partesPedidas.indexOf('rota') < 0 && !ctx.contador) andar(tl, 0, 1, t + d, 0.8);
        if (ctx.contador) { cairPino(tl, t + d * 0.5); mostrarDestino(tl, t + d * 0.6, false); }
      },
      contar: function (tl, passos) {
        var de = Number(ctx.de) || 0, ate = Number(ctx.ate) || 1;
        var ant = passos.length ? passos[0].t : 0;
        passos.forEach(function (p) {
          var f = Math.max(0, Math.min(1, (p.v - de) / Math.max(1e-6, ate - de)));
          andar(tl, estado.rota, f, Math.max(ant, p.t - 0.18), 0.18);
          estado.rota = f;
          ant = p.t;
        });
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'pino') cairPino(tl, t);
        else if (p.tipo === 'destino') mostrarDestino(tl, t, true);
        else if (p.tipo === 'rota') andar(tl, 0, 1, t, 0.9);
        else {
          var pt = this.parte(nome);
          if (pt && pt.realce) tl.fromTo(pt.realce, { opacity: 0 }, { opacity: 0.55, duration: 0.2, immediateRender: false }, t);
          else if (pt) B.acender(tl, pt.alvos, t, P.acento);
        }
      },
      vida: function (tl, t0, t1) {
        // O pino respira devagar (escala fixa no tempo).
        void tl; void t0; void t1;
      },
    };
  },
});
