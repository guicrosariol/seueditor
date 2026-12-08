// `seueditor cortes sugerir|decidir|timeline|conferir` (T08, D14, D15).
//
//   cortes sugerir  --projeto <p> [--estilo <id>] [--aprendizado <md>] [--sem-aprendizado]
//   cortes decidir  --projeto <p> --candidato <id> --acao cortar|manter [--motivo <texto>]
//   cortes decidir  --projeto <p> --arquivo decisoes.json
//   cortes adicionar --projeto <p> --clipe <id> --inicio <s> --fim <s> --motivo <texto> [--tipo retake|tropeco|...]
//   cortes timeline --projeto <p>
//   cortes conferir --projeto <p> [--saida <pasta>] [--sem-transcrever]
//
// O script só propõe (cortes.json); o agente revisa os candidatos semânticos
// e grava a decisão; a timeline aplica decisões e, sem decisão, a sugestão.

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Comando, Contexto, Mensagem } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import { caminhoAprendizado, lerAprendizado, mesclarCortes, type ParametrosCortes } from '../aprendizado.ts';
import {
  ARQUIVO_CORTES,
  ARQUIVO_TIMELINE,
  FPS_TIMELINE,
  TIPOS_CANDIDATO,
  VERSAO_CORTES,
  PREFIXO_ID,
  analisarClipe,
  corteManual,
  decisoesNaoUsadas,
  palavrasDentro,
  avisosTimeline,
  montarTimeline,
  numerarCandidatos,
  resumoClipe,
  sugerirCortesClipe,
  type Acao,
  type AnaliseClipe,
  type ArquivoCortes,
  type Intervalo,
  type TipoCandidato,
  type Candidato,
  type Timeline,
} from '../cortes.ts';
import { conferirTimeline } from '../conferencia-cortes.ts';
import { realinharTimeline } from '../realinhamento-retranscricao.ts';
import { ESTILO_PADRAO, carregarEstilo } from '../estilo.ts';
import { caminhoNormalizado, exigirProjeto, lerProjeto, type Clipe, type Projeto } from '../projeto.ts';
import { envoltoriaRms, extrairAudio, gravarJson, lerWav, type Envoltoria, type TranscricaoClipe } from '../transcricao.ts';
import { PASTA_TRABALHO_TRANSCRICAO } from './transcrever.ts';

// ------------------------------------------------------------------ apoio

const OPCAO_PROJETO = { nome: 'projeto', descricao: 'Nome ou pasta do projeto.', tipo: 'texto' as const };

function projetoDoContexto(ctx: Contexto): { pasta: string; projeto: Projeto } {
  const ref = typeof ctx.opcoes.projeto === 'string' ? ctx.opcoes.projeto.trim() : ctx.args[0]?.trim() ?? '';
  if (!ref) {
    throw new ErroUso('projeto-ausente', 'Informe o projeto com --projeto <nome-ou-pasta>.', {
      dica: `Exemplo: seueditor ${ctx.caminho.join(' ')} --projeto 2026-12-04-dicas-de-cafe`,
    });
  }
  const pasta = exigirProjeto(ref);
  const projeto = lerProjeto(pasta);
  if (projeto.clipes.length === 0) {
    throw new ErroSeuEditor('projeto-sem-clipes', `O projeto "${projeto.pasta}" ainda não tem clipes.`);
  }
  return { pasta, projeto };
}

function clipesOrdenados(projeto: Projeto): Clipe[] {
  return [...projeto.clipes].sort((a, b) => a.ordem - b.ordem);
}

function lerTranscricaoClipe(pasta: string, projeto: Projeto, clipe: Clipe): TranscricaoClipe {
  const rel = clipe.transcricao?.estado === 'pronto' ? clipe.transcricao.caminho : undefined;
  if (!rel || !existsSync(join(pasta, ...rel.split('/')))) {
    throw new ErroSeuEditor('clipe-nao-transcrito', `Transcreva antes de cortar: ${clipe.id} ainda não tem transcrição.`, {
      dica: `Rode \`seueditor transcrever --projeto ${projeto.pasta}\`.`,
    });
  }
  return JSON.parse(readFileSync(join(pasta, ...rel.split('/')), 'utf8')) as TranscricaoClipe;
}

