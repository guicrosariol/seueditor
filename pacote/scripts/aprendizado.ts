// Leitura do `aprendizado.md` do usuário (planejamento, seção 7; D14).
//
// O `aprendizado.md` é Markdown livre: preferências que o agente aprendeu nas
// revisões (T19 escreve nele). A parte que a máquina aplica sozinha são os
// ajustes numéricos de cortes, numa seção `Cortes` (de qualquer nível de
// título) com itens `- chave: valor`:
//
//   ## Cortes
//   - silencio_min_ms: 600        # pediu cortes menos secos (2026-12-05)
//   - respiro_ms: 150
//   - preservar_pausa_dramatica: sim
//
// Chaves: as da seção `cortes` do estilo.json (`silencio_min_ms`,
// `respiro_ms`, `pausa_dramatica_max_ms` em milissegundos inteiros;
// `manter_ultima_tentativa`, `remover_tropecos`, `preservar_pausa_dramatica`
// com sim/não). O valor vai até o primeiro espaço seguido de `#`, `(` ou `—`
// (o resto é comentário). Linhas em prosa dentro da seção são ignoradas, sem
// aviso. Chave desconhecida ou valor inválido geram aviso e são ignorados.
// Vale a última ocorrência de cada chave. O resto do arquivo é ignorado.
//
// T19 amplia o formato com mais três seções, no mesmo estilo `- chave: valor`,
// que viram ajustes do estilo (o aprendizado vence o estilo; a marca do
// perfil.md continua mexendo só em cores, fontes e logo):
//
//   ## Audio        (ou "Áudio") → `som.<chave>`        ex.: musica.volume_fala_db: -26
//   ## Legenda                   → `camera_e_legenda.legenda.<chave>`  ex.: tamanho_px: 76
//   ## Visual                    → punch-in e ritmo     ex.: punch_in.ativo: não
//
// Linhas `- texto livre` (sem `chave:` no começo) são **notas** de gosto que
// a máquina não aplica: o agente lê e segue (ex.: "- Não usar texto atrás da
// pessoa."). `aprendizado gravar|listar|esquecer` (comandos/aprendizado.ts)
// escreve, lista e apaga itens sem estragar o resto do arquivo.

import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Mensagem } from './cli.ts';
import { carregarEstilo, validarEstilo, type Estilo, type EstiloLocalizado } from './estilo.ts';
import { pastaSeuEditor, type Ambiente } from './pastas.ts';

export const ARQUIVO_APRENDIZADO = 'aprendizado.md';

export type ParametrosCortes = Estilo['cortes'] & { pausa_dramatica_max_ms: number };

/** Valor padrão de `pausa_dramatica_max_ms` quando o estilo não define (D14). */
export const PAUSA_DRAMATICA_MAX_PADRAO_MS = 700;

type Faixa = { tipo: 'ms'; min: number; max: number } | { tipo: 'bool' };

/** Chaves aceitas em `## Cortes`, com as mesmas faixas do `estilo.schema.json`. */
export const CHAVES_CORTES: Readonly<Record<keyof ParametrosCortes, Faixa>> = {
  silencio_min_ms: { tipo: 'ms', min: 100, max: 5000 },
  respiro_ms: { tipo: 'ms', min: 0, max: 1000 },
  pausa_dramatica_max_ms: { tipo: 'ms', min: 0, max: 5000 },
  manter_ultima_tentativa: { tipo: 'bool' },
  remover_tropecos: { tipo: 'bool' },
  preservar_pausa_dramatica: { tipo: 'bool' },
};

export type AjustesCortes = Partial<ParametrosCortes>;

export type AprendizadoLido = {
  /** Caminho lido, ou `null` se não existe. */
  caminho: string | null;
  cortes: AjustesCortes;
  avisos: Mensagem[];
};

export function caminhoAprendizado(env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), ARQUIVO_APRENDIZADO);
}

function semAcento(s: string): string {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
}

const VERDADEIRO = new Set(['sim', 's', 'true', 'verdadeiro', 'ligado', 'yes']);
const FALSO = new Set(['nao', 'n', 'false', 'falso', 'desligado', 'no']);

