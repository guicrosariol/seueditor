// `seueditor musica analisar <arquivo>` e `seueditor musica receber <arquivo> --projeto <p>` (T11, D17).
//
// `analisar` só mede (nada é gravado). `receber` copia a música do usuário
// para `projetos/<p>/musica/`, analisa, grava `faixa.json` (formato do
// catálogo de som) e `analise.json`, e registra `musica` no `projeto.json`.
// Uma música nova substitui a anterior (uma trilha por projeto).

import { constants, copyFileSync, existsSync, mkdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, extname, join, resolve } from 'node:path';
import type { Comando, Mensagem } from '../cli.ts';
import { validarFaixa } from '../catalogo.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import {
  analisarArquivo,
  CONFIANCA_MINIMA_BPM,
  EXTENSOES_AUDIO,
  EXTENSOES_VIDEO,
  paraFaixa,
  type AnaliseMusica,
} from '../musica.ts';
import { exigirProjeto, lerProjeto, salvarProjeto, type MusicaInfo } from '../projeto.ts';
import { sha256Arquivo } from './receber.ts';

export const PASTA_MUSICA = 'musica';
export const ARQUIVO_FAIXA = 'faixa.json';
export const ARQUIVO_ANALISE = 'analise.json';

const s1 = (v: number) => v.toFixed(1).replace('.', ',');
const s2 = (v: number) => v.toFixed(2).replace('.', ',');

function exigirArquivo(ctx: { args: string[] }, exemplo: string): string {
  if (ctx.args.length === 0) {
    throw new ErroUso('arquivo-ausente', 'Informe o arquivo da música.', { dica: `Exemplo: ${exemplo}` });
  }
  if (ctx.args.length > 1) {
    throw new ErroUso('argumentos-demais', `Informe só um arquivo de música (recebidos: ${ctx.args.length}).`, {
      dica: 'O projeto usa uma trilha só. Escolha uma e envie de novo.',
      detalhes: { args: ctx.args },
    });
  }
  return resolve(ctx.args[0]!);
}

function avisosDaAnalise(a: AnaliseMusica): Mensagem[] {
  const avisos: Mensagem[] = [];
  const ext = extname(a.arquivo).toLowerCase();
  if (ext && !EXTENSOES_AUDIO.includes(ext) && !EXTENSOES_VIDEO.includes(ext)) {
    avisos.push({ codigo: 'extensao-incomum', mensagem: `A extensão "${ext}" não é comum para música, mas o áudio foi lido.` });
  }
  if (a.bpm.valor === null) {
    avisos.push({
      codigo: 'bpm-incerto',
      mensagem:
        `Não achei um pulso estável em "${basename(a.arquivo)}" (confiança ${s2(a.bpm.confianca)}, mínimo ${s2(CONFIANCA_MINIMA_BPM)}). ` +
        'O BPM fica vazio: alinhe os cortes pelas viradas e pela curva de energia.',
      detalhes: { estimado: a.bpm.estimado, confianca: a.bpm.confianca },
    });
  }
  return avisos;
}

function textoAnalise(a: AnaliseMusica): string[] {
  const bpm = a.bpm.valor !== null ? `${s1(a.bpm.valor)} BPM (confiança ${s2(a.bpm.confianca)})` : `incerto (estimado ${a.bpm.estimado === null ? '—' : s1(a.bpm.estimado)}, confiança ${s2(a.bpm.confianca)})`;
  return [
    `Duração: ${s1(a.duracaoS)} s   Loudness: ${s1(a.loudness.integradoLufs)} LUFS, pico ${s1(a.loudness.picoDbtp)} dBTP, LRA ${s1(a.loudness.lraLu)} LU`,
    `Andamento: ${bpm}   Energia: ${a.energia.nivel}/5`,
    `Drop principal: ${a.dropPrincipal ? `${s1(a.dropPrincipal.t)} s (+${s1(a.dropPrincipal.intensidadeDb)} dB)` : 'nenhum'}`,
    `Viradas: ${a.viradas.length ? a.viradas.map((v) => `${s1(v.t)} s ${v.direcao === 'sobe' ? '↑' : '↓'}${s1(Math.abs(v.intensidadeDb))} dB`).join(', ') : 'nenhuma'}`,
  ];
}

const analisar: Comando = {
  nome: 'analisar',
  descricao: 'Mede uma música (ou o áudio de um vídeo): duração, loudness, curva de energia, BPM e viradas/drops.',
  uso: '<arquivo>',
  opcoes: [{ nome: 'catalogo', descricao: 'Devolve a faixa no formato do som/catalogo.json (como a do usuário).' }],
  async executar(ctx) {
    const arquivo = exigirArquivo(ctx, 'seueditor musica analisar "Minha música.mp3"');
    const analise = await analisarArquivo(arquivo);
    const avisos = avisosDaAnalise(analise);
    if (ctx.opcoes.catalogo === true) {
      const faixa = paraFaixa(analise, { arquivo, origem: 'usuario' });
      return { dados: faixa, avisos, texto: JSON.stringify(faixa, null, 2) };
    }
    return { dados: analise, avisos, texto: [`Música: ${arquivo}`, ...textoAnalise(analise)].join('\n') };
  },
};

export type DadosMusicaReceber = {
  projeto: string;
  pasta: string;
  musica: MusicaInfo;
  substituida: string | null;
  repetida: boolean;
};

