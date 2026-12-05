// Detector de transiente para os testes e as evidências do T17: acha, perto de
// um instante esperado, o começo do ataque mais forte no áudio (usado para
// conferir que o SFX caiu no pico declarado do bloco).
//
// Método: soma dos canais → primeira diferença (realça os agudos do ataque) →
// energia em blocos de 1 ms (dB) → força do ataque = energia do bloco menos a
// média dos 10 blocos anteriores. O transiente é o bloco de maior força na
// janela; a força (dB) diz quão nítido ele é.

export type Transiente = { t: number; forcaDb: number };

const BLOCO_S = 0.001;
const HISTORICO = 10;

/** `pcm` estéreo intercalado (ou mono com `canais = 1`). */
export function detectarTransiente(pcm: Float32Array, taxa: number, esperadoS: number, janelaS = 0.1, canais = 2): Transiente {
  const n = pcm.length / canais;
  const bloco = Math.round(BLOCO_S * taxa);
  const ini = Math.max(1, Math.round((esperadoS - janelaS) * taxa) - bloco * (HISTORICO + 1));
  const fim = Math.min(n, Math.round((esperadoS + janelaS) * taxa) + bloco);
  const nb = Math.floor((fim - ini) / bloco);
  const energia = new Float64Array(nb);
  let anterior = 0;
  for (let c = 0; c < canais; c++) anterior += pcm[(ini - 1) * canais + c]!;
  for (let b = 0; b < nb; b++) {
    let s = 0;
    for (let j = 0; j < bloco; j++) {
      const i = ini + b * bloco + j;
      let x = 0;
      for (let c = 0; c < canais; c++) x += pcm[i * canais + c]!;
      const d = x - anterior;
      anterior = x;
      s += d * d;
    }
    energia[b] = 10 * Math.log10(s / bloco + 1e-12);
  }
  let melhor: Transiente = { t: esperadoS, forcaDb: -Infinity };
  for (let b = HISTORICO; b < nb; b++) {
    const t = (ini + b * bloco) / taxa;
    if (Math.abs(t - esperadoS) > janelaS) continue;
    let m = 0;
    for (let k = b - HISTORICO; k < b; k++) m += energia[k]!;
    const forca = energia[b]! - m / HISTORICO;
    if (forca > melhor.forcaDb) melhor = { t, forcaDb: forca };
  }
  return { t: Number(melhor.t.toFixed(4)), forcaDb: Number(melhor.forcaDb.toFixed(1)) };
}

/** Lê um WAV PCM (s16 ou float 32) como Float32Array intercalado. */
export function lerWav(buf: Buffer): { pcm: Float32Array; taxa: number; canais: number } {
  let o = 12;
  let fmt = 1;
  let canais = 2;
  let taxa = 48000;
  let bits = 16;
  while (o + 8 <= buf.length) {
    const id = buf.toString('ascii', o, o + 4);
    const tam = buf.readUInt32LE(o + 4);
    if (id === 'fmt ') {
      fmt = buf.readUInt16LE(o + 8);
      canais = buf.readUInt16LE(o + 10);
      taxa = buf.readUInt32LE(o + 12);
      bits = buf.readUInt16LE(o + 22);
      if (fmt === 0xfffe) fmt = buf.readUInt16LE(o + 32);
    } else if (id === 'data') {
      const dados = buf.subarray(o + 8, o + 8 + Math.min(tam, buf.length - o - 8));
      const pcm = new Float32Array(Math.floor(dados.length / (bits / 8)));
      for (let i = 0; i < pcm.length; i++) pcm[i] = fmt === 3 ? dados.readFloatLE(i * 4) : dados.readInt16LE(i * 2) / 32768;
      return { pcm, taxa, canais };
    }
    o += 8 + tam + (tam % 2);
  }
  throw new Error('WAV sem bloco de dados');
}

export type Localizacao = { t: number; correlacao: number };

/**
 * Acha o SFX conhecido no áudio final por correlação normalizada: o modelo é
 * o trecho do arquivo do SFX em volta do transiente (5 ms antes a 25 ms
 * depois de `picoS`), procurado a até `janelaS` do instante esperado. Devolve
 * onde o transiente caiu e a correlação (1 = idêntico). Funciona mesmo com a
 * voz por cima, onde o detector de ataque pega a sílaba mais forte.
 */
export function localizarSfx(final: Float32Array, taxa: number, sfx: Float32Array, picoS: number, esperadoS: number, janelaS = 0.1, canais = 2): Localizacao {
  const mono = (pcm: Float32Array, i: number) => {
    let x = 0;
    for (let c = 0; c < canais; c++) x += pcm[i * canais + c] ?? 0;
    return x;
  };
  const antes = Math.round(0.005 * taxa);
  const m = Math.round(0.03 * taxa);
  const p0 = Math.round(picoS * taxa) - antes;
  const modelo = new Float64Array(m);
  let em = 0;
  for (let k = 0; k < m; k++) {
    const i = p0 + k;
    modelo[k] = i >= 0 && i < sfx.length / canais ? mono(sfx, i) : 0;
    em += modelo[k]! ** 2;
  }
  const n = final.length / canais;
  const centro = Math.round(esperadoS * taxa) - antes;
  const w = Math.round(janelaS * taxa);
  let melhor: Localizacao = { t: esperadoS, correlacao: -1 };
  for (let p = Math.max(0, centro - w); p <= Math.min(n - m, centro + w); p++) {
    let soma = 0;
    let ex = 0;
    for (let k = 0; k < m; k++) {
      const x = mono(final, p + k);
      soma += x * modelo[k]!;
      ex += x * x;
    }
    const c = soma / Math.sqrt(ex * em + 1e-20);
    if (c > melhor.correlacao) melhor = { t: (p + antes) / taxa, correlacao: c };
  }
  return { t: Number(melhor.t.toFixed(5)), correlacao: Number(melhor.correlacao.toFixed(3)) };
}
