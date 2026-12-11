// Medições do QA (T18): tudo o que precisa de processo (Chrome do motor e
// ffmpeg/ffprobe). As regras ficam em `qa.ts` (puro).
//
// - Visual: a composição (`composicao/index.html`) é montada numa página de
//   QA, fora da pasta da composição (`trabalho/qa/`, com `assets/` e `blocos/`
//   ligados), do jeito que o HyperFrames monta: cada host recebe o `<template>`
//   do `bloco.html` com as variáveis da instância. Os vídeos ficam sem `src`
//   (só a transformação da câmera importa). Para cada quadro, a página mostra
//   os clipes do intervalo, posiciona as timelines (com o adianto de 0,5 ms do
//   host) e devolve `SeuEditor.qa.caixas(t)` e a transformação do vídeo base.
// - Fundo da legenda: luminância de quadros do vídeo base (ou do B-roll) em
//   270×480, para o contraste.
// - Áudio: PCM float do arquivo final (MP4 ou WAV), medido em TS, e o
//   `ebur128` do ffmpeg para LUFS integrado e pico verdadeiro.
// - MP4: ffprobe (streams e pacotes) e uma decodificação completa.

import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ErroSeuEditor } from './erros.ts';
import { abrirChrome, executarBinario, type PaginaChrome } from './motor.ts';
import { ATRASO_ETAPA_QA_S, type CaixaMedida, type ConteudoMedido, type EtapaMedida, type InstanciaMedida, type MedicaoVisual, type QuadroMedido } from './qa.ts';
import type { TextoMedido } from './qa-acabamento.ts';

export const FPS_QA = 30;
export const LARGURA_FUNDO = 270;
export const ALTURA_FUNDO = 480;

// ------------------------------------------------------------ página de QA

