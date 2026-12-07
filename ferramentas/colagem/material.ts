// Material de apoio sintético para as provas do V09 (colagem): nada é baixado.
//
//   - prints genéricos desenhados em HTML e fotografados no Chrome do motor (anúncio de imóvel
//     em pé, ficha técnica deitada de computador, três orçamentos de animação);
//   - uma gravação de tela deitada (1920×1080, 6 s) de um editor genérico montando a explicação;
//   - quatro vídeos curtos em pé: três trechos do próprio corpus e um vídeo gráfico sintético.
//
// Sem marcas, logos nem nomes reais: nomes de estúdio e do app são inventados e genéricos.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/colagem/material.ts [--saida testes/saidas/v09/material]

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, executarBinario, type PaginaChrome } from '../../pacote/scripts/motor.ts';
import { RAIZ } from '../vitrine/montagem.ts';

const { values } = parseArgs({ options: { saida: { type: 'string' } } });
const SAIDA = values.saida ?? join(RAIZ, 'testes', 'saidas', 'v09', 'material');
const TMP = join(SAIDA, '.html');
mkdirSync(TMP, { recursive: true });

const FONTE = `font-family: -apple-system, "Helvetica Neue", Helvetica, Arial, sans-serif;`;

/** Prédio desenhado em CSS (para o anúncio e a ficha). */
const predio = (w: number, h: number) => `
<div style="position:relative;width:${w}px;height:${h}px;overflow:hidden;background:linear-gradient(180deg,#8EC5E8 0%,#CFE6F2 60%,#E9E2D0 100%);">
  <div style="position:absolute;left:${w * 0.3}px;bottom:0;width:${w * 0.4}px;height:${h * 0.86}px;background:#5E6B78;border-radius:6px 6px 0 0;
    background-image:repeating-linear-gradient(0deg,transparent 0 ${h * 0.03}px,#3D4752 ${h * 0.03}px ${h * 0.034}px),repeating-linear-gradient(90deg,#9FC3DB 0 ${w * 0.045}px,#5E6B78 ${w * 0.045}px ${w * 0.065}px);"></div>
  <div style="position:absolute;left:${w * 0.08}px;bottom:0;width:${w * 0.2}px;height:${h * 0.42}px;background:#B9A88E;"></div>
  <div style="position:absolute;right:${w * 0.06}px;bottom:0;width:${w * 0.2}px;height:${h * 0.55}px;background:#A2927A;"></div>
  <div style="position:absolute;left:0;right:0;bottom:0;height:${h * 0.08}px;background:#6E8B4E;"></div>
</div>`;

