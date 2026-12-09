/* Explicação contínua (V19): a montagem do padrão de cena `explicacao-continua` (motion/cenas/).
 * Colado dentro do script da cena junto com base.js e as ilustrações das etapas, pelo
 * `seueditor cena criar` (o contrato não deixa a cena carregar arquivos de fora).
 *
 * Um painel fica fixo na área da cena e se transforma a cada etapa (uma frase da fala), sem sair
 * da tela. B.continua(cfg) lê `v.etapas` (JSON: [{ t, estado }], t = s desde o começo da cena, o
 * quadro da âncora da etapa) e aplica cada estado no quadro dele:
 *   ilustracao   troca o desenho (morph: o prédio "deita" e vira o mapa; o mapa mergulha no pino e
 *                vira a planta; nos outros pares, troca com escala). Persiste.
 *   opcoes       opções da ilustração (chave=valor, uma por linha), na etapa em que ela entra.
 *   titulo       cabeçalho persistente do painel ("" apaga). Persiste.
 *   selo         selo "ilustrativo" persistente (no canto de baixo da vista; "" apaga). Sem selo no
 *                plano, o da ilustração (mapa, planta e anatomia), como no V18.
 *   contador     { ate, de, casas_decimais, prefixo, sufixo, rotulo, detalhe, compacto, etiqueta, id }:
 *                o número conta de `de` até `ate` a partir do quadro da âncora. Sem `de`, parte do
 *                valor do contador da etapa anterior (mesma unidade), senão de ~20% do valor; nunca
 *                passa por zero. `compacto`: 710.000 → "710 mil", 1.100.000 → "1,1 mi". `etiqueta`:
 *                o número vai numa etiqueta de preço e o desenho recua. null apaga. Persiste enquanto
 *                a ilustração não muda.
 *   destacar     partes que acendem (persistem no desenho).
 *   rotulos      [{ parte, texto, detalhe }]: rótulo com linha-guia até a parte. Ficam enquanto a
 *                câmera e a ilustração não mudam.
 *   zoom         "parte" ou { parte, escala }: a câmera anda dentro da ilustração até a parte
 *                (viewBox do SVG, nítido em qualquer escala). null volta ao enquadramento inteiro.
 * Tudo vai para a timeline `cfg.tl` (pausada); nada depende de relógio.
 */
