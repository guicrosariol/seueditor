// Revisão da transcrição (T19). O whisper erra nomes e termos ("IA" vira
// "EA", "GPT" vira "JPT", "Claude" vira "Cloud"); a legenda mostra o texto
// como está, então o agente revisa e corrige antes de compor.
//
// A correção troca só o TEXTO de palavras inteiras, uma por uma: tempos,
// confiança e número de palavras não mudam (os cortes e o mapa de tempo
// continuam valendo). O texto que o whisper ouviu fica em `textoWhisper`.
// Funções puras; o comando está em comandos/transcricao.ts.

import type { Palavra, TranscricaoClipe } from './transcricao.ts';

export type Correcao = {
  /** Palavra (ou palavras, separadas por espaço) como o whisper escreveu. Sem pontuação. Opcional com `indice`. */
  de?: string;
  /** Texto certo, com o mesmo número de palavras de `de`. A pontuação das pontas de cada palavra é ignorada (fica a do original). */
  para: string;
  /** Só neste clipe (ex.: `clipe-01`). */
  clipe?: string;
  /** Só a palavra deste índice (do arquivo do clipe). Exige `clipe` quando o projeto tem mais de um. */
  indice?: number;
};

export type Alteracao = { clipe: string; indice: number; de: string; para: string; inicio: number };

/** Núcleo de uma palavra: sem pontuação nas pontas, minúsculo. */
export function nucleo(texto: string): string {
  return texto.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '').toLowerCase();
}

/** Texto sem a pontuação das pontas, mantendo a caixa ("Pinheiros." → "Pinheiros"). Sem letra nem número, fica como está. */
export function semPontuacaoNasPontas(texto: string): string {
  const limpo = texto.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  return limpo === '' ? texto : limpo;
}

/**
 * Troca o núcleo de `original` pelo núcleo de `novo`, mantendo a pontuação das
 * pontas do original ("EA," → "IA,"). A pontuação das pontas de `novo` é
 * ignorada: `--de "pinheiros." --para "Pinheiros."` dá "Pinheiros." (não "Pinheiros..").
 */
export function trocarNucleo(original: string, novo: string): string {
  const m = /^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u.exec(original)!;
  return `${m[1]}${semPontuacaoNasPontas(novo)}${m[3]}`;
}

function palavrasDe(texto: string): string[] {
  return texto.trim().split(/\s+/).filter(Boolean);
}

/**
 * Aplica as correções a uma transcrição (cópia). Devolve a transcrição nova,
 * as alterações e as correções que não acharam nada.
 */
export function corrigirTranscricao(t: TranscricaoClipe, correcoes: Correcao[]): { transcricao: TranscricaoClipe; alteracoes: Alteracao[]; semEfeito: Correcao[]; ocorrencias: number[] } {
  const nova: TranscricaoClipe = structuredClone(t);
  const alteracoes: Alteracao[] = [];
  const semEfeito: Correcao[] = [];
  /** Quantas palavras cada correção trocou neste clipe (alinhado com `correcoes`). */
  const ocorrencias = correcoes.map(() => 0);
  for (const [ic, c] of correcoes.entries()) {
    if (c.clipe && c.clipe !== t.clipe) continue;
    const para = palavrasDe(c.para);
    let achou = false;
    const aplicar = (i: number, novo: string) => {
      const p: Palavra & { textoWhisper?: string } = nova.palavras[i]!;
      const antes = p.texto;
      const texto = trocarNucleo(antes, novo);
      if (texto === antes) return;
      if (p.textoWhisper === undefined) p.textoWhisper = antes;
      p.texto = texto;
      ocorrencias[ic]!++;
      alteracoes.push({ clipe: t.clipe, indice: i, de: antes, para: texto, inicio: p.inicio });
    };
    if (c.indice !== undefined) {
      const de = c.de ? palavrasDe(c.de).map(nucleo) : null;
      const n = para.length;
      const ok = c.indice >= 0 && c.indice + n <= nova.palavras.length && (!de || (de.length === n && de.every((x, k) => nucleo(nova.palavras[c.indice! + k]!.texto) === x)));
      if (ok) {
        for (let k = 0; k < n; k++) aplicar(c.indice + k, para[k]!);
        achou = ocorrencias[ic]! > 0;
      }
    } else if (c.de) {
      const de = palavrasDe(c.de).map(nucleo);
      if (de.length !== para.length) throw new Error(`"${c.de}" → "${c.para}": use o mesmo número de palavras dos dois lados.`);
      for (let i = 0; i + de.length <= nova.palavras.length; i++) {
        if (de.every((x, k) => nucleo(nova.palavras[i + k]!.texto) === x)) {
          for (let k = 0; k < de.length; k++) aplicar(i + k, para[k]!);
          i += de.length - 1;
        }
      }
    }
    if (!achou && ocorrencias[ic] === 0) semEfeito.push(c);
  }
  // Textos dos segmentos seguem as palavras.
  for (const s of nova.segmentos) {
    if (s.palavras) s.texto = nova.palavras.slice(s.palavras[0], s.palavras[1] + 1).map((p) => p.texto).join(' ');
  }
  return { transcricao: nova, alteracoes, semEfeito, ocorrencias };
}

export type Duvida = { clipe: string; indice: number; texto: string; inicio: number; confianca: number; contexto: string };

/** Palavras de baixa confiança, com o contexto (4 palavras de cada lado), para o agente revisar. */
export function duvidasDaTranscricao(t: TranscricaoClipe): Duvida[] {
  return t.palavras.flatMap((p, i) =>
    p.baixaConfianca
      ? [{
          clipe: t.clipe,
          indice: i,
          texto: p.texto,
          inicio: p.inicio,
          confianca: p.confianca,
          contexto: t.palavras.slice(Math.max(0, i - 4), i + 5).map((x, k) => (Math.max(0, i - 4) + k === i ? `[${x.texto}]` : x.texto)).join(' '),
        }]
      : [],
  );
}
