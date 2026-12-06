// `seueditor aprendizado listar|gravar|esquecer` (T19; planejamento, seção 7).
//
//   aprendizado listar   [--estilo <id>] [--arquivo <md>]
//   aprendizado gravar   --secao cortes|audio|legenda|visual --chave <k> (--valor <v> | --delta <n>) [--motivo <texto>]
//   aprendizado gravar   --secao <s> --nota "<preferência em texto livre>"
//   aprendizado esquecer <id>            (id de `listar`, ex.: audio/musica.volume_fala_db, visual/nota-1)
//
// O arquivo é o `aprendizado.md` da pasta de trabalho (ou `--arquivo`). A
// gravação é atômica e mexe só na linha do item: o resto do arquivo (prosa,
// outras seções) fica como está. `--delta` soma ao valor efetivo atual
// (aprendizado, ou o estilo quando o aprendizado ainda não tem a chave).

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { Comando, Contexto } from '../cli.ts';
import { ErroSeuEditor, ErroUso } from '../erros.ts';
import {
  CHAVES_CORTES,
  CHAVES_ESTILO,
  PAUSA_DRAMATICA_MAX_PADRAO_MS,
  SECOES_APRENDIZADO,
  TITULOS_SECAO,
  aplicarAprendizado,
  caminhoAprendizado,
  esquecerItemTexto,
  gravarAjusteTexto,
  gravarAprendizado,
  gravarNotaTexto,
  interpretarValor,
  lerAprendizadoTexto,
  mesclarCortes,
  valorDoEstilo,
  type SecaoAprendizado,
  type ValorAprendizado,
} from '../aprendizado.ts';
import { carregarEstilo, ESTILO_PADRAO, type Estilo } from '../estilo.ts';
import { pastaSeuEditor } from '../pastas.ts';
import { lerPerfil } from '../perfil.ts';

const OPCAO_ARQUIVO = { nome: 'arquivo', descricao: 'aprendizado.md a usar (padrão: o da pasta Seu Editor).', tipo: 'texto' as const };
const OPCAO_ESTILO = { nome: 'estilo', descricao: 'Estilo de referência (padrão: o do perfil.md, ou dinamico-creator).', tipo: 'texto' as const };

function arquivoDoContexto(ctx: Contexto): string {
  return typeof ctx.opcoes.arquivo === 'string' && ctx.opcoes.arquivo.trim() ? resolve(ctx.opcoes.arquivo) : caminhoAprendizado();
}

function lerTexto(arquivo: string): string {
  return existsSync(arquivo) ? readFileSync(arquivo, 'utf8') : '';
}

/** Estilo de referência: `--estilo`, o do perfil.md, ou o padrão. */
function estiloDeReferencia(ctx: Contexto): Estilo {
  let ref = typeof ctx.opcoes.estilo === 'string' && ctx.opcoes.estilo.trim() ? ctx.opcoes.estilo.trim() : undefined;
  if (!ref) {
    const perfil = join(pastaSeuEditor(), 'perfil.md');
    try {
      ref = existsSync(perfil) ? lerPerfil(perfil).marca.estilo : undefined;
    } catch {
      ref = undefined;
    }
  }
  return carregarEstilo(ref ?? ESTILO_PADRAO).estilo;
}

function secaoDoContexto(ctx: Contexto): SecaoAprendizado {
  const bruto = typeof ctx.opcoes.secao === 'string' ? ctx.opcoes.secao.trim().toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '') : '';
  if (!bruto) throw new ErroUso('argumento-ausente', 'Informe a seção com --secao cortes|audio|legenda|visual.');
  if (!(SECOES_APRENDIZADO as readonly string[]).includes(bruto)) {
    throw new ErroUso('secao-invalida', `Seção desconhecida: "${ctx.opcoes.secao}".`, { dica: `Use uma de: ${SECOES_APRENDIZADO.join(', ')}.` });
  }
  return bruto as SecaoAprendizado;
}

/** Valores efetivos (estilo + aprendizado) de cada chave conhecida. */
function efetivos(estilo: Estilo, texto: string): Record<string, unknown> {
  const lido = lerAprendizadoTexto(texto);
  const { estilo: final } = aplicarAprendizado(estilo, lido.estilo);
  const { parametros } = mesclarCortes(estilo.cortes, lido.cortes);
  const saida: Record<string, unknown> = {};
  for (const k of Object.keys(CHAVES_CORTES)) saida[`cortes/${k}`] = (parametros as Record<string, unknown>)[k];
  for (const secao of ['audio', 'legenda', 'visual'] as const) {
    for (const k of Object.keys(CHAVES_ESTILO[secao])) saida[`${secao}/${k}`] = valorDoEstilo(final, secao, k);
  }
  return saida;
}

