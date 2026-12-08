// Contrato do `estilo.json` (T02; planejamento, seção 3; D14, D20, D21).
//
// - O contrato está em `estilos/estilo.schema.json` (no ZIP: `.motor/estilos/`)
//   e é interpretado por `esquema.ts`; `validarEstilo()` soma as regras que
//   cruzam campos (referências de cor, de fonte, de sombra...).
// - Estilos-base: `estilos/<id>.json` do pacote. Estilos do usuário:
//   `<pasta Seu Editor>/estilos/<id>.json`, que vencem os de base com o mesmo id.
// - `aplicarMarca()` junta a marca do `perfil.md`: só cores, fontes e logo.
//   Movimento, ritmo, legenda (fora as cores/fonte), som e cortes ficam iguais.
// - `variaveisCss()`/`gerarCss()` produzem o bloco `:root { ... }` que os
//   blocos de motion consomem. A lista canônica está em `estilos/TOKENS.md`.

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import type { Mensagem } from './cli.ts';
import { ErroSeuEditor } from './erros.ts';
import { validarEsquema, type Esquema, type Problema } from './esquema.ts';
import { pastaSeuEditor, type Ambiente } from './pastas.ts';
import type { Marca, PapelFonte } from './perfil.ts';
import { cssTextura } from './texturas.ts';

// ---------------------------------------------------------------- tipos

export type Cor = string;
/** Nome de uma cor de `tokens.cores` ou cor hexadecimal. */
export type RefCor = string;
export type Easing = string;

/** `italico`: o cache baixa também as faces itálicas dos pesos (destaque e legenda em fonte mista, V02). */
/** `eixos` (V20, aplicados no V26): eixos de fonte variável fixados num valor, ex.: `{ SOFT: 100 }`. */
export type Fonte = { familia: string; pesos: number[]; italico?: boolean; eixos?: Record<string, number>; fallback: string; /** V25: menor tamanho legível na tela (px); o QA reprova abaixo. */ min_px?: number };

/** Papéis de fonte opcionais do estilo (V20): sem eles, `manuscrita` e `numeros` caem na display e `extra` no corpo. */
export type PapelFonteOpcional = 'manuscrita' | 'numeros' | 'extra';
/** Todos os papéis de fonte de um estilo (os três da marca e os opcionais do V20). */
export type PapelFonteEstilo = PapelFonte | PapelFonteOpcional;
export const PAPEIS_FONTE_ESTILO: readonly PapelFonteEstilo[] = ['display', 'corpo', 'legenda', 'manuscrita', 'numeros', 'extra'];
/** Papel em que cada papel opcional cai quando o estilo não o declara. */
export const RESERVA_PAPEL: Record<PapelFonteOpcional, PapelFonte> = { manuscrita: 'display', numeros: 'display', extra: 'corpo' };

/** Regra de conteúdo de um nicho (V20): termos que disparam o aviso `regra-nicho-<id>`. */
export type RegraProibida = { id: string; termos: string[]; mensagem: string };
export type RegrasConteudo = {
  conselho?: string;
  norma?: string;
  proibidos?: RegraProibida[];
  exigidos?: ('credencial' | 'aviso')[];
  aviso_padrao?: string;
};

/** Tokens de um papel de palavra da legenda `composicao` (V20). */
export type PapelComposicaoEstilo = {
  fonte?: PapelFonteEstilo;
  peso?: number;
  tamanho_pct?: number;
  caixa?: 'alta' | 'baixa' | 'original';
  italico?: boolean;
  cor?: RefCor;
  /** V21 (só no papel `emocao`): a palavra ganha o brilho de `tokens.tipografia.brilho_destaque`. */
  brilho?: boolean;
  /** V21 (só no papel `emocao`): a palavra fica sozinha na linha dela. */
  linha_propria?: boolean;
};

