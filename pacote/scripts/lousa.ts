// Estilo Lousa (V29): regras dos blocos de giz que o plano, o compor, o mixer e o QA usam.
//
// - `janelasEscrita` / `marcasEscrita`: em que instante cada palavra da `escrita-giz` é escrita
//   (~12 caracteres/s, ajustado para cada palavra terminar antes do fim da palavra falada, ou no
//   máximo 0,3 s depois). O compor preenche o parâmetro `marcas` da escrita, do esquema e da questão.
// - `conferirConta`: a `conta-armada` confere a conta e recusa resultado errado (`conta-incorreta`).
// - `questaoSemFonte`: banca e ano da `questao-prova` só quando vierem da fala (`questao-sem-fonte`).
// - `sfxLousa`: os SFX dos blocos de giz nos instantes das marcas (risco de giz, ding na certa).
// - `problemasLousa` / `analisarLousa`: a ligação com o plano (decupagem.ts) e com o QA.
//
// Nada aqui vale para outros estilos: só age nos blocos da Lousa (`BLOCOS_LOUSA`).

import type { Mensagem } from './cli.ts';
import { normalizarPalavra } from './legenda.ts';
import type { ItemQa } from './qa.ts';

/** Os blocos exclusivos da Lousa. */
export const BLOCOS_LOUSA = ['escrita-giz', 'apagador', 'questao-prova', 'selo-cai-na-prova', 'esquema-giz', 'conta-armada', 'macete'] as const;

/** Velocidade de quem escreve no quadro (caracteres por segundo). */
export const GIZ_CPS = 12;
/** Atraso máximo do fim da escrita de uma palavra em relação ao fim da palavra falada (s). */
export const ATRASO_MAX_ESCRITA_S = 0.3;
/** Menor tempo de escrita de uma palavra (2 quadros). */
const MIN_PALAVRA_S = 2 / 30;
const PAUSA_S = 0.08;

export type Janela = [number, number];
type PalavraTempo = { texto: string; inicio: number; fim: number };

const q30 = (t: number) => Math.round(t * 30) / 30;

/** Palavras de um texto de bloco (linhas separadas por "|" ou quebra de linha). */
export function palavrasDoTexto(texto: string): string[] {
  return String(texto ?? '')
    .split(/\n|\|/)
    .flatMap((l) => l.trim().split(/\s+/))
    .filter(Boolean);
}

/**
 * Janelas em sequência, sem fala: ~12 caracteres/s a partir de t0, uma pausa curta entre as
 * palavras; se não cabe até `fim`, acelera tudo junto (mesma conta de `SeuEditor.giz.janelas`).
 */
export function janelasEscrita(palavras: readonly string[], t0: number, fim: number): Janela[] {
  const n = palavras.map((p) => Math.max(1, Array.from(p).length));
  const total = n.reduce((a, b) => a + b, 0) / GIZ_CPS + PAUSA_S * Math.max(0, n.length - 1);
  const k = Math.min(1, Math.max(0.1, fim - t0) / Math.max(1e-6, total));
  let t = t0;
  return n.map((c) => {
    const d = Math.max(MIN_PALAVRA_S, (c / GIZ_CPS) * k);
    const j: Janela = [q30(t), q30(t + d)];
    t += d + PAUSA_S * k;
    return j;
  });
}

/**
 * Casa as palavras do bloco com as palavras faladas no trecho (na ordem, pela forma normalizada;
 * prefixo comum de 4+ letras também vale: "crase" × "crases"). Devolve, para cada palavra do
 * bloco, a palavra falada (tempos locais ao bloco) ou null.
 */
export function casarFala(palavras: readonly string[], fala: readonly PalavraTempo[], inicio: number): (PalavraTempo | null)[] {
  const norm = fala.map((p) => normalizarPalavra(p.texto));
  let k = 0;
  return palavras.map((w) => {
    const alvo = normalizarPalavra(w);
    if (!alvo) return null;
    for (let i = k; i < fala.length; i++) {
      const f = norm[i]!;
      const igual = f === alvo || (alvo.length >= 4 && f.length >= 4 && (f.startsWith(alvo.slice(0, Math.max(4, alvo.length - 2))) || alvo.startsWith(f.slice(0, Math.max(4, f.length - 2)))));
      if (igual) {
        k = i + 1;
        return { texto: fala[i]!.texto, inicio: fala[i]!.inicio - inicio, fim: fala[i]!.fim - inicio };
      }
    }
    return null;
  });
}