/** WAV 16 kHz do clipe (o do T07; extrai de novo do normalizado se sumiu). */
async function wavDoClipe(pasta: string, clipe: Clipe): Promise<string> {
  const wav = join(pasta, ...PASTA_TRABALHO_TRANSCRICAO.split('/'), `${clipe.id}.wav`);
  if (existsSync(wav)) return wav;
  const video = caminhoNormalizado(pasta, clipe);
  if (!video || !existsSync(video)) {
    throw new ErroSeuEditor('clipe-nao-normalizado', `O clipe ${clipe.id} não tem cópia normalizada para medir o áudio.`, {
      dica: 'Rode `seueditor normalizar` e `seueditor transcrever` de novo.',
    });
  }
  await extrairAudio(video, wav);
  return wav;
}

function envoltoriaDe(wav: string): Envoltoria {
  const { taxa, amostras } = lerWav(readFileSync(wav));
  return envoltoriaRms(amostras, taxa);
}

function lerCortes(pasta: string, projeto: Projeto): ArquivoCortes {
  const arquivo = join(pasta, ARQUIVO_CORTES);
  if (!existsSync(arquivo)) {
    throw new ErroSeuEditor('cortes-ausente', `O projeto "${projeto.pasta}" ainda não tem ${ARQUIVO_CORTES}.`, {
      dica: `Rode \`seueditor cortes sugerir --projeto ${projeto.pasta}\`.`,
    });
  }
  try {
    const c = JSON.parse(readFileSync(arquivo, 'utf8')) as ArquivoCortes;
    if (c.versao !== VERSAO_CORTES || !Array.isArray(c.candidatos)) throw new Error('formato inesperado');
    return c;
  } catch (erro) {
    throw new ErroSeuEditor('cortes-invalido', `${arquivo} está corrompido.`, {
      dica: `Gere de novo com \`seueditor cortes sugerir --projeto ${projeto.pasta}\` (as decisões compatíveis são mantidas).`,
      cause: erro,
    });
  }
}

function lerCortesSeExiste(pasta: string): ArquivoCortes | null {
  try {
    const c = JSON.parse(readFileSync(join(pasta, ARQUIVO_CORTES), 'utf8')) as ArquivoCortes;
    return Array.isArray(c.candidatos) ? c : null;
  } catch {
    return null;
  }
}

const s = (x: number) => `${x.toFixed(2)} s`;

function linhaCandidato(c: Candidato): string {
  const dec = c.decisao ? `decidido: ${c.decisao.acao}` : `sugestão: ${c.sugestao}`;
  const txt = c.texto ? ` "${c.texto}"` : '';
  return `  ${c.id.padEnd(10)} ${c.tipo.padEnd(19)} ${c.clipe} ${c.inicio.toFixed(2)}–${c.fim.toFixed(2)}${txt} → ${dec}\n      ${c.motivo}`;
}

/** Monta (ou recalcula, com os parâmetros atuais) um candidato marcado pelo agente. */
function candidatoDoAgente(
  base: { id: string; tipo: TipoCandidato; pedido: Intervalo; motivo: string; decisao: Candidato['decisao']; manterPalavras?: true },
  t: TranscricaoClipe,
  a: AnaliseClipe,
  env: Envoltoria,
  p: ParametrosCortes,
): Candidato {
  const m = corteManual(a, env, p, base.pedido);
  const palavras = base.manterPalavras ? null : palavrasDentro(a, m.corte);
  return {
    id: base.id, tipo: base.tipo, clipe: a.clipe, inicio: base.pedido.inicio, fim: base.pedido.fim, corte: m.corte,
    texto: palavras ? t.palavras.slice(palavras[0], palavras[1] + 1).map((w) => w.texto).join(' ') : '',
    palavras, sugestao: 'cortar', motivo: base.motivo, semantico: true, bordasSeguras: m.seguro,
    decisao: base.decisao, origem: 'agente', pedido: base.pedido, niveisBordaDb: m.niveis,
    ...(base.manterPalavras ? { manterPalavras: true as const } : {}),
  };
}

// ------------------------------------------------------------------ sugerir

export type DadosSugerir = {
  projeto: string;
  arquivo: string;
  estilo: string;
  aprendizado: string | null;
  parametros: ArquivoCortes['parametros'];
  origemParametros: ArquivoCortes['origemParametros'];
  resumo: Record<string, { candidatos: number; sugeridosCortar: number }>;
  semanticos: Pick<Candidato, 'id' | 'tipo' | 'clipe' | 'inicio' | 'fim' | 'texto' | 'sugestao' | 'motivo' | 'decisao'>[];
  clipes: ArquivoCortes['clipes'][number]['observacoes'][];
};