export type Estilo = {
  $schema?: string;
  id: string;
  nome: string;
  descricao?: string;
  /** Quando sugerir o estilo (assunto, tom, público); mostrado no `estilo listar` (V02). */
  quando_usar?: string;
  /** Etiquetas de nicho (V20), para o agente sugerir o estilo. */
  nichos?: string[];
  /** Regras de conteúdo do nicho (V20): o agente confere o roteiro e o QA avisa. */
  regras_conteudo?: RegrasConteudo;
  /** Dicas de gravação do estilo e limiares próprios do `conferir-gravacao` (V20). */
  gravacao?: { dicas?: string[]; planos_extra?: string[]; fundo_max_luminancia?: number; /** V22: lista de B-roll por frase no `tomadas`. */ broll_por_frase?: boolean };
  versao: number;
  formato: '9:16';
  tokens: {
    cores: {
      fundo: Cor;
      superficie: Cor;
      texto: Cor;
      texto_suave: Cor;
      acento: Cor;
      acento_2: Cor;
      sobre_acento: Cor;
      contorno: Cor;
      sucesso: Cor;
      alerta: Cor;
      [extra: string]: Cor;
    };
    fontes: Record<PapelFonte, Fonte> & Partial<Record<PapelFonteOpcional, Fonte>>;
    tamanhos: { gancho: number; titulo: number; destaque: number; numero: number; corpo: number; rotulo: number };
    raios: { pequeno: number; medio: number; grande: number; pilula: number };
    sombras: { texto: string; card: string; brilho: string };
    espacamentos: { xs: number; sm: number; md: number; lg: number; xl: number };
    safe_area: { topo: number; base: number; esquerda: number; direita: number };
    /** Textura dos fundos de tela cheia (V03; V20: nove novas, em `texturas.ts`). Ausente = `nenhuma`. */
    textura?:
      | 'nenhuma'
      | 'grao-sutil'
      | 'grade-sutil'
      | 'prancheta'
      | 'papel-ecg'
      | 'papel-oficio'
      | 'led-escuro'
      | 'papel-pautado'
      | 'piso-emborrachado'
      | 'papel-manteiga'
      | 'quadro-giz'
      | 'linho';
    /** V20: como as ilustrações do V18 são desenhadas. Ausente = `chapado` (cada estilo liga o seu no V21–V30). */
    ilustracoes?: { render?: 'chapado' | 'pb-sombra' | 'traco-clinico' | 'traco-tecnico' | 'led' | 'aquarela' | 'giz' | 'contorno-neon' };
    /** Traço dos ícones das interfaces e cenas gráficas (V03; lido pelo V08/V10). Ausente = `linha`. */
    icones?: 'linha' | 'pixel';
    /** Ornamento gráfico (V15; desenhado pelos blocos do V04). Ausente = `nenhum`. Não sai no CSS. */
    ornamento?: Ornamento;
    /** Títulos e destaque dos blocos de texto (V02). Padrão: o do Dinâmico/Creator. */
    tipografia?: {
      contorno_titulo_px?: number;
      /** V20: `manuscrita`, `cor` e `sublinhado`. */
      destaque?: 'tarja' | 'italico' | 'manuscrita' | 'cor' | 'sublinhado';
      caixa_destaque?: 'alta' | 'baixa' | 'original';
      /** V20: a tarja vira marca-texto. */
      marca_texto?: boolean;
      /** V20: inclinação (skew) da tarja, em graus. */
      tarja_inclinacao_graus?: number;
      /** V20: espaçamento entre letras dos títulos (em). */
      tracking_titulo?: number;
      /** V20: textura no preenchimento do texto grande. */
      textura_texto?: 'nenhuma' | 'giz';
      /** V20: brilho na palavra de destaque (núcleo + halo). */
      brilho_destaque?: { cor: RefCor; raio_px?: number; intensidade?: number };
    };
    /** V20 (Placar): faixa zebrada nas bordas das placas. */
    faixa_seguranca?: boolean;
    /** V20 (Lousa): moldura das telas cheias. */
    moldura?: 'nenhuma' | 'madeira';
    /** Tarja atrás dos blocos de texto sem fundo próprio sobre fundo claro (padrão: cor `fundo`, opacidade 0,7). */
    /** `modo` (V15): `auto` (padrão, o compor mede o fundo) ou `sempre` (tarja em todo bloco com `fundo: "auto"`). */
    reforco_texto?: { cor?: RefCor; opacidade?: number; modo?: 'auto' | 'sempre' };
  };
  movimento: {
    personalidade: 'seco' | 'snappy' | 'suave' | 'elastico';
    easings: { entrada: Easing; saida: Easing; enfase: Easing; padrao: Easing };
    duracoes_ms: {
      entrada: number;
      saida: number;
      enfase: number;
      transicao: number;
      stagger: number;
      permanencia_min: number;
    };
    mola: { rigidez: number; amortecimento: number; massa: number; overshoot: number };
    /** Desfoque (px) das entradas de texto (V02). Ausente = 0. */
    desfoque_entrada_px?: number;
    /** `modo` (V20): `seco` (padrão) ou `deriva` (zoom lento contínuo). */
    punch_in: { escala: number; duracao_ms: number; modo?: 'seco' | 'deriva' };
    /** V20 (Sessão): relógio das formas em repouso. */
    respiracao?: { inspirar_s: number; expirar_s: number };
    ritmo: {
      /** V20: cortes e entradas puxados para a batida da faixa. */
      cortar_na_batida?: boolean;
      transicao_padrao: 'corte-seco' | 'flash' | 'whip' | 'dissolver';
      intervalo_corte_s: [number, number];
      densidade_motion: 'baixa' | 'media' | 'alta';
      max_motion_seguido_s: number;
      /** V11: densidade de eventos visuais (sem ela, `padrao`). A meta de cada nível está em `densidade.ts`. */
      densidade?: 'calmo' | 'padrao' | 'intenso';
    };
  };
  camera_e_legenda: {
    legenda: {
      estilo: 'palavra-ativa';
      fonte: PapelFonte;
      peso: number;
      tamanho_px: number;
      caixa: 'alta' | 'baixa' | 'original';
      cor_ativa: RefCor;
      cor_inativa: RefCor;
      destaque_ativa: 'cor' | 'caixa' | 'sublinhado';
      fundo_ativa?: RefCor;
      escala_ativa: number;
      contorno: { cor: RefCor; largura_px: number };
      sombra: 'nenhuma' | 'texto' | 'card' | 'brilho';
      posicao: 'terco-inferior-safe' | 'centro' | 'terco-superior-safe';
      linha_base_pct: number;
      max_palavras_por_linha: number;
      max_linhas: number;
      max_chars_por_linha: number;
      /** Legenda em fonte mista (V02): fonte, itálico, peso, caixa e tamanho da palavra ativa. */
      fonte_ativa?: PapelFonteEstilo;
      italico_ativa?: boolean;
      peso_ativa?: number;
      caixa_ativa?: 'alta' | 'baixa' | 'original';
      tamanho_ativa_pct?: number;
      /**
       * Tipo de legenda (V02): `palavra-ativa` (a palavra falada muda de cor ou ganha tarja),
       * `mista` (a palavra ativa troca de fonte, campos `*_ativa`) ou `caixa-progressiva` (a frase
       * numa caixa, as palavras ainda não ditas apagadas). Padrão: `mista` se algum `*_ativa` difere
       * da palavra inativa, senão `palavra-ativa` (o comportamento da v1).
       */
      tipo?: TipoLegenda;
      /** Tokens da `caixa-progressiva` (todos opcionais; padrões em `progressivaEfetiva`). */
      progressiva?: ProgressivaEstilo;
      /** V27: a legenda inteira em itálico. Ausente = normal. */
      italico?: boolean;
      /** V27: palavras com algarismos na fonte `numeros` (Placar: stencil). Ausente = como as outras. */
      fonte_numeros?: boolean;
      /** V20: como cada palavra aparece. Ausente = `seca`. */
      entrada_palavra?: EntradaPalavra;
      /** V25: números da fala na fonte `numeros`, cor de acento. */
      numeros_destaque?: boolean;
      /** V25: ▲/▼ nas palavras de alta e queda. */
      setas_mercado?: boolean;
      /** V22: a frase inteira sai num fade desta duração (ms) em vez de sumir seca. */
      saida_ms?: number;
      /** V20: arranjo das linhas. Ausente = `linha`. */
      disposicao?: 'linha' | 'escada' | 'pilha';
      /** V20: onde a legenda mora. Ausente = `safe`. */
      ancora?: AncoraLegenda;
      /** V20: tokens da legenda `composicao` por papel da palavra. */
      composicao?: Partial<Record<PapelPalavra, PapelComposicaoEstilo>> & { max_palavras?: number };
    };
    punch_in: { ativo: boolean; nos_cortes: boolean; alternar: boolean; centro: 'olhos' | 'rosto' | 'quadro' };
    respeitar_safe_area: boolean;
    evitar_rosto: boolean;
    /** Layout preferido (V03; montado pelo V05). Ausente = `tela-cheia`. */
    layout_padrao?: 'tela-cheia' | 'dividida-grafico-em-cima' | 'janela-fundo-claro';
    /** V24: o vídeo no layout `janela` como foto grampeada (padrão: cartão). */
    moldura_janela?: 'cartao' | 'grampo';
    /** Looks de cor que o estilo sugere e as cores de tinta e flash (V06). Ausente = nenhuma sugestão, cores padrão. */
    looks?: { sugeridos?: ('pb' | 'tinta' | 'moody' | 'quente' | 'frio' | 'flash-cor')[]; cor_tinta?: string; cor_flash?: string; proteger?: 'pele' | 'comida' };
  };
  som: {
    loudness: { alvo_lufs: number; pico_dbtp: number };
    voz: { passa_alta_hz: number; compressao: 'nenhuma' | 'suave' | 'media' | 'forte' };
    musica: {
      climas: string[];
      volume_fala_db: number;
      volume_pausa_db: number;
      fade_entrada_ms: number;
      fade_saida_ms: number;
    };
    ducking: { ativo: boolean; ataque_ms: number; liberacao_ms: number };
    sfx: { volume_db: number; intensidade: 'nenhuma' | 'sutil' | 'moderada' | 'forte'; familias: string[]; intervalo_min_ms: number };
    /** V20: a trilha baixa onde o áudio original tem som forte. */
    respeitar_ambiente?: boolean;
  };
  cortes: {
    silencio_min_ms: number;
    respiro_ms: number;
    manter_ultima_tentativa: boolean;
    remover_tropecos: boolean;
    preservar_pausa_dramatica: boolean;
    pausa_dramatica_max_ms?: number;
  };
};

