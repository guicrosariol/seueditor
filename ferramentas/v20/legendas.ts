// Folha da legenda do V20: as entradas de palavra (no meio da animação), as disposições, a
// composição e as âncoras, sobre o fundo fixo da regressão, no estilo de uma marca da vitrine.
//
// Uso (na raiz): SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v20/legendas.ts [--saida <pasta>] [--marca editorial]
// Saída: <saida>/legendas.png e <saida>/legendas/<caso>.png.

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import type { Estilo } from '../../pacote/scripts/estilo.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda } from '../../pacote/scripts/legenda.ts';
import { abrirChrome } from '../../pacote/scripts/motor.ts';
import type { Zonas } from '../../pacote/scripts/rastreamento.ts';
import { paginaMontagem } from '../v18/quadros.ts';
import { catalogo, estiloDaMarca, gravarAssets, htmlDoBloco, MARCAS, RAIZ } from '../vitrine/montagem.ts';

const L = 1080;
const A = 1920;
const FUNDO = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}"><rect width="${L}" height="${A}" fill="#55504B"/>` +
  `<ellipse cx="540" cy="760" rx="210" ry="270" fill="#C9A88E"/><rect x="250" y="1020" width="580" height="900" rx="160" fill="#2E3A48"/></svg>`;
/** Rosto fixo (o da elipse do fundo), para as âncoras peito e arco-cabeça. */
const ZONAS: Zonas = {
  rosto: { x: 330 / L, y: 490 / A, w: 420 / L, h: 540 / A },
  olhos: { x: 400 / L, y: 680 / A, w: 280 / L, h: 70 / A },
  boca: { x: 470 / L, y: 870 / A, w: 140 / L, h: 60 / A },
} as Zonas;

const FALA = 'E para ser honesta a decisão mudou tudo na minha vida'.split(' ');
const palavras = (): PalavraLegenda[] => FALA.map((texto, i) => ({ texto, inicio: Number((0.2 + i * 0.3).toFixed(3)), fim: Number((0.2 + i * 0.3 + 0.27).toFixed(3)) }));

type Caso = { id: string; legenda: Record<string, unknown>; tipo?: 'composicao'; ancora?: boolean; t: number };
const CASOS: Caso[] = [
  ...['fantasma', 'acender', 'datilografia', 'led', 'giz', 'tinta', 'brisa'].map((e) => ({ id: `entrada-${e}`, legenda: { entrada_palavra: e }, t: 1.18 })),
  { id: 'escada', legenda: { disposicao: 'escada', max_palavras_por_linha: 2, max_linhas: 3 }, t: 1.9 },
  { id: 'pilha', legenda: { disposicao: 'pilha', max_palavras_por_linha: 2, max_linhas: 3 }, t: 1.0 },
  { id: 'composicao', legenda: { tipo: 'composicao' }, tipo: 'composicao', t: 2.2 },
  { id: 'composicao-acender', legenda: { tipo: 'composicao', entrada_palavra: 'acender' }, tipo: 'composicao', t: 1.5 },
  { id: 'ancora-peito', legenda: { ancora: 'peito' }, ancora: true, t: 1.5 },
  { id: 'ancora-arco', legenda: { ancora: 'arco-cabeca', max_palavras_por_linha: 4, max_linhas: 1 }, ancora: true, t: 1.5 },
];

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v20') }, marca: { type: 'string', default: 'editorial' } } });
  const saida = values.saida!;
  const temp = join(saida, '.temp-legendas');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(join(saida, 'legendas'), { recursive: true });
  mkdirSync(temp, { recursive: true });
  const marca = MARCAS.find((m) => m.id === values.marca)!;
  gravarAssets(marca, join(temp, 'assets'));
  writeFileSync(join(temp, 'pagina.html'), paginaMontagem('null'));
  writeFileSync(join(temp, 'fundo.svg'), FUNDO);
  const { estilo } = estiloDaMarca(marca);
  const bloco = catalogo().blocos.find((b) => b.id === 'legenda-palavra-ativa')!;
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  const fotos: string[] = [];
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const c of CASOS) {
      const e = structuredClone(estilo) as Estilo;
      Object.assign(e.camera_e_legenda.legenda, c.legenda);
      const config = configDoEstilo(e, 30, c.tipo ? { tipo: c.tipo } : {});
      const plano = planejarLegenda({ palavras: palavras(), duracaoS: 5, config, ...(c.ancora ? { zonasEm: () => ZONAS } : {}) });
      await p.goto(pathToFileURL(join(temp, 'pagina.html')).href, { waitUntil: 'load' });
      await p.evaluate(`window.fundo(${JSON.stringify(pathToFileURL(join(temp, 'fundo.svg')).href)}); window.__seueditorLegenda = ${JSON.stringify(plano)}; 0`);
      await p.evaluate(`window.montar(${JSON.stringify(htmlDoBloco(bloco, 'leg'))}, 'leg', ${JSON.stringify({ duracao_s: 5, inicio_s: 0, zona: 'terco-inferior' })})`);
      await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
      await p.evaluate(`window.__timelines.leg.seek(${c.t}, false); 0`);
      const png = (await p.screenshot({ type: 'png' })) as Uint8Array;
      writeFileSync(join(saida, 'legendas', `${c.id}.png`), png);
      fotos.push(Buffer.from(png).toString('base64'));
    }
    const cw = 270, ch = 480, col = 4;
    const html = fotos
      .map((b, i) => `<img src="data:image/png;base64,${b}" style="position:absolute;left:${(i % col) * cw}px;top:${Math.floor(i / col) * (ch + 30)}px;width:${cw}px;height:${ch}px">` +
        `<div style="position:absolute;left:${(i % col) * cw + 6}px;top:${Math.floor(i / col) * (ch + 30) + ch + 4}px;font:600 18px system-ui;color:#fff">${CASOS[i]!.id}</div>`)
      .join('');
    const linhas = Math.ceil(fotos.length / col);
    await p.setViewport({ width: col * cw, height: linhas * (ch + 30), deviceScaleFactor: 1 });
    await p.goto('about:blank');
    await p.evaluate(`document.body.style.cssText='margin:0;background:#111;position:relative'; document.body.innerHTML=${JSON.stringify(html)}; new Promise((r) => setTimeout(r, 300))`);
    writeFileSync(join(saida, 'legendas.png'), (await p.screenshot({ type: 'png' })) as Uint8Array);
  } finally {
    await nav.close();
  }
  if (existsSync(temp)) rmSync(temp, { recursive: true, force: true });
  console.log(join(saida, 'legendas.png'));
}

await principal();
