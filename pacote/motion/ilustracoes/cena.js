/* Ilustrações temáticas (V18): a montagem comum das cenas `ilustracao-rotulada` e
 * `ilustracao-contador` (motion/cenas/). Colado dentro do script da cena junto com base.js e a
 * ilustração, pelo `seueditor cena criar --ilustracao <id>`.
 *
 * B.cena(def, cfg) monta na raiz da cena:
 *   - o fundo da tela cheia (superfície do estilo + a arte de fundo da ilustração, de ponta a ponta);
 *   - o desenho (SVG) encaixado na área da cena, centrado;
 *   - na rotulada: um rótulo por parte, com linha-guia até a parte, que entra no instante da
 *     âncora (as `marcas`) junto com a parte acesa;
 *   - no contador: o número que conta de `de` até `ate` entre as marcas, e o desenho que muda
 *     com ele (andares, m², moedas...);
 *   - o selo "ilustrativo" (pequeno, no canto de cima da área, dentro da safe area).
 * Tudo vai para a timeline `cfg.tl` (pausada); nada depende de relógio.
 */
B.cena = function (def, cfg) {
  'use strict';
  var SE = cfg.SE, ID = cfg.ID, raiz = cfg.raiz, v = cfg.v, tl = cfg.tl;
  var contador = cfg.modo === 'contador';
  var FPS = 30, Q = 1 / FPS;
  function inicioContagem(de, ate, casas) {
    var unidade = Math.pow(10, -casas);
    if (ate === 0 || (de * ate > 0 && Math.abs(de) >= unidade / 2)) return de;
    var alvo = Math.abs(ate) * 0.2;
    var ordem = Math.pow(10, Math.floor(Math.log10(Math.max(alvo, unidade))));
    return Math.sign(ate) * Math.min(Math.abs(ate), Math.max(unidade, Math.floor(alvo / ordem) * ordem));
  }
  var noQuadro = function (t) { return Math.round(t * FPS) / FPS; };
  var dur = Math.max(0.8, Number(v.duracao_s) || 4);
  var inicio = Number(v.inicio_s) || 0;
  var cheia = v.zona === 'tela-cheia';
  var P = B.paleta(SE);
  var op = B.opcoes(v.opcoes, def.opcoes || {});
  var num = function (x, padrao) {
    var n = Number(String(x === undefined || x === null || x === '' ? padrao : x).replace(',', '.'));
    return isFinite(n) ? n : padrao;
  };
  var ate = num(v.ate, 10);
  var casas = Math.max(0, Math.min(2, Math.round(num(v.casas_decimais, 0))));
  // Início da contagem: o `de` dado (no V19, a etapa seguinte parte do valor da anterior) ou, sem
  // ele, ~20% do valor (a regra do card-numero, V04). Nunca passa por zero ("R$ 0,0 mi" não diz
  // nada): um `de` zero, vazio ou do outro lado do zero vira o início automático.
  var de = inicioContagem(num(v.de, 0), ate, casas);

  var entrada = SE.segundos('--duracao-entrada', 0.26);
  var transicao = SE.segundos('--duracao-transicao', 0.12);
  var saida = SE.segundos('--duracao-saida', 0.16);
  var eEntrada = SE.easing('--easing-entrada', 'cubic-bezier(0.16, 1, 0.3, 1)');
  var ePadrao = SE.easing('--easing-padrao', 'cubic-bezier(0.65, 0, 0.35, 1)');
  var eSaida = SE.easing('--easing-saida', 'cubic-bezier(0.7, 0, 0.84, 0)');

  // ---------------------------------------------------------------- área
  var z = cheia ? SE.cenaCheia(raiz, inicio) : SE.zona(v.zona, inicio) || SE.zona('terco-superior', inicio);
  var fundo = document.getElementById(ID + '-fundo');
  var card = document.getElementById(ID + '-card');
  var desenho = document.getElementById(ID + '-desenho');
  var linhas = document.getElementById(ID + '-linhas');
  var camadaRotulos = document.getElementById(ID + '-rotulos');
  var seloEl = document.getElementById(ID + '-selo');
  var tituloEl = document.getElementById(ID + '-titulo');
  var cabeca = document.getElementById(ID + '-cabeca');

  var pad = cheia ? 0 : 28;
  if (!cheia) {
    card.style.left = z.x + 'px';
    card.style.top = z.y + 'px';
    card.style.width = z.w + 'px';
    card.style.height = z.h + 'px';
    card.setAttribute('data-qa-card', '');
    card.setAttribute('data-qa-caixa', 'grafico');
  } else {
    card.style.display = 'none';
  }
  var A = { x: z.x + pad, y: z.y + pad, w: z.w - 2 * pad, h: z.h - 2 * pad };

  // Selo "ilustrativo": ligado por padrão no mapa, na planta e na anatomia (parametros.ilustrativo).
  var modoSelo = String(v.ilustrativo || 'auto').toLowerCase();
  var comSelo = modoSelo === 'sim' || (modoSelo !== 'nao' && modoSelo !== 'não' && !!def.ilustrativo);
  if (comSelo) {
    seloEl.textContent = String(v.selo || def.selo || 'Imagem ilustrativa');
    seloEl.style.left = A.x + 'px';
    seloEl.style.top = A.y + 'px';
    var hSelo = 58;
    A = { x: A.x, y: A.y + hSelo + 8, w: A.w, h: A.h - hSelo - 8 };
  } else {
    seloEl.style.display = 'none';
  }

  // Título (opcional, na rotulada) e contador: em cima, centrados.
  var titulo = String(v.titulo || '').trim();
  var numEl = document.getElementById(ID + '-num');
  var unEl = document.getElementById(ID + '-un');
  var detEl = document.getElementById(ID + '-det');
  var prefixo = v.prefixo ? String(v.prefixo) + ' ' : '';
  var sufixo = String(v.sufixo || '');
  function formatar(x) {
    var p = Math.abs(x).toFixed(casas).split('.');
    return (x < 0 ? '−' : '') + prefixo + p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (casas ? ',' + p[1] : '') + sufixo;
  }
  var hCabeca = 0;
  if (contador) {
    tituloEl.style.display = 'none';
    numEl.textContent = formatar(ate);
    unEl.textContent = String(v.rotulo || '');
    if (!v.rotulo) unEl.style.display = 'none';
    detEl.textContent = String(v.detalhe || '');
    if (!v.detalhe) detEl.style.display = 'none';
    cabeca.style.left = A.x + 'px';
    cabeca.style.top = A.y + 'px';
    cabeca.style.width = A.w + 'px';
    if (!cheia) cabeca.classList.add('compacta');
    SE.caber(numEl, A.w * 0.7, null, 64);
    hCabeca = cabeca.offsetHeight;
  } else {
    cabeca.style.display = 'none';
    if (titulo) {
      tituloEl.textContent = titulo;
      tituloEl.style.left = A.x + 'px';
      tituloEl.style.top = A.y + 'px';
      tituloEl.style.width = A.w + 'px';
      SE.caber(tituloEl, A.w, null, 40);
      hCabeca = tituloEl.offsetHeight;
    } else {
      tituloEl.style.display = 'none';
    }
  }
  // A área do desenho: abaixo do cabeçalho (ou por baixo dele, se a ilustração deixa o céu livre).
  var S = def.cabecaSobre && contador ? { x: A.x, y: A.y, w: A.w, h: A.h } : { x: A.x, y: A.y + (hCabeca ? hCabeca + 16 : 0), w: A.w, h: A.h - (hCabeca ? hCabeca + 16 : 0) };

  // ---------------------------------------------------------------- desenho
  var vb = def.vb.length === 4 ? def.vb : [0, 0, def.vb[0], def.vb[1]];
  var vx = vb[0], vy = vb[1], vw = vb[2], vh = vb[3];
  var s = Math.min(S.w / vw, S.h / vh);
  var ox = S.x + (S.w - vw * s) / 2;
  var oy = S.y + (S.h - vh * s) / 2;
  desenho.setAttribute('viewBox', vx + ' ' + vy + ' ' + vw + ' ' + vh);
  desenho.setAttribute('width', String(Math.round(vw * s)));
  desenho.setAttribute('height', String(Math.round(vh * s)));
  desenho.style.left = ox + 'px';
  desenho.style.top = oy + 'px';
  desenho.setAttribute('data-qa-caixa', 'ilustracao');
  var defs = B.el('defs', { 'data-id': ID }, desenho);
  var g = B.el('g', null, desenho);
  function px(p) { return [ox + (p[0] - vx) * s, oy + (p[1] - vy) * s]; }
  // Textos do próprio desenho (nomes de rua...): HTML por cima do SVG, com a fonte do estilo, dentro da área.
  var textos = [];
  function texto(p, conteudo, angulo) {
    var d = document.createElement('div');
    d.className = 'texto-desenho';
    d.textContent = conteudo;
    camadaRotulos.appendChild(d);
    textos.push({ el: d, p: px(p), ang: angulo || 0 });
    return d;
  }
  function posicionarTextos() {
    textos.forEach(function (x) {
      var w = x.el.offsetWidth, h = x.el.offsetHeight;
      var a = (x.ang * Math.PI) / 180;
      var hw = (w / 2) * Math.abs(Math.cos(a)) + (h / 2) * Math.abs(Math.sin(a));
      var hh = (w / 2) * Math.abs(Math.sin(a)) + (h / 2) * Math.abs(Math.cos(a));
      var cx = Math.max(z.x + hw, Math.min(z.x + z.w - hw, x.p[0]));
      var cy = Math.max(S.y + hh, Math.min(S.y + S.h - hh, x.p[1]));
      x.el.style.left = Math.round(cx - w / 2) + 'px';
      x.el.style.top = Math.round(cy - h / 2) + 'px';
      x.el.style.rotate = x.ang.toFixed(2) + 'deg';
    });
  }
  var partesCena = SE.lista(v.partes);
  var api = def.criar({ g: g, defs: defs, cor: P, op: op, contador: contador, de: de, ate: ate, SE: SE, escala: s, partes: partesCena, texto: texto });
  posicionarTextos();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(posicionarTextos, function () {});

  // Arte de fundo da tela cheia (de ponta a ponta, sem texto).
  // O render do estilo (B.registrarRender; render-<modo>.js) pode pedir a tela cheia sem a arte de fundo (V23).
  var rend = B.render();
  var svgFundo = null;
  if (cheia && api.fundo && !(rend && rend.semFundo)) {
    svgFundo = B.el('svg', { width: 1080, height: 1920, viewBox: '0 0 1080 1920', class: 'arte' });
    fundo.appendChild(svgFundo);
    api.fundo(svgFundo, P);
  }
  // V21: o render do estilo acaba o desenho (P&B com sombra, traço clínico, LED, giz...). Um ponto só
  // para todos os renders (integração V21–V29); `cor` e `desenho` repetem `P` e `svg` para os renders que
  // nasceram com esses nomes.
  if (rend && rend.desenho) rend.desenho({ svg: desenho, desenho: desenho, g: g, defs: defs, raiz: raiz, fundo: fundo, svgFundo: svgFundo, linhas: linhas, ID: ID, SE: SE, P: P, cor: P, cheia: cheia, escala: s, vb: vb });

  // ---------------------------------------------------------------- tempos
  var t0 = cheia ? noQuadro(Math.min(0.2, transicao)) : 0;
  var partes = SE.lista(v.partes);
  var rotulos = String(v.rotulos || '').split('\n').map(function (x) { return x.trim(); });
  var detalhes = String(v.detalhes || '').split('\n').map(function (x) { return x.trim(); });
  var nMarcas = contador ? 2 : Math.max(1, partes.length);
  var marcasDadas = SE.lista(v.marcas).map(Number);
  var M = [];
  var ant = 0;
  for (var i = 0; i < nMarcas; i++) {
    var padrao = contador ? (i === 0 ? t0 + 0.5 : Math.min(dur - 0.6, t0 + 0.5 + Math.max(0.6, Math.min(1.8, Math.abs(ate - de) * 0.18)))) : t0 + 0.5 + ((dur * 0.6 - 0.5) * i) / Math.max(1, nMarcas - 1);
    var t = isFinite(marcasDadas[i]) ? marcasDadas[i] : padrao;
    if (contador && i === 1 && !isFinite(marcasDadas[1])) t = Math.max(M[0] + 0.6, Math.min(dur - 0.3, M[0] + Math.max(0.6, Math.min(1.8, Math.abs(ate - de) * 0.18))));
    t = noQuadro(Math.max(ant, Math.min(dur - Q, Math.max(0, t))));
    M.push(t);
    ant = t;
  }

  // ---------------------------------------------------------------- entrada
  if (cheia) {
    tl.set(fundo, { opacity: 1 }, 0);
    tl.fromTo(fundo, { clipPath: 'inset(100% 0% 0% 0%)' }, { clipPath: 'inset(0% 0% 0% 0%)', duration: Math.max(4 * Q, transicao), ease: ePadrao, immediateRender: false }, 0);
  } else {
    tl.set(card, { opacity: 1 }, 0);
    tl.fromTo(card, { y: 50, scale: 0.95 }, { y: 0, scale: 1, duration: entrada, ease: eEntrada, immediateRender: false }, 0);
  }
  tl.set(desenho, { opacity: 1 }, 0);
  var dEntrada = Math.max(0.5, Math.min(0.9, (contador ? M[0] : M[0]) - t0 > 0.5 ? 0.85 : 0.6));
  api.entrar(tl, t0, dEntrada);
  if (api.vida) api.vida(tl, t0, dur);
  if (comSelo) tl.fromTo(seloEl, { opacity: 0, y: -10 }, { opacity: 1, y: 0, duration: 0.3, ease: eEntrada, immediateRender: false }, t0 + 0.25);
  if (!contador && titulo) {
    tl.fromTo(tituloEl, { opacity: 0, y: 20 }, { opacity: 1, y: 0, duration: entrada, ease: eEntrada, immediateRender: false }, t0 + 0.05);
    SE.entrarDesfocado(tl, tituloEl, t0 + 0.05, entrada, eEntrada);
  }

  // ---------------------------------------------------------------- contador
  if (contador) {
    var ta = M[0], tb = Math.max(M[0] + Q, M[1]);
    var inteiro = casas === 0 && Math.abs(ate - de) <= 40 && Math.round(de) === de && Math.round(ate) === ate;
    var passos = [];
    if (inteiro) {
      var nPassos = Math.max(1, Math.abs(ate - de));
      for (var k = 1; k <= nPassos; k++) passos.push({ t: noQuadro(ta + ((tb - ta) * (k - 1)) / Math.max(1, nPassos - 1 || 1)), v: de + Math.sign(ate - de) * k });
      if (nPassos === 1) passos[0].t = ta;
    } else {
      var nq = Math.max(2, Math.round((tb - ta) / Q));
      for (var q = 1; q <= nq; q++) passos.push({ t: noQuadro(ta + q * Q), v: q === nq ? ate : de + (ate - de) * ePadrao(q / nq) });
    }
    // Mede com o valor final (SE.caber, acima) e já mostra o inicial: o quadro 0 nunca tem o fim.
    numEl.textContent = formatar(de);
    tl.set(numEl, { textContent: formatar(de) }, 0);
    // O cabeçalho termina de entrar antes da 1ª âncora: o número tem de estar nítido quando acende.
    var dCab = Math.max(2 * Q, Math.min(entrada, ta - t0 - Q));
    tl.fromTo(cabeca, { opacity: 0, y: 24 }, { opacity: 1, y: 0, duration: dCab, ease: eEntrada, immediateRender: false }, t0);
    SE.entrarDesfocado(tl, cabeca, t0, dCab, eEntrada);
    // O número acende na cor de acento no quadro da âncora e conta até o valor.
    tl.set(numEl, { color: P.acento }, ta);
    passos.forEach(function (p, idx) {
      tl.set(numEl, { textContent: formatar(p.v) }, p.t);
      if (inteiro) tl.fromTo(numEl, { scale: 1.1 }, { scale: 1, duration: 0.14, ease: 'power2.out', immediateRender: false }, p.t);
      void idx;
    });
    if (api.contar) api.contar(tl, inteiro ? passos : passos.filter(function (p, idx) { return idx % 3 === 2 || idx === passos.length - 1; }));
    if (v.detalhe) tl.fromTo(detEl, { opacity: 0.35 }, { opacity: 1, duration: 0.2, immediateRender: false }, tb);
    // Partes acesas também no contador (opcional): "partes" com uma marca cada, depois da contagem.
    partes.forEach(function (nome, idx) {
      var tt = isFinite(marcasDadas[2 + idx]) ? noQuadro(marcasDadas[2 + idx]) : tb;
      api.destacar(tl, nome, tt);
    });
  }

  // ---------------------------------------------------------------- rótulos com linha-guia
  var itens = [];
  if (!contador) {
    partes.forEach(function (nome, idx) {
      var p = api.parte(nome);
      if (!p) {
        SE.qa.aviso({ instancia: ID, codigo: 'parte-desconhecida', mensagem: 'A ilustração ' + def.id + ' não tem a parte "' + nome + '" (partes: ' + def.partes.join(', ') + ').' });
        return;
      }
      var texto = rotulos[idx] && rotulos[idx] !== '-' ? rotulos[idx] : '';
      var it = { nome: nome, parte: p, t: M[idx], texto: texto, detalhe: detalhes[idx] && detalhes[idx] !== '-' ? detalhes[idx] : '' };
      if (texto) {
        var r = document.createElement('div');
        r.className = 'rotulo';
        r.id = ID + '-rotulo' + idx;
        r.setAttribute('data-qa-caixa', 'rotulo');
        var pr = document.createElement('div');
        pr.className = 'principal';
        pr.textContent = texto;
        r.appendChild(pr);
        if (it.detalhe) {
          var dt = document.createElement('div');
          dt.className = 'detalhe';
          dt.textContent = it.detalhe;
          r.appendChild(dt);
        }
        camadaRotulos.appendChild(r);
        it.el = r;
        it.halo = B.el('path', { fill: 'none', stroke: P.sup, 'stroke-width': 11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '100 100', opacity: 0.85 }, linhas);
        it.linha = B.el('path', { fill: 'none', stroke: P.acento, 'stroke-width': 4.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', 'stroke-dasharray': '100 100' }, linhas);
        B.traco100([it.halo, it.linha]);
      }
      var a = px(p.ponto);
      it.anel = B.el('circle', { cx: a[0], cy: a[1], r: 12, fill: 'none', stroke: P.acento, 'stroke-width': 4, opacity: 0 }, linhas);
      it.ponto = B.el('circle', { cx: a[0], cy: a[1], r: 10, fill: P.acento, stroke: P.sup, 'stroke-width': 4, opacity: 0 }, linhas);
      it.a = a;
      itens.push(it);
    });
  }

  // Posição dos rótulos: para cada um (na ordem da fala), a 1ª posição livre entre as candidatas:
  // do lado da parte (esq/dir, na altura dela) se não cobrir a parte; do lado, quebrado em duas
  // linhas, se assim cabe; senão acima ou abaixo dela (a linha-guia desce até a parte). Livre = dentro da área, sem cruzar outro rótulo (com folga) e sem cobrir o ponto de
  // nenhuma parte. Se nenhuma estiver livre, fica a do lado, empilhada.
  var FOLGA_ROTULO = 16;
  function posicionar() {
    var postos = [];
    var pontos = itens.map(function (it) { return it.a; });
    function livre(c, it) {
      if (c.x < z.x - 0.5 || c.x + it.w > z.x + z.w + 0.5 || c.y < S.y - 0.5 || c.y + it.h > S.y + S.h + 0.5) return false;
      for (var k = 0; k < postos.length; k++) {
        var o = postos[k];
        if (c.x < o.x + o.w + FOLGA_ROTULO && c.x + it.w + FOLGA_ROTULO > o.x && c.y < o.y + o.h + FOLGA_ROTULO && c.y + it.h + FOLGA_ROTULO > o.y) return false;
      }
      for (var q = 0; q < pontos.length; q++) {
        var p = pontos[q];
        if (p[0] > c.x - 20 && p[0] < c.x + it.w + 20 && p[1] > c.y - 20 && p[1] < c.y + it.h + 20) return false;
      }
      return true;
    }
    itens.forEach(function (it) {
      if (!it.el) return;
      it.el.style.whiteSpace = '';
      it.el.style.maxWidth = '';
      var w = it.el.offsetWidth, h = it.el.offsetHeight;
      it.w = w;
      it.h = h;
      var lado = it.parte.lado === 'esq' || it.parte.lado === 'dir' ? it.parte.lado : it.a[0] < z.x + z.w / 2 ? 'esq' : 'dir';
      it.lado = lado;
      var xLado = lado === 'esq' ? z.x : z.x + z.w - w;
      var xCentro = Math.max(z.x, Math.min(z.x + z.w - w, it.a[0] - w / 2));
      var cima = it.a[1] - h - 90, baixo = it.a[1] + 90;
      var pede = it.parte.lado === 'cima' ? -1 : it.parte.lado === 'baixo' ? 1 : 0;
      var cands = [];
      if (!pede) cands.push({ x: xLado, y: it.a[1] - h / 2, vertical: 0 });
      // Do lado, quebrado em duas linhas: cabe na faixa entre a borda da área e a parte.
      var faixa = lado === 'esq' ? it.a[0] - 60 - z.x : z.x + z.w - (it.a[0] + 60);
      // Só quebra quando nenhuma linha fica com uma palavra curta sozinha ("Vitamina / C").
      var palavras = it.texto.trim().split(/\s+/);
      var quebraBoa = palavras.length > 1 && palavras[0].length >= 3 && palavras[palavras.length - 1].length >= 4;
      if (!pede && faixa < w && faixa >= 180 && quebraBoa) {
        var cs = getComputedStyle(it.el);
        var quebra = Math.floor(faixa - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight));
        it.el.style.whiteSpace = 'normal';
        it.el.style.maxWidth = quebra + 'px';
        var wq = it.el.offsetWidth, hq = it.el.offsetHeight;
        var cabe = it.el.scrollWidth <= it.el.clientWidth + 1;
        it.el.style.whiteSpace = '';
        it.el.style.maxWidth = '';
        if (cabe) cands.push({ x: lado === 'esq' ? z.x : z.x + z.w - wq, y: it.a[1] - hq / 2, vertical: 0, w: wq, h: hq, quebra: quebra });
      }
      var ordemV = pede > 0 ? [1, -1] : [-1, 1];
      // Acima ou abaixo da parte: encostado na borda do lado, centrado, ou todo à esquerda/direita
      // da parte (a linha-guia chega pela ponta do rótulo).
      var prender = function (x) { return Math.max(z.x, Math.min(z.x + z.w - w, x)); };
      ordemV.forEach(function (vv) {
        [xLado, xCentro, prender(it.a[0] + 40 - w), prender(it.a[0] - 40)].forEach(function (x) { cands.push({ x: x, y: vv < 0 ? cima : baixo, vertical: vv }); });
      });
      var escolha = null;
      for (var k = 0; k < cands.length && !escolha; k++) {
        var c = cands[k];
        if (livre(c, { w: c.w || w, h: c.h || h })) escolha = c;
      }
      if (!escolha) {
        // Nada livre: do lado, abaixo do último rótulo que cruzaria (dentro da área).
        escolha = { x: xLado, y: it.a[1] - h / 2, vertical: 0 };
        postos.forEach(function (o) {
          if (escolha.x < o.x + o.w + FOLGA_ROTULO && escolha.x + w + FOLGA_ROTULO > o.x && escolha.y < o.y + o.h + FOLGA_ROTULO && escolha.y + h + FOLGA_ROTULO > o.y) escolha.y = o.y + o.h + FOLGA_ROTULO;
        });
        escolha.y = Math.max(S.y, Math.min(S.y + S.h - h, escolha.y));
      }
      if (escolha.quebra) {
        it.el.style.whiteSpace = 'normal';
        it.el.style.maxWidth = escolha.quebra + 'px';
        w = it.w = escolha.w;
        h = it.h = escolha.h;
      }
      it.x = escolha.x;
      it.y = escolha.y;
      it.vertical = escolha.vertical;
      postos.push({ x: it.x, y: it.y, w: w, h: h });
    });
    itens.forEach(function (it) {
      if (!it.el) return;
      it.el.style.left = Math.round(it.x) + 'px';
      it.el.style.top = Math.round(it.y) + 'px';
      // Linha: da borda do rótulo virada para a parte, um trecho reto e depois até a parte.
      var ax = it.a[0], ay = it.a[1];
      var sx, sy, mx, my;
      if (it.vertical) {
        sx = Math.max(it.x + 24, Math.min(it.x + it.w - 24, ax));
        sy = it.vertical < 0 ? it.y + it.h : it.y;
        mx = sx;
        my = sy + (it.vertical < 0 ? 18 : -18);
      } else {
        sx = it.lado === 'esq' ? it.x + it.w : it.x;
        sy = it.y + it.h / 2;
        mx = sx + (it.lado === 'esq' ? 28 : -28);
        my = sy;
      }
      var d = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' L' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' L' + ax.toFixed(1) + ' ' + ay.toFixed(1);
      it.linha.setAttribute('d', d);
      it.halo.setAttribute('d', d);
    });
  }
  posicionar();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(posicionar, function () {});

  itens.forEach(function (it, idx) {
    var t = it.t;
    // A parte acende no quadro da âncora (a marca).
    api.destacar(tl, it.nome, t);
    tl.set(it.ponto, { opacity: 1 }, t);
    tl.fromTo(it.ponto, { attr: { r: 2 } }, { attr: { r: 10 }, duration: 0.2, ease: 'back.out(2.4)', immediateRender: false }, t);
    tl.fromTo(it.anel, { opacity: 0.9, attr: { r: 12 } }, { opacity: 0, attr: { r: 46 }, duration: 0.6, ease: 'power2.out', immediateRender: false }, t);
    if (it.el) {
      tl.fromTo([it.halo, it.linha], { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out', immediateRender: false }, t);
      tl.set(it.el, { opacity: 1 }, t);
      var dx = it.vertical ? 0 : it.lado === 'esq' ? 24 : -24; // vem da linha: nunca passa da borda da zona
      var dy = it.vertical ? it.vertical * -20 : 0;
      tl.fromTo(it.el, { x: dx, y: dy, scale: 0.92 }, { x: 0, y: 0, scale: 1, duration: entrada, ease: eEntrada, immediateRender: false }, t);
      SE.entrarDesfocado(tl, it.el, t, entrada, eEntrada);
      // O rótulo anterior sai do acento (fica o atual em destaque).
      var prox = itens[idx + 1];
      if (prox && prox.t > t + 0.2) {
        tl.to(it.el, { backgroundColor: P.sup, color: P.tinta, duration: 0.2 }, prox.t);
        tl.to(it.linha, { stroke: P.tom(0.6), duration: 0.2 }, prox.t);
        tl.to(it.ponto, { fill: P.tom(0.6), duration: 0.2 }, prox.t);
      }
    }
  });

  // ---------------------------------------------------------------- saída
  if (!cheia) {
    var fimSaida = dur - Q;
    var inicioSaida = Math.max(M[M.length - 1] + 0.4, fimSaida - saida - Q);
    tl.fromTo(card.parentNode === raiz ? [card, desenho, linhas, camadaRotulos, cabeca, tituloEl, seloEl] : card, { opacity: 1 }, { opacity: 0, duration: Math.max(Q, fimSaida - inicioSaida), ease: eSaida, immediateRender: false }, inicioSaida);
  }
  return { marcas: M, itens: itens, api: api, area: A, desenho: S, escala: s };
};
