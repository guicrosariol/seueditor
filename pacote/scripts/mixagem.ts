// Mixagem de áudio (T17; planejamento, seção 5; D17, D20, D23): voz tratada,
// trilha com ducking e SFX no quadro, masterizados em `projetos/<p>/audio-final.wav`.
//
//   1. Voz: os trechos da timeline (com o crossfade de cada junção) → passa-alta,
//      redução leve de ruído (`afftdn` com rastreio do ruído), ganho até −20 LUFS,
//      compressão do estilo e de-esser leve. Tudo no ffmpeg do motor.
//   2. Trilha: a música do usuário (D17), a faixa pedida no plano (`trilha`) ou uma
//      das compatíveis do catálogo (sorteada pelo nome do projeto), pelo clima e
//      pela energia do estilo. Começo na faixa escolhido para que um drop (ou
//      virada) caia no gancho ou no CTA; loop com crossfade se for curta, corte
//      com fade se for longa. Ducking pelas regiões de fala da transcrição
//      remapeada, com rampas de ataque/liberação, correção por região (trechos
//      mais altos da música descem), mini-silêncio de 200 ms antes das viradas e
//      contrastes do plano, e fades de entrada e saída.
//   3. SFX: cada `sfx[].t` dos blocos posicionados (mais as transições) vira um
//      disparo com o `pico_s` do arquivo alinhado ao instante; o arquivo varia
//      dentro da família por semente, e o `intervalo_min_ms` do estilo é respeitado.
//   4. Master: soma em PCM float (aqui, em TS), limitador com sobreamostragem 4×
//      e `loudnorm` em duas passadas (linear) para −14 LUFS e pico abaixo de −1 dBTP,
//      na duração exata da timeline.
//
// As partes de decisão (regiões de fala, envoltória, escolha e alinhamento da
// trilha, plano de SFX, segmentos do loop) são funções puras e testadas. Os
// processos são só ffmpeg (via `motor.ts`), sempre com `-nostdin` e limite de tempo.

import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { isAbsolute, join, resolve } from 'node:path';
import type { Mensagem } from './cli.ts';
import { arquivoCatalogo, lerCatalogoMotion, lerCatalogoSom, validarFaixa, type CatalogoSom, type Faixa, type FamiliaSfx, type Sfx, type SfxBloco } from './catalogo.ts';
import { ARQUIVO_AUDIO_FINAL, ARQUIVO_EVENTOS_FORA, grafoAudioTimeline, lerTimeline, trechosMidia, type EventosForaDaTela } from './composicao.ts';
import type { Timeline } from './cortes.ts';
import { ARQUIVO_DECUPAGEM, erroDecupagemInvalida, lerJsonDecupagem, validarDecupagem, type ExtraResolvido, type PlanoResolvido } from './decupagem.ts';
import { ehModoColagem, sfxDaColagem } from './colagem.ts';
import { ErroSeuEditor } from './erros.ts';
import { carregarEstiloEfetivo, type AjusteAplicado } from './aprendizado.ts';
import { ESTILO_PADRAO, type Estilo } from './estilo.ts';
import { passaAltaNosTrechos, trechosAmbiencia } from './ambiencia-noir.ts';
import { ID_ESTUDIO_NOIR } from './qa-estudio-noir.ts';
import { AMBIENTE, atenuacaoAmbienteDb, atenuarNosTrechos, trechosAmbienteForte } from './ambiencia-cozinha.ts';
import { ADIANTO_S, FPS } from './montagem.ts';
import { aplicarArcoNaEnvoltoria, viradaDoArco } from './arco.ts';
import { lerExtras } from './extras.ts';
import { FILTRO_AMBIENCIA, ganhoAmbienciaDb, pedidosAmbiencia, rampasAmbiencia, rmsDbfs } from './ambiencia-broll.ts';
import { executarBinario } from './motor.ts';
import { interpretarEbur128, type Ebur128 } from './musica.ts';
import { cortarNaBatida, instantesDeCorte, type RelatorioBatida } from './batida.ts';
import { lerProjeto } from './projeto.ts';
import { gravarJson } from './transcricao.ts';
import { lerPadroes } from './cenas.ts';
import { disparosTeclaLegenda } from './autos.ts';
import { eventosDensidade, metaDensidade, type NivelDensidade } from './densidade.ts';
import {
  COBERTURA_MIN_INTENSO,
  coberturaSfx,
  DUCK_SFX_SEGURA_S,
  eventosSomDoPlano,
  FRACAO_INTELIGIVEL,
  indicePrincipal,
  nivelDuckSfx,
  REGRAS_SOM,
  relacaoVozResto,
  resolverFamilia,
  type Cobertura,
  type DuckSfx,
  type RegrasSom,
  type RelacaoVozResto,
  type SfxPadraoCena,
} from './sfx-denso.ts';

export const VERSAO_MIXADOR = '0.1.0';
export const ARQUIVO_RELATORIO_MIXAGEM = 'audio-final.json';
export const PASTA_TRABALHO_MIXAGEM = 'trabalho/mixagem';
export const TAXA = 48000;
const AMOSTRAS_POR_QUADRO = TAXA / FPS;

/** Nível da voz depois do ganho inicial, antes da compressão (LUFS). */
export const VOZ_REFERENCIA_LUFS = -20;
/** `som.sfx.volume_db` neutro: o `ganho_db` do bloco já é o nível relativo à voz quando o estilo usa −16 (decisão provisória do T17). */
export const VOLUME_SFX_REFERENCIA_DB = -16;
/** Nível (relativo à voz) do SFX de transição (junção de clipes, entrada de extra ou cena em tela cheia). */
export const GANHO_TRANSICAO_DB = -18;
/** Ajuste do nível de todos os SFX pela intensidade do estilo (`nenhuma`: sem SFX). */
export const AJUSTE_INTENSIDADE_DB: Record<Estilo['som']['sfx']['intensidade'], number | null> = { nenhuma: null, sutil: -4, moderada: 0, forte: 3 };
/** Energia de trilha (1–5) procurada para cada intensidade de SFX do estilo. */
export const ENERGIA_POR_INTENSIDADE: Record<Estilo['som']['sfx']['intensidade'], number> = { nenhuma: 2, sutil: 3, moderada: 4, forte: 5 };
/** Mini-silêncio da trilha antes de uma virada ou contraste do plano. */
export const MINI_SILENCIO_S = 0.2;
const RAMPA_SILENCIO_S = 0.015;
/** Momentos do plano que ganham mini-silêncio na trilha. */
export const MOMENTOS_COM_SILENCIO = ['virada', 'transicao', 'comparacao'] as const;
/** Crossfade do loop da trilha. */
export const CROSSFADE_LOOP_S = 0.4;
/** Ganho (dB) que vale silêncio na envoltória. */
export const SILENCIO_DB = -90;
/** Correção máxima (dB) por região de fala quando a música está mais alta que a média. */
export const CORRECAO_MAX_DB = 10;
/** Folga de cada região de fala em volta das palavras (s). */
const FOLGA_FALA_S: [number, number] = [0.05, 0.08];
/** Passo da envoltória da trilha (s). */
export const PASSO_ENVOLTORIA_S = 0.005;
/** Teto do limitador do master, tentado em ordem até o pico verdadeiro ficar abaixo do alvo. */
const LIMITES_MASTER_DB = [-2, -3.5];
/** Alvo de pico do loudnorm (abaixo do pico do estilo, com folga para a conversão final). */
const FOLGA_PICO_DB = 0.5;

const arred = (v: number, casas = 3) => Number(v.toFixed(casas));
const limitar = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const dbParaLin = (db: number) => (db <= SILENCIO_DB ? 0 : 10 ** (db / 20));

// ============================================================ funções puras

export type Intervalo = [number, number];

/**
 * Regiões de fala (tempo editado) a partir das palavras da transcrição remapeada:
 * cada palavra ganha uma folga e as que ficam a menos de `uniaoS` se juntam.
 */
export function regioesDeFala(palavras: readonly { inicio: number; fim: number }[], duracaoS: number, uniaoS: number): Intervalo[] {
  const ord = palavras
    .filter((p) => Number.isFinite(p.inicio) && Number.isFinite(p.fim) && p.fim > p.inicio)
    .map((p): Intervalo => [Math.max(0, p.inicio - FOLGA_FALA_S[0]), Math.min(duracaoS, p.fim + FOLGA_FALA_S[1])])
    .sort((a, b) => a[0] - b[0]);
  const out: Intervalo[] = [];
  for (const r of ord) {
    const u = out.at(-1);
    if (u && r[0] - u[1] < uniaoS) u[1] = Math.max(u[1], r[1]);
    else if (r[1] > r[0]) out.push([r[0], r[1]]);
  }
  return out.map(([a, b]) => [arred(a, 4), arred(b, 4)]);
}

export type ParametrosEnvoltoria = {
  duracaoS: number;
  regioes: readonly Intervalo[];
  /** Correção (dB ≤ 0) de cada região, mesma ordem de `regioes`. */
  correcoes?: readonly number[];
  falaDb: number;
  pausaDb: number;
  ducking: boolean;
  ataqueS: number;
  liberacaoS: number;
  fadeEntradaS: number;
  fadeSaidaS: number;
  /** Instantes em que a trilha volta depois de um mini-silêncio. */
  silencios: readonly number[];
  silencioS?: number;
  /** V12: trechos em que a trilha desce sob um SFX (somam ao ducking da voz). */
  sfx?: readonly DuckSfx[];
};

/** Ganho da trilha (dB, relativo ao nível da voz) no instante `t`. */
export function nivelTrilhaDb(p: ParametrosEnvoltoria, t: number): number {
  let nivel: number;
  if (!p.ducking) {
    nivel = p.falaDb;
  } else {
    nivel = p.pausaDb;
    for (let i = 0; i < p.regioes.length; i++) {
      const [a, b] = p.regioes[i]!;
      if (t < a - p.ataqueS) break;
      if (t > b + p.liberacaoS) continue;
      const fala = p.falaDb + Math.min(0, p.correcoes?.[i] ?? 0);
      let v: number;
      if (t < a) v = p.pausaDb + (fala - p.pausaDb) * ((t - (a - p.ataqueS)) / Math.max(1e-6, p.ataqueS));
      else if (t <= b) v = fala;
      else v = fala + (p.pausaDb - fala) * ((t - b) / Math.max(1e-6, p.liberacaoS));
      nivel = Math.min(nivel, v);
    }
  }
  // Ducking sob os SFX (V12): soma ao da voz.
  if (p.sfx?.length) nivel += nivelDuckSfx(p.sfx, t);
  // Mini-silêncios: desce em 15 ms até o começo da janela, fica mudo e volta em 15 ms até o instante.
  const d = p.silencioS ?? MINI_SILENCIO_S;
  for (const T of p.silencios) {
    const a = T - d - RAMPA_SILENCIO_S;
    if (t < a || t > T) continue;
    let fator: number;
    if (t < T - d) fator = 1 - (t - a) / RAMPA_SILENCIO_S;
    else if (t < T - RAMPA_SILENCIO_S) fator = 0;
    else fator = (t - (T - RAMPA_SILENCIO_S)) / RAMPA_SILENCIO_S;
    nivel += fator <= 0 ? SILENCIO_DB : 20 * Math.log10(fator);
  }
  // Fades (multiplicativos).
  if (p.fadeEntradaS > 0 && t < p.fadeEntradaS) nivel += t <= 0 ? SILENCIO_DB : 20 * Math.log10(t / p.fadeEntradaS);
  const resta = p.duracaoS - t;
  if (p.fadeSaidaS > 0 && resta < p.fadeSaidaS) nivel += resta <= 0 ? SILENCIO_DB : 20 * Math.log10(resta / p.fadeSaidaS);
  return Math.max(SILENCIO_DB, nivel);
}

