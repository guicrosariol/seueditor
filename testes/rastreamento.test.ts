// Rastreamento de rosto e máscara (T09): One Euro, interpolação, zonas,
// formato do rosto.json, RLE da máscara e integração curta com o Chrome e o
// MediaPipe do motor (pulada se o motor não tiver os componentes).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { binarioDisponivel, pastaMotor, resolverMediapipe } from '../pacote/scripts/motor.ts';
import { comandosDebug, decodificarRle, filtroMascara, rastrearVideo } from '../pacote/scripts/rastreador.ts';
import {
  FiltroOneEuro,
  MARGENS_ZONAS,
  amostraEm,
  derivarZonas,
  lerRosto,
  limitarCaixa,
  montarAmostras,
  quadrosAmostrados,
  resumir,
  rostoEm,
  suavizarSerie,
  validarRosto,
  type ArquivoRosto,
  type MedidaBruta,
  type MedidaRosto,
} from '../pacote/scripts/rastreamento.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

function motorCompleto(): string | false {
  for (const c of ['ffmpeg', 'ffprobe', 'chrome'] as const) {
    if (!binarioDisponivel(c)) return `sem ${c} em ${pastaMotor()}/runtime`;
  }
  try {
    resolverMediapipe();
  } catch {
    return `sem MediaPipe (pacote ou modelos) em ${pastaMotor()}/runtime/mediapipe`;
  }
  try {
    resolverHyperframesPuppeteer();
  } catch {
    return `sem puppeteer-core em ${pastaMotor()}/runtime/hyperframes`;
  }
  return false;
}

function resolverHyperframesPuppeteer(): void {
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) {
    throw new Error('ausente');
  }
}

const FALTA = motorCompleto();
const PULAR = FALTA
  ? `${FALTA}. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.`
  : false;

// ------------------------------------------------------------ ajudantes

/** Medida sintética de um rosto centrado em (cx, cy) com largura w (normalizada). */
function medida(cx: number, cy: number, w = 0.3, confianca: number | null = 0.95): MedidaRosto {
  const h = w * 0.75;
  return {
    caixa: { x: cx - w / 2, y: cy - h / 2, w, h },
    olhoEsquerdo: { x: cx - w * 0.2, y: cy - h * 0.15 },
    olhoDireito: { x: cx + w * 0.2, y: cy - h * 0.15 },
    nariz: { x: cx, y: cy },
    boca: { x: cx, y: cy + h * 0.25 },
    queixo: { x: cx, y: cy + h / 2 },
    testa: { x: cx, y: cy - h / 2 },
    caixaOlhos: { x: cx - w * 0.3, y: cy - h * 0.25, w: w * 0.6, h: h * 0.2 },
    caixaBoca: { x: cx - w * 0.12, y: cy + h * 0.18, w: w * 0.24, h: h * 0.14 },
    rotacao: { yaw: 0, pitch: 0, roll: 0 },
    confianca,
  };
}

function brutas(n: number, f: (i: number) => MedidaRosto | null): MedidaBruta[] {
  return Array.from({ length: n }, (_, i) => ({ quadro: i * 3, rosto: f(i) }));
}

function arquivo(amostras: ReturnType<typeof montarAmostras>): ArquivoRosto {
  return {
    versao: 1,
    clipe: 'clipe-01',
    quadro: { largura: 1080, altura: 1920 },
    duracao_s: amostras.length / 10,
    fps: 30,
    quadros: amostras.length * 3,
    amostragem_hz: 10,
    modelo: { rosto: 'face_landmarker', mascara: 'selfie_segmenter', detector: 'blaze_face_short_range', tasksVision: '1.2.3', delegate: 'CPU' },
    suavizacao: { metodo: 'one-euro-bidirecional', parametros: { minCutoff: 0.6, beta: 6, dCutoff: 1, escalaAngulos: 100 }, maxLacuna_s: 0.5 },
    zonas: { margens: MARGENS_ZONAS },
    mascara: null,
    resumo: resumir(amostras),
    amostras,
    geradoEm: '2026-12-05T00:00:00.000Z',
  };
}

