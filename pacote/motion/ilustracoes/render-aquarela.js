/* Render `aquarela` das ilustrações (V30, Sessão): traço fino de caneta sépia por cima de manchas de
 * aquarela chapada, com a borda da tinta irregular e o grão do papel, como um caderno de anotações
 * de consultório. Usado pelo estilo Sessão (corpo, roda de emoções); o Caderno de Receita (V26) pode
 * reaproveitar.
 *
 * Colado pelo `seueditor cena criar` depois de base.js e cena.js quando o estilo tem
 * `tokens.ilustracoes.render: "aquarela"`. Determinístico (sementes fixas no ruído), sem rede.
 */
B.registrarRender('aquarela', {
  /** Tons de terra: a tinta vira sépia (o texto do estilo) e os acentos ficam um pouco mais lavados. */
  paleta: function (P, SE) {
    P.tinta = SE.token('--cor-texto', '#3E3A36');
    P.suave = SE.token('--cor-texto-suave', '#7D746B');
  },
  /** Traço de caneta: a própria tinta sépia, fina. */
  traco: function (P) {
    return P.tinta;
  },
  /**
   * Acabamento: as áreas pintadas ganham a borda irregular e a transparência da aquarela (ruído de
   * semente fixa deslocando a borda + leve desfoque + multiplicação), e o desenho todo um grão de papel.
   */
  desenho: function (ctx) {
    var ns = 'http://www.w3.org/2000/svg';
    var id = ctx.ID + '-aquarela';
    if (!document.getElementById(id)) {
      var defs = ctx.defs || ctx.svg.querySelector('defs');
      if (!defs) {
        defs = document.createElementNS(ns, 'defs');
        ctx.svg.insertBefore(defs, ctx.svg.firstChild);
      }
      var f = document.createElementNS(ns, 'filter');
      f.setAttribute('id', id);
      f.setAttribute('x', '-6%');
      f.setAttribute('y', '-6%');
      f.setAttribute('width', '112%');
      f.setAttribute('height', '112%');
      f.innerHTML =
        // Borda da tinta: o desenho desloca alguns px com um ruído baixo (a mancha "escorre").
        '<feTurbulence type="fractalNoise" baseFrequency="0.035" numOctaves="2" seed="31" result="ruido"/>' +
        '<feDisplacementMap in="SourceGraphic" in2="ruido" scale="9" xChannelSelector="R" yChannelSelector="G" result="borda"/>' +
        // Grão do papel: um ruído fino que tira um pouco da tinta aqui e ali.
        '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="1" seed="5" result="grao"/>' +
        '<feColorMatrix in="grao" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.55 1.08" result="mascara"/>' +
        '<feComposite in="borda" in2="mascara" operator="in" result="pintado"/>' +
        '<feGaussianBlur in="pintado" stdDeviation="0.6"/>';
      defs.appendChild(f);
    }
    // A mancha vai no grupo do desenho; o traço fica nítido porque a borda desloca só alguns px.
    if (ctx.g) {
      ctx.g.setAttribute('filter', 'url(#' + id + ')');
      ctx.g.style.mixBlendMode = 'multiply';
    }
    ctx.svg.setAttribute('data-render', 'aquarela');
  },
});