/** A envoltória amostrada a cada `passoS` (dB), de 0 até a duração (inclusive). */
export function amostrarEnvoltoria(p: ParametrosEnvoltoria, passoS = PASSO_ENVOLTORIA_S): Float32Array {
  const n = Math.ceil(p.duracaoS / passoS) + 2;
  const out = new Float32Array(n);
  for (let k = 0; k < n; k++) out[k] = nivelTrilhaDb(p, Math.min(p.duracaoS, k * passoS));
  return out;
}

/** Hash FNV-1a de 32 bits (escolhas determinísticas por semente). */
export function hash32(texto: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < texto.length; i++) {
    h ^= texto.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h >>> 0;
}

export type CriterioEscolha = 'plano' | 'compativel' | 'pontuacao';

export type EscolhaTrilha = {
  faixa: Faixa;
  pontuacao: number;
  climasEmComum: string[];
  /** `plano`: o id pedido no decupagem.json; `compativel`: sorteada (pela semente) entre as compatíveis; `pontuacao`: nenhuma compatível, a de maior pontuação. */
  criterio: CriterioEscolha;
  /** Ids das faixas compatíveis com o estilo (as que o sorteio considera). */
  compativeis: string[];
};

/** Distância máxima de energia (1–5) para uma faixa ser compatível com o estilo. */
export const ENERGIA_TOLERANCIA = 1;

/** Faixa compatível com o estilo: pelo menos um clima em comum e energia a até ±1 do alvo. */
export function trilhaCompativel(f: Pick<Faixa, 'clima' | 'energia'>, criterio: { climas: readonly string[]; energia: number }): boolean {
  return f.clima.some((c) => criterio.climas.includes(c)) && Math.abs(f.energia - criterio.energia) <= ENERGIA_TOLERANCIA;
}

/**
 * Escolhe a faixa do catálogo (exemplos nunca entram):
 * 1. `id` pedido (o `trilha` do plano): essa faixa, ou `null` se não existe (quem chama acusa);
 * 2. senão, uma das compatíveis com o estilo (`trilhaCompativel`), sorteada pelo hash da
 *    semente (o nome do projeto): cada vídeo pode sair com uma trilha diferente, e o mesmo
 *    projeto sai sempre com a mesma;
 * 3. sem compatível, a de maior pontuação (3 por clima em comum − 1 por nível de energia de
 *    distância), com desempate pela semente.
 * Antes, a regra 3 valia sempre, e a única faixa com os 3 climas do Creator ganhava todas.
 */
export function escolherTrilha(faixas: readonly Faixa[], criterio: { climas: readonly string[]; energia: number; semente: string; id?: string | null }): EscolhaTrilha | null {
  const validas = faixas.filter((f) => !f.exemplo);
  if (!validas.length) return null;
  const pontuadas = validas.map((f) => {
    const comuns = f.clima.filter((c) => criterio.climas.includes(c));
    return { faixa: f, pontuacao: 3 * comuns.length - Math.abs(f.energia - criterio.energia), climasEmComum: comuns, h: hash32(`${criterio.semente}|${f.id}`) };
  });
  const compativeis = pontuadas.filter((p) => trilhaCompativel(p.faixa, criterio));
  const ids = compativeis.map((p) => p.faixa.id);
  if (criterio.id) {
    const p = pontuadas.find((x) => x.faixa.id === criterio.id);
    return p ? { faixa: p.faixa, pontuacao: p.pontuacao, climasEmComum: p.climasEmComum, criterio: 'plano', compativeis: ids } : null;
  }
  if (compativeis.length) {
    const p = [...compativeis].sort((a, b) => a.h - b.h || a.faixa.id.localeCompare(b.faixa.id))[0]!;
    return { faixa: p.faixa, pontuacao: p.pontuacao, climasEmComum: p.climasEmComum, criterio: 'compativel', compativeis: ids };
  }
  pontuadas.sort((a, b) => b.pontuacao - a.pontuacao || a.h - b.h || a.faixa.id.localeCompare(b.faixa.id));
  const { faixa, pontuacao, climasEmComum } = pontuadas[0]!;
  return { faixa, pontuacao, climasEmComum, criterio: 'pontuacao', compativeis: ids };
}

export type SegmentoTrilha = { faixaIni: number; faixaFim: number; editIni: number };

/**
 * Segmentos da faixa que cobrem a edição: o primeiro começa em `inicioS` da
 * faixa; os seguintes repetem `[loopIniS, fim]`, sobrepostos em `xfS` (crossfade).
 * `planejarTrilha` passa como `loopIniS` o ponto de loop menos `xfS`.
 */
export function segmentosTrilha(inicioS: number, faixaS: number, loopIniS: number, duracaoS: number, xfS = CROSSFADE_LOOP_S): SegmentoTrilha[] {
  const segs: SegmentoTrilha[] = [{ faixaIni: inicioS, faixaFim: faixaS, editIni: 0 }];
  let fim = faixaS - inicioS;
  const passo = faixaS - loopIniS - xfS;
  if (passo <= 0.5) return segs; // faixa curta demais para repetir: a trilha acaba antes
  while (fim < duracaoS) {
    const editIni = fim - xfS;
    segs.push({ faixaIni: loopIniS, faixaFim: faixaS, editIni });
    fim = editIni + (faixaS - loopIniS);
  }
  // Corta no fim da edição.
  return segs
    .filter((s) => s.editIni < duracaoS)
    .map((s) => ({ ...s, faixaFim: Math.min(s.faixaFim, s.faixaIni + (duracaoS - s.editIni)) }));
}

/** Onde (tempo editado) cada passagem da faixa toca o ponto `p` da faixa. */
export function instantesNaEdicao(segs: readonly SegmentoTrilha[], p: number): number[] {
  return segs.filter((s) => p >= s.faixaIni && p <= s.faixaFim).map((s) => s.editIni + (p - s.faixaIni));
}

/** `virada` (V22): o começo do último trecho alto do arco emocional; pesa mais que o gancho e o CTA. */
export type Ancora = { t: number; tipo: 'gancho' | 'cta' | 'virada'; evento: string };
export type Alinhamento = { ancora: Ancora; ponto: { tipo: 'drop' | 'virada'; faixaS: number }; passagem: number; tEdicaoS: number };
export type PlanoTrilha = { inicioS: number; loopIniS: number; segmentos: SegmentoTrilha[]; repeticoes: number; alinhamento: Alinhamento | null };

/** Começo do loop: o primeiro drop (ou virada) depois de 1 s, se sobrar faixa para repetir. */
export function pontoDeLoop(faixa: Pick<Faixa, 'duracao_s' | 'viradas_s' | 'drops_s'>, xfS = CROSSFADE_LOOP_S): number {
  const cabe = (t: number) => t >= 1 && t <= faixa.duracao_s - 2 * xfS - 2;
  return faixa.drops_s.find(cabe) ?? faixa.viradas_s.find(cabe) ?? 0;
}

/**
 * Escolhe o começo na faixa para que um drop (3 pontos) ou virada (1 ponto)
 * caia num gancho (+1) ou CTA (+1,5), na 1ª passagem ou numa repetição
 * (−0,25 por repetição). Empate: o começo mais cedo. Sem âncora ou ponto: 0.
 */
export function planejarTrilha(
  faixa: Pick<Faixa, 'duracao_s' | 'viradas_s' | 'drops_s'>,
  duracaoS: number,
  ancoras: readonly Ancora[],
  xfS = CROSSFADE_LOOP_S,
): PlanoTrilha {
  const dur = faixa.duracao_s;
  const loopIniS = pontoDeLoop(faixa, xfS);
  // A repetição começa `xfS` antes do ponto de loop: o crossfade acaba nele, e o drop soa inteiro.
  const inicioLoop = Math.max(0, loopIniS - xfS);
  const passo = dur - inicioLoop - xfS;
  const pontos = [
    ...faixa.drops_s.map((t) => ({ tipo: 'drop' as const, faixaS: t })),
    ...faixa.viradas_s.filter((t) => !faixa.drops_s.some((d) => Math.abs(d - t) < 0.05)).map((t) => ({ tipo: 'virada' as const, faixaS: t })),
  ];
  type Cand = { inicio: number; pont: number; al: Omit<Alinhamento, 'tEdicaoS'> };
  const cands: Cand[] = [];
  for (const a of ancoras) {
    if (a.t < 0 || a.t >= duracaoS) continue;
    for (const p of pontos) {
      const base = (p.tipo === 'drop' ? 3 : 1) + (a.tipo === 'cta' ? 1.5 : a.tipo === 'virada' ? 2.5 : 1);
      for (let k = 0; k < 50; k++) {
        let inicio: number;
        if (k === 0) inicio = p.faixaS - a.t;
        else {
          if (passo <= 0.5 || p.faixaS < inicioLoop + xfS) break;
          inicio = dur - xfS + (k - 1) * passo + (p.faixaS - inicioLoop) - a.t;
        }
        // `inicio` cresce com a passagem: negativo pede uma repetição a mais; grande demais encerra.
        if (inicio < 0) continue;
        if (inicio > dur - xfS - 1) break;
        cands.push({ inicio, pont: base - 0.25 * k, al: { ancora: a, ponto: p, passagem: k } });
      }
    }
  }
  cands.sort((x, y) => y.pont - x.pont || x.inicio - y.inicio);
  const c = cands[0];
  const inicioS = c ? arred(c.inicio, 4) : 0;
  const segmentos = segmentosTrilha(inicioS, dur, inicioLoop, duracaoS, xfS);
  let alinhamento: Alinhamento | null = null;
  if (c) {
    const tEd = instantesNaEdicao(segmentos, c.al.ponto.faixaS).find((t) => Math.abs(t - c.al.ancora.t) < 0.002);
    if (tEd !== undefined) alinhamento = { ...c.al, tEdicaoS: arred(tEd, 4) };
  }
  return { inicioS, loopIniS: arred(loopIniS, 4), segmentos, repeticoes: segmentos.length - 1, alinhamento: alinhamento };
}

// ---------------------------------------------------------------- SFX

/** Um evento do plano já posicionado, com os SFX do bloco. */
export type EventoSom = { id: string; quadros: [number, number]; sfx: readonly SfxBloco[] };
export type Transicao = { id: string; t: number; tipo: 'juncao-clipe' | 'extra-tela-cheia' | 'cena-tela-cheia' };

