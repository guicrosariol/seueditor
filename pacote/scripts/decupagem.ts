// Plano editorial do projeto (T16): `decupagem.json` (máquina, validado pelo
// schema `motion/decupagem.schema.json`) e `plano.md` (legível, gerado a
// partir do json; nunca editado à mão).
//
// Cada evento traz { id, tipo_momento, inicio, fim, bloco, nivel, parametros,
// zona } no tempo EDITADO (o da timeline.json); os extras (print, B-roll) vêm
// posicionados no mesmo tempo. O agente escreve o json; `seueditor compor`
// valida, arredonda os tempos ao quadro e monta a composição.

import { existsSync, readFileSync } from 'node:fs';
import { basename, extname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Mensagem } from './cli.ts';
import type { AncoraLegenda, PapelPalavra, TipoLegenda } from './estilo.ts';
import { conferirValor, type BlocoMotion, type CatalogoMotion, type ParametroBloco } from './catalogo.ts';
import { ErroSeuEditor } from './erros.ts';
import { validarEsquema, type Esquema, type Problema } from './esquema.ts';
import type { NomeLayout, TrechoLayoutPlano, TrechoLayoutResolvido } from './layout.ts';
import { FLASH_MAX_S, type TrechoLookPlano, type TrechoLookResolvido } from './looks.ts';
import { DURACAO_MIN_COLAGEM, ehModoColagem, ITENS_COLAGEM, lerRegiao, ROTULO_MAX, type ModoColagem } from './colagem.ts';
import { chavesComparaveis, palavrasSignificativas } from './legenda.ts';
import { problemasLousa } from './lousa.ts';
import type { RitmoPlano } from './densidade.ts';
import { looksDoArco, type TrechoArcoResolvido } from './arco.ts';
import { convexo, lerCantos } from './plano-cenario.ts';
import { parametrosComMarcas } from './caderno-de-receita.ts';
import { conferirEtapas, ehCenaContinua, layoutDaCena, LIMITES_CONTINUA, parametroEtapas, type EtapaPlano } from './explicacao-continua.ts';
import { lerIlustracoes } from './ilustracoes.ts';

export const VERSAO_DECUPAGEM = 1;
export const ARQUIVO_DECUPAGEM = 'decupagem.json';
export const ARQUIVO_PLANO = 'plano.md';
export const ARQUIVO_SCHEMA_DECUPAGEM = fileURLToPath(new URL('../motion/decupagem.schema.json', import.meta.url));
const FPS = 30;
/** Ids que a composição já usa. */
const IDS_RESERVADOS = ['main', 'base', 'audio', 'legenda'];
const ID_LEGENDA = 'legenda-palavra-ativa';

export const EXTENSOES_PRINT = ['.png', '.jpg', '.jpeg', '.webp'];
export const EXTENSOES_BROLL = ['.mp4', '.mov', '.m4v', '.webm'];

export type Nivel = 1 | 2 | 3;
export type ZonaPlano = 'terco-superior' | 'centro' | 'terco-inferior' | 'acima-da-legenda' | 'ancorado-rosto' | 'tela-cheia' | 'area-livre';

/**
 * Estilos do pacote. A lista `estilos` do catálogo (só nos efeitos de caráter forte) vale para eles; um
 * estilo próprio do usuário aceita todos os blocos. O estilo é acabamento: os blocos desenhados para um
 * estilo (`estilo_origem`) entram em qualquer outro.
 */
export const ESTILOS_CONHECIDOS: readonly string[] = [
  'editorial', 'tech-mono', 'pop-cor', 'dinamico-creator',
  'estudio-noir', 'prontuario', 'autos', 'pregao', 'caderno-de-receita', 'placar', 'planta-baixa', 'lousa', 'sessao',
  'montador',
];

/**
 * V11 (decisão provisória): teto de looks por vídeo, em qualquer densidade. Até ~60 s: 2 looks de
 * trecho e, à parte, 2 `flash-cor`; a cada minuto a mais, +2 de cada.
 */
export function tetoLooks(duracaoS: number): { trechos: number; flashes: number } {
  const minutos = Math.max(1, Math.round(duracaoS / 60));
  return { trechos: 2 * minutos, flashes: 2 * minutos };
}

export type EventoPlano = {
  id: string;
  tipo_momento: string;
  inicio: number;
  fim: number;
  bloco: string | null;
  nivel: Nivel;
  cena?: string;
  camada?: 'sobreposto' | 'tela_cheia';
  /** Nível 3 (V10): o padrão de cena de onde a cena saiu (`seueditor cena criar`). */
  padrao?: string;
  parametros: Record<string, unknown>;
  zona: ZonaPlano | null;
  nota?: string;
  fala?: string;
  /** A legenda enquanto o evento está na tela (padrão `auto`: some se o bloco de texto repete a fala). */
  legenda?: 'auto' | 'manter' | 'ocultar';
  /** V11: usa o bloco mesmo fora da afinidade do estilo (`estilos` no catálogo); exige `nota` com o porquê. */
  forcar_estilo?: boolean;
  /** D27: o que entra aqui, em palavras simples para o criador (vai para a proposta). */
  sugestao?: string;
  /** D27: o vídeo de apoio que deixaria este momento melhor; o evento é a alternativa se o criador não mandar. */
  broll_sugerido?: string;
  /** V19: explicação contínua (nível 3, padrão `explicacao-continua`): uma etapa por frase, até 8. */
  etapas?: EtapaPlano[];
};

export type ExtraPlano = {
  id: string;
  tipo: 'print' | 'broll';
  arquivo: string;
  inicio: number;
  fim: number;
  /** D16 (`tela_cheia`, `sobreposto`) e a colagem do V09 (`janela`, `dispositivo`, `pilha`, `feed`, `zoom-em-detalhe`). */
  modo: 'tela_cheia' | 'sobreposto' | ModoColagem;
  movimento?: 'leve' | 'nenhum';
  /** Pilha e feed (V09): as outras mídias, na ordem de entrada, depois do `arquivo`. */
  mais_arquivos?: string[];
  /** Dispositivo (V09): moldura genérica de celular (padrão) ou de navegador. Janela (V24): `grampo` (foto grampeada) ou `clipe` (print preso por clipe). */
  moldura?: 'celular' | 'navegador' | 'grampo' | 'clipe';
  /** V20 (mixado no V22): volume do som original do B-roll, filtrado. Sem ele, mudo (D16). */
  manter_ambiencia_db?: number;
  /** Janela, dispositivo e zoom-em-detalhe (V09): células da grade do T10 (ex.: "C5:F8") do destaque ou do zoom. */
  regiao?: string;
  /** Colagem (V09): rótulo curto numa pílula acima da colagem. */
  rotulo?: string;
  zona?: 'terco-superior' | 'centro' | 'acima-da-legenda';
  midia_inicio?: number;
  descricao?: string;
  /** A legenda enquanto o extra está na tela (padrão `auto`: num print, some se a `descricao` repete a fala). */
  legenda?: 'auto' | 'manter' | 'ocultar';
};