/** Lê a seção `Cortes` de um texto de `aprendizado.md`. */
export function lerAjustesCortes(texto: string, origem = ARQUIVO_APRENDIZADO): { cortes: AjustesCortes; avisos: Mensagem[] } {
  const cortes: Record<string, number | boolean> = {};
  const avisos: Mensagem[] = [];
  let dentro = false;
  const linhas = texto.split(/\r?\n/);
  for (let n = 0; n < linhas.length; n++) {
    const linha = linhas[n]!;
    const titulo = /^\s{0,3}#{1,6}\s+(.*?)\s*#*\s*$/.exec(linha);
    if (titulo) {
      dentro = semAcento(titulo[1]!) === 'cortes';
      continue;
    }
    if (!dentro) continue;
    const item = /^\s*[-*+]\s+`?([A-Za-z_][\w]*)`?\s*:\s*(.*)$/.exec(linha);
    if (!item) continue;
    const chave = item[1]!.toLowerCase();
    const valorBruto = item[2]!.split(/\s+(?:#|\(|—|--|\/\/)/)[0]!.replace(/[`*]/g, '').trim();
    const faixa = (CHAVES_CORTES as Record<string, Faixa>)[chave];
    if (!faixa) {
      avisos.push({
        codigo: 'aprendizado-chave-desconhecida',
        mensagem: `${origem}, linha ${n + 1}: a chave "${chave}" não é um ajuste de cortes e foi ignorada.`,
        dica: `Chaves aceitas em "## Cortes": ${Object.keys(CHAVES_CORTES).join(', ')}.`,
      });
      continue;
    }
    if (faixa.tipo === 'bool') {
      const v = semAcento(valorBruto);
      if (VERDADEIRO.has(v)) cortes[chave] = true;
      else if (FALSO.has(v)) cortes[chave] = false;
      else avisos.push(valorInvalido(origem, n, chave, valorBruto, 'use sim ou não'));
      continue;
    }
    const m = /^(\d+)\s*(ms)?$/i.exec(valorBruto);
    const numero = m ? Number(m[1]) : NaN;
    if (!Number.isInteger(numero) || numero < faixa.min || numero > faixa.max) {
      avisos.push(valorInvalido(origem, n, chave, valorBruto, `use um inteiro de ${faixa.min} a ${faixa.max} (milissegundos)`));
      continue;
    }
    cortes[chave] = numero;
  }
  return { cortes: cortes as AjustesCortes, avisos };
}

function valorInvalido(origem: string, n: number, chave: string, valor: string, dica: string): Mensagem {
  return {
    codigo: 'aprendizado-valor-invalido',
    mensagem: `${origem}, linha ${n + 1}: valor inválido para "${chave}" ("${valor}"); ajuste ignorado.`,
    dica: `Para ${chave}, ${dica}.`,
  };
}

/** Lê `aprendizado.md` (da pasta de trabalho, ou o caminho dado). Arquivo ausente = sem ajustes. */
export function lerAprendizado(caminho: string = caminhoAprendizado()): AprendizadoLido {
  if (!existsSync(caminho)) return { caminho: null, cortes: {}, avisos: [] };
  const { cortes, avisos } = lerAjustesCortes(readFileSync(caminho, 'utf8'), caminho);
  return { caminho, cortes, avisos };
}

export type ParametrosEfetivos = {
  parametros: ParametrosCortes;
  /** De onde veio cada valor. */
  origem: Record<keyof ParametrosCortes, 'estilo' | 'aprendizado' | 'padrao'>;
  avisos: Mensagem[];
};

/**
 * Junta a seção `cortes` do estilo com os ajustes do aprendizado (o
 * aprendizado vence). Se o resultado violar a regra do estilo (respiro menor
 * que a metade do silêncio mínimo), o respiro é reduzido e há aviso.
 */
export function mesclarCortes(estilo: Estilo['cortes'], ajustes: AjustesCortes = {}): ParametrosEfetivos {
  const avisos: Mensagem[] = [];
  const base: ParametrosCortes = {
    ...estilo,
    pausa_dramatica_max_ms: estilo.pausa_dramatica_max_ms ?? PAUSA_DRAMATICA_MAX_PADRAO_MS,
  };
  const origem = {} as ParametrosEfetivos['origem'];
  for (const k of Object.keys(CHAVES_CORTES) as (keyof ParametrosCortes)[]) {
    origem[k] = k === 'pausa_dramatica_max_ms' && estilo.pausa_dramatica_max_ms === undefined ? 'padrao' : 'estilo';
  }
  const p = { ...base } as Record<string, number | boolean>;
  for (const [k, v] of Object.entries(ajustes)) {
    if (v === undefined) continue;
    p[k] = v;
    origem[k as keyof ParametrosCortes] = 'aprendizado';
  }
  const parametros = p as ParametrosCortes;
  if (parametros.respiro_ms * 2 >= parametros.silencio_min_ms) {
    const novo = Math.max(0, Math.floor((parametros.silencio_min_ms - 1) / 2));
    avisos.push({
      codigo: 'respiro-ajustado',
      mensagem: `O respiro (${parametros.respiro_ms} ms) passava da metade do silêncio mínimo (${parametros.silencio_min_ms} ms); usei ${novo} ms.`,
      dica: 'Ajuste respiro_ms ou silencio_min_ms no aprendizado.md.',
    });
    parametros.respiro_ms = novo;
  }
  return { parametros, origem, avisos };
}

// ================================================================ T19: seções Audio, Legenda e Visual

export type SecaoAprendizado = 'cortes' | 'audio' | 'legenda' | 'visual';
export const SECOES_APRENDIZADO: readonly SecaoAprendizado[] = ['cortes', 'audio', 'legenda', 'visual'];

/** Título de cada seção no arquivo. */
export const TITULOS_SECAO: Readonly<Record<SecaoAprendizado, string>> = {
  cortes: 'Cortes',
  audio: 'Audio',
  legenda: 'Legenda',
  visual: 'Visual',
};

type TipoValor = 'numero' | 'inteiro' | 'bool' | 'texto';
type ChaveEstilo = { caminho: string; tipo: TipoValor; descricao: string };

/**
 * Chaves aceitas nas seções que mexem no estilo. `caminho` é o campo do
 * `estilo.json`; as faixas e as opções são as do `estilo.schema.json`
 * (conferidas aplicando o valor e validando o estilo inteiro).
 */
export const CHAVES_ESTILO: Readonly<Record<Exclude<SecaoAprendizado, 'cortes'>, Readonly<Record<string, ChaveEstilo>>>> = {
  audio: {
    'musica.volume_fala_db': { caminho: 'som.musica.volume_fala_db', tipo: 'numero', descricao: 'trilha durante a fala, em dB relativos à voz (mais negativo = mais baixa)' },
    'musica.volume_pausa_db': { caminho: 'som.musica.volume_pausa_db', tipo: 'numero', descricao: 'trilha nas pausas, em dB relativos à voz' },
    'musica.fade_entrada_ms': { caminho: 'som.musica.fade_entrada_ms', tipo: 'inteiro', descricao: 'fade de entrada da trilha (ms)' },
    'musica.fade_saida_ms': { caminho: 'som.musica.fade_saida_ms', tipo: 'inteiro', descricao: 'fade de saída da trilha (ms)' },
    'sfx.volume_db': { caminho: 'som.sfx.volume_db', tipo: 'numero', descricao: 'nível dos efeitos sonoros (dB; -16 é o neutro)' },
    'sfx.intensidade': { caminho: 'som.sfx.intensidade', tipo: 'texto', descricao: 'nenhuma | sutil | moderada | forte' },
    'voz.compressao': { caminho: 'som.voz.compressao', tipo: 'texto', descricao: 'nenhuma | suave | media | forte' },
    'ducking.ataque_ms': { caminho: 'som.ducking.ataque_ms', tipo: 'inteiro', descricao: 'quanto antes da fala a trilha desce (ms)' },
    'ducking.liberacao_ms': { caminho: 'som.ducking.liberacao_ms', tipo: 'inteiro', descricao: 'quanto depois da fala a trilha volta (ms)' },
  },
  legenda: {
    tamanho_px: { caminho: 'camera_e_legenda.legenda.tamanho_px', tipo: 'numero', descricao: 'tamanho da letra (px no 1080×1920)' },
    tipo: { caminho: 'camera_e_legenda.legenda.tipo', tipo: 'texto', descricao: 'palavra-ativa | mista | caixa-progressiva' },
    caixa: { caminho: 'camera_e_legenda.legenda.caixa', tipo: 'texto', descricao: 'alta | baixa | original' },
    cor_ativa: { caminho: 'camera_e_legenda.legenda.cor_ativa', tipo: 'texto', descricao: 'cor da palavra falada (nome do estilo ou #hex)' },
    cor_inativa: { caminho: 'camera_e_legenda.legenda.cor_inativa', tipo: 'texto', descricao: 'cor das outras palavras (nome do estilo ou #hex)' },
    destaque_ativa: { caminho: 'camera_e_legenda.legenda.destaque_ativa', tipo: 'texto', descricao: 'cor | caixa | sublinhado' },
    escala_ativa: { caminho: 'camera_e_legenda.legenda.escala_ativa', tipo: 'numero', descricao: 'quanto a palavra falada cresce (1 a 1,5)' },
    'contorno.largura_px': { caminho: 'camera_e_legenda.legenda.contorno.largura_px', tipo: 'numero', descricao: 'espessura do contorno (px)' },
    posicao: { caminho: 'camera_e_legenda.legenda.posicao', tipo: 'texto', descricao: 'terco-inferior-safe | centro | terco-superior-safe' },
    linha_base_pct: { caminho: 'camera_e_legenda.legenda.linha_base_pct', tipo: 'numero', descricao: 'altura da linha da legenda (% do quadro)' },
    max_palavras_por_linha: { caminho: 'camera_e_legenda.legenda.max_palavras_por_linha', tipo: 'inteiro', descricao: 'palavras por linha (1 a 8)' },
    max_linhas: { caminho: 'camera_e_legenda.legenda.max_linhas', tipo: 'inteiro', descricao: 'linhas por frase (1 a 3)' },
    max_chars_por_linha: { caminho: 'camera_e_legenda.legenda.max_chars_por_linha', tipo: 'inteiro', descricao: 'caracteres por linha (4 a 40)' },
  },
  visual: {
    'punch_in.ativo': { caminho: 'camera_e_legenda.punch_in.ativo', tipo: 'bool', descricao: 'usa punch-in (zoom) na pessoa' },
    'punch_in.nos_cortes': { caminho: 'camera_e_legenda.punch_in.nos_cortes', tipo: 'bool', descricao: 'punch-in automático nos cortes' },
    'punch_in.escala': { caminho: 'movimento.punch_in.escala', tipo: 'numero', descricao: 'força do punch-in (1 a 1,5)' },
    'ritmo.densidade_motion': { caminho: 'movimento.ritmo.densidade_motion', tipo: 'texto', descricao: 'baixa | media | alta (quanto motion por minuto)' },
    'ritmo.densidade': { caminho: 'movimento.ritmo.densidade', tipo: 'texto', descricao: 'calmo | padrao | intenso (eventos visuais por minuto)' },
    'ritmo.max_motion_seguido_s': { caminho: 'movimento.ritmo.max_motion_seguido_s', tipo: 'numero', descricao: 'máximo de motion pesado seguido (s)' },
    'ritmo.transicao_padrao': { caminho: 'movimento.ritmo.transicao_padrao', tipo: 'texto', descricao: 'corte-seco | flash | whip | dissolver' },
  },
};

export type ValorAprendizado = number | boolean | string;

export type ItemAprendizado = {
  /** `audio/musica.volume_fala_db` para ajustes; `visual/nota-2` para notas (contadas por seção, a partir de 1). */
  id: string;
  secao: SecaoAprendizado;
  tipo: 'ajuste' | 'nota';
  /** Ajuste: a chave. Nota: null. */
  chave: string | null;
  /** Ajuste: o valor interpretado. Nota: o texto. */
  valor: ValorAprendizado;
  /** O que vem depois de ` # ` (motivo, data). */
  comentario: string | null;
  /** Linha no arquivo (1 = primeira). */
  linha: number;
};

export type AprendizadoCompleto = {
  caminho: string | null;
  cortes: AjustesCortes;
  /** Ajustes de estilo por seção (chave → valor), já interpretados. */
  estilo: Record<Exclude<SecaoAprendizado, 'cortes'>, Record<string, ValorAprendizado>>;
  itens: ItemAprendizado[];
  /** Todos os avisos (cortes e estilo). */
  avisos: Mensagem[];
  /** Só os avisos das seções Audio, Legenda e Visual. */
  avisosEstilo: Mensagem[];
};

/** Seção de um título de Markdown (`## Áudio` → `audio`), ou null. */
export function secaoDoTitulo(titulo: string): SecaoAprendizado | null {
  const t = semAcento(titulo).replace(/[^a-z]/g, '');
  if (t === 'cortes') return 'cortes';
  if (t === 'audio' || t === 'som') return 'audio';
  if (t === 'legenda' || t === 'legendas') return 'legenda';
  if (t === 'visual') return 'visual';
  return null;
}

const RE_TITULO = /^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/;
const RE_ITEM_CHAVE = /^\s*[-*+]\s+`?([A-Za-z_][\w.]*)`?\s*:\s*(.*)$/;
const RE_ITEM = /^\s*[-*+]\s+(.+?)\s*$/;

function separarComentario(resto: string): { valor: string; comentario: string | null } {
  const m = /^(.*?)\s+(#|\(|—|--|\/\/)\s*(.*)$/.exec(resto);
  const valor = (m ? m[1]! : resto).replace(/[`*]/g, '').trim();
  const comentario = m ? (m[2] === '(' ? m[3]!.replace(/\)\s*$/, '') : m[3]!).trim() || null : null;
  return { valor, comentario };
}

/** Interpreta um valor de texto para o tipo pedido; null se não serve. */
export function interpretarValor(bruto: string, tipo: TipoValor): ValorAprendizado | null {
  const v = bruto.trim();
  if (tipo === 'bool') {
    const s = semAcento(v);
    if (VERDADEIRO.has(s)) return true;
    if (FALSO.has(s)) return false;
    return null;
  }
  if (tipo === 'numero' || tipo === 'inteiro') {
    const m = /^([+-]?\d+(?:[.,]\d+)?)\s*(ms|db|px|s|%)?$/i.exec(v);
    if (!m) return null;
    const n = Number(m[1]!.replace(',', '.'));
    if (!Number.isFinite(n)) return null;
    if (tipo === 'inteiro' && !Number.isInteger(n)) return null;
    return n;
  }
  return v ? v : null;
}

/** Lê todas as seções de um texto de `aprendizado.md`. */
export function lerAprendizadoTexto(texto: string, origem = ARQUIVO_APRENDIZADO): Omit<AprendizadoCompleto, 'caminho'> {
  const { cortes, avisos: avisosCortes } = lerAjustesCortes(texto, origem);
  const avisos: Mensagem[] = [];
  const estilo: AprendizadoCompleto['estilo'] = { audio: {}, legenda: {}, visual: {} };
  const itens: ItemAprendizado[] = [];
  const notas: Record<SecaoAprendizado, number> = { cortes: 0, audio: 0, legenda: 0, visual: 0 };
  let secao: SecaoAprendizado | null = null;
  const linhas = texto.split(/\r?\n/);
  for (let n = 0; n < linhas.length; n++) {
    const linha = linhas[n]!;
    const titulo = RE_TITULO.exec(linha);
    if (titulo) {
      secao = secaoDoTitulo(titulo[2]!);
      continue;
    }
    if (!secao) continue;
    const kv = RE_ITEM_CHAVE.exec(linha);
    if (kv) {
      const chave = secao === 'cortes' ? kv[1]!.toLowerCase() : kv[1]!;
      const { valor: bruto, comentario } = separarComentario(kv[2]!);
      if (secao === 'cortes') {
        // Valor e avisos já tratados por lerAjustesCortes; aqui só o item.
        const faixa = (CHAVES_CORTES as Record<string, Faixa>)[chave];
        if (!faixa) continue;
        const valor = interpretarValor(bruto, faixa.tipo === 'bool' ? 'bool' : 'inteiro');
        if (valor === null) continue;
        itens.push({ id: `cortes/${chave}`, secao, tipo: 'ajuste', chave, valor, comentario, linha: n + 1 });
        continue;
      }
      const def = CHAVES_ESTILO[secao][chave];
      if (!def) {
        avisos.push({
          codigo: 'aprendizado-chave-desconhecida',
          mensagem: `${origem}, linha ${n + 1}: a chave "${chave}" não é um ajuste de ${TITULOS_SECAO[secao]} e foi ignorada.`,
          dica: `Chaves aceitas em "## ${TITULOS_SECAO[secao]}": ${Object.keys(CHAVES_ESTILO[secao]).join(', ')}. Para uma preferência em texto livre, escreva a linha sem "chave:".`,
        });
        continue;
      }
      const valor = interpretarValor(bruto, def.tipo);
      if (valor === null) {
        avisos.push(valorInvalido(origem, n, chave, bruto, `use ${def.descricao}`));
        continue;
      }
      estilo[secao][chave] = valor;
      const i = itens.findIndex((x) => x.id === `${secao}/${chave}`);
      if (i >= 0) itens.splice(i, 1);
      itens.push({ id: `${secao}/${chave}`, secao, tipo: 'ajuste', chave, valor, comentario, linha: n + 1 });
      continue;
    }
    const item = RE_ITEM.exec(linha);
    if (item) {
      notas[secao]++;
      itens.push({ id: `${secao}/nota-${notas[secao]}`, secao, tipo: 'nota', chave: null, valor: item[1]!, comentario: null, linha: n + 1 });
    }
  }
  // Cortes: vale a última ocorrência (mesma regra de lerAjustesCortes).
  const vistos = new Set<string>();
  const finais: ItemAprendizado[] = [];
  for (let k = itens.length - 1; k >= 0; k--) {
    const it = itens[k]!;
    if (it.tipo === 'ajuste' && vistos.has(it.id)) continue;
    vistos.add(it.id);
    finais.unshift(it);
  }
  return { cortes, estilo, itens: finais, avisos: [...avisosCortes, ...avisos], avisosEstilo: avisos };
}

/** Lê o `aprendizado.md` inteiro (todas as seções). Arquivo ausente = vazio. */
export function lerAprendizadoCompleto(caminho: string = caminhoAprendizado()): AprendizadoCompleto {
  if (!existsSync(caminho)) return { caminho: null, cortes: {}, estilo: { audio: {}, legenda: {}, visual: {} }, itens: [], avisos: [], avisosEstilo: [] };
  return { caminho, ...lerAprendizadoTexto(readFileSync(caminho, 'utf8'), caminho) };
}

function lerCaminho(obj: unknown, caminho: string): unknown {
  let atual = obj as Record<string, unknown> | undefined;
  for (const parte of caminho.split('.')) {
    if (atual === null || typeof atual !== 'object') return undefined;
    atual = atual[parte] as Record<string, unknown> | undefined;
  }
  return atual;
}

function escreverCaminho(obj: unknown, caminho: string, valor: unknown): void {
  const partes = caminho.split('.');
  let atual = obj as Record<string, unknown>;
  for (const parte of partes.slice(0, -1)) atual = atual[parte] as Record<string, unknown>;
  atual[partes.at(-1)!] = valor;
}

/** Valor efetivo de um campo do estilo (para o `--delta`). */
export function valorDoEstilo(estilo: Estilo, secao: Exclude<SecaoAprendizado, 'cortes'>, chave: string): unknown {
  const def = CHAVES_ESTILO[secao][chave];
  return def ? lerCaminho(estilo, def.caminho) : undefined;
}

export type AjusteAplicado = { id: string; caminho: string; valor: ValorAprendizado; anterior: unknown };

/**
 * Aplica as seções Audio, Legenda e Visual do aprendizado ao estilo (o
 * aprendizado vence). Cada ajuste é conferido sozinho contra o schema e as
 * regras do estilo; um valor que quebraria o estilo é ignorado, com aviso.
 * A seção Cortes fica com `mesclarCortes` (o `cortes sugerir` a aplica).
 * Não altera o estilo recebido.
 */
export function aplicarAprendizado(estilo: Estilo, ajustes: AprendizadoCompleto['estilo']): { estilo: Estilo; aplicados: AjusteAplicado[]; avisos: Mensagem[] } {
  const final = structuredClone(estilo);
  const aplicados: AjusteAplicado[] = [];
  const avisos: Mensagem[] = [];
  for (const secao of ['audio', 'legenda', 'visual'] as const) {
    for (const [chave, valor] of Object.entries(ajustes[secao] ?? {})) {
      const def = CHAVES_ESTILO[secao][chave];
      if (!def) continue;
      const anterior = lerCaminho(final, def.caminho);
      escreverCaminho(final, def.caminho, valor);
      const problemas = validarEstilo(final);
      if (problemas.length) {
        escreverCaminho(final, def.caminho, anterior);
        avisos.push({
          codigo: 'aprendizado-valor-invalido',
          mensagem: `aprendizado.md: "${chave}: ${valor}" (${TITULOS_SECAO[secao]}) não vale para o estilo ${estilo.id} e foi ignorado: ${problemas[0]!.mensagem}`,
          dica: `Corrija com \`seueditor aprendizado gravar --secao ${secao} --chave ${chave} --valor <valor>\` ou apague com \`seueditor aprendizado esquecer ${secao}/${chave}\`.`,
        });
        continue;
      }
      aplicados.push({ id: `${secao}/${chave}`, caminho: def.caminho, valor, anterior });
    }
  }
  return { estilo: final, aplicados, avisos };
}