export type DisparoSfx = {
  id: string;
  origem: 'bloco' | 'transicao';
  evento: string;
  /** Instante do pico na edição (s). */
  t: number;
  familia: FamiliaSfx;
  /** V12: a família que o bloco pediu (difere de `familia` quando houve substituição). */
  familiaPedida: FamiliaSfx;
  /** V12: hierarquia dentro do evento (um principal por evento; os outros descem `secundarioDb`). */
  papel: 'principal' | 'secundario';
  sfx: string;
  arquivo: string;
  pico_s: number;
  /** Onde o arquivo começa na edição (`t − pico_s`; pode ser negativo: o começo é cortado). */
  inicioS: number;
  /** Nível relativo à voz (dB), já com o volume e a intensidade do estilo, a hierarquia e o teto sob a voz. */
  nivelDb: number;
};
export type DescarteSfx = {
  id: string;
  evento: string;
  t: number;
  familia: string;
  motivo: 'familia-fora-do-estilo' | 'familia-sem-som' | 'intervalo-minimo' | 'limite-por-segundo' | 'fora-da-edicao' | 'depois-do-fim-do-bloco';
  detalhe?: string;
};
export type SubstituicaoSfx = { pedida: FamiliaSfx; usada: FamiliaSfx; motivo: 'sem-som' | 'fora-do-estilo'; vezes: number };
export type PlanoSfx = {
  disparos: DisparoSfx[];
  descartados: DescarteSfx[];
  /** Famílias pedidas sem som no acervo (tocadas por outra, ou descartadas). */
  familiasSemSom: string[];
  /** V12: família pedida → família tocada. */
  substituicoes: SubstituicaoSfx[];
};

export type ParametrosSfx = {
  eventos: readonly EventoSom[];
  transicoes: readonly Transicao[];
  catalogo: readonly Sfx[];
  estilo: Estilo['som']['sfx'];
  semente: string;
  duracaoS: number;
  /** V12: regras de densidade (hierarquia, limite por segundo, teto sob a voz). Sem elas, só o intervalo mínimo (T17). */
  regras?: RegrasSom;
  /** V12: regiões de fala (para o teto do SFX sob a voz). */
  regioesFala?: readonly Intervalo[];
};

/** Família usada nas transições: a primeira de [whoosh-curto, whoosh-longo, flash-estalo, glitch] que o estilo usa. */
export function familiaTransicao(familias: readonly string[]): FamiliaSfx | null {
  return (['whoosh-curto', 'whoosh-longo', 'flash-estalo', 'glitch'] as const).find((f) => familias.includes(f)) ?? null;
}

/** Instante (s, na edição) de um `sfx[].t` de bloco: o host começa 0,5 ms antes do quadro (CONTRATO 2.4). */
export function instanteSfx(quadros: readonly [number, number], s: Pick<SfxBloco, 't' | 'ancora'>): number {
  const ini = quadros[0] / FPS;
  const inicioHost = Math.max(0, ini - ADIANTO_S);
  return s.ancora === 'fim' ? quadros[1] / FPS - s.t : inicioHost + s.t;
}

/**
 * Rodízio de variantes (V12): cada família tem uma ordem embaralhada pela semente, e o
 * k-ésimo disparo da família usa a variante `k mod n`. Nenhuma variante repete antes de
 * todas tocarem, e a mesma semente dá sempre a mesma ordem.
 */
export function ordemRodizio(ids: readonly string[], semente: string, familia: string): string[] {
  return [...ids].sort((a, b) => hash32(`${semente}|${familia}|${a}`) - hash32(`${semente}|${familia}|${b}`) || a.localeCompare(b));
}

/**
 * Plano de SFX: família tocada (a pedida ou a mais próxima com som e no estilo, V12),
 * instantes absolutos, hierarquia (um principal por evento), intervalo mínimo (no conflito
 * fica o principal; depois o mais alto; empate, o primeiro), limite de SFX por segundo (sai
 * primeiro o secundário mais baixo), teto sob a voz e o arquivo de cada disparo (rodízio).
 */
export function planejarSfx(p: ParametrosSfx): PlanoSfx {
  const ajuste = AJUSTE_INTENSIDADE_DB[p.estilo.intensidade];
  const descartados: DescarteSfx[] = [];
  const familiasSemSom = new Set<string>();
  if (ajuste === null) return { disparos: [], descartados, familiasSemSom: [], substituicoes: [] };
  const porFamilia = new Map<string, Sfx[]>();
  for (const s of p.catalogo) {
    if (s.exemplo) continue;
    const l = porFamilia.get(s.familia) ?? [];
    l.push(s);
    porFamilia.set(s.familia, l);
  }
  const comSom = new Set([...porFamilia.keys()]);
  const deslocamento = p.estilo.volume_db - VOLUME_SFX_REFERENCIA_DB + ajuste;
  const regras = p.regras ?? null;

  type Pedido = { id: string; origem: DisparoSfx['origem']; evento: string; t: number; familia: FamiliaSfx; ganho: number; principal: boolean };
  const pedidos: Pedido[] = [];
  for (const e of p.eventos) {
    const durBloco = (e.quadros[1] - e.quadros[0]) / FPS;
    const kp = e.sfx.length ? indicePrincipal(e.sfx) : -1;
    e.sfx.forEach((s, i) => {
      const id = `${e.id}#${i}`;
      const t = instanteSfx(e.quadros, s);
      if (s.t > durBloco + 1e-6) {
        descartados.push({ id, evento: e.id, t, familia: s.familia, motivo: 'depois-do-fim-do-bloco', detalhe: `t = ${s.t} s num bloco de ${durBloco.toFixed(2)} s` });
        return;
      }
      const principal = i === kp;
      pedidos.push({ id, origem: 'bloco', evento: e.id, t, familia: s.familia, ganho: s.ganho_db + (regras && !principal ? regras.secundarioDb : 0), principal });
    });
  }
  const famTr = familiaTransicao(p.estilo.familias);
  if (famTr) for (const x of p.transicoes) pedidos.push({ id: `${x.id}#transicao`, origem: 'transicao', evento: x.id, t: x.t, familia: famTr, ganho: GANHO_TRANSICAO_DB, principal: true });
  pedidos.sort((a, b) => a.t - b.t || a.id.localeCompare(b.id));

  // Família tocada e filtro de tempo.
  type Valido = Pedido & { pedida: FamiliaSfx };
  const validos: Valido[] = [];
  const subs = new Map<string, SubstituicaoSfx>();
  for (const x of pedidos) {
    const base = { id: x.id, evento: x.evento, t: arred(x.t, 4), familia: x.familia };
    if (!comSom.has(x.familia)) familiasSemSom.add(x.familia);
    const r = resolverFamilia(x.familia, comSom, p.estilo.familias);
    if (!r) descartados.push({ ...base, motivo: comSom.has(x.familia) ? 'familia-fora-do-estilo' : 'familia-sem-som' });
    else if (x.t < 0 || x.t >= p.duracaoS) descartados.push({ ...base, motivo: 'fora-da-edicao' });
    else {
      if (r.substituicao) {
        const k = `${r.pedida}>${r.familia}`;
        const s = subs.get(k) ?? { pedida: r.pedida, usada: r.familia, motivo: r.substituicao, vezes: 0 };
        s.vezes++;
        subs.set(k, s);
      }
      validos.push({ ...x, familia: r.familia, pedida: r.pedida });
    }
  }

  // Prioridade no conflito: principal antes de secundário, depois o mais alto.
  const vence = (a: Pedido, b: Pedido) => (regras && a.principal !== b.principal ? a.principal : a.ganho > b.ganho);
  const descartar = (x: Pedido, motivo: DescarteSfx['motivo'], detalhe: string) =>
    descartados.push({ id: x.id, evento: x.evento, t: arred(x.t, 4), familia: x.familia, motivo, detalhe });

  // Intervalo mínimo entre disparos.
  const min = p.estilo.intervalo_min_ms / 1000 - 1e-3;
  let mantidos: Valido[] = [];
  for (const x of validos) {
    let entra = true;
    while (mantidos.length) {
      const u = mantidos.at(-1)!;
      if (x.t - u.t >= min) break;
      if (vence(x, u)) {
        mantidos.pop();
        descartar(u, 'intervalo-minimo', `perdeu para ${x.id}`);
      } else {
        descartar(x, 'intervalo-minimo', `perdeu para ${u.id}`);
        entra = false;
        break;
      }
    }
    if (entra) mantidos.push(x);
  }

  // Limite de SFX por segundo (V12): numa janela de `janelaS`, no máximo `maxPorS × janelaS`.
  if (regras) {
    const teto = Math.max(1, Math.floor(regras.maxPorS * regras.janelaS + 1e-9));
    const out: Valido[] = [];
    for (const x of mantidos) {
      out.push(x);
      const janela = out.filter((y) => x.t - y.t < regras.janelaS - 1e-9);
      if (janela.length <= teto) continue;
      // Sai o de menor prioridade: secundário antes de principal, o mais baixo, o mais tardio.
      const pior = [...janela].sort((a, b) => Number(a.principal) - Number(b.principal) || a.ganho - b.ganho || b.t - a.t)[0]!;
      out.splice(out.indexOf(pior), 1);
      descartar(pior, 'limite-por-segundo', `mais de ${teto} SFX em ${regras.janelaS} s`);
    }
    mantidos = out;
  }

  // Arquivo de cada disparo (rodízio de variantes) e nível final.
  const ordem = new Map<string, string[]>();
  const usos = new Map<string, number>();
  const porId = new Map(p.catalogo.map((s) => [s.id, s]));
  const naFala = (t: number) => (p.regioesFala ?? []).some(([a, b]) => t >= a && t <= b);
  const disparos = mantidos.map((x): DisparoSfx => {
    let o = ordem.get(x.familia);
    if (!o) {
      o = ordemRodizio(porFamilia.get(x.familia)!.map((s) => s.id), p.semente, x.familia);
      ordem.set(x.familia, o);
    }
    const k = usos.get(x.familia) ?? 0;
    usos.set(x.familia, k + 1);
    const s = porId.get(o[k % o.length]!)!;
    let nivel = x.ganho + deslocamento;
    if (regras && naFala(x.t)) nivel = Math.min(nivel, regras.tetoSobVozDb);
    return {
      id: x.id,
      origem: x.origem,
      evento: x.evento,
      t: arred(x.t, 6),
      familia: x.familia,
      familiaPedida: x.pedida,
      papel: x.principal ? 'principal' : 'secundario',
      sfx: s.id,
      arquivo: s.arquivo,
      pico_s: s.pico_s,
      inicioS: arred(x.t - s.pico_s, 6),
      nivelDb: arred(nivel, 2),
    };
  });
  descartados.sort((a, b) => a.t - b.t);
  return { disparos, descartados, familiasSemSom: [...familiasSemSom].sort(), substituicoes: [...subs.values()].sort((a, b) => a.pedida.localeCompare(b.pedida) || a.usada.localeCompare(b.usada)) };
}

