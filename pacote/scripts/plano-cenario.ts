// Texto preso ao cenário (V20, `plano-cenario`): o agente marca os 4 cantos de uma superfície do
// vídeo (mesa, parede, chão, bancada) e o bloco `texto-no-cenario` projeta o texto nesse plano com
// `matrix3d` (perspectiva correta). Só vale com a câmera parada: `derivaDoPlano` mede quanto o
// quadro anda no trecho e o compor recusa com `plano-cenario-instavel` acima do limiar.
//
// A mesma conta da homografia está em motion/seueditor-bloco.js (`SeuEditor.planoCenario`).

/** Ponto em px do quadro 1080×1920. */
export type Ponto = { x: number; y: number };

/** Deriva máxima do quadro (px num quadro de 1080 de largura) para o texto parecer preso ao cenário. */
export const LIMIAR_PLANO_CENARIO_PX = 12;

/**
 * Cantos em texto ("x y, x y, x y, x y", em % do quadro: em cima à esquerda, em cima à direita,
 * embaixo à direita, embaixo à esquerda) → pontos em px. `null` se não forem 4 pares de 0 a 100.
 */
export function lerCantos(texto: string, quadro = { largura: 1080, altura: 1920 }): Ponto[] | null {
  const pares = String(texto ?? '')
    .split(/[,;]/)
    .map((p) => p.trim().split(/\s+/).map(Number))
    .filter((p) => p.length === 2);
  if (pares.length !== 4 || pares.some((p) => p.some((n) => !Number.isFinite(n) || n < 0 || n > 100))) return null;
  return pares.map(([x, y]) => ({ x: (x! / 100) * quadro.largura, y: (y! / 100) * quadro.altura }));
}

/** O quadrilátero é convexo e sem cantos trocados (os 4 produtos vetoriais com o mesmo sinal)? */
export function convexo(c: readonly Ponto[]): boolean {
  if (c.length !== 4) return false;
  const s = c.map((p, i) => {
    const a = c[(i + 1) % 4]!;
    const b = c[(i + 2) % 4]!;
    return (a.x - p.x) * (b.y - a.y) - (a.y - p.y) * (b.x - a.x);
  });
  return s.every((v) => v > 0) || s.every((v) => v < 0);
}

/**
 * Homografia que leva o retângulo (0,0)–(w,h) aos 4 cantos, como `matrix3d(...)` do CSS (com
 * `transform-origin: 0 0`). Resolve o sistema 8×8 por eliminação de Gauss.
 */
export function matrizCenario(w: number, h: number, cantos: readonly Ponto[]): string {
  const src: Ponto[] = [{ x: 0, y: 0 }, { x: w, y: 0 }, { x: w, y: h }, { x: 0, y: h }];
  const A: number[][] = [];
  const b: number[] = [];
  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i]!;
    const { x: u, y: v } = cantos[i]!;
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }
  const k = resolver(A, b);
  const [a, bb, c, d, e, f, g, hh] = k;
  // Matriz 3×3 [a b c; d e f; g h 1] em 4×4 (coluna principal, como o CSS espera).
  const m = [a, d, 0, g, bb, e, 0, hh, 0, 0, 1, 0, c, f, 0, 1];
  return `matrix3d(${m.map((n) => Number(n!.toFixed(9))).join(', ')})`;
}

function resolver(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((l, i) => [...l, b[i]!]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r]![c]!) > Math.abs(M[p]![c]!)) p = r;
    [M[c], M[p]] = [M[p]!, M[c]!];
    const piv = M[c]![c]!;
    if (Math.abs(piv) < 1e-12) throw new Error('Cantos degenerados: três deles estão alinhados.');
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r]![c]! / piv;
      for (let k = c; k <= n; k++) M[r]![k]! -= f * M[c]![k]!;
    }
  }
  return M.map((l, i) => l[n]! / l[i]!);
}

/**
 * Deriva do quadro no trecho: o maior deslocamento (px, na escala de um quadro de 1080 de largura)
 * de cada amostra em relação à primeira, pelo melhor encaixe inteiro numa janela de ±`raio` px
 * (soma das diferenças absolutas). `amostras`: cinza 8 bits, `largura` × `altura` px (o fundo da
 * legenda do compor serve). Com `cantos` (px do quadro de 1080×1920), mede só no retângulo da
 * superfície: a pessoa que se mexe no meio do quadro não conta como câmera andando. Sem eles, a
 * parte central da imagem.
 */
export function derivaDoPlano(amostras: readonly Uint8Array[], largura: number, altura: number, raio = 6, cantos?: readonly Ponto[]): number {
  if (amostras.length < 2) return 0;
  const ref = amostras[0]!;
  const m = raio + Math.round(Math.min(largura, altura) * 0.1);
  let [x0, y0, x1, y1] = [m, m, largura - m, altura - m];
  if (cantos?.length) {
    const ex = largura / 1080;
    const ey = altura / 1920;
    const lim = (v: number, a: number, b: number) => Math.max(a, Math.min(b, Math.round(v)));
    const rx0 = lim(Math.min(...cantos.map((c) => c.x)) * ex, raio, largura - raio);
    const rx1 = lim(Math.max(...cantos.map((c) => c.x)) * ex, raio, largura - raio);
    const ry0 = lim(Math.min(...cantos.map((c) => c.y)) * ey, raio, altura - raio);
    const ry1 = lim(Math.max(...cantos.map((c) => c.y)) * ey, raio, altura - raio);
    // Superfície pequena demais para medir: volta para o centro do quadro.
    if (rx1 - rx0 >= 8 && ry1 - ry0 >= 8) [x0, y0, x1, y1] = [rx0, ry0, rx1, ry1];
  }
  let pior = 0;
  for (const a of amostras.slice(1)) {
    let melhor = Infinity;
    let parado = Infinity;
    let dx = 0;
    let dy = 0;
    for (let sy = -raio; sy <= raio; sy++) {
      for (let sx = -raio; sx <= raio; sx++) {
        let soma = 0;
        let n = 0;
        for (let y = y0; y < y1; y += 2) {
          for (let x = x0; x < x1; x += 2) {
            soma += Math.abs(a[(y + sy) * largura + (x + sx)]! - ref[y * largura + x]!);
            n++;
          }
        }
        const media = soma / Math.max(1, n) + 1e-6 * (sx * sx + sy * sy);
        if (sx === 0 && sy === 0) parado = media;
        if (media < melhor) {
          melhor = media;
          dx = sx;
          dy = sy;
        }
      }
    }
    // Superfície lisa (parede, mesa sem desenho): nenhum deslocamento encaixa claramente melhor que
    // ficar parado, e o ruído do vídeo decidiria sozinho. Sem textura para medir, conta como parado.
    if (parado - melhor < Math.max(0.75, parado * 0.15)) continue;
    pior = Math.max(pior, Math.hypot(dx, dy));
  }
  return (pior * 1080) / largura;
}