const sugerir: Comando = {
  nome: 'sugerir',
  descricao: 'Propõe os cortes (silêncios, pausas dramáticas, tropeços, retakes) e grava cortes.json.',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'estilo', descricao: `Estilo (id ou caminho do .json). Padrão: ${ESTILO_PADRAO}.`, tipo: 'texto' },
    { nome: 'aprendizado', descricao: 'aprendizado.md a usar (padrão: o da pasta de trabalho).', tipo: 'texto' },
    { nome: 'sem-aprendizado', descricao: 'Ignora o aprendizado.md (só o estilo).' },
  ],
  async executar(ctx) {
    const { pasta, projeto } = projetoDoContexto(ctx);
    const refEstilo = typeof ctx.opcoes.estilo === 'string' ? ctx.opcoes.estilo : ESTILO_PADRAO;
    const { estilo } = carregarEstilo(refEstilo);
    const avisos: Mensagem[] = [];
    let ajustes = {};
    let caminhoApr: string | null = null;
    if (!ctx.opcoes['sem-aprendizado']) {
      const arq = typeof ctx.opcoes.aprendizado === 'string' ? resolve(ctx.opcoes.aprendizado) : caminhoAprendizado();
      if (typeof ctx.opcoes.aprendizado === 'string' && !existsSync(arq)) {
        throw new ErroSeuEditor('aprendizado-inexistente', `Não encontrei ${arq}.`);
      }
      const lido = lerAprendizado(arq);
      ajustes = lido.cortes;
      caminhoApr = lido.caminho;
      avisos.push(...lido.avisos);
    }
    const efetivos = mesclarCortes(estilo.cortes, ajustes);
    avisos.push(...efetivos.avisos);
    const p = efetivos.parametros;

    const anterior = lerCortesSeExiste(pasta);
    const brutos: ReturnType<typeof sugerirCortesClipe> = [];
    const manuais: Candidato[] = [];
    const clipes: ArquivoCortes['clipes'] = [];
    for (const clipe of clipesOrdenados(projeto)) {
      const t = lerTranscricaoClipe(pasta, projeto, clipe);
      const env = envoltoriaDe(await wavDoClipe(pasta, clipe));
      const a = analisarClipe(t, env);
      brutos.push(...sugerirCortesClipe(t, a, env, p));
      for (const c of anterior?.candidatos ?? []) {
        if (c.origem === 'agente' && c.clipe === clipe.id && c.pedido) manuais.push(candidatoDoAgente({ ...c, pedido: c.pedido }, t, a, env, p));
      }
      clipes.push({
        clipe: clipe.id,
        ordem: clipe.ordem,
        duracaoS: t.duracaoS,
        duracaoUtilS: a.duracaoUtilS,
        limiarDb: a.limiarDb,
        ilhas: a.ilhas,
        ruidos: a.ruidos,
        palavrasAncoradas: a.palavrasAncoradas.map((x) => [x.inicio, x.fim]),
        observacoes: resumoClipe(a, t.palavras),
      });
    }
    const ordem = new Map(clipes.map((c) => [c.clipe, c.ordem]));
    const anteriores = [...(anterior?.candidatos ?? []).filter((c) => c.origem !== 'agente'), ...(anterior?.decisoesGuardadas ?? [])];
    const candidatos = [...numerarCandidatos(brutos, ordem, anteriores), ...manuais].sort(
      (x, y) => (ordem.get(x.clipe) ?? 0) - (ordem.get(y.clipe) ?? 0) || x.inicio - y.inicio,
    );
    const decisoesGuardadas = decisoesNaoUsadas(anteriores, candidatos);
    const agora = new Date().toISOString();
    const arquivo: ArquivoCortes = {
      versao: VERSAO_CORTES,
      projeto: projeto.pasta,
      estilo: estilo.id,
      parametros: p,
      origemParametros: efetivos.origem,
      aprendizado: caminhoApr,
      fps: FPS_TIMELINE,
      clipes,
      candidatos,
      decisoesGuardadas,
      geradoEm: agora,
      atualizadoEm: agora,
    };
    const destino = join(pasta, ARQUIVO_CORTES);
    gravarJson(destino, arquivo);

    const resumo: DadosSugerir['resumo'] = {};
    for (const tipo of TIPOS_CANDIDATO) {
      const cs = candidatos.filter((c) => c.tipo === tipo);
      resumo[tipo] = { candidatos: cs.length, sugeridosCortar: cs.filter((c) => c.sugestao === 'cortar').length };
    }
    const semanticos = candidatos.filter((c) => c.semantico);
    const mantidas = candidatos.filter((c) => c.decisao).length;
    if (mantidas) {
      avisos.push({ codigo: 'decisoes-mantidas', mensagem: `${mantidas} decisão(ões) da sugestão anterior foram reaproveitadas.` });
    }
    if (decisoesGuardadas.length) {
      avisos.push({
        codigo: 'decisoes-guardadas',
        mensagem: `${decisoesGuardadas.length} decisão(ões) anterior(es) não têm candidato nesta sugestão; ficam guardadas e voltam se ele reaparecer.`,
        detalhes: { ids: decisoesGuardadas.map((d) => d.id) },
      });
    }
    const dados: DadosSugerir = {
      projeto: projeto.pasta,
      arquivo: destino,
      estilo: estilo.id,
      aprendizado: caminhoApr,
      parametros: p,
      origemParametros: efetivos.origem,
      resumo,
      semanticos: semanticos.map(({ id, tipo, clipe, inicio, fim, texto, sugestao, motivo, decisao }) => ({ id, tipo, clipe, inicio, fim, texto, sugestao, motivo, decisao })),
      clipes: clipes.map((c) => c.observacoes),
    };
    const linhas = [
      `Projeto: ${projeto.pasta} (estilo ${estilo.id}${caminhoApr ? ' + aprendizado.md' : ''})`,
      `Silêncio mínimo ${p.silencio_min_ms} ms, respiro ${p.respiro_ms} ms.`,
      ...TIPOS_CANDIDATO.map((t) => `  ${t}: ${resumo[t]!.candidatos} (sugeridos para cortar: ${resumo[t]!.sugeridosCortar})`),
      semanticos.length ? 'Para revisar (o script só propõe):' : 'Nenhum candidato semântico para revisar.',
      ...semanticos.map(linhaCandidato),
      `Gravado: ${destino}`,
      `Depois de revisar: seueditor cortes decidir --projeto ${projeto.pasta} --candidato <id> --acao cortar|manter`,
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};

// ------------------------------------------------------------------ decidir

type DecisaoEntrada = { candidato: string; acao: Acao; motivo?: string };

function validarAcao(v: unknown, onde: string): Acao {
  if (v === 'cortar' || v === 'manter') return v;
  throw new ErroUso('acao-invalida', `Ação inválida${onde}: "${String(v)}".`, { dica: 'Use cortar ou manter.' });
}

function lerArquivoDecisoes(caminho: string): DecisaoEntrada[] {
  let bruto: unknown;
  try {
    bruto = JSON.parse(readFileSync(resolve(caminho), 'utf8'));
  } catch (erro) {
    throw new ErroSeuEditor('decisoes-invalidas', `Não consegui ler ${caminho} como JSON.`, {
      dica: 'Formato: [{ "candidato": "rt-01-01", "acao": "cortar", "motivo": "..." }]',
      cause: erro,
    });
  }
  const lista = Array.isArray(bruto) ? bruto : (bruto as { decisoes?: unknown })?.decisoes;
  if (!Array.isArray(lista)) {
    throw new ErroSeuEditor('decisoes-invalidas', `${caminho} deve ser uma lista de decisões (ou { "decisoes": [...] }).`);
  }
  return lista.map((d, i) => {
    const x = d as Record<string, unknown>;
    if (typeof x.candidato !== 'string') throw new ErroSeuEditor('decisoes-invalidas', `Decisão ${i + 1} sem "candidato".`);
    return { candidato: x.candidato, acao: validarAcao(x.acao, ` na decisão ${i + 1}`), motivo: typeof x.motivo === 'string' ? x.motivo : undefined };
  });
}

const decidir: Comando = {
  nome: 'decidir',
  descricao: 'Grava a decisão do agente (cortar ou manter) sobre candidatos do cortes.json.',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'candidato', descricao: 'Id do candidato (ex.: rt-01-02).', tipo: 'texto' },
    { nome: 'acao', descricao: 'cortar ou manter.', tipo: 'texto' },
    { nome: 'motivo', descricao: 'Por que (fica registrado).', tipo: 'texto' },
    { nome: 'arquivo', descricao: 'JSON com várias decisões: [{ "candidato", "acao", "motivo" }].', tipo: 'texto' },
  ],
  executar(ctx) {
    const { pasta, projeto } = projetoDoContexto(ctx);
    let entradas: DecisaoEntrada[];
    if (typeof ctx.opcoes.arquivo === 'string') {
      if (ctx.opcoes.candidato !== undefined) throw new ErroUso('opcoes-conflitantes', 'Use --candidato ou --arquivo, não os dois.');
      entradas = lerArquivoDecisoes(ctx.opcoes.arquivo);
    } else {
      if (typeof ctx.opcoes.candidato !== 'string' || !ctx.opcoes.candidato.trim()) {
        throw new ErroUso('argumento-ausente', 'Informe --candidato <id> e --acao cortar|manter (ou --arquivo decisoes.json).');
      }
      entradas = [{
        candidato: ctx.opcoes.candidato.trim(),
        acao: validarAcao(ctx.opcoes.acao, ''),
        motivo: typeof ctx.opcoes.motivo === 'string' ? ctx.opcoes.motivo : undefined,
      }];
    }
    const cortes = lerCortes(pasta, projeto);
    const faltam = entradas.filter((e) => !cortes.candidatos.some((c) => c.id === e.candidato));
    if (faltam.length) {
      throw new ErroUso('candidato-inexistente', `Candidato(s) inexistente(s): ${faltam.map((f) => f.candidato).join(', ')}.`, {
        dica: 'Veja os ids em cortes.json (ou na saída de `cortes sugerir`).',
      });
    }
    const em = new Date().toISOString();
    for (const e of entradas) {
      const c = cortes.candidatos.find((x) => x.id === e.candidato)!;
      c.decisao = { acao: e.acao, em, ...(e.motivo ? { motivo: e.motivo } : {}) };
    }
    cortes.atualizadoEm = em;
    const destino = join(pasta, ARQUIVO_CORTES);
    gravarJson(destino, cortes);
    const pendentes = cortes.candidatos.filter((c) => c.semantico && !c.decisao).map((c) => c.id);
    return {
      dados: { projeto: projeto.pasta, arquivo: destino, decididos: entradas, pendentes },
      texto: [
        ...entradas.map((e) => `${e.candidato}: ${e.acao}${e.motivo ? ` (${e.motivo})` : ''}`),
        pendentes.length ? `Ainda sem decisão: ${pendentes.join(', ')}` : 'Todos os candidatos semânticos estão decididos.',
      ].join('\n'),
    };
  },
};