// ---------------------------------------------------------------- arquivos

/** `pacote/estilos/` (no ZIP: `.motor/estilos/`): estilos-base, schema, TOKENS.md e exemplo de perfil. */
export const PASTA_ESTILOS_BASE = fileURLToPath(new URL('../estilos/', import.meta.url));
export const ARQUIVO_SCHEMA = join(PASTA_ESTILOS_BASE, 'estilo.schema.json');
export const ESTILO_PADRAO = 'dinamico-creator';

let esquemaCache: Esquema | undefined;
/** O JSON Schema do `estilo.json`. */
export function esquemaEstilo(): Esquema {
  esquemaCache ??= JSON.parse(readFileSync(ARQUIVO_SCHEMA, 'utf8')) as Esquema;
  return esquemaCache;
}

/** `<pasta Seu Editor>/estilos/`: estilos personalizados do usuário (nunca tocados na atualização, D8). */
export function pastaEstilosUsuario(env: Ambiente = process.env): string {
  return join(pastaSeuEditor(env), 'estilos');
}

export type OrigemEstilo = 'usuario' | 'base' | 'caminho';

export type EstiloLocalizado = { caminho: string; origem: OrigemEstilo };

function idsEm(pasta: string): string[] {
  try {
    return readdirSync(pasta)
      .filter((f) => f.endsWith('.json') && !f.endsWith('.schema.json'))
      .map((f) => f.slice(0, -5));
  } catch {
    return [];
  }
}

/** Ids disponíveis: do usuário e de base (sem repetir). */
export function listarEstilos(env: Ambiente = process.env): { id: string; origem: 'usuario' | 'base' }[] {
  const usuario = idsEm(pastaEstilosUsuario(env));
  const base = idsEm(PASTA_ESTILOS_BASE).filter((id) => !usuario.includes(id));
  return [...usuario.map((id) => ({ id, origem: 'usuario' as const })), ...base.map((id) => ({ id, origem: 'base' as const }))];
}

/**
 * Localiza um estilo por id (procura em `<pasta>/estilos/` e depois nos
 * estilos-base) ou por caminho (algo com `/` ou terminado em `.json`).
 */
export function localizarEstilo(ref: string, env: Ambiente = process.env): EstiloLocalizado {
  const pareceCaminho = ref.includes('/') || ref.includes('\\') || ref.endsWith('.json');
  if (pareceCaminho) {
    const caminho = resolve(ref);
    if (existsSync(caminho)) return { caminho, origem: 'caminho' };
  } else if (/^[a-z0-9]+(-[a-z0-9]+)*$/.test(ref)) {
    const doUsuario = join(pastaEstilosUsuario(env), `${ref}.json`);
    if (existsSync(doUsuario)) return { caminho: doUsuario, origem: 'usuario' };
    const deBase = join(PASTA_ESTILOS_BASE, `${ref}.json`);
    if (existsSync(deBase)) return { caminho: deBase, origem: 'base' };
  }
  const disponiveis = listarEstilos(env).map((e) => e.id);
  throw new ErroSeuEditor('estilo-inexistente', `Não encontrei o estilo "${ref}".`, {
    dica: disponiveis.length
      ? `Estilos disponíveis: ${disponiveis.join(', ')}. Também dá para passar o caminho de um arquivo .json.`
      : 'Passe o id de um estilo ou o caminho de um arquivo .json.',
    detalhes: { estilo: ref, disponiveis },
  });
}

// ---------------------------------------------------------------- tipos de legenda (V02)

export const TIPOS_LEGENDA = ['palavra-ativa', 'mista', 'caixa-progressiva', 'composicao'] as const;
export type TipoLegenda = (typeof TIPOS_LEGENDA)[number];

/** Ornamentos (V04/V15 `rabisco`; V20 os outros seis). */
export const ORNAMENTOS = ['nenhum', 'rabisco', 'pincel', 'carimbo', 'cota', 'fita-adesiva', 'giz', 'organico'] as const;
export type Ornamento = (typeof ORNAMENTOS)[number];
/** Entradas de palavra da legenda (V20). */
export const ENTRADAS_PALAVRA = ['seca', 'fantasma', 'acender', 'datilografia', 'led', 'giz', 'tinta', 'brisa'] as const;
export type EntradaPalavra = (typeof ENTRADAS_PALAVRA)[number];
/** Âncoras da legenda (V20). */
export const ANCORAS_LEGENDA = ['safe', 'peito', 'arco-cabeca', 'cenario', 'topo'] as const;
export type AncoraLegenda = (typeof ANCORAS_LEGENDA)[number];
/** Papéis da palavra na legenda `composicao` (V20). */
export const PAPEIS_PALAVRA = ['ligacao', 'normal', 'chave', 'emocao', 'virada'] as const;
export type PapelPalavra = (typeof PAPEIS_PALAVRA)[number];

/** A fonte de um papel do estilo, com a reserva do V20 para os papéis opcionais. */
export function fonteDoPapel(estilo: Pick<Estilo, 'tokens'>, papel: PapelFonteEstilo): Fonte {
  const f = estilo.tokens.fontes;
  if (papel === 'manuscrita' || papel === 'numeros' || papel === 'extra') return f[papel] ?? f[RESERVA_PAPEL[papel]];
  return f[papel];
}
/** O papel que de fato desenha `papel` (o próprio, ou a reserva quando o estilo não o declara). */
export function papelEfetivo(estilo: Pick<Estilo, 'tokens'>, papel: PapelFonteEstilo): PapelFonte | PapelFonteOpcional {
  if ((papel === 'manuscrita' || papel === 'numeros' || papel === 'extra') && !estilo.tokens.fontes[papel]) return RESERVA_PAPEL[papel];
  return papel;
}
type CaixaTexto = 'alta' | 'baixa' | 'original';

export type ProgressivaEstilo = {
  fonte?: PapelFonteEstilo;
  peso?: number;
  caixa?: CaixaTexto;
  tamanho_pct?: number;
  opacidade_futura?: number;
  transicao_ms?: number;
  fundo?: RefCor;
  opacidade_fundo?: number;
  raio?: 'pequeno' | 'medio' | 'grande';
  padding_x_px?: number;
  padding_y_px?: number;
  /** Linha fina por dentro da caixa (cor; desenhada a 55% de opacidade). Ausente: sem filete. */
  filete?: RefCor;
  /** V20: `todo` (padrão, contorna por dentro) ou `esquerda` (barra vertical na borda esquerda). */
  filete_lado?: 'todo' | 'esquerda' | 'acima-abaixo';
  /** V25: cor das palavras ainda não ditas (LED apagado), a 100%. */
  cor_futura?: RefCor;
};

