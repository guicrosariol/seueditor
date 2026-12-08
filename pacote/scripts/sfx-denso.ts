// Sound design denso (V12): o plano de som que sai do plano editorial e as regras de
// mixagem para densidade alta. Tudo puro (sem ffmpeg); o `mixagem.ts` usa.
//
// - Família pedida → família tocada: a própria, se tem som no acervo e o estilo a usa;
//   senão a mais próxima (`FAMILIAS_PROXIMAS`). Sem som = aviso; fora do estilo = só registro.
// - Plano de som: cada evento do plano (bloco, cena de nível 3, extra, trecho de layout,
//   punch-in) vira uma lista de SFX (`EventoSom`). Os blocos trazem os do catálogo; as cenas,
//   os do padrão (`motion/cenas/padroes.json`, campo `sfx`); o resto, regras daqui.
// - Regras por nível de densidade (`REGRAS_SOM`): hierarquia (um principal por evento,
//   secundários mais baixos), limite de SFX por segundo, ducking da trilha sob os SFX e teto
//   do SFX sob a voz.
// - Medições: cobertura (fração dos eventos visuais com SFX) e relação voz/resto nas falas.

import type { FamiliaSfx, SfxBloco } from './catalogo.ts';
import type { PlanoResolvido } from './decupagem.ts';
import type { NivelDensidade } from './densidade.ts';
import { sfxLousa } from './lousa.ts';
import { sfxExtrasCaderno } from './caderno-de-receita.ts';

const FPS = 30;

// ------------------------------------------------------------ famílias

/**
 * Famílias mais próximas, em ordem de preferência (decisão provisória do V12). A busca
 * desce até 2 níveis (a vizinha da vizinha) antes de desistir.
 */
export const FAMILIAS_PROXIMAS: Record<FamiliaSfx, readonly FamiliaSfx[]> = {
  'pop-seco': ['tick-sutil', 'click-ui', 'swoosh-texto'],
  'whoosh-curto': ['swoosh-texto', 'whoosh-longo'],
  'whoosh-longo': ['whoosh-curto', 'swoosh-texto'],
  'impacto-grave': ['pop-seco', 'whoosh-curto'],
  'tick-sutil': ['click-ui', 'pop-seco'],
  'click-ui': ['tick-sutil', 'pop-seco'],
  'swoosh-texto': ['whoosh-curto', 'pop-seco'],
  riser: ['whoosh-longo', 'whoosh-curto'],
  glitch: ['flash-estalo', 'erro-seco', 'whoosh-curto'],
  'flash-estalo': ['glitch', 'whoosh-curto', 'impacto-grave'],
  'ding-positivo': ['notificacao', 'pop-seco'],
  'erro-seco': ['glitch', 'impacto-grave'],
  'tecla-ui': ['click-ui', 'tick-sutil'],
  'envio-ui': ['swoosh-texto', 'whoosh-curto', 'pop-seco'],
  notificacao: ['ding-positivo', 'pop-seco'],
  papel: ['swoosh-texto', 'whoosh-curto'],
  camera: ['flash-estalo', 'click-ui', 'tick-sutil'],
};

export type FamiliaResolvida = {
  pedida: FamiliaSfx;
  familia: FamiliaSfx;
  /** null: a própria; `sem-som`: o acervo não tem a pedida; `fora-do-estilo`: o estilo não usa a pedida. */
  substituicao: null | 'sem-som' | 'fora-do-estilo';
};

/**
 * A família que toca no lugar da `pedida`: a primeira (a própria, depois as próximas, em
 * largura, até 2 níveis) que tem som no acervo e está no estilo. null se nenhuma serve.
 */
export function resolverFamilia(pedida: FamiliaSfx, comSom: ReadonlySet<string>, doEstilo: readonly string[]): FamiliaResolvida | null {
  const serve = (f: FamiliaSfx) => comSom.has(f) && doEstilo.includes(f);
  if (serve(pedida)) return { pedida, familia: pedida, substituicao: null };
  const motivo: FamiliaResolvida['substituicao'] = comSom.has(pedida) ? 'fora-do-estilo' : 'sem-som';
  const vistos = new Set<FamiliaSfx>([pedida]);
  let nivel: FamiliaSfx[] = [pedida];
  for (let prof = 0; prof < 2; prof++) {
    const prox: FamiliaSfx[] = [];
    for (const f of nivel) {
      for (const v of FAMILIAS_PROXIMAS[f] ?? []) {
        if (vistos.has(v)) continue;
        vistos.add(v);
        if (serve(v)) return { pedida, familia: v, substituicao: motivo };
        prox.push(v);
      }
    }
    nivel = prox;
  }
  return null;
}

