/* Ilustração `roda-emocoes` (V30): uma roda de emoções em 8 setores (as 8 emoções básicas de
 * Plutchik), cada setor numa cor da família dele, em dois anéis (o de dentro mais intenso), com o
 * miolo vazio. O setor citado acende (fica opaco, cresce um pouco para fora e ganha um contorno).
 * Nada de texto no desenho: o nome do setor sai só no rótulo da cena, tirado da fala (regra do V18).
 * Partes: roda, setor[alegria|confianca|medo|surpresa|tristeza|aversao|raiva|expectativa].
 * Mapa das palavras da fala para os setores: skills/seueditor/references/estilos/sessao.md.
 */
B.registrar('roda-emocoes', {
  vb: [0, 0, 600, 600],
  partes: ['roda', 'setor[alegria]', 'setor[confianca]', 'setor[medo]', 'setor[surpresa]', 'setor[tristeza]', 'setor[aversao]', 'setor[raiva]', 'setor[expectativa]'],
  ilustrativo: false,
  contador: false,
  opcoes: {},
  criar: function (ctx) {
    var el = B.el, P = ctx.cor, g = ctx.g;
    var escuro = P.escuro;
    // Cor de cada família (a roda de Plutchik em tons de terra), misturada à superfície do estilo para
    // conversar com qualquer paleta. A ordem é a da roda (opostos frente a frente).
    var SETORES = [
      ['alegria', '#E2B65B'],
      ['confianca', '#8FA58B'],
      ['medo', '#6F9C95'],
      ['surpresa', '#86AFC6'],
      ['tristeza', '#7E8DBB'],
      ['aversao', '#A493B8'],
      ['raiva', '#C0705B'],
      ['expectativa', '#D3965F'],
    ];
    var CX = 300, CY = 300;
    var R0 = 70, R1 = 178, R2 = 268;
    var n = SETORES.length;
    var passo = (2 * Math.PI) / n;
    var folga = 0.018;
    function ponto(r, a) { return [CX + r * Math.cos(a), CY + r * Math.sin(a)]; }
    function fatia(ri, re, a0, a1) {
      var p0 = ponto(re, a0), p1 = ponto(re, a1), p2 = ponto(ri, a1), p3 = ponto(ri, a0);
      return 'M' + p0[0].toFixed(1) + ' ' + p0[1].toFixed(1) +
        ' A' + re + ' ' + re + ' 0 0 1 ' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1) +
        ' L' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1) +
        ' A' + ri + ' ' + ri + ' 0 0 0 ' + p3[0].toFixed(1) + ' ' + p3[1].toFixed(1) + ' Z';
    }
    var roda = el('g', null, g);
    // Base clara atrás de tudo: o anel inteiro em tom de papel.
    el('circle', { cx: CX, cy: CY, r: R2 + 10, fill: P.tom(escuro ? 0.1 : 0.04), stroke: P.tom(0.22), 'stroke-width': 2 }, roda);
    var setores = {};
    SETORES.forEach(function (s, i) {
      var a0 = -Math.PI / 2 - passo / 2 + i * passo + folga;
      var a1 = a0 + passo - 2 * folga;
      var cor = B.mix(P.sup, s[1], escuro ? 0.85 : 0.92);
      var suave = B.mix(P.sup, s[1], escuro ? 0.5 : 0.45);
      var gs = el('g', { opacity: 0.55 }, roda);
      var dentro = el('path', { d: fatia(R0, R1, a0, a1), fill: cor, stroke: P.traco, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, gs);
      var fora = el('path', { d: fatia(R1 + 6, R2, a0, a1), fill: suave, stroke: P.traco, 'stroke-width': 1.6, 'stroke-linejoin': 'round' }, gs);
      // Contorno do destaque (por fora do setor inteiro), apagado até a vez dele.
      var contorno = el('path', { d: fatia(R0 - 4, R2 + 6, a0 - folga / 2, a1 + folga / 2), fill: 'none', stroke: P.tinta, 'stroke-width': 4, 'stroke-linejoin': 'round', opacity: 0 }, roda);
      var meio = (a0 + a1) / 2;
      setores[s[0]] = { g: gs, dentro: dentro, fora: fora, contorno: contorno, meio: meio, cor: s[1] };
    });
    // Miolo: um círculo vazio, com um ponto (onde "a gente está").
    var miolo = el('circle', { cx: CX, cy: CY, r: R0 - 14, fill: P.sup, stroke: P.tom(0.3), 'stroke-width': 2 }, roda);
    el('circle', { cx: CX, cy: CY, r: 8, fill: P.tom(0.45) }, roda);

    function chave(id) {
      return String(id || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z]/g, '');
    }
    return {
      parte: function (nome) {
        var p = B.nomeParte(nome);
        if (p.tipo === 'roda') return { alvos: [miolo], ponto: [CX + R2, CY], lado: 'dir' };
        if (p.tipo !== 'setor') return null;
        var s = setores[chave(p.id)];
        if (!s) return null;
        var pt = ponto(R2 - 10, s.meio);
        return { alvos: [s.dentro, s.fora], ponto: pt, lado: pt[0] >= CX ? 'dir' : 'esq' };
      },
      entrar: function (tl, t, d) {
        var ks = Object.keys(setores);
        ks.forEach(function (k, i) {
          var s = setores[k];
          tl.fromTo(s.g, { opacity: 0 }, { opacity: 0.55, duration: d * 0.5, ease: 'power2.out', immediateRender: false }, t + (i * d * 0.5) / ks.length);
        });
        tl.fromTo(miolo, { opacity: 0 }, { opacity: 1, duration: d * 0.4, immediateRender: false }, t);
      },
      destacar: function (tl, nome, t) {
        var p = B.nomeParte(nome);
        if (p.tipo !== 'setor') return;
        var s = setores[chave(p.id)];
        if (!s) return;
        // O setor acende (opaco) e cresce um pouco para fora, devagar; os outros ficam como estão.
        tl.fromTo(s.g, { opacity: 0.55 }, { opacity: 1, duration: 0.6, ease: 'power2.out', immediateRender: false }, t);
        var dx = Math.cos(s.meio) * 14, dy = Math.sin(s.meio) * 14;
        tl.fromTo(s.g, { attr: { transform: 'translate(0 0)' } }, { attr: { transform: 'translate(' + dx.toFixed(1) + ' ' + dy.toFixed(1) + ')' }, duration: 0.6, ease: 'power2.out', immediateRender: false }, t);
        tl.fromTo(s.contorno, { opacity: 0, attr: { transform: 'translate(0 0)' } }, { opacity: 0.9, attr: { transform: 'translate(' + dx.toFixed(1) + ' ' + dy.toFixed(1) + ')' }, duration: 0.6, ease: 'power2.out', immediateRender: false }, t);
      },
      fundo: function (svg, cor) {
        var d2 = B.el('defs', { 'data-id': 'fundo-roda' }, svg);
        B.halo(d2, svg, 540, 820, 620, cor.acento, cor.escuro ? 0.1 : 0.07);
      },
    };
  },
});