const SCRIPT_PAGINA = `
(function () {
  var erros = [];
  window.addEventListener('error', function (e) { erros.push(String(e.message || e)); });
  var blocos = JSON.parse(document.getElementById('qa-blocos').textContent);
  var hosts = [];
  var clipes = [];
  window.__qaMontar = function () {
    var main = document.getElementById('main');
    Array.prototype.slice.call(main.querySelectorAll('[data-composition-src]')).forEach(function (host) {
      var id = host.id;
      var src = host.getAttribute('data-composition-src');
      var texto = blocos[src];
      if (texto == null) { erros.push('bloco ausente: ' + src); return; }
      var tpl = document.createElement('template');
      tpl.innerHTML = texto;
      var interno = tpl.content.querySelector('template');
      var conteudo = interno ? interno.content : tpl.content;
      host.id = id + '--qa-host';
      host.removeAttribute('data-composition-id');
      host.style.position = 'absolute';
      host.style.left = '0px';
      host.style.top = '0px';
      host.style.width = '1080px';
      host.style.height = '1920px';
      var vals = {};
      try { vals = JSON.parse(host.getAttribute('data-variable-values') || '{}'); } catch (e) { erros.push('variáveis inválidas: ' + id); }
      var scripts = [];
      Array.prototype.forEach.call(conteudo.childNodes, function (n) {
        if (n.nodeName === 'SCRIPT') scripts.push(n.textContent);
        else host.appendChild(document.importNode(n, true));
      });
      window.__hyperframes = { getVariables: function () { return vals; } };
      scripts.forEach(function (c) {
        var s = document.createElement('script');
        s.textContent = c;
        host.appendChild(s);
      });
      var ini = parseFloat(host.getAttribute('data-start'));
      var dur = parseFloat(host.getAttribute('data-duration'));
      var raiz = document.getElementById(id);
      hosts.push({ id: id, ini: ini, fim: ini + dur });
    });
    hosts.sort(function (a, b) { return a.ini - b.ini; });
    Array.prototype.slice.call(main.querySelectorAll('.clip')).forEach(function (el) {
      var ini = parseFloat(el.getAttribute('data-start'));
      var dur = parseFloat(el.getAttribute('data-duration'));
      if (isFinite(ini) && isFinite(dur)) clipes.push({ el: el, ini: ini, fim: ini + dur, vis: true });
    });
    return erros.slice();
  };
  window.__qaInstancias = function () {
    var main = document.getElementById('main');
    var out = [];
    Array.prototype.slice.call(main.querySelectorAll('.clip')).forEach(function (el) {
      var ini = parseFloat(el.getAttribute('data-start'));
      var dur = parseFloat(el.getAttribute('data-duration'));
      var id = el.id.replace(/--qa-host$/, '');
      var raiz = el.getAttribute('data-composition-src') ? document.getElementById(id) : null;
      var tipo = el.getAttribute('data-composition-src') ? 'bloco' : el.getAttribute('data-seueditor-extra') ? 'extra' : el.getAttribute('data-seueditor-pessoa') ? 'recorte' : el.tagName.toLowerCase();
      out.push({
        id: id,
        tipo: tipo,
        bloco: raiz ? raiz.getAttribute('data-seueditor-bloco') : el.getAttribute('data-seueditor-extra'),
        inicio: ini,
        fim: ini + dur,
        z: parseFloat(getComputedStyle(el).zIndex) || 0,
        fallback: raiz ? raiz.getAttribute('data-seueditor-fallback') : null,
      });
    });
    return out;
  };
  window.__qaTokens = function () {
    var cs = getComputedStyle(document.documentElement);
    var nomes = ['--cor-texto', '--cor-acento', '--legenda-cor-inativa', '--legenda-cor-ativa', '--legenda-contorno-largura', '--legenda-contorno-cor',
      '--safe-topo', '--safe-base', '--safe-esquerda', '--safe-direita', '--cor-fundo', '--reforco-texto-cor', '--reforco-texto-opacidade',
      '--legenda-tipo', '--legenda-caixa-cor', '--legenda-caixa-opacidade', '--easing-padrao'];
    var out = {};
    nomes.forEach(function (n) { out[n] = cs.getPropertyValue(n).trim(); });
    return out;
  };
  window.__qaErros = function () { return erros.slice(); };
  // V11: caixa do conteúdo visível de cada bloco (texto, imagem, svg, fundos sólidos), sem os
  // fundos de tela inteira nem as decorações em gradiente, para o equilíbrio horizontal.
  window.__qaConteudo = function (ids) {
    var raizRect = document.getElementById('main').getBoundingClientRect();
    var out = [];
    var opac = function (el) {
      var o = 1;
      for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
        var cs = getComputedStyle(e);
        if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
        o *= parseFloat(cs.opacity);
      }
      return o;
    };
    var alfa = function (cor) {
      var m = /rgba?\(([^)]+)\)/.exec(cor || '');
      if (!m) return 0;
      var p = m[1].split(/[ ,\/]+/).filter(Boolean);
      return p.length >= 4 ? parseFloat(p[3]) : 1;
    };
    ids.forEach(function (id) {
      var host = document.getElementById(id + '--qa-host');
      if (!host) return;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      var massa = 0, mx = 0;
      // Superfícies (fundo opaco ou card declarado) já medidas: o que fica dentro delas entra na
      // caixa, mas não no centro de massa (o card centrado domina o texto alinhado à esquerda nele).
      var superficies = [];
      var dentroDeSuperficie = function (el) {
        for (var e = el; e && e !== host; e = e.parentElement) if (superficies.indexOf(e) >= 0) return true;
        return false;
      };
      var soma = function (r, semMassa) {
        if (r.width < 2 || r.height < 2) return;
        if (r.width >= 1080 * 0.95) return; // fundo de tela inteira
        x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
        if (semMassa) return;
        // Centro de massa: cada elemento pesa pela área.
        var a = r.width * r.height;
        massa += a;
        mx += a * (r.left + r.width / 2 - raizRect.left);
      };
      var todos = host.querySelectorAll('*');
      for (var i = 0; i < todos.length; i++) {
        var el = todos[i];
        if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEMPLATE') continue;
        if (el.closest('[data-qa-caixa="legenda"]')) continue;
        // Ornamento de canto (riscos à mão da pílula): decoração de propósito fora do eixo.
        if (el.closest('[data-qa-ornamento]')) continue;
        var cs = getComputedStyle(el);
        if (cs.display === 'none' || cs.visibility === 'hidden') continue;
        var tag = el.tagName;
        var mede = false, superficie = false;
        if (tag === 'IMG' || tag === 'VIDEO' || tag === 'CANVAS') mede = true;
        else if (tag === 'svg' || tag === 'SVG') mede = !el.closest('defs');
        else if (alfa(cs.backgroundColor) >= 0.3) mede = superficie = true;
        // Card declarado pelo bloco (CONTRATO 2.7): pesa pela área mesmo com fundo translúcido.
        else if (el.hasAttribute('data-qa-card') || el.getAttribute('data-qa-caixa') === 'card') mede = superficie = true;
        var interno = dentroDeSuperficie(el.parentElement);
        if (!mede) {
          for (var k = 0; k < el.childNodes.length; k++) {
            var n = el.childNodes[k];
            if (n.nodeType === 3 && n.textContent.trim()) {
              if (opac(el) < 0.3) break;
              var rg = document.createRange();
              rg.selectNodeContents(n);
              soma(rg.getBoundingClientRect(), interno);
            }
          }
          continue;
        }
        if (opac(el) < 0.3) continue;
        var rr = el.getBoundingClientRect();
        if (superficie && rr.width < 1080 * 0.95) superficies.push(el);
        soma(rr, interno);
      }
      if (x1 > x0) out.push([id, Math.round(x0 - raizRect.left), Math.round(y0 - raizRect.top), Math.round(x1 - x0), Math.round(y1 - y0), Math.round(mx / massa)]);
    });
    return out;
  };
  // Etapas dos blocos (data-qa-etapa, CONTRATO 2.7): cada alvo marcado, com o tempo da etapa (s
  // desde o início do bloco) e a ação. [instância, bloco, t, ação, índice no host].
  window.__qaEtapas = function () {
    var out = [];
    hosts.forEach(function (h) {
      var host = document.getElementById(h.id + '--qa-host');
      if (!host) return;
      var raiz = document.getElementById(h.id);
      var bloco = raiz ? raiz.getAttribute('data-seueditor-bloco') : null;
      Array.prototype.forEach.call(host.querySelectorAll('[data-qa-etapa]'), function (el, k) {
        var t = parseFloat(el.getAttribute('data-qa-etapa'));
        if (!isFinite(t)) return;
        out.push([h.id, bloco, t, el.getAttribute('data-qa-etapa-acao') || '', k]);
      });
    });
    return out;
  };
  // No quadro já posicionado (__qaMedir): opacidade efetiva, caixa do alvo e a do card que o contém.
  window.__qaEtapaMedir = function (id, k) {
    var host = document.getElementById(id + '--qa-host');
    var el = host ? host.querySelectorAll('[data-qa-etapa]')[k] : null;
    if (!el) return null;
    var rr = document.getElementById('main').getBoundingClientRect();
    var o = 1;
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') { o = 0; break; }
      o *= parseFloat(cs.opacity);
    }
    var cx = function (r) { return [Math.round((r.left - rr.left) * 10) / 10, Math.round((r.top - rr.top) * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; };
    var card = el.parentElement ? el.parentElement.closest('[data-qa-card]') : null;
    return [Math.round(o * 1000) / 1000, cx(el.getBoundingClientRect()), card && host.contains(card) ? cx(card.getBoundingClientRect()) : null];
  };
  // Esconde (ou mostra de novo) a legenda, para fotografar o fundo que fica sob ela.
  window.__qaLegenda = function (visivel) {
    Array.prototype.forEach.call(document.querySelectorAll('[data-seueditor-bloco="legenda-palavra-ativa"]'), function (el) {
      el.style.visibility = visivel ? '' : 'hidden';
    });
  };
  window.__qaMedir = function (q0, q1, fps) {
    var base = document.getElementById('base');
    var papeis = [];
    var insts = [];
    var out = [];
    for (var q = q0; q < q1; q++) {
      var t = q / fps;
      for (var i = 0; i < clipes.length; i++) {
        var c = clipes[i];
        var vis = t >= c.ini - 1e-6 && t < c.fim - 1e-6;
        if (vis !== c.vis) { c.el.style.display = vis ? '' : 'none'; c.vis = vis; }
      }
      var tls = window.__timelines || {};
      if (tls.main) tls.main.seek(t, false);
      for (var k = 0; k < hosts.length; k++) {
        var h = hosts[k];
        var tl = tls[h.id];
        if (tl && t >= h.ini - 1e-6) tl.seek(t - h.ini, false);
      }
      var cx = window.SeuEditor.qa.caixas(t).map(function (b) {
        var item = [b.instancia, b.bloco, b.papel, Math.round(b.x * 10) / 10, Math.round(b.y * 10) / 10, Math.round(b.w * 10) / 10, Math.round(b.h * 10) / 10, Math.round(b.opacidade * 100) / 100];
        if (b.fundo != null) item.push(b.fundo, b.cor || null);
        return item;
      });
      // Tinta da legenda: a união das linhas de texto (sem a folga da caixa), para a regra do rosto.
      var raizRect = document.getElementById('main').getBoundingClientRect();
      Array.prototype.forEach.call(document.querySelectorAll('[data-qa-caixa="legenda"]'), function (el) {
        var o = 1;
        for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
          var cs = getComputedStyle(e);
          if (cs.display === 'none') { o = 0; break; }
          o *= parseFloat(cs.opacity);
        }
        if (o < 0.05) return;
        var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        Array.prototype.forEach.call(el.querySelectorAll('.linha'), function (l) {
          var r = l.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return;
          x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
        });
        if (x1 <= x0) return;
        var inst = el.closest('[data-composition-id]');
        cx.push([inst ? inst.getAttribute('data-composition-id') : null, 'legenda-palavra-ativa', 'legenda-texto',
          Math.round((x0 - raizRect.left) * 10) / 10, Math.round((y0 - raizRect.top) * 10) / 10, Math.round((x1 - x0) * 10) / 10, Math.round((y1 - y0) * 10) / 10, Math.round(o * 100) / 100]);
      });
      var cam = null;
      if (base) {
        var tr = getComputedStyle(base).transform;
        if (tr && tr !== 'none') {
          var m = new DOMMatrix(tr);
          if (Math.abs(m.a - 1) > 1e-4 || Math.abs(m.e) > 0.05 || Math.abs(m.f) > 0.05) cam = [Math.round(m.a * 10000) / 10000, Math.round(m.e * 10) / 10, Math.round(m.f * 10) / 10];
        }
      }
      // Texto × borda dos cards (data-qa-card), na diagramação.
      var r1 = function (x) { return Math.round(x * 10) / 10; };
      var bd = (window.SeuEditor.qa.bordas ? window.SeuEditor.qa.bordas(t) : []).map(function (b) {
        return [b.instancia, b.bloco, b.papel, [r1(b.card.x), r1(b.card.y), r1(b.card.w), r1(b.card.h)], [r1(b.texto.x), r1(b.texto.y), r1(b.texto.w), r1(b.texto.h)], [b.padding.esq, b.padding.dir, b.padding.topo, b.padding.base]];
      });
      // V25: o menor tamanho efetivo (fonte × escala na tela) de cada família vigiada, a cada 3 quadros.
      out.push([q, cx, cam, bd, window.__qaFamiliasMin && q % 3 === 0 ? medirFontes(raizRect) : null]);
    }
    return out;
  };
  function medirFontes(raizRect) {
    var alvo = window.__qaFamiliasMin, menor = {};
    var todos = document.getElementById('main').querySelectorAll('*');
    for (var i = 0; i < todos.length; i++) {
      var el = todos[i];
      var temTexto = false;
      for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && /\\S/.test(n.nodeValue)) { temTexto = true; break; }
      if (!temTexto) continue;
      var cs = getComputedStyle(el);
      var fam = cs.fontFamily.split(',')[0].trim().replace(/^["']|["']$/g, '');
      if (!(fam in alvo)) continue;
      var r = el.getBoundingClientRect();
      if (r.width < 1 || r.height < 1 || r.right < raizRect.left || r.left > raizRect.right || r.bottom < raizRect.top || r.top > raizRect.bottom) continue;
      var o = 1;
      for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
        var c2 = getComputedStyle(e);
        if (c2.display === 'none' || c2.visibility === 'hidden') { o = 0; break; }
        o *= parseFloat(c2.opacity);
      }
      if (o < 0.3) continue;
      var escala = (function (el, sx, sy) {
        // Texto girado (nome de rua na vertical): a caixa na tela troca largura por altura e a razão
        // caixa/tamanho mede errado (30 px viravam 6 px). Com rotação na cadeia, a escala vem das
        // próprias transformações (raiz do determinante, que a rotação não muda).
        var girado = false, s = 1;
        for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
          var c = getComputedStyle(e);
          if (c.rotate && c.rotate !== 'none' && parseFloat(c.rotate) % 180 !== 0) girado = true;
          if (c.transform && c.transform !== 'none') {
            var m = new DOMMatrixReadOnly(c.transform);
            if (Math.abs(m.b) > 1e-3 || Math.abs(m.c) > 1e-3) girado = true;
            s *= Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
          }
          if (c.scale && c.scale !== 'none') {
            var ps = c.scale.split(' ').map(parseFloat);
            s *= ps.length > 1 ? Math.sqrt(Math.abs(ps[0] * ps[1])) : Math.abs(ps[0]);
          }
        }
        return girado ? s : Math.min(sx > 0 ? sx : 1, sy > 0 ? sy : 1);
      })(el, el.offsetWidth > 0 ? r.width / el.offsetWidth : 1, el.offsetHeight > 0 ? r.height / el.offsetHeight : 1);
      var px = Math.round(parseFloat(cs.fontSize) * escala * 10) / 10;
      if (!(fam in menor) || px < menor[fam][1]) {
        var inst = el.closest('[data-composition-id]');
        menor[fam] = [fam, px, inst ? inst.getAttribute('data-composition-id') : null];
      }
    }
    return Object.keys(menor).map(function (k) { return menor[k]; });
  }
  // Correção visual (QA de acabamento): cada texto visível dos blocos e da legenda no quadro
  // posicionado, com o tamanho efetivo (fonte × escala), a cor, o contorno, a sombra, a linha e a
  // frase da legenda e o que está atrás dele em 3 pontos (cor de card/tarja ou o vídeo), sem contar
  // a sombra nem o halo. A página precisa de viewport 1080×1920 (elementsFromPoint).
  var estiloAlvo = null;
  function rgba(cor) {
    // color-mix(...) sai como color(srgb r g b / a), com os canais de 0 a 1.
    var cm = /color\\(srgb ([^)]+)\\)/.exec(cor || '');
    if (cm) {
      var q = cm[1].split(/[ \\/]+/).filter(Boolean).map(parseFloat);
      return { r: q[0] * 255, g: q[1] * 255, b: q[2] * 255, a: q.length >= 4 ? q[3] : 1 };
    }
    var m = /rgba?\\(([^)]+)\\)/.exec(cor || '');
    if (!m) return null;
    var p = m[1].split(/[ ,\\/]+/).filter(Boolean).map(parseFloat);
    return { r: p[0], g: p[1], b: p[2], a: p.length >= 4 ? p[3] : 1 };
  }
  function hex(c) {
    return '#' + [c.r, c.g, c.b].map(function (v) { var s = Math.round(v).toString(16); return s.length < 2 ? '0' + s : s; }).join('');
  }
  function opacidadeAte(el) {
    var o = 1;
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var cs = getComputedStyle(e);
      if (cs.display === 'none' || cs.visibility === 'hidden') return 0;
      o *= parseFloat(cs.opacity);
    }
    return o;
  }
  function desfocado(el) {
    for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
      var f = getComputedStyle(e).filter || '';
      var m = /blur\\(([0-9.]+)px\\)/.exec(f);
      if (m && parseFloat(m[1]) > 1) return true;
    }
    return false;
  }
  // Fundo pintado por um elemento (ou pelo ::before/::after dele), com a opacidade efetiva.
  function fundoDe(e) {
    var lista = [getComputedStyle(e)];
    var antes = getComputedStyle(e, '::before');
    if (antes.content && antes.content !== 'none') lista.push(antes);
    var depois = getComputedStyle(e, '::after');
    if (depois.content && depois.content !== 'none') lista.push(depois);
    var melhor = null;
    for (var i = 0; i < lista.length; i++) {
      var c = rgba(lista[i].backgroundColor);
      if (!c || c.a <= 0.02) continue;
      var op = i === 0 ? 1 : parseFloat(lista[i].opacity);
      var a = c.a * op * opacidadeAte(e);
      if (!melhor || a > melhor.a) melhor = { cor: hex(c), a: a };
    }
    return melhor;
  }
  window.__qaTextos = function () {
    if (!estiloAlvo) {
      estiloAlvo = document.createElement('style');
      estiloAlvo.textContent = '#main, #main * { pointer-events: auto !important; } .rotulo-cena, .rotulo-cena * { pointer-events: none !important; }';
      document.head.appendChild(estiloAlvo);
    }
    var main = document.getElementById('main');
    var rr = main.getBoundingClientRect();
    var out = [];
    var todos = main.querySelectorAll('[data-seueditor-bloco] *');
    for (var i = 0; i < todos.length; i++) {
      var el = todos[i];
      if (el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.tagName === 'TEMPLATE') continue;
      var nos = [];
      for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) nos.push(n);
      if (!nos.length) continue;
      var op = opacidadeAte(el);
      if (op < 0.5 || desfocado(el)) continue;
      var x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
      nos.forEach(function (t) {
        var rg = document.createRange();
        rg.selectNodeContents(t);
        var r = rg.getBoundingClientRect();
        if (r.width < 1 || r.height < 1) return;
        x0 = Math.min(x0, r.left); y0 = Math.min(y0, r.top); x1 = Math.max(x1, r.right); y1 = Math.max(y1, r.bottom);
      });
      if (!(x1 > x0)) continue;
      // Recorte dos ancestrais (overflow hidden/clip, como a janela do odômetro): só conta a parte
      // visível; texto todo fora da janela não aparece no quadro (correção visual 2).
      var recortado = false;
      for (var an = el; an && an !== main; an = an.parentElement) {
        var ca = getComputedStyle(an);
        // clip-path: inset(...) (a fita que abre da esquerda para a direita): a janela recortada.
        var ci = /^inset\\(([^)]*)\\)/.exec(ca.clipPath || '');
        if (ci) {
          var cr = an.getBoundingClientRect();
          var vs = ci[1].split(/\\s+round\\s+/)[0].trim().split(/\\s+/);
          while (vs.length < 4) vs.push(vs.length === 1 ? vs[0] : vs.length === 2 ? vs[0] : vs[1]);
          var med = function (val, base) { return /%$/.test(val) ? (parseFloat(val) / 100) * base : parseFloat(val) || 0; };
          y0 = Math.max(y0, cr.top + med(vs[0], cr.height)); x1 = Math.min(x1, cr.right - med(vs[1], cr.width));
          y1 = Math.min(y1, cr.bottom - med(vs[2], cr.height)); x0 = Math.max(x0, cr.left + med(vs[3], cr.width));
          if (!(x1 - x0 > 1 && y1 - y0 > 1)) { recortado = true; break; }
        }
        // Máscara horizontal que esmaece as pontas (a fita de cotações): só conta o trecho opaco.
        var mi = ca.webkitMaskImage || ca.maskImage || '';
        if (/^linear-gradient\\(90deg/.test(mi)) {
          var paradas = [];
          mi.replace(/(rgba?\\([^)]*\\))\\s+([\\d.]+)%/g, function (_, c, pct) {
            var a = /rgba\\([^)]*,\\s*([\\d.]+)\\)/.exec(c);
            paradas.push({ opaca: !a || parseFloat(a[1]) >= 0.99, pct: parseFloat(pct) });
            return '';
          });
          var opacas = paradas.filter(function (p) { return p.opaca; });
          if (opacas.length) {
            var mr = an.getBoundingClientRect();
            x0 = Math.max(x0, mr.left + (opacas[0].pct / 100) * mr.width);
            x1 = Math.min(x1, mr.left + (opacas[opacas.length - 1].pct / 100) * mr.width);
            if (!(x1 - x0 > 1)) { recortado = true; break; }
          }
        }
        if (an === el) continue;
        if (ca.overflowX === 'visible' && ca.overflowY === 'visible') continue;
        var ar = an.getBoundingClientRect();
        if (ca.overflowX !== 'visible') { x0 = Math.max(x0, ar.left); x1 = Math.min(x1, ar.right); }
        if (ca.overflowY !== 'visible') { y0 = Math.max(y0, ar.top); y1 = Math.min(y1, ar.bottom); }
        if (!(x1 - x0 > 1 && y1 - y0 > 1)) { recortado = true; break; }
      }
      if (recortado) continue;
      var cs = getComputedStyle(el);
      var cor = rgba(cs.color);
      if (!cor || cor.a < 0.3) continue;
      var er = el.getBoundingClientRect();
      var sx = el.offsetWidth > 0 ? er.width / el.offsetWidth : 1;
      var sy = el.offsetHeight > 0 ? er.height / el.offsetHeight : 1;
      var escala = (function (el, sx, sy) {
        // Texto girado (nome de rua na vertical): a caixa na tela troca largura por altura e a razão
        // caixa/tamanho mede errado (30 px viravam 6 px). Com rotação na cadeia, a escala vem das
        // próprias transformações (raiz do determinante, que a rotação não muda).
        var girado = false, s = 1;
        for (var e = el; e && e.nodeType === 1; e = e.parentElement) {
          var c = getComputedStyle(e);
          if (c.rotate && c.rotate !== 'none' && parseFloat(c.rotate) % 180 !== 0) girado = true;
          if (c.transform && c.transform !== 'none') {
            var m = new DOMMatrixReadOnly(c.transform);
            if (Math.abs(m.b) > 1e-3 || Math.abs(m.c) > 1e-3) girado = true;
            s *= Math.sqrt(Math.abs(m.a * m.d - m.b * m.c));
          }
          if (c.scale && c.scale !== 'none') {
            var ps = c.scale.split(' ').map(parseFloat);
            s *= ps.length > 1 ? Math.sqrt(Math.abs(ps[0] * ps[1])) : Math.abs(ps[0]);
          }
        }
        return girado ? s : Math.min(sx > 0 ? sx : 1, sy > 0 ? sy : 1);
      })(el, sx, sy);
      var bloco = el.closest('[data-seueditor-bloco]');
      var inst = el.closest('[data-composition-id]');
      var nomeBloco = bloco ? bloco.getAttribute('data-seueditor-bloco') : null;
      var item = {
        instancia: inst ? inst.getAttribute('data-composition-id') : null,
        bloco: nomeBloco,
        texto: nos.map(function (t) { return t.nodeValue; }).join(' ').trim().slice(0, 60),
        x: Math.round((x0 - rr.left) * 10) / 10, y: Math.round((y0 - rr.top) * 10) / 10, w: Math.round((x1 - x0) * 10) / 10, h: Math.round((y1 - y0) * 10) / 10,
        px: Math.round(parseFloat(cs.fontSize) * escala * 10) / 10,
        cor: hex(cor),
        contornoPx: Math.round((parseFloat(cs.webkitTextStrokeWidth) || 0) * escala * 10) / 10,
        corContorno: rgba(cs.webkitTextStrokeColor) ? hex(rgba(cs.webkitTextStrokeColor)) : null,
        sombra: cs.textShadow && cs.textShadow !== 'none' ? cs.textShadow : null,
        opacidade: Math.round(op * 100) / 100,
      };
      // Topo da tinta (o alto das letras): a caixa do Range vai até a ascendente da fonte, acima
      // das maiúsculas. Medido com o canvas na fonte do elemento (primeira linha).
      try {
        var ctx = window.__qaCtx || (window.__qaCtx = document.createElement('canvas').getContext('2d'));
        ctx.font = cs.fontStyle + ' ' + cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
        var tx = item.texto;
        if (cs.textTransform === 'uppercase') tx = tx.toUpperCase();
        else if (cs.textTransform === 'lowercase') tx = tx.toLowerCase();
        var mt = ctx.measureText(tx);
        if (mt.fontBoundingBoxAscent > 0 && mt.actualBoundingBoxAscent > 0) item.yTinta = Math.round((item.y + Math.max(0, mt.fontBoundingBoxAscent - mt.actualBoundingBoxAscent) * escala) * 10) / 10;
        // Pé da tinta (última linha): a caixa do Range desce até a descendente da fonte.
        if (mt.fontBoundingBoxDescent > 0 && mt.actualBoundingBoxDescent >= 0) item.yTintaFim = Math.round((item.y + item.h - Math.max(0, mt.fontBoundingBoxDescent - mt.actualBoundingBoxDescent) * escala) * 10) / 10;
      } catch (e) {}
      // A caixa do próprio texto (card, tarja, placa, botão...): o ancestral mais próximo marcado com
      // data-qa-card/data-qa-caixa que tem fundo visível ou borda (não conta a tela cheia nem o
      // marcador "texto", que é o próprio texto sem fundo). Correção visual 2: texto fora do card.
      for (var pai = el; pai && pai !== main; pai = pai.parentElement) {
        if (!pai.hasAttribute('data-qa-card') && !pai.hasAttribute('data-qa-caixa')) continue;
        var papel = pai.getAttribute('data-qa-caixa') || 'card';
        if (papel === 'tela-cheia' || papel === 'texto' || papel === 'legenda') continue;
        var cp = getComputedStyle(pai);
        var fb = rgba(cp.backgroundColor);
        var borda = (parseFloat(cp.borderLeftWidth) || 0) > 0 && rgba(cp.borderLeftColor) && rgba(cp.borderLeftColor).a > 0.3;
        if (!((fb && fb.a >= 0.5) || borda)) continue;
        var pr = pai.getBoundingClientRect();
        if (pr.width < 2 || pr.height < 2) break;
        item.caixaPai = { papel: papel, x: Math.round((pr.left - rr.left) * 10) / 10, y: Math.round((pr.top - rr.top) * 10) / 10, w: Math.round(pr.width * 10) / 10, h: Math.round(pr.height * 10) / 10 };
        break;
      }
      if (nomeBloco === 'legenda-palavra-ativa') {
        var fr = el.closest('[data-frase]');
        var li = el.closest('.linha');
        item.frase = fr ? fr.getAttribute('data-frase') : null;
        item.linha = li && li.parentElement ? Array.prototype.indexOf.call(li.parentElement.children, li) : null;
      }
      // O que está atrás do texto em 3 pontos (25%, 50%, 75% da largura, a 60% da altura).
      var fundos = [];
      [0.25, 0.5, 0.75].forEach(function (fx) {
        var px = x0 + (x1 - x0) * fx, py = y0 + (y1 - y0) * 0.6;
        var pilha = document.elementsFromPoint(px, py);
        // Na ordem de pintura (de cima para baixo), a partir do próprio texto: o fundo dele, o do
        // card/tarja logo abaixo, até achar uma cor opaca ou o vídeo. Os filhos do texto não contam.
        var k = 0;
        while (k < pilha.length && pilha[k] !== el) k++;
        // O ponto fora do próprio texto (texto girado: a caixa reta dele cobre o que está ao lado, como
        // a outra fita das fitas cruzadas) não diz o que está atrás das letras: não conta.
        if (k >= pilha.length) return;
        // Correção visual 2: um filho do texto com z-index negativo (a tarja dentro do destaque) vem
        // antes do texto na pilha, mas é pintado atrás dele: entra na frente da busca.
        var atras = [];
        for (var c0 = 0; c0 < k; c0++) {
          if (pilha[c0] !== el && el.contains(pilha[c0]) && parseInt(getComputedStyle(pilha[c0]).zIndex, 10) < 0) atras.push(pilha[c0]);
        }
        if (atras.length) pilha = atras.concat(pilha.slice(k));
        else pilha = pilha.slice(k);
        k = 0;
        var veu = null, achado = null;
        for (var c = k; c < pilha.length && !achado; c++) {
          var e2 = pilha[c];
          if (e2 === main || e2.contains(main)) break;
          // O filho pintado atrás do texto (z-index negativo: a tarja dentro do destaque) é fundo dele.
          if (e2 !== el && el.contains(e2) && !(parseInt(getComputedStyle(e2).zIndex, 10) < 0)) continue;
          var tag = e2.tagName;
          // Traço em SVG dentro de um bloco (grade, arco, ícone): é desenho de linha, não fundo; o fundo
          // é o que está embaixo dele (correção visual 2). Fora dos blocos, o SVG conta como imagem.
          if (tag === 'svg' || (e2.namespaceURI === 'http://www.w3.org/2000/svg')) {
            // Forma em SVG marcada como fundo (a etiqueta de preço da explicação contínua): é o que está
            // atrás do texto, pela cor de preenchimento (teste cego: a etiqueta era medida contra o card).
            if (e2.hasAttribute && e2.hasAttribute('data-qa-fundo')) {
              var csf = getComputedStyle(e2);
              var pf = rgba(csf.fill);
              if (pf) {
                var af = pf.a * (parseFloat(csf.fillOpacity) || 1) * opacidadeAte(e2);
                if (af >= 0.85) { achado = { tipo: 'cor', cor: hex(pf) }; break; }
                if (af >= 0.05 && !veu) veu = { cor: hex(pf), a: af };
              }
              continue;
            }
            if (e2.closest('[data-seueditor-bloco]')) continue;
            achado = { tipo: 'video' }; break;
          }
          if (tag === 'VIDEO' || tag === 'IMG' || tag === 'CANVAS') { achado = { tipo: 'video' }; break; }
          var f = fundoDe(e2);
          if (!f || f.a < 0.05) continue;
          if (f.a >= 0.85) achado = { tipo: 'cor', cor: f.cor };
          else if (!veu) veu = f;
        }
        if (!achado) achado = { tipo: 'video' };
        if (veu) achado.veu = veu;
        fundos.push(achado);
      });
      item.fundos = fundos;
      out.push(item);
    }
    return out;
  };
})();
`;