/**
 * Janelas de escrita sincronizadas com a fala. Cada palavra dita é escrita para terminar até o
 * fim da palavra falada: começa no maior entre o fim da anterior e (fim falado − tempo de
 * escrita), nunca antes de t0; se não dá tempo a 12 car./s, escreve mais rápido (mínimo 2 quadros)
 * e, no pior caso, passa no máximo 0,3 s do fim falado. As palavras não ditas ocupam o vão entre
 * as vizinhas (ou seguem em sequência). `dur`: duração do bloco (s).
 */
export function marcasEscrita(palavras: readonly string[], fala: readonly PalavraTempo[], inicio: number, dur: number, t0 = 0.2): Janela[] {
  const casadas = casarFala(palavras, fala, inicio);
  const limite = Math.max(t0 + MIN_PALAVRA_S, dur - 1 / 30);
  const out: Janela[] = [];
  let ant = t0;
  for (let i = 0; i < palavras.length; i++) {
    const c = Math.max(1, Array.from(palavras[i]!).length);
    const ideal = c / GIZ_CPS;
    const m = casadas[i];
    let a: number;
    let b: number;
    if (m) {
      const alvo = Math.min(limite, Math.max(ant + MIN_PALAVRA_S, m.fim));
      a = Math.max(ant, Math.min(m.inicio, alvo - ideal), alvo - ideal);
      a = Math.max(ant, Math.min(a, alvo - MIN_PALAVRA_S));
      b = Math.max(a + MIN_PALAVRA_S, alvo);
    } else {
      // Sem fala: até a próxima palavra casada (ou no ritmo de 12 car./s).
      const prox = casadas.slice(i + 1).find((x) => x);
      const teto = prox ? Math.max(ant + MIN_PALAVRA_S, prox.inicio - 0.05) : limite;
      a = ant;
      b = Math.min(teto, a + ideal);
      b = Math.max(a + MIN_PALAVRA_S, b);
    }
    a = q30(Math.min(a, limite - MIN_PALAVRA_S));
    b = q30(Math.min(Math.max(b, a + MIN_PALAVRA_S), limite));
    out.push([a, b]);
    ant = b + 0.03;
  }
  return out;
}

/** Atraso de cada palavra escrita em relação ao fim da palavra falada (s; negativo = antes), null se não foi dita. */
export function atrasosEscrita(palavras: readonly string[], janelas: readonly Janela[], fala: readonly PalavraTempo[], inicio: number): (number | null)[] {
  const casadas = casarFala(palavras, fala, inicio);
  return casadas.map((m, i) => (m && janelas[i] ? Number((janelas[i]![1] - m.fim).toFixed(3)) : null));
}

// ------------------------------------------------------------ conta-armada

export type ResultadoConta = { ok: boolean; codigo: 'conta-ok' | 'conta-incorreta' | 'conta-nao-conferida' | 'conta-invalida'; conferidas: number; linha?: number; mensagem: string };

type Token = { t: 'n'; v: number } | { t: 'v'; v: string } | { t: 'o'; v: string };

/** Número no formato brasileiro ("1.250,5" → 1250.5; "2,5" → 2.5; "1.000" → 1000; "2.5" → 2.5). */
export function numeroBr(s: string): number {
  const x = s.trim();
  if (x.includes(',')) return Number(x.replace(/\./g, '').replace(',', '.'));
  if (/^\d{1,3}(\.\d{3})+$/.test(x)) return Number(x.replace(/\./g, ''));
  return Number(x);
}