export type EstiloEfetivo = { estilo: Estilo; aprendizado: { arquivo: string | null; aplicados: AjusteAplicado[] }; avisos: Mensagem[] } & EstiloLocalizado;

/**
 * Carrega o estilo e aplica o `aprendizado.md` (Audio, Legenda, Visual).
 * `aprendizado`: caminho do arquivo; `null` ignora o aprendizado; omitido usa
 * o da pasta de trabalho (se existir).
 */
export function carregarEstiloEfetivo(ref: string, opcoes: { aprendizado?: string | null; env?: Ambiente } = {}): EstiloEfetivo {
  const env = opcoes.env ?? process.env;
  const base = carregarEstilo(ref, env);
  if (opcoes.aprendizado === null) return { ...base, aprendizado: { arquivo: null, aplicados: [] }, avisos: [] };
  const lido = lerAprendizadoCompleto(opcoes.aprendizado ?? caminhoAprendizado(env));
  const { estilo, aplicados, avisos } = aplicarAprendizado(base.estilo, lido.estilo);
  return { ...base, estilo, aprendizado: { arquivo: lido.caminho, aplicados }, avisos: [...lido.avisosEstilo, ...avisos] };
}

// ---------------------------------------------------------------- escrita

/** Modelo de um `aprendizado.md` novo. */
export function modeloAprendizado(): string {
  return [
    '# Aprendizado',
    '',
    'Preferências que o Seu Editor aprendeu com os seus pedidos de ajuste. Elas valem para os próximos vídeos.',
    'Para esquecer uma, peça ao agente ("esquece que eu gosto da música baixa").',
    '',
    ...SECOES_APRENDIZADO.flatMap((s) => [`## ${TITULOS_SECAO[s]}`, '']),
  ].join('\n');
}

