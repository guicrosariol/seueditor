/* Ilustração `termometro-mercado` (V25, Pregão): o termômetro do mercado, de medo a ganância.
 * Um mostrador em meia-lua com 5 faixas (da cor de alerta, à esquerda, à de sucesso, à direita,
 * passando pelo acento no meio), marcas de escala e um ponteiro que gira em torno do eixo até o
 * `valor` (0 = medo extremo, 100 = ganância extrema). Sem texto no desenho: os nomes (medo,
 * ganância) vêm dos rótulos da cena, que saem da fala. No contador, o ponteiro anda com o número.
 * Partes: ponteiro, medo, ganancia, neutro, mostrador.
 * Opções: valor (0 a 100, padrão 72).
 */
B.registrar('termometro-mercado', {
  vb: [0, 0, 700, 470],
  partes: ['ponteiro', 'medo', 'ganancia', 'neutro', 'mostrador'],
  ilustrativo: false,
  contador: true,
  opcoes: { valor: 72 },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, defs = ctx.defs, op = ctx.op;
    var CX = 350, CY = 410, R = 300, RI = 205;
    var grau = function (v) { return -180 + (Math.max(0, Math.min(100, v)) / 100) * 180; };
    var polar = function (ang, r) { var a = (ang * Math.PI) / 180; return [CX + Math.cos(a) * r, CY + Math.sin(a) * r]; };
    function fatia(a0, a1, r0, r1) {
      var p0 = polar(a0, r1), p1 = polar(a1, r1), p2 = polar(a1, r0), p3 = polar(a0, r0);
      return 'M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) + ' A' + r1 + ' ' + r1 + ' 0 0 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) +
        ' L' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1) + ' A' + r0 + ' ' + r0 + ' 0 0 0 ' + p3[0].toFixed(1) + ' ' + p3[1].toFixed(1) + ' Z';
    }
    var base = el('g', null, g);
    B.halo(defs, base, CX, CY - 80, 330, P.acento, P.escuro ? 0.16 : 0.08);
    // Caixa do mostrador (arco de fundo).
    el('path', { d: fatia(-180, 0, RI - 22, R + 22), fill: P.tom(P.escuro ? 0.12 : 0.06), stroke: P.tom(0.35), 'stroke-width': 3 }, base);
    // 5 faixas: alerta → acento → sucesso.
    var cores = [P.alerta, B.mix(P.alerta, P.acento, 0.5), P.acento, B.mix(P.acento, P.sucesso, 0.5), P.sucesso];
    var faixas = [];
    for (var k = 0; k < 5; k++) {
      var a0 = -180 + k * 36 + 1.2, a1 = -180 + (k + 1) * 36 - 1.2;
      faixas.push(el('path', { d: fatia(a0, a1, RI, R), fill: cores[k], opacity: 0.9 }, base));
    }
    // Marcas da escala (a cada 10).
    var marcas = el('g', null, base);
    for (var m = 0; m <= 10; m++) {
      var a = -180 + m * 18;
      var pA = polar(a, RI - 14), pB = polar(a, RI - (m % 5 === 0 ? 46 : 30));
      el('line', { x1: pA[0], y1: pA[1], x2: pB[0], y2: pB[1], stroke: P.tom(0.6), 'stroke-width': m % 5 === 0 ? 6 : 3, 'stroke-linecap': 'round' }, marcas);
    }
    // Ponteiro (desenhado na vertical, apontando para cima; gira pelo atributo transform).
    var gPonteiro = el('g', null, g);
    el('polygon', { points: B.pts([[CX - 16, CY], [CX, CY - R + 18], [CX + 16, CY]]), fill: P.tinta, stroke: P.tom(0.2), 'stroke-width': 2, 'stroke-linejoin': 'round' }, gPonteiro);
    var eixo = el('circle', { cx: CX, cy: CY, r: 30, fill: P.tom(0.75), stroke: P.tom(0.3), 'stroke-width': 4 }, g);
    el('circle', { cx: CX, cy: CY, r: 10, fill: P.acento }, g);
    var giro = function (v) { return 'rotate(' + (grau(v) + 90).toFixed(2) + ' ' + CX + ' ' + CY + ')'; };
    var alvo = Number(op.valor);
    if (!isFinite(alvo)) alvo = 72;
    gPonteiro.setAttribute('transform', giro(0));

    function girar(tl, de, ate, t, d, ease) {
      tl.fromTo(gPonteiro, { attr: { transform: giro(de) } }, { attr: { transform: giro(ate) }, duration: d, ease: ease || 'power2.out', immediateRender: false }, t);
    }
    var atual = 0;
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'ponteiro') return { alvos: [eixo], ponto: polar(grau(alvo), R - 30), lado: alvo < 50 ? 'esq' : 'dir' };
        if (p.tipo === 'medo') return { alvos: [faixas[0]], ponto: polar(-162, R), lado: 'esq' };
        if (p.tipo === 'neutro') return { alvos: [faixas[2]], ponto: polar(-90, R), lado: 'dir' };
        if (p.tipo === 'ganancia') return { alvos: [faixas[4]], ponto: polar(-18, R), lado: 'dir' };
        if (p.tipo === 'mostrador') return { alvos: [base], ponto: [CX, CY - R], lado: 'dir', tipo: 'grupo' };
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(base, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t);
        faixas.forEach(function (f, i) { tl.fromTo(f, { opacity: 0 }, { opacity: 0.9, duration: d * 0.25, immediateRender: false }, t + (i * d * 0.5) / 5); });
        if (ctx.contador) {
          // O ponteiro parte do valor inicial do contador (nunca do zero absoluto).
          atual = Math.max(0, Math.min(100, Number(ctx.de) || 0));
          girar(tl, 0, atual, t + d * 0.3, d * 0.5);
          return;
        }
        girar(tl, 0, alvo, t + d * 0.4, d * 0.9, 'back.out(1.4)');
      },
      contar: function (tl, passos) {
        passos.forEach(function (p) {
          var v = Math.max(0, Math.min(100, p.v));
          if (v === atual) return;
          tl.set(gPonteiro, { attr: { transform: giro(v) } }, p.t);
          atual = v;
        });
      },
      destacar: function (tl, nome, t) {
        var pt = this.parte(nome);
        if (!pt) return;
        if (pt.tipo === 'grupo') {
          B.escalar(tl, pt.alvos[0], CX, CY, [1.04, 1.04], [1, 1], t, 0.35, 'back.out(2)');
          return;
        }
        B.escalar(tl, pt.alvos[0], CX, CY, [1.06, 1.06], [1, 1], t, 0.3, 'back.out(2)');
        if (pt.alvos[0] === eixo) B.acender(tl, [eixo], t, P.acento);
      },
    };
  },
});
