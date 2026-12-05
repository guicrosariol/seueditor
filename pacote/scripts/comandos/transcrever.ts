// `seueditor transcrever --projeto <nome-ou-pasta>`: transcreve cada clipe
// normalizado com o whisper do motor, com tempo por palavra (T07, D13).
//
// Saída por clipe em `projetos/<p>/transcricoes/<clipe>.json` e um índice
// em `projetos/<p>/transcricao.json`. Os arquivos de trabalho (WAV 16 kHz e
// JSON cru do whisper) ficam em `projetos/<p>/trabalho/transcricao/`.

import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { paraMensagem, type Comando, type Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { caminhoNormalizado, exigirProjeto, lerProjeto, salvarProjeto, type Clipe } from '../projeto.ts';
import {
  ARQUIVO_INDICE_TRANSCRICAO,
  LIMIAR_BAIXA_CONFIANCA,
  MODELO_WHISPER,
  PASTA_TRANSCRICOES,
  VERSAO_TRANSCRICAO,
  gravarJson,
  textoCorrido,
  transcreverVideo,
  type TranscricaoClipe,
} from '../transcricao.ts';

export const PASTA_TRABALHO_TRANSCRICAO = 'trabalho/transcricao';

/** Realinhamento ligado por padrão: veja a medição em `pacote/scripts/LEIAME.md`. */
export const REALINHAR_PADRAO = true;

export type ClipeTranscrito = {
  id: string;
  ordem: number;
  estado: 'pronto' | 'falhou' | 'ja-pronto';
  arquivo: string | null;
  idioma: string | null;
  palavras: number;
  baixaConfianca: number;
  duracaoS: number | null;
  tempoS: number | null;
  texto: string | null;
  erro?: Mensagem;
};

export type DadosTranscrever = {
  projeto: string;
  pasta: string;
  indice: string;
  realinhado: boolean;
  clipes: ClipeTranscrito[];
};

/** Índice `projetos/<p>/transcricao.json`. */
export type IndiceTranscricao = {
  versao: typeof VERSAO_TRANSCRICAO;
  projeto: string;
  clipes: {
    clipe: string;
    ordem: number;
    /** Relativo à pasta do projeto. */
    arquivo: string;
    idioma: string;
    duracaoS: number;
    palavras: number;
    texto: string;
  }[];
  atualizadoEm: string;
};

function validarIdioma(valor: string | boolean | undefined): string {
  if (valor === undefined) return 'auto';
  const idioma = String(valor).trim().toLowerCase();
  if (idioma === 'auto' || /^[a-z]{2,3}$/.test(idioma)) return idioma;
  throw new ErroUso('idioma-invalido', `Idioma inválido: "${String(valor)}".`, {
    dica: 'Use um código de duas letras (pt, en, es...) ou auto.',
  });
}

function lerTranscricao(pasta: string, clipe: Clipe): TranscricaoClipe | null {
  const rel = clipe.transcricao?.caminho;
  if (clipe.transcricao?.estado !== 'pronto' || !rel) return null;
  try {
    return JSON.parse(readFileSync(join(pasta, ...rel.split('/')), 'utf8')) as TranscricaoClipe;
  } catch {
    return null;
  }
}

export const transcrever: Comando = {
  nome: 'transcrever',
  descricao: 'Transcreve os clipes normalizados do projeto com tempo por palavra (whisper large-v3-turbo).',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto.', tipo: 'texto' },
    { nome: 'idioma', descricao: 'Idioma da fala (pt, en, es...) ou auto (padrão: auto, detectado pelo whisper).', tipo: 'texto' },
    { nome: 'clipe', descricao: 'Transcreve só este clipe (ex.: clipe-02).', tipo: 'texto' },
    { nome: 'realinhar', descricao: 'Ajusta às pausas medidas as bordas que conflitam com elas ou estão coladas nelas (padrão).' },
    { nome: 'sem-realinhar', descricao: 'Usa os tempos do whisper sem ajuste.' },
    { nome: 'refazer', descricao: 'Transcreve de novo os clipes já transcritos.' },
  ],
  async executar(ctx) {
    const ref = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : '';
    if (!ref) {
      throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome-ou-pasta>.', {
        dica: 'Exemplo: seueditor transcrever --projeto 2026-12-04-dicas-de-cafe',
      });
    }
    if (ctx.opcoes.realinhar && ctx.opcoes['sem-realinhar']) {
      throw new ErroUso('opcoes-conflitantes', 'Use --realinhar ou --sem-realinhar, não os dois.');
    }
    const idioma = validarIdioma(ctx.opcoes.idioma);
    const realinhar = ctx.opcoes['sem-realinhar'] ? false : REALINHAR_PADRAO || Boolean(ctx.opcoes.realinhar);
    const pasta = exigirProjeto(ref);
    const projeto = lerProjeto(pasta);
    let ordenados = [...projeto.clipes].sort((a, b) => a.ordem - b.ordem);
    if (typeof ctx.opcoes.clipe === 'string') {
      const id = ctx.opcoes.clipe.trim();
      ordenados = ordenados.filter((c) => c.id === id);
      if (!ordenados.length) {
        throw new ErroUso('clipe-inexistente', `O projeto "${projeto.pasta}" não tem o clipe "${id}".`, {
          dica: `Clipes: ${projeto.clipes.map((c) => c.id).join(', ') || 'nenhum'}.`,
        });
      }
    }
    if (ordenados.length === 0) {
      throw new ErroSeuEditor('projeto-sem-clipes', `O projeto "${projeto.pasta}" ainda não tem clipes.`, {
        dica: 'Envie os vídeos com `seueditor receber <arquivos...> --projeto <nome>`.',
      });
    }
    const naoNormalizados = ordenados.filter((c) => {
      const arq = c.normalizado.estado === 'pronto' ? caminhoNormalizado(pasta, c) : null;
      return !arq || !existsSync(arq);
    });
    if (naoNormalizados.length) {
      throw new ErroSeuEditor(
        'clipe-nao-normalizado',
        `Normalize antes de transcrever: ${naoNormalizados.map((c) => c.id).join(', ')} ainda não tem cópia de trabalho.`,
        { dica: `Rode \`seueditor normalizar --projeto ${projeto.pasta}\`.` },
      );
    }

    const pastaTrabalho = join(pasta, ...PASTA_TRABALHO_TRANSCRICAO.split('/'));
    const resultado: ClipeTranscrito[] = [];
    for (const clipe of ordenados) {
      const existente = ctx.opcoes.refazer ? null : lerTranscricao(pasta, clipe);
      const mesmaConfig =
        existente &&
        existente.realinhado === realinhar &&
        (clipe.transcricao?.opcoes?.idioma ?? 'auto') === idioma;
      if (existente && mesmaConfig) {
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'ja-pronto',
          arquivo: join(pasta, ...clipe.transcricao!.caminho!.split('/')),
          idioma: existente.idioma,
          palavras: existente.palavras.length,
          baixaConfianca: existente.palavras.filter((p) => p.baixaConfianca).length,
          duracaoS: existente.duracaoS,
          tempoS: null,
          texto: textoCorrido(existente.palavras),
        });
        continue;
      }
      const relativo = `${PASTA_TRANSCRICOES}/${clipe.id}.json`;
      const destino = join(pasta, PASTA_TRANSCRICOES, `${clipe.id}.json`);
      try {
        const video = caminhoNormalizado(pasta, clipe)!;
        process.stderr.write(`Transcrevendo ${clipe.id} (${clipe.nomeOriginal})...\n`);
        const r = await transcreverVideo(video, { idioma, realinhar, pastaTrabalho, nome: clipe.id });
        const arquivo: TranscricaoClipe = {
          versao: VERSAO_TRANSCRICAO,
          clipe: clipe.id,
          idioma: r.idioma,
          duracaoS: r.duracaoS,
          modelo: MODELO_WHISPER,
          realinhado: realinhar,
          realinhamento: r.realinhamento,
          limiarBaixaConfianca: LIMIAR_BAIXA_CONFIANCA,
          palavras: r.palavras,
          segmentos: r.segmentos,
          silencios: r.analise.silencios,
          ruido: { pisoDb: r.analise.pisoDb, limiarDb: r.analise.limiarDb },
          geradoEm: new Date().toISOString(),
        };
        gravarJson(destino, arquivo);
        const baixa = r.palavras.filter((p) => p.baixaConfianca).length;
        clipe.transcricao = {
          estado: 'pronto',
          caminho: relativo,
          idioma: r.idioma,
          modelo: MODELO_WHISPER,
          opcoes: { idioma, realinhado: realinhar, whisper: r.argsWhisper },
          palavras: r.palavras.length,
          baixaConfianca: baixa,
          tempoS: r.tempoS,
          tempoWhisperS: r.tempoWhisperS,
          transcritoEm: arquivo.geradoEm,
        };
        salvarProjeto(pasta, projeto);
        process.stderr.write(`  ${clipe.id}: ${r.palavras.length} palavras (${r.idioma}) em ${r.tempoS} s\n`);
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'pronto',
          arquivo: destino,
          idioma: r.idioma,
          palavras: r.palavras.length,
          baixaConfianca: baixa,
          duracaoS: r.duracaoS,
          tempoS: r.tempoS,
          texto: textoCorrido(r.palavras),
        });
      } catch (erro) {
        const m = paraMensagem(erro);
        clipe.transcricao = { estado: 'falhou', erro: { codigo: m.codigo, mensagem: m.mensagem } };
        salvarProjeto(pasta, projeto);
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'falhou',
          arquivo: null,
          idioma: null,
          palavras: 0,
          baixaConfianca: 0,
          duracaoS: null,
          tempoS: null,
          texto: null,
          erro: m,
        });
      }
    }

    // Índice com todos os clipes transcritos do projeto (não só os desta execução).
    const indice: IndiceTranscricao = { versao: VERSAO_TRANSCRICAO, projeto: projeto.pasta, clipes: [], atualizadoEm: new Date().toISOString() };
    for (const c of [...projeto.clipes].sort((a, b) => a.ordem - b.ordem)) {
      const t = lerTranscricao(pasta, c);
      if (!t) continue;
      indice.clipes.push({
        clipe: c.id,
        ordem: c.ordem,
        arquivo: c.transcricao!.caminho!,
        idioma: t.idioma,
        duracaoS: t.duracaoS,
        palavras: t.palavras.length,
        texto: textoCorrido(t.palavras),
      });
    }
    const arquivoIndice = join(pasta, ARQUIVO_INDICE_TRANSCRICAO);
    gravarJson(arquivoIndice, indice);

    const dados: DadosTranscrever = { projeto: projeto.pasta, pasta, indice: arquivoIndice, realinhado: realinhar, clipes: resultado };
    const falhas = resultado.filter((c) => c.estado === 'falhou');
    if (falhas.length) {
      const primeira = falhas[0]!.erro!;
      throw new ErroSeuEditor(
        primeira.codigo,
        `Não consegui transcrever ${falhas.map((f) => f.id).join(', ')}: ${primeira.mensagem}`,
        { dica: primeira.dica, detalhes: { falhas: falhas.map((f) => ({ id: f.id, erro: f.erro })) }, dados },
      );
    }

    const avisos: Mensagem[] = [];
    const idiomas = [...new Set(resultado.map((c) => c.idioma).filter((x): x is string => Boolean(x)))];
    if (idiomas.length > 1) {
      avisos.push({
        codigo: 'idiomas-diferentes',
        mensagem: `Os clipes foram transcritos em idiomas diferentes (${idiomas.join(', ')}).`,
        dica: 'Se todos falam o mesmo idioma, refaça com --idioma <código> --refazer.',
        detalhes: { idiomas: Object.fromEntries(resultado.map((c) => [c.id, c.idioma])) },
      });
    }
    const baixa = resultado.reduce((s, c) => s + c.baixaConfianca, 0);
    if (baixa > 0) {
      avisos.push({
        codigo: 'baixa-confianca',
        mensagem: `${baixa} palavra(s) com baixa confiança (abaixo de ${LIMIAR_BAIXA_CONFIANCA}). O texto não foi corrigido.`,
        dica: 'Confira essas palavras (campo baixaConfianca) antes de usá-las em legenda.',
        detalhes: { porClipe: Object.fromEntries(resultado.map((c) => [c.id, c.baixaConfianca])) },
      });
    }
    const linhas = [
      `Projeto: ${projeto.pasta}`,
      ...resultado.map((c) =>
        c.estado === 'ja-pronto'
          ? `  ${c.id}  já estava transcrito (${c.idioma}, ${c.palavras} palavras)`
          : `  ${c.id}  ${c.palavras} palavras (${c.idioma}) em ${c.tempoS} s`,
      ),
      `Índice: ${arquivoIndice}`,
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};
