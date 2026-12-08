// Folha dos ornamentos (V20): os blocos de traço à mão em cada `--ornamento`, num quadro já
// desenhado, sobre o fundo fixo da regressão. Uma linha por ornamento, uma coluna por bloco.
//
// Uso (na raiz): SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v20/ornamentos.ts [--saida <pasta>] [--marca creator]
// Saída: <saida>/ornamentos.png.

import { existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ORNAMENTOS } from '../../pacote/scripts/estilo.ts';
import { abrirChrome } from '../../pacote/scripts/motor.ts';
import { paginaMontagem } from '../v18/quadros.ts';
import { catalogo, gravarAssets, htmlDoBloco, MARCAS, RAIZ, valoresExemplo } from '../vitrine/montagem.ts';

const L = 1080;
const A = 1920;
const BLOCOS = ['circulo-desenhado', 'sublinhado-desenhado', 'seta-desenhada', 'palavra-riscada', 'moldura-tracejada'];
const FUNDO = `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}"><rect width="${L}" height="${A}" fill="#3A3836"/></svg>`;

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v20') }, marca: { type: 'string', default: 'creator' } } });
  const saida = values.saida!;
  const temp = join(saida, '.temp-ornamentos');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const marca = MARCAS.find((m) => m.id === values.marca)!;
  gravarAssets(marca, join(temp, 'assets'));
  writeFileSync(join(temp, 'pagina.html'), paginaMontagem('null'));
  writeFileSync(join(temp, 'fundo.svg'), FUNDO);
  const cat = catalogo();
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  const fotos: string[][] = [];
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const orn of ORNAMENTOS) {
      const linha: string[] = [];
      for (const id of BLOCOS) {
        const b = cat.blocos.find((x) => x.id === id)!;
        await p.goto(pathToFileURL(join(temp, 'pagina.html')).href, { waitUntil: 'load' });
        await p.evaluate(`document.documentElement.style.setProperty('--ornamento', ${JSON.stringify(orn)}); window.fundo(${JSON.stringify(pathToFileURL(join(temp, 'fundo.svg')).href)})`);
        const valores = { duracao_s: 2.4, inicio_s: 0, ...valoresExemplo(b), zona: 'centro' };
        await p.evaluate(`window.montar(${JSON.stringify(htmlDoBloco(b, 'o'))}, 'o', ${JSON.stringify(valores)})`);
        await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 120)))');
        await p.evaluate(`window.__timelines.o.seek(1.6, false); 0`);
        linha.push(Buffer.from((await p.screenshot({ type: 'png', clip: { x: 0, y: 360, width: L, height: 1200 } })) as Uint8Array).toString('base64'));
      }
      fotos.push(linha);
    }
    // Folha: 8 linhas × 5 colunas, cada célula 216×240, com o nome do ornamento.
    const cw = 216, ch = 240;
    const celulas = fotos
      .map((linha, i) =>
        linha.map((b, j) => `<img src="data:image/png;base64,${b}" style="position:absolute;left:${120 + j * cw}px;top:${i * ch}px;width:${cw}px;height:${ch}px;object-fit:cover">`).join('') +
        `<div style="position:absolute;left:8px;top:${i * ch + ch / 2 - 12}px;font:600 20px system-ui;color:#fff">${ORNAMENTOS[i]}</div>`,
      )
      .join('');
    await p.setViewport({ width: 120 + BLOCOS.length * cw, height: ORNAMENTOS.length * ch, deviceScaleFactor: 1 });
    await p.goto('about:blank');
    await p.evaluate(`document.body.style.cssText='margin:0;background:#111;position:relative'; document.body.innerHTML=${JSON.stringify(celulas)}; new Promise((r) => setTimeout(r, 300))`);
    writeFileSync(join(saida, 'ornamentos.png'), (await p.screenshot({ type: 'png' })) as Uint8Array);
  } finally {
    await nav.close();
  }
  if (existsSync(temp)) rmSync(temp, { recursive: true, force: true });
  console.log(join(saida, 'ornamentos.png'));
}

await principal();