type Bloco = { secao: SecaoAprendizado; titulo: number; fim: number };

function blocosDeSecao(linhas: string[]): Bloco[] {
  const blocos: Bloco[] = [];
  let aberto: Bloco | null = null;
  for (let n = 0; n < linhas.length; n++) {
    const t = RE_TITULO.exec(linhas[n]!);
    if (!t) continue;
    if (aberto) {
      aberto.fim = n;
      aberto = null;
    }
    const s = secaoDoTitulo(t[2]!);
    if (s) {
      aberto = { secao: s, titulo: n, fim: linhas.length };
      blocos.push(aberto);
    }
  }
  return blocos;
}

/** Garante a seção no texto; devolve as linhas e o bloco (o último, se houver mais de um). */
function garantirSecao(texto: string, secao: SecaoAprendizado): { linhas: string[]; bloco: Bloco } {
  let linhas = (texto.trim() ? texto : modeloAprendizado()).replace(/\r\n/g, '\n').replace(/\n*$/, '').split('\n');
  let bloco = blocosDeSecao(linhas).filter((b) => b.secao === secao).at(-1);
  if (!bloco) {
    linhas = [...linhas, '', `## ${TITULOS_SECAO[secao]}`, ''];
    bloco = blocosDeSecao(linhas).filter((b) => b.secao === secao).at(-1)!;
  }
  return { linhas, bloco };
}

