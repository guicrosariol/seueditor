// `seueditor transcricao revisar|corrigir|realinhar` (T19): revisão da
// transcrição antes de compor (a legenda mostra o texto como está).
//
//   transcricao revisar   --projeto <p>
//   transcricao realinhar --projeto <p> [--saida <pasta>] [--simular]
//   transcricao corrigir --projeto <p> --de "EA" --para "IA" [--clipe clipe-01] [--indice N]
//   transcricao corrigir --projeto <p> --arquivo correcoes.json     # [{ "de", "para", "clipe"?, "indice"? }]
//
// A correção muda só o texto (tempos e número de palavras ficam), então os
// cortes continuam valendo: depois, rode `cortes timeline` (e o resto da
// sequência) para a legenda pegar o texto novo.
//
// O realinhamento troca TEMPOS (palavras que o whisper amontoou no mesmo
// instante) pelos da re-transcrição do `cortes conferir`; depois é preciso
// refazer `cortes sugerir` e `cortes timeline` (as decisões ficam).

import { existsSync, readFileSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Comando, Contexto, Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { exigirProjeto, lerProjeto, type Clipe, type Projeto } from '../projeto.ts';
import { ARQUIVO_CORTES } from '../cortes.ts';
import { arquivosRetranscricao, realinharTimeline } from '../realinhamento-retranscricao.ts';
import { gerarTimeline } from './cortes.ts';
import { corrigirTranscricao, duvidasDaTranscricao, type Alteracao, type Correcao } from '../revisao-transcricao.ts';
import { ARQUIVO_INDICE_TRANSCRICAO, gravarJson, montarSegmentosDePalavras, textoCorrido, type TranscricaoClipe } from '../transcricao.ts';

const OPCAO_PROJETO = { nome: 'projeto', descricao: 'Nome ou pasta do projeto.', tipo: 'texto' as const };

function projeto(ctx: Contexto): { pasta: string; projeto: Projeto } {
  const ref = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : ctx.args[0]?.trim() ?? '';
  if (!ref) throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome-ou-pasta>.');
  const pasta = exigirProjeto(ref);
  return { pasta, projeto: lerProjeto(pasta) };
}

function transcritos(pasta: string, p: Projeto): { clipe: Clipe; arquivo: string; t: TranscricaoClipe }[] {
  const lista = [...p.clipes]
    .sort((a, b) => a.ordem - b.ordem)
    .filter((c) => c.transcricao?.estado === 'pronto' && c.transcricao.caminho)
    .map((c) => {
      const arquivo = join(pasta, ...c.transcricao!.caminho!.split('/'));
      return { clipe: c, arquivo, t: JSON.parse(readFileSync(arquivo, 'utf8')) as TranscricaoClipe };
    });
  if (!lista.length) {
    throw new ErroSeuEditor('clipe-nao-transcrito', 'O projeto ainda não tem transcrição.', { dica: `Rode \`seueditor transcrever --projeto ${p.pasta}\`.` });
  }
  return lista;
}

const revisar: Comando = {
  nome: 'revisar',
  descricao: 'Mostra o texto de cada clipe e as palavras de baixa confiança, com contexto, para revisar nomes e termos antes de compor.',
  opcoes: [OPCAO_PROJETO],
  executar(ctx) {
    const { pasta, projeto: p } = projeto(ctx);
    const clipes = transcritos(pasta, p).map(({ clipe, t }) => ({
      clipe: clipe.id,
      idioma: t.idioma,
      palavras: t.palavras.length,
      texto: textoCorrido(t.palavras),
      duvidas: duvidasDaTranscricao(t),
      corrigidas: t.palavras.filter((x) => (x as { textoWhisper?: string }).textoWhisper !== undefined).length,
    }));
    const linhas = clipes.flatMap((c) => [
      `${c.clipe} (${c.palavras} palavras${c.corrigidas ? `, ${c.corrigidas} corrigidas` : ''}):`,
      c.texto,
      ...(c.duvidas.length ? ['Dúvidas (baixa confiança):', ...c.duvidas.map((d) => `  #${d.indice} ${d.inicio.toFixed(2)} s: ${d.contexto}`)] : []),
      '',
    ]);
    return { dados: { projeto: p.pasta, clipes }, texto: linhas.join('\n') };
  },
};

function lerCorrecoes(ctx: Contexto): Correcao[] {
  if (typeof ctx.opcoes.arquivo === 'string') {
    if (ctx.opcoes.de !== undefined || ctx.opcoes.para !== undefined) throw new ErroUso('opcoes-conflitantes', 'Use --arquivo ou --de/--para, não os dois.');
    const arq = resolve(ctx.opcoes.arquivo);
    if (!existsSync(arq)) throw new ErroSeuEditor('arquivo-inexistente', `Não encontrei ${arq}.`);
    let lista: unknown;
    try {
      lista = JSON.parse(readFileSync(arq, 'utf8'));
    } catch (e) {
      throw new ErroSeuEditor('json-invalido', `${arq} não é um JSON válido: ${(e as Error).message}`);
    }
    if (!Array.isArray(lista) || !lista.every((x) => x && typeof x === 'object' && typeof (x as Correcao).para === 'string' && ((x as Correcao).de !== undefined || (x as Correcao).indice !== undefined))) {
      throw new ErroSeuEditor('correcoes-invalidas', 'O arquivo precisa ser uma lista de { "de", "para", "clipe"?, "indice"? }.');
    }
    return lista as Correcao[];
  }
  const para = typeof ctx.opcoes.para === 'string' ? ctx.opcoes.para.trim() : '';
  const de = typeof ctx.opcoes.de === 'string' ? ctx.opcoes.de.trim() : undefined;
  const indice = typeof ctx.opcoes.indice === 'string' ? Number(ctx.opcoes.indice) : undefined;
  if (!para) throw new ErroUso('argumento-ausente', 'Informe --para (e --de, ou --indice).');
  if (!de && indice === undefined) throw new ErroUso('argumento-ausente', 'Informe --de (a palavra como está) ou --indice.');
  if (indice !== undefined && (!Number.isInteger(indice) || indice < 0)) throw new ErroUso('argumento-invalido', '--indice precisa ser um inteiro ≥ 0.');
  const clipe = typeof ctx.opcoes.clipe === 'string' ? ctx.opcoes.clipe.trim() : undefined;
  return [{ para, ...(de ? { de } : {}), ...(clipe ? { clipe } : {}), ...(indice !== undefined ? { indice } : {}) }];
}

const corrigir: Comando = {
  nome: 'corrigir',
  descricao: 'Corrige palavras da transcrição (nomes, termos) sem mudar os tempos. Depois rode `cortes timeline`.',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'de', descricao: 'Palavra(s) como o whisper escreveu, sem pontuação (ex.: EA).', tipo: 'texto' },
    { nome: 'para', descricao: 'Texto certo, com o mesmo número de palavras (ex.: IA).', tipo: 'texto' },
    { nome: 'clipe', descricao: 'Só neste clipe (ex.: clipe-01).', tipo: 'texto' },
    { nome: 'indice', descricao: 'Só a palavra deste índice (de `transcricao revisar`).', tipo: 'texto' },
    { nome: 'arquivo', descricao: 'JSON com várias correções: [{ "de", "para", "clipe"?, "indice"? }].', tipo: 'texto' },
  ],
  executar(ctx) {
    const { pasta, projeto: p } = projeto(ctx);
    const correcoes = lerCorrecoes(ctx);
    const lista = transcritos(pasta, p);
    for (const c of correcoes) {
      if (c.clipe && !lista.some((x) => x.clipe.id === c.clipe)) throw new ErroUso('clipe-inexistente', `O projeto não tem ${c.clipe} transcrito.`);
      if (c.indice !== undefined && !c.clipe && lista.length > 1) throw new ErroUso('argumento-ausente', 'Com --indice num projeto de vários clipes, informe --clipe.');
    }
    const alteracoes: Alteracao[] = [];
    const contagem = correcoes.map(() => 0);
    for (const item of lista) {
      let r;
      try {
        r = corrigirTranscricao(item.t, correcoes.map((c) => (c.indice !== undefined && !c.clipe ? { ...c, clipe: item.clipe.id } : c)));
      } catch (e) {
        throw new ErroUso('correcao-invalida', (e as Error).message);
      }
      r.ocorrencias.forEach((n, i) => (contagem[i]! += n));
      if (r.alteracoes.length) {
        // `geradoEm` fica: a correção não muda tempos, e os cortes continuam valendo.
        gravarJson(item.arquivo, { ...r.transcricao, corrigidoEm: new Date().toISOString() });
        item.t = r.transcricao;
        alteracoes.push(...r.alteracoes);
      }
    }
    if (alteracoes.length) {
      const arqIndice = join(pasta, ARQUIVO_INDICE_TRANSCRICAO);
      if (existsSync(arqIndice)) {
        const indice = JSON.parse(readFileSync(arqIndice, 'utf8')) as { clipes: { clipe: string; texto: string }[]; atualizadoEm?: string };
        for (const c of indice.clipes) {
          const t = lista.find((x) => x.clipe.id === c.clipe)?.t;
          if (t) c.texto = textoCorrido(t.palavras);
        }
        indice.atualizadoEm = new Date().toISOString();
        gravarJson(arqIndice, indice);
      }
    }
    const avisos: Mensagem[] = [];
    const semEfeito = correcoes.filter((_, i) => contagem[i] === 0);
    for (const c of semEfeito) {
      avisos.push({
        codigo: 'correcao-sem-efeito',
        mensagem: `Não achei ${c.de ? `"${c.de}"` : `a palavra #${c.indice}`}${c.clipe ? ` em ${c.clipe}` : ''} na transcrição (ou já estava "${c.para}").`,
        dica: 'Confira o texto com `seueditor transcricao revisar` (a comparação ignora pontuação e maiúsculas).',
      });
    }
    if (alteracoes.length && existsSync(join(pasta, 'timeline.json'))) {
      avisos.push({
        codigo: 'timeline-desatualizada',
        mensagem: 'A timeline ainda tem o texto antigo.',
        dica: `Rode \`seueditor cortes timeline --projeto ${p.pasta}\` e depois a sequência (compor; mixar se o plano mudou).`,
      });
    }
    return {
      dados: { projeto: p.pasta, alteracoes, semEfeito },
      avisos,
      texto: alteracoes.length
        ? [`${alteracoes.length} palavra(s) corrigida(s):`, ...alteracoes.map((a) => `  ${a.clipe} #${a.indice} (${a.inicio.toFixed(2)} s): ${a.de} → ${a.para}`)].join('\n')
        : 'Nada mudou.',
    };
  },
};

