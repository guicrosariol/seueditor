// `seueditor cena criar|validar|previa <projeto> <evento>` (V10): cena sob medida (nível 3).
// - criar: copia um padrão de motion/cenas/ para projetos/<p>/cenas/<evento>.html e calcula
//   as marcas pelas âncoras da fala (recusa evento sem "fala" e "nota").
// - validar: o QA do contrato só da cena, antes de entrar na composição.
// - previa: rascunho só da cena (previa/cenas/<evento>.mp4) e a folha de quadros.

import type { Comando, Contexto } from '../cli.ts';
import { criarCena, lerPadroes, LIMITES_CUSTO, previaCena, validarCena } from '../cenas.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { exigirProjeto } from '../projeto.ts';
import { lerIlustracoes } from '../ilustracoes.ts';

function projetoEEvento(ctx: Contexto): { pasta: string; evento: string } {
  const ref = (typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto : ctx.args[0] ?? '').trim();
  const evento = (typeof ctx.opcoes.projeto === 'string' ? ctx.args[0] : ctx.args[1]) ?? '';
  const uso = `Uso: seueditor ${ctx.caminho.join(' ')} <projeto> <evento>`;
  if (!ref || !evento.trim()) throw new ErroUso('argumento-ausente', 'Informe o projeto e o id do evento de nível 3.', { dica: uso });
  const sobra = ctx.args.slice(typeof ctx.opcoes.projeto === 'string' ? 1 : 2);
  if (sobra.length) throw new ErroUso('argumento-inesperado', `Argumentos a mais: ${sobra.join(' ')}.`, { dica: uso });
  return { pasta: exigirProjeto(ref), evento: evento.trim() };
}

const opProjeto = { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao 1º argumento).', tipo: 'texto' as const };

const criar: Comando = {
  nome: 'criar',
  descricao: 'Cria a cena do evento a partir de um padrão e calcula as marcas pela fala (exige "fala" e "nota" no evento).',
  uso: '<projeto> <evento>',
  opcoes: [
    opProjeto,
    { nome: 'padrao', descricao: `Padrão de cena (padrão: o "padrao" do evento). Um de: ${lerPadroes().map((p) => p.id).join(', ')}.`, tipo: 'texto' },
    { nome: 'ilustracao', descricao: `Ilustração dos padrões ilustracao-rotulada e ilustracao-contador (V18). Uma de: ${lerIlustracoes().map((i) => i.id).join(', ')}.`, tipo: 'texto' },
    { nome: 'forcar', descricao: 'Copia o padrão de novo mesmo se a cena já existe (perde as mudanças no HTML).' },
  ],
  executar(ctx) {
    const { pasta, evento } = projetoEEvento(ctx);
    const r = criarCena(pasta, evento, { padrao: typeof ctx.opcoes.padrao === 'string' ? ctx.opcoes.padrao : undefined, forcar: !!ctx.opcoes.forcar, ilustracao: typeof ctx.opcoes.ilustracao === 'string' ? ctx.opcoes.ilustracao : undefined });
    const d = r.dados;
    const linhas = [
      `Cena ${d.evento} (${d.padrao}): ${d.arquivo}${d.escrito ? ' (criada)' : ' (mantida)'}`,
      d.marcas ? `Marcas: ${d.ancoras.map((a) => `${a.palavra} → ${a.t.toFixed(2)} s`).join(', ') || d.marcas.join(', ')}` : 'Marcas: distribuídas (sem âncoras).',
      d.decupagemAtualizada ? 'decupagem.json atualizado (cena, padrao, parametros.marcas).' : 'decupagem.json sem mudanças.',
      `Próximo passo: seueditor cena validar <projeto> ${d.evento}`,
    ];
    return { dados: d, avisos: r.avisos, texto: linhas.join('\n') };
  },
};

const validar: Comando = {
  nome: 'validar',
  descricao: 'QA do contrato só da cena: fala, estrutura, rede, fontes, max_chars, safe zone, texto na borda, transbordo e custo de render.',
  uso: '<projeto> <evento>',
  opcoes: [opProjeto],
  async executar(ctx) {
    const { pasta, evento } = projetoEEvento(ctx);
    const r = await validarCena(pasta, evento, { aoProgresso: (m) => process.stderr.write(`${m}\n`) });
    const rel = r.relatorio;
    if (rel.resumo.falhas > 0) {
      throw new ErroSeuEditor('cena-reprovada', `A cena ${evento} não passou: ${rel.resumo.falhas} falha(s).\n${rel.itens.filter((i) => i.estado === 'falha').map((i) => `- ${i.regra}: ${i.mensagem}`).join('\n')}`, {
        dica: 'Corrija e rode `seueditor cena validar` de novo. Relatório: trabalho/cenas/' + evento + '.validacao.json.',
        detalhes: { relatorio: rel },
      });
    }
    const linhas = [
      `Cena ${rel.evento} (${rel.padrao ?? 'sem padrão'}, ${rel.camada}, ${rel.zona}, estilo ${rel.estilo}): APROVADA · ${rel.resumo.ok} ok, ${rel.resumo.avisos} aviso(s)`,
      `Fala: "${rel.fala}"`,
      ...rel.itens.filter((i) => i.estado !== 'ok').map((i) => `  [${i.estado}] ${i.regra}: ${i.mensagem}`),
      rel.custo ? `Custo: ${rel.custo.msPorQuadro} ms/quadro (${rel.custo.msAMais} pela cena), ~${rel.custo.estimativaS} s de render na cena; vídeo ~${rel.custoVideo.totalS} s (limite ${LIMITES_CUSTO.videoS.aviso}/${LIMITES_CUSTO.videoS.falha} s)` : '',
      `Próximo passo: seueditor cena previa <projeto> ${rel.evento}, ou seueditor compor`,
    ].filter(Boolean);
    return { dados: rel, avisos: r.avisos, texto: linhas.join('\n') };
  },
};

const previa: Comando = {
  nome: 'previa',
  descricao: 'Rascunho só da cena (previa/cenas/<evento>.mp4, render draft) e a folha de quadros (.png).',
  uso: '<projeto> <evento>',
  opcoes: [opProjeto],
  async executar(ctx) {
    const { pasta, evento } = projetoEEvento(ctx);
    const r = await previaCena(pasta, evento);
    const d = r.dados;
    return { dados: d, avisos: r.avisos, texto: [`Prévia de ${d.evento}: ${d.video} (${d.quadros} quadros, render ${d.renderS} s)`, `Folha: ${d.folha}`].join('\n') };
  },
};

export const cena: Comando = {
  nome: 'cena',
  descricao: 'Cena sob medida (nível 3): criar a partir de um padrão, validar no contrato e ver a prévia.',
  subcomandos: [criar, validar, previa],
};
