// Legenda palavra-ativa (T13): monta, renderiza e mede a legenda nos 3 vídeos
// do corpus e nas frases sintéticas (palavra longa, número grande, URL e @).
//
// Para cada clipe do projeto do corpus, a composição tem o trecho editado
// daquele clipe (os trechos da timeline.json) e a legenda planejada por
// `planejarLegenda()` (pacote/scripts/legenda.ts). Depois do render:
//   1. QA da caixa, no Chrome do motor: em TODOS os quadros, a caixa da legenda
//      (SeuEditor.qa.caixas) contra a safe area e a zona `boca` do rosto da edição;
//   2. sincronia: em cada troca de palavra ativa, o quadro esperado (plano) contra o
//      primeiro quadro do render em que a palavra aparece na cor ativa (pixels);
//   3. folhas de quadros e provas em PNG, e um índice t13.html.
//
// Uso (na raiz, com o motor de desenvolvimento):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/legenda/legenda.ts [--rascunho] [--reaproveitar] [--clipes clipe-01,...] [--sem-sinteticas]

import { closeSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { lerCatalogoMotion } from '../../pacote/scripts/catalogo.ts';
import type { Timeline } from '../../pacote/scripts/cortes.ts';
import {
  configDoEstilo,
  palavrasDaTimeline,
  planejarLegenda,
  quebrasDaTimeline,
  rostoDaEdicaoEm,
  zonasDaEdicao,
  type PalavraLegenda,
  type PlanoLegenda,
} from '../../pacote/scripts/legenda.ts';
import { abrirChrome, executarBinario, executarHyperframes } from '../../pacote/scripts/motor.ts';
import { lerRosto, type AmostraRosto, type ArquivoRosto } from '../../pacote/scripts/rastreamento.ts';
import { estiloDaMarca, gravarAssets, htmlDoBloco, MARCAS, RAIZ } from '../vitrine/montagem.ts';

const FPS = 30;
const ADIANTO = 0.0005;
const PROJETO = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06');
const ESCALA_MEDIDA = 3; // quadros decodificados em 360×640 para medir a cor

const attr = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/</g, '&lt;');
const json = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');
const html = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

type Video = {
  id: string;
  /** Trechos de vídeo na composição: [início na composição, duração, início na mídia]. */
  trechos: { inicio: number; dur: number; midia: number }[];
  midia: string;
  duracao: number;
  plano: PlanoLegenda;
  /** Rosto da composição, uma amostra por quadro (exato nos cortes). */
  rosto: AmostraRosto[];
};

// ------------------------------------------------------------ montagem

function videoDoClipe(tl: Timeline, rostos: Record<string, ArquivoRosto>, clipe: string): Video {
  const trechos = tl.trechos.filter((x) => x.clipe === clipe);
  const base = trechos[0]!.editadoInicio;
  const fim = trechos.at(-1)!.editadoFim;
  const quadros = Math.round((fim - base) * FPS);
  const duracao = quadros / FPS;
  const cfg = configDoEstilo(estiloDaMarca(MARCAS[0]!).estilo, FPS);
  const plano = planejarLegenda({
    palavras: palavrasDaTimeline(tl, base, fim),
    duracaoS: duracao,
    config: cfg,
    zonasEm: zonasDaEdicao(tl, rostos, base),
    quebras: quebrasDaTimeline(tl, base),
  });
  const rosto: AmostraRosto[] = [];
  for (let q = 0; q < quadros; q++) {
    const t = q / FPS;
    const a = rostoDaEdicaoEm(tl, rostos, t, base);
    if (a) rosto.push({ ...a, t: Number(t.toFixed(5)) });
  }
  return {
    id: clipe,
    trechos: trechos.map((x) => ({ inicio: x.editadoInicio - base, dur: x.editadoFim - x.editadoInicio, midia: x.inicio })),
    midia: join(PROJETO, 'normalizados', `${clipe}.mp4`),
    duracao,
    plano,
    rosto,
  };
}

