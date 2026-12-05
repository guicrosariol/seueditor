// Mede o tremor do rastreamento de rosto (T09) a partir do `rosto.json`
// (suavizado) e do `bruto.json` (medidas cruas da página), em px do quadro
// 1080×1920, e opcionalmente re-suaviza com outros parâmetros One Euro.
//
// Uso:
//   node ferramentas/medir-rastreamento.ts <clipe.rosto.json> <clipe.bruto.json> [minCutoff beta]
//
// Métricas (centro dos olhos):
// - aceleracao: mediana e p90 de |x[i+1] − 2x[i] + x[i−1]| a 10 Hz (tremor
//   aparece como segunda diferença alta), cru × suavizado;
// - parado: a janela de 2 s em que o centro suavizado menos se move; nela, o
//   desvio-padrão em torno da reta (cru × suavizado) e o |Δ| quadro a quadro a
//   30 fps consultando `amostraEm` (o que um consumidor vê);
// - desvio: média de |suavizado − cru| (atraso/achatamento do filtro).

import { readFileSync } from 'node:fs';
import {
  PARAMETROS_ONE_EURO,
  amostraEm,
  montarAmostras,
  type ArquivoRosto,
  type MedidaBruta,
} from '../pacote/scripts/rastreamento.ts';

const [arquivoRosto, arquivoBruto, mc, beta] = process.argv.slice(2);
if (!arquivoRosto || !arquivoBruto) {
  console.error('uso: node ferramentas/medir-rastreamento.ts <rosto.json> <bruto.json> [minCutoff beta]');
  process.exit(2);
}
let rosto = JSON.parse(readFileSync(arquivoRosto, 'utf8')) as ArquivoRosto;
const brutas = JSON.parse(readFileSync(arquivoBruto, 'utf8')) as MedidaBruta[];
const L = rosto.quadro.largura;
const A = rosto.quadro.altura;

if (mc && beta) {
  const parametros = { ...PARAMETROS_ONE_EURO, minCutoff: Number(mc), beta: Number(beta) };
  rosto = { ...rosto, amostras: montarAmostras(brutas, { fps: rosto.fps, parametros }) };
}

type P = { x: number; y: number };
const px = (p: P): P => ({ x: p.x * L, y: p.y * A });
const centroBruto = (b: MedidaBruta): P | null =>
  b.rosto ? px({ x: (b.rosto.olhoEsquerdo.x + b.rosto.olhoDireito.x) / 2, y: (b.rosto.olhoEsquerdo.y + b.rosto.olhoDireito.y) / 2 }) : null;

const cru = brutas.map(centroBruto);
const suave = rosto.amostras.map((a) => (a.detectado && !a.interpolado ? px(a.olhos!.centro) : null));

function quantil(xs: number[], q: number): number {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))]!;
}
const dist = (a: P, b: P) => Math.hypot(a.x - b.x, a.y - b.y);

function aceleracoes(serie: (P | null)[]): number[] {
  const r: number[] = [];
  for (let i = 1; i + 1 < serie.length; i += 1) {
    const a = serie[i - 1];
    const b = serie[i];
    const c = serie[i + 1];
    if (a && b && c) r.push(Math.hypot(a.x - 2 * b.x + c.x, a.y - 2 * b.y + c.y));
  }
  return r;
}

const acCru = aceleracoes(cru);
const acSuave = aceleracoes(suave);

// Janela de 2 s (21 amostras) com o menor caminho percorrido pelo centro suavizado.
const J = 21;
let melhor = { i: -1, caminho: Infinity };
for (let i = 0; i + J <= suave.length; i += 1) {
  const janela = suave.slice(i, i + J);
  if (janela.some((p) => !p) || cru.slice(i, i + J).some((p) => !p)) continue;
  let caminho = 0;
  for (let k = 1; k < J; k += 1) caminho += dist(janela[k]!, janela[k - 1]!);
  if (caminho < melhor.caminho) melhor = { i, caminho };
}

function desvioEmTornoDaReta(serie: P[]): number {
  const n = serie.length;
  const ts = serie.map((_, k) => k);
  const mt = (n - 1) / 2;
  let soma = 0;
  for (const eixo of ['x', 'y'] as const) {
    const vs = serie.map((p) => p[eixo]);
    const mv = vs.reduce((s, v) => s + v, 0) / n;
    let cov = 0;
    let vt = 0;
    for (let k = 0; k < n; k += 1) {
      cov += (ts[k]! - mt) * (vs[k]! - mv);
      vt += (ts[k]! - mt) ** 2;
    }
    const b = cov / vt;
    for (let k = 0; k < n; k += 1) soma += (vs[k]! - (mv + b * (ts[k]! - mt))) ** 2;
  }
  return Math.sqrt(soma / n);
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const resultado: Record<string, unknown> = {
  clipe: rosto.clipe,
  amostras: rosto.amostras.length,
  aceleracaoPx: {
    cru: { mediana: r2(quantil(acCru, 0.5)), p90: r2(quantil(acCru, 0.9)) },
    suavizado: { mediana: r2(quantil(acSuave, 0.5)), p90: r2(quantil(acSuave, 0.9)) },
  },
  desvioMedioPx: r2(
    cru.reduce((s, p, i) => (p && suave[i] ? s + dist(p, suave[i]!) : s), 0) /
      cru.filter((p, i) => p && suave[i]).length,
  ),
};
if (melhor.i >= 0) {
  const t0 = rosto.amostras[melhor.i]!.t;
  const t1 = rosto.amostras[melhor.i + J - 1]!.t;
  const deltas: number[] = [];
  let anterior: P | null = null;
  for (let q = Math.round(t0 * rosto.fps); q <= Math.round(t1 * rosto.fps); q += 1) {
    const a = amostraEm(rosto, q / rosto.fps);
    const c = a?.detectado ? px(a.olhos!.centro) : null;
    if (c && anterior) deltas.push(dist(c, anterior));
    anterior = c;
  }
  resultado.parado = {
    janela_s: [t0, t1],
    caminhoSuavizadoPx: r1(melhor.caminho),
    desvioRetaPx: {
      cru: r2(desvioEmTornoDaReta(cru.slice(melhor.i, melhor.i + J) as P[])),
      suavizado: r2(desvioEmTornoDaReta(suave.slice(melhor.i, melhor.i + J) as P[])),
    },
    deltaQuadroPx30fps: {
      media: r2(deltas.reduce((s, d) => s + d, 0) / deltas.length),
      max: r2(Math.max(...deltas)),
    },
  };
}
console.log(JSON.stringify(resultado));
