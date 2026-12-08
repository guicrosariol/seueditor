/* Ilustração `corpo` (V18): silhueta humana de frente (manequim neutro), com a coluna e as
 * linhas do corpo em traço fino, e regiões que acendem com brilho e anel (dor, treino, cuidado).
 * Partes: corpo, regiao[coluna|joelho|abdomen|ombro|lombar|quadril|pescoco|peito|tornozelo|punho].
 */
B.registrar('corpo', {
  vb: [40, 20, 520, 980],
  partes: ['corpo', 'regiao[coluna]', 'regiao[joelho]', 'regiao[abdomen]', 'regiao[ombro]', 'regiao[lombar]', 'regiao[quadril]', 'regiao[pescoco]', 'regiao[peito]', 'regiao[tornozelo]', 'regiao[punho]'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: {},
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs;
    var escuro = P.escuro;
    var pele = escuro ? P.tom(0.17) : P.tom(0.07);
    var borda = P.tom(escuro ? 0.5 : 0.5);
    var linha = P.tom(escuro ? 0.32 : 0.28);
    var ESP = 'matrix(-1 0 0 1 600 0)';

    var corpo = el('g', null, g);
    var contornos = [];
    function membro(d, larg) {
      contornos.push(el('path', { d: d, fill: 'none', stroke: borda, 'stroke-width': larg + 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, corpo));
    }
    function membroMiolo(d, larg) {
      el('path', { d: d, fill: 'none', stroke: pele, 'stroke-width': larg, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, corpo);
    }
    var BRACO = 'M196 236 Q 172 330 168 400 Q 164 480 154 560';
    var PERNA = 'M258 580 Q 252 700 256 800 Q 260 880 256 950';
    [BRACO, PERNA].forEach(function (d, i) { membro(d, i ? 64 : 40); });
    var gEsp = el('g', { transform: ESP }, corpo);
    [BRACO, PERNA].forEach(function (d, i) {
      el('path', { d: d, fill: 'none', stroke: borda, 'stroke-width': (i ? 64 : 40) + 6, 'stroke-linecap': 'round' }, gEsp);
    });
    var TRONCO = 'M236 194 Q 300 182 364 194 Q 410 204 418 240 L 404 420 Q 394 470 388 500 Q 396 540 388 590 L 212 590 Q 204 540 212 500 Q 206 470 196 420 L 182 240 Q 190 204 236 194 Z';
    el('path', { d: TRONCO, fill: pele, stroke: borda, 'stroke-width': 3 }, corpo);
    [BRACO, PERNA].forEach(function (d, i) { membroMiolo(d, i ? 64 : 40); });
    var gEsp2 = el('g', { transform: ESP }, corpo);
    [BRACO, PERNA].forEach(function (d, i) { el('path', { d: d, fill: 'none', stroke: pele, 'stroke-width': i ? 64 : 40, 'stroke-linecap': 'round' }, gEsp2); });
    el('path', { d: TRONCO, fill: pele }, corpo);
    // Pescoço, cabeça, mãos e pés.
    el('rect', { x: 278, y: 140, width: 44, height: 60, rx: 14, fill: pele, stroke: borda, 'stroke-width': 3 }, corpo);
    el('ellipse', { cx: 300, cy: 96, rx: 50, ry: 62, fill: pele, stroke: borda, 'stroke-width': 3 }, corpo);
    [[150, 592, 0], [450, 592, 0]].forEach(function (m) { el('ellipse', { cx: m[0], cy: m[1], rx: 19, ry: 32, fill: pele, stroke: borda, 'stroke-width': 3 }, corpo); });
    [[250, 962], [350, 962]].forEach(function (p) { el('ellipse', { cx: p[0], cy: p[1], rx: 34, ry: 15, fill: pele, stroke: borda, 'stroke-width': 3 }, corpo); });

    // Linhas do corpo (clavículas, peitoral, abdômen, patelas).
    var linhas = el('g', { opacity: 0.9 }, g);
    var ls = ['M236 214 Q 270 222 296 216', 'M364 214 Q 330 222 304 216', 'M228 300 Q 262 318 296 300', 'M372 300 Q 338 318 304 300', 'M300 330 L 300 470', 'M262 360 L 338 360', 'M266 400 L 334 400', 'M270 440 L 330 440', 'M244 560 Q 300 590 356 560'];
    ls.forEach(function (d) { el('path', { d: d, fill: 'none', stroke: linha, 'stroke-width': 3, 'stroke-linecap': 'round' }, linhas); });
    [[256, 780], [344, 780]].forEach(function (p) { el('ellipse', { cx: p[0], cy: p[1], rx: 16, ry: 20, fill: 'none', stroke: linha, 'stroke-width': 3 }, linhas); });

    // Coluna (vértebras, em transparência).
    var coluna = el('g', null, g);
    var vertebras = [];
    for (var i = 0; i < 17; i++) {
      var y = 150 + i * 23;
      var w = i < 4 ? 16 : i < 12 ? 22 : 28;
      vertebras.push(el('rect', { x: 300 - w / 2, y: y, width: w, height: 16, rx: 5, fill: P.tom(escuro ? 0.35 : 0.3), opacity: 0.75 }, coluna));
    }

    // Regiões: brilho, anel e um ponto (um ou dois lados).
    var R = {
      pescoco: [[300, 172]], ombro: [[205, 222], [395, 222]], peito: [[300, 280]], abdomen: [[300, 410]], lombar: [[300, 500]],
      quadril: [[232, 560], [368, 560]], joelho: [[256, 780], [344, 780]], tornozelo: [[256, 930], [344, 930]], punho: [[156, 556], [444, 556]], coluna: [[300, 340]],
    };
    var gReg = el('g', null, g);
    var regioes = {};
    Object.keys(R).forEach(function (id) {
      var itens = R[id].map(function (c) {
        var raio = id === 'abdomen' || id === 'coluna' ? 110 : id === 'peito' ? 100 : 70;
        return {
          halo: B.halo(defs, gReg, c[0], c[1], raio, P.acento, 0),
          anel: el('circle', { cx: c[0], cy: c[1], r: raio * 0.4, fill: 'none', stroke: P.acento, 'stroke-width': 4, opacity: 0 }, gReg),
          c: c,
        };
      });
      regioes[id] = itens;
    });
    var contornoCorpo = el('path', { d: TRONCO, fill: 'none', stroke: P.acento, 'stroke-width': 5, opacity: 0 }, g);

    function chave(id) { return String(id || '').replace(/[ôó]/g, 'o').replace(/[ç]/g, 'c').replace(/[^a-z]/g, ''); }
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'corpo') return { alvos: [contornoCorpo], ponto: [418, 300], lado: 'dir' };
        if (p.tipo !== 'regiao') return null;
        var id = chave(p.id);
        if (!regioes[id]) return null;
        var c = regioes[id][regioes[id].length - 1].c;
        return { alvos: regioes[id].map(function (x) { return x.halo; }), ponto: c, lado: c[0] >= 300 ? 'dir' : 'esq' };
      },
      entrar: function (tl, t, d) {
        tl.fromTo(corpo, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: d * 0.6, ease: 'power3.out', immediateRender: false }, t);
        tl.fromTo(linhas, { opacity: 0 }, { opacity: 0.9, duration: d * 0.4, immediateRender: false }, t + d * 0.4);
        tl.fromTo(vertebras, { opacity: 0 }, { opacity: 0.75, duration: 0.12, stagger: (d * 0.5) / vertebras.length, immediateRender: false }, t + d * 0.3);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'corpo') { tl.fromTo(contornoCorpo, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t); return; }
        var id = chave(p.id);
        if (!regioes[id]) return;
        if (id === 'coluna' || id === 'lombar') {
          var alvo = id === 'lombar' ? vertebras.slice(12) : vertebras;
          tl.to(alvo, { fill: P.acento, opacity: 1, duration: 0.15, stagger: 0.02 }, t);
        }
        regioes[id].forEach(function (x) {
          tl.fromTo(x.halo, { opacity: 0 }, { opacity: escuro ? 0.75 : 0.55, duration: 0.2, ease: 'power2.out', immediateRender: false }, t);
          tl.fromTo(x.anel, { opacity: 1, attr: { r: 14 } }, { opacity: 0.9, attr: { r: 34 }, duration: 0.35, ease: 'back.out(2)', immediateRender: false }, t);
          // Pulso (dor que lateja): o anel se abre e volta, em tempos fixos.
          for (var k = 1; k < 4; k++) tl.fromTo(x.anel, { attr: { r: 34 }, opacity: 0.9 }, { attr: { r: 60 }, opacity: 0, duration: 0.6, ease: 'power1.out', immediateRender: false }, t + 0.35 + (k - 1) * 0.7);
        });
      },
      fundo: function (svg, cor) {
        var d2 = B.el('defs', { 'data-id': 'fundo-corpo' }, svg);
        for (var y = 260; y < 1500; y += 48) for (var x = 24; x < 1080; x += 48) B.el('circle', { cx: x, cy: y, r: 2, fill: cor.tinta, opacity: 0.07 }, svg);
        B.halo(d2, svg, 540, 800, 600, cor.acento, cor.escuro ? 0.1 : 0.06);
      },
    };
  },
});
