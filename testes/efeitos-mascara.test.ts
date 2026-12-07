// V07: efeitos com máscara. Testes puros (sem motor): avaliação do recorte, contorno aberto
// numa pessoa sintética, suavização no tempo e o refino de borda da montagem.

import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  aparaParaTexto,
  caixasDasLetras,
  FOLGA_LETRAS_PX,
  letrasCentradas,
  menorSeparacao,
  metricasLetra,
  ampliacaoDaFonte,
  avaliarRecorte,
  contornoAberto,
  contornosDoTrecho,
  ehBlocoContorno,
  ehBlocoFundo,
  ehBlocoRecorte,
  LIMIARES_RECORTE,
  tremorContorno,
} from '../pacote/scripts/efeitos-mascara.ts';
import { LIMIARES_GRAVACAO, type ResumoMascara } from '../pacote/scripts/conferencia-gravacao.ts';
import { filtroRefinoBorda, REFINO_BORDA } from '../pacote/scripts/montagem.ts';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Ponto } from '../pacote/scripts/rastreamento.ts';

const W = 270;
const H = 480;

/** Pessoa sintética: cabeça (círculo) sobre os ombros (retângulo até a base do quadro). */
function busto(dx = 0, dy = 0, ruido = 0, semente = 1): Uint8Array {
  let s = semente;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5) * 2;
  const q = new Uint8Array(W * H);
  const cx = 135 + dx;
  const cy = 205 + dy;
  const r = 50 + ruido * rnd();
  const esq = 50 + ruido * rnd();
  const dir = 220 + ruido * rnd();
  const alto = 250 + ruido * rnd();
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const cabeca = (x - cx) ** 2 + (y - cy) ** 2 <= r * r;
      const ombros = y >= alto + dy && x >= esq + dx && x <= dir + dx;
      if (cabeca || ombros) q[y * W + x] = 255;
    }
  }
  return q;
}

const resumoBom: ResumoMascara = { quadros: 30, areaMediana: 0.3, fracaoQuadrosComIlha: 0, fracaoQuadrosComExcesso: 0, tremorMediano: 0, incertezaMediana: 0 };

test('ehBloco*: classifica os blocos do V07', () => {
  assert.ok(ehBlocoRecorte('fundo-trocado') && ehBlocoRecorte('clones-pessoa') && !ehBlocoRecorte('hud-rastreamento'));
  assert.ok(ehBlocoContorno('texto-contorno') && !ehBlocoContorno('fundo-trocado'));
  assert.ok(ehBlocoFundo('clones-pessoa') && !ehBlocoFundo('contorno-pessoa'));
  assert.ok(!ehBlocoRecorte(null));
});

test('ampliacaoDaFonte: 1080 ÷ menor lado', () => {
  assert.equal(ampliacaoDaFonte({ video: { largura: 1920, altura: 1080 } }), 1);
  assert.equal(ampliacaoDaFonte({ video: { largura: 576, altura: 1024 } }), 1.875);
  assert.equal(ampliacaoDaFonte(null), null);
});

test('avaliarRecorte: ordem dos critérios e recorte bom', () => {
  const base = { ampliacao: 1, problemasGravacao: [] as string[], resumo: resumoBom, fracaoComPessoa: 1 };
  assert.equal(avaliarRecorte(base).ok, true);
  assert.equal(avaliarRecorte({ ...base, resumo: null, ampliacao: 3 }).codigo, 'mascara-ausente');
  // WhatsApp (576×1024): cai pela resolução antes de olhar a gravação.
  assert.equal(avaliarRecorte({ ...base, ampliacao: 1.875, problemasGravacao: ['fundo-confunde-mascara'] }).codigo, 'fonte-baixa-resolucao');
  assert.equal(avaliarRecorte({ ...base, ampliacao: LIMIARES_RECORTE.ampliacaoMax }).ok, true);
  assert.equal(avaliarRecorte({ ...base, problemasGravacao: ['fundo-confunde-mascara'] }).codigo, 'gravacao-confunde-mascara');
  assert.equal(avaliarRecorte({ ...base, fracaoComPessoa: 0.5 }).codigo, 'pessoa-ausente');
  const ruim = { ...resumoBom, fracaoQuadrosComIlha: 1 };
  assert.equal(avaliarRecorte({ ...base, resumo: ruim }).codigo, 'mascara-ruim-no-trecho');
  const r = avaliarRecorte({ ...base, ampliacao: 2 });
  assert.equal(r.ok, false);
  assert.equal(r.medidas.ampliacao, 2);
  assert.match(r.mensagem, /2\.00×/);
});

