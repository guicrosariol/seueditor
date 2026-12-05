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

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Mensagem } from './cli.ts';
import type { Estilo } from './estilo.ts';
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
