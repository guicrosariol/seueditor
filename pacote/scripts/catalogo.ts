// Contratos dos catálogos de motion e de som (T03; planejamento, seções 4 e 5;
// D2, D17, D22, D23).
//
// - `motion/catalogo.schema.json` e `som/catalogo.schema.json` (no ZIP:
//   `.motor/motion/` e `.motor/som/`) são interpretados por `esquema.ts`.
//   `validarCatalogoMotion()`/`validarCatalogoSom()` somam as regras entre
//   campos: ids únicos, tempos dentro da duração, tokens de TOKENS.md, licença
//   no acervo, arquivos que existem.
// - O contrato de runtime dos blocos (CSS variables, parâmetros, tempo,
//   rosto.json, máscara, caixas de QA) está em `motion/CONTRATO.md`; o do
//   catálogo de som, em `som/CATALOGO.md`.
// - Os vocabulários controlados ficam aqui e nos schemas; um teste garante
//   que concordam.

import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErroSeuEditor } from './erros.ts';
import { descrever, validarEsquema, type CodigoProblema, type Esquema, type Problema } from './esquema.ts';
import { PASTA_ESTILOS_BASE } from './estilo.ts';

// ---------------------------------------------------------------- vocabulários

/** Função narrativa do bloco (planejamento, seção 4, mais `legenda` e `enquadramento` para os blocos 1 e 7 da D22). */
export const FUNCOES_MOTION = [
  'gancho',
  'enfase_palavra',
  'numero_dado',
  'lista_passos',
  'comparacao',
  'prova_social',
  'ui_mockup',
  'broll_grafico',
  'transicao',
  'overlay_ambiente',
  'cta',
  'legenda',
  'enquadramento',
] as const;
export type FuncaoMotion = (typeof FUNCOES_MOTION)[number];

export const CAMADAS_MOTION = ['sobreposto', 'tela_cheia', 'camera'] as const;
export type CamadaMotion = (typeof CAMADAS_MOTION)[number];

/** Zonas do quadro 9:16 (geometria em `motion/CONTRATO.md`). */
export const ZONAS_9_16 = [
  'terco-superior',
  'centro',
  'terco-inferior',
  'acima-da-legenda',
  'ancorado-rosto',
  'tela-cheia',
] as const;
export type Zona = (typeof ZONAS_9_16)[number];

export const FORMATOS = ['9:16', '16:9', '1:1'] as const;

/** Tipos de parâmetro de bloco. Os cinco primeiros são os tipos de variável do HyperFrames; `string_list` vai como string com um item por linha. */
export const TIPOS_PARAMETRO = ['string', 'string_list', 'number', 'boolean', 'color', 'enum'] as const;
export type TipoParametro = (typeof TIPOS_PARAMETRO)[number];

/**
 * Variáveis que todo bloco declara e que o compositor (T15) sempre preenche.
 * Não podem ser usadas como nome de parâmetro no catálogo.
 */
export const VARIAVEIS_RESERVADAS = ['duracao_s', 'inicio_s', 'zona'] as const;

/** Famílias de SFX (vocabulário controlado, compartilhado pelo catálogo de motion, pelo de som e pelo `estilo.som.sfx.familias`). */
export const FAMILIAS_SFX = [
  'pop-seco',
  'whoosh-curto',
  'whoosh-longo',
  'impacto-grave',
  'tick-sutil',
  'click-ui',
  'swoosh-texto',
  'riser',
  'glitch',
  'flash-estalo',
  'ding-positivo',
  'erro-seco',
  // V12: famílias novas (o acervo ainda não tem som delas; o `mixar` cai na mais próxima, veja `sfx-denso.ts`).
  'tecla-ui',
  'envio-ui',
  'notificacao',
  'papel',
  'camera',
] as const;
export type FamiliaSfx = (typeof FAMILIAS_SFX)[number];

/** Climas de trilha (vocabulário controlado, também usado em `estilo.som.musica.climas`). */
export const CLIMAS = [
  'energetico',
  'pulso-forte',
  'pulso-leve',
  'moderno',
  'minimal-tech',
  'inspirador',
  'emocional',
  'calmo',
  'divertido',
  'tenso',
  'misterioso',
  'epico',
  'lo-fi',
  'organico',
  'corporativo',
] as const;
export type Clima = (typeof CLIMAS)[number];

// ---------------------------------------------------------------- tipos

