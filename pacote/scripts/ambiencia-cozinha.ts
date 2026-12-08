// Trilha que respeita o som do ambiente (V26, `som.respeitar_ambiente`, Caderno de Receita): onde o
// áudio original tem som forte fora da fala (fritura, faca na tábua, batedeira), a trilha desce até
// `AMBIENTE.alvoDb` (−30 dB em relação à voz, em vez dos −24 do estilo), com rampas, para o som da
// cozinha aparecer. Só liga quando o estilo pede (`som.respeitar_ambiente: true`); os outros estilos
// não mudam.
//
// Como mede: o áudio da timeline já tratado (a voz, com o ruído de fundo constante tirado pelo
// afftdn) em janelas de 0,25 s fora das regiões de fala. Uma janela é "forte" quando o RMS fica a
// menos de `limiarAbaixoDaVozDb` do volume da voz; só valem trechos fortes contínuos de `minimoS` ou
// mais (a pausa entre frases não conta). O som de cozinha continua por baixo da fala: cada
// trecho forte vale `alcanceS` para os dois lados.

export type Intervalo = [number, number];

export const AMBIENTE = {
  janelaS: 0.25,
  /** Janela forte: RMS (dBFS) acima de (LUFS da voz − isto). */
  limiarAbaixoDaVozDb: 22,
  /**
   * Folga em volta da fala que não conta como ambiente (respiração, fim de palavra, palavra que o
   * alinhamento deixou com duração zero).
   */
  folgaFalaS: 0.25,
  /** Quanto o trecho forte se estende para os lados (o som continua sob a fala). */
  alcanceS: 1.5,
  /** Volume da trilha no ambiente forte, em dB em relação à voz (ticket V26). */
  alvoDb: -30,
  /** Rampa de descida e subida. */
  rampaS: 0.3,
  /**
   * Som forte contínuo mais curto que vale, medido antes do alcance (um estalo, uma respiração ou a
   * pausa entre duas frases não baixam a trilha; a fritura e a batedeira duram).
   */
  minimoS: 0.75,
} as const;

const dentro = (t0: number, t1: number, regioes: readonly Intervalo[], folga: number) => regioes.some(([a, b]) => t1 > a - folga && t0 < b + folga);

/**
 * Trechos (s) de som forte do ambiente no áudio `pcm` (estéreo intercalado, `taxa` Hz), fora das
 * `regioesFala`. `vozLufs`: o volume integrado da voz. Ordenados, sem sobreposição.
 */
export function trechosAmbienteForte(pcm: Float32Array, taxa: number, regioesFala: readonly Intervalo[], vozLufs: number): Intervalo[] {
  const n = pcm.length / 2;
  const passo = Math.max(1, Math.round(AMBIENTE.janelaS * taxa));
  const limiar = vozLufs - AMBIENTE.limiarAbaixoDaVozDb;
  const fortes: Intervalo[] = [];
  for (let i0 = 0; i0 + passo <= n; i0 += passo) {
    const t0 = i0 / taxa;
    const t1 = (i0 + passo) / taxa;
    if (dentro(t0, t1, regioesFala, AMBIENTE.folgaFalaS)) continue;
    let s = 0;
    for (let i = i0; i < i0 + passo; i++) {
      const m = (pcm[2 * i]! + pcm[2 * i + 1]!) / 2;
      s += m * m;
    }
    const db = 10 * Math.log10(s / passo + 1e-12);
    if (db > limiar) fortes.push([t0, t1]);
  }
  const dur = n / taxa;
  // Janelas vizinhas viram um trecho; só os trechos contínuos de `minimoS` ou mais contam.
  const continuos: Intervalo[] = [];
  for (const [a, b] of fortes) {
    const u = continuos.at(-1);
    if (u && a - u[1] < 1e-6) u[1] = b;
    else continuos.push([a, b]);
  }
  const out: Intervalo[] = [];
  for (const [a, b] of continuos.filter(([a, b]) => b - a >= AMBIENTE.minimoS - 1e-6)) {
    const x: Intervalo = [Math.max(0, a - AMBIENTE.alcanceS), Math.min(dur, b + AMBIENTE.alcanceS)];
    const u = out.at(-1);
    if (u && x[0] <= u[1]) u[1] = Math.max(u[1], x[1]);
    else out.push(x);
  }
  return out.map(([a, b]) => [Math.round(a * 1000) / 1000, Math.round(b * 1000) / 1000]);
}

/** Atenuação extra (dB, ≤ 0) da trilha no ambiente forte: do volume de fala do estilo até `AMBIENTE.alvoDb`. */
export function atenuacaoAmbienteDb(volumeFalaDb: number): number {
  return Math.min(0, AMBIENTE.alvoDb - volumeFalaDb);
}

/** Multiplica a trilha (estéreo) por `extraDb` nos trechos, com rampas lineares de `AMBIENTE.rampaS`. */
export function atenuarNosTrechos(pcm: Float32Array, trechos: readonly Intervalo[], taxa: number, extraDb: number): void {
  if (!trechos.length || extraDb >= 0) return;
  const g = 10 ** (extraDb / 20);
  const n = pcm.length / 2;
  const rampa = AMBIENTE.rampaS * taxa;
  // Trechos a menos de duas rampas um do outro viram um só (as rampas não se multiplicam).
  const juntos: Intervalo[] = [];
  for (const [a, b] of [...trechos].sort((x, y) => x[0] - y[0])) {
    const u = juntos.at(-1);
    if (u && a - u[1] < 2 * AMBIENTE.rampaS) u[1] = Math.max(u[1], b);
    else juntos.push([a, b]);
  }
  for (const [a, b] of juntos) {
    const i0 = Math.max(0, Math.floor(a * taxa - rampa));
    const i1 = Math.min(n, Math.ceil(b * taxa + rampa));
    for (let i = i0; i < i1; i++) {
      // 0 fora, 1 dentro do trecho; rampa linear nas bordas.
      const f = Math.min(1, Math.max(0, Math.min((i - (a * taxa - rampa)) / rampa, (b * taxa + rampa - i) / rampa)));
      const k = 1 + (g - 1) * f;
      pcm[2 * i] = pcm[2 * i]! * k;
      pcm[2 * i + 1] = pcm[2 * i + 1]! * k;
    }
  }
}
