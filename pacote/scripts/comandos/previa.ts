// `seueditor previa <projeto>` (T16, D19): sobe o preview do HyperFrames
// (Studio) em localhost e imprime a URL. O servidor fica rodando em segundo
// plano até `seueditor previa <projeto> --parar`. Com `--rascunho`, gera um
// MP4 rápido (`--quality draft`, 1080×1920) em `projetos/<p>/previa/rascunho.mp4`.

import { basename } from 'node:path';
import type { Comando } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import { estadoPrevia, exigirComposicao, iniciarPrevia, pararPrevia, PORTA_PREVIA, portaLivre, renderizarRascunho } from '../saida.ts';
import { pastaDoProjeto } from './compor.ts';

export const previa: Comando = {
  nome: 'previa',
  descricao: 'Sobe a prévia da composição em localhost (fica rodando até --parar) ou gera um MP4 de rascunho (--rascunho).',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'porta', descricao: `Porta do servidor (padrão: ${PORTA_PREVIA}).`, tipo: 'texto' },
    { nome: 'parar', descricao: 'Para a prévia deste projeto.' },
    { nome: 'estado', descricao: 'Diz se a prévia deste projeto está rodando, e em que URL.' },
    { nome: 'rascunho', descricao: 'Gera um MP4 de rascunho (render draft, 1080×1920) em vez de subir o servidor.' },
  ],
  async executar(ctx) {
    const pasta = pastaDoProjeto(ctx);
    const projeto = basename(pasta);
    const modos = ['parar', 'estado', 'rascunho'].filter((m) => ctx.opcoes[m]);
    if (modos.length > 1) throw new ErroUso('opcoes-conflitantes', `Use só uma destas opções: ${modos.map((m) => `--${m}`).join(', ')}.`);
    let porta = PORTA_PREVIA;
    if (typeof ctx.opcoes.porta === 'string') {
      porta = Number(ctx.opcoes.porta);
      if (!Number.isInteger(porta) || porta < 1024 || porta > 65535) throw new ErroUso('porta-invalida', `Porta inválida: "${ctx.opcoes.porta}" (use de 1024 a 65535).`);
    }
    const { comp, avisos } = exigirComposicao(pasta, projeto);
    if (ctx.opcoes.parar) {
      const e = await pararPrevia(pasta, comp);
      return { dados: { projeto, ...e }, avisos: [], texto: e.estado === 'parada' ? `Prévia de ${projeto} parada.` : `A prévia de ${projeto} não estava rodando.` };
    }
    if (ctx.opcoes.estado) {
      const e = await estadoPrevia(comp);
      return { dados: { projeto, ...e }, avisos: [], texto: e.url ? `Prévia rodando: ${e.url}` : `A prévia de ${projeto} não está rodando.` };
    }
    if (ctx.opcoes.rascunho) {
      process.stderr.write('Renderizando o rascunho (draft, 1080×1920)...\n');
      const r = await renderizarRascunho(pasta, comp);
      return {
        dados: { projeto, rascunho: r.arquivo, tempoS: r.tempoS, log: r.log },
        avisos,
        texto: `Rascunho: ${r.arquivo} (${r.tempoS.toFixed(1)} s)`,
      };
    }
    // Sem --porta: se a prévia deste projeto já está no ar, usa a dela; senão, a primeira porta livre
    // a partir da padrão (outra prévia ou outro app pode estar na 3017).
    if (typeof ctx.opcoes.porta !== 'string') {
      const atual = await estadoPrevia(comp);
      porta = atual.url && atual.porta ? atual.porta : await portaLivre(PORTA_PREVIA);
    }
    const e = await iniciarPrevia(pasta, comp, porta);
    return {
      dados: { projeto, composicao: comp, ...e },
      avisos,
      texto: [
        `Prévia ${e.estado === 'iniciada' ? 'no ar' : 'já estava no ar'}: ${e.url}`,
        'O servidor fica rodando em segundo plano; recompor atualiza a página.',
        `Para parar: seueditor previa ${projeto} --parar`,
      ].join('\n'),
    };
  },
};
