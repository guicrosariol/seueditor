/* Render `aquarela` das ilustrações (V26, Caderno de Receita; também o do V30, Sessão): traço de caneta
 * com aquarela chapada, como o desenho de um caderno. Integração: o V30 trouxe uma versão própria do
 * mesmo modo; ficou esta (os testes dos dois estilos aceitam as duas, e esta já tinha a prova do V26).
 *
 * Colado pelo `seueditor cena criar` depois de base.js e cena.js quando o estilo tem
 * `tokens.ilustracoes.render: "aquarela"` (ponto de extensão do V21: B.registrarRender). As cores
 * continuam as do estilo (tomate, manjericão), mas as áreas viram aguadas um pouco mais claras que o
 * traço, com a borda irregular e o grão do papel (um filtro SVG com semente fixa), e o contorno vira a
 * tinta da caneta (a cor de texto do estilo). Determinístico, sem rede.
 */
B.registrarRender('aquarela', {
  /** Aguadas: o acento e o segundo acento um pouco diluídos no papel; a tinta da caneta é o texto do estilo. */
  paleta: function (P, SE) {
    var papel = SE.token('--cor-superficie', '#FFFDF7');
    P.acento = B.mix(P.acento, papel, 0.08);
    P.acento2 = B.mix(P.acento2, papel, 0.12);
    P.suave = SE.token('--cor-texto-suave', P.suave);
  },
  /** O traço é a caneta (a cor de texto), não a mistura superfície → tinta. */
  traco: function (P) {
    return P.tinta;
  },
  /**
   * Acabamento: a aguada com a borda que "escorre" (deslocamento suave por ruído) e o grão do papel
   * (falhas claras na tinta), num filtro só, aplicado ao desenho inteiro. O traço fica um pouco mais
   * grosso e com as pontas redondas, como caneta.
   */
  desenho: function (ctx) {
    var id = (ctx.idDesenho || ctx.ID) + '-aquarela';
    if (!document.getElementById(id)) {
      var f = B.el('filter', { id: id, x: '-4%', y: '-4%', width: '108%', height: '108%', 'color-interpolation-filters': 'sRGB' }, ctx.defs);
      B.el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.022', numOctaves: 2, seed: 5, result: 'onda' }, f);
      B.el('feDisplacementMap', { in: 'SourceGraphic', in2: 'onda', scale: 6, xChannelSelector: 'R', yChannelSelector: 'G', result: 'borda' }, f);
      B.el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.75', numOctaves: 1, seed: 13, result: 'grao' }, f);
      // Alfa do grão: quase tudo opaco, com falhas finas (o papel aparecendo na aguada).
      B.el('feColorMatrix', { in: 'grao', type: 'matrix', values: '0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -1.4 1.55', result: 'falhas' }, f);
      B.el('feComposite', { in: 'borda', in2: 'falhas', operator: 'in' }, f);
    }
    ctx.g.setAttribute('filter', 'url(#' + id + ')');
    var traco = ctx.P.traco;
    ctx.g.querySelectorAll('path, line, polyline, rect, circle, ellipse, polygon').forEach(function (e) {
      var s = e.getAttribute('stroke');
      if (!s || s === 'none') return;
      e.setAttribute('stroke-linecap', 'round');
      e.setAttribute('stroke-linejoin', 'round');
      var w = parseFloat(e.getAttribute('stroke-width') || '0');
      if (w > 0 && w < 3) e.setAttribute('stroke-width', '3');
    });
    // O fio de acento da cena vira um traço de caneta.
    var fio = document.getElementById(ctx.ID + '-fio');
    if (fio) fio.style.background = traco;
  },
});
