// Folhas de quadros das ilustrações (V18), sem render: cada caso (padrão de cena + ilustração) é
// montado no Chrome do motor, posicionado em alguns instantes e fotografado sobre o quadro do vídeo
// do caso 1 (IMG_8415), nos estilos pedidos. Serve para olhar cada ilustração de perto nos 4 estilos
// (vitrine) e para a autocrítica visual antes de usar numa edição.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v18/quadros.ts \
//     [--saida <pasta>] [--marcas creator,editorial,tech-mono,pop-cor,<id de estilo>] [--casos a,b] [--grande 2.5] [--cenarios cheia,terco]
// Saída: <saida>/<caso>.png (linhas: estilo × cenário; colunas: instantes), <saida>/grande/<caso>-<estilo>.png
// (o quadro inteiro em 1080×1920 no instante --grande, se pedido) e <saida>/medidas.json.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { PASTA_PADROES_CENA } from '../../pacote/scripts/cenas.ts';
import { htmlComIlustracao } from '../../pacote/scripts/ilustracoes.ts';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { estiloDaMarca, gravarAssets, MARCAS, RAIZ, type Marca } from '../vitrine/montagem.ts';

const PROJETO = join(RAIZ, 'testes', 'saidas', 'v18', 'se', 'projetos', '2026-12-07-img-8415');
const VIDEO = join(PROJETO, 'normalizados', 'clipe-01.mp4');
const ROSTO = join(PROJETO, 'rastreamento', 'clipe-01.rosto.json');

export type CasoIlustracao = { id: string; padrao: 'ilustracao-rotulada' | 'ilustracao-contador'; ilustracao: string; valores: Record<string, unknown>; dur: number; t0: number; cenarios?: string[] };

