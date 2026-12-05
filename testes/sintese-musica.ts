// Faixas sintéticas para os testes do T11 (sem baixar música: a lista do
// acervo depende da aprovação do dono, no T12).
//
// Cada faixa tem BPM e drop conhecidos: uma intro baixa (chimbal fraco e
// pad), opcionalmente uma subida (ruído crescente) e, no drop, bumbo, caixa,
// baixo e pad mais alto. Há ruído de fundo, variação de intensidade e de
// tempo (±4 ms) com semente fixa. Casos difíceis: swing leve, acentos fortes
// no contratempo e uma faixa sem bateria (só acordes de pad em tempos
// irregulares), que deve sair com baixa confiança.
//
// `sintetizar()` devolve PCM estéreo float; `escreverWav()` grava um WAV
// 16 bits. A codificação para mp3/m4a/mp4 é feita com o ffmpeg do motor.

import { writeFileSync } from 'node:fs';

export const TAXA_SINTESE = 44100;

export type EstiloRitmo = 'reto' | 'swing' | 'contratempo' | 'quatro' | 'sem-bateria';

export type Receita = {
  nome: string;
  bpm: number;
  duracaoS: number;
  /** Instante do drop (s). Na faixa sem bateria, o maior aumento de energia. */
  dropS: number;
  ritmo: EstiloRitmo;
  /** Subida de ruído nos N segundos antes do drop. */
  subidaS?: number;
  /** Pausa (quase silêncio) nos N segundos antes do drop. */
  pausaS?: number;
  semente: number;
};