export type ParametroBloco = {
  tipo: TipoParametro;
  rotulo?: string;
  descricao?: string;
  obrigatorio: boolean;
  max_chars?: number;
  max_itens?: number;
  min?: number;
  max?: number;
  opcoes?: string[];
  padrao?: unknown;
  exemplo: unknown;
};

export type SfxBloco = { t: number; familia: FamiliaSfx; ganho_db: number; ancora?: 'inicio' | 'fim' };

export type BlocoMotion = {
  id: string;
  nome: string;
  exemplo?: boolean;
  funcao: FuncaoMotion;
  camada: CamadaMotion;
  formatos: (typeof FORMATOS)[number][];
  duracao_recomendada_s: [number, number];
  zona_padrao: Zona;
  descricao: string;
  quando_usar?: string;
  parametros: Record<string, ParametroBloco>;
  sfx: SfxBloco[];
  /**
   * Estilos em que o bloco cabe. Sem o campo, todos: o estilo é acabamento (cor, fonte, render, som) e
   * vale para qualquer bloco. Só os efeitos de caráter forte (glitch, neon, scanlines...) trazem a lista,
   * para ficar fora dos estilos sóbrios.
   */
  estilos?: string[];
  /**
   * Estilo para o qual o bloco foi desenhado (a assinatura dele). Não restringe: o bloco entra em
   * qualquer estilo com o acabamento do estilo ativo. No estilo de origem, conta para o teto de
   * assinatura do QA (`assinatura-excesso`).
   */
  estilo_origem?: string;
  /** V11: lateral por natureza (fora de `desequilibrio-horizontal`). */
  lateral?: boolean;
  usa_rastreamento: 'rosto' | 'mascara' | null;
  tokens_consumidos: string[];
  caminho: string;
  origem: {
    tipo: 'hyperframes-registry' | 'proprio';
    item?: string | null;
    versao?: string;
    url?: string;
    licenca: string;
    adaptacoes?: string;
  };
};

export type CatalogoMotion = { $schema?: string; versao: 1; exemplo?: boolean; descricao?: string; blocos: BlocoMotion[] };

export type Licenca = { id: string; nome: string; url: string; redistribuicao_permitida: true; atribuicao?: string | null };
export type Analise = { analisador: string; versao: string; gerado_em: string; revisado_a_mao?: boolean };

export type Faixa = {
  id: string;
  titulo: string;
  artista: string;
  arquivo: string;
  origem: 'acervo' | 'usuario';
  exemplo?: boolean;
  clima: Clima[];
  energia: 1 | 2 | 3 | 4 | 5;
  bpm: number | null;
  duracao_s: number;
  viradas_s: number[];
  drops_s: number[];
  loudness: { integrado_lufs: number; pico_dbtp: number; lra_lu?: number; curva: { janela_s: number; lufs: number[] } };
  licenca?: Licenca;
  fonte?: string;
  notas?: string;
  analise: Analise;
};

export type Sfx = {
  id: string;
  familia: FamiliaSfx;
  arquivo: string;
  exemplo?: boolean;
  duracao_s: number;
  pico_s: number;
  loudness: { integrado_lufs: number; pico_dbtp: number };
  licenca: Licenca;
  fonte: string;
  notas?: string;
  analise: Analise;
};

export type CatalogoSom = { $schema?: string; versao: 1; exemplo?: boolean; descricao?: string; faixas: Faixa[]; sfx: Sfx[] };

export type TipoCatalogo = 'motion' | 'som';
export const TIPOS_CATALOGO: TipoCatalogo[] = ['motion', 'som'];

// ---------------------------------------------------------------- arquivos

/** `pacote/motion/` (no ZIP: `.motor/motion/`): catálogo, schema, CONTRATO.md, blocos. */
export const PASTA_MOTION = fileURLToPath(new URL('../motion/', import.meta.url));
/** `pacote/som/` (no ZIP: `.motor/som/`): catálogo, schema, CATALOGO.md, faixas e SFX. */
export const PASTA_SOM = fileURLToPath(new URL('../som/', import.meta.url));

export function pastaCatalogo(tipo: TipoCatalogo): string {
  return tipo === 'motion' ? PASTA_MOTION : PASTA_SOM;
}
/** Catálogo padrão do pacote. */
export function arquivoCatalogo(tipo: TipoCatalogo): string {
  return join(pastaCatalogo(tipo), 'catalogo.json');
}
export function arquivoCatalogoExemplo(tipo: TipoCatalogo): string {
  return join(pastaCatalogo(tipo), 'catalogo.exemplo.json');
}