/** Um caso por ilustração (o exemplo do catálogo) e variações. */
export const CASOS: CasoIlustracao[] = [
  { id: 'predio-contador', padrao: 'ilustracao-contador', ilustracao: 'predio', dur: 2.7, t0: 24, valores: { de: 11, ate: 18, rotulo: 'andares', detalhe: 'em Pinheiros', marcas: '0.2\n1.5' } },
  { id: 'mapa', padrao: 'ilustracao-rotulada', ilustracao: 'mapa', dur: 3.6, t0: 27, valores: { partes: 'pino\nrota\ndestino', rotulos: '-\n4 minutos a pé\nMetrô', marcas: '0.3\n1.4\n2.6' } },
  { id: 'planta', padrao: 'ilustracao-rotulada', ilustracao: 'planta', dur: 4.2, t0: 31, valores: { partes: 'planta\ncomodo[suite1]\ncomodo[varanda]', rotulos: '72 m²\nSuíte\nVaranda gourmet', marcas: '0.2\n1.7\n2.3' } },
  { id: 'rosto', padrao: 'ilustracao-rotulada', ilustracao: 'rosto-anatomia', dur: 7.4, t0: 44, valores: { partes: 'musculo[frontal]\nlinhas[testa]\nmusculo[corrugador]\nlinhas[11]', rotulos: 'Frontal\nLinha horizontal\nCorrugador\nO famoso 11', marcas: '0.9\n1.9\n5.4\n6.3' } },
  { id: 'corpo', padrao: 'ilustracao-rotulada', ilustracao: 'corpo', dur: 3.6, t0: 9, valores: { partes: 'regiao[joelho]\nregiao[lombar]', rotulos: 'Joelho\nLombar', marcas: '0.4\n1.6' } },
  // V27: os músculos do corpo (frente e costas).
  { id: 'corpo-musculos', padrao: 'ilustracao-rotulada', ilustracao: 'corpo', dur: 3.6, t0: 9, valores: { partes: 'musculo[peitoral]\nmusculo[quadriceps]', rotulos: 'Peitoral\nQuadríceps', marcas: '0.4\n1.6' } },
  { id: 'corpo-costas', padrao: 'ilustracao-rotulada', ilustracao: 'corpo', dur: 3.6, t0: 9, valores: { partes: 'musculo[dorsal]\nmusculo[gluteo]', rotulos: 'Dorsal\nGlúteo', marcas: '0.4\n1.6' } },
  { id: 'produto', padrao: 'ilustracao-rotulada', ilustracao: 'produto', dur: 3.6, t0: 9, valores: { partes: 'conteudo\ntampa', rotulos: 'Vitamina C\nConta-gotas', marcas: '0.4\n1.6' } },
  // V29 (Lousa): as ilustrações de aula.
  { id: 'globo', padrao: 'ilustracao-rotulada', ilustracao: 'globo', dur: 3.6, t0: 9, valores: { partes: 'pino\ncontinente[america-do-sul]\nequador', rotulos: 'Brasil\nAmérica do Sul\nEquador', marcas: '0.4\n1.4\n2.4' } },
  { id: 'celula', padrao: 'ilustracao-rotulada', ilustracao: 'celula', dur: 3.6, t0: 9, valores: { partes: 'nucleo\nmitocondria', rotulos: 'Núcleo\nMitocôndria', marcas: '0.4\n1.8' } },
  { id: 'celula-vegetal', padrao: 'ilustracao-rotulada', ilustracao: 'celula', dur: 3.6, t0: 9, valores: { partes: 'parede\ncloroplasto\nvacuolo', rotulos: 'Parede celular\nCloroplasto\nVacúolo', marcas: '0.4\n1.4\n2.4', opcoes: 'tipo=vegetal' } },
  { id: 'eixo-grafico', padrao: 'ilustracao-rotulada', ilustracao: 'eixo-grafico', dur: 4.2, t0: 9, valores: { partes: 'curva\nvertice\nraiz', rotulos: 'Parábola\nVértice\nRaízes', marcas: '0.4\n1.6\n2.6' } },
  { id: 'dinheiro-contador', padrao: 'ilustracao-contador', ilustracao: 'grafico-objeto', dur: 2.6, t0: 35, valores: { de: 0, ate: 1.1, casas_decimais: 1, prefixo: 'R$', sufixo: ' mi', detalhe: 'a partir de', marcas: '0.2\n1.6' } },
  // V25 (Pregão): o termômetro do mercado (rotulado e no contador).
  { id: 'termometro', padrao: 'ilustracao-rotulada', ilustracao: 'termometro-mercado', dur: 3.6, t0: 9, valores: { partes: 'medo\nganancia', rotulos: 'Medo\nGanância', opcoes: 'valor=78', marcas: '0.4\n1.6' } },
  { id: 'termometro-contador', padrao: 'ilustracao-contador', ilustracao: 'termometro-mercado', dur: 2.6, t0: 9, valores: { de: 20, ate: 78, rotulo: 'ganância', marcas: '0.2\n1.6' } },
  // V26 (Caderno de Receita).
  { id: 'ingredientes', padrao: 'ilustracao-rotulada', ilustracao: 'ingredientes-base', dur: 3.6, t0: 9, valores: { opcoes: 'itens=ovo;farinha;leite;manteiga', partes: 'ovo\nfarinha\nmanteiga', rotulos: 'três ovos\nduas xícaras\nmanteiga gelada', marcas: '0.4\n1.4\n2.4' } },
  { id: 'utensilios', padrao: 'ilustracao-rotulada', ilustracao: 'utensilios', dur: 3.6, t0: 9, valores: { partes: 'forma\nbatedor\ntampa', rotulos: 'unta a forma\nbate tudo\npanela tampada', marcas: '0.4\n1.4\n2.4' } },
];

const L = 1080;
const A = 1920;

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
}

