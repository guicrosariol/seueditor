// `seueditor estilo validar|css|fontes`: contrato do estilo.json (T02).
//
//   estilo validar <arquivo-ou-id>
//   estilo css <estilo> [--perfil perfil.md] [--saida arquivo.css] [--url-fontes prefixo]
//   estilo fontes <estilo> [--perfil perfil.md]
//   estilo sugerir --texto <roteiro.txt|"texto"> [--perfil perfil.md]          (V20)
//   estilo regras <estilo> --texto <roteiro.txt|"texto"> [--perfil perfil.md]   (V20)
//
// <estilo> é um id (procurado em `<pasta>/estilos/` e depois nos estilos-base)
// ou o caminho de um .json.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import type { Comando, Contexto, Mensagem } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import {
  aplicarMarca,
  carregarEstilo,
  erroEstiloInvalido,
  gerarCss,
  lerJsonEstilo,
  listarEstilos,
  localizarEstilo,
  validarEstilo,
  variaveisCss,
  type Estilo,
  type FaceCss,
} from '../estilo.ts';
import { baixarFontes, facesEmCache, fontesDoEstilo, juntarPedidos, pastaCacheFontes } from '../fontes.ts';
import { lerPerfil, textoCredencial, type Marca } from '../perfil.ts';
import { credencialAusente, verificarRegras } from '../regras-nicho.ts';
import { sugerirEstilo } from '../escolha-estilo.ts';
import { pastaSeuEditor } from '../pastas.ts';

function exigirArg(ctx: Contexto, oque: string): string {
  const valor = ctx.args[0];
  if (!valor) {
    throw new ErroUso('argumento-ausente', `Informe ${oque}.`, {
      dica: `Rode \`seueditor ${ctx.caminho.join(' ')} --help\` para ver o uso.`,
    });
  }
  if (ctx.args.length > 1) {
    throw new ErroUso('argumentos-demais', `Informe só ${oque} (recebidos: ${ctx.args.join(' ')}).`);
  }
  return valor;
}

/** Estilo pronto para uso: lido, validado e com a marca do perfil (se houver). */
function estiloComPerfil(ctx: Contexto): {
  estilo: Estilo;
  marca: Marca | null;
  caminho: string;
  origem: string;
  perfil: string | null;
  avisos: Mensagem[];
} {
  const ref = exigirArg(ctx, 'o estilo (id ou caminho do .json)');
  const { estilo, caminho, origem } = carregarEstilo(ref);
  const perfilOpcao = ctx.opcoes.perfil;
  if (perfilOpcao === undefined) return { estilo, marca: null, caminho, origem, perfil: null, avisos: [] };
  const perfil = resolve(String(perfilOpcao));
  const lido = lerPerfil(perfil);
  const junto = aplicarMarca(estilo, lido.marca);
  return { estilo: junto.estilo, marca: junto.marca, caminho, origem, perfil, avisos: [...lido.avisos, ...junto.avisos] };
}

const OPCAO_PERFIL = {
  nome: 'perfil',
  descricao: 'perfil.md com a marca (cores, fontes e logo sobrescrevem as do estilo).',
  tipo: 'texto' as const,
};

const validar: Comando = {
  nome: 'validar',
  descricao: 'Valida um estilo.json contra o contrato e lista os problemas.',
  uso: '<arquivo-ou-id>',
  executar(ctx) {
    const ref = exigirArg(ctx, 'o arquivo do estilo');
    const { caminho, origem } = localizarEstilo(ref);
    const valor = lerJsonEstilo(caminho);
    const problemas = validarEstilo(valor);
    if (problemas.length) throw erroEstiloInvalido(caminho, problemas);
    const e = valor as Estilo;
    return {
      dados: { valido: true, caminho, origem, id: e.id, nome: e.nome, versao: e.versao, problemas: [] },
      texto: `O estilo "${e.nome}" (${e.id} v${e.versao}) é válido.\n${caminho}`,
    };
  },
};