/** Frases sintéticas do critério 2 sobre um trecho do clipe-02 (fundo real). */
function videoSintetico(rostos: Record<string, ArquivoRosto>): Video {
  const frases = [
    'Isso é inconstitucionalissimamente proibido.',
    'Custou R$ 1.250.000,00 em 2024.',
    'Faturou R$ 12.345.678,90 no ano.',
    'Me segue no @seueditor.oficial agora.',
    'Acessa seueditor.com.br/curso-completo hoje.',
    'Link: https://exemplo.com.br/promo',
    'Anticonstitucionalissimamente, pneumoultramicroscopicossilicovulcanoconiose.',
    'Cupom em https://www.exemplo.com.br/promocao/black-friday?cupom=SEUEDITOR válido.',
  ];
  const palavras: PalavraLegenda[] = [];
  let t = 0.3;
  for (const f of frases) {
    for (const w of f.split(' ')) {
      palavras.push({ texto: w, inicio: Number(t.toFixed(3)), fim: Number((t + 0.34).toFixed(3)) });
      t += 0.38;
    }
    t += 0.6;
  }
  const duracao = Math.ceil((t + 0.4) * FPS) / FPS;
  const r = rostos['clipe-02']!;
  const MIDIA = 2.0;
  const cfg = configDoEstilo(estiloDaMarca(MARCAS[0]!).estilo, FPS);
  const zonas = (tt: number) => {
    const a = lerAmostra(r, MIDIA + tt);
    return a && a.detectado ? a.zonas : null;
  };
  const plano = planejarLegenda({ palavras, duracaoS: duracao, config: cfg, zonasEm: zonas });
  const rosto: AmostraRosto[] = [];
  for (let q = 0; q < Math.round(duracao * FPS); q++) {
    const a = lerAmostra(r, MIDIA + q / FPS);
    if (a) rosto.push({ ...a, t: Number((q / FPS).toFixed(5)) });
  }
  return { id: 'sinteticas', trechos: [{ inicio: 0, dur: duracao, midia: MIDIA }], midia: join(PROJETO, 'normalizados', 'clipe-02.mp4'), duracao, plano, rosto };
}

function lerAmostra(r: ArquivoRosto, t: number): AmostraRosto | null {
  return rostoDaEdicaoEm({ trechos: [{ indice: 0, clipe: 'c', inicio: 0, fim: 1e9, editadoInicio: 0, editadoFim: 1e9, quadros: [0, 0], crossfade_ms: 0 }] }, { c: r }, t);
}

function rostoInjetado(v: Video): unknown {
  return { versao: 1, clipe: null, quadro: { largura: 1080, altura: 1920 }, duracao_s: v.duracao, fps: FPS, quadros: Math.round(v.duracao * FPS), amostragem_hz: FPS, amostras: v.rosto };
}

