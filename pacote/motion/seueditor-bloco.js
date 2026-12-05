/* Seu Editor: ajudante de runtime dos blocos de motion (contrato em motion/CONTRATO.md).
 *
 * Carregado uma vez pelo index.html da composição, antes das cenas:
 *   <script src="assets/seueditor-bloco.js"></script>
 *
 * Expõe window.SeuEditor com:
 *   token(nome, fallback)            valor de uma variável CSS do estilo (texto)
 *   numero(nome, fallback)           a mesma variável como número (ignora a unidade: "260ms" → 260)
 *   segundos(nome, fallbackS)        duração em segundos ("260ms" → 0.26, "1.5s" → 1.5)
 *   easing(nome, fallback)           função de easing para o GSAP a partir de "cubic-bezier(...)"
 *   variaveis(raiz, valores)         parâmetros do bloco; passe window.__hyperframes.getVariables() chamado no script do bloco
 *   lista(valor)                     parâmetro string_list → array (um item por linha)
 *   rostoEm(t)                       rosto no instante t (segundos da composição), interpolado, ou null
 *   legenda()                        plano da legenda palavra-ativa (#seueditor-legenda, T13), ou null
 *   zona(nome, t)                    retângulo {x, y, w, h} em px (quadro 1080×1920) de uma zona
 *   caber(el, largura, altura, min, aoAjustar)
 *                                    reduz a fonte de el até o texto caber na caixa (refaz quando a fonte carrega)
 *   camera()                         elementos que um bloco de camada "camera" transforma ([data-seueditor-camera])
 *   qa.caixas(t)                     caixas ocupadas no quadro atual (usado pelo QA de colisão, T18)
 *
 * Determinístico: nada de Date.now(), Math.random(), timers nem rede (regras do HyperFrames).
 */