function tokenizar(expr: string): Token[] | null {
  const s = String(expr)
    .replace(/[−–—]/g, '-')
    .replace(/[×·*]/g, '*')
    .replace(/[÷:]/g, '/')
    .replace(/²/g, '^2')
    .replace(/³/g, '^3')
    .replace(/(\d)\s+x\s+(\d)/gi, '$1*$2');
  const out: Token[] = [];
  let i = 0;
  while (i < s.length) {
    const c = s[i]!;
    if (/\s/.test(c)) {
      i++;
      continue;
    }
    const mn = /^\d{1,3}(?:\.\d{3})+(?:,\d+)?|^\d+(?:[.,]\d+)?/.exec(s.slice(i));
    if (mn) {
      out.push({ t: 'n', v: numeroBr(mn[0]) });
      i += mn[0].length;
      continue;
    }
    if ('+-*/^()'.includes(c)) {
      out.push({ t: 'o', v: c });
      i++;
      continue;
    }
    if (c === '√') {
      out.push({ t: 'o', v: '√' });
      i++;
      continue;
    }
    if (/\p{L}/u.test(c)) {
      out.push({ t: 'v', v: c });
      i++;
      continue;
    }
    return null;
  }
  // Multiplicação implícita: 3x, 2(…), x(…), )(, )x, 4ac.
  const com: Token[] = [];
  out.forEach((tk, k) => {
    const a = com[com.length - 1];
    const fimA = a && (a.t === 'n' || a.t === 'v' || (a.t === 'o' && a.v === ')'));
    const iniB = tk.t === 'n' || tk.t === 'v' || (tk.t === 'o' && (tk.v === '(' || tk.v === '√'));
    if (k && fimA && iniB) com.push({ t: 'o', v: '*' });
    com.push(tk);
  });
  return com;
}

/** Avalia uma expressão: número, `null` se tem variável sem valor, NaN se não é uma expressão. */
export function avaliarExpressao(expr: string, vars: Readonly<Record<string, number>> = {}): number | null {
  const tk = tokenizar(expr);
  if (!tk || !tk.length) return NaN;
  let i = 0;
  let desconhecida = false;
  const ver = () => tk[i];
  const op = (v: string) => {
    const x = tk[i];
    if (x && x.t === 'o' && x.v === v) {
      i++;
      return true;
    }
    return false;
  };
  function primario(): number {
    const x = ver();
    if (!x) return NaN;
    if (op('(')) {
      const v = soma();
      if (!op(')')) return NaN;
      return v;
    }
    if (op('√')) return Math.sqrt(potencia());
    if (op('-')) return -potencia();
    if (op('+')) return potencia();
    if (x.t === 'n') {
      i++;
      return x.v;
    }
    if (x.t === 'v') {
      i++;
      if (x.v in vars) return vars[x.v]!;
      desconhecida = true;
      return 1;
    }
    return NaN;
  }
  function potencia(): number {
    const b = primario();
    if (op('^')) return Math.pow(b, potencia());
    return b;
  }
  function produto(): number {
    let v = potencia();
    for (;;) {
      if (op('*')) v *= potencia();
      else if (op('/')) v /= potencia();
      else return v;
    }
  }
  function soma(): number {
    let v = produto();
    for (;;) {
      if (op('+')) v += produto();
      else if (op('-')) v -= produto();
      else return v;
    }
  }
  const v = soma();
  if (i !== tk.length || !Number.isFinite(v)) return NaN;
  return desconhecida ? null : v;
}

const igual = (a: number, b: number) => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(a), Math.abs(b));

/**
 * Confere a conta da `conta-armada`.
 * - `armada` (conta armada): `passos` são as parcelas e, na última linha, o resultado; a
 *   `operacao` (soma, subtracao, multiplicacao) vai de cima para baixo.
 * - Passo a passo: cada linha com "=" precisa ser verdadeira. Uma linha "x = 5" (letra = número,
 *   ou "Δ = 25 − 24 = 1") dá o valor da letra para as outras linhas. Linha com letra sem valor
 *   não é conferida; se nenhuma linha pôde ser conferida, `conta-nao-conferida` (aviso).
 */
