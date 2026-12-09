/* Ilustrações temáticas (V18): ajudantes comuns.
 *
 * Não é carregado sozinho: o `seueditor cena criar --ilustracao <id>` cola este arquivo e o da
 * ilustração dentro do script da cena (o contrato não deixa a cena carregar arquivos de fora).
 * Tudo aqui é determinístico: sem relógio, sem acaso (o "acaso" das janelas e das estrelas é uma
 * sequência fixa por semente), sem rede. Cores só dos tokens do estilo, misturadas aqui.
 *
 * Uma ilustração se registra com B.registrar(id, def):
 *   def.vb                     [largura, altura] do desenho (viewBox)
 *   def.partes                 nomes das partes que a cena pode acender/rotular (documentação)
 *   def.ilustrativo            selo "ilustrativo" ligado por padrão (mapa, planta, anatomia)
 *   def.opcoes                 opções aceitas e os padrões ({ andares: 12, ... })
 *   def.criar(ctx)             desenha em ctx.g (um <g> do SVG) e devolve:
 *     parte(nome)              { alvos: [elementos], ponto: [x, y] (no viewBox), lado: 'esq'|'dir' } ou null
 *     entrar(tl, t, d)         a entrada do desenho (de t a t + d)
 *     destacar(tl, nome, t)    acende a parte no instante t (o quadro da âncora)
 *     contar(tl, passos)       (opcional) o desenho muda com o número: passos = [{ t, v }]
 *     fundo(el, cor)           (opcional) arte de fundo, de ponta a ponta (tela cheia)
 *     vida(tl, t0, t1)         (opcional) movimento lento enquanto a cena está na tela
 */