// Ruído determinístico (LCG).
function ruido(semente: number) {
  let s = semente >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 2 ** 32 - 0.5;
  };
}

// ------------------------------------------------------------ One Euro

describe('One Euro', () => {
  it('mantém um sinal constante', () => {
    const f = new FiltroOneEuro();
    for (let i = 0; i < 20; i += 1) assert.ok(Math.abs(f.filtrar(0.42, i / 10) - 0.42) < 1e-12);
  });

  it('reduz o tremor de um sinal parado com ruído', () => {
    const r = ruido(7);
    const tempos = Array.from({ length: 100 }, (_, i) => i / 10);
    const valores = tempos.map(() => 0.5 + r() * 0.01);
    const suave = suavizarSerie(valores, tempos);
    const variacao = (xs: number[]) => xs.slice(1).reduce((s, x, i) => s + Math.abs(x - xs[i]!), 0);
    assert.ok(variacao(suave) < variacao(valores) / 3, `${variacao(suave)} vs ${variacao(valores)}`);
  });

  it('bidirecional não atrasa uma rampa (o causal atrasa)', () => {
    const tempos = Array.from({ length: 60 }, (_, i) => i / 10);
    const valores = tempos.map((t) => 0.2 + 0.1 * t);
    const meio = 30;
    const causal = suavizarSerie(valores, tempos, undefined, false);
    const bi = suavizarSerie(valores, tempos);
    assert.ok(valores[meio]! - causal[meio]! > 0.001, 'o filtro causal deveria ficar para trás');
    assert.ok(Math.abs(bi[meio]! - valores[meio]!) < 1e-3, `bidirecional: ${bi[meio]} vs ${valores[meio]}`);
  });

  it('segue um movimento rápido (beta) sem ficar muito para trás', () => {
    const tempos = Array.from({ length: 40 }, (_, i) => i / 10);
    const valores = tempos.map((t) => (t < 2 ? 0.3 : 0.6));
    const suave = suavizarSerie(valores, tempos);
    assert.ok(suave[25]! > 0.55, `${suave[25]}`);
    assert.ok(suave[15]! < 0.35, `${suave[15]}`);
  });
});

// ------------------------------------------------------------ montagem e interpolação

