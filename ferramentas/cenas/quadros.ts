// Folhas de quadros dos padrões de cena (V10), sem render: cada padrão é montado no Chrome do
// motor (como as interfaces do V08), posicionado em alguns instantes e fotografado sobre o quadro
// do vídeo do caso 1 (IMG_8415) naquele instante, nos estilos pedidos e em dois cenários:
//   - terco: zona terco-superior (camada sobreposto), com a pessoa embaixo;
//   - cheia: zona tela-cheia (camada tela_cheia), sobre o fundo do estilo.
// O rosto do clipe (rastreamento/clipe-01.rosto.json) entra como #seueditor-rosto, no tempo do clipe.
// Serve para olhar cada padrão de perto nos 4 estilos antes de usar numa edição.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/cenas/quadros.ts [--saida <pasta>] [--marcas a,b] [--casos a,b] [--cenarios terco,cheia]
// Saída: <saida>/<caso>.png (linhas: estilo × cenário; colunas: instantes) e <saida>/medidas.json.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { PASTA_MOTION } from '../../pacote/scripts/catalogo.ts';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { gravarAssets, MARCAS, RAIZ } from '../vitrine/montagem.ts';

const PROJETO = join(RAIZ, 'testes', 'saidas', 'v09', 'se', 'projetos', '2026-12-06-img-8415');
const VIDEO = join(PROJETO, 'normalizados', 'clipe-01.mp4');
const ROSTO = join(PROJETO, 'rastreamento', 'clipe-01.rosto.json');

type Caso = { id: string; padrao: string; valores: Record<string, unknown>; dur: number; t0: number; cenarios?: string[] };

/** Casos: o exemplo de cada padrão (padroes.json) e variações. `t0`: instante do clipe (rosto e quadro). */
export const CASOS: Caso[] = [
  { id: 'comparacao-numeros', padrao: 'comparacao-numeros', dur: 3.6, t0: 9, valores: { titulo: 'Edição de 1 minuto', rotulos: 'Editando na mão\nCom a IA', valores: '180\n12', sufixo: ' min', marcas: '0.2\n1.3' } },
  { id: 'comparacao-3', padrao: 'comparacao-numeros', dur: 3.6, t0: 9, valores: { rotulos: 'Pinheiros\nVila Madalena\nAurora', valores: '1650000\n1400000\n1100000', prefixo: 'R$', sufixo: '', destaque: 3, marcas: '0.2\n0.8\n1.4' } },
  { id: 'fluxo-passos', padrao: 'fluxo-passos', dur: 4.2, t0: 9, valores: { passos: '4 min a pé do metrô\n72 m² de suíte\nVarandas gourmet', detalhes: 'localização\npor dentro\n', marcas: '0.2\n1.5\n2.6' } },
  { id: 'fluxo-icones', padrao: 'fluxo-passos', dur: 3.6, t0: 9, valores: { titulo: 'Como funciona', passos: 'Eu gravo\nA IA edita\nVocê posta', icones: 'camera\nia\nenviar', marcas: '0.2\n1.0\n1.8' } },
  { id: 'linha-do-tempo', padrao: 'linha-do-tempo', dur: 4.2, t0: 9, valores: { titulo: '1 minuto de animação', datas: 'ANTES\nHOJE', eventos: 'Milhares de reais\nA IA faz', marcas: '0.2\n2.6' } },
  { id: 'linha-4', padrao: 'linha-do-tempo', dur: 4.2, t0: 9, valores: { datas: '2019\n2021\n2023\n2025', eventos: 'Primeiro vídeo\n10 mil seguidores\nCurso\nIA', marcas: '0.2\n0.9\n1.6\n2.3' } },
  { id: 'antes-depois', padrao: 'antes-depois', dur: 3.6, t0: 9, valores: { sujeito: 'Botox', rotulo_antes: 'NÃO', antes: 'Preenche rugas', rotulo_depois: 'SIM', depois: 'Relaxa o músculo', marcas: '0.1\n1.6' } },
  { id: 'citacao', padrao: 'citacao', dur: 2.9, t0: 9, valores: { texto: 'Eu só gravei e a IA editou tudo.', destaque: 'editou tudo.', marcas: '0.1\n0.1\n0.1\n1.0\n1.0\n1.1\n1.5\n1.8' } },
  { id: 'pergunta-resposta', padrao: 'pergunta-resposta', dur: 2.6, t0: 9, valores: { pergunta: 'E o preço?', detalhe: 'a partir de', resposta: 'R$ 1,1 mi', marcas: '0.1\n0.9' } },
  { id: 'marca-testa', padrao: 'marca-no-rosto', dur: 3.2, t0: 44.5, cenarios: ['terco'], valores: { alvo: 'testa', traco: 'linhas-horizontais', rotulo: 'Frontal', detalhe: 'as linhas da testa', marcas: '0.1\n0.6' } },
  { id: 'marca-onze', padrao: 'marca-no-rosto', dur: 2.6, t0: 49.5, cenarios: ['terco'], valores: { alvo: 'entre-sobrancelhas', traco: 'linhas-verticais', rotulo: 'Corrugador', detalhe: 'o famoso 11', marcas: '0.1\n0.5' } },
];

const L = 1080;
const A = 1920;

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
}