// ------------------------------------------------------------ regras por densidade

export type RegrasSom = {
  /** Teto médio de SFX por segundo, contado numa janela deslizante de `janelaS`. */
  maxPorS: number;
  janelaS: number;
  /** Ganho extra (dB ≤ 0) dos SFX secundários de um evento (o principal fica como está). */
  secundarioDb: number;
  /** Quanto a trilha desce (dB ≤ 0) enquanto toca um SFX principal (secundário: metade). */
  duckSfxDb: number;
  /** Nível máximo (dB relativo à voz) de um SFX que cai dentro de uma fala. */
  tetoSobVozDb: number;
};

/**
 * Regras do V12 por nível de densidade (decisão provisória). O `intervalo_min_ms` do estilo
 * continua valendo entre dois disparos quaisquer.
 */
export const REGRAS_SOM: Record<NivelDensidade, RegrasSom> = {
  calmo: { maxPorS: 1, janelaS: 2, secundarioDb: -3, duckSfxDb: -2, tetoSobVozDb: -16 },
  padrao: { maxPorS: 1.5, janelaS: 2, secundarioDb: -3, duckSfxDb: -3, tetoSobVozDb: -14 },
  intenso: { maxPorS: 2.5, janelaS: 2, secundarioDb: -4, duckSfxDb: -4, tetoSobVozDb: -14 },
};

/** Ataque e liberação do ducking da trilha sob um SFX (s). */
export const DUCK_SFX_ATAQUE_S = 0.01;
export const DUCK_SFX_LIBERACAO_S = 0.12;
/** Quanto do SFX (depois do pico) segura a trilha baixa: [mín, máx] (s). */
export const DUCK_SFX_SEGURA_S: [number, number] = [0.08, 0.35];

/** Índice do SFX principal de um evento: o de maior `ganho_db` (empate: o primeiro). */
export function indicePrincipal(sfx: readonly Pick<SfxBloco, 'ganho_db'>[]): number {
  let k = 0;
  for (let i = 1; i < sfx.length; i++) if (sfx[i]!.ganho_db > sfx[k]!.ganho_db) k = i;
  return k;
}

/** Um trecho em que a trilha desce por causa de um SFX. */
export type DuckSfx = { t0: number; t1: number; db: number };

/** Ganho (dB ≤ 0) da trilha no instante `t` pelos SFX: o mais fundo dos trechos ativos, com rampas. */
export function nivelDuckSfx(ducks: readonly DuckSfx[], t: number, ataqueS = DUCK_SFX_ATAQUE_S, liberacaoS = DUCK_SFX_LIBERACAO_S): number {
  let nivel = 0;
  for (const d of ducks) {
    if (t < d.t0 - ataqueS || t > d.t1 + liberacaoS) continue;
    let f: number;
    if (t < d.t0) f = (t - (d.t0 - ataqueS)) / Math.max(1e-6, ataqueS);
    else if (t <= d.t1) f = 1;
    else f = 1 - (t - d.t1) / Math.max(1e-6, liberacaoS);
    nivel = Math.min(nivel, d.db * Math.max(0, Math.min(1, f)));
  }
  return nivel;
}

// ------------------------------------------------------------ plano de som

/** Um evento do plano com os SFX que pede (o `mixagem.ts` posiciona e filtra). */
export type EventoSomPlano = { id: string; quadros: [number, number]; sfx: SfxBloco[]; origem: 'bloco' | 'cena' | 'extra' | 'layout' | 'camera' };

/** SFX de um padrão de cena (V10/V12): os da entrada e o de cada marca (`batidas`). */
export type SfxPadraoCena = { entrada: SfxBloco[]; marca: { familia: FamiliaSfx; ganho_db: number } | null };

/** Cena de nível 3 sem padrão conhecido: whoosh na entrada e pop em cada marca. */
export const SFX_CENA_PADRAO: SfxPadraoCena = { entrada: [{ t: 0, familia: 'whoosh-curto', ganho_db: -16 }], marca: { familia: 'pop-seco', ganho_db: -18 } };
/** Extra sobreposto: print = obturador; B-roll = whoosh. */
export const SFX_EXTRA_SOBREPOSTO: Record<'print' | 'broll', SfxBloco[]> = {
  print: [{ t: 0, familia: 'camera', ganho_db: -16 }],
  broll: [{ t: 0, familia: 'whoosh-curto', ganho_db: -16 }],
};
/** Trecho de layout do plano (V05): a troca de layout tem um whoosh na entrada. */
export const SFX_LAYOUT: SfxBloco[] = [{ t: 0, familia: 'whoosh-curto', ganho_db: -18 }];
/** Punch-in (V04, camada câmera): seco = whoosh curto; suave = whoosh longo baixinho. */
export const SFX_PUNCH_IN: Record<'seco' | 'suave', SfxBloco[]> = {
  seco: [{ t: 0, familia: 'whoosh-curto', ganho_db: -20 }],
  suave: [{ t: 0, familia: 'whoosh-longo', ganho_db: -22 }],
};