describe('montarAmostras', () => {
  it('amostra a cada 3 quadros (10 Hz a 30 fps)', () => {
    assert.deepEqual(quadrosAmostrados(10, 30), [0, 3, 6, 9]);
    assert.deepEqual(quadrosAmostrados(4, 10), [0, 1, 2, 3]);
  });

  it('preenche lacuna curta (≤ 0,5 s) com interpolação e marca interpolado', () => {
    const b = brutas(10, (i) => (i >= 3 && i <= 5 ? null : medida(0.5, 0.4, 0.3, i === 2 ? 0.9 : 0.8)));
    const a = montarAmostras(b, { fps: 30 });
    assert.equal(a.length, 10);
    for (const i of [3, 4, 5]) {
      assert.equal(a[i]!.detectado, true);
      assert.equal(a[i]!.interpolado, true);
      assert.equal(a[i]!.confianca, 0.8);
    }
    assert.equal(a[2]!.interpolado, false);
    assert.equal(a[2]!.t, 0.2);
    assert.ok(Math.abs(a[4]!.olhos!.centro.x - 0.5) < 1e-3);
  });

  it('lacuna longa vira detectado:false com os campos null', () => {
    const b = brutas(20, (i) => (i >= 5 && i <= 12 ? null : medida(0.5, 0.4)));
    const a = montarAmostras(b, { fps: 30 });
    for (let i = 5; i <= 12; i += 1) {
      const s = a[i]!;
      assert.equal(s.detectado, false);
      assert.equal(s.interpolado, false);
      for (const k of ['confianca', 'caixa', 'olhos', 'pontos', 'rotacao', 'zonas'] as const) assert.equal(s[k], null, k);
    }
    assert.equal(a[4]!.detectado, true);
    assert.equal(a[13]!.detectado, true);
  });

  it('sem rosto nenhum: tudo detectado:false, mas a pessoa da máscara fica', () => {
    const b = brutas(5, () => null);
    const pessoas = new Map([[0, { x: 0.1, y: 0.2, w: 0.5, h: 0.6 }]]);
    const a = montarAmostras(b, { fps: 30, pessoas });
    assert.ok(a.every((s) => !s.detectado));
    assert.deepEqual(a[0]!.pessoa, { caixa: { x: 0.1, y: 0.2, w: 0.5, h: 0.6 } });
    assert.equal(a[1]!.pessoa, null);
    assert.equal(resumir(a).fracaoComRosto, 0);
    assert.equal(resumir(a).uniaoZonaRosto, null);
  });

  it('olho esquerdo é o de menor x e o centro fica entre os dois', () => {
    const a = montarAmostras(brutas(3, () => medida(0.5, 0.4)), { fps: 30 });
    const o = a[1]!.olhos!;
    assert.ok(o.esquerdo.x < o.direito.x);
    assert.ok(Math.abs(o.centro.x - (o.esquerdo.x + o.direito.x) / 2) < 2e-4);
  });

  it('produz um arquivo válido para o contrato', () => {
    const b = brutas(30, (i) => (i >= 10 && i < 20 ? null : medida(0.5 + i * 0.002, 0.4)));
    assert.deepEqual(validarRosto(arquivo(montarAmostras(b, { fps: 30 }))), []);
  });
});

