// Regressão visual dos estilos (V20): fotografa, no Chrome do motor e sem render, cada bloco do
// catálogo, cada padrão de cena (V10) e os 3 tipos de legenda, em alguns instantes, nos estilos
// pedidos, sobre um fundo fixo (cinza e uma faixa de "pele"), e guarda o SHA-256 dos pixels.
//
// Serve para provar que uma mudança no motor (V20: tokens, legenda, texturas, ornamentos) não
// altera nada nos estilos que já existiam: grave a base antes e compare depois.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v20/regressao.ts --gravar  [--saida <pasta>] [--marcas a,b] [--so a,b]
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v20/regressao.ts --comparar [--saida <pasta>]
// Saída: <saida>/base.json (gravar) ou <saida>/atual.json + <saida>/diferencas/<caso>.png (comparar).

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { PASTA_PADROES_CENA } from '../../pacote/scripts/cenas.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda } from '../../pacote/scripts/legenda.ts';
import { abrirChrome } from '../../pacote/scripts/motor.ts';
import { CASOS as CASOS_CENA } from '../cenas/quadros.ts';
import { paginaMontagem } from '../v18/quadros.ts';
import { catalogo, estiloDaMarca, gravarAssets, htmlDoBloco, MARCAS, RAIZ, valoresExemplo } from '../vitrine/montagem.ts';

const L = 1080;
const A = 1920;
const ROSTO = join(RAIZ, 'testes', 'saidas', 'v18', 'se', 'projetos', '2026-12-07-img-8415', 'rastreamento', 'clipe-01.rosto.json');

/** Fundo fixo: cinza médio com uma faixa clara (para os blocos que medem contraste) e uma escura. */
const FUNDO_SVG =
  `<svg xmlns="http://www.w3.org/2000/svg" width="${L}" height="${A}"><rect width="${L}" height="${A}" fill="#6E6A66"/>` +
  `<rect x="0" y="700" width="${L}" height="420" fill="#D9C2AE"/><rect x="0" y="1400" width="${L}" height="300" fill="#1E1C1A"/></svg>`;

const FALA = 'Eu larguei um negócio de trinta mil reais para começar do zero e foi a melhor decisão da minha vida inteira'.split(' ');

function palavrasFala(): PalavraLegenda[] {
  return FALA.map((texto, i) => ({ texto, inicio: Number((0.2 + i * 0.32).toFixed(3)), fim: Number((0.2 + i * 0.32 + 0.28).toFixed(3)) }));
}

type Caso = { id: string; html: string; valores: Record<string, unknown>; dur: number; instantes: number[]; legenda?: unknown };

