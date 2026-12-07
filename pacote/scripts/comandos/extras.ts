// `seueditor extras receber|descrever|listar --projeto <p>` (T10, D16).
//
// `receber` prepara B-rolls e prints e gera a folha/miniatura para o agente
// olhar; `descrever` grava o que o agente viu (e onde sugere encaixar) no
// `extras.json`; `listar` mostra o registro.

import { resolve } from 'node:path';
import type { Comando, Contexto } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import { descreverExtra, lerExtras, lerSugestaoTrecho, MODOS_EXTRA, receberExtras, type Extra, type ModoExtra, type SugestaoTrecho } from '../extras.ts';
import { exigirProjeto, lerProjeto } from '../projeto.ts';

function projetoDe(ctx: Contexto, exemplo: string): { pasta: string; nome: string } {
  const ref = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : '';
  if (!ref) throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome>.', { dica: `Exemplo: ${exemplo}` });
  const pasta = exigirProjeto(ref);
  return { pasta, nome: lerProjeto(pasta).pasta };
}

const OPCAO_PROJETO = { nome: 'projeto', descricao: 'Nome do projeto (ou pasta existente).', tipo: 'texto' as const };

function resumo(x: Extra): string {
  const p = x.probe;
  const dur = p.duracaoS !== undefined ? `, ${p.duracaoS.toFixed(1).replace('.', ',')} s` : '';
  const desc = x.descricao ? `\n    descrição: ${x.descricao}` : '\n    descrição: (falta)';
  const sug = x.sugestao_trecho ? `\n    sugestão: ${x.sugestao_trecho.inicio}–${x.sugestao_trecho.fim} s${x.sugestao_trecho.modo ? ` (${x.sugestao_trecho.modo})` : ''}` : '';
  const inteiro = x.tratamento.inteiro ? `\n    inteiro (para colagem): ${x.tratamento.inteiro.arquivo} ${x.tratamento.inteiro.largura}×${x.tratamento.inteiro.altura}` : '';
  return `  ${x.id} (${x.tipo}) ${x.arquivo}: ${p.largura}×${p.altura}${dur} ← ${x.origem.nomeOriginal}\n    folha: ${x.folha}${inteiro}${desc}${sug}`;
}

const receber: Comando = {
  nome: 'receber',
  descricao: 'Recebe B-rolls (vídeo) e prints (PNG, JPG, WEBP, HEIC) num projeto e gera a folha ou a miniatura de cada um.',
  uso: '<arquivos...>',
  opcoes: [OPCAO_PROJETO],
  async executar(ctx) {
    const exemplo = 'seueditor extras receber --projeto "dicas de café" broll.mov print.png';
    const { pasta, nome } = projetoDe(ctx, exemplo);
    if (ctx.args.length === 0) throw new ErroUso('arquivo-ausente', 'Informe pelo menos um arquivo de extra.', { dica: `Exemplo: ${exemplo}` });
    const r = await receberExtras(pasta, nome, ctx.args.map((a) => resolve(a)));
    const linhas = [`Extras recebidos no projeto ${nome}: ${r.dados.recebidos.length} novo(s)${r.dados.repetidos.length ? `, ${r.dados.repetidos.length} repetido(s)` : ''}.`];
    for (const x of r.dados.recebidos) linhas.push(resumo(x));
    if (r.dados.recebidos.length) {
      linhas.push('Olhe cada folha/miniatura e grave o que ela mostra com `seueditor extras descrever --projeto <p> <id> --descricao "..."`.');
    }
    return { dados: r.dados, avisos: r.avisos, texto: linhas.join('\n') };
  },
};