const esquemas = new Map<TipoCatalogo, Esquema>();
/** O JSON Schema do catálogo. */
export function esquemaCatalogo(tipo: TipoCatalogo): Esquema {
  let e = esquemas.get(tipo);
  if (!e) {
    e = JSON.parse(readFileSync(join(pastaCatalogo(tipo), 'catalogo.schema.json'), 'utf8')) as Esquema;
    esquemas.set(tipo, e);
  }
  return e;
}

let tokensCache: string[] | undefined;
/** Variáveis CSS do estilo, na ordem de `estilos/TOKENS.md` (a lista canônica). */
export function tokensDoEstilo(): string[] {
  tokensCache ??= [...readFileSync(join(PASTA_ESTILOS_BASE, 'TOKENS.md'), 'utf8').matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map(
    (m) => m[1]!,
  );
  return tokensCache;
}

// ---------------------------------------------------------------- validação: motion

export type OpcoesValidacao = {
  /** Pasta do catálogo, base dos caminhos relativos (`caminho` dos blocos, `arquivo` do som). Sem ela, arquivos não são conferidos. */
  pasta?: string;
};

type Add = (caminho: string, codigo: CodigoProblema, mensagem: string) => void;

function coletor(problemas: Problema[]): Add {
  return (caminho, codigo, mensagem) => problemas.push({ caminho, codigo, mensagem });
}

const s = (n: number) => `${Number(n.toFixed(3))} s`;

/** Valida um catálogo de motion: JSON Schema e, se ele passar, as regras entre campos. Lista vazia = válido. */
export function validarCatalogoMotion(valor: unknown, opcoes: OpcoesValidacao = {}): Problema[] {
  const problemas = validarEsquema(valor, esquemaCatalogo('motion'));
  if (problemas.length) return problemas;
  const cat = valor as CatalogoMotion;
  const add = coletor(problemas);
  idsUnicos(cat.blocos, 'blocos', add);
  cat.blocos.forEach((b, i) => validarBloco(b, `blocos[${i}]`, add, opcoes.pasta));
  return problemas;
}

function idsUnicos(itens: { id: string }[], lista: string, add: Add): void {
  const vistos = new Map<string, number>();
  itens.forEach((item, i) => {
    const antes = vistos.get(item.id);
    if (antes !== undefined) {
      add(`${lista}[${i}].id`, 'repetido', `\`${lista}[${i}].id\` repete o id "${item.id}", já usado em \`${lista}[${antes}]\`. Cada id deve ser único.`);
    } else vistos.set(item.id, i);
  });
}

function validarBloco(b: BlocoMotion, p: string, add: Add, pasta: string | undefined): void {
  const [min, max] = b.duracao_recomendada_s;
  if (min > max) {
    add(`${p}.duracao_recomendada_s`, 'intervalo', `\`${p}.duracao_recomendada_s\` deve ser [mínimo, máximo], mas o mínimo (${s(min)}) é maior que o máximo (${s(max)}).`);
  }
  if (!b.formatos.includes('9:16')) {
    add(`${p}.formatos`, 'valor', `\`${p}.formatos\` deve incluir "9:16": a v1 só exporta vertical (D21).`);
  }

  // Camada × zona × rastreamento.
  if (b.camada === 'tela_cheia' && b.zona_padrao !== 'tela-cheia') {
    add(`${p}.zona_padrao`, 'valor', `\`${p}.zona_padrao\` deve ser "tela-cheia" num bloco de camada "tela_cheia" (recebido: "${b.zona_padrao}").`);
  }
  if (b.camada === 'camera' && b.zona_padrao !== 'tela-cheia') {
    add(`${p}.zona_padrao`, 'valor', `\`${p}.zona_padrao\` deve ser "tela-cheia" num bloco de camada "camera", que transforma o quadro inteiro (recebido: "${b.zona_padrao}").`);
  }
  if (b.zona_padrao === 'ancorado-rosto' && b.usa_rastreamento !== 'rosto') {
    add(`${p}.usa_rastreamento`, 'valor', `\`${p}.usa_rastreamento\` deve ser "rosto" quando \`${p}.zona_padrao\` é "ancorado-rosto".`);
  }

  // SFX dentro da duração.
  b.sfx.forEach((x, j) => {
    if (x.t > max) {
      const ref = x.ancora === 'fim' ? 'antes do fim' : 'depois do início';
      add(`${p}.sfx[${j}].t`, 'intervalo', `\`${p}.sfx[${j}].t\` é ${s(x.t)} ${ref}, mas o bloco dura no máximo ${s(max)} (\`${p}.duracao_recomendada_s\`).`);
    }
  });

  // Tokens existem em TOKENS.md.
  const tokens = new Set(tokensDoEstilo());
  b.tokens_consumidos.forEach((t, j) => {
    if (!tokens.has(t)) {
      add(`${p}.tokens_consumidos[${j}]`, 'referencia', `\`${p}.tokens_consumidos[${j}]\` é "${t}", que não existe em estilos/TOKENS.md.${sugestao(t, [...tokens])}`);
    }
  });

  // Origem.
  if (b.origem.tipo === 'hyperframes-registry' && !b.origem.item) {
    add(`${p}.origem.item`, 'obrigatorio', `Falta o campo obrigatório \`${p}.origem.item\` (o nome do item do registry do HyperFrames de onde o bloco foi adaptado).`);
  }

  // Parâmetros.
  for (const [id, par] of Object.entries(b.parametros)) validarParametro(id, par, `${p}.parametros.${id}`, add, tokens);

  // Arquivos do bloco.
  if (pasta !== undefined) validarArquivosBloco(b, p, add, pasta, tokens);
}

function validarParametro(id: string, par: ParametroBloco, p: string, add: Add, tokens: Set<string>): void {
  if (!/^[a-z][a-z0-9_]*$/.test(id)) {
    add(p, 'formato', `O parâmetro "${id}" (\`${p}\`) deve ter um nome em snake_case: minúsculas, números e "_", começando por letra.`);
    return;
  }
  if ((VARIAVEIS_RESERVADAS as readonly string[]).includes(id)) {
    add(p, 'valor', `O parâmetro "${id}" (\`${p}\`) usa um nome reservado: ${VARIAVEIS_RESERVADAS.join(', ')} são preenchidos pelo compositor.`);
  }
  if (tokens.has(`--${id}`)) {
    add(p, 'valor', `O parâmetro "${id}" (\`${p}\`) colide com a variável CSS "--${id}" do estilo. Escolha outro nome.`);
  }
  if ((par.tipo === 'string' || par.tipo === 'string_list') && par.max_chars === undefined) {
    add(`${p}.max_chars`, 'obrigatorio', `Falta o campo obrigatório \`${p}.max_chars\` (todo texto declara o limite de caracteres).`);
  }
  if (par.tipo === 'string_list' && par.max_itens === undefined) {
    add(`${p}.max_itens`, 'obrigatorio', `Falta o campo obrigatório \`${p}.max_itens\` (toda lista declara o número máximo de itens).`);
  }
  if (par.tipo === 'enum' && par.opcoes === undefined) {
    add(`${p}.opcoes`, 'obrigatorio', `Falta o campo obrigatório \`${p}.opcoes\` (as opções do parâmetro "enum").`);
  }
  if (par.min !== undefined && par.max !== undefined && par.min > par.max) {
    add(`${p}.min`, 'intervalo', `\`${p}.min\` (${par.min}) é maior que \`${p}.max\` (${par.max}).`);
  }
  if (!par.obrigatorio && par.padrao === undefined) {
    add(`${p}.padrao`, 'obrigatorio', `Falta o campo \`${p}.padrao\`: um parâmetro opcional precisa de valor padrão.`);
  }
  for (const campo of ['exemplo', 'padrao'] as const) {
    if (par[campo] === undefined) continue;
    const erro = conferirValor(par, par[campo]);
    if (erro) add(`${p}.${campo}`, 'valor', `\`${p}.${campo}\` ${erro}`);
  }
}

/** Confere um valor contra o tipo e os limites do parâmetro. Devolve o fim da mensagem de erro, ou null. */
export function conferirValor(par: ParametroBloco, v: unknown): string | null {
  switch (par.tipo) {
    case 'string':
      if (typeof v !== 'string') return `deve ser um texto (recebido: ${descrever(v)}).`;
      if (par.max_chars !== undefined && [...v].length > par.max_chars)
        return `tem ${[...v].length} caracteres, acima do limite de ${par.max_chars} (\`max_chars\`).`;
      return null;
    case 'string_list': {
      if (!Array.isArray(v) || v.some((x) => typeof x !== 'string')) return `deve ser uma lista de textos (recebido: ${descrever(v)}).`;
      if (par.max_itens !== undefined && v.length > par.max_itens) return `tem ${v.length} itens, acima do limite de ${par.max_itens} (\`max_itens\`).`;
      const longo = (v as string[]).findIndex((x) => par.max_chars !== undefined && [...x].length > par.max_chars);
      if (longo >= 0) return `tem o item ${longo} com ${[...(v[longo] as string)].length} caracteres, acima do limite de ${par.max_chars} (\`max_chars\`).`;
      return null;
    }
    case 'number':
      if (typeof v !== 'number' || !Number.isFinite(v)) return `deve ser um número (recebido: ${descrever(v)}).`;
      if (par.min !== undefined && v < par.min) return `deve ser no mínimo ${par.min} (recebido: ${v}).`;
      if (par.max !== undefined && v > par.max) return `deve ser no máximo ${par.max} (recebido: ${v}).`;
      return null;
    case 'boolean':
      return typeof v === 'boolean' ? null : `deve ser true ou false (recebido: ${descrever(v)}).`;
    case 'color':
      return typeof v === 'string' && /^#([0-9a-fA-F]{6}|[0-9a-fA-F]{8})$/.test(v)
        ? null
        : `deve ser uma cor hexadecimal "#RRGGBB" (recebido: ${descrever(v)}).`;
    case 'enum':
      return typeof v === 'string' && (par.opcoes ?? []).includes(v)
        ? null
        : `deve ser uma das opções ${(par.opcoes ?? []).map((o) => `"${o}"`).join(', ')} (recebido: ${descrever(v)}).`;
  }
}

/**
 * Confere a pasta do bloco: `bloco.html` existe, usa o id de instância
 * `__BLOCO__`, declara em `data-composition-variables` exatamente os
 * parâmetros do catálogo mais as variáveis reservadas, e só usa variáveis CSS
 * do estilo que estão em `tokens_consumidos` (variáveis locais começam com `--_`).
 */
function validarArquivosBloco(b: BlocoMotion, p: string, add: Add, pasta: string, tokens: Set<string>): void {
  const arquivo = join(pasta, b.caminho, 'bloco.html');
  if (!existsSync(arquivo)) {
    add(`${p}.caminho`, 'arquivo', `\`${p}.caminho\` aponta para "${b.caminho}", mas não existe "${b.caminho}/bloco.html" ao lado do catálogo.`);
    return;
  }
  const html = readFileSync(arquivo, 'utf8').replace(/<!--[\s\S]*?-->/g, '');
  const onde = `${b.caminho}/bloco.html`;
  if (!html.includes('data-composition-id="__BLOCO__"')) {
    add(`${p}.caminho`, 'valor', `${onde} deve ter a raiz com data-composition-id="__BLOCO__" (o compositor troca __BLOCO__ pelo id da instância).`);
  }
  const m = /data-composition-variables='([^']*)'/.exec(html);
  if (!m) {
    add(`${p}.caminho`, 'valor', `${onde} não declara data-composition-variables='[...]' com os parâmetros do bloco.`);
  } else {
    let declaradas: string[] | null = null;
    try {
      const lista = JSON.parse(m[1]!) as unknown;
      if (Array.isArray(lista)) declaradas = lista.map((v) => (v as { id?: unknown })?.id).filter((x): x is string => typeof x === 'string');
    } catch {
      /* tratado abaixo */
    }
    if (!declaradas) {
      add(`${p}.caminho`, 'valor', `${onde}: data-composition-variables não é uma lista JSON de { id, type, label, default }.`);
    } else {
      const esperadas = [...VARIAVEIS_RESERVADAS, ...Object.keys(b.parametros)];
      const faltam = esperadas.filter((v) => !declaradas.includes(v));
      const sobram = declaradas.filter((v) => !esperadas.includes(v));
      if (faltam.length) add(`${p}.parametros`, 'referencia', `${onde} não declara as variáveis ${faltam.map((v) => `"${v}"`).join(', ')} em data-composition-variables.`);
      if (sobram.length) add(`${p}.parametros`, 'referencia', `${onde} declara variáveis que o catálogo não lista: ${sobram.map((v) => `"${v}"`).join(', ')}. Inclua-as em \`${p}.parametros\` ou remova-as.`);
    }
  }
  const declarados = new Set(b.tokens_consumidos);
  const parametros = new Set([...VARIAVEIS_RESERVADAS, ...Object.keys(b.parametros)].map((v) => `--${v}`));
  const usados = new Set([...html.matchAll(/var\(\s*(--[A-Za-z0-9_-]+)/g)].map((x) => x[1]!));
  for (const v of usados) {
    if (v.startsWith('--_') || parametros.has(v)) continue;
    if (!tokens.has(v)) {
      add(`${p}.tokens_consumidos`, 'referencia', `${onde} usa a variável CSS "${v}", que não existe em estilos/TOKENS.md (variáveis locais do bloco começam com "--_").`);
    } else if (!declarados.has(v)) {
      add(`${p}.tokens_consumidos`, 'referencia', `${onde} usa "${v}", mas ela não está em \`${p}.tokens_consumidos\`.`);
    }
  }
}

