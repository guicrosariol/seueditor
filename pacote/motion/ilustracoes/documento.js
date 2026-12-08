/* Ilustração `documento` (V24, estilo Autos): uma folha de petição/contrato em papel, com o
 * cabeçalho, as cláusulas numeradas em linhas datilografadas, o campo de assinatura e um carimbo.
 * Partes: documento (a folha toda), clausula[n] (a n-ésima cláusula, 1 a 5: o marca-texto passa
 * sobre as linhas), assinatura (a rubrica se desenha na linha), carimbo (o carimbo bate, seco).
 * Opções: clausulas (2 a 5, padrão 4), carimbo (texto do carimbo, até 12 letras; tem de estar
 * na fala, padrão vazio = só o aro).
 */
B.registrar('documento', {
  vb: [40, 20, 520, 920],
  partes: ['documento', 'clausula[n]', 'assinatura', 'carimbo'],
  ilustrativo: false,
  contador: false,
  opcoes: { clausulas: 4, carimbo: '' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, op = ctx.op;
    var escuro = P.escuro;
    // A folha é papel claro mesmo nos estilos escuros (é um documento).
    var papel = escuro ? B.mix(P.tinta, P.sup, 0.06) : P.tom(0.02);
    var tinta = escuro ? P.sup : P.tom(0.88);
    var linhaCor = escuro ? B.mix(P.sup, papel, 0.55) : P.tom(0.35);
    var n = Math.max(2, Math.min(5, Math.round(Number(op.clausulas) || 4)));

    var folha = el('g', null, g);
    el('rect', { x: 92, y: 52, width: 432, height: 860, rx: 4, fill: '#000', opacity: 0.18 }, folha);
    var corpoFolha = el('rect', { x: 80, y: 40, width: 432, height: 860, rx: 4, fill: papel, stroke: linhaCor, 'stroke-width': 2 }, folha);
    // Cabeçalho.
    el('rect', { x: 200, y: 84, width: 192, height: 14, rx: 3, fill: tinta }, folha);
    el('rect', { x: 160, y: 112, width: 272, height: 8, rx: 3, fill: linhaCor }, folha);
    el('path', { d: 'M120 146 L472 146', stroke: tinta, 'stroke-width': 2 }, folha);

    var marcas = [];
    var clausulas = [];
    var y0 = 180;
    var altura = Math.floor(470 / n);
    for (var i = 0; i < n; i++) {
      var gc = el('g', null, folha);
      var yc = y0 + i * altura;
      var marca = el('rect', { x: 116, y: yc - 6, width: 360, height: Math.min(altura - 14, 3 * 24 + 4), fill: P.acento, opacity: 0, transform: 'rotate(-0.6 300 ' + yc + ')' }, gc);
      marcas.push(marca);
      el('text', { x: 120, y: yc + 14, fill: tinta, style: 'font-family: var(--fonte-corpo, monospace)', 'font-weight': 700, 'font-size': 18 }, gc).textContent = 'Art. ' + (i + 1) + 'º';
      var linhas = [];
      for (var k = 0; k < 3; k++) {
        var w = k === 2 ? 180 + ((i * 53) % 120) : 270 + ((i * 37 + k * 19) % 60);
        linhas.push(el('rect', { x: k ? 120 : 196, y: yc + 6 + k * 24, width: k ? w + 70 : w, height: 7, rx: 2, fill: linhaCor }, gc));
      }
      clausulas.push({ g: gc, linhas: linhas, y: yc });
    }
    // Assinatura.
    var yA = 760;
    el('path', { d: 'M150 ' + yA + ' L370 ' + yA, stroke: tinta, 'stroke-width': 2 }, folha);
    el('rect', { x: 200, y: yA + 16, width: 120, height: 7, rx: 2, fill: linhaCor }, folha);
    var rubrica = el('path', { d: 'M160 ' + (yA - 8) + ' C 190 ' + (yA - 70) + ', 210 ' + (yA + 10) + ', 230 ' + (yA - 30) + ' S 270 ' + (yA - 60) + ', 280 ' + (yA - 14) + ' S 320 ' + (yA - 40) + ', 360 ' + (yA - 26), fill: 'none', stroke: P.acento2, 'stroke-width': 4, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, folha);
    B.traco100([rubrica]);
    // Carimbo.
    var XC = 420, YC = 700;
    var posCarimbo = el('g', { transform: 'translate(' + XC + ' ' + YC + ') rotate(-12)' }, g);
    var carimbo = el('g', { opacity: 0 }, posCarimbo);
    var cor = P.alerta;
    el('circle', { cx: 0, cy: 0, r: 76, fill: 'none', stroke: cor, 'stroke-width': 6 }, carimbo);
    el('circle', { cx: 0, cy: 0, r: 62, fill: 'none', stroke: cor, 'stroke-width': 2.5 }, carimbo);
    var tCarimbo = String(op.carimbo || '').trim().slice(0, 12).toUpperCase();
    if (tCarimbo) {
      var tx = el('text', { x: 0, y: 9, 'text-anchor': 'middle', fill: cor, style: 'font-family: var(--fonte-corpo, monospace)', 'font-weight': 700, 'font-size': Math.max(16, Math.min(28, 200 / tCarimbo.length)), 'letter-spacing': 2 }, carimbo);
      tx.textContent = tCarimbo;
    }
    var contorno = el('rect', { x: 80, y: 40, width: 432, height: 860, rx: 4, fill: 'none', stroke: P.acento, 'stroke-width': 6, opacity: 0 }, g);
    void corpoFolha;

    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'documento') return { alvos: [contorno], ponto: [512, 120], lado: 'dir' };
        if (p.tipo === 'clausula') {
          var c = clausulas[(parseInt(p.id, 10) || 1) - 1];
          return c ? { alvos: c.linhas, ponto: [500, c.y + 30], lado: 'dir' } : null;
        }
        if (p.tipo === 'assinatura') return { alvos: [rubrica], ponto: [150, yA - 20], lado: 'esq' };
        if (p.tipo === 'carimbo') return { alvos: [carimbo], ponto: [XC + 60, YC - 60], lado: 'dir' };
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(folha, { opacity: 0, y: 40 }, { opacity: 1, y: 0, duration: d * 0.5, ease: 'power2.out', immediateRender: false }, t);
        clausulas.forEach(function (c, i) {
          tl.fromTo(c.g, { opacity: 0 }, { opacity: 1, duration: 0.08, immediateRender: false }, t + d * 0.35 + i * (d * 0.4) / clausulas.length);
        });
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'documento') { tl.fromTo(contorno, { opacity: 0 }, { opacity: 1, duration: 0.2, immediateRender: false }, t); return; }
        if (p.tipo === 'clausula') {
          var idx = (parseInt(p.id, 10) || 1) - 1;
          var m = marcas[idx];
          if (!m) return;
          // O marca-texto passa da esquerda para a direita (0,24 s).
          tl.fromTo(m, { opacity: 0.85, attr: { width: 0 } }, { opacity: 0.85, attr: { width: 360 }, duration: 0.24, ease: 'none', immediateRender: false }, t);
          return;
        }
        if (p.tipo === 'assinatura') { tl.to(rubrica, { strokeDashoffset: 0, duration: 0.8, ease: 'power1.inOut' }, t); return; }
        if (p.tipo === 'carimbo') {
          tl.set(carimbo, { opacity: 0.92 }, t);
          B.escalar(tl, carimbo, 0, 0, [1.3, 1.3], [1, 1], t, 0.09, 'power3.in');
        }
      },
      fundo: function (svg, cor) {
        for (var y = 280; y < 1600; y += 40) B.el('path', { d: 'M40 ' + y + ' L1040 ' + y, stroke: cor.tinta, 'stroke-width': 1, opacity: 0.04 }, svg);
      },
    };
  },
});