/** Extrai o JSON de um `<script type="application/json" id="...">` do index. */
export function jsonDoIndex<T>(html: string, id: string): T | null {
  const m = new RegExp(`<script type="application/json" id="${id}">([\\s\\S]*?)</script>`).exec(html);
  if (!m) return null;
  try {
    return JSON.parse(m[1]!) as T;
  } catch {
    return null;
  }
}

/** Monta a página de QA em `pastaQa` a partir de `comp/index.html` (ou do `html` dado, com os mesmos `assets/` e `blocos/`). */
export function montarPaginaQa(comp: string, pastaQa: string, htmlIndex?: string): string {
  const index = htmlIndex ?? readFileSync(join(comp, 'index.html'), 'utf8');
  rmSync(pastaQa, { recursive: true, force: true });
  mkdirSync(pastaQa, { recursive: true });
  for (const d of ['assets', 'blocos']) if (existsSync(join(comp, d))) symlinkSync(join(comp, d), join(pastaQa, d), 'junction');
  const srcs = [...new Set([...index.matchAll(/data-composition-src="([^"]+)"/g)].map((m) => m[1]!))];
  const blocos: Record<string, string> = {};
  for (const s of srcs) {
    const arq = join(comp, s);
    if (existsSync(arq)) blocos[s] = readFileSync(arq, 'utf8');
  }
  // Vídeo e áudio sem src: a página não decodifica mídia (só a câmera importa).
  let html = index.replace(/<(video|audio)([^>]*?)\ssrc="[^"]*"/g, '<$1$2 data-qa-src=""');
  const json = JSON.stringify(blocos).replace(/</g, '\\u003c');
  // Substituição por função: o JSON dos blocos pode ter `$&`, `$'`, `$$`... (V25; o three.js minificado tem `$&&`), que a troca por texto interpretaria.
  html = html.replace('</body>', () => `<script type="application/json" id="qa-blocos">${json}</script>\n<script>${SCRIPT_PAGINA}</script>\n</body>`);
  const arquivo = join(pastaQa, 'qa.html');
  writeFileSync(arquivo, html);
  return arquivo;
}

/**
 * Mede as caixas de QA da composição quadro a quadro (passo = 1 quadro por
 * padrão) no Chrome do motor. A rede fica cortada (`--host-resolver-rules`).
 */
export async function medirComposicao(
  comp: string,
  pastaQa: string,
  opcoes: {
    quadros: number;
    passo?: number;
    /** V10 (`cena validar`): primeiro quadro medido (padrão 0). */
    inicioQuadro?: number;
    /** V10 (`cena validar`): roda com a página aberta, antes de carregar (ex.: ouvir as requisições). */
    aoAbrir?: (p: PaginaChrome) => void | Promise<void>;
    /** V10: roda no fim, com a página medida (ex.: fontes e tempo por quadro). */
    depois?: (p: PaginaChrome) => Promise<void>;
    /** V25: famílias com tamanho mínimo (`min_px` no estilo) → mede o menor tamanho efetivo de cada uma. */
    fontesMinimas?: Record<string, number>;
  },
): Promise<MedicaoVisual> {
  const t0 = performance.now();
  const passo = Math.max(1, Math.round(opcoes.passo ?? 1));
  const pagina = montarPaginaQa(comp, pastaQa);
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  try {
    const p = await nav.newPage();
    await opcoes.aoAbrir?.(p);
    await p.goto(pathToFileURL(pagina).href, { waitUntil: 'load', timeout: 60_000 });
    await p.evaluate('window.__qaMontar()');
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))');
    const instancias = await p.evaluate<InstanciaMedida[]>('window.__qaInstancias()');
    const tokens = await p.evaluate<Record<string, string>>('window.__qaTokens()');
    const avisosBlocos = await p.evaluate<MedicaoVisual['avisosBlocos']>('window.SeuEditor.qa.avisos()');
    const vigiar = opcoes.fontesMinimas && Object.keys(opcoes.fontesMinimas).length ? opcoes.fontesMinimas : null;
    if (vigiar) await p.evaluate(`window.__qaFamiliasMin = ${JSON.stringify(vigiar)}`);
    const fontes: NonNullable<MedicaoVisual['fontes']> = [];
    const quadros: QuadroMedido[] = [];
    const lote = 240;
    for (let q0 = Math.max(0, Math.round(opcoes.inicioQuadro ?? 0)); q0 < opcoes.quadros; q0 += lote) {
      const q1 = Math.min(opcoes.quadros, q0 + lote);
      type Q4 = [number, number, number, number];
      const bruto = await p.evaluate<[number, [string, string | null, string, number, number, number, number, number, number?, (string | null)?][], [number, number, number] | null, [string | null, string | null, string, Q4, Q4, Q4][], [string, number, string | null][] | null][]>(
        `window.__qaMedir(${q0}, ${q1}, ${FPS_QA})`,
      );
      for (const [q, cx, cam, bd, fm] of bruto) {
        if (fm) for (const [familia, px, instancia] of fm) fontes.push({ q, familia, px, instancia });
        if ((q - 0) % passo !== 0) continue;
        const caixas: CaixaMedida[] = cx.map(([instancia, bloco, papel, x, y, w, h, opacidade, fundo, cor]) => ({
          instancia, bloco, papel, x, y, w, h, opacidade,
          ...(typeof fundo === 'number' ? { fundo, ...(cor ? { cor } : {}) } : {}),
        }));
        const cx4 = (a: Q4) => ({ x: a[0], y: a[1], w: a[2], h: a[3] });
        const cards = (bd ?? []).map(([instancia, bloco, papel, card, texto, pd]) => ({ instancia, bloco, papel, card: cx4(card), texto: cx4(texto), padding: { esq: pd[0], dir: pd[1], topo: pd[2], base: pd[3] } }));
        quadros.push({ q, caixas, camera: cam ? { escala: cam[0], x: cam[1], y: cam[2] } : null, ...(cards.length ? { cards } : {}) });
      }
    }
    // V11: conteúdo de cada bloco no quadro a 60% dele (já entrou, ainda não saiu).
    const conteudos: ConteudoMedido[] = [];
    for (const inst of instancias.filter((i) => i.tipo === 'bloco' && i.fim > i.inicio)) {
      const q = Math.round((inst.inicio + (inst.fim - inst.inicio) * 0.6) * FPS_QA);
      if (q >= opcoes.quadros) continue;
      await p.evaluate(`window.__qaMedir(${q}, ${q + 1}, ${FPS_QA})`);
      const r = await p.evaluate<[string, number, number, number, number, number][]>(`window.__qaConteudo(${JSON.stringify([inst.id])})`);
      for (const [id, x, y, w, h, cm] of r) conteudos.push({ instancia: id, bloco: inst.bloco, q, caixa: { x, y, w, h }, centroMassaX: cm });
    }
    const etapas = await medirEtapas(p, instancias, opcoes.quadros);
    const erros = await p.evaluate<string[]>('window.__qaErros()');
    await opcoes.depois?.(p);
    return { quadros, passo, instancias, avisosBlocos, tokens, erros, conteudos, ...(etapas.length ? { etapas } : {}), ...(vigiar ? { fontes } : {}), tempoS: (performance.now() - t0) / 1000 };
  } catch (erro) {
    if (erro instanceof ErroSeuEditor) throw erro;
    throw new ErroSeuEditor('falha-medicao-visual', `Não consegui medir a composição no Chrome: ${erro instanceof Error ? erro.message : String(erro)}`, {
      dica: 'Rode `seueditor compor` de novo; se repetir, rode `seueditor motor verificar`.',
    });
  } finally {
    await nav.close();
  }
}