function montar(v: Video, pasta: string): void {
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(join(pasta, 'blocos', 'legenda'), { recursive: true });
  gravarAssets(MARCAS[0]!, join(pasta, 'assets'));
  symlinkSync(v.midia, join(pasta, 'assets', 'base.mp4'));
  const bloco = lerCatalogoMotion().blocos.find((b) => b.id === 'legenda-palavra-ativa')!;
  writeFileSync(join(pasta, 'blocos', 'legenda', 'bloco.html'), htmlDoBloco(bloco, 'legenda'));
  const videos = v.trechos
    .map((x, i) => {
      const ini = i === 0 ? 0 : x.inicio - ADIANTO;
      const dur = x.dur + (i === 0 ? 0 : ADIANTO);
      return `      <video id="base-${i}" class="clip base" data-seueditor-camera src="assets/base.mp4" data-start="${ini.toFixed(4)}" data-duration="${dur.toFixed(4)}" data-media-start="${x.midia.toFixed(4)}" data-track-index="${i % 2}" data-has-audio="true" playsinline></video>`;
    })
    .join('\n');
  const valores = { duracao_s: v.duracao, inicio_s: 0, zona: 'terco-inferior' };
  const indice = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <link rel="stylesheet" href="assets/estilo.css" />
    <script src="assets/gsap.min.js"></script>
    <script src="assets/seueditor-bloco.js"></script>
    <script type="application/json" id="seueditor-rosto">${json(rostoInjetado(v))}</script>
    <script type="application/json" id="seueditor-legenda">${json(v.plano)}</script>
    <style>
      html, body { margin: 0; background: #000; }
      #main { position: relative; width: 1080px; height: 1920px; overflow: hidden; background: #000; }
      .base { position: absolute; left: 0; top: 0; width: 1080px; height: 1920px; object-fit: cover; z-index: 1; }
    </style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${v.duracao.toFixed(4)}" data-width="1080" data-height="1920" data-fps="30">
${videos}
      <div id="legenda" data-composition-id="legenda" data-composition-src="blocos/legenda/bloco.html" class="clip" style="z-index: 40"
           data-start="0" data-duration="${v.duracao.toFixed(4)}" data-track-index="4" data-width="1080" data-height="1920"
           data-variable-values='${attr(JSON.stringify(valores))}'></div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines['main'] = gsap.timeline({ paused: true });
    </script>
  </body>
</html>
`;
  writeFileSync(join(pasta, 'index.html'), indice);
}

// ------------------------------------------------------------ QA no Chrome (todas as caixas, todos os quadros)

/** Página que monta o bloco como o HyperFrames (variáveis por instância) e percorre os quadros. */
const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#555}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores, plano, rosto) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorRosto = rosto || null;
  window.__seueditorLegenda = plano;
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
// Percorre os quadros [q0, q1): caixa da legenda × safe area × boca; caixas das palavras na ativação.
window.percorrer = function (inst, q0, q1, fps, safe) {
  var tl = window.__timelines[inst];
  var main = document.getElementById('main').getBoundingClientRect();
  var falhas = [], quadrosComLegenda = 0, minDistBoca = Infinity, palavras = {}, transborda = [];
  for (var q = q0; q < q1; q++) {
    var t = q / fps;
    tl.seek(t, false);
    var cx = SeuEditor.qa.caixas(t).filter(function (c) { return c.papel === 'legenda'; });
    if (cx.length) quadrosComLegenda++;
    if (cx.length > 1) falhas.push({ q: q, motivo: 'mais de uma frase', n: cx.length });
    var r = SeuEditor.rostoEm(t);
    var boca = r && r.zonas && r.zonas.boca ? { x: r.zonas.boca.x * 1080, y: r.zonas.boca.y * 1920, w: r.zonas.boca.w * 1080, h: r.zonas.boca.h * 1920 } : null;
    cx.forEach(function (c) {
      if (c.x < safe.esq - 0.5 || c.x + c.w > safe.dir + 0.5 || c.y < safe.topo - 0.5 || c.y + c.h > safe.base + 0.5) falhas.push({ q: q, motivo: 'safe', caixa: c });
      if (boca) {
        var cruzaX = c.x < boca.x + boca.w && boca.x < c.x + c.w;
        var dy = Math.max(boca.y - (c.y + c.h), c.y - (boca.y + boca.h));
        if (cruzaX && dy < minDistBoca) minDistBoca = dy;
        if (cruzaX && dy < 0) falhas.push({ q: q, motivo: 'boca', caixa: c, boca: boca });
      }
    });
    // Palavras que ficam ativas neste quadro: caixa (com a escala) para a medida de cor.
    var ativas = document.querySelectorAll('#' + inst + ' .p[data-ativa="1"]');
    for (var i = 0; i < ativas.length; i++) {
      var k = ativas[i].getAttribute('data-palavra');
      if (palavras[k]) continue;
      var b = ativas[i].getBoundingClientRect();
      palavras[k] = { q: q, x: b.left - main.left, y: b.top - main.top, w: b.width, h: b.height };
    }
    if (ativas.length > 1) falhas.push({ q: q, motivo: 'mais de uma palavra ativa', n: ativas.length });
    document.querySelectorAll('#' + inst + ' .frase').forEach(function (f) {
      if (getComputedStyle(f).opacity === '0') return;
      var tx = f.querySelector('.texto');
      if (tx.scrollWidth > f.clientWidth + 1 || tx.scrollHeight > f.clientHeight + 1) transborda.push({ q: q, frase: f.getAttribute('data-frase'), w: tx.scrollWidth, h: tx.scrollHeight });
    });
  }
  return { falhas: falhas.slice(0, 50), nFalhas: falhas.length, quadrosComLegenda: quadrosComLegenda, minDistBoca: minDistBoca, palavras: palavras, transborda: transborda.slice(0, 20), nTransborda: transborda.length };
};
window.fontes = function () {
  return Array.prototype.map.call(document.querySelectorAll('.texto'), function (e) {
    var t = Array.prototype.map.call(e.querySelectorAll('.linha'), function (l) { return parseFloat(getComputedStyle(l).fontSize); });
    return [e.parentElement.getAttribute('data-frase'), Math.min.apply(null, t)];
  });
};
</script></body></html>`;

type RetaPalavra = { q: number; x: number; y: number; w: number; h: number };
type ResultadoQa = {
  falhas: unknown[];
  nFalhas: number;
  quadrosComLegenda: number;
  minDistBoca: number;
  palavras: Record<string, RetaPalavra>;
  transborda: unknown[];
  nTransborda: number;
  fontes: [string, number][];
};

async function qaNoChrome(v: Video, pastaComp: string, pastaQa: string): Promise<ResultadoQa> {
  // Fora da pasta da composição: um 2º HTML com data-composition-id lá confunde o HyperFrames.
  rmSync(pastaQa, { recursive: true, force: true });
  mkdirSync(pastaQa, { recursive: true });
  symlinkSync(join(pastaComp, 'assets'), join(pastaQa, 'assets'));
  writeFileSync(join(pastaQa, 'qa.html'), PAGINA);
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  try {
    const pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pastaQa, 'qa.html')).href, { waitUntil: 'load' });
    const bloco = readFileSync(join(RAIZ, 'pacote', 'motion', 'blocos', 'legenda-palavra-ativa', 'bloco.html'), 'utf8');
    const valores = { duracao_s: v.duracao, inicio_s: 0, zona: 'terco-inferior' };
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(bloco)}, 'leg', ${JSON.stringify(valores)}, ${json(v.plano)}, ${json(rostoInjetado(v))})`);
    if (!ok) throw new Error('O bloco não registrou a timeline.');
    await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 300)))');
    const safe = { esq: 64, dir: 1080 - 150, topo: 240, base: 1920 - 440 };
    const r = await pagina.evaluate<Omit<ResultadoQa, 'fontes'>>(`window.percorrer('leg', 0, ${Math.round(v.duracao * FPS)}, ${FPS}, ${JSON.stringify(safe)})`);
    const fontes = await pagina.evaluate<[string, number][]>('window.fontes()');
    return { ...r, fontes };
  } finally {
    await nav.close();
  }
}

// ------------------------------------------------------------ ffmpeg

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou (${args.join(' ')}):\n${r.stderr}`);
}