const css: Comando = {
  nome: 'css',
  descricao: 'Gera o bloco :root { --cor-acento: ...; } com as variáveis que os blocos consomem.',
  uso: '<estilo>',
  opcoes: [
    OPCAO_PERFIL,
    { nome: 'saida', descricao: 'Grava o CSS neste arquivo (sem ela, o CSS vai para o stdout).', tipo: 'texto' },
    {
      nome: 'url-fontes',
      descricao: 'Prefixo (URL ou pasta relativa) para os .woff2 no @font-face. Padrão: file:// do cache.',
      tipo: 'texto',
    },
  ],
  executar(ctx) {
    const r = estiloComPerfil(ctx);
    const avisos = [...r.avisos];
    const cache = pastaCacheFontes();
    const { faces, faltando } = facesEmCache(fontesDoEstilo(r.estilo), cache);
    if (faltando.length) {
      avisos.push({
        codigo: 'fontes-fora-do-cache',
        mensagem: `Estas fontes ainda não estão no computador: ${faltando.map((f) => `${f.familia} (${f.pesos.join(', ')})`).join('; ')}. O CSS saiu sem o @font-face delas.`,
        dica: `Rode \`seueditor estilo fontes ${ctx.args[0]}${r.perfil ? ` --perfil "${r.perfil}"` : ''}\` e gere o CSS de novo.`,
      });
    }
    const prefixo = ctx.opcoes['url-fontes'];
    const opcoesCss: Parameters<typeof gerarCss>[1] = { marca: r.marca, faces };
    if (typeof prefixo === 'string') {
      const base = prefixo.endsWith('/') ? prefixo : prefixo + '/';
      opcoesCss.urlFonte = (f: FaceCss) => base + relative(cache, f.caminho).split('\\').join('/');
    }
    const texto = gerarCss(r.estilo, opcoesCss);
    let saida: string | null = null;
    if (typeof ctx.opcoes.saida === 'string') {
      saida = resolve(ctx.opcoes.saida);
      mkdirSync(dirname(saida), { recursive: true });
      writeFileSync(saida, texto);
    }
    const variaveis = Object.fromEntries(variaveisCss(r.estilo, r.marca).map((v) => [v.nome, v.valor]));
    return {
      dados: {
        estilo: r.estilo.id,
        caminho: r.caminho,
        origem: r.origem,
        perfil: r.perfil,
        saida,
        cacheFontes: cache,
        fontes: faces.map((f) => ({ familia: f.familia, peso: f.peso, caminho: f.caminho })),
        fontesFaltando: faltando,
        variaveis,
        css: texto,
        estiloFinal: r.estilo,
        marca: r.marca,
      },
      avisos,
      texto: saida ? `CSS do estilo ${r.estilo.id} gravado em ${saida}.` : texto,
    };
  },
};

const fontes: Comando = {
  nome: 'fontes',
  descricao: 'Baixa do Google Fonts (uma vez) as fontes do estilo e da marca, ou de todos os estilos com --todos, para o render funcionar offline.',
  uso: '<estilo> | --todos',
  opcoes: [OPCAO_PERFIL, { nome: 'todos', descricao: 'As fontes de todos os estilos (o instalador usa esta forma).', tipo: 'booleano' }],
  async executar(ctx) {
    if (ctx.opcoes.todos === true) {
      const pedidos = juntarPedidos(listarEstilos().map((x) => fontesDoEstilo(carregarEstilo(x.id).estilo)));
      const resultado = await baixarFontes(pedidos, { pasta: pastaCacheFontes() });
      const baixadas = resultado.familias.filter((f) => f.estado === 'baixada').length;
      return {
        dados: { estilo: null, perfil: null, ...resultado },
        avisos: [],
        texto: `Fontes de todos os estilos: ${resultado.familias.length} famílias (${baixadas} baixadas agora). Cache: ${resultado.cache}`,
      };
    }
    const r = estiloComPerfil(ctx);
    const pedidos = fontesDoEstilo(r.estilo);
    const resultado = await baixarFontes(pedidos, { pasta: pastaCacheFontes() });
    const linhas = resultado.familias.map((f) => {
      const estado = f.estado === 'baixada' ? `baixada (${(f.bytesBaixados / 1024).toFixed(0)} KB)` : 'já estava no computador';
      return `- ${f.familia} ${f.pesos.join(', ')}: ${estado}; licença ${f.licenca}`;
    });
    return {
      dados: { estilo: r.estilo.id, perfil: r.perfil, ...resultado },
      avisos: r.avisos,
      texto: [`Fontes do estilo ${r.estilo.id}:`, ...linhas, `Cache: ${resultado.cache}`].join('\n'),
    };
  },
};