(function () {
  'use strict';
  if (window.SeuEditor) return;

  var LARGURA = 1080;
  var ALTURA = 1920;

  function estiloRaiz() {
    return getComputedStyle(document.documentElement);
  }

  function token(nome, fallback) {
    var v = estiloRaiz().getPropertyValue(nome).trim();
    return v === '' ? fallback : v;
  }

  function numero(nome, fallback) {
    var n = parseFloat(token(nome, ''));
    return Number.isFinite(n) ? n : fallback;
  }

  function segundos(nome, fallbackS) {
    var v = token(nome, '');
    var n = parseFloat(v);
    if (!Number.isFinite(n)) return fallbackS;
    return /ms$/.test(v) ? n / 1000 : n;
  }

  // cubic-bezier(x1, y1, x2, y2) → função t → progresso, como o CSS.
  function bezier(x1, y1, x2, y2) {
    function coord(a1, a2, t) {
      return 3 * a1 * t * (1 - t) * (1 - t) + 3 * a2 * t * t * (1 - t) + t * t * t;
    }
    return function (x) {
      if (x <= 0) return 0;
      if (x >= 1) return 1;
      var lo = 0, hi = 1, t = x;
      for (var i = 0; i < 40; i++) {
        var cx = coord(x1, x2, t);
        if (Math.abs(cx - x) < 1e-6) break;
        if (cx < x) lo = t; else hi = t;
        t = (lo + hi) / 2;
      }
      return coord(y1, y2, t);
    };
  }

  function easing(nome, fallback) {
    var v = token(nome, fallback || 'cubic-bezier(0.16, 1, 0.3, 1)');
    var m = /cubic-bezier\(\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\)/.exec(v);
    if (!m) return 'none';
    return bezier(+m[1], +m[2], +m[3], +m[4]);
  }

  // Valores da instância. O bloco passa o resultado de window.__hyperframes.getVariables()
  // chamado no próprio script: só ali o HyperFrames devolve os valores daquela montagem
  // (padrões declarados + data-variable-values do host). Este arquivo roda no escopo da
  // página, onde getVariables() devolve as variáveis da raiz. Medido no T05 (HyperFrames
  // 0.10.15). O atributo de declaração das variáveis some da raiz montada e não é lido
  // aqui: um script de fora da cena que seleciona esse atributo faz o
  // HyperFrames desligar a troca de cenas (data-hf-scene-no-swap).
  function variaveis(raiz, instancia) {
    var hf = instancia;
    if (!hf || typeof hf !== 'object') {
      // Reserva: o mapa interno do HyperFrames por id de composição (API não documentada).
      var host = raiz && raiz.closest ? raiz.closest('[data-composition-id]') : null;
      var id = host ? host.getAttribute('data-composition-id') : '';
      var porComp = window.__hfVariablesByComp;
      hf = (porComp && id && porComp[id]) || {};
    }
    var valores = {};
    Object.keys(hf).forEach(function (k) {
      valores[k] = hf[k];
    });
    return valores;
  }

  function lista(valor) {
    if (Array.isArray(valor)) return valor;
    return String(valor == null ? '' : valor)
      .split('\n')
      .map(function (s) { return s.trim(); })
      .filter(Boolean);
  }

  // ------------------------------------------------------------ rosto

  var rostoCache;
  function dadosRosto() {
    if (rostoCache !== undefined) return rostoCache;
    rostoCache = null;
    if (window.__seueditorRosto) rostoCache = window.__seueditorRosto;
    else {
      var el = document.getElementById('seueditor-rosto');
      if (el) {
        try {
          rostoCache = JSON.parse(el.textContent || 'null');
        } catch (e) {
          rostoCache = null;
        }
      }
    }
    return rostoCache;
  }

  function mistura(a, b, f) {
    if (a == null || b == null) return a == null ? b : a;
    if (typeof a === 'number') return a + (b - a) * f;
    var r = {};
    Object.keys(a).forEach(function (k) {
      r[k] = typeof a[k] === 'number' || (a[k] && typeof a[k] === 'object') ? mistura(a[k], b[k], f) : a[k];
    });
    return r;
  }

  // Amostra interpolada no instante t (segundos da composição). Coordenadas normalizadas 0–1.
  function rostoEm(t) {
    var r = dadosRosto();
    if (!r || !r.amostras || !r.amostras.length) return null;
    var a = r.amostras;
    var lo = 0, hi = a.length - 1;
    if (t <= a[0].t) return a[0].detectado ? a[0] : null;
    if (t >= a[hi].t) return a[hi].detectado ? a[hi] : null;
    while (hi - lo > 1) {
      var meio = (lo + hi) >> 1;
      if (a[meio].t <= t) lo = meio; else hi = meio;
    }
    var p = a[lo], q = a[hi];
    var f = (t - p.t) / (q.t - p.t);
    if (p.detectado && q.detectado) return mistura(p, q, f);
    // Só uma vizinha com rosto: vale a mais próxima (igual a rastreamento.ts).
    var perto = f < 0.5 ? p : q;
    return perto.detectado ? perto : null;
  }

  // ------------------------------------------------------------ legenda (T13)

  // Plano da legenda (scripts/legenda.ts, planejarLegenda), injetado pelo
  // compositor em <script type="application/json" id="seueditor-legenda">.
  // Lido aqui, no escopo da página: dentro do script do bloco o HyperFrames
  // restringe `document` à cena do bloco.
  var legendaCache;
  function legenda() {
    if (window.__seueditorLegenda) return window.__seueditorLegenda;
    if (legendaCache !== undefined) return legendaCache;
    legendaCache = null;
    {
      var el = document.getElementById('seueditor-legenda');
      if (el) {
        try {
          legendaCache = JSON.parse(el.textContent || 'null');
        } catch (e) {
          legendaCache = null;
        }
      }
    }
    return legendaCache;
  }

  // ------------------------------------------------------------ zonas

  function zona(nome, t) {
    var topo = numero('--safe-topo', 240);
    var base = ALTURA - numero('--safe-base', 440);
    var esq = numero('--safe-esquerda', 64);
    var dir = LARGURA - numero('--safe-direita', 150);
    var terco = (base - topo) / 3;
    var largura = dir - esq;
    switch (nome) {
      case 'tela-cheia':
        return { x: 0, y: 0, w: LARGURA, h: ALTURA };
      case 'terco-superior':
        return { x: esq, y: topo, w: largura, h: terco };
      case 'centro':
        return { x: esq, y: topo + terco, w: largura, h: terco };
      case 'terco-inferior':
        return { x: esq, y: topo + 2 * terco, w: largura, h: terco };
      case 'acima-da-legenda': {
        var linha = (numero('--legenda-linha-base', 68) / 100) * ALTURA;
        var altLegenda = numero('--legenda-max-linhas', 2) * numero('--legenda-tamanho', 84) * 1.1;
        var fim = linha - altLegenda / 2 - numero('--espaco-md', 32);
        var alt = (base - topo) / 4;
        return { x: esq, y: Math.max(topo, fim - alt), w: largura, h: Math.min(alt, fim - topo) };
      }
      case 'ancorado-rosto': {
        var r = rostoEm(t || 0);
        if (!r || !r.caixa) return null;
        return { x: r.caixa.x * LARGURA, y: r.caixa.y * ALTURA, w: r.caixa.w * LARGURA, h: r.caixa.h * ALTURA };
      }
    }
    return null;
  }

  // ------------------------------------------------------------ texto que cabe

  // Reduz a fonte de `el` (de 2 em 2 px, a partir do tamanho do CSS) até o texto
  // caber em largura × altura (px), sem passar de `min` px. A medida depende da
  // fonte: o ajuste roda agora e de novo quando a fonte do elemento termina de
  // carregar (document.fonts.load; o HyperFrames espera as fontes antes de
  // capturar). Só muda font-size: nunca mexa em algo que o GSAP anima.
  // `aoAjustar(el)`, opcional, roda depois de cada ajuste (ex.: fixar a largura).
  function caber(el, largura, altura, min, aoAjustar) {
    if (!el) return;
    var base = parseFloat(getComputedStyle(el).fontSize);
    var minimo = min || 24;
    function ajustar() {
      var tamanho = base;
      el.style.fontSize = tamanho + 'px';
      while ((el.scrollWidth > largura || (altura && el.scrollHeight > altura)) && tamanho > minimo) {
        tamanho -= 2;
        el.style.fontSize = tamanho + 'px';
      }
      if (aoAjustar) aoAjustar(el);
    }
    ajustar();
    if (document.fonts && document.fonts.load) {
      var cs = getComputedStyle(el);
      document.fonts.load(cs.fontWeight + ' ' + base + 'px ' + cs.fontFamily, el.textContent || 'A').then(ajustar, function () {});
    }
  }

  // ------------------------------------------------------------ câmera

  // Elementos que os blocos de camada "camera" (punch-in, zoom) transformam: o
  // compositor marca com data-seueditor-camera cada <video> da pessoa (um por
  // trecho da edição). Devolve uma lista (pode ser vazia), que o GSAP aceita
  // como alvo. Procurado no documento da página: dentro do script do bloco, o
  // HyperFrames restringe `document` à cena do bloco.
  function camera() {
    return Array.prototype.slice.call(document.querySelectorAll('[data-seueditor-camera]'));
  }

  // ------------------------------------------------------------ QA (T18)

  function opacidadeEfetiva(el) {
    var o = 1;
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var cs = getComputedStyle(e);
      if (cs.display === 'none') return 0;
      o *= parseFloat(cs.opacity);
      if (o === 0) return 0;
    }
    return getComputedStyle(el).visibility === 'hidden' ? 0 : o;
  }

  function raizComposicao() {
    var todas = document.querySelectorAll('[data-composition-id]');
    for (var i = 0; i < todas.length; i++) {
      if (!todas[i].parentElement || !todas[i].parentElement.closest('[data-composition-id]')) return todas[i];
    }
    return document.documentElement;
  }

  // Caixas ocupadas no quadro atual, em px do quadro 1080×1920. Chame depois de posicionar a timeline no instante t.
  function caixas(t) {
    var raiz = raizComposicao();
    var rr = raiz.getBoundingClientRect();
    var escala = rr.width ? LARGURA / rr.width : 1;
    var saida = [];
    var els = document.querySelectorAll('[data-qa-caixa]');
    for (var i = 0; i < els.length; i++) {
      var el = els[i];
      var op = opacidadeEfetiva(el);
      if (op < 0.05) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1) continue;
      var bloco = el.closest('[data-seueditor-bloco]');
      var inst = el.closest('[data-composition-id]');
      saida.push({
        t: t,
        bloco: bloco ? bloco.getAttribute('data-seueditor-bloco') : null,
        instancia: inst ? inst.getAttribute('data-composition-id') : null,
        papel: el.getAttribute('data-qa-caixa') || 'conteudo',
        x: (r.left - rr.left) * escala,
        y: (r.top - rr.top) * escala,
        w: r.width * escala,
        h: r.height * escala,
        opacidade: op,
      });
    }
    var extras = window.__seueditorCaixas || {};
    Object.keys(extras).forEach(function (instancia) {
      var lista = extras[instancia](t) || [];
      lista.forEach(function (c) {
        saida.push({ t: t, bloco: c.bloco || null, instancia: instancia, papel: c.papel || 'conteudo', x: c.x, y: c.y, w: c.w, h: c.h, opacidade: c.opacidade == null ? 1 : c.opacidade });
      });
    });
    return saida;
  }

  window.SeuEditor = {
    versao: 1,
    quadro: { largura: LARGURA, altura: ALTURA },
    token: token,
    numero: numero,
    segundos: segundos,
    easing: easing,
    variaveis: variaveis,
    lista: lista,
    rostoEm: rostoEm,
    legenda: legenda,
    zona: zona,
    caber: caber,
    camera: camera,
    qa: { caixas: caixas },
  };
})();