/** Trechos em que a trilha desce sob os SFX (V12): do pico até o fim do som (entre os limites), mais fundo no principal. */
export function ducksDosSfx(disparos: readonly Pick<DisparoSfx, 't' | 'papel' | 'pico_s'>[], duracoes: readonly number[], regras: RegrasSom): DuckSfx[] {
  if (regras.duckSfxDb >= 0) return [];
  return disparos.map((d, i) => {
    const resto = Math.max(0, (duracoes[i] ?? 0) - d.pico_s);
    const segura = limitar(resto, DUCK_SFX_SEGURA_S[0], DUCK_SFX_SEGURA_S[1]);
    return { t0: arred(d.t - 0.02, 4), t1: arred(d.t + segura, 4), db: d.papel === 'principal' ? regras.duckSfxDb : regras.duckSfxDb / 2 };
  });
}

// ---------------------------------------------------------------- PCM (estéreo intercalado)

/** Aplica a envoltória (dB por passo, interpolada linearmente em ganho) a um PCM estéreo. */
export function aplicarEnvoltoria(pcm: Float32Array, envDb: Float32Array, passoS = PASSO_ENVOLTORIA_S, ganhoDb = 0, taxa = TAXA): void {
  const lin = Float32Array.from(envDb, (d) => dbParaLin(d + ganhoDb));
  const porPasso = passoS * taxa;
  const n = pcm.length / 2;
  for (let i = 0; i < n; i++) {
    const x = i / porPasso;
    const k = Math.floor(x);
    const a = lin[Math.min(k, lin.length - 1)]!;
    const b = lin[Math.min(k + 1, lin.length - 1)]!;
    const g = a + (b - a) * (x - k);
    pcm[2 * i] = pcm[2 * i]! * g;
    pcm[2 * i + 1] = pcm[2 * i + 1]! * g;
  }
}

/** Soma `src` (estéreo) em `dest` a partir do quadro de amostra `inicio` (pode ser negativo), com ganho linear. */
export function somarEm(dest: Float32Array, src: Float32Array, inicio: number, ganho: number): void {
  const nd = dest.length / 2;
  const ns = src.length / 2;
  const de = Math.max(0, -inicio);
  const ate = Math.min(ns, nd - inicio);
  for (let j = de; j < ate; j++) {
    const i = inicio + j;
    dest[2 * i] = dest[2 * i]! + src[2 * j]! * ganho;
    dest[2 * i + 1] = dest[2 * i + 1]! + src[2 * j + 1]! * ganho;
  }
}

/** Monta a trilha (estéreo, `n` quadros de amostra) a partir da faixa decodificada e dos segmentos, com crossfade de potência constante. */
export function montarTrilha(faixa: Float32Array, segs: readonly SegmentoTrilha[], n: number, xfS = CROSSFADE_LOOP_S, taxa = TAXA): Float32Array {
  const out = new Float32Array(n * 2);
  const nf = faixa.length / 2;
  const xf = Math.round(xfS * taxa);
  segs.forEach((s, k) => {
    const ini = Math.round(s.editIni * taxa);
    const fi = Math.round(s.faixaIni * taxa);
    const len = Math.min(Math.round((s.faixaFim - s.faixaIni) * taxa), nf - fi, n - ini);
    const ultimo = k === segs.length - 1;
    for (let j = 0; j < len; j++) {
      let w = 1;
      if (k > 0 && j < xf) w = Math.sin((Math.PI / 2) * (j / xf));
      if (!ultimo && j > len - xf) w *= Math.cos((Math.PI / 2) * ((j - (len - xf)) / xf));
      const i = ini + j;
      out[2 * i] = out[2 * i]! + faixa[2 * (fi + j)]! * w;
      out[2 * i + 1] = out[2 * i + 1]! + faixa[2 * (fi + j) + 1]! * w;
    }
  });
  return out;
}

/** Junta os trechos `regioes` de um PCM estéreo (para medir só a fala). */
export function recortarRegioes(pcm: Float32Array, regioes: readonly Intervalo[], taxa = TAXA): Float32Array {
  const partes: Float32Array[] = [];
  const n = pcm.length / 2;
  for (const [a, b] of regioes) {
    const i0 = Math.max(0, Math.round(a * taxa));
    const i1 = Math.min(n, Math.round(b * taxa));
    if (i1 > i0) partes.push(pcm.subarray(2 * i0, 2 * i1));
  }
  const out = new Float32Array(partes.reduce((s, x) => s + x.length, 0));
  let o = 0;
  for (const x of partes) {
    out.set(x, o);
    o += x.length;
  }
  return out;
}

/** WAV PCM float de 32 bits, estéreo. */
export function wavFloat(pcm: Float32Array, taxa = TAXA): Buffer {
  const dados = Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength);
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0);
  cab.writeUInt32LE(36 + dados.length, 4);
  cab.write('WAVE', 8);
  cab.write('fmt ', 12);
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(3, 20);
  cab.writeUInt16LE(2, 22);
  cab.writeUInt32LE(taxa, 24);
  cab.writeUInt32LE(taxa * 8, 28);
  cab.writeUInt16LE(8, 32);
  cab.writeUInt16LE(32, 34);
  cab.write('data', 36);
  cab.writeUInt32LE(dados.length, 40);
  return Buffer.concat([cab, dados]);
}

/** Lê o JSON que o `loudnorm` imprime no fim do stderr. */
export function interpretarLoudnorm(stderr: string): Record<string, string> | null {
  const i = stderr.lastIndexOf('{');
  const j = stderr.lastIndexOf('}');
  if (i < 0 || j < i) return null;
  try {
    return JSON.parse(stderr.slice(i, j + 1)) as Record<string, string>;
  } catch {
    return null;
  }
}

/** Silêncio no fim (s), pelo `silencedetect`: o último `silence_start` sem `silence_end` depois dele. */
export function silencioNoFim(stderr: string, duracaoS: number): number {
  let inicio: number | null = null;
  for (const linha of stderr.split('\n')) {
    const a = /silence_start:\s*(-?[\d.]+)/.exec(linha);
    if (a) inicio = Number(a[1]);
    if (/silence_end:/.test(linha)) inicio = null;
  }
  return inicio === null ? 0 : arred(Math.max(0, duracaoS - inicio), 3);
}

// ============================================================ processos

type Contexto = { timeoutMs: number | undefined; avisos: Mensagem[] };

async function ffmpeg(ctx: Contexto, etapa: string, args: string[], limitePadraoMs: number): Promise<string> {
  const timeoutMs = ctx.timeoutMs ?? limitePadraoMs;
  const r = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args], { timeoutMs });
  if (r.sinal || r.codigo === null) {
    throw new ErroSeuEditor('tempo-esgotado', `O ffmpeg passou do limite de ${(timeoutMs / 1000).toFixed(timeoutMs < 1000 ? 3 : 0)} s ao ${etapa} e foi encerrado.`, {
      dica: 'Rode `seueditor mixar` de novo; se repetir, rode `seueditor motor verificar` e confira o espaço em disco.',
      detalhes: { etapa, sinal: r.sinal, limiteMs: timeoutMs },
    });
  }
  if (r.codigo !== 0) {
    throw new ErroSeuEditor('ffmpeg-falhou', `O ffmpeg falhou ao ${etapa}.`, {
      dica: 'Confira se os vídeos normalizados e a música ainda existem no projeto.',
      detalhes: { etapa, codigo: r.codigo, stderr: r.stderr.slice(-2000) },
    });
  }
  return r.stderr;
}

const ENTRADA_F32 = (arq: string) => ['-f', 'f32le', '-ar', String(TAXA), '-ch_layout', 'stereo', '-i', arq];
const SAIDA_F32 = (arq: string) => ['-ar', String(TAXA), '-ac', '2', '-f', 'f32le', arq];

function lerF32(arquivo: string): Float32Array {
  const b = readFileSync(arquivo);
  const copia = new Float32Array(Math.floor(b.byteLength / 4));
  new Uint8Array(copia.buffer).set(b.subarray(0, copia.length * 4));
  return copia;
}
function gravarF32(arquivo: string, pcm: Float32Array): void {
  writeFileSync(arquivo, Buffer.from(pcm.buffer, pcm.byteOffset, pcm.byteLength));
}
/** Ajusta um PCM estéreo para `n` quadros de amostra (corta ou completa com silêncio). */
function noTamanho(pcm: Float32Array, n: number): Float32Array {
  if (pcm.length === n * 2) return pcm;
  const out = new Float32Array(n * 2);
  out.set(pcm.subarray(0, Math.min(pcm.length, n * 2)));
  return out;
}

async function medir(ctx: Contexto, etapa: string, arquivoF32: string, duracaoS: number): Promise<Ebur128> {
  const err = await ffmpeg(ctx, etapa, [...ENTRADA_F32(arquivoF32), '-af', 'ebur128=peak=true', '-f', 'null', '-'], 60_000 + duracaoS * 2000);
  return interpretarEbur128(err);
}

async function decodificar(ctx: Contexto, etapa: string, arquivo: string, destino: string, duracaoS: number): Promise<Float32Array> {
  await ffmpeg(ctx, etapa, ['-i', arquivo, '-map', '0:a:0', ...SAIDA_F32(destino)], 60_000 + duracaoS * 2000);
  return lerF32(destino);
}

// ---------------------------------------------------------------- tipos do resultado

export type OpcoesMixar = {
  /** Estilo (id ou caminho). Padrão: o do `decupagem.json`, ou o Dinâmico/Creator. */
  estilo?: string;
  /** Catálogo de som. Padrão: `som/catalogo.json` do pacote. */
  catalogo?: string;
  /** Semente das escolhas (arquivo de cada SFX, desempate da trilha). Padrão: o nome da pasta do projeto. */
  semente?: string;
  /** aprendizado.md (T19): Audio do aprendizado vence o estilo. Padrão: o da pasta Seu Editor; `null` ignora. */
  aprendizado?: string | null;
  /** Grava os stems (voz, trilha e SFX, no ganho do master, antes do limitador) em `trabalho/mixagem/stems/`. */
  stems?: boolean;
  /** Mantém os arquivos intermediários em `trabalho/mixagem/`. */
  manterIntermediarios?: boolean;
  /** Limite de cada ffmpeg (ms). Padrão: por etapa, proporcional à duração. */
  timeoutMs?: number;
  aoProgresso?: (m: string) => void;
};

export type MedicoesFinal = { integradoLufs: number | null; picoDbtp: number | null; lraLu: number | null; duracaoS: number; amostras: number; silencioFinalS: number };

