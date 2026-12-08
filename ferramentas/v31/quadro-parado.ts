// V31, teste do quadro parado: um quadro-chave de cada um dos 14 estilos SEM a pessoa (o fundo do
// estilo com a textura dele e a cena gráfica mais típica), numerado em ordem embaralhada (semente
// fixa). O gabarito vai num arquivo separado, para o dono avaliar sem ver os nomes.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v31/quadro-parado.ts [--saida testes/saidas/v31/quadro-parado]
// Saída: <saida>/folha.png (14 quadros numerados), <saida>/quadros/<n>.png, <saida>/gabarito.json e gabarito.md.

import { execFileSync } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, resolverBinario } from '../../pacote/scripts/motor.ts';
import { catalogo, estiloDaMarca, gravarAssets, htmlDoBloco, MARCAS, RAIZ, valoresExemplo, type Marca } from '../vitrine/montagem.ts';

const L = 1080;
const A = 1920;

/**
 * A cena típica de cada estilo: os 4 de base com os mesmos blocos (só os tokens mudam); os de nicho
 * com o bloco exclusivo mais característico. O bloco vai na zona `tela-cheia` (ocupa a tela, sem a pessoa).
 */
export const CENAS: { estilo: string; blocos: string[] }[] = [
  { estilo: 'dinamico-creator', blocos: ['card-numero'] },
  { estilo: 'editorial', blocos: ['card-numero'] },
  { estilo: 'tech-mono', blocos: ['card-numero'] },
  { estilo: 'pop-cor', blocos: ['card-numero'] },
  { estilo: 'estudio-noir', blocos: ['prancheta'] },
  { estilo: 'diario-de-cinema', blocos: ['cartela-capitulo'] },
  { estilo: 'prontuario', blocos: ['laudo'] },
  { estilo: 'autos', blocos: ['artigo-de-lei'] },
  { estilo: 'pregao', blocos: ['candle-grafico'] },
  { estilo: 'caderno-de-receita', blocos: ['lista-ingredientes'] },
  { estilo: 'placar', blocos: ['cronometro-intervalo'] },
  { estilo: 'planta-baixa', blocos: ['planta-desenhando'] },
  { estilo: 'lousa', blocos: ['esquema-giz'] },
  { estilo: 'sessao', blocos: ['exercicio-passos'] },
];