// ------------------------------------------------------------------ adicionar

function numero(v: unknown, nome: string): number {
  const x = typeof v === 'string' ? Number(v.replace(',', '.')) : NaN;
  if (!Number.isFinite(x) || x < 0) throw new ErroUso('argumento-invalido', `--${nome} deve ser um tempo em segundos (ex.: 9.9).`);
  return x;
}

const adicionar: Comando = {
  nome: 'adicionar',
  descricao: 'Marca um corte que o script não achou (ex.: retake apagado pelo whisper); as bordas são encaixadas na energia.',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'clipe', descricao: 'Clipe (ex.: clipe-01).', tipo: 'texto' },
    { nome: 'inicio', descricao: 'Início aproximado, em segundos do clipe original.', tipo: 'texto' },
    { nome: 'fim', descricao: 'Fim aproximado, em segundos do clipe original.', tipo: 'texto' },
    { nome: 'tipo', descricao: `Tipo do corte (padrão: retake): ${TIPOS_CANDIDATO.join(', ')}.`, tipo: 'texto' },
    { nome: 'motivo', descricao: 'Por que cortar (obrigatório; fica registrado).', tipo: 'texto' },
    { nome: 'manter-palavras', descricao: 'A fala cortada não está na transcrição: as palavras ancoradas no trecho ficam (foram ditas depois).' },
  ],
  async executar(ctx) {
    const { pasta, projeto } = projetoDoContexto(ctx);
    const idClipe = typeof ctx.opcoes.clipe === 'string' ? ctx.opcoes.clipe.trim() : '';
    const clipe = projeto.clipes.find((c) => c.id === idClipe);
    if (!clipe) {
      throw new ErroUso('clipe-inexistente', `O projeto "${projeto.pasta}" não tem o clipe "${idClipe}".`, {
        dica: `Clipes: ${projeto.clipes.map((c) => c.id).join(', ')}.`,
      });
    }
    const pedido = { inicio: numero(ctx.opcoes.inicio, 'inicio'), fim: numero(ctx.opcoes.fim, 'fim') };
    if (pedido.fim <= pedido.inicio) throw new ErroUso('argumento-invalido', '--fim deve ser maior que --inicio.');
    const tipo = (typeof ctx.opcoes.tipo === 'string' ? ctx.opcoes.tipo : 'retake') as TipoCandidato;
    if (!TIPOS_CANDIDATO.includes(tipo)) throw new ErroUso('argumento-invalido', `Tipo inválido: "${tipo}".`, { dica: `Use ${TIPOS_CANDIDATO.join(', ')}.` });
    const motivo = typeof ctx.opcoes.motivo === 'string' ? ctx.opcoes.motivo.trim() : '';
    if (!motivo) throw new ErroUso('argumento-ausente', 'Informe --motivo (por que cortar este trecho).');
    const cortes = lerCortes(pasta, projeto);
    const t = lerTranscricaoClipe(pasta, projeto, clipe);
    const env = envoltoriaDe(await wavDoClipe(pasta, clipe));
    const a = analisarClipe(t, env);
    const num = String(clipe.ordem).padStart(2, '0');
    const prefixo = `${PREFIXO_ID[tipo]}-${num}-m`;
    const seq = cortes.candidatos.filter((c) => c.id.startsWith(prefixo)).length + 1;
    const em = new Date().toISOString();
    const c = candidatoDoAgente({ id: `${prefixo}${seq}`, tipo, pedido, motivo, decisao: { acao: 'cortar', motivo, em }, ...(ctx.opcoes['manter-palavras'] ? { manterPalavras: true as const } : {}) }, t, a, env, cortes.parametros);
    const ordem = new Map(cortes.clipes.map((x) => [x.clipe, x.ordem]));
    cortes.candidatos = [...cortes.candidatos, c].sort((x, y) => (ordem.get(x.clipe) ?? 0) - (ordem.get(y.clipe) ?? 0) || x.inicio - y.inicio);
    cortes.atualizadoEm = em;
    const destino = join(pasta, ARQUIVO_CORTES);
    gravarJson(destino, cortes);
    const avisos: Mensagem[] = [];
    if (!c.bordasSeguras) {
      avisos.push({
        codigo: 'corte-em-fala',
        mensagem: `As bordas de ${c.id} não acharam pausa abaixo do limiar (${c.niveisBordaDb!.join(' e ')} dB; limiar ${a.limiarDb} dB): ficaram no vale de menor energia.`,
        dica: 'Confira com `seueditor cortes conferir` (re-transcrição perto da junção).',
      });
    }
    return {
      dados: { projeto: projeto.pasta, arquivo: destino, candidato: c },
      avisos,
      texto: `${c.id}: cortar ${clipe.id} ${c.corte.inicio.toFixed(3)}–${c.corte.fim.toFixed(3)} s (pedido ${pedido.inicio}–${pedido.fim})${c.texto ? ` "${c.texto}"` : ''}\nBordas: ${c.niveisBordaDb!.join(' / ')} dB (limiar ${a.limiarDb} dB)`,
    };
  },
};