/**
 * Etapas dos blocos (`data-qa-etapa`, regra `etapa-invisivel`): cada alvo medido no quadro de
 * `início do bloco + t + ATRASO_ETAPA_QA_S`, limitado ao último quadro do bloco.
 */
async function medirEtapas(p: PaginaChrome, instancias: readonly InstanciaMedida[], quadros: number): Promise<EtapaMedida[]> {
  const alvos = await p.evaluate<[string, string | null, number, string, number][]>('window.__qaEtapas()');
  const out: EtapaMedida[] = [];
  for (const [id, bloco, t, acao, k] of alvos) {
    const inst = instancias.find((i) => i.id === id);
    if (!inst) continue;
    const ultimo = Math.ceil(inst.fim * FPS_QA - 1e-3) - 1;
    const q = Math.max(Math.round(inst.inicio * FPS_QA), Math.min(Math.round((inst.inicio + t + ATRASO_ETAPA_QA_S) * FPS_QA), ultimo));
    if (q < 0 || q >= quadros) continue;
    await p.evaluate(`window.__qaMedir(${q}, ${q + 1}, ${FPS_QA})`);
    const r = await p.evaluate<[number, [number, number, number, number], [number, number, number, number] | null] | null>(`window.__qaEtapaMedir(${JSON.stringify(id)}, ${k})`);
    if (!r) continue;
    const cx = (a: [number, number, number, number]) => ({ x: a[0], y: a[1], w: a[2], h: a[3] });
    out.push({ instancia: id, bloco, t, acao, q, opacidade: r[0], caixa: cx(r[1]), card: r[2] ? cx(r[2]) : null });
  }
  return out;
}