function sugestao(valor: string, opcoes: string[]): string {
  const raiz = valor.replace(/^--/, '').split('-')[0] ?? '';
  const parecidas = opcoes.filter((o) => o.startsWith(`--${raiz}`)).slice(0, 6);
  return parecidas.length ? ` Parecidas: ${parecidas.join(', ')}.` : '';
}

// ---------------------------------------------------------------- validação: som

/** Valida um catálogo de som: JSON Schema e, se ele passar, as regras entre campos. Lista vazia = válido. */
export function validarCatalogoSom(valor: unknown, opcoes: OpcoesValidacao = {}): Problema[] {
  const problemas = validarEsquema(valor, esquemaCatalogo('som'));
  if (problemas.length) return problemas;
  const cat = valor as CatalogoSom;
  const add = coletor(problemas);
  const pasta = cat.exemplo ? undefined : opcoes.pasta;
  idsUnicos(cat.faixas, 'faixas', add);
  idsUnicos(cat.sfx, 'sfx', add);
  cat.faixas.forEach((f, i) => validarFaixaSemantica(f, `faixas[${i}]`, add, pasta));
  cat.sfx.forEach((x, i) => validarSfxSemantica(x, `sfx[${i}]`, add, pasta));
  return problemas;
}

/**
 * Valida uma faixa avulsa (ex.: a música do usuário analisada pelo T11, D17).
 * `pasta` é a base de `arquivo` relativo; sem ela o arquivo não é conferido.
 */