function pagina(): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<script type="application/json" id="seueditor-rosto">null</script>
<style>html,body{margin:0;background:#000}#main{position:relative;width:${L}px;height:${A}px;overflow:hidden;background-color:var(--cor-fundo);background-image:var(--textura-fundo,none);background-size:var(--textura-tamanho,auto);background-position:var(--textura-posicao,0 0)}</style></head>
<body><div id="main" data-composition-id="main"><div id="h0" style="position:absolute;inset:0;z-index:30"></div><div id="h1" style="position:absolute;inset:0;z-index:31"></div></div>
<script>
window.__erros = [];
window.__timelines = {};
window.addEventListener('error', function (e) { window.__erros.push(String(e.message)); });
window.montar = function (host, texto, inst, valores) {
  var h = document.getElementById(host);
  h.innerHTML = '';
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) { if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else h.appendChild(n.cloneNode(true)); });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; h.appendChild(s); });
  return !!window.__timelines[inst];
};
</script></body></html>`;
}

/** Embaralha com semente fixa (LCG): a mesma ordem em toda execução. */
export function embaralhar<T>(lista: readonly T[], semente = 31): T[] {
  const out = [...lista];
  let s = semente;
  for (let i = out.length - 1; i > 0; i--) {
    s = (s * 16807) % 2147483647;
    const j = s % (i + 1);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v31', 'quadro-parado') } } });
  const saida = values.saida!;
  const temp = join(saida, '.temp');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(join(saida, 'quadros'), { recursive: true });
  mkdirSync(temp, { recursive: true });
  const cat = catalogo();
  const ordem = embaralhar(CENAS);
  const gabarito: { numero: number; estilo: string; nome: string; blocos: string[] }[] = [];
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const [i, cena] of ordem.entries()) {
      const n = i + 1;
      const marca: Marca = cena.estilo === 'dinamico-creator' ? MARCAS[0]! : { id: cena.estilo, nome: cena.estilo, perfil: null, estilo: cena.estilo };
      const pasta = join(temp, cena.estilo);
      mkdirSync(pasta, { recursive: true });
      gravarAssets(marca, join(pasta, 'assets'));
      writeFileSync(join(pasta, 'pagina.html'), pagina());
      await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      const ids = cena.blocos;
      const montados: { inst: string; dur: number }[] = [];
      for (const [k, id] of ids.entries()) {
        const b = cat.blocos.find((x) => x.id === id);
        if (!b) throw new Error(`Bloco ${id} não existe.`);
        const dur = Math.max(b.duracao_recomendada_s[0], Math.min(b.duracao_recomendada_s[1], 4));
        const inst = `b${k}`;
        const v = valoresExemplo(b, { duracao_s: dur, inicio_s: 0, zona: 'tela-cheia' });
        const ok = await p.evaluate<boolean>(`window.montar('h${k}', ${JSON.stringify(htmlDoBloco(b, inst))}, '${inst}', ${JSON.stringify(v)})`);
        if (!ok) throw new Error(`${cena.estilo}/${id}: sem timeline (${await p.evaluate('JSON.stringify(window.__erros)')})`);
        montados.push({ inst, dur });
      }
      await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 300)))');
      for (const m of montados) await p.evaluate(`window.__timelines.${m.inst}.seek(${(m.dur * 0.72).toFixed(3)}, false); 0`);
      await p.evaluate('new Promise((r) => setTimeout(r, 80))');
      const arq = join(saida, 'quadros', `${String(n).padStart(2, '0')}.png`);
      writeFileSync(arq, (await p.screenshot({ clip: { x: 0, y: 0, width: L, height: A }, type: 'png' })) as Uint8Array);
      gabarito.push({ numero: n, estilo: cena.estilo, nome: estiloDaMarca(marca).estilo.nome, blocos: ids });
    }
  } finally {
    await nav.close();
  }
  // Folha 7 × 2, cada quadro com o número embaixo (só o número).
  const ffmpeg = resolverBinario('ffmpeg');
  const entradas = gabarito.flatMap((g) => ['-i', join(saida, 'quadros', `${String(g.numero).padStart(2, '0')}.png`)]);
  const fonte = '/System/Library/Fonts/Supplemental/Arial Bold.ttf';
  const filtros = gabarito.map((g, i) => `[${i}:v]scale=360:640,pad=360:700:0:0:white,drawtext=fontfile='${fonte}':text='${g.numero}':fontsize=44:fontcolor=black:x=(w-tw)/2:y=648[q${i}]`);
  const layout = gabarito.map((_, i) => `${(i % 7) * 360}_${Math.floor(i / 7) * 700}`).join('|');
  const filtro = `${filtros.join(';')};${gabarito.map((_, i) => `[q${i}]`).join('')}xstack=inputs=${gabarito.length}:layout=${layout}[f]`;
  execFileSync(ffmpeg, ['-y', '-loglevel', 'error', ...entradas, '-filter_complex', filtro, '-map', '[f]', '-frames:v', '1', join(saida, 'folha.png')]);
  rmSync(temp, { recursive: true, force: true });
  writeFileSync(join(saida, 'gabarito.json'), JSON.stringify(gabarito, null, 2) + '\n');
  writeFileSync(
    join(saida, 'gabarito.md'),
    `# Gabarito do quadro parado (V31) — não abra antes de avaliar a folha\n\n**Estado: aguardando você.** Avalie \`folha.png\` (você e mais uma pessoa), anote o estilo de cada número e só então confira aqui. Meta: 14 de 14.\n\n| Nº | Estilo | Blocos na cena |\n| --- | --- | --- |\n${gabarito.map((g) => `| ${g.numero} | ${g.nome} (\`${g.estilo}\`) | ${g.blocos.join(', ')} |`).join('\n')}\n`,
  );
  console.log(`Folha: ${join(saida, 'folha.png')} (${gabarito.length} estilos); gabarito em ${join(saida, 'gabarito.md')}`);
}

if (import.meta.url === pathToFileURL(process.argv[1]!).href) await principal();