/** Folha: quadros (pelo número), cada um com caixas desenhadas (opcional). */
async function folha(video: string, quadros: number[], destino: string, largura: number, colunas: number, caixas: string = ''): Promise<void> {
  const sel = quadros.map((q) => `eq(n\\,${q})`).join('+');
  const linhas = Math.ceil(quadros.length / colunas);
  await ffmpeg([
    '-i', video,
    '-vf', `select='${sel}'${caixas},scale=${largura}:-2,tile=${colunas}x${linhas}:padding=6:color=0x202020`,
    '-fps_mode', 'passthrough', '-frames:v', '1', destino,
  ]);
}

/** Todos os quadros em RGB 360×640 num arquivo bruto (para medir a cor da palavra ativa). */
async function decodificar(video: string, destino: string): Promise<{ largura: number; altura: number; quadros: number }> {
  const largura = 1080 / ESCALA_MEDIDA;
  const altura = 1920 / ESCALA_MEDIDA;
  await ffmpeg(['-i', video, '-vf', `scale=${largura}:${altura}:flags=area`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', destino]);
  return { largura, altura, quadros: statSync(destino).size / (largura * altura * 3) };
}

/** Máscara dos pixels na cor ativa (amarelo do acento) numa caixa (px do quadro 1080×1920), em 1/3 da resolução. */
function mascaraAtiva(buf: Buffer, largura: number, c: { x: number; y: number; w: number; h: number }): Uint8Array {
  const x0 = Math.max(0, Math.floor(c.x / ESCALA_MEDIDA));
  const y0 = Math.max(0, Math.floor(c.y / ESCALA_MEDIDA));
  const x1 = Math.min(largura, Math.ceil((c.x + c.w) / ESCALA_MEDIDA));
  const y1 = Math.min(buf.length / (largura * 3), Math.ceil((c.y + c.h) / ESCALA_MEDIDA));
  const m = new Uint8Array(Math.max(0, (x1 - x0) * (y1 - y0)));
  let k = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const i = (y * largura + x) * 3;
      const r = buf[i]!, g = buf[i + 1]!, b = buf[i + 2]!;
      m[k++] = r > 205 && g > 175 && b < 120 && r - b > 120 ? 1 : 0;
    }
  }
  return m;
}