/** PRNG determinístico (mulberry32). */
function prng(semente: number): () => number {
  let a = semente >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function sintetizar(r: Receita): { esquerda: Float32Array; direita: Float32Array } {
  const sr = TAXA_SINTESE;
  const n = Math.round(r.duracaoS * sr);
  const L = new Float32Array(n);
  const R = new Float32Array(n);
  const rnd = prng(r.semente);
  const ruido = () => rnd() * 2 - 1;
  const somar = (t0: number, dur: number, amp: number, pan: number, f: (t: number) => number) => {
    const a = Math.max(0, Math.round(t0 * sr));
    const b = Math.min(n, Math.round((t0 + dur) * sr));
    const gl = amp * (1 - Math.max(0, pan));
    const gr = amp * (1 + Math.min(0, pan));
    for (let i = a; i < b; i++) {
      const v = f((i - a) / sr);
      L[i] = L[i]! + v * gl;
      R[i] = R[i]! + v * gr;
    }
  };
  const jit = () => (rnd() - 0.5) * 0.008;
  const vel = (base: number) => base * (0.8 + 0.4 * rnd());

  const bumbo = (t: number, amp: number) =>
    somar(t + jit(), 0.35, vel(amp), 0, (x) => {
      const fase = 2 * Math.PI * (45 * x + (75 / 18) * (1 - Math.exp(-18 * x)));
      return Math.sin(fase) * Math.exp(-x * 9);
    });
  const caixa = (t: number, amp: number) =>
    somar(t + jit(), 0.2, vel(amp), 0.1, (x) => (0.7 * ruido() + 0.3 * Math.sin(2 * Math.PI * 190 * x)) * Math.exp(-x * 22));
  let ultimoRuido = 0;
  const chimbal = (t: number, amp: number) =>
    somar(t + jit(), 0.05, vel(amp), -0.3, (x) => {
      const v = ruido();
      const hp = v - ultimoRuido;
      ultimoRuido = v;
      return hp * Math.exp(-x * 90);
    });
  const acorde = (t: number, dur: number, amp: number, freqs: number[], ataque = 0.02, decaimento = 0.25) =>
    somar(t, dur, amp, 0, (x) => {
      const env = Math.min(1, x / ataque) * Math.exp(-x * decaimento) * Math.min(1, (dur - x) / 0.05);
      let s = 0;
      for (const f of freqs) s += Math.sin(2 * Math.PI * f * x) + 0.3 * Math.sin(4 * Math.PI * f * x);
      return (s / freqs.length) * env;
    });
  const baixo = (t: number, dur: number, amp: number, f: number) =>
    somar(t + jit(), dur, vel(amp), 0, (x) => Math.sin(2 * Math.PI * f * x) * Math.exp(-x * 4) * Math.min(1, (dur - x) / 0.02));

  const acordes = [
    [220, 277.2, 329.6],
    [196, 246.9, 293.7],
    [174.6, 220, 261.6],
    [164.8, 207.7, 246.9],
  ];

  // Ruído de fundo (−46 dBFS aprox.).
  for (let i = 0; i < n; i++) {
    const v = ruido() * 0.005;
    L[i] = L[i]! + v;
    R[i] = R[i]! + ruido() * 0.005;
  }

  if (r.ritmo === 'sem-bateria') {
    // Acordes longos com ataque lento, em durações irregulares; mais cheio depois do "drop".
    let t = 0;
    let k = 0;
    const duracoes = [3.7, 2.9, 4.6, 3.3, 5.1, 2.6, 4.2];
    while (t < r.duracaoS) {
      const d = duracoes[k % duracoes.length]!;
      const forte = t >= r.dropS;
      acorde(t, d + 0.4, forte ? 0.32 : 0.1, acordes[k % 4]!, 0.6);
      if (forte) acorde(t, d + 0.4, 0.12, acordes[k % 4]!.map((f) => f / 2), 0.9);
      t += d;
      k++;
    }
    return { esquerda: L, direita: R };
  }

  const tempo = 60 / r.bpm;
  const batidas = Math.floor(r.duracaoS / tempo);
  const inicioPausa = r.pausaS ? r.dropS - r.pausaS : Infinity;
  for (let b = 0; b < batidas; b++) {
    const t = b * tempo;
    const noCompasso = b % 4;
    const depois = t >= r.dropS - 1e-6;
    const naPausa = t >= inicioPausa && !depois;
    if (noCompasso === 0) acorde(t, tempo * 4, depois ? 0.16 : 0.06, acordes[Math.floor(b / 4) % 4]!);
    if (naPausa) continue;

    // Chimbal em colcheias (swing desloca a segunda colcheia).
    const segunda = r.ritmo === 'swing' ? tempo * 0.62 : tempo * 0.5;
    chimbal(t, depois ? 0.22 : 0.08);
    chimbal(t + segunda, depois ? (r.ritmo === 'contratempo' ? 0.4 : 0.15) : 0.06);
    if (!depois) continue;

    const raiz = acordes[Math.floor(b / 4) % 4]![0]! / 4;
    switch (r.ritmo) {
      case 'quatro':
        bumbo(t, 0.9);
        if (noCompasso % 2 === 1) caixa(t, 0.45);
        baixo(t + tempo * 0.5, tempo * 0.45, 0.35, raiz);
        break;
      case 'reto':
        if (noCompasso === 0 || noCompasso === 2) bumbo(t, 0.9);
        if (noCompasso === 2 && rnd() < 0.5) bumbo(t + tempo * 0.5, 0.6);
        if (noCompasso % 2 === 1) caixa(t, 0.55);
        baixo(t, tempo * 0.9, 0.3, raiz);
        break;
      case 'swing':
        if (noCompasso === 0) bumbo(t, 0.85);
        if (noCompasso === 2) bumbo(t + segunda, 0.7); // bumbo sincopado no "e" swingado
        if (noCompasso % 2 === 1) caixa(t, 0.5);
        if (noCompasso === 3 && rnd() < 0.6) caixa(t + segunda, 0.2); // nota fantasma
        baixo(t, tempo * 0.55, 0.3, raiz);
        baixo(t + segunda, tempo * 0.3, 0.2, raiz * 1.5);
        break;
      case 'contratempo':
        // One drop: bumbo e caixa só no 3; acordes curtos e fortes no contratempo de cada batida.
        if (noCompasso === 2) {
          bumbo(t, 0.6);
          caixa(t, 0.4);
        }
        acorde(t + tempo * 0.5, tempo * 0.22, 0.55, acordes[Math.floor(b / 4) % 4]!.map((f) => f * 2), 0.003, 8);
        baixo(t, tempo * 0.4, 0.25, raiz);
        break;
    }
  }
  if (r.subidaS) {
    const ini = r.dropS - r.subidaS;
    somar(ini, r.subidaS, 0.25, 0, (x) => ruido() * (x / r.subidaS!) ** 2);
  }
  // Normaliza o pico para −3 dBFS.
  let pico = 0;
  for (let i = 0; i < n; i++) pico = Math.max(pico, Math.abs(L[i]!), Math.abs(R[i]!));
  const g = pico > 0 ? 0.708 / pico : 1;
  for (let i = 0; i < n; i++) {
    L[i] = L[i]! * g;
    R[i] = R[i]! * g;
  }
  return { esquerda: L, direita: R };
}

/** Grava um WAV PCM 16 bits estéreo a `TAXA_SINTESE`. */
export function escreverWav(arquivo: string, canais: { esquerda: Float32Array; direita: Float32Array }): void {
  const n = canais.esquerda.length;
  const dados = Buffer.alloc(n * 4);
  for (let i = 0; i < n; i++) {
    const a = Math.max(-1, Math.min(1, canais.esquerda[i]!));
    const b = Math.max(-1, Math.min(1, canais.direita[i]!));
    dados.writeInt16LE(Math.round(a * 32767), i * 4);
    dados.writeInt16LE(Math.round(b * 32767), i * 4 + 2);
  }
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0);
  cab.writeUInt32LE(36 + dados.length, 4);
  cab.write('WAVE', 8);
  cab.write('fmt ', 12);
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20);
  cab.writeUInt16LE(2, 22);
  cab.writeUInt32LE(TAXA_SINTESE, 24);
  cab.writeUInt32LE(TAXA_SINTESE * 4, 28);
  cab.writeUInt16LE(4, 32);
  cab.writeUInt16LE(16, 34);
  cab.write('data', 36);
  cab.writeUInt32LE(dados.length, 40);
  writeFileSync(arquivo, Buffer.concat([cab, dados]));
}

/** As 5 faixas de referência do critério 1, mais a faixa sem bateria. */
export const RECEITAS: (Receita & { formato: 'wav' | 'mp3' | 'm4a' | 'mp4' })[] = [
  { nome: 'reto-90', bpm: 90, duracaoS: 32, dropS: (16 * 60) / 90, ritmo: 'reto', semente: 1, formato: 'wav' },
  { nome: 'swing-100', bpm: 100, duracaoS: 30, dropS: 12.0, ritmo: 'swing', pausaS: 2.4, semente: 2, formato: 'mp3' },
  { nome: 'subida-120', bpm: 120, duracaoS: 34, dropS: 16.0, ritmo: 'reto', subidaS: 4, semente: 3, formato: 'm4a' },
  { nome: 'quatro-128', bpm: 128, duracaoS: 30, dropS: 15.0, ritmo: 'quatro', semente: 4, formato: 'mp4' },
  { nome: 'contratempo-140', bpm: 140, duracaoS: 30, dropS: (32 * 60) / 140, ritmo: 'contratempo', semente: 5, formato: 'wav' },
  { nome: 'sem-bateria', bpm: 0, duracaoS: 32, dropS: 14.5, ritmo: 'sem-bateria', semente: 6, formato: 'mp3' },
];