describe('zonas proibidas', () => {
  it('expandem a caixa do rosto (mais para cima, por causa do cabelo)', () => {
    const m = medida(0.5, 0.4, 0.3);
    const z = derivarZonas(m);
    const rosto = z.rosto!;
    assert.ok(rosto.x < m.caixa.x && rosto.x + rosto.w > m.caixa.x + m.caixa.w);
    const acima = m.caixa.y - rosto.y;
    const abaixo = rosto.y + rosto.h - (m.caixa.y + m.caixa.h);
    assert.ok(acima > abaixo, `topo ${acima} vs base ${abaixo}`);
    assert.ok(Math.abs(acima - m.caixa.h * MARGENS_ZONAS.rosto.topo) < 1e-4);
    assert.ok(z.olhos!.x < m.caixaOlhos.x && z.olhos!.w > m.caixaOlhos.w);
    assert.ok(z.boca!.y < m.caixaBoca.y && z.boca!.h > m.caixaBoca.h);
  });

  it('ficam dentro do quadro', () => {
    const z = derivarZonas(medida(0.05, 0.05, 0.3));
    for (const c of [z.rosto, z.olhos, z.boca]) {
      assert.ok(c, 'a zona ainda tem área dentro do quadro');
      assert.ok(c.x >= 0 && c.y >= 0 && c.x + c.w <= 1 && c.y + c.h <= 1, JSON.stringify(c));
    }
  });

  it('limitarCaixa corta no quadro e devolve null sem área', () => {
    assert.deepEqual(limitarCaixa({ x: -0.1, y: 0.9, w: 0.3, h: 0.2 }), { x: 0, y: 0.9, w: 0.2, h: 0.1 });
    assert.equal(limitarCaixa({ x: 0.2, y: 1.02, w: 0.3, h: 0.05 }), null);
    assert.equal(limitarCaixa({ x: -0.5, y: 0.2, w: 0.3, h: 0.1 }), null);
    const c = limitarCaixa({ x: 0.33333333, y: 0.66666666, w: 0.66666667, h: 0.33333334 })!;
    assert.ok(c.x + c.w <= 1 && c.y + c.h <= 1, JSON.stringify(c));
  });

  it('rosto na borda de baixo: a boca sai do quadro e vira null, e o arquivo continua válido', () => {
    // Malha cortada pela borda (o caso das amostras t = 1,3 e 1,4 s do clipe-01 do corpus).
    const b = brutas(6, (i) => medida(0.5, 0.93 + i * 0.01, 0.3));
    const a = montarAmostras(b, { fps: 30, parametros: { minCutoff: 1000, beta: 0, dCutoff: 1 } });
    const ultima = a.at(-1)!;
    assert.equal(ultima.detectado, true);
    assert.equal(ultima.zonas!.boca, null, JSON.stringify(ultima.zonas));
    assert.ok(ultima.zonas!.rosto, 'a zona do rosto ainda pega a parte de dentro');
    for (const s of a) {
      for (const c of [s.caixa, s.zonas!.rosto, s.zonas!.olhos, s.zonas!.boca]) {
        if (c) assert.ok(c.x >= 0 && c.y >= 0 && c.y <= 1 && c.x + c.w <= 1 && c.y + c.h <= 1, JSON.stringify(c));
      }
    }
    assert.deepEqual(validarRosto(arquivo(a)), []);
    assert.ok(rostoEm(arquivo(a), 0.45), 'a consulta no tempo aceita zona null');
  });

  it('rosto no canto de cima à esquerda: zonas cortadas, nenhuma coordenada negativa', () => {
    const a = montarAmostras(brutas(4, () => medida(0.02, 0.01, 0.3)), { fps: 30 });
    assert.deepEqual(validarRosto(arquivo(a)), []);
    assert.equal(a[0]!.zonas!.rosto!.x, 0);
    assert.equal(a[0]!.zonas!.rosto!.y, 0);
  });

  it('o validador recusa zona fora do quadro ou sem área', () => {
    const r = arquivo(montarAmostras(brutas(3, () => medida(0.5, 0.4)), { fps: 30 }));
    r.amostras[0]!.zonas!.boca = { x: 0.4, y: 1.0247, w: 0.2, h: 0 };
    r.amostras[1]!.zonas!.olhos = { x: 0.4, y: 0.5, w: 0.2, h: 0 };
    const caminhos = validarRosto(r).map((p) => p.caminho);
    assert.deepEqual(caminhos, ['amostras[0].zonas.boca', 'amostras[1].zonas.olhos']);
  });
});

describe('rosto.json real do corpus', () => {
  const pasta = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06', 'rastreamento');
  for (const clipe of ['clipe-01', 'clipe-02', 'clipe-03']) {
    const arquivoReal = join(pasta, `${clipe}.rosto.json`);
    it(`${clipe} passa em lerRosto`, { skip: existsSync(arquivoReal) ? false : `sem ${arquivoReal} (rode seueditor rastrear no corpus)` }, () => {
      const r = lerRosto(arquivoReal);
      assert.equal(r.clipe, clipe);
      assert.ok(r.amostras.length > 100);
    });
  }
});

describe('consulta no tempo (rostoEm / amostraEm)', () => {
  const b = brutas(10, (i) => (i >= 6 ? null : medida(0.4 + i * 0.01, 0.4)));
  const r = arquivo(montarAmostras(b, { fps: 30, parametros: { minCutoff: 1000, beta: 0, dCutoff: 1 } }));

  it('interpola linearmente entre amostras', () => {
    const p = r.amostras[1]!.olhos!.centro.x;
    const q = r.amostras[2]!.olhos!.centro.x;
    const m = rostoEm(r, 0.15)!;
    assert.ok(Math.abs(m.olhos!.centro.x - (p + q) / 2) < 1e-6);
    assert.equal(m.t, 0.15);
    assert.equal(m.detectado, true);
  });

  it('no instante exato devolve a amostra', () => {
    assert.deepEqual(rostoEm(r, 0.3)!.caixa, r.amostras[3]!.caixa);
  });

  it('fora do intervalo usa a ponta', () => {
    assert.deepEqual(rostoEm(r, -1)!.caixa, r.amostras[0]!.caixa);
    assert.equal(rostoEm(r, 99), null);
  });

  it('na borda de um trecho sem rosto vale a vizinha mais próxima', () => {
    assert.ok(rostoEm(r, 0.52));
    assert.equal(rostoEm(r, 0.58), null);
    assert.equal(amostraEm(r, 0.58)!.detectado, false);
    assert.equal(rostoEm(r, 0.75), null);
  });

  it('sem amostras devolve null', () => {
    assert.equal(rostoEm({ amostras: [] }, 1), null);
  });
});