// ------------------------------------------------------------------ timeline

export function gerarTimeline(pasta: string, projeto: Projeto): { tl: Timeline; cortes: ArquivoCortes; avisos: Mensagem[] } {
  const cortes = lerCortes(pasta, projeto);
  const avisos: Mensagem[] = [];
  const entrada = clipesOrdenados(projeto).map((clipe) => {
    const t = lerTranscricaoClipe(pasta, projeto, clipe);
    const c = cortes.clipes.find((x) => x.clipe === clipe.id);
    if (!c || c.palavrasAncoradas.length !== t.palavras.length || Date.parse(t.geradoEm) > Date.parse(cortes.geradoEm)) {
      throw new ErroSeuEditor('cortes-desatualizados', `O ${ARQUIVO_CORTES} não corresponde à transcrição atual de ${clipe.id}.`, {
        dica: `Rode \`seueditor cortes sugerir --projeto ${projeto.pasta}\` de novo (as decisões compatíveis são mantidas).`,
      });
    }
    return { clipe: clipe.id, ordem: clipe.ordem, duracaoS: c.duracaoS, duracaoUtilS: c.duracaoUtilS, palavras: t.palavras, palavrasAncoradas: c.palavrasAncoradas };
  });
  const tl = montarTimeline({ projeto: projeto.pasta, clipes: entrada, candidatos: cortes.candidatos, fps: cortes.fps });
  avisos.push(...avisosTimeline(tl, cortes.candidatos));
  return { tl, cortes, avisos };
}

