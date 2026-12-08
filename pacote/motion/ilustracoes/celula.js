/* Ilustração `celula` (V29): célula de livro didático em corte, com as organelas nomeadas que
 * acendem (biologia do ensino médio, ENEM, vestibular).
 * Partes: celula, membrana, citoplasma, nucleo, nucleolo, mitocondria, ribossomo, reticulo, golgi,
 * lisossomo e, na vegetal, parede, cloroplasto, vacuolo.
 * Opções: tipo (animal | vegetal, padrão animal).
 */
B.registrar('celula', {
  vb: [0, 0, 900, 700],
  partes: ['celula', 'membrana', 'citoplasma', 'nucleo', 'nucleolo', 'mitocondria', 'ribossomo', 'reticulo', 'golgi', 'lisossomo', 'parede', 'cloroplasto', 'vacuolo'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: { tipo: 'animal' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, op = ctx.op;
    var escuro = P.escuro;
    var vegetal = String(op.tipo || 'animal').toLowerCase() === 'vegetal';
    var rnd = B.semente(41);
    var CX = 450, CY = 350;
    var borda = P.tom(escuro ? 0.6 : 0.55);
    var cito = escuro ? P.tom(0.1) : P.tom(0.06);
    var org = escuro ? P.tom(0.26) : P.tom(0.16);
    var org2 = escuro ? P.tom(0.36) : P.tom(0.24);

    // Contorno da célula: oval irregular (animal) ou retângulo de cantos vivos (vegetal).
    function oval(rx, ry, amp, n, sem) {
      var r2 = B.semente(sem), fases = [r2() * 6.28, r2() * 6.28];
      var pts = [];
      for (var i = 0; i < n; i++) {
        var a = (i / n) * Math.PI * 2;
        var k = 1 + amp * (0.6 * Math.sin(3 * a + fases[0]) + 0.4 * Math.sin(5 * a + fases[1]));
        pts.push([CX + Math.cos(a) * rx * k, CY + Math.sin(a) * ry * k]);
      }
      return pts;
    }
    function suave(pts) {
      var n = pts.length, d = '';
      for (var i = 0; i < n; i++) {
        var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
        if (!i) d = 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
        d += ' C' + (p1[0] + (p2[0] - p0[0]) / 6).toFixed(1) + ' ' + (p1[1] + (p2[1] - p0[1]) / 6).toFixed(1) + ' ' + (p2[0] - (p3[0] - p1[0]) / 6).toFixed(1) + ' ' + (p2[1] - (p3[1] - p1[1]) / 6).toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
      }
      return d + ' Z';
    }
    var gCel = el('g', null, g);
    var parede = null;
    var membrana;
    if (vegetal) {
      parede = el('rect', { x: 70, y: 40, width: 760, height: 620, rx: 26, fill: org, stroke: borda, 'stroke-width': 5 }, gCel);
      membrana = el('rect', { x: 92, y: 62, width: 716, height: 576, rx: 18, fill: cito, stroke: borda, 'stroke-width': 3 }, gCel);
    } else {
      membrana = el('path', { d: suave(oval(390, 300, 0.035, 18, 7)), fill: cito, stroke: borda, 'stroke-width': 5 }, gCel);
    }
    // Vacúolo (vegetal): grande, no meio.
    var vacuolo = vegetal ? el('path', { d: suave(oval(210, 150, 0.06, 12, 19).map(function (p) { return [p[0] + 40, p[1] + 20]; })), fill: P.tom(escuro ? 0.16 : 0.1), stroke: borda, 'stroke-width': 2.5 }, gCel) : null;

    // Núcleo com nucléolo e a carioteca dupla.
    var NX = vegetal ? 230 : 420, NY = vegetal ? 200 : 330;
    var nucleo = el('circle', { cx: NX, cy: NY, r: 104, fill: org, stroke: borda, 'stroke-width': 4 }, gCel);
    el('circle', { cx: NX, cy: NY, r: 92, fill: 'none', stroke: borda, 'stroke-width': 1.5, 'stroke-dasharray': '6 7', opacity: 0.7 }, gCel);
    var nucleolo = el('circle', { cx: NX + 22, cy: NY - 14, r: 32, fill: org2, stroke: borda, 'stroke-width': 2.5 }, gCel);

    // Retículo endoplasmático: dobras em volta do núcleo.
    var gRet = el('g', null, gCel);
    var reticulo = [];
    for (var k = 0; k < 4; k++) {
      var r0 = 128 + k * 18;
      var d = '';
      for (var a = -0.2; a <= 1.25; a += 0.05) {
        var ang = a * Math.PI + (vegetal ? 0.1 : 0.2);
        var rr = r0 + 6 * Math.sin(a * 22 + k);
        d += (d ? ' L' : 'M') + (NX + Math.cos(ang) * rr).toFixed(1) + ' ' + (NY + Math.sin(ang) * rr).toFixed(1);
      }
      reticulo.push(el('path', { d: d, fill: 'none', stroke: org2, 'stroke-width': 5, 'stroke-linecap': 'round' }, gRet));
    }
    // Ribossomos: pontos no retículo e soltos.
    var ribossomos = [];
    for (var i = 0; i < 26; i++) {
      var aa = (0.1 + rnd() * 1.1) * Math.PI;
      var rq = 140 + rnd() * 70;
      ribossomos.push(el('circle', { cx: (NX + Math.cos(aa) * rq).toFixed(1), cy: (NY + Math.sin(aa) * rq).toFixed(1), r: 4.5, fill: borda }, gCel));
    }
    // Complexo de Golgi: arcos empilhados.
    var GX = vegetal ? 640 : 640, GY = vegetal ? 520 : 470;
    var golgi = [];
    for (var j = 0; j < 4; j++) {
      golgi.push(el('path', { d: 'M' + (GX - 70 + j * 6) + ' ' + (GY + j * 16) + ' Q ' + GX + ' ' + (GY - 40 + j * 16) + ' ' + (GX + 70 - j * 6) + ' ' + (GY + j * 16), fill: 'none', stroke: org2, 'stroke-width': 9, 'stroke-linecap': 'round' }, gCel));
    }
    // Mitocôndrias: cápsulas com as cristas.
    var mitos = [];
    var MITO = vegetal ? [[640, 170, 20], [210, 470, -25]] : [[230, 200, -30], [690, 270, 25], [300, 520, 10]];
    MITO.forEach(function (m) {
      var gm = el('g', { transform: 'rotate(' + m[2] + ' ' + m[0] + ' ' + m[1] + ')' }, gCel);
      var corpo = el('rect', { x: m[0] - 62, y: m[1] - 28, width: 124, height: 56, rx: 28, fill: org2, stroke: borda, 'stroke-width': 3 }, gm);
      var cr = 'M' + (m[0] - 46) + ' ' + m[1];
      for (var c = 0; c < 6; c++) cr += ' L' + (m[0] - 46 + c * 16 + 8) + ' ' + (m[1] + (c % 2 ? 16 : -16)) + ' L' + (m[0] - 46 + (c + 1) * 16) + ' ' + m[1];
      el('path', { d: cr, fill: 'none', stroke: borda, 'stroke-width': 2.5, 'stroke-linejoin': 'round' }, gm);
      mitos.push(corpo);
    });
    // Lisossomos: bolinhas.
    var lisos = [[560, 160], [180, 400], [740, 380]].map(function (p) { return el('circle', { cx: p[0], cy: p[1], r: 20, fill: org, stroke: borda, 'stroke-width': 2.5 }, gCel); });
    if (vegetal) lisos = [lisos[0]];
    if (vegetal) lisos.slice(1).forEach(function (x) { x.remove(); });
    // Cloroplastos (vegetal).
    var cloros = vegetal ? [[150, 590 - 40, 0], [760, 140, 20], [780, 600, -15], [440, 610, 5]].map(function (c) {
      var gc = el('g', { transform: 'rotate(' + c[2] + ' ' + c[0] + ' ' + c[1] + ')' }, gCel);
      var corpo = el('ellipse', { cx: c[0], cy: c[1], rx: 50, ry: 26, fill: P.ac(escuro ? 0.18 : 0.14), stroke: borda, 'stroke-width': 2.5 }, gc);
      for (var t2 = -1; t2 <= 1; t2++) el('rect', { x: c[0] - 10 + t2 * 22, y: c[1] - 12, width: 14, height: 24, rx: 3, fill: P.ac(escuro ? 0.32 : 0.26) }, gc);
      return corpo;
    }) : [];

    var contorno = vegetal ? el('rect', { x: 62, y: 32, width: 776, height: 636, rx: 30, fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g) : el('path', { d: membrana.getAttribute('d'), fill: 'none', stroke: P.acento, 'stroke-width': 9, opacity: 0 }, g);
    function centro(e) {
      var b = e.getBBox();
      return [b.x + b.width / 2, b.y + b.height / 2];
    }
    var PARTES = {
      celula: function () { return { alvos: [contorno], ponto: vegetal ? [838, 120] : [CX + 380, CY - 80], lado: 'dir' }; },
      membrana: function () { return { alvos: [membrana], ponto: vegetal ? [92, 300] : [CX - 388, CY + 40], lado: 'esq', traco: true }; },
      citoplasma: function () { return { alvos: [membrana], ponto: vegetal ? [560, 300] : [560, 600 - 40], lado: 'dir' }; },
      nucleo: function () { return { alvos: [nucleo], ponto: [NX - 70, NY + 60], lado: NX < CX ? 'esq' : 'dir' }; },
      nucleolo: function () { return { alvos: [nucleolo], ponto: [NX + 22, NY - 14], lado: NX < CX ? 'esq' : 'dir' }; },
      mitocondria: function () { var m = MITO[0]; return { alvos: mitos, ponto: [m[0], m[1]], lado: m[0] < CX ? 'esq' : 'dir' }; },
      ribossomo: function () { return { alvos: ribossomos, ponto: [Number(ribossomos[3].getAttribute('cx')), Number(ribossomos[3].getAttribute('cy'))], lado: 'esq' }; },
      reticulo: function () { return { alvos: reticulo, ponto: [NX + 150, NY + 40], lado: 'dir', traco: true }; },
      golgi: function () { return { alvos: golgi, ponto: [GX, GY], lado: 'dir', traco: true }; },
      lisossomo: function () { return { alvos: lisos, ponto: centro(lisos[0]), lado: 'dir' }; },
      parede: function () { return parede ? { alvos: [parede], ponto: [70, 500], lado: 'esq', traco: true } : null; },
      cloroplasto: function () { return cloros.length ? { alvos: cloros, ponto: [760, 140], lado: 'dir' } : null; },
      vacuolo: function () { return vacuolo ? { alvos: [vacuolo], ponto: [490, 370], lado: 'dir' } : null; },
    };
    var sujos = {};
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        var f = PARTES[p.tipo.replace(/[^a-z]/g, '')];
        var r = f ? f() : null;
        if (r) sujos[p.tipo] = r;
        return r ? { alvos: r.alvos, ponto: r.ponto, lado: r.lado } : null;
      },
      entrar: function (tl, t, d) {
        B.escalar(tl, gCel, CX, CY, [0.9, 0.9], [1, 1], t, d * 0.7, 'power3.out');
        tl.fromTo(gCel, { opacity: 0 }, { opacity: 1, duration: d * 0.45, immediateRender: false }, t);
        tl.fromTo(ribossomos, { opacity: 0 }, { opacity: 1, duration: 0.1, stagger: (d * 0.4) / ribossomos.length, immediateRender: false }, t + d * 0.4);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        var tipo = p.tipo.replace(/[^a-z]/g, '');
        if (tipo === 'celula') { tl.fromTo(contorno, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t); return; }
        var r = PARTES[tipo] ? PARTES[tipo]() : null;
        if (!r) return;
        if (r.traco || tipo === 'ribossomo') B.acender(tl, r.alvos, t, P.acento, tipo === 'ribossomo' ? {} : { traco: true, soTraco: true });
        else B.acender(tl, r.alvos, t, P.acento, {});
      },
      fundo: function (svg, cor) {
        var r3 = B.semente(77);
        for (var q = 0; q < 30; q++) B.el('circle', { cx: (r3() * 1080).toFixed(1), cy: (220 + r3() * 1300).toFixed(1), r: (6 + r3() * 18).toFixed(1), fill: 'none', stroke: cor.tinta, 'stroke-width': 2, opacity: 0.06 }, svg);
      },
    };
  },
});
