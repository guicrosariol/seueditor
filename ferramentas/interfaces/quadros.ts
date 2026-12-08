// Folhas de quadros das interfaces recriadas (V08), sem render: cada bloco é montado no Chrome do
// motor (como no teste dos blocos), posicionado em alguns instantes e fotografado, nos estilos
// pedidos e em três cenários de composição:
//   - terco:   tela cheia, o bloco na zona padrão sobre um quadro do vídeo do corpus;
//   - metade:  layout `metade-inferior` do V05 (fundo do estilo em cima, pessoa embaixo), zona `area-livre`;
//   - janela:  layout `janela` do V05 (pessoa num cartão 3:4), zona `area-livre`.
// A área livre vem de `estadoDoLayout` (scripts/layout.ts), injetada como o compositor faz
// (#seueditor-layout). Serve para olhar cada interface de perto antes da vitrine renderizada.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/interfaces/quadros.ts [--saida <pasta>] [--marcas a,b] [--casos a,b] [--cenarios terco,metade,janela]
// Saída: <saida>/<caso>.png (linhas: estilo × cenário; colunas: instantes) e <saida>/medidas.json
// (escala aplicada pelo SE.encaixar e caixas de QA no instante do meio).

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { lerCatalogoMotion, PASTA_MOTION } from '../../pacote/scripts/catalogo.ts';
import { variaveisCss } from '../../pacote/scripts/estilo.ts';
import { estadoDoLayout } from '../../pacote/scripts/layout.ts';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { estiloDaMarca, gravarAssets, MARCAS, RAIZ, valoresExemplo } from '../vitrine/montagem.ts';

const VIDEO = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06', 'normalizados', 'clipe-01.mp4');

/** Casos: os blocos do V08 e as variantes (parâmetros além do exemplo do catálogo). */
export const CASOS: { id: string; bloco: string; extra?: Record<string, unknown>; dur: number }[] = [
  { id: 'prompt-digitando', bloco: 'prompt-digitando', dur: 3.6 },
  { id: 'comentario-cta', bloco: 'comentario-cta', dur: 3.2 },
  { id: 'notificacao', bloco: 'notificacao', dur: 2.6 },
  { id: 'notificacao-mensagem', bloco: 'notificacao', extra: { variante: 'mensagem', titulo: 'Ana', texto: 'Vi seu vídeo e testei, funcionou demais!' }, dur: 2.6 },
  { id: 'card-app', bloco: 'card-app', extra: { selo: 'Grátis', descricao: 'Corta, legenda e anima' }, dur: 2.4 },
  { id: 'card-app-riscado', bloco: 'card-app', extra: { risco: 'riscar-e-tirar', nome: 'App de edição', descricao: 'Horas cortando na mão', icone: 'edicao', selo: 'Volta' }, dur: 2.4 },
  { id: 'timeline-editor', bloco: 'timeline-editor', dur: 3.0 },
  { id: 'cursor-clique', bloco: 'cursor-clique', dur: 2.0 },
  { id: 'menu-lateral', bloco: 'menu-lateral', dur: 2.4 },
  { id: 'lista-checagem', bloco: 'lista-progressiva', extra: { marcador: 'check', titulo: 'Antes de postar', itens: 'Gancho em 3 s\nLegenda revisada\nCTA no fim' }, dur: 3.0 },
  { id: 'perfil-seguir', bloco: 'cta-arroba', extra: { botao_depois: 'SEGUINDO', arroba: '@seueditor', chamada: 'Segue pra parte 2' }, dur: 2.4 },
];

const L = 1080;
const A = 1920;

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
}