export type Decupagem = {
  $schema?: string;
  versao: typeof VERSAO_DECUPAGEM;
  projeto?: string;
  estilo?: string;
  resumo?: string;
  /** `tipo`: o tipo de legenda só deste vídeo (V02), que vence o do aprendizado e o do estilo. */
  legenda?: {
    ativa?: boolean;
    linha_base_pct?: number;
    tipo?: TipoLegenda;
    ancora?: AncoraLegenda;
    papeis?: { palavra: string; papel: PapelPalavra; inicio?: number }[];
    /** V22: trechos com outra âncora (a `cenario` leva os 4 cantos da superfície). */
    trechos?: { inicio: number; fim: number; ancora: AncoraLegenda; cantos?: string; nota?: string }[];
  };
  /** Id de uma faixa do acervo de som para este vídeo (o `mixar` confere se existe). */
  trilha?: string;
  eventos: EventoPlano[];
  extras?: ExtraPlano[];
  /** Layout do vídeo da pessoa (V05): o padrão do vídeo (sem ele, o do estilo) e os trechos com outro layout. */
  layout?: { padrao?: NomeLayout; trechos?: TrechoLayoutPlano[] };
  /** Looks de cor por trecho (V06). */
  looks?: { trechos?: TrechoLookPlano[] };
  /** Ritmo deste vídeo (V11): o nível de densidade e/ou a meta de eventos por minuto, que vencem os do estilo. */
  ritmo?: RitmoPlano;
  /** V20 (usado no V22): o arco emocional, o tom de cada trecho. */
  arco?: TrechoArco[];
};

/** Um trecho do arco emocional (V20): o tom que guia looks e trilha no V22. */
export type TrechoArco = { inicio: number; fim: number; tom: 'baixo' | 'neutro' | 'alto'; nota?: string };

/** Evento pronto para montar: tempos no quadro, zona e camada resolvidas, valores completos. */
export type EventoResolvido = EventoPlano & {
  /** Bloco do catálogo (níveis 1 e 2); null no nível 3. */
  def: BlocoMotion | null;
  camadaFinal: 'sobreposto' | 'tela_cheia' | 'camera';
  usaRastreamento: 'rosto' | 'mascara' | null;
  zonaFinal: ZonaPlano;
  /** Quadros [início, fim) na edição. */
  quadros: [number, number];
  /** Caminho absoluto do HTML de origem (bloco do catálogo ou cena do projeto). */
  origemHtml: string;
};

export type ExtraResolvido = ExtraPlano & {
  caminho: string;
  quadros: [number, number];
  /** Colagem (V09): caminhos absolutos dos `mais_arquivos`, com o tipo de cada um (pela extensão). */
  mais?: { caminho: string; tipo: 'print' | 'broll' }[];
};

/** O extra cobre a tela inteira na v1 (print ou B-roll em `tela_cheia`)? A colagem (V09) depende do layout: veja `colagem.ts`. */
export const ehTelaCheia = (x: Pick<ExtraPlano, 'modo'>) => x.modo === 'tela_cheia';

export type PlanoResolvido = {
  decupagem: Decupagem;
  eventos: EventoResolvido[];
  extras: ExtraResolvido[];
  legenda: boolean;
  /** Altura fixa da legenda neste vídeo (% da altura), ou null (o compor escolhe pelo contraste). */
  legendaLinhaBasePct: number | null;
  /** Tipo de legenda só deste vídeo (V02), ou null (o do aprendizado ou do estilo). Opcional para quem monta o plano à mão. */
  legendaTipo?: TipoLegenda | null;
  /** Âncora da legenda só deste vídeo (V20), ou null (a do estilo). */
  legendaAncora?: AncoraLegenda | null;
  /** Papéis de palavras da legenda `composicao` marcados pelo agente (V20). */
  legendaPapeis?: { palavra: string; papel: PapelPalavra; inicio?: number }[];
  /** V22: trechos da legenda com outra âncora, no quadro. */
  legendaTrechos?: { quadros: [number, number]; ancora: AncoraLegenda; cantos?: string }[];
  /** V22: arco emocional no quadro (o mixar desce a trilha nos baixos e alinha a virada). */
  arco?: TrechoArcoResolvido[];
  /** Faixa do acervo pedida pelo plano, ou null. */
  trilha: string | null;
  estilo: string;
  /** Layout do vídeo (V05): padrão do plano (null = o do estilo) e trechos no quadro. Opcional para quem monta o plano à mão. */
  layout?: { padrao: NomeLayout | null; trechos: TrechoLayoutResolvido[] };
  /** Looks de cor por trecho (V06), no quadro. Opcional para quem monta o plano à mão. */
  looks?: TrechoLookResolvido[];
  /** Ritmo do plano (V11), ou null (o do estilo). Opcional para quem monta o plano à mão. */
  ritmo?: RitmoPlano | null;
};

let esquemaCache: Esquema | null = null;
let ilustracoesCache: string[] | null = null;
export function esquemaDecupagem(): Esquema {
  esquemaCache ??= JSON.parse(readFileSync(ARQUIVO_SCHEMA_DECUPAGEM, 'utf8')) as Esquema;
  return esquemaCache;
}

/** Lê o `decupagem.json` do projeto (sem validar). */
export function lerJsonDecupagem(arquivo: string): unknown {
  let texto: string;
  try {
    texto = readFileSync(arquivo, 'utf8');
  } catch {
    throw new ErroSeuEditor('decupagem-ausente', `O projeto ainda não tem ${ARQUIVO_DECUPAGEM} (${arquivo}).`, {
      dica: 'Escreva o plano editorial (eventos e extras no tempo editado) seguindo .motor/motion/decupagem.schema.json.',
      detalhes: { arquivo },
    });
  }
  try {
    return JSON.parse(texto);
  } catch (erro) {
    throw new ErroSeuEditor('json-invalido', `${basename(arquivo)} não é um JSON válido: ${erro instanceof Error ? erro.message : String(erro)}`, {
      dica: 'Confira vírgulas, aspas e chaves (JSON não aceita comentários nem vírgula depois do último item).',
      detalhes: { arquivo },
    });
  }
}

const noQuadro = (t: number) => Math.round(t * FPS);

/** Normalização do `gancho-cinetico` (igual à do bloco): sem acento, sem pontuação, caixa alta. */
const normalGancho = (s: string) => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w]/g, '').toUpperCase();

/**
 * Onde o `destaque` do `gancho-cinetico` está no `texto`: índices [primeira, última] da
 * sequência de palavras (a primeira ocorrência), ou `null` se não está. Vazio = a última
 * palavra. É a mesma regra do bloco (motion/blocos/gancho-cinetico/bloco.html).
 */
export function posicaoDestaque(texto: string, destaque: string): [number, number] | null {
  const palavras = texto.trim().split(/\s+/).filter(Boolean);
  const alvo = destaque.trim().split(/\s+/).map(normalGancho).filter(Boolean);
  if (!palavras.length) return null;
  if (!alvo.length) return [palavras.length - 1, palavras.length - 1];
  for (let k = 0; k + alvo.length <= palavras.length; k++) {
    if (alvo.every((a, j) => normalGancho(palavras[k + j]!) === a)) return [k, k + alvo.length - 1];
  }
  return null;
}
const seg = (t: number) => `${t.toFixed(2).replace('.', ',')} s`;

/** Separa erro de tipo (problema) de estouro de limite (aviso): confere o valor sem os limites. */
function conferirParametro(par: ParametroBloco, v: unknown): { tipo: string | null; limite: string | null } {
  const semLimites: ParametroBloco = { ...par };
  delete semLimites.max_chars;
  delete semLimites.max_itens;
  delete semLimites.min;
  delete semLimites.max;
  const tipo = conferirValor(semLimites, v);
  return { tipo, limite: tipo ? null : conferirValor(par, v) };
}