const receber: Comando = {
  nome: 'receber',
  descricao: 'Recebe a música do usuário num projeto: copia, analisa e grava os metadados (substitui a do catálogo, D17).',
  uso: '<arquivo>',
  opcoes: [{ nome: 'projeto', descricao: 'Nome do projeto (ou pasta existente) que recebe a música.', tipo: 'texto' }],
  async executar(ctx) {
    const nomeProjeto = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : '';
    if (!nomeProjeto) {
      throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome>.', {
        dica: 'Exemplo: seueditor musica receber "Minha música.mp3" --projeto "dicas de café"',
      });
    }
    const origem = exigirArquivo(ctx, 'seueditor musica receber "Minha música.mp3" --projeto "dicas de café"');
    const pasta = exigirProjeto(nomeProjeto);
    const projeto = lerProjeto(pasta);

    // 1. Analisa antes de copiar (um arquivo ruim não toca no projeto).
    const analise = await analisarArquivo(origem);
    const avisos = avisosDaAnalise(analise);
    const sha256 = await sha256Arquivo(origem);
    const anterior = projeto.musica;
    if (anterior && anterior.sha256 === sha256 && existsSync(join(pasta, ...anterior.faixa.split('/')))) {
      avisos.push({
        codigo: 'musica-repetida',
        mensagem: `A música "${basename(origem)}" já é a trilha do projeto; nada mudou.`,
        detalhes: { arquivo: anterior.arquivo },
      });
      const dados: DadosMusicaReceber = { projeto: projeto.pasta, pasta, musica: anterior, substituida: null, repetida: true };
      return { dados, avisos, texto: `A música "${anterior.nomeOriginal}" já está no projeto ${projeto.pasta}.` };
    }

    // 2. Copia o original (intocado) para musica/, substituindo a anterior.
    const pastaMusica = join(pasta, PASTA_MUSICA);
    if (anterior) {
      rmSync(join(pasta, ...anterior.arquivo.split('/')), { force: true });
      avisos.push({
        codigo: 'musica-substituida',
        mensagem: `A música anterior ("${anterior.nomeOriginal}") foi substituída por "${basename(origem)}".`,
        detalhes: { anterior: anterior.nomeOriginal },
      });
    }
    mkdirSync(pastaMusica, { recursive: true });
    const ext = extname(origem);
    const base = basename(origem, ext).replace(/[/\\]/g, '-');
    let nome = `${base}${ext}`;
    for (let n = 2; existsSync(join(pastaMusica, nome)) || nome === ARQUIVO_FAIXA || nome === ARQUIVO_ANALISE; n++) nome = `${base}-${n}${ext}`;
    const destino = join(pastaMusica, nome);
    copyFileSync(origem, destino, constants.COPYFILE_EXCL);
    if ((await sha256Arquivo(destino)) !== sha256) {
      rmSync(destino, { force: true });
      throw new ErroSeuEditor('copia-divergente', `A cópia de "${basename(origem)}" saiu diferente do original.`, {
        dica: 'Confira se há espaço livre no disco e envie a música de novo.',
        detalhes: { origem, destino },
      });
    }

    // 3. Metadados no formato do catálogo + análise completa.
    const relArquivo = `${PASTA_MUSICA}/${nome}`;
    const faixa = paraFaixa(analise, { arquivo: nome, origem: 'usuario' });
    const problemas = validarFaixa(faixa, { pasta: pastaMusica });
    if (problemas.length) {
      throw new ErroSeuEditor('faixa-invalida', 'Os metadados da música saíram fora do contrato do catálogo de som.', {
        dica: 'Isso é um defeito do analisador. Envie o arquivo para o suporte.',
        detalhes: { problemas },
      });
    }
    writeFileSync(join(pastaMusica, ARQUIVO_FAIXA), JSON.stringify(faixa, null, 2) + '\n');
    writeFileSync(join(pastaMusica, ARQUIVO_ANALISE), JSON.stringify({ ...analise, arquivo: relArquivo }, null, 2) + '\n');

    const musica: MusicaInfo = {
      arquivo: relArquivo,
      faixa: `${PASTA_MUSICA}/${ARQUIVO_FAIXA}`,
      analise: `${PASTA_MUSICA}/${ARQUIVO_ANALISE}`,
      nomeOriginal: basename(origem),
      origem,
      sha256,
      bytes: statSync(destino).size,
      recebidaEm: new Date().toISOString(),
      id: faixa.id,
      duracaoS: faixa.duracao_s,
      bpm: faixa.bpm,
      confiancaBpm: analise.bpm.confianca,
      dropPrincipalS: analise.dropPrincipal?.t ?? null,
    };
    projeto.musica = musica;
    salvarProjeto(pasta, projeto);

    const dados: DadosMusicaReceber = { projeto: projeto.pasta, pasta, musica, substituida: anterior?.nomeOriginal ?? null, repetida: false };
    const linhas = [
      `Música recebida no projeto ${projeto.pasta}: ${relArquivo}`,
      ...textoAnalise(analise),
      `Metadados: ${musica.faixa} (formato do catálogo) e ${musica.analise}. O clima fica vazio até o agente preencher.`,
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};

export const musica: Comando = {
  nome: 'musica',
  descricao: 'Música: analisar uma faixa ou receber a música do usuário num projeto (D17).',
  subcomandos: [analisar, receber],
};