const PRINTS: { nome: string; w: number; h: number; html: string }[] = [
  {
    nome: 'anuncio-aurora.png',
    w: 1170,
    h: 2532,
    html: `<body style="margin:0;${FONTE}background:#F6F6F8;color:#16161A;width:1170px;height:2532px;overflow:hidden">
  <div style="height:140px;display:flex;align-items:flex-end;justify-content:space-between;padding:0 64px 18px;font-size:44px;font-weight:600">
    <span>9:41</span><span style="letter-spacing:4px">●●● ▮</span></div>
  <div style="height:120px;display:flex;align-items:center;padding:0 56px;font-size:52px;font-weight:700">‹ &nbsp;Imóveis à venda</div>
  ${predio(1170, 980)}
  <div style="padding:56px 64px 0">
    <div style="font-size:40px;color:#6A6A75;font-weight:600;letter-spacing:2px">LANÇAMENTO · PINHEIROS, SÃO PAULO</div>
    <div style="font-size:96px;font-weight:800;margin-top:18px;line-height:1.05">Residencial Aurora</div>
    <div style="display:flex;flex-wrap:wrap;gap:22px;margin-top:44px">
      ${['18 andares', '72 m²', '2 suítes', 'Varanda gourmet'].map((c) => `<span style="font-size:44px;font-weight:700;background:#E6E7EC;border-radius:999px;padding:16px 34px">${c}</span>`).join('')}
    </div>
    <div style="font-size:46px;margin-top:52px;color:#3A3A44">🚇 4 min a pé do metrô</div>
    <div style="font-size:40px;color:#6A6A75;margin-top:64px">A partir de</div>
    <div style="font-size:120px;font-weight:800;color:#16161A">R$ 1.100.000</div>
    <div style="margin-top:70px;background:#1F6FEB;color:#fff;font-size:54px;font-weight:700;text-align:center;border-radius:28px;padding:40px">Agendar visita</div>
  </div>
</body>`,
  },
  {
    nome: 'ficha-aurora.png',
    w: 1920,
    h: 1080,
    html: `<body style="margin:0;${FONTE}background:#FFFFFF;color:#16161A;width:1920px;height:1080px;overflow:hidden">
  <div style="height:72px;background:#F1F2F5;display:flex;align-items:center;padding:0 40px;font-size:26px;font-weight:700;gap:40px">
    <span>imoveis.exemplo</span><span style="font-weight:500;color:#6A6A75">Comprar</span><span style="font-weight:500;color:#6A6A75">Alugar</span><span style="font-weight:500;color:#6A6A75">Lançamentos</span></div>
  <div style="display:flex;padding:40px;gap:48px">
    <div>${predio(900, 600)}<div style="display:flex;gap:16px;margin-top:16px">${[0, 1, 2, 3].map(() => `<div style="width:213px;height:130px;background:#DDE3EA;border-radius:8px"></div>`).join('')}</div></div>
    <div style="flex:1">
      <div style="font-size:22px;color:#6A6A75;font-weight:600;letter-spacing:1px">LANÇAMENTO · PINHEIROS</div>
      <div style="font-size:52px;font-weight:800;margin:8px 0 26px">Residencial Aurora</div>
      <div style="font-size:30px;font-weight:700;margin-bottom:12px">Ficha técnica</div>
      <table style="border-collapse:collapse;width:100%;font-size:26px">
        ${[
          ['Torre', '18 andares'],
          ['Área privativa', '72 m²'],
          ['Suítes', '2'],
          ['Varanda', 'Gourmet, com churrasqueira'],
          ['Vagas', '1'],
          ['Metrô', '4 min a pé'],
          ['Entrega', 'Dez/2027'],
          ['Preço', 'a partir de R$ 1.100.000'],
        ]
          .map(([a, b], i) => `<tr style="background:${i % 2 ? '#FFFFFF' : '#F4F5F8'}"><td style="padding:16px 18px;color:#5A5A66">${a}</td><td style="padding:16px 18px;font-weight:700">${b}</td></tr>`)
          .join('')}
      </table>
    </div>
  </div>
</body>`,
  },
  ...[
    { n: 1, estudio: 'Estúdio Norte Motion', valor: 'R$ 4.800', prazo: '15 dias', w: 1080, h: 1440 },
    { n: 2, estudio: 'Quadro a Quadro Animação', valor: 'R$ 6.500', prazo: '20 dias', w: 1170, h: 2100 },
    { n: 3, estudio: 'Linha Viva Studio', valor: 'R$ 9.200', prazo: '30 dias', w: 1080, h: 1350 },
  ].map((o) => ({
    nome: `orcamento-${o.n}.png`,
    w: o.w,
    h: o.h,
    html: `<body style="margin:0;${FONTE}background:#FFFFFF;color:#16161A;width:${o.w}px;height:${o.h}px;overflow:hidden">
  <div style="padding:80px 80px 0">
    <div style="font-size:40px;color:#6A6A75;font-weight:600">${o.estudio}</div>
    <div style="font-size:92px;font-weight:800;margin-top:24px">Orçamento</div>
    <div style="height:6px;background:#16161A;margin:36px 0 48px"></div>
    <div style="font-size:46px;color:#3A3A44">Animação explicativa</div>
    <div style="font-size:46px;color:#3A3A44;margin-top:10px">Duração: 1 minuto</div>
    <div style="font-size:46px;color:#3A3A44;margin-top:10px">Prazo: ${o.prazo}</div>
    <div style="margin-top:70px;background:#F4F5F8;border-radius:24px;padding:44px 48px">
      <div style="font-size:40px;color:#6A6A75">Total</div>
      <div style="font-size:128px;font-weight:800;line-height:1.1">${o.valor}</div>
    </div>
    <div style="font-size:36px;color:#8A8A95;margin-top:48px">Proposta válida por 7 dias.</div>
  </div>
</body>`,
  })),
];

