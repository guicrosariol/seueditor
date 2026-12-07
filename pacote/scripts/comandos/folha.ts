// `seueditor folha <video> [--intervalo 2s] [--grade] [--saida arquivo.png]` (T10).
//
// Mosaico de quadros com o timestamp em cada um (e a grade de coordenadas
// opcional), para o agente "ver" brutos, B-rolls e o render final.

import { basename, extname, join, resolve } from 'node:path';
import type { Comando, Mensagem } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import { gerarFolha, lerDuracao, pastaPadraoFolhas, type ResultadoFolha } from '../folha.ts';

function numeroOpcao(valor: string | boolean | undefined, nome: string, exemplo: string): number | undefined {
  if (valor === undefined) return undefined;
  const n = typeof valor === 'string' ? lerDuracao(valor) : null;
  if (n === null) {
    throw new ErroUso('opcao-invalida', `O valor de --${nome} ("${String(valor)}") não é uma duração válida.`, { dica: `Exemplo: --${nome} ${exemplo}` });
  }
  return n;
}

function inteiroOpcao(valor: string | boolean | undefined, nome: string, min: number, max: number): number | undefined {
  if (valor === undefined) return undefined;
  const n = typeof valor === 'string' && /^\d+$/.test(valor.trim()) ? Number(valor) : NaN;
  if (!(n >= min && n <= max)) {
    throw new ErroUso('opcao-invalida', `O valor de --${nome} ("${String(valor)}") deve ser um inteiro de ${min} a ${max}.`);
  }
  return n;
}

export function textoFolha(r: ResultadoFolha): string {
  const s = (v: number) => v.toFixed(1).replace('.', ',');
  const linhas = [
    `Folha: ${r.arquivo}`,
    `${r.quadrosLidos} quadro(s) de ${s(r.inicioS)} a ${s(r.fimS)} s, um a cada ${s(r.intervaloS)} s, em ${r.colunas}×${r.linhas} (${r.largura}×${r.altura} px, célula ${r.celula.largura}×${r.celula.altura}).`,
  ];
  if (r.grade) {
    linhas.push(
      `Grade: colunas ${r.grade.rotulosColunas[0]}–${r.grade.rotulosColunas.at(-1)} (cada uma ${s(r.grade.colunaPct)}% da largura) × linhas 1–${r.grade.linhas} (cada uma ${s(r.grade.linhaPct)}% da altura), a partir do canto superior esquerdo.`,
    );
  }
  return linhas.join('\n');
}

export const folha: Comando = {
  nome: 'folha',
  descricao: 'Gera uma folha de quadros (mosaico com timestamps) de um vídeo, com grade de coordenadas opcional. Com um print (PNG, JPG), mostra a imagem com a grade, para apontar uma região.',
  uso: '<video>',
  opcoes: [
    { nome: 'intervalo', descricao: 'Tempo entre quadros (padrão 2s; ex.: 1s, 0.5s, 500ms).', tipo: 'texto' },
    { nome: 'grade', descricao: 'Sobrepõe uma grade rotulada (9:16: colunas A–I × linhas 1–16) para apontar posições.' },
    { nome: 'saida', descricao: 'Arquivo PNG de saída (padrão: trabalho/folhas/ do projeto, ou .motor/cache/folhas/).', tipo: 'texto' },
    { nome: 'inicio', descricao: 'Começa neste instante (ex.: 12s ou 0:12).', tipo: 'texto' },
    { nome: 'fim', descricao: 'Termina neste instante.', tipo: 'texto' },
    { nome: 'largura', descricao: 'Lado curto de cada quadro em px (padrão 240).', tipo: 'texto' },
    { nome: 'colunas', descricao: 'Número de colunas do mosaico (padrão: o que deixar a folha mais quadrada).', tipo: 'texto' },
  ],
  async executar(ctx) {
    if (ctx.args.length === 0) {
      throw new ErroUso('video-ausente', 'Informe o vídeo.', { dica: 'Exemplo: seueditor folha clipe.mp4 --intervalo 2s' });
    }
    if (ctx.args.length > 1) {
      throw new ErroUso('argumentos-demais', `Informe um vídeo só (recebidos: ${ctx.args.length}).`, {
        dica: 'Rode o comando uma vez para cada vídeo.',
        detalhes: { args: ctx.args },
      });
    }
    const video = resolve(ctx.args[0]!);
    const intervaloS = numeroOpcao(ctx.opcoes.intervalo, 'intervalo', '2s');
    if (intervaloS !== undefined && !(intervaloS > 0)) {
      throw new ErroUso('opcao-invalida', 'O intervalo precisa ser maior que zero.', { dica: 'Exemplo: --intervalo 2s' });
    }
    const inicioS = numeroOpcao(ctx.opcoes.inicio, 'inicio', '12s');
    const fimS = numeroOpcao(ctx.opcoes.fim, 'fim', '20s');
    const larguraCelula = inteiroOpcao(ctx.opcoes.largura, 'largura', 64, 1080);
    const colunas = inteiroOpcao(ctx.opcoes.colunas, 'colunas', 1, 30);
    const grade = ctx.opcoes.grade === true;
    let saida: string;
    if (typeof ctx.opcoes.saida === 'string' && ctx.opcoes.saida.trim()) {
      saida = resolve(ctx.opcoes.saida.trim());
      if (extname(saida).toLowerCase() !== '.png') {
        throw new ErroUso('saida-invalida', `A folha sai em PNG: use um nome terminado em .png (recebido: "${basename(saida)}").`);
      }
    } else {
      saida = join(pastaPadraoFolhas(video), `${basename(video, extname(video))}${grade ? '-grade' : ''}.png`);
    }

    const r = await gerarFolha(video, saida, { intervaloS, grade, inicioS, fimS, larguraCelula, colunas });
    const avisos: Mensagem[] = [];
    if (r.intervaloAjustado) {
      avisos.push({
        codigo: 'intervalo-ajustado',
        mensagem: `O trecho é longo demais para o intervalo pedido: usei um quadro a cada ${r.intervaloS} s (máximo de 60 quadros por folha).`,
        dica: 'Para ver mais de perto, gere folhas de trechos menores com --inicio e --fim.',
      });
    }
    if (r.quadrosLidos < r.quadros.length) {
      avisos.push({
        codigo: 'quadros-faltando',
        mensagem: `O vídeo entregou ${r.quadrosLidos} de ${r.quadros.length} quadros (o fim do trecho não tem imagem); as células sem quadro ficam cinza.`,
      });
    }
    return { dados: r, avisos, texto: textoFolha(r) };
  },
};
