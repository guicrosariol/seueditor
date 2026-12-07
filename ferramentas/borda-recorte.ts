// Folha de perto da borda do recorte da pessoa (V07).
//
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/borda-recorte.ts \
//     img-8415=<pasta-do-projeto>@9 img-8416=<pasta>@12 whatsapp=<pasta>@18 --saida <pasta>
//
// Para cada projeto (já normalizado e rastreado, clipe-01): no instante dado (s do clipe
// normalizado), põe a pessoa sobre um fundo liso escuro (onde o halo claro da parede aparece) com
// a máscara original do T09 e com o refino de borda do V07 (`filtroRefinoBorda`, montagem.ts), e
// recorta três regiões ampliadas 2×: cabelo (topo da zona do rosto), mão (região dada ou a
// padrão de cada vídeo) e ombro (alto do ombro à esquerda do rosto).
//
// Saída: `<saida>/borda-<rotulo>.png` (linhas: cabelo, mão, ombro; colunas: original, refinado)
// e `<saida>/borda-recorte.png` (os vídeos lado a lado).

import { existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { executarBinario } from '../pacote/scripts/motor.ts';
import { amostraEm, lerRosto } from '../pacote/scripts/rastreamento.ts';
import { filtroRefinoBorda } from '../pacote/scripts/montagem.ts';

const L = 1080;
const A = 1920;
const LADO = 360;
const FUNDO = '0x0E2A1F';
const FONTE = '/System/Library/Fonts/Helvetica.ttc';

type Regiao = { nome: string; cx: number; cy: number };
type Entrada = { rotulo: string; pasta: string; t: number; mao?: { x: number; y: number } };

/** Região da mão escolhida olhando as folhas de índice (px do quadro 1080×1920), por vídeo do corpus. */
const MAO_PADRAO: Record<string, { x: number; y: number }> = {
  'img-8415': { x: 940, y: 1400 },
  'img-8416': { x: 380, y: 1000 },
  whatsapp: { x: 200, y: 1440 },
};

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-v', 'error', '-y', ...args], { timeoutMs: 120_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
}

/** Máscara do quadro (gray, 1080×1920, faixa cheia). */
async function lerMascara(arquivo: string, t: number, tmp: string): Promise<Uint8Array> {
  await ffmpeg(['-ss', String(t), '-i', arquivo, '-frames:v', '1', '-vf', `scale=${L}:${A}:in_range=full:out_range=full,format=gray`, '-f', 'rawvideo', tmp]);
  const b = new Uint8Array(readFileSync(tmp));
  rmSync(tmp, { force: true });
  return b;
}

function regioes(e: Entrada, mascara: Uint8Array | null): Regiao[] {
  const rosto = lerRosto(join(e.pasta, 'rastreamento', 'clipe-01.rosto.json'));
  const a = amostraEm(rosto, e.t);
  const z = a?.zonas?.rosto ?? a?.caixa ?? { x: 0.3, y: 0.3, w: 0.4, h: 0.3 };
  const cabelo = { nome: 'cabelo', cx: (z.x + z.w / 2) * L, cy: z.y * A + LADO * 0.25 };
  // Ombro: na coluna um pouco à esquerda do rosto, sobe da base até sair da pessoa (o alto do ombro).
  const xOmbro = Math.max(LADO / 2, z.x * L - 90);
  let yOmbro = (z.y + z.h) * A + 160;
  if (mascara && mascara.length >= L * A) {
    const col = Math.round(xOmbro);
    for (let y = A - 1; y > 0; y--) if (mascara[y * L + col]! < 128) { yOmbro = y; break; }
  }
  const mao = e.mao ?? MAO_PADRAO[e.rotulo] ?? { x: 860, y: 1300 };
  return [cabelo, { nome: 'mão', cx: mao.x, cy: mao.y }, { nome: 'ombro', cx: xOmbro, cy: yOmbro }];
}

const caixa = (r: Regiao) => {
  const x = Math.round(Math.min(L - LADO, Math.max(0, r.cx - LADO / 2)));
  const y = Math.round(Math.min(A - LADO, Math.max(0, r.cy - LADO / 2)));
  return { x, y };
};

