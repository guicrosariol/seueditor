/* Ilustração `balanca` (V24, estilo Autos): a balança da justiça em traço de gravura, num
 * pedestal, com os dois pratos pendurados por correntes. Partes que acendem: prato[esquerdo],
 * prato[direito], fiel (o ponteiro do meio), haste (o travessão), base, peso (um peso que cai no
 * prato que pesa mais). Quando a cena acende um prato, a balança pende para ele (seco, 0,2 s).
 * Opções: pende (nenhum, esquerdo, direito), o lado que pesa logo na entrada; padrão nenhum.
 */
B.registrar('balanca', {
  vb: [20, 40, 560, 900],
  partes: ['prato[esquerdo]', 'prato[direito]', 'fiel', 'haste', 'base', 'peso'],
  ilustrativo: false,
  contador: false,
  opcoes: { pende: 'nenhum' },
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g, op = ctx.op;
    var escuro = P.escuro;
    var tinta = P.tom(escuro ? 0.85 : 0.9);
    var sombra = P.tom(escuro ? 0.18 : 0.12);
    var metal = P.tom(escuro ? 0.3 : 0.16);
    var CX = 300, CY = 260, BRACO = 210, GIRO = 8;

    // Base e coluna.
    var base = el('g', null, g);
    var baseForma = el('path', { d: 'M170 880 L430 880 L404 836 L196 836 Z', fill: metal, stroke: tinta, 'stroke-width': 4, 'stroke-linejoin': 'round' }, base);
    el('rect', { x: 228, y: 806, width: 144, height: 32, rx: 4, fill: metal, stroke: tinta, 'stroke-width': 4 }, base);
    el('path', { d: 'M288 806 L292 290 L308 290 L312 806 Z', fill: metal, stroke: tinta, 'stroke-width': 4, 'stroke-linejoin': 'round' }, base);
    // Hachura de gravura na coluna.
    for (var y = 320; y < 800; y += 22) el('path', { d: 'M294 ' + y + ' L306 ' + (y + 10), stroke: tinta, 'stroke-width': 1.5, opacity: 0.5 }, base);
    el('circle', { cx: CX, cy: CY + 8, r: 22, fill: metal, stroke: tinta, 'stroke-width': 4 }, base);

    // Fiel (ponteiro): gira com a haste.
    var conjunto = el('g', null, g);
    var fiel = el('path', { d: 'M300 248 L292 176 L300 150 L308 176 Z', fill: metal, stroke: tinta, 'stroke-width': 3.5, 'stroke-linejoin': 'round' }, conjunto);
    var haste = el('path', { d: 'M' + (CX - BRACO - 14) + ' ' + (CY - 6) + ' L' + (CX + BRACO + 14) + ' ' + (CY - 6) + ' L' + (CX + BRACO + 14) + ' ' + (CY + 6) + ' L' + (CX - BRACO - 14) + ' ' + (CY + 6) + ' Z', fill: metal, stroke: tinta, 'stroke-width': 4, 'stroke-linejoin': 'round' }, conjunto);
    [-1, 1].forEach(function (s) { el('circle', { cx: CX + s * BRACO, cy: CY, r: 10, fill: tinta }, conjunto); });

    // Pratos (fora do conjunto: ficam na vertical; descem/sobem com o giro).
    function prato(s) {
      var gp = el('g', null, g);
      var x = CX + s * BRACO;
      var correntes = el('path', { d: 'M' + x + ' ' + CY + ' L' + (x - 86) + ' ' + (CY + 250) + ' M' + x + ' ' + CY + ' L' + (x + 86) + ' ' + (CY + 250) + ' M' + x + ' ' + CY + ' L' + x + ' ' + (CY + 250), stroke: tinta, 'stroke-width': 2.5, 'stroke-dasharray': '6 5', fill: 'none' }, gp);
      var cuba = el('path', { d: 'M' + (x - 100) + ' ' + (CY + 250) + ' Q ' + x + ' ' + (CY + 330) + ' ' + (x + 100) + ' ' + (CY + 250) + ' Z', fill: sombra, stroke: tinta, 'stroke-width': 4, 'stroke-linejoin': 'round' }, gp);
      void correntes;
      return { g: gp, cuba: cuba, x: x };
    }
    var pratos = { esquerdo: prato(-1), direito: prato(1) };
    var peso = el('g', { opacity: 0 }, g);
    var pesoForma = el('path', { d: 'M-26 0 L26 0 L20 -44 L-20 -44 Z', fill: tinta }, peso);
    el('rect', { x: -9, y: -58, width: 18, height: 16, rx: 5, fill: 'none', stroke: tinta, 'stroke-width': 4 }, peso);
    void pesoForma;

    var estado = 0; // −1: pende para a esquerda; 1: para a direita.
    function pender(tl, lado, t, d) {
      var ang = lado * GIRO;
      var dy = Math.sin((ang * Math.PI) / 180) * BRACO;
      tl.to(conjunto, { rotation: ang, svgOrigin: CX + ' ' + CY, duration: d, ease: 'power2.out' }, t);
      tl.to(pratos.direito.g, { y: dy, duration: d, ease: 'power2.out' }, t);
      tl.to(pratos.esquerdo.g, { y: -dy, duration: d, ease: 'power2.out' }, t);
      estado = lado;
    }
    var inicial = String(op.pende || 'nenhum').toLowerCase();
    var ladoInicial = inicial === 'esquerdo' ? -1 : inicial === 'direito' ? 1 : 0;

    var api = {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'prato') {
          var lado = p.id === 'esquerdo' || p.id === 'esquerda' ? 'esquerdo' : p.id === 'direito' || p.id === 'direita' ? 'direito' : '';
          if (!lado) return null;
          return { alvos: [pratos[lado].cuba], ponto: [pratos[lado].x, CY + 290], lado: lado === 'esquerdo' ? 'esq' : 'dir' };
        }
        if (p.tipo === 'fiel') return { alvos: [fiel], ponto: [300, 160], lado: 'dir' };
        if (p.tipo === 'haste') return { alvos: [haste], ponto: [CX + BRACO, CY], lado: 'dir' };
        if (p.tipo === 'base') return { alvos: [baseForma], ponto: [400, 860], lado: 'dir' };
        if (p.tipo === 'peso') return { alvos: [peso], ponto: [pratos.direito.x, CY + 200], lado: 'dir' };
        return null;
      },
      entrar: function (tl, t, d) {
        tl.fromTo(base, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: d * 0.5, ease: 'power2.out', immediateRender: false }, t);
        tl.fromTo(conjunto, { opacity: 0 }, { opacity: 1, duration: d * 0.3, immediateRender: false }, t + d * 0.3);
        tl.fromTo([pratos.esquerdo.g, pratos.direito.g], { opacity: 0 }, { opacity: 1, duration: d * 0.3, immediateRender: false }, t + d * 0.45);
        if (ladoInicial) pender(tl, ladoInicial, t + d * 0.7, 0.2);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'prato') {
          var lado = p.id === 'esquerdo' || p.id === 'esquerda' ? 'esquerdo' : 'direito';
          B.acender(tl, [pratos[lado].cuba], t, P.acento, {});
          pender(tl, lado === 'esquerdo' ? -1 : 1, t, 0.2);
          return;
        }
        if (p.tipo === 'peso') {
          var lado2 = estado < 0 ? 'esquerdo' : 'direito';
          var x = pratos[lado2].x;
          tl.set(peso, { attr: { transform: 'translate(' + x + ' ' + (CY + 150) + ')' }, opacity: 1 }, t);
          tl.to(peso, { attr: { transform: 'translate(' + x + ' ' + (CY + 272) + ')' }, duration: 0.16, ease: 'power2.in' }, t);
          tl.to(peso.firstChild, { fill: P.acento, duration: 0.2 }, t);
          if (!estado) pender(tl, 1, t + 0.16, 0.2);
          return;
        }
        var info = api.parte(nome);
        if (info) B.acender(tl, info.alvos, t, P.acento, {});
      },
      fundo: function (svg, cor) {
        for (var y = 280; y < 1600; y += 56) B.el('path', { d: 'M60 ' + y + ' L1020 ' + y, stroke: cor.tinta, 'stroke-width': 1, opacity: 0.05 }, svg);
      },
    };
    return api;
  },
});
