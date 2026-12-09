// `seueditor receber <arquivos...> --projeto <nome>`: valida os vídeos
// enviados, copia cada um (intocado, com SHA-256) para `recebidos/` e
// registra os clipes, na ordem de envio, no `projeto.json` (D11, D12, D15).

import { createHash } from 'node:crypto';
import { constants, copyFileSync, createReadStream, existsSync, mkdirSync, statSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import type { Comando, Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { ALVO } from '../normalizacao.ts';
import { pastaProjetos, pastaRecebidos } from '../pastas.ts';
import { sondar, type ProbeVideo } from '../probe.ts';
import {
  criarProjeto,
  dataLocal,
  slugificar,
  idClipe,
  lerProjeto,
  localizarProjeto,
  salvarProjeto,
  type Clipe,
} from '../projeto.ts';

/** "video", ou "video-2", "video-3"... o primeiro que ainda não existe hoje. */
export function nomeLivre(base: string): string {
  for (let n = 1; ; n++) {
    const nome = n === 1 ? base : `${base}-${n}`;
    if (!existsSync(join(pastaProjetos(), `${dataLocal()}-${slugificar(nome)}`))) return nome;
  }
}

/** Mensagem da D12 para vídeo horizontal (ou quadrado). */
export function mensagemNaoVertical(arquivo: string, largura: number, altura: number): string {
  const forma = largura === altura ? 'quadrado' : 'na horizontal';
  return (
    `O vídeo "${basename(arquivo)}" está ${forma} (${largura}×${altura}), e o Seu Editor ainda não ` +
    'trabalha com vídeo horizontal: por enquanto, só vídeo vertical (9:16). ' +
    'Envie uma versão vertical desse vídeo. Ele não vai ser recortado, para não perder parte da imagem.'
  );
}

export const DICA_NAO_VERTICAL =
  'Grave com o celular em pé ou exporte o vídeo em formato vertical (9:16, por exemplo 1080×1920) e envie de novo.';

/** Confere se o vídeo pode entrar (tem áudio e é vertical). Lança `ErroSeuEditor` com orientação em PT-BR. */
export function validarEntrada(probe: ProbeVideo): void {
  const v = probe.video;
  if (v.orientacao !== 'vertical') {
    throw new ErroSeuEditor(
      v.orientacao === 'quadrado' ? 'video-quadrado' : 'video-horizontal',
      mensagemNaoVertical(probe.arquivo, v.largura, v.altura),
      {
        dica: DICA_NAO_VERTICAL,
        detalhes: { arquivo: probe.arquivo, largura: v.largura, altura: v.altura, rotacao: v.rotacao },
      },
    );
  }
  if (!probe.audio) {
    throw new ErroSeuEditor('sem-audio', `O vídeo "${basename(probe.arquivo)}" não tem áudio.`, {
      dica:
        'O Seu Editor edita vídeos de fala e precisa do som original. Envie o vídeo com o áudio da gravação ' +
        '(se ele foi exportado de outro app, confira se o som não foi desligado na exportação).',
      detalhes: { arquivo: probe.arquivo },
    });
  }
}

export async function sha256Arquivo(arquivo: string): Promise<string> {
  const hash = createHash('sha256');
  for await (const pedaco of createReadStream(arquivo)) hash.update(pedaco as Buffer);
  return hash.digest('hex');
}

/**
 * Copia `origem` para `recebidos/` sem alterá-la. Se já existir lá um arquivo
 * com o mesmo nome e o mesmo conteúdo, reaproveita; se o conteúdo for outro,
 * usa `nome-2.ext`, `nome-3.ext`...
 */
export async function copiarParaRecebidos(origem: string, sha256: string): Promise<{ destino: string; nome: string }> {
  const pasta = pastaRecebidos();
  mkdirSync(pasta, { recursive: true });
  const ext = extname(origem);
  const base = basename(origem, ext);
  for (let n = 1; ; n++) {
    const nome = n === 1 ? `${base}${ext}` : `${base}-${n}${ext}`;
    const destino = join(pasta, nome);
    if (existsSync(destino)) {
      if (statSync(destino).size === statSync(origem).size && (await sha256Arquivo(destino)) === sha256) {
        return { destino, nome };
      }
      continue;
    }
    copyFileSync(origem, destino, constants.COPYFILE_EXCL);
    const copia = await sha256Arquivo(destino);
    if (copia !== sha256) {
      throw new ErroSeuEditor('copia-divergente', `A cópia de "${basename(origem)}" em recebidos/ saiu diferente do original.`, {
        dica: 'Confira se há espaço livre no disco e envie o arquivo de novo.',
        detalhes: { origem, destino, sha256, copia },
      });
    }
    return { destino, nome };
  }
}

export type ClipeRecebido = {
  id: string;
  ordem: number;
  nomeOriginal: string;
  recebido: string;
  sha256: string;
  largura: number;
  altura: number;
  duracaoS: number;
  hdr: string | null;
  vfr: boolean;
};

export type DadosReceber = {
  projeto: string;
  pasta: string;
  criado: boolean;
  recebidos: ClipeRecebido[];
  ignorados: { arquivo: string; motivo: string }[];
  totalClipes: number;
};

export const receber: Comando = {
  nome: 'receber',
  descricao: 'Recebe vídeos verticais: copia para recebidos/ e registra no projeto, na ordem de envio.',
  uso: '<arquivos...>',
  opcoes: [{ nome: 'projeto', descricao: 'Tema curto do projeto (ou pasta existente) que recebe os clipes. Sem ele, cria um projeto novo "video".', tipo: 'texto' }],
  async executar(ctx) {
    // Sem --projeto (o agente ainda não sabe o tema antes da transcrição): um projeto NOVO chamado
    // "video" ("video-2", "video-3"... se já houver hoje). Nunca soma clipes a um projeto existente.
    const nomeProjeto = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : '';
    if (ctx.args.length === 0) {
      throw new ErroUso('arquivos-ausentes', 'Informe ao menos um arquivo de vídeo.', {
        dica: 'Exemplo: seueditor receber IMG_0001.MOV IMG_0002.MOV --projeto "dicas de café"',
      });
    }

    // 1. Valida tudo antes de copiar qualquer coisa.
    const avisos: Mensagem[] = [];
    const entradas: { origem: string; probe: ProbeVideo }[] = [];
    for (const arg of ctx.args) {
      const origem = resolve(arg);
      const probe = await sondar(origem);
      validarEntrada(probe);
      entradas.push({ origem, probe });
      const v = probe.video;
      if (v.largura < ALVO.largura || v.altura < ALVO.altura) {
        avisos.push({
          codigo: 'baixa-resolucao',
          mensagem:
            `O vídeo "${basename(origem)}" tem resolução baixa (${v.largura}×${v.altura}). ` +
            `Ele vai ser ampliado para ${ALVO.largura}×${ALVO.altura} e pode ficar menos nítido.`,
          dica: 'Se tiver o arquivo original (sem passar por apps de mensagem), envie ele no lugar.',
          detalhes: { arquivo: origem, largura: v.largura, altura: v.altura },
        });
      }
      if (v.dolbyVision && v.dolbyVision.perfil === 5) {
        avisos.push({
          codigo: 'dolby-vision-perfil-5',
          mensagem: `O vídeo "${basename(origem)}" usa Dolby Vision perfil 5, e as cores podem sair erradas na conversão.`,
          dica: 'Se possível, exporte o vídeo em SDR ou HDR10 e envie de novo.',
        });
      }
    }

    // 2. Projeto (existente ou novo).
    let pasta = nomeProjeto ? localizarProjeto(nomeProjeto) : null;
    const criado = !pasta;
    if (!pasta) pasta = criarProjeto(nomeProjeto || nomeLivre('video'));
    const projeto = lerProjeto(pasta);

    // 3. Copia e registra, na ordem dos argumentos.
    const recebidos: ClipeRecebido[] = [];
    const ignorados: { arquivo: string; motivo: string }[] = [];
    for (const { origem, probe } of entradas) {
      const sha256 = await sha256Arquivo(origem);
      const repetido = projeto.clipes.find((c) => c.recebido.sha256 === sha256);
      if (repetido) {
        ignorados.push({ arquivo: origem, motivo: `já está no projeto como ${repetido.id}` });
        avisos.push({
          codigo: 'clipe-repetido',
          mensagem: `O vídeo "${basename(origem)}" já está no projeto (${repetido.id}) e não foi adicionado de novo.`,
          detalhes: { arquivo: origem, clipe: repetido.id },
        });
        continue;
      }
      const { nome } = await copiarParaRecebidos(origem, sha256);
      const ordem = projeto.clipes.reduce((m, c) => Math.max(m, c.ordem), 0) + 1;
      const clipe: Clipe = {
        id: idClipe(ordem),
        ordem,
        nomeOriginal: basename(origem),
        origem,
        recebido: {
          caminho: `recebidos/${nome}`,
          sha256,
          bytes: probe.bytes,
          recebidoEm: new Date().toISOString(),
        },
        probe: { ...probe, arquivo: `recebidos/${nome}` },
        normalizado: { estado: 'pendente' },
      };
      projeto.clipes.push(clipe);
      salvarProjeto(pasta, projeto);
      recebidos.push({
        id: clipe.id,
        ordem,
        nomeOriginal: clipe.nomeOriginal,
        recebido: join(pastaRecebidos(), nome),
        sha256,
        largura: probe.video.largura,
        altura: probe.video.altura,
        duracaoS: probe.duracaoS,
        hdr: probe.video.hdr,
        vfr: probe.video.vfr,
      });
    }

    const dados: DadosReceber = {
      projeto: projeto.pasta,
      pasta,
      criado,
      recebidos,
      ignorados,
      totalClipes: projeto.clipes.length,
    };
    const linhas = [
      `${criado ? 'Projeto criado' : 'Projeto'}: ${projeto.pasta}`,
      ...recebidos.map(
        (c) => `  ${c.id}  ${c.nomeOriginal}  ${c.largura}×${c.altura}  ${c.duracaoS.toFixed(1)} s${c.hdr ? `  HDR ${c.hdr.toUpperCase()}` : ''}`,
      ),
      `Total de clipes: ${projeto.clipes.length}. Próximo passo: seueditor normalizar --projeto ${projeto.pasta}`,
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};
