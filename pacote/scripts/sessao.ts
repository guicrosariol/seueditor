// V30: o que o estilo Sessão (psicologia e bem-estar) acrescenta à composição, à densidade e ao QA.
//
// Tudo aqui só age quando o estilo liga o campo do V20 correspondente (ou quando o bloco exclusivo
// do Sessão está no plano): sem eles, os outros estilos saem idênticos.
// - `movimento.punch_in.modo: "deriva"` → `animDeriva`: um zoom lento e contínuo (1 → escala) na
//   câmera em cada trecho da timeline, em vez do punch-in seco nos cortes.
// - `movimento.respiracao` → `pausasPreservadas`: as pausas que o corte manteve (silêncio de pelo
//   menos `cortes.silencio_min_ms` entre duas palavras) não contam como "trecho parado" na densidade.
// - `respire-comigo` esconde a legenda por padrão (`LEGENDA_OCULTA_POR_PADRAO`).
// - `exercicio-passos` e `respire-comigo` mudam a tela por dentro (`batidasDoBloco`): cada passo e
//   cada troca de fase contam como mudança visual para o "parado".

import type { Timeline } from './cortes.ts';

/** Blocos que escondem a legenda enquanto estão na tela, salvo `legenda: "manter"` no plano. */
export const LEGENDA_OCULTA_POR_PADRAO: ReadonlySet<string> = new Set(['respire-comigo']);

/**
 * Blocos longos por natureza que entram uma vez, devagar, e ficam quase parados (o exercício guiado e a
 * respiração): no Sessão não contam como "motion pesado seguido" (`motion-pesado` do QA). Decisão provisória.
 */
export const BLOCOS_LENTOS_SESSAO: ReadonlySet<string> = new Set(['exercicio-passos', 'respire-comigo']);

/** Intervalo em segundos do tempo editado. */
export type IntervaloS = [number, number];

/** O pedaço do estilo que o Sessão lê (só os campos opcionais do V20). */
export type MovimentoSessao = {
  punch_in: { escala: number; duracao_ms: number; modo?: 'seco' | 'deriva' };
  respiracao?: { inspirar_s: number; expirar_s: number };
};

const FPS = 30;
const q = (t: number) => Math.round(t * FPS) / FPS;
const f4 = (x: number) => Number(x.toFixed(4));

/** Trechos de câmera da timeline em que a deriva entra: tempo editado, menos os intervalos bloqueados (outros efeitos de câmera, telas cheias). */
export function trechosDeriva(trechos: readonly Pick<Timeline['trechos'][number], 'editadoInicio' | 'editadoFim'>[], bloqueios: readonly IntervaloS[] = []): IntervaloS[] {
  const out: IntervaloS[] = [];
  for (const t of trechos) {
    let partes: IntervaloS[] = [[t.editadoInicio, t.editadoFim]];
    for (const [a, b] of bloqueios) {
      partes = partes.flatMap(([x, y]): IntervaloS[] => {
        if (b <= x || a >= y) return [[x, y]];
        const r: IntervaloS[] = [];
        if (a > x) r.push([x, a]);
        if (b < y) r.push([b, y]);
        return r;
      });
    }
    // Abaixo de 1 s a deriva não se vê; o trecho fica parado.
    out.push(...partes.filter(([x, y]) => y - x >= 1));
  }
  return out;
}

/**
 * Linhas da timeline principal (`animExtras` do compor) para a deriva: em cada trecho, a câmera
 * (`[data-seueditor-camera]`: o vídeo base e os recortes da pessoa, juntos) vai de 1 à escala do
 * estilo em min(trecho, duracao_ms), em ritmo constante, e volta a 1 no corte. Vazio se o estilo
 * não pede `modo: "deriva"` ou se a escala é 1.
 */
