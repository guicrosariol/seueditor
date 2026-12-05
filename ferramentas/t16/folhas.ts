// Folhas de quadros do T16: para cada instância da composição do IMG_8415
// (blocos, cena, extras), 5 quadros do MP4 final (início, 25%, 50%, 75% e
// último quadro), mais uma folha geral (um quadro a cada 2 s) do final e do
// rascunho, e a prova de que o áudio do B-roll não entrou. Índice em t16.html.
//
// Uso (na raiz, depois de compor, `previa --rascunho` e `renderizar`):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor SEUEDITOR_PASTA=$PWD/testes/saidas/trabalho \
//     node ferramentas/t16/folhas.ts [--versao v1]

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { comporProjeto } from '../../pacote/scripts/composicao.ts';
import { executarBinario } from '../../pacote/scripts/motor.ts';
import { pastaProjetos, pastaProntos } from '../../pacote/scripts/pastas.ts';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const PROJETO = '2026-12-05-img-8415';
const FPS = 30;
const { values } = parseArgs({ options: { versao: { type: 'string', default: 'v1' }, saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 't16') } } });
const saida = values.saida!;
const pasta = join(pastaProjetos(), PROJETO);
const final = join(pastaProntos(), `${PROJETO}-${values.versao}.mp4`);
const rascunho = join(pasta, 'previa', 'rascunho.mp4');
mkdirSync(join(saida, 'folhas'), { recursive: true });

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { timeoutMs: 300_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou (${args.join(' ')}):\n${r.stderr}`);
}

async function folha(video: string, quadros: number[], destino: string, largura: number, colunas = quadros.length): Promise<void> {
  const sel = quadros.map((q) => `eq(n\\,${q})`).join('+');
  const linhas = Math.ceil(quadros.length / colunas);
  await ffmpeg(['-i', video, '-vf', `select='${sel}',scale=${largura}:-2,tile=${colunas}x${linhas}:padding=6:color=0x202020`, '-fps_mode', 'passthrough', '-frames:v', '1', destino]);
}

/** Áudio mono s16 de [ini, ini + dur) de um arquivo. */
async function pcm(arquivo: string, ini: number, dur: number): Promise<Int16Array> {
  const tmp = join(saida, `.pcm-${Math.random().toString(36).slice(2)}.raw`);
  await ffmpeg(['-ss', ini.toFixed(4), '-t', dur.toFixed(4), '-i', arquivo, '-map', '0:a:0', '-ac', '1', '-ar', '48000', '-f', 's16le', tmp]);
  const b = readFileSync(tmp);
  rmSync(tmp);
  return new Int16Array(b.buffer, b.byteOffset, Math.floor(b.length / 2));
}

const rms = (a: Int16Array) => Math.sqrt(a.reduce((s, x) => s + x * x, 0) / Math.max(1, a.length));

const r = await comporProjeto(pasta, { lint: false });
const insts = r.dados.instancias.filter((i) => i.tipo !== 'legenda');
const linhasHtml: string[] = [];
for (const i of insts) {
  const q0 = Math.round(i.inicio * FPS);
  const q1 = Math.round(i.fim * FPS);
  const n = q1 - q0;
  const qs = [...new Set([0, 0.25, 0.5, 0.75].map((f) => q0 + Math.round(f * n)).concat(q1 - 1))];
  const arq = join(saida, 'folhas', `${i.id}.png`);
  await folha(final, qs, arq, 216);
  linhasHtml.push(
    `<h3>${i.id} <small>${i.tipo}${i.bloco ? ` · ${i.bloco}` : ''}${i.nivel ? ` · nível ${i.nivel}` : ''} · ${i.inicio.toFixed(2)}–${i.fim.toFixed(2)} s · zona ${i.zona} · z ${i.z}` +
      `${i.rastreamento ? ` · rastreamento ${i.rastreamento.ok ? 'ok' : i.rastreamento.codigo}` : ''} · quadros ${qs.join(', ')}</small></h3><img src="folhas/${i.id}.png">`,
  );
  console.log(`${i.id}: ${relative(RAIZ, arq)}`);
}
const geral = Array.from({ length: Math.floor(r.dados.quadros / 60) }, (_, k) => k * 60 + 15);
await folha(final, geral, join(saida, 'folhas', 'geral-final.png'), 160, 10);
await folha(rascunho, geral, join(saida, 'folhas', 'geral-rascunho.png'), 160, 10);

// B-roll: o áudio do vídeo final no trecho do B-roll é o da timeline (a fala), não o do arquivo do B-roll.
const broll = r.dados.instancias.find((i) => i.id === 'x02-broll')!;
const dur = broll.fim - broll.inicio;
const timeline = join(r.dados.composicao, 'assets', 'audio-timeline.wav');
const brollArq = join(r.dados.composicao, broll.arquivo);
const aFinal = await pcm(final, broll.inicio, dur);
const aRasc = await pcm(rascunho, broll.inicio, dur);
const aTl = await pcm(timeline, broll.inicio, dur);
const aBroll = await pcm(brollArq, 0.5, dur);
const n = Math.min(aFinal.length, aTl.length, aBroll.length, aRasc.length);
const corr = (a: Int16Array, b: Int16Array) => {
  let ab = 0, aa = 0, bb = 0;
  for (let k = 0; k < n; k++) { ab += a[k]! * b[k]!; aa += a[k]! * a[k]!; bb += b[k]! * b[k]!; }
  return Number((ab / Math.sqrt(aa * bb || 1)).toFixed(4));
};
const audioBroll = {
  trecho: [broll.inicio, broll.fim],
  rms: { final: Math.round(rms(aFinal)), rascunho: Math.round(rms(aRasc)), timeline: Math.round(rms(aTl)), arquivoBroll: Math.round(rms(aBroll)) },
  correlacao: { finalXtimeline: corr(aFinal, aTl), finalXbroll: corr(aFinal, aBroll), rascunhoXtimeline: corr(aRasc, aTl), rascunhoXbroll: corr(aRasc, aBroll) },
};
writeFileSync(join(saida, 'audio-broll.json'), JSON.stringify(audioBroll, null, 2) + '\n');
console.log('Áudio no B-roll:', JSON.stringify(audioBroll));

writeFileSync(
  join(saida, 't16.html'),
  `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>Seu Editor · T16 · IMG_8415</title>
<style>body{font-family:-apple-system,sans-serif;background:#111;color:#eee;max-width:1400px;margin:0 auto;padding:24px}img{max-width:100%;display:block;margin:6px 0 18px}small{color:#999;font-weight:400}a{color:#8ab4ff}code{color:#ffe14d}</style></head>
<body><h1>T16 · composição do IMG_8415</h1>
<p>Final: <a href="${relative(saida, final)}">${relative(RAIZ, final)}</a> · rascunho: <a href="${relative(saida, rascunho)}">${relative(RAIZ, rascunho)}</a> · plano: <a href="${relative(saida, join(pasta, 'plano.md'))}">plano.md</a></p>
<p>Áudio no trecho do B-roll: <code>${JSON.stringify(audioBroll.correlacao)}</code></p>
<h2>Geral (final, um quadro a cada 2 s)</h2><img src="folhas/geral-final.png">
<h2>Geral (rascunho)</h2><img src="folhas/geral-rascunho.png">
<h2>Instâncias (final: início, 25%, 50%, 75%, último quadro)</h2>
${linhasHtml.join('\n')}
</body></html>
`,
);
console.log(`Índice: ${relative(RAIZ, join(saida, 't16.html'))}`);