export type ContextoValidacao = {
  catalogo: CatalogoMotion;
  /** Duração da edição (timeline.duracaoS). */
  duracaoS: number;
  pastaProjeto: string;
  /**
   * Palavras da fala no tempo editado (`timeline.transcricao.palavras`). Com elas, a `fala` de
   * uma cena de nível 3 é conferida contra o que se ouve no intervalo do evento (V10).
   */
  palavras?: readonly PalavraFalada[];
};

export type PalavraFalada = { texto: string; inicio: number; fim: number };

/** V10: a fala de uma cena tem de estar no intervalo do evento (com esta folga dos dois lados). */
export const FOLGA_FALA_S = 0.6;
/** V10: fração mínima das palavras significativas da `fala` que se ouvem no intervalo do evento. */
export const FALA_MIN_FRACAO = 0.6;

export type ConferenciaFala = {
  /** Fração das palavras significativas da `fala` ouvidas no intervalo (1 sem palavras significativas). */
  fracao: number;
  significativas: string[];
  faltando: string[];
  /** O que se ouve no intervalo (com a folga), para a mensagem. */
  ouvido: string;
};

/**
 * V10, regra do dono: a cena ilustra EXATAMENTE a frase em que entra. Confere se as palavras
 * significativas da `fala` (3 letras ou mais, ou números; números pelo valor) se ouvem entre
 * `inicio − FOLGA_FALA_S` e `fim + FOLGA_FALA_S`.
 */
export function conferirFala(fala: string, palavras: readonly PalavraFalada[], inicio: number, fim: number): ConferenciaFala {
  const janela = palavras.filter((p) => p.fim > inicio - FOLGA_FALA_S && p.inicio < fim + FOLGA_FALA_S);
  const ouvidas = new Set(chavesComparaveis(janela.map((p) => p.texto)));
  const significativas = palavrasSignificativas(fala);
  const faltando = significativas.filter((k) => !ouvidas.has(k));
  return {
    fracao: significativas.length ? (significativas.length - faltando.length) / significativas.length : 1,
    significativas,
    faltando,
    ouvido: janela.map((p) => p.texto).join(' '),
  };
}

export type ResultadoValidacao = { problemas: Problema[]; avisos: Mensagem[]; plano: PlanoResolvido | null };

/**
 * Valida o plano: schema e regras entre campos. Problemas impedem a montagem
 * (`decupagem-invalida`); avisos (parâmetro acima do `max_chars`, duração fora
 * da recomendada...) vão para o envelope e a montagem segue.
 */