/** Editor genérico montando a explicação: roteiro à esquerda, prévia no meio, linha do tempo embaixo. */
const GRAVACAO = `<body style="margin:0;${FONTE}background:#15161B;color:#E8E8EE;width:1920px;height:1080px;overflow:hidden">
<div style="height:64px;background:#1E2027;display:flex;align-items:center;padding:0 28px;gap:28px;font-size:24px">
  <b>Editor</b><span style="color:#8A8B96">Arquivo</span><span style="color:#8A8B96">Editar</span><span style="color:#8A8B96">Ver</span>
  <span style="margin-left:auto;background:#3D7BFF;color:#fff;border-radius:10px;padding:8px 20px;font-weight:700" id="estado">Montando…</span></div>
<div style="display:flex;height:680px">
  <div style="width:520px;background:#1A1B21;padding:28px;box-sizing:border-box">
    <div style="font-size:22px;color:#8A8B96;font-weight:700;letter-spacing:1px">ROTEIRO</div>
    <div id="roteiro" style="font-size:30px;line-height:1.45;margin-top:18px"></div>
  </div>
  <div style="flex:1;display:flex;align-items:center;justify-content:center">
    <div style="width:360px;height:640px;background:#2A2C35;border-radius:18px;position:relative;overflow:hidden">
      <div style="position:absolute;inset:0;background:linear-gradient(180deg,#4B556A,#2C303B)"></div>
      <div style="position:absolute;left:110px;top:250px;width:140px;height:180px;border-radius:70px 70px 20px 20px;background:#C69C7C"></div>
      <div style="position:absolute;left:60px;top:420px;width:240px;height:240px;border-radius:120px 120px 0 0;background:#3B5C8C"></div>
      <div id="blocoA" style="position:absolute;left:30px;top:70px;right:30px;background:#FFE14D;color:#111;font-weight:900;font-size:40px;text-align:center;border-radius:12px;padding:14px;opacity:0">TEMPO REAL</div>
      <div id="blocoB" style="position:absolute;left:40px;top:150px;right:40px;background:#fff;color:#111;font-weight:800;font-size:34px;text-align:center;border-radius:12px;padding:16px;opacity:0">R$ 1,1 mi</div>
    </div>
  </div>
  <div style="width:420px;background:#1A1B21;padding:28px;box-sizing:border-box;font-size:24px;color:#8A8B96">
    <div style="font-weight:700;letter-spacing:1px">BLOCOS</div>
    <div id="lista" style="margin-top:18px;line-height:2;color:#E8E8EE"></div>
  </div>
</div>
<div style="height:336px;background:#1E2027;position:relative;padding:24px 28px;box-sizing:border-box">
  <div style="font-size:22px;color:#8A8B96;font-weight:700">LINHA DO TEMPO</div>
  <div id="faixas" style="position:relative;margin-top:22px;height:230px"></div>
  <div id="agulha" style="position:absolute;top:60px;bottom:20px;width:4px;background:#FF4D6D;left:28px"></div>
</div>
<script>
var texto = "Repare que eu falo e a explicação vai ser montada em tempo real.";
var clipes = [["Fala", 0, 980, "#3D7BFF", 0], ["TEMPO REAL", 120, 260, "#FFB020", 1], ["Card R$ 1,1 mi", 420, 300, "#2BC48A", 1], ["Legenda", 0, 980, "#9B6BFF", 2]];
function quadro(t) {
  var n = Math.min(texto.length, Math.floor(t * 22));
  document.getElementById('roteiro').textContent = texto.slice(0, n);
  document.getElementById('blocoA').style.opacity = t > 1.6 ? 1 : 0;
  document.getElementById('blocoB').style.opacity = t > 3.2 ? 1 : 0;
  var vis = clipes.filter(function (c, i) { return t > 0.6 + i * 1.1; });
  document.getElementById('lista').innerHTML = vis.map(function (c) { return '● ' + c[0]; }).join('<br>');
  document.getElementById('faixas').innerHTML = vis.map(function (c) {
    return '<div style="position:absolute;left:' + c[1] + 'px;top:' + c[4] * 76 + 'px;width:' + c[2] + 'px;height:62px;background:' + c[3] + ';border-radius:8px;color:#fff;font-size:24px;font-weight:700;padding:16px;box-sizing:border-box">' + c[0] + '</div>';
  }).join('');
  document.getElementById('agulha').style.left = (28 + Math.min(1, t / 6) * 1500) + 'px';
  document.getElementById('estado').textContent = t > 5 ? 'Pronto' : 'Montando…';
}
</script>
</body>`;