export function conferirConta(passos: readonly string[], opcoes: { armada?: boolean; operacao?: string } = {}): ResultadoConta {
  const linhas = passos.map((p) => String(p).trim()).filter(Boolean);
  if (!linhas.length) return { ok: false, codigo: 'conta-invalida', conferidas: 0, mensagem: 'A conta não tem passos.' };
  if (opcoes.armada) {
    if (linhas.length < 3) return { ok: false, codigo: 'conta-invalida', conferidas: 0, mensagem: 'A conta armada precisa de pelo menos 2 parcelas e o resultado (um por linha).' };
    const nums = linhas.map((l) => avaliarExpressao(l.replace(/^[+\-−×x*]\s*/, '')));
    const ruim = nums.findIndex((n) => n === null || !Number.isFinite(n));
    if (ruim >= 0) return { ok: false, codigo: 'conta-invalida', conferidas: 0, linha: ruim, mensagem: `Na conta armada, a linha ${ruim + 1} ("${linhas[ruim]}") não é um número.` };
    const vs = nums as number[];
    const parcelas = vs.slice(0, -1);
    const res = vs[vs.length - 1]!;
    const op = opcoes.operacao ?? 'soma';
    const conta = parcelas.slice(1).reduce((a, b) => (op === 'subtracao' ? a - b : op === 'multiplicacao' ? a * b : a + b), parcelas[0]!);
    if (!igual(conta, res)) {
      return { ok: false, codigo: 'conta-incorreta', conferidas: 1, linha: linhas.length - 1, mensagem: `A conta armada dá ${String(Number(conta.toFixed(6))).replace('.', ',')}, não ${linhas[linhas.length - 1]}.` };
    }
    return { ok: true, codigo: 'conta-ok', conferidas: 1, mensagem: 'A conta armada confere.' };
  }
  const vars: Record<string, number> = {};
  const lados = linhas.map((l) => l.split('=').map((x) => x.trim()));
  for (const l of lados) {
    if (l.some((x) => !x)) return { ok: false, codigo: 'conta-invalida', conferidas: 0, mensagem: `Passo incompleto: "${l.join(' = ')}".` };
  }
  // Valores das letras: "x = 5", "Δ = 25 − 24 = 1" (o último lado numérico).
  for (let rodada = 0; rodada < 3; rodada++) {
    for (const l of lados) {
      if (l.length < 2 || !/^\p{L}$/u.test(l[0]!) || l[0]! in vars) continue;
      for (let k = l.length - 1; k >= 1; k--) {
        const v = avaliarExpressao(l[k]!, vars);
        if (typeof v === 'number' && Number.isFinite(v)) {
          vars[l[0]!] = v;
          break;
        }
      }
    }
  }
  let conferidas = 0;
  for (let i = 0; i < lados.length; i++) {
    const l = lados[i]!;
    for (const lado of l) {
      if (Number.isNaN(avaliarExpressao(lado, vars))) return { ok: false, codigo: 'conta-invalida', conferidas, linha: i, mensagem: `O passo ${i + 1} ("${linhas[i]}") não é uma conta que eu consiga ler.` };
    }
    if (l.length < 2) continue;
    const vs = l.map((x) => avaliarExpressao(x, vars));
    const conhecidos = vs.filter((x): x is number => typeof x === 'number');
    if (conhecidos.length < 2) continue;
    for (let k = 1; k < conhecidos.length; k++) {
      if (!igual(conhecidos[0]!, conhecidos[k]!)) {
        return { ok: false, codigo: 'conta-incorreta', conferidas, linha: i, mensagem: `O passo ${i + 1} ("${linhas[i]}") não fecha: ${fmt(conhecidos[0]!)} ≠ ${fmt(conhecidos[k]!)}.` };
      }
    }
    if (!(l.length === 2 && /^\p{L}$/u.test(l[0]!))) conferidas++;
  }
  if (!conferidas) return { ok: true, codigo: 'conta-nao-conferida', conferidas: 0, mensagem: 'Nenhum passo pôde ser conferido (letras sem valor): confira a conta à mão.' };
  return { ok: true, codigo: 'conta-ok', conferidas, mensagem: `A conta confere (${conferidas} passo${conferidas > 1 ? 's' : ''}).` };
}

function fmt(n: number): string {
  return String(Number(n.toFixed(6))).replace('.', ',');
}

// ------------------------------------------------------------ questão de prova

/**
 * Banca e ano da `questao-prova` só quando vierem do roteiro: cada um tem de estar na fala do
 * trecho (ou no texto do evento). Devolve os campos que não vieram de lá.
 */
export function questaoSemFonte(parametros: Readonly<Record<string, unknown>>, fala: string): string[] {
  const falados = new Set(fala.split(/\s+/).map(normalizarPalavra).filter(Boolean));
  const fora: string[] = [];
  for (const k of ['banca', 'ano'] as const) {
    const v = String(parametros[k] ?? '').trim();
    if (!v) continue;
    const ps = v.split(/[\s/·.-]+/).map(normalizarPalavra).filter(Boolean);
    if (!ps.length || !ps.every((p) => falados.has(p))) fora.push(k);
  }
  return fora;
}