test('contornoAberto: sobe pela esquerda, passa por cima da cabeça e desce pela direita', () => {
  const c = contornoAberto(busto(), W, H);
  assert.ok(c && c.length > 50);
  const primeiro = c[0]!;
  const ultimo = c.at(-1)!;
  assert.ok(primeiro.x < 540 && ultimo.x > 540, 'começa à esquerda e termina à direita');
  // Ponto mais alto: o topo da cabeça (y = 155 a 270×480 → 620 a 1920).
  const topo = c.reduce((a, b) => (b.y < a.y ? b : a));
  assert.ok(Math.abs(topo.x - 540) < 20 && Math.abs(topo.y - 620) < 12, `topo em ${topo.x},${topo.y}`);
  // Sem pedaços na borda do quadro.
  assert.ok(c.every((p) => p.y < 1920 - 4));
});

test('contornoAberto: corta abaixo de yLimite e devolve null sem pessoa', () => {
  const c = contornoAberto(busto(), W, H, { yLimite: 0.7 });
  assert.ok(c && c.every((p) => p.y <= 0.7 * 1920 + 4));
  assert.equal(contornoAberto(new Uint8Array(W * H), W, H), null);
});

test('contornosDoTrecho: afasta para fora e suaviza o tremor no tempo', () => {
  const quadros = Array.from({ length: 30 }, (_, i) => busto(0, 0, 4, i + 7));
  const longe = contornosDoTrecho(quadros, W, H, { afastamento: 30 });
  const perto = contornosDoTrecho(quadros, W, H, { afastamento: 0 });
  assert.ok(longe && perto);
  assert.equal(longe.quadros.length, 30);
  assert.equal(longe.quadros[0]!.length, 2 * LIMIARES_RECORTE.pontos);
  const topoY = (q: number[]) => Math.min(...q.filter((_, i) => i % 2 === 1));
  assert.ok(topoY(longe.quadros[10]!) < topoY(perto.quadros[10]!) - 20, 'o afastamento sobe o topo da curva');
  const seco = contornosDoTrecho(quadros, W, H, { afastamento: 0, sigmaQ: 0.01 })!;
  assert.ok(tremorContorno(perto) < tremorContorno(seco) * 0.7, `tremor ${tremorContorno(perto)} vs ${tremorContorno(seco)}`);
});

test('contornosDoTrecho: quadros sem pessoa herdam o vizinho', () => {
  const quadros = [busto(), new Uint8Array(W * H), busto()];
  const c = contornosDoTrecho(quadros, W, H, { afastamento: 0 })!;
  assert.equal(c.vazios, 1);
  assert.equal(c.quadros.length, 3);
  assert.equal(contornosDoTrecho([new Uint8Array(W * H)], W, H, { afastamento: 0 }), null);
});

test('tremorContorno: o corpo andando não conta como tremor', () => {
  const quadros = Array.from({ length: 10 }, (_, i) => busto(i * 2, 0));
  const c = contornosDoTrecho(quadros, W, H, { afastamento: 0, sigmaQ: 0.01 })!;
  assert.ok(tremorContorno(c) < 3, `tremor ${tremorContorno(c)}`);
});

test('filtroRefinoBorda: aperta a máscara (tira o halo da parede no cabelo)', () => {
  assert.ok(REFINO_BORDA.de > LIMIARES_GRAVACAO.mascaraCorte / 4 && REFINO_BORDA.ate > REFINO_BORDA.de);
  assert.equal(filtroRefinoBorda(), `lut=y='clip((val-${REFINO_BORDA.de})*255/${REFINO_BORDA.ate - REFINO_BORDA.de},0,255)'`);
});

// ------------------------------------------------------------ texto no contorno (rodada 2)

const FRASE = 'A IA EDITOU TUDO';
const SEP = '  •  ';
const M = metricasLetra(46 * 0.85);
const pontosDe = (q: readonly number[]): Ponto[] => {
  const p: Ponto[] = [];
  for (let k = 0; k + 1 < q.length; k += 2) p.push({ x: q[k]!, y: q[k + 1]! });
  return p;
};
const comprimento = (p: readonly Ponto[]) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - p[i]!.x, q.y - p[i]!.y), 0);

