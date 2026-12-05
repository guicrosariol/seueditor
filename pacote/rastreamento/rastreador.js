// Rastreamento de rosto e máscara da pessoa no Chrome headless do motor (T09, D18).
//
// Carregado por `pagina.html`, servido por um servidor HTTP local efêmero
// (`scripts/rastreador.ts`): o JS e o WASM do `@mediapipe/tasks-vision` vêm de
// `/mp/`, os modelos de `/modelos/` e os quadros do vídeo (JPEG 540×960,
// extraídos pelo ffmpeg do motor) de `/quadros/<n>.jpg`. Nada vem da rede.
//
// API (chamada pelo Puppeteer):
//   rastreador.iniciar({ delegate })            carrega os modelos ('CPU' ou 'GPU')
//   rastreador.rosto(quadros, fps)              Face Landmarker + detector nos quadros pedidos
//   rastreador.mascara(inicio, fim, fps, final) Selfie Segmenter nos quadros [inicio, fim)
//
// O rosto devolve medidas já reduzidas (caixa, olhos, pontos, rotação), em
// coordenadas normalizadas 0–1 do quadro. A máscara é suavizada no tempo
// ([1, 2, 1]/4, centrada: atraso de um quadro) e no espaço (box blur 3×3 duas
// vezes), reduzida para 270×480 e enviada por POST para `/mascara` em RLE
// (pares [valor 0–255, repetições 1–255]; ~20× menor: o corpo de cada POST
// passa pelo protocolo de depuração do Puppeteer, que é lento); o limiar suave
// e a ampliação para 1080×1920 ficam com o ffmpeg.

import { FaceDetector, FaceLandmarker, FilesetResolver, ImageSegmenter } from '/mp/vision_bundle.mjs';

const LARGURA_MASCARA = 270;
const ALTURA_MASCARA = 480;

// Índices da malha de 478 pontos do Face Landmarker.
const OLHO_A = [33, 133, 159, 145]; // olho direito da pessoa (à esquerda na imagem quando de frente)
const OLHO_B = [362, 263, 386, 374];
const CONTORNO_OLHOS = [33, 133, 159, 145, 160, 158, 153, 144, 362, 263, 386, 374, 385, 387, 380, 373, 70, 63, 105, 66, 107, 300, 293, 334, 296, 336];
const CONTORNO_BOCA = [61, 291, 0, 17, 13, 14, 37, 267, 84, 314, 40, 270, 91, 321];
const NARIZ = 1;
const QUEIXO = 152;
const TESTA = 10;
const LABIO_SUP = 13;
const LABIO_INF = 14;

let rostoTask = null;
let detectorTask = null;
let mascaraTask = null;

async function quadro(n) {
  const resposta = await fetch(`/quadros/${n}.jpg`);
  if (!resposta.ok) throw new Error(`quadro ${n} ausente (${resposta.status})`);
  return await createImageBitmap(await resposta.blob());
}

function media(pontos, indices) {
  let x = 0;
  let y = 0;
  for (const i of indices) {
    x += pontos[i].x;
    y += pontos[i].y;
  }
  return { x: x / indices.length, y: y / indices.length };
}