/** O instante (local) em que a resposta é dita: a letra certa depois de "letra"/"alternativa", ou a própria letra isolada. */
export function instanteResposta(correta: string, fala: readonly PalavraTempo[], inicio: number): number | null {
  const alvo = normalizarPalavra(correta);
  for (let i = 0; i < fala.length; i++) {
    const p = normalizarPalavra(fala[i]!.texto);
    if (p !== alvo) continue;
    const ant = i ? normalizarPalavra(fala[i - 1]!.texto) : '';
    if (['letra', 'alternativa', 'opcao', 'resposta', 'e'].includes(ant) || alvo.length === 1) return Number((fala[i]!.inicio - inicio).toFixed(3));
  }
  return null;
}

// ------------------------------------------------------------ plano (decupagem.ts) e compor

type EventoLousa = { id: string; bloco?: string | null; inicio: number; fim: number; fala?: string; parametros: Record<string, unknown> };

const lista = (x: unknown): string[] => (Array.isArray(x) ? x.map(String) : typeof x === 'string' ? x.split('\n') : []).map((s) => s.trim()).filter(Boolean);

/** Problemas (recusa) e avisos do plano para um bloco da Lousa. Fora dos blocos da Lousa, nada. */
export function problemasLousa(ev: EventoLousa, caminho: string, palavrasFaladas?: readonly PalavraTempo[]): { problemas: { caminho: string; mensagem: string }[]; avisos: Mensagem[] } {
  const problemas: { caminho: string; mensagem: string }[] = [];
  const avisos: Mensagem[] = [];
  if (ev.bloco === 'conta-armada') {
    const r = conferirConta(lista(ev.parametros.passos), { armada: ev.parametros.armada === true || ev.parametros.armada === 'true', operacao: String(ev.parametros.operacao ?? 'soma') });
    if (!r.ok) problemas.push({ caminho: `${caminho}.parametros.passos`, mensagem: `${r.codigo}: \`${caminho}\` (${ev.id}, conta-armada): ${r.mensagem} O bloco não mostra conta errada; corrija os passos.` });
    else if (r.codigo === 'conta-nao-conferida') avisos.push({ codigo: 'conta-nao-conferida', mensagem: `${ev.id} (conta-armada): ${r.mensagem}`, detalhes: { evento: ev.id } });
  }
  if (ev.bloco === 'questao-prova') {
    const falado = palavrasFaladas ? palavrasFaladas.filter((p) => p.fim > ev.inicio - 0.5 && p.inicio < ev.fim + 0.5).map((p) => p.texto).join(' ') : '';
    const fora = questaoSemFonte(ev.parametros, `${ev.fala ?? ''} ${falado}`);
    if (fora.length) {
      avisos.push({
        codigo: 'questao-sem-fonte',
        mensagem: `${ev.id} (questao-prova): ${fora.map((k) => `${k} "${String(ev.parametros[k])}"`).join(' e ')} não aparece${fora.length > 1 ? 'm' : ''} na fala. Banca e ano só entram quando vêm do roteiro: não atribua a uma banca uma questão que ela não fez.`,
        dica: 'Tire "banca" e "ano" do plano, ou diga a fonte no vídeo.',
        detalhes: { evento: ev.id, campos: fora },
      });
    }
  }
  return { problemas, avisos };
}

/**
 * O compor preenche as `marcas` dos blocos de giz a partir da transcrição (tempo da edição), se o
 * plano não trouxe: escrita-giz (janelas por palavra), esquema-giz (início de cada ramo) e
 * questao-prova (início de cada alternativa e a resposta).
 */
