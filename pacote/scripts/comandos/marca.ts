// `seueditor marca previa`: um quadro PNG com blocos do estilo e a marca do
// perfil aplicada, para o agente mostrar ao usuário na entrevista da marca (T21).
//
//   marca previa [--perfil perfil.md | --sem-perfil] [--estilo <id>] [--saida arquivo.png] [--momento 1.8]

import { existsSync } from 'node:fs';
import type { Comando } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import { caminhoPerfil, gerarPreviaMarca } from '../marca.ts';

const previa: Comando = {
  nome: 'previa',
  descricao: 'Gera um quadro PNG (1080×1920) com o gancho e o CTA na marca do perfil, para mostrar ao usuário.',
  opcoes: [
    { nome: 'perfil', descricao: 'perfil.md da marca. Padrão: o perfil.md da pasta de trabalho, se existir.', tipo: 'texto' },
    { nome: 'sem-perfil', descricao: 'Mostra o estilo puro, sem a marca.' },
    { nome: 'estilo', descricao: 'Estilo (id ou caminho). Padrão: dinamico-creator.', tipo: 'texto' },
    { nome: 'saida', descricao: 'Arquivo PNG de saída. Padrão: .motor/cache/marca-previa/previa.png.', tipo: 'texto' },
    { nome: 'momento', descricao: 'Instante do quadro, em segundos (0–3). Padrão: 1.8.', tipo: 'texto' },
  ],
  async executar(ctx) {
    if (ctx.args.length) throw new ErroUso('argumento-inesperado', `Argumento inesperado: ${ctx.args.join(' ')}.`, { dica: 'Use --perfil <arquivo>.' });
    if (ctx.opcoes.perfil !== undefined && ctx.opcoes['sem-perfil']) {
      throw new ErroUso('opcoes-conflitantes', 'Use --perfil ou --sem-perfil, não os dois.');
    }
    let perfil: string | null = null;
    if (typeof ctx.opcoes.perfil === 'string') perfil = ctx.opcoes.perfil;
    else if (!ctx.opcoes['sem-perfil'] && existsSync(caminhoPerfil())) perfil = caminhoPerfil();
    let momentoS: number | undefined;
    if (typeof ctx.opcoes.momento === 'string') {
      momentoS = Number(ctx.opcoes.momento.replace(',', '.'));
      if (!Number.isFinite(momentoS)) throw new ErroUso('momento-invalido', `Momento inválido: "${ctx.opcoes.momento}".`, { dica: 'Use segundos, ex.: --momento 1.8.' });
    }
    const r = await gerarPreviaMarca({
      perfil,
      estilo: typeof ctx.opcoes.estilo === 'string' ? ctx.opcoes.estilo : undefined,
      saida: typeof ctx.opcoes.saida === 'string' ? ctx.opcoes.saida : undefined,
      momentoS,
    });
    return {
      dados: r.dados,
      avisos: r.avisos,
      texto: `Prévia da marca (${r.dados.perfil ? 'com o perfil' : 'estilo puro'}) em ${r.dados.arquivo}`,
    };
  },
};

export const marca: Comando = {
  nome: 'marca',
  descricao: 'Marca do usuário: prévia visual.',
  subcomandos: [previa],
};