function caixaDe(pontos, indices) {
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  for (const i of indices ?? pontos.keys()) {
    const p = pontos[i];
    if (p.x < x0) x0 = p.x;
    if (p.y < y0) y0 = p.y;
    if (p.x > x1) x1 = p.x;
    if (p.y > y1) y1 = p.y;
  }
  return { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
}

function iou(a, b) {
  const x0 = Math.max(a.x, b.x);
  const y0 = Math.max(a.y, b.y);
  const x1 = Math.min(a.x + a.w, b.x + b.w);
  const y1 = Math.min(a.y + a.h, b.y + b.h);
  const inter = Math.max(0, x1 - x0) * Math.max(0, y1 - y0);
  const uniao = a.w * a.h + b.w * b.h - inter;
  return uniao > 0 ? inter / uniao : 0;
}

// Ângulos (graus) da matriz de transformação facial (4×4, espaço da câmera
// estilo OpenGL: x para a direita, y para cima, z para o observador).
// Convenção de saída (imagem não espelhada):
//   yaw   > 0: rosto virado para a direita da imagem
//   pitch > 0: rosto virado para cima
//   roll  > 0: cabeça inclinada no sentido horário na imagem
function angulos(matriz) {
  if (!matriz || !matriz.data || matriz.data.length !== 16) return null;
  const d = matriz.data;
  // A translação mora em 12..14 (coluna-major) ou em 3, 7, 11 (linha-major).
  const colunaMajor = Math.abs(d[14]) >= Math.abs(d[11]);
  const r = (l, c) => (colunaMajor ? d[c * 4 + l] : d[l * 4 + c]);
  const graus = 180 / Math.PI;
  const yaw = Math.asin(Math.max(-1, Math.min(1, r(0, 2)))) * graus;
  const pitch = Math.atan2(r(1, 2), r(2, 2)) * graus; // conferido no corpus: > 0 com o nariz subindo em direção aos olhos
  const roll = Math.atan2(-r(1, 0), r(0, 0)) * graus;
  return { yaw, pitch, roll };
}

function medidasRosto(pontos, matriz) {
  const a = media(pontos, OLHO_A);
  const b = media(pontos, OLHO_B);
  const [esquerdo, direito] = a.x <= b.x ? [a, b] : [b, a];
  const boca = {
    x: (pontos[LABIO_SUP].x + pontos[LABIO_INF].x) / 2,
    y: (pontos[LABIO_SUP].y + pontos[LABIO_INF].y) / 2,
  };
  const p = (i) => ({ x: pontos[i].x, y: pontos[i].y });
  let rotacao = angulos(matriz);
  if (!rotacao) {
    rotacao = { yaw: 0, pitch: 0, roll: (Math.atan2(direito.y - esquerdo.y, direito.x - esquerdo.x) * 180) / Math.PI };
  }
  return {
    caixa: caixaDe(pontos),
    olhoEsquerdo: esquerdo,
    olhoDireito: direito,
    nariz: p(NARIZ),
    boca,
    queixo: p(QUEIXO),
    testa: p(TESTA),
    caixaOlhos: caixaDe(pontos, CONTORNO_OLHOS),
    caixaBoca: caixaDe(pontos, CONTORNO_BOCA),
    rotacao,
  };
}

async function iniciar(opcoes = {}) {
  const delegate = opcoes.delegate === 'GPU' ? 'GPU' : 'CPU';
  const arquivos = await FilesetResolver.forVisionTasks('/mp/wasm');
  rostoTask = await FaceLandmarker.createFromOptions(arquivos, {
    baseOptions: { modelAssetPath: '/modelos/face_landmarker.task', delegate },
    runningMode: 'VIDEO',
    numFaces: 1,
    minFaceDetectionConfidence: 0.5,
    minFacePresenceConfidence: 0.5,
    minTrackingConfidence: 0.5,
    outputFacialTransformationMatrixes: true,
  });
  detectorTask = await FaceDetector.createFromOptions(arquivos, {
    baseOptions: { modelAssetPath: '/modelos/blaze_face_short_range.tflite', delegate },
    runningMode: 'VIDEO',
    minDetectionConfidence: 0.3,
  });
  mascaraTask = await ImageSegmenter.createFromOptions(arquivos, {
    baseOptions: { modelAssetPath: '/modelos/selfie_segmenter.tflite', delegate },
    runningMode: 'VIDEO',
    outputConfidenceMasks: true,
    outputCategoryMask: false,
  });
  return { delegate };
}

// Rosto nos quadros pedidos (índices do vídeo, em ordem crescente).
async function rosto(quadros, fps) {
  const saida = [];
  for (const n of quadros) {
    const imagem = await quadro(n);
    try {
      const tempoMs = Math.round((n * 1000) / fps);
      const r = rostoTask.detectForVideo(imagem, tempoMs);
      const pontos = r.faceLandmarks[0];
      if (!pontos || pontos.length < 468) {
        saida.push({ quadro: n, rosto: null });
        continue;
      }
      const m = medidasRosto(pontos, r.facialTransformationMatrixes?.[0]);
      // Confiança: score do BlazeFace (o Face Landmarker não expõe a dele) na
      // detecção que mais se sobrepõe à caixa da malha.
      const d = detectorTask.detectForVideo(imagem, tempoMs);
      let confianca = null;
      let melhor = 0;
      for (const det of d.detections) {
        const bb = det.boundingBox;
        if (!bb) continue;
        const caixa = {
          x: bb.originX / imagem.width,
          y: bb.originY / imagem.height,
          w: bb.width / imagem.width,
          h: bb.height / imagem.height,
        };
        const sobreposicao = iou(caixa, m.caixa);
        if (sobreposicao > melhor && sobreposicao > 0.2) {
          melhor = sobreposicao;
          confianca = det.categories[0]?.score ?? null;
        }
      }
      saida.push({ quadro: n, rosto: { ...m, confianca } });
    } finally {
      imagem.close();
    }
  }
  return saida;
}

// ------------------------------------------------------------ máscara

let anterior = null; // confiança reduzida do quadro n-1
let atual = null; // quadro n (ainda não emitido)
let proximoEmitir = 0;

function reduzir(conf, largura, altura) {
  // Média em blocos (área) para LARGURA_MASCARA × ALTURA_MASCARA.
  const saida = new Float32Array(LARGURA_MASCARA * ALTURA_MASCARA);
  const fx = largura / LARGURA_MASCARA;
  const fy = altura / ALTURA_MASCARA;
  for (let y = 0; y < ALTURA_MASCARA; y += 1) {
    const y0 = Math.floor(y * fy);
    const y1 = Math.max(y0 + 1, Math.floor((y + 1) * fy));
    for (let x = 0; x < LARGURA_MASCARA; x += 1) {
      const x0 = Math.floor(x * fx);
      const x1 = Math.max(x0 + 1, Math.floor((x + 1) * fx));
      let soma = 0;
      for (let yy = y0; yy < y1; yy += 1) {
        const linha = yy * largura;
        for (let xx = x0; xx < x1; xx += 1) soma += conf[linha + xx];
      }
      saida[y * LARGURA_MASCARA + x] = soma / ((y1 - y0) * (x1 - x0));
    }
  }
  return saida;
}

function boxBlur(entrada) {
  const w = LARGURA_MASCARA;
  const h = ALTURA_MASCARA;
  const tmp = new Float32Array(w * h);
  const saida = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) {
    for (let x = 0; x < w; x += 1) {
      const a = entrada[y * w + Math.max(0, x - 1)];
      const b = entrada[y * w + x];
      const c = entrada[y * w + Math.min(w - 1, x + 1)];
      tmp[y * w + x] = (a + b + c) / 3;
    }
  }
  for (let y = 0; y < h; y += 1) {
    const ya = Math.max(0, y - 1) * w;
    const yc = Math.min(h - 1, y + 1) * w;
    for (let x = 0; x < w; x += 1) saida[y * w + x] = (tmp[ya + x] + tmp[y * w + x] + tmp[yc + x]) / 3;
  }
  return saida;
}

