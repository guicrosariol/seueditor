// Núcleo da CLI `seueditor`: registro de subcomandos, análise de argumentos,
// envelope `--json` e saída legível em PT-BR.
//
// Para criar um subcomando, escreva um módulo em `comandos/` que exporte um
// `Comando` e adicione-o à lista em `comandos/index.ts`. Grupos (ex.: `motor`,
// com `motor verificar`) são comandos com `subcomandos` e sem `executar`.

import {
  ErroSeuEditor,
  ErroUso,
  SAIDA_ERRO,
  SAIDA_OK,
  SAIDA_USO,
  type CodigoSaida,
} from './erros.ts';

// ---------------------------------------------------------------- envelope

export type Mensagem = {
  codigo: string;
  mensagem: string;
  dica?: string;
  detalhes?: Record<string, unknown>;
};

/** Formato único de toda saída `--json`. */
export type Envelope<T = unknown> = {
  ok: boolean;
  dados: T | null;
  erros: Mensagem[];
  avisos: Mensagem[];
};

// ---------------------------------------------------------------- comandos

export type DefinicaoOpcao = {
  /** Nome sem os traços: `saida` vira `--saida`. */
  nome: string;
  descricao: string;
  /** `booleano` (padrão) não recebe valor; `texto` recebe `--nome valor` ou `--nome=valor`. */
  tipo?: 'booleano' | 'texto';
};

export type Contexto = {
  /** Argumentos posicionais depois do nome do subcomando. */
  args: string[];
  /** Opções declaradas em `Comando.opcoes`. */
  opcoes: Record<string, string | boolean>;
  json: boolean;
  /** Caminho completo do subcomando (ex.: `['motor', 'verificar']`). */
  caminho: string[];
};

export type Resultado<T = unknown> = {
  dados: T;
  avisos?: Mensagem[];
  /** Texto legível em PT-BR, usado quando não há `--json`. Padrão: JSON indentado de `dados`. */
  texto?: string;
};

export type Comando = {
  nome: string;
  descricao: string;
  /** Linha de uso dos argumentos posicionais (ex.: `<arquivo>`). */
  uso?: string;
  opcoes?: DefinicaoOpcao[];
  subcomandos?: Comando[];
  executar?: (ctx: Contexto) => Resultado | Promise<Resultado>;
};

export type Saida = {
  stdout: (texto: string) => void;
  stderr: (texto: string) => void;
};

const saidaPadrao: Saida = {
  stdout: (t) => process.stdout.write(t),
  stderr: (t) => process.stderr.write(t),
};

const NOME_PROGRAMA = 'seueditor';

// ---------------------------------------------------------------- execução

/**
 * Executa a CLI com os argumentos dados e devolve o código de saída
 * (0 ok, 1 erro de execução, 2 uso inválido). Não chama `process.exit`.
 */
export async function executarCli(
  argv: string[],
  comandos: Comando[],
  saida: Saida = saidaPadrao,
): Promise<CodigoSaida> {
  const json = argv.includes('--json');
  const ajuda = argv.includes('--help') || argv.includes('-h');
  const resto = argv.filter((a) => a !== '--json' && a !== '--help' && a !== '-h');

  // Localiza o subcomando descendo pelos grupos.
  const caminho: string[] = [];
  let atual: Comando | undefined;
  let lista = comandos;
  let i = 0;
  while (i < resto.length) {
    const token = resto[i]!;
    if (token.startsWith('-')) break;
    const achado = lista.find((c) => c.nome === token);
    if (!achado) {
      if (atual?.executar) break; // é argumento posicional do comando atual
      const onde = caminho.length ? `${NOME_PROGRAMA} ${caminho.join(' ')}` : NOME_PROGRAMA;
      return falhar(
        new ErroUso('comando-desconhecido', `Subcomando desconhecido: "${token}".`, {
          dica: `Rode \`${onde} --help\` para ver os subcomandos disponíveis.`,
          detalhes: { comando: [...caminho, token].join(' ') },
        }),
        json,
        saida,
      );
    }
    atual = achado;
    caminho.push(token);
    lista = achado.subcomandos ?? [];
    i++;
  }

  if (ajuda || !atual || !atual.executar) {
    const dados = descreverAjuda(atual, caminho, atual ? (atual.subcomandos ?? []) : comandos);
    if (ajuda) return sucesso({ dados, texto: textoAjuda(dados) }, json, saida);
    // Sem subcomando (ou grupo sem subcomando): uso inválido, mas mostra a ajuda.
    const erro = new ErroUso(
      'comando-ausente',
      atual ? `Informe um subcomando de "${caminho.join(' ')}".` : 'Informe um subcomando.',
      { dica: `Rode \`${[NOME_PROGRAMA, ...caminho].join(' ')} --help\` para ver as opções.` },
    );
    if (!json) saida.stderr(textoAjuda(dados) + '\n');
    return falhar(erro, json, saida);
  }

  try {
    const { args, opcoes } = analisarArgumentos(resto.slice(i), atual.opcoes ?? [], caminho);
    const resultado = await atual.executar({ args, opcoes, json, caminho });
    return sucesso(resultado, json, saida);
  } catch (erro) {
    return falhar(erro, json, saida);
  }
}