// ------------------------------------------------------------ textos (QA de acabamento)

/**
 * Correção visual: mede cada texto visível dos blocos e da legenda a cada `passo` quadros (padrão
 * 3, 10 vezes por segundo: a sobra das entradas aparece), em viewport 1080×1920. Ver `qa-acabamento.ts`.
 */
export async function medirTextos(comp: string, pastaQa: string, opcoes: { quadros: number; passo?: number; lista?: readonly number[] }): Promise<TextoMedido[]> {
  const passo = Math.max(1, Math.round(opcoes.passo ?? 3));
  const pagina = montarPaginaQa(comp, pastaQa);
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    await p.goto(pathToFileURL(pagina).href, { waitUntil: 'load', timeout: 60_000 });
    await p.evaluate('window.__qaMontar()');
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))');
    const qs: number[] = opcoes.lista ? [...opcoes.lista] : [];
    if (!opcoes.lista) for (let q = 0; q < opcoes.quadros; q += passo) qs.push(q);
    const out: TextoMedido[] = [];
    for (const q of qs) {
      await p.evaluate(`window.__qaMedir(${q}, ${q + 1}, ${FPS_QA})`);
      const r = await p.evaluate<Omit<TextoMedido, 'q'>[]>('window.__qaTextos()');
      for (const t of r) out.push({ q, ...t });
    }
    return out;
  } catch (erro) {
    if (erro instanceof ErroSeuEditor) throw erro;
    throw new ErroSeuEditor('falha-medicao-visual', `Não consegui medir os textos da composição no Chrome: ${erro instanceof Error ? erro.message : String(erro)}`, {
      dica: 'Rode `seueditor compor` de novo; se repetir, rode `seueditor motor verificar`.',
    });
  } finally {
    await nav.close();
  }
}

