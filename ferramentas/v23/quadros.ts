// Folhas de quadros do V23 (Prontuário), sem render: os blocos exclusivos e as ilustrações
// (as 3 novas e as de saúde do V18 no traço clínico) montados no Chrome do motor sobre um quadro
// do corpus, em alguns instantes, para a autocrítica visual.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v23/quadros.ts \
//     [--saida testes/saidas/v23/folhas] [--estilos prontuario,creator] [--casos a,b] [--grande 1.5]
// Saída: <saida>/<caso>.png (linhas: estilo; colunas: instantes) e <saida>/grande/<caso>-<estilo>.png.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { lerCatalogoMotion, PASTA_MOTION } from '../../pacote/scripts/catalogo.ts';
import { PASTA_PADROES_CENA } from '../../pacote/scripts/cenas.ts';
import { htmlComIlustracao } from '../../pacote/scripts/ilustracoes.ts';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { paginaMontagem } from '../v18/quadros.ts';
import { gravarAssets, MARCAS, RAIZ, valoresExemplo, type Marca } from '../vitrine/montagem.ts';

const PROJETO = join(RAIZ, 'testes', 'saidas', 'v18', 'se', 'projetos', '2026-12-07-img-8415');
const VIDEO = join(PROJETO, 'normalizados', 'clipe-01.mp4');
const ROSTO = join(PROJETO, 'rastreamento', 'clipe-01.rosto.json');

export type Caso = { id: string; dur: number; t0: number; instantes: number[]; bloco?: string; padrao?: string; ilustracao?: string; valores: Record<string, unknown> };

export const CASOS: Caso[] = [
  { id: 'coracao', padrao: 'ilustracao-rotulada', ilustracao: 'coracao', dur: 4, t0: 9, instantes: [0.3, 0.8, 1.6, 2.6, 3.8], valores: { partes: 'camara[ventriculo-esquerdo]\nvaso[aorta]', rotulos: 'Ventrículo esquerdo\nAorta', marcas: '0.7\n1.9' } },
  { id: 'dente', padrao: 'ilustracao-rotulada', ilustracao: 'dente', dur: 4, t0: 9, instantes: [0.3, 0.8, 1.6, 2.6, 3.8], valores: { partes: 'esmalte\ndentina\npolpa', rotulos: 'Esmalte\nDentina\nPolpa', marcas: '0.7\n1.5\n2.3' } },
  { id: 'coluna', padrao: 'ilustracao-rotulada', ilustracao: 'coluna', dur: 4, t0: 9, instantes: [0.3, 0.8, 1.6, 2.6, 3.8], valores: { partes: 'regiao[lombar]\ndisco[l4-l5]', rotulos: 'Lombar\nDisco L4-L5', marcas: '0.8\n2.0' } },
  { id: 'corpo', padrao: 'ilustracao-rotulada', ilustracao: 'corpo', dur: 3.6, t0: 9, instantes: [0.3, 1, 2, 3.4], valores: { partes: 'regiao[joelho]\nregiao[lombar]', rotulos: 'Joelho\nLombar', marcas: '0.4\n1.6' } },
  { id: 'rosto', padrao: 'ilustracao-rotulada', ilustracao: 'rosto-anatomia', dur: 4, t0: 9, instantes: [0.3, 1, 2, 3.8], valores: { partes: 'musculo[frontal]\nmusculo[corrugador]', rotulos: 'Frontal\nCorrugador', marcas: '0.8\n2.0' } },
  { id: 'produto', padrao: 'ilustracao-rotulada', ilustracao: 'produto', dur: 3.6, t0: 9, instantes: [0.3, 1, 2, 3.4], valores: { partes: 'conteudo\ntampa', rotulos: 'Vitamina C\nConta-gotas', marcas: '0.4\n1.6' } },
  { id: 'coracao-terco', padrao: 'ilustracao-rotulada', ilustracao: 'coracao', dur: 4, t0: 9, instantes: [0.5, 2.4, 3.6], valores: { zona: 'terco-superior', partes: 'camara[ventriculo-esquerdo]\nvaso[aorta]', rotulos: 'Ventrículo esquerdo\nAorta', marcas: '0.7\n1.9' } },
  { id: 'linha-ecg', bloco: 'linha-ecg', dur: 1, t0: 20, instantes: [0.03, 0.17, 0.3, 0.4, 0.5, 0.7, 0.9], valores: {} },
  { id: 'linha-ecg-sublinhado', bloco: 'linha-ecg', dur: 2.4, t0: 20, instantes: [0.1, 0.3, 0.4, 0.6, 1.2, 2.2], valores: { modo: 'sublinhado', texto: '72 bpm', posicao: 'terco-superior' } },
  { id: 'linha-ecg-plana', bloco: 'linha-ecg', dur: 2, t0: 20, instantes: [0.1, 0.4, 0.8, 1.4, 1.9], valores: { modo: 'plana' } },
  { id: 'laudo', bloco: 'laudo', dur: 4, t0: 12, instantes: [0.2, 0.5, 1.3, 2.1, 3.0, 3.9], valores: {} },
  { id: 'faixa-referencia', bloco: 'faixa-referencia', dur: 3.2, t0: 14, instantes: [0.2, 0.5, 0.9, 1.4, 2.4, 3.1], valores: {} },
  { id: 'faixa-referencia-duas', bloco: 'faixa-referencia', dur: 3.2, t0: 14, instantes: [0.5, 1.4, 2.4], valores: { faixas: 'duas', valor: 22, rotulo: 'Vitamina D', unidade: 'ng/mL', ref_min: 20, ref_max: 30, escala_max: 60, rotulo_baixo: 'Insuficiente', rotulo_alto: 'Suficiente' } },
  { id: 'mito-fato', bloco: 'mito-fato', dur: 4, t0: 16, instantes: [0.2, 0.7, 1.0, 1.5, 2.5, 3.9], valores: {} },
  { id: 'carimbo-pequeno', bloco: 'carimbo-medico', dur: 3, t0: 2, instantes: [0, 0.03, 0.1, 0.5, 2.9], valores: {} },
  { id: 'carimbo-grande', bloco: 'carimbo-medico', dur: 3, t0: 50, instantes: [0, 0.1, 0.5, 2.9], valores: { tamanho: 'grande', zona: 'terco-superior' } },
  { id: 'regua-medida', bloco: 'regua-medida', dur: 3, t0: 30, instantes: [0.2, 0.5, 0.8, 1.2, 2.9], valores: {} },
];