// ------------------------------------------------------------ formato

describe('formato do rosto.json', () => {
  const valido = () => arquivo(montarAmostras(brutas(5, (i) => (i === 4 ? null : medida(0.5, 0.4))), { fps: 30 }));

  it('aceita o que montarAmostras produz', () => {
    assert.deepEqual(validarRosto(valido()), []);
  });

  it('acusa tempos fora de ordem, campos faltando e coordenadas fora do quadro', () => {
    const r = valido();
    r.amostras[2]!.t = 0;
    r.amostras[1]!.caixa = { x: 0.9, y: 0.1, w: 0.5, h: 0.1 };
    r.amostras[3]!.olhos = null;
    (r.amostras[4] as { caixa: unknown }).caixa = { x: 0, y: 0, w: 0.1, h: 0.1 };
    const caminhos = validarRosto(r).map((p) => p.caminho);
    assert.ok(caminhos.includes('amostras[2].t'), caminhos.join());
    assert.ok(caminhos.includes('amostras[1].caixa'), caminhos.join());
    assert.ok(caminhos.includes('amostras[3].olhos.esquerdo'), caminhos.join());
    assert.ok(caminhos.includes('amostras[4].caixa'), caminhos.join());
  });

  it('acusa versão errada e lista ausente', () => {
    assert.deepEqual(
      validarRosto({ versao: 2, quadro: { largura: 1, altura: 1 }, duracao_s: 1, amostragem_hz: 10 }).map((p) => p.caminho),
      ['versao', 'amostras'],
    );
  });

  it('lerRosto lança rosto-invalido com os problemas', () => {
    const pasta = mkdtempSync(join(tmpdir(), 'seueditor-rosto-'));
    try {
      const ok = join(pasta, 'ok.json');
      writeFileSync(ok, JSON.stringify(valido()));
      assert.equal(lerRosto(ok).amostras.length, 5);
      const ruim = join(pasta, 'ruim.json');
      writeFileSync(ruim, '{"versao":1}');
      assert.throws(() => lerRosto(ruim), (e: { codigo?: string }) => e.codigo === 'rosto-invalido');
      const quebrado = join(pasta, 'quebrado.json');
      writeFileSync(quebrado, '{');
      assert.throws(() => lerRosto(quebrado), (e: { codigo?: string }) => e.codigo === 'rosto-invalido');
    } finally {
      rmSync(pasta, { recursive: true, force: true });
    }
  });
});

// ------------------------------------------------------------ máscara e debug

/** Mesmo RLE da página (`rastreamento/rastreador.js`). */
function rle(bytes: Uint8Array): Uint8Array {
  const saida: number[] = [];
  let i = 0;
  while (i < bytes.length) {
    const v = bytes[i]!;
    let k = 1;
    while (k < 255 && i + k < bytes.length && bytes[i + k] === v) k += 1;
    saida.push(v, k);
    i += k;
  }
  return Uint8Array.from(saida);
}

