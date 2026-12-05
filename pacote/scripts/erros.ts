// Erros tipados do Seu Editor.
//
// Todo erro "esperado" (que o usuário ou o agente pode corrigir) deve ser um
// `ErroSeuEditor`. A CLI transforma esses erros num item de `erros` do
// envelope e usa `saida` como código de saída do processo.

/** Códigos de saída da CLI. Veja `pacote/scripts/LEIAME.md`. */
export const SAIDA_OK = 0;
export const SAIDA_ERRO = 1;
export const SAIDA_USO = 2;

export type CodigoSaida = typeof SAIDA_OK | typeof SAIDA_ERRO | typeof SAIDA_USO;

export type OpcoesErro = {
  /** Dica em PT-BR de como resolver. */
  dica?: string;
  /** Código de saída do processo. Padrão: 1 (erro de execução). */
  saida?: CodigoSaida;
  /** Dados extras, repassados ao envelope em `erros[].detalhes`. */
  detalhes?: Record<string, unknown>;
  /** Dados parciais, repassados ao envelope em `dados` mesmo com `ok: false` (ex.: `motor verificar`). */
  dados?: unknown;
  cause?: unknown;
};

export class ErroSeuEditor extends Error {
  /** Identificador estável, em kebab-case (ex.: `binario-ausente`). */
  readonly codigo: string;
  readonly dica: string | undefined;
  readonly saida: CodigoSaida;
  readonly detalhes: Record<string, unknown> | undefined;
  readonly dados: unknown;

  constructor(codigo: string, mensagem: string, opcoes: OpcoesErro = {}) {
    super(mensagem, opcoes.cause === undefined ? undefined : { cause: opcoes.cause });
    this.name = 'ErroSeuEditor';
    this.codigo = codigo;
    this.dica = opcoes.dica;
    this.saida = opcoes.saida ?? SAIDA_ERRO;
    this.detalhes = opcoes.detalhes;
    this.dados = opcoes.dados;
  }
}

/** Erro de uso da CLI (argumento inválido, subcomando desconhecido...). Sai com código 2. */
export class ErroUso extends ErroSeuEditor {
  constructor(codigo: string, mensagem: string, opcoes: Omit<OpcoesErro, 'saida'> = {}) {
    super(codigo, mensagem, { ...opcoes, saida: SAIDA_USO });
    this.name = 'ErroUso';
  }
}