const descrever: Comando = {
  nome: 'descrever',
  descricao: 'Grava a descrição de um extra (o que ele mostra) e, opcionalmente, o trecho sugerido da fala.',
  uso: '<id>',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'descricao', descricao: 'O que o extra mostra, em uma ou duas frases.', tipo: 'texto' },
    { nome: 'sugestao-trecho', descricao: 'Trecho sugerido em tempo editado, ex.: 12.5-16 (ou "nenhum" para limpar).', tipo: 'texto' },
    { nome: 'modo', descricao: 'Sugestão de modo: tela_cheia, sobreposto (só print) ou uma colagem (janela, dispositivo, pilha, feed, zoom-em-detalhe).', tipo: 'texto' },
    { nome: 'fala', descricao: 'A frase da fala que motivou a sugestão.', tipo: 'texto' },
  ],
  executar(ctx) {
    const exemplo = 'seueditor extras descrever --projeto "dicas de café" print-01 --descricao "Print do anúncio do apartamento" --sugestao-trecho 22.3-24.3';
    const { pasta, nome } = projetoDe(ctx, exemplo);
    if (ctx.args.length !== 1) {
      throw new ErroUso(ctx.args.length ? 'argumentos-demais' : 'id-ausente', 'Informe o id de um extra (ex.: print-01).', { dica: `Exemplo: ${exemplo}` });
    }
    const descricao = typeof ctx.opcoes.descricao === 'string' ? ctx.opcoes.descricao.trim() : undefined;
    const textoSug = typeof ctx.opcoes['sugestao-trecho'] === 'string' ? ctx.opcoes['sugestao-trecho'].trim() : undefined;
    const modo = typeof ctx.opcoes.modo === 'string' ? ctx.opcoes.modo.trim() : undefined;
    const fala = typeof ctx.opcoes.fala === 'string' ? ctx.opcoes.fala.trim() : undefined;
    if (descricao === undefined && textoSug === undefined) {
      throw new ErroUso('nada-a-gravar', 'Informe --descricao e/ou --sugestao-trecho.', { dica: `Exemplo: ${exemplo}` });
    }
    if (descricao === '') throw new ErroUso('descricao-vazia', 'A descrição está vazia.', { dica: 'Descreva em uma ou duas frases o que o extra mostra.' });
    if (modo !== undefined && !(MODOS_EXTRA as readonly string[]).includes(modo)) {
      throw new ErroUso('modo-invalido', `Modo "${modo}" inválido: use ${MODOS_EXTRA.join(', ')}.`);
    }
    if ((modo !== undefined || fala !== undefined) && textoSug === undefined) {
      throw new ErroUso('sugestao-ausente', '--modo e --fala acompanham --sugestao-trecho.', { dica: 'Exemplo: --sugestao-trecho 12.5-16 --modo tela_cheia' });
    }
    let sugestao: SugestaoTrecho | null | undefined;
    if (textoSug !== undefined) {
      if (textoSug === 'nenhum') sugestao = null;
      else {
        const t = lerSugestaoTrecho(textoSug);
        if (!t) {
          throw new ErroUso('sugestao-invalida', `O trecho "${textoSug}" não é válido.`, {
            dica: 'Use início-fim em segundos do tempo editado (o da timeline.json), com o fim depois do início. Ex.: 12.5-16',
          });
        }
        sugestao = { ...t, ...(modo ? { modo: modo as ModoExtra } : {}), ...(fala ? { fala } : {}) };
      }
    }
    const x = descreverExtra(pasta, ctx.args[0]!, { descricao, sugestao });
    return { dados: { projeto: nome, extra: x }, texto: `Extra atualizado no projeto ${nome}:\n${resumo(x)}` };
  },
};

const listar: Comando = {
  nome: 'listar',
  descricao: 'Lista os extras do projeto (extras.json), com o que falta descrever.',
  opcoes: [OPCAO_PROJETO],
  executar(ctx) {
    const { pasta, nome } = projetoDe(ctx, 'seueditor extras listar --projeto "dicas de café"');
    const r = lerExtras(pasta);
    const semDescricao = r.extras.filter((x) => !x.descricao).map((x) => x.id);
    const texto = r.extras.length
      ? [`Extras do projeto ${nome}:`, ...r.extras.map(resumo), semDescricao.length ? `Sem descrição: ${semDescricao.join(', ')}.` : 'Todos descritos.'].join('\n')
      : `O projeto ${nome} não tem extras.`;
    return { dados: { projeto: nome, extras: r.extras, semDescricao }, texto };
  },
};

export const extras: Comando = {
  nome: 'extras',
  descricao: 'Extras (B-roll e prints): receber, descrever e listar (D16).',
  subcomandos: [receber, descrever, listar],
};