function analisarArgumentos(
  tokens: string[],
  definicoes: DefinicaoOpcao[],
  caminho: string[],
): { args: string[]; opcoes: Record<string, string | boolean> } {
  const args: string[] = [];
  const opcoes: Record<string, string | boolean> = {};
  const dica = `Rode \`${[NOME_PROGRAMA, ...caminho].join(' ')} --help\` para ver as opções.`;
  for (let i = 0; i < tokens.length; i++) {
    const token = tokens[i]!;
    if (token === '--') {
      args.push(...tokens.slice(i + 1));
      break;
    }
    if (!token.startsWith('--')) {
      args.push(token);
      continue;
    }
    const [nome, valorInline] = dividirOpcao(token.slice(2));
    const def = definicoes.find((d) => d.nome === nome);
    if (!def) {
      throw new ErroUso('opcao-desconhecida', `Opção desconhecida: "--${nome}".`, { dica });
    }
    if ((def.tipo ?? 'booleano') === 'booleano') {
      if (valorInline !== undefined) {
        throw new ErroUso('opcao-invalida', `A opção "--${nome}" não recebe valor.`, { dica });
      }
      opcoes[nome] = true;
    } else {
      const valor = valorInline ?? tokens[++i];
      if (valor === undefined) {
        throw new ErroUso('opcao-sem-valor', `A opção "--${nome}" precisa de um valor.`, { dica });
      }
      opcoes[nome] = valor;
    }
  }
  return { args, opcoes };
}

function dividirOpcao(texto: string): [string, string | undefined] {
  const igual = texto.indexOf('=');
  return igual === -1 ? [texto, undefined] : [texto.slice(0, igual), texto.slice(igual + 1)];
}

// ---------------------------------------------------------------- saída

function sucesso(resultado: Resultado, json: boolean, saida: Saida): CodigoSaida {
  const avisos = resultado.avisos ?? [];
  if (json) {
    escreverEnvelope({ ok: true, dados: resultado.dados ?? null, erros: [], avisos }, saida);
  } else {
    const texto = resultado.texto ?? JSON.stringify(resultado.dados, null, 2);
    saida.stdout(texto.endsWith('\n') ? texto : texto + '\n');
    for (const aviso of avisos) saida.stderr(formatarMensagem('Aviso', aviso));
  }
  return SAIDA_OK;
}

function falhar(erro: unknown, json: boolean, saida: Saida): CodigoSaida {
  const mensagem = paraMensagem(erro);
  const codigo = erro instanceof ErroSeuEditor ? erro.saida : SAIDA_ERRO;
  if (json) {
    const dados = erro instanceof ErroSeuEditor && erro.dados !== undefined ? erro.dados : null;
    escreverEnvelope({ ok: false, dados, erros: [mensagem], avisos: [] }, saida);
  } else {
    saida.stderr(formatarMensagem('Erro', mensagem));
  }
  return codigo;
}

/** Converte qualquer erro num item de `erros` do envelope. */
export function paraMensagem(erro: unknown): Mensagem {
  if (erro instanceof ErroSeuEditor) {
    const m: Mensagem = { codigo: erro.codigo, mensagem: erro.message };
    if (erro.dica) m.dica = erro.dica;
    if (erro.detalhes) m.detalhes = erro.detalhes;
    return m;
  }
  const texto = erro instanceof Error ? erro.message : String(erro);
  return { codigo: 'erro-inesperado', mensagem: `Erro inesperado: ${texto}` };
}

function escreverEnvelope(envelope: Envelope, saida: Saida): void {
  saida.stdout(JSON.stringify(envelope) + '\n');
}

function formatarMensagem(rotulo: string, m: Mensagem): string {
  return `${rotulo}: ${m.mensagem}\n` + (m.dica ? `Dica: ${m.dica}\n` : '');
}

// ---------------------------------------------------------------- ajuda

type DadosAjuda = {
  uso: string;
  descricao: string | null;
  comandos: { nome: string; descricao: string }[];
  opcoes: { nome: string; descricao: string }[];
};

function descreverAjuda(comando: Comando | undefined, caminho: string[], filhos: Comando[]): DadosAjuda {
  const base = [NOME_PROGRAMA, ...caminho].join(' ');
  const uso = filhos.length
    ? `${base} <subcomando> [opções]`
    : `${base}${comando?.uso ? ' ' + comando.uso : ''} [opções]`;
  return {
    uso,
    descricao: comando?.descricao ?? null,
    comandos: listarComandos(filhos),
    opcoes: [
      ...(comando?.opcoes ?? []).map((o) => ({
        nome: o.tipo === 'texto' ? `--${o.nome} <valor>` : `--${o.nome}`,
        descricao: o.descricao,
      })),
      { nome: '--json', descricao: 'Saída no envelope JSON { ok, dados, erros, avisos }.' },
      { nome: '--help, -h', descricao: 'Mostra esta ajuda.' },
    ],
  };
}

/** Lista os comandos executáveis, achatando os grupos (`motor verificar`). */
function listarComandos(comandos: Comando[], prefixo = ''): { nome: string; descricao: string }[] {
  const lista: { nome: string; descricao: string }[] = [];
  for (const c of comandos) {
    const nome = prefixo + c.nome;
    if (c.executar || !c.subcomandos?.length) lista.push({ nome, descricao: c.descricao });
    if (c.subcomandos?.length) lista.push(...listarComandos(c.subcomandos, nome + ' '));
  }
  return lista;
}

function textoAjuda(d: DadosAjuda): string {
  const linhas: string[] = [];
  if (d.descricao) linhas.push(d.descricao, '');
  else linhas.push('Seu Editor: editor de vídeo operado por agente.', '');
  linhas.push(`Uso: ${d.uso}`);
  const largura = Math.max(0, ...d.comandos.map((c) => c.nome.length), ...d.opcoes.map((o) => o.nome.length));
  if (d.comandos.length) {
    linhas.push('', 'Subcomandos:');
    for (const c of d.comandos) linhas.push(`  ${c.nome.padEnd(largura)}  ${c.descricao}`);
  }
  linhas.push('', 'Opções:');
  for (const o of d.opcoes) linhas.push(`  ${o.nome.padEnd(largura)}  ${o.descricao}`);
  return linhas.join('\n');
}
