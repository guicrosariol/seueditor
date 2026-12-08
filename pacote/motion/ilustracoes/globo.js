/* Ilustração `globo` (V29): o globo terrestre em projeção ortográfica (continentes simplificados,
 * meridianos e paralelos), com o equador, um pino num lugar e os continentes que acendem.
 * Partes: globo, continente[america-do-sul|america-do-norte|africa|europa|asia|oceania|antartida],
 * equador, pino.
 * Opções: centro (longitude do meio do globo, padrão -35: Américas e África), pino ("lat lon" ou
 * o id de um continente; padrão o Brasil).
 * Contornos simplificados à mão (dezenas de pontos por continente): é um desenho de aula, não um mapa.
 */
B.registrar('globo', {
  vb: [0, 0, 800, 800],
  partes: ['globo', 'continente[america-do-sul]', 'continente[america-do-norte]', 'continente[africa]', 'continente[europa]', 'continente[asia]', 'continente[oceania]', 'continente[antartida]', 'equador', 'pino'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: { centro: -35, pino: '-15 -48' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs, op = ctx.op;
    var escuro = P.escuro;
    var R = 330, CX = 400, CY = 400;
    var RAD = Math.PI / 180;
    var lon0 = (isFinite(Number(op.centro)) ? Number(op.centro) : -35) * RAD;
    var lat0 = 12 * RAD;
    function proj(lon, lat) {
      var l = lon * RAD - lon0, f = lat * RAD;
      var x = Math.cos(f) * Math.sin(l);
      var y = Math.cos(lat0) * Math.sin(f) - Math.sin(lat0) * Math.cos(f) * Math.cos(l);
      var z = Math.sin(lat0) * Math.sin(f) + Math.cos(lat0) * Math.cos(f) * Math.cos(l);
      if (z < 0) {
        // Do outro lado: preso à borda (o contorno some atrás do globo).
        var n = Math.sqrt(x * x + y * y) || 1;
        x /= n;
        y /= n;
      }
      return { p: [CX + R * x, CY - R * y], z: z };
    }
    var CONT = {
      'america-do-sul': [[[-77, 8], [-72, 12], [-62, 11], [-52, 5], [-35, -5], [-39, -13], [-41, -22], [-48, -26], [-53, -34], [-58, -38], [-65, -41], [-68, -50], [-72, -53], [-75, -46], [-73, -37], [-71, -28], [-70, -18], [-76, -13], [-81, -5], [-80, 1]]],
      'america-do-norte': [
        [[-165, 65], [-160, 70], [-140, 70], [-120, 72], [-95, 72], [-80, 65], [-65, 60], [-55, 50], [-66, 44], [-70, 41], [-76, 35], [-81, 30], [-80, 25], [-82, 28], [-90, 30], [-97, 26], [-97, 20], [-88, 15], [-83, 9], [-78, 8], [-85, 12], [-95, 16], [-105, 20], [-112, 30], [-117, 33], [-124, 40], [-124, 48], [-135, 58], [-150, 60], [-165, 60]],
        [[-55, 60], [-44, 60], [-22, 70], [-20, 80], [-60, 82], [-72, 77]],
      ],
      africa: [[[-17, 21], [-10, 30], [-5, 36], [10, 37], [20, 32], [32, 31], [35, 28], [43, 12], [51, 12], [42, -1], [40, -12], [35, -20], [33, -26], [28, -33], [20, -35], [17, -29], [12, -17], [13, -6], [9, 4], [-8, 5], [-15, 11]]],
      europa: [[[-10, 36], [-9, 43], [-2, 44], [-5, 48], [2, 51], [8, 54], [5, 58], [10, 63], [20, 70], [30, 71], [40, 67], [45, 55], [40, 47], [30, 45], [28, 41], [23, 38], [20, 40], [15, 38], [12, 44], [7, 44], [3, 43], [-5, 36]]],
      asia: [[[28, 41], [36, 36], [35, 30], [43, 13], [52, 17], [58, 22], [66, 25], [72, 21], [77, 8], [80, 15], [88, 22], [92, 21], [98, 16], [103, 1], [105, 10], [109, 18], [120, 23], [122, 30], [121, 40], [129, 35], [130, 43], [141, 46], [140, 53], [160, 60], [180, 66], [170, 70], [140, 73], [110, 77], [80, 73], [68, 70], [60, 68], [45, 67], [40, 67], [45, 55], [40, 47], [48, 42], [30, 45]]],
      oceania: [[[114, -22], [122, -17], [130, -12], [137, -12], [142, -11], [146, -19], [153, -27], [151, -34], [146, -39], [140, -38], [132, -31], [124, -34], [115, -34]]],
      antartida: [(function () { var a = []; for (var lo = -180; lo <= 180; lo += 15) a.push([lo, -68 - 4 * Math.sin(lo * RAD * 3)]); for (var l2 = 180; l2 >= -180; l2 -= 30) a.push([l2, -89]); return a; })()],
    };
    var terra = escuro ? P.tom(0.24) : P.tom(0.14);
    var borda = P.tom(escuro ? 0.55 : 0.5);
    var mar = escuro ? P.tom(0.08) : P.tom(0.04);
    var linha = P.tom(escuro ? 0.22 : 0.2);

    var gGlobo = el('g', null, g);
    var disco = el('circle', { cx: CX, cy: CY, r: R, fill: mar, stroke: borda, 'stroke-width': 4 }, gGlobo);
    // Meridianos e paralelos (só a parte da frente).
    var grade = el('g', { opacity: 0.9 }, gGlobo);
    function linhaGeo(pts) {
      var d = '', ant = false;
      pts.forEach(function (q) {
        var r = proj(q[0], q[1]);
        if (r.z >= 0) {
          d += (ant ? ' L' : ' M') + r.p[0].toFixed(1) + ' ' + r.p[1].toFixed(1);
          ant = true;
        } else ant = false;
      });
      return d.trim();
    }
    var lin = [];
    for (var lo = -180; lo < 180; lo += 30) {
      var pm = [];
      for (var la = -90; la <= 90; la += 5) pm.push([lo, la]);
      lin.push(el('path', { d: linhaGeo(pm), fill: 'none', stroke: linha, 'stroke-width': 2 }, grade));
    }
    [-60, -30, 30, 60].forEach(function (la) {
      var pp = [];
      for (var lo2 = -180; lo2 <= 180; lo2 += 5) pp.push([lo2, la]);
      lin.push(el('path', { d: linhaGeo(pp), fill: 'none', stroke: linha, 'stroke-width': 2 }, grade));
    });
    var pe = [];
    for (var le = -180; le <= 180; le += 4) pe.push([le, 0]);
    var equador = el('path', { d: linhaGeo(pe), fill: 'none', stroke: P.tom(escuro ? 0.45 : 0.4), 'stroke-width': 3, 'stroke-dasharray': '10 8' }, gGlobo);
    var equadorAceso = el('path', { d: linhaGeo(pe), fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, gGlobo);

    // Continentes.
    var gCont = el('g', null, gGlobo);
    var conts = {};
    Object.keys(CONT).forEach(function (id) {
      var vis = 0, tot = 0, sx = 0, sy = 0;
      var formas = CONT[id].map(function (poly) {
        var pts = poly.map(function (q) {
          var r = proj(q[0], q[1]);
          tot++;
          if (r.z >= 0) {
            vis++;
            sx += r.p[0];
            sy += r.p[1];
          }
          return r.p;
        });
        return el('path', { d: B.caminho(pts, true), fill: terra, stroke: borda, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, gCont);
      });
      conts[id] = { formas: formas, visivel: vis / Math.max(1, tot), centro: vis ? [sx / vis, sy / vis] : [CX, CY] };
      if (vis / Math.max(1, tot) < 0.3) formas.forEach(function (f) { f.setAttribute('opacity', 0.25); });
    });
    // Brilho do globo (luz de cima à esquerda).
    el('circle', { cx: CX, cy: CY, r: R, fill: B.radial(defs, [[0, P.tinta, escuro ? 0.1 : 0.16], [0.6, P.tinta, 0], [1, P.tinta, 0]], 0.32, 0.28, 0.7), 'pointer-events': 'none' }, gGlobo);

    // Pino: "lat lon" ou o centro de um continente.
    var alvoPino = String(op.pino || '-15 -48').trim();
    var pPino;
    var mp = /^(-?[\d.]+)[\s,;]+(-?[\d.]+)$/.exec(alvoPino);
    if (mp) pPino = proj(Number(mp[2]), Number(mp[1])).p;
    else pPino = (conts[alvoPino] || conts['america-do-sul']).centro;
    var gPino = el('g', { opacity: 0 }, g);
    el('ellipse', { cx: pPino[0], cy: pPino[1] + 2, rx: 14, ry: 5, fill: P.fundo, opacity: 0.45 }, gPino);
    var cabeca = el('path', { d: 'M' + pPino[0] + ' ' + pPino[1] + ' C' + (pPino[0] - 30) + ' ' + (pPino[1] - 40) + ' ' + (pPino[0] - 26) + ' ' + (pPino[1] - 78) + ' ' + pPino[0] + ' ' + (pPino[1] - 78) + ' C' + (pPino[0] + 26) + ' ' + (pPino[1] - 78) + ' ' + (pPino[0] + 30) + ' ' + (pPino[1] - 40) + ' ' + pPino[0] + ' ' + pPino[1] + ' Z', fill: P.acento2, stroke: P.sup, 'stroke-width': 3 }, gPino);
    el('circle', { cx: pPino[0], cy: pPino[1] - 52, r: 10, fill: P.sup }, gPino);
    var anelPino = el('circle', { cx: pPino[0], cy: pPino[1], r: 10, fill: 'none', stroke: P.acento2, 'stroke-width': 4, opacity: 0 }, g);

    var contornoGlobo = el('circle', { cx: CX, cy: CY, r: R + 8, fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g);
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'globo') return { alvos: [contornoGlobo], ponto: [CX + R * 0.72, CY - R * 0.72], lado: 'dir' };
        if (p.tipo === 'equador') return { alvos: [equadorAceso], ponto: [CX + R * 0.96, CY + (proj(lon0 / RAD + 80, 0).p[1] - CY)], lado: 'dir' };
        if (p.tipo === 'pino') return { alvos: [cabeca], ponto: [pPino[0], pPino[1] - 52], lado: pPino[0] >= CX ? 'dir' : 'esq' };
        if (p.tipo === 'continente') {
          var c = conts[p.id.replace(/\s+/g, '-')];
          if (!c) return null;
          return { alvos: c.formas, ponto: c.centro, lado: c.centro[0] >= CX ? 'dir' : 'esq' };
        }
        return null;
      },
      entrar: function (tl, t, d) {
        B.escalar(tl, gGlobo, CX, CY, [0.82, 0.82], [1, 1], t, d * 0.7, 'power3.out');
        tl.fromTo(gGlobo, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t);
        B.traco100(lin);
        tl.fromTo(lin, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: d * 0.6, stagger: (d * 0.3) / lin.length, ease: 'power1.inOut', immediateRender: false }, t + d * 0.1);
        var fs = [];
        Object.keys(conts).forEach(function (k) { fs = fs.concat(conts[k].formas); });
        tl.fromTo(fs, { opacity: 0 }, { opacity: function (i, alvo) { return Number(alvo.getAttribute('opacity') || 1); }, duration: d * 0.35, stagger: (d * 0.4) / fs.length, immediateRender: false }, t + d * 0.3);
        void disco;
        void equador;
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'globo') { tl.fromTo(contornoGlobo, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t); return; }
        if (p.tipo === 'equador') { tl.fromTo(equadorAceso, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t); return; }
        if (p.tipo === 'pino') {
          tl.set(gPino, { opacity: 1 }, t);
          tl.fromTo(gPino, { y: -60 }, { y: 0, duration: 0.3, ease: 'bounce.out', immediateRender: false }, t);
          tl.fromTo(anelPino, { opacity: 0.9, attr: { r: 8 } }, { opacity: 0, attr: { r: 46 }, duration: 0.7, ease: 'power2.out', immediateRender: false }, t + 0.3);
          return;
        }
        var c = conts[p.id.replace(/\s+/g, '-')];
        if (c) B.acender(tl, c.formas, t, P.acento, { opacidade: 1 });
      },
      fundo: function (svg, cor) {
        for (var k = 0; k < 40; k++) {
          var rnd = B.semente(500 + k);
          B.el('circle', { cx: (rnd() * 1080).toFixed(1), cy: (200 + rnd() * 1300).toFixed(1), r: (1.5 + rnd() * 2).toFixed(1), fill: cor.tinta, opacity: 0.12 }, svg);
        }
      },
    };
  },
});
