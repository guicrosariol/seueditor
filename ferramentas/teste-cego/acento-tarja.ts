// Teste cego: o acento do destaque ("CONTEÚDO") sumia na tarja do gancho-cinético sobre vídeo escuro.
// Fotografa o gancho nos estilos pedidos, sobre fundo escuro e claro, sem render.
// Uso: SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/teste-cego/acento-tarja.ts [--marcas tech-mono,pop-cor] [--bloco gancho-cinetico]
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome } from '../../pacote/scripts/motor.ts';
import { paginaMontagem } from '../v18/quadros.ts';
import { catalogo, gravarAssets, htmlDoBloco, MARCAS, RAIZ, valoresExemplo } from '../vitrine/montagem.ts';

const L = 1080, A = 1920;
const { values } = parseArgs({ options: { marcas: { type: 'string', default: 'tech-mono,pop-cor,creator' }, bloco: { type: 'string', default: 'gancho-cinetico' }, t: { type: 'string', default: '1.2' } } });
const saida = join(RAIZ, 'testes', 'saidas', 'teste-cego', 'acento');
rmSync(saida, { recursive: true, force: true });
mkdirSync(saida, { recursive: true });
const fundos = {
  escuro: `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}"><rect width="${L}" height="${A}" fill="#141414"/></svg>`,
  claro: `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}"><rect width="${L}" height="${A}" fill="#E8E4DE"/></svg>`,
};
const b = catalogo().blocos.find((x) => x.id === values.bloco)!;
const valores = { ...valoresExemplo(b), duracao_s: 2.8, inicio_s: 0, texto: 'O NOVO FORMATO: CONTEÚDO 2.0', destaque: 'CONTEÚDO 2.0', zona: 'centro', ...(values.bloco === 'timeline-editor' ? { clipes: ['Fala', 'Cortes', 'Legenda', 'Animação'] } : {}) };
const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
try {
  const p = await nav.newPage();
  await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
  for (const id of values.marcas!.split(',')) {
    const marca = MARCAS.find((m) => m.id === id);
    if (!marca) throw new Error(`marca ${id}`);
    const pasta = join(saida, '.temp', id);
    mkdirSync(pasta, { recursive: true });
    gravarAssets(marca, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), paginaMontagem('null'));
    for (const [nome, svg] of Object.entries(fundos)) {
      const f = join(pasta, `${nome}.svg`);
      writeFileSync(f, svg);
      await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      await p.evaluate(`window.fundo(${JSON.stringify(pathToFileURL(f).href)})`);
      const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(htmlDoBloco(b, 'inst'))}, 'inst', ${JSON.stringify(valores)})`);
      if (!ok) throw new Error(await p.evaluate<string>('JSON.stringify(window.__erros)'));
      await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
      await p.evaluate(`window.__timelines.inst.seek(${Number(values.t)}, false); 0`);
      const png = (await p.screenshot({ clip: { x: 0, y: 500, width: L, height: 900 }, type: 'png' })) as Uint8Array;
      writeFileSync(join(saida, `${id}-${nome}.png`), png);
    }
  }
} finally {
  await nav.close();
}
console.log(saida);
