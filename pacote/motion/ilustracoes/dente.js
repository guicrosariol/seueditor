/* Ilustração `dente` (V23): um molar em corte, de frente, preso no osso e na gengiva: o esmalte
 * da coroa, a dentina por dentro, a polpa (câmara) que desce pelos canais das duas raízes, a
 * gengiva e o osso com as trabéculas. As camadas acendem uma a uma (cárie, canal, gengivite).
 * Partes: dente, coroa, esmalte, dentina, polpa, canal, raiz, gengiva, osso.
 */
B.registrar('dente', {
  vb: [40, 110, 520, 800],
  partes: ['dente', 'coroa', 'esmalte', 'dentina', 'polpa', 'canal', 'raiz', 'gengiva', 'osso'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: { semente: 5 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g;
    var escuro = P.escuro;
    var borda = P.tom(escuro ? 0.55 : 0.55);
    var corOsso = escuro ? P.tom(0.22) : P.tom(0.14);
    var poro = escuro ? P.tom(0.32) : P.tom(0.26);
    var corGengiva = B.mix(escuro ? P.tom(0.2) : P.tom(0.06), P.alerta, escuro ? 0.4 : 0.32);
    var corEsmalte = escuro ? P.tom(0.62) : P.tom(0.02);
    var corDentina = escuro ? P.tom(0.4) : P.tom(0.16);
    var corPolpa = B.mix(escuro ? P.tom(0.2) : P.tom(0.06), P.alerta, escuro ? 0.55 : 0.45);
    var rnd = B.semente(ctx.op.semente);

    // Osso alveolar (com as trabéculas: poros fixos pela semente).
    var gOsso = el('g', null, g);
    var OSSO = 'M60 486 C 120 470 170 478 196 500 L 404 500 C 430 478 480 470 540 486 L 540 900 L 60 900 Z';
    var osso = el('path', { d: OSSO, fill: corOsso, stroke: borda, 'stroke-width': 3 }, gOsso);
    var poros = el('g', { opacity: 0.85 }, gOsso);
    for (var i = 0; i < 70; i++) {
      var x = 70 + rnd() * 460;
      var y = 520 + rnd() * 370;
      el('ellipse', { cx: x.toFixed(1), cy: y.toFixed(1), rx: (5 + rnd() * 9).toFixed(1), ry: (3 + rnd() * 6).toFixed(1), fill: poro }, poros);
    }

    // Raiz (duas raízes, com o cemento) e a coroa por cima.
    var gDente = el('g', null, g);
    var RAIZ = 'M196 430 C 194 560 206 690 236 800 C 250 836 282 828 284 792 C 288 700 292 610 300 556 C 308 610 312 700 316 792 C 318 828 350 836 364 800 C 394 690 406 560 404 430 Z';
    var raiz = el('path', { d: RAIZ, fill: corDentina, stroke: borda, 'stroke-width': 3.5 }, gDente);
    var COROA = 'M182 448 C 158 360 160 232 200 182 C 226 150 262 160 280 186 C 290 166 310 166 320 186 C 338 160 374 150 400 182 C 440 232 442 360 418 448 C 380 462 220 462 182 448 Z';
    var esmalte = el('path', { d: COROA, fill: corEsmalte, stroke: borda, 'stroke-width': 4 }, gDente);
    var DENTINA = 'M214 436 C 196 360 198 262 224 220 C 240 196 262 204 276 222 C 290 210 310 210 324 222 C 338 204 360 196 376 220 C 402 262 404 360 386 436 Z';
    var dentina = el('path', { d: DENTINA, fill: corDentina, stroke: B.mix(corDentina, borda, 0.5), 'stroke-width': 2 }, gDente);
    // Linhas de crescimento da dentina (sugestão).
    var estrias = el('g', { opacity: 0.5 }, gDente);
    ['M232 300 C 250 320 270 330 300 332', 'M368 300 C 350 320 330 330 300 332', 'M226 380 C 250 396 276 402 300 404', 'M374 380 C 350 396 324 402 300 404'].forEach(function (d) {
      el('path', { d: d, fill: 'none', stroke: B.mix(corDentina, borda, 0.6), 'stroke-width': 2, 'stroke-linecap': 'round' }, estrias);
    });

    // Polpa (câmara na coroa) e os canais que descem pelas raízes.
    var POLPA = 'M246 300 C 250 274 278 268 300 278 C 322 268 350 274 354 300 L 350 402 C 336 416 264 416 250 402 Z';
    var polpa = el('path', { d: POLPA, fill: corPolpa, stroke: B.mix(corPolpa, borda, 0.4), 'stroke-width': 2.5 }, gDente);
    var canais = [
      el('path', { d: 'M262 404 C 258 540 254 660 262 788', fill: 'none', stroke: corPolpa, 'stroke-width': 16, 'stroke-linecap': 'round' }, gDente),
      el('path', { d: 'M338 404 C 342 540 346 660 338 788', fill: 'none', stroke: corPolpa, 'stroke-width': 16, 'stroke-linecap': 'round' }, gDente),
    ];

    // Gengiva (por cima do osso e do colo do dente, dos dois lados).
    var gGengiva = el('g', null, g);
    var gengiva = [
      el('path', { d: 'M60 420 C 110 400 160 410 188 440 C 198 470 198 500 196 520 C 160 500 110 492 60 500 Z', fill: corGengiva, stroke: borda, 'stroke-width': 3 }, gGengiva),
      el('path', { d: 'M540 420 C 490 400 440 410 412 440 C 402 470 402 500 404 520 C 440 500 490 492 540 500 Z', fill: corGengiva, stroke: borda, 'stroke-width': 3 }, gGengiva),
    ];

    var contorno = el('path', { d: COROA, fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g);
    var contornoRaiz = el('path', { d: RAIZ, fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g);
    var desenho = el('path', { d: COROA, fill: 'none', stroke: P.tom(escuro ? 0.7 : 0.72), 'stroke-width': 4 }, g);
    B.traco100([desenho]);

    var partes = {
      dente: { alvos: [contorno, contornoRaiz], ponto: [420, 300], lado: 'dir', contorno: true },
      coroa: { alvos: [esmalte, dentina], ponto: [416, 250], lado: 'dir' },
      esmalte: { alvos: [esmalte], ponto: [176, 300], lado: 'esq' },
      dentina: { alvos: [dentina], ponto: [384, 380], lado: 'dir' },
      polpa: { alvos: [polpa], ponto: [300, 340], lado: 'dir' },
      canal: { alvos: canais, ponto: [262, 650], lado: 'esq', traco: true },
      raiz: { alvos: [raiz], ponto: [372, 680], lado: 'dir' },
      gengiva: { alvos: gengiva, ponto: [120, 440], lado: 'esq' },
      osso: { alvos: [osso], ponto: [480, 720], lado: 'dir' },
    };
    var camadas = [raiz, esmalte, dentina, polpa].concat(gengiva, [osso]);

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        var x = partes[p.tipo];
        return x ? { alvos: x.alvos, ponto: x.ponto, lado: x.lado } : null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(desenho, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: d * 0.6, ease: 'power2.inOut', immediateRender: false }, t);
        tl.fromTo(gOsso, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: d * 0.5, ease: 'power2.out', immediateRender: false }, t + d * 0.1);
        tl.fromTo(gDente, { opacity: 0 }, { opacity: 1, duration: d * 0.5, immediateRender: false }, t + d * 0.25);
        tl.fromTo(gGengiva, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t + d * 0.5);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        var x = partes[p.tipo];
        if (!x) return;
        if (x.contorno) {
          tl.fromTo(x.alvos, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t);
          return;
        }
        // As outras camadas recuam um pouco; esta acende.
        camadas.forEach(function (c) { if (x.alvos.indexOf(c) < 0) tl.to(c, { opacity: 0.6, duration: 0.2 }, t); });
        if (x.traco) tl.to(x.alvos, { stroke: P.acento, opacity: 1, duration: 0.18, ease: 'power2.out' }, t);
        else tl.to(x.alvos, { fill: P.acento, opacity: 1, duration: 0.18, ease: 'power2.out' }, t);
      },
      fundo: function (svg, cor) {
        var d2 = B.el('defs', { 'data-id': 'fundo-dente' }, svg);
        for (var y = 260; y < 1500; y += 48) for (var x = 24; x < 1080; x += 48) B.el('circle', { cx: x, cy: y, r: 2, fill: cor.tinta, opacity: 0.07 }, svg);
        B.halo(d2, svg, 540, 760, 560, cor.acento, cor.escuro ? 0.1 : 0.06);
      },
    };
  },
});