var B = (function () {
  'use strict';
  var NS = 'http://www.w3.org/2000/svg';
  var registro = {};

  function el(tag, attrs, pai) {
    var e = document.createElementNS(NS, tag);
    if (attrs) for (var k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) e.setAttribute(k, String(attrs[k]));
    if (pai) pai.appendChild(e);
    return e;
  }

  // ------------------------------------------------------------ cores (dos tokens)

  function rgb(c) {
    c = String(c || '').trim();
    var m = /^#([0-9a-f]{3,8})$/i.exec(c);
    if (m) {
      var h = m[1];
      if (h.length === 3 || h.length === 4) h = h.split('').map(function (x) { return x + x; }).join('');
      return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    }
    m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(c);
    if (m) return [+m[1], +m[2], +m[3]];
    return [128, 128, 128];
  }
  function txt(c, a) {
    var r = Math.round(c[0]), g = Math.round(c[1]), b = Math.round(c[2]);
    return a === undefined || a >= 1 ? 'rgb(' + r + ',' + g + ',' + b + ')' : 'rgba(' + r + ',' + g + ',' + b + ',' + Math.max(0, a).toFixed(3) + ')';
  }
  /** Mistura a → b (f = 0: a; f = 1: b). */
  function mix(a, b, f) {
    var x = rgb(a), y = rgb(b);
    return txt([x[0] + (y[0] - x[0]) * f, x[1] + (y[1] - x[1]) * f, x[2] + (y[2] - x[2]) * f]);
  }
  function alfa(c, a) {
    return txt(rgb(c), a);
  }
  function luz(c) {
    var x = rgb(c).map(function (v) {
      v /= 255;
      return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * x[0] + 0.7152 * x[1] + 0.0722 * x[2];
  }

  /**
   * A paleta da ilustração, tirada dos tokens do estilo. O desenho fica sobre a superfície
   * (`--cor-superficie`, o fundo da cena em tela cheia): `tinta` é a cor do traço (o texto),
   * `tom(f)` mistura superfície → tinta, `acento` acende as partes.
   */
  function paleta(SE) {
    var p = {
      fundo: SE.token('--cor-fundo', '#0A0A0F'),
      sup: SE.token('--cor-superficie', '#1A1A24'),
      tinta: SE.token('--cor-texto', '#FFFFFF'),
      suave: SE.token('--cor-texto-suave', '#C9CCD6'),
      acento: SE.token('--cor-acento', '#FFE14D'),
      acento2: SE.token('--cor-acento-2', '#FF3D7F'),
      sobreAcento: SE.token('--cor-sobre-acento', '#0A0A0F'),
      sucesso: SE.token('--cor-sucesso', '#2BE38B'),
      alerta: SE.token('--cor-alerta', '#FF4545'),
    };
    // V21: o render do estilo (`tokens.ilustracoes.render`) pode trocar as cores antes das derivadas.
    var r = render();
    if (r && r.paleta) r.paleta(p, SE);
    p.escuro = luz(p.sup) < 0.35;
    /** superfície → tinta */
    p.tom = function (f) { return mix(p.sup, p.tinta, f); };
    /** superfície → acento */
    p.ac = function (f) { return mix(p.sup, p.acento, f); };
    p.traco = p.tom(p.escuro ? 0.42 : 0.55);
    if (r && r.traco) p.traco = r.traco(p);
    // Integração: o render pode ainda acertar as derivadas (tom, ac, traço) depois de calculadas (V25: led).
    if (r && r.paletaFinal) r.paletaFinal(p, SE);
    return p;
  }

  // ------------------------------------------------------------ render do estilo (V21)

  /**
   * Ponto de extensão do `tokens.ilustracoes.render` (V20/V21). Cada modo mora em
   * `render-<modo>.js` e se registra com B.registrarRender(nome, { paleta(P, SE), traco(P), paletaFinal(P, SE),
   * desenho(ctx), semFundo });
   *   paleta(P, SE)       troca as cores antes das derivadas (tom, ac, traço);
   *   traco(P)            o traço de base (depois das derivadas);
   *   paletaFinal(P, SE)  acerta as derivadas já calculadas;
   *   desenho(ctx)        acaba o desenho já montado; ctx = { svg|desenho, g, defs, raiz, fundo, svgFundo, linhas,
   *                       ID, idDesenho, SE, P|cor, cheia, escala, vb }; `ID` é a raiz da cena (seletores CSS) e
   *                       `idDesenho` (V19: vários desenhos numa cena contínua) prefixa os ids de filtro e máscara;
   *   semFundo            na tela cheia, sem a arte de fundo da ilustração (o fundo é a textura do estilo).
   * o `seueditor cena criar` cola o arquivo do modo do estilo e chama B.usarRender(nome).
   * Sem render (ou `chapado`), nada muda.
   */
  var renders = {};
  var renderAtivo = null;
  function registrarRender(nome, def) {
    renders[nome] = def;
  }
  function usarRender(nome) {
    renderAtivo = renders[nome] ? nome : null;
  }
  function render() {
    return renderAtivo ? renders[renderAtivo] : null;
  }

  // ------------------------------------------------------------ geometria

  /** Sequência fixa por semente (LCG): o "acaso" do desenho é sempre o mesmo. */
  function semente(n) {
    var s = (Math.abs(Math.round(n)) % 2147483646) + 1;
    return function () {
      s = (s * 16807) % 2147483647;
      return (s - 1) / 2147483646;
    };
  }
  function pts(lista) {
    return lista.map(function (p) { return p[0].toFixed(1) + ',' + p[1].toFixed(1); }).join(' ');
  }
  function caminho(lista, fechar) {
    return lista.map(function (p, i) { return (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1); }).join(' ') + (fechar ? ' Z' : '');
  }
  function poligono(lista, attrs, pai) {
    var a = attrs || {};
    a.points = pts(lista);
    return el('polygon', a, pai);
  }
  /** Projeção isométrica: (x, y) no chão, z para cima; escala s por unidade; origem em (ox, oy). */
  function iso(s, ox, oy, graus) {
    var ang = ((graus || 30) * Math.PI) / 180;
    var c = Math.cos(ang), sn = Math.sin(ang);
    return function (x, y, z) {
      return [ox + (x - y) * c * s, oy + (x + y) * sn * s - (z || 0) * s];
    };
  }
  /** Caixa isométrica (x, y, z de base; largura w em x, d em y, altura h): topo, face da esquerda (y+) e da direita (x+). */
  function caixaIso(P, x, y, z, w, d, h, cores, pai, extra) {
    var g = el('g', extra || null, pai);
    var a = P(x, y + d, z), b = P(x + w, y + d, z), c = P(x + w, y, z);
    var at = P(x, y + d, z + h), bt = P(x + w, y + d, z + h), ct = P(x + w, y, z + h), dt = P(x, y, z + h);
    var esq = poligono([a, b, bt, at], { fill: cores.esq, stroke: cores.linha || 'none', 'stroke-width': cores.lw || 1, 'stroke-linejoin': 'round' }, g);
    var dir = poligono([b, c, ct, bt], { fill: cores.dir, stroke: cores.linha || 'none', 'stroke-width': cores.lw || 1, 'stroke-linejoin': 'round' }, g);
    var topo = poligono([dt, ct, bt, at], { fill: cores.topo, stroke: cores.linha || 'none', 'stroke-width': cores.lw || 1, 'stroke-linejoin': 'round' }, g);
    return { g: g, esq: esq, dir: dir, topo: topo, centroTopo: P(x + w / 2, y + d / 2, z + h) };
  }

  // ------------------------------------------------------------ gradientes (sem filtros: o brilho é um gradiente radial)

  var nGrad = 0;
  function linear(defs, paradas, x1, y1, x2, y2) {
    var id = 'g' + nGrad++ + '-' + (defs.getAttribute('data-id') || 'x');
    var g = el('linearGradient', { id: id, x1: x1 === undefined ? 0 : x1, y1: y1 === undefined ? 0 : y1, x2: x2 === undefined ? 0 : x2, y2: y2 === undefined ? 1 : y2 }, defs);
    paradas.forEach(function (p) { el('stop', { offset: p[0], 'stop-color': p[1], 'stop-opacity': p[2] === undefined ? 1 : p[2] }, g); });
    return 'url(#' + id + ')';
  }
  function radial(defs, paradas, cx, cy, r) {
    var id = 'g' + nGrad++ + '-' + (defs.getAttribute('data-id') || 'x');
    var g = el('radialGradient', { id: id, cx: cx === undefined ? 0.5 : cx, cy: cy === undefined ? 0.5 : cy, r: r === undefined ? 0.5 : r }, defs);
    paradas.forEach(function (p) { el('stop', { offset: p[0], 'stop-color': p[1], 'stop-opacity': p[2] === undefined ? 1 : p[2] }, g); });
    return 'url(#' + id + ')';
  }
  /** Brilho macio (círculo com gradiente radial), apagado até a cena acender. */
  function halo(defs, pai, x, y, r, cor, opacidade) {
    return el('circle', { cx: x, cy: y, r: r, fill: radial(defs, [[0, cor, 0.85], [0.45, cor, 0.35], [1, cor, 0]]), opacity: opacidade === undefined ? 0 : opacidade }, pai);
  }

  // ------------------------------------------------------------ opções ("chave=valor", uma por linha; listas com ";")

  function opcoes(texto, padroes) {
    var o = {};
    for (var k in padroes) o[k] = padroes[k];
    String(texto || '')
      .split(/\n|\|/)
      .forEach(function (linha) {
        var m = /^\s*([\w-]+)\s*[=:]\s*(.*?)\s*$/.exec(linha);
        if (!m) return;
        var chave = m[1], v = m[2];
        var base = padroes ? padroes[chave] : undefined;
        if (typeof base === 'number') o[chave] = Number(String(v).replace(',', '.'));
        else if (Array.isArray(base)) o[chave] = v.split(';').map(function (s) { return s.trim(); }).filter(Boolean);
        else if (typeof base === 'boolean') o[chave] = /^(1|sim|true|s)$/i.test(v);
        else o[chave] = v;
      });
    return o;
  }

  /** Nome de parte: "andar[3]" → { tipo: 'andar', id: '3' }; "pino" → { tipo: 'pino', id: '' }. */
  function nomeParte(nome) {
    var m = /^\s*([\w-]+)\s*(?:\[\s*([^\]]*)\s*\])?\s*$/.exec(String(nome || ''));
    return m ? { tipo: m[1].toLowerCase(), id: (m[2] || '').trim().toLowerCase() } : { tipo: '', id: '' };
  }

  // ------------------------------------------------------------ animação comum

  /** Acende alvos (fill e/ou stroke) no instante t: o primeiro quadro já mostra a mudança. */
  function acender(tl, alvos, t, cor, opcoesAcender) {
    var o = opcoesAcender || {};
    alvos.forEach(function (a) {
      var props = {};
      if (o.traco) props.stroke = cor;
      if (!o.soTraco) props.fill = cor;
      if (o.opacidade !== undefined) props.opacity = o.opacidade;
      // A mudança começa no quadro da âncora e termina em ~0,2 s.
      tl.to(a, Object.assign({ duration: 0.2, ease: 'power2.out' }, props), t);
    });
  }

  /** Traço que se desenha: comprimento normalizado em 100 (contrato 2.5) e escondido até a vez dele. */
  function traco100(alvos) {
    alvos.forEach(function (a) {
      a.setAttribute('pathLength', '100');
      a.setAttribute('stroke-dasharray', '100 100');
      a.style.strokeDashoffset = '100';
    });
  }

  /**
   * Escala de um elemento do SVG em torno de (cx, cy), pelo atributo transform (o GSAP com
   * svgOrigin deixa um deslocamento sobrando quando o mesmo elemento tem outras animações).
   * de/para: [sx, sy].
   */
  function escalar(tl, alvo, cx, cy, de, para, t, d, ease) {
    var f = function (e) { return 'translate(' + cx + ' ' + cy + ') scale(' + e[0] + ' ' + e[1] + ') translate(' + -cx + ' ' + -cy + ')'; };
    tl.fromTo(alvo, { attr: { transform: f(de) } }, { attr: { transform: f(para) }, duration: d, ease: ease || 'power2.out', immediateRender: false }, t);
  }

  function registrar(id, def) {
    def.id = id;
    registro[id] = def;
  }
  function obter(id) {
    return registro[id] || null;
  }

  return {
    NS: NS,
    el: el,
    rgb: rgb,
    mix: mix,
    alfa: alfa,
    luz: luz,
    paleta: paleta,
    semente: semente,
    pts: pts,
    caminho: caminho,
    poligono: poligono,
    iso: iso,
    caixaIso: caixaIso,
    linear: linear,
    radial: radial,
    halo: halo,
    opcoes: opcoes,
    nomeParte: nomeParte,
    acender: acender,
    traco100: traco100,
    escalar: escalar,
    registrar: registrar,
    obter: obter,
    registrarRender: registrarRender,
    usarRender: usarRender,
    render: render,
  };
})();