const hoje = () => new Date().toISOString().slice(0, 10);

// ------------------------------------------------------------------ listar

const listar: Comando = {
  nome: 'listar',
  descricao: 'Lista as preferências aprendidas (ajustes e notas), com o id de cada uma e os valores efetivos.',
  opcoes: [OPCAO_ARQUIVO, OPCAO_ESTILO],
  executar(ctx) {
    const arquivo = arquivoDoContexto(ctx);
    const texto = lerTexto(arquivo);
    const lido = lerAprendizadoTexto(texto, arquivo);
    const estilo = estiloDeReferencia(ctx);
    const ef = efetivos(estilo, texto);
    const itens = lido.itens.map((i) => ({ ...i, ...(i.tipo === 'ajuste' ? { efetivo: ef[i.id] } : {}) }));
    const linhas = itens.length
      ? itens.map((i) => `${i.id}: ${i.tipo === 'nota' ? i.valor : `${i.valor}${i.comentario ? `  (${i.comentario})` : ''}`}`)
      : ['Nenhuma preferência aprendida ainda.'];
    return {
      dados: { arquivo, existe: existsSync(arquivo), estilo: estilo.id, itens, efetivos: ef },
      avisos: lido.avisos,
      texto: [`Aprendizado: ${arquivo}`, ...linhas].join('\n'),
    };
  },
};

// ------------------------------------------------------------------ gravar

const gravar: Comando = {
  nome: 'gravar',
  descricao: 'Grava uma preferência no aprendizado.md: um ajuste (--chave com --valor ou --delta) ou uma nota em texto livre (--nota).',
  opcoes: [
    { nome: 'secao', descricao: 'cortes, audio, legenda ou visual.', tipo: 'texto' },
    { nome: 'chave', descricao: 'Chave do ajuste (ex.: musica.volume_fala_db).', tipo: 'texto' },
    { nome: 'valor', descricao: 'Valor novo (número, sim/não ou opção).', tipo: 'texto' },
    { nome: 'delta', descricao: 'Soma ao valor efetivo atual (ex.: -4).', tipo: 'texto' },
    { nome: 'nota', descricao: 'Preferência em texto livre (o agente lê e segue; a máquina não aplica).', tipo: 'texto' },
    { nome: 'motivo', descricao: 'Por que (vai como comentário, com a data).', tipo: 'texto' },
    OPCAO_ARQUIVO,
    OPCAO_ESTILO,
  ],
  executar(ctx) {
    const arquivo = arquivoDoContexto(ctx);
    const secao = secaoDoContexto(ctx);
    const texto = lerTexto(arquivo);
    const motivo = typeof ctx.opcoes.motivo === 'string' && ctx.opcoes.motivo.trim() ? `${ctx.opcoes.motivo.trim()} (${hoje()})` : `(${hoje()})`;

    if (typeof ctx.opcoes.nota === 'string') {
      if (ctx.opcoes.chave !== undefined || ctx.opcoes.valor !== undefined || ctx.opcoes.delta !== undefined) {
        throw new ErroUso('opcoes-conflitantes', 'Use --nota sozinha, ou --chave com --valor/--delta.');
      }
      const nota = ctx.opcoes.nota.trim();
      if (!nota) throw new ErroUso('nota-vazia', 'A nota está vazia.');
      const novo = gravarNotaTexto(texto, secao, nota);
      gravarAprendizado(arquivo, novo);
      const item = lerAprendizadoTexto(novo).itens.filter((i) => i.secao === secao && i.tipo === 'nota').find((i) => String(i.valor).startsWith(nota.slice(0, 20)));
      return { dados: { arquivo, item: item ?? null, mudou: novo !== texto }, texto: `Anotado em ${TITULOS_SECAO[secao]}: ${nota}` };
    }

    const chave = typeof ctx.opcoes.chave === 'string' ? ctx.opcoes.chave.trim() : '';
    if (!chave) throw new ErroUso('argumento-ausente', 'Informe --chave (ou --nota).');
    const temValor = typeof ctx.opcoes.valor === 'string';
    const temDelta = typeof ctx.opcoes.delta === 'string';
    if (temValor === temDelta) throw new ErroUso('argumento-ausente', 'Informe --valor ou --delta (um dos dois).');

    const estilo = estiloDeReferencia(ctx);
    const atual = efetivos(estilo, texto);
    const id = `${secao}/${chave}`;
    let tipo: 'numero' | 'inteiro' | 'bool' | 'texto';
    if (secao === 'cortes') {
      const faixa = (CHAVES_CORTES as Record<string, { tipo: string }>)[chave];
      if (!faixa) throw new ErroUso('chave-desconhecida', `"${chave}" não é um ajuste de Cortes.`, { dica: `Chaves: ${Object.keys(CHAVES_CORTES).join(', ')}.` });
      tipo = faixa.tipo === 'bool' ? 'bool' : 'inteiro';
    } else {
      const def = CHAVES_ESTILO[secao][chave];
      if (!def) throw new ErroUso('chave-desconhecida', `"${chave}" não é um ajuste de ${TITULOS_SECAO[secao]}.`, { dica: `Chaves: ${Object.keys(CHAVES_ESTILO[secao]).join(', ')}.` });
      tipo = def.tipo;
    }

    const anterior = atual[id] ?? (chave === 'pausa_dramatica_max_ms' ? PAUSA_DRAMATICA_MAX_PADRAO_MS : undefined);
    let valor: ValorAprendizado | null;
    if (temDelta) {
      const d = interpretarValor(ctx.opcoes.delta as string, 'numero');
      if (typeof d !== 'number' || (tipo !== 'numero' && tipo !== 'inteiro') || typeof anterior !== 'number') {
        throw new ErroUso('delta-invalido', `--delta só vale para chaves numéricas, com um número (ex.: --delta -4).`);
      }
      const soma = anterior + d;
      valor = tipo === 'inteiro' ? Math.round(soma) : Math.round(soma * 10) / 10;
    } else {
      valor = interpretarValor(ctx.opcoes.valor as string, tipo);
      if (valor === null) throw new ErroUso('valor-invalido', `Valor inválido para ${chave}: "${ctx.opcoes.valor}".`);
    }

    const novo = gravarAjusteTexto(texto, secao, chave, valor, motivo);
    // Confere o arquivo novo: o valor tem de ser aceito pelo estilo (ou pelas faixas de cortes).
    const conferido = lerAprendizadoTexto(novo, arquivo);
    const problema =
      secao === 'cortes'
        ? conferido.avisos.find((a) => a.mensagem.includes(`"${chave}"`))
        : aplicarAprendizado(estilo, conferido.estilo).avisos.find((a) => a.mensagem.includes(`"${chave}:`));
    if (problema || (secao === 'cortes' && (conferido.cortes as Record<string, unknown>)[chave] === undefined)) {
      throw new ErroSeuEditor('valor-invalido', `O valor ${String(valor)} não vale para ${chave}: ${problema?.mensagem ?? 'fora da faixa.'}`, {
        dica: problema?.dica,
        detalhes: { chave, valor, anterior },
      });
    }
    gravarAprendizado(arquivo, novo);
    const depois = efetivos(estilo, novo);
    return {
      dados: { arquivo, id, secao, chave, valor, anterior: anterior ?? null, efetivo: depois[id], estilo: estilo.id },
      texto: `Gravado em ${TITULOS_SECAO[secao]}: ${chave} ${String(anterior)} → ${String(valor)} (${arquivo})`,
    };
  },
};

