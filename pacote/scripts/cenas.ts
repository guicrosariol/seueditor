// Cenas sob medida (V10, DV4): o nível 3 de primeira classe.
//
// - `criarCena`: copia um padrão de `motion/cenas/` para `projetos/<p>/cenas/<evento>.html` e
//   calcula as `marcas` (os instantes de cada item da cena) a partir das `ancoras` da fala,
//   na transcrição. A regra do dono: a cena ilustra EXATAMENTE a frase em que entra; o evento
//   precisa de `fala` (a frase, como se ouve) e de `nota` (por que esta cena para esta frase).
// - `validarCena`: o QA do contrato só da cena, antes de entrar na composição: estrutura,
//   APIs proibidas, rede, fontes, `max_chars` (maxLength/maxItems), safe zone, texto na borda,
//   texto vazando, erros de página, a fala e o custo (tempo por quadro e por cena; total do vídeo).
// - `previaCena`: rascunho só da cena (HyperFrames `--quality draft`) com o vídeo por baixo,
//   e uma folha de quadros.
//
// A cena roda numa composição mínima em `trabalho/cenas/<evento>/`: os assets do estilo do
// plano, o rosto da edição (o mesmo do compor), a cena no instante 0 com `inicio_s` = o início
// do evento na edição (as zonas e o rosto seguem o tempo da edição) e, se a composição do
// projeto já existe, o trecho do vídeo base por baixo.

import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, relative, resolve } from 'node:path';
import type { Mensagem } from './cli.ts';
import { lerCatalogoMotion, PASTA_MOTION } from './catalogo.ts';
import { lerTimeline, montarRostoEdicao, PASTA_COMPOSICAO, rostoDoClipe } from './composicao.ts';
import type { Timeline } from './cortes.ts';
import type { SfxPadraoCena } from './sfx-denso.ts';
import { ARQUIVO_DECUPAGEM, conferirFala, FALA_MIN_FRACAO, lerJsonDecupagem, validarDecupagem, type EventoResolvido, type PalavraFalada } from './decupagem.ts';
import { ErroSeuEditor, ErroUso } from './erros.ts';
import { carregarEstiloEfetivo } from './aprendizado.ts';
import { ESTILO_PADRAO } from './estilo.ts';
import { gerarFolha } from './folha.ts';
import { normalizarPalavra } from './legenda.ts';
import { ADIANTO_S, escAttr, estiloParaComposicao, gravarAssetsEstilo, jsonScript, padroesDaCena, valoresDaInstancia, variaveisDeclaradas, type VariavelDeclarada } from './montagem.ts';
import { executarBinario, type PaginaChrome } from './motor.ts';
import { pastaSeuEditor } from './pastas.ts';
import { lerProjeto } from './projeto.ts';
import { analisarEtapas, analisarTextoNaBorda, analisarVisual, resumir, safeEfetiva, type ItemQa, type ResumoQa } from './qa.ts';
import { FPS_QA, medirComposicao } from './qa-medicao.ts';
import { amostraEm, type ArquivoRosto } from './rastreamento.ts';
import { renderHf } from './saida.ts';
import { gravarJson } from './transcricao.ts';
import { variaveisCss } from './estilo.ts';
import { estadoDoLayout } from './layout.ts';
import { conferirRotulosNaFala, htmlComIlustracao, htmlComIlustracoes, ilustracaoDaCena, ilustracoesDaCena, ilustracoesDasEtapas, lerIlustracoes, PADROES_COM_ILUSTRACAO, textosDaCena, textosDaEtapa } from './ilustracoes.ts';
import { ehCenaContinua, fimDaEtapa, marcasDasEtapas, tempoDasEtapas, type EtapaPlano } from './explicacao-continua.ts';

const FPS = 30;
const Q = 1 / FPS;
export const PASTA_PADROES_CENA = join(PASTA_MOTION, 'cenas');
export const PASTA_CENAS_PROJETO = 'cenas';
export const PASTA_TRABALHO_CENAS = join('trabalho', 'cenas');
export const PASTA_PREVIA_CENAS = join('previa', 'cenas');
export const ARQUIVO_VALIDACAO = 'validacao.json';

// ------------------------------------------------------------ limites de custo (DV4)

/**
 * Limite de custo de render (DV4, obrigatório). Decisão provisória do V10 (docs/v2/decisoes-provisorias):
 * - por quadro: quanto o Chrome do motor leva para pôr a cena no quadro e capturá-lo (seek +
 *   captura em 1080×1920, mediana de `amostras` quadros), o mesmo trabalho do render por quadro;
 * - por cena: esse tempo × os quadros da cena (estimativa do render da cena);
 * - por vídeo: a soma das estimativas de todas as cenas de nível 3 do plano.
 * Aviso: o agente segue, mas simplifica se puder. Falha: a cena não passa no `cena validar`.
 * Calibrado no caso 1 (Chrome do motor, Apple M-series): os 7 padrões ficam em 30–45 ms por quadro.
 */
export const LIMITES_CUSTO = {
  msPorQuadro: { aviso: 120, falha: 400 },
  cenaS: { aviso: 20, falha: 60 },
  videoS: { aviso: 60, falha: 180 },
  /** Quantos quadros da cena são cronometrados (espaçados por igual). */
  amostras: 24,
} as const;

/**
 * Legibilidade e ocupação (V10, rodada 2). Decisões provisórias:
 * - fonte mínima: nenhum texto da cena fica abaixo do menor texto aceito nos blocos do catálogo
 *   (`--tamanho-rotulo` do Tech Mono, 30 px em 1080×1920), medido no tamanho efetivo (fonte × escala
 *   dos embrulhos) e por pelo menos `fonteMinS` seguidos (as entradas que crescem de pequeno não contam);
 * - ocupação em tela cheia: o conteúdo cobre pelo menos `ocupacaoMin` da altura da área da cena
 *   (zona `cena-tela-cheia`) no fim do primeiro terço da cena e no quadro em que tudo já entrou
 *   (rodada 3: pega a área vazia "esperando" o resto entrar; os itens futuros ficam no lugar, apagados).
 */
export const LIMITES_CENA = {
  fonteMinPx: 30,
  fonteMinS: 0.3,
  ocupacaoMin: 0.55,
  /** V19: contraste mínimo do texto contra o fundo próprio na explicação contínua (texto grande, WCAG AA). */
  contrasteMin: 3,
} as const;

export type CustoCena = {
  /** ms por quadro com a cena (seek + captura; mediana das amostras). */
  msPorQuadro: number;
  /** ms por quadro do mesmo quadro sem a cena, e a diferença (o que a cena acrescenta). */
  msSemCena: number;
  msAMais: number;
  quadros: number;
  /** Estimativa do render desta cena (s): msPorQuadro × quadros. */
  estimativaS: number;
  /** Render real da prévia (s), se `cena previa` já rodou. */
  previaS?: number;
};

export function avaliarCusto(c: Pick<CustoCena, 'msPorQuadro' | 'estimativaS'>): 'ok' | 'aviso' | 'falha' {
  const L = LIMITES_CUSTO;
  if (c.msPorQuadro > L.msPorQuadro.falha || c.estimativaS > L.cenaS.falha) return 'falha';
  if (c.msPorQuadro > L.msPorQuadro.aviso || c.estimativaS > L.cenaS.aviso) return 'aviso';
  return 'ok';
}

export function avaliarCustoVideo(totalS: number): 'ok' | 'aviso' | 'falha' {
  if (totalS > LIMITES_CUSTO.videoS.falha) return 'falha';
  if (totalS > LIMITES_CUSTO.videoS.aviso) return 'aviso';
  return 'ok';
}

// ------------------------------------------------------------ padrões

export type PadraoCena = {
  id: string;
  arquivo: string;
  nome: string;
  quando: string;
  tipo_momento: string;
  camadas: ('sobreposto' | 'tela_cheia')[];
  zona_padrao: string;
  duracao_recomendada_s: [number, number];
  marcas: string;
  itens: string | null;
  exemplo: Record<string, unknown>;
  /** Presa ao rosto por natureza (V11): fora da regra `desequilibrio-horizontal`. */
  lateral?: boolean;
  /** V12: SFX da entrada e de cada marca (o `mixar` usa; sem o campo, o genérico de `sfx-denso.ts`). */
  sfx?: SfxPadraoCena;
  /** Antigo filtro por estilo: sem o campo, o padrão vale em todos (o estilo dá o acabamento). */
  estilos?: string[];
  /** V18: o padrão leva uma ilustração (`--ilustracao <id>`, motion/ilustracoes/) e os rótulos têm de estar na fala. */
  ilustracao?: boolean;
  /** V19: explicação contínua (o evento tem `etapas[]`; o `cena criar` cola as ilustrações de todas as etapas). */
  continua?: boolean;
};

export function lerPadroes(): PadraoCena[] {
  const j = JSON.parse(readFileSync(join(PASTA_PADROES_CENA, 'padroes.json'), 'utf8')) as { padroes: PadraoCena[] };
  return j.padroes;
}

// ------------------------------------------------------------ âncoras → marcas

const noQuadro = (t: number) => Math.round(t * FPS) / FPS;
/** A marca cai um pouco antes da palavra começar (o whisper atrasa o início; o olho chega antes do ouvido). */
export const ANTECIPA_MARCA_S = 0.05;

export type ResultadoAncoras = { marcas: number[]; faltando: string[]; achadas: { ancora: string; palavra: string; t: number }[] };

/**
 * Instantes (s desde o começo da cena) de cada âncora: a próxima palavra ouvida, em ordem,
 * dentro do evento (com 0,3 s de folga antes), que bate com a âncora. Uma âncora pode ter
 * mais de uma palavra ("de suíte"): vale a primeira. Âncora não achada: fica a anterior + 0,4 s.
 */
export function resolverAncoras(ancoras: readonly string[], palavras: readonly PalavraFalada[], inicio: number, fim: number): ResultadoAncoras {
  const janela = palavras.filter((p) => p.inicio >= inicio - 0.3 && p.inicio < fim);
  const marcas: number[] = [];
  const faltando: string[] = [];
  const achadas: ResultadoAncoras['achadas'] = [];
  let k = 0;
  let ant = 0;
  for (const a of ancoras) {
    const alvo = normalizarPalavra(String(a).trim().split(/\s+/)[0] ?? '');
    let achou = -1;
    for (let i = k; i < janela.length; i++) {
      const n = normalizarPalavra(janela[i]!.texto);
      if (alvo && (n === alvo || (alvo.length >= 4 && n.startsWith(alvo)))) {
        achou = i;
        break;
      }
    }
    let t: number;
    if (achou >= 0) {
      const p = janela[achou]!;
      t = Math.max(ant, noQuadro(Math.max(0, p.inicio - inicio - ANTECIPA_MARCA_S)));
      achadas.push({ ancora: String(a), palavra: p.texto, t });
      k = achou + 1;
    } else {
      faltando.push(String(a));
      t = noQuadro(Math.min(Math.max(0, fim - inicio - 0.4), ant + 0.4));
    }
    marcas.push(t);
    ant = t;
  }
  return { marcas, faltando, achadas };
}

