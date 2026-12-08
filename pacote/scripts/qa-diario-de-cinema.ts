// Regras de QA do estilo Diário de Cinema (V22). Só avisos: direção, não defeito técnico.
//
// - `composicao-hierarquia`: no máximo uma palavra `chave`, uma `emocao` e uma `virada` por composição
//   (regra 2 de `references/estilos/diario-de-cinema.md`). O `legenda-composicao` do V20 já reprova o
//   excesso; aqui o aviso diz qual palavra sobra e também aponta a composição sem nenhuma palavra de
//   destaque numa frase longa (5+ palavras), que vira legenda comum.
// - `broll-meio-palavra`: o B-roll entra (e sai) na fronteira de palavra, nunca no meio de uma
//   (regra 3; tolerância de 2 quadros).
// - `diario-sem-broll`: o estilo é um mini-documentário; sem nenhum B-roll ele funciona só com a
//   entrevista, mas fica mais pobre.
//
// Chamado pelo `qa` quando o estilo do plano é o `diario-de-cinema` (comandos/qa.ts).

import type { ItemQa } from './qa.ts';
import type { PlanoLegenda } from './legenda.ts';

export const ID_DIARIO_DE_CINEMA = 'diario-de-cinema';

export const LIMIARES_DIARIO = {
  /** Folga (s) para o corte do B-roll não contar como "no meio da palavra". */
  folgaPalavraS: 2 / 30,
  /** Frase a partir da qual a composição sem destaque avisa. */
  frasePlanaMinPalavras: 5,
} as const;

export type ExtraDiario = { id: string; tipo: 'print' | 'broll'; quadros: readonly [number, number] | number[] };
export type PalavraDiario = { texto: string; inicio: number; fim: number };

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** A palavra (da edição) que um instante corta no meio, ou null. */
export function palavraCortada(palavras: readonly PalavraDiario[], t: number, folgaS: number = LIMIARES_DIARIO.folgaPalavraS): PalavraDiario | null {
  return palavras.find((p) => t > p.inicio + folgaS && t < p.fim - folgaS) ?? null;
}

export function analisarDiarioDeCinema(e: { legenda: PlanoLegenda | null; extras: readonly ExtraDiario[]; palavras: readonly PalavraDiario[]; fps: number }): ItemQa[] {
  const itens: ItemQa[] = [];
  // Hierarquia da composição.
  for (const f of e.legenda?.frases ?? []) {
    const conta = (papel: string) => f.palavras.filter((p) => p.papel === papel);
    const demais = (['chave', 'emocao', 'virada'] as const).map((papel) => ({ papel, palavras: conta(papel) })).filter((x) => x.palavras.length > 1);
    const destaques = f.palavras.filter((p) => p.papel === 'chave' || p.papel === 'emocao' || p.papel === 'virada').length;
    if (!demais.length && (destaques > 0 || f.palavras.length < LIMIARES_DIARIO.frasePlanaMinPalavras)) continue;
    itens.push({
      id: `composicao-hierarquia/${f.id}`,
      regra: 'composicao-hierarquia',
      categoria: 'visual',
      estado: 'aviso',
      camada: 'legenda',
      instancia: f.id,
      t: r3(f.inicio),
      mensagem: demais.length
        ? `A composição ${f.id} tem ${demais.map((d) => `${d.palavras.length} palavras ${d.papel} (${d.palavras.map((p) => `"${p.exibido.replace(/\n/g, '')}"`).join(', ')})`).join(' e ')}: o estilo pede no máximo uma de cada.`
        : `A composição ${f.id} ("${f.linhas.join(' ')}") não tem palavra de destaque: sai como legenda comum.`,
      dica: 'Marque em `legenda.papeis` a palavra que carrega a frase (chave), a emoção (emocao) ou a virada, uma de cada, e componha de novo.',
      medidas: { palavras: f.palavras.length, destaques },
    });
  }
  // B-roll na fronteira de palavra.
  const brolls = e.extras.filter((x) => x.tipo === 'broll');
  for (const x of brolls) {
    for (const [lado, q] of [['entra', x.quadros[0]!], ['sai', x.quadros[1]!]] as const) {
      const t = q / e.fps;
      const p = palavraCortada(e.palavras, t);
      if (!p) continue;
      itens.push({
        id: `broll-meio-palavra/${x.id}/${lado}`,
        regra: 'broll-meio-palavra',
        categoria: 'visual',
        estado: 'aviso',
        camada: 'plano',
        instancia: x.id,
        t: r3(t),
        mensagem: `${x.id} ${lado} em ${t.toFixed(2)} s, no meio da palavra "${p.texto}" (${p.inicio.toFixed(2)}–${p.fim.toFixed(2)} s): o corte para o B-roll fica na fronteira da palavra.`,
        dica: `Mude o ${lado === 'entra' ? '`inicio`' : '`fim`'} do extra para ${lado === 'entra' ? p.inicio.toFixed(2) : p.fim.toFixed(2)} s (ou o começo da frase que o B-roll ilustra).`,
        medidas: { palavra: p.texto, inicio: p.inicio, fim: p.fim },
      });
    }
  }
  if (!brolls.length) {
    itens.push({
      id: 'diario-sem-broll',
      regra: 'diario-sem-broll',
      categoria: 'visual',
      estado: 'aviso',
      camada: 'plano',
      mensagem: 'O vídeo não tem nenhum B-roll: o Diário de Cinema fica só com a entrevista (a composição continua bonita, mas falta a história).',
      dica: 'Peça ao criador os planos de história da lista do `tomadas --estilo diario-de-cinema` (de costas no computador, janela, andando, paisagem) e encaixe 1 a cada 2–3 frases.',
    });
  }
  if (!itens.length) {
    itens.push({
      id: 'diario-de-cinema',
      regra: 'diario-de-cinema',
      categoria: 'visual',
      estado: 'ok',
      mensagem: `Direção do Diário de Cinema ok: ${e.legenda?.frases.length ?? 0} composições com um destaque cada e ${brolls.length} B-roll(s) na fronteira de palavra.`,
      medidas: { composicoes: e.legenda?.frases.length ?? 0, brolls: brolls.length },
    });
  }
  return itens;
}
