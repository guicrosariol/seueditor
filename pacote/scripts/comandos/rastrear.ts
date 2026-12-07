// `seueditor rastrear --projeto <p>`: rosto (Face Landmarker a 10 Hz) e
// máscara da pessoa (Selfie Segmenter a 30 fps) de cada clipe normalizado,
// no Chrome headless do motor (T09, D18).
//
// Saída por clipe em `projetos/<p>/rastreamento/`:
//   clipe-NN.rosto.json      amostras do rosto (contrato: motion/CONTRATO.md 2.5)
//   clipe-NN.mascara.mp4     matte cinza 1080×1920 30 fps (contrato 2.6)
// Medidas cruas em `projetos/<p>/trabalho/rastreamento/clipe-NN.bruto.json`
// (dá para re-suavizar sem rodar o MediaPipe de novo). Com `--debug`, MP4s e
// folhas de quadros para conferência visual.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { paraMensagem, type Comando, type Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { VERSOES_ESPERADAS } from '../motor.ts';
import { caminhoNormalizado, exigirProjeto, lerProjeto, salvarProjeto, type Clipe } from '../projeto.ts';
import { rastrearVideo, renderDebug, type Delegate, type ResultadoDebug } from '../rastreador.ts';
import { PASTA_RASTREAMENTO, lerRosto, type ArquivoRosto } from '../rastreamento.ts';
import { gravarJson } from '../transcricao.ts';
import { conferirSemFalhar } from './conferir-gravacao.ts';
import type { ResultadoGravacao } from '../conferencia-gravacao.ts';

export const PASTA_TRABALHO_RASTREAMENTO = 'trabalho/rastreamento';
/** Abaixo desta fração de amostras com rosto, o clipe ganha o aviso `pouco-rosto`. */
export const FRACAO_MINIMA_ROSTO = 0.5;

export type ClipeRastreado = {
  id: string;
  ordem: number;
  estado: 'pronto' | 'falhou' | 'ja-pronto';
  rosto: string | null;
  mascara: string | null;
  fracaoComRosto: number | null;
  duracaoS: number | null;
  tempoS: number | null;
  tempos?: { extracaoS: number; inicioS: number; mascaraS: number; rostoS: number; totalS: number };
  debug?: ResultadoDebug;
  erro?: Mensagem;
};

export type DadosRastrear = {
  projeto: string;
  pasta: string;
  clipes: ClipeRastreado[];
  /** Conferência da gravação (V14): medidas e problemas de cada clipe (`trabalho/gravacao.json`). */
  gravacao: ResultadoGravacao[];
};

function arquivos(pasta: string, clipe: Clipe) {
  return {
    rostoRel: `${PASTA_RASTREAMENTO}/${clipe.id}.rosto.json`,
    mascaraRel: `${PASTA_RASTREAMENTO}/${clipe.id}.mascara.mp4`,
    rosto: join(pasta, PASTA_RASTREAMENTO, `${clipe.id}.rosto.json`),
    mascara: join(pasta, PASTA_RASTREAMENTO, `${clipe.id}.mascara.mp4`),
    bruto: join(pasta, ...PASTA_TRABALHO_RASTREAMENTO.split('/'), `${clipe.id}.bruto.json`),
    trabalho: join(pasta, ...PASTA_TRABALHO_RASTREAMENTO.split('/'), clipe.id),
  };
}

/** O rastreamento existente vale (mesmos modelos, arquivos presentes e válidos)? */
function existente(pasta: string, clipe: Clipe): ArquivoRosto | null {
  const info = clipe.rastreamento;
  if (info?.estado !== 'pronto' || !info.rosto || !info.mascara) return null;
  const a = arquivos(pasta, clipe);
  if (!existsSync(a.rosto) || !existsSync(a.mascara)) return null;
  if (info.modelos?.tasksVision !== VERSOES_ESPERADAS.mediapipe) return null;
  try {
    return lerRosto(a.rosto);
  } catch {
    return null;
  }
}

function lerDelegate(valor: string | boolean | undefined): Delegate {
  if (valor === undefined) return 'CPU';
  const v = String(valor).trim().toUpperCase();
  if (v === 'CPU' || v === 'GPU') return v;
  throw new ErroUso('argumento-invalido', `--delegate deve ser cpu ou gpu (recebi "${String(valor)}").`);
}