function pagina(cenario: string, layoutJson: string, janela: { x: number; y: number; w: number; h: number; raio: number } | null): string {
  const fundoVideo =
    cenario === 'terco'
      ? `<img src="quadro.png" style="position:absolute;left:0;top:0;width:${L}px;height:${A}px;object-fit:cover">`
      : cenario === 'metade'
        ? `<div style="position:absolute;inset:0;background:var(--cor-fundo,#0A0A0F)"></div><div style="position:absolute;left:0;top:960px;width:${L}px;height:960px;overflow:hidden"><img src="quadro.png" style="position:absolute;left:0;top:-420px;width:${L}px;height:${A}px"></div>`
        : `<div style="position:absolute;inset:0;background:var(--cor-fundo,#0A0A0F)"></div><div style="position:absolute;left:${janela!.x}px;top:${janela!.y}px;width:${janela!.w}px;height:${janela!.h}px;overflow:hidden;border-radius:${janela!.raio}px;box-shadow:var(--sombra-card,none)"><img src="quadro.png" style="position:absolute;left:${-(L - janela!.w) / 2}px;top:-300px;width:${L}px;height:${A}px"></div>`;
  return `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
${layoutJson ? `<script type="application/json" id="seueditor-layout">${layoutJson}</script>` : ''}
<style>html,body{margin:0;background:#000}#main{position:relative;width:${L}px;height:${A}px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main">${fundoVideo}<div id="host" style="position:absolute;inset:0;z-index:30"></div></div>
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
</script></body></html>`;
}

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v08', 'folhas') },
      marcas: { type: 'string', default: 'creator,editorial,tech-mono,pop-cor' },
      casos: { type: 'string', default: '' },
      // V16: qualquer bloco do catálogo, com os parâmetros de exemplo (`id` ou `id:duração`).
      blocos: { type: 'string', default: '' },
      cenarios: { type: 'string', default: 'terco,metade,janela' },
    },
  });
  const saida = values.saida!;
  mkdirSync(saida, { recursive: true });
  // Pasta temporária por processo: duas execuções na mesma saída não se atropelam (V16).
  const temp = join(saida, `.temp-${process.pid}`);
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const quadro = join(temp, 'quadro.png');
  await ffmpeg(['-ss', '9', '-i', VIDEO, '-frames:v', '1', quadro]);
  const cat = lerCatalogoMotion();
  const casos: typeof CASOS = values.blocos
    ? values.blocos.split(',').map((item) => {
        const [id, d] = item.split(':');
        const b = cat.blocos.find((x) => x.id === id);
        if (!b) throw new Error(`bloco ${id} não está no catálogo`);
        const [min, max] = b.duracao_recomendada_s;
        return { id: id!, bloco: id!, dur: d ? Number(d) : Math.min(max, Math.max(min, 2.4)) };
      })
    : values.casos
      ? CASOS.filter((c) => values.casos!.split(',').includes(c.id))
      : CASOS;
  const marcas = MARCAS.filter((m) => values.marcas!.split(',').includes(m.id));
  const cenarios = values.cenarios!.split(',');
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  const medidas: Record<string, unknown> = {};
  const linhas: Record<string, string[]> = {};
  try {
    const p = await nav.newPage();
    await (p as unknown as { setViewport(v: object): Promise<void> }).setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const marca of marcas) {
      const pasta = join(temp, marca.id);
      mkdirSync(pasta, { recursive: true });
      gravarAssets(marca, join(pasta, 'assets'));
      writeFileSync(join(pasta, 'quadro.png'), readFileSync(quadro));
      const tk = new Map(variaveisCss(estiloDaMarca(marca).estilo).map((x) => [x.nome, x.valor]));
      for (const cenario of cenarios) {
        let layoutJson = '';
        let janela = null;
        if (cenario !== 'terco') {
          const nome = cenario === 'metade' ? 'metade-inferior' : 'janela';
          const est = estadoDoLayout({ inicio: 0, fim: 10, layout: nome } as never, tk as never, null);
          layoutJson = JSON.stringify({ segmentos: [{ q0: 0, q1: 100000, estado: est }] });
          const c = est.copias[0]!;
          janela = { ...c.tela, raio: c.raio };
        }
        writeFileSync(join(pasta, `pagina-${cenario}.html`), pagina(cenario, layoutJson, janela));
        await p.goto(pathToFileURL(join(pasta, `pagina-${cenario}.html`)).href, { waitUntil: "load" });
        for (const caso of casos) {
          const bloco = cat.blocos.find((b) => b.id === caso.bloco)!;
          const html = readFileSync(join(PASTA_MOTION, bloco.caminho, 'bloco.html'), 'utf8');
          const zona = cenario === 'terco' ? bloco.zona_padrao : 'area-livre';
          const v = valoresExemplo(bloco, { duracao_s: caso.dur, inicio_s: 0, zona, ...caso.extra });
          const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`);
          if (!ok) throw new Error(`${caso.id}: sem timeline`);
          await p.evaluate('document.fonts.ready.then(() => true)');
          const instantes = [0.1, 0.5, 0.8, 1.25, 1.6, 2.1, caso.dur - 0.45, caso.dur - 0.12].filter((t, i, a) => t < caso.dur && a.indexOf(t) === i).sort((a, b) => a - b);
          const fotos: string[] = [];
          for (const [k, t] of instantes.entries()) {
            await p.evaluate(`window.__timelines.inst.seek(${t + 0.0005}, false); 0`);
            const arq = join(temp, `${caso.id}-${marca.id}-${cenario}-${k}.png`);
            const bruto = join(temp, 'bruto.png');
            await (p as unknown as { screenshot(o: object): Promise<void> }).screenshot({ path: bruto, clip: { x: 0, y: 0, width: L, height: A } });
            await ffmpeg(['-i', bruto, '-vf', 'scale=270:480', arq]);
            fotos.push(arq);
          }
          const meio = instantes[Math.floor(instantes.length / 2)]!;
          await p.evaluate(`window.__timelines.inst.seek(${meio + 0.0005}, false); 0`);
          medidas[`${caso.id}/${marca.id}/${cenario}`] = await p.evaluate(`({ escala: (document.querySelector('[data-escala]') || {}).getAttribute ? document.querySelector('[data-escala]').getAttribute('data-escala') : null, zona: SeuEditor.zona(${JSON.stringify(zona)}, 0), caixas: SeuEditor.qa.caixas(${meio}).map(function (c) { return [c.papel, Math.round(c.x), Math.round(c.y), Math.round(c.w), Math.round(c.h)]; }) })`);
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

await principal();