export function preencherMarcasLousa(ev: { id: string; bloco?: string | null; quadros: readonly [number, number]; parametros: Record<string, unknown> }, fala: readonly PalavraTempo[]): Record<string, unknown> | null {
  if (!ev.bloco || !(BLOCOS_LOUSA as readonly string[]).includes(ev.bloco)) return null;
  if (typeof ev.parametros.marcas === 'string' && ev.parametros.marcas.trim()) return null;
  const ini = ev.quadros[0] / 30;
  const dur = (ev.quadros[1] - ev.quadros[0]) / 30;
  const trecho = fala.filter((p) => p.fim > ini && p.inicio < ini + dur);
  if (ev.bloco === 'escrita-giz') {
    const ps = palavrasDoTexto(String(ev.parametros.texto ?? ''));
    if (!ps.length) return null;
    const j = marcasEscrita(ps, trecho, ini, dur);
    return { marcas: j.map(([a, b]) => `${a.toFixed(3)} ${b.toFixed(3)}`).join('\n') };
  }
  if (ev.bloco === 'esquema-giz') {
    const ramos = lista(ev.parametros.ramos);
    const marcas = ramos.map((r) => {
      const m = casarFala(palavrasDoTexto(r), trecho, ini).find((x) => x);
      return m ? Math.max(0, m.inicio - 0.25).toFixed(3) : '';
    });
    return marcas.some(Boolean) ? { marcas: marcas.join('\n') } : null;
  }
  if (ev.bloco === 'questao-prova') {
    const alts = lista(ev.parametros.alternativas).map((a) => a.replace(/^\s*[A-Ea-e]\s*[).:-]\s*/, ''));
    const marcas = alts.map((a) => {
      const m = casarFala(palavrasDoTexto(a), trecho, ini).find((x) => x);
      return m ? Math.max(0, m.inicio - 0.2).toFixed(3) : '';
    });
    const r = instanteResposta(String(ev.parametros.correta ?? 'A'), trecho.filter((p) => p.inicio - ini > (Number(marcas.filter(Boolean).pop()) || 0) + 0.3), ini);
    marcas.push(r === null ? '' : r.toFixed(3));
    return marcas.some(Boolean) ? { marcas: marcas.join('\n') } : null;
  }
  return null;
}

// ------------------------------------------------------------ som

export type SfxLousa = { t: number; familia: 'swoosh-texto' | 'tick-sutil' | 'ding-positivo' | 'erro-seco' | 'papel' | 'impacto-grave'; ganho_db: number };

/**
 * SFX dos blocos de giz nos instantes das marcas (null: fica o SFX fixo do catálogo). Famílias do
 * acervo atual: o risco de giz usa `swoosh-texto` e a batida do giz `tick-sutil` (as famílias
 * `giz` e `apagador` dependem da aprovação do acervo, V20-proposta-sfx.md).
 */
export function sfxLousa(bloco: string | null | undefined, parametros: Readonly<Record<string, unknown>>, durS: number): SfxLousa[] | null {
  if (!bloco) return null;
  const linhas = String(parametros.marcas ?? '').split('\n');
  const dentro = (t: number) => Number.isFinite(t) && t >= 0 && t < durS - 0.05;
  if (bloco === 'escrita-giz' && String(parametros.marcas ?? '').trim()) {
    const js = linhas.map((l) => l.trim().split(/\s+/).map(Number)).filter((x) => x.length === 2 && x.every(Number.isFinite));
    if (!js.length) return null;
    const out: SfxLousa[] = [];
    let ultimo = -1;
    for (const [a] of js) {
      if (a! - ultimo < 0.45 || !dentro(a!)) continue;
      out.push({ t: q30(a!), familia: 'swoosh-texto', ganho_db: -22 });
      ultimo = a!;
    }
    const fim = js[js.length - 1]![1]!;
    if (dentro(fim) && fim - ultimo > 0.2) out.push({ t: q30(fim), familia: 'tick-sutil', ganho_db: -18 });
    return out;
  }
  if (bloco === 'questao-prova' && String(parametros.marcas ?? '').trim()) {
    const alts = lista(parametros.alternativas).length;
    const r = Number(linhas[alts]);
    const out: SfxLousa[] = [{ t: 0.2, familia: 'swoosh-texto', ganho_db: -22 }];
    if (dentro(r)) out.push({ t: q30(r), familia: 'ding-positivo', ganho_db: -12 });
    return out;
  }
  if (bloco === 'esquema-giz' && String(parametros.marcas ?? '').trim()) {
    const out: SfxLousa[] = [{ t: 0.2, familia: 'swoosh-texto', ganho_db: -22 }];
    for (const l of linhas) {
      const t = Number(l);
      if (l.trim() && dentro(t) && t - out[out.length - 1]!.t >= 0.45) out.push({ t: q30(t), familia: 'tick-sutil', ganho_db: -20 });
    }
    return out;
  }
  if (bloco === 'selo-cai-na-prova' && /pegadinha/i.test(String(parametros.texto ?? ''))) return [{ t: 0.2, familia: 'erro-seco', ganho_db: -12 }];
  return null;
}

// ------------------------------------------------------------ QA

type EventoPlanoQa = { id: string; bloco: string | null; quadros: readonly [number, number]; fala?: string; parametros: Readonly<Record<string, unknown>> };

