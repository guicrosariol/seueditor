// `seueditor normalizar --projeto <pasta-ou-nome>`: gera, um por um e na
// ordem de envio, a cópia de trabalho de cada clipe pendente em
// `projetos/<p>/normalizados/` (D11). A união dos clipes acontece na
// timeline (T08), não num arquivo concatenado.

import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { paraMensagem, type Comando, type Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { ALVO, normalizarArquivo } from '../normalizacao.ts';
import { sondar } from '../probe.ts';
import {
  PASTA_NORMALIZADOS,
  caminhoNormalizado,
  caminhoRecebido,
  exigirProjeto,
  lerProjeto,
  salvarProjeto,
  type Clipe,
} from '../projeto.ts';

export type ClipeNormalizado = {
  id: string;
  ordem: number;
  estado: 'pronto' | 'falhou' | 'ja-pronto';
  arquivo: string | null;
  hdrConvertido: string | null;
  ampliado: boolean;
  enquadramento: string | null;
  duracaoS: number | null;
  tempoS: number | null;
  erro?: Mensagem;
};

export type DadosNormalizar = {
  projeto: string;
  pasta: string;
  clipes: ClipeNormalizado[];
};

function pendente(pasta: string, c: Clipe): boolean {
  if (c.normalizado.estado !== 'pronto') return true;
  const arquivo = caminhoNormalizado(pasta, c);
  return !arquivo || !existsSync(arquivo);
}

export const normalizar: Comando = {
  nome: 'normalizar',
  descricao: 'Gera as cópias de trabalho (1080×1920, 30 fps, SDR BT.709) dos clipes pendentes do projeto.',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto.', tipo: 'texto' },
    { nome: 'refazer', descricao: 'Normaliza de novo todos os clipes, mesmo os já prontos.' },
  ],
  async executar(ctx) {
    const ref = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : '';
    if (!ref) {
      throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome-ou-pasta>.', {
        dica: 'Exemplo: seueditor normalizar --projeto 2026-12-04-dicas-de-cafe',
      });
    }
    const pasta = exigirProjeto(ref);
    const projeto = lerProjeto(pasta);
    if (projeto.clipes.length === 0) {
      throw new ErroSeuEditor('projeto-sem-clipes', `O projeto "${projeto.pasta}" ainda não tem clipes.`, {
        dica: 'Envie os vídeos com `seueditor receber <arquivos...> --projeto <nome>`.',
      });
    }
    mkdirSync(join(pasta, PASTA_NORMALIZADOS), { recursive: true });

    const avisos: Mensagem[] = [];
    const resultado: ClipeNormalizado[] = [];
    const ordenados = [...projeto.clipes].sort((a, b) => a.ordem - b.ordem);
    for (const clipe of ordenados) {
      if (!ctx.opcoes.refazer && !pendente(pasta, clipe)) {
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'ja-pronto',
          arquivo: caminhoNormalizado(pasta, clipe),
          hdrConvertido: clipe.normalizado.hdrConvertido ?? null,
          ampliado: clipe.normalizado.ampliado ?? false,
          enquadramento: clipe.normalizado.enquadramento ?? null,
          duracaoS: clipe.normalizado.probe?.duracaoS ?? null,
          tempoS: null,
        });
        continue;
      }
      const relativo = `${PASTA_NORMALIZADOS}/${clipe.id}.mp4`;
      const saida = join(pasta, PASTA_NORMALIZADOS, `${clipe.id}.mp4`);
      let ultimo = -1;
      try {
        const original = caminhoRecebido(clipe);
        if (!existsSync(original)) {
          throw new ErroSeuEditor('original-ausente', `O original de ${clipe.id} não está mais em ${clipe.recebido.caminho}.`, {
            dica: 'Envie o vídeo de novo com `seueditor receber`.',
            detalhes: { clipe: clipe.id, original },
          });
        }
        const probe = await sondar(original);
        process.stderr.write(`Normalizando ${clipe.id} (${clipe.nomeOriginal}, ${probe.duracaoS.toFixed(1)} s)...\n`);
        const r = await normalizarArquivo(probe, saida, {
          aoProgresso: (f) => {
            const passo = Math.floor(f * 10);
            if (passo > ultimo) {
              ultimo = passo;
              process.stderr.write(`  ${clipe.id}: ${passo * 10}%\n`);
            }
          },
        });
        clipe.normalizado = {
          estado: 'pronto',
          caminho: relativo,
          probe: { ...r.probe, arquivo: relativo },
          hdrConvertido: r.plano.hdr,
          ampliado: r.plano.ampliado,
          enquadramento: r.plano.enquadramento,
          normalizadoEm: new Date().toISOString(),
          tempoS: Math.round(r.tempoS * 10) / 10,
        };
        salvarProjeto(pasta, projeto);
        if (r.plano.ampliado) {
          avisos.push({
            codigo: 'baixa-resolucao',
            mensagem:
              `${clipe.id} (${clipe.nomeOriginal}) tinha resolução baixa (${probe.video.largura}×${probe.video.altura}) ` +
              `e foi ampliado para ${ALVO.largura}×${ALVO.altura}. Pode ficar menos nítido.`,
            dica: 'Se tiver o arquivo original (sem passar por apps de mensagem), envie ele no lugar.',
            detalhes: { clipe: clipe.id, largura: probe.video.largura, altura: probe.video.altura },
          });
        }
        if (r.plano.enquadramento === 'barras') {
          avisos.push({
            codigo: 'proporcao-diferente',
            mensagem:
              `${clipe.id} (${clipe.nomeOriginal}) não está em 9:16 (${probe.video.largura}×${probe.video.altura}). ` +
              'Ele foi encaixado inteiro com barras pretas, sem cortar a imagem.',
            detalhes: { clipe: clipe.id, largura: probe.video.largura, altura: probe.video.altura },
          });
        }
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'pronto',
          arquivo: saida,
          hdrConvertido: r.plano.hdr,
          ampliado: r.plano.ampliado,
          enquadramento: r.plano.enquadramento,
          duracaoS: r.probe.duracaoS,
          tempoS: Math.round(r.tempoS * 10) / 10,
        });
      } catch (erro) {
        const m = paraMensagem(erro);
        clipe.normalizado = { estado: 'falhou', erro: { codigo: m.codigo, mensagem: m.mensagem } };
        salvarProjeto(pasta, projeto);
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'falhou',
          arquivo: null,
          hdrConvertido: null,
          ampliado: false,
          enquadramento: null,
          duracaoS: null,
          tempoS: null,
          erro: m,
        });
      }
    }

    const dados: DadosNormalizar = { projeto: projeto.pasta, pasta, clipes: resultado };
    const falhas = resultado.filter((c) => c.estado === 'falhou');
    if (falhas.length) {
      const primeira = falhas[0]!.erro!;
      throw new ErroSeuEditor(
        primeira.codigo,
        `Não consegui normalizar ${falhas.map((f) => f.id).join(', ')}: ${primeira.mensagem}`,
        { dica: primeira.dica, detalhes: { falhas: falhas.map((f) => ({ id: f.id, erro: f.erro })) }, dados },
      );
    }
    const linhas = [
      `Projeto: ${projeto.pasta}`,
      ...resultado.map((c) =>
        c.estado === 'ja-pronto'
          ? `  ${c.id}  já estava pronto`
          : `  ${c.id}  pronto em ${c.tempoS} s${c.hdrConvertido ? `  (HDR ${c.hdrConvertido.toUpperCase()} → SDR)` : ''}${c.ampliado ? '  (ampliado)' : ''}`,
      ),
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};
