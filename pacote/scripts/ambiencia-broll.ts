// Ambiência do B-roll (V20 `extras[].manter_ambiencia_db`, ligado no V22 — Diário de Cinema): o som
// original do B-roll volta à mixagem, filtrado (sem graves de vento e manuseio, sem o chiado de cima) e
// baixo, para o plano de história "respirar" (passos, teclado, rua) sem competir com a voz.
//
// O `extras receber` tira o áudio da cópia de trabalho (D16); o som vem do original intocado em
// `recebidos/` (`extras.json` → `origem.recebido`) ou, num arquivo que não passou pelo `extras receber`,
// do próprio arquivo do plano. O nível é relativo à voz: `manter_ambiencia_db` = −28 põe o RMS da
// ambiência 28 dB abaixo da voz tratada. Só entra no extra que pede o campo: sem ele, o B-roll é mudo.

import { existsSync } from 'node:fs';
import { isAbsolute, resolve } from 'node:path';
import type { ExtraResolvido } from './decupagem.ts';
import type { ArquivoExtras } from './extras.ts';

/** Filtro da ambiência: passa-alta 150 Hz, passa-baixa 6 kHz e rampas de 80 ms nas pontas. */
export const FILTRO_AMBIENCIA = 'highpass=f=150:poles=2,lowpass=f=6000:poles=2';
export const RAMPA_AMBIENCIA_S = 0.08;
/** Abaixo disto (dBFS RMS) o trecho é silêncio: não entra (não amplifica o chão de ruído). */
export const AMBIENCIA_SILENCIO_DBFS = -60;

export type PedidoAmbiencia = { id: string; arquivo: string; midiaInicioS: number; inicioS: number; duracaoS: number; nivelDb: number };

/** Os extras do plano que pedem ambiência, com o arquivo de onde sai o som (ou `arquivo: ""` sem som). */
export function pedidosAmbiencia(
  extras: readonly Pick<ExtraResolvido, 'id' | 'tipo' | 'arquivo' | 'caminho' | 'quadros' | 'midia_inicio' | 'manter_ambiencia_db'>[],
  registro: Pick<ArquivoExtras, 'extras'> | null,
  pastaProjeto: string,
  fps: number,
): PedidoAmbiencia[] {
  const out: PedidoAmbiencia[] = [];
  for (const x of extras) {
    if (x.tipo !== 'broll' || typeof x.manter_ambiencia_db !== 'number') continue;
    const reg = registro?.extras.find((e) => e.arquivo === x.arquivo || resolve(pastaProjeto, e.arquivo) === x.caminho);
    const rec = reg?.origem.recebido;
    const original = rec ? (isAbsolute(rec) ? rec : resolve(pastaProjeto, rec)) : null;
    const arquivo = original && existsSync(original) ? original : x.caminho;
    out.push({
      id: x.id,
      arquivo,
      midiaInicioS: x.midia_inicio ?? 0,
      inicioS: x.quadros[0] / fps,
      duracaoS: (x.quadros[1] - x.quadros[0]) / fps,
      nivelDb: x.manter_ambiencia_db,
    });
  }
  return out;
}

/** RMS (dBFS) de um PCM estéreo intercalado. */
export function rmsDbfs(pcm: Float32Array): number {
  if (!pcm.length) return -Infinity;
  let s = 0;
  for (let i = 0; i < pcm.length; i++) s += pcm[i]! * pcm[i]!;
  const r = Math.sqrt(s / pcm.length);
  return r > 0 ? 20 * Math.log10(r) : -Infinity;
}

/** Ganho (dB) que leva o RMS da ambiência a `nivelDb` abaixo da voz; null se o trecho é silêncio. */
export function ganhoAmbienciaDb(rmsAmbiencia: number, vozLufs: number, nivelDb: number): number | null {
  if (!Number.isFinite(rmsAmbiencia) || rmsAmbiencia < AMBIENCIA_SILENCIO_DBFS) return null;
  return Math.round((vozLufs + nivelDb - rmsAmbiencia) * 100) / 100;
}

/** Rampas lineares nas pontas (no lugar), para a ambiência não estalar no corte. */
export function rampasAmbiencia(pcm: Float32Array, taxa: number, rampaS = RAMPA_AMBIENCIA_S): void {
  const n = pcm.length / 2;
  const r = Math.min(Math.floor(rampaS * taxa), Math.floor(n / 2));
  for (let j = 0; j < r; j++) {
    const f = j / r;
    pcm[2 * j] = pcm[2 * j]! * f;
    pcm[2 * j + 1] = pcm[2 * j + 1]! * f;
    const k = n - 1 - j;
    pcm[2 * k] = pcm[2 * k]! * f;
    pcm[2 * k + 1] = pcm[2 * k + 1]! * f;
  }
}