export type RelatorioMixagem = {
  versao: 1;
  mixador: string;
  projeto: string;
  geradoEm: string;
  arquivo: string;
  estilo: string;
  /** Ajustes do aprendizado.md aplicados ao estilo (T19). */
  aprendizado: { arquivo: string | null; aplicados: AjusteAplicado[] };
  semente: string;
  duracaoS: number;
  quadros: number;
  alvo: { lufs: number; picoDbtp: number };
  entradas: { timeline: string; decupagem: string | null; catalogo: string; musicaUsuario: string | null };
  voz: { filtros: string; brutaLufs: number | null; tratadaLufs: number | null; tratadaPicoDbtp: number | null; ruidoDb: number; ganhoInicialDb: number };
  trilha: null | {
    origem: 'usuario' | 'acervo';
    id: string;
    titulo: string;
    arquivo: string;
    escolha: { pontuacao: number; climasEmComum: string[]; energiaAlvo: number; criterio: CriterioEscolha; compativeis: string[] } | null;
    inicioNaFaixaS: number;
    loopIniS: number;
    repeticoes: number;
    segmentos: SegmentoTrilha[];
    alinhamento: Alinhamento | null;
    lufsBase: number | null;
    ganhoBaseDb: number;
    envoltoria: { falaDb: number; pausaDb: number; ducking: boolean; ataqueMs: number; liberacaoMs: number; fadeEntradaMs: number; fadeSaidaMs: number };
    regioesFala: { inicio: number; fim: number; correcaoDb: number }[];
    miniSilencios: { t: number; motivo: string }[];
    /** V27: só com `movimento.ritmo.cortar_na_batida` (e BPM da faixa): o começo puxado para a batida. */
    batida?: RelatorioBatida;
  };
  /** V22: ambiência dos B-rolls com `manter_ambiencia_db` (só quando algum pede). */
  ambiencia?: { extra: string; arquivo: string; inicioS: number; duracaoS: number; nivelDb: number; rmsDbfs: number | null; ganhoDb: number | null }[];
  sfx: {
    /** V12: nível de densidade do vídeo e as regras de som que valeram. */
    nivelDensidade: NivelDensidade;
    regras: RegrasSom;
    /** V12: eventos visuais com SFX (null sem plano). */
    cobertura: Cobertura | null;
    disparos: (DisparoSfx & { ganhoDb: number })[];
    descartados: DescarteSfx[];
    familiasSemSom: string[];
    substituicoes: SubstituicaoSfx[];
    /** Disparos por segundo de vídeo (média). */
    porSegundo: number;
  };
  master: { mixLufs: number | null; ganhoInicialDb: number; limitadorDb: number; tentativas: number; loudnorm: Record<string, string> | null; normalizacao: string | null };
  medicoes: MedicoesFinal & {
    ducking: null | { regioesS: number; vozFalaLufs: number | null; trilhaFalaLufs: number | null; diferencaDb: number | null };
    /** V12: voz contra o resto (trilha + SFX) em janelas de 400 ms nas falas (RMS, sem ponderação). */
    inteligibilidade: RelacaoVozResto | null;
  };
  stems: Record<string, string> | null;
  tempos: Record<string, number>;
};

export type ResultadoMixar = { relatorio: RelatorioMixagem; avisos: Mensagem[]; arquivo: string; arquivoRelatorio: string };

// ---------------------------------------------------------------- etapas

type FaixaEscolhida = { faixa: Faixa; caminho: string; origem: 'usuario' | 'acervo'; escolha: { pontuacao: number; climasEmComum: string[]; energiaAlvo: number; criterio: CriterioEscolha; compativeis: string[] } | null };

function faixaDoUsuario(pasta: string): FaixaEscolhida | null {
  const projeto = lerProjeto(pasta);
  const m = projeto.musica;
  if (!m) return null;
  const arqFaixa = join(pasta, ...m.faixa.split('/'));
  const audio = join(pasta, ...m.arquivo.split('/'));
  if (!existsSync(arqFaixa) || !existsSync(audio)) {
    throw new ErroSeuEditor('musica-ausente', `O projeto registra a música "${m.nomeOriginal}", mas ${!existsSync(audio) ? 'o áudio' : 'o faixa.json'} sumiu.`, {
      dica: `Envie a música de novo: \`seueditor musica receber <arquivo> --projeto ${projeto.pasta}\`.`,
      detalhes: { faixa: arqFaixa, arquivo: audio },
    });
  }
  const faixa = JSON.parse(readFileSync(arqFaixa, 'utf8')) as Faixa;
  const problemas = validarFaixa(faixa);
  if (problemas.length) {
    throw new ErroSeuEditor('musica-invalida', `O faixa.json da música do usuário tem problemas: ${problemas.map((p) => p.mensagem).join(' ')}`, {
      dica: `Envie a música de novo: \`seueditor musica receber <arquivo> --projeto ${projeto.pasta}\`.`,
      detalhes: { arquivo: arqFaixa, problemas },
    });
  }
  return { faixa, caminho: audio, origem: 'usuario', escolha: null };
}

function momentosDoPlano(plano: PlanoResolvido | null): { ancoras: Ancora[]; silencios: { t: number; motivo: string }[] } {
  if (!plano) return { ancoras: [], silencios: [] };
  const ancoras: Ancora[] = [];
  const ev = [...plano.eventos].sort((a, b) => a.quadros[0] - b.quadros[0]);
  const gancho = ev.find((e) => e.tipo_momento === 'gancho' || e.def?.funcao === 'gancho');
  const cta = [...ev].reverse().find((e) => e.tipo_momento === 'cta' || e.def?.funcao === 'cta');
  if (gancho) ancoras.push({ t: gancho.quadros[0] / FPS, tipo: 'gancho', evento: gancho.id });
  if (cta) ancoras.push({ t: cta.quadros[0] / FPS, tipo: 'cta', evento: cta.id });
  // V22: a virada do arco emocional (o último trecho alto) puxa a virada/drop da faixa para ela.
  const virada = plano.arco?.length ? viradaDoArco(plano.arco) : null;
  if (virada !== null) ancoras.push({ t: virada, tipo: 'virada', evento: 'arco' });
  const silencios = ev
    .filter((e) => (MOMENTOS_COM_SILENCIO as readonly string[]).includes(e.tipo_momento) || e.def?.funcao === 'transicao')
    .map((e) => ({ t: e.quadros[0] / FPS, motivo: `${e.tipo_momento} (${e.id})` }));
  return { ancoras, silencios };
}

/** SFX dos extras em colagem (V09), como eventos de bloco. */
export function eventosSomColagem(extras: readonly Pick<ExtraResolvido, 'id' | 'modo' | 'quadros' | 'regiao' | 'mais_arquivos'>[], familias: readonly string[]): EventoSom[] {
  return extras
    .filter((x) => ehModoColagem(x.modo))
    .map((x) => ({ id: x.id, quadros: x.quadros, sfx: sfxDaColagem({ modo: x.modo, quadros: x.quadros, itens: 1 + (x.mais_arquivos?.length ?? 0), regiao: x.regiao ?? null }, familias) }));
}

/** Ids dos eventos que o último `compor` tirou (V12), só os que ainda estão no plano com os mesmos quadros. */
export function eventosForaDaTela(pasta: string, plano: Pick<PlanoResolvido, 'eventos'> | null): Set<string> {
  const arq = join(pasta, ARQUIVO_EVENTOS_FORA);
  if (!plano || !existsSync(arq)) return new Set();
  try {
    const j = JSON.parse(readFileSync(arq, 'utf8')) as EventosForaDaTela;
    const porId = new Map(plano.eventos.map((e) => [e.id, e]));
    return new Set(j.eventos.filter((x) => porId.get(x.id)?.quadros.join() === x.quadros.join()).map((x) => x.id));
  } catch {
    return new Set();
  }
}

/** SFX de cada padrão de cena (V12, campo `sfx` de `motion/cenas/padroes.json`). */
function sfxDosPadroes(): Record<string, SfxPadraoCena> {
  return Object.fromEntries(lerPadroes().filter((p) => p.sfx).map((p) => [p.id, p.sfx!]));
}

function transicoesDoProjeto(tl: Timeline, plano: PlanoResolvido | null): Transicao[] {
  const out: Transicao[] = tl.juncoes.filter((j) => j.tipo === 'clipe').map((j, i) => ({ id: `juncao-${i + 1}`, t: j.t, tipo: 'juncao-clipe' }));
  if (plano) {
    for (const x of plano.extras) if (x.modo === 'tela_cheia') out.push({ id: x.id, t: Math.max(0, x.quadros[0] / FPS - ADIANTO_S), tipo: 'extra-tela-cheia' });
    // V12: a cena de nível 3 (tela cheia ou não) tem os SFX do padrão dela (`eventosSomDoPlano`), não a transição.
  }
  return out.sort((a, b) => a.t - b.t);
}

/** Ruído de fundo para o `afftdn` (dB), a partir do limiar de energia do T08: 8 dB abaixo do menor limiar dos clipes usados. */
function ruidoDosClipes(pasta: string, clipes: readonly string[]): number {
  try {
    const c = JSON.parse(readFileSync(join(pasta, 'cortes.json'), 'utf8')) as { clipes: { clipe: string; limiarDb: number }[] };
    const l = c.clipes.filter((x) => clipes.includes(x.clipe) && Number.isFinite(x.limiarDb)).map((x) => x.limiarDb);
    if (l.length) return Math.round(limitar(Math.min(...l) - 8, -80, -35));
  } catch {
    // sem cortes.json: padrão do afftdn
  }
  return -50;
}

const COMPRESSAO: Record<Estilo['som']['voz']['compressao'], string | null> = {
  nenhuma: null,
  suave: 'acompressor=threshold=-18dB:ratio=2:attack=10:release=150:knee=4',
  media: 'acompressor=threshold=-22dB:ratio=3:attack=8:release=120:knee=4',
  forte: 'acompressor=threshold=-26dB:ratio=4:attack=5:release=100:knee=3',
};
/** De-esser leve. */
const DEESSER = 'deesser=i=0.3:m=0.5:f=0.5';
/** Redução de ruído leve (8 dB, com rastreio do ruído) para não deixar a voz metálica. */
const REDUCAO_RUIDO_DB = 8;

// ---------------------------------------------------------------- mixar

