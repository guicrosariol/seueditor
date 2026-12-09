// `seueditor proposta <projeto>` (D27): o plano em palavras simples para o criador, antes de montar
// o vídeo. Lê o decupagem.json (sem exigir as cenas criadas), grava `proposta.md` no projeto e
// devolve em `dados.texto` a tabela pronta para colar no chat, com os pedidos de B-roll.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Comando } from '../cli.ts';
import { carregarEstiloEfetivo } from '../aprendizado.ts';
import { lerCatalogoMotion } from '../catalogo.ts';
import { lerTimeline } from '../composicao.ts';
import { ARQUIVO_DECUPAGEM, lerJsonDecupagem, type Decupagem } from '../decupagem.ts';
import { ErroSeuEditor } from '../erros.ts';
import { ESTILO_PADRAO } from '../estilo.ts';
import { lerProjeto } from '../projeto.ts';
import { gerarProposta, type LinhaProposta } from '../proposta.ts';
import { pastaDoProjeto } from './compor.ts';

export const ARQUIVO_PROPOSTA = 'proposta.md';
/** maxLength de `sugestao` e `broll_sugerido` no decupagem.schema.json. */
const LIMITE_SUGESTAO = 110;
/** As linhas da última proposta mostrada: a próxima rodada marca o que é novo, o que mudou e o que saiu. */
export const ARQUIVO_PROPOSTA_LINHAS = 'proposta.json';

function lerAnterior(arq: string): LinhaProposta[] | undefined {
  if (!existsSync(arq)) return undefined;
  try {
    const j = JSON.parse(readFileSync(arq, 'utf8')) as { linhas?: unknown };
    return Array.isArray(j.linhas) ? (j.linhas as LinhaProposta[]) : undefined;
  } catch {
    return undefined;
  }
}

export const proposta: Comando = {
  nome: 'proposta',
  descricao: 'Mostra o plano em palavras simples (quando, o que a pessoa fala, o que entra) e os vídeos de apoio que deixariam cada momento melhor, para o criador aprovar antes de montar.',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'do-zero', descricao: 'Ignora a proposta anterior: mostra o plano inteiro, sem marcar o que mudou.', tipo: 'booleano' },
  ],
  async executar(ctx) {
    const pasta = pastaDoProjeto(ctx);
    const projeto = lerProjeto(pasta);
    const tl = lerTimeline(pasta, projeto);
    const arq = join(pasta, ARQUIVO_DECUPAGEM);
    if (!existsSync(arq)) throw new ErroSeuEditor('sem-decupagem', `O projeto não tem ${ARQUIVO_DECUPAGEM}.`, { dica: 'Escreva o plano (passo 8 da skill seueditor) e rode a proposta de novo.' });
    const dec = lerJsonDecupagem(arq) as Decupagem;
    if (!dec || !Array.isArray(dec.eventos)) throw new ErroSeuEditor('decupagem-invalida', `O ${ARQUIVO_DECUPAGEM} não tem a lista "eventos".`, { dica: 'Confira o plano contra .motor/motion/decupagem.schema.json.' });
    let nomeEstilo: string | undefined;
    try {
      nomeEstilo = carregarEstiloEfetivo(dec.estilo || ESTILO_PADRAO).estilo.nome;
    } catch {
      nomeEstilo = undefined;
    }
    const arqLinhas = join(pasta, ARQUIVO_PROPOSTA_LINHAS);
    const anterior = ctx.opcoes['do-zero'] === true ? undefined : lerAnterior(arqLinhas);
    const r = gerarProposta(dec, lerCatalogoMotion().blocos, { duracaoS: tl.duracaoS, palavras: tl.transcricao.palavras, nomeEstilo, anterior });
    const arquivo = join(pasta, ARQUIVO_PROPOSTA);
    writeFileSync(arquivo, `${r.completo}\n\n${r.fechamento}\n`);
    writeFileSync(arqLinhas, `${JSON.stringify({ linhas: r.linhas }, null, 2)}\n`);
    const semFala = r.linhas.filter((l) => !l.fala).map((l) => l.ref);
    // O texto do criador não é cortado em silêncio: o que passa do limite do contrato vira aviso.
    const longos = [
      ...dec.eventos.flatMap((e) => [e.sugestao, e.broll_sugerido].some((t) => (t?.trim().length ?? 0) > LIMITE_SUGESTAO) ? [e.id] : []),
      ...(dec.layout?.trechos ?? []).flatMap((t, i) => ((t.sugestao?.trim().length ?? 0) > LIMITE_SUGESTAO ? [`layout[${i}]`] : [])),
      ...(dec.looks?.trechos ?? []).flatMap((t, i) => ((t.sugestao?.trim().length ?? 0) > LIMITE_SUGESTAO ? [`looks[${i}]`] : [])),
    ];
    return {
      dados: { projeto: basename(pasta), modo: r.modo, mudancas: r.mudancas, linhas: r.linhas, pedidos: r.pedidos, texto: r.texto, completo: r.completo, fechamento: r.fechamento, arquivo },
      avisos: [
        ...(semFala.length ? [{ codigo: 'proposta-sem-fala', mensagem: `Sem fala na proposta: ${semFala.join(', ')}.`, dica: 'Ponha "fala" nesses eventos: o criador se guia pela frase.' }] : []),
        ...(longos.length ? [{ codigo: 'sugestao-longa', mensagem: `"sugestao" ou "broll_sugerido" com mais de ${LIMITE_SUGESTAO} caracteres: ${longos.join(', ')}.`, dica: 'Encurte para uma frase só (o que aparece na tela); acima de 160 a proposta corta com "…".' }] : []),
      ],
      texto: r.texto,
    };
  },
};