describe('RLE da máscara', () => {
  it('decodifica quadros inteiros, inclusive partidos entre dois POSTs', () => {
    const pixels = 600;
    const q1 = new Uint8Array(pixels).map((_, i) => (i < 300 ? 0 : i < 310 ? i - 300 : 255));
    const q2 = new Uint8Array(pixels).fill(128);
    const tudo = Uint8Array.from([...rle(q1), ...rle(q2)]);
    const corte = 6; // no meio do 1º quadro (par de bytes)
    const a = decodificarRle(tudo.subarray(0, corte), pixels);
    assert.equal(a.quadros.length, 0);
    const b = decodificarRle(tudo.subarray(corte), pixels, a.estado);
    assert.equal(b.quadros.length, 2);
    assert.deepEqual([...b.quadros[0]!], [...q1]);
    assert.deepEqual([...b.quadros[1]!], [...q2]);
    assert.equal(b.estado.pos, 0);
  });

  it('recusa RLE corrompido', () => {
    assert.throws(() => decodificarRle(Uint8Array.from([1, 2, 3]), 10));
    assert.throws(() => decodificarRle(Uint8Array.from([1, 0]), 10));
  });

  it('o filtro do ffmpeg amplia, aplica o limiar suave e sai em yuv420p de faixa cheia', () => {
    const f = filtroMascara(1080, 1920);
    assert.match(f, /^scale=1080:1920:flags=bicubic,lut=/);
    assert.match(f, /out_range=full/);
    assert.match(f, /format=yuv420p$/);
  });

  it('o render de debug posiciona as caixas em cada quadro', () => {
    const r = arquivo(montarAmostras(brutas(4, (i) => (i < 2 ? medida(0.5, 0.4) : null)), { fps: 30 }));
    const linhas = comandosDebug(r, 540, 960).trim().split('\n');
    assert.equal(linhas.length, r.quadros);
    assert.match(linhas[0]!, /^0\.0000 drawbox@pc x -100, .*drawbox@cx x \d+/);
    assert.match(linhas.at(-1)!, /drawbox@cx x -100/);
    assert.ok(linhas.every((l) => l.endsWith(';')));
  });
});

// ------------------------------------------------------------ integração

describe('rastreamento no Chrome do motor (integração)', { skip: PULAR }, () => {
  let pasta: string;
  before(() => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-rastrear-'));
  });
  after(() => rmSync(pasta, { recursive: true, force: true }));

  it('vídeo sintético sem rosto: roda, marca detectado:false e grava a máscara com os mesmos quadros', async () => {
    const ffmpeg = join(pastaMotor(), 'runtime', 'ffmpeg', 'ffmpeg');
    const video = join(pasta, 'sintetico.mp4');
    const g = spawnSync(
      ffmpeg,
      ['-v', 'error', '-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-g', '30', video],
      { encoding: 'utf8', env: { PATH: '' } },
    );
    assert.equal(g.status, 0, g.stderr);
    const mascara = join(pasta, 'sintetico.mascara.mp4');
    const r = await rastrearVideo(video, { pastaTrabalho: join(pasta, 'trabalho'), destinoMascara: mascara, clipe: 'clipe-01' });
    assert.equal(r.quadros, 60);
    assert.equal(r.rosto.amostras.length, 20);
    assert.deepEqual(validarRosto(r.rosto), []);
    assert.ok(r.rosto.amostras.every((a) => a.detectado === false && a.caixa === null));
    assert.equal(r.rosto.resumo.fracaoComRosto, 0);
    assert.equal(r.rosto.modelo.delegate, 'CPU');
    assert.equal(existsSync(join(pasta, 'trabalho', 'quadros')), false, 'os quadros temporários devem ser apagados');
    const ffprobe = join(pastaMotor(), 'runtime', 'ffmpeg', 'ffprobe');
    const p = spawnSync(
      ffprobe,
      ['-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=width,height,nb_read_frames,color_range,r_frame_rate', '-of', 'json', mascara],
      { encoding: 'utf8', env: { PATH: '' } },
    );
    const s = (JSON.parse(p.stdout) as { streams: Record<string, unknown>[] }).streams[0]!;
    assert.equal(s.width, 1080);
    assert.equal(s.height, 1920);
    assert.equal(s.nb_read_frames, '60');
    assert.equal(s.color_range, 'pc');
    assert.equal(s.r_frame_rate, '30/1');
  });
});