export function paginaMontagem(rostoJson: string): string {
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<script type="application/json" id="seueditor-rosto">${rostoJson}</script>
<style>html,body{margin:0;background:#000}#main{position:relative;width:${L}px;height:${A}px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"><img id="quadro" style="position:absolute;left:0;top:0;width:${L}px;height:${A}px;object-fit:cover"><div id="host" style="position:absolute;inset:0;z-index:30"></div></div>
<script>
window.__erros = [];
window.addEventListener('error', function (e) { window.__erros.push(String(e.message)); });
window.montar = function (texto, inst, valores) {
  var host = document.getElementById('host');
  host.innerHTML = '';
  window.__timelines = {};
  window.__seueditorAvisos = [];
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
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v18', 'folhas') },
      marcas: { type: 'string', default: 'creator,editorial,tech-mono,pop-cor' },
      casos: { type: 'string', default: '' },
      cenarios: { type: 'string', default: 'cheia' },
      grande: { type: 'string', default: '' },
      instantes: { type: 'string', default: '' },
      // V25: estilos do pacote (ids) como marcas sem perfil, com o render de ilustração de cada um.
      estilos: { type: 'string', default: '' },
    },
  });
  const saida = values.saida!;
  mkdirSync(join(saida, 'grande'), { recursive: true });
  const temp = join(saida, '.temp');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const rosto = existsSync(ROSTO) ? readFileSync(ROSTO, 'utf8').replace(/</g, '\\u003c') : 'null';
  const casos = values.casos ? CASOS.filter((c) => values.casos!.split(',').includes(c.id)) : CASOS;
  // V21: qualquer id de estilo também vale como marca; V25: `--estilos` (ids) como marcas sem perfil. Cada um com o render de ilustração dele.
  const marcas: Marca[] = values.estilos
    ? values.estilos.split(',').map((id) => ({ id, nome: id, perfil: null, estilo: id }))
    : values.marcas!.split(',').map((id) => MARCAS.find((m) => m.id === id) ?? { id, nome: id, perfil: null, estilo: id });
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
      const render = estiloDaMarca(marca).estilo.tokens.ilustracoes?.render ?? null;
      writeFileSync(join(pasta, 'pagina.html'), paginaMontagem(rosto));
      await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      for (const caso of casos) {
        const html = htmlComIlustracao(readFileSync(join(PASTA_PADROES_CENA, `${caso.padrao}.html`), 'utf8'), caso.ilustracao, render);
        for (const cenario of caso.cenarios ?? cenarios) {
          if (!cenarios.includes(cenario)) continue;
          const zona = cenario === 'cheia' ? 'tela-cheia' : 'terco-superior';
          const v = { duracao_s: caso.dur, inicio_s: caso.t0, zona, ilustracao: caso.ilustracao, ...caso.valores };
          const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`);
          if (!ok) throw new Error(`${caso.id}: sem timeline (${await p.evaluate('JSON.stringify(window.__erros)')})`);
          await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 250)))');
          const instantes = values.instantes
            ? values.instantes.split(',').map(Number).filter((t) => t < caso.dur)
            : [0.1, 0.35, 0.7, 1.2, 1.8, 2.5, caso.dur * 0.75, caso.dur - 0.1].filter((t, i, a) => t < caso.dur && t >= 0 && a.indexOf(t) === i).sort((a, b) => a - b);
          const fotos: string[] = [];
          for (const [k, t] of instantes.entries()) {
            const q = join(pasta, `q-${caso.id}-${k}.png`);
            if (!existsSync(q) && existsSync(VIDEO)) await ffmpeg(['-ss', (caso.t0 + t).toFixed(3), '-i', VIDEO, '-frames:v', '1', q]);
            if (existsSync(q)) await p.evaluate(`window.fundo(${JSON.stringify(pathToFileURL(q).href)})`);
            await p.evaluate(`window.__timelines.inst.seek(${t + 0.0005}, false); 0`);
            const arq = join(temp, `${caso.id}-${marca.id}-${cenario}-${k}.png`);
            const bruto = join(temp, 'bruto.png');
            await p.screenshot({ path: bruto, clip: { x: 0, y: 0, width: L, height: A } });
            await ffmpeg(['-i', bruto, '-vf', 'scale=270:480', arq]);
            fotos.push(arq);
          }
          if (values.grande) {
            await p.evaluate(`window.__timelines.inst.seek(${Number(values.grande) >= 0 ? Math.min(caso.dur - 0.05, Number(values.grande)) : caso.dur - 0.1}, false); 0`);
            await p.screenshot({ path: join(saida, 'grande', `${caso.id}-${marca.id}-${cenario}.png`), clip: { x: 0, y: 0, width: L, height: A } });
          }
          medidas[`${caso.id}/${marca.id}/${cenario}`] = await p.evaluate(`({ erros: window.__erros.slice(), avisos: SeuEditor.qa.avisos() })`);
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