function pagina(rostoJson: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<script type="application/json" id="seueditor-rosto">${rostoJson}</script>
<style>html,body{margin:0;background:#000}#main{position:relative;width:${L}px;height:${A}px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"><img id="quadro" style="position:absolute;left:0;top:0;width:${L}px;height:${A}px;object-fit:cover"><div id="host" style="position:absolute;inset:0;z-index:30"></div></div>
<script>
window.montar = function (texto, inst, valores) {
  var host = document.getElementById('host');
  host.innerHTML = '';
  window.__timelines = {};
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
window.fundo = function (src) { var i = document.getElementById('quadro'); return new Promise(function (r) { i.onload = r; i.src = src; }); };
</script></body></html>`;
}

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v10', 'padroes') },
      marcas: { type: 'string', default: 'creator,editorial,tech-mono,pop-cor' },
      casos: { type: 'string', default: '' },
      cenarios: { type: 'string', default: 'terco,cheia' },
    },
  });
  const saida = values.saida!;
  mkdirSync(saida, { recursive: true });
  const temp = join(saida, '.temp');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const rosto = readFileSync(ROSTO, 'utf8').replace(/</g, '\\u003c');
  const casos = values.casos ? CASOS.filter((c) => values.casos!.split(',').includes(c.id)) : CASOS;
  const marcas = MARCAS.filter((m) => values.marcas!.split(',').includes(m.id));
  const cenarios = values.cenarios!.split(',');
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  const medidas: Record<string, unknown> = {};
  const linhas: Record<string, string[]> = {};
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const marca of marcas) {
      const pasta = join(temp, marca.id);
      mkdirSync(pasta, { recursive: true });
      gravarAssets(marca, join(pasta, 'assets'));
      writeFileSync(join(pasta, 'pagina.html'), pagina(rosto));
      await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      for (const caso of casos) {
        const html = readFileSync(join(PASTA_MOTION, 'cenas', `${caso.padrao}.html`), 'utf8');
        for (const cenario of caso.cenarios ?? cenarios) {
          if (!cenarios.includes(cenario)) continue;
          const zona = cenario === 'cheia' ? 'tela-cheia' : 'terco-superior';
          const v = { duracao_s: caso.dur, inicio_s: caso.t0, zona, ...caso.valores };
          const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`);
          if (!ok) throw new Error(`${caso.id}: sem timeline`);
          await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
          const instantes = [0.05, 0.4, 0.9, 1.4, 2.0, 2.7, caso.dur - 0.5, caso.dur - 0.1].filter((t, i, a) => t < caso.dur && t >= 0 && a.indexOf(t) === i).sort((a, b) => a - b);
          const fotos: string[] = [];
          for (const [k, t] of instantes.entries()) {
            const q = join(pasta, `q-${caso.id}-${k}.png`);
            if (!existsSync(q)) await ffmpeg(['-ss', (caso.t0 + t).toFixed(3), '-i', VIDEO, '-frames:v', '1', q]);
            await p.evaluate(`window.fundo(${JSON.stringify(pathToFileURL(q).href)})`);
            await p.evaluate(`window.__timelines.inst.seek(${t + 0.0005}, false); 0`);
            const arq = join(temp, `${caso.id}-${marca.id}-${cenario}-${k}.png`);
            const bruto = join(temp, 'bruto.png');
            await p.screenshot({ path: bruto, clip: { x: 0, y: 0, width: L, height: A } });
            await ffmpeg(['-i', bruto, '-vf', 'scale=270:480', arq]);
            fotos.push(arq);
          }
          const meio = instantes[Math.floor(instantes.length / 2)]!;
          await p.evaluate(`window.__timelines.inst.seek(${meio + 0.0005}, false); 0`);
          medidas[`${caso.id}/${marca.id}/${cenario}`] = await p.evaluate(`({ escala: (document.querySelector('[data-escala]') || { getAttribute: function () { return null; } }).getAttribute('data-escala'), caixas: SeuEditor.qa.caixas(${caso.t0 + meio}).map(function (c) { return [c.papel, Math.round(c.x), Math.round(c.y), Math.round(c.w), Math.round(c.h)]; }), avisos: SeuEditor.qa.avisos(), fontes: Array.prototype.slice.call(document.querySelectorAll('#host *')).filter(function (e) { return !e.children.length && (e.textContent || '').trim(); }).slice(0, 8).map(function (e) { return e.className + ':' + getComputedStyle(e).fontSize + ':' + Math.round(e.getBoundingClientRect().width); }) })`);
          const linha = join(temp, `${caso.id}-${marca.id}-${cenario}.png`);
          await ffmpeg([...fotos.flatMap((f) => ['-i', f]), '-filter_complex', `${fotos.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${fotos.length},pad=iw+8:ih+8:4:4:color=0x202020`, linha]);
          (linhas[caso.id] ??= []).push(linha);
        }
      }
    }
  } finally {
    await nav.close();
  }
  for (const [id, ls] of Object.entries(linhas)) {
    const destino = join(saida, `${id}.png`);
    if (ls.length === 1) await ffmpeg(['-i', ls[0]!, destino]);
    else await ffmpeg([...ls.flatMap((l) => ['-i', l]), '-filter_complex', `vstack=inputs=${ls.length}`, destino]);
    console.log(destino);
  }
  writeFileSync(join(saida, 'medidas.json'), JSON.stringify(medidas, null, 1) + '\n');
  if (existsSync(temp)) rmSync(temp, { recursive: true, force: true });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();
