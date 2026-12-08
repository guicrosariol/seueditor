/* Ilustração `eixo-grafico` (V29): plano cartesiano de aula (eixos com setas, marcas numeradas e
 * quadriculado) e a função que se desenha nele, com os pontos notáveis que acendem.
 * Partes: eixo-x, eixo-y, origem, curva, raiz (os zeros da função), vertice (da parábola), corte-y.
 * Opções: tipo (quadratica | linear | seno | exponencial, padrão quadratica), a, b, c (coeficientes:
 * y = a·x² + b·x + c na quadrática, y = a·x + b na linear, y = a·sen(b·x) + c no seno,
 * y = a·bˣ + c na exponencial), xmin, xmax (padrão −5 e 5).
 */
B.registrar('eixo-grafico', {
  vb: [0, 0, 900, 760],
  partes: ['eixo-x', 'eixo-y', 'origem', 'curva', 'raiz', 'vertice', 'corte-y'],
  ilustrativo: false,
  contador: false,
  opcoes: { tipo: 'quadratica', a: 1, b: 0, c: -4, xmin: -5, xmax: 5 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, op = ctx.op;
    var escuro = P.escuro;
    var tipo = String(op.tipo || 'quadratica').toLowerCase();
    var a = isFinite(op.a) ? op.a : 1, b = isFinite(op.b) ? op.b : 0, c = isFinite(op.c) ? op.c : -4;
    var x0 = isFinite(op.xmin) ? op.xmin : -5, x1 = isFinite(op.xmax) ? op.xmax : 5;
    if (!(x1 > x0)) { x0 = -5; x1 = 5; }
    function f(x) {
      if (tipo === 'linear') return a * x + b;
      if (tipo === 'seno') return a * Math.sin(b ? b * x : x) + c;
      if (tipo === 'exponencial') return a * Math.pow(b > 0 ? b : 2, x) + c;
      return a * x * x + b * x + c;
    }
    // Faixa do y: a da função no intervalo (com folga), sempre com o zero dentro.
    var amostras = [];
    for (var i = 0; i <= 200; i++) { var xx = x0 + ((x1 - x0) * i) / 200; amostras.push([xx, f(xx)]); }
    var ys = amostras.map(function (p) { return p[1]; }).filter(isFinite);
    var y0 = Math.min(0, Math.min.apply(null, ys)), y1 = Math.max(0, Math.max.apply(null, ys));
    y0 = Math.max(y0, -12);
    y1 = Math.min(y1, 12);
    var folga = Math.max(1, (y1 - y0) * 0.12);
    y0 -= folga;
    y1 += folga;
    var L = 60, T = 40, W = 780, H = 680;
    var sx = function (x) { return L + ((x - x0) / (x1 - x0)) * W; };
    var sy = function (y) { return T + ((y1 - y) / (y1 - y0)) * H; };
    var ox = Math.max(L, Math.min(L + W, sx(0))), oy = Math.max(T, Math.min(T + H, sy(0)));
    var borda = P.tom(escuro ? 0.62 : 0.6);
    var grade = P.tom(escuro ? 0.16 : 0.13);

    var gGrade = el('g', null, g);
    var passoY = Math.max(1, Math.round((y1 - y0) / 8));
    var linhasGrade = [];
    for (var gx = Math.ceil(x0); gx <= Math.floor(x1); gx++) linhasGrade.push(el('path', { d: 'M' + sx(gx).toFixed(1) + ' ' + T + ' V' + (T + H), stroke: grade, 'stroke-width': 1.5, fill: 'none' }, gGrade));
    for (var gy = Math.ceil(y0 / passoY) * passoY; gy <= y1; gy += passoY) linhasGrade.push(el('path', { d: 'M' + L + ' ' + sy(gy).toFixed(1) + ' H' + (L + W), stroke: grade, 'stroke-width': 1.5, fill: 'none' }, gGrade));

    // Eixos com setas e marcas.
    var eixoX = el('path', { d: 'M' + L + ' ' + oy.toFixed(1) + ' H' + (L + W + 20) + ' M' + (L + W + 4) + ' ' + (oy - 12).toFixed(1) + ' L' + (L + W + 20) + ' ' + oy.toFixed(1) + ' L' + (L + W + 4) + ' ' + (oy + 12).toFixed(1), fill: 'none', stroke: borda, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    var eixoY = el('path', { d: 'M' + ox.toFixed(1) + ' ' + (T + H) + ' V' + (T - 20) + ' M' + (ox - 12).toFixed(1) + ' ' + (T - 4) + ' L' + ox.toFixed(1) + ' ' + (T - 20) + ' L' + (ox + 12).toFixed(1) + ' ' + (T - 4), fill: 'none', stroke: borda, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    var marcas = el('g', null, g);
    var numeros = [];
    var escrever = function (p, t) { return ctx.texto ? ctx.texto(p, t) : null; };
    for (var mx = Math.ceil(x0); mx <= Math.floor(x1); mx++) {
      if (!mx) continue;
      el('path', { d: 'M' + sx(mx).toFixed(1) + ' ' + (oy - 8).toFixed(1) + ' V' + (oy + 8).toFixed(1), stroke: borda, 'stroke-width': 3 }, marcas);
      if (mx % (x1 - x0 > 12 ? 2 : 1) === 0) numeros.push(escrever([sx(mx), oy + 30], String(mx).replace('-', '−')));
    }
    for (var my = Math.ceil(y0 / passoY) * passoY; my <= y1; my += passoY) {
      if (!my) continue;
      el('path', { d: 'M' + (ox - 8).toFixed(1) + ' ' + sy(my).toFixed(1) + ' H' + (ox + 8).toFixed(1), stroke: borda, 'stroke-width': 3 }, marcas);
      numeros.push(escrever([ox - 30, sy(my)], String(my).replace('-', '−')));
    }
    numeros.push(escrever([L + W + 16, oy - 30], 'x'));
    numeros.push(escrever([ox + 26, T - 14], 'y'));
    numeros = numeros.filter(Boolean);

    // A curva (cortada na área do gráfico).
    var d = '', dentro = false;
    amostras.forEach(function (p) {
      var ok = isFinite(p[1]) && p[1] >= y0 && p[1] <= y1;
      if (ok) {
        d += (dentro ? ' L' : ' M') + sx(p[0]).toFixed(1) + ' ' + sy(p[1]).toFixed(1);
        dentro = true;
      } else dentro = false;
    });
    var curva = el('path', { d: d.trim(), fill: 'none', stroke: P.acento2, 'stroke-width': 7, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
    B.traco100([curva]);

    // Pontos notáveis.
    var raizes = [];
    for (var k = 1; k < amostras.length; k++) {
      var p0 = amostras[k - 1], p1 = amostras[k];
      if (!isFinite(p0[1]) || !isFinite(p1[1])) continue;
      if (p0[1] === 0) raizes.push(p0[0]);
      else if (p0[1] * p1[1] < 0) raizes.push(p0[0] - (p0[1] * (p1[0] - p0[0])) / (p1[1] - p0[1]));
    }
    var vx = tipo === 'quadratica' && a ? -b / (2 * a) : null;
    var gPontos = el('g', null, g);
    function ponto(x, y) {
      return el('circle', { cx: sx(x).toFixed(1), cy: sy(y).toFixed(1), r: 11, fill: P.acento, stroke: P.sup, 'stroke-width': 4, opacity: 0 }, gPontos);
    }
    var pRaizes = raizes.slice(0, 3).map(function (x) { return ponto(x, 0); });
    var pVertice = vx !== null && vx >= x0 && vx <= x1 ? ponto(vx, f(vx)) : null;
    var pCorte = 0 >= x0 && 0 <= x1 && isFinite(f(0)) ? ponto(0, f(0)) : null;
    var pOrigem = ponto(Math.max(x0, Math.min(x1, 0)), 0);
    var eixosAcesos = [el('path', { d: eixoX.getAttribute('d'), fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0, 'stroke-linecap': 'round' }, g), el('path', { d: eixoY.getAttribute('d'), fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0, 'stroke-linecap': 'round' }, g)];

    function pos(e) { return [Number(e.getAttribute('cx')), Number(e.getAttribute('cy'))]; }
    var desenhada = false;
    // Sem a parte "curva" na cena, a função se desenha logo depois dos eixos.
    var pedeCurva = (ctx.partes || []).some(function (n) { return B.nomeParte(n).tipo === 'curva'; });
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        switch (p.tipo) {
          case 'eixo-x': return { alvos: [eixosAcesos[0]], ponto: [L + W - 40, oy], lado: 'dir' };
          case 'eixo-y': return { alvos: [eixosAcesos[1]], ponto: [ox, T + 40], lado: 'esq' };
          case 'origem': return { alvos: [pOrigem], ponto: pos(pOrigem), lado: 'esq' };
          case 'curva': {
            var m = amostras[Math.round(amostras.length * 0.8)];
            return { alvos: [curva], ponto: [sx(m[0]), sy(Math.max(y0, Math.min(y1, m[1])))], lado: 'dir' };
          }
          case 'raiz': return pRaizes.length ? { alvos: pRaizes, ponto: pos(pRaizes[pRaizes.length - 1]), lado: 'dir' } : null;
          case 'vertice': return pVertice ? { alvos: [pVertice], ponto: pos(pVertice), lado: 'dir' } : null;
          case 'corte-y': return pCorte ? { alvos: [pCorte], ponto: pos(pCorte), lado: 'esq' } : null;
        }
        return null;
      },
      entrar: function (tl, t, dd) {
        tl.fromTo(gGrade, { opacity: 0 }, { opacity: 1, duration: dd * 0.5, immediateRender: false }, t);
        B.traco100([eixoX, eixoY]);
        tl.fromTo([eixoX, eixoY], { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: dd * 0.6, ease: 'power2.out', immediateRender: false }, t);
        tl.fromTo(marcas, { opacity: 0 }, { opacity: 1, duration: dd * 0.4, immediateRender: false }, t + dd * 0.5);
        if (numeros.length) tl.fromTo(numeros, { opacity: 0 }, { opacity: 0.85, duration: dd * 0.4, immediateRender: false }, t + dd * 0.5);
        if (!pedeCurva) {
          tl.fromTo(curva, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power1.inOut', immediateRender: false }, t + dd * 0.6);
          desenhada = true;
        }
        void linhasGrade;
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'curva') {
          // A função se desenha da esquerda para a direita (~0,9 s).
          tl.fromTo(curva, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 0.9, ease: 'power1.inOut', immediateRender: false }, t);
          desenhada = true;
          return;
        }
        if (p.tipo === 'eixo-x' || p.tipo === 'eixo-y') {
          tl.fromTo(eixosAcesos[p.tipo === 'eixo-x' ? 0 : 1], { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t);
          return;
        }
        var alvo = p.tipo === 'raiz' ? pRaizes : p.tipo === 'vertice' ? [pVertice] : p.tipo === 'corte-y' ? [pCorte] : p.tipo === 'origem' ? [pOrigem] : [];
        alvo = alvo.filter(Boolean);
        if (!alvo.length) return;
        // Ponto notável: a curva aparece junto, se ainda não apareceu.
        if (!desenhada && p.tipo !== 'origem') {
          tl.set(curva, { strokeDashoffset: 0 }, t);
          desenhada = true;
        }
        tl.set(alvo, { opacity: 1 }, t);
        alvo.forEach(function (e) { tl.fromTo(e, { attr: { r: 3 } }, { attr: { r: 11 }, duration: 0.25, ease: 'back.out(2.5)', immediateRender: false }, t); });
      },
    };
  },
});