/** `caixa-progressiva` com os padrões preenchidos (os de um estilo sem o objeto `progressiva`, como o Creator). */
export type Progressiva = Required<Omit<ProgressivaEstilo, 'filete' | 'cor_futura'>> & { filete: RefCor | null; cor_futura: RefCor | null };
/** Opacidade do filete da caixa progressiva. */
export const OPACIDADE_FILETE = 0.55;

type Legenda = Estilo['camera_e_legenda']['legenda'];

/** A palavra ativa tem forma própria (fonte, itálico, peso, caixa ou tamanho): a legenda mista. */
export function temFonteMista(leg: Legenda): boolean {
  const papelAtiva = leg.fonte_ativa ?? leg.fonte;
  const pesoAtiva = leg.peso_ativa ?? leg.peso;
  const caixaAtiva = leg.caixa_ativa ?? leg.caixa;
  const tamanhoAtiva = (leg.tamanho_ativa_pct ?? 100) / 100;
  return papelAtiva !== leg.fonte || !!leg.italico_ativa || pesoAtiva !== leg.peso || caixaAtiva !== leg.caixa || tamanhoAtiva !== 1;
}

/** Tipo de legenda do estilo: `legenda.tipo` ou, sem ele, `mista` se há fonte mista, senão `palavra-ativa`. */
export function tipoLegenda(leg: Legenda): TipoLegenda {
  return leg.tipo ?? (temFonteMista(leg) ? 'mista' : 'palavra-ativa');
}

/** Padding padrão da caixa, em fração do tamanho da legenda (estilo sem `padding_*_px`). */
export const PADDING_CAIXA_PADRAO = { x: 0.42, y: 0.2 };

/** Tokens da `caixa-progressiva` com os padrões (fonte, peso e caixa da legenda; caixa na cor de superfície). */
export function progressivaEfetiva(leg: Legenda): Progressiva {
  const p = leg.progressiva ?? {};
  return {
    fonte: p.fonte ?? leg.fonte,
    peso: p.peso ?? leg.peso,
    caixa: p.caixa ?? leg.caixa,
    tamanho_pct: p.tamanho_pct ?? 100,
    opacidade_futura: p.opacidade_futura ?? 0.4,
    transicao_ms: p.transicao_ms ?? 140,
    fundo: p.fundo ?? 'superficie',
    opacidade_fundo: p.opacidade_fundo ?? 0.9,
    raio: p.raio ?? 'medio',
    padding_x_px: p.padding_x_px ?? Math.round(PADDING_CAIXA_PADRAO.x * leg.tamanho_px),
    padding_y_px: p.padding_y_px ?? Math.round(PADDING_CAIXA_PADRAO.y * leg.tamanho_px),
    filete: p.filete ?? null,
    filete_lado: p.filete_lado ?? 'todo',
    cor_futura: p.cor_futura ?? null,
  };
}

// ---------------------------------------------------------------- validação

function ehHex(v: string): boolean {
  return /^#[0-9A-Fa-f]{3,8}$/.test(v);
}