/** As `marcas` de uma cena (s desde o começo dela), como em `densidade.ts`. */
function marcasDaCena(parametros: Record<string, unknown>, durS: number): number[] {
  const m = parametros.marcas;
  const lista = Array.isArray(m) ? m : typeof m === 'string' ? m.split(/[\n,;]+/) : [];
  return lista
    .map((x) => Number(typeof x === 'string' ? x.trim() : x))
    .filter((x) => Number.isFinite(x) && x >= 0 && x < durS)
    .map((x) => Math.round(x * FPS) / FPS);
}

/**
 * O plano de som (V12) que sai do plano editorial, sem a colagem (V09, `eventosSomColagem`)
 * e sem as transições (junções de clipe e extras em tela cheia, `transicoesDoProjeto`).
 * Os ids batem com os de `eventosDensidade` (para medir a cobertura).
 */
export function eventosSomDoPlano(plano: Pick<PlanoResolvido, 'eventos' | 'extras' | 'layout'>, sfxPadroes: Readonly<Record<string, SfxPadraoCena>>): EventoSomPlano[] {
  const out: EventoSomPlano[] = [];
  for (const e of plano.eventos) {
    const durS = (e.quadros[1] - e.quadros[0]) / FPS;
    if (e.def) {
      if (e.def.id === 'punch-in-olhos' && !e.def.sfx.length) {
        const modo = e.parametros.modo === 'suave' ? 'suave' : 'seco';
        out.push({ id: e.id, quadros: e.quadros, sfx: SFX_PUNCH_IN[modo].map((s) => ({ ...s })), origem: 'camera' });
      } else if (e.def.sfx.length) {
        // V29: giz nas marcas (sfxLousa); sem ele, os do catálogo.
        const sfx: SfxBloco[] = sfxLousa(e.def.id, e.parametros, durS) ?? e.def.sfx.map((s) => ({ ...s }));
        // V26: SFX que dependem dos parâmetros (o tique de cada ingrediente na fala, cada foto a mais).
        sfx.push(...sfxExtrasCaderno(e.def.id, e.parametros, durS));
        sfx.sort((a, b) => a.t - b.t);
        out.push({ id: e.id, quadros: e.quadros, sfx, origem: 'bloco' });
      }
      continue;
    }
    // Nível 3: os SFX do padrão (ou o genérico), com um SFX em cada marca.
    const p = (e.padrao && sfxPadroes[e.padrao]) || SFX_CENA_PADRAO;
    const sfx: SfxBloco[] = p.entrada.map((s) => ({ ...s }));
    if (p.marca) for (const t of marcasDaCena(e.parametros, durS)) if (t > 0) sfx.push({ t, familia: p.marca.familia, ganho_db: p.marca.ganho_db });
    sfx.sort((a, b) => a.t - b.t);
    out.push({ id: e.id, quadros: e.quadros, sfx, origem: 'cena' });
  }
  for (const x of plano.extras) {
    if (x.modo !== 'sobreposto') continue; // tela cheia: transição; colagem: `sfxDaColagem`
    out.push({ id: x.id, quadros: x.quadros, sfx: SFX_EXTRA_SOBREPOSTO[x.tipo].map((s) => ({ ...s })), origem: 'extra' });
  }
  (plano.layout?.trechos ?? [])
    .filter((t) => !t.doEstilo)
    .forEach((t, i) => out.push({ id: `layout-${i + 1}-${t.layout}`, quadros: t.quadros, sfx: SFX_LAYOUT.map((s) => ({ ...s })), origem: 'layout' }));
  return out.sort((a, b) => a.quadros[0] - b.quadros[0] || a.id.localeCompare(b.id));
}

// ------------------------------------------------------------ medições

export type Cobertura = { eventos: number; comSfx: number; fracao: number; semSfx: string[] };

/** Fração dos eventos visuais (ids de `eventosDensidade`, sem looks) que ganharam pelo menos um disparo. */
export function coberturaSfx(eventos: readonly { id: string }[], disparos: readonly { evento: string }[]): Cobertura {
  const com = new Set(disparos.map((d) => d.evento));
  const sem = eventos.filter((e) => !com.has(e.id)).map((e) => e.id);
  const n = eventos.length;
  return { eventos: n, comSfx: n - sem.length, fracao: n ? Number(((n - sem.length) / n).toFixed(3)) : 1, semSfx: sem };
}