// ------------------------------------------------------------------ esquecer

const esquecer: Comando = {
  nome: 'esquecer',
  descricao: 'Apaga uma preferência do aprendizado.md pelo id de `aprendizado listar` (ex.: audio/musica.volume_fala_db, visual/nota-1).',
  uso: '<id>',
  opcoes: [{ nome: 'id', descricao: 'Id do item (alternativa ao argumento).', tipo: 'texto' }, OPCAO_ARQUIVO],
  executar(ctx) {
    const id = (typeof ctx.opcoes.id === 'string' ? ctx.opcoes.id : ctx.args[0] ?? '').trim();
    if (!id) throw new ErroUso('argumento-ausente', 'Informe o id do item (veja `seueditor aprendizado listar`).');
    const arquivo = arquivoDoContexto(ctx);
    const texto = lerTexto(arquivo);
    const { texto: novo, removido } = esquecerItemTexto(texto, id);
    if (!removido) {
      throw new ErroSeuEditor('item-inexistente', `Não há "${id}" no aprendizado.`, {
        dica: 'Rode `seueditor aprendizado listar` para ver os ids.',
        detalhes: { ids: lerAprendizadoTexto(texto).itens.map((i) => i.id) },
      });
    }
    gravarAprendizado(arquivo, novo);
    return {
      dados: { arquivo, removido },
      texto: `Esquecido: ${id} (${removido.tipo === 'nota' ? removido.valor : `${removido.chave}: ${removido.valor}`})`,
    };
  },
};

export const aprendizado: Comando = {
  nome: 'aprendizado',
  descricao: 'Preferências aprendidas nos ajustes (aprendizado.md): listar, gravar e esquecer.',
  subcomandos: [listar, gravar, esquecer],
};