/** Interseção sobre união de duas máscaras do mesmo tamanho (0 se as duas estão vazias). */
function iou(a: Uint8Array, b: Uint8Array): number {
  let i = 0, u = 0;
  for (let k = 0; k < a.length; k++) {
    if (a[k]! & b[k]!) i++;
    if (a[k]! | b[k]!) u++;
  }
  return u ? i / u : 0;
}

type Troca = {
  palavra: string; indice: number; frase: string; esperado: number; tEsperado: number; quadrosAtiva: number;
  referencia: number; pixelsReferencia: number; medido: number | null; erro: number | null; janela: number[]; ajustada: boolean;
};

/**
 * Para cada palavra: a máscara amarela na caixa dela num quadro de referência (o do meio do
 * tempo em que ela é a ativa) e, na janela q−3..q+3, a semelhança (IoU) de cada quadro com
 * essa referência. Medido = primeiro quadro da janela com IoU ≥ 0,5 (a palavra já aparece
 * na cor ativa); erro = medido − esperado. Uma palavra repetida no mesmo lugar logo antes
 * pode antecipar a medida (aparece como erro negativo).
 */
function medirTrocas(v: Video, qa: ResultadoQa, bruto: string, dims: { largura: number; altura: number; quadros: number }): Troca[] {
  const tamQuadro = dims.largura * dims.altura * 3;
  const fd = openSync(bruto, 'r');
  const buf = Buffer.alloc(tamQuadro);
  const ler = (q: number) => {
    readSync(fd, buf, 0, tamQuadro, q * tamQuadro);
    return buf;
  };
  const trocas: Troca[] = [];
  try {
    for (const f of v.plano.frases) {
      for (const p of f.palavras) {
        if (p.quadroFim <= p.quadro) continue;
        const reta = qa.palavras[String(p.indice)];
        if (!reta) continue;
        const ref = Math.min(dims.quadros - 1, Math.floor((p.quadro + p.quadroFim - 1) / 2));
        const mRef = mascaraAtiva(ler(ref), dims.largura, reta);
        const pixels = mRef.reduce((a, x) => a + x, 0);
        const ini = Math.max(0, p.quadro - 3);
        const fim = Math.min(dims.quadros - 1, p.quadro + 3);
        const janela: number[] = [];
        for (let q = ini; q <= fim; q++) janela.push(Number(iou(mascaraAtiva(ler(q), dims.largura, reta), mRef).toFixed(3)));
        let medido: number | null = null;
        if (pixels >= 8) {
          const k = janela.findIndex((x) => x >= 0.5);
          if (k >= 0) medido = ini + k;
        }
        trocas.push({
          palavra: p.exibido, indice: p.indice, frase: f.id, esperado: p.quadro, tEsperado: Number((p.quadro / FPS).toFixed(3)),
          quadrosAtiva: p.quadroFim - p.quadro, referencia: ref, pixelsReferencia: pixels,
          medido, erro: medido === null ? null : medido - p.quadro, janela, ajustada: !!p.ajustada,
        });
      }
    }
  } finally {
    closeSync(fd);
  }
  return trocas;
}