// ------------------------------------------------------------ fundo da legenda

/**
 * Fundo composto sob a legenda nos trechos em que ele não é o vídeo base nem um B-roll
 * (print em tela cheia, cena ou bloco em tela cheia): fotografa a composição no Chrome do
 * motor, sem a legenda, nos quadros pedidos, do jeito que o render monta (o print com o fundo
 * desfocado e o zoom lento, a cena com as fontes e a animação no quadro). Os vídeos ficam
 * sem `src` (pretos): só vale para quadros em que algo cobre a tela inteira. Devolve um mapa
 * quadro → cinza `dims` (mesma escala de `quadrosCinza`). `html`: outro index (ex.: o do
 * compor, ainda sem a legenda) com os `assets/` e `blocos/` de `comp`.
 */
export async function fotografarComposicao(
  comp: string,
  pastaQa: string,
  quadros: readonly number[],
  dims: { largura: number; altura: number } = { largura: LARGURA_FUNDO, altura: ALTURA_FUNDO },
  opcoes: { html?: string } = {},
): Promise<Map<number, Uint8Array>> {
  const lista = [...new Set(quadros.filter((q) => q >= 0))].sort((a, b) => a - b);
  const mapa = new Map<number, Uint8Array>();
  if (!lista.length) return mapa;
  const pagina = montarPaginaQa(comp, pastaQa, opcoes.html);
  const fotos = join(pastaQa, 'fotos');
  mkdirSync(fotos, { recursive: true });
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    await p.goto(pathToFileURL(pagina).href, { waitUntil: 'load', timeout: 60_000 });
    await p.evaluate('window.__qaMontar()');
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))');
    await p.evaluate('window.__qaLegenda(false)');
    // Fotos em 1/4 (270×480); o ffmpeg reduz para `dims` com a mesma média por área do vídeo.
    for (let i = 0; i < lista.length; i++) {
      await p.evaluate(`window.__qaMedir(${lista[i]}, ${lista[i]! + 1}, ${FPS_QA})`);
      await p.screenshot({ path: join(fotos, `q${String(i).padStart(5, '0')}.png`), type: 'png', clip: { x: 0, y: 0, width: 1080, height: 1920, scale: 0.25 } });
    }
  } catch (erro) {
    if (erro instanceof ErroSeuEditor) throw erro;
    throw new ErroSeuEditor('falha-medicao-fundo', `Não consegui fotografar o fundo composto no Chrome: ${erro instanceof Error ? erro.message : String(erro)}`, {
      dica: 'Rode `seueditor compor` de novo; se repetir, rode `seueditor motor verificar`.',
    });
  } finally {
    await nav.close();
  }
  const bruto = join(fotos, 'cinza.raw');
  const r = await executarBinario(
    'ffmpeg',
    ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-framerate', '30', '-i', join(fotos, 'q%05d.png'), '-vf', `scale=${dims.largura}:${dims.altura}:flags=area,format=gray`, '-f', 'rawvideo', bruto],
    { timeoutMs: 120_000 },
  );
  if (r.codigo !== 0 || !existsSync(bruto)) throw new ErroSeuEditor('falha-medicao-fundo', 'Não consegui ler as fotos do fundo composto.', { detalhes: { ffmpeg: r.stderr.slice(-1500) } });
  const buf = readFileSync(bruto);
  const tam = dims.largura * dims.altura;
  lista.forEach((q, i) => {
    if ((i + 1) * tam <= buf.length) mapa.set(q, new Uint8Array(buf.subarray(i * tam, (i + 1) * tam)));
  });
  rmSync(fotos, { recursive: true, force: true });
  return mapa;
}

