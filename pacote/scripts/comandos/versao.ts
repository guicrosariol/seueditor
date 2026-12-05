import { readFileSync } from 'node:fs';
import type { Comando } from '../cli.ts';

/** `pacote/versao.json` (no ZIP: `.motor/versao.json`). */
const ARQUIVO_VERSAO = new URL('../../versao.json', import.meta.url);

export function versaoDoPacote(): string {
  const conteudo = JSON.parse(readFileSync(ARQUIVO_VERSAO, 'utf8')) as { versao?: unknown };
  if (typeof conteudo.versao !== 'string') throw new Error('versao.json sem o campo "versao".');
  return conteudo.versao;
}

export const versao: Comando = {
  nome: 'versao',
  descricao: 'Mostra a versão do Seu Editor e do Node em uso.',
  executar() {
    const dados = { seueditor: versaoDoPacote(), node: process.versions.node };
    return {
      dados,
      texto: `Seu Editor ${dados.seueditor}\nNode ${dados.node}`,
    };
  },
};