export type RelacaoVozResto = {
  /** Janelas medidas (dentro das falas, com voz acima do piso). */
  janelas: number;
  medianaDb: number | null;
  /** Percentil 10: 90% das janelas têm a voz pelo menos isto acima do resto. */
  p10Db: number | null;
  minDb: number | null;
  /** Fração das janelas com a voz pelo menos `limiarDb` acima do resto. */
  fracaoAcima: number | null;
  limiarDb: number;
};

/** Critério de aceite do V12: no ritmo intenso, pelo menos esta fração dos eventos visuais com SFX. */
export const COBERTURA_MIN_INTENSO = 0.8;

/** Limiar da voz sobre o resto (trilha + SFX) por janela de 400 ms nas falas (decisão provisória do V12). */
export const LIMIAR_VOZ_RESTO_DB = 10;
/** Fração mínima de janelas acima do limiar para a voz contar como sempre inteligível. */
export const FRACAO_INTELIGIVEL = 0.95;

/**
 * Relação voz/resto nas falas: em janelas de `janelaS` (passo `passoS`) dentro de cada região
 * de fala, a diferença em dB entre a energia (RMS, sem ponderação) da voz e a do resto (trilha
 * + SFX). Só contam as janelas com a voz acima de `pisoVozDb` (dBFS) e a no máximo
 * `relativoDb` (15 dB) abaixo da mediana da voz: pausa, fim de palavra e respiro não são fala. PCM estéreo intercalado, mesma taxa e tamanho.
 */
export function relacaoVozResto(
  voz: Float32Array,
  resto: Float32Array,
  regioes: readonly [number, number][],
  opcoes: { taxa?: number; janelaS?: number; passoS?: number; pisoVozDb?: number; relativoDb?: number; limiarDb?: number } = {},
): RelacaoVozResto {
  const taxa = opcoes.taxa ?? 48000;
  const jan = Math.round((opcoes.janelaS ?? 0.4) * taxa);
  const passo = Math.round((opcoes.passoS ?? 0.1) * taxa);
  const piso = opcoes.pisoVozDb ?? -50;
  const limiarDb = opcoes.limiarDb ?? LIMIAR_VOZ_RESTO_DB;
  const n = Math.min(voz.length, resto.length) / 2;
  const energia = (pcm: Float32Array, i0: number, i1: number) => {
    let s = 0;
    for (let i = i0; i < i1; i++) s += pcm[2 * i]! ** 2 + pcm[2 * i + 1]! ** 2;
    return s / (2 * Math.max(1, i1 - i0));
  };
  const janelas: { v: number; r: number }[] = [];
  for (const [a, b] of regioes) {
    const i0 = Math.max(0, Math.round(a * taxa));
    const i1 = Math.min(n, Math.round(b * taxa));
    for (let i = i0; i < i1; i += passo) {
      const fim = Math.min(i1, i + jan);
      // A última janela curta só conta se a região inteira for curta.
      if (i > i0 && fim - i < jan) break;
      janelas.push({ v: 10 * Math.log10(energia(voz, i, fim) + 1e-20), r: 10 * Math.log10(energia(resto, i, fim) + 1e-20) });
      if (fim >= i1) break;
    }
  }
  // Fala de verdade: a voz acima do piso absoluto e a no máximo `relativoDb` abaixo da mediana da voz
  // (o fim de uma palavra ou o respiro dentro da região não conta como fala).
  const vozes = janelas.map((j) => j.v).filter((v) => v >= piso).sort((x, y) => x - y);
  const corte = vozes.length ? Math.max(piso, vozes[Math.floor((vozes.length - 1) / 2)]! - (opcoes.relativoDb ?? 15)) : Infinity;
  const difs = janelas.filter((j) => j.v >= corte).map((j) => j.v - j.r);
  if (!difs.length) return { janelas: 0, medianaDb: null, p10Db: null, minDb: null, fracaoAcima: null, limiarDb };
  const ord = [...difs].sort((x, y) => x - y);
  const q = (p: number) => ord[Math.min(ord.length - 1, Math.floor(p * (ord.length - 1)))]!;
  const r = (v: number) => Number(Math.min(99, v).toFixed(2));
  return {
    janelas: ord.length,
    medianaDb: r(q(0.5)),
    p10Db: r(q(0.1)),
    minDb: r(ord[0]!),
    fracaoAcima: Number((ord.filter((d) => d >= limiarDb).length / ord.length).toFixed(3)),
    limiarDb,
  };
}
