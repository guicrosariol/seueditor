/* Render `contorno-neon` das ilustrações (V27, Placar): o desenho vira contorno amarelo sobre o preto
 * do estilo, com brilho, como uma placa de academia acesa; as partes que acendem ficam no vermelho de
 * alerta do estilo (o acento 2), para se separar do contorno.
 *
 * Colado pelo `seueditor cena criar` depois de base.js e cena.js quando o estilo tem
 * `tokens.ilustracoes.render: "contorno-neon"` (mesmo mecanismo do V21). Determinístico, sem rede.
 */
B.registrarRender('contorno-neon', {
  /** Traço e meios-tons saem do amarelo de acento; o destaque usa o acento 2. */
  paleta: function (P, SE) {
    var amarelo = SE.token('--cor-acento', '#F5E600');
    P.sup = SE.token('--cor-fundo', '#0B0B0B');
    P.tinta = amarelo;
    P.suave = amarelo;
    P.acento = SE.token('--cor-acento-2', '#FF2D2D');
    P.sobreAcento = SE.token('--cor-texto', '#FFFFFF');
  },
  /** Traço no amarelo cheio (o contorno é o desenho). */
  traco: function (P) {
    return P.tinta;
  },
  /** Brilho de néon em volta de tudo (duas sombras na cor de acento, a curta e a larga). */
  desenho: function (ctx) {
    var amarelo = ctx.SE.token('--cor-acento', '#F5E600');
    ctx.svg.style.filter = 'drop-shadow(0 0 3px ' + amarelo + ') drop-shadow(0 0 14px color-mix(in srgb, ' + amarelo + ' 45%, transparent))';
  },
});