function inserirNoBloco(linhas: string[], bloco: Bloco, linha: string): string[] {
  // Depois do último item da seção (ou logo depois do título).
  let pos = bloco.titulo + 1;
  for (let n = bloco.titulo + 1; n < bloco.fim; n++) if (RE_ITEM.test(linhas[n]!)) pos = n + 1;
  const novo = [...linhas.slice(0, pos), linha, ...linhas.slice(pos)];
  // Uma linha em branco entre o título e o primeiro item.
  if (pos === bloco.titulo + 1) novo.splice(pos, 0, '');
  return novo;
}

function finalizar(linhas: string[]): string {
  return linhas.join('\n').replace(/\n{3,}/g, '\n\n').replace(/\n*$/, '\n');
}

function formatarValor(v: ValorAprendizado): string {
  if (typeof v === 'boolean') return v ? 'sim' : 'não';
  return String(v);
}

/**
 * Grava (ou troca) `- chave: valor   # comentário` na seção. Remove as outras
 * ocorrências da mesma chave na seção (vale uma por chave). Devolve o texto novo.
 */
export function gravarAjusteTexto(texto: string, secao: SecaoAprendizado, chave: string, valor: ValorAprendizado, comentario?: string): string {
  const { linhas, bloco } = garantirSecao(texto, secao);
  const linhaNova = `- ${chave}: ${formatarValor(valor)}${comentario ? `   # ${comentario.replace(/\s+/g, ' ').trim()}` : ''}`;
  const blocos = blocosDeSecao(linhas).filter((b) => b.secao === secao);
  const mesma = (l: string) => {
    const m = RE_ITEM_CHAVE.exec(l);
    return !!m && (secao === 'cortes' ? m[1]!.toLowerCase() : m[1]!) === chave;
  };
  // Troca no lugar a última ocorrência; apaga as demais.
  let alvo = -1;
  for (const b of blocos) for (let n = b.titulo + 1; n < b.fim; n++) if (mesma(linhas[n]!)) alvo = n;
  if (alvo >= 0) {
    const novo = linhas.map((l, n) => (n === alvo ? linhaNova : l));
    const apagar = new Set<number>();
    for (const b of blocos) for (let n = b.titulo + 1; n < b.fim; n++) if (n !== alvo && mesma(linhas[n]!)) apagar.add(n);
    return finalizar(novo.filter((_, n) => !apagar.has(n)));
  }
  return finalizar(inserirNoBloco(linhas, bloco, linhaNova));
}