export function validarFaixa(valor: unknown, opcoes: OpcoesValidacao = {}): Problema[] {
  const esquema = esquemaCatalogo('som');
  const problemas = validarEsquema(valor, { $ref: '#/$defs/faixa' }, esquema);
  if (problemas.length) return problemas;
  validarFaixaSemantica(valor as Faixa, '', coletor(problemas), opcoes.pasta);
  return problemas;
}

const campo = (p: string, nome: string) => (p ? `${p}.${nome}` : nome);

function validarFaixaSemantica(f: Faixa, p: string, add: Add, pasta: string | undefined): void {
  for (const lista of ['viradas_s', 'drops_s'] as const) {
    const c = campo(p, lista);
    f[lista].forEach((t, j) => {
      if (t > f.duracao_s) add(`${c}[${j}]`, 'intervalo', `\`${c}[${j}]\` é ${s(t)}, depois do fim da faixa (\`${campo(p, 'duracao_s')}\` = ${s(f.duracao_s)}).`);
      if (j > 0 && t <= f[lista][j - 1]!) add(`${c}[${j}]`, 'ordem', `\`${c}\` deve estar em ordem crescente e sem repetição (${s(f[lista][j - 1]!)} antes de ${s(t)}).`);
    });
  }
  const curva = f.loudness.curva;
  const esperado = Math.ceil(f.duracao_s / curva.janela_s);
  if (Math.abs(curva.lufs.length - esperado) > 1) {
    const c = campo(p, 'loudness.curva.lufs');
    add(c, 'tamanho', `\`${c}\` tem ${curva.lufs.length} valores, mas uma faixa de ${s(f.duracao_s)} com janela de ${s(curva.janela_s)} pede ${esperado} (±1).`);
  }
  if (f.origem === 'acervo') {
    if (!f.clima.length) add(campo(p, 'clima'), 'obrigatorio', `\`${campo(p, 'clima')}\` está vazio: toda faixa do acervo tem ao menos um clima do vocabulário.`);
    if (!f.licenca) add(campo(p, 'licenca'), 'obrigatorio', `Falta o campo obrigatório \`${campo(p, 'licenca')}\`: toda faixa do acervo declara a licença, com redistribuição permitida (D2, D23).`);
    if (!f.fonte) add(campo(p, 'fonte'), 'obrigatorio', `Falta o campo obrigatório \`${campo(p, 'fonte')}\`: toda faixa do acervo declara de onde veio (URL).`);
  }
  if (pasta !== undefined && !f.exemplo) conferirArquivo(f.arquivo, campo(p, 'arquivo'), add, pasta);
}