async function folha(e: Entrada, saida: string): Promise<string> {
  const video = join(e.pasta, 'normalizados', 'clipe-01.mp4');
  const mascara = join(e.pasta, 'rastreamento', 'clipe-01.mascara.mp4');
  let m: Uint8Array | null = null;
  try {
    m = await lerMascara(mascara, e.t, join(saida, `.mascara-${e.rotulo}.raw`));
  } catch {
    m = null;
  }
  const rs = regioes(e, m);
  const partes: string[] = [];
  const base = (refinar: boolean, rot: string) =>
    `[1:v]scale=${L}:${A}:in_range=full:out_range=full,format=gray${refinar ? ',' + filtroRefinoBorda() : ''}[m${rot}];` +
    `[0:v]scale=${L}:${A},format=rgba[v${rot}];[v${rot}][m${rot}]alphamerge[p${rot}];` +
    `color=c=${FUNDO}:s=${L}x${A}:d=1[f${rot}];[f${rot}][p${rot}]overlay=shortest=1,format=rgb24[c${rot}]`;
  partes.push(base(false, 'o'), base(true, 'r'));
  partes.push('[co]split=3[co0][co1][co2]', '[cr]split=3[cr0][cr1][cr2]');
  const celulas: string[] = [];
  rs.forEach((r, i) => {
    const { x, y } = caixa(r);
    for (const [k, nome] of [['o', 'original'], ['r', 'refinado']] as const) {
      const id = `${k}${i}`;
      partes.push(
        `[c${k}${i}]crop=${LADO}:${LADO}:${x}:${y},scale=${LADO * 2}:${LADO * 2}:flags=lanczos,` +
          `drawtext=fontfile=${FONTE}:text='${e.rotulo} · ${r.nome} · ${nome}':x=12:y=12:fontsize=28:fontcolor=white:box=1:boxcolor=black@0.6:boxborderw=6[x${id}]`,
      );
      celulas.push(`[x${id}]`);
    }
  });
  partes.push(`${celulas.join('')}xstack=inputs=6:layout=0_0|w0_0|0_h0|w0_h0|0_h0+h1|w0_h0+h1[out]`);
  const arq = join(saida, `borda-${e.rotulo}.png`);
  await ffmpeg(['-ss', String(e.t), '-i', video, '-ss', String(e.t), '-i', mascara, '-filter_complex', partes.join(';'), '-map', '[out]', '-frames:v', '1', arq]);
  return arq;
}

async function main() {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { saida: { type: 'string', default: 'testes/saidas/v07/folhas' } } });
  const saida = resolve(values.saida!);
  mkdirSync(saida, { recursive: true });
  const entradas: Entrada[] = positionals.map((p) => {
    const m = /^([^=]+)=([^@]+)@([0-9.]+)(?:@(\d+),(\d+))?$/.exec(p);
    if (!m) throw new Error(`Entrada inválida: ${p} (use rotulo=pasta@segundos[@x,y da mão])`);
    const pasta = resolve(m[2]!);
    if (!existsSync(join(pasta, 'rastreamento'))) throw new Error(`Sem rastreamento em ${pasta}`);
    return { rotulo: m[1]!, pasta, t: Number(m[3]), mao: m[4] ? { x: Number(m[4]), y: Number(m[5]) } : undefined };
  });
  const folhas: string[] = [];
  for (const e of entradas) {
    folhas.push(await folha(e, saida));
    console.log(`folha: ${folhas.at(-1)}`);
  }
  if (folhas.length > 1) {
    const juntas = join(saida, 'borda-recorte.png');
    rmSync(juntas, { force: true });
    await ffmpeg([...folhas.flatMap((f) => ['-i', f]), '-filter_complex', `${folhas.map((_, i) => `[${i}:v]`).join('')}hstack=inputs=${folhas.length}`, juntas]);
    console.log(`folha: ${juntas}`);
  }
}

await main();
