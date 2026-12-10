/* Seu Editor: ajudante de runtime dos blocos de motion (contrato em motion/CONTRATO.md).
 *
 * Carregado uma vez pelo index.html da composição, antes das cenas:
 *   <script src="assets/seueditor-bloco.js"></script>
 *
 * Expõe window.SeuEditor com:
 *   token(nome, fallback)            valor de uma variável CSS do estilo (texto)
 *   corExtra(nome, reserva)          cor extra do estilo (`cor_<nome>` no JSON, `--cor-<nome>` no CSS), ou a reserva
 *   numero(nome, fallback)           a mesma variável como número (ignora a unidade: "260ms" → 260)
 *   segundos(nome, fallbackS)        duração em segundos ("260ms" → 0.26, "1.5s" → 1.5)
 *   easing(nome, fallback)           função de easing para o GSAP a partir de "cubic-bezier(...)"
 *   variaveis(raiz, valores)         parâmetros do bloco; passe window.__hyperframes.getVariables() chamado no script do bloco
 *   lista(valor)                     parâmetro string_list → array (um item por linha)
 *   rostoEm(t)                       rosto no instante t (segundos da composição), interpolado, ou null
 *   rosto()                          o rosto da edição inteiro (#seueditor-rosto), com as amostras brutas (V07, HUD)
 *   legenda()                        plano da legenda palavra-ativa (#seueditor-legenda, T13), ou null
 *   zona(nome, t, opcoes)            retângulo {x, y, w, h} em px (quadro 1080×1920) de uma zona;
 *                                    faixa horizontal simétrica no quadro, { lateral: true } = safe assimétrica (V11)
 *                                    ("area-livre": a área livre do layout do vídeo no instante t, V05)
 *   foraDoRosto(z, inicio, dur, altMin)
 *                                    a zona z, ou a faixa livre abaixo do queixo / acima da cabeça se z cruzar
 *                                    o rosto no trecho (credencial, aviso e carimbo; correção visual do V20)
 *   faixaHorizontal(lateral)         {x, w} da faixa horizontal (V11; mesma conta de scripts/faixa.ts)
 *   layout()                         plano do layout do vídeo (#seueditor-layout, V05), ou null na tela cheia
 *   caber(el, largura, altura, min, aoAjustar)
 *                                    reduz a fonte de el até o texto caber na caixa (refaz quando a fonte carrega)
 *   desfoque()                       desfoque das entradas em px (--desfoque-entrada; 0 = sem desfoque, V02)
 *   entrarDesfocado(tl, alvos, t, duracao, ease)
 *                                    com desfoque > 0, os alvos entram desfocados e ficam nítidos em `duracao` (V02)
 *   camera()                         elementos que um bloco de camada "camera" transforma ([data-seueditor-camera])
 *   encaixar(pos, esc, z, opcoes)    põe a interface na zona e reduz a escala até caber (V08);
 *                                    { ampliar, preencher }: a cena em tela cheia também amplia (V10);
 *                                    { largura, otico }: limita a largura e centra pela massa visual (V11)
 *   cenaCheia(raiz, inicio)          prepara a cena sob medida em tela cheia e devolve a área dela (V10);
 *                                    com uma textura do V20 no estilo, pinta-a no fundo da cena
 *   textoSobreSuperficie(raiz)       texto (e acento) legíveis sobre a superfície dentro de raiz, se o
 *                                    texto do estilo não contrasta com ela (V21; cenaCheia e variaveis
 *                                    dos blocos de card já chamam)
 *   contraste(a, b)                  razão de contraste WCAG entre duas cores (#hex ou rgb), 21 se não ler
 *   traco()                          perfil do traço à mão do estilo (--ornamento, V04/V20):
 *                                    { nome, tremor, ferve, espessura, opacidade, ponta, filtro }
 *   aplicarTraco(svg, opcoes)        aplica o perfil num <svg> de traço (filtro, opacidade, ponta; V20)
 *   inclinarTarja(el)                skew da tarja do destaque (--tarja-inclinacao; 0deg não muda nada; V27)
 *   tarjaComAcento(el, texto)        cresce a tarja quando o destaque tem acento ou cedilha (o acento não sai da tarja)
 *   faixaSeguranca(el, opcoes)       tira zebrada na borda da placa (--faixa-seguranca: 1; senão nada; V27)
 *   cantosCenario(texto)             "x y, x y, x y, x y" (% do quadro) → 4 pontos em px, ou null (V20)
 *   respiracao()                     relógio de respiração do estilo (V30): { inspirar, expirar, ciclo, ativa } em s
 *   respirar(t, r)                   fase da respiração no instante t: 0 (vazio) → 1 (cheio) em `inspirar`,
 *                                    volta a 0 em `expirar` (cosseno); 0 sem respiração no estilo
 *   formaOrganica(cx, cy, r, semente, t, opcoes)
 *                                    "d" de uma forma orgânica fechada (blob) que muda devagar com t (V30)
 *   planoCenario(el, w, h, cantos)   projeta el (w×h px) no quadrilátero dos cantos com matrix3d (V20)
 *   ocupar(esc, z, opcoes)           abre espaço vertical até a cena em tela cheia ocupar a área (V10)
 *   digitacao(el, texto)             texto digitado caractere a caractere, com cursor (V08)
 *   icone(nome), icones              ícones genéricos de linha (SVG 24×24, sem marcas) (V08)
 *   pessoa(instancia)                recortes da pessoa montados para a instância ([data-seueditor-pessoa], T15)
 *   efeito(instancia)                dados do compositor para um bloco do V07 (#seueditor-efeitos): recorte e contorno
 *   clones(instancia)                cópias da pessoa recortada montadas para a instância (clones-pessoa, V07)
 *   embrulho(el)                     embrulho mais externo (look/layout) de um vídeo da pessoa (V07)
 *   avaliarRastreamento(inicio, dur, usa)
 *                                    o rastreamento é bom o bastante no trecho? { ok, codigo, mensagem, medidas } (T15)
 *   trajetoria(inicio, dur, alvo, sigmaS)
 *                                    série por quadro de alvo(rosto) suavizada sem atraso (gaussiana), ou null (T15)
 *   suavizar(serie, sigmaQuadros)    suavização gaussiana de uma série de objetos numéricos (T15)
 *   texturaTexto(el)                 com --textura-texto: giz, falhas e grão no texto grande (≥ 40 px; V29). O caber() já aplica
 *   giz                              Lousa (V29): cor(nome), escrita(el, tl, janelas, opcoes), janelas(textos, t0, fim), moldura(el), semLousa(v), contorno(el, tl, t, d)
 *   qa.caixas(t)                     caixas ocupadas no quadro atual (usado pelo QA de colisão, T18)
 *   qa.bordas(t)                     texto × borda dos cards (data-qa-card), para o QA texto-na-borda
 *   qa.aviso(a), qa.avisos()         avisos dos blocos (fallback do rastreamento, T15), lidos pelo QA e pelo montador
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

  /** Cor extra do estilo (TOKENS.md, "Cores extras"): `--cor-<nome>`, ou a reserva sem ela. */
  function corExtra(nome, reserva) {
    return token('--cor-' + nome, reserva);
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
  // V21: blocos cujo texto fica todo sobre um card na cor da superfície. Num estilo de superfície clara
  // e texto branco (Estúdio Noir), o texto do card vira escuro (textoSobreSuperficie); nos outros
  // estilos o contraste já passa de 3:1 e nada muda.
  // O estilo é acabamento (2026-12-09): os blocos desenhados para outros estilos também entram no
  // Noir, e os de card na superfície precisam da mesma troca.
  var CARDS_DE_SUPERFICIE = ['card-numero', 'lista-progressiva', 'cta-arroba', 'card-app', 'notificacao', 'comentario-cta', 'card-vidro', 'antes-depois', 'assinatura-profissional', 'prompt-digitando', 'menu-lateral', 'timeline-editor',
    'ficha-imovel', 'extrato', 'juros-compostos', 'candle-grafico', 'mito-fato', 'quesitos', 'artigo-de-lei', 'assinatura-oab', 'prazo-calendario',
    'laudo', 'faixa-referencia', 'regua-medida', 'timer-cozinha', 'lista-ingredientes', 'medida-caseira', 'rotulo-bancada', 'foto-fita',
    'cronometro-intervalo', 'series-reps', 'barra-esforco', 'pace-placar', 'exercicio-passos', 'moodboard', 'cota', 'rosa-dos-ventos', 'carimbo-prancha',
    'faixa-cotacoes', 'placa-partida', 'numero-pontos'];

  function variaveis(raiz, instancia) {
    // O id do bloco também está no host da montagem: o nome pode estar na raiz ou logo dentro dela.
    var marcado = raiz && raiz.getAttribute ? (raiz.hasAttribute('data-seueditor-bloco') ? raiz : raiz.querySelector('[data-seueditor-bloco]')) : null;
    if (marcado && CARDS_DE_SUPERFICIE.indexOf(marcado.getAttribute('data-seueditor-bloco')) >= 0) textoSobreSuperficie(raiz);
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
    // window.__seueditorRosto (testes, ferramentas) vale sem cache, como em legenda().
    if (window.__seueditorRosto) return window.__seueditorRosto;
    if (rostoCache !== undefined) return rostoCache;
    rostoCache = null;
    {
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

  // Plano do layout do vídeo (V05, scripts/layout.ts), injetado pelo compositor em
  // <script type="application/json" id="seueditor-layout"> quando algum trecho sai da tela cheia.
  var layoutCache;
  function layout() {
    if (window.__seueditorLayout !== undefined) return window.__seueditorLayout;
    if (layoutCache !== undefined) return layoutCache;
    layoutCache = null;
    var el = document.getElementById('seueditor-layout');
    if (el) {
      try {
        layoutCache = JSON.parse(el.textContent || 'null');
      } catch (e) {
        layoutCache = null;
      }
    }
    return layoutCache;
  }

  // Área livre do layout no instante t (zona "area-livre"); sem layout, null.
  function areaLivre(t) {
    var p = layout();
    if (!p || !p.segmentos || !p.segmentos.length) return null;
    var q = Math.round((t || 0) * 30);
    var s = p.segmentos;
    var seg = q < s[0].q0 ? s[0] : s[s.length - 1];
    for (var i = 0; i < s.length; i++) if (q >= s[i].q0 && q < s[i].q1) { seg = s[i]; break; }
    var a = seg.estado && seg.estado.areaLivre;
    return a ? { x: a.x, y: a.y, w: a.w, h: a.h } : null;
  }

  // Faixa horizontal das zonas (V11; mesma conta de scripts/faixa.ts). Simétrica em volta do centro
  // do quadro: margem = max(safe-esquerda, safe-direita) dos dois lados. `lateral` (callout, seta,
  // cursor, menu, HUD...): a safe assimétrica, sem espelhar.
  function faixaHorizontal(lateral) {
    var se = numero('--safe-esquerda', 64);
    var sd = numero('--safe-direita', 150);
    if (lateral) return { x: se, w: LARGURA - se - sd };
    var m = Math.max(se, sd);
    return { x: m, w: LARGURA - 2 * m };
  }

  function zona(nome, t, opcoes) {
    var topo = numero('--safe-topo', 240);
    var base = ALTURA - numero('--safe-base', 440);
    var fx = faixaHorizontal(opcoes && opcoes.lateral);
    var esq = fx.x;
    var terco = (base - topo) / 3;
    var largura = fx.w;
    switch (nome) {
      case 'tela-cheia':
        return { x: 0, y: 0, w: LARGURA, h: ALTURA };
      case 'cena-tela-cheia': {
        // V10: área da cena sob medida em tela cheia. Do topo da safe area até a faixa da legenda,
        // que fica no pé da safe area, encaixada logo abaixo (motion/cenas/LEIAME.md).
        var faixa = numero('--legenda-max-linhas', 2) * numero('--legenda-tamanho', 84) * 1.25 + 2 * numero('--espaco-sm', 16);
        var fimCena = base - faixa - numero('--espaco-md', 32);
        return { x: esq, y: topo, w: largura, h: Math.max(terco, fimCena - topo) };
      }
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
      case 'area-livre':
        return areaLivre(t) || { x: esq, y: topo, w: largura, h: terco };
      case 'ancorado-rosto': {
        var r = rostoEm(t || 0);
        if (!r || !r.caixa) return null;
        return { x: r.caixa.x * LARGURA, y: r.caixa.y * ALTURA, w: r.caixa.w * LARGURA, h: r.caixa.h * ALTURA };
      }
    }
    return null;
  }

  // Correção visual (V20): credencial, aviso e carimbo nunca cobrem o rosto. Se a zona `z` cruza a
  // união da zona do rosto (com cabelo) no trecho [inicio, inicio + dur] (amostras a cada 0,1 s),
  // o bloco vai para a faixa livre abaixo do queixo (no pé da safe area, como um terço inferior)
  // ou, sem altura `altMin` ali, para o topo da safe area, acima da cabeça. Mesma conta de
  // scripts/composicao.ts (zonaForaDoRosto), que avisa a legenda. Sem rosto, devolve `z`.
  function foraDoRosto(z, inicio, dur, altMin) {
    if (!z) return z;
    // A área livre do layout já fica fora do vídeo: o rosto só passa por ela na troca de layout,
    // quando o vídeo anda para o lugar junto com a entrada do bloco (V13). O bloco fica nela.
    var livre = areaLivre(inicio);
    if (livre && Math.abs(livre.x - z.x) < 1 && Math.abs(livre.y - z.y) < 1 && Math.abs(livre.w - z.w) < 1 && Math.abs(livre.h - z.h) < 1) return z;
    var u = null;
    var passos = Math.max(1, Math.ceil((dur || 0) / 0.1));
    for (var k = 0; k <= passos; k++) {
      var r = rostoEm((inicio || 0) + Math.min(dur || 0, k * 0.1));
      var zr = r && r.zonas && r.zonas.rosto ? r.zonas.rosto : r && r.caixa ? r.caixa : null;
      if (!zr) continue;
      var c = { x0: zr.x * LARGURA, y0: zr.y * ALTURA, x1: (zr.x + zr.w) * LARGURA, y1: (zr.y + zr.h) * ALTURA };
      u = u ? { x0: Math.min(u.x0, c.x0), y0: Math.min(u.y0, c.y0), x1: Math.max(u.x1, c.x1), y1: Math.max(u.y1, c.y1) } : c;
    }
    return caixaForaDoRosto(z, u, numero('--safe-topo', 240), ALTURA - numero('--safe-base', 440), altMin || 150);
  }

  function caixaForaDoRosto(z, u, topo, base, altMin) {
    if (!u) return z;
    if (!(z.y < u.y1 && u.y0 < z.y + z.h && z.x < u.x1 && u.x0 < z.x + z.w)) return z;
    var folga = 24;
    var abaixoY = u.y1 + folga;
    var abaixoH = base - abaixoY;
    var acimaH = u.y0 - folga - topo;
    if (abaixoH >= altMin) {
      var h1 = Math.min(z.h, abaixoH);
      return { x: z.x, y: base - h1, w: z.w, h: h1 };
    }
    if (acimaH >= altMin) return { x: z.x, y: topo, w: z.w, h: Math.min(z.h, acimaH) };
    if (abaixoH > acimaH) return { x: z.x, y: base - altMin, w: z.w, h: altMin };
    return { x: z.x, y: topo, w: z.w, h: altMin };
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
    var esperando = false;
    function ajustar() {
      // Sem layout ainda (a prévia do HyperFrames pode montar o bloco antes de dar tamanho a ele):
      // medir agora gravaria largura 0 (o card-numero ficava estreito com o número vazando). Espera
      // o elemento ganhar tamanho e ajusta então. No render o layout já existe e nada muda.
      if (!(el.scrollWidth > 0) && (el.textContent || '').trim()) {
        if (!esperando && typeof ResizeObserver === 'function') {
          esperando = true;
          var ro = new ResizeObserver(function () {
            if (el.scrollWidth > 0) { ro.disconnect(); esperando = false; ajustar(); }
          });
          ro.observe(el);
        }
        return;
      }
      var tamanho = base;
      el.style.fontSize = tamanho + 'px';
      while ((el.scrollWidth > largura || (altura && el.scrollHeight > altura)) && tamanho > minimo) {
        tamanho -= 2;
        el.style.fontSize = tamanho + 'px';
      }
      if (aoAjustar) aoAjustar(el);
      texturaTexto(el); // V29: só com --textura-texto: giz
    }
    ajustar();
    if (document.fonts && document.fonts.load) {
      var cs = getComputedStyle(el);
      // Com o estilo (itálico) na descrição, para carregar a face que o elemento usa (V02).
      var estilo = cs.fontStyle === 'italic' ? 'italic ' : '';
      document.fonts.load(estilo + cs.fontWeight + ' ' + base + 'px ' + cs.fontFamily, el.textContent || 'A').then(ajustar, function () {});
    }
  }

  // ------------------------------------------------------------ entradas com desfoque (V02)

  // Desfoque (px) com que os textos entram (--desfoque-entrada). 0 no Dinâmico/Creator:
  // aí entrarDesfocado não acrescenta nada à timeline.
  function desfoque() {
    return Math.max(0, numero('--desfoque-entrada', 0));
  }

  function entrarDesfocado(tl, alvos, t, duracao, ease) {
    var px = desfoque();
    if (!(px > 0)) return;
    tl.fromTo(alvos, { filter: 'blur(' + px + 'px)' }, { filter: 'blur(0px)', duration: duracao, ease: ease, immediateRender: false }, t);
  }

  // ------------------------------------------------------------ cenas sob medida (V10)

  // Prepara uma cena em tela cheia (motion/cenas/LEIAME.md): marca a classe `cheia` numa filha
  // (o HyperFrames não aplica #id.classe na raiz), a caixa de QA da tela cheia e um fio curto no pé
  // da área, que separa a cena da faixa da legenda (a legenda fica logo abaixo, como parte do quadro).
  // Devolve a área da cena (zona `cena-tela-cheia`).
  function cenaCheia(raiz, inicio) {
    var id = raiz.id;
    var pos = document.getElementById(id + '-posicao');
    if (pos) pos.classList.add('cheia');
    raiz.setAttribute('data-qa-caixa', 'tela-cheia');
    var z = zona('cena-tela-cheia', inicio);
    var fundo = document.getElementById(id + '-fundo');
    if (fundo && !document.getElementById(id + '-fio')) {
      var fio = document.createElement('div');
      fio.id = id + '-fio';
      var larg = 120;
      var esp = numero('--espaco-md', 32);
      fio.style.cssText =
        'position:absolute;height:6px;border-radius:6px;width:' + larg + 'px;left:' + Math.round(z.x + z.w / 2 - larg / 2) +
        'px;top:' + Math.round(z.y + z.h + esp / 2 - 3) + 'px;background:' + token('--cor-acento', '#FFE14D') + ';';
      fundo.appendChild(fio);
    }
    // V21: superfície clara com texto claro (Estúdio Noir: a prancheta clara e a legenda branca do
    // estúdio). Nos estilos em que o texto já contrasta com a superfície, nada muda.
    textoSobreSuperficie(raiz);
    // Textura do estilo (V20): só as novas pintam aqui (grade-sutil e grao-sutil já ficam como eram).
    if (fundo && TEXTURAS_V20.indexOf(token('--textura', 'nenhuma')) >= 0) {
      fundo.style.backgroundImage = 'var(--textura-fundo, none)';
      fundo.style.backgroundSize = 'var(--textura-tamanho, auto)';
      fundo.style.backgroundPosition = 'var(--textura-posicao, 0 0)';
    }
    // Moldura de madeira das telas cheias (V29, Lousa): só com --moldura: madeira.
    if (fundo && token('--moldura', 'nenhuma') === 'madeira') molduraMadeira(fundo);
    return z;
  }

  // Luminância relativa de uma cor CSS em hex (#rgb/#rrggbb) ou rgb(); null se não der para ler.
  function luzCor(c) {
    c = String(c || '').trim();
    // `var(--outra)` (ex.: --reforco-texto-cor: var(--cor-superficie)): segue a variável.
    for (var i = 0; i < 6; i++) {
      var mv = /^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i.exec(c);
      if (!mv) break;
      c = token(mv[1], mv[2] || '').trim();
    }
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c), v;
    if (m) {
      var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
      v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    } else {
      m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(c);
      if (!m) return null;
      v = [+m[1], +m[2], +m[3]];
    }
    v = v.map(function (x) {
      x /= 255;
      return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
  }
  // Correção visual 2: menor opacidade (de `opMin` até 0,95) da placa `corPlaca` para o texto
  // `corTexto` ler a 3:1 sobre o pior vídeo (branco, se o texto for mais claro que a placa, ou preto).
  function opacidadePlaca(corTexto, corPlaca, opMin) {
    var lt = luzCor(corTexto), lp = luzCor(corPlaca);
    var a = Math.max(0, Math.min(0.95, opMin || 0));
    if (lt === null || lp === null) return a;
    var pior = lt >= lp ? 1 : 0;
    for (; a < 0.95; a += 0.01) {
      // A mistura em sRGB fica perto da mistura linear para placas escuras; a folga é o passo.
      var lb = a * lp + (1 - a) * pior;
      if ((Math.max(lt, lb) + 0.05) / (Math.min(lt, lb) + 0.05) >= 3) return a;
    }
    return 0.95;
  }
  // Correção visual 2: a cor `cor` escurecida (ou clareada, sobre fundo escuro) o mínimo para ler a
  // `min` (padrão 3:1) sobre `fundo`, mantendo o matiz (vermelho continua vermelho). Devolve #rrggbb.
  function corLegivel(cor, fundo, min) {
    min = min || 3;
    if (contrasteCores(cor, fundo) >= min) return cor;
    var c = String(cor || '').trim();
    for (var i = 0; i < 6; i++) {
      var mv = /^var\(\s*(--[a-z0-9-]+)\s*(?:,\s*(.+))?\)$/i.exec(c);
      if (!mv) break;
      c = token(mv[1], mv[2] || '').trim();
    }
    var m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(c), v;
    if (m) {
      var h = m[1].length === 3 ? m[1].replace(/(.)/g, '$1$1') : m[1];
      v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
    } else {
      m = /rgba?\(\s*([\d.]+)[ ,]+([\d.]+)[ ,]+([\d.]+)/i.exec(c);
      if (!m) return cor;
      v = [+m[1], +m[2], +m[3]];
    }
    var alvo = (luzCor(fundo) || 0) > 0.18 ? 0 : 255;
    var hex = function (k) {
      return '#' + v.map(function (x) { var y = Math.round(x + (alvo - x) * k).toString(16); return y.length < 2 ? '0' + y : y; }).join('');
    };
    for (var k = 0.04; k < 1; k += 0.04) if (contrasteCores(hex(k), fundo) >= min) return hex(k);
    return hex(1);
  }
  // Correção visual 2: a cor do parâmetro `cor` dos textos sobre o cenário (texto, acento, fundo,
  // contorno; o compor escolhe a que lê no fundo medido) aplicada como --cor-texto na raiz do bloco.
  function corDoCenario(raiz, cor) {
    if (!raiz || !cor || cor === 'texto') return;
    var nome = cor === 'acento' ? '--cor-acento' : cor === 'fundo' ? '--cor-fundo' : cor === 'contorno' ? '--cor-contorno' : '';
    if (!nome) return;
    raiz.style.setProperty('--cor-texto', token(nome, '#FFFFFF'));
  }
  function contrasteCores(a, b) {
    var la = luzCor(a), lb = luzCor(b);
    if (la === null || lb === null) return 21;
    return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
  }
  // V21: dentro de `raiz` (cena em tela cheia sobre a superfície), se o texto do estilo não contrasta
  // com a superfície (< 3:1), o texto vira a cor mais legível entre texto-suave, contorno e fundo, e o
  // acento também, se ele não contrastar (a cena clara fica em P&B). Devolve true se trocou.
  // Correção visual: o texto na cor de acento sobre a superfície (número do card, título da lista)
  // usa --_cor-acento-texto, que é o acento se ele contrastar com a superfície (≥ 3:1) e, se não, a
  // cor de tinta (o texto do estilo): amarelo sobre papel creme vira número na cor do texto.
  function textoSobreSuperficie(raiz) {
    if (!raiz) return false;
    var sup = token('--cor-superficie', '#1A1A24');
    var texto = token('--cor-texto', '#FFFFFF');
    var acento = token('--cor-acento', '#FFE14D');
    if (contrasteCores(texto, sup) >= 3) {
      raiz.style.setProperty('--_cor-acento-texto', contrasteCores(acento, sup) >= 3 ? acento : texto);
      return false;
    }
    var melhor = ['--cor-texto-suave', '--cor-contorno', '--cor-fundo']
      .map(function (n) { return token(n, ''); })
      .filter(function (c) { return contrasteCores(c, sup) >= 4.5; })[0] || '#1E1E1E';
    raiz.style.setProperty('--cor-texto', melhor);
    if (contrasteCores(acento, sup) < 3) raiz.style.setProperty('--cor-acento', melhor);
    raiz.style.setProperty('--_cor-acento-texto', contrasteCores(acento, sup) < 3 ? melhor : acento);
    return true;
  }

  var TEXTURAS_V20 = ['prancheta', 'papel-ecg', 'papel-oficio', 'led-escuro', 'papel-pautado', 'piso-emborrachado', 'papel-manteiga', 'quadro-giz', 'linho'];

  // ------------------------------------------------------------ tarja inclinada (V20/V27)

  // Inclinação da tarja do destaque (`--tarja-inclinacao`, `tokens.tipografia.tarja_inclinacao_graus`;
  // Placar: -6deg). Põe o skew no elemento da tarja pelo GSAP (que o guarda junto com as escalas que
  // a timeline anima). Com 0deg (todos os estilos de antes), não faz nada. Devolve os graus aplicados.
  function inclinarTarja(el) {
    var g = parseFloat(token('--tarja-inclinacao', '0deg')) || 0;
    if (!el || !g || !window.gsap) return 0;
    window.gsap.set(el, { skewX: g });
    return g;
  }

  // Tarja com acento (teste cego): o acento de "CONTEÚDO" e a cedilha de "AÇÃO" passam da caixa da
  // tarja; o texto do destaque é da cor "sobre o acento" (escura no Pop / Cor), e a parte que sai cai
  // sobre o vídeo e some ("CONTEUDO"). Cresce a tarja para cima e/ou para baixo só quando o texto tem
  // essas letras; sem elas, nada muda. Devolve { alto, baixo }.
  var RE_ACENTO_ALTO = /[ÁÀÂÃÄÉÈÊËÍÌÎÏÓÒÔÕÖÚÙÛÜÑáàâãäéèêëíìîïóòôõöúùûüñ]/;
  var RE_ACENTO_BAIXO = /[Çç]/;
  function tarjaComAcento(el, texto) {
    var t = String(texto || '');
    var r = { alto: RE_ACENTO_ALTO.test(t), baixo: RE_ACENTO_BAIXO.test(t) };
    if (!el) return r;
    if (r.alto) el.style.top = '-0.12em';
    if (r.baixo) el.style.bottom = '-0.16em';
    return r;
  }

  // Faixa de segurança (V20/V27, `tokens.faixa_seguranca`, Placar): uma tira zebrada amarelo/preto a
  // 45° na borda de cima (ou de baixo) da placa `el`. Só com `--faixa-seguranca: 1`; nos outros
  // estilos não acrescenta nada e devolve null. A tira não tem texto (não entra no texto-na-borda).
  function faixaSeguranca(el, opcoes) {
    if (!el || numero('--faixa-seguranca', 0) !== 1) return null;
    var o = opcoes || {};
    var alt = o.altura || 14;
    var passo = o.passo || 16;
    var f = document.createElement('div');
    f.className = 'seueditor-faixa-seguranca';
    f.setAttribute('aria-hidden', 'true');
    var acento = token('--cor-acento', '#FFD400');
    var escuro = token('--cor-fundo', '#0B0B0B');
    f.style.cssText =
      'position:absolute;left:0;right:0;' + (o.lado === 'base' ? 'bottom' : 'top') + ':0;height:' + alt + 'px;pointer-events:none;' +
      'background:repeating-linear-gradient(-45deg,' + acento + ' 0 ' + passo + 'px,' + escuro + ' ' + passo + 'px ' + 2 * passo + 'px);';
    el.appendChild(f);
    return f;
  }

  // ------------------------------------------------------------ traço à mão (V04, V20)

  // Perfil do traço à mão de cada `--ornamento`. `tremor` multiplica o tremor de base do bloco
  // (rabisco = 1,8, como no V04), `ferve` troca a forma a cada 3 quadros, `espessura` multiplica a
  // espessura do traço. `nenhum` e `rabisco` não mudam nada do que os blocos já faziam.
  var TRACOS = {
    nenhum: { tremor: 1, ferve: false, espessura: 1, opacidade: 1, ponta: '', filtro: '' },
    rabisco: { tremor: 1.8, ferve: true, espessura: 1, opacidade: 1, ponta: '', filtro: '' },
    pincel: { tremor: 1.3, ferve: false, espessura: 1.6, opacidade: 1, ponta: 'round', filtro: 'pincel' },
    carimbo: { tremor: 0.6, ferve: false, espessura: 1.2, opacidade: 0.88, ponta: 'butt', filtro: 'carimbo' },
    cota: { tremor: 0, ferve: false, espessura: 0.45, opacidade: 1, ponta: 'butt', filtro: '' },
    'fita-adesiva': { tremor: 0.3, ferve: false, espessura: 2.2, opacidade: 0.72, ponta: 'butt', filtro: '' },
    giz: { tremor: 1.2, ferve: true, espessura: 1.1, opacidade: 0.92, ponta: 'round', filtro: 'giz' },
    organico: { tremor: 1.5, ferve: false, espessura: 1.15, opacidade: 1, ponta: 'round', filtro: '' },
  };
  function traco() {
    var nome = token('--ornamento', 'nenhum');
    var p = TRACOS[nome] || TRACOS.nenhum;
    return { nome: TRACOS[nome] ? nome : 'nenhum', tremor: p.tremor, ferve: p.ferve, espessura: p.espessura, opacidade: p.opacidade, ponta: p.ponta, filtro: p.filtro };
  }
  // Filtros SVG dos traços (uma vez por documento): falhas de tinta (carimbo), cerdas (pincel), pó (giz).
  // Semente fixa: o mesmo traço em todo render.
  function filtrosTraco() {
    if (document.getElementById('seueditor-filtros-traco')) return;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.id = 'seueditor-filtros-traco';
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;';
    svg.innerHTML =
      '<defs>' +
      '<filter id="se-traco-pincel" x="-10%" y="-10%" width="120%" height="120%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.9 0.06" numOctaves="2" seed="7" result="r"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="r" scale="7" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feComponentTransfer in="r" result="m"><feFuncA type="discrete" tableValues="0 1 1 1 1 1 1 0.6"/></feComponentTransfer>' +
      '<feComposite in="d" in2="m" operator="in"/></filter>' +
      '<filter id="se-traco-carimbo" x="-5%" y="-5%" width="110%" height="110%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="3" seed="11" result="r"/>' +
      '<feComponentTransfer in="r" result="m"><feFuncA type="discrete" tableValues="0 1 1 1 1 1"/></feComponentTransfer>' +
      '<feComposite in="SourceGraphic" in2="m" operator="in"/></filter>' +
      '<filter id="se-traco-giz" x="-10%" y="-10%" width="120%" height="120%">' +
      '<feTurbulence type="fractalNoise" baseFrequency="1.6" numOctaves="2" seed="23" result="r"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="r" scale="4" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feComponentTransfer in="r" result="m"><feFuncA type="discrete" tableValues="0 0 1 1 1 1 1"/></feComponentTransfer>' +
      '<feComposite in="d" in2="m" operator="in"/></filter>' +
      '</defs>';
    document.body.appendChild(svg);
  }
  // Aplica o perfil num <svg> de traço. `opcoes.caminhos`: os <path> cuja espessura vem do CSS do
  // bloco (multiplicada aqui); quem define a espessura no script multiplica por `traco().espessura`.
  function aplicarTraco(svg, opcoes) {
    var p = traco();
    if (!svg || p.nome === 'nenhum' || p.nome === 'rabisco') return p;
    if (p.filtro) {
      filtrosTraco();
      svg.style.filter = 'url(#se-traco-' + p.filtro + ')';
    }
    svg.setAttribute('data-traco', p.nome);
    var caminhos = (opcoes && opcoes.caminhos) || [];
    caminhos.forEach(function (c) {
      var w = parseFloat(getComputedStyle(c).strokeWidth);
      if (w > 0) c.style.strokeWidth = String(Math.max(1, w * p.espessura));
    });
    svg.querySelectorAll('path').forEach(function (c) {
      if (c.closest('mask')) return;
      if (p.ponta) {
        c.style.strokeLinecap = p.ponta;
        c.style.strokeLinejoin = p.ponta === 'butt' ? 'miter' : 'round';
      }
      if (p.opacidade !== 1) c.style.strokeOpacity = String(p.opacidade);
    });
    return p;
  }

  // ------------------------------------------------------------ Lousa (V29): giz

  // Filtros do giz (uma vez por documento): `se-texto-giz` = borda levemente irregular e falhas de
  // pó no preenchimento (texto grande, traços e ilustrações a giz). Semente fixa.
  function filtrosGiz() {
    if (document.getElementById('seueditor-filtros-giz')) return;
    var ns = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(ns, 'svg');
    svg.id = 'seueditor-filtros-giz';
    svg.setAttribute('width', '0');
    svg.setAttribute('height', '0');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden;';
    svg.innerHTML =
      '<defs>' +
      '<filter id="se-texto-giz" x="-4%" y="-8%" width="108%" height="116%" color-interpolation-filters="sRGB">' +
      '<feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="2" seed="5" result="r"/>' +
      '<feDisplacementMap in="SourceGraphic" in2="r" scale="1.6" xChannelSelector="R" yChannelSelector="G" result="d"/>' +
      '<feTurbulence type="fractalNoise" baseFrequency="1.9 1.1" numOctaves="1" seed="9" result="g"/>' +
      // Correção visual: o giz é uma textura discreta sobre a letra cheia (nada de letra oca).
      '<feComponentTransfer in="g" result="m"><feFuncA type="discrete" tableValues="0.74 0.86 0.94 1 1 1 1 1"/></feComponentTransfer>' +
      '<feComposite in="d" in2="m" operator="in"/></filter>' +
      '</defs>';
    document.body.appendChild(svg);
  }

  function texturaTexto(el) {
    if (!el || token('--textura-texto', 'nenhuma') !== 'giz') return false;
    if (el.closest && el.closest('[data-seueditor-bloco="legenda-palavra-ativa"], [data-sem-giz]')) return false; // a legenda e o papel nunca são giz
    if (parseFloat(getComputedStyle(el).fontSize) < 40) return false;
    filtrosGiz();
    el.style.filter = 'url(#se-texto-giz)';
    return true;
  }

  // Cores de giz por nome (parâmetro `cores` dos blocos da Lousa). Hexadecimal passa direto.
  function corGiz(nome) {
    var n = String(nome || '').trim().toLowerCase();
    if (/^#[0-9a-f]{3,8}$/.test(n)) return n;
    switch (n) {
      case 'amarelo':
        return token('--cor-acento', '#F4D35E');
      case 'rosa':
        return token('--cor-acento-2', '#F28CA0');
      case 'azul':
        return token('--cor-giz-azul', '#8EC5E8');
      case 'verde':
        return token('--cor-sucesso', '#9AD48A');
      case 'apagado':
        return token('--cor-texto-suave', '#B9C3B5');
      case 'madeira': // cor extra da Lousa (moldura e apagador), fora do TOKENS.md
        return token('--cor-madeira', '#8B5E3C');
    }
    return token('--cor-texto', '#F2F0E6');
  }

  // Janelas de escrita a giz: ~12 caracteres/s, uma palavra depois da outra, a partir de t0; se não
  // cabe até `fim`, acelera (mesma conta de scripts/lousa.ts, `janelasEscrita`).
  var GIZ_CPS = 12;
  function janelasGiz(palavras, t0, fim) {
    var n = palavras.map(function (p) { return Math.max(1, Array.from(String(p)).length); });
    var total = n.reduce(function (a, b) { return a + b; }, 0) / GIZ_CPS + 0.08 * Math.max(0, n.length - 1);
    var k = Math.min(1, Math.max(0.1, fim - t0) / Math.max(1e-6, total));
    var t = t0;
    return n.map(function (c) {
      var d = Math.max(2 / 30, (c / GIZ_CPS) * k);
      var j = [Math.round(t * 30) / 30, Math.round((t + d) * 30) / 30];
      t += d + 0.08 * k;
      return j;
    });
  }

  // Deslocamento de `el` até o ancestral `ate` (offsetLeft/Top: não muda com as transformações do GSAP).
  function deslocamento(el, ate) {
    var x = 0, y = 0, e = el;
    while (e && e !== ate) {
      x += e.offsetLeft;
      y += e.offsetTop;
      e = e.offsetParent;
    }
    return { x: x, y: y };
  }

  // Escrita a giz: cada palavra (`els`, spans inline-block) se revela da esquerda para a direita na
  // sua janela [t0, t1] (clip-path, como o traço de quem escreve) e solta pó do ponto do traço.
  // `opcoes.camada`: o elemento (position: relative/absolute) onde o pó é desenhado, ancestral das
  // palavras. `opcoes.po`: partículas por palavra (padrão 4). Devolve o fim da última palavra.
  function escritaGiz(els, tl, janelas, opcoes) {
    var o = opcoes || {};
    var camada = o.camada;
    var nPo = o.po === undefined ? 4 : o.po;
    var semente = 17;
    function acaso() {
      semente = (semente * 16807) % 2147483647;
      return (semente - 1) / 2147483646;
    }
    var pos = [];
    var fim = 0;
    els.forEach(function (el, i) {
      var j = janelas[i] || janelas[janelas.length - 1] || [0, 0.3];
      var t0 = j[0], t1 = Math.max(j[0] + 1 / 30, j[1]);
      fim = Math.max(fim, t1);
      el.style.clipPath = 'inset(-30% 104% -30% -4%)';
      tl.set(el, { opacity: 1 }, t0);
      tl.fromTo(el, { clipPath: 'inset(-30% 104% -30% -4%)' }, { clipPath: 'inset(-30% -4% -30% -4%)', duration: t1 - t0, ease: 'none', immediateRender: false }, t0);
      if (!camada || !nPo) return;
      var cor = getComputedStyle(el).color;
      for (var k = 0; k < nPo; k++) {
        var f = (k + 0.5) / nPo;
        var p = document.createElement('div');
        var r = 3 + Math.round(acaso() * 4);
        p.style.cssText = 'position:absolute;width:' + r + 'px;height:' + r + 'px;border-radius:50%;opacity:0;pointer-events:none;background:' + cor + ';';
        camada.appendChild(p);
        gsap.set(p, { x: 0, y: 0 }); // mesmo estado antes e depois de uma busca para trás (determinismo)
        pos.push({ p: p, el: el, f: f, dx: (acaso() - 0.5) * 18 });
        var tp = Math.round((t0 + (t1 - t0) * f) * 30) / 30;
        var queda = 70 + acaso() * 90;
        tl.set(p, { opacity: 0.85 }, tp);
        tl.fromTo(p, { y: 0, x: 0 }, { y: queda, x: (acaso() - 0.5) * 24, duration: 0.8, ease: 'power1.in', force3D: false, immediateRender: false }, tp);
        tl.to(p, { opacity: 0, duration: 0.5, ease: 'power1.in' }, tp + 0.3);
      }
    });
    function posicionar() {
      pos.forEach(function (x) {
        // A camada do pó pode ser irmã do texto: as duas medidas a partir do pai posicionado dela.
        var base = camada.offsetParent;
        var de = deslocamento(x.el, base), dc = deslocamento(camada, base);
        var d = { x: de.x - dc.x, y: de.y - dc.y };
        x.p.style.left = Math.round(d.x + x.el.offsetWidth * x.f + x.dx) + 'px';
        x.p.style.top = Math.round(d.y + x.el.offsetHeight * 0.72) + 'px';
      });
    }
    posicionar();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(posicionar, function () {});
    return fim;
  }

  // Palavras de um texto em spans (uma linha por "\n" ou "|"), com a cor de giz de cada uma.
  function palavrasGiz(el, texto, cores) {
    el.textContent = '';
    var lista = [];
    var idx = 0;
    String(texto || '').split(/\n|\|/).forEach(function (linha, li) {
      if (li) el.appendChild(document.createElement('br'));
      linha.trim().split(/\s+/).filter(Boolean).forEach(function (w, wi) {
        if (wi) el.appendChild(document.createTextNode(' '));
        var s = document.createElement('span');
        s.className = 'se-giz-palavra';
        s.textContent = w;
        s.style.display = 'inline-block';
        s.style.opacity = '0';
        if (cores && cores[idx]) s.style.color = corGiz(cores[idx]);
        el.appendChild(s);
        lista.push(s);
        idx++;
      });
    });
    return lista;
  }

  // Traço de giz à mão: a curva f(u), u de 0 a 1, em n pontos com tremor suave na normal (semente
  // fixa), ligada por Catmull-Rom. Devolve o `d` de um <path>.
  function tracoGiz(f, n, amp, semente) {
    var s = (semente >>> 0) || 1;
    function rnd() {
      s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
      return s / 4294967296;
    }
    var f1 = 1.3 + rnd() * 1.6, f2 = 3.5 + rnd() * 3, p1 = rnd() * 6.283, p2 = rnd() * 6.283;
    var pts = [];
    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var a = f(u), b = f(Math.min(1, u + 0.002)), c = f(Math.max(0, u - 0.002));
      var dx = b.x - c.x, dy = b.y - c.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
      var d = amp * (0.65 * Math.sin(f1 * u * 6.283 + p1) + 0.35 * Math.sin(f2 * u * 6.283 + p2));
      pts.push({ x: a.x - (dy / l) * d, y: a.y + (dx / l) * d });
    }
    var out = 'M' + pts[0].x.toFixed(1) + ' ' + pts[0].y.toFixed(1);
    for (var k = 0; k < pts.length - 1; k++) {
      var p0 = pts[k - 1] || pts[k], q1 = pts[k], q2 = pts[k + 1], p3 = pts[k + 2] || q2;
      out += ' C' + (q1.x + (q2.x - p0.x) / 6).toFixed(1) + ' ' + (q1.y + (q2.y - p0.y) / 6).toFixed(1) + ' ' +
        (q2.x - (p3.x - q1.x) / 6).toFixed(1) + ' ' + (q2.y - (p3.y - q1.y) / 6).toFixed(1) + ' ' + q2.x.toFixed(1) + ' ' + q2.y.toFixed(1);
    }
    return out;
  }
  // Traço que se desenha de t a t + d (pathLength 100), escondido até lá.
  function desenharGiz(tl, path, t, d) {
    path.setAttribute('pathLength', '100');
    path.style.strokeDasharray = '100 100';
    path.style.strokeDashoffset = '100';
    path.style.opacity = '0';
    tl.set(path, { opacity: 1 }, t);
    tl.fromTo(path, { strokeDashoffset: 100 }, { strokeDashoffset: 0, duration: Math.max(1 / 30, d), ease: 'power1.inOut', immediateRender: false }, t);
  }

  // Sem a lousa desenhada (`quadro: auto`): quando o bloco cai na área livre de um layout (a área já é
  // a lousa do estilo; lousa dentro da lousa não). `quadro: sim`/`nao` vencem.
  function semLousaGiz(v) {
    if (v.quadro === 'nao') return true;
    if (v.quadro === 'sim') return false;
    var t = Number(v.inicio_s) || 0;
    var a = areaLivre(t);
    if (!a) return false;
    if (v.zona === 'area-livre') return true;
    var z = zona(v.zona, t);
    return !!z && z.y < a.y + a.h && z.y + z.h > a.y;
  }

  // Contorno a giz em volta de `el` (o quadro sem a lousa, na área livre): um retângulo desenhado à mão
  // em giz apagado, traçado em `d` s a partir de `t`. Marca o lugar da escrita desde o começo do bloco
  // (a área livre não fica vazia enquanto o giz ainda não escreveu). Devolve o path.
  function contornoGiz(el, tl, t, d, semente) {
    var NS = 'http://www.w3.org/2000/svg';
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 1000 1000');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;left:-14px;top:-14px;width:calc(100% + 28px);height:calc(100% + 28px);overflow:visible;pointer-events:none;';
    var m = 12;
    var lados = [[m, m], [1000 - m, m], [1000 - m, 1000 - m], [m, 1000 - m], [m + 6, m + 4]];
    var path = document.createElementNS(NS, 'path');
    path.setAttribute('d', tracoGiz(function (u) {
      var k = Math.min(3.999, u * 4), i = Math.floor(k), f = k - i, a = lados[i], b = lados[i + 1];
      return { x: a[0] + (b[0] - a[0]) * f, y: a[1] + (b[1] - a[1]) * f };
    }, 48, 5, semente || 71));
    path.setAttribute('fill', 'none');
    path.setAttribute('stroke', token('--cor-texto-suave', '#B9C3B5'));
    path.setAttribute('stroke-width', '7');
    path.setAttribute('stroke-linecap', 'round');
    path.setAttribute('stroke-linejoin', 'round');
    path.setAttribute('vector-effect', 'non-scaling-stroke');
    svg.appendChild(path);
    filtrosGiz();
    svg.style.filter = 'url(#se-texto-giz)';
    el.appendChild(svg);
    desenharGiz(tl, path, t, d);
    return path;
  }

  // Moldura de madeira (--moldura: madeira) em volta de `el` (o fundo de uma tela cheia).
  function molduraMadeira(el, espessura) {
    if (!el || el.querySelector('.se-moldura-madeira')) return;
    var e = Math.max(6, Math.round(espessura || 22));
    var m = document.createElement('div');
    m.className = 'se-moldura-madeira';
    var madeira = token('--cor-madeira', '#8B5E3C');
    m.style.cssText =
      'position:absolute;inset:0;pointer-events:none;box-sizing:border-box;border-radius:inherit;border:' + e + 'px solid ' + madeira + ';' +
      // Moldura chanfrada: luz em cima e à esquerda, sombra embaixo e à direita (sem padrão repetido).
      'border-color:color-mix(in srgb,' + madeira + ' 86%,#fff) color-mix(in srgb,' + madeira + ' 80%,#000) color-mix(in srgb,' + madeira + ' 72%,#000) color-mix(in srgb,' + madeira + ' 92%,#fff);' +
      'box-shadow:inset 0 0 0 2px rgba(0,0,0,0.4),inset 0 10px 18px rgba(0,0,0,0.35),0 0 0 2px rgba(0,0,0,0.35);';
    el.appendChild(m);
  }

  // ------------------------------------------------------------ respiração e formas orgânicas (V30)

  // Relógio de respiração do estilo (`movimento.respiracao`, V20; Sessão): sem o campo, as variáveis
  // valem 0s e `ativa` é falso (os blocos ficam parados, como em todo estilo de antes).
  function respiracao() {
    var i = Math.max(0, segundos('--respiracao-inspirar', 0));
    var e = Math.max(0, segundos('--respiracao-expirar', 0));
    return { inspirar: i, expirar: e, ciclo: i + e, ativa: i > 0 && e > 0 };
  }
  // Fase no instante t (s): sobe de 0 a 1 em `inspirar` e desce a 0 em `expirar`, em cosseno (sem tranco).
  function respirar(t, r) {
    r = r || respiracao();
    if (!r.ativa) return 0;
    var p = ((t % r.ciclo) + r.ciclo) % r.ciclo;
    if (p < r.inspirar) return 0.5 - 0.5 * Math.cos((Math.PI * p) / r.inspirar);
    return 0.5 + 0.5 * Math.cos((Math.PI * (p - r.inspirar)) / r.expirar);
  }
  // Forma orgânica fechada: `pontos` raios em volta do centro, cada um ondulando com fases tiradas da
  // semente (LCG, nunca Math.random), lentamente com t (`velocidade` em voltas por minuto, padrão 1,5),
  // ligados por curvas suaves (Catmull-Rom → Bézier). Mesma semente e mesmo t: o mesmo desenho.
  function formaOrganica(cx, cy, r, semente, t, opcoes) {
    var o = opcoes || {};
    var n = o.pontos || 7;
    var amp = o.amplitude === undefined ? 0.14 : o.amplitude;
    var vel = ((o.velocidade === undefined ? 1.5 : o.velocidade) * 2 * Math.PI) / 60;
    var sx = o.achatar === undefined ? 1 : o.achatar;
    var s = (Math.abs(Math.round(semente || 1)) % 2147483646) + 1;
    function sorte() { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }
    var pts = [];
    for (var k = 0; k < n; k++) {
      var f1 = sorte() * 2 * Math.PI, f2 = sorte() * 2 * Math.PI, base = 1 + (sorte() - 0.5) * amp;
      var a = (k / n) * 2 * Math.PI + (sorte() - 0.5) * 0.3;
      var rr = r * (base + amp * 0.6 * Math.sin(vel * t + f1) + amp * 0.4 * Math.sin(vel * 0.63 * t + f2));
      pts.push([cx + rr * Math.cos(a) * sx, cy + rr * Math.sin(a)]);
    }
    var d = '';
    for (var i = 0; i < n; i++) {
      var p0 = pts[(i - 1 + n) % n], p1 = pts[i], p2 = pts[(i + 1) % n], p3 = pts[(i + 2) % n];
      if (i === 0) d += 'M' + p1[0].toFixed(1) + ' ' + p1[1].toFixed(1);
      var c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
      var c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
      d += ' C' + c1[0].toFixed(1) + ' ' + c1[1].toFixed(1) + ' ' + c2[0].toFixed(1) + ' ' + c2[1].toFixed(1) + ' ' + p2[0].toFixed(1) + ' ' + p2[1].toFixed(1);
    }
    return d + ' Z';
  }

  // ------------------------------------------------------------ texto preso ao cenário (V20)

  // Mesma conta de scripts/plano-cenario.ts (lerCantos, matrizCenario).
  function cantosCenario(texto) {
    var pares = String(texto || '').split(/[,;]/).map(function (p) { return p.trim().split(/\s+/).map(Number); }).filter(function (p) { return p.length === 2; });
    if (pares.length !== 4) return null;
    for (var i = 0; i < 4; i++) for (var k = 0; k < 2; k++) if (!(pares[i][k] >= 0 && pares[i][k] <= 100)) return null;
    return pares.map(function (p) { return { x: (p[0] / 100) * LARGURA, y: (p[1] / 100) * ALTURA }; });
  }
  function planoCenario(el, w, h, cantos) {
    var src = [[0, 0], [w, 0], [w, h], [0, h]];
    var M = [];
    for (var i = 0; i < 4; i++) {
      var x = src[i][0], y = src[i][1], u = cantos[i].x, v = cantos[i].y;
      M.push([x, y, 1, 0, 0, 0, -u * x, -u * y, u]);
      M.push([0, 0, 0, x, y, 1, -v * x, -v * y, v]);
    }
    for (var c = 0; c < 8; c++) {
      var p = c;
      for (var r = c + 1; r < 8; r++) if (Math.abs(M[r][c]) > Math.abs(M[p][c])) p = r;
      var tmp = M[c]; M[c] = M[p]; M[p] = tmp;
      if (Math.abs(M[c][c]) < 1e-12) return false;
      for (r = 0; r < 8; r++) {
        if (r === c) continue;
        var f = M[r][c] / M[c][c];
        for (var k = c; k <= 8; k++) M[r][k] -= f * M[c][k];
      }
    }
    var s = M.map(function (l, i) { return l[8] / l[i]; });
    var m = [s[0], s[3], 0, s[6], s[1], s[4], 0, s[7], 0, 0, 1, 0, s[2], s[5], 0, 1];
    el.style.transformOrigin = '0 0';
    el.style.transform = 'matrix3d(' + m.map(function (n) { return Number(n.toFixed(9)); }).join(', ') + ')';
    return true;
  }

  // Cena em tela cheia: abre o espaço vertical da composição até o conteúdo, já na escala final,
  // cobrir `fracao` da altura da área (a largura costuma limitar a escala: o texto não cresce mais).
  // `aplicar(px)` distribui os px a mais (nos espaços entre os itens; 0 = desfaz); `ajustar` é a
  // função devolvida pelo SE.encaixar. Refaz quando as fontes carregam.
  function ocupar(esc, z, opcoes) {
    var fr = opcoes.fracao || 0.64;
    var amp = opcoes.ampliar > 1 ? opcoes.ampliar : 1;
    function refazer() {
      opcoes.aplicar(0);
      var w = esc.offsetWidth, h = esc.offsetHeight;
      if (w && h) {
        var sw = Math.min(amp, z.w / w);
        var alvo = Math.min(z.h, (fr * z.h) / sw);
        if (h < alvo) opcoes.aplicar(alvo - h);
      }
      if (opcoes.ajustar) opcoes.ajustar();
    }
    refazer();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(refazer, function () {});
    return refazer;
  }

  // ------------------------------------------------------------ interfaces recriadas (V08)

  // Encaixa uma interface na zona: `pos` vira o retângulo da zona (flex, centrado) e `esc`, o
  // embrulho da interface, é reduzido (escala, nunca ampliado) até caber em z.w × z.h. A interface
  // é diagramada no tamanho natural (fontes e paddings do estilo) e só a escala muda com a zona:
  // a área livre de um layout (V05) é mais baixa que os terços. Refaz quando as fontes carregam
  // (a altura depende delas). Devolve a função de ajuste (para chamar depois de um SE.caber).
  // Centro da massa visual (x, em px da página) de `raiz`: os textos (por linha) e os elementos de
  // `seletor`, cada um pesando a sua área.
  function massaX(raiz, seletor) {
    var soma = 0, peso = 0;
    function somar(r) {
      var a = r.width * r.height;
      if (a <= 0) return;
      soma += (r.left + r.width / 2) * a;
      peso += a;
    }
    var it = document.createTreeWalker(raiz, NodeFilter.SHOW_TEXT);
    var n;
    while ((n = it.nextNode())) {
      if (!n.nodeValue || !n.nodeValue.trim()) continue;
      var el = n.parentElement;
      if (el && getComputedStyle(el).display === 'none') continue;
      var rg = document.createRange();
      rg.selectNodeContents(n);
      Array.prototype.forEach.call(rg.getClientRects(), somar);
    }
    if (seletor) Array.prototype.forEach.call(raiz.querySelectorAll(seletor), function (e) { somar(e.getBoundingClientRect()); });
    return peso ? soma / peso : null;
  }

  function centrarMassa(pos, esc, z, seletor) {
    pos.style.translate = '0px 0px';
    var m = massaX(esc, seletor);
    if (m == null) return;
    var r = esc.getBoundingClientRect();
    // Meio-termo entre o centro da caixa e o da massa: nenhum dos dois fica longe do centro da zona.
    var dx = z.x + z.w / 2 - (m + (r.left + r.width / 2)) / 2;
    dx = Math.max(z.x - r.left, Math.min(z.x + z.w - r.right, dx));
    pos.style.translate = Math.round(dx) + 'px 0px';
  }

  function encaixar(pos, esc, z, opcoes) {
    // opcoes.ampliar (V10, cena em tela cheia): escala máxima acima de 1, para a cena ocupar a área;
    // opcoes.preencher: fração de z.h que o conteúdo pode ocupar (padrão 1).
    // opcoes.largura (V11): fração de z.w que o conteúdo pode ocupar (padrão 1);
    // opcoes.otico (V11): seletor dos elementos com peso visual além do texto (ex.: '.no'). Com ele,
    // a composição anda na horizontal até o centro da zona ficar no meio do caminho entre o centro
    // da caixa e o centro da massa visual (texto + esses elementos, pela área), sem sair da zona:
    // uma coluna de nós à esquerda com textos curtos deixaria o peso à esquerda mesmo com a caixa
    // centrada (QA: desequilibrio-horizontal).
    var amp = opcoes && opcoes.ampliar > 1 ? opcoes.ampliar : 1;
    var fr = opcoes && opcoes.preencher > 0 ? Math.min(1, opcoes.preencher) : 1;
    var fl = opcoes && opcoes.largura > 0 ? Math.min(1, opcoes.largura) : 1;
    var otico = opcoes && opcoes.otico;
    pos.style.left = z.x + 'px';
    pos.style.top = z.y + 'px';
    pos.style.width = z.w + 'px';
    pos.style.height = z.h + 'px';
    function ajustar() {
      var w = esc.offsetWidth;
      var h = esc.offsetHeight;
      var s = w && h ? Math.min(amp, (z.w * fl) / w, (z.h * fr) / h) : 1;
      gsap.set(esc, { scale: s, transformOrigin: '50% 50%' });
      esc.setAttribute('data-escala', s.toFixed(3));
      if (otico) centrarMassa(pos, esc, z, otico);
    }
    ajustar();
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(ajustar, function () {});
    return ajustar;
  }

  // Digitação (V08): `el` recebe o texto, um <span> por caractere (invisíveis até a vez deles),
  // então a diagramação final já está pronta e nada muda de lugar enquanto digita. O cursor é
  // um filete (box-shadow, que não ocupa espaço) no último caractere visível; antes do primeiro,
  // num marcador de largura zero. `agendar(tl, t0, t1, cor)` distribui os caracteres de t0 a t1
  // (cada um num quadro de 30 fps); `piscar(tl, de, ate)` faz o cursor piscar parado;
  // `esconder(tl, t)` tira o cursor.
  function digitacao(el, texto) {
    el.textContent = '';
    var marca = document.createElement('span');
    marca.style.display = 'inline-block';
    marca.style.width = '0px';
    marca.style.height = '1.05em';
    marca.style.verticalAlign = '-0.18em';
    el.appendChild(marca);
    var chars = Array.from(String(texto || '')).map(function (c) {
      var s = document.createElement('span');
      s.textContent = c;
      s.style.opacity = '0';
      el.appendChild(s);
      return s;
    });
    var dono = marca;
    var cor = '#FFFFFF';
    var filete = function () {
      return Math.max(3, Math.round(parseFloat(getComputedStyle(el).fontSize) * 0.07)) + 'px 0 0 0 ' + cor;
    };
    return {
      chars: chars,
      marca: marca,
      agendar: function (tl, t0, t1, corCursor) {
        cor = corCursor || cor;
        var n = chars.length;
        var anterior = marca;
        chars.forEach(function (s, i) {
          var t = n > 1 ? t0 + (i * (t1 - t0)) / (n - 1) : t0;
          t = Math.round(t * 30) / 30;
          tl.set(s, { opacity: 1, boxShadow: filete() }, t);
          tl.set(anterior, { boxShadow: 'none' }, t);
          anterior = s;
        });
        dono = anterior;
        return chars.length ? Math.round(t1 * 30) / 30 : t0;
      },
      piscar: function (tl, de, ate, alvo) {
        var quem = alvo || dono;
        for (var t = de, ligado = true; t < ate - 1e-6; t += 0.5, ligado = !ligado) {
          tl.set(quem, { boxShadow: ligado ? filete() : 'none' }, Math.round(t * 30) / 30);
        }
      },
      esconder: function (tl, t) {
        tl.set([marca].concat(chars), { boxShadow: 'none' }, t);
      },
    };
  }

  // Ícones genéricos de linha (viewBox 0 0 24 24, traço em currentColor): nenhum é logotipo
  // de marca. Use `<svg viewBox="0 0 24 24">` com fill none e stroke currentColor e ponha
  // `icone(nome)` no innerHTML.
  var ICONES = {
    chat: '<path d="M4 5h16v11H9l-5 4z"/>',
    video: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 9l5 3-5 3z"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    documento: '<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4M9 12h6M9 16h6"/>',
    grafico: '<path d="M4 20V4M4 20h16"/><path d="M8 16v-4M12 16V8M16 16v-6"/>',
    musica: '<path d="M9 18V6l10-2v12"/><circle cx="7" cy="18" r="2"/><circle cx="17" cy="16" r="2"/>',
    edicao: '<circle cx="6" cy="7" r="2.5"/><circle cx="6" cy="17" r="2.5"/><path d="M8.2 8.4L20 17M8.2 15.6L20 7"/>',
    ia: '<path d="M11 4l1.8 5.2L18 11l-5.2 1.8L11 18l-1.8-5.2L4 11l5.2-1.8z"/><path d="M18.5 3v4M16.5 5h4"/>',
    loja: '<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>',
    calendario: '<rect x="4" y="5" width="16" height="15" rx="2"/><path d="M4 10h16M8 3v4M16 3v4"/>',
    enviar: '<path d="M12 19V5M6 11l6-6 6 6"/>',
    coracao: '<path d="M12 20s-7.5-4.6-7.5-10.2A4.2 4.2 0 0 1 12 7.4a4.2 4.2 0 0 1 7.5 2.4C19.5 15.4 12 20 12 20z"/>',
    sino: '<path d="M6 16v-5a6 6 0 0 1 12 0v5l2 2H4z"/><path d="M10 20.5a2 2 0 0 0 4 0"/>',
    casa: '<path d="M4 11l8-7 8 7v9H4z"/><path d="M10 20v-5h4v5"/>',
    pasta: '<path d="M3 6h7l2 2h9v11H3z"/>',
    pessoa: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    ajustes: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3M5.6 5.6l2.1 2.1M16.3 16.3l2.1 2.1M5.6 18.4l2.1-2.1M16.3 7.7l2.1-2.1"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    lupa: '<circle cx="11" cy="11" r="6"/><path d="M16 16l4 4"/>',
  };
  function icone(nome) {
    return ICONES[nome] || ICONES.chat;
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

  // ------------------------------------------------------------ recorte da pessoa (T15)

  // Recortes da pessoa (assets/pessoa.webm, alfa = máscara) que o compositor montou
  // para a instância de um bloco com usa_rastreamento "mascara": <video> com
  // data-seueditor-pessoa="<instância>", com z-index logo acima do host do bloco.
  // Procurados no documento da página (como camera()).
  function pessoa(instancia) {
    return Array.prototype.slice.call(document.querySelectorAll('[data-seueditor-pessoa]')).filter(function (el) {
      return el.getAttribute('data-seueditor-pessoa') === instancia;
    });
  }

  // ------------------------------------------------------------ efeitos com máscara (V07)

  // Dados que o compositor prepara para os blocos do V07, por instância, em
  // <script type="application/json" id="seueditor-efeitos">: { "<instância>": { recorte,
  // contorno } }. recorte = { ok, codigo, mensagem } (a qualidade do recorte no trecho,
  // scripts/efeitos-mascara.ts); contorno = { pontos, afastamento, quadros: [[x0, y0, ...], ...] }
  // (um contorno por quadro do bloco, em px, já suavizado e afastado da pessoa) ou ausente.
  // window.__seueditorEfeitos (testes, ferramentas) vale sem cache.
  var efeitosCache;
  function efeito(instancia) {
    var todos = window.__seueditorEfeitos;
    if (!todos) {
      if (efeitosCache === undefined) {
        efeitosCache = null;
        var el = document.getElementById('seueditor-efeitos');
        if (el) {
          try { efeitosCache = JSON.parse(el.textContent || 'null'); } catch (e) { efeitosCache = null; }
        }
      }
      todos = efeitosCache;
    }
    return (todos && todos[instancia]) || null;
  }

  // Cópias da pessoa recortada (clones-pessoa): <video data-seueditor-clone="<instância>">,
  // montadas pelo compositor abaixo do recorte principal, em ordem (data-clone="1", "2"...).
  function clones(instancia) {
    return Array.prototype.slice.call(document.querySelectorAll('[data-seueditor-clone]')).filter(function (el) {
      return el.getAttribute('data-seueditor-clone') === instancia;
    }).sort(function (a, b) { return Number(a.getAttribute('data-clone')) - Number(b.getAttribute('data-clone')); });
  }

  // Embrulho mais externo de um vídeo da pessoa (look e layout envolvem o <video>): é nele que
  // um bloco põe posição e opacidade, para o look e o layout continuarem valendo por dentro.
  function embrulho(el) {
    var e = el;
    while (e.parentElement && /(^| )(look-v|layout-v)( |$)/.test(e.parentElement.className || '')) e = e.parentElement;
    return e;
  }

  // ------------------------------------------------------------ qualidade do rastreamento (T15)

  // Limiares do fallback seguro. Os mesmos de LIMIARES_RASTREAMENTO em
  // scripts/rastreamento.ts (avaliarTrecho), que o montador usa antes de montar:
  // os dois têm de dar o mesmo veredito (conferido em testes/blocos-rastreamento.test.ts).
  var LIMIARES = {
    fracaoRosto: 0.9,       // amostras do trecho com rosto (detectado ou interpolado)
    confiancaMin: 0.6,      // confiança do detector para a amostra contar como confiável
    fracaoConfiavel: 0.8,   // amostras com rosto detectado (não interpolado) e confiança >= confiancaMin
    saltoMaxPx: 150,        // maior salto do centro dos olhos, em px do quadro 1080×1920 por 0,1 s (fora dos cortes)
    fracaoPessoa: 0.9,      // amostras com a caixa da pessoa (máscara), só para usa = "mascara"
  };

  // Avalia o rastreamento no trecho [inicio, inicio + dur] (segundos da composição).
  // usa: "rosto" ou "mascara". Devolve { ok, codigo, mensagem, medidas }; codigo é
  // "rastreamento-ausente", "rosto-ausente", "confianca-baixa", "rastreamento-instavel"
  // ou "mascara-ausente" (o primeiro que falhar, nessa ordem).
  function avaliarRastreamento(inicio, dur, usa) {
    var r = dadosRosto();
    var fim = inicio + dur;
    var medidas = { amostras: 0, fracaoRosto: 0, fracaoConfiavel: 0, saltoMaxPx: 0, fracaoPessoa: 0 };
    function saida(codigo, mensagem) {
      return { ok: !codigo, codigo: codigo || null, mensagem: mensagem || null, medidas: medidas, limiares: LIMIARES };
    }
    if (!r || !r.amostras || !r.amostras.length) return saida('rastreamento-ausente', 'Sem rosto da edição (#seueditor-rosto).');
    var a = r.amostras.filter(function (x) { return x.t >= inicio - 1e-6 && x.t <= fim + 1e-6; });
    if (!a.length) {
      // Trecho mais curto que o passo das amostras: a mais próxima do meio.
      var meio = inicio + dur / 2;
      var melhor = r.amostras[0];
      r.amostras.forEach(function (x) { if (Math.abs(x.t - meio) < Math.abs(melhor.t - meio)) melhor = x; });
      a = [melhor];
    }
    var n = a.length;
    // Trecho da edição (rosto.origem) de cada instante: o salto num corte não conta.
    var origem = r.origem || [];
    function trecho(t) {
      for (var i = 0; i < origem.length; i++) if (t >= origem[i].inicio_s - 1e-6 && t < origem[i].fim_s - 1e-6) return i;
      return -1;
    }
    var comRosto = 0, confiaveis = 0, comPessoa = 0, salto = 0, anterior = null;
    a.forEach(function (x) {
      if (x.detectado) comRosto++;
      if (x.detectado && !x.interpolado && x.confianca != null && x.confianca >= LIMIARES.confiancaMin) confiaveis++;
      if (x.pessoa && x.pessoa.caixa) comPessoa++;
      var c = x.detectado && x.olhos && x.olhos.centro ? { x: x.olhos.centro.x, y: x.olhos.centro.y, t: x.t, k: trecho(x.t) } : null;
      // Salto como velocidade em px por 0,1 s (o rosto da edição pode vir com uma amostra por quadro).
      if (c && anterior && c.k === anterior.k && c.t - anterior.t > 1e-6) {
        var d = Math.hypot((c.x - anterior.x) * LARGURA, (c.y - anterior.y) * ALTURA);
        salto = Math.max(salto, (d * 0.1) / (c.t - anterior.t));
      }
      anterior = c;
    });
    var arred = function (v) { return Math.round(v * 1000) / 1000; };
    medidas = { amostras: n, fracaoRosto: arred(comRosto / n), fracaoConfiavel: arred(confiaveis / n), saltoMaxPx: Math.round(salto * 10) / 10, fracaoPessoa: arred(comPessoa / n) };
    if (medidas.fracaoRosto < LIMIARES.fracaoRosto) return saida('rosto-ausente', 'Rosto em só ' + Math.round(medidas.fracaoRosto * 100) + '% do trecho.');
    if (medidas.fracaoConfiavel < LIMIARES.fracaoConfiavel) return saida('confianca-baixa', 'Rastreamento confiável em só ' + Math.round(medidas.fracaoConfiavel * 100) + '% do trecho.');
    if (medidas.saltoMaxPx > LIMIARES.saltoMaxPx) return saida('rastreamento-instavel', 'O rosto salta ' + Math.round(medidas.saltoMaxPx) + ' px entre duas amostras.');
    if (usa === 'mascara' && (!r.mascara || medidas.fracaoPessoa < LIMIARES.fracaoPessoa)) {
      return saida('mascara-ausente', r.mascara ? 'Máscara da pessoa em só ' + Math.round(medidas.fracaoPessoa * 100) + '% do trecho.' : 'A edição não tem máscara da pessoa (rosto.mascara = null).');
    }
    return saida(null, null);
  }

  // Suavização gaussiana (sem atraso: usa os quadros dos dois lados) de uma série
  // de objetos com campos numéricos; null nos buracos é preenchido com o vizinho
  // mais próximo antes. Pesos positivos que somam 1: o resultado fica dentro dos
  // limites da série (o que foi preso à safe zone continua nela).
  function suavizar(serie, sigmaQuadros) {
    var n = serie.length;
    var cheia = serie.slice();
    var ultimo = null, i, k;
    for (i = 0; i < n; i++) { if (cheia[i]) ultimo = cheia[i]; else cheia[i] = ultimo; }
    ultimo = null;
    for (i = n - 1; i >= 0; i--) { if (cheia[i]) ultimo = cheia[i]; else cheia[i] = ultimo; }
    if (!n || !cheia[0]) return null;
    if (!(sigmaQuadros > 0)) return cheia;
    var raio = Math.ceil(3 * sigmaQuadros);
    var pesos = [];
    for (k = -raio; k <= raio; k++) pesos.push(Math.exp(-(k * k) / (2 * sigmaQuadros * sigmaQuadros)));
    var chaves = Object.keys(cheia[0]).filter(function (c) { return typeof cheia[0][c] === 'number'; });
    return cheia.map(function (_, i) {
      var soma = {}, total = 0;
      chaves.forEach(function (c) { soma[c] = 0; });
      for (var k = -raio; k <= raio; k++) {
        var j = Math.min(n - 1, Math.max(0, i + k));
        var w = pesos[k + raio];
        total += w;
        chaves.forEach(function (c) { soma[c] += cheia[j][c] * w; });
      }
      chaves.forEach(function (c) { soma[c] /= total; });
      return soma;
    });
  }

  // Série por quadro (q = 0 .. round(dur·30)) de alvo(rosto, q), com o rosto da edição
  // no instante inicio + q/30 (null sem rosto), suavizada com sigma em segundos.
  // alvo devolve um objeto numérico ou null. null se não houver rosto em nenhum quadro.
  function trajetoria(inicio, dur, alvo, sigmaS) {
    var n = Math.max(1, Math.round(dur * 30)) + 1;
    var serie = [];
    for (var q = 0; q < n; q++) {
      var r = rostoEm(inicio + q / 30);
      serie.push(r ? alvo(r, q) : null);
    }
    return suavizar(serie, (sigmaS || 0) * 30);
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
      var item = {
        t: t,
        bloco: bloco ? bloco.getAttribute('data-seueditor-bloco') : null,
        instancia: inst ? inst.getAttribute('data-composition-id') : null,
        papel: el.getAttribute('data-qa-caixa') || 'conteudo',
        x: (r.left - rr.left) * escala,
        y: (r.top - rr.top) * escala,
        w: r.width * escala,
        h: r.height * escala,
        opacidade: op,
      };
      // Texto sem fundo próprio (CONTRATO 2.7): opacidade do véu escuro atrás dele e a cor do texto,
      // para o QA medir o contraste com o vídeo (contraste-blocos).
      var veu = el.getAttribute('data-qa-fundo');
      if (veu !== null && veu !== '') {
        item.fundo = parseFloat(veu) || 0;
        item.cor = getComputedStyle(el).color;
      }
      saida.push(item);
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

  // Texto na borda do card (CONTRATO 2.7, data-qa-card): para cada elemento com fundo próprio
  // visível, a folga entre o texto e a borda dele, na diagramação (sem as transformações de
  // animação: a batida com sobra e os deslizes de entrada ficam de fora; o que conta é o texto
  // caber no card). Horizontal: a tinta dos textos (Range); vertical: a caixa do elemento de
  // bloco que tem o texto (a caixa de linha da fonte display passa da letra). Os textos são os
  // do próprio card e os dos elementos com data-qa-card-de="<id do card>" (placa atrás de um
  // texto irmão). O padding exigido é o do CSS ou o declarado no atributo ("x y", em px).
  var estiloNeutro = null;
  function neutralizar(raiz, sim) {
    if (!estiloNeutro) {
      estiloNeutro = document.createElement('style');
      estiloNeutro.textContent = '[data-qa-neutro], [data-qa-neutro] * { transform: none !important; translate: none !important; scale: none !important; rotate: none !important; }';
      document.head.appendChild(estiloNeutro);
    }
    if (sim) raiz.setAttribute('data-qa-neutro', '');
    else raiz.removeAttribute('data-qa-neutro');
  }
  function caixaDeBloco(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      if (getComputedStyle(e).display !== 'inline') return e;
    }
    return el;
  }
  /**
   * Integração V21–V30: a parte visível de um elemento, cortada pelos ancestrais com `overflow` que
   * recorta (a coluna de algarismos do numero-gigante esconde a fita que rola; só os algarismos à
   * vista contam no texto-na-borda). `ate`: o último ancestral a conferir. null se nada aparece.
   */
  function recorteVisivel(el, ate) {
    var c = { l: -Infinity, t: -Infinity, r: Infinity, b: Infinity };
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var cs = getComputedStyle(e);
      var hx = cs.overflowX !== 'visible', hy = cs.overflowY !== 'visible';
      if (hx || hy) {
        var r = e.getBoundingClientRect();
        if (hx) { c.l = Math.max(c.l, r.left); c.r = Math.min(c.r, r.right); }
        if (hy) { c.t = Math.max(c.t, r.top); c.b = Math.min(c.b, r.bottom); }
      }
      if (e === ate) break;
    }
    return c.r > c.l && c.b > c.t ? c : null;
  }
  function bordas(t) {
    var cards = document.querySelectorAll('[data-qa-card]');
    if (!cards.length) return [];
    var raiz = raizComposicao();
    var saida = [];
    for (var i = 0; i < cards.length; i++) {
      var card = cards[i];
      if (opacidadeEfetiva(card) < 0.05) continue;
      var blocoEl = card.closest('[data-seueditor-bloco]') || card;
      neutralizar(blocoEl, true);
      try {
        var rr = raiz.getBoundingClientRect();
        var escala = rr.width ? LARGURA / rr.width : 1;
        var rc = card.getBoundingClientRect();
        if (rc.width < 1 || rc.height < 1) continue;
        var cs = getComputedStyle(card);
        var decl = (card.getAttribute('data-qa-card') || '').trim().split(/\s+/).map(parseFloat);
        var pad = isFinite(decl[0])
          ? { esq: decl[0], dir: decl[0], topo: isFinite(decl[1]) ? decl[1] : decl[0], base: isFinite(decl[1]) ? decl[1] : decl[0] }
          : { esq: parseFloat(cs.paddingLeft) || 0, dir: parseFloat(cs.paddingRight) || 0, topo: parseFloat(cs.paddingTop) || 0, base: parseFloat(cs.paddingBottom) || 0 };
        var fontes = [card];
        if (card.id) Array.prototype.push.apply(fontes, document.querySelectorAll('[data-qa-card-de="' + card.id + '"]'));
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        fontes.forEach(function (f) {
          var w = document.createTreeWalker(f, NodeFilter.SHOW_TEXT);
          for (var n = w.nextNode(); n; n = w.nextNode()) {
            if (!/\S/.test(n.nodeValue)) continue;
            var pai = n.parentElement;
            if (!pai || opacidadeEfetiva(pai) < 0.05) continue;
            var rg = document.createRange();
            rg.selectNodeContents(n);
            var rs = rg.getClientRects();
            var achou = false;
            var vis = recorteVisivel(pai, f);
            if (!vis) continue;
            for (var k = 0; k < rs.length; k++) {
              var l = Math.max(rs[k].left, vis.l), r = Math.min(rs[k].right, vis.r);
              if (r - l < 0.5 || Math.min(rs[k].bottom, vis.b) <= Math.max(rs[k].top, vis.t)) continue;
              x0 = Math.min(x0, l); x1 = Math.max(x1, r);
              achou = true;
            }
            if (!achou) continue;
            var cb = caixaDeBloco(pai);
            if (cb === card || cb.contains(card)) {
              // Texto direto no card (pílula, botão): a altura dele é a área de conteúdo do card.
              y0 = Math.min(y0, rc.top + pad.topo / escala); y1 = Math.max(y1, rc.bottom - pad.base / escala);
            } else {
              var rb = cb.getBoundingClientRect();
              y0 = Math.min(y0, Math.max(rb.top, vis.t)); y1 = Math.max(y1, Math.min(rb.bottom, vis.b));
            }
          }
        });
        if (!(x1 > x0) || !(y1 > y0)) continue;
        var bloco = card.closest('[data-seueditor-bloco]');
        var inst = card.closest('[data-composition-id]');
        saida.push({
          t: t,
          bloco: bloco ? bloco.getAttribute('data-seueditor-bloco') : null,
          instancia: inst ? inst.getAttribute('data-composition-id') : null,
          papel: card.getAttribute('data-qa-caixa') || card.id || 'card',
          card: { x: (rc.left - rr.left) * escala, y: (rc.top - rr.top) * escala, w: rc.width * escala, h: rc.height * escala },
          texto: { x: (x0 - rr.left) * escala, y: (y0 - rr.top) * escala, w: (x1 - x0) * escala, h: (y1 - y0) * escala },
          padding: pad,
        });
      } finally {
        neutralizar(blocoEl, false);
      }
    }
    return saida;
  }

  // Avisos dos blocos (fallback do rastreamento, T15). O bloco registra na montagem
  // (determinístico, antes de qualquer quadro) e pode refazer quando a fonte carrega;
  // o QA (T18) e o montador (T16) leem com SeuEditor.qa.avisos() depois de carregar a
  // página e as fontes. Um aviso por instância: o mais recente vale; retirarAviso(instancia)
  // apaga. Formato: { instancia, bloco, codigo, mensagem, fallback, medidas }.
  function aviso(a) {
    retirarAviso(a.instancia);
    window.__seueditorAvisos.push(a);
    // Também no console (aparece no log do render e do preview).
    if (window.console && console.warn) console.warn('[seueditor] aviso ' + a.instancia + ' (' + a.bloco + '): ' + a.codigo + ' · ' + a.mensagem);
  }

  function retirarAviso(instancia) {
    var lista = window.__seueditorAvisos || [];
    window.__seueditorAvisos = lista.filter(function (x) { return x.instancia !== instancia; });
  }

  function avisos() {
    return (window.__seueditorAvisos || []).slice();
  }

  window.SeuEditor = {
    versao: 1,
    quadro: { largura: LARGURA, altura: ALTURA },
    token: token,
    corExtra: corExtra,
    numero: numero,
    segundos: segundos,
    easing: easing,
    variaveis: variaveis,
    lista: lista,
    rostoEm: rostoEm,
    rosto: dadosRosto,
    legenda: legenda,
    zona: zona,
    foraDoRosto: foraDoRosto,
    faixaHorizontal: faixaHorizontal,
    layout: layout,
    caber: caber,
    desfoque: desfoque,
    entrarDesfocado: entrarDesfocado,
    camera: camera,
    encaixar: encaixar,
    cenaCheia: cenaCheia,
    textoSobreSuperficie: textoSobreSuperficie,
    contraste: contrasteCores,
    opacidadePlaca: opacidadePlaca,
    corLegivel: corLegivel,
    corDoCenario: corDoCenario,
    traco: traco,
    aplicarTraco: aplicarTraco,
    inclinarTarja: inclinarTarja,
    tarjaComAcento: tarjaComAcento,
    faixaSeguranca: faixaSeguranca,
    cantosCenario: cantosCenario,
    respiracao: respiracao,
    respirar: respirar,
    formaOrganica: formaOrganica,
    planoCenario: planoCenario,
    ocupar: ocupar,
    digitacao: digitacao,
    icone: icone,
    icones: Object.keys(ICONES),
    pessoa: pessoa,
    efeito: efeito,
    clones: clones,
    embrulho: embrulho,
    avaliarRastreamento: avaliarRastreamento,
    limiaresRastreamento: LIMIARES,
    suavizar: suavizar,
    trajetoria: trajetoria,
    texturaTexto: texturaTexto,
    giz: { semLousa: semLousaGiz, contorno: contornoGiz, cor: corGiz, palavras: palavrasGiz, escrita: escritaGiz, janelas: janelasGiz, traco: tracoGiz, desenhar: desenharGiz, moldura: molduraMadeira, filtros: filtrosGiz, cps: GIZ_CPS },
    qa: { caixas: caixas, bordas: bordas, aviso: aviso, retirarAviso: retirarAviso, avisos: avisos },
  };
})();
