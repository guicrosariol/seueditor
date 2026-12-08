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
import type { CaixaMedida, ConteudoMedido, InstanciaMedida, MedicaoVisual, QuadroMedido } from './qa.ts';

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
      var escala = el.offsetWidth > 0 ? r.width / el.offsetWidth : 1;
      var px = Math.round(parseFloat(cs.fontSize) * escala * 10) / 10;
      if (!(fam in menor) || px < menor[fam][1]) {
        var inst = el.closest('[data-composition-id]');
        menor[fam] = [fam, px, inst ? inst.getAttribute('data-composition-id') : null];
      }
    }
    return Object.keys(menor).map(function (k) { return menor[k]; });
  }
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
  for (const d of ['assets', 'blocos']) if (existsSync(join(comp, d))) symlinkSync(join(comp, d), join(pastaQa, d));
  const srcs = [...new Set([...index.matchAll(/data-composition-src="([^"]+)"/g)].map((m) => m[1]!))];
  const blocos: Record<string, string> = {};
  for (const s of srcs) {
    const arq = join(comp, s);
    if (existsSync(arq)) blocos[s] = readFileSync(arq, 'utf8');
  }
  // Vídeo e áudio sem src: a página não decodifica mídia (só a câmera importa).
  let html = index.replace(/<(video|audio)([^>]*?)\ssrc="[^"]*"/g, '<$1$2 data-qa-src=""');
  const json = JSON.stringify(blocos).replace(/</g, '\\u003c');
  // Substituição por função: um "$'" ou "$$" no código de um bloco não vira padrão do replace (V25).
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
    const erros = await p.evaluate<string[]>('window.__qaErros()');
    await opcoes.depois?.(p);
    return { quadros, passo, instancias, avisosBlocos, tokens, erros, conteudos, ...(vigiar ? { fontes } : {}), tempoS: (performance.now() - t0) / 1000 };
  } catch (erro) {
    if (erro instanceof ErroSeuEditor) throw erro;
    throw new ErroSeuEditor('falha-medicao-visual', `Não consegui medir a composição no Chrome: ${erro instanceof Error ? erro.message : String(erro)}`, {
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
