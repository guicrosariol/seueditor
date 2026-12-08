// `seueditor tomadas <roteiro.txt>`: esqueleto da lista de tomadas (V14) a
// partir do roteiro ou da ideia do criador, para o agente completar e
// repassar antes da gravação. Não grava nada: devolve as frases marcadas, as
// tomadas e a tabela em Markdown (`dados.tabela`).

import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import type { Comando, Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { analisarRoteiro, montarTomadas, tabelaTomadas } from '../tomadas.ts';
import { carregarEstilo } from '../estilo.ts';
import { brollPorFrase, tabelaBroll } from '../tomadas-broll.ts';

/** Acima disso (segundos estimados), o roteiro passa do tamanho comum de um Reels. */
export const DURACAO_LONGA_S = 90;

export const tomadas: Comando = {
  nome: 'tomadas',
  descricao: 'Monta o esqueleto da lista de tomadas (o que gravar e separar) a partir de um roteiro em texto.',
  uso: '<roteiro.txt>',
  opcoes: [{ nome: 'estilo', descricao: 'Acrescenta as dicas de gravação e os planos extras do estilo (V20).', tipo: 'texto' }],
  async executar(ctx) {
    const arg = ctx.args[0]?.trim();
    if (!arg) {
      throw new ErroUso('roteiro-ausente', 'Informe o arquivo do roteiro (texto simples).', {
        dica: 'Grave o roteiro ou a ideia do criador num .txt (uma frase por linha ajuda) e rode `seueditor tomadas roteiro.txt`.',
      });
    }
    const arquivo = resolve(arg);
    if (!existsSync(arquivo) || !statSync(arquivo).isFile()) {
      throw new ErroSeuEditor('arquivo-inexistente', `Não achei o roteiro "${arg}".`, { dica: 'Confira o caminho do arquivo.' });
    }
    const frases = analisarRoteiro(readFileSync(arquivo, 'utf8'));
    if (!frases.length) {
      throw new ErroSeuEditor('roteiro-vazio', 'O roteiro está vazio.', { dica: 'Escreva ao menos a ideia em algumas frases.' });
    }
    const lista = montarTomadas(frases);
    const avisos: Mensagem[] = [];
    if (lista.duracaoEstimadaS > DURACAO_LONGA_S) {
      avisos.push({
        codigo: 'roteiro-longo',
        mensagem: `O roteiro dá cerca de ${Math.round(lista.duracaoEstimadaS)} s de fala, mais que ${DURACAO_LONGA_S} s.`,
        dica: 'Sugira ao criador enxugar ou dividir em dois vídeos antes de gravar.',
      });
    }
    const tabela = tabelaTomadas(lista);
    // V20: o estilo pode trazer dicas de gravação (fundo, luz, enquadramento) e planos de B-roll.
    const gravacao = typeof ctx.opcoes.estilo === 'string' ? (carregarEstilo(ctx.opcoes.estilo).estilo.gravacao ?? null) : null;
    const dicas = gravacao?.dicas ?? [];
    const planosExtra = gravacao?.planos_extra ?? [];
    // V22: estilo com `broll_por_frase` (Diário de Cinema): um plano de história por frase do roteiro.
    const broll = gravacao?.broll_por_frase ? brollPorFrase(frases, planosExtra) : [];
    return {
      dados: { roteiro: arquivo, ...lista, tabela, dicasEstilo: dicas, planosExtra, ...(broll.length ? { brollPorFrase: broll, tabelaBroll: tabelaBroll(broll) } : {}) },
      avisos,
      texto: [
        `Roteiro: ${frases.length} frases, ~${Math.round(lista.duracaoEstimadaS)} s de fala`,
        '',
        tabela,
        '',
        'Separar:',
        ...lista.material.map((m) => `- ${m}`),
        ...(dicas.length ? ['', 'Dicas de gravação do estilo:', ...dicas.map((d) => `- ${d}`)] : []),
        ...(planosExtra.length ? ['', 'Planos extras (B-roll) do estilo:', ...planosExtra.map((d) => `- ${d}`)] : []),
        ...(broll.length ? ['', 'B-roll de história, um por frase (grave depois da fala, sem falar, câmera parada):', '', tabelaBroll(broll)] : []),
      ].join('\n'),
    };
  },
};
