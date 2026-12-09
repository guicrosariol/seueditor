// `seueditor proposta <projeto>` (D27): o plano em palavras simples para o criador, antes de montar
// o vídeo. Lê o decupagem.json (sem exigir as cenas criadas), grava `proposta.md` no projeto e
// devolve em `dados.texto` a tabela pronta para colar no chat, com os pedidos de B-roll.

import { existsSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import type { Comando } from '../cli.ts';
import { carregarEstiloEfetivo } from '../aprendizado.ts';
import { lerCatalogoMotion } from '../catalogo.ts';
import { lerTimeline } from '../composicao.ts';
import { ARQUIVO_DECUPAGEM, lerJsonDecupagem, type Decupagem } from '../decupagem.ts';
import { ErroSeuEditor } from '../erros.ts';
import { ESTILO_PADRAO } from '../estilo.ts';
import { lerProjeto } from '../projeto.ts';
import { gerarProposta } from '../proposta.ts';
import { pastaDoProjeto } from './compor.ts';

export const ARQUIVO_PROPOSTA = 'proposta.md';

export const proposta: Comando = {
  nome: 'proposta',
  descricao: 'Mostra o plano em palavras simples (quando, o que a pessoa fala, o que entra) e os vídeos de apoio que deixariam cada momento melhor, para o criador aprovar antes de montar.',
  uso: '<projeto>',
  opcoes: [{ nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' }],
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
    const r = gerarProposta(dec, lerCatalogoMotion().blocos, { duracaoS: tl.duracaoS, palavras: tl.transcricao.palavras, nomeEstilo });
    const arquivo = join(pasta, ARQUIVO_PROPOSTA);
    writeFileSync(arquivo, `${r.texto}\n`);
    const semFala = r.linhas.filter((l) => !l.fala).map((l) => l.ref);
    return {
      dados: { projeto: basename(pasta), linhas: r.linhas, pedidos: r.pedidos, texto: r.texto, arquivo },
      avisos: semFala.length ? [{ codigo: 'proposta-sem-fala', mensagem: `Sem fala na proposta: ${semFala.join(', ')}.`, dica: 'Ponha "fala" nesses eventos: o criador se guia pela frase.' }] : [],
      texto: r.texto,
    };
  },
};
