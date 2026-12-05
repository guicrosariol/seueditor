// Validador pequeno, sem dependências, para o subconjunto de JSON Schema
// usado pelos contratos do Seu Editor (ex.: `estilos/estilo.schema.json`).
//
// Palavras-chave suportadas: type, required, properties, additionalProperties
// (booleano ou esquema), enum, const, minimum, maximum, exclusiveMinimum,
// exclusiveMaximum, minLength, pattern, items, minItems, maxItems,
// uniqueItems, $ref (só "#/$defs/<nome>") e $defs. A palavra-chave própria
// `x-formato` descreve em PT-BR o formato esperado de um `pattern`, para a
// mensagem de erro. Qualquer outra palavra-chave é ignorada (description,
// $comment, title...).
//
// As mensagens são em PT-BR e citam o caminho do campo com pontos e índices
// (`som.musica.climas[0]`).

export type Esquema = {
  type?: TipoJson | TipoJson[];
  required?: string[];
  properties?: Record<string, Esquema>;
  additionalProperties?: boolean | Esquema;
  enum?: unknown[];
  const?: unknown;
  minimum?: number;
  maximum?: number;
  exclusiveMinimum?: number;
  exclusiveMaximum?: number;
  minLength?: number;
  pattern?: string;
  items?: Esquema;
  minItems?: number;
  maxItems?: number;
  uniqueItems?: boolean;
  $ref?: string;
  $defs?: Record<string, Esquema>;
  'x-formato'?: string;
  [outra: string]: unknown;
};

export type TipoJson = 'object' | 'array' | 'string' | 'number' | 'integer' | 'boolean' | 'null';

export type CodigoProblema =
  | 'obrigatorio'
  | 'desconhecido'
  | 'tipo'
  | 'valor'
  | 'minimo'
  | 'maximo'
  | 'formato'
  | 'tamanho'
  | 'repetido'
  // Regras entre campos (estilo.ts, catalogo.ts):
  | 'referencia'
  | 'intervalo'
  | 'ordem'
  | 'arquivo';

export type Problema = {
  /** Caminho do campo (`cortes.silencio_min_ms`); vazio para a raiz. */
  caminho: string;
  codigo: CodigoProblema;
  mensagem: string;
};

const NOMES_TIPO: Record<TipoJson, string> = {
  object: 'um objeto { ... }',
  array: 'uma lista [ ... ]',
  string: 'um texto entre aspas',
  number: 'um número',
  integer: 'um número inteiro',
  boolean: 'true ou false',
  null: 'null',
};

/** Valida `valor` contra `esquema` e devolve todos os problemas encontrados (lista vazia = válido). */
export function validarEsquema(valor: unknown, esquema: Esquema, raiz: Esquema = esquema): Problema[] {
  const problemas: Problema[] = [];
  validarNo(valor, esquema, raiz, '', problemas);
  return problemas;
}

