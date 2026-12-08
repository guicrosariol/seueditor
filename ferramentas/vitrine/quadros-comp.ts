// Quadros de uma composição pronta (index.html da vitrine ou do compor), sem render (correção
// visual 2): monta a página de QA da composição no Chrome do motor, posiciona nos instantes pedidos e
// fotografa por cima do quadro do vídeo base daquele instante (o vídeo sai com o ffmpeg; a câmera
// não entra). Serve para conferir um bloco no quadro inteiro, ou recortado, enquanto se corrige.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/vitrine/quadros-comp.ts \
//     --comp <pasta comp-<estilo>> --tempos 7,7.2 [--recorte x,y,w,h] [--escala 0.5] --saida <png>
// Saída: <saida> (os quadros lado a lado).

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { FPS_QA, montarPaginaQa } from '../../pacote/scripts/qa-medicao.ts';
import { RAIZ } from './montagem.ts';

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  if (r.codigo !== 0) throw new Error(r.stderr);
}

/** Clipes do vídeo base (data-start, data-duration, data-media-start). */
function clipesBase(index: string): { ini: number; fim: number; midia: number }[] {
  return [...index.matchAll(/<video[^>]*class="clip base"[^>]*>/g)]
    .map((m) => m[0])
    .filter((v) => /src="assets\/base\.mp4"/.test(v))
    .map((v) => {
      const at = (n: string) => Number(new RegExp(`${n}="([^"]+)"`).exec(v)?.[1] ?? 'NaN');
      const ini = at('data-start');
      return { ini, fim: ini + at('data-duration'), midia: at('data-media-start') };
    })
    .filter((c) => c.fim > c.ini);
}

const { values } = parseArgs({
  options: {
    comp: { type: 'string' },
    tempos: { type: 'string' },
    recorte: { type: 'string', default: '' },
    escala: { type: 'string', default: '1' },
    saida: { type: 'string' },
  },
});
if (!values.comp || !values.tempos || !values.saida) throw new Error('Use --comp, --tempos e --saida.');
const comp = resolve(RAIZ, values.comp);
const tempos = values.tempos.split(',').map(Number);
const index = readFileSync(join(comp, 'index.html'), 'utf8');
const clipes = clipesBase(index);
const base = join(comp, 'assets', 'base.mp4');
const temp = mkdtempSync(join(tmpdir(), 'quadros-comp-'));
try {
  const pagina = montarPaginaQa(comp, join(temp, 'qa'));
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  const fotos: string[] = [];
  try {
    const p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
    await p.goto(pathToFileURL(pagina).href, { waitUntil: 'load', timeout: 60_000 });
    await p.evaluate('window.__qaMontar()');
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 400)))');
    await p.evaluate("(function(){var s=document.createElement('style');s.textContent='video{opacity:0!important}#main{background:#777 center/cover no-repeat}';document.head.appendChild(s);})(); 0");
    const [rx, ry, rw, rh] = values.recorte ? values.recorte.split(',').map(Number) : [0, 0, 1080, 1920];
    const esc = Number(values.escala);
    for (const [i, t] of tempos.entries()) {
      const c = [...clipes].reverse().find((x) => t >= x.ini - 1e-6 && t < x.fim - 1e-6);
      const fundo = join(temp, `v${i}.png`);
      if (c && existsSync(base)) {
        await ffmpeg(['-ss', String(c.midia + (t - c.ini)), '-i', base, '-frames:v', '1', '-vf', 'scale=1080:1920', fundo]);
        await p.evaluate(`document.getElementById('main').style.backgroundImage = 'url(${pathToFileURL(fundo).href})'; 0`);
      } else await p.evaluate(`document.getElementById('main').style.backgroundImage = 'none'; 0`);
      const q = Math.round(t * FPS_QA);
      await p.evaluate(`window.__qaMedir(${q}, ${q + 1}, ${FPS_QA})`);
      await new Promise((r) => setTimeout(r, 80));
      const bruto = join(temp, `b${i}.png`);
      await p.screenshot({ path: bruto, clip: { x: rx!, y: ry!, width: rw!, height: rh! } });
      const f = join(temp, `f${i}.png`);
      await ffmpeg(['-i', bruto, '-vf', `scale=iw*${esc}:ih*${esc},drawtext=text='${t.toFixed(2)}s':x=8:y=8:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6`, f]);
      fotos.push(f);
    }
  } finally {
    await nav.close();
  }
  if (fotos.length === 1) await ffmpeg(['-i', fotos[0]!, values.saida]);
  else await ffmpeg([...fotos.flatMap((f) => ['-i', f]), '-filter_complex', `${fotos.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${fotos.length}`, values.saida]);
  console.log(values.saida);
} finally {
  rmSync(temp, { recursive: true, force: true });
}
