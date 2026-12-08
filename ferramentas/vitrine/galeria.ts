// Galeria rápida (jeito novo de conferir, 2026-12): uma foto de cada bloco de cada composição, no
// instante em que ele já assentou, sem renderizar vídeo. Abre a página de QA da composição no Chrome
// do motor (como `quadros-comp.ts`), põe o quadro do vídeo base por baixo e fotografa. Sai uma folha
// por composição (estilo) e uma página `index.html` com todas, para olhar em tamanho real.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/vitrine/galeria.ts \
//     --comps 'testes/saidas/integracao/vitrine-v2' [--momentos 0.35,0.75] [--escala 0.4] \
//     [--filtro prancheta] --saida testes/saidas/galeria
// `--comps` é uma pasta: todas as subpastas `comp-<estilo>` dentro dela (em qualquer nível) entram.
//
// Ciclo de ajuste (segundos, sem vídeo): mudou o código → remonte só as composições, em ~2 s
//   node ferramentas/vitrine/vitrine.ts --estilos lousa --roteiro v29 --legenda --sem-provas --sem-render --saida <pasta>
// → fotografe: node ferramentas/vitrine/galeria.ts --comps <pasta> [--filtro <bloco>] --saida <galeria>
// (24 composições, 248 blocos: ~3 min; um estilo: ~10 s.) MP4 só no fim.

import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { FPS_QA, montarPaginaQa } from '../../pacote/scripts/qa-medicao.ts';
import { RAIZ } from './montagem.ts';

type Bloco = { id: string; nome: string; ini: number; dur: number };
type Clipe = { ini: number; fim: number; midia: number };

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-y', '-loglevel', 'error', ...args]);
  if (r.codigo !== 0) throw new Error(r.stderr);
}

const atributo = (tag: string, nome: string) => new RegExp(`${nome}="([^"]+)"`).exec(tag)?.[1];

/** Blocos da composição: `<div ... data-composition-src="blocos/bNN-nome/bloco.html" data-start data-duration>`. */
export function blocosDaComp(index: string): Bloco[] {
  return [...index.matchAll(/<div [^>]*data-composition-src="blocos\/([^/"]+)\/bloco\.html"[^>]*>/g)]
    .map((m) => {
      const id = m[1]!;
      return { id, nome: id.replace(/^b\d+-/, ''), ini: Number(atributo(m[0], 'data-start')), dur: Number(atributo(m[0], 'data-duration')) };
    })
    .filter((b) => Number.isFinite(b.ini) && Number.isFinite(b.dur) && b.dur > 0);
}

function clipesBase(index: string): Clipe[] {
  return [...index.matchAll(/<video[^>]*class="clip base"[^>]*>/g)]
    .map((m) => m[0])
    .filter((v) => /src="assets\/base\.mp4"/.test(v))
    .map((v) => {
      const ini = Number(atributo(v, 'data-start'));
      return { ini, fim: ini + Number(atributo(v, 'data-duration')), midia: Number(atributo(v, 'data-media-start')) };
    })
    .filter((c) => c.fim > c.ini);
}

function acharComps(pasta: string): string[] {
  const achadas: string[] = [];
  const andar = (p: string) => {
    for (const n of readdirSync(p)) {
      const f = join(p, n);
      if (!statSync(f).isDirectory()) continue;
      if (n.startsWith('comp-') && existsSync(join(f, 'index.html'))) achadas.push(f);
      else if (n !== 'blocos' && n !== 'assets' && n !== 'node_modules') andar(f);
    }
  };
  andar(pasta);
  return achadas.sort();
}

const { values } = parseArgs({
  options: {
    comps: { type: 'string' },
    momentos: { type: 'string', default: '0.75' },
    escala: { type: 'string', default: '0.4' },
    filtro: { type: 'string', default: '' },
    saida: { type: 'string' },
  },
});

