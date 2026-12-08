/* Ilustração `corpo` (V18): silhueta humana de frente (manequim neutro), com a coluna e as
 * linhas do corpo em traço fino, e regiões que acendem com brilho e anel (dor, treino, cuidado).
 * Partes: corpo, regiao[coluna|joelho|abdomen|ombro|lombar|quadril|pescoco|peito|tornozelo|punho].
 * V27 (Placar): vista de costas (`vista=costas`) e 12 grupos musculares que acendem (preenchidos no
 * acento, com brilho): musculo[peitoral|deltoide|biceps|triceps|antebraco|abdomen|trapezio|dorsal|
 * gluteo|quadriceps|posterior|panturrilha]. Peitoral, bíceps, abdômen e quadríceps só aparecem de
 * frente; tríceps, trapézio, dorsal, glúteo e posterior de coxa só de costas; deltoide, antebraço e
 * panturrilha nas duas. `vista=auto` (padrão) vira de costas quando os músculos pedidos são de costas.
 * Sem músculos pedidos e de frente, o desenho é o mesmo do V18.
 */
var MUSCULOS_FRENTE = ['peitoral', 'biceps', 'abdomen', 'quadriceps', 'deltoide', 'antebraco', 'panturrilha'];
var MUSCULOS_COSTAS = ['triceps', 'trapezio', 'dorsal', 'gluteo', 'posterior', 'deltoide', 'antebraco', 'panturrilha'];
B.registrar('corpo', {
  vb: [40, 20, 520, 980],
  partes: ['corpo', 'regiao[coluna]', 'regiao[joelho]', 'regiao[abdomen]', 'regiao[ombro]', 'regiao[lombar]', 'regiao[quadril]', 'regiao[pescoco]', 'regiao[peito]', 'regiao[tornozelo]', 'regiao[punho]',
    'musculo[peitoral]', 'musculo[deltoide]', 'musculo[biceps]', 'musculo[triceps]', 'musculo[antebraco]', 'musculo[abdomen]', 'musculo[trapezio]', 'musculo[dorsal]', 'musculo[gluteo]', 'musculo[quadriceps]', 'musculo[posterior]', 'musculo[panturrilha]'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: { vista: 'auto' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs;
    // V27: vista e músculos pedidos (só mudam o desenho quando há músculo ou vista de costas).
    function chaveM(id) { return String(id || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, ''); }
    var pedidos = (ctx.partes || []).map(function (n) { var p = B.nomeParte(n); return p.tipo === 'musculo' ? chaveM(p.id) : null; }).filter(Boolean);
    var vistaOp = String((ctx.op && ctx.op.vista) || 'auto').toLowerCase();
    var costas = vistaOp === 'costas' || (vistaOp !== 'frente' && pedidos.length > 0 &&
      pedidos.filter(function (m) { return MUSCULOS_COSTAS.indexOf(m) >= 0 && MUSCULOS_FRENTE.indexOf(m) < 0; }).length >
      pedidos.filter(function (m) { return MUSCULOS_FRENTE.indexOf(m) >= 0 && MUSCULOS_COSTAS.indexOf(m) < 0; }).length);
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
    // V27: de costas, as linhas são as escápulas, a coluna e a dobra dos glúteos (e as dobras dos joelhos).
    if (costas) ls = ['M232 236 Q 252 290 286 300', 'M368 236 Q 348 290 314 300', 'M300 200 L 300 520', 'M300 530 L 300 600', 'M226 600 Q 262 616 296 604', 'M374 600 Q 338 616 304 604', 'M240 792 Q 256 800 272 792', 'M328 792 Q 344 800 360 792'];
    ls.forEach(function (d) { el('path', { d: d, fill: 'none', stroke: linha, 'stroke-width': 3, 'stroke-linecap': 'round' }, linhas); });
    if (!costas) [[256, 780], [344, 780]].forEach(function (p) { el('ellipse', { cx: p[0], cy: p[1], rx: 16, ry: 20, fill: 'none', stroke: linha, 'stroke-width': 3 }, linhas); });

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

    // V27: grupos musculares (forma no lado esquerdo da imagem; os pares são espelhados em x = 300).
    var musculos = {};
    if (pedidos.length || costas) {
      var M = {
        peitoral: { d: 'M234 234 Q 266 222 296 230 L 296 300 Q 262 318 230 298 Q 222 262 234 234 Z', par: true, ponto: [262, 270] },
        deltoide: { d: 'M188 216 Q 214 206 234 222 Q 236 254 214 276 Q 190 270 180 248 Q 180 228 188 216 Z', par: true, ponto: [206, 244] },
        biceps: { d: 'M178 280 Q 196 286 198 330 Q 196 378 182 396 Q 166 380 166 336 Q 168 292 178 280 Z', par: true, ponto: [182, 336] },
        triceps: { d: 'M176 278 Q 196 284 200 330 Q 198 378 184 398 Q 166 382 164 336 Q 166 290 176 278 Z', par: true, ponto: [182, 336] },
        antebraco: { d: 'M168 410 Q 184 418 180 470 Q 174 518 160 540 Q 146 524 148 474 Q 152 424 168 410 Z', par: true, ponto: [164, 474] },
        abdomen: { d: 'M264 326 Q 300 318 336 326 L 334 470 Q 300 484 266 470 Z', par: false, ponto: [300, 400] },
        trapezio: { d: 'M300 160 Q 330 196 372 212 Q 340 240 300 330 Q 260 240 228 212 Q 270 196 300 160 Z', par: false, ponto: [300, 230] },
        dorsal: { d: 'M226 262 Q 248 300 292 312 L 292 452 Q 252 440 232 404 Q 214 340 226 262 Z', par: true, ponto: [254, 360] },
        gluteo: { d: 'M216 520 Q 256 506 296 522 L 296 596 Q 260 616 222 598 Q 208 560 216 520 Z', par: true, ponto: [256, 560] },
        quadriceps: { d: 'M236 610 Q 262 600 284 612 Q 288 700 274 760 Q 256 770 240 760 Q 226 690 236 610 Z', par: true, ponto: [260, 690] },
        posterior: { d: 'M234 620 Q 260 610 284 622 Q 286 706 272 770 Q 256 778 240 770 Q 226 700 234 620 Z', par: true, ponto: [260, 700] },
        panturrilha: { d: 'M240 820 Q 260 812 276 824 Q 280 870 266 906 Q 254 912 244 904 Q 232 866 240 820 Z', par: true, ponto: [258, 862] },
      };
      var visiveis = costas ? MUSCULOS_COSTAS : MUSCULOS_FRENTE;
      var gMus = el('g', null, g);
      Object.keys(M).forEach(function (id) {
        if (visiveis.indexOf(id) < 0) return;
        var m = M[id];
        var formas = [el('path', { d: m.d, fill: P.tom(escuro ? 0.22 : 0.12), stroke: linha, 'stroke-width': 2.5 }, gMus)];
        if (m.par) formas.push(el('path', { d: m.d, fill: P.tom(escuro ? 0.22 : 0.12), stroke: linha, 'stroke-width': 2.5, transform: ESP }, gMus));
        musculos[id] = { formas: formas, ponto: m.ponto, par: m.par };
      });
    }

    function chave(id) { return String(id || '').replace(/[ôó]/g, 'o').replace(/[ç]/g, 'c').replace(/[^a-z]/g, ''); }
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'corpo') return { alvos: [contornoCorpo], ponto: [418, 300], lado: 'dir' };
        if (p.tipo === 'musculo') {
          var mm = musculos[chaveM(p.id)];
          if (!mm) return null;
          // O rótulo vai para o lado direito da imagem (a cópia espelhada), se o músculo é par.
          var px = mm.par ? 600 - mm.ponto[0] : mm.ponto[0];
          return { alvos: mm.formas, ponto: [px, mm.ponto[1]], lado: px >= 300 ? 'dir' : 'esq' };
        }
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
        if (p.tipo === 'musculo') {
          // V27: o músculo acende (preenchido no acento) e pulsa uma vez, como uma contração.
          var mm = musculos[chaveM(p.id)];
          if (!mm) return;
          tl.set(mm.formas, { attr: { fill: P.acento, stroke: P.acento } }, t);
          tl.fromTo(mm.formas, { opacity: 0.4 }, { opacity: 1, duration: 0.15, ease: 'power2.out', immediateRender: false }, t);
          tl.fromTo(mm.formas, { attr: { 'stroke-width': 2.5 } }, { attr: { 'stroke-width': 9 }, duration: 0.18, yoyo: true, repeat: 1, ease: 'power1.inOut', immediateRender: false }, t + 0.15);
          return;
        }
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