/**
 * Luminância (cinza 0–255, 270×480 por padrão) dos quadros pedidos de um vídeo, na
 * ordem crescente de quadro. Devolve um mapa quadro → imagem.
 */
export async function quadrosCinza(video: string, quadros: number[], dims: { largura: number; altura: number } = { largura: LARGURA_FUNDO, altura: ALTURA_FUNDO }): Promise<Map<number, Uint8Array>> {
  const lista = [...new Set(quadros.filter((q) => q >= 0))].sort((a, b) => a - b);
  const mapa = new Map<number, Uint8Array>();
  // A expressão do `select` tem limite de tamanho no ffmpeg: lotes de 40 quadros.
  for (let i = 0; i < lista.length; i += 40) await lerLote(video, lista.slice(i, i + 40), mapa, dims);
  return mapa;
}

async function lerLote(video: string, lista: number[], mapa: Map<number, Uint8Array>, dims: { largura: number; altura: number }): Promise<void> {
  const sel = lista.map((q) => `eq(n\\,${q})`).join('+');
  const buf = await lerCinza(video, `select='${sel}'`, dims);
  const tam = dims.largura * dims.altura;
  lista.forEach((q, i) => {
    if ((i + 1) * tam <= buf.length) mapa.set(q, new Uint8Array(buf.subarray(i * tam, (i + 1) * tam)));
  });
}