function validarSfxSemantica(x: Sfx, p: string, add: Add, pasta: string | undefined): void {
  if (x.pico_s > x.duracao_s) {
    add(`${p}.pico_s`, 'intervalo', `\`${p}.pico_s\` é ${s(x.pico_s)}, depois do fim do som (\`${p}.duracao_s\` = ${s(x.duracao_s)}).`);
  }
  if (pasta !== undefined && !x.exemplo) conferirArquivo(x.arquivo, `${p}.arquivo`, add, pasta);
}

function conferirArquivo(arquivo: string, c: string, add: Add, pasta: string): void {
  const caminho = isAbsolute(arquivo) ? arquivo : resolve(pasta, arquivo);
  if (!existsSync(caminho) || !statSync(caminho).isFile()) {
    add(c, 'arquivo', `\`${c}\` aponta para "${arquivo}", que não existe.`);
  }
}

// ---------------------------------------------------------------- leitura

/** Valida um catálogo do tipo dado. */
export function validarCatalogo(tipo: TipoCatalogo, valor: unknown, opcoes: OpcoesValidacao = {}): Problema[] {
  return tipo === 'motion' ? validarCatalogoMotion(valor, opcoes) : validarCatalogoSom(valor, opcoes);
}

export function erroCatalogoInvalido(tipo: TipoCatalogo, caminho: string, problemas: Problema[]): ErroSeuEditor {
  const n = problemas.length;
  return new ErroSeuEditor(
    'catalogo-invalido',
    `O catálogo de ${tipo} "${basename(caminho)}" tem ${n === 1 ? 'um problema' : `${n} problemas`}:\n` +
      problemas.map((p) => `- ${p.mensagem}`).join('\n'),
    {
      dica: `Corrija o arquivo e rode \`seueditor catalogo validar ${tipo}\` de novo. O contrato está em .motor/${tipo}/catalogo.schema.json e em .motor/${tipo === 'motion' ? 'motion/CONTRATO.md' : 'som/CATALOGO.md'}.`,
      detalhes: { tipo, caminho, problemas },
      dados: { valido: false, tipo, caminho, problemas },
    },
  );
}