/** Regras que o JSON Schema não expressa: referências entre campos e faixas coerentes. */
function validarSemantica(e: Estilo): Problema[] {
  const problemas: Problema[] = [];
  const add = (caminho: string, mensagem: string) => problemas.push({ caminho, codigo: 'valor', mensagem });
  const cores = Object.keys(e.tokens.cores);
  const leg = e.camera_e_legenda.legenda;

  // V20: eixos de fonte variável: etiqueta de 4 letras do Google Fonts; o peso fica em `pesos`.
  for (const [papel, f] of Object.entries(e.tokens.fontes)) {
    for (const eixo of Object.keys(f?.eixos ?? {})) {
      if (!/^[A-Za-z]{4}$/.test(eixo)) add(`tokens.fontes.${papel}.eixos.${eixo}`, `\`tokens.fontes.${papel}.eixos\`: "${eixo}" não é uma etiqueta de eixo (4 letras, ex.: SOFT, opsz, wdth).`);
      else if (eixo === 'wght') add(`tokens.fontes.${papel}.eixos.wght`, `\`tokens.fontes.${papel}.eixos\`: o peso vai em \`pesos\`, não em \`wght\`.`);
    }
  }

  const refsCor: [string, string | undefined][] = [
    ['camera_e_legenda.legenda.cor_ativa', leg.cor_ativa],
    ['camera_e_legenda.legenda.cor_inativa', leg.cor_inativa],
    ['camera_e_legenda.legenda.fundo_ativa', leg.fundo_ativa],
    ['camera_e_legenda.legenda.contorno.cor', leg.contorno.cor],
    ['camera_e_legenda.legenda.progressiva.fundo', leg.progressiva?.fundo],
    ['camera_e_legenda.legenda.progressiva.filete', leg.progressiva?.filete],
    ['camera_e_legenda.legenda.progressiva.cor_futura', leg.progressiva?.cor_futura],
    ['tokens.reforco_texto.cor', e.tokens.reforco_texto?.cor],
    ['camera_e_legenda.looks.cor_tinta', e.camera_e_legenda.looks?.cor_tinta],
    ['camera_e_legenda.looks.cor_flash', e.camera_e_legenda.looks?.cor_flash],
    ['tokens.tipografia.brilho_destaque.cor', e.tokens.tipografia?.brilho_destaque?.cor],
    ...Object.entries(leg.composicao ?? {}).map(([papel, c]) => [`camera_e_legenda.legenda.composicao.${papel}.cor`, typeof c === 'object' ? c.cor : undefined] as [string, string | undefined]),
  ];
  for (const [caminho, valor] of refsCor) {
    if (valor !== undefined && !ehHex(valor) && !cores.includes(valor)) {
      add(caminho, `\`${caminho}\` cita a cor "${valor}", que não existe em \`tokens.cores\` (cores: ${cores.join(', ')}).`);
    }
  }
  if (leg.destaque_ativa === 'caixa' && leg.fundo_ativa === undefined) {
    add('camera_e_legenda.legenda.fundo_ativa', 'Falta o campo `camera_e_legenda.legenda.fundo_ativa`, obrigatório quando `destaque_ativa` é "caixa".');
  }
  const fonte = e.tokens.fontes[leg.fonte];
  if (fonte && !fonte.pesos.includes(leg.peso)) {
    add(
      'camera_e_legenda.legenda.peso',
      `\`camera_e_legenda.legenda.peso\` é ${leg.peso}, mas a fonte "${leg.fonte}" (${fonte.familia}) só tem os pesos ${fonte.pesos.join(', ')} em \`tokens.fontes.${leg.fonte}.pesos\`.`,
    );
  }
  // Legenda em fonte mista (V02): a fonte da palavra ativa precisa ter o peso e, se for itálica, as faces itálicas.
  if (leg.fonte_ativa || leg.peso_ativa !== undefined || leg.italico_ativa) {
    const papel = leg.fonte_ativa ?? leg.fonte;
    const fa = fonteDoPapel(e, papel);
    if (fa && leg.peso_ativa !== undefined && !fa.pesos.includes(leg.peso_ativa)) {
      add(
        'camera_e_legenda.legenda.peso_ativa',
        `\`camera_e_legenda.legenda.peso_ativa\` é ${leg.peso_ativa}, mas a fonte "${papel}" (${fa.familia}) só tem os pesos ${fa.pesos.join(', ')} em \`tokens.fontes.${papel}.pesos\`.`,
      );
    }
    if (fa && leg.italico_ativa && !fa.italico) {
      add(
        'camera_e_legenda.legenda.italico_ativa',
        `\`camera_e_legenda.legenda.italico_ativa\` pede itálico, mas a fonte "${papel}" (${fa.familia}) não tem \`italico: true\` em \`tokens.fontes.${papel}\`.`,
      );
    }
  }
  // Caixa progressiva (V02): a fonte dela precisa ter o peso.
  if (leg.progressiva && (leg.progressiva.fonte || leg.progressiva.peso !== undefined)) {
    const pr = progressivaEfetiva(leg);
    const fp = fonteDoPapel(e, pr.fonte);
    if (fp && !fp.pesos.includes(pr.peso)) {
      add(
        'camera_e_legenda.legenda.progressiva.peso',
        `\`camera_e_legenda.legenda.progressiva.peso\` é ${pr.peso}, mas a fonte "${pr.fonte}" (${fp.familia}) só tem os pesos ${fp.pesos.join(', ')} em \`tokens.fontes.${pr.fonte}.pesos\`.`,
      );
    }
  }
  // Legenda `composicao` (V20): a fonte de cada papel precisa ter o peso e, se pedir itálico, as faces itálicas.
  for (const [papel, c] of Object.entries(leg.composicao ?? {})) {
    if (typeof c !== 'object' || !c.fonte) continue;
    const f = fonteDoPapel(e, c.fonte);
    if (c.peso !== undefined && !f.pesos.includes(c.peso)) {
      add(`camera_e_legenda.legenda.composicao.${papel}.peso`, `\`camera_e_legenda.legenda.composicao.${papel}.peso\` é ${c.peso}, mas a fonte "${c.fonte}" (${f.familia}) só tem os pesos ${f.pesos.join(', ')}.`);
    }
    if (c.italico && !f.italico) {
      add(`camera_e_legenda.legenda.composicao.${papel}.italico`, `\`camera_e_legenda.legenda.composicao.${papel}.italico\` pede itálico, mas a fonte "${c.fonte}" (${f.familia}) não tem \`italico: true\`.`);
    }
  }
  // Regras de nicho (V20): ids sem repetir.
  const ids = (e.regras_conteudo?.proibidos ?? []).map((r) => r.id);
  for (const id of ids.filter((x, i) => ids.indexOf(x) !== i)) add('regras_conteudo.proibidos', `\`regras_conteudo.proibidos\` repete o id "${id}".`);
  if (e.regras_conteudo?.exigidos?.includes('aviso') && !e.regras_conteudo.aviso_padrao) {
    add('regras_conteudo.aviso_padrao', 'Falta `regras_conteudo.aviso_padrao`, obrigatório quando `exigidos` tem "aviso".');
  }
  if (e.tokens.tipografia?.destaque === 'italico' && !e.tokens.fontes.display.italico) {
    add('tokens.tipografia.destaque', '`tokens.tipografia.destaque` é "italico", mas a fonte display não tem `italico: true` em `tokens.fontes.display`.');
  }
  const [min, max] = e.movimento.ritmo.intervalo_corte_s;
  if (min > max) {
    add('movimento.ritmo.intervalo_corte_s', `\`movimento.ritmo.intervalo_corte_s\` deve ser [mínimo, máximo] (recebido: [${min}, ${max}]).`);
  }
  if (e.cortes.respiro_ms * 2 >= e.cortes.silencio_min_ms) {
    add(
      'cortes.respiro_ms',
      `\`cortes.respiro_ms\` (${e.cortes.respiro_ms}) deve ser menor que a metade de \`cortes.silencio_min_ms\` (${e.cortes.silencio_min_ms}): o respiro fica dos dois lados do corte.`,
    );
  }
  if (e.som.musica.volume_fala_db > e.som.musica.volume_pausa_db) {
    add('som.musica.volume_fala_db', '`som.musica.volume_fala_db` deve ser menor ou igual a `som.musica.volume_pausa_db`: a música abaixa durante a fala.');
  }
  const sa = e.tokens.safe_area;
  if (sa.topo + sa.base >= 1920 || sa.esquerda + sa.direita >= 1080) {
    add('tokens.safe_area', '`tokens.safe_area` não deixa área útil no quadro de 1080×1920.');
  }
  return problemas;
}

/** Valida um estilo: JSON Schema e, se ele passar, as regras entre campos. Lista vazia = válido. */
export function validarEstilo(valor: unknown): Problema[] {
  const problemas = validarEsquema(valor, esquemaEstilo());
  if (problemas.length) return problemas;
  return validarSemantica(valor as Estilo);
}

export function erroEstiloInvalido(caminho: string, problemas: Problema[]): ErroSeuEditor {
  const n = problemas.length;
  return new ErroSeuEditor(
    'estilo-invalido',
    `O estilo "${basename(caminho)}" tem ${n === 1 ? 'um problema' : `${n} problemas`}:\n` +
      problemas.map((p) => `- ${p.mensagem}`).join('\n'),
    {
      dica: 'Corrija o arquivo e rode `seueditor estilo validar` de novo. O contrato está em .motor/estilos/estilo.schema.json.',
      detalhes: { caminho, problemas },
      dados: { valido: false, caminho, problemas },
    },
  );
}