/**
 * Um quadro a cada `passo` (0, passo, 2·passo...) do vídeo em cinza, numa passada só
 * do ffmpeg. Devolve os quadros (números) e as imagens concatenadas (`largura`×`altura` cada).
 * Usado pela legenda (contraste do fundo) no compor.
 */
export async function amostrarCinza(video: string, passo: number, dims: { largura: number; altura: number }): Promise<{ quadros: number[]; dados: Uint8Array }> {
  const buf = await lerCinza(video, `select='not(mod(n\\,${Math.max(1, Math.round(passo))}))'`, dims);
  const tam = dims.largura * dims.altura;
  const n = Math.floor(buf.length / tam);
  return { quadros: Array.from({ length: n }, (_, i) => i * Math.max(1, Math.round(passo))), dados: new Uint8Array(buf.subarray(0, n * tam)) };
}

async function lerCinza(video: string, selecao: string, dims: { largura: number; altura: number }): Promise<Buffer> {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-qa-'));
  try {
    const bruto = join(tmp, 'cinza.raw');
    const r = await executarBinario(
      'ffmpeg',
      ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', video, '-map', '0:v:0', '-vf', `${selecao},scale=${dims.largura}:${dims.altura}:flags=area,format=gray`, '-fps_mode', 'passthrough', '-f', 'rawvideo', bruto],
      { timeoutMs: 300_000 },
    );
    if (r.codigo !== 0 || !existsSync(bruto)) {
      throw new ErroSeuEditor('falha-medicao-fundo', `Não consegui ler os quadros de ${video}.`, { detalhes: { ffmpeg: r.stderr.slice(-1500) } });
    }
    return readFileSync(bruto);
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

// ------------------------------------------------------------ áudio

export type AudioDecodificado = { taxa: number; canais: number; amostras: Float32Array; erros: string };

/** Decodifica o primeiro áudio em PCM float estéreo 48 kHz (intercalado). */
export async function decodificarAudio(arquivo: string): Promise<AudioDecodificado> {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-qa-'));
  try {
    const bruto = join(tmp, 'audio.f32');
    const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-i', arquivo, '-map', '0:a:0', '-ac', '2', '-ar', '48000', '-f', 'f32le', bruto], { timeoutMs: 300_000 });
    if (r.codigo !== 0 || !existsSync(bruto)) {
      throw new ErroSeuEditor('falha-medicao-audio', `Não consegui decodificar o áudio de ${arquivo}.`, { detalhes: { ffmpeg: r.stderr.slice(-1500) } });
    }
    const b = readFileSync(bruto);
    const amostras = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength - (b.byteLength % 4)));
    return { taxa: 48000, canais: 2, amostras, erros: r.stderr.trim() };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** LUFS integrado e pico verdadeiro (ebur128 do ffmpeg). */
export async function medirLoudness(arquivo: string): Promise<{ lufs: number; picoDbtp: number } | null> {
  const l = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-i', arquivo, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-'], { timeoutMs: 300_000 });
  const mi = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+) LUFS/.exec(l.stderr);
  const mp = /True peak:\s*\n\s*Peak:\s*(-?[\d.]+|-inf) dBFS/.exec(l.stderr);
  if (!mi) return null;
  return { lufs: Number(mi[1]), picoDbtp: mp ? (mp[1] === '-inf' ? -Infinity : Number(mp[1])) : NaN };
}

// ------------------------------------------------------------ MP4

export type SondagemMp4 = {
  video: { codec: string; fpsNominal: string; fpsMedio: string; duracaoS: number; quadros: number } | null;
  audio: { codec: string; taxa: number; canais: number; duracaoS: number } | null;
  /** Intervalos entre pacotes de vídeo (s), distintos, arredondados a 0,1 ms. */
  intervalos: number[];
  pacotes: number;
  decodificacao: { ok: boolean; erros: string };
};

export async function sondarMp4(arquivo: string): Promise<SondagemMp4> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', arquivo], { timeoutMs: 60_000 });
  let j: { streams?: Record<string, string | number>[] } = {};
  try {
    j = JSON.parse(r.stdout);
  } catch {
    j = {};
  }
  const v = j.streams?.find((s) => s.codec_type === 'video');
  const a = j.streams?.find((s) => s.codec_type === 'audio');
  const p = await executarBinario('ffprobe', ['-v', 'error', '-select_streams', 'v:0', '-show_entries', 'packet=pts_time', '-of', 'csv=p=0', arquivo], { timeoutMs: 120_000 });
  const pts = p.stdout
    .split('\n')
    .map((x) => x.trim().replace(/,$/, ''))
    .filter((x) => x !== '' && x !== 'N/A')
    .map(Number)
    .filter((x) => Number.isFinite(x))
    .sort((x, y) => x - y);
  const intervalos = new Set<number>();
  for (let i = 1; i < pts.length; i++) intervalos.add(Math.round((pts[i]! - pts[i - 1]!) * 10000) / 10000);
  const d = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-v', 'error', '-i', arquivo, '-map', '0', '-f', 'null', '-'], { timeoutMs: 600_000 });
  return {
    video: v
      ? { codec: String(v.codec_name ?? ''), fpsNominal: String(v.r_frame_rate ?? ''), fpsMedio: String(v.avg_frame_rate ?? ''), duracaoS: Number(v.duration ?? NaN), quadros: Number(v.nb_frames ?? pts.length) }
      : null,
    audio: a ? { codec: String(a.codec_name ?? ''), taxa: Number(a.sample_rate ?? 0), canais: Number(a.channels ?? 0), duracaoS: Number(a.duration ?? NaN) } : null,
    intervalos: [...intervalos].sort((x, y) => x - y),
    pacotes: pts.length,
    decodificacao: { ok: d.codigo === 0 && !d.stderr.trim(), erros: d.stderr.trim().slice(-1500) },
  };
}

/** Versões `prontos/<projeto>-vN.mp4` (para escolher a última). */
export function finaisDoProjeto(prontos: string, projeto: string): { versao: number; arquivo: string }[] {
  if (!existsSync(prontos)) return [];
  const re = new RegExp(`^${projeto.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}-v([1-9][0-9]*)\\.mp4$`);
  return readdirSync(prontos)
    .map((f) => ({ m: re.exec(f), f }))
    .filter((x) => x.m)
    .map((x) => ({ versao: Number(x.m![1]), arquivo: join(prontos, x.f) }))
    .sort((a, b) => a.versao - b.versao);
}