// ------------------------------------------------------------ principal

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 't13') },
      rascunho: { type: 'boolean', default: false },
      reaproveitar: { type: 'boolean', default: false },
      clipes: { type: 'string', default: 'clipe-01,clipe-02,clipe-03' },
      'sem-sinteticas': { type: 'boolean', default: false },
      final: { type: 'string', default: 'clipe-01,clipe-02,clipe-03,sinteticas' },
    },
  });
  const saida = values.saida!;
  mkdirSync(join(saida, 'folhas'), { recursive: true });
  mkdirSync(join(saida, 'provas'), { recursive: true });
  const tl = JSON.parse(readFileSync(join(PROJETO, 'timeline.json'), 'utf8')) as Timeline;
  const rostos: Record<string, ArquivoRosto> = {};
  for (const c of tl.clipes) rostos[c.clipe] = lerRosto(join(PROJETO, 'rastreamento', `${c.clipe}.rosto.json`));

  const videos: Video[] = values.clipes!.split(',').filter(Boolean).map((c) => videoDoClipe(tl, rostos, c));
  if (!values['sem-sinteticas']) videos.push(videoSintetico(rostos));
  const finais = values.final!.split(',');

  const resumo: Record<string, unknown> = {};
  for (const v of videos) {
    const comp = join(saida, `comp-${v.id}`);
    montar(v, comp);
    writeFileSync(join(saida, 'provas', `${v.id}-plano.json`), JSON.stringify(v.plano, null, 2) + '\n');
    const final = !values.rascunho && finais.includes(v.id);
    const mp4 = join(saida, `${v.id}${final ? '' : '-rascunho'}.mp4`);
    if (!(values.reaproveitar && existsSync(mp4))) {
      const t0 = Date.now();
      const r = await executarHyperframes(['render', comp, '-o', mp4, ...(final ? ['--crf', '18'] : ['--quality', 'draft'])], { cwd: saida });
      writeFileSync(join(saida, `render-${v.id}.log`), r.stdout + '\n' + r.stderr);
      if (r.codigo !== 0) throw new Error(`Render ${v.id} falhou: veja render-${v.id}.log`);
      console.log(`Render ${v.id} (${final ? 'final, --crf 18' : 'rascunho'}): ${relative(RAIZ, mp4)} em ${((Date.now() - t0) / 1000).toFixed(1)} s`);
    }

    // QA da caixa em todos os quadros.
    const qa = await qaNoChrome(v, comp, join(saida, 'qa', v.id));
    console.log(`${v.id}: ${v.plano.frases.length} frases; QA em ${Math.round(v.duracao * FPS)} quadros: ${qa.nFalhas} falha(s), ${qa.nTransborda} transbordo(s), menor distância vertical à boca ${qa.minDistBoca === Infinity ? '—' : qa.minDistBoca.toFixed(1) + ' px'}`);

    // Sincronia medida no render.
    const bruto = join(saida, `.${v.id}.rgb`);
    const dims = await decodificar(mp4, bruto);
    const trocas = medirTrocas(v, qa, bruto, dims);
    rmSync(bruto);
    const medidas = trocas.filter((x) => x.erro !== null);
    const hist: Record<string, number> = {};
    for (const x of medidas) hist[String(x.erro)] = (hist[String(x.erro)] ?? 0) + 1;
    const maxErro = Math.max(0, ...medidas.map((x) => Math.abs(x.erro!)));
    console.log(`${v.id}: ${medidas.length}/${trocas.length} trocas medidas; erro (quadros): ${JSON.stringify(hist)}; máx |erro| = ${maxErro}`);
    writeFileSync(join(saida, 'provas', `${v.id}-trocas.json`), JSON.stringify(trocas, null, 2) + '\n');
    writeFileSync(join(saida, 'provas', `${v.id}-qa.json`), JSON.stringify(qa, null, 2) + '\n');

    // Folhas: um quadro no meio de cada frase (até 20), e o QA desenhado (boca em vermelho, safe area em azul).
    const passo = Math.max(1, Math.ceil(v.plano.frases.length / 20));
    const meios = v.plano.frases.filter((_, i) => i % passo === 0).slice(0, 20).map((f) => Math.floor((f.quadroInicio + f.quadroFim - 1) / 2));
    await folha(mp4, meios, join(saida, 'folhas', `${v.id}.png`), 270, 4);
    const qaQuadros = meios.slice(0, 8);
    // Depois do select, `n` do drawbox é a posição do quadro na folha.
    const caixasQa = qaQuadros.map((q, i) => {
      const a = v.rosto.find((x) => Math.abs(x.t - q / FPS) < 1e-4);
      const b = a?.zonas?.boca;
      return b ? `drawbox=x=${Math.round(b.x * 1080)}:y=${Math.round(b.y * 1920)}:w=${Math.round(b.w * 1080)}:h=${Math.round(b.h * 1920)}:color=red@0.9:t=6:enable='eq(n\\,${i})'` : '';
    });
    const safe = `drawbox=x=64:y=240:w=866:h=1240:color=0x3080ff@0.9:t=4`;
    await folha(mp4, qaQuadros, join(saida, 'folhas', `${v.id}-qa.png`), 360, 4, ',' + [safe, ...caixasQa.filter(Boolean)].join(','));

    // Provas de troca: 4 trocas espalhadas, quadro anterior × quadro esperado (meia resolução).
    const amostra = medidas.filter((x) => x.esperado > 0);
    const escolhidas = [0, 0.33, 0.66, 0.99].map((f) => amostra[Math.floor(f * (amostra.length - 1))]!).filter(Boolean);
    const provas: { arquivo: string; troca: Troca }[] = [];
    for (const [i, x] of escolhidas.entries()) {
      const arq = join(saida, 'provas', `${v.id}-troca-${i + 1}-q${x.esperado}.png`);
      await folha(mp4, [x.esperado - 1, x.esperado], arq, 540, 2);
      provas.push({ arquivo: relative(saida, arq), troca: x });
    }
    const fontes = qa.fontes.map(([, f]) => f);
    resumo[v.id] = {
      video: relative(saida, mp4),
      render: final ? 'final --crf 18' : 'rascunho --quality draft',
      duracaoS: v.duracao,
      frases: v.plano.frases.length,
      motivos: v.plano.frases.reduce<Record<string, number>>((a, f) => ((a[f.motivo] = (a[f.motivo] ?? 0) + 1), a), {}),
      palavrasRedistribuidas: v.plano.frases.flatMap((f) => f.palavras).filter((p) => p.ajustada).length,
      avisosPlano: v.plano.avisos,
      qa: { quadros: Math.round(v.duracao * FPS), quadrosComLegenda: qa.quadrosComLegenda, falhas: qa.nFalhas, transbordos: qa.nTransborda, menorDistanciaBocaPx: qa.minDistBoca, fonteMinPx: Math.min(...fontes), fonteMaxPx: Math.max(...fontes) },
      sincronia: { trocas: trocas.length, medidas: medidas.length, histogramaErro: hist, maxErro },
      provas,
    };
  }
  writeFileSync(join(saida, 'resumo.json'), JSON.stringify(resumo, null, 2) + '\n');
  writeFileSync(join(saida, 't13.html'), pagina(resumo));
  console.log(`Resumo: ${relative(RAIZ, join(saida, 'resumo.json'))} · página: ${relative(RAIZ, join(saida, 't13.html'))}`);
}