export function animDeriva(movimento: MovimentoSessao, trechos: readonly IntervaloS[]): string[] {
  const p = movimento.punch_in;
  if (p.modo !== 'deriva' || !(p.escala > 1)) return [];
  const durMax = Math.max(1, p.duracao_ms / 1000);
  const out: string[] = [];
  for (const [a, b] of trechos) {
    const ini = q(a);
    const d = Math.min(durMax, q(b) - ini);
    if (d <= 0) continue;
    // A escala do fim proporcional ao tempo andado (trecho curto: zoom menor, mesma velocidade).
    const escala = 1 + (p.escala - 1) * (d / durMax);
    out.push(
      `tl.fromTo('[data-seueditor-camera]', { scale: 1 }, { scale: ${f4(escala)}, transformOrigin: '50% 38%', duration: ${f4(d)}, ease: 'none', immediateRender: false }, ${f4(ini)});`,
      `tl.set('[data-seueditor-camera]', { scale: 1 }, ${f4(q(b))});`,
    );
  }
  return out;
}

/**
 * Pausas que o corte manteve: silêncios de pelo menos `silencioMinMs` entre duas palavras
 * seguidas da timeline editada (o corte tira os maiores; os que ficam são as pausas de respiro
 * e as dramáticas). Vazio sem `movimento.respiracao` no estilo.
 */
export function pausasPreservadas(movimento: MovimentoSessao, palavras: readonly { inicio: number; fim: number }[], silencioMinMs: number): IntervaloS[] {
  const r = movimento.respiracao;
  if (!r || !(r.inspirar_s > 0 || r.expirar_s > 0)) return [];
  const min = Math.max(0.2, silencioMinMs / 1000);
  const out: IntervaloS[] = [];
  const ord = [...palavras].sort((a, b) => a.inicio - b.inicio);
  for (let i = 1; i < ord.length; i++) {
    const a = ord[i - 1]!.fim;
    const b = ord[i]!.inicio;
    if (b - a >= min - 1e-6) out.push([f4(a), f4(b)]);
  }
  return out;
}

/** Instantes de `marcas_s` ("0 2.4 4.8") em segundos desde o início do bloco. */
function marcasDoBloco(v: unknown): number[] {
  const texto = Array.isArray(v) ? v.join(' ') : typeof v === 'string' ? v : '';
  return texto
    .trim()
    .split(/[\s;]+/)
    .map((x) => Number(x.replace(',', '.')))
    .filter((x) => Number.isFinite(x) && x >= 0);
}

function lista(v: unknown): string[] {
  if (Array.isArray(v)) return v.filter((x): x is string => typeof x === 'string' && !!x.trim());
  return typeof v === 'string' ? v.split('\n').map((x) => x.trim()).filter(Boolean) : [];
}

/**
 * Mudanças internas de um bloco do Sessão (s, tempo editado), como as `batidas` das cenas: os
 * passos do `exercicio-passos` (mesma conta do bloco) e as trocas inspirar/expirar do
 * `respire-comigo`. Vazio para os outros blocos.
 */
export function batidasDoBloco(bloco: string | null | undefined, parametros: Readonly<Record<string, unknown>>, inicio: number, fim: number, movimento?: MovimentoSessao | null): number[] {
  const dur = fim - inicio;
  if (bloco === 'exercicio-passos') {
    const n = Math.min(5, Math.max(1, lista(parametros.passos).length));
    const marcas = marcasDoBloco(parametros.marcas_s);
    const inicioSaida = Math.max(0.6, dur - 1 / FPS - 0.5);
    const out: number[] = [];
    for (let i = 1; i < n; i++) {
      const m = marcas[i];
      const t = Math.min(Math.max(m !== undefined ? m : (i * inicioSaida) / n, 0.6 * i), inicioSaida - 0.6);
      out.push(f4(inicio + t));
    }
    return out;
  }
  if (bloco === 'respire-comigo') {
    const ins = movimento?.respiracao?.inspirar_s || 4;
    const exp = movimento?.respiracao?.expirar_s || 6;
    const out: number[] = [];
    // Mesma conta do bloco (com a entrada e a saída do Sessão, 0,6 s e 0,5 s): 1 a 3 ciclos inteiros.
    const t0 = 0.6;
    const ciclos = Math.max(1, Math.min(3, Math.floor((dur - 1 / FPS - 0.5 - t0 + 1e-6) / (ins + exp))));
    for (let k = 0, t = t0; k < ciclos; k++, t += ins + exp) out.push(f4(inicio + t + ins), f4(inicio + t + ins + exp));
    return out.filter((t) => t < fim);
  }
  return [];
}