/** Lê o JSON do arquivo (sem validar). Lança `catalogo-inexistente` ou `json-invalido`. */
export function lerJsonCatalogo(caminho: string): unknown {
  let texto: string;
  try {
    texto = readFileSync(caminho, 'utf8');
  } catch {
    throw new ErroSeuEditor('catalogo-inexistente', `Não encontrei o catálogo "${caminho}".`, { detalhes: { caminho } });
  }
  try {
    return JSON.parse(texto);
  } catch (erro) {
    const motivo = erro instanceof Error ? erro.message : String(erro);
    throw new ErroSeuEditor('json-invalido', `O arquivo "${basename(caminho)}" não é um JSON válido: ${motivo}`, {
      dica: 'Confira vírgulas, aspas e chaves (JSON não aceita comentários nem vírgula depois do último item).',
      detalhes: { caminho },
    });
  }
}

/** Lê e valida um catálogo (padrão: o do pacote). Os caminhos relativos são resolvidos a partir da pasta do arquivo. */
export function lerCatalogoMotion(caminho: string = arquivoCatalogo('motion')): CatalogoMotion {
  return lerCatalogo('motion', caminho) as CatalogoMotion;
}
export function lerCatalogoSom(caminho: string = arquivoCatalogo('som')): CatalogoSom {
  return lerCatalogo('som', caminho) as CatalogoSom;
}

export function lerCatalogo(tipo: TipoCatalogo, caminho: string = arquivoCatalogo(tipo)): CatalogoMotion | CatalogoSom {
  const valor = lerJsonCatalogo(caminho);
  const problemas = validarCatalogo(tipo, valor, { pasta: dirname(resolve(caminho)) });
  if (problemas.length) throw erroCatalogoInvalido(tipo, caminho, problemas);
  return valor as CatalogoMotion | CatalogoSom;
}