/** Vídeo gráfico sintético em pé (um "Reel" de dica). */
const REEL = `<body style="margin:0;${FONTE}width:1080px;height:1920px;overflow:hidden;background:#111">
<div id="fundo" style="position:absolute;inset:0"></div>
<div id="t1" style="position:absolute;left:80px;right:80px;top:640px;font-size:150px;font-weight:900;color:#fff;line-height:1">3 DICAS</div>
<div id="t2" style="position:absolute;left:80px;right:80px;top:820px;font-size:90px;font-weight:800;color:#FFE14D">pra gravar melhor</div>
<div id="barra" style="position:absolute;left:80px;bottom:300px;height:16px;background:#fff;border-radius:8px"></div>
<script>
function quadro(t) {
  var h = (200 + t * 40) % 360;
  document.getElementById('fundo').style.background = 'linear-gradient(' + (150 + t * 20) + 'deg, hsl(' + h + ',70%,45%), hsl(' + ((h + 60) % 360) + ',70%,25%))';
  document.getElementById('t1').style.transform = 'translateY(' + Math.max(0, 80 - t * 160) + 'px)';
  document.getElementById('t2').style.opacity = Math.min(1, Math.max(0, (t - 0.6) * 3));
  document.getElementById('barra').style.width = Math.min(920, t * 300) + 'px';
}
</script>
</body>`;

async function fotografar(p: PaginaChrome, nome: string, html: string, w: number, h: number, saida: string): Promise<void> {
  const arq = join(TMP, `${nome}.html`);
  writeFileSync(arq, `<!doctype html><html><head><meta charset="utf-8"></head>${html}</html>`);
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await p.goto(pathToFileURL(arq).href, { waitUntil: 'load' });
  await p.screenshot({ path: saida, type: 'png', clip: { x: 0, y: 0, width: w, height: h } });
}

async function gravar(p: PaginaChrome, nome: string, html: string, w: number, h: number, durS: number, saida: string): Promise<void> {
  const arq = join(TMP, `${nome}.html`);
  writeFileSync(arq, `<!doctype html><html><head><meta charset="utf-8"></head>${html}</html>`);
  await p.setViewport({ width: w, height: h, deviceScaleFactor: 1 });
  await p.goto(pathToFileURL(arq).href, { waitUntil: 'load' });
  const pasta = join(TMP, nome);
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  const n = Math.round(durS * 30);
  for (let i = 0; i < n; i++) {
    await p.evaluate(`quadro(${i / 30})`);
    await p.screenshot({ path: join(pasta, `q${String(i).padStart(4, '0')}.png`), type: 'png', clip: { x: 0, y: 0, width: w, height: h } });
  }
  const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-framerate', '30', '-i', join(pasta, 'q%04d.png'), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', saida], { timeoutMs: 600_000 });
  if (r.codigo !== 0) throw new Error(r.stderr);
  rmSync(pasta, { recursive: true, force: true });
}

async function cortar(origem: string, inicio: number, dur: number, saida: string): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-ss', String(inicio), '-i', origem, '-t', String(dur), '-c', 'copy', '-an', saida], { timeoutMs: 120_000 });
  if (r.codigo !== 0) throw new Error(r.stderr);
}

mkdirSync(SAIDA, { recursive: true });
const nav = await abrirChrome({ args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND'] });
try {
  const p = await nav.newPage();
  for (const x of PRINTS) {
    await fotografar(p, x.nome, x.html, x.w, x.h, join(SAIDA, x.nome));
    console.log(`print: ${x.nome} ${x.w}×${x.h}`);
  }
  await gravar(p, 'gravacao-editor', GRAVACAO, 1920, 1080, 6, join(SAIDA, 'gravacao-editor.mp4'));
  console.log('gravação de tela: gravacao-editor.mp4 1920×1080 6 s');
  await gravar(p, 'reel-dicas', REEL, 1080, 1920, 3, join(SAIDA, 'reel-4-dicas.mp4'));
  console.log('vídeo curto sintético: reel-4-dicas.mp4');
} finally {
  await nav.close();
}
const CORPUS = join(RAIZ, 'testes', 'corpus');
await cortar(join(CORPUS, 'IMG_8416.MOV'), 3, 3, join(SAIDA, 'reel-1.mov'));
await cortar(join(CORPUS, 'IMG_8416.MOV'), 20, 3, join(SAIDA, 'reel-2.mov'));
await cortar(join(CORPUS, 'whatsapp-2026-12-03.mp4'), 6, 3, join(SAIDA, 'reel-3.mp4'));
console.log('vídeos curtos do corpus: reel-1.mov, reel-2.mov, reel-3.mp4');
if (existsSync(TMP)) rmSync(TMP, { recursive: true, force: true });