const L = 1080;
const A = 1920;

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args]);
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
}

export const MARCA_PRONTUARIO: Marca = { id: 'prontuario', nome: 'Prontuário', perfil: null, estilo: 'prontuario' };

async function principal(): Promise<void> {
  const { values } = parseArgs({
    options: {
      saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v23', 'folhas') },
      estilos: { type: 'string', default: 'prontuario,creator' },
      casos: { type: 'string', default: '' },
      grande: { type: 'string', default: '' },
    },
  });
  const saida = values.saida!;
  mkdirSync(join(saida, 'grande'), { recursive: true });
  const temp = join(saida, '.temp');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const rosto = existsSync(ROSTO) ? readFileSync(ROSTO, 'utf8').replace(/</g, '\\u003c') : 'null';
  const casos = values.casos ? CASOS.filter((c) => values.casos!.split(',').includes(c.id)) : CASOS;
  const todas = [MARCA_PRONTUARIO, ...MARCAS];
  const marcas = values.estilos!.split(',').map((id) => todas.find((m) => m.id === id) ?? { id, nome: id, perfil: null, estilo: id });
  const cat = lerCatalogoMotion();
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
      writeFileSync(join(pasta, 'pagina.html'), paginaMontagem(rosto));
      await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
      for (const caso of casos) {
        let html: string;
        let v: Record<string, unknown>;
        if (caso.bloco) {
          const b = cat.blocos.find((x) => x.id === caso.bloco);
          if (!b) throw new Error(`bloco ${caso.bloco} fora do catálogo`);
          html = readFileSync(join(PASTA_MOTION, b.caminho, 'bloco.html'), 'utf8');
          v = { duracao_s: caso.dur, inicio_s: caso.t0, zona: b.zona_padrao, ...valoresExemplo(b), ...caso.valores };
        } else {
          html = htmlComIlustracao(readFileSync(join(PASTA_PADROES_CENA, `${caso.padrao}.html`), 'utf8'), caso.ilustracao!);
          v = { duracao_s: caso.dur, inicio_s: caso.t0, zona: 'tela-cheia', ilustracao: caso.ilustracao, ...caso.valores };
        }
        const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`);
        if (!ok) throw new Error(`${caso.id}: sem timeline (${await p.evaluate('JSON.stringify(window.__erros)')})`);
        await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 250)))');
        const fotos: string[] = [];
        for (const [k, t] of caso.instantes.entries()) {
          const q = join(pasta, `q-${caso.id}-${k}.png`);
          if (!existsSync(q) && existsSync(VIDEO)) await ffmpeg(['-ss', (caso.t0 + t).toFixed(3), '-i', VIDEO, '-frames:v', '1', q]);
          if (existsSync(q)) await p.evaluate(`window.fundo(${JSON.stringify(pathToFileURL(q).href)})`);
          await p.evaluate(`window.__timelines.inst.seek(${t + 0.0005}, false); 0`);
          const arq = join(temp, `${caso.id}-${marca.id}-${k}.png`);
          const bruto = join(temp, 'bruto.png');
          await p.screenshot({ path: bruto, clip: { x: 0, y: 0, width: L, height: A } });
          await ffmpeg(['-i', bruto, '-vf', 'scale=360:640', arq]);
          fotos.push(arq);
        }
        if (values.grande) {
          await p.evaluate(`window.__timelines.inst.seek(${Math.min(caso.dur - 0.05, Number(values.grande))}, false); 0`);
          await p.screenshot({ path: join(saida, 'grande', `${caso.id}-${marca.id}.png`), clip: { x: 0, y: 0, width: L, height: A } });
        }
        medidas[`${caso.id}/${marca.id}`] = await p.evaluate(`({ erros: window.__erros.slice(), avisos: SeuEditor.qa.avisos() })`);
        const linha = join(temp, `${caso.id}-${marca.id}.png`);
        await ffmpeg([...fotos.flatMap((f) => ['-i', f]), '-filter_complex', `${fotos.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${fotos.length},pad=iw+8:ih+8:4:4:color=0x202020`, linha]);
        (linhas[caso.id] ??= []).push(linha);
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
