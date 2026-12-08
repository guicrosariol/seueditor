/* Render `pb-sombra` das ilustrações (V21, Estúdio Noir): preenchimento em cinzas, traço preto e
 * sombra de contato, como um objeto P&B apoiado na prancheta clara.
 *
 * Colado pelo `seueditor cena criar` depois de base.js e cena.js quando o estilo tem
 * `tokens.ilustracoes.render: "pb-sombra"`. Nada de cor: o acento vira grafite (o vermelho do estilo
 * fica para a fala, não para o desenho). Determinístico, sem rede.
 */
B.registrarRender('pb-sombra', {
  /** Cinzas a partir da superfície (a prancheta) e do grafite do estilo. */
  paleta: function (P, SE) {
    var grafite = SE.token('--cor-texto-suave', '#5E5E5E');
    P.tinta = '#161616';
    P.suave = grafite;
    P.acento = '#2A2A2A';
    P.acento2 = '#8E8E8E';
    P.sobreAcento = '#F2F2F2';
    P.sucesso = '#3C3C3C';
    P.alerta = '#2A2A2A';
  },
  /** Traço preto (um pouco aberto, para não pesar nas peças pequenas). */
  traco: function () {
    return '#1A1A1A';
  },
  /**
   * Acabamento: o desenho em tons de cinza com a sombra de contato embaixo (duas sombras: a larga e
   * a curta, a do `sombras.card` do estilo), os textos da cena em grafite e o fio de acento em grafite.
   */
  desenho: function (ctx) {
    var svg = ctx.svg;
    svg.style.filter = 'grayscale(1) contrast(1.06) drop-shadow(0 26px 22px rgba(0, 0, 0, 0.28)) drop-shadow(0 6px 6px rgba(0, 0, 0, 0.18))';
    var grafite = ctx.SE.token('--cor-texto-suave', '#5E5E5E');
    // Os textos da cena (título, contador, rótulos) leem var(--cor-texto) e var(--cor-acento): na
    // prancheta clara, os dois viram grafite / preto (o QA da cena mede com a cor calculada).
    ctx.raiz.style.setProperty('--cor-texto', '#1E1E1E');
    ctx.raiz.style.setProperty('--cor-texto-suave', grafite);
    ctx.raiz.style.setProperty('--cor-acento', '#1E1E1E');
    ctx.raiz.style.setProperty('--cor-acento-2', '#8E8E8E');
    var fio = document.getElementById(ctx.ID + '-fio');
    if (fio) fio.style.background = grafite;
  },
});
