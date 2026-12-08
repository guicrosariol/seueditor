// Sincronia das ilustrações no MP4 (V18, medida como no T13): para cada cena com ilustração do
// projeto e cada marca da fala, o quadro esperado (início da cena + marca, a 30 fps) contra o
// primeiro quadro do render em que a parte aparece: o rótulo na cor de acento (rotulada, ainda
// desfocado na entrada) ou o número aceso (contador). A caixa e a cor vêm da própria cena montada no Chrome; a detecção é
// por pixel no MP4. Erro aceito: até 1 quadro.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v18/sincronia.ts \
//     --projeto <pasta do projeto> --video <mp4> [--estilo editorial] [--saida <json>]

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { gravarAssets, MARCAS } from '../vitrine/montagem.ts';
import { paginaMontagem } from './quadros.ts';

const FPS = 30;
type Evento = { id: string; inicio: number; fim: number; padrao?: string; camada?: string; zona?: string | null; cena?: string; parametros: Record<string, unknown> };
type Alvo = { evento: string; parte: string; marca: number; esperado: number; caixa: { x: number; y: number; w: number; h: number }; cor: [number, number, number] };

function rgb(css: string): [number, number, number] {
  const m = css.match(/rgba?\(([\d.]+),\s*([\d.]+),\s*([\d.]+)/);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : [0, 0, 0];
}

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { projeto: { type: 'string' }, video: { type: 'string' }, estilo: { type: 'string', default: 'editorial' }, saida: { type: 'string' } } });
  const pasta = values.projeto!;
  const dec = JSON.parse(readFileSync(join(pasta, 'decupagem.json'), 'utf8')) as { eventos: Evento[] };
  const cenas = dec.eventos.filter((e) => e.padrao === 'ilustracao-rotulada' || e.padrao === 'ilustracao-contador');
  const temp = join(pasta, 'trabalho', 'sincronia-v18');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const marca = MARCAS.find((m) => m.id === values.estilo) ?? MARCAS[0]!;
  gravarAssets(marca, join(temp, 'assets'));
  writeFileSync(join(temp, 'pagina.html'), paginaMontagem('null'));

  // 1) Caixa e cor de cada parte, da cena montada.
  const alvos: Alvo[] = [];
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    await p.goto(pathToFileURL(join(temp, 'pagina.html')).href, { waitUntil: 'load' });
    for (const e of cenas) {
      const html = readFileSync(join(pasta, e.cena!), 'utf8');
      const v: Record<string, unknown> = { duracao_s: e.fim - e.inicio, inicio_s: e.inicio, zona: e.camada === 'tela_cheia' ? 'tela-cheia' : (e.zona ?? 'terco-superior') };
      for (const [k, x] of Object.entries(e.parametros)) if (k !== 'ancoras') v[k] = Array.isArray(x) ? x.join('\n') : x;
      if (!(await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`))) throw new Error(`${e.id}: sem timeline`);
      await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
      const marcas = (e.parametros.marcas as number[]) ?? [];
      const partes = e.padrao === 'ilustracao-contador' ? ['número'] : ((e.parametros.partes as string[]) ?? []);
      for (let k = 0; k < partes.length; k++) {
        const sel = e.padrao === 'ilustracao-contador' ? "document.getElementById('inst-num')" : `document.getElementById('inst-rotulo${k}')`;
        if (!(await p.evaluate<boolean>(`!!${sel}`))) continue; // rótulo "-": sem texto
        await p.evaluate(`window.__timelines.inst.seek(${marcas[k]! + 0.6}, false); 0`);
        const r = await p.evaluate<{ x: number; y: number; w: number; h: number; cor: string }>(`(function (e) {
          var r = e.getBoundingClientRect(); var cs = getComputedStyle(e);
          var cor = cs.backgroundColor && !/rgba\\(0, 0, 0, 0\\)|transparent/.test(cs.backgroundColor) ? cs.backgroundColor : cs.color;
          return { x: r.left, y: r.top, w: r.width, h: r.height, cor: cor };
        })(${sel})`);
        const q0 = Math.round(e.inicio * FPS);
        alvos.push({ evento: e.id, parte: partes[k]!, marca: marcas[k]!, esperado: q0 + Math.round(marcas[k]! * FPS), caixa: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.w), h: Math.round(r.h) }, cor: rgb(r.cor) });
      }
    }
  } finally {
    await nav.close();
  }

  // 2) No MP4: fração de pixels na cor da parte, de 6 quadros antes a 6 depois.
  const resultado = [];
  for (const a of alvos) {
    const de = Math.max(0, a.esperado - 6);
    const n = 13;
    const { x, y, w, h } = a.caixa;
    const cx = Math.max(0, x) & ~1, cy = Math.max(0, y) & ~1, cw = Math.max(2, w) & ~1, ch = Math.max(2, h) & ~1;
    const bruto = join(temp, `${a.evento}-${a.esperado}.rgb`);
    const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', values.video!, '-vf', `select='between(n\\,${de}\\,${de + n - 1})',crop=${cw}:${ch}:${cx}:${cy}`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'rgb24', bruto]);
    if (r.codigo !== 0) throw new Error(r.stderr);
    const buf = readFileSync(bruto);
    const tam = cw * ch * 3;
    // Pixel "aceso": tem a cor da parte (a mesma direção de cor que o acento, fora do cinza; pega o
    // rótulo ainda desfocado sobre o fundo e o número que acende, e não o texto branco que entra) e
    // não tinha essa cor 2 quadros antes da marca (a base; mais cedo, a cena ainda pode estar entrando
    // por cima do vídeo, e a pele tem o tom do acento).
    const ga = (a.cor[0] + a.cor[1] + a.cor[2]) / 3;
    const va = [a.cor[0] - ga, a.cor[1] - ga, a.cor[2] - ga];
    const na = Math.hypot(va[0]!, va[1]!, va[2]!) || 1;
    const aceso = (i: number) => {
      const g = (buf[i]! + buf[i + 1]! + buf[i + 2]!) / 3;
      const v0 = buf[i]! - g, v1 = buf[i + 1]! - g, v2 = buf[i + 2]! - g;
      const n = Math.hypot(v0, v1, v2);
      return n > 15 && (v0 * va[0]! + v1 * va[1]! + v2 * va[2]!) / (n * na) > 0.8;
    };
    const nBase = Math.max(1, Math.min(5, a.esperado - 1 - de));
    const fBase = nBase - 1;
    const jaAceso = new Uint8Array(tam / 3);
    for (let i = 0; i < tam; i += 3) if (aceso(fBase * tam + i)) jaAceso[i / 3] = 1;
    const fracoes: number[] = [];
    for (let f = 0; f * tam < buf.length; f++) {
      let acesos = 0;
      for (let i = 0; i < tam; i += 3) if (!jaAceso[i / 3] && aceso(f * tam + i)) acesos++;
      fracoes.push(acesos / (cw * ch));
    }
    const idx = fracoes.findIndex((f, k) => k >= nBase && f > 0.003); // letra fina e desfocada: poucos pixels
    const detectado = idx >= 0 ? de + idx : null;
    resultado.push({ ...a, detectado, erroQuadros: detectado === null ? null : detectado - a.esperado, fracoes: fracoes.map((f) => Number(f.toFixed(3))) });
  }
  const ok = resultado.every((x) => x.erroQuadros !== null && Math.abs(x.erroQuadros) <= 1);
  const saida = { video: values.video, fps: FPS, criterio: 'erro de até 1 quadro', ok, medidas: resultado };
  if (values.saida) writeFileSync(values.saida, JSON.stringify(saida, null, 1) + '\n');
  for (const x of resultado) console.log(`${x.evento} ${x.parte.padEnd(22)} esperado ${x.esperado} detectado ${x.detectado} erro ${x.erroQuadros}`);
  console.log(ok ? 'OK: todas as partes no quadro da fala (±1).' : 'FALHA: parte fora do quadro da fala.');
  rmSync(temp, { recursive: true, force: true });
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await principal();