B.continua = function (cfg) {
  'use strict';
  var SE = cfg.SE, ID = cfg.ID, raiz = cfg.raiz, v = cfg.v, tl = cfg.tl;
  var FPS = 30, Q = 1 / FPS;
  var noQ = function (t) { return Math.round(t * FPS) / FPS; };
  var dur = Math.max(1, Number(v.duracao_s) || 8);
  var inicio = Number(v.inicio_s) || 0;
  var P = B.paleta(SE);
  var entrada = SE.segundos('--duracao-entrada', 0.26);
  var saida = SE.segundos('--duracao-saida', 0.16);
  var eEntrada = SE.easing('--easing-entrada', 'cubic-bezier(0.16, 1, 0.3, 1)');
  var ePadrao = SE.easing('--easing-padrao', 'cubic-bezier(0.65, 0, 0.35, 1)');
  var eSaida = SE.easing('--easing-saida', 'cubic-bezier(0.7, 0, 0.84, 0)');
  var MAX_ETAPAS = 8;

  // ---------------------------------------------------------------- etapas
  var brutas = [];
  try {
    brutas = typeof v.etapas === 'string' ? JSON.parse(v.etapas || '[]') : v.etapas || [];
  } catch (erro) {
    SE.qa.aviso({ instancia: ID, codigo: 'etapas-invalidas', mensagem: 'O parâmetro "etapas" da cena não é um JSON válido.' });
    brutas = [];
  }
  if (!Array.isArray(brutas)) brutas = [];
  if (brutas.length > MAX_ETAPAS) SE.qa.aviso({ instancia: ID, codigo: 'etapas-demais', mensagem: 'A cena tem ' + brutas.length + ' etapas; o máximo é ' + MAX_ETAPAS + '.' });
  var marcasDadas = SE.lista(v.marcas).map(Number);
  var E = [];
  var tAnt = -Q;
  brutas.slice(0, MAX_ETAPAS).forEach(function (x, i) {
    var estado = x && typeof x.estado === 'object' && x.estado ? x.estado : {};
    var t = isFinite(Number(x && x.t)) ? Number(x.t) : isFinite(marcasDadas[i]) ? marcasDadas[i] : (i * dur) / Math.max(1, brutas.length);
    t = noQ(Math.max(tAnt + Q, Math.min(dur - Q, Math.max(0, t))));
    E.push({ i: i, t: t, s: estado });
    tAnt = t;
  });
  E.forEach(function (e, i) { e.fim = i + 1 < E.length ? E[i + 1].t : dur; });

  function num(x, padrao) {
    var n = Number(String(x === undefined || x === null || x === '' ? padrao : x).replace(',', '.'));
    return isFinite(n) ? n : padrao;
  }
  function inicioContagem(de, ate, casas) {
    var unidade = Math.pow(10, -casas);
    if (ate === 0 || (de * ate > 0 && Math.abs(de) >= unidade / 2)) return de;
    var alvo = Math.abs(ate) * 0.2;
    var ordem = Math.pow(10, Math.floor(Math.log10(Math.max(alvo, unidade))));
    return Math.sign(ate) * Math.min(Math.abs(ate), Math.max(unidade, Math.floor(alvo / ordem) * ordem));
  }
  function chaveContador(c) {
    return c.id ? 'id:' + c.id : [c.prefixo, c.sufixo, c.rotulo, c.compacto ? 'c' : ''].join('|');
  }
  /** Contador do estado, resolvido: `de` explícito, o valor da etapa anterior (mesma unidade) ou ~20%. */
  function resolverContador(bruto, anterior) {
    var c = {
      ate: num(bruto.ate, 10),
      casas: Math.max(0, Math.min(2, Math.round(num(bruto.casas_decimais, 0)))),
      prefixo: bruto.prefixo ? String(bruto.prefixo) : '',
      sufixo: bruto.sufixo ? String(bruto.sufixo) : '',
      rotulo: bruto.rotulo ? String(bruto.rotulo) : '',
      detalhe: bruto.detalhe ? String(bruto.detalhe) : '',
      compacto: !!bruto.compacto,
      etiqueta: !!bruto.etiqueta,
      desenho: bruto.desenho !== false,
      id: bruto.id ? String(bruto.id) : '',
    };
    c.chave = chaveContador(c);
    var deDado = num(bruto.de, 0);
    if (deDado && deDado * c.ate > 0) c.de = deDado;
    else if (anterior && anterior.chave === c.chave && anterior.ate * c.ate > 0) c.de = anterior.ate;
    else c.de = inicioContagem(0, c.ate, c.compacto ? 0 : c.casas);
    c.encadeado = !!(anterior && anterior.chave === c.chave && c.de === anterior.ate);
    return c;
  }
  function formatar(c, x) {
    var neg = x < 0 ? '−' : '';
    var a = Math.abs(x);
    var pre = c.prefixo ? c.prefixo + ' ' : '';
    function br(n, casas) {
      var p = n.toFixed(casas).split('.');
      return p[0].replace(/\B(?=(\d{3})+(?!\d))/g, '.') + (casas ? ',' + p[1] : '');
    }
    if (c.compacto) {
      if (a >= 1e6) {
        var mi = a / 1e6;
        return neg + pre + br(mi, Math.abs(mi - Math.round(mi)) < 0.05 && mi >= 10 ? 0 : 1) + ' mi' + c.sufixo;
      }
      if (a >= 1e3) return neg + pre + br(Math.round(a / 1e3), 0) + ' mil' + c.sufixo;
      return neg + pre + br(Math.round(a), 0) + c.sufixo;
    }
    return neg + pre + br(a, c.casas) + c.sufixo;
  }

  // O estado corrente de cada etapa (o que persiste e o que muda).
  var cur = { il: null, titulo: '', selo: null, cont: null, zoom: null, opcoes: {} };
  var epoca = 0;
  E.forEach(function (e) {
    var s = e.s;
    var antes = { il: cur.il, cont: cur.cont, zoom: cur.zoom, titulo: cur.titulo, selo: cur.selo };
    if (s.ilustracao !== undefined) cur.il = s.ilustracao ? String(s.ilustracao) : null;
    var mudouIl = cur.il !== antes.il;
    if (mudouIl && s.opcoes !== undefined && cur.il) cur.opcoes[cur.il] = s.opcoes;
    if (s.titulo !== undefined) cur.titulo = String(s.titulo || '');
    if (s.selo !== undefined) cur.selo = s.selo === null ? null : String(s.selo);
    if (mudouIl) cur.zoom = null;
    if (s.zoom !== undefined) cur.zoom = s.zoom || null;
    var mudouZoom = JSON.stringify(cur.zoom) !== JSON.stringify(mudouIl ? null : antes.zoom) || (mudouIl && !!cur.zoom);
    if (s.contador !== undefined) cur.cont = s.contador ? resolverContador(s.contador, antes.cont) : null;
    else if (mudouIl) cur.cont = null;
    var novoCont = cur.cont !== antes.cont;
    var etiquetaNova = !!(cur.cont && cur.cont.etiqueta) && !(antes.cont && antes.cont.etiqueta && !mudouIl);
    if (mudouIl || mudouZoom || etiquetaNova) epoca++;
    e.r = {
      il: cur.il, ilAntes: antes.il, mudouIl: mudouIl,
      titulo: cur.titulo, mudouTitulo: cur.titulo !== antes.titulo,
      selo: cur.selo,
      cont: cur.cont, contAntes: antes.cont, novoCont: novoCont, etiquetaNova: etiquetaNova,
      zoom: cur.zoom, mudouZoom: mudouZoom,
      destacar: Array.isArray(s.destacar) ? s.destacar.map(String) : s.destacar ? [String(s.destacar)] : [],
      rotulos: Array.isArray(s.rotulos) ? s.rotulos.filter(function (r) { return r && r.texto; }) : [],
      epoca: epoca,
    };
  });

  // ---------------------------------------------------------------- painel
  var z = SE.zona(v.zona || 'area-livre', inicio) || SE.zona('terco-superior', inicio);
  var painel = document.getElementById(ID + '-painel');
  var tituloEl = document.getElementById(ID + '-titulo');
  var vista = document.getElementById(ID + '-vista');
  var linhas = document.getElementById(ID + '-linhas');
  var camadaRotulos = document.getElementById(ID + '-rotulos');
  var pilula = document.getElementById(ID + '-contador');
  var numEl = document.getElementById(ID + '-num');
  var unEl = document.getElementById(ID + '-un');
  var detEl = document.getElementById(ID + '-det');
  var etiqueta = document.getElementById(ID + '-etiqueta');
  var etqNum = document.getElementById(ID + '-etq-num');
  var etqDet = document.getElementById(ID + '-etq-det');
  var seloEl = document.getElementById(ID + '-selo');
  var PAD = 28;
  painel.style.left = z.x + 'px';
  painel.style.top = z.y + 'px';
  painel.style.width = z.w + 'px';
  painel.style.height = z.h + 'px';

  // Cabeçalho: o título mais longo da cena mede a fonte (o mesmo tamanho em todas as etapas).
  var titulos = E.map(function (e) { return e.r.titulo; }).filter(Boolean);
  var hCab = 0;
  if (titulos.length) {
    var maior = titulos.slice().sort(function (a, b) { return b.length - a.length; })[0];
    tituloEl.textContent = maior;
    tituloEl.style.left = PAD + 'px';
    tituloEl.style.top = PAD - 6 + 'px';
    tituloEl.style.width = z.w - 2 * PAD + 'px';
    SE.caber(tituloEl, z.w - 2 * PAD, null, 40);
    hCab = Math.ceil(tituloEl.offsetHeight) + 6;
    tituloEl.textContent = '';
  } else {
    tituloEl.style.display = 'none';
  }
  var V = { x: PAD, y: PAD + hCab, w: z.w - 2 * PAD, h: z.h - 2 * PAD - hCab };
  vista.style.left = V.x + 'px';
  vista.style.top = V.y + 'px';
  vista.style.width = V.w + 'px';
  vista.style.height = V.h + 'px';
  linhas.setAttribute('width', V.w);
  linhas.setAttribute('height', V.h);
  linhas.setAttribute('viewBox', '0 0 ' + V.w + ' ' + V.h);

  // ---------------------------------------------------------------- ilustrações
  // Enquadramento padrão de cada desenho na vista (centro e aproximação sobre o "caber inteiro").
  var CAMERA_PADRAO = {
    predio: { cx: 420, cy: 600, k: 1.3 },
    mapa: { cx: 400, cy: 560, k: 1.25 },
    planta: { k: 0.96, dy: 0.04 },
    'rosto-anatomia': { cx: 350, cy: 430, k: 1.05 },
  };
  var inst = {};
  var ordemInst = [];
  // O que cada desenho precisa saber ao nascer: as partes pedidas e o contador (de, ate).
  E.forEach(function (e) {
    var id = e.r.il;
    if (!id) return;
    var x = inst[id] || (inst[id] = { id: id, partes: [], contadores: [] });
    if (ordemInst.indexOf(id) < 0) ordemInst.push(id);
    e.r.destacar.forEach(function (n) { x.partes.push(n); });
    e.r.rotulos.forEach(function (r) { if (r.parte) x.partes.push(String(r.parte)); });
    var zp = e.r.zoom && (typeof e.r.zoom === 'string' ? e.r.zoom : e.r.zoom.parte);
    if (zp) x.partes.push(String(zp));
    if (e.r.cont && e.r.novoCont && !e.r.cont.etiqueta && e.r.cont.desenho) x.contadores.push(e.r.cont);
  });

  var rend = B.render();
  var faltando = [];
  ordemInst.forEach(function (id) {
    var x = inst[id];
    var def = B.obter(id);
    if (!def) {
      faltando.push(id);
      delete inst[id];
      return;
    }
    var vb = def.vb.length === 4 ? def.vb : [0, 0, def.vb[0], def.vb[1]];
    var s0 = Math.min(V.w / vb[2], V.h / vb[3]);
    var pad = CAMERA_PADRAO[id] || {};
    x.def = def;
    x.vb = vb;
    x.s0 = s0;
    x.camPadrao = { cx: pad.cx !== undefined ? pad.cx : vb[0] + vb[2] / 2, cy: (pad.cy !== undefined ? pad.cy : vb[1] + vb[3] / 2) - (pad.dy || 0) * vb[3], k: pad.k || 1 };
    var wrap = document.createElement('div');
    wrap.className = 'ilustracao';
    wrap.setAttribute('data-ilustracao', id);
    vista.insertBefore(wrap, linhas);
    var svg = B.el('svg', { class: 'desenho', width: V.w, height: V.h, preserveAspectRatio: 'none', 'data-qa-caixa': 'ilustracao' }, wrap);
    var defs = B.el('defs', { 'data-id': ID + '-' + id }, svg);
    var g = B.el('g', null, svg);
    x.wrap = wrap;
    x.svg = svg;
    x.textos = [];
    var contador = x.contadores.length > 0;
    var de = contador ? x.contadores[0].de : 0;
    var ate = contador ? Math.max.apply(null, x.contadores.map(function (c) { return c.ate; })) : 0;
    var opcoesTxt = cur.opcoes[id];
    if (opcoesTxt && typeof opcoesTxt === 'object') opcoesTxt = Object.keys(opcoesTxt).map(function (k) { return k + '=' + (Array.isArray(opcoesTxt[k]) ? opcoesTxt[k].join(';') : opcoesTxt[k]); }).join('\n');
    x.api = def.criar({
      g: g, defs: defs, cor: P, op: B.opcoes(opcoesTxt, def.opcoes || {}), contador: contador, de: de, ate: ate, SE: SE, escala: s0, partes: x.partes,
      texto: function (p, conteudo, angulo) {
        var d = document.createElement('div');
        d.className = 'texto-desenho';
        d.textContent = conteudo;
        d.style.rotate = (angulo || 0).toFixed(2) + 'deg';
        wrap.appendChild(d);
        x.textos.push({ el: d, p: p, n: String(conteudo).length });
        return d;
      },
    });
    // V21: o render do estilo acaba cada desenho, como na cena de uma ilustração (cena.js). `ID` é a raiz
    // (seletores CSS dos rótulos); `idDesenho` separa os ids de filtro de cada desenho da mesma cena.
    if (rend && rend.desenho) rend.desenho({ svg: svg, desenho: svg, g: g, defs: defs, raiz: raiz, fundo: null, svgFundo: null, linhas: linhas, ID: ID, idDesenho: ID + '-' + id, SE: SE, P: P, cor: P, cheia: false, escala: s0, vb: vb });
    tl.set(wrap, { opacity: 0 }, 0);
  });
  if (faltando.length) SE.qa.aviso({ instancia: ID, codigo: 'sem-ilustracao', mensagem: 'A cena não tem o código da ilustração ' + faltando.join(', ') + ': crie com `seueditor cena criar <projeto> <evento>`.' });

  function camera(x, zoom) {
    var c = { cx: x.camPadrao.cx, cy: x.camPadrao.cy, k: x.camPadrao.k };
    if (zoom) {
      var nome = typeof zoom === 'string' ? zoom : zoom.parte;
      var p = nome && x.api.parte(nome);
      if (p) {
        c.cx = p.ponto[0];
        c.cy = p.ponto[1];
        c.k = Math.max(1, num(typeof zoom === 'object' ? zoom.escala : 0, 2.2));
      } else {
        SE.qa.aviso({ instancia: ID, codigo: 'parte-desconhecida', mensagem: 'A ilustração ' + x.id + ' não tem a parte "' + nome + '" para o zoom.' });
      }
    }
    var S = x.s0 * c.k;
    var w = V.w / S, h = V.h / S;
    return { cx: c.cx, cy: c.cy, k: c.k, S: S, x0: c.cx - w / 2, y0: c.cy - h / 2, w: w, h: h };
  }
  function vbTexto(c) { return [c.x0, c.y0, c.w, c.h].map(function (n) { return n.toFixed(2); }).join(' '); }
  function naVista(c, p) { return [(p[0] - c.x0) * c.S, (p[1] - c.y0) * c.S]; }
  function posTexto(c, t) {
    var a = naVista(c, t.p);
    var meia = Math.min(V.w / 2 - 8, t.n * 30 * 0.3);
    return { left: Math.max(meia + 8, Math.min(V.w - meia - 8, a[0])), top: Math.max(26, Math.min(V.h - 26, a[1])) };
  }
  function aplicarCamera(x, c, t, d) {
    if (d > 0) tl.to(x.svg, { attr: { viewBox: vbTexto(c) }, duration: d, ease: ePadrao }, t);
    else tl.set(x.svg, { attr: { viewBox: vbTexto(c) } }, t);
    x.textos.forEach(function (tx) {
      var p = posTexto(c, tx);
      if (d > 0) tl.to(tx.el, { left: p.left, top: p.top, duration: d, ease: ePadrao }, t);
      else tl.set(tx.el, { left: p.left, top: p.top }, t);
    });
    x.cam = c;
  }
  // Estado inicial de cada desenho: a câmera da primeira etapa em que ele aparece.
  Object.keys(inst).forEach(function (id) {
    var x = inst[id];
    var prim = E.filter(function (e) { return e.r.il === id; })[0];
    var c = camera(x, prim ? prim.r.zoom : null);
    x.svg.setAttribute('viewBox', vbTexto(c));
    x.textos.forEach(function (tx) {
      var p = posTexto(c, tx);
      tx.el.style.left = p.left + 'px';
      tx.el.style.top = p.top + 'px';
    });
    x.cam = c;
  });

  // ---------------------------------------------------------------- selo
  function textoSelo(e) {
    var modo = String(v.ilustrativo || 'auto').toLowerCase();
    if (modo === 'nao' || modo === 'não') return '';
    if (e.r.selo !== null && e.r.selo !== undefined) return e.r.selo;
    var x = e.r.il && inst[e.r.il];
    if (x && (x.def.ilustrativo || modo === 'sim')) return x.def.selo || 'Imagem ilustrativa';
    return '';
  }
  var selos = E.map(textoSelo);
  if (selos.some(Boolean)) {
    seloEl.textContent = selos.slice().sort(function (a, b) { return b.length - a.length; })[0];
    seloEl.style.left = '14px';
    seloEl.style.bottom = '14px';
    seloEl.textContent = '';
  } else {
    seloEl.style.display = 'none';
  }

  // ---------------------------------------------------------------- contador (pílula) e etiqueta
  var contadores = E.filter(function (e) { return e.r.cont && e.r.novoCont; }).map(function (e) { return e.r.cont; });
  var pilulas = contadores.filter(function (c) { return !c.etiqueta; });
  var etiquetas = contadores.filter(function (c) { return c.etiqueta; });
  var maiorTexto = function (lista) {
    return lista.map(function (c) { return [formatar(c, c.ate), formatar(c, c.de)]; }).reduce(function (a, b) { return a.concat(b); }, []).sort(function (a, b) { return b.length - a.length; })[0] || '';
  };
  if (pilulas.length) {
    numEl.textContent = maiorTexto(pilulas);
    unEl.textContent = pilulas.map(function (c) { return c.rotulo; }).sort(function (a, b) { return b.length - a.length; })[0] || '';
    detEl.textContent = pilulas.map(function (c) { return c.detalhe; }).sort(function (a, b) { return b.length - a.length; })[0] || '';
    SE.caber(numEl, V.w * 0.5, null, 56);
  } else {
    pilula.style.display = 'none';
  }
  pilula.style.right = '14px';
  pilula.style.top = '14px';
  if (etiquetas.length) {
    etqNum.textContent = maiorTexto(etiquetas);
    SE.caber(etqNum, Math.min(V.w * 0.8, 600) - 90, null, 56);
    etqDet.textContent = etiquetas.map(function (c) { return c.detalhe; }).sort(function (a, b) { return b.length - a.length; })[0] || '';
  } else {
    etiqueta.style.display = 'none';
  }
  function montarEtiqueta() {
    // A etiqueta: um card na cor de acento com o recorte do furo e o barbante até o topo da vista.
    var w = Math.min(V.w * 0.8, Math.max(380, etqNum.offsetWidth + 150));
    var h = Math.max(200, etqNum.offsetHeight + (etqDet.textContent ? etqDet.offsetHeight : 0) + 60);
    var x0 = (V.w - w) / 2, y0 = Math.max(70, (V.h - h) / 2 + 20);
    etiqueta.style.left = x0 + 'px';
    etiqueta.style.top = y0 + 'px';
    etiqueta.style.width = w + 'px';
    etiqueta.style.height = h + 'px';
    var forma = document.getElementById(ID + '-etq-forma');
    forma.setAttribute('width', w + 4);
    forma.setAttribute('height', h + 4 + y0);
    forma.setAttribute('viewBox', '-2 ' + (-y0 - 2) + ' ' + (w + 4) + ' ' + (h + 4 + y0));
    forma.style.top = -y0 - 2 + 'px';
    var bico = 70, furoX = 38, furoY = h / 2;
    var d = 'M' + bico + ' 0 L' + w + ' 0 L' + w + ' ' + h + ' L' + bico + ' ' + h + ' L0 ' + h / 2 + ' Z';
    var corpo = document.getElementById(ID + '-etq-corpo');
    corpo.setAttribute('d', d);
    corpo.setAttribute('fill', P.acento);
    // O QA de contraste lê o fundo pintado no SVG (o texto fica sobre a etiqueta, não sobre o painel).
    document.getElementById(ID + '-etq-texto').setAttribute('data-qa-fundo-cor', P.acento);
    corpo.setAttribute('stroke', P.sobreAcento);
    var furo = document.getElementById(ID + '-etq-furo');
    furo.setAttribute('fill', P.sup);
    furo.setAttribute('stroke', P.sobreAcento);
    furo.setAttribute('cx', furoX);
    furo.setAttribute('cy', furoY);
    var fio = document.getElementById(ID + '-etq-fio');
    fio.setAttribute('stroke', P.suave);
    fio.setAttribute('d', 'M' + furoX + ' ' + furoY + ' C ' + (furoX - 30) + ' ' + (furoY - 60) + ', ' + (w * 0.3) + ' ' + (-y0 * 0.6) + ', ' + w * 0.42 + ' ' + -y0);
    var texto = document.getElementById(ID + '-etq-texto');
    texto.style.left = bico + 'px';
    texto.style.width = w - bico - 20 + 'px';
    texto.style.top = '0px';
    texto.style.height = h + 'px';
    return { x: x0, y: y0, w: w, h: h, furo: [x0 + furoX, y0 + furoY] };
  }
  var caixaEtiqueta = etiquetas.length ? montarEtiqueta() : null;

  // ---------------------------------------------------------------- rótulos
  // Um rótulo por item de `rotulos`; a "época" (mesma ilustração e mesma câmera) decide quem fica junto.
  var itens = [];
  E.forEach(function (e) {
    var x = e.r.il && inst[e.r.il];
    e.r.rotulos.forEach(function (r, k) {
      var p = x && r.parte ? x.api.parte(String(r.parte)) : null;
      if (x && r.parte && !p) SE.qa.aviso({ instancia: ID, codigo: 'parte-desconhecida', mensagem: 'A ilustração ' + x.id + ' não tem a parte "' + r.parte + '".' });
      var it = { etapa: e, k: k, texto: String(r.texto), detalhe: r.detalhe ? String(r.detalhe) : '', parte: p, x: x, epoca: e.r.epoca };
      var el = document.createElement('div');
      el.className = 'rotulo';
      el.id = ID + '-rotulo' + e.i + '-' + k;
      el.setAttribute('data-qa-caixa', 'rotulo');
      var pr = document.createElement('div');
      pr.className = 'principal';
      pr.textContent = it.texto;
      el.appendChild(pr);
      if (it.detalhe) {
        var dt = document.createElement('div');
        dt.className = 'detalhe';
        dt.textContent = it.detalhe;
        el.appendChild(dt);
      }
      camadaRotulos.appendChild(el);
      it.el = el;
      if (p) {
        it.halo = B.el('path', { fill: 'none', stroke: P.sup, 'stroke-width': 11, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', opacity: 0.85 }, linhas);
        it.linha = B.el('path', { fill: 'none', stroke: P.acento, 'stroke-width': 4.5, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, linhas);
        B.traco100([it.halo, it.linha]);
        it.ponto = B.el('circle', { r: 10, fill: P.acento, stroke: P.sup, 'stroke-width': 4, opacity: 0 }, linhas);
      }
      itens.push(it);
    });
  });
  // A câmera de cada etapa (para pôr o rótulo no ponto certo depois do zoom).
  var camEtapa = {};
  (function () {
    var porIl = {};
    E.forEach(function (e) {
      var x = e.r.il && inst[e.r.il];
      if (!x) return;
      if (e.r.mudouIl || e.r.mudouZoom || !porIl[x.id]) porIl[x.id] = camera(x, e.r.zoom);
      camEtapa[e.i] = porIl[x.id];
    });
  })();

  var FOLGA = 14, BORDA = 14;
  function posicionarRotulos() {
    var obstaculosFixos = [];
    if (pilulas.length && pilula.style.display !== 'none') obstaculosFixos.push({ x: V.w - 14 - pilula.offsetWidth, y: 14, w: pilula.offsetWidth, h: pilula.offsetHeight, contador: true });
    if (seloEl.style.display !== 'none') obstaculosFixos.push({ x: 14, y: V.h - 14 - seloEl.offsetHeight, w: Math.max(seloEl.offsetWidth, 280), h: seloEl.offsetHeight });
    var epocas = {};
    itens.forEach(function (it) { (epocas[it.epoca] = epocas[it.epoca] || []).push(it); });
    Object.keys(epocas).forEach(function (ep) {
      var lista = epocas[ep];
      var postos = [];
      var pontos = lista.filter(function (it) { return it.parte; }).map(function (it) { return naVista(camEtapa[it.etapa.i], it.parte.ponto); });
      // O contador só é obstáculo se está na tela nesta época.
      var obst = obstaculosFixos.filter(function (o) { return !o.contador || lista.some(function (it) { return it.etapa.r.cont && !it.etapa.r.cont.etiqueta; }); });
      if (caixaEtiqueta && lista.some(function (it) { return it.etapa.r.cont && it.etapa.r.cont.etiqueta; })) obst.push(caixaEtiqueta);
      function livre(c, w, h) {
        if (c.x < BORDA || c.x + w > V.w - BORDA || c.y < BORDA || c.y + h > V.h - BORDA) return false;
        var todos = postos.concat(obst);
        for (var k = 0; k < todos.length; k++) {
          var o = todos[k];
          if (c.x < o.x + o.w + FOLGA && c.x + w + FOLGA > o.x && c.y < o.y + o.h + FOLGA && c.y + h + FOLGA > o.y) return false;
        }
        for (var q = 0; q < pontos.length; q++) {
          var p = pontos[q];
          if (p[0] > c.x - 18 && p[0] < c.x + w + 18 && p[1] > c.y - 18 && p[1] < c.y + h + 18) return false;
        }
        return true;
      }
      lista.forEach(function (it) {
        var w = it.el.offsetWidth, h = it.el.offsetHeight;
        it.w = w;
        it.h = h;
        if (!it.parte) {
          // Sem parte: no pé da vista, centrado.
          it.px = (V.w - w) / 2;
          it.py = V.h - BORDA - h - (seloEl.style.display !== 'none' ? seloEl.offsetHeight + 10 : 0);
          it.vertical = 0;
          postos.push({ x: it.px, y: it.py, w: w, h: h });
          return;
        }
        var a = naVista(camEtapa[it.etapa.i], it.parte.ponto);
        it.a = a;
        var lado = it.parte.lado === 'esq' || it.parte.lado === 'dir' ? it.parte.lado : a[0] < V.w / 2 ? 'esq' : 'dir';
        // O lado da parte vira o lado da tela em que ela cai (o zoom pode trocar).
        if (a[0] < V.w * 0.3) lado = 'esq';
        if (a[0] > V.w * 0.7) lado = 'dir';
        var cands = [];
        var dist = 70;
        var xEsq = Math.max(BORDA, a[0] - dist - w), xDir = Math.min(V.w - BORDA - w, a[0] + dist);
        var ladoPrim = lado === 'esq' ? xEsq : xDir, ladoSeg = lado === 'esq' ? xDir : xEsq;
        var pede = it.parte.lado === 'cima' ? -1 : it.parte.lado === 'baixo' ? 1 : 0;
        var cima = a[1] - h - 80, baixo = a[1] + 80;
        var centro = Math.max(BORDA, Math.min(V.w - BORDA - w, a[0] - w / 2));
        if (!pede) {
          cands.push({ x: ladoPrim, y: a[1] - h / 2, v: 0 });
          cands.push({ x: ladoSeg, y: a[1] - h / 2, v: 0 });
        }
        (pede > 0 ? [1, -1] : [-1, 1]).forEach(function (vv) {
          [centro, ladoPrim, ladoSeg].forEach(function (xx) { cands.push({ x: xx, y: vv < 0 ? cima : baixo, v: vv }); });
        });
        // Mais longe (a vista pode estar cheia perto da parte).
        [-1, 1].forEach(function (vv) {
          [centro, BORDA, V.w - BORDA - w].forEach(function (xx) { cands.push({ x: xx, y: vv < 0 ? a[1] - h - 150 : a[1] + 150, v: vv }); });
        });
        var escolha = null;
        for (var k = 0; k < cands.length && !escolha; k++) if (livre(cands[k], w, h)) escolha = cands[k];
        if (!escolha) {
          // Nada livre: varre a vista de cima para baixo pela primeira posição sem cruzar ninguém.
          for (var yy = BORDA; yy + h <= V.h - BORDA && !escolha; yy += 12) {
            [ladoPrim, centro, ladoSeg].forEach(function (xx) { if (!escolha && livre({ x: xx, y: yy }, w, h)) escolha = { x: xx, y: yy, v: yy + h < a[1] ? -1 : yy > a[1] ? 1 : 0 }; });
          }
        }
        if (!escolha) escolha = { x: ladoPrim, y: Math.max(BORDA, Math.min(V.h - BORDA - h, a[1] - h / 2)), v: 0 };
        it.px = escolha.x;
        it.py = escolha.y;
        it.vertical = escolha.v;
        postos.push({ x: it.px, y: it.py, w: w, h: h });
      });
    });
    itens.forEach(function (it) {
      it.el.style.left = Math.round(it.px) + 'px';
      it.el.style.top = Math.round(it.py) + 'px';
      if (!it.parte) return;
      var ax = it.a[0], ay = it.a[1];
      var sx, sy, mx, my;
      if (it.vertical) {
        sx = Math.max(it.px + 24, Math.min(it.px + it.w - 24, ax));
        sy = it.vertical < 0 ? it.py + it.h : it.py;
        mx = sx;
        my = sy + (it.vertical < 0 ? 16 : -16);
      } else {
        var direita = it.px > ax;
        sx = direita ? it.px : it.px + it.w;
        sy = it.py + it.h / 2;
        mx = sx + (direita ? -24 : 24);
        my = sy;
      }
      var d = 'M' + sx.toFixed(1) + ' ' + sy.toFixed(1) + ' L' + mx.toFixed(1) + ' ' + my.toFixed(1) + ' L' + ax.toFixed(1) + ' ' + ay.toFixed(1);
      it.linha.setAttribute('d', d);
      it.halo.setAttribute('d', d);
      it.ponto.setAttribute('cx', ax.toFixed(1));
      it.ponto.setAttribute('cy', ay.toFixed(1));
    });
  }
  posicionarRotulos();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { if (caixaEtiqueta) caixaEtiqueta = montarEtiqueta(); posicionarRotulos(); }, function () {});

  // ---------------------------------------------------------------- tempos
  // Entrada do painel (o card do estilo) e saída no fim.
  tl.set(painel, { opacity: 1 }, 0);
  tl.fromTo(painel, { y: 50, scale: 0.95 }, { y: 0, scale: 1, duration: entrada, ease: eEntrada, immediateRender: false }, 0);
  tl.set([pilula, etiqueta, seloEl, tituloEl], { opacity: 0 }, 0);
  itens.forEach(function (it) {
    tl.set(it.el, { opacity: 0 }, 0);
    if (it.parte) tl.set(it.ponto, { opacity: 0 }, 0);
  });

  var DCAM = 0.6;
  var ilAtual = null;
  var contAtual = null;
  var etiquetaNaTela = false;
  var seloAtual = '';
  var tituloAtual = '';
  E.forEach(function (e, idx) {
    var t = e.t;
    var r = e.r;
    // A etapa corrente (QA e testes: o estado muda no quadro da âncora).
    tl.set(painel, { attr: { 'data-etapa': String(e.i + 1) } }, t);

    // Título (cabeçalho persistente).
    if (r.mudouTitulo) {
      if (tituloAtual) tl.to(tituloEl, { opacity: 0, duration: 0.12, ease: eSaida }, t);
      var tt = tituloAtual ? t + 0.12 : t;
      tl.set(tituloEl, { textContent: r.titulo }, tt);
      if (r.titulo) {
        tl.fromTo(tituloEl, { opacity: 0, y: 16 }, { opacity: 1, y: 0, duration: entrada, ease: eEntrada, immediateRender: false }, tt);
        SE.entrarDesfocado(tl, tituloEl, tt, entrada, eEntrada);
      }
      tituloAtual = r.titulo;
    }

    // Ilustração: entra, ou o desenho anterior vira o novo (morph).
    var x = r.il && inst[r.il];
    var antes = ilAtual && inst[ilAtual];
    var tEntra = t;
    if (r.mudouIl) {
      if (antes && antes !== x) {
        if (etiquetaNaTela) {
          tl.to(etiqueta, { opacity: 0, duration: 0.2, ease: eSaida }, t);
          etiquetaNaTela = false;
        }
        var par = antes.id + '>' + (x ? x.id : '');
        var d = 0.5;
        if (par === 'predio>mapa') {
          // O prédio "deita" no chão e o mapa se abre dele (a câmera vira para cima).
          tl.to(antes.wrap, { scaleY: 0.06, opacity: 0, duration: d * 0.8, ease: 'power1.in', transformOrigin: '50% 92%' }, t);
          tEntra = t + d * 0.45;
          if (x) {
            tl.set(x.wrap, { opacity: 1 }, tEntra);
            tl.fromTo(x.wrap, { scaleY: 0.06, transformOrigin: '50% 92%' }, { scaleY: 1, duration: d, ease: eEntrada, immediateRender: false }, tEntra);
          }
        } else if (par === 'mapa>planta' || antes.id === 'mapa') {
          // O mapa mergulha no pino (a câmera entra no endereço) e a planta nasce dele.
          var foco = antes.api.parte('pino') || { ponto: [antes.cam.cx, antes.cam.cy] };
          var mergulho = { cx: foco.ponto[0], cy: foco.ponto[1], k: antes.cam.k * 3.2 };
          var S = antes.s0 * mergulho.k;
          var cm = { x0: mergulho.cx - V.w / S / 2, y0: mergulho.cy - V.h / S / 2, w: V.w / S, h: V.h / S };
          tl.to(antes.svg, { attr: { viewBox: vbTexto(cm) }, duration: d, ease: 'power1.in' }, t);
          tl.to(antes.textos.map(function (tx) { return tx.el; }), { opacity: 0, duration: 0.15 }, t);
          tl.to(antes.wrap, { opacity: 0, duration: d * 0.5, ease: 'none' }, t + d * 0.5);
          tEntra = t + d * 0.5;
          if (x) {
            tl.set(x.wrap, { opacity: 1 }, tEntra);
            tl.fromTo(x.wrap, { scale: 0.55, transformOrigin: '50% 50%' }, { scale: 1, duration: d + 0.1, ease: eEntrada, immediateRender: false }, tEntra);
          }
        } else {
          tl.to(antes.wrap, { scale: 0.9, opacity: 0, duration: d * 0.7, ease: eSaida, transformOrigin: '50% 50%' }, t);
          tEntra = t + d * 0.35;
          if (x) {
            tl.set(x.wrap, { opacity: 1 }, tEntra);
            tl.fromTo(x.wrap, { scale: 1.08, transformOrigin: '50% 50%' }, { scale: 1, duration: d, ease: eEntrada, immediateRender: false }, tEntra);
          }
        }
      } else if (x) {
        tl.set(x.wrap, { opacity: 1 }, t);
      }
      if (x) {
        if (antes && antes !== x && tEntra >= Q) tl.set(x.wrap, { scale: 1, x: 0, y: 0 }, tEntra - Q);
        aplicarCamera(x, camEtapa[e.i], tEntra, 0);
        x.api.entrar(tl, tEntra + 0.02, Math.max(0.5, Math.min(0.9, (e.fim - tEntra) * 0.6)));
        if (x.api.vida) {
          var fimVida = dur;
          for (var j = idx + 1; j < E.length; j++) if (E[j].r.il !== r.il) { fimVida = E[j].t + 0.6; break; }
          x.api.vida(tl, tEntra, Math.min(dur, fimVida));
        }
      }
      ilAtual = r.il;
    } else if (x && r.mudouZoom) {
      aplicarCamera(x, camEtapa[e.i], t, DCAM);
    }

    // Rótulos da época anterior saem quando a época muda.
    var epAnt = idx > 0 ? E[idx - 1].r.epoca : -1;
    if (r.epoca !== epAnt) {
      itens.filter(function (it) { return it.epoca === epAnt; }).forEach(function (it) {
        tl.to(it.el, { opacity: 0, duration: 0.18, ease: eSaida }, t);
        if (it.parte) tl.to([it.linha, it.halo, it.ponto], { opacity: 0, duration: 0.18 }, t);
      });
    }

    // Contador.
    if (r.novoCont || (r.cont && r.etiquetaNova)) {
      var c = r.cont;
      var eraPilula = contAtual && !contAtual.etiqueta;
      if (!c || c.etiqueta) {
        if (eraPilula) tl.to(pilula, { opacity: 0, y: -10, duration: 0.18, ease: eSaida }, t);
      }
      if (c && !c.etiqueta) {
        var mesmaUnidade = eraPilula && contAtual.chave === c.chave && !r.mudouIl;
        if (!mesmaUnidade) {
          if (eraPilula) tl.to(pilula, { opacity: 0, duration: 0.1 }, t);
          tl.set(unEl, { textContent: c.rotulo, display: c.rotulo ? 'block' : 'none' }, t + (eraPilula ? 0.1 : 0));
          tl.set(detEl, { textContent: c.detalhe, display: c.detalhe ? 'block' : 'none' }, t + (eraPilula ? 0.1 : 0));
          tl.set(numEl, { textContent: formatar(c, c.de), color: P.tinta }, t + (eraPilula ? 0.1 : 0));
          tl.fromTo(pilula, { opacity: 0, y: -12 }, { opacity: 1, y: 0, duration: entrada, ease: eEntrada, immediateRender: false }, t + (eraPilula ? 0.1 : 0));
        }
        // Com desenho novo na etapa, a contagem espera ele entrar (o número muda junto com o desenho).
        contar(c, numEl, r.mudouIl && x ? noQ(Math.max(t, tEntra + 0.25)) : t, e.fim, x && c.desenho && x.api.contar ? x : null);
      }
      if (c && c.etiqueta) {
        // A etiqueta de preço entra pendurada e o desenho recua para trás dela.
        if (x) tl.to(x.wrap, { scale: 0.72, opacity: 0.2, duration: 0.45, ease: ePadrao, transformOrigin: '50% 60%' }, t);
        if (x) tl.to(x.textos.map(function (tx) { return tx.el; }), { opacity: 0, duration: 0.2 }, t);
        tl.set(etqDet, { textContent: c.detalhe, display: c.detalhe ? 'block' : 'none' }, t);
        tl.set(etqNum, { textContent: formatar(c, c.de) }, t);
        if (!etiquetaNaTela) {
          tl.set(etiqueta, { opacity: 1 }, t);
          tl.fromTo(etiqueta, { rotation: -14, y: -60, transformOrigin: '42% 0%' }, { rotation: 0, y: 0, duration: 0.7, ease: 'back.out(2.2)', immediateRender: false }, t);
          etiquetaNaTela = true;
        }
        contar(c, etqNum, t + 0.25, e.fim, null);
      }
      contAtual = c;
    }

    // Partes acesas (persistem) e rótulos desta etapa.
    if (x) {
      var acesas = r.destacar.slice();
      r.rotulos.forEach(function (rr) { if (rr.parte && acesas.indexOf(String(rr.parte)) < 0) acesas.push(String(rr.parte)); });
      var tParte = r.mudouIl ? Math.max(t, tEntra + 0.35) : t;
      acesas.forEach(function (nome, k) { x.api.destacar(tl, nome, tParte + k * 0.12); });
    }
    var tRot = r.mudouZoom || r.mudouIl ? Math.max(t, (r.mudouIl ? tEntra + 0.35 : t + DCAM * 0.6)) : t;
    itens.filter(function (it) { return it.etapa === e; }).forEach(function (it, k) {
      var tr = noQ(tRot + k * 0.15);
      tl.set(it.el, { opacity: 1 }, tr);
      var dx = it.vertical ? 0 : it.px > (it.a ? it.a[0] : 0) ? -20 : 20;
      tl.fromTo(it.el, { x: dx, y: it.vertical ? it.vertical * -16 : 0, scale: 0.92 }, { x: 0, y: 0, scale: 1, duration: entrada, ease: eEntrada, immediateRender: false }, tr);
      SE.entrarDesfocado(tl, it.el, tr, entrada, eEntrada);
      if (it.parte) {
        tl.set([it.linha, it.halo], { opacity: 1 }, tr);
        tl.fromTo([it.halo, it.linha], { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: 0.24, ease: 'power2.out', immediateRender: false }, tr);
        tl.set(it.ponto, { opacity: 1 }, tr);
        tl.fromTo(it.ponto, { attr: { r: 2 } }, { attr: { r: 10 }, duration: 0.2, ease: 'back.out(2.4)', immediateRender: false }, tr);
      }
      // O rótulo anterior da mesma época sai do acento (fica o atual em destaque).
      itens.filter(function (o) { return o.epoca === it.epoca && o.etapa.i < e.i; }).forEach(function (o) {
        tl.to(o.el, { backgroundColor: P.sup, color: P.tinta, duration: 0.2 }, tr);
        if (o.parte) {
          tl.to(o.linha, { stroke: P.tom(0.6), duration: 0.2 }, tr);
          tl.to(o.ponto, { fill: P.tom(0.6), duration: 0.2 }, tr);
        }
      });
    });

    // Selo (persistente; muda com a ilustração se não for do plano).
    var sel = selos[idx];
    if (sel !== seloAtual) {
      if (seloAtual) tl.to(seloEl, { opacity: 0, duration: 0.12 }, t);
      if (sel) {
        tl.set(seloEl, { textContent: sel }, t + (seloAtual ? 0.12 : 0));
        tl.fromTo(seloEl, { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.3, ease: eEntrada, immediateRender: false }, t + (seloAtual ? 0.12 : 0.25));
      }
      seloAtual = sel;
    }
  });

  function contar(c, alvo, ta, fimEtapa, desenho) {
    var tb = noQ(ta + Math.max(0.5, Math.min(1.6, (fimEtapa - ta) * 0.55)));
    tb = Math.min(tb, noQ(dur - Q));
    if (tb <= ta) tb = ta + Q;
    var de = c.de, ate = c.ate;
    var inteiro = !c.compacto && c.casas === 0 && Math.abs(ate - de) <= 40 && Math.round(de) === de && Math.round(ate) === ate;
    var passos = [];
    if (inteiro) {
      var n = Math.max(1, Math.abs(ate - de));
      for (var k = 1; k <= n; k++) passos.push({ t: noQ(ta + ((tb - ta) * (k - 1)) / Math.max(1, n - 1 || 1)), v: de + Math.sign(ate - de) * k });
      if (n === 1) passos[0].t = ta;
    } else {
      var nq = Math.max(2, Math.round((tb - ta) / Q));
      for (var q = 1; q <= nq; q++) passos.push({ t: noQ(ta + q * Q), v: q === nq ? ate : de + (ate - de) * ePadrao(q / nq) });
    }
    if (alvo === numEl) tl.set(alvo, { color: P.acento }, ta);
    passos.forEach(function (p) {
      tl.set(alvo, { textContent: formatar(c, p.v) }, p.t);
      if (inteiro) tl.fromTo(alvo, { scale: 1.1 }, { scale: 1, duration: 0.14, ease: 'power2.out', immediateRender: false }, p.t);
    });
    if (desenho) desenho.api.contar(tl, inteiro ? passos : passos.filter(function (p, i) { return i % 3 === 2 || i === passos.length - 1; }));
  }

  // ---------------------------------------------------------------- saída
  var fimSaida = dur - Q;
  var inicioSaida = Math.max(E.length ? E[E.length - 1].t + 0.4 : 0, fimSaida - saida - Q);
  tl.fromTo(painel, { opacity: 1 }, { opacity: 0, duration: Math.max(Q, fimSaida - inicioSaida), ease: eSaida, immediateRender: false }, inicioSaida);
  return { etapas: E, vista: V, ilustracoes: inst, itens: itens };
};
