// `seueditor compor <projeto>` (T16): monta `projetos/<p>/composicao/` (projeto
// do HyperFrames) a partir da timeline.json e do decupagem.json, e gera o
// plano.md. Recompor é barato: vídeo base, áudio e recortes da pessoa só são
// refeitos quando a timeline ou os arquivos de origem mudam.

import { resolve } from 'node:path';
import type { Comando, Contexto } from '../cli.ts';
import { comporProjeto } from '../composicao.ts';
import { ErroUso } from '../erros.ts';
import { exigirProjeto } from '../projeto.ts';

/** `<projeto>` posicional ou `--projeto`. */
export function pastaDoProjeto(ctx: Contexto): string {
  const ref = (typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto : ctx.args[0] ?? '').trim();
  if (!ref) {
    throw new ErroUso('projeto-ausente', 'Informe o projeto: o nome da pasta (ou --projeto <nome-ou-pasta>).', {
      dica: `Exemplo: seueditor ${ctx.caminho.join(' ')} 2026-12-04-dicas-de-cafe`,
    });
  }
  if (ctx.args.length > 1) {
    throw new ErroUso('argumento-inesperado', `Argumentos a mais: ${ctx.args.slice(1).join(' ')}.`, { dica: `Uso: seueditor ${ctx.caminho.join(' ')} <projeto>` });
  }
  return exigirProjeto(ref);
}

export const compor: Comando = {
  nome: 'compor',
  descricao: 'Monta a composição do HyperFrames (vídeo base, câmera, blocos, extras e legenda) a partir da timeline e do decupagem.json.',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'estilo', descricao: 'Estilo (id ou caminho do .json). Padrão: o do plano, ou dinamico-creator.', tipo: 'texto' },
    { nome: 'perfil', descricao: 'perfil.md com a marca. Padrão: perfil.md da pasta Seu Editor, se existir.', tipo: 'texto' },
    { nome: 'sem-perfil', descricao: 'Ignora o perfil.md (só o estilo).' },
    { nome: 'sem-aprendizado', descricao: 'Ignora o aprendizado.md (só o estilo e a marca).' },
    { nome: 'sem-lint', descricao: 'Não roda o lint do HyperFrames no fim.' },
  ],
  async executar(ctx) {
    const pasta = pastaDoProjeto(ctx);
    if (ctx.opcoes['sem-perfil'] && typeof ctx.opcoes.perfil === 'string') {
      throw new ErroUso('opcoes-conflitantes', 'Use --perfil ou --sem-perfil, não os dois.');
    }
    const perfil = ctx.opcoes['sem-perfil'] ? null : typeof ctx.opcoes.perfil === 'string' ? resolve(ctx.opcoes.perfil) : undefined;
    const r = await comporProjeto(pasta, {
      estilo: typeof ctx.opcoes.estilo === 'string' ? ctx.opcoes.estilo : undefined,
      perfil,
      ...(ctx.opcoes['sem-aprendizado'] ? { aprendizado: null } : {}),
      lint: !ctx.opcoes['sem-lint'],
      aoProgresso: (m) => process.stderr.write(`${m}\n`),
    });
    const d = r.dados;
    const blocos = d.instancias.filter((i) => i.tipo === 'bloco' || i.tipo === 'cena');
    const extras = d.instancias.filter((i) => i.tipo === 'extra');
    const linhas = [
      `Projeto: ${d.projeto}`,
      `Composição: ${d.composicao} (${d.duracaoS.toFixed(2)} s, ${d.quadros} quadros)`,
      `Plano legível: ${d.plano}`,
      `Blocos: ${blocos.length} (${blocos.map((b) => `${b.id}${b.preservado ? ' [cópia mantida]' : ''}`).join(', ') || 'nenhum'})`,
      `Ritmo: ${d.densidade.nivel}, ${d.densidade.eventosPorMin.toFixed(1).replace('.', ',')} eventos/min (meta ${d.densidade.meta[0]} a ${d.densidade.meta[1]}): ${Object.entries(d.densidade.porCamada).map(([c, n]) => `${c} ${n}`).join(', ')}`,
      `Extras: ${extras.length}${extras.length ? ` (${extras.map((x) => x.id).join(', ')})` : ''}`,
      `Legenda: ${d.legenda ? `${d.legenda.frases} frases, ${d.legenda.desvios} desviadas${d.legenda.semSaida ? `, ${d.legenda.semSaida} sem posição livre` : ''}` : 'desligada'}`,
      ...(d.aprendizado.length ? [`Preferências aplicadas: ${d.aprendizado.map((a) => `${a.id} = ${String(a.valor)} (estilo: ${String(a.anterior)})`).join(', ')}`] : []),
      `Áudio: ${d.audio.origem === 'audio-final' ? 'audio-final.wav (T17)' : 'áudio da timeline (sem mixagem)'}`,
      `Reaproveitado: vídeo base ${d.reaproveitados.base ? 'sim' : 'não'}, áudio ${d.reaproveitados.audio ? 'sim' : 'não'}, recortes ${d.reaproveitados.pessoa.filter((p) => p.reaproveitado).length}/${d.reaproveitados.pessoa.length}`,
      ...(d.lint ? [`Lint do HyperFrames: ${d.lint.erros} erro(s), ${d.lint.avisos} aviso(s)`] : []),
      `Tempo: ${d.tempos.totalS.toFixed(1)} s`,
      `Próximo passo: seueditor previa ${d.projeto}`,
    ];
    return { dados: d, avisos: r.avisos, texto: linhas.join('\n') };
  },
};