function validarNo(valor: unknown, esquema: Esquema, raiz: Esquema, caminho: string, problemas: Problema[]): void {
  if (esquema.$ref !== undefined) {
    const alvo = resolverRef(esquema.$ref, raiz);
    const { $ref: _ignorado, ...resto } = esquema;
    validarNo(valor, { ...alvo, ...resto }, raiz, caminho, problemas);
    return;
  }
  const campo = caminho ? `\`${caminho}\`` : 'O conteúdo';
  const add = (codigo: CodigoProblema, mensagem: string) => problemas.push({ caminho, codigo, mensagem });

  if (esquema.type !== undefined) {
    const tipos = Array.isArray(esquema.type) ? esquema.type : [esquema.type];
    if (!tipos.some((t) => temTipo(valor, t))) {
      const esperado = tipos.map((t) => NOMES_TIPO[t]).join(' ou ');
      add('tipo', `${campo} deve ser ${esperado} (recebido: ${descrever(valor)}).`);
      return;
    }
  }

  if (esquema.const !== undefined && !iguais(valor, esquema.const)) {
    add('valor', `${campo} deve ser ${descrever(esquema.const)} (recebido: ${descrever(valor)}).`);
    return;
  }
  if (esquema.enum !== undefined && !esquema.enum.some((e) => iguais(valor, e))) {
    const opcoes = esquema.enum.map(descrever).join(', ');
    const frase = esquema.enum.length === 1 ? `deve ser ${opcoes}` : `deve ser um destes valores: ${opcoes}`;
    add('valor', `${campo} ${frase} (recebido: ${descrever(valor)}).`);
    return;
  }

  if (typeof valor === 'number') {
    if (esquema.minimum !== undefined && valor < esquema.minimum)
      add('minimo', `${campo} deve ser no mínimo ${esquema.minimum} (recebido: ${valor}).`);
    if (esquema.exclusiveMinimum !== undefined && valor <= esquema.exclusiveMinimum)
      add('minimo', `${campo} deve ser maior que ${esquema.exclusiveMinimum} (recebido: ${valor}).`);
    if (esquema.maximum !== undefined && valor > esquema.maximum)
      add('maximo', `${campo} deve ser no máximo ${esquema.maximum} (recebido: ${valor}).`);
    if (esquema.exclusiveMaximum !== undefined && valor >= esquema.exclusiveMaximum)
      add('maximo', `${campo} deve ser menor que ${esquema.exclusiveMaximum} (recebido: ${valor}).`);
  }

  if (typeof valor === 'string') {
    if (esquema.minLength !== undefined && valor.length < esquema.minLength) {
      add(
        'tamanho',
        esquema.minLength === 1
          ? `${campo} não pode ficar vazio.`
          : `${campo} deve ter pelo menos ${esquema.minLength} caracteres.`,
      );
    } else if (esquema.pattern !== undefined && !new RegExp(esquema.pattern, 'u').test(valor)) {
      const formato = esquema['x-formato'] ?? `seguir o formato /${esquema.pattern}/`;
      add('formato', `${campo} deve ser ${formato} (recebido: ${descrever(valor)}).`);
    }
  }

  if (Array.isArray(valor)) {
    const { minItems: min, maxItems: max } = esquema;
    if (min !== undefined && max !== undefined && min === max && valor.length !== min) {
      add('tamanho', `${campo} deve ter exatamente ${min} ${min === 1 ? 'item' : 'itens'} (recebido: ${valor.length}).`);
    } else {
      if (min !== undefined && valor.length < min)
        add('tamanho', `${campo} deve ter pelo menos ${min} ${min === 1 ? 'item' : 'itens'} (recebido: ${valor.length}).`);
      if (max !== undefined && valor.length > max)
        add('tamanho', `${campo} deve ter no máximo ${max} ${max === 1 ? 'item' : 'itens'} (recebido: ${valor.length}).`);
    }
    if (esquema.uniqueItems) {
      const vistos = new Set<string>();
      for (const item of valor) {
        const chave = JSON.stringify(item);
        if (vistos.has(chave)) {
          add('repetido', `${campo} não pode ter itens repetidos (${descrever(item)} aparece mais de uma vez).`);
          break;
        }
        vistos.add(chave);
      }
    }
    if (esquema.items) {
      valor.forEach((item, i) => validarNo(item, esquema.items!, raiz, `${caminho}[${i}]`, problemas));
    }
  }

  if (ehObjeto(valor)) {
    for (const nome of esquema.required ?? []) {
      if (!Object.hasOwn(valor, nome)) {
        problemas.push({
          caminho: juntar(caminho, nome),
          codigo: 'obrigatorio',
          mensagem: `Falta o campo obrigatório \`${juntar(caminho, nome)}\`.`,
        });
      }
    }
    const props = esquema.properties ?? {};
    for (const [nome, sub] of Object.entries(valor)) {
      const filho = juntar(caminho, nome);
      if (Object.hasOwn(props, nome)) {
        validarNo(sub, props[nome]!, raiz, filho, problemas);
      } else if (esquema.additionalProperties === false) {
        problemas.push({
          caminho: filho,
          codigo: 'desconhecido',
          mensagem: `Campo desconhecido \`${filho}\`: confira a grafia ou remova-o.`,
        });
      } else if (typeof esquema.additionalProperties === 'object') {
        validarNo(sub, esquema.additionalProperties, raiz, filho, problemas);
      }
    }
  }
}

function resolverRef(ref: string, raiz: Esquema): Esquema {
  const m = /^#\/\$defs\/([^/]+)$/.exec(ref);
  const alvo = m ? raiz.$defs?.[m[1]!] : undefined;
  if (!alvo) throw new Error(`Esquema inválido: referência "${ref}" não encontrada.`);
  return alvo;
}

function juntar(caminho: string, nome: string): string {
  return caminho ? `${caminho}.${nome}` : nome;
}

function ehObjeto(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function temTipo(v: unknown, tipo: TipoJson): boolean {
  switch (tipo) {
    case 'object':
      return ehObjeto(v);
    case 'array':
      return Array.isArray(v);
    case 'string':
      return typeof v === 'string';
    case 'number':
      return typeof v === 'number' && Number.isFinite(v);
    case 'integer':
      return typeof v === 'number' && Number.isInteger(v);
    case 'boolean':
      return typeof v === 'boolean';
    case 'null':
      return v === null;
  }
}

function iguais(a: unknown, b: unknown): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

/** Descrição curta de um valor JSON para mensagens. */
export function descrever(v: unknown): string {
  if (v === undefined) return 'nada';
  if (typeof v === 'string') return JSON.stringify(v.length > 60 ? v.slice(0, 57) + '...' : v);
  if (Array.isArray(v)) return 'uma lista';
  if (ehObjeto(v)) return 'um objeto';
  return String(v);
}

/**
 * Lista os caminhos de todos os campos obrigatórios declarados no esquema,
 * descendo por `properties` (e `$ref`). Usado pelos testes para conferir que
 * o validador cobra cada um deles.
 */
export function camposObrigatorios(esquema: Esquema, raiz: Esquema = esquema, caminho = ''): string[] {
  const no = esquema.$ref ? resolverRef(esquema.$ref, raiz) : esquema;
  const lista: string[] = [];
  for (const nome of no.required ?? []) lista.push(juntar(caminho, nome));
  for (const [nome, sub] of Object.entries(no.properties ?? {})) {
    lista.push(...camposObrigatorios(sub, raiz, juntar(caminho, nome)));
  }
  return lista;
}
