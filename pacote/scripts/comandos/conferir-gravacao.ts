// `seueditor conferir-gravacao --projeto <p>`: o que na gravação limita a
// edição (V14): fundo que confunde a máscara, rosto cortado ou fora do
// quadro, pouca luz. Roda sozinho no fim do `rastrear`; este comando refaz a
// conferência sem rastrear de novo. Grava `trabalho/gravacao.json`.

import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { paraMensagem, type Comando, type Mensagem } from '../cli.ts';
import { avisoFundoParaEstilo, avisosGravacao, conferirGravacao as medirGravacao, LIMIARES_GRAVACAO, type ResultadoGravacao } from '../conferencia-gravacao.ts';
import { carregarEstilo } from '../estilo.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { caminhoNormalizado, exigirProjeto, lerProjeto, type Clipe } from '../projeto.ts';
import { lerRosto, type ArquivoRosto } from '../rastreamento.ts';
import { gravarJson } from '../transcricao.ts';

export const ARQUIVO_GRAVACAO = 'trabalho/gravacao.json';

function lerRostoDoClipe(pasta: string, clipe: Clipe): ArquivoRosto | null {
  const rel = clipe.rastreamento?.estado === 'pronto' ? clipe.rastreamento.rosto : null;
  if (!rel) return null;
  const arquivo = join(pasta, ...rel.split('/'));
  return existsSync(arquivo) ? lerRosto(arquivo) : null;
}

export type DadosConferenciaGravacao = {
  projeto: string;
  arquivo: string;
  clipes: ResultadoGravacao[];
  /** Clipes pulados (sem rastreamento ou sem vídeo normalizado). */
  pulados: string[];
};

/**
 * Confere os clipes rastreados do projeto e grava `trabalho/gravacao.json`.
 * Devolve os resultados e os avisos (um por código, com os clipes).
 */
export async function conferirClipes(pasta: string, clipes: readonly Clipe[]): Promise<{ dados: Omit<DadosConferenciaGravacao, 'projeto'>; avisos: Mensagem[] }> {
  const resultados: ResultadoGravacao[] = [];
  const pulados: string[] = [];
  for (const clipe of clipes) {
    const rosto = lerRostoDoClipe(pasta, clipe);
    const video = clipe.normalizado.estado === 'pronto' ? caminhoNormalizado(pasta, clipe) : null;
    if (!rosto || !video || !existsSync(video)) {
      pulados.push(clipe.id);
      continue;
    }
    const rel = clipe.rastreamento?.mascara;
    const mascara = rel ? join(pasta, ...rel.split('/')) : null;
    resultados.push(await medirGravacao(clipe.id, { video, rosto, mascara }));
  }
  const arquivo = join(pasta, ...ARQUIVO_GRAVACAO.split('/'));
  gravarJson(arquivo, { versao: 1, limiares: LIMIARES_GRAVACAO, clipes: resultados, geradoEm: new Date().toISOString() });
  return { dados: { arquivo, clipes: resultados, pulados }, avisos: avisosGravacao(resultados) };
}

/** Para o `rastrear`: a conferência nunca derruba o rastreamento; se falhar, vira aviso. */
export async function conferirSemFalhar(pasta: string, clipes: readonly Clipe[]): Promise<{ clipes: ResultadoGravacao[]; avisos: Mensagem[] }> {
  try {
    const r = await conferirClipes(pasta, clipes);
    return { clipes: r.dados.clipes, avisos: r.avisos };
  } catch (erro) {
    const m = paraMensagem(erro);
    return {
      clipes: [],
      avisos: [{ codigo: 'conferencia-gravacao-falhou', mensagem: `Não consegui conferir a gravação: ${m.mensagem}`, dica: 'Siga a edição; rode `seueditor conferir-gravacao` depois para tentar de novo.' }],
    };
  }
}

export const conferirGravacao: Comando = {
  nome: 'conferir-gravacao',
  descricao: 'Confere o que na gravação limita a edição (fundo que confunde o recorte, rosto cortado, pouca luz). Roda sozinho no fim do rastrear.',
  uso: '[<projeto>]',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto.', tipo: 'texto' },
    { nome: 'clipe', descricao: 'Confere só este clipe (ex.: clipe-02).', tipo: 'texto' },
    { nome: 'estilo', descricao: 'Confere também os limites de gravação do estilo (V20, ex.: fundo escuro no Estúdio Noir).', tipo: 'texto' },
  ],
  async executar(ctx) {
    const ref = (typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto : ctx.args[0] ?? '').trim();
    if (!ref) {
      throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome-ou-pasta>.', {
        dica: 'Exemplo: seueditor conferir-gravacao --projeto 2026-12-04-dicas-de-cafe',
      });
    }
    const pasta = exigirProjeto(ref);
    const projeto = lerProjeto(pasta);
    let clipes = [...projeto.clipes].sort((a, b) => a.ordem - b.ordem);
    if (typeof ctx.opcoes.clipe === 'string') {
      const id = ctx.opcoes.clipe.trim();
      clipes = clipes.filter((c) => c.id === id);
      if (!clipes.length) {
        throw new ErroUso('clipe-inexistente', `O projeto "${projeto.pasta}" não tem o clipe "${id}".`, {
          dica: `Clipes: ${projeto.clipes.map((c) => c.id).join(', ') || 'nenhum'}.`,
        });
      }
    }
    const rastreados = clipes.filter((c) => c.rastreamento?.estado === 'pronto');
    if (!rastreados.length) {
      throw new ErroSeuEditor('clipe-nao-rastreado', 'Rastreie antes de conferir a gravação.', {
        dica: `Rode \`seueditor rastrear --projeto ${projeto.pasta}\` (ele já confere a gravação no fim).`,
      });
    }
    const { dados, avisos } = await conferirClipes(pasta, rastreados);
    if (typeof ctx.opcoes.estilo === 'string') {
      const e = carregarEstilo(ctx.opcoes.estilo).estilo;
      const a = avisoFundoParaEstilo(dados.clipes as ResultadoGravacao[], e);
      if (a) avisos.push(a);
    }
    const pulados = [...dados.pulados, ...clipes.filter((c) => !rastreados.includes(c)).map((c) => c.id)];
    const resultado: DadosConferenciaGravacao = { projeto: projeto.pasta, ...dados, pulados };
    const linhas = [
      `Projeto: ${projeto.pasta}`,
      ...dados.clipes.map((c) => `  ${c.clipe}  ${c.problemas.length ? c.problemas.join(', ') : 'gravação sem problemas'}`),
      ...(pulados.length ? [`  pulados (sem rastreamento ou vídeo): ${pulados.join(', ')}`] : []),
      `Medidas: ${dados.arquivo}`,
    ];
    return { dados: resultado, avisos, texto: linhas.join('\n') };
  },
};