function casos(marcaId: string, so: string[]): Caso[] {
  const marca = MARCAS.find((m) => m.id === marcaId)!;
  const lista: Caso[] = [];
  const cat = catalogo();
  for (const b of cat.blocos) {
    if (b.id === 'legenda-palavra-ativa') continue;
    const [d0, d1] = b.duracao_recomendada_s;
    const dur = Math.max(d0, Math.min(d1, 2.4));
    lista.push({ id: `bloco/${b.id}`, html: htmlDoBloco(b, 'inst'), valores: { duracao_s: dur, inicio_s: 0, ...valoresExemplo(b) }, dur, instantes: [0.15, 0.6, dur * 0.85] });
  }
  for (const c of CASOS_CENA) {
    const html = readFileSync(join(PASTA_PADROES_CENA, `${c.padrao}.html`), 'utf8');
    lista.push({ id: `cena/${c.id}`, html, valores: { duracao_s: c.dur, inicio_s: c.t0, zona: 'tela-cheia', ...c.valores }, dur: c.dur, instantes: [0.3, c.dur * 0.8] });
  }
  const { estilo } = estiloDaMarca(marca);
  const blocoLeg = cat.blocos.find((b) => b.id === 'legenda-palavra-ativa')!;
  for (const tipo of ['palavra-ativa', 'mista', 'caixa-progressiva'] as const) {
    const config = configDoEstilo(estilo, 30, { tipo });
    const plano = planejarLegenda({ palavras: palavrasFala(), duracaoS: 7, config });
    lista.push({ id: `legenda/${tipo}`, html: htmlDoBloco(blocoLeg, 'inst'), valores: { duracao_s: 7, inicio_s: 0, zona: 'terco-inferior' }, dur: 7, instantes: [0.5, 1.7, 3.3, 5.9], legenda: { ...plano, tipo } });
  }
  return so.length ? lista.filter((c) => so.some((s) => c.id.includes(s))) : lista;
}

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      gravar: { type: 'boolean', default: false },
      comparar: { type: 'boolean', default: false },
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v20', 'regressao') },
      marcas: { type: 'string', default: 'creator,editorial,tech-mono,pop-cor' },
      so: { type: 'string', default: '' },
    },
  });
  if (values.gravar === values.comparar) throw new Error('Use --gravar ou --comparar.');
  const saida = values.saida!;
  const temp = join(saida, '.temp');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const fundo = join(temp, 'fundo.svg');
  writeFileSync(fundo, FUNDO_SVG);
  const rosto = existsSync(ROSTO) ? readFileSync(ROSTO, 'utf8').replace(/</g, '\\u003c') : 'null';
  const so = values.so ? values.so.split(',') : [];
  const hashes: Record<string, string> = {};
  const fotos: Record<string, string> = {};
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const marcaId of values.marcas!.split(',')) {
      const marca = MARCAS.find((m) => m.id === marcaId);
      if (!marca) throw new Error(`Marca desconhecida: ${marcaId}`);
      const pasta = join(temp, marca.id);
      mkdirSync(pasta, { recursive: true });
      gravarAssets(marca, join(pasta, 'assets'));
      writeFileSync(join(pasta, 'pagina.html'), paginaMontagem(rosto));
      await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      await p.evaluate(`window.fundo(${JSON.stringify(pathToFileURL(fundo).href)})`);
      for (const caso of casos(marca.id, so)) {
        await p.evaluate(`window.__seueditorLegenda = ${JSON.stringify(caso.legenda ?? null)}; 0`);
        const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(caso.html)}, 'inst', ${JSON.stringify(caso.valores)})`);
        if (!ok) {
          hashes[`${marca.id}/${caso.id}`] = `sem-timeline: ${await p.evaluate<string>('JSON.stringify(window.__erros)')}`;
          continue;
        }
        await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 120)))');
        for (const t of caso.instantes) {
          await p.evaluate(`window.__timelines.inst.seek(${(t + 0.0005).toFixed(4)}, false); 0`);
          const png = (await p.screenshot({ clip: { x: 0, y: 0, width: L, height: A }, type: 'png' })) as Uint8Array;
          const chave = `${marca.id}/${caso.id}@${t.toFixed(2)}`;
          hashes[chave] = createHash('sha256').update(png).digest('hex');
          const arq = join(temp, `${chave.replace(/[/@]/g, '_')}.png`);
          writeFileSync(arq, png);
          fotos[chave] = arq;
        }
      }
    }
  } finally {
    await nav.close();
  }
  if (values.gravar) {
    writeFileSync(join(saida, 'base.json'), JSON.stringify(hashes, null, 1) + '\n');
    mkdirSync(join(saida, 'base'), { recursive: true });
    for (const [chave, arq] of Object.entries(fotos)) writeFileSync(join(saida, 'base', `${chave.replace(/[/@]/g, '_')}.png`), readFileSync(arq));
    console.log(`${Object.keys(hashes).length} quadros gravados em ${join(saida, 'base.json')}`);
  } else {
    const base = JSON.parse(readFileSync(join(saida, 'base.json'), 'utf8')) as Record<string, string>;
    writeFileSync(join(saida, 'atual.json'), JSON.stringify(hashes, null, 1) + '\n');
    const dif = join(saida, 'diferencas');
    rmSync(dif, { recursive: true, force: true });
    mkdirSync(dif, { recursive: true });
    const mudou: string[] = [];
    const faltou: string[] = [];
    for (const [chave, h] of Object.entries(base)) {
      if (so.length && !so.some((s) => chave.includes(s))) continue;
      if (!values.marcas!.split(',').includes(chave.split('/')[0]!)) continue;
      if (!(chave in hashes)) faltou.push(chave);
      else if (hashes[chave] !== h) {
        mudou.push(chave);
        if (fotos[chave]) writeFileSync(join(dif, `${chave.replace(/[/@]/g, '_')}.png`), readFileSync(fotos[chave]!));
      }
    }
    console.log(`${Object.keys(hashes).length} quadros; ${mudou.length} mudaram; ${faltou.length} faltaram.`);
    for (const m of mudou) console.log(`  mudou: ${m}`);
    for (const m of faltou) console.log(`  faltou: ${m}`);
    if (mudou.length || faltou.length) process.exitCode = 1;
  }
  rmSync(temp, { recursive: true, force: true });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();