/** Lê o JSON do arquivo (sem validar). Lança `estilo-inexistente` ou `json-invalido`. */
export function lerJsonEstilo(caminho: string): unknown {
  let texto: string;
  try {
    texto = readFileSync(caminho, 'utf8');
  } catch {
    throw new ErroSeuEditor('estilo-inexistente', `Não encontrei o arquivo de estilo "${caminho}".`, {
      detalhes: { caminho },
    });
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

/** Lê e valida um estilo. Lança `estilo-invalido` com todos os problemas. */
export function lerEstilo(caminho: string): Estilo {
  const valor = lerJsonEstilo(caminho);
  const problemas = validarEstilo(valor);
  if (problemas.length) throw erroEstiloInvalido(caminho, problemas);
  return valor as Estilo;
}

/** Localiza (por id ou caminho) e lê um estilo válido. */
export function carregarEstilo(ref: string, env: Ambiente = process.env): { estilo: Estilo } & EstiloLocalizado {
  const local = localizarEstilo(ref, env);
  return { estilo: lerEstilo(local.caminho), ...local };
}

// ---------------------------------------------------------------- marca

/** Luminância relativa (WCAG) de uma cor hexadecimal. */
export function luminancia(hex: string): number {
  let h = hex.slice(1);
  if (h.length === 3 || h.length === 4) h = [...h.slice(0, 3)].map((c) => c + c).join('');
  const canais = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  const [r, g, b] = canais.map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)) as [number, number, number];
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Preto ou branco, o que tiver mais contraste sobre `fundo`. */
export function corLegivelSobre(fundo: string): string {
  const l = luminancia(fundo);
  return (l + 0.05) / 0.05 >= 1.05 / (l + 0.05) ? '#000000' : '#FFFFFF';
}

export type EstiloComMarca = {
  estilo: Estilo;
  marca: Marca | null;
  avisos: Mensagem[];
};

/**
 * Junta a marca ao estilo. Sobrescreve SÓ cores (`tokens.cores`), fontes
 * (`tokens.fontes`) e logo (que fica na marca); movimento, ritmo, câmera,
 * legenda, som e cortes continuam os do estilo. Não altera o estilo recebido.
 */
export function aplicarMarca(estilo: Estilo, marca: Marca | null | undefined): EstiloComMarca {
  const avisos: Mensagem[] = [];
  const final = structuredClone(estilo);
  if (!marca) return { estilo: final, marca: null, avisos };

  Object.assign(final.tokens.cores, marca.cores);
  // Acento novo sem cor de texto sobre ele: escolhe preto ou branco pelo contraste.
  if (marca.cores.acento && !marca.cores.sobre_acento) {
    final.tokens.cores.sobre_acento = corLegivelSobre(marca.cores.acento);
  }

  for (const [papel, fonte] of Object.entries(marca.fontes) as [PapelFonte, NonNullable<Marca['fontes'][PapelFonte]>][]) {
    const atual = final.tokens.fontes[papel];
    const nova: Fonte = { familia: fonte.familia, pesos: fonte.pesos ?? atual.pesos, fallback: atual.fallback };
    // Itálico é do estilo (destaque, legenda mista): a fonte da marca herda o pedido.
    if (atual.italico) nova.italico = true;
    final.tokens.fontes[papel] = nova;
  }

  // A legenda precisa de um peso que a fonte tenha.
  const leg = final.camera_e_legenda.legenda;
  const pesos = final.tokens.fontes[leg.fonte].pesos;
  if (!pesos.includes(leg.peso)) {
    const maisPerto = [...pesos].sort((a, b) => Math.abs(a - leg.peso) - Math.abs(b - leg.peso) || b - a)[0]!;
    avisos.push({
      codigo: 'peso-legenda-ajustado',
      mensagem: `A fonte da legenda da marca não tem o peso ${leg.peso} pedido pelo estilo; usei ${maisPerto}.`,
      dica: `Para manter ${leg.peso}, inclua o peso no perfil: fonte_${leg.fonte}: ${final.tokens.fontes[leg.fonte].familia} (${[...pesos, leg.peso].sort((a, b) => a - b).join(', ')}).`,
    });
    leg.peso = maisPerto;
  }
  // E a palavra ativa da legenda mista (V02), um peso que a fonte dela tenha (sem aviso: é detalhe do estilo).
  if (leg.peso_ativa !== undefined) {
    const pa = fonteDoPapel(final, leg.fonte_ativa ?? leg.fonte).pesos;
    if (!pa.includes(leg.peso_ativa)) leg.peso_ativa = [...pa].sort((a, b) => Math.abs(a - leg.peso_ativa!) - Math.abs(b - leg.peso_ativa!) || b - a)[0]!;
  }
  // E a caixa progressiva (V02), idem.
  if (leg.progressiva?.peso !== undefined) {
    const pp = fonteDoPapel(final, leg.progressiva.fonte ?? leg.fonte).pesos;
    const alvo = leg.progressiva.peso;
    if (!pp.includes(alvo)) leg.progressiva.peso = [...pp].sort((a, b) => Math.abs(a - alvo) - Math.abs(b - alvo) || b - a)[0]!;
  }

  const problemas = validarEstilo(final);
  if (problemas.length) throw erroEstiloInvalido(`${estilo.id} + perfil.md`, problemas);
  return { estilo: final, marca, avisos };
}

// ---------------------------------------------------------------- CSS

/** Uma face de fonte para o `@font-face` (veja `fontes.ts`). */
export type FaceCss = {
  familia: string;
  peso: number;
  estilo: 'normal' | 'italic';
  /** Caminho absoluto do .woff2. */
  caminho: string;
  unicodeRange?: string;
  /** V26: eixos fixados na instância (`tokens.fontes.<papel>.eixos`); viram `font-variation-settings`. */
  eixos?: Record<string, number>;
};

export type OpcoesCss = {
  marca?: Marca | null;
  /** Faces em cache; cada uma vira um `@font-face`. */
  faces?: FaceCss[];
  /** Como o CSS aponta para o arquivo da fonte. Padrão: URL `file://` absoluta. */
  urlFonte?: (face: FaceCss) => string;
};

const kebab = (s: string) => s.replace(/_/g, '-');
const px = (n: number) => `${n}px`;
const ms = (n: number) => `${n}ms`;
const s = (n: number) => `${n}s`;
/** String CSS entre aspas duplas. */
export function textoCss(v: string): string {
  return `"${v.replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\a ')}"`;
}
const familiaCss = (f: Fonte) => `${textoCss(f.familia)}, ${f.fallback}`;
/** Opacidade padrão da tarja de reforço dos blocos de texto (`tokens.reforco_texto.opacidade`). */
export const REFORCO_TEXTO_OPACIDADE = 0.7;
/** Contorno padrão das palavras grandes da ênfase (`tokens.tipografia.contorno_titulo_px`), o do Dinâmico/Creator. */
export const CONTORNO_TITULO_PX = 6;
export const refCor = (v: string) => (ehHex(v) ? v.toUpperCase() : `var(--cor-${kebab(v)})`);
const CAIXA: Record<Estilo['camera_e_legenda']['legenda']['caixa'], string> = {
  alta: 'uppercase',
  baixa: 'lowercase',
  original: 'none',
};

export type VariavelCss = { nome: string; valor: string; grupo: string };

/** Halo padrão do brilho do destaque (V20). */
export const BRILHO_PADRAO = { raio_px: 24, intensidade: 0.7 };

/** `text-shadow` do brilho do destaque (V20): núcleo fino e dois halos; `none` sem brilho. */
export function brilhoCss(b: { cor: RefCor; raio_px?: number; intensidade?: number } | undefined): string {
  if (!b) return 'none';
  const c = refCor(b.cor);
  const r = b.raio_px ?? BRILHO_PADRAO.raio_px;
  const i = b.intensidade ?? BRILHO_PADRAO.intensidade;
  if (r <= 0 || i <= 0) return 'none';
  return `0 0 ${Math.max(1, Math.round(r / 12))}px ${c}, 0 0 ${r}px color-mix(in srgb, ${c} ${Math.round(i * 100)}%, transparent), 0 0 ${2 * r}px color-mix(in srgb, ${c} ${Math.round(i * 50)}%, transparent)`;
}

/**
 * Variáveis CSS do estilo (já com a marca aplicada, se houver). A ordem e os
 * nomes são o contrato documentado em `estilos/TOKENS.md`.
 */
export function variaveisCss(estilo: Estilo, marca: Marca | null = null): VariavelCss[] {
  const t = estilo.tokens;
  const m = estilo.movimento;
  const leg = estilo.camera_e_legenda.legenda;
  const lista: VariavelCss[] = [];
  const v = (grupo: string, nome: string, valor: string | number) => lista.push({ grupo, nome: `--${nome}`, valor: String(valor) });

  for (const [nome, cor] of Object.entries(t.cores)) v('cores', `cor-${kebab(nome)}`, cor.toUpperCase());

  for (const papel of ['display', 'corpo', 'legenda'] as const) {
    const f = t.fontes[papel];
    v('fontes', `fonte-${papel}`, familiaCss(f));
    v('fontes', `peso-${papel}-normal`, Math.min(...f.pesos));
    v('fontes', `peso-${papel}-forte`, Math.max(...f.pesos));
  }
  // Papéis opcionais (V20): sem eles no estilo, a mesma família da reserva (display ou corpo).
  for (const papel of ['manuscrita', 'numeros', 'extra'] as const) {
    const f = fonteDoPapel(estilo, papel);
    v('fontes', `fonte-${papel}`, familiaCss(f));
    v('fontes', `peso-${papel}-normal`, Math.min(...f.pesos));
    v('fontes', `peso-${papel}-forte`, Math.max(...f.pesos));
  }
  for (const [nome, n] of Object.entries(t.tamanhos)) v('tamanhos', `tamanho-${kebab(nome)}`, px(n));
  for (const [nome, n] of Object.entries(t.raios)) v('raios', `raio-${kebab(nome)}`, px(n));
  for (const [nome, valor] of Object.entries(t.sombras)) v('sombras', `sombra-${kebab(nome)}`, valor);
  for (const [nome, n] of Object.entries(t.espacamentos)) v('espacamentos', `espaco-${kebab(nome)}`, px(n));
  for (const [nome, n] of Object.entries(t.safe_area)) v('safe-area', `safe-${kebab(nome)}`, px(n));
  v('safe-area', 'textura', t.textura ?? 'nenhuma');
  // V20: a textura em CSS, para quem pinta um fundo de tela cheia (veja texturas.ts).
  const tx = cssTextura(estilo);
  v('safe-area', 'textura-fundo', tx.fundo);
  v('safe-area', 'textura-tamanho', tx.tamanho);
  v('safe-area', 'textura-posicao', tx.posicao);
  // V04 (decisão provisória): o ornamento sai em variável para os blocos de traço à mão (`rabisco` no Pop/Cor).
  v('safe-area', 'ornamento', t.ornamento ?? 'nenhum');
  v('safe-area', 'faixa-seguranca', t.faixa_seguranca ? 1 : 0);
  v('safe-area', 'moldura', t.moldura ?? 'nenhuma');
  v('reforco', 'reforco-texto-cor', refCor(t.reforco_texto?.cor ?? 'fundo'));
  v('reforco', 'reforco-texto-opacidade', t.reforco_texto?.opacidade ?? REFORCO_TEXTO_OPACIDADE);
  v('tipografia', 'contorno-titulo', px(t.tipografia?.contorno_titulo_px ?? CONTORNO_TITULO_PX));
  v('tipografia', 'destaque-estilo', t.tipografia?.destaque ?? 'tarja');
  v('tipografia', 'destaque-caixa', CAIXA[t.tipografia?.caixa_destaque ?? 'alta']);
  v('tipografia', 'brilho-destaque', brilhoCss(t.tipografia?.brilho_destaque));
  v('tipografia', 'marca-texto', t.tipografia?.marca_texto ? 1 : 0);
  v('tipografia', 'tarja-inclinacao', `${t.tipografia?.tarja_inclinacao_graus ?? 0}deg`);
  v('tipografia', 'tracking-titulo', `${t.tipografia?.tracking_titulo ?? 0}em`);
  v('tipografia', 'textura-texto', t.tipografia?.textura_texto ?? 'nenhuma');

  for (const [nome, e] of Object.entries(m.easings)) v('movimento', `easing-${kebab(nome)}`, e);
  for (const [nome, n] of Object.entries(m.duracoes_ms)) {
    v('movimento', nome === 'stagger' || nome === 'permanencia_min' ? kebab(nome) : `duracao-${kebab(nome)}`, ms(n));
  }
  for (const [nome, n] of Object.entries(m.mola)) v('movimento', `mola-${kebab(nome)}`, n);
  v('movimento', 'punch-in-escala', m.punch_in.escala);
  v('movimento', 'punch-in-duracao', ms(m.punch_in.duracao_ms));
  v('movimento', 'ritmo-intervalo-min', s(m.ritmo.intervalo_corte_s[0]));
  v('movimento', 'ritmo-intervalo-max', s(m.ritmo.intervalo_corte_s[1]));
  v('movimento', 'ritmo-max-motion-seguido', s(m.ritmo.max_motion_seguido_s));
  v('movimento', 'densidade-motion', m.ritmo.densidade_motion);
  v('movimento', 'transicao-padrao', m.ritmo.transicao_padrao);
  v('movimento', 'desfoque-entrada', px(m.desfoque_entrada_px ?? 0));
  v('movimento', 'punch-in-modo', m.punch_in.modo ?? 'seco');
  v('movimento', 'cortar-na-batida', m.ritmo.cortar_na_batida ? 1 : 0);
  v('movimento', 'respiracao-inspirar', s(m.respiracao?.inspirar_s ?? 0));
  v('movimento', 'respiracao-expirar', s(m.respiracao?.expirar_s ?? 0));

  v('legenda', 'legenda-fonte', `var(--fonte-${leg.fonte})`);
  v('legenda', 'legenda-peso', leg.peso);
  v('legenda', 'legenda-tamanho', px(leg.tamanho_px));
  v('legenda', 'legenda-caixa', CAIXA[leg.caixa]);
  v('legenda', 'legenda-cor-ativa', refCor(leg.cor_ativa));
  v('legenda', 'legenda-cor-inativa', refCor(leg.cor_inativa));
  v('legenda', 'legenda-destaque-ativa', leg.destaque_ativa);
  v('legenda', 'legenda-fundo-ativa', leg.fundo_ativa ? refCor(leg.fundo_ativa) : 'transparent');
  v('legenda', 'legenda-escala-ativa', leg.escala_ativa);
  v('legenda', 'legenda-contorno-cor', refCor(leg.contorno.cor));
  v('legenda', 'legenda-contorno-largura', px(leg.contorno.largura_px));
  v('legenda', 'legenda-sombra', leg.sombra === 'nenhuma' ? 'none' : `var(--sombra-${leg.sombra})`);
  v('legenda', 'legenda-posicao', leg.posicao);
  v('legenda', 'legenda-linha-base', `${leg.linha_base_pct}%`);
  v('legenda', 'legenda-max-palavras', leg.max_palavras_por_linha);
  v('legenda', 'legenda-max-linhas', leg.max_linhas);
  v('legenda', 'legenda-max-chars', leg.max_chars_por_linha);
  // Tipo de legenda (V02): o do estilo; o compor pode trocar por vídeo (plano ou aprendizado) no plano da legenda.
  const tipo = tipoLegenda(leg);
  v('legenda', 'legenda-tipo', tipo);
  // Legenda em fonte mista (V02). `--legenda-mista` é 1 quando o tipo do estilo é `mista`; os
  // `--legenda-ativa-*` saem sempre (sem os campos, iguais à palavra inativa).
  const papelAtiva = leg.fonte_ativa ?? leg.fonte;
  const pesoAtiva = leg.peso_ativa ?? leg.peso;
  const caixaAtiva = leg.caixa_ativa ?? leg.caixa;
  const tamanhoAtiva = (leg.tamanho_ativa_pct ?? 100) / 100;
  v('legenda', 'legenda-mista', tipo === 'mista' ? 1 : 0);
  v('legenda', 'legenda-ativa-fonte', `var(--fonte-${papelAtiva})`);
  v('legenda', 'legenda-ativa-estilo', leg.italico_ativa ? 'italic' : 'normal');
  v('legenda', 'legenda-ativa-peso', pesoAtiva);
  v('legenda', 'legenda-ativa-caixa', CAIXA[caixaAtiva]);
  v('legenda', 'legenda-ativa-tamanho', tamanhoAtiva);
  // Caixa progressiva (V02): saem sempre (com os padrões), para o plano poder escolher o tipo por vídeo.
  const pr = progressivaEfetiva(leg);
  v('legenda', 'legenda-opacidade-futura', pr.opacidade_futura);
  v('legenda', 'legenda-transicao-palavra', ms(pr.transicao_ms));
  v('legenda', 'legenda-caixa-fonte', `var(--fonte-${pr.fonte})`);
  v('legenda', 'legenda-caixa-peso', pr.peso);
  v('legenda', 'legenda-caixa-caixa', CAIXA[pr.caixa]);
  v('legenda', 'legenda-caixa-tamanho', pr.tamanho_pct / 100);
  v('legenda', 'legenda-caixa-cor', refCor(pr.fundo));
  v('legenda', 'legenda-caixa-opacidade', pr.opacidade_fundo);
  v('legenda', 'legenda-caixa-raio', `var(--raio-${pr.raio})`);
  v('legenda', 'legenda-caixa-padding-x', px(pr.padding_x_px));
  v('legenda', 'legenda-caixa-padding-y', px(pr.padding_y_px));
  v('legenda', 'legenda-caixa-filete', pr.filete ? `color-mix(in srgb, ${refCor(pr.filete)} ${Math.round(OPACIDADE_FILETE * 100)}%, transparent)` : 'transparent');
  v('legenda', 'legenda-caixa-filete-lado', pr.filete_lado);
  // V20: entrada de cada palavra, arranjo das linhas e onde a legenda mora.
  v('legenda', 'legenda-entrada', leg.entrada_palavra ?? 'seca');
  v('legenda', 'legenda-disposicao', leg.disposicao ?? 'linha');
  v('legenda', 'legenda-ancora', leg.ancora ?? 'safe');

  v('marca', 'marca-nome', textoCss(marca?.nome ?? ''));
  v('marca', 'marca-arroba', textoCss(marca?.arroba ?? ''));
  // Logo que não existe (o perfil já avisou) vira `none`, para o bloco cair no fallback.
  const logo = marca?.logo && existsSync(marca.logo) ? marca.logo : null;
  v('marca', 'marca-logo', logo ? `url(${textoCss(pathToFileURL(logo).href)})` : 'none');
  return lista;
}

/** `font-variation-settings` dos eixos (`"SOFT" 100, "WONK" 0`). */
export function variacaoCss(eixos: Readonly<Record<string, number>>): string {
  return Object.entries(eixos)
    .filter(([k]) => k !== 'wght' && k !== 'ital')
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${textoCss(k)} ${v}`)
    .join(', ');
}

/**
 * V26: os eixos de todos os papéis juntos (o primeiro valor de cada etiqueta vale), para a regra
 * global de `font-variation-settings`; uma família sem o eixo o ignora. null sem eixos (os estilos de antes).
 */
export function variacaoDoEstilo(estilo: Estilo): string | null {
  const todos: Record<string, number> = {};
  for (const f of Object.values(estilo.tokens.fontes)) for (const [k, v] of Object.entries(f?.eixos ?? {})) if (!(k in todos)) todos[k] = v;
  const css = variacaoCss(todos);
  return css || null;
}

/** Gera o CSS: `@font-face` das fontes em cache e o bloco `:root { ... }`. */
export function gerarCss(estilo: Estilo, opcoes: OpcoesCss = {}): string {
  const marca = opcoes.marca ?? null;
  const urlFonte = opcoes.urlFonte ?? ((f: FaceCss) => pathToFileURL(f.caminho).href);
  const linhas: string[] = [
    `/* Seu Editor: estilo ${estilo.id} v${estilo.versao}${marca ? ' + marca do perfil.md' : ''}.`,
    '   Gerado por `seueditor estilo css`. Não edite à mão: mude o estilo ou o perfil e gere de novo.',
    '   Nomes das variáveis: .motor/estilos/TOKENS.md */',
    '',
  ];
  for (const f of opcoes.faces ?? []) {
    linhas.push(
      '@font-face {',
      `  font-family: ${textoCss(f.familia)};`,
      `  font-style: ${f.estilo};`,
      `  font-weight: ${f.peso};`,
      '  font-display: block;',
      `  src: url(${textoCss(urlFonte(f))}) format("woff2");`,
      ...(f.unicodeRange ? [`  unicode-range: ${f.unicodeRange};`] : []),
      ...(f.eixos ? [`  font-variation-settings: ${variacaoCss(f.eixos)};`] : []),
      '}',
    );
  }
  if (opcoes.faces?.length) linhas.push('');
  // V26: eixos de fonte variável (`tokens.fontes.<papel>.eixos`). O arquivo baixado já é a instância com o
  // eixo fixado; a regra garante o valor também se a face for variável. Só sai quando algum papel tem eixos.
  const variacao = variacaoDoEstilo(estilo);
  if (variacao) linhas.push(`html, body, #main, [data-composition-id] { font-variation-settings: ${variacao}; }`, '');
  linhas.push(':root {');
  let grupo = '';
  for (const v of variaveisCss(estilo, marca)) {
    if (v.grupo !== grupo) {
      if (grupo) linhas.push('');
      linhas.push(`  /* ${v.grupo} */`);
      grupo = v.grupo;
    }
    linhas.push(`  ${v.nome}: ${v.valor};`);
  }
  linhas.push('}', '');
  return linhas.join('\n');
}
