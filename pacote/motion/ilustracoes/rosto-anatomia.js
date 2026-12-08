/* Ilustração `rosto-anatomia` (V18): o rosto de frente, em estilo de prancha de anatomia
 * (os músculos da mímica por cima da pele, com as fibras), que acendem um a um; as linhas de
 * expressão (testa, "11", pés de galinha) se desenham quando a fala chega nelas.
 * Partes: musculo[frontal|corrugador|procero|orbicular-olho|zigomatico|masseter|orbicular-boca|temporal],
 * linhas[testa|11|pes-de-galinha], regiao[testa|olhos|boca|mandibula], musculos (V19: com
 * "musculos" pedida, o rosto entra só em traço e os músculos aparecem quando a parte acende).
 */
B.registrar('rosto-anatomia', {
  vb: [-20, 70, 740, 820],
  partes: ['musculo[frontal]', 'musculo[corrugador]', 'musculo[procero]', 'musculo[orbicular-olho]', 'musculo[zigomatico]', 'musculo[masseter]', 'musculo[orbicular-boca]', 'musculo[temporal]', 'linhas[testa]', 'linhas[11]', 'linhas[pes-de-galinha]', 'regiao[testa]', 'regiao[olhos]', 'regiao[boca]', 'regiao[mandibula]', 'musculos'],
  ilustrativo: true,
  selo: 'Imagem ilustrativa',
  contador: false,
  opcoes: {},
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs;
    var escuro = P.escuro;
    var ESPELHO = 'matrix(-1 0 0 1 700 0)';
    var pele = escuro ? P.tom(0.15) : P.tom(0.07);
    var peleLuz = escuro ? P.tom(0.22) : P.tom(0.02);
    var traco = P.tom(escuro ? 0.45 : 0.5);
    var musculoBase = B.mix(pele, P.alerta, escuro ? 0.42 : 0.3);
    var fibra = B.mix(musculoBase, escuro ? P.tinta : P.sup, 0.25);
    var nClip = 0;

    // ---- pescoço, ombros, cabeça.
    var corpo = el('g', null, g);
    el('path', { d: 'M272 680 C 268 760 262 820 250 870 L 450 870 C 438 820 432 760 428 680 Z', fill: B.mix(pele, P.sup, 0.25) }, corpo);
    el('path', { d: 'M250 830 C 180 850 80 860 -20 910 L 720 910 C 620 860 520 850 450 830 Z', fill: B.mix(pele, P.sup, 0.35) }, corpo);
    // Esternocleidomastoideo (sugestão).
    el('path', { d: 'M282 700 C 300 760 320 810 340 860', fill: 'none', stroke: B.mix(pele, P.sup, 0.5), 'stroke-width': 10, 'stroke-linecap': 'round' }, corpo);
    el('path', { d: 'M418 700 C 400 760 380 810 360 860', fill: 'none', stroke: B.mix(pele, P.sup, 0.5), 'stroke-width': 10, 'stroke-linecap': 'round' }, corpo);
    var CABECA = 'M350 70 C 470 70 545 160 545 300 C 545 360 540 420 528 472 C 516 560 490 640 432 700 C 402 735 380 756 350 760 C 320 756 298 735 268 700 C 210 640 184 560 172 472 C 160 420 155 360 155 300 C 155 160 230 70 350 70 Z';
    // Orelhas.
    el('path', { d: 'M160 360 C 128 350 118 392 126 432 C 132 470 150 488 176 486 Z', fill: pele, stroke: traco, 'stroke-width': 3 }, corpo);
    el('path', { d: 'M540 360 C 572 350 582 392 574 432 C 568 470 550 488 524 486 Z', fill: pele, stroke: traco, 'stroke-width': 3 }, corpo);
    var cabeca = el('path', { d: CABECA, fill: B.radial(defs, [[0, peleLuz], [1, pele]], 0.5, 0.42, 0.6), stroke: traco, 'stroke-width': 3.5 }, corpo);
    var contornoCabeca = el('path', { d: CABECA, fill: 'none', stroke: P.tom(escuro ? 0.6 : 0.65), 'stroke-width': 4 }, g);
    B.traco100([contornoCabeca]);

    // ---- regiões (brilhos macios, apagados).
    var regioes = {
      testa: B.halo(defs, g, 350, 250, 190, P.acento, 0),
      olhos: B.halo(defs, g, 350, 430, 200, P.acento, 0),
      boca: B.halo(defs, g, 350, 620, 130, P.acento, 0),
      mandibula: B.halo(defs, g, 350, 640, 220, P.acento, 0),
    };

    // ---- músculos (lado esquerdo desenhado; o direito, espelhado).
    var gMusculos = el('g', null, g);
    var musculos = {};
    function fibras(grupo, d, angulo, passo, aneis) {
      var id = 'm' + nClip++ + '-' + (defs.getAttribute('data-id') || 'x');
      var cp = el('clipPath', { id: id }, defs);
      el('path', { d: d, 'fill-rule': 'evenodd' }, cp);
      var fg = el('g', { 'clip-path': 'url(#' + id + ')' }, grupo);
      if (aneis) {
        aneis.forEach(function (a) { el('ellipse', { cx: a[0], cy: a[1], rx: a[2], ry: a[3], fill: 'none', stroke: fibra, 'stroke-width': 2.2 }, fg); });
      } else {
        var rad = (angulo * Math.PI) / 180;
        var dx = Math.cos(rad), dy = Math.sin(rad);
        for (var k = -40; k <= 40; k++) {
          var ox = 350 + -dy * k * passo, oy = 400 + dx * k * passo;
          el('line', { x1: ox - dx * 600, y1: oy - dy * 600, x2: ox + dx * 600, y2: oy + dy * 600, stroke: fibra, 'stroke-width': 2 }, fg);
        }
      }
      return fg;
    }
    function musculo(id, d, angulo, passo, espelhar, aneis) {
      var grupo = el('g', null, gMusculos);
      var lados = espelhar ? [null, ESPELHO] : [null];
      var formas = [], fibrasG = [];
      lados.forEach(function (tr) {
        var sub = el('g', tr ? { transform: tr } : null, grupo);
        formas.push(el('path', { d: d, fill: musculoBase, 'fill-rule': 'evenodd', stroke: B.mix(musculoBase, P.sup, 0.3), 'stroke-width': 1.5, opacity: 0.85 }, sub));
        fibrasG.push(fibras(sub, d, angulo, passo, aneis));
      });
      musculos[id] = { g: grupo, formas: formas, fibras: fibrasG };
    }
    var dFrontal = 'M343 112 C 292 110 232 138 212 198 C 199 238 200 298 214 352 C 252 346 298 350 338 366 Z';
    musculo('frontal', dFrontal, 90, 9, true);
    musculo('temporal', 'M212 200 C 190 232 176 292 178 362 L 200 384 C 204 330 210 280 226 236 Z', 70, 8, true);
    musculo('orbicular-olho', 'M275 368 C 330 368 358 402 358 434 C 358 472 324 494 275 494 C 222 494 192 468 192 434 C 192 398 222 368 275 368 Z M275 410 C 300 410 316 422 316 432 C 316 444 300 454 275 454 C 250 454 234 444 234 432 C 234 420 250 410 275 410 Z', 0, 8, true, [[275, 432, 70, 52], [275, 432, 60, 42], [275, 432, 52, 34]]);
    musculo('corrugador', 'M344 404 C 322 380 288 360 244 352 C 236 368 266 392 338 424 Z', -26, 6, true);
    musculo('procero', 'M338 370 C 344 366 356 366 362 370 L 362 448 C 356 452 344 452 338 448 Z', 90, 6, false);
    musculo('zigomatico', 'M204 470 C 214 460 226 456 236 460 L 314 590 C 310 600 302 604 294 602 Z', 59, 6, true);
    musculo('masseter', 'M196 520 C 214 512 246 518 262 534 L 266 650 C 248 664 226 660 214 648 C 204 604 198 560 196 520 Z', 82, 8, true);
    musculo('orbicular-boca', 'M350 568 C 404 568 430 590 430 614 C 430 640 402 660 350 660 C 298 660 270 640 270 614 C 270 590 296 568 350 568 Z M350 598 C 376 598 392 606 392 614 C 392 622 376 630 350 630 C 324 630 308 622 308 614 C 308 606 324 598 350 598 Z', 0, 8, false, [[350, 614, 74, 40], [350, 614, 64, 32], [350, 614, 56, 24]]);

    // ---- traços do rosto por cima: sobrancelhas, olhos, nariz, boca.
    var feicoes = el('g', null, g);
    var corFeicao = P.tom(escuro ? 0.75 : 0.8);
    [null, ESPELHO].forEach(function (tr) {
      var f = el('g', tr ? { transform: tr } : null, feicoes);
      el('path', { d: 'M228 396 Q 268 374 322 388', fill: 'none', stroke: corFeicao, 'stroke-width': 7, 'stroke-linecap': 'round', opacity: 0.8 }, f);
      el('path', { d: 'M236 432 Q 275 404 314 432 Q 275 452 236 432 Z', fill: P.tom(escuro ? 0.9 : 0.0), stroke: corFeicao, 'stroke-width': 3 }, f);
      el('circle', { cx: 275, cy: 430, r: 13, fill: P.tom(escuro ? 0.45 : 0.6) }, f);
      el('circle', { cx: 275, cy: 430, r: 6, fill: corFeicao }, f);
    });
    el('path', { d: 'M340 452 Q 334 506 322 534 Q 350 552 378 534 Q 366 506 360 452', fill: 'none', stroke: corFeicao, 'stroke-width': 3.5, 'stroke-linecap': 'round', opacity: 0.8 }, feicoes);
    el('path', { d: 'M298 612 Q 324 600 350 607 Q 376 600 402 612 Q 350 624 298 612 Z', fill: B.mix(pele, P.alerta, 0.5), stroke: corFeicao, 'stroke-width': 2.5 }, feicoes);
    el('path', { d: 'M298 612 Q 350 646 402 612', fill: B.mix(pele, P.alerta, 0.35), stroke: corFeicao, 'stroke-width': 2.5 }, feicoes);

    // ---- linhas de expressão (se desenham na âncora).
    var gLinhas = el('g', null, g);
    function linhas(lista, largura) {
      var grupo = el('g', null, gLinhas);
      var tracos = [];
      lista.forEach(function (d) {
        var h = el('path', { d: d, fill: 'none', stroke: P.sup, 'stroke-width': largura + 6, 'stroke-linecap': 'round', opacity: 0.8 }, grupo);
        var l = el('path', { d: d, fill: 'none', stroke: P.acento, 'stroke-width': largura, 'stroke-linecap': 'round' }, grupo);
        tracos.push(h, l);
      });
      B.traco100(tracos);
      return { g: grupo, tracos: tracos };
    }
    var expressao = {
      testa: linhas(['M262 250 Q 306 238 350 246 Q 394 238 438 250', 'M248 288 Q 300 274 350 284 Q 400 274 452 288', 'M256 326 Q 304 314 350 322 Q 396 314 444 326'], 6),
      '11': linhas(['M338 368 Q 334 388 338 410', 'M362 368 Q 366 388 362 410'], 6),
      'pes-de-galinha': linhas(['M362 0', 'M196 418 L 168 408', 'M196 434 L 164 436', 'M198 450 L 170 464', 'M504 418 L 532 408', 'M504 434 L 536 436', 'M502 450 L 530 464'].slice(1), 5),
    };

    var pontos = {
      frontal: [438, 230, 'dir'], temporal: [190, 300, 'esq'], 'orbicular-olho': [470, 470, 'dir'], corrugador: [290, 386, 'esq'], procero: [350, 410, 'cima'],
      zigomatico: [250, 520, 'esq'], masseter: [474, 590, 'dir'], 'orbicular-boca': [350, 652, 'baixo'],
    };
    var pontosLinhas = { testa: [292, 288, 'esq'], '11': [364, 394, 'dir'], 'pes-de-galinha': [532, 436, 'dir'] };
    var pontosRegiao = { testa: [350, 250, 'dir'], olhos: [470, 432, 'dir'], boca: [350, 640, 'baixo'], mandibula: [470, 640, 'dir'] };
    function chave(id) { return String(id || '').replace(/í/g, 'i').replace(/ó/g, 'o').replace(/\s+/g, '-'); }

    // V19: com a parte "musculos" pedida, o rosto entra só em traço (contorno e feições) e os
    // músculos aparecem quando a parte acende ("o músculo que faz a ruga").
    var soTraco = (ctx.partes || []).some(function (n) { return B.nomeParte(n).tipo === 'musculos'; });
    function mostrarMusculos(tl, t, d) {
      var ids = Object.keys(musculos);
      ids.forEach(function (id, i) {
        tl.fromTo(musculos[id].g, { opacity: 0 }, { opacity: 1, duration: 0.25, immediateRender: false }, t + (i / ids.length) * d);
      });
    }

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        var id = chave(p.id);
        if (p.tipo === 'musculos') return { alvos: [gMusculos], ponto: [438, 230], lado: 'dir' };
        if (p.tipo === 'musculo' && musculos[id]) { var q = pontos[id]; return { alvos: musculos[id].formas, ponto: [q[0], q[1]], lado: q[2] }; }
        if (p.tipo === 'linhas' && expressao[id]) { var l = pontosLinhas[id]; return { alvos: expressao[id].tracos, ponto: [l[0], l[1]], lado: l[2] }; }
        if (p.tipo === 'regiao' && regioes[id]) { var r = pontosRegiao[id]; return { alvos: [regioes[id]], ponto: [r[0], r[1]], lado: r[2] }; }
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(contornoCabeca, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: d * 0.8, ease: 'power2.inOut', immediateRender: false }, t);
        tl.fromTo(corpo, { opacity: 0 }, { opacity: 1, duration: d * 0.5, immediateRender: false }, t + d * 0.25);
        tl.fromTo(feicoes, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t + d * 0.45);
        if (soTraco) {
          Object.keys(musculos).forEach(function (id) { tl.set(musculos[id].g, { opacity: 0 }, 0); });
          return;
        }
        mostrarMusculos(tl, t + d * 0.4, d * 0.5);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        var id = chave(p.id);
        if (p.tipo === 'musculos') {
          mostrarMusculos(tl, t, 0.6);
          return;
        }
        if (p.tipo === 'musculo' && musculos[id]) {
          var m = musculos[id];
          // Os outros músculos recuam; este acende (forma no acento, fibras na cor sobre o acento).
          Object.keys(musculos).forEach(function (k) {
            if (k !== id) tl.to(musculos[k].formas, { fill: musculoBase, opacity: 0.45, duration: 0.2 }, t);
          });
          tl.to(m.formas, { fill: P.acento, opacity: 1, duration: 0.18, ease: 'power2.out' }, t);
          tl.to(m.fibras, { opacity: 0.55, duration: 0.18 }, t);
          tl.to(m.fibras.map(function (f) { return f.querySelectorAll('line, ellipse'); }).reduce(function (a, b) { return a.concat(Array.prototype.slice.call(b)); }, []), { stroke: P.sobreAcento, duration: 0.18 }, t);
          // Um pulso curto (contração) no quadro da âncora.
          var c = pontos[id];
          B.escalar(tl, m.g, 350, c ? c[1] : 400, [1.03, 1.03], [1, 1], t, 0.35, 'power2.out');
          return;
        }
        if (p.tipo === 'linhas' && expressao[id]) {
          tl.fromTo(expressao[id].tracos, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 0.35, ease: 'power2.out', stagger: 0.05, immediateRender: false }, t);
          return;
        }
        if (p.tipo === 'regiao' && regioes[id]) tl.fromTo(regioes[id], { opacity: 0 }, { opacity: escuro ? 0.55 : 0.4, duration: 0.25, immediateRender: false }, t);
      },
      fundo: function (svg, cor) {
        // Prancha clínica: grade de pontos discreta e um foco de luz atrás da cabeça.
        var d2 = B.el('defs', { 'data-id': 'fundo-rosto' }, svg);
        for (var y = 260; y < 1500; y += 48) for (var x = 24; x < 1080; x += 48) B.el('circle', { cx: x, cy: y, r: 2, fill: cor.tinta, opacity: 0.07 }, svg);
        B.halo(d2, svg, 540, 760, 560, cor.acento, cor.escuro ? 0.12 : 0.08);
      },
    };
  },
});