export function validarDecupagem(valor: unknown, ctx: ContextoValidacao): ResultadoValidacao {
  const problemas = validarEsquema(valor, esquemaDecupagem());
  const avisos: Mensagem[] = [];
  if (problemas.length) return { problemas, avisos, plano: null };
  const dec = valor as Decupagem;
  const add = (caminho: string, codigo: Problema['codigo'], mensagem: string) => problemas.push({ caminho, codigo, mensagem });
  const porId = new Map(ctx.catalogo.blocos.map((b) => [b.id, b]));
  const quadrosTotal = noQuadro(ctx.duracaoS);
  const vistos = new Set<string>();
  const conferirId = (id: string, caminho: string) => {
    if (IDS_RESERVADOS.includes(id) || id.startsWith('legenda-')) add(caminho, 'valor', `\`${caminho}\` "${id}" é reservado pela composição; use outro id.`);
    if (vistos.has(id)) add(caminho, 'repetido', `\`${caminho}\` "${id}" repete o id de outro evento ou extra.`);
    vistos.add(id);
  };
  const conferirTempo = (inicio: number, fim: number, caminho: string): [number, number] => {
    const q: [number, number] = [noQuadro(inicio), noQuadro(fim)];
    if (q[1] <= q[0]) add(`${caminho}.fim`, 'intervalo', `\`${caminho}\` termina (${seg(fim)}) antes de começar (${seg(inicio)}) ou dura menos de um quadro.`);
    if (q[1] > quadrosTotal) add(`${caminho}.fim`, 'intervalo', `\`${caminho}.fim\` (${seg(fim)}) passa do fim da edição (${seg(ctx.duracaoS)}).`);
    return q;
  };
  /**
   * V11, regra do dono: todo look e toda troca de layout nasce de uma frase. Exige `fala` (a frase,
   * conferida contra o que se ouve no trecho, como nas cenas do V10) e `nota` (por que este
   * recurso ilustra esta frase).
   */
  const exigirMotivo = (c: string, oque: string, t: { inicio: number; fim: number; fala?: string; nota?: string }) => {
    if (!t.fala?.trim()) {
      add(`${c}.fala`, 'obrigatorio', `\`${c}\` (${oque}) precisa de "fala": a frase que ele ilustra, como está na transcrição. Sem frase, ${oque} é enfeite.`);
    } else if (ctx.palavras) {
      const f = conferirFala(t.fala, ctx.palavras, t.inicio, t.fim);
      if (f.fracao < FALA_MIN_FRACAO) {
        add(`${c}.fala`, 'valor', `\`${c}\` (${oque}): a fala "${t.fala}" não é a que se ouve de ${seg(t.inicio)} a ${seg(t.fim)} ("${f.ouvido}"); faltam ${f.faltando.join(', ')}. Ajuste o intervalo ou a fala.`);
      }
    }
    if (!t.nota?.trim()) add(`${c}.nota`, 'obrigatorio', `\`${c}\` (${oque}) precisa de "nota": por que ${oque} ilustra esta frase.`);
  };

  const eventos: EventoResolvido[] = [];
  dec.eventos.forEach((ev, i) => {
    const c = `eventos[${i}]`;
    conferirId(ev.id, `${c}.id`);
    const quadros = conferirTempo(ev.inicio, ev.fim, c);
    let def: BlocoMotion | null = null;
    let origemHtml = '';
    if (ev.nivel === 3) {
      if (ev.bloco !== null) add(`${c}.bloco`, 'valor', `\`${c}\` é de nível 3 (cena sob medida): use "bloco": null e "cena": "cenas/<arquivo>.html".`);
      // V10: a cena ilustra exatamente a frase em que entra; sem a frase e o motivo, não entra.
      if (!ev.fala?.trim()) {
        add(`${c}.fala`, 'obrigatorio', `\`${c}\` (${ev.id}) é uma cena sob medida e precisa de "fala": a frase que ela ilustra, como está na transcrição.`);
      } else if (ctx.palavras) {
        const f = conferirFala(ev.fala, ctx.palavras, ev.inicio, ev.fim);
        if (f.fracao < FALA_MIN_FRACAO) {
          add(
            `${c}.fala`,
            'valor',
            `\`${c}\` (${ev.id}): a fala "${ev.fala}" não é a que se ouve de ${seg(ev.inicio)} a ${seg(ev.fim)} ("${f.ouvido}"); faltam ${f.faltando.join(', ')}. Ajuste o intervalo ou a fala.`,
          );
        }
      }
      if (!ev.nota?.trim()) add(`${c}.nota`, 'obrigatorio', `\`${c}\` (${ev.id}) é uma cena sob medida e precisa de "nota": por que esta cena ilustra esta frase.`);
      // V19: explicação contínua (etapas com fala própria, conferida contra o áudio de cada trecho).
      if (ehCenaContinua(ev)) {
        for (const p of conferirEtapas(ev, c, { palavras: ctx.palavras, ilustracoes: (ilustracoesCache ??= lerIlustracoes().map((x) => x.id)) })) add(p.caminho, p.codigo, p.mensagem);
        const dur = ev.fim - ev.inicio;
        if (dur > LIMITES_CONTINUA.maxDuracaoS + 1 / 60) {
          avisos.push({ codigo: 'explicacao-continua-longa', mensagem: `${ev.id}: a cena contínua dura ${seg(dur)}; o teto é ${LIMITES_CONTINUA.maxDuracaoS} s (o QA reprova).`, dica: 'Divida em duas cenas com um respiro de 1 s entre elas.' });
        }
      }
      if (!ev.cena) {
        add(`${c}.cena`, 'obrigatorio', `\`${c}\` é de nível 3 e precisa de "cena" (HTML no projeto, ex.: cenas/selo.html).`);
      } else {
        origemHtml = isAbsolute(ev.cena) ? ev.cena : resolve(ctx.pastaProjeto, ev.cena);
        if (!existsSync(origemHtml)) {
          add(`${c}.cena`, 'arquivo', `\`${c}.cena\` aponta para "${ev.cena}", que não existe no projeto.`);
        } else {
          const html = readFileSync(origemHtml, 'utf8');
          if (!html.includes('<template') || !html.includes('data-composition-id="__BLOCO__"')) {
            add(`${c}.cena`, 'valor', `"${ev.cena}" não segue o contrato de bloco: tudo dentro de <template> e a raiz com data-composition-id="__BLOCO__" (CONTRATO.md 2.1).`);
          }
        }
      }
    } else {
      if (ehCenaContinua(ev)) add(`${c}.etapas`, 'valor', `\`${c}\` (${ev.id}): "etapas" só vale numa cena de nível 3 (padrão explicacao-continua).`);
      if (ev.cena !== undefined || ev.camada !== undefined) add(`${c}.cena`, 'valor', `\`${c}\` é de nível ${ev.nivel}: "cena" e "camada" só valem no nível 3.`);
      if (!ev.bloco) {
        add(`${c}.bloco`, 'obrigatorio', `\`${c}\` precisa de "bloco" (id do catálogo) no nível ${ev.nivel}.`);
      } else if (ev.bloco === ID_LEGENDA) {
        add(`${c}.bloco`, 'valor', `A legenda entra sozinha na composição (desligue com "legenda": { "ativa": false }); tire o evento \`${c}\`.`);
      } else if (!porId.has(ev.bloco)) {
        add(`${c}.bloco`, 'referencia', `\`${c}.bloco\` "${ev.bloco}" não está no catálogo. Blocos: ${[...porId.keys()].filter((k) => k !== ID_LEGENDA).join(', ')}.`);
      } else {
        def = porId.get(ev.bloco)!;
        origemHtml = join(fileURLToPath(new URL('../motion/', import.meta.url)), def.caminho, 'bloco.html');
        // Efeito de caráter forte fora dos estilos dele (glitch num estilo sóbrio): só com forcar_estilo e nota.
        const estiloPlano = dec.estilo ?? 'dinamico-creator';
        if (def.estilos && ESTILOS_CONHECIDOS.includes(estiloPlano) && !def.estilos.includes(estiloPlano)) {
          if (ev.forcar_estilo !== true) {
            add(
              `${c}.bloco`,
              'valor',
              `\`${c}\` (${ev.id}): o bloco ${def.id} não combina com o estilo ${estiloPlano} (combina com ${def.estilos.join(', ')}). Troque o bloco, ou use "forcar_estilo": true com uma nota que explique por quê.`,
            );
          } else if (!ev.nota?.trim()) {
            add(`${c}.nota`, 'obrigatorio', `\`${c}\` (${ev.id}) força o bloco ${def.id} fora do estilo ${estiloPlano}: diga na "nota" por quê.`);
          } else {
            avisos.push({ codigo: 'bloco-forcado-no-estilo', mensagem: `${ev.id}: ${def.id} entra no estilo ${estiloPlano} por pedido do plano (forcar_estilo).`, detalhes: { evento: ev.id, bloco: def.id, estilo: estiloPlano } });
          }
        }
      }
    }
    // Parâmetros contra o catálogo.
    if (def) {
      for (const [nome, par] of Object.entries(def.parametros)) {
        const v = ev.parametros[nome];
        if (v === undefined) {
          if (par.obrigatorio) add(`${c}.parametros.${nome}`, 'obrigatorio', `\`${c}\` (${def.id}) precisa do parâmetro "${nome}".`);
          continue;
        }
        const r = conferirParametro(par, v);
        if (r.tipo) add(`${c}.parametros.${nome}`, 'tipo', `\`${c}.parametros.${nome}\` ${r.tipo}`);
        else if (r.limite) {
          avisos.push({
            codigo: 'parametro-fora-do-limite',
            mensagem: `${ev.id} (${def.id}): o parâmetro "${nome}" ${r.limite}`,
            dica: 'O bloco reduz a fonte para caber, mas pode ficar pequeno ou cortar: encurte o texto.',
            detalhes: { evento: ev.id, bloco: def.id, parametro: nome },
          });
        }
      }
      for (const nome of Object.keys(ev.parametros)) {
        if (!(nome in def.parametros)) add(`${c}.parametros.${nome}`, 'desconhecido', `\`${c}\` (${def.id}) não tem o parâmetro "${nome}". Parâmetros: ${Object.keys(def.parametros).join(', ') || 'nenhum'}.`);
      }
      if (def.id === 'gancho-cinetico' && typeof ev.parametros.texto === 'string' && typeof ev.parametros.destaque === 'string' && ev.parametros.destaque.trim()) {
        if (!posicaoDestaque(ev.parametros.texto, ev.parametros.destaque)) {
          avisos.push({
            codigo: 'destaque-fora-do-texto',
            mensagem: `${ev.id} (gancho-cinetico): o destaque "${ev.parametros.destaque}" não está no texto "${ev.parametros.texto}"; a tarja cairia na última palavra.`,
            dica: 'Use no "destaque" uma palavra ou uma sequência de palavras seguidas do "texto" (sem caixa, acento e pontuação, ex.: "SUA TELA").',
            detalhes: { evento: ev.id, bloco: def.id, parametro: 'destaque' },
          });
        }
      }
      // V29 (Lousa): a conta-armada recusa conta errada; a questão avisa banca/ano fora da fala.
      const lousa = problemasLousa({ ...ev, bloco: def.id }, c, ctx.palavras);
      lousa.problemas.forEach((x) => add(x.caminho, 'valor', x.mensagem));
      avisos.push(...lousa.avisos);
      const dur = (quadros[1] - quadros[0]) / FPS;
      const [min, max] = def.duracao_recomendada_s;
      if (dur < min - 1e-6 || dur > max + 1e-6) {
        avisos.push({
          codigo: 'duracao-fora-da-recomendada',
          mensagem: `${ev.id} (${def.id}) dura ${seg(dur)}; o recomendado é de ${seg(min)} a ${seg(max)}.`,
          detalhes: { evento: ev.id, bloco: def.id, duracaoS: dur, recomendada: def.duracao_recomendada_s },
        });
      }
    }
    const camadaFinal = def ? def.camada : ev.camada ?? 'sobreposto';
    // V19: a cena contínua fica na área livre do layout que ela abre (a pessoa no card embaixo).
    const zonaFinal: ZonaPlano = (ev.zona ?? def?.zona_padrao ?? (ehCenaContinua(ev) ? 'area-livre' : camadaFinal === 'tela_cheia' ? 'tela-cheia' : 'terco-superior')) as ZonaPlano;
    if (def && (camadaFinal === 'tela_cheia' || camadaFinal === 'camera') && zonaFinal !== 'tela-cheia') {
      add(`${c}.zona`, 'valor', `\`${c}\` (${def.id}, camada ${camadaFinal}) só aceita a zona "tela-cheia" (ou null).`);
    }
    if (zonaFinal === 'ancorado-rosto' && def?.usa_rastreamento !== 'rosto') {
      add(`${c}.zona`, 'valor', `\`${c}\`: a zona "ancorado-rosto" só vale para blocos que seguem o rosto.`);
    }
    // V26: as `ancoras` da lista de ingredientes viram `marcas` (o tique no quadro da palavra).
    const comMarcas = parametrosComMarcas(def?.id, ev.parametros, ctx.palavras, quadros[0] / FPS, quadros[1] / FPS);
    if (comMarcas.faltando.length) avisos.push({ codigo: 'ancora-nao-ouvida', mensagem: `${ev.id} (${def?.id}): não ouvi ${comMarcas.faltando.map((x) => `"${x}"`).join(', ')} no trecho; o tique fica 0,6 s depois do anterior.`, dica: 'Use nas ancoras a palavra como está na transcrição, na ordem em que é dita.', detalhes: { evento: ev.id, faltando: comMarcas.faltando } });
    eventos.push({
      ...ev,
      // V26: marcas da lista de ingredientes. V19: a cena contínua recebe as etapas (instante da âncora e estado) no parâmetro `etapas`.
      parametros: ehCenaContinua(ev) ? { ...comMarcas.parametros, etapas: parametroEtapas(ev) } : comMarcas.parametros,
      def,
      camadaFinal,
      usaRastreamento: def?.usa_rastreamento ?? null,
      zonaFinal,
      quadros,
      origemHtml,
    });
  });

  const extras: ExtraResolvido[] = [];
  (dec.extras ?? []).forEach((x, i) => {
    const c = `extras[${i}]`;
    conferirId(x.id, `${c}.id`);
    const quadros = conferirTempo(x.inicio, x.fim, c);
    const caminho = isAbsolute(x.arquivo) ? x.arquivo : resolve(ctx.pastaProjeto, x.arquivo);
    if (!existsSync(caminho)) add(`${c}.arquivo`, 'arquivo', `\`${c}.arquivo\` aponta para "${x.arquivo}", que não existe.`);
    const ext = extname(caminho).toLowerCase();
    if (x.tipo === 'print' && !EXTENSOES_PRINT.includes(ext)) add(`${c}.arquivo`, 'formato', `\`${c}\` é um print: o arquivo deve ser ${EXTENSOES_PRINT.join(', ')} (recebido: "${ext || 'sem extensão'}").`);
    if (x.tipo === 'broll' && !EXTENSOES_BROLL.includes(ext)) add(`${c}.arquivo`, 'formato', `\`${c}\` é um B-roll: o arquivo deve ser ${EXTENSOES_BROLL.join(', ')} (recebido: "${ext || 'sem extensão'}").`);
    const colagem = ehModoColagem(x.modo);
    if (x.tipo === 'broll' && x.modo === 'sobreposto') add(`${c}.modo`, 'valor', `\`${c}\`: B-roll não entra como card "sobreposto" (D16); use "tela_cheia" ou um modo de colagem (janela, dispositivo, pilha, feed).`);
    if (x.tipo === 'broll' && x.modo === 'zoom-em-detalhe') add(`${c}.modo`, 'valor', `\`${c}\`: o "zoom-em-detalhe" é para print (a imagem parada).`);
    if (x.tipo === 'broll' && x.modo === 'tela_cheia' && x.movimento !== undefined) add(`${c}.movimento`, 'valor', `\`${c}\`: "movimento" só vale para print ou colagem.`);
    if (x.manter_ambiencia_db !== undefined) {
      if (x.tipo !== 'broll') add(`${c}.manter_ambiencia_db`, 'valor', `\`${c}\`: "manter_ambiencia_db" só vale para B-roll (um print não tem som).`);
    }
    if (x.zona !== undefined && x.modo !== 'sobreposto') add(`${c}.zona`, 'valor', `\`${c}\`: "zona" só vale para o card sobreposto (a colagem vai para a tela cheia ou para a área livre do layout).`);
    if (!colagem) {
      for (const k of ['mais_arquivos', 'moldura', 'regiao', 'rotulo'] as const) {
        if (x[k] !== undefined) add(`${c}.${k}`, 'valor', `\`${c}\`: "${k}" só vale nos modos de colagem (janela, dispositivo, pilha, feed, zoom-em-detalhe).`);
      }
    }
    const mais: NonNullable<ExtraResolvido['mais']> = [];
    if (colagem) {
      const modo = x.modo as ModoColagem;
      const [min, max] = ITENS_COLAGEM[modo];
      const n = 1 + (x.mais_arquivos?.length ?? 0);
      if (x.mais_arquivos !== undefined && max === 1) add(`${c}.mais_arquivos`, 'valor', `\`${c}\`: "mais_arquivos" só vale na pilha e no feed.`);
      else if (n < min || n > max) add(`${c}.mais_arquivos`, 'valor', `\`${c}\` (${modo}) pede de ${min} a ${max} mídias (o "arquivo" mais os "mais_arquivos"); recebeu ${n}.`);
      (x.mais_arquivos ?? []).forEach((a, k) => {
        const cam = isAbsolute(a) ? a : resolve(ctx.pastaProjeto, a);
        const e = extname(cam).toLowerCase();
        const tipo = EXTENSOES_PRINT.includes(e) ? 'print' : EXTENSOES_BROLL.includes(e) ? 'broll' : null;
        if (!existsSync(cam)) add(`${c}.mais_arquivos[${k}]`, 'arquivo', `\`${c}.mais_arquivos[${k}]\` aponta para "${a}", que não existe.`);
        if (!tipo) add(`${c}.mais_arquivos[${k}]`, 'formato', `\`${c}.mais_arquivos[${k}]\` deve ser imagem (${EXTENSOES_PRINT.join(', ')}) ou vídeo (${EXTENSOES_BROLL.join(', ')}).`);
        else mais.push({ caminho: cam, tipo });
      });
      if (x.moldura === 'grampo' || x.moldura === 'clipe') {
        if (modo !== 'janela') add(`${c}.moldura`, 'valor', `\`${c}\`: a moldura "${x.moldura}" só vale no modo "janela".`);
      } else if (x.moldura !== undefined && modo !== 'dispositivo') add(`${c}.moldura`, 'valor', `\`${c}\`: "moldura" só vale no modo "dispositivo".`);
      if (x.regiao !== undefined && !['janela', 'dispositivo', 'zoom-em-detalhe'].includes(modo)) add(`${c}.regiao`, 'valor', `\`${c}\`: "regiao" só vale na janela, no dispositivo e no zoom-em-detalhe.`);
      if (x.regiao !== undefined && !lerRegiao(x.regiao)) add(`${c}.regiao`, 'formato', `\`${c}.regiao\` deve ser uma célula ou um intervalo da grade do T10, ex.: "C5" ou "C5:F8" (recebido: "${x.regiao}").`);
      if (modo === 'zoom-em-detalhe' && x.regiao === undefined) add(`${c}.regiao`, 'valor', `\`${c}\` (zoom-em-detalhe) precisa da "regiao" a aproximar (células da grade do T10, ex.: "C5:F8").`);
      if (x.rotulo !== undefined && x.rotulo.trim().length > ROTULO_MAX) {
        avisos.push({ codigo: 'rotulo-longo', mensagem: `${x.id}: o rótulo tem ${x.rotulo.trim().length} caracteres; só os ${ROTULO_MAX} primeiros entram.`, dica: 'Encurte o rótulo (2 a 5 palavras).' });
      }
      const dur = (quadros[1] - quadros[0]) / FPS;
      const minimo = DURACAO_MIN_COLAGEM[modo] + (modo === 'pilha' ? 0.5 * Math.max(0, n - 2) : 0);
      if (dur < minimo - 1e-6) {
        avisos.push({
          codigo: 'colagem-curta',
          mensagem: `${x.id} (${modo}) dura ${seg(dur)}: pouco para ver${modo === 'pilha' ? ` ${n} mídias entrando` : modo === 'zoom-em-detalhe' ? ' o print e depois o detalhe' : ''} (recomendado: ${seg(minimo)} ou mais).`,
          dica: 'Estique o extra até o fim da frase sobre aquele assunto, ou use menos mídias.',
          detalhes: { extra: x.id },
        });
      }
    }
    extras.push({ ...x, caminho, quadros, ...(colagem ? { mais } : {}) });
  });

  // Sobreposições que merecem aviso (não impedem a montagem).
  const comRastreamento = eventos.filter((e) => e.usaRastreamento && e.camadaFinal !== 'camera');
  const cameras = eventos.filter((e) => e.camadaFinal === 'camera');
  for (const e of comRastreamento) {
    for (const k of cameras) {
      if (e.quadros[0] < k.quadros[1] && k.quadros[0] < e.quadros[1]) {
        avisos.push({
          codigo: 'rastreamento-sob-camera',
          mensagem: `${e.id} segue o rosto durante o punch-in ${k.id}: o rosto da edição não inclui o zoom e o bloco pode sair deslocado.`,
          dica: 'Tire a sobreposição (mova um dos dois).',
          detalhes: { evento: e.id, camera: k.id },
        });
      }
    }
    for (const x of extras.filter((y) => y.modo === 'tela_cheia' || ehModoColagem(y.modo))) {
      if (e.quadros[0] < x.quadros[1] && x.quadros[0] < e.quadros[1]) {
        avisos.push({
          codigo: 'rastreamento-sob-extra',
          mensagem: `${e.id} segue o rosto durante o extra ${ehModoColagem(x.modo) ? `em colagem (${x.modo})` : 'em tela cheia'} ${x.id}, que ${ehModoColagem(x.modo) ? 'pode esconder' : 'esconde'} a pessoa: o bloco cai no fallback.`,
          detalhes: { evento: e.id, extra: x.id },
        });
      }
    }
  }
  for (let a = 0; a < cameras.length; a++) {
    for (let b = a + 1; b < cameras.length; b++) {
      const x = cameras[a]!;
      const y = cameras[b]!;
      if (x.quadros[0] < y.quadros[1] && y.quadros[0] < x.quadros[1]) {
        add(`eventos`, 'intervalo', `Os blocos de câmera ${x.id} e ${y.id} se sobrepõem: só um punch-in por vez.`);
      }
    }
  }
  for (let a = 0; a < extras.length; a++) {
    for (let b = a + 1; b < extras.length; b++) {
      const x = extras[a]!;
      const y = extras[b]!;
      if (x.quadros[0] < y.quadros[1] && y.quadros[0] < x.quadros[1]) add('extras', 'intervalo', `Os extras ${x.id} e ${y.id} se sobrepõem.`);
    }
  }

  // Layout do vídeo (V05): trechos dentro da edição, sem sobreposição; cópias, looks e rótulos só na grade.
  const trechosLayout: TrechoLayoutResolvido[] = [];
  (dec.layout?.trechos ?? []).forEach((t, i) => {
    const c = `layout.trechos[${i}]`;
    const quadros = conferirTempo(t.inicio, t.fim, c);
    exigirMotivo(c, `o layout ${t.layout}`, t);
    if (t.layout !== 'grade' && (t.copias !== undefined || t.looks !== undefined || t.rotulos !== undefined)) {
      add(c, 'valor', `\`${c}\` (${t.layout}): "copias", "looks" e "rotulos" só valem na grade.`);
    }
    if (t.cartao && t.layout !== 'metade-inferior') add(c, 'valor', `\`${c}\` (${t.layout}): "cartao" só vale no metade-inferior.`);
    const n = t.layout === 'grade' ? Math.round(t.copias ?? 4) : 1;
    if ((t.looks?.length ?? 0) > n || (t.rotulos?.length ?? 0) > n) add(c, 'valor', `\`${c}\`: mais looks ou rótulos (${Math.max(t.looks?.length ?? 0, t.rotulos?.length ?? 0)}) que cópias (${n}).`);
    (t.rotulos ?? []).forEach((r, k) => {
      if (r.length > 16) add(`${c}.rotulos[${k}]`, 'valor', `\`${c}.rotulos[${k}]\` "${r}" tem ${r.length} caracteres; o máximo é 16.`);
    });
    if ((quadros[1] - quadros[0]) / FPS < 1 - 1e-6) {
      avisos.push({ codigo: 'layout-curto', mensagem: `${c} (${t.layout}) dura ${seg((quadros[1] - quadros[0]) / FPS)}: menos de 1 s num layout cansa o olho.`, dica: 'Junte com o trecho vizinho ou use o layout por mais tempo.' });
    }
    trechosLayout.push({ ...t, quadros });
  });
  // V19: a cena contínua abre o próprio layout (metade-inferior com a pessoa no card), da 1ª à
  // última etapa; um trecho do plano que cruze a cena vence (o agente escolheu outro layout).
  for (const ev of eventos) {
    if (!ehCenaContinua(ev) || ev.nivel !== 3 || ev.camadaFinal !== 'sobreposto') continue;
    if (trechosLayout.some((t) => t.quadros[0] < ev.quadros[1] && ev.quadros[0] < t.quadros[1])) continue;
    trechosLayout.push(layoutDaCena(ev, [ev.quadros[0], ev.quadros[1]]));
  }
  const ordLayout = [...trechosLayout].sort((a, b) => a.quadros[0] - b.quadros[0]);
  for (let k = 1; k < ordLayout.length; k++) {
    if (ordLayout[k]!.quadros[0] < ordLayout[k - 1]!.quadros[1]) add('layout.trechos', 'intervalo', `Os trechos de layout que começam em ${seg(ordLayout[k - 1]!.inicio)} e ${seg(ordLayout[k]!.inicio)} se sobrepõem.`);
  }

  // Looks de cor (V06): trechos dentro da edição, sem sobreposição; cor só em tinta e flash-cor.
  const trechosLook: TrechoLookResolvido[] = [];
  (dec.looks?.trechos ?? []).forEach((t, i) => {
    const c = `looks.trechos[${i}]`;
    const quadros = conferirTempo(t.inicio, t.fim, c);
    exigirMotivo(c, `o look ${t.look}`, t);
    if (t.cor !== undefined && t.look !== 'tinta' && t.look !== 'flash-cor') add(`${c}.cor`, 'valor', `\`${c}\` (${t.look}): "cor" só vale em tinta e flash-cor.`);
    const dur = (quadros[1] - quadros[0]) / FPS;
    if (t.look === 'flash-cor' && dur > FLASH_MAX_S + 1e-6) {
      avisos.push({ codigo: 'flash-cor-longo', mensagem: `${c} (flash-cor) dura ${seg(dur)}: o flash é um impacto curto (até ${seg(FLASH_MAX_S)}).`, dica: 'Encurte o trecho para a palavra de impacto, ou use tinta para um trecho longo.' });
    } else if (t.look !== 'flash-cor' && dur < 1 - 1e-6) {
      avisos.push({ codigo: 'look-curto', mensagem: `${c} (${t.look}) dura ${seg(dur)}: um look de menos de 1 s parece defeito.`, dica: 'Cubra a frase inteira, ou use flash-cor para um impacto curto.' });
    }
    trechosLook.push({ ...t, quadros });
  });
  // V11: look é recurso raro (virada forte de registro): teto por vídeo, em qualquer densidade.
  {
    const teto = tetoLooks(ctx.duracaoS);
    const trechos = trechosLook.filter((t) => t.look !== 'flash-cor').length;
    const flashes = trechosLook.filter((t) => t.look === 'flash-cor').length;
    if (trechos > teto.trechos) {
      add('looks.trechos', 'maximo', `O plano tem ${trechos} looks de trecho num vídeo de ${seg(ctx.duracaoS)}; o teto é ${teto.trechos} (look é para virada forte de registro: passado × presente, revelação ou choque, troca de assunto; não para adjetivar uma frase). Fique com os de motivo mais forte.`);
    }
    if (flashes > teto.flashes) {
      add('looks.trechos', 'maximo', `O plano tem ${flashes} flash-cor num vídeo de ${seg(ctx.duracaoS)}; o teto é ${teto.flashes}. Guarde o flash para a palavra de maior impacto.`);
    }
  }
  const ordLook = [...trechosLook].sort((a, b) => a.quadros[0] - b.quadros[0]);
  for (let k = 1; k < ordLook.length; k++) {
    if (ordLook[k]!.quadros[0] < ordLook[k - 1]!.quadros[1]) add('looks.trechos', 'intervalo', `Os trechos de look que começam em ${seg(ordLook[k - 1]!.inicio)} e ${seg(ordLook[k]!.inicio)} se sobrepõem.`);
  }

  // Arco emocional (V20): trechos dentro da edição, sem sobreposição. O compor passa a usar no V22.
  const trechosArco = (dec.arco ?? []).map((t, i) => ({ ...t, quadros: conferirTempo(t.inicio, t.fim, `arco[${i}]`) }));
  const ordArco = [...trechosArco].sort((a, b) => a.quadros[0] - b.quadros[0]);
  for (let k = 1; k < ordArco.length; k++) {
    if (ordArco[k]!.quadros[0] < ordArco[k - 1]!.quadros[1]) add('arco', 'intervalo', `Os trechos do arco que começam em ${seg(ordArco[k - 1]!.inicio)} e ${seg(ordArco[k]!.inicio)} se sobrepõem.`);
  }
  // V22: o arco escolhe os looks (frio nos baixos, quente leve no alto final), dentro do teto do V11.
  const doArco = looksDoArco(trechosArco, trechosLook, tetoLooks(ctx.duracaoS).trechos);
  if (doArco.fora.length) {
    avisos.push({
      codigo: 'arco-looks-teto',
      mensagem: `O arco pede ${doArco.looks.length + doArco.fora.length} looks, mas só ${doArco.looks.length} cabem no teto de looks do vídeo (com os do plano); ficaram com a imagem natural: ${doArco.fora.map((t) => `${seg(t.inicio)}–${seg(t.fim)} (${t.tom})`).join(', ')}.`,
      dica: 'Junte trechos baixos vizinhos ou tire um look do plano se o trecho importa.',
      detalhes: { fora: doArco.fora.map((t) => ({ inicio: t.inicio, fim: t.fim, tom: t.tom })) },
    });
  }

  // V22: âncora da legenda por trecho. `cenario` precisa dos 4 cantos (quadrilátero convexo).
  const trechosLegenda: NonNullable<PlanoResolvido['legendaTrechos']> = [];
  (dec.legenda?.trechos ?? []).forEach((t, i) => {
    const c = `legenda.trechos[${i}]`;
    const quadros = conferirTempo(t.inicio, t.fim, c);
    if (t.ancora === 'cenario') {
      const cantos = t.cantos ? lerCantos(t.cantos) : null;
      if (!cantos || !convexo(cantos)) add(`${c}.cantos`, 'valor', `\`${c}\`: a âncora "cenario" precisa de 4 cantos "x y" em % (em cima à esquerda, em cima à direita, embaixo à direita, embaixo à esquerda) que formem um quadrilátero.`);
    } else if (t.cantos !== undefined) add(`${c}.cantos`, 'valor', `\`${c}\`: "cantos" só vale com a âncora "cenario".`);
    trechosLegenda.push({ quadros, ancora: t.ancora, ...(t.ancora === 'cenario' && t.cantos ? { cantos: t.cantos } : {}) });
  });
  const ordLeg = [...trechosLegenda].sort((a, b) => a.quadros[0] - b.quadros[0]);
  for (let k = 1; k < ordLeg.length; k++) {
    if (ordLeg[k]!.quadros[0] < ordLeg[k - 1]!.quadros[1]) add('legenda.trechos', 'intervalo', `Os trechos de âncora da legenda que começam em ${seg(ordLeg[k - 1]!.quadros[0] / FPS)} e ${seg(ordLeg[k]!.quadros[0] / FPS)} se sobrepõem.`);
  }

  // Ritmo (V11): a meta do plano é [mínimo, máximo].
  const meta = dec.ritmo?.eventos_por_min;
  if (meta && meta[0] > meta[1]) add('ritmo.eventos_por_min', 'valor', `\`ritmo.eventos_por_min\` deve ser [mínimo, máximo] (recebido: [${meta[0]}, ${meta[1]}]).`);

  if (problemas.length) return { problemas, avisos, plano: null };
  return {
    problemas,
    avisos,
    plano: {
      decupagem: dec,
      eventos,
      extras,
      legenda: dec.legenda?.ativa !== false,
      legendaLinhaBasePct: dec.legenda?.linha_base_pct ?? null,
      legendaTipo: dec.legenda?.tipo ?? null,
      legendaAncora: dec.legenda?.ancora ?? null,
      legendaPapeis: dec.legenda?.papeis ?? [],
      ...(trechosLegenda.length ? { legendaTrechos: trechosLegenda } : {}),
      ...(trechosArco.length ? { arco: trechosArco } : {}),
      trilha: dec.trilha ?? null,
      estilo: dec.estilo ?? 'dinamico-creator',
      layout: { padrao: dec.layout?.padrao ?? null, trechos: trechosLayout },
      looks: doArco.looks.length ? [...trechosLook, ...doArco.looks].sort((a, b) => a.quadros[0] - b.quadros[0]) : trechosLook,
      ritmo: dec.ritmo ?? null,
    },
  };
}