const regras: Comando = {
  nome: 'regras',
  descricao: 'Confere um roteiro (ou a fala) contra as regras de nicho do estilo (V20): termos que a norma do conselho desaconselha e a credencial exigida. Só avisa; a decisão é do criador.',
  uso: '<estilo>',
  opcoes: [
    { nome: 'texto', descricao: 'O roteiro: caminho de um arquivo de texto ou o próprio texto entre aspas.', tipo: 'texto' },
    OPCAO_PERFIL,
  ],
  executar(ctx) {
    const ref = exigirArg(ctx, 'o estilo (id ou caminho do .json)');
    const { estilo: e } = carregarEstilo(ref);
    const texto = textoDaOpcao(ctx);
    const rc = e.regras_conteudo;
    const ocorrencias = verificarRegras(rc, texto.split(/\s+/).filter(Boolean));
    // Credencial: o perfil passado, ou o perfil.md padrão.
    const padrao = join(pastaSeuEditor(), 'perfil.md');
    const pedidoPerfil = typeof ctx.opcoes.perfil === 'string' ? resolve(ctx.opcoes.perfil) : null;
    const arqPerfil = pedidoPerfil ? (existsSync(pedidoPerfil) ? pedidoPerfil : null) : existsSync(padrao) ? padrao : null;
    const credencial = arqPerfil ? lerPerfil(arqPerfil).marca.credencial : undefined;
    const falta = credencialAusente(rc, credencial);
    const avisos: Mensagem[] = ocorrencias.map((o) => ({ codigo: o.codigo, mensagem: o.mensagem, dica: 'Só um aviso: reescreva o trecho se fizer sentido para você.' }));
    if (falta) avisos.push({ codigo: 'credencial-ausente', mensagem: falta, dica: 'Preencha `conselho` e `registro` na seção Marca do perfil.md.' });
    const linhas = !rc
      ? [`O estilo ${e.id} não tem regras de nicho.`]
      : [
          `Regras de nicho do estilo ${e.id}${rc.norma ? ` (${rc.norma})` : ''}: ${ocorrencias.length ? `${ocorrencias.length} trecho(s) para revisar` : 'nada a revisar no roteiro'}.`,
          ...ocorrencias.map((o) => `- [${o.regra}] ${o.mensagem}`),
          ...(rc.exigidos?.includes('credencial') ? [falta ? `- Credencial: ${falta}` : `- Credencial: ${textoCredencial(credencial)}`] : []),
          ...(rc.aviso_padrao ? [`- Aviso padrão no fim do vídeo: "${rc.aviso_padrao}"`] : []),
        ];
    return {
      dados: { estilo: e.id, regras: rc ?? null, ocorrencias, credencial: credencial ?? null, credencialAusente: falta, perfil: arqPerfil },
      avisos,
      texto: linhas.join('\n'),
    };
  },
};

/** Texto de --texto: o conteúdo do arquivo, se for um caminho, ou o próprio texto. */
function textoDaOpcao(ctx: Contexto): string {
  const bruto = ctx.opcoes.texto;
  if (typeof bruto !== 'string' || !bruto.trim()) throw new ErroUso('opcao-ausente', 'Informe o roteiro com --texto (um arquivo ou o texto entre aspas).');
  return existsSync(resolve(bruto)) ? readFileSync(resolve(bruto), 'utf8') : bruto;
}