const realinhar: Comando = {
  nome: 'realinhar',
  descricao:
    'Corrige o tempo das palavras que o whisper errou (várias no mesmo instante) com a re-transcrição do `cortes conferir`. Depois rode `cortes sugerir` e `cortes timeline`.',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'saida', descricao: 'Pasta da re-transcrição (a mesma do `cortes conferir --saida`; padrão: projetos/<p>/trabalho/cortes).', tipo: 'texto' },
    { nome: 'simular', descricao: 'Só mostra o que mudaria, sem gravar.' },
  ],
  executar(ctx) {
    const { pasta, projeto: p } = projeto(ctx);
    const saida = typeof ctx.opcoes.saida === 'string' ? resolve(ctx.opcoes.saida) : join(pasta, 'trabalho', 'cortes');
    const lista = transcritos(pasta, p);
    // A mesma timeline que o `cortes conferir` usou (cortes.json + transcrição atual).
    const { tl } = gerarTimeline(pasta, p);
    const comRetranscricao = lista.filter((x) => existsSync(arquivosRetranscricao(saida, x.clipe.id).json));
    if (!comRetranscricao.length) {
      throw new ErroSeuEditor('retranscricao-ausente', `Não achei a re-transcrição do áudio cortado em ${saida}.`, {
        dica: `Rode \`seueditor cortes conferir --projeto ${p.pasta}\` (sem --sem-transcrever) antes.`,
      });
    }
    const cortesEm = statSync(join(pasta, ARQUIVO_CORTES)).mtimeMs;
    for (const x of comRetranscricao) {
      const em = statSync(arquivosRetranscricao(saida, x.clipe.id).json).mtimeMs;
      if (em < cortesEm || em < Date.parse(x.t.geradoEm)) {
        throw new ErroSeuEditor('retranscricao-desatualizada', `A re-transcrição de ${x.clipe.id} é anterior aos cortes ou à transcrição atual.`, {
          dica: `Rode \`seueditor cortes conferir --projeto ${p.pasta}\` de novo antes de realinhar.`,
        });
      }
    }
    const porClipe = new Map(lista.map((x) => [x.clipe.id, x]));
    const resultados = realinharTimeline(tl, (c) => porClipe.get(c)!.t.palavras, saida);
    const simular = Boolean(ctx.opcoes.simular);
    const agora = new Date().toISOString();
    for (const r of resultados) {
      if (simular || !r.trocadas.length) continue;
      const item = porClipe.get(r.clipe)!;
      // `geradoEm` muda: os cortes ancorados nos tempos antigos precisam ser sugeridos de novo.
      gravarJson(item.arquivo, {
        ...item.t,
        palavras: r.palavras,
        segmentos: montarSegmentosDePalavras(item.t.segmentos, r.palavras),
        geradoEm: agora,
        realinhadoPorRetranscricaoEm: agora,
      } satisfies TranscricaoClipe);
    }
    const total = resultados.reduce((s, r) => s + r.trocadas.length, 0);
    const avisos: Mensagem[] = [];
    if (total && !simular) {
      avisos.push({
        codigo: 'cortes-desatualizados',
        mensagem: 'Os tempos mudaram: os cortes e a timeline ainda usam os antigos.',
        dica: `Rode \`seueditor cortes sugerir --projeto ${p.pasta}\`, \`cortes timeline\` e \`cortes conferir\` (as decisões ficam).`,
      });
    }
    const clipes = resultados.map((r) => ({
      clipe: r.clipe,
      mantidas: r.mantidas,
      alinhadas: r.alinhadas,
      trocadas: r.trocadas,
    }));
    const linhas = [
      ...resultados.map((r) => `${r.clipe}: ${r.trocadas.length} palavra(s) com tempo corrigido (${r.alinhadas}/${r.mantidas} confirmadas pela re-transcrição).`),
      ...resultados.flatMap((r) => r.trocadas.slice(0, 30).map((t) => `  #${t.indice} ${t.texto}: ${t.de.inicio.toFixed(2)} → ${t.para.inicio.toFixed(2)} s`)),
      total ? (simular ? 'Simulação: nada foi gravado.' : 'Gravado. Agora: cortes sugerir, cortes timeline e cortes conferir.') : 'Nada mudou: os tempos já batem com a re-transcrição.',
    ];
    return { dados: { projeto: p.pasta, saida, simulado: simular, palavras: total, clipes }, avisos, texto: linhas.join('\n') };
  },
};

export const transcricao: Comando = {
  nome: 'transcricao',
  descricao: 'Revisão da transcrição: revisar (texto e dúvidas), corrigir (nomes e termos, sem mudar os tempos) e realinhar (tempos errados, pela re-transcrição).',
  subcomandos: [revisar, corrigir, realinhar],
};