const timeline: Comando = {
  nome: 'timeline',
  descricao: 'Aplica as decisões (ou as sugestões) e grava timeline.json: trechos, mapa de tempo e transcrição remapeada.',
  opcoes: [OPCAO_PROJETO],
  executar(ctx) {
    const { pasta, projeto } = projetoDoContexto(ctx);
    const { tl, avisos } = gerarTimeline(pasta, projeto);
    const destino = join(pasta, ARQUIVO_TIMELINE);
    gravarJson(destino, tl);
    const dados = {
      projeto: projeto.pasta,
      arquivo: destino,
      duracaoOriginalS: tl.duracaoOriginalS,
      duracaoS: tl.duracaoS,
      trechos: tl.trechos.length,
      clipes: tl.clipes.map((c) => ({ clipe: c.clipe, duracaoOriginalS: c.duracaoOriginalS, duracaoEditadaS: c.duracaoEditadaS, cortes: c.removidos.length })),
      contagem: tl.contagem,
      palavras: tl.transcricao.palavras.length,
      palavrasRemovidas: tl.transcricao.removidas.length,
      cortadasNoMeio: tl.transcricao.cortadasNoMeio.length,
      pendentes: tl.pendentes,
    };
    const linhas = [
      `Projeto: ${projeto.pasta}`,
      ...tl.clipes.map((c) => `  ${c.clipe}: ${s(c.duracaoOriginalS)} → ${s(c.duracaoEditadaS)} (${c.removidos.length} cortes)`),
      `Total: ${s(tl.duracaoOriginalS)} → ${s(tl.duracaoS)} em ${tl.trechos.length} trechos`,
      `Palavras: ${tl.transcricao.palavras.length} mantidas, ${tl.transcricao.removidas.length} removidas de propósito.`,
      `Gravado: ${destino}`,
    ];
    return { dados, avisos, texto: linhas.join('\n') };
  },
};

