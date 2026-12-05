// `seueditor autoteste [--manter]`: roda um vídeo curto pelo pipeline inteiro
// numa pasta temporária e mede cada passo (T21). Veja `autoteste.ts`.

import type { Comando } from '../cli.ts';
import { rodarAutoteste } from '../autoteste.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';

const SIMBOLO = { ok: 'ok', falhou: 'FALHOU', pulado: 'pulado', indisponivel: 'ainda não disponível' } as const;

export const autoteste: Comando = {
  nome: 'autoteste',
  descricao: 'Testa a instalação: um vídeo curto passa por todo o pipeline numa pasta temporária (de 30 s a 2 min).',
  opcoes: [{ nome: 'manter', descricao: 'Não apaga a pasta temporária no fim (para mandar ao suporte).' }],
  async executar(ctx) {
    if (ctx.args.length) throw new ErroUso('argumento-inesperado', `Argumento inesperado: ${ctx.args.join(' ')}.`);
    const { resultado, avisos } = await rodarAutoteste({ manter: !!ctx.opcoes.manter });
    if (!resultado.ok) {
      const p = resultado.passos.find((x) => x.estado === 'falhou')!;
      throw new ErroSeuEditor('autoteste-falhou', resultado.resumo, {
        dica: p.dica,
        detalhes: { passo: p.nome, codigo: p.codigo },
        dados: resultado,
      });
    }
    const linhas = resultado.passos.map((p) => `- ${p.titulo}: ${SIMBOLO[p.estado]}${p.estado === 'ok' ? ` (${p.tempoS.toFixed(1).replace('.', ',')} s)` : ''}`);
    return {
      dados: resultado,
      avisos,
      texto: [resultado.resumo, ...linhas, resultado.mantida ? `Pasta mantida: ${resultado.pasta}` : ''].filter(Boolean).join('\n'),
    };
  },
};