const sugerir: Comando = {
  nome: 'sugerir',
  descricao: 'Sugere UM estilo (e no máximo uma alternativa) para o roteiro, pelo nicho do perfil.md e pelas palavras do texto (V20). Confirme com a árvore de references/sistema-de-estilos.md.',
  opcoes: [
    { nome: 'texto', descricao: 'O roteiro: caminho de um arquivo de texto ou o próprio texto entre aspas.', tipo: 'texto' },
    OPCAO_PERFIL,
  ],
  executar(ctx) {
    const roteiro = textoDaOpcao(ctx);
    const padrao = join(pastaSeuEditor(), 'perfil.md');
    // Perfil que ainda não existe (o criador não fez a entrevista da marca) não é erro: sugere só pelo roteiro.
    const pedido = typeof ctx.opcoes.perfil === 'string' ? resolve(ctx.opcoes.perfil) : null;
    const arqPerfil = pedido ? (existsSync(pedido) ? pedido : null) : existsSync(padrao) ? padrao : null;
    const avisos: Mensagem[] = pedido && !arqPerfil ? [{ codigo: 'perfil-ausente', mensagem: `Não achei o perfil em ${pedido}: sugeri só pelo roteiro.`, dica: 'Sem problema: a entrevista da marca (skill seueditor-instalar) cria o perfil.md quando o criador quiser.' }] : [];
    const nichoPerfil = arqPerfil ? (lerPerfil(arqPerfil).marca.nicho ?? null) : null;
    const estilos = listarEstilos().flatMap(({ id }) => {
      try {
        const e = lerJsonEstilo(localizarEstilo(id).caminho) as Partial<Estilo>;
        if (validarEstilo(e).length) return [];
        return [{ id, nome: e.nome ?? id, nichos: Array.isArray(e.nichos) ? e.nichos : [] }];
      } catch {
        return [];
      }
    });
    const sugestoes = sugerirEstilo({ roteiro, nichoPerfil, estilos });
    return {
      dados: { sugestoes, nichoPerfil, perfil: arqPerfil },
      avisos,
      texto: sugestoes.map((x, i) => `${i === 0 ? 'Sugestão' : 'Alternativa'}: ${x.nome} (${x.id}): ${x.motivo}.`).join('\n'),
    };
  },
};

const listar: Comando = {
  nome: 'listar',
  descricao: 'Lista os estilos disponíveis (os do usuário e os do pacote), com nome, descrição e quando usar.',
  executar() {
    const estilos = listarEstilos().map(({ id, origem }) => {
      const { caminho } = localizarEstilo(id);
      try {
        const e = lerJsonEstilo(caminho) as Partial<Estilo>;
        const problemas = validarEstilo(e);
        const quandoUsar = typeof e.quando_usar === 'string' ? e.quando_usar : '';
        const nichos = Array.isArray(e.nichos) ? e.nichos : [];
        return { id, origem, nome: e.nome ?? id, descricao: e.descricao ?? '', quandoUsar, nichos, valido: problemas.length === 0, caminho };
      } catch {
        return { id, origem, nome: id, descricao: '', quandoUsar: '', nichos: [] as string[], valido: false, caminho };
      }
    });
    return {
      dados: { estilos },
      texto: estilos
        .map(
          (e) =>
            `- ${e.nome} (${e.id}, ${e.origem === 'usuario' ? 'seu' : 'do pacote'})${e.valido ? '' : ' [inválido]'}: ${e.descricao}` +
            (e.quandoUsar ? `\n  Quando usar: ${e.quandoUsar}` : '') +
            (e.nichos.length ? `\n  Nichos: ${e.nichos.join(', ')}` : ''),
        )
        .join('\n'),
    };
  },
};

export const estilo: Comando = {
  nome: 'estilo',
  descricao: 'Estilos: listar, sugerir para um roteiro, validar o estilo.json, gerar as variáveis CSS, baixar as fontes e conferir as regras de nicho.',
  subcomandos: [listar, sugerir, validar, css, fontes, regras],
};