export const rastrear: Comando = {
  nome: 'rastrear',
  descricao: 'Rastreia o rosto (10 Hz) e gera a máscara da pessoa (30 fps) de cada clipe normalizado (MediaPipe).',
  uso: '[<projeto>]',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto.', tipo: 'texto' },
    { nome: 'clipe', descricao: 'Rastreia só este clipe (ex.: clipe-02).', tipo: 'texto' },
    { nome: 'refazer', descricao: 'Rastreia de novo os clipes já rastreados.' },
    { nome: 'debug', descricao: 'Gera MP4s de conferência (rosto, zonas, máscara) e folhas de quadros 4×3.' },
    { nome: 'saida', descricao: 'Pasta dos arquivos de --debug (padrão: projetos/<p>/trabalho/rastreamento/debug).', tipo: 'texto' },
    { nome: 'delegate', descricao: 'cpu (padrão) ou gpu: onde o MediaPipe roda dentro do Chrome. Só para medição.', tipo: 'texto' },
  ],
  async executar(ctx) {
    const ref = (typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto : ctx.args[0] ?? '').trim();
    if (!ref) {
      throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome-ou-pasta>.', {
        dica: 'Exemplo: seueditor rastrear --projeto 2026-12-04-dicas-de-cafe',
      });
    }
    const delegate = lerDelegate(ctx.opcoes.delegate);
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
    if (!ordenados.length) {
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
        `Normalize antes de rastrear: ${naoNormalizados.map((c) => c.id).join(', ')} ainda não tem cópia de trabalho.`,
        { dica: `Rode \`seueditor normalizar --projeto ${projeto.pasta}\`.` },
      );
    }
    const pastaDebug =
      typeof ctx.opcoes.saida === 'string' && ctx.opcoes.saida.trim()
        ? resolve(ctx.opcoes.saida.trim())
        : join(pasta, ...PASTA_TRABALHO_RASTREAMENTO.split('/'), 'debug');

    const resultado: ClipeRastreado[] = [];
    for (const clipe of ordenados) {
      const a = arquivos(pasta, clipe);
      const video = caminhoNormalizado(pasta, clipe)!;
      const pronto = ctx.opcoes.refazer ? null : existente(pasta, clipe);
      try {
        let rosto: ArquivoRosto;
        let item: ClipeRastreado;
        if (pronto) {
          rosto = pronto;
          item = {
            id: clipe.id,
            ordem: clipe.ordem,
            estado: 'ja-pronto',
            rosto: a.rosto,
            mascara: a.mascara,
            fracaoComRosto: pronto.resumo.fracaoComRosto,
            duracaoS: pronto.duracao_s,
            tempoS: null,
          };
        } else {
          process.stderr.write(`Rastreando ${clipe.id} (${clipe.nomeOriginal})...\n`);
          const r = await rastrearVideo(video, {
            pastaTrabalho: a.trabalho,
            destinoMascara: a.mascara,
            clipe: clipe.id,
            delegate,
            aoProgresso: (m) => process.stderr.write(`  ${clipe.id}: ${m}\x1b[K\r`),
          });
          process.stderr.write('\n');
          rosto = r.rosto;
          gravarJson(a.rosto, rosto);
          gravarJson(a.bruto, { versao: 1, clipe: clipe.id, fps: r.fps, quadros: r.quadros, medidas: r.brutas });
          clipe.rastreamento = {
            estado: 'pronto',
            rosto: a.rostoRel,
            mascara: a.mascaraRel,
            amostragemHz: rosto.amostragem_hz,
            fpsMascara: r.fps,
            quadros: r.quadros,
            modelos: rosto.modelo,
            fracaoComRosto: rosto.resumo.fracaoComRosto,
            tempoS: r.tempos.totalS,
            tempos: r.tempos,
            rastreadoEm: rosto.geradoEm,
          };
          salvarProjeto(pasta, projeto);
          process.stderr.write(
            `  ${clipe.id}: ${rosto.duracao_s} s em ${r.tempos.totalS} s (máscara ${r.tempos.mascaraS} s, rosto ${r.tempos.rostoS} s); rosto em ${Math.round(rosto.resumo.fracaoComRosto * 100)}% das amostras\n`,
          );
          item = {
            id: clipe.id,
            ordem: clipe.ordem,
            estado: 'pronto',
            rosto: a.rosto,
            mascara: a.mascara,
            fracaoComRosto: rosto.resumo.fracaoComRosto,
            duracaoS: rosto.duracao_s,
            tempoS: r.tempos.totalS,
            tempos: r.tempos,
          };
        }
        if (ctx.opcoes.debug) {
          process.stderr.write(`  ${clipe.id}: gerando o debug em ${pastaDebug}\n`);
          item.debug = await renderDebug({ video, rosto, mascara: a.mascara, pasta: pastaDebug, nome: clipe.id });
        }
        resultado.push(item);
      } catch (erro) {
        const m = paraMensagem(erro);
        clipe.rastreamento = { estado: 'falhou', erro: { codigo: m.codigo, mensagem: m.mensagem } };
        salvarProjeto(pasta, projeto);
        resultado.push({
          id: clipe.id,
          ordem: clipe.ordem,
          estado: 'falhou',
          rosto: null,
          mascara: null,
          fracaoComRosto: null,
          duracaoS: null,
          tempoS: null,
          erro: m,
        });
        // Motor incompleto vale para todos os clipes: não adianta seguir.
        if (m.codigo === 'binario-ausente' || m.codigo === 'binario-nao-executavel') break;
      }
    }

    const falhas = resultado.filter((c) => c.estado === 'falhou');
    if (falhas.length) {
      const primeira = falhas[0]!.erro!;
      throw new ErroSeuEditor(
        primeira.codigo,
        `Não consegui rastrear ${falhas.map((f) => f.id).join(', ')}: ${primeira.mensagem}`,
        { dica: primeira.dica, detalhes: { falhas: falhas.map((f) => ({ id: f.id, erro: f.erro })) }, dados: { projeto: projeto.pasta, pasta, clipes: resultado, gravacao: [] } },
      );
    }
    // V14: o que na gravação limita a edição (fundo, rosto cortado, luz).
    process.stderr.write('Conferindo a gravação (fundo, enquadramento, luz)...\n');
    const gravacao = await conferirSemFalhar(pasta, ordenados);
    const dados: DadosRastrear = { projeto: projeto.pasta, pasta, clipes: resultado, gravacao: gravacao.clipes };
    const avisos: Mensagem[] = [];
    const poucos = resultado.filter((c) => (c.fracaoComRosto ?? 1) < FRACAO_MINIMA_ROSTO);
    if (poucos.length) {
      avisos.push({
        codigo: 'pouco-rosto',
        mensagem: `Rosto encontrado em menos de ${FRACAO_MINIMA_ROSTO * 100}% do tempo em ${poucos.map((c) => c.id).join(', ')}.`,
        dica: 'Punch-in, blocos que seguem o rosto e zonas proibidas não valem nesses trechos (amostras com detectado: false). Confira com --debug.',
        detalhes: { porClipe: Object.fromEntries(poucos.map((c) => [c.id, c.fracaoComRosto])) },
      });
    }
    avisos.push(...gravacao.avisos);
    const linhas = [
      `Projeto: ${projeto.pasta}`,
      ...resultado.map((c) => {
        const pct = `rosto em ${Math.round((c.fracaoComRosto ?? 0) * 100)}% do tempo`;
        const base =
          c.estado === 'ja-pronto'
            ? `  ${c.id}  já estava rastreado (${pct})`
            : `  ${c.id}  ${c.duracaoS} s rastreados em ${c.tempoS} s (${pct})`;
        return c.debug ? `${base}\n      debug: ${[c.debug.rosto, c.debug.mascara, ...c.debug.folhas].filter(Boolean).join(', ')}` : base;
      }),
      ...gravacao.clipes.map((g) => `  ${g.clipe}  gravação: ${g.problemas.length ? g.problemas.join(', ') : 'sem problemas'}`),
      `Arquivos: ${join(pasta, PASTA_RASTREAMENTO)}`,
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};

/** Lê o `rosto.json` de um clipe já rastreado (para T15/T16). */
export function lerRostoDoClipe(pastaProjeto: string, clipe: Clipe): ArquivoRosto | null {
  const rel = clipe.rastreamento?.estado === 'pronto' ? clipe.rastreamento.rosto : null;
  if (!rel) return null;
  const arquivo = join(pastaProjeto, ...rel.split('/'));
  return existsSync(arquivo) ? lerRosto(arquivo) : null;
}