/** Citação: uma marca por palavra do texto, na ordem em que são ditas. */
export function marcasDaCitacao(texto: string, palavras: readonly PalavraFalada[], inicio: number, fim: number): ResultadoAncoras {
  return resolverAncoras(texto.split(/\s+/).filter(Boolean), palavras, inicio, fim);
}

// ------------------------------------------------------------ conferência estática do HTML

export type ItemCena = { regra: string; estado: 'ok' | 'aviso' | 'falha'; mensagem: string; dica?: string };

/**
 * Confere o HTML de uma cena contra o contrato (motion/CONTRATO.md), sem abrir o Chrome:
 * estrutura, APIs proibidas, rede, fontes, cores fora dos tokens, filtros caros.
 */
export function conferirHtmlCena(html: string): ItemCena[] {
  const itens: ItemCena[] = [];
  const add = (regra: string, estado: ItemCena['estado'], mensagem: string, dica?: string) => itens.push({ regra, estado, mensagem, ...(dica ? { dica } : {}) });
  // Comentários fora da conta (o cabeçalho cita as regras).
  const codigo = html.replace(/<!--[\s\S]*?-->/g, '').replace(/^\s*\/\/.*$/gm, '');
  const estrutura: string[] = [];
  if (!/<template[\s>]/.test(codigo)) estrutura.push('tudo dentro de <template>');
  if (!/data-composition-id="__BLOCO__"/.test(codigo)) estrutura.push('raiz com data-composition-id="__BLOCO__"');
  if (!/data-seueditor-bloco="[^"]+"/.test(codigo)) estrutura.push('data-seueditor-bloco na raiz');
  const vars = variaveisDeclaradas(codigo);
  if (!vars) estrutura.push('data-composition-variables (JSON) na raiz');
  else for (const r of ['duracao_s', 'inicio_s', 'zona']) if (!vars.some((v) => v.id === r)) estrutura.push(`variável reservada ${r}`);
  if (!/window\.__timelines\s*\[\s*ID\s*\]\s*=|window\.__timelines\s*\[\s*['"]__BLOCO__['"]\s*\]\s*=/.test(codigo)) estrutura.push('timeline registrada em window.__timelines[ID]');
  if (!/paused\s*:\s*true/.test(codigo)) estrutura.push('timeline pausada (gsap.timeline({ paused: true }))');
  // O render do HyperFrames não aplica seletor composto na raiz (#id.classe, #id[atributo]): a
  // prévia do QA aplica, o vídeo não. Classe de estado vai numa filha (ex.: .posicao.cheia).
  const compostos = [...new Set([...codigo.matchAll(/#__BLOCO__(?:\.[\w-]+|\[[^\]]+\]|:not\([^)]*\))/g)].map((m) => m[0]))];
  if (compostos.length) estrutura.push(`seletor composto na raiz (${compostos.slice(0, 2).join(', ')}): o render ignora; ponha a classe numa filha`);
  add('estrutura', estrutura.length ? 'falha' : 'ok', estrutura.length ? `Falta: ${estrutura.join('; ')}.` : 'Template, raiz, variáveis reservadas e timeline pausada registrada.', estrutura.length ? 'Parta de um padrão (`seueditor cena criar`) e mexa só no conteúdo (CONTRATO.md 2.1).' : undefined);

  const proibidas: [RegExp, string][] = [
    [/Date\.now\s*\(|new Date\s*\(/, 'Date'],
    [/Math\.random\s*\(/, 'Math.random'],
    [/setTimeout\s*\(|setInterval\s*\(/, 'setTimeout/setInterval'],
    [/requestAnimationFrame\s*\(/, 'requestAnimationFrame'],
    [/\bfetch\s*\(|XMLHttpRequest|WebSocket|EventSource/, 'rede pelo script'],
    [/repeat\s*:\s*-1/, 'repeat: -1'],
    [/\.play\s*\(\s*\)/, 'timeline tocando sozinha (.play())'],
  ];
  const achadas = proibidas.filter(([re]) => re.test(codigo)).map(([, n]) => n);
  add('deterministico', achadas.length ? 'falha' : 'ok', achadas.length ? `Usa ${achadas.join(', ')}: o quadro tem de depender só do tempo.` : 'Sem relógio, acaso nem laços infinitos: o quadro depende só do tempo.', achadas.length ? 'Tudo na timeline do GSAP, com tempos fixos (CONTRATO.md 2.4).' : undefined);

  const urls = [...codigo.matchAll(/(?:https?:)?\/\/[a-z0-9.-]+\.[a-z]{2,}[^\s"')]*/gi)].map((m) => m[0]).filter((u) => !/^(?:https?:)?\/\/www\.w3\.org\//i.test(u));
  const imports = /@import\s|<link\s[^>]*href=|<script\s[^>]*src=/i.test(codigo);
  add('rede', urls.length || imports ? 'falha' : 'ok', urls.length || imports ? `Carrega coisa de fora: ${[...urls.slice(0, 3), ...(imports ? ['@import/<link>/<script src>'] : [])].join(', ')}.` : 'Nada de fora: sem URLs, @import nem scripts externos.', urls.length || imports ? 'Use só os assets do estilo (fontes, ícones do SeuEditor.icone).' : undefined);

  const fontFace = /@font-face/i.test(codigo);
  const familias = [...codigo.matchAll(/font-family\s*:\s*([^;}{]+)/gi)].map((m) => m[1]!.trim()).filter((f) => !/^var\(--fonte-/.test(f) && f !== 'inherit');
  add('fontes', fontFace || familias.length ? 'falha' : 'ok', fontFace || familias.length ? `Fonte fora dos tokens: ${fontFace ? '@font-face; ' : ''}${familias.slice(0, 3).join(', ')}.` : 'Só as fontes do estilo (var(--fonte-…)).', fontFace || familias.length ? 'Use font-family: var(--fonte-display | --fonte-corpo | --fonte-legenda).' : undefined);

  // Cor literal fora do fallback de um var(): a cena não acompanha o estilo nem a marca.
  const semFallback = codigo.replace(/var\(\s*--[a-z0-9-]+\s*,[^()]*(?:\([^()]*\)[^()]*)*\)/gi, 'var()');
  const estilos = [...semFallback.matchAll(/<style>([\s\S]*?)<\/style>/gi)].map((m) => m[1]!).join('\n');
  const cores = [...estilos.matchAll(/#[0-9a-f]{3,8}\b|rgba?\([^)]*\)|hsla?\([^)]*\)/gi)].map((m) => m[0]).filter((c) => !/^rgba\(\s*0\s*,\s*0\s*,\s*0\s*,\s*0\s*\)$/.test(c));
  add('tokens', cores.length ? 'aviso' : 'ok', cores.length ? `Cor fora dos tokens no CSS: ${[...new Set(cores)].slice(0, 4).join(', ')}.` : 'Cores só dos tokens do estilo.', cores.length ? 'Troque por var(--cor-…) (TOKENS.md), com a cor antiga só como fallback.' : undefined);

  // Fonte literal abaixo do mínimo (a medição no Chrome confere o tamanho efetivo, com a escala).
  const pequenas = [...estilos.matchAll(/font-size\s*:\s*(\d+(?:\.\d+)?)px/gi)].map((m) => Number(m[1])).filter((px) => px < LIMITES_CENA.fonteMinPx);
  add('fonte-css', pequenas.length ? 'falha' : 'ok', pequenas.length ? `Fonte abaixo do mínimo no CSS (${LIMITES_CENA.fonteMinPx} px): ${[...new Set(pequenas)].map((x) => `${x}px`).join(', ')}.` : `Nenhuma fonte fixa abaixo de ${LIMITES_CENA.fonteMinPx} px no CSS.`, pequenas.length ? `Use os tokens de tamanho (var(--tamanho-rotulo) ou maior), com piso: max(36px, var(--tamanho-rotulo)).` : undefined);

  const caros: string[] = [];
  if (/mix-blend-mode/i.test(codigo)) caros.push('mix-blend-mode');
  for (const m of codigo.matchAll(/backdrop-filter\s*:\s*([^;]+)/gi)) if ((m[1]!.match(/\w+\(/g) ?? []).length > 1) caros.push('backdrop-filter com mais de um filtro');
  if (/stroke-dashoffset/i.test(codigo) && !/pathLength\s*=\s*"?100/i.test(codigo) && !/pathLength['"]?\s*,\s*['"]?100/i.test(codigo)) caros.push('stroke-dashoffset sem pathLength="100"');
  add('filtros', caros.length ? 'falha' : 'ok', caros.length ? `Recurso fora do contrato: ${caros.join('; ')}.` : 'Sem blend, um filtro por backdrop e traços com pathLength 100.', caros.length ? 'CONTRATO.md 2.5: sem mix-blend-mode; um filtro por quadro; traço animado com pathLength="100".' : undefined);
  return itens;
}

/** Os parâmetros do evento cabem nas variáveis declaradas (maxLength por item, maxItems, minItems, min/max)? */
export function conferirParametros(vars: readonly VariavelDeclarada[], parametros: Readonly<Record<string, unknown>>): ItemCena {
  const problemas: string[] = [];
  const reservados = new Set(['duracao_s', 'inicio_s', 'zona']);
  const declaradas = new Map(vars.map((v) => [v.id, v]));
  for (const [id, valor] of Object.entries(parametros)) {
    if (id === 'ancoras' || reservados.has(id)) continue;
    const v = declaradas.get(id);
    if (!v) {
      problemas.push(`"${id}" não é variável da cena`);
      continue;
    }
    const itens = Array.isArray(valor) ? valor.map(String) : typeof valor === 'string' ? valor.split('\n') : [String(valor)];
    if (typeof v.maxLength === 'number') {
      for (const it of itens) if ([...it].length > v.maxLength) problemas.push(`"${id}": "${it}" tem ${[...it].length} caracteres (máx. ${v.maxLength})`);
    }
    const n = itens.filter((x) => x.trim()).length;
    if (typeof v.maxItems === 'number' && n > v.maxItems) problemas.push(`"${id}": ${n} itens (máx. ${v.maxItems})`);
    if (typeof v.minItems === 'number' && n < v.minItems) problemas.push(`"${id}": ${n} itens (mín. ${v.minItems})`);
    if (v.type === 'number' && typeof valor === 'number') {
      if (typeof v.min === 'number' && valor < v.min) problemas.push(`"${id}": ${valor} < ${v.min}`);
      if (typeof v.max === 'number' && valor > v.max) problemas.push(`"${id}": ${valor} > ${v.max}`);
    }
    if (v.options && v.options.length && !v.options.some((o) => o.value === valor)) problemas.push(`"${id}": "${String(valor)}" não é uma das opções (${v.options.map((o) => o.value).join(', ')})`);
  }
  return problemas.length
    ? { regra: 'max-chars', estado: 'falha', mensagem: `Parâmetros fora dos limites da cena: ${problemas.join('; ')}.`, dica: 'Encurte o texto (a cena tem de caber sem encolher demais) ou divida a ideia em duas cenas.' }
    : { regra: 'max-chars', estado: 'ok', mensagem: 'Os textos e as listas cabem nos limites declarados (maxLength, maxItems).' };
}

// ------------------------------------------------------------ evento

type EventoBruto = Record<string, unknown> & { id: string; nivel: number; inicio: number; fim: number; parametros?: Record<string, unknown>; fala?: string; nota?: string; cena?: string; padrao?: string; camada?: string; zona?: string | null };

function lerEventoBruto(pasta: string, eventoId: string): { dec: { eventos: EventoBruto[] } & Record<string, unknown>; ev: EventoBruto; arquivo: string } {
  const arquivo = join(pasta, ARQUIVO_DECUPAGEM);
  if (!existsSync(arquivo)) throw new ErroSeuEditor('sem-decupagem', `O projeto não tem ${ARQUIVO_DECUPAGEM}.`, { dica: 'Escreva o plano (skill seueditor, references/decupagem.md) antes de criar cenas.' });
  const dec = lerJsonDecupagem(arquivo) as { eventos: EventoBruto[] } & Record<string, unknown>;
  const ev = (dec.eventos ?? []).find((e) => e.id === eventoId);
  if (!ev) throw new ErroUso('evento-desconhecido', `O evento "${eventoId}" não está no ${ARQUIVO_DECUPAGEM}.`, { dica: `Eventos: ${(dec.eventos ?? []).map((e) => e.id).join(', ')}.` });
  return { dec, ev, arquivo };
}

/** Render de ilustração do estilo (V21; `tokens.ilustracoes.render`), ou null (estilo ilegível ou sem o campo). */
function renderDoEstilo(id: string | null): string | null {
  try {
    return carregarEstiloEfetivo(id || ESTILO_PADRAO).estilo.tokens.ilustracoes?.render ?? null;
  } catch {
    return null;
  }
}

/** A regra do dono, antes de tudo: nível 3, com a frase e o motivo. */
function exigirFalaENota(ev: EventoBruto): void {
  if (ev.nivel !== 3) throw new ErroUso('cena-nivel', `O evento "${ev.id}" é de nível ${ev.nivel}; cena sob medida é nível 3 ("nivel": 3, "bloco": null).`);
  const falta = [!String(ev.fala ?? '').trim() ? '"fala" (a frase que a cena ilustra, como se ouve)' : null, !String(ev.nota ?? '').trim() ? '"nota" (por que esta cena ilustra esta frase)' : null].filter(Boolean);
  if (falta.length) {
    throw new ErroSeuEditor('cena-sem-fala', `A cena "${ev.id}" não tem ${falta.join(' nem ')}. Toda cena ilustra exatamente a frase em que entra.`, {
      dica: 'No decupagem.json, ponha no evento a "fala" (copiada da transcrição, no intervalo do evento) e a "nota" com o motivo.',
    });
  }
}

// ------------------------------------------------------------ criar

export type ResultadoCriar = {
  evento: string;
  padrao: string;
  arquivo: string;
  escrito: boolean;
  marcas: number[] | null;
  ancoras: ResultadoAncoras['achadas'];
  decupagemAtualizada: boolean;
};

/**
 * Cria a cena do evento a partir de um padrão (ou só recalcula as marcas, se a cena já existe e
 * não há `forcar`). Atualiza no decupagem.json: `cena` (se faltar), `padrao` e `parametros.marcas`.
 */
export function criarCena(pasta: string, eventoId: string, opcoes: { padrao?: string; forcar?: boolean; ilustracao?: string } = {}): { dados: ResultadoCriar; avisos: Mensagem[] } {
  const avisos: Mensagem[] = [];
  const { dec, ev, arquivo: arqDec } = lerEventoBruto(pasta, eventoId);
  exigirFalaENota(ev);
  const padroes = lerPadroes();
  const idPadrao = opcoes.padrao ?? ev.padrao;
  if (!idPadrao) throw new ErroUso('padrao-ausente', `Diga o padrão da cena "${ev.id}" (--padrao ou "padrao" no evento).`, { dica: `Padrões: ${padroes.map((p) => p.id).join(', ')}.` });
  const padrao = padroes.find((p) => p.id === idPadrao);
  if (!padrao) throw new ErroUso('padrao-desconhecido', `Padrão de cena desconhecido: "${idPadrao}".`, { dica: `Padrões: ${padroes.map((p) => p.id).join(', ')}.` });
  const camada = (ev.camada ?? 'sobreposto') as 'sobreposto' | 'tela_cheia';
  if (!padrao.camadas.includes(camada)) throw new ErroUso('padrao-camada', `O padrão "${padrao.id}" não vai em camada "${camada}" (só ${padrao.camadas.join(', ')}).`);

  // V18: a ilustração (--ilustracao ou parametros.ilustracao) vai colada dentro da cena.
  let idIlustracao: string | null = null;
  let idsContinua: string[] | null = null;
  if (padrao.ilustracao) {
    const ilustracoes = lerIlustracoes();
    idIlustracao = opcoes.ilustracao ?? (typeof ev.parametros?.ilustracao === 'string' ? (ev.parametros.ilustracao as string) : null);
    if (!idIlustracao) throw new ErroUso('ilustracao-ausente', `O padrão "${padrao.id}" precisa de uma ilustração (--ilustracao <id> ou parametros.ilustracao).`, { dica: `Ilustrações: ${ilustracoes.map((i) => i.id).join(', ')}.` });
    const il = ilustracoes.find((i) => i.id === idIlustracao);
    if (!il) throw new ErroUso('ilustracao-desconhecida', `Ilustração desconhecida: "${idIlustracao}".`, { dica: `Ilustrações: ${ilustracoes.map((i) => i.id).join(', ')}.` });
    if (padrao.id === 'ilustracao-contador' && !il.contador) throw new ErroUso('ilustracao-sem-contador', `A ilustração "${il.id}" não muda com um número; use o padrão ilustracao-rotulada.`, { dica: `Com contador: ${ilustracoes.filter((i) => i.contador).map((i) => i.id).join(', ')}.` });
  } else if (padrao.continua) {
    // V19: explicação contínua: as ilustrações de todas as etapas vão coladas juntas.
    if (!ehCenaContinua(ev)) throw new ErroUso('etapas-ausentes', `O padrão "${padrao.id}" precisa de "etapas" no evento "${ev.id}" (até 8, cada uma com fala, inicio e estado).`, { dica: 'Veja references/cena-sob-medida.md (Explicação contínua).' });
    if (opcoes.ilustracao) throw new ErroUso('ilustracao-sem-padrao', `No padrão "${padrao.id}" a ilustração vem do "estado" de cada etapa, não de --ilustracao.`);
    const conhecidas = lerIlustracoes().map((i) => i.id);
    idsContinua = ilustracoesDasEtapas(ev.etapas as EtapaPlano[]);
    const desconhecidas = idsContinua.filter((id) => !conhecidas.includes(id));
    if (desconhecidas.length) throw new ErroUso('ilustracao-desconhecida', `Ilustração desconhecida nas etapas: ${desconhecidas.map((x) => `"${x}"`).join(', ')}.`, { dica: `Ilustrações: ${conhecidas.join(', ')}.` });
} else if (opcoes.ilustracao) {
    throw new ErroUso('ilustracao-sem-padrao', `--ilustracao só vale nos padrões ${PADROES_COM_ILUSTRACAO.join(' e ')}.`);
  }

  // V21: o render de ilustração do estilo do plano (`tokens.ilustracoes.render`) vai colado junto.
  const render = idIlustracao || idsContinua ? renderDoEstilo(typeof dec.estilo === 'string' ? dec.estilo : null) : null;

  const relCena = ev.cena ?? `${PASTA_CENAS_PROJETO}/${ev.id}.html`;
  const arqCena = isAbsolute(relCena) ? relCena : resolve(pasta, relCena);
  let escrito = false;
  const trocouIlustracao = !!(idIlustracao && existsSync(arqCena) && ilustracaoDaCena(readFileSync(arqCena, 'utf8')) !== idIlustracao);
  const htmlAtual = idsContinua && existsSync(arqCena) ? readFileSync(arqCena, 'utf8') : null;
  const trocouContinua = !!(idsContinua && htmlAtual !== null && (ilustracoesDaCena(htmlAtual) ?? []).join(',') !== idsContinua.join(','));
  if (trocouContinua && !opcoes.forcar) {
    // Outras ilustrações nas etapas: troca só o código colado.
    writeFileSync(arqCena, htmlComIlustracoes(htmlAtual!, idsContinua!, render));
    escrito = true;
  } else if (trocouIlustracao && !opcoes.forcar) {
    // Outra ilustração: troca só o código colado, mantém o resto da cena.
    writeFileSync(arqCena, htmlComIlustracao(readFileSync(arqCena, 'utf8'), idIlustracao!, render));
    escrito = true;
  } else if (!existsSync(arqCena) || opcoes.forcar) {
    let origem = readFileSync(join(PASTA_PADROES_CENA, padrao.arquivo), 'utf8');
    if (idIlustracao) origem = htmlComIlustracao(origem, idIlustracao, render);
    if (idsContinua) origem = htmlComIlustracoes(origem, idsContinua, render);
    const cab = `<!--\n  Cena sob medida de ${ev.id} (V10), do padrão ${padrao.id}.\n  Fala: "${String(ev.fala).replace(/--/g, '-')}"\n  Motivo: ${String(ev.nota).replace(/--/g, '-')}\n  Os textos e as marcas vêm de "parametros" no decupagem.json; mexa aqui só no desenho.\n-->\n`;
    mkdirSync(dirname(arqCena), { recursive: true });
    writeFileSync(arqCena, cab + origem);
    escrito = true;
  } else if (!trocouIlustracao && !trocouContinua) {
    avisos.push({ codigo: 'cena-existente', mensagem: `${relative(pasta, arqCena)} já existe; mantive o arquivo e só recalculei as marcas.`, dica: 'Use --forcar para copiar o padrão de novo (perde as mudanças no HTML).' });
  }

  // Marcas: da transcrição (âncoras da fala, ou cada palavra na citação).
  const projeto = lerProjeto(pasta);
  const tl = lerTimeline(pasta, projeto);
  const palavras = tl.transcricao.palavras;
  const params = { ...(ev.parametros ?? {}) };
  let r: ResultadoAncoras | null = null;
  if (idsContinua) {
    // V19: uma marca por etapa, no quadro da âncora dela (a palavra da `ancora` ou a 1ª significativa da fala).
    const m = marcasDasEtapas({ id: ev.id, inicio: ev.inicio, fim: ev.fim, nivel: ev.nivel, etapas: ev.etapas as EtapaPlano[], parametros: params }, palavras, ANTECIPA_MARCA_S);
    r = { marcas: m.marcas, faltando: m.faltando, achadas: m.achadas.map((a) => ({ ancora: a.ancora, palavra: a.palavra, t: a.t })) };
    (ev.etapas as EtapaPlano[]).forEach((et, k) => {
      const conf = conferirRotulosNaFala(textosDaEtapa(et.estado), String(et.fala ?? ''));
      if (!conf.ok) avisos.push({ codigo: 'rotulo-fora-da-fala', mensagem: `Etapa ${k + 1}: texto que não está na fala da etapa: ${conf.fora.map((f) => `"${f.texto}" (${f.faltando.join(', ')})`).join('; ')}.`, dica: 'Cada etapa só escreve o que a pessoa diz nela; o `cena validar` reprova.' });
    });
  } else if (padrao.id === 'citacao' && typeof params.texto === 'string') r = marcasDaCitacao(params.texto, palavras, ev.inicio, ev.fim);
  else if (Array.isArray(params.ancoras) && params.ancoras.length) r = resolverAncoras(params.ancoras.map(String), palavras, ev.inicio, ev.fim);
  else avisos.push({ codigo: 'sem-ancoras', mensagem: `"${ev.id}" não tem parametros.ancoras: as marcas ficam distribuídas pela duração, fora do ritmo da fala.`, dica: 'Ponha em "ancoras" as palavras da fala em que cada item da cena entra, na ordem.' });
  if (r?.faltando.length) avisos.push({ codigo: 'ancora-nao-ouvida', mensagem: `Não ouvi ${r.faltando.map((x) => `"${x}"`).join(', ')} na fala de ${ev.inicio}s a ${ev.fim}s.`, dica: 'Use palavras como estão na transcrição (seueditor transcricao) ou ajuste o intervalo do evento.' });

  // V18: todo texto que a cena escreve sai da fala (aviso já aqui; o `cena validar` reprova).
  if (padrao.ilustracao) {
    const conf = conferirRotulosNaFala(textosDaCena(padrao.id, params), String(ev.fala ?? ''));
    if (!conf.ok) avisos.push({ codigo: 'rotulo-fora-da-fala', mensagem: `Rótulo que não está na fala: ${conf.fora.map((f) => `"${f.texto}" (${f.faltando.join(', ')})`).join('; ')}.`, dica: 'Use as palavras da frase; o `cena validar` reprova o rótulo fora da fala.' });
  }
  const antes = JSON.stringify(ev);
  if (!ev.cena) ev.cena = relCena;
  ev.padrao = padrao.id;
  if (idIlustracao) params.ilustracao = idIlustracao;
  if (r) params.marcas = r.marcas.map((t) => Number(t.toFixed(3)));
  ev.parametros = params;
  const mudou = JSON.stringify(ev) !== antes;
  if (mudou) gravarJson(arqDec, dec);
  return { dados: { evento: ev.id, padrao: padrao.id, arquivo: arqCena, escrito, marcas: r?.marcas ?? null, ancoras: r?.achadas ?? [], decupagemAtualizada: mudou }, avisos };
}

// ------------------------------------------------------------ composição mínima da cena

type Montagem = {
  comp: string;
  evento: EventoResolvido;
  inicio: number;
  duracao: number;
  quadros: number;
  html: string;
  vars: VariavelDeclarada[] | null;
  rosto: ArquivoRosto | null;
  tl: Timeline;
  estiloId: string;
  problemasPlano: string[];
  entradaMs: number | undefined;
  safe: ReturnType<typeof safeEfetiva>;
  comVideo: boolean;
};

async function montarCena(pasta: string, eventoId: string): Promise<Montagem> {
  const { ev } = lerEventoBruto(pasta, eventoId);
  exigirFalaENota(ev);
  const projeto = lerProjeto(pasta);
  const tl = lerTimeline(pasta, projeto);
  const v = validarDecupagem(lerJsonDecupagem(join(pasta, ARQUIVO_DECUPAGEM)), { catalogo: lerCatalogoMotion(), duracaoS: tl.duracaoS, pastaProjeto: pasta, palavras: tl.transcricao.palavras });
  const idx = ((lerJsonDecupagem(join(pasta, ARQUIVO_DECUPAGEM)) as { eventos: EventoBruto[] }).eventos ?? []).findIndex((e) => e.id === eventoId);
  const prefixo = `eventos[${idx}]`;
  const problemasPlano = v.problemas.filter((p) => p.caminho === prefixo || p.caminho.startsWith(`${prefixo}.`)).map((p) => p.mensagem);
  if (!v.plano) {
    if (problemasPlano.length) return Promise.reject(new ErroSeuEditor('cena-invalida', `A cena "${eventoId}" tem problemas no plano:\n${problemasPlano.map((m) => `- ${m}`).join('\n')}`, { dica: 'Corrija o evento no decupagem.json.', detalhes: { problemas: problemasPlano } }));
    throw new ErroSeuEditor('decupagem-invalida', `${ARQUIVO_DECUPAGEM} tem problemas fora desta cena; rode \`seueditor compor\` para ver quais.`, { detalhes: { problemas: v.problemas } });
  }
  const e = v.plano.eventos.find((x) => x.id === eventoId)!;
  const html = readFileSync(e.origemHtml, 'utf8');
  const perfilPadrao = join(pastaSeuEditor(), 'perfil.md');
  const perfil = existsSync(perfilPadrao) ? perfilPadrao : null;
  const estilo = estiloParaComposicao(v.plano.estilo, perfil, {});
  let entradaMs: number | undefined;
  let safeEstilo = null;
  try {
    const ef = carregarEstiloEfetivo(v.plano.estilo || ESTILO_PADRAO).estilo;
    entradaMs = ef.movimento.duracoes_ms.entrada;
    safeEstilo = ef.tokens.safe_area;
  } catch {
    // estilo do usuário ilegível: o compor já avisa
  }

  const comp = join(pasta, PASTA_TRABALHO_CENAS, eventoId);
  rmSync(comp, { recursive: true, force: true });
  mkdirSync(join(comp, 'blocos', eventoId), { recursive: true });
  gravarAssetsEstilo(estilo, join(comp, 'assets'), perfil);

  // Rosto da edição, como o compor monta (as cenas em tela cheia não mudam o rosto da pessoa).
  const rostos: Record<string, ArquivoRosto> = {};
  for (const c of projeto.clipes) {
    const r = rostoDoClipe(pasta, c);
    if (r) rostos[c.id] = r;
  }
  const rosto = montarRostoEdicao(tl, rostos, [], false);

  const inicio = e.quadros[0] / FPS;
  const quadros = e.quadros[1] - e.quadros[0];
  const duracao = quadros / FPS;
  writeFileSync(join(comp, 'blocos', eventoId, 'bloco.html'), html.replaceAll('__BLOCO__', eventoId));
  // V19: a área livre do layout que vale na cena (o trecho do plano ou o que a cena contínua abre),
  // para a zona "area-livre" ficar onde fica no vídeo. Sem trecho, a cena vê a tela cheia.
  const trechoLayout = (v.plano.layout?.trechos ?? []).find((t) => t.quadros[0] <= e.quadros[0] && e.quadros[0] < t.quadros[1]);
  const tkCena = new Map(variaveisCss(estilo.estilo, estilo.marca).map((x) => [x.nome, x.valor]));
  const layoutCena = trechoLayout && trechoLayout.layout !== 'tela-cheia' ? { versao: 1, padrao: 'tela-cheia', ativo: true, segmentos: [{ q0: 0, q1: quadros, origem: 'plano', estado: estadoDoLayout(trechoLayout, tkCena, null), transicaoQ: 0, enquadramento: null }] } : null;
  const valores = valoresDaInstancia(padroesDaCena(e.origemHtml), e.parametros, { duracao_s: Number(duracao.toFixed(6)), inicio_s: Number(inicio.toFixed(6)), zona: e.zonaFinal });

  // Vídeo por baixo: o trecho do vídeo base da composição do projeto, se já existe.
  const base = join(pasta, PASTA_COMPOSICAO, 'assets', 'base.mp4');
  let comVideo = false;
  if (existsSync(base)) {
    const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-ss', inicio.toFixed(4), '-i', base, '-t', duracao.toFixed(4), '-an', '-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '20', '-pix_fmt', 'yuv420p', '-r', String(FPS), join(comp, 'assets', 'base.mp4')]);
    comVideo = r.codigo === 0;
  }
  const d = duracao.toFixed(4);
  const index = `<!doctype html>
<html lang="pt-BR">
  <head>
    <meta charset="utf-8" />
    <title>cena ${eventoId}</title>
    <!-- Gerado por \`seueditor cena validar|previa\`: a cena ${eventoId} sozinha (V10). Não edite. -->
    <link rel="stylesheet" href="assets/estilo.css" />
    <script src="assets/gsap.min.js"></script>
    <script src="assets/seueditor-bloco.js"></script>
    <script type="application/json" id="seueditor-rosto">${rosto ? jsonScript(rosto) : 'null'}</script>
${layoutCena ? `    <script type="application/json" id="seueditor-layout">${jsonScript(layoutCena)}</script>\n` : ''}    <style>html,body{margin:0;background:#000}#main{position:relative;width:1080px;height:1920px;overflow:hidden;background:var(--cor-fundo,#0A0A0F)}</style>
  </head>
  <body>
    <div id="main" data-composition-id="main" data-start="0" data-duration="${d}" data-width="1080" data-height="1920" data-fps="${FPS}">
${comVideo ? `      <video id="base" class="clip" src="assets/base.mp4" muted playsinline data-start="0" data-duration="${d}" data-media-start="0" data-track-index="0" style="position:absolute;inset:0;width:1080px;height:1920px;object-fit:cover;z-index:0"></video>\n` : ''}      <div id="${eventoId}" data-composition-id="${eventoId}" data-composition-src="blocos/${eventoId}/bloco.html" class="clip" style="z-index: 30" data-start="0" data-duration="${d}" data-track-index="10" data-width="1080" data-height="1920"
           data-variable-values='${escAttr(JSON.stringify(valores))}'></div>
    </div>
    <script>
      window.__timelines = window.__timelines || {};
      window.__timelines.main = window.__timelines.main || gsap.timeline({ paused: true });
      window.__timelines.main.to({}, { duration: ${d} }, 0);
    </script>
  </body>
</html>
`;
  writeFileSync(join(comp, 'index.html'), index);
  void ADIANTO_S;
  return { comp, evento: e, inicio, duracao, quadros, html, vars: variaveisDeclaradas(html), rosto, tl, estiloId: v.plano.estilo || ESTILO_PADRAO, problemasPlano, entradaMs, safe: safeEfetiva(safeEstilo), comVideo };
}

// ------------------------------------------------------------ validar

export type RelatorioCena = {
  versao: 1;
  evento: string;
  padrao: string | null;
  cena: string;
  fala: string;
  inicio: number;
  fim: number;
  camada: string;
  zona: string;
  estilo: string;
  resumo: ResumoQa;
  itens: (ItemQa & { estado: 'ok' | 'aviso' | 'falha' })[];
  custo: CustoCena | null;
  custoVideo: { totalS: number; cenas: { evento: string; estimativaS: number; medido: boolean }[]; estado: 'ok' | 'aviso' | 'falha' };
  tempoS: number;
};

const mediana = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length ? s[Math.floor(s.length / 2)]! : 0;
};

/** Valida a cena do evento (o QA do contrato só da cena) e grava `trabalho/cenas/<evento>/validacao.json`. */
export async function validarCena(pasta: string, eventoId: string, opcoes: { aoProgresso?: (m: string) => void } = {}): Promise<{ relatorio: RelatorioCena; avisos: Mensagem[] }> {
  const t0 = performance.now();
  const progresso = opcoes.aoProgresso ?? (() => {});
  const avisos: Mensagem[] = [];
  const m = await montarCena(pasta, eventoId);
  const e = m.evento;
  const itens: ItemQa[] = [];
  const add = (x: ItemCena, extra: Partial<ItemQa> = {}) => itens.push({ id: `cena-${x.regra}`, regra: `cena-${x.regra}`, categoria: 'visual', camada: 'plano', instancia: e.id, mensagem: x.mensagem, estado: x.estado, ...(x.dica ? { dica: x.dica } : {}), ...extra });

  // 1. A fala (regra do dono) e o plano.
  const f = conferirFala(e.fala ?? '', m.tl.transcricao.palavras, e.inicio, e.fim);
  add({
    regra: 'fala',
    estado: f.fracao >= FALA_MIN_FRACAO ? 'ok' : 'falha',
    mensagem: f.fracao >= FALA_MIN_FRACAO ? `A cena entra na frase que ilustra: "${e.fala}" (${Math.round(f.fracao * 100)}% das palavras ouvidas no trecho).` : `A fala "${e.fala}" não é a que se ouve no trecho ("${f.ouvido}").`,
  }, { inicio: e.inicio, fim: e.fim });
  // Marcas: as âncoras ainda batem com a transcrição e o intervalo do evento?
  const params = e.parametros as Record<string, unknown>;
  const ancoras = Array.isArray(params.ancoras) ? params.ancoras.map(String) : null;
  if (ancoras || e.padrao === 'citacao') {
    const r = e.padrao === 'citacao' && typeof params.texto === 'string' ? marcasDaCitacao(params.texto, m.tl.transcricao.palavras, e.inicio, e.fim) : resolverAncoras(ancoras ?? [], m.tl.transcricao.palavras, e.inicio, e.fim);
    const atuais = (Array.isArray(params.marcas) ? params.marcas : String(params.marcas ?? '').split('\n')).map(Number).filter(Number.isFinite);
    const iguais = atuais.length === r.marcas.length && atuais.every((x, i) => Math.abs(x - r.marcas[i]!) < 0.02);
    add({
      regra: 'marcas',
      estado: r.faltando.length || !iguais ? 'aviso' : 'ok',
      mensagem: !iguais ? `As marcas da cena não batem com as âncoras da fala (esperado ${r.marcas.join(', ')}; está ${atuais.join(', ') || 'vazio'}).` : r.faltando.length ? `Âncoras não ouvidas no trecho: ${r.faltando.join(', ')}.` : `Cada item entra na palavra dele (${r.achadas.map((a) => `${a.palavra} ${a.t.toFixed(2)}s`).join(', ')}).`,
      ...(!iguais || r.faltando.length ? { dica: `Rode \`seueditor cena criar ${basename(pasta)} ${e.id}\` para recalcular as marcas.` } : {}),
    });
  }

  // V18: cena com ilustração: a ilustração colada é a do plano e todo rótulo sai da fala.
  const padraoDef = e.padrao ? lerPadroes().find((p) => p.id === e.padrao) : undefined;
  if (padraoDef?.ilustracao || ilustracaoDaCena(m.html)) {
    const colada = ilustracaoDaCena(m.html);
    const pedida = typeof params.ilustracao === 'string' ? params.ilustracao : null;
    add({
      regra: 'ilustracao',
      estado: colada && (!pedida || pedida === colada) ? 'ok' : 'falha',
      mensagem: !colada ? 'A cena não tem o código da ilustração colado.' : pedida && pedida !== colada ? `O plano pede a ilustração "${pedida}", mas a cena tem "${colada}".` : `Ilustração "${colada}" colada na cena (vetorial, sem rede).`,
      ...(colada && (!pedida || pedida === colada) ? {} : { dica: `Rode \`seueditor cena criar ${basename(pasta)} ${e.id} --ilustracao <id>\`.` }),
    });
    const conf = conferirRotulosNaFala(textosDaCena(e.padrao ?? '', params), e.fala ?? '');
    add({
      regra: 'rotulos-fala',
      estado: conf.ok ? 'ok' : 'falha',
      mensagem: conf.ok ? 'Todo rótulo da cena está na fala.' : `Rótulo que não está na fala: ${conf.fora.map((f) => `"${f.texto}" (falta ${f.faltando.join(', ')})`).join('; ')}.`,
      ...(conf.ok ? {} : { dica: 'A cena só escreve o que a pessoa diz: troque o rótulo pelas palavras da frase (números em algarismos valem).' }),
    });
  }

  // V19: explicação contínua: cada etapa tem fala própria, ouvida no trecho dela, e só escreve o que diz.
  if (ehCenaContinua(e)) {
    const etapas = (e as unknown as { etapas: EtapaPlano[] }).etapas;
    const pal = m.tl.transcricao.palavras;
    const coladas = ilustracoesDaCena(m.html);
    const pedidas = ilustracoesDasEtapas(etapas);
    const faltam = pedidas.filter((id) => !(coladas ?? []).includes(id));
    add({
      regra: 'ilustracao',
      estado: coladas && !faltam.length ? 'ok' : 'falha',
      mensagem: !coladas ? 'A cena não tem o código das ilustrações colado.' : faltam.length ? `As etapas pedem ${faltam.map((x) => `"${x}"`).join(', ')}, que não estão coladas na cena (${coladas.join(', ') || 'nenhuma'}).` : `Ilustrações coladas: ${coladas.join(', ') || 'nenhuma'} (vetoriais, sem rede).`,
      ...(coladas && !faltam.length ? {} : { dica: `Rode \`seueditor cena criar ${basename(pasta)} ${e.id}\`.` }),
    });
    etapas.forEach((et, k) => {
      const fim = fimDaEtapa(e as never, k);
      if (!String(et.fala ?? '').trim()) {
        add({ regra: 'etapa-fala', estado: 'falha', mensagem: `cena-continua-sem-fala: a etapa ${k + 1} não tem "fala".`, dica: 'Toda etapa nasce de uma frase, como está na transcrição.' }, { inicio: et.inicio, fim });
        return;
      }
      const fe = conferirFala(String(et.fala), pal, et.inicio, fim);
      const ok = fe.fracao >= FALA_MIN_FRACAO;
      add({
        regra: 'etapa-fala',
        estado: ok ? 'ok' : 'falha',
        mensagem: ok ? `Etapa ${k + 1} entra na frase dela: "${et.fala}" (${Math.round(fe.fracao * 100)}% ouvido).` : `Etapa ${k + 1}: a fala "${et.fala}" não é a que se ouve de ${et.inicio.toFixed(2)} s a ${fim.toFixed(2)} s ("${fe.ouvido}").`,
      }, { inicio: et.inicio, fim });
      const conf = conferirRotulosNaFala(textosDaEtapa(et.estado), String(et.fala));
      add({
        regra: 'rotulos-fala',
        estado: conf.ok ? 'ok' : 'falha',
        mensagem: conf.ok ? `Etapa ${k + 1}: todo texto está na fala da etapa.` : `Etapa ${k + 1}: texto que não está na fala: ${conf.fora.map((f) => `"${f.texto}" (falta ${f.faltando.join(', ')})`).join('; ')}.`,
        ...(conf.ok ? {} : { dica: 'A etapa só escreve o que a pessoa diz nela (números em algarismos valem).' }),
      });
    });
    const r = marcasDasEtapas(e as never, pal, ANTECIPA_MARCA_S);
    const atuais = (Array.isArray(params.marcas) ? params.marcas : String(params.marcas ?? '').split('\n')).map(Number).filter(Number.isFinite);
    const iguais = atuais.length === r.marcas.length && atuais.every((x, i) => Math.abs(x - r.marcas[i]!) < 0.02);
    add({
      regra: 'marcas',
      estado: r.faltando.length || !iguais ? 'aviso' : 'ok',
      mensagem: !iguais ? `As marcas da cena não batem com as âncoras das etapas (esperado ${r.marcas.join(', ')}; está ${atuais.join(', ') || 'vazio'}).` : r.faltando.length ? `Âncoras não ouvidas: ${r.faltando.join(', ')}.` : `Cada etapa entra na palavra dela (${r.achadas.map((a) => `${a.etapa + 1}: ${a.palavra} ${(e.inicio + a.t).toFixed(2)} s`).join(', ')}).`,
      ...(!iguais || r.faltando.length ? { dica: `Rode \`seueditor cena criar ${basename(pasta)} ${e.id}\` para recalcular as marcas.` } : {}),
    });
  }

  // 2. HTML e parâmetros (estático).
  for (const x of conferirHtmlCena(m.html)) add(x);
  if (m.vars) add(conferirParametros(m.vars, params));

  // 3. Medição no Chrome: caixas por quadro, rede, fontes, timeline, transbordo e custo.
  progresso(`cena ${e.id}: medindo ${m.quadros} quadros no Chrome...`);
  const requisicoes: string[] = [];
  let fontes: { familia: string; ok: boolean }[] = [];
  let temTimeline = false;
  let transbordo: { texto: string; motivo: string }[] = [];
  type Ocupacao = { fracao: number; conteudoPx: number; areaPx: number };
  let ocupacao: (Ocupacao & { terco: Ocupacao & { t: number }; pico: Ocupacao & { t: number } }) | null = null;
  let fontesPequenas: { texto: string; px: number; q0: number; q1: number }[] = [];
  let sobrepostos: { a: string; b: string; q: number }[] = [];
  const telaCheiaCena = e.camadaFinal === 'tela_cheia';
  const tempos: { com: number[]; sem: number[] } = { com: [], sem: [] };
  const continua = ehCenaContinua(e);
  const quadrosEtapas = continua ? tempoDasEtapas(e as never).map((t) => Math.round(t * FPS)) : [];
  const etapasNoQuadro: { etapa: number; q: number; antes: string | null; no: string | null }[] = [];
  const contrastesEtapas: { texto: string; razao: number; etapa: string }[] = [];
  const pastaQa = join(m.comp, 'qa');
  const medicao = await medirComposicao(m.comp, pastaQa, {
    quadros: m.quadros,
    aoAbrir: (p: PaginaChrome) => {
      p.on('request', (req: never) => {
        const u = (req as { url(): string }).url();
        if (!/^(file|data|blob|about):/i.test(u)) requisicoes.push(u);
      });
    },
    depois: async (p: PaginaChrome) => {
      temTimeline = await p.evaluate<boolean>(`!!(window.__timelines && window.__timelines[${JSON.stringify(e.id)}])`);
      fontes = await p.evaluate<{ familia: string; ok: boolean }[]>(`(function () {
        var host = document.getElementById(${JSON.stringify(e.id + '--qa-host')});
        var usadas = {};
        Array.prototype.forEach.call(host ? host.querySelectorAll('*') : [], function (el) {
          if (el.children.length || !(el.textContent || '').trim() || /^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) return;
          var fam = getComputedStyle(el).fontFamily.split(',')[0].replace(/["']/g, '').trim();
          usadas[fam] = true;
        });
        var faces = [];
        document.fonts.forEach(function (f) { faces.push([f.family.replace(/["']/g, ''), f.status]); });
        return Object.keys(usadas).map(function (fam) {
          return { familia: fam, ok: faces.some(function (x) { return x[0] === fam && x[1] === 'loaded'; }) };
        });
      })()`);
      // Transbordo: no quadro em que tudo já entrou (o último antes da saída), nenhum texto vaza da
      // própria caixa nem sai da safe area. Ocupação (tela cheia): altura do conteúdo / altura da área.
      const qCheio = Math.max(0, m.quadros - Math.round(0.4 * FPS));
      // V19: na explicação contínua, também no quadro assentado de cada etapa (cada estado é uma tela).
      const quadrosTransbordo: { q: number; rotulo: string }[] = [
        ...quadrosEtapas.map((q0, k) => ({ q: Math.min(m.quadros - 1, quadrosEtapas[k + 1] !== undefined ? Math.max(q0, quadrosEtapas[k + 1]! - 2) : qCheio, q0 + Math.round(0.9 * FPS)), rotulo: `etapa ${k + 1}: ` })),
        { q: qCheio, rotulo: '' },
      ];
      transbordo = [];
      for (const { q: qT, rotulo } of quadrosTransbordo) {
      const r = await p.evaluate<{ transbordo: { texto: string; motivo: string }[]; contrastes: { texto: string; razao: number }[] }>(`(function () {
        window.__qaMedir(${qT}, ${qT + 1}, ${FPS_QA});
        var contrastes = [];
        // V19: contraste do texto contra o fundo próprio (as camadas com cor de fundo, compostas de cima para baixo).
        function rgba(str) {
          var m = /rgba?\\(([^)]+)\\)/.exec(str || '');
          if (m) { var p = m[1].split(/[\\s,\\/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
          m = /^#([0-9a-f]{6})$/i.exec(String(str || '').trim());
          if (m) return [parseInt(m[1].slice(0, 2), 16), parseInt(m[1].slice(2, 4), 16), parseInt(m[1].slice(4, 6), 16), 1];
          m = /color\\(srgb ([^)]+)\\)/.exec(str || '');
          if (m) { var q = m[1].split(/[\\s\\/]+/).filter(Boolean).map(parseFloat); return [q[0] * 255, q[1] * 255, q[2] * 255, q.length > 3 ? q[3] : 1]; }
          return null;
        }
        function lum(c) {
          var f = function (x) { x /= 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
          return 0.2126 * f(c[0]) + 0.7152 * f(c[1]) + 0.0722 * f(c[2]);
        }
        function fundoDe(el) {
          var camadas = [], a = el;
          while (a && a !== document.body) {
            var c = a.getAttribute('data-qa-fundo-cor') ? rgba(a.getAttribute('data-qa-fundo-cor')) : rgba(getComputedStyle(a).backgroundColor);
            if (c && c[3] > 0) { camadas.push(c); if (c[3] >= 0.999) break; }
            a = a.parentElement;
          }
          if (!camadas.length || camadas[camadas.length - 1][3] < 0.999) return null;
          var out = camadas.pop().slice(0, 3);
          while (camadas.length) { var t = camadas.pop(); out = [0, 1, 2].map(function (i) { return t[i] * t[3] + out[i] * (1 - t[3]); }); }
          return out;
        }
        var host = document.getElementById(${JSON.stringify(e.id + '--qa-host')});
        var out = [];
        var s = { topo: ${m.safe.topo}, base: ${m.safe.base}, esq: ${m.safe.esquerda}, dir: ${m.safe.direita} };
        function opacidade(el) {
          var op = 1, a = el;
          while (a && a !== host) { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
          return op;
        }
        Array.prototype.forEach.call(host ? host.querySelectorAll('*') : [], function (el) {
          if (el.children.length || !(el.textContent || '').trim() || /^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) return;
          var cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none') return;
          if (opacidade(el) < 0.05) return;
          var r = el.getBoundingClientRect();
          if (r.width < 1 || r.height < 1) return;
          var t = el.textContent.trim().slice(0, 30);
          var cor = rgba(cs.color), fundo = fundoDe(el);
          if (cor && fundo) {
            var l1 = lum(cor), l2 = lum(fundo);
            contrastes.push({ texto: t, razao: Math.round(((Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05)) * 100) / 100 });
          }
          if (el.scrollWidth > el.clientWidth + 2 && cs.overflow !== 'visible' && el.clientWidth > 0) out.push({ texto: t, motivo: 'cortado na própria caixa' });
          if (r.left < s.esq - 2 || r.right > 1080 - s.dir + 2 || r.top < s.topo - 2 || r.bottom > 1920 - s.base + 2) out.push({ texto: t, motivo: 'fora da safe area (' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + '×' + Math.round(r.height) + ')' });
        });
        return { transbordo: out, contrastes: contrastes };
      })()`);
      for (const x of r.transbordo) if (!transbordo.some((y) => y.texto === x.texto && y.motivo === x.motivo)) transbordo.push({ texto: rotulo + x.texto, motivo: x.motivo });
      for (const x of r.contrastes) contrastesEtapas.push({ ...x, etapa: rotulo ? rotulo.replace(/[^0-9]/g, '') : 'fim' });
      }
      // V19: cada estado entra no quadro da âncora da etapa (o painel marca data-etapa).
      for (let k = 0; k < quadrosEtapas.length; k++) {
        const qa = quadrosEtapas[k]!;
        const lido = await p.evaluate<[string | null, string | null]>(`(function () {
          var el = document.getElementById(${JSON.stringify(e.id + '-painel')});
          window.__qaMedir(${Math.max(0, qa - 1)}, ${Math.max(0, qa - 1) + 1}, ${FPS_QA});
          var antes = el ? el.getAttribute('data-etapa') : null;
          window.__qaMedir(${qa}, ${qa + 1}, ${FPS_QA});
          return [antes, el ? el.getAttribute('data-etapa') : null];
        })()`);
        etapasNoQuadro.push({ etapa: k + 1, q: qa, antes: lido[0], no: lido[1] });
      }
      // Ocupação (tela cheia): no fim do primeiro terço da cena (pega a área "esperando" o resto
      // entrar) e no quadro em que tudo já entrou; vale a menor.
      if (telaCheiaCena) {
        const qTerco = Math.max(1, Math.round(m.quadros / 3));
        const medirOcupacao = (q: number) => p.evaluate<{ fracao: number; conteudoPx: number; areaPx: number }>(`(function () {
          window.__qaMedir(${q}, ${q + 1}, ${FPS_QA});
          var host = document.getElementById(${JSON.stringify(e.id + '--qa-host')});
          function opacidade(el) {
            var op = 1, a = el;
            while (a && a !== host) { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
            return op;
          }
          var z = window.SeuEditor.zona('cena-tela-cheia', ${m.inicio});
          var y0 = Infinity, y1 = -Infinity;
          Array.prototype.forEach.call(host ? host.querySelectorAll('*') : [], function (el) {
            if (el.children.length || /^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName) || el.closest('.fundo')) return;
            var cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.display === 'none' || opacidade(el) < 0.05) return;
            var r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) return;
            y0 = Math.min(y0, r.top); y1 = Math.max(y1, r.bottom);
          });
          var alt = y1 > y0 ? Math.min(z.y + z.h, y1) - Math.max(z.y, y0) : 0;
          return { fracao: z.h > 0 ? Math.max(0, alt) / z.h : 0, conteudoPx: Math.round(Math.max(0, alt)), areaPx: Math.round(z.h) };
        })()`);
        const terco = await medirOcupacao(qTerco);
        const pico = await medirOcupacao(qCheio);
        ocupacao = { ...(terco.fracao <= pico.fracao ? terco : pico), terco: { ...terco, t: Number((m.inicio + qTerco / FPS).toFixed(2)) }, pico: { ...pico, t: Number((m.inicio + qCheio / FPS).toFixed(2)) } };
      }
      // Fonte mínima: tamanho efetivo (fonte × escala) de cada texto visível, de 3 em 3 quadros.
      fontesPequenas = await p.evaluate<{ texto: string; px: number; q0: number; q1: number }[]>(`(function () {
        var host = document.getElementById(${JSON.stringify(e.id + '--qa-host')});
        if (!host) return [];
        var folhas = Array.prototype.filter.call(host.querySelectorAll('*'), function (el) {
          if (/^(SCRIPT|STYLE|TEMPLATE)$/.test(el.tagName)) return false;
          for (var i = 0; i < el.childNodes.length; i++) { var n = el.childNodes[i]; if (n.nodeType === 3 && n.textContent.trim()) return true; }
          return false;
        });
        function opacidade(el) {
          var op = 1, a = el;
          while (a && a !== host) { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
          return op;
        }
        var abertos = {};
        var out = [];
        var passo = 3, fim = ${m.quadros};
        function fechar(chave, q) {
          var a = abertos[chave];
          if (a && q - a.q0 >= ${Math.round(LIMITES_CENA.fonteMinS * FPS)}) out.push({ texto: a.texto, px: Math.round(a.px * 10) / 10, q0: a.q0, q1: q });
          delete abertos[chave];
        }
        for (var q = 0; q < fim; q += passo) {
          window.__qaMedir(q, q + 1, ${FPS_QA});
          var vistos = {};
          folhas.forEach(function (el, i) {
            var cs = getComputedStyle(el);
            if (cs.visibility === 'hidden' || cs.display === 'none' || opacidade(el) < 0.5) return;
            var r = el.getBoundingClientRect();
            if (r.width < 1 || r.height < 1 || !el.offsetHeight) return;
            var px = parseFloat(cs.fontSize) * (r.height / el.offsetHeight);
            if (!(px < ${LIMITES_CENA.fonteMinPx} - 0.5)) return;
            vistos[i] = true;
            var a = abertos[i];
            if (!a) abertos[i] = { q0: q, px: px, texto: el.textContent.trim().slice(0, 30) };
            else a.px = Math.min(a.px, px);
          });
          Object.keys(abertos).forEach(function (k) { if (!vistos[k]) fechar(k, q); });
        }
        Object.keys(abertos).forEach(function (k) { fechar(k, fim); });
        return out;
      })()`);
      // V18: rótulos (data-qa-caixa="rotulo") não se cruzam em nenhum quadro, nem na entrada.
      sobrepostos = await p.evaluate<{ a: string; b: string; q: number }[]>(`(function () {
        var host = document.getElementById(${JSON.stringify(e.id + '--qa-host')});
        if (!host) return [];
        var rotulos = Array.prototype.slice.call(host.querySelectorAll('[data-qa-caixa="rotulo"]'));
        if (rotulos.length < 2) return [];
        function opacidade(el) {
          var op = 1, a = el;
          while (a && a !== host) { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
          return op;
        }
        var out = [], vistos = {};
        for (var q = 0; q < ${m.quadros}; q++) {
          window.__qaMedir(q, q + 1, ${FPS_QA});
          var cx = rotulos.map(function (el) {
            if (getComputedStyle(el).display === 'none' || opacidade(el) < 0.05) return null;
            return el.getBoundingClientRect();
          });
          for (var i = 0; i < cx.length; i++) for (var j = i + 1; j < cx.length; j++) {
            var a = cx[i], b = cx[j];
            if (!a || !b) continue;
            var dx = Math.min(a.right, b.right) - Math.max(a.left, b.left), dy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (dx > 2 && dy > 2 && !vistos[i + '-' + j]) { vistos[i + '-' + j] = true; out.push({ a: rotulos[i].textContent.trim().slice(0, 30), b: rotulos[j].textContent.trim().slice(0, 30), q: q }); }
          }
        }
        return out;
      })()`);
      // Tempo por quadro: seek + captura, com a cena e sem ela (o mesmo quadro).
      await p.setViewport({ width: 1080, height: 1920, deviceScaleFactor: 1 });
      const n = Math.min(LIMITES_CUSTO.amostras, m.quadros);
      const qs = Array.from({ length: n }, (_, i) => Math.min(m.quadros - 1, Math.round(((i + 0.5) * m.quadros) / n)));
      const host = JSON.stringify(e.id + '--qa-host');
      const medir = async (destino: number[]) => {
        for (const q of qs) {
          const t = performance.now();
          await p.evaluate(`(function () { var tl = window.__timelines[${JSON.stringify(e.id)}]; if (tl) tl.seek(${q / FPS + 0.0005}, false); return 0; })()`);
          await p.screenshot({ type: 'jpeg', clip: { x: 0, y: 0, width: 1080, height: 1920 } });
          destino.push(performance.now() - t);
        }
      };
      await medir([]); // aquece
      await medir(tempos.com);
      await p.evaluate(`(function () { var h = document.getElementById(${host}); if (h) h.style.display = 'none'; return 0; })()`);
      await medir(tempos.sem);
    },
  });

  const tCena = (q: number) => q / FPS;
  // Zonas do rosto no tempo da edição (a composição mínima começa no início do evento).
  const zonasEm = (t: number) => {
    if (!m.rosto || telaCheiaCena) return null;
    const a = amostraEm(m.rosto, m.inicio + t);
    return a && a.detectado ? a.zonas : null;
  };
  const visuais = analisarVisual({ medicao, fps: FPS, zonasEm, safe: m.safe, entradaMs: m.entradaMs }).filter((x) => !['gancho-medido', 'colisao-legenda'].includes(x.regra));
  const deslocar = (x: ItemQa): ItemQa => ({ ...x, ...(x.t !== undefined ? { t: Number((x.t + m.inicio).toFixed(3)) } : {}), ...(x.inicio !== undefined ? { inicio: Number((x.inicio + m.inicio).toFixed(3)) } : {}), ...(x.fim !== undefined ? { fim: Number((x.fim + m.inicio).toFixed(3)) } : {}) });
  itens.push(...visuais.map(deslocar));
  itens.push(...analisarTextoNaBorda(medicao.quadros, FPS).map(deslocar));
  itens.push(...analisarEtapas(medicao.etapas, FPS).map(deslocar));
  void tCena;

  add({ regra: 'timeline', estado: temTimeline ? 'ok' : 'falha', mensagem: temTimeline ? 'A cena registra a timeline e monta sem erro.' : 'A cena não registrou a timeline em window.__timelines.' });
  const erros = medicao.erros.filter(Boolean);
  add({ regra: 'erros-pagina', estado: erros.length ? 'falha' : 'ok', mensagem: erros.length ? `Erros na página: ${erros.slice(0, 3).join(' | ')}` : 'Sem erros de script na página.' });
  const avisosBloco = medicao.avisosBlocos.filter((a) => a.instancia === e.id);
  if (avisosBloco.length) add({ regra: 'fallback', estado: 'aviso', mensagem: `A cena caiu no plano B: ${avisosBloco.map((a) => a.mensagem).join(' | ')}` });
  add({ regra: 'rede-medida', estado: requisicoes.length ? 'falha' : 'ok', mensagem: requisicoes.length ? `A página pediu ${requisicoes.length} recurso(s) de fora: ${[...new Set(requisicoes)].slice(0, 3).join(', ')}.` : 'Nenhuma requisição de rede no Chrome.' });
  const semFonte = fontes.filter((x) => !x.ok);
  add({
    regra: 'fontes-medidas',
    estado: semFonte.length ? 'falha' : 'ok',
    mensagem: semFonte.length ? `Texto em fonte que não carregou (cai na do sistema): ${semFonte.map((x) => x.familia).join(', ')}.` : `Fontes carregadas do estilo: ${fontes.map((x) => x.familia).join(', ') || '(sem texto)'}.`,
  });
  add({
    regra: 'transbordo',
    estado: transbordo.length ? 'falha' : 'ok',
    mensagem: transbordo.length ? `Texto vazando: ${transbordo.slice(0, 3).map((x) => `"${x.texto}" ${x.motivo}`).join('; ')}.` : 'Nenhum texto vaza da caixa nem da safe area com tudo na tela.',
    ...(transbordo.length ? { dica: 'Encurte o texto ou troque de zona.' } : {}),
  });
  if (continua) {
    // Contraste do texto contra o fundo próprio, no quadro assentado de cada etapa (texto grande: 3:1).
    const baixos = contrastesEtapas.filter((x) => x.razao < LIMITES_CENA.contrasteMin);
    const menorC = contrastesEtapas.reduce((a, x) => Math.min(a, x.razao), Infinity);
    add({
      regra: 'contraste-etapas',
      estado: baixos.length ? 'falha' : 'ok',
      mensagem: baixos.length
        ? `Texto com pouco contraste: ${baixos.slice(0, 3).map((x) => `"${x.texto}" ${x.razao}:1 (etapa ${x.etapa})`).join('; ')} (mínimo ${LIMITES_CENA.contrasteMin}:1).`
        : `Todo texto da cena tem contraste de pelo menos ${LIMITES_CENA.contrasteMin}:1 contra o fundo em cada etapa (o menor: ${Number.isFinite(menorC) ? menorC : '—'}:1).`,
      ...(baixos.length ? { dica: 'Use as cores de texto do estilo sobre a superfície do painel (tokens), sem texto suave sobre o acento.' } : {}),
    });
    const erradas = etapasNoQuadro.filter((x) => x.no !== String(x.etapa) || (x.etapa > 1 && x.antes === String(x.etapa)));
    add({
      regra: 'etapas-no-quadro',
      estado: erradas.length ? 'falha' : 'ok',
      mensagem: erradas.length
        ? `Etapa fora do quadro da âncora: ${erradas.map((x) => `${x.etapa} (no quadro ${x.q}: ${x.no ?? '—'}; antes: ${x.antes ?? '—'})`).join('; ')}.`
        : `Cada etapa entra no quadro da âncora dela (${etapasNoQuadro.map((x) => `${x.etapa}: ${(m.inicio + x.q / FPS).toFixed(2)} s`).join(', ')}).`,
    });
  }
  if (continua || (m.evento.padrao && (PADROES_COM_ILUSTRACAO as readonly string[]).includes(m.evento.padrao))) {
    add({
      regra: 'rotulos-sobrepostos',
      estado: sobrepostos.length ? 'falha' : 'ok',
      mensagem: sobrepostos.length
        ? `Rótulos que se cruzam: ${sobrepostos.slice(0, 3).map((x) => `"${x.a}" e "${x.b}" em ${(m.inicio + x.q / FPS).toFixed(2)} s`).join('; ')}.`
        : 'Nenhum rótulo cruza outro, em nenhum quadro (entrada incluída).',
      ...(sobrepostos.length ? { dica: 'Encurte um dos rótulos, troque o lado da parte ou divida a frase em duas cenas.' } : {}),
    });
  }
  // Legibilidade no celular: fonte mínima efetiva.
  const menor = fontesPequenas.slice().sort((a, b) => a.px - b.px);
  add({
    regra: 'fonte-minima',
    estado: menor.length ? 'falha' : 'ok',
    mensagem: menor.length
      ? `Texto pequeno demais para o celular (mínimo ${LIMITES_CENA.fonteMinPx} px em 1080×1920): ${menor.slice(0, 3).map((x) => `"${x.texto}" ${x.px} px de ${(m.inicio + x.q0 / FPS).toFixed(2)} s a ${(m.inicio + x.q1 / FPS).toFixed(2)} s`).join('; ')}.`
      : `Todo texto da cena fica com pelo menos ${LIMITES_CENA.fonteMinPx} px na tela.`,
    ...(menor.length ? { dica: 'Encurte o texto (o padrão reduz a fonte para caber) ou dê mais área à cena (outra zona, tela cheia).' } : {}),
  }, menor.length ? { medidas: { minimoPx: LIMITES_CENA.fonteMinPx, textos: menor.slice(0, 6) } } : {});
  // Tela cheia: a cena ocupa a área (decisão provisória).
  // (atribuída no callback `depois`: o TS não acompanha)
  const oc = ocupacao as (Ocupacao & { terco: Ocupacao & { t: number }; pico: Ocupacao & { t: number } }) | null;
  if (telaCheiaCena && oc) {
    const ocupacao = oc;
    const ok = ocupacao.fracao >= LIMITES_CENA.ocupacaoMin;
    add({
      regra: 'ocupacao',
      estado: ok ? 'ok' : 'falha',
      mensagem: `Em tela cheia o conteúdo cobre ${Math.round(ocupacao.terco.fracao * 100)}% da altura da área no fim do primeiro terço da cena (${ocupacao.terco.t.toFixed(2)} s) e ${Math.round(ocupacao.pico.fracao * 100)}% com tudo na tela (${ocupacao.pico.conteudoPx} de ${ocupacao.pico.areaPx} px); mínimo ${Math.round(LIMITES_CENA.ocupacaoMin * 100)}% nos dois.`,
      ...(ok ? {} : { dica: 'A cena em tela cheia precisa ocupar a área desde o começo: tipografia de display, composição centrada (SE.encaixar com { ampliar }, SE.ocupar) e os itens que ainda vão entrar já no lugar, apagados. Ou use a cena num card (camada sobreposto).' }),
    }, { medidas: ocupacao as unknown as Record<string, unknown> });
  }

  // 4. Custo (DV4).
  const msCom = mediana(tempos.com);
  const msSem = mediana(tempos.sem);
  const msPorQuadro = Math.round(msCom * 10) / 10;
  const custo: CustoCena = { msPorQuadro, msSemCena: Math.round(msSem * 10) / 10, msAMais: Math.round((msCom - msSem) * 10) / 10, quadros: m.quadros, estimativaS: Number(((msPorQuadro * m.quadros) / 1000).toFixed(2)) };
  const anterior = lerValidacao(pasta, e.id);
  if (anterior?.custo?.previaS !== undefined) custo.previaS = anterior.custo.previaS;
  const estCusto = avaliarCusto(custo);
  add({
    regra: 'custo',
    estado: estCusto,
    mensagem: `Custo: ${custo.msPorQuadro} ms por quadro (${custo.msAMais >= 0 ? '+' : ''}${custo.msAMais} ms pela cena; limite ${LIMITES_CUSTO.msPorQuadro.aviso}/${LIMITES_CUSTO.msPorQuadro.falha}), ~${custo.estimativaS} s de render na cena (limite ${LIMITES_CUSTO.cenaS.aviso}/${LIMITES_CUSTO.cenaS.falha} s).`,
    ...(estCusto !== 'ok' ? { dica: 'Simplifique a cena: menos elementos animados ao mesmo tempo, sem filtros (blur, sombras grandes) animados, ou encurte-a.' } : {}),
  }, { medidas: custo as unknown as Record<string, unknown> });
  // Total do vídeo: esta cena + a última validação das outras cenas de nível 3 do plano.
  const outros = (lerJsonDecupagem(join(pasta, ARQUIVO_DECUPAGEM)) as { eventos: EventoBruto[] }).eventos.filter((x) => x.nivel === 3 && x.id !== e.id);
  const cenasVideo = [{ evento: e.id, estimativaS: custo.estimativaS, medido: true }];
  for (const o of outros) {
    const val = lerValidacao(pasta, o.id);
    // Sem validação: estima pelo limite de aviso por quadro (conservador).
    const q = Math.round((o.fim - o.inicio) * FPS);
    cenasVideo.push({ evento: o.id, estimativaS: val?.custo ? val.custo.estimativaS : Number(((LIMITES_CUSTO.msPorQuadro.aviso * q) / 1000).toFixed(2)), medido: !!val?.custo });
  }
  const totalS = Number(cenasVideo.reduce((s, x) => s + x.estimativaS, 0).toFixed(2));
  const estVideo = avaliarCustoVideo(totalS);
  add({
    regra: 'custo-video',
    estado: estVideo,
    mensagem: `Cenas de nível 3 no vídeo: ${cenasVideo.length}, ~${totalS} s de render das cenas no total (limite ${LIMITES_CUSTO.videoS.aviso}/${LIMITES_CUSTO.videoS.falha} s)${cenasVideo.some((x) => !x.medido) ? '; as não validadas entram pela estimativa conservadora' : ''}.`,
    ...(estVideo !== 'ok' ? { dica: 'Troque as cenas menos importantes por blocos do catálogo (nível 1) ou encurte-as.' } : {}),
  });

  const relatorio: RelatorioCena = {
    versao: 1,
    evento: e.id,
    padrao: e.padrao ?? null,
    cena: relative(pasta, e.origemHtml),
    fala: e.fala ?? '',
    inicio: e.inicio,
    fim: e.fim,
    camada: e.camadaFinal,
    zona: e.zonaFinal,
    estilo: m.estiloId,
    resumo: resumir(itens),
    itens: itens as RelatorioCena['itens'],
    custo,
    custoVideo: { totalS, cenas: cenasVideo, estado: estVideo },
    tempoS: Number(((performance.now() - t0) / 1000).toFixed(1)),
  };
  gravarJson(join(pasta, PASTA_TRABALHO_CENAS, e.id, ARQUIVO_VALIDACAO), relatorio);
  // A validação fica fora da pasta da composição mínima (que é refeita a cada validar/prévia).
  gravarJson(join(pasta, PASTA_TRABALHO_CENAS, `${e.id}.validacao.json`), relatorio);
  if (!m.comVideo) avisos.push({ codigo: 'cena-sem-video', mensagem: 'Sem a composição do projeto, a cena foi medida sem o vídeo por baixo (o rosto vale igual).', dica: 'Rode `seueditor compor` uma vez para ter o vídeo base.' });
  rmSync(pastaQa, { recursive: true, force: true });
  return { relatorio, avisos };
}

export function lerValidacao(pasta: string, eventoId: string): RelatorioCena | null {
  const arq = join(pasta, PASTA_TRABALHO_CENAS, `${eventoId}.validacao.json`);
  if (!existsSync(arq)) return null;
  try {
    return JSON.parse(readFileSync(arq, 'utf8')) as RelatorioCena;
  } catch {
    return null;
  }
}

// ------------------------------------------------------------ prévia

export type ResultadoPreviaCena = { evento: string; video: string; folha: string; renderS: number; quadros: number; comVideo: boolean };

/** Rascunho só da cena (`previa/cenas/<evento>.mp4`) e a folha de quadros (`.png`). */
export async function previaCena(pasta: string, eventoId: string): Promise<{ dados: ResultadoPreviaCena; avisos: Mensagem[] }> {
  const avisos: Mensagem[] = [];
  const m = await montarCena(pasta, eventoId);
  const saida = join(pasta, PASTA_PREVIA_CENAS);
  mkdirSync(saida, { recursive: true });
  const video = join(saida, `${eventoId}.mp4`);
  const tmp = join(saida, `${eventoId}.tmp.mp4`);
  rmSync(tmp, { force: true });
  const renderS = await renderHf(m.comp, tmp, ['--quality', 'draft'], join(saida, `${eventoId}.log`));
  copyFileSync(tmp, video);
  rmSync(tmp, { force: true });
  const n = Math.min(8, Math.max(3, Math.round(m.duracao / 0.4)));
  const instantes = Array.from({ length: n }, (_, i) => Number(((m.duracao * (i + 0.5)) / n).toFixed(3)));
  const folha = join(saida, `${eventoId}.png`);
  await gerarFolha(video, folha, { instantes, larguraCelula: 240, titulo: `${eventoId} · ${m.evento.padrao ?? 'cena'} · "${(m.evento.fala ?? '').slice(0, 60)}"` });
  // O render real entra no custo da validação, se houver.
  const arq = join(pasta, PASTA_TRABALHO_CENAS, `${eventoId}.validacao.json`);
  const val = lerValidacao(pasta, eventoId);
  if (val?.custo) {
    val.custo.previaS = Number(renderS.toFixed(1));
    gravarJson(arq, val);
  }
  if (!m.comVideo) avisos.push({ codigo: 'cena-sem-video', mensagem: 'A prévia saiu sem o vídeo por baixo (a composição do projeto ainda não existe).', dica: 'Rode `seueditor compor` uma vez.' });
  if (existsSync(video) && statSync(video).size === 0) throw new ErroSeuEditor('previa-vazia', `A prévia de ${eventoId} saiu vazia.`);
  return { dados: { evento: eventoId, video, folha, renderS: Number(renderS.toFixed(1)), quadros: m.quadros, comVideo: m.comVideo }, avisos };
}
