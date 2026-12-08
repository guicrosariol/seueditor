/* Ilustração `coracao` (V23): o coração de frente, em prancha de anatomia (as quatro câmaras
 * separadas pelos sulcos, a aorta com o arco e os três ramos, o tronco pulmonar, as veias cavas e
 * as coronárias por cima). As câmaras e os vasos acendem um a um; enquanto está na tela, o
 * coração bate devagar (um pulso a cada 0,85 s, em tempos fixos).
 * Partes: coracao, camara[atrio-direito|atrio-esquerdo|ventriculo-direito|ventriculo-esquerdo],
 * vaso[aorta|pulmonar|cava-superior|cava-inferior|coronaria].
 * Lado: o direito do paciente fica à esquerda da tela (vista de frente).
 */
B.registrar('coracao', {
  vb: [60, 20, 520, 640],
  partes: ['coracao', 'camara[atrio-direito]', 'camara[atrio-esquerdo]', 'camara[ventriculo-direito]', 'camara[ventriculo-esquerdo]', 'vaso[aorta]', 'vaso[pulmonar]', 'vaso[cava-superior]', 'vaso[cava-inferior]', 'vaso[coronaria]'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: {},
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs;
    var escuro = P.escuro;
    var pele = escuro ? P.tom(0.16) : P.tom(0.06);
    var borda = P.tom(escuro ? 0.55 : 0.55);
    var musculo = B.mix(pele, P.alerta, escuro ? 0.42 : 0.3);
    var musculoEsc = B.mix(pele, P.alerta, escuro ? 0.55 : 0.42);
    var arteria = B.mix(pele, P.alerta, escuro ? 0.62 : 0.5);
    var veia = B.mix(pele, P.tinta, escuro ? 0.35 : 0.28);
    var sulco = B.mix(musculoEsc, P.tinta, 0.25);

    // Vasos de trás (cavas e o arco da aorta saem por trás das câmaras).
    var tras = el('g', null, g);
    function tubo(pai, d, larg, cor) {
      var fora = el('path', { d: d, fill: 'none', stroke: borda, 'stroke-width': larg + 6, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, pai);
      var dentro = el('path', { d: d, fill: 'none', stroke: cor, 'stroke-width': larg, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, pai);
      return { fora: fora, dentro: dentro };
    }
    var cavaSup = tubo(tras, 'M224 262 L 222 96', 38, veia);
    var cavaInf = tubo(tras, 'M190 430 C 190 470 188 510 186 560', 36, veia);
    var ramos = [tubo(tras, 'M338 124 L 324 56', 16, arteria), tubo(tras, 'M380 104 L 384 44', 16, arteria), tubo(tras, 'M424 108 L 440 52', 16, arteria)];
    var aorta = tubo(tras, 'M304 262 C 298 200 304 150 342 122 C 384 92 446 102 466 146 C 478 172 478 200 472 232', 44, arteria);

    // Câmaras (o coração).
    var gCor = el('g', null, g);
    var CORPO = 'M190 250 C 150 270 132 330 146 390 C 162 460 230 540 330 600 C 362 618 392 628 410 622 C 446 610 470 560 476 500 C 484 420 470 340 440 290 C 410 246 360 236 320 242 C 280 236 230 232 190 250 Z';
    el('path', { d: CORPO, fill: musculo, stroke: borda, 'stroke-width': 4 }, gCor);
    var camaras = {
      'atrio-direito': el('path', { d: 'M190 250 C 150 270 132 330 146 390 C 152 412 168 430 188 440 C 214 418 232 380 236 330 C 238 296 226 266 206 248 Z', fill: musculoEsc, stroke: borda, 'stroke-width': 3 }, gCor),
      'ventriculo-direito': el('path', { d: 'M206 248 C 226 266 238 296 236 330 C 232 380 214 418 188 440 C 230 520 300 580 360 610 C 380 620 396 622 405 618 C 360 450 330 330 318 252 C 280 240 240 238 206 248 Z', fill: musculo, stroke: borda, 'stroke-width': 3 }, gCor),
      'ventriculo-esquerdo': el('path', { d: 'M318 252 C 330 330 360 450 405 618 C 446 610 470 560 476 500 C 484 420 470 340 440 290 C 410 250 360 236 318 252 Z', fill: B.mix(musculo, musculoEsc, 0.4), stroke: borda, 'stroke-width': 3 }, gCor),
      'atrio-esquerdo': el('path', { d: 'M392 250 C 420 226 462 232 470 260 C 476 284 458 302 436 304 C 424 288 410 272 392 250 Z', fill: musculoEsc, stroke: borda, 'stroke-width': 3 }, gCor),
    };
    // Estrias do músculo (sugestão), finas.
    var estrias = el('g', { opacity: 0.55 }, gCor);
    ['M250 470 C 280 500 320 540 352 566', 'M260 420 C 290 450 320 490 340 520', 'M380 330 C 410 370 440 420 452 470', 'M400 300 C 430 330 456 370 466 410'].forEach(function (d) {
      el('path', { d: d, fill: 'none', stroke: sulco, 'stroke-width': 2.5, 'stroke-linecap': 'round' }, estrias);
    });

    // Tronco pulmonar (na frente da aorta) com os dois ramos.
    var frente = el('g', null, g);
    var pulmonar = [tubo(frente, 'M352 182 C 386 170 418 176 452 188', 24, veia), tubo(frente, 'M352 182 C 330 170 300 168 272 178', 24, veia), tubo(frente, 'M296 272 C 300 232 318 202 352 182', 42, B.mix(veia, arteria, 0.35))];

    // Coronárias por cima (descendente anterior no sulco e a direita contornando o átrio).
    var cor1 = el('path', { d: 'M318 254 C 330 330 360 450 405 616', fill: 'none', stroke: arteria, 'stroke-width': 7, 'stroke-linecap': 'round' }, g);
    var cor2 = el('path', { d: 'M298 262 C 260 272 222 318 210 378 C 204 418 206 448 222 482', fill: 'none', stroke: arteria, 'stroke-width': 6, 'stroke-linecap': 'round' }, g);
    var cor3 = el('path', { d: 'M340 360 C 370 380 400 410 420 450', fill: 'none', stroke: arteria, 'stroke-width': 4.5, 'stroke-linecap': 'round' }, g);
    var coronarias = [cor1, cor2, cor3];
    B.traco100(coronarias);

    var contorno = el('path', { d: CORPO, fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g);
    var contornoDesenho = el('path', { d: CORPO, fill: 'none', stroke: P.tom(escuro ? 0.65 : 0.7), 'stroke-width': 4 }, g);
    B.traco100([contornoDesenho]);

    var vasos = {
      aorta: { alvos: [aorta.dentro].concat(ramos.map(function (r) { return r.dentro; })), ponto: [452, 118], lado: 'dir' },
      pulmonar: { alvos: pulmonar.map(function (r) { return r.dentro; }), ponto: [276, 178], lado: 'esq' },
      'cava-superior': { alvos: [cavaSup.dentro], ponto: [222, 130], lado: 'esq' },
      'cava-inferior': { alvos: [cavaInf.dentro], ponto: [187, 540], lado: 'esq' },
      coronaria: { alvos: coronarias, ponto: [372, 490], lado: 'dir', traco: true },
    };
    var pontosCamara = {
      'atrio-direito': [186, 340, 'esq'],
      'ventriculo-direito': [280, 480, 'esq'],
      'ventriculo-esquerdo': [432, 470, 'dir'],
      'atrio-esquerdo': [446, 268, 'dir'],
    };

    function chave(id) { return String(id || '').replace(/[áàâã]/g, 'a').replace(/[éê]/g, 'e').replace(/[íî]/g, 'i').replace(/[óôõ]/g, 'o').replace(/[ú]/g, 'u').replace(/[^a-z-]/g, ''); }
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        var id = chave(p.id);
        if (p.tipo === 'coracao') return { alvos: [contorno], ponto: [476, 400], lado: 'dir' };
        if (p.tipo === 'camara' && camaras[id]) { var c = pontosCamara[id]; return { alvos: [camaras[id]], ponto: [c[0], c[1]], lado: c[2] }; }
        if (p.tipo === 'vaso' && vasos[id]) return { alvos: vasos[id].alvos, ponto: vasos[id].ponto, lado: vasos[id].lado };
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(contornoDesenho, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: d * 0.7, ease: 'power2.inOut', immediateRender: false }, t);
        tl.fromTo(tras, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t + d * 0.2);
        tl.fromTo(gCor, { opacity: 0 }, { opacity: 1, duration: d * 0.5, immediateRender: false }, t + d * 0.25);
        tl.fromTo(frente, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t + d * 0.45);
        tl.fromTo(coronarias, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: d * 0.45, stagger: d * 0.08, ease: 'power2.out', immediateRender: false }, t + d * 0.5);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        var id = chave(p.id);
        if (p.tipo === 'coracao') {
          tl.fromTo(contorno, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t);
          return;
        }
        if (p.tipo === 'camara' && camaras[id]) {
          Object.keys(camaras).forEach(function (k) {
            if (k !== id) tl.to(camaras[k], { opacity: 0.55, duration: 0.2 }, t);
          });
          tl.to(camaras[id], { fill: P.acento, opacity: 1, duration: 0.18, ease: 'power2.out' }, t);
          return;
        }
        if (p.tipo === 'vaso' && vasos[id]) {
          var v = vasos[id];
          if (v.traco) tl.to(v.alvos, { stroke: P.acento, attr: { 'stroke-width': 9 }, duration: 0.18 }, t);
          else tl.to(v.alvos, { stroke: P.acento, duration: 0.18, ease: 'power2.out' }, t);
        }
      },
      vida: function (tl, t0, t1) {
        // Batimento: o coração cresce 2,5% e volta, a cada 0,85 s (tempos fixos, sem relógio).
        for (var t = t0 + 0.9; t < t1 - 0.3; t += 0.85) B.escalar(tl, gCor, 310, 430, [1.025, 1.025], [1, 1], t, 0.3, 'power2.out');
      },
      fundo: function (svg, cor) {
        var d2 = B.el('defs', { 'data-id': 'fundo-coracao' }, svg);
        for (var y = 260; y < 1500; y += 48) for (var x = 24; x < 1080; x += 48) B.el('circle', { cx: x, cy: y, r: 2, fill: cor.tinta, opacity: 0.07 }, svg);
        B.halo(d2, svg, 540, 800, 560, cor.acento, cor.escuro ? 0.1 : 0.06);
      },
    };
  },
});