export function erroDecupagemInvalida(arquivo: string, problemas: Problema[]): ErroSeuEditor {
  const n = problemas.length;
  return new ErroSeuEditor(
    'decupagem-invalida',
    `O plano "${basename(arquivo)}" tem ${n === 1 ? 'um problema' : `${n} problemas`}:\n` + problemas.map((p) => `- ${p.mensagem}`).join('\n'),
    {
      dica: 'Corrija o decupagem.json e rode `seueditor compor` de novo. Contrato: .motor/motion/decupagem.schema.json.',
      detalhes: { arquivo, problemas },
    },
  );
}

// ------------------------------------------------------------ plano.md

const NOME_NIVEL: Record<Nivel, string> = { 1: 'catálogo', 2: 'cópia editável', 3: 'cena sob medida' };

/** “fala” — nota, para a última coluna do plano.md. */
function falaNota(x: { fala?: string; nota?: string }): string {
  return [x.fala ? `“${x.fala.replace(/\|/g, '\\|')}”` : '', x.nota ? x.nota.replace(/\|/g, '\\|') : ''].filter(Boolean).join(' — ') || '—';
}

function valorCurto(v: unknown): string {
  const s = Array.isArray(v) ? v.join(' · ') : typeof v === 'string' ? v : JSON.stringify(v);
  return s.replace(/\|/g, '\\|').replace(/\n/g, ' · ');
}

