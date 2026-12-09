// `seueditor densidade <projeto>` (V11): confere o ritmo do plano sem compor.
// Valida o decupagem.json, conta os eventos visuais por camada contra a meta
// do nível de densidade (estilo ou plano) e roda as regras de densidade do QA
// (parado, poluído, repetição, lugar, respiro, motivo). Grava a faixa da linha
// do tempo em `trabalho/densidade/` (faixa.txt e faixa.png) para olhar.

import { mkdirSync, writeFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import type { Comando } from '../cli.ts';
import { carregarEstiloEfetivo } from '../aprendizado.ts';
import { lerCatalogoMotion } from '../catalogo.ts';
import { lerTimeline } from '../composicao.ts';
import { ARQUIVO_DECUPAGEM, erroDecupagemInvalida, lerJsonDecupagem, validarDecupagem } from '../decupagem.ts';
import { analisarDensidade, analisarVariedade, eventosDensidade, eventosVariedade, faixaImagem, faixaTexto, metaDensidade, NOME_CAMADA, CAMADAS_DENSIDADE } from '../densidade.ts';
import { ESTILO_PADRAO, type Estilo } from '../estilo.ts';
import { LAYOUT_DO_ESTILO } from '../layout.ts';
import { salvarPng } from '../folha.ts';
import { lerProjeto } from '../projeto.ts';
import { pastaDoProjeto } from './compor.ts';

export const densidade: Comando = {
  nome: 'densidade',
  descricao: 'Confere o ritmo do plano (eventos visuais por minuto e por camada, trechos parados e poluídos, repetição) e grava a faixa da linha do tempo.',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'faixa', descricao: 'Caminho do PNG da faixa (padrão: trabalho/densidade/faixa.png no projeto).', tipo: 'texto' },
    { nome: 'sem-faixa', descricao: 'Não grava a faixa (só a análise).' },
  ],
  async executar(ctx) {
    const pasta = pastaDoProjeto(ctx);
    const projeto = lerProjeto(pasta);
    const tl = lerTimeline(pasta, projeto);
    const catalogo = lerCatalogoMotion();
    const arq = join(pasta, ARQUIVO_DECUPAGEM);
    const v = validarDecupagem(lerJsonDecupagem(arq), { catalogo, duracaoS: tl.duracaoS, pastaProjeto: pasta, palavras: tl.transcricao.palavras });
    if (!v.plano) throw erroDecupagemInvalida(arq, v.problemas);
    const plano = v.plano;
    let estilo: Estilo | null = null;
    try {
      estilo = carregarEstiloEfetivo(plano.estilo || ESTILO_PADRAO).estilo;
    } catch {
      estilo = null;
    }
    const meta = metaDensidade(estilo?.movimento.ritmo.densidade ?? null, plano.ritmo);
    const eventos = eventosDensidade(plano, catalogo, { layoutEstilo: LAYOUT_DO_ESTILO[estilo?.camera_e_legenda.layout_padrao ?? 'tela-cheia'] ?? null, brollPorFrase: estilo?.gravacao?.broll_por_frase === true });
    const r = analisarDensidade(eventos, tl.duracaoS, meta);
    r.itens.push(...analisarVariedade(eventosVariedade(plano, catalogo), tl.duracaoS, estilo?.id ?? null));
    const txt = faixaTexto(eventos, tl.duracaoS);
    let arquivos: { texto: string; png: string } | null = null;
    if (!ctx.opcoes['sem-faixa']) {
      const png = typeof ctx.opcoes.faixa === 'string' ? resolve(ctx.opcoes.faixa) : join(pasta, 'trabalho', 'densidade', 'faixa.png');
      const texto = png.replace(/\.png$/i, '') + '.txt';
      mkdirSync(join(png, '..'), { recursive: true });
      const res = r.resumo;
      const titulo = `${basename(pasta)}  ${res.nivel}  ${res.eventosPorMin.toFixed(1)} EV/MIN (META ${res.meta[0]}-${res.meta[1]})  ${CAMADAS_DENSIDADE.map((c) => `${NOME_CAMADA[c]} ${res.porCamada[c]}`).join('  ')}`;
      await salvarPng(faixaImagem(eventos, tl.duracaoS, titulo), png);
      writeFileSync(texto, `${titulo}\n\n${txt}\n\n${eventos.map((e) => `${e.inicio.toFixed(2).padStart(6)}–${e.fim.toFixed(2).padStart(6)}  ${e.camada.padEnd(8)} ${e.chave.padEnd(28)} ${e.id}`).join('\n')}\n`);
      arquivos = { texto, png };
    }
    const problemas = r.itens.filter((i) => i.estado !== 'ok');
    const res = r.resumo;
    return {
      dados: { projeto: basename(pasta), resumo: res, itens: r.itens, eventos, faixa: arquivos },
      avisos: [...v.avisos, ...problemas.map((i) => ({ codigo: i.regra, mensagem: i.mensagem, ...(i.dica ? { dica: i.dica } : {}), detalhes: { estado: i.estado } }))],
      texto: [
        `Ritmo: ${res.nivel}${res.origem === 'plano' ? ' (do plano)' : ''}, meta de ${res.meta[0]} a ${res.meta[1]} eventos visuais por minuto`,
        `Eventos: ${res.eventos} em ${res.duracaoS.toFixed(1).replace('.', ',')} s = ${res.eventosPorMin.toFixed(1).replace('.', ',')} por minuto`,
        `Camadas: ${CAMADAS_DENSIDADE.map((c) => `${NOME_CAMADA[c]} ${res.porCamada[c]} (${Math.round(res.fracaoCamada[c] * 100)}%)`).join(', ')}`,
        `Maior trecho parado: ${res.maiorParadoS.toFixed(1).replace('.', ',')} s · menor repetição: ${res.menorRepeticaoS === null ? '—' : `${res.menorRepeticaoS.toFixed(1).replace('.', ',')} s`} · até ${res.maxGraficosJuntos} gráfico(s) juntos`,
        problemas.length ? `Problemas (${problemas.length}):\n${problemas.map((i) => `- [${i.estado}] ${i.mensagem}`).join('\n')}` : 'Nenhum problema de densidade.',
        '',
        txt,
        ...(arquivos ? ['', `Faixa: ${arquivos.png}`] : []),
      ].join('\n'),
    };
  },
};