function pagina(resumo: Record<string, unknown>): string {
  const secoes = Object.entries(resumo)
    .map(([id, r]) => {
      const x = r as { video: string; render: string; qa: Record<string, unknown>; sincronia: Record<string, unknown>; frases: number; motivos: unknown; provas: { arquivo: string; troca: Troca }[] };
      const provas = x.provas
        .map((p) => `<figure><img src="${p.arquivo}"><figcaption>"${html(p.troca.palavra)}": esperado q ${p.troca.esperado}, medido q ${p.troca.medido} (erro ${p.troca.erro}). Esquerda: q ${p.troca.esperado - 1}; direita: q ${p.troca.esperado}.</figcaption></figure>`)
        .join('');
      return `<section><h2>${id}</h2><p><a href="${x.video}">${x.video}</a> (${x.render}) · ${x.frases} frases · posições ${html(JSON.stringify(x.motivos))}</p>
<p><b>QA da caixa</b> (todos os quadros): ${html(JSON.stringify(x.qa))}<br><b>Sincronia</b>: ${html(JSON.stringify(x.sincronia))} · <a href="provas/${id}-trocas.json">trocas</a> · <a href="provas/${id}-plano.json">plano</a></p>
<h3>Folha (um quadro por frase)</h3><img class="folha" src="folhas/${id}.png">
<h3>QA desenhado (safe area em azul, zona da boca em vermelho)</h3><img class="folha" src="folhas/${id}-qa.png">
<h3>Trocas de palavra ativa</h3><div class="provas">${provas}</div></section>`;
    })
    .join('\n');
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Seu Editor · legenda palavra-ativa (T13)</title>
<style>body{font-family:-apple-system,"Helvetica Neue",sans-serif;background:#111;color:#eee;max-width:1400px;margin:0 auto;padding:24px}
img.folha{max-width:100%}.provas{display:grid;grid-template-columns:1fr 1fr;gap:12px}.provas img{width:100%}a{color:#8ab4ff}section{border-top:1px solid #333}</style></head>
<body><h1>Legenda palavra-ativa (T13)</h1>${secoes}</body></html>
`;
}

await principal();
