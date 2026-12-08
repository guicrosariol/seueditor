// Folha de teste da proteção de comida (V26, Caderno de Receita): cada cor de comida de referência
// (`CORES_COMIDA`) em três amostras, renderizadas pelo Chrome do motor com os filtros SVG de verdade
// (os mesmos do compor): original, look sem proteção e look com `proteger: "comida"`. Mede o ΔE (CIE76)
// de cada amostra no PNG (o pixel que o vídeo teria) e grava a folha e o JSON.
//
//   SEUEDITOR_MOTOR=... node ferramentas/v26/comida.ts [--looks quente,moody,contraste,frio] [--saida testes/saidas/v26/comida]
//
// Critério do ticket: o `quente` com a proteção mantém tomate, alface e chocolate com ΔE ≤ 6.

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { CORES_COMIDA, deltaE, filtroCss, hexParaRgb, svgLooks, type Look, type Rgb } from '../../pacote/scripts/looks.ts';
import { RAIZ } from '../vitrine/montagem.ts';

const { values } = parseArgs({
  options: {
    looks: { type: 'string', default: 'quente,moody,contraste,frio' },
    saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v26', 'comida') },
  },
});
const looks = values.looks!.split(',') as Look[];
const saida = values.saida!;
mkdirSync(saida, { recursive: true });

const cores = Object.entries(CORES_COMIDA);
const CEL = 96;
const COLS = 1 + looks.length * 2;
const L = 260 + COLS * CEL;
const A = 70 + cores.length * CEL;

function pagina(): string {
  // Dois conjuntos de filtros com o mesmo id não convivem: os da proteção ganham um prefixo.
  const usos = looks.map((look) => ({ look, cor: null }));
  const sem = svgLooks(usos, 'pele');
  const com = svgLooks(usos, 'comida').replace(/id="look-/g, 'id="comida-look-').replace('id="looks-filtros"', 'id="looks-comida"');
  const cab = ['original', ...looks.flatMap((l) => [`${l}`, `${l} + comida`])];
  const linhas = cores
    .map(([nome, hex]) => {
      const cels = [`<div class="c" style="background:${hex}"></div>`];
      for (const l of looks) {
        cels.push(`<div class="c" style="background:${hex};filter:${filtroCss(l, null)}"></div>`);
        cels.push(`<div class="c" style="background:${hex};filter:${filtroCss(l, null).replace('url(#look-', 'url(#comida-look-')}"></div>`);
      }
      return `<div class="l"><span>${nome}</span>${cels.join('')}</div>`;
    })
    .join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
html,body{margin:0;background:#FFFDF7;font:600 15px system-ui,sans-serif;color:#3B2A20}
.l{display:flex;align-items:center;height:${CEL}px}.l span{width:260px;padding-left:16px;box-sizing:border-box}
.c{width:${CEL - 8}px;height:${CEL - 8}px;margin:4px}
.h{display:flex;height:70px;align-items:flex-end;padding-bottom:6px}.h b{width:${CEL}px;font-size:11px;text-align:center}
</style></head><body>${sem}${com}
<div class="h"><b style="width:260px"></b>${cab.map((c) => `<b>${c}</b>`).join('')}</div>${linhas}</body></html>`;
}

const tmp = join(saida, '.temp');
rmSync(tmp, { recursive: true, force: true });
mkdirSync(tmp, { recursive: true });
writeFileSync(join(tmp, 'folha.html'), pagina());
const png = join(saida, 'folha-comida.png');
const nav = await abrirChrome({});
try {
  const p = await nav.newPage();
  await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
  await p.goto(pathToFileURL(join(tmp, 'folha.html')).href, { waitUntil: 'load' });
  await p.screenshot({ path: png, clip: { x: 0, y: 0, width: L, height: A } });
} finally {
  await nav.close();
}

// Pixels do PNG (rgb24 cru pelo ffmpeg do motor).
const raw = join(tmp, 'folha.rgb');
const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', png, '-f', 'rawvideo', '-pix_fmt', 'rgb24', raw]);
if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
const px = readFileSync(raw);
const pixel = (x: number, y: number): Rgb => {
  const i = (y * L + x) * 3;
  return [px[i]! / 255, px[i + 1]! / 255, px[i + 2]! / 255];
};

const resultado: Record<string, Record<string, { sem: number; com: number }>> = {};
cores.forEach(([nome, hex], li) => {
  const y = 70 + li * CEL + CEL / 2;
  const orig = hexParaRgb(hex)!;
  const medido = pixel(260 + CEL / 2, y);
  resultado[nome] = { original: { sem: deltaE(orig, medido), com: deltaE(orig, medido) } };
  looks.forEach((l, k) => {
    const sem = pixel(260 + (1 + k * 2) * CEL + CEL / 2, y);
    const com = pixel(260 + (2 + k * 2) * CEL + CEL / 2, y);
    resultado[nome]![l] = { sem: Number(deltaE(medido, sem).toFixed(2)), com: Number(deltaE(medido, com).toFixed(2)) };
  });
});
rmSync(tmp, { recursive: true, force: true });
const criterio = ['tomate', 'alface', 'chocolate'].map((n) => ({ cor: n, deltaE: resultado[n]!.quente?.com ?? null }));
const ok = criterio.every((c) => c.deltaE !== null && c.deltaE <= 6);
writeFileSync(join(saida, 'comida.json'), JSON.stringify({ criterio: { limite: 6, ok, cores: criterio }, resultado }, null, 2) + '\n');
for (const [nome, v] of Object.entries(resultado)) {
  console.log(`${nome.padEnd(20)} ${looks.map((l) => `${l}: ${v[l]!.sem.toFixed(1)} → ${v[l]!.com.toFixed(1)}`).join('  ')}`);
}
console.log(`critério (quente + comida, tomate/alface/chocolate ΔE ≤ 6): ${ok ? 'ok' : 'FALHOU'}  → ${png}`);