/**
 * Itens de QA da Lousa (só quando o plano tem blocos de giz): a escrita termina cada palavra até
 * 0,3 s depois do fim da palavra falada (`escrita-giz-sincronia`), a conta confere (`conta-armada`)
 * e a questão não atribui banca/ano fora da fala (`questao-sem-fonte`, aviso).
 */
export function analisarLousa(eventos: readonly EventoPlanoQa[], palavras: readonly PalavraTempo[]): ItemQa[] {
  const itens: ItemQa[] = [];
  const escrita = eventos.filter((e) => e.bloco === 'escrita-giz');
  if (escrita.length) {
    let pior = -Infinity;
    let qual = '';
    let medidas = 0;
    for (const e of escrita) {
      const ini = e.quadros[0] / 30;
      const ps = palavrasDoTexto(String(e.parametros.texto ?? ''));
      const js = String(e.parametros.marcas ?? '').split('\n').map((l) => l.trim().split(/\s+/).map(Number)).filter((x) => x.length === 2 && x.every(Number.isFinite)) as Janela[];
      const trecho = palavras.filter((p) => p.fim > ini && p.inicio < e.quadros[1] / 30);
      // Sem marcas no plano, as que o compor calcula pela fala (preencherMarcasLousa).
      const janelas = js.length === ps.length ? js : marcasEscrita(ps, trecho, ini, (e.quadros[1] - e.quadros[0]) / 30);
      const at = atrasosEscrita(ps, janelas, trecho, ini);
      at.forEach((a, i) => {
        if (a === null) return;
        medidas++;
        if (a > pior) {
          pior = a;
          qual = `${e.id}: "${ps[i]}"`;
        }
      });
    }
    const ok = !(pior > ATRASO_MAX_ESCRITA_S + 1e-6);
    itens.push({
      id: 'escrita-giz-sincronia',
      regra: 'escrita-giz-sincronia',
      categoria: 'sincronia',
      estado: ok ? 'ok' : 'falha',
      camada: 'plano',
      mensagem: medidas
        ? ok
          ? `A escrita a giz termina cada palavra a tempo (pior: ${pior.toFixed(2)} s em relação ao fim da fala, limite +${ATRASO_MAX_ESCRITA_S} s; ${medidas} palavras ditas).`
          : `A escrita a giz atrasa ${pior.toFixed(2)} s em ${qual} (limite +${ATRASO_MAX_ESCRITA_S} s).`
        : 'Nenhuma palavra da escrita a giz é dita no trecho: a escrita segue o ritmo de 12 caracteres/s.',
      ...(ok ? {} : { dica: 'Rode o compor de novo sem `marcas` no evento (ele calcula as janelas pela fala) ou encurte o texto.' }),
      medidas: { piorAtrasoS: medidas ? Number(pior.toFixed(3)) : null, palavras: medidas },
    });
  }
  for (const e of eventos) {
    if (e.bloco === 'conta-armada') {
      const r = conferirConta(lista(e.parametros.passos), { armada: e.parametros.armada === true || e.parametros.armada === 'true', operacao: String(e.parametros.operacao ?? 'soma') });
      itens.push({ id: `conta-armada-${e.id}`, regra: 'conta-armada', categoria: 'visual', estado: !r.ok ? 'falha' : r.codigo === 'conta-nao-conferida' ? 'aviso' : 'ok', camada: 'plano', mensagem: `${e.id}: ${r.mensagem}` });
    }
    if (e.bloco === 'questao-prova') {
      const ini = e.quadros[0] / 30, fim = e.quadros[1] / 30;
      const falado = palavras.filter((p) => p.fim > ini - 0.5 && p.inicio < fim + 0.5).map((p) => p.texto).join(' ');
      const fora = questaoSemFonte(e.parametros, `${e.fala ?? ''} ${falado}`);
      itens.push({
        id: `questao-sem-fonte-${e.id}`,
        regra: 'questao-sem-fonte',
        categoria: 'visual',
        estado: fora.length ? 'aviso' : 'ok',
        camada: 'plano',
        mensagem: fora.length ? `${e.id}: ${fora.join(' e ')} da questão não aparece${fora.length > 1 ? 'm' : ''} na fala.` : `${e.id}: a questão não cita banca nem ano fora do roteiro.`,
        ...(fora.length ? { dica: 'Banca e ano só se vierem do roteiro: tire do plano ou diga no vídeo.' } : {}),
      });
    }
  }
  return itens;
}