/** Acrescenta uma nota de texto livre (`- texto`) na seção, se ainda não existir igual. */
export function gravarNotaTexto(texto: string, secao: SecaoAprendizado, nota: string): string {
  const limpa = nota.replace(/\s+/g, ' ').trim().replace(/^[-*+]\s+/, '');
  const { linhas, bloco } = garantirSecao(texto, secao);
  for (let n = bloco.titulo + 1; n < bloco.fim; n++) {
    const m = RE_ITEM.exec(linhas[n]!);
    if (m && m[1]!.trim() === limpa) return finalizar(linhas);
  }
  // Uma nota não pode começar com "chave:" (viraria ajuste).
  const segura = RE_ITEM_CHAVE.test(`- ${limpa}`) ? limpa.replace(':', ' —') : limpa;
  return finalizar(inserirNoBloco(linhas, bloco, `- ${segura}`));
}

/** Apaga um item pelo id de `listar` (`audio/musica.volume_fala_db`, `visual/nota-2`). */
export function esquecerItemTexto(texto: string, id: string): { texto: string; removido: ItemAprendizado | null } {
  const lido = lerAprendizadoTexto(texto);
  const item = lido.itens.find((i) => i.id === id);
  if (!item) return { texto, removido: null };
  const linhas = texto.replace(/\r\n/g, '\n').split('\n');
  let apagar: Set<number>;
  if (item.tipo === 'ajuste') {
    // Todas as linhas da mesma chave na seção (a última vale; as anteriores voltariam a valer).
    apagar = new Set();
    for (const b of blocosDeSecao(linhas).filter((x) => x.secao === item.secao)) {
      for (let n = b.titulo + 1; n < b.fim; n++) {
        const m = RE_ITEM_CHAVE.exec(linhas[n]!);
        if (m && (item.secao === 'cortes' ? m[1]!.toLowerCase() : m[1]!) === item.chave) apagar.add(n);
      }
    }
  } else apagar = new Set([item.linha - 1]);
  return { texto: finalizar(linhas.filter((_, n) => !apagar.has(n))), removido: item };
}

/** Grava o arquivo de forma atômica (temporário + rename). */
export function gravarAprendizado(caminho: string, texto: string): void {
  mkdirSync(dirname(caminho), { recursive: true });
  const tmp = `${caminho}.tmp`;
  writeFileSync(tmp, texto);
  renameSync(tmp, caminho);
}