/** Menor folga entre as letras da frase como o bloco a põe (repetições inteiras, centrada), quadro a quadro. */
function menorFolgaDoTexto(c: { quadros: number[][] }, menorComprimento: number): number {
  let menor = Infinity;
  for (let f = 0; f < c.quadros.length; f += 3) {
    const p = pontosDe(c.quadros[f]!);
    const L = comprimento(p);
    const { centros, escala } = letrasCentradas(FRASE, SEP, menorComprimento, L, M);
    const m = escala < 1 ? metricasLetra(46 * 0.85 * escala) : M;
    assert.ok(centros[0]! >= 0 && centros.at(-1)! <= L, `letras dentro do caminho (quadro ${f})`);
    menor = Math.min(menor, menorSeparacao(caixasDasLetras(p, centros, m)));
  }
  return menor;
}

test('texto-contorno: sem o corte, as letras se encostam na curva do pescoço (o defeito da rodada 1)', () => {
  const quadros = Array.from({ length: 12 }, (_, i) => busto(0, 0, 2, i + 3));
  const c = contornosDoTrecho(quadros, W, H, { afastamento: 30 })!;
  // Letras no caminho inteiro, como na rodada 1 (a frase repetida cobrindo tudo).
  const p = pontosDe(c.quadros[0]!);
  const L = comprimento(p);
  const centros: number[] = [];
  for (let s = M.avanco / 2; s < L; s += M.avanco) centros.push(s);
  assert.ok(menorSeparacao(caixasDasLetras(p, centros, M)) < 0, 'o caminho inteiro tem letras sobrepostas');
});

test('texto-contorno: com o corte, nenhuma letra encosta em outra em vários quadros', () => {
  const quadros = Array.from({ length: 30 }, (_, i) => busto(i % 3, 0, 3, i + 11));
  const c = contornosDoTrecho(quadros, W, H, { afastamento: 30 })!;
  const t = aparaParaTexto(c, M);
  assert.ok(t.fracoes[0] > 0 && t.fracoes[1] < 1, `cortou as pontas (${t.fracoes})`);
  assert.ok(t.menorComprimento > 300, `sobrou caminho (${t.menorComprimento} px)`);
  const folga = menorFolgaDoTexto(t, t.menorComprimento);
  assert.ok(folga >= FOLGA_LETRAS_PX - 0.5, `menor folga entre letras: ${folga.toFixed(1)} px`);
});

test('letrasCentradas: só repetições inteiras, dentro do caminho; encolhe quando nem uma cabe', () => {
  const r = letrasCentradas(FRASE, SEP, 1000, 1100, M);
  const total = (r.reps * FRASE.length + (r.reps - 1) * SEP.length) * M.avanco;
  assert.ok(total <= 1000 && ((r.reps + 1) * FRASE.length + r.reps * SEP.length) * M.avanco > 1000);
  assert.equal(r.escala, 1);
  const curta = letrasCentradas(FRASE, SEP, 200, 200, M);
  assert.equal(curta.reps, 1);
  assert.ok(curta.escala < 1 && curta.centros[0]! >= 0 && curta.centros.at(-1)! <= 200);
});

// Prova no vídeo real (caso 1 do V07, IMG_8415, trecho do texto-contorno): roda só com o motor
// e a pasta de saída do V07 presentes (fora do git).
const CASO = join(import.meta.dirname, 'saidas', 'v07', 'se', 'projetos', '2026-12-06-img-8415', 'composicao', 'index.html');
test('texto-contorno no caso 1 (IMG_8415): letras sem sobreposição em todos os quadros', { skip: !existsSync(CASO) && 'sem a composição do caso 1 do V07' }, () => {
  const html = readFileSync(CASO, 'utf8');
  const m = /id="seueditor-efeitos">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(m, 'efeitos na composição');
  const e = JSON.parse(m[1]!)['e13-gravei'];
  assert.ok(e?.contorno?.menorComprimento, 'contorno cortado para o texto');
  const folga = menorFolgaDoTexto(e.contorno, e.contorno.menorComprimento);
  assert.ok(folga >= FOLGA_LETRAS_PX - 0.5, `menor folga entre letras: ${folga.toFixed(1)} px`);
});