/** `plano.md` legível, gerado a partir do plano resolvido (determinístico). */
export function gerarPlanoMd(plano: PlanoResolvido, info: { projeto: string; duracaoS: number }): string {
  const d = plano.decupagem;
  type Linha = { q: number; texto: string };
  const linhas: Linha[] = [];
  const t = (q: number) => (q / FPS).toFixed(2).replace('.', ',');
  for (const e of plano.eventos) {
    const nome = e.def ? `\`${e.def.id}\`` : `cena \`${e.cena}\``;
    const params = Object.entries(e.parametros)
      .map(([k, v]) => `${k}: ${valorCurto(v)}`)
      .join('; ');
    const extra = [e.fala ? `“${e.fala.replace(/\|/g, '\\|')}”` : '', e.nota ? e.nota.replace(/\|/g, '\\|') : ''].filter(Boolean).join(' — ');
    linhas.push({
      q: e.quadros[0],
      texto: `| ${t(e.quadros[0])}–${t(e.quadros[1])} | ${e.id} | ${e.tipo_momento} | ${nome} (nível ${e.nivel}: ${NOME_NIVEL[e.nivel]}) | ${e.zonaFinal} | ${params || '—'} | ${extra || '—'} |`,
    });
  }
  for (const x of plano.extras) {
    const n = 1 + (x.mais_arquivos?.length ?? 0);
    const como = ehModoColagem(x.modo)
      ? `colagem: ${x.modo === 'dispositivo' ? `dispositivo (${x.moldura ?? 'celular'})` : x.modo}${n > 1 ? ` com ${n} mídias` : ''}${x.regiao ? `, região ${x.regiao}` : ''}${x.rotulo ? `, rótulo “${x.rotulo.replace(/\|/g, '\\|')}”` : ''}${x.tipo === 'broll' || (x.mais ?? []).some((m) => m.tipo === 'broll') ? ', vídeo sem o áudio original' : ''}`
      : x.tipo === 'broll' ? 'B-roll em tela cheia, sem o áudio original' : x.modo === 'tela_cheia' ? `print em tela cheia${x.movimento === 'nenhum' ? '' : ', zoom lento'}` : `print em card (${x.zona ?? 'terco-superior'})`;
    const onde = ehModoColagem(x.modo) ? 'tela-cheia ou área livre' : x.modo === 'tela_cheia' ? 'tela-cheia' : x.zona ?? 'terco-superior';
    const arquivos = [x.arquivo, ...(x.mais_arquivos ?? [])].join(', ').replace(/\|/g, '\\|');
    linhas.push({
      q: x.quadros[0],
      texto: `| ${t(x.quadros[0])}–${t(x.quadros[1])} | ${x.id} | extra | ${como} | ${onde} | arquivo${n > 1 ? 's' : ''}: ${arquivos} | ${(x.descricao ?? '—').replace(/\|/g, '\\|')} |`,
    });
  }
  for (const l of plano.layout?.trechos ?? []) {
    const det = [l.copias !== undefined ? `copias: ${l.copias}` : '', l.looks?.length ? `looks: ${l.looks.join(' · ')}` : '', l.rotulos?.length ? `rotulos: ${valorCurto(l.rotulos)}` : '', l.transicao === 'seca' ? 'transicao: seca' : '']
      .filter(Boolean)
      .join('; ');
    linhas.push({ q: l.quadros[0], texto: `| ${t(l.quadros[0])}–${t(l.quadros[1])} | layout | layout | vídeo em \`${l.layout}\` | — | ${det || '—'} | ${falaNota(l)} |` });
  }
  for (const l of plano.looks ?? []) {
    const det = [l.cor ? `cor: ${l.cor}` : '', l.transicao === 'seca' ? 'transicao: seca' : ''].filter(Boolean).join('; ');
    linhas.push({ q: l.quadros[0], texto: `| ${t(l.quadros[0])}–${t(l.quadros[1])} | look | look | cor \`${l.look}\` | — | ${det || '—'} | ${falaNota(l)} |` });
  }
  linhas.sort((a, b) => a.q - b.q);
  return [
    `# Plano editorial · ${info.projeto}`,
    '',
    '> Gerado por `seueditor compor` a partir do `decupagem.json`. Não edite este arquivo: mude o json e componha de novo.',
    '',
    ...(d.resumo ? [d.resumo, ''] : []),
    `- Duração da edição: ${t(noQuadro(info.duracaoS))} s`,
    `- Estilo: ${plano.estilo}`,
    `- Legenda: ${plano.legenda ? `${plano.legendaTipo ? `${plano.legendaTipo} (escolhida no plano)` : 'tipo do estilo'}, ${plano.legendaLinhaBasePct !== null ? `fixa em ${plano.legendaLinhaBasePct}% da altura (desviando só da boca, dos olhos e dos blocos)` : 'num lugar legível, desviando dos blocos e do rosto'}` : 'desligada'}`,
    ...(plano.trilha ? [`- Trilha: ${plano.trilha} (escolhida no plano)`] : []),
    ...(plano.ritmo?.densidade || plano.ritmo?.eventos_por_min ? [`- Ritmo: ${plano.ritmo.densidade ?? 'o do estilo'}${plano.ritmo.eventos_por_min ? ` (meta de ${plano.ritmo.eventos_por_min[0]} a ${plano.ritmo.eventos_por_min[1]} eventos por minuto)` : ''} (escolhido no plano)`] : []),
    ...(plano.looks?.length ? [`- Looks de cor: ${plano.looks.length} trecho(s) (${[...new Set(plano.looks.map((l) => l.look))].join(', ')})`] : []),
    ...(d.layout ? [`- Layout do vídeo: ${plano.layout?.padrao ? `${plano.layout.padrao} (escolhido no plano)` : 'o do estilo'}${plano.layout?.trechos.length ? `, com ${plano.layout.trechos.length} trecho(s) em outro layout` : ''}`] : []),
    `- ${plano.eventos.length} evento(s) e ${plano.extras.length} extra(s)`,
    '',
    '| Tempo (s) | Id | Momento | Bloco | Zona | Parâmetros | Fala / nota |',
    '| --- | --- | --- | --- | --- | --- | --- |',
    ...linhas.map((l) => l.texto),
    '',
  ].join('\n');
}