if (import.meta.main) {
  if (!values.comps || !values.saida) throw new Error('Use --comps e --saida.');
  const saida = resolve(RAIZ, values.saida);
  mkdirSync(saida, { recursive: true });
  const momentos = values.momentos.split(',').map(Number);
  const esc = Number(values.escala);
  const comps = acharComps(resolve(RAIZ, values.comps));
  if (comps.length === 0) throw new Error(`Nenhuma pasta comp-* em ${values.comps}.`);
  const nav = await abrirChrome({ args: ['--allow-file-access-from-files', '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1'] });
  const folhas: { titulo: string; arquivo: string; blocos: number }[] = [];
  const inicio = Date.now();
  try {
    for (const comp of comps) {
      const index = readFileSync(join(comp, 'index.html'), 'utf8');
      const blocos = blocosDaComp(index).filter((b) => !values.filtro || b.nome.includes(values.filtro));
      if (blocos.length === 0) continue;
      const titulo = `${basename(comp).replace(/^comp-/, '')} · ${relative(resolve(RAIZ, values.comps), comp).split('/')[0]}`;
      const clipes = clipesBase(index);
      const base = join(comp, 'assets', 'base.mp4');
      const sonda = existsSync(base) ? await executarBinario('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', base]) : null;
      const duracaoBase = Math.max(0, Number(sonda?.stdout.trim() ?? 0) - 0.1);
      const temp = mkdtempSync(join(tmpdir(), 'galeria-'));
      try {
        const p = await nav.newPage();
        await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
        await p.goto(pathToFileURL(montarPaginaQa(comp, join(temp, 'qa'))).href, { waitUntil: 'load', timeout: 60_000 });
        await p.evaluate('window.__qaMontar()');
        await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 300)))');
        await p.evaluate("(function(){var s=document.createElement('style');s.textContent='video{opacity:0!important}#main{background:#777 center/cover no-repeat}';document.head.appendChild(s);})(); 0");
        const fotos: string[] = [];
        let n = 0;
        for (const b of blocos) {
          for (const m of momentos) {
            const t = b.ini + b.dur * m;
            // Fora dos clipes do vídeo base (a vitrine às vezes passa do fim dele), reaproveita o
            // primeiro clipe em laço: o bloco aparece sobre a pessoa, como no vídeo de verdade.
            const dentro = [...clipes].reverse().find((x) => t >= x.ini - 1e-6 && t < x.fim - 1e-6);
            const c = dentro ?? clipes[0];
            const midia = c ? (dentro ? c.midia + (t - c.ini) : c.midia + ((t - c.ini) % (c.fim - c.ini) + (c.fim - c.ini)) % (c.fim - c.ini)) : 0;
            const fundo = join(temp, `v${n}.png`);
            if (c && existsSync(base)) {
              // A vitrine pode passar do fim do vídeo base: o vídeo de verdade segura o último quadro,
              // então a galeria também (senão o fundo fica cinza, e o rosto não bate com o layout).
              const t0 = duracaoBase > 0 ? Math.min(midia, duracaoBase) : midia;
              await ffmpeg(['-ss', String(t0), '-i', base, '-frames:v', '1', '-vf', 'scale=1080:1920', fundo]);
              await p.evaluate(`document.getElementById('main').style.backgroundImage = 'url(${pathToFileURL(fundo).href})'; 0`);
            } else await p.evaluate(`document.getElementById('main').style.backgroundImage = 'none'; 0`);
            const q = Math.round(t * FPS_QA);
            await p.evaluate(`window.__qaMedir(${q}, ${q + 1}, ${FPS_QA})`);
            await new Promise((r) => setTimeout(r, 60));
            const bruto = join(temp, `b${n}.png`);
            await p.screenshot({ path: bruto });
            const rotulo = `${b.nome} ${t.toFixed(1)}s`.replace(/[':]/g, ' ');
            const f = join(temp, `f${n}.png`);
            await ffmpeg(['-i', bruto, '-vf', `scale=iw*${esc}:ih*${esc},drawtext=text='${rotulo}':x=6:y=6:fontsize=${Math.round(60 * esc)}:fontcolor=white:box=1:boxcolor=black@0.7`, f]);
            fotos.push(f);
            n++;
          }
        }
        await p.close();
        // Folha: 6 por linha (preenche a última com preto).
        const porLinha = Math.min(6, fotos.length);
        const linhas = Math.ceil(fotos.length / porLinha);
        const arquivo = join(saida, `${basename(comp).replace(/^comp-/, '')}--${relative(resolve(RAIZ, values.comps), comp).split('/')[0]}.png`);
        // As fotos já se chamam f0.png, f1.png... em ordem: o filtro tile monta a grade.
        await ffmpeg(['-framerate', '1', '-i', join(temp, 'f%d.png'), '-vf', `tile=${porLinha}x${linhas}:padding=6:color=black`, '-frames:v', '1', arquivo]);
        folhas.push({ titulo, arquivo, blocos: blocos.length });
        console.log(`${titulo}: ${blocos.length} blocos`);
      } finally {
        rmSync(temp, { recursive: true, force: true });
      }
    }
  } finally {
    await nav.close();
  }
  const html = `<!doctype html><meta charset="utf-8"><title>Galeria</title><style>body{background:#111;color:#eee;font:14px system-ui;margin:16px}h2{margin:28px 0 8px}img{max-width:100%;display:block}</style>
<h1>Galeria — ${folhas.length} composições, ${folhas.reduce((s, f) => s + f.blocos, 0)} blocos</h1>
${folhas.map((f) => `<h2>${f.titulo} (${f.blocos})</h2><a href="${basename(f.arquivo)}"><img src="${basename(f.arquivo)}"></a>`).join('\n')}`;
  writeFileSync(join(saida, 'index.html'), html);
  console.log(`${join(saida, 'index.html')} em ${((Date.now() - inicio) / 1000).toFixed(0)} s`);
}