// Emite o quadro `atual` com a média temporal [1, 2, 1]/4 e devolve bytes + caixa da pessoa.
function emitir(antes, meio, depois) {
  const n = meio.length;
  const mistura = new Float32Array(n);
  for (let i = 0; i < n; i += 1) mistura[i] = (antes[i] + 2 * meio[i] + depois[i]) / 4;
  const suave = boxBlur(boxBlur(mistura));
  const bytes = new Uint8Array(n);
  let x0 = Infinity;
  let y0 = Infinity;
  let x1 = -Infinity;
  let y1 = -Infinity;
  let area = 0;
  for (let i = 0; i < n; i += 1) {
    const v = suave[i];
    bytes[i] = v <= 0 ? 0 : v >= 1 ? 255 : Math.round(v * 255);
    if (v >= 0.5) {
      area += 1;
      const x = i % LARGURA_MASCARA;
      const y = (i - x) / LARGURA_MASCARA;
      if (x < x0) x0 = x;
      if (x > x1) x1 = x;
      if (y < y0) y0 = y;
      if (y > y1) y1 = y;
    }
  }
  // Menos de 0,5% do quadro: sem pessoa.
  const pessoa =
    area >= n * 0.005
      ? {
          x: x0 / LARGURA_MASCARA,
          y: y0 / ALTURA_MASCARA,
          w: (x1 + 1 - x0) / LARGURA_MASCARA,
          h: (y1 + 1 - y0) / ALTURA_MASCARA,
          area: area / n,
        }
      : null;
  return { bytes, pessoa };
}

// RLE de um quadro: pares [valor, repetições], com repetições ≤ 255.
function rle(bytes) {
  const saida = new Uint8Array(bytes.length * 2);
  let n = 0;
  let i = 0;
  while (i < bytes.length) {
    const v = bytes[i];
    let k = 1;
    while (k < 255 && i + k < bytes.length && bytes[i + k] === v) k += 1;
    saida[n++] = v;
    saida[n++] = k;
    i += k;
  }
  return saida.subarray(0, n);
}

async function enviar(blocos) {
  if (!blocos.length) return;
  const total = blocos.reduce((s, b) => s + b.length, 0);
  const corpo = new Uint8Array(total);
  let pos = 0;
  for (const b of blocos) {
    corpo.set(b, pos);
    pos += b.length;
  }
  const r = await fetch('/mascara', { method: 'POST', body: corpo });
  if (!r.ok) throw new Error(`o servidor recusou a máscara (${r.status})`);
}

// Quadros [inicio, fim). Com `final`, emite também o último quadro pendente.
async function mascara(inicio, fim, fps, final) {
  if (inicio === 0) {
    anterior = null;
    atual = null;
    proximoEmitir = 0;
  }
  const pessoas = [];
  const blocos = [];
  for (let n = inicio; n < fim; n += 1) {
    const imagem = await quadro(n);
    let reduzida;
    try {
      const r = mascaraTask.segmentForVideo(imagem, Math.round((n * 1000) / fps));
      const m = r.confidenceMasks[0];
      reduzida = reduzir(m.getAsFloat32Array(), m.width, m.height);
      r.close();
    } finally {
      imagem.close();
    }
    if (atual) {
      const e = emitir(anterior ?? atual, atual, reduzida);
      blocos.push(rle(e.bytes));
      pessoas.push({ quadro: proximoEmitir, pessoa: e.pessoa });
      proximoEmitir += 1;
    }
    anterior = atual;
    atual = reduzida;
    if (blocos.length >= 15) await enviar(blocos.splice(0));
  }
  if (final && atual) {
    const e = emitir(anterior ?? atual, atual, atual);
    blocos.push(rle(e.bytes));
    pessoas.push({ quadro: proximoEmitir, pessoa: e.pessoa });
    proximoEmitir += 1;
    anterior = null;
    atual = null;
  }
  await enviar(blocos);
  return pessoas;
}

window.rastreador = { iniciar, rosto, mascara, LARGURA_MASCARA, ALTURA_MASCARA };
window.rastreadorPronto = true;