/** Mixa o projeto e grava `audio-final.wav` e `audio-final.json`. */
export async function mixarProjeto(pasta: string, opcoes: OpcoesMixar = {}): Promise<ResultadoMixar> {
  const t0 = performance.now();
  const tempos: Record<string, number> = {};
  const marcar = (nome: string, desde: number) => (tempos[nome] = arred((performance.now() - desde) / 1000, 2));
  const progresso = opcoes.aoProgresso ?? (() => {});
  const avisos: Mensagem[] = [];
  const ctx: Contexto = { timeoutMs: opcoes.timeoutMs, avisos };

  const projeto = lerProjeto(pasta);
  const tl = lerTimeline(pasta, projeto);
  const quadros = Math.round(tl.duracaoS * FPS);
  const D = quadros / FPS;
  const N = quadros * AMOSTRAS_POR_QUADRO;

  // Plano (opcional).
  const arqDecupagem = join(pasta, ARQUIVO_DECUPAGEM);
  let plano: PlanoResolvido | null = null;
  if (existsSync(arqDecupagem)) {
    const v = validarDecupagem(lerJsonDecupagem(arqDecupagem), { catalogo: lerCatalogoMotion(), duracaoS: tl.duracaoS, pastaProjeto: pasta, palavras: tl.transcricao.palavras });
    if (!v.plano) throw erroDecupagemInvalida(arqDecupagem, v.problemas);
    plano = v.plano;
  } else {
    avisos.push({
      codigo: 'sem-decupagem',
      mensagem: `O projeto ainda não tem ${ARQUIVO_DECUPAGEM}: sem SFX de blocos e sem alinhar a trilha ao gancho ou ao CTA.`,
      dica: 'Escreva o plano (decupagem.json) e rode `seueditor mixar` de novo.',
    });
  }
  const refEstilo = opcoes.estilo ?? plano?.estilo ?? ESTILO_PADRAO;
  const efetivo = carregarEstiloEfetivo(refEstilo, { aprendizado: opcoes.aprendizado });
  const estilo = efetivo.estilo;
  avisos.push(...efetivo.avisos);
  const som = estilo.som;
  const semente = opcoes.semente ?? projeto.pasta;
  const arqCatalogo = resolve(opcoes.catalogo ?? arquivoCatalogo('som'));
  const catalogo: CatalogoSom = lerCatalogoSom(arqCatalogo);
  const pastaCatalogo = join(arqCatalogo, '..');
  const caminhoSom = (a: string) => (isAbsolute(a) ? a : resolve(pastaCatalogo, a));

  const trabalho = join(pasta, ...PASTA_TRABALHO_MIXAGEM.split('/'));
  rmSync(trabalho, { recursive: true, force: true });
  mkdirSync(trabalho, { recursive: true });
  const tmp = (nome: string) => join(trabalho, nome);

  try {
    // ------------------------------------------------ 1. voz
    let t = performance.now();
    progresso(`Tratando a voz (${tl.trechos.length} trechos, ${D.toFixed(1)} s)...`);
    const trechos = trechosMidia(pasta, projeto, tl);
    const ruidoDb = ruidoDosClipes(pasta, [...new Set(trechos.map((x) => x.clipe))]);
    const limpeza = [
      ...(som.voz.passa_alta_hz > 0 ? [`highpass=f=${som.voz.passa_alta_hz}:poles=2`] : []),
      `afftdn=nr=${REDUCAO_RUIDO_DB}:nf=${ruidoDb}:tn=1`,
    ].join(',');
    const { entradas, filtros } = grafoAudioTimeline(trechos, tl, 'flt');
    const errBruta = await ffmpeg(
      ctx,
      'extrair e limpar a voz',
      [...entradas, '-filter_complex', `${filtros.join(';')};[a]${limpeza},ebur128=peak=true[v]`, '-map', '[v]', ...SAIDA_F32(tmp('voz-limpa.f32'))],
      120_000 + D * 4000,
    );
    const bruta = interpretarEbur128(errBruta);
    const brutaLufs = bruta.integradoLufs !== null && Number.isFinite(bruta.integradoLufs) ? bruta.integradoLufs : -70;
    const ganhoVoz = arred(limitar(VOZ_REFERENCIA_LUFS - brutaLufs, -30, 30), 2);
    const tratamento = [`volume=${ganhoVoz}dB`, ...(COMPRESSAO[som.voz.compressao] ? [COMPRESSAO[som.voz.compressao]!] : []), DEESSER].join(',');
    const errVoz = await ffmpeg(ctx, 'comprimir a voz', [...ENTRADA_F32(tmp('voz-limpa.f32')), '-af', `${tratamento},ebur128=peak=true`, ...SAIDA_F32(tmp('voz.f32'))], 60_000 + D * 3000);
    const medVoz = interpretarEbur128(errVoz);
    const voz = noTamanho(lerF32(tmp('voz.f32')), N);
    const vozMuda = brutaLufs <= -60;
    const vozLufs = !vozMuda && medVoz.integradoLufs !== null && Number.isFinite(medVoz.integradoLufs) ? medVoz.integradoLufs : VOZ_REFERENCIA_LUFS;
    if (vozMuda) {
      avisos.push({
        codigo: 'voz-muda',
        mensagem: `O áudio da timeline está quase mudo (${brutaLufs.toFixed(1)} LUFS): trilha e SFX foram calibrados por uma voz de referência.`,
        dica: 'Confira se o microfone gravou; se o vídeo não tem fala, a mixagem fica só com trilha e SFX.',
      });
    }
    marcar('vozS', t);

    // ------------------------------------------------ 2. trilha
    t = performance.now();
    const mix = new Float32Array(voz);
    let trilhaRel: RelatorioMixagem['trilha'] = null;
    let trilhaPcm: Float32Array | null = null;
    const usuario = faixaDoUsuario(pasta);
    let escolhida: FaixaEscolhida | null = usuario;
    const energiaAlvo = ENERGIA_POR_INTENSIDADE[som.sfx.intensidade];
    const pedida = plano?.trilha ?? null;
    if (pedida && escolhida) {
      avisos.push({
        codigo: 'trilha-do-plano-ignorada',
        mensagem: `O plano pede a trilha "${pedida}", mas o projeto tem a música do usuário, que vence (D17).`,
        dica: 'Tire o campo "trilha" do decupagem.json se for usar a música do usuário.',
      });
    }
    if (!escolhida) {
      const e = escolherTrilha(catalogo.faixas, { climas: som.musica.climas, energia: energiaAlvo, semente, id: pedida });
      if (pedida && !e) {
        const ids = catalogo.faixas.filter((f) => !f.exemplo).map((f) => f.id);
        throw new ErroSeuEditor('trilha-inexistente', `O plano pede a trilha "${pedida}", que não está no acervo de som.`, {
          dica: ids.length ? `Use um destes ids no campo "trilha" do decupagem.json (ou tire o campo): ${ids.join(', ')}.` : 'O acervo de som está vazio: tire o campo "trilha" do decupagem.json.',
          detalhes: { trilha: pedida, faixas: ids },
        });
      }
      if (e) {
        escolhida = {
          faixa: e.faixa,
          caminho: caminhoSom(e.faixa.arquivo),
          origem: 'acervo',
          escolha: { pontuacao: e.pontuacao, climasEmComum: e.climasEmComum, energiaAlvo, criterio: e.criterio, compativeis: e.compativeis },
        };
      }
    }
    const regioes = regioesDeFala(tl.transcricao.palavras, D, Math.max(0.35, (som.ducking.ataque_ms + som.ducking.liberacao_ms) / 1000 + 0.05));
    const { ancoras, silencios: silenciosPlano } = momentosDoPlano(plano);
    // Plano de som (V12): sai do plano editorial; as regras vêm do nível de densidade.
    const nivelDensidade = metaDensidade(estilo.movimento.ritmo.densidade, plano?.ritmo).nivel;
    const regrasSom = REGRAS_SOM[nivelDensidade];
    // V12: sem os eventos que a composição tirou (fora da tela cheia), se o `compor` já rodou.
    const fora = eventosForaDaTela(pasta, plano);
    const planoSom = plano && fora.size ? { ...plano, eventos: plano.eventos.filter((e) => !fora.has(e.id)) } : plano;
    const eventosSom: EventoSom[] = planoSom
      ? [
          ...eventosSomDoPlano(planoSom, sfxDosPadroes()),
          // Colagem (V09): whoosh na entrada, pop em cada cartão da pilha, no zoom e no destaque (mesmo cronograma da animação).
          ...eventosSomColagem(planoSom.extras, som.sfx.familias),
        ]
      : [];
    const planoSfx = planejarSfx({ eventos: eventosSom, transicoes: transicoesDoProjeto(tl, plano), catalogo: catalogo.sfx, estilo: som.sfx, semente, duracaoS: D, regras: regrasSom, regioesFala: regioes });
    const duracaoSfx = new Map(catalogo.sfx.map((x) => [x.id, x.duracao_s]));
    const ducksSfx = ducksDosSfx(planoSfx.disparos, planoSfx.disparos.map((d) => duracaoSfx.get(d.sfx) ?? 0), regrasSom);
    // Estilo Autos (V24): na legenda datilografada, uma tecla por palavra a −30 dB (fora do ducking).
    const arqIndexComp = join(pasta, 'composicao', 'index.html');
    if (som.sfx.familias.includes('tecla-ui') && existsSync(arqIndexComp)) {
      const m = /<script type="application\/json" id="seueditor-legenda">([\s\S]*?)<\/script>/.exec(readFileSync(arqIndexComp, 'utf8'));
      let legendaComp: Parameters<typeof disparosTeclaLegenda>[0] = null;
      try {
        legendaComp = m ? (JSON.parse(m[1]!) as Parameters<typeof disparosTeclaLegenda>[0]) : null;
      } catch {
        legendaComp = null;
      }
      const teclas = disparosTeclaLegenda<FamiliaSfx>(legendaComp, som.sfx.familias, catalogo.sfx, D);
      if (teclas.length) {
        planoSfx.disparos.push(...teclas);
        planoSfx.disparos.sort((a, b) => a.t - b.t);
      }
    }
    if (!escolhida) {
      avisos.push({
        codigo: 'sem-trilha',
        mensagem: catalogo.faixas.length
          ? 'Nenhuma faixa do catálogo de som pode ser usada (só exemplos): a mixagem saiu sem trilha.'
          : 'Sem trilha: o catálogo de som ainda não tem faixas e o projeto não tem música do usuário. A mixagem saiu só com a voz (e os SFX que houver).',
        dica: `Para usar uma música sua: \`seueditor musica receber <arquivo> --projeto ${projeto.pasta}\` e rode \`seueditor mixar\` de novo.`,
      });
    } else {
      const f = escolhida.faixa;
      progresso(`Montando a trilha (${f.titulo})...`);
      const faixaPcm = await decodificar(ctx, 'decodificar a música', escolhida.caminho, tmp('faixa.f32'), f.duracao_s);
      const durReal = faixaPcm.length / 2 / TAXA;
      const faixaReal = { ...f, duracao_s: Math.min(f.duracao_s, durReal), viradas_s: f.viradas_s.filter((x) => x <= durReal), drops_s: f.drops_s.filter((x) => x <= durReal) };
      const pt0 = planejarTrilha(faixaReal, D, ancoras);
      // V27: cortar na batida (só com o campo do estilo ligado e o BPM da faixa conhecido).
      const nb = estilo.movimento.ritmo.cortar_na_batida && f.bpm ? cortarNaBatida(pt0, faixaPcm, { taxa: TAXA, bpm: f.bpm, duracaoFaixaS: faixaReal.duracao_s, duracaoEdicaoS: D, instantes: instantesDeCorte(tl, planoSom), fps: FPS, crossfadeS: CROSSFADE_LOOP_S }) : null;
      const pt = nb ? nb.plano : pt0;
      const base = montarTrilha(faixaPcm, pt.segmentos, N);
      gravarF32(tmp('trilha-base.f32'), base);
      const medBase = await medir(ctx, 'medir a trilha', tmp('trilha-base.f32'), D);
      const lufsBase = medBase.integradoLufs !== null && Number.isFinite(medBase.integradoLufs) ? medBase.integradoLufs : null;
      // Correção por região de fala: onde a música está mais alta que a média, desce.
      const correcoes = regioes.map(([a, b]) => {
        if (lufsBase === null) return 0;
        const m = medBase.momentaneo.filter(([tm]) => tm - 0.2 >= a && tm - 0.2 <= b);
        if (!m.length) return 0;
        const l = 10 * Math.log10(m.reduce((s, [, v]) => s + 10 ** (v / 10), 0) / m.length);
        return arred(limitar(lufsBase - l, -CORRECAO_MAX_DB, 0), 2);
      });
      const silencios = [...silenciosPlano];
      if (pt.alinhamento && pt.alinhamento.tEdicaoS >= 0.5) silencios.push({ t: pt.alinhamento.tEdicaoS, motivo: `${pt.alinhamento.ponto.tipo} da trilha no ${pt.alinhamento.ancora.tipo} (${pt.alinhamento.ancora.evento})` });
      const silenciosValidos = silencios
        .filter((s) => s.t >= 0.5 && s.t <= D - 0.3)
        .sort((a, b) => a.t - b.t)
        .filter((s, i, l) => i === 0 || s.t - l[i - 1]!.t >= 1);
      const env: ParametrosEnvoltoria = {
        duracaoS: D,
        regioes,
        correcoes,
        falaDb: som.musica.volume_fala_db,
        pausaDb: som.musica.volume_pausa_db,
        ducking: som.ducking.ativo,
        ataqueS: som.ducking.ataque_ms / 1000,
        liberacaoS: som.ducking.liberacao_ms / 1000,
        fadeEntradaS: som.musica.fade_entrada_ms / 1000,
        fadeSaidaS: som.musica.fade_saida_ms / 1000,
        silencios: silenciosValidos.map((s) => s.t),
        sfx: ducksSfx,
      };
      const ganhoBase = lufsBase === null ? 0 : arred(limitar(vozLufs - lufsBase, -40, 30), 2);
      const envAmostrada = amostrarEnvoltoria(env);
      // V22: a trilha desce nos trechos baixos do arco emocional.
      if (plano?.arco?.length) aplicarArcoNaEnvoltoria(envAmostrada, plano.arco, PASSO_ENVOLTORIA_S);
      aplicarEnvoltoria(base, envAmostrada, PASSO_ENVOLTORIA_S, ganhoBase);
      // V21: corte de ambiência do Estúdio Noir (a trilha sem graves no primeiro segundo de cada prancheta).
      if (estilo.id === ID_ESTUDIO_NOIR && plano) passaAltaNosTrechos(base, trechosAmbiencia(plano.eventos, FPS), TAXA);
      // V26: a trilha desce até −30 dB onde o som da cozinha é forte (só com `som.respeitar_ambiente`).
      if (som.respeitar_ambiente) {
        const ambiente = trechosAmbienteForte(voz, TAXA, regioes, vozLufs);
        atenuarNosTrechos(base, ambiente, TAXA, atenuacaoAmbienteDb(som.musica.volume_fala_db));
        if (ambiente.length) avisos.push({ codigo: 'trilha-baixa-no-ambiente', mensagem: `A trilha desceu para ${AMBIENTE.alvoDb} dB em ${ambiente.length} trecho(s) com som forte da cozinha: ${ambiente.map(([a, b]) => `${a.toFixed(1)}–${b.toFixed(1)} s`).join(', ')}.`, detalhes: { trechos: ambiente } });
      }
      trilhaPcm = base;
      for (let i = 0; i < mix.length; i++) mix[i] = mix[i]! + base[i]!;
      if (pt.segmentos.at(-1)!.editIni + (pt.segmentos.at(-1)!.faixaFim - pt.segmentos.at(-1)!.faixaIni) < D - 0.05) {
        avisos.push({ codigo: 'trilha-curta', mensagem: `A faixa "${f.titulo}" é curta demais para repetir e acaba antes do fim do vídeo.`, dica: 'Use uma música mais longa.' });
      }
      trilhaRel = {
        origem: escolhida.origem,
        id: f.id,
        titulo: f.titulo,
        arquivo: escolhida.caminho,
        escolha: escolhida.escolha,
        inicioNaFaixaS: pt.inicioS,
        loopIniS: pt.loopIniS,
        repeticoes: pt.repeticoes,
        segmentos: pt.segmentos.map((s) => ({ faixaIni: arred(s.faixaIni, 4), faixaFim: arred(s.faixaFim, 4), editIni: arred(s.editIni, 4) })),
        alinhamento: pt.alinhamento,
        lufsBase,
        ganhoBaseDb: ganhoBase,
        envoltoria: {
          falaDb: env.falaDb,
          pausaDb: env.pausaDb,
          ducking: env.ducking,
          ataqueMs: som.ducking.ataque_ms,
          liberacaoMs: som.ducking.liberacao_ms,
          fadeEntradaMs: som.musica.fade_entrada_ms,
          fadeSaidaMs: som.musica.fade_saida_ms,
        },
        regioesFala: regioes.map(([a, b], i) => ({ inicio: a, fim: b, correcaoDb: correcoes[i] ?? 0 })),
        miniSilencios: silenciosValidos.map((s) => ({ t: arred(s.t, 4), motivo: s.motivo })),
        ...(nb ? { batida: nb.relatorio } : {}),
      };
      if (!pt.alinhamento && ancoras.length && (f.drops_s.length || f.viradas_s.length)) {
        avisos.push({ codigo: 'trilha-sem-alinhamento', mensagem: 'Nenhum drop ou virada da trilha coube no gancho ou no CTA; a música começa do início.' });
      }
    }
    marcar('trilhaS', t);

    // ------------------------------------------------ 3. SFX (o plano saiu antes da trilha, por causa do ducking)
    t = performance.now();
    const sfxPcm = new Float32Array(N * 2);
    const cacheSfx = new Map<string, Float32Array>();
    const disparosRel: RelatorioMixagem['sfx']['disparos'] = [];
    const porId = new Map(catalogo.sfx.map((s) => [s.id, s]));
    for (const d of planoSfx.disparos) {
      const s = porId.get(d.sfx)!;
      let pcm = cacheSfx.get(s.id);
      if (!pcm) {
        pcm = await decodificar(ctx, `decodificar o SFX ${s.id}`, caminhoSom(s.arquivo), tmp(`sfx-${cacheSfx.size}.f32`), s.duracao_s);
        cacheSfx.set(s.id, pcm);
      }
      const ganhoDb = arred(vozLufs + d.nivelDb - s.loudness.integrado_lufs, 2);
      somarEm(sfxPcm, pcm, Math.round(d.inicioS * TAXA), dbParaLin(ganhoDb));
      disparosRel.push({ ...d, ganhoDb });
    }
    for (let i = 0; i < mix.length; i++) mix[i] = mix[i]! + sfxPcm[i]!;
    // V22: ambiência do B-roll (o som original, filtrado e baixo) nos extras com `manter_ambiencia_db`.
    const ambienciaRel: NonNullable<RelatorioMixagem['ambiencia']> = [];
    for (const a of plano ? pedidosAmbiencia(plano.extras, lerExtras(pasta), pasta, FPS) : []) {
      const arq = tmp(`ambiencia-${ambienciaRel.length}.f32`);
      // Sem faixa de áudio o ffmpeg falha: vira o aviso `ambiencia-muda` abaixo.
      await ffmpeg(ctx, `extrair a ambiência de ${a.id}`, ['-ss', a.midiaInicioS.toFixed(3), '-t', a.duracaoS.toFixed(3), '-i', a.arquivo, '-vn', '-af', FILTRO_AMBIENCIA, ...SAIDA_F32(arq)], 60_000).catch(() => '');
      const pcm = existsSync(arq) ? lerF32(arq) : new Float32Array(0);
      const rms = rmsDbfs(pcm);
      const g = ganhoAmbienciaDb(rms, vozLufs, a.nivelDb);
      if (g !== null) {
        rampasAmbiencia(pcm, TAXA);
        somarEm(mix, pcm, Math.round(a.inicioS * TAXA), dbParaLin(g));
      } else avisos.push({ codigo: 'ambiencia-muda', mensagem: `${a.id}: o B-roll não tem som (ou só silêncio) no trecho; a ambiência ficou de fora.`, detalhes: { extra: a.id } });
      ambienciaRel.push({ extra: a.id, arquivo: a.arquivo, inicioS: arred(a.inicioS, 4), duracaoS: arred(a.duracaoS, 4), nivelDb: a.nivelDb, rmsDbfs: Number.isFinite(rms) ? arred(rms, 2) : null, ganhoDb: g });
    }
    const pedidosSfx = eventosSom.reduce((s, e) => s + e.sfx.length, 0);
    if (pedidosSfx && !catalogo.sfx.filter((s) => !s.exemplo).length) {
      avisos.push({
        codigo: 'sem-sfx',
        mensagem: `O plano pede ${pedidosSfx} SFX, mas o catálogo de som ainda não tem nenhum: a mixagem saiu sem SFX.`,
        dica: 'Os SFX entram quando o acervo for instalado (catálogo de som); nada a fazer no projeto.',
      });
    } else {
      const semSom = planoSfx.substituicoes.filter((x) => x.motivo === 'sem-som');
      if (semSom.length) {
        avisos.push({
          codigo: 'sfx-familia-substituida',
          mensagem: `O acervo de som ainda não tem as famílias ${[...new Set(semSom.map((x) => x.pedida))].join(', ')}: tocou a mais próxima (${semSom.map((x) => `${x.pedida} → ${x.usada}, ${x.vezes}×`).join('; ')}).`,
          dica: 'Quando o acervo do V12 for instalado, rode `seueditor mixar` de novo para ouvir as famílias certas.',
          detalhes: { substituicoes: semSom },
        });
      }
      const perdidas = [...new Set(planoSfx.descartados.filter((x) => x.motivo === 'familia-sem-som').map((x) => x.familia))];
      if (perdidas.length) {
        avisos.push({
          codigo: 'sfx-familia-ausente',
          mensagem: `O catálogo de som não tem SFX das famílias ${perdidas.join(', ')} nem de uma próxima que o estilo use: esses disparos ficaram de fora.`,
          detalhes: { familias: perdidas },
        });
      }
    }
    // Cobertura (V12): fração dos eventos visuais (os do ritmo, sem looks) com pelo menos um SFX.
    const cobertura = plano
      ? coberturaSfx(eventosDensidade(plano, lerCatalogoMotion(), { descartados: fora }).filter((e) => e.origem !== 'look'), planoSfx.disparos)
      : null;
    marcar('sfxS', t);

    // ------------------------------------------------ 4. master
    t = performance.now();
    progresso('Masterizando (limitador e loudnorm em duas passadas)...');
    gravarF32(tmp('mix.f32'), mix);
    const medMix = await medir(ctx, 'medir a mixagem', tmp('mix.f32'), D);
    const mixLufs = medMix.integradoLufs !== null && Number.isFinite(medMix.integradoLufs) ? medMix.integradoLufs : null;
    const alvo = som.loudness.alvo_lufs;
    const picoAlvo = som.loudness.pico_dbtp;
    const ganhoMaster = mixLufs === null || mixLufs <= -60 ? 0 : arred(limitar(alvo - mixLufs, -30, 30), 2);
    if (mixLufs === null || mixLufs <= -60) {
      avisos.push({ codigo: 'audio-mudo', mensagem: 'A mixagem está muda: não dá para normalizar a −14 LUFS.', dica: 'Confira o áudio dos vídeos.' });
    }
    const destino = join(pasta, ARQUIVO_AUDIO_FINAL);
    const tmpFinal = tmp('audio-final.wav');
    let loudnorm: Record<string, string> | null = null;
    let final: Ebur128 | null = null;
    let silencioFinalS = 0;
    let limitadorDb = LIMITES_MASTER_DB[0]!;
    let tentativas = 0;
    for (const lim of LIMITES_MASTER_DB) {
      tentativas++;
      limitadorDb = lim;
      const cadeia = `volume=${ganhoMaster}dB,aresample=192000,alimiter=limit=${lim}dB:attack=2:release=60:level=0:latency=1,aresample=${TAXA}`;
      const ln = `loudnorm=I=${alvo}:TP=${picoAlvo - FOLGA_PICO_DB}:LRA=20`;
      const err1 = await ffmpeg(ctx, 'medir o loudness (1ª passada)', [...ENTRADA_F32(tmp('mix.f32')), '-af', `${cadeia},${ln}:print_format=json`, '-f', 'null', '-'], 120_000 + D * 4000);
      const m1 = interpretarLoudnorm(err1);
      const medidos = m1 && Number.isFinite(Number(m1.input_i)) && Number(m1.input_i) > -60
        ? `:measured_I=${m1.input_i}:measured_TP=${m1.input_tp}:measured_LRA=${m1.input_lra}:measured_thresh=${m1.input_thresh}:offset=${m1.target_offset}:linear=true`
        : '';
      const err2 = await ffmpeg(
        ctx,
        'normalizar o loudness (2ª passada)',
        [...ENTRADA_F32(tmp('mix.f32')), '-af', `${cadeia},${ln}${medidos}:print_format=json,aresample=${TAXA},apad=whole_len=${N},atrim=end_sample=${N}`, '-c:a', 'pcm_s16le', '-ar', String(TAXA), '-ac', '2', tmpFinal],
        120_000 + D * 4000,
      );
      loudnorm = interpretarLoudnorm(err2);
      const errFinal = await ffmpeg(ctx, 'medir o áudio final', ['-i', tmpFinal, '-af', 'ebur128=peak=true,silencedetect=n=-60dB:d=0.25', '-f', 'null', '-'], 60_000 + D * 2000);
      final = interpretarEbur128(errFinal);
      silencioFinalS = silencioNoFim(errFinal, D);
      if (final.picoDbtp === null || final.picoDbtp < picoAlvo) break;
    }
    renameSync(tmpFinal, destino);
    marcar('masterS', t);

    // ------------------------------------------------ 5. medições e relatório
    t = performance.now();
    let ducking: RelatorioMixagem['medicoes']['ducking'] = null;
    const linMaster = dbParaLin(ganhoMaster + (loudnorm?.normalization_type === 'linear' ? Number(loudnorm.target_offset) || 0 : 0));
    if (trilhaPcm && regioes.length) {
      gravarF32(tmp('voz-fala.f32'), recortarRegioes(voz, regioes));
      gravarF32(tmp('trilha-fala.f32'), recortarRegioes(trilhaPcm, regioes));
      const dur = regioes.reduce((s, [a, b]) => s + b - a, 0);
      const mv = await medir(ctx, 'medir a voz nas falas', tmp('voz-fala.f32'), dur);
      const mt = await medir(ctx, 'medir a trilha nas falas', tmp('trilha-fala.f32'), dur);
      const ok = (x: number | null) => (x !== null && Number.isFinite(x) ? arred(x, 2) : null);
      const v = ok(mv.integradoLufs);
      const tr = ok(mt.integradoLufs);
      ducking = { regioesS: arred(dur, 2), vozFalaLufs: v, trilhaFalaLufs: tr, diferencaDb: v !== null && tr !== null ? arred(v - tr, 2) : null };
    }
    let inteligibilidade: RelatorioMixagem['medicoes']['inteligibilidade'] = null;
    if (regioes.length && !vozMuda) {
      const resto = new Float32Array(N * 2);
      for (let i = 0; i < resto.length; i++) resto[i] = (trilhaPcm ? trilhaPcm[i]! : 0) + sfxPcm[i]!;
      inteligibilidade = relacaoVozResto(voz, resto, regioes, { taxa: TAXA });
    }
    let stems: Record<string, string> | null = null;
    if (opcoes.stems) {
      const pastaStems = join(trabalho, 'stems');
      mkdirSync(pastaStems, { recursive: true });
      stems = {};
      for (const [nome, pcm] of [['voz', voz], ['trilha', trilhaPcm], ['sfx', sfxPcm]] as const) {
        if (!pcm) continue;
        const c = Float32Array.from(pcm, (x) => x * linMaster);
        const arq = join(pastaStems, `${nome}.wav`);
        writeFileSync(arq, wavFloat(c));
        stems[nome] = arq;
      }
    }
    const medicoes: RelatorioMixagem['medicoes'] = {
      integradoLufs: final?.integradoLufs ?? null,
      picoDbtp: final?.picoDbtp ?? null,
      lraLu: final?.lraLu ?? null,
      duracaoS: arred(N / TAXA, 4),
      amostras: N,
      silencioFinalS,
      ducking,
      inteligibilidade,
    };
    if (medicoes.integradoLufs === null || Math.abs(medicoes.integradoLufs - alvo) > 1 || medicoes.picoDbtp === null || !(medicoes.picoDbtp < picoAlvo)) {
      avisos.push({
        codigo: 'mixagem-fora-do-alvo',
        mensagem: `O áudio final mediu ${medicoes.integradoLufs ?? '?'} LUFS e pico de ${medicoes.picoDbtp ?? '?'} dBTP (alvo: ${alvo} ±1 LUFS, pico abaixo de ${picoAlvo} dBTP).`,
        dica: 'Rode `seueditor mixar` de novo; se repetir, mande o audio-final.json para o suporte.',
      });
    }
    if (silencioFinalS > 0.5 && !vozMuda) {
      avisos.push({ codigo: 'silencio-no-fim', mensagem: `O áudio final termina com ${silencioFinalS.toFixed(2)} s de silêncio.`, dica: 'Confira o fim da timeline (cortes) ou use uma trilha que vá até o fim.' });
    }
    if (loudnorm && loudnorm.normalization_type && loudnorm.normalization_type !== 'linear') {
      avisos.push({ codigo: 'normalizacao-dinamica', mensagem: 'O loudnorm não conseguiu normalizar de forma linear e usou o modo dinâmico (a dinâmica da mixagem mudou um pouco).' });
    }
    if (ducking && ducking.diferencaDb !== null && ducking.diferencaDb < 18) {
      avisos.push({ codigo: 'trilha-alta-na-fala', mensagem: `Nas falas, a trilha ficou só ${ducking.diferencaDb} dB abaixo da voz (mínimo: 18 dB).`, dica: 'Baixe `som.musica.volume_fala_db` no estilo.' });
    }

    if (inteligibilidade?.fracaoAcima !== null && inteligibilidade?.fracaoAcima !== undefined && inteligibilidade.fracaoAcima < FRACAO_INTELIGIVEL) {
      avisos.push({
        codigo: 'voz-pouco-inteligivel',
        mensagem: `Nas falas, só ${(inteligibilidade.fracaoAcima * 100).toFixed(0)}% das janelas de 400 ms têm a voz ${inteligibilidade.limiarDb} dB ou mais acima da trilha e dos SFX (mínimo: ${FRACAO_INTELIGIVEL * 100}%).`,
        dica: 'Baixe `som.sfx.volume_db` ou `som.musica.volume_fala_db` no estilo, ou tire SFX de cima das falas.',
        detalhes: { inteligibilidade },
      });
    }
    if (cobertura && nivelDensidade === 'intenso' && cobertura.eventos && cobertura.fracao < COBERTURA_MIN_INTENSO) {
      avisos.push({
        codigo: 'sfx-cobertura-baixa',
        mensagem: `Só ${(cobertura.fracao * 100).toFixed(0)}% dos eventos visuais têm SFX (meta do ritmo intenso: ${COBERTURA_MIN_INTENSO * 100}%).`,
        detalhes: { semSfx: cobertura.semSfx },
      });
    }

    const relatorio: RelatorioMixagem = {
      versao: 1,
      mixador: VERSAO_MIXADOR,
      projeto: projeto.pasta,
      geradoEm: new Date().toISOString().replace(/\.\d{3}Z$/, 'Z'),
      arquivo: ARQUIVO_AUDIO_FINAL,
      estilo: estilo.id,
      aprendizado: efetivo.aprendizado,
      semente,
      duracaoS: arred(D, 4),
      quadros,
      alvo: { lufs: alvo, picoDbtp: picoAlvo },
      entradas: { timeline: 'timeline.json', decupagem: plano ? ARQUIVO_DECUPAGEM : null, catalogo: arqCatalogo, musicaUsuario: usuario ? usuario.caminho : null },
      voz: {
        filtros: `${limpeza},${tratamento}`,
        brutaLufs: arred(brutaLufs, 2),
        tratadaLufs: medVoz.integradoLufs !== null && Number.isFinite(medVoz.integradoLufs) ? arred(medVoz.integradoLufs, 2) : null,
        tratadaPicoDbtp: medVoz.picoDbtp,
        ruidoDb,
        ganhoInicialDb: ganhoVoz,
      },
      trilha: trilhaRel,
      ...(ambienciaRel.length ? { ambiencia: ambienciaRel } : {}),
      sfx: {
        nivelDensidade,
        regras: regrasSom,
        cobertura,
        disparos: disparosRel,
        descartados: planoSfx.descartados,
        familiasSemSom: planoSfx.familiasSemSom,
        substituicoes: planoSfx.substituicoes,
        porSegundo: arred(planoSfx.disparos.length / Math.max(D, 1e-6), 2),
      },
      master: { mixLufs, ganhoInicialDb: ganhoMaster, limitadorDb, tentativas, loudnorm, normalizacao: loudnorm?.normalization_type ?? null },
      medicoes,
      stems,
      tempos,
    };
    marcar('medicoesS', t);
    tempos.totalS = arred((performance.now() - t0) / 1000, 2);
    const arquivoRelatorio = join(pasta, ARQUIVO_RELATORIO_MIXAGEM);
    gravarJson(arquivoRelatorio, relatorio);
    return { relatorio, avisos, arquivo: destino, arquivoRelatorio };
  } finally {
    if (!opcoes.manterIntermediarios) {
      if (opcoes.stems) {
        for (const nome of readdirSync(trabalho)) if (nome !== 'stems') rmSync(join(trabalho, nome), { force: true });
      } else rmSync(trabalho, { recursive: true, force: true });
    }
  }
}