// ------------------------------------------------------------------ conferir

const conferir: Comando = {
  nome: 'conferir',
  descricao: 'Monta o áudio editado, confere as bordas de corte na energia e re-transcreve para comparar com a transcrição remapeada.',
  opcoes: [
    OPCAO_PROJETO,
    { nome: 'saida', descricao: 'Pasta do áudio editado e da re-transcrição (padrão: projetos/<p>/trabalho/cortes).', tipo: 'texto' },
    { nome: 'sem-transcrever', descricao: 'Só monta o áudio e confere as bordas (sem whisper).' },
  ],
  async executar(ctx) {
    const { pasta, projeto } = projetoDoContexto(ctx);
    const { tl, cortes, avisos } = gerarTimeline(pasta, projeto);
    const wavs = new Map<string, string>();
    const envs = new Map<string, { env: Envoltoria; limiarDb: number; duracaoUtilS: number }>();
    let idioma = 'auto';
    for (const clipe of clipesOrdenados(projeto)) {
      const wav = await wavDoClipe(pasta, clipe);
      wavs.set(clipe.id, wav);
      const c = cortes.clipes.find((x) => x.clipe === clipe.id)!;
      envs.set(clipe.id, { env: envoltoriaDe(wav), limiarDb: c.limiarDb, duracaoUtilS: c.duracaoUtilS });
      idioma = clipe.transcricao?.idioma ?? idioma;
    }
    const saida = typeof ctx.opcoes.saida === 'string' ? resolve(ctx.opcoes.saida) : join(pasta, 'trabalho', 'cortes');
    const r = await conferirTimeline(tl, { wavs, envs, saida, idioma, transcrever: !ctx.opcoes['sem-transcrever'] });
    // Tempos que a re-transcrição corrige (palavras do whisper amontoadas no mesmo instante): só avisa; `transcricao realinhar` grava.
    const desalinhadas = r.retranscricao
      ? realinharTimeline(tl, (c) => lerTranscricaoClipe(pasta, projeto, clipesOrdenados(projeto).find((x) => x.id === c)!).palavras, saida)
          .filter((x) => x.trocadas.length)
          .map((x) => ({ clipe: x.clipe, palavras: x.trocadas.length, maiorDesvioS: Math.max(...x.trocadas.map((t) => Math.round(Math.abs(t.para.inicio - t.de.inicio) * 1000) / 1000)) }))
      : [];
    gravarJson(join(saida, 'conferencia.json'), { ...r, desalinhadas });
    if (desalinhadas.length) {
      const n = desalinhadas.reduce((s, x) => s + x.palavras, 0);
      avisos.push({
        codigo: 'transcricao-desalinhada',
        mensagem: `${n} palavra(s) com tempo errado na transcrição (até ${Math.max(...desalinhadas.map((x) => x.maiorDesvioS)).toFixed(2)} s): a legenda sairia fora de sincronia.`,
        dica: `Rode \`seueditor transcricao realinhar --projeto ${projeto.pasta}\` e depois \`cortes sugerir\`, \`cortes timeline\` e \`cortes conferir\` (as decisões ficam).`,
        detalhes: { clipes: desalinhadas },
      });
    }
    if (r.bordas.falhas.length || r.juncoes.comFala.length) {
      avisos.push({
        codigo: 'borda-em-fala',
        mensagem: `${r.bordas.falhas.length} borda(s) de corte acima do limiar no original e ${r.juncoes.comFala.length} junção(ões) com nível de fala no áudio editado.`,
        detalhes: { bordas: r.bordas.falhas, juncoes: r.juncoes.comFala },
      });
    }
    const suspeitas = r.retranscricao?.diferencas.filter((d) => d.pertoDeJuncao && d.tipo !== 'sobrando') ?? [];
    if (suspeitas.length) {
      avisos.push({
        codigo: 'diferenca-perto-de-corte',
        mensagem: `${suspeitas.length} diferença(s) da re-transcrição perto de uma junção: ouça esses pontos.`,
        detalhes: { diferencas: suspeitas },
      });
    }
    const rt = r.retranscricao;
    const linhas = [
      `Áudio editado: ${r.audio} (${s(r.duracaoAudioS)}; timeline ${s(r.duracaoTimelineS)})`,
      `Bordas de corte em silêncio (±10 ms, original): ${r.bordas.ok}/${r.bordas.total}.`,
      `Junções do áudio editado (±30 ms): ${r.juncoes.ok}/${r.juncoes.total} abaixo do limiar` +
        (r.juncoes.falhas.length ? `; acima: ${r.juncoes.falhas.map((j) => `${j.t.toFixed(2)} s a ${j.nivelDb} dB (limiar ${j.limiarDb})`).join(', ')}` : '') +
        `; ${r.juncoes.comFala.length} com nível de fala.`,
      rt
        ? `Re-transcrição: ${rt.iguais}/${rt.esperadas} palavras iguais (${rt.obtidas} ouvidas), ${rt.diferencas.length} diferença(s), ${suspeitas.length} perto de junção; desvio mediano ${rt.desvioMedianoS} s.`
        : 'Re-transcrição: pulada (--sem-transcrever).',
      ...(desalinhadas.length ? [`Tempos errados na transcrição: ${desalinhadas.map((x) => `${x.clipe} ${x.palavras} palavra(s), até ${x.maiorDesvioS.toFixed(2)} s`).join('; ')}. Rode \`transcricao realinhar\`.`] : []),
      ...(rt?.diferencas ?? []).map((d) =>
        d.tipo === 'trocada'
          ? `  ${d.t.toFixed(2)} trocada: "${d.esperado}" → "${d.obtido}"${d.pertoDeJuncao ? ' (perto de junção)' : ''}`
          : d.tipo === 'faltando'
            ? `  ${d.t.toFixed(2)} faltando: "${d.esperado}"${d.pertoDeJuncao ? ' (perto de junção)' : ''}`
            : `  ${d.t.toFixed(2)} sobrando: "${d.obtido}"${d.original ? ` (original: ${d.original.clipe} ${d.original.t.toFixed(2)} s)` : ''}${d.pertoDeJuncao ? ' (perto de junção)' : ''}`,
      ),
      `Relatório: ${join(saida, 'conferencia.json')}`,
    ];
    return { dados: { projeto: projeto.pasta, saida, ...r, desalinhadas }, avisos, texto: linhas.join('\n') };
  },
};

export const cortes: Comando = {
  nome: 'cortes',
  descricao: 'Decupagem técnica: propõe, decide e aplica os cortes (timeline.json).',
  subcomandos: [sugerir, decidir, adicionar, timeline, conferir],
};
