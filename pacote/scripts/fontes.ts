// Cache local das fontes do Google Fonts (T02; D2), para o render rodar offline.
//
// Cache: `<.motor>/cache/fontes/` (em dev: `$SEUEDITOR_MOTOR/cache/fontes/`).
//
//   cache/fontes/manifesto.json            o que há no cache (famílias, pesos, faces, licença)
//   cache/fontes/<familia-slug>/<arquivo>.woff2
//
// Como fica dentro da `.motor`, a atualização do pacote pode apagar o cache
// (D8); `seueditor estilo fontes` baixa de novo só o que faltar.
//
// Origem dos downloads: só fonts.googleapis.com/css2 (o CSS com as URLs) e
// fonts.gstatic.com (os .woff2). Só os subconjuntos `latin` e `latin-ext`
// (português e línguas latinas) são guardados. Downloads com o `fetch` do
// Node, que pode ser trocado nos testes.

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ErroSeuEditor } from './erros.ts';
import type { Estilo, FaceCss } from './estilo.ts';
import { pastaMotor } from './motor.ts';
import type { Ambiente } from './pastas.ts';

export const VERSAO_MANIFESTO_FONTES = 1;
export const SUBCONJUNTOS = ['latin', 'latin-ext'] as const;
const URL_CSS = 'https://fonts.googleapis.com/css2';
const PREFIXO_ARQUIVOS = 'https://fonts.gstatic.com/';
/** Sem um User-Agent de navegador moderno, o Google Fonts devolve TTF em vez de WOFF2. */
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const TEMPO_LIMITE_MS = 30_000;

/**
 * Licença das famílias conhecidas. O Google Fonts só publica fontes livres
 * (OFL-1.1, Apache-2.0 ou UFL-1.0); para as outras, o manifesto registra
 * `nao-verificada` e o link da página de licença.
 */
export const LICENCAS_CONHECIDAS: Record<string, string> = {
  Anton: 'OFL-1.1',
  Inter: 'OFL-1.1',
  Montserrat: 'OFL-1.1',
  Poppins: 'OFL-1.1',
  'Bebas Neue': 'OFL-1.1',
  Oswald: 'OFL-1.1',
  'Archivo Black': 'OFL-1.1',
  'Space Grotesk': 'OFL-1.1',
  'DM Sans': 'OFL-1.1',
  Lato: 'OFL-1.1',
  'Open Sans': 'OFL-1.1',
  'Playfair Display': 'OFL-1.1',
  'Instrument Serif': 'OFL-1.1',
  'Inter Tight': 'OFL-1.1',
  'JetBrains Mono': 'OFL-1.1',
  Archivo: 'OFL-1.1',
  // Montador (identidade da marca)
  'Permanent Marker': 'Apache-2.0',
  // V21 (Estúdio Noir)
  Urbanist: 'OFL-1.1',
  'Kaushan Script': 'OFL-1.1',
  // V23 (Prontuário).
  Manrope: 'OFL-1.1',
  'IBM Plex Mono': 'OFL-1.1',
  // V24 (Autos)
  'Libre Caslon Text': 'OFL-1.1',
  'Courier Prime': 'OFL-1.1',
  'Mrs Saint Delafield': 'OFL-1.1',
  // V25 (Pregão)
  Chivo: 'OFL-1.1',
  'Chivo Mono': 'OFL-1.1',
  Doto: 'OFL-1.1',
  // V29 (Lousa)
  'Cabin Sketch': 'OFL-1.1',
  'Patrick Hand': 'OFL-1.1',
  Lexend: 'OFL-1.1',
  // V26 (Caderno de Receita)
  Fraunces: 'OFL-1.1',
  Caveat: 'OFL-1.1',
  // V27 (Placar)
  'Saira Semi Condensed': 'OFL-1.1',
  'Saira Stencil One': 'OFL-1.1',
  // V28 (Planta Baixa)
  Jost: 'OFL-1.1',
  'Architects Daughter': 'OFL-1.1',
  // V30 (Sessão)
  Literata: 'OFL-1.1',
  Figtree: 'OFL-1.1',
};

/**
 * `italico`: também as faces itálicas dos pesos (só aparece quando verdadeiro).
 * `eixos` (V26): eixos de fonte variável fixados num valor (`{ SOFT: 100 }`); o Google devolve a
 * instância com o eixo aplicado e o cache a guarda numa entrada própria (`chaveFamilia`).
 */
export type PedidoFonte = { familia: string; pesos: number[]; italico?: boolean; eixos?: Record<string, number> };

/** Eixos em ordem estável (etiqueta → valor) ou null sem eixos. */
function eixosOrdenados(eixos: Record<string, number> | undefined): [string, number][] | null {
  const lista = Object.entries(eixos ?? {}).filter(([k]) => k !== 'wght' && k !== 'ital');
  return lista.length ? lista.sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)) : null;
}

/**
 * Entrada do manifesto da família (V26): o nome da família ou, com eixos fixados, "Fraunces [SOFT=100]"
 * (outra instância, outros arquivos). Sem eixos, igual a antes.
 */
export function chaveFamilia(pedido: Pick<PedidoFonte, 'familia' | 'eixos'>): string {
  const ex = eixosOrdenados(pedido.eixos);
  return ex ? `${pedido.familia} [${ex.map(([k, v]) => `${k}=${v}`).join(',')}]` : pedido.familia;
}

export type FaceFonte = {
  familia: string;
  peso: number;
  estilo: 'normal' | 'italic';
  subconjunto: string;
  unicodeRange?: string;
  /** Relativo à pasta do cache. */
  arquivo: string;
  url: string;
  bytes: number;
  sha256: string;
};

export type FamiliaManifesto = {
  licenca: string;
  licencaUrl: string;
  pesos: number[];
  /** Faces itálicas no cache (V02). */
  italico?: boolean;
  /** A família não tem itálico no Google Fonts: o navegador inclina a normal (V02). */
  semItalico?: boolean;
  /** Eixos fixados nesta instância (V26). */
  eixos?: Record<string, number>;
  faces: FaceFonte[];
  baixadoEm: string;
};

export type ManifestoFontes = {
  versao: typeof VERSAO_MANIFESTO_FONTES;
  origem: string;
  subconjuntos: readonly string[];
  familias: Record<string, FamiliaManifesto>;
};

/** `<.motor>/cache/fontes`. */
export function pastaCacheFontes(env: Ambiente = process.env): string {
  return join(pastaMotor(env), 'cache', 'fontes');
}

/**
 * Famílias e pesos usados pelo estilo (já com a marca aplicada), sem repetir família. V26: os
 * `eixos` da família vão junto (os do primeiro papel que os declara; uma família tem uma instância só).
 */
export function fontesDoEstilo(estilo: Estilo): PedidoFonte[] {
  const porFamilia = new Map<string, { pesos: Set<number>; italico: boolean; eixos?: Record<string, number> }>();
  for (const f of Object.values(estilo.tokens.fontes)) {
    const atual = porFamilia.get(f.familia) ?? { pesos: new Set<number>(), italico: false };
    for (const p of f.pesos) atual.pesos.add(p);
    if (f.italico) atual.italico = true;
    if (!atual.eixos && eixosOrdenados(f.eixos)) atual.eixos = { ...f.eixos };
    porFamilia.set(f.familia, atual);
  }
  return [...porFamilia].map(([familia, x]) => {
    const pedido: PedidoFonte = { familia, pesos: [...x.pesos].sort((a, b) => a - b) };
    if (x.italico) pedido.italico = true;
    if (x.eixos) pedido.eixos = x.eixos;
    return pedido;
  });
}

/**
 * Junta os pedidos de vários estilos: uma entrada por `chaveFamilia`, com a união dos pesos.
 * O instalador baixa assim as fontes de todos os estilos de uma vez (o vídeo sai offline em qualquer estilo).
 */
export function juntarPedidos(listas: PedidoFonte[][]): PedidoFonte[] {
  const porChave = new Map<string, PedidoFonte>();
  for (const lista of listas) {
    for (const p of lista) {
      const k = chaveFamilia(p);
      const atual = porChave.get(k);
      if (!atual) {
        porChave.set(k, { ...p, pesos: [...p.pesos] });
        continue;
      }
      atual.pesos = [...new Set([...atual.pesos, ...p.pesos])].sort((a, b) => a - b);
      if (p.italico) atual.italico = true;
    }
  }
  return [...porChave.values()];
}

export function slugFamilia(familia: string): string {
  return familia.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
}

function manifestoVazio(): ManifestoFontes {
  return { versao: VERSAO_MANIFESTO_FONTES, origem: 'Google Fonts', subconjuntos: SUBCONJUNTOS, familias: {} };
}

export function lerManifesto(pasta: string): ManifestoFontes {
  try {
    const m = JSON.parse(readFileSync(join(pasta, 'manifesto.json'), 'utf8')) as ManifestoFontes;
    return m.versao === VERSAO_MANIFESTO_FONTES && m.familias ? m : manifestoVazio();
  } catch {
    return manifestoVazio();
  }
}

function gravarManifesto(pasta: string, m: ManifestoFontes): void {
  const destino = join(pasta, 'manifesto.json');
  writeFileSync(destino + '.tmp', JSON.stringify(m, null, 2) + '\n');
  renameSync(destino + '.tmp', destino);
}

function arquivoOk(pasta: string, face: FaceFonte): boolean {
  try {
    return statSync(join(pasta, face.arquivo)).size === face.bytes;
  } catch {
    return false;
  }
}

/** Família em cache com todos os pesos pedidos e arquivos íntegros? */
function familiaCompleta(pasta: string, m: ManifestoFontes, pedido: PedidoFonte): boolean {
  const fam = m.familias[chaveFamilia(pedido)];
  if (!fam) return false;
  const estilos: FaceFonte['estilo'][] = pedido.italico && !fam.semItalico ? ['normal', 'italic'] : ['normal'];
  return (
    pedido.pesos.every((p) => estilos.every((e) => fam.faces.some((f) => f.peso === p && (f.estilo ?? 'normal') === e))) &&
    fam.faces.every((f) => arquivoOk(pasta, f))
  );
}

export type FacesEmCache = { faces: FaceCss[]; faltando: PedidoFonte[] };

/** Faces em cache para os pedidos (para o `@font-face`) e o que ainda falta baixar. */
export function facesEmCache(pedidos: PedidoFonte[], pasta: string): FacesEmCache {
  const m = lerManifesto(pasta);
  const faces: FaceCss[] = [];
  const faltando: PedidoFonte[] = [];
  for (const pedido of pedidos) {
    if (!familiaCompleta(pasta, m, pedido)) {
      faltando.push(pedido);
      continue;
    }
    for (const f of m.familias[chaveFamilia(pedido)]!.faces) {
      if (!pedido.pesos.includes(f.peso)) continue;
      if (f.estilo === 'italic' && !pedido.italico) continue;
      const face: FaceCss = { familia: f.familia, peso: f.peso, estilo: f.estilo, caminho: join(pasta, f.arquivo) };
      if (f.unicodeRange) face.unicodeRange = f.unicodeRange;
      if (eixosOrdenados(pedido.eixos)) face.eixos = { ...pedido.eixos };
      faces.push(face);
    }
  }
  return { faces, faltando };
}

// ---------------------------------------------------------------- CSS do Google

export type FaceGoogle = {
  familia: string;
  peso: number;
  estilo: 'normal' | 'italic';
  subconjunto: string;
  url: string;
  unicodeRange?: string;
};

/** Lê as regras `@font-face` do CSS do Google Fonts (com o comentário de subconjunto antes de cada uma). */
export function analisarCssGoogle(css: string): FaceGoogle[] {
  const faces: FaceGoogle[] = [];
  const re = /(?:\/\*\s*([\w-]+)\s*\*\/\s*)?@font-face\s*\{([^}]*)\}/g;
  for (const m of css.matchAll(re)) {
    const corpo = m[2]!;
    const prop = (nome: string) => new RegExp(`${nome}\\s*:\\s*([^;]+);`).exec(corpo)?.[1]?.trim();
    const familia = prop('font-family')?.replace(/^['"]|['"]$/g, '');
    const peso = Number(prop('font-weight'));
    const url = /url\(\s*['"]?([^'")\s]+)['"]?\s*\)/.exec(prop('src') ?? '')?.[1];
    if (!familia || !url || !Number.isFinite(peso)) continue;
    const face: FaceGoogle = {
      familia,
      peso,
      estilo: prop('font-style') === 'italic' ? 'italic' : 'normal',
      subconjunto: m[1] ?? 'todos',
      url,
    };
    const faixa = prop('unicode-range');
    if (faixa) face.unicodeRange = faixa;
    faces.push(face);
  }
  return faces;
}

export function urlCssGoogle(pedido: PedidoFonte): string {
  const familia = encodeURIComponent(pedido.familia).replace(/%20/g, '+');
  const ex = eixosOrdenados(pedido.eixos);
  if (ex) {
    // V26: eixos fixados. O Google pede as etiquetas em ordem alfabética, as minúsculas (ital, opsz,
    // wght) antes das maiúsculas (SOFT, WONK), e uma tupla por face com o valor de cada eixo.
    const eixos: [string, (ital: number, p: number) => number][] = [['wght', (_i, p) => p], ...ex.map(([k, v]) => [k, () => v] as [string, (i: number, p: number) => number])];
    if (pedido.italico) eixos.push(['ital', (i) => i]);
    const minuscula = (k: string) => k === k.toLowerCase();
    eixos.sort(([a], [b]) => (minuscula(a) !== minuscula(b) ? (minuscula(a) ? -1 : 1) : a < b ? -1 : a > b ? 1 : 0));
    const faces = [...pedido.pesos.map((p) => [0, p]), ...(pedido.italico ? pedido.pesos.map((p) => [1, p]) : [])];
    const tuplas = faces.map(([i, p]) => eixos.map(([, valor]) => valor(i!, p!)).join(','));
    return `${URL_CSS}?family=${familia}:${eixos.map(([k]) => k).join(',')}@${tuplas.join(';')}&display=block`;
  }
  if (pedido.italico) {
    // Eixos ital,wght: primeiro todas as normais (0,p), depois as itálicas (1,p), como o Google exige.
    const tuplas = [...pedido.pesos.map((p) => `0,${p}`), ...pedido.pesos.map((p) => `1,${p}`)];
    return `${URL_CSS}?family=${familia}:ital,wght@${tuplas.join(';')}&display=block`;
  }
  return `${URL_CSS}?family=${familia}:wght@${pedido.pesos.join(';')}&display=block`;
}

// ---------------------------------------------------------------- download

export type Buscar = (url: string, init?: RequestInit) => Promise<Response>;

export type ResultadoFamilia = {
  familia: string;
  pesos: number[];
  estado: 'baixada' | 'ja-em-cache';
  licenca: string;
  arquivos: string[];
  bytesBaixados: number;
};

export type ResultadoFontes = {
  cache: string;
  manifesto: string;
  familias: ResultadoFamilia[];
};

function erroRede(url: string, causa: unknown): ErroSeuEditor {
  return new ErroSeuEditor('sem-rede', 'Não consegui baixar as fontes do Google Fonts: parece que este computador está sem internet.', {
    dica: 'Confira a conexão e rode de novo. Só é preciso internet uma vez: depois as fontes ficam guardadas no computador.',
    detalhes: { url, motivo: causa instanceof Error ? (causa.cause instanceof Error ? causa.cause.message : causa.message) : String(causa) },
    cause: causa,
  });
}

async function buscarComErro(buscar: Buscar, url: string): Promise<Response> {
  try {
    return await buscar(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(TEMPO_LIMITE_MS) });
  } catch (erro) {
    throw erroRede(url, erro);
  }
}

/**
 * Garante no cache as famílias e pesos pedidos. Idempotente: o que já está
 * no cache (com o tamanho certo) não é baixado de novo, e sem nada faltando
 * não há acesso à rede.
 */
export async function baixarFontes(
  pedidos: PedidoFonte[],
  opcoes: { pasta: string; buscar?: Buscar; agora?: () => Date },
): Promise<ResultadoFontes> {
  const { pasta } = opcoes;
  const buscar: Buscar = opcoes.buscar ?? ((url, init) => fetch(url, init));
  const agora = opcoes.agora ?? (() => new Date());
  mkdirSync(pasta, { recursive: true });
  const manifesto = lerManifesto(pasta);
  const resultados: ResultadoFamilia[] = [];

  for (const pedido of pedidos) {
    const chave = chaveFamilia(pedido);
    const anterior = manifesto.familias[chave];
    if (familiaCompleta(pasta, manifesto, pedido)) {
      resultados.push({
        familia: pedido.familia,
        pesos: pedido.pesos,
        estado: 'ja-em-cache',
        licenca: anterior!.licenca,
        arquivos: [...new Set(anterior!.faces.filter((f) => pedido.pesos.includes(f.peso) && (pedido.italico || f.estilo !== 'italic')).map((f) => f.arquivo))],
        bytesBaixados: 0,
      });
      continue;
    }
    // Pede também os pesos que já estavam no cache, para o manifesto da família ficar inteiro.
    const pesos = [...new Set([...(anterior?.pesos ?? []), ...pedido.pesos])].sort((a, b) => a - b);
    const italico = !!(pedido.italico || anterior?.italico || anterior?.semItalico);
    const eixos = eixosOrdenados(pedido.eixos) ? { eixos: pedido.eixos! } : {};
    let urlCss = urlCssGoogle({ familia: pedido.familia, pesos, ...(italico ? { italico } : {}), ...eixos });
    let resposta = await buscarComErro(buscar, urlCss);
    if (italico && (resposta.status === 400 || resposta.status === 404)) {
      // O Google recusa o eixo `ital` numa família sem itálico: pede só as normais.
      urlCss = urlCssGoogle({ familia: pedido.familia, pesos, ...eixos });
      resposta = await buscarComErro(buscar, urlCss);
    }
    if (resposta.status === 400 || resposta.status === 404) {
      throw new ErroSeuEditor(
        'fonte-inexistente',
        `A fonte "${pedido.familia}" com os pesos ${pesos.join(', ')} não existe no Google Fonts.`,
        {
          dica: 'Confira o nome exato da família e os pesos disponíveis em fonts.google.com e corrija o estilo ou o perfil.md.',
          detalhes: { familia: pedido.familia, pesos, url: urlCss, status: resposta.status },
        },
      );
    }
    if (!resposta.ok) {
      throw new ErroSeuEditor('falha-download-fonte', `O Google Fonts respondeu com erro ${resposta.status} ao pedir a fonte "${pedido.familia}".`, {
        dica: 'Tente de novo daqui a pouco.',
        detalhes: { url: urlCss, status: resposta.status },
      });
    }
    const todas = analisarCssGoogle(await resposta.text());
    const escolhidas = todas.filter(
      (f) => (f.estilo === 'normal' || italico) && ((SUBCONJUNTOS as readonly string[]).includes(f.subconjunto) || f.subconjunto === 'todos'),
    );
    // Família sem itálico (ex.: a display da marca é a Anton): fica só a normal, e o navegador a inclina.
    const semItalico = italico && !escolhidas.some((f) => f.estilo === 'italic');
    const estilos: FaceFonte['estilo'][] = italico && !semItalico ? ['normal', 'italic'] : ['normal'];
    const faltam = pesos.filter((p) => !estilos.every((e) => escolhidas.some((f) => f.peso === p && f.estilo === e)));
    if (!escolhidas.length || faltam.length) {
      throw new ErroSeuEditor('fonte-inexistente', `O Google Fonts não devolveu a fonte "${pedido.familia}" nos pesos ${(faltam.length ? faltam : pesos).join(', ')}.`, {
        dica: 'Confira os pesos disponíveis da família em fonts.google.com.',
        detalhes: { familia: pedido.familia, pesos, url: urlCss },
      });
    }

    const pastaFamilia = slugFamilia(chave);
    mkdirSync(join(pasta, pastaFamilia), { recursive: true });
    const faces: FaceFonte[] = [];
    const baixados = new Map<string, { arquivo: string; bytes: number; sha256: string }>();
    let bytesBaixados = 0;
    for (const f of escolhidas) {
      if (!f.url.startsWith(PREFIXO_ARQUIVOS)) {
        throw new ErroSeuEditor('falha-download-fonte', `O CSS do Google Fonts apontou para um endereço inesperado: ${f.url}.`, {
          detalhes: { url: f.url },
        });
      }
      let info = baixados.get(f.url);
      if (!info) {
        const nome = f.url.slice(f.url.lastIndexOf('/') + 1).replace(/[^\w.-]/g, '_');
        const arquivo = `${pastaFamilia}/${nome}`;
        const destino = join(pasta, arquivo);
        const existente = anterior?.faces.find((x) => x.url === f.url);
        if (existente && arquivoOk(pasta, existente)) {
          info = { arquivo, bytes: existente.bytes, sha256: existente.sha256 };
        } else {
          const r = await buscarComErro(buscar, f.url);
          if (!r.ok) {
            throw new ErroSeuEditor('falha-download-fonte', `Não consegui baixar um arquivo da fonte "${pedido.familia}" (erro ${r.status}).`, {
              dica: 'Tente de novo daqui a pouco.',
              detalhes: { url: f.url, status: r.status },
            });
          }
          const bytes = Buffer.from(await r.arrayBuffer());
          if (bytes.subarray(0, 4).toString('latin1') !== 'wOF2') {
            throw new ErroSeuEditor('falha-download-fonte', `O arquivo baixado da fonte "${pedido.familia}" não é um WOFF2 válido.`, {
              detalhes: { url: f.url },
            });
          }
          writeFileSync(destino + '.tmp', bytes);
          renameSync(destino + '.tmp', destino);
          bytesBaixados += bytes.length;
          info = { arquivo, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex') };
        }
        baixados.set(f.url, info);
      }
      const face: FaceFonte = {
        familia: pedido.familia,
        peso: f.peso,
        estilo: f.estilo,
        subconjunto: f.subconjunto,
        arquivo: info.arquivo,
        url: f.url,
        bytes: info.bytes,
        sha256: info.sha256,
      };
      if (f.unicodeRange) face.unicodeRange = f.unicodeRange;
      faces.push(face);
    }

    const licenca = LICENCAS_CONHECIDAS[pedido.familia] ?? 'nao-verificada';
    manifesto.familias[chave] = {
      licenca,
      licencaUrl: `https://fonts.google.com/specimen/${pedido.familia.replace(/ /g, '+')}/license`,
      pesos,
      ...(italico ? (semItalico ? { semItalico } : { italico }) : {}),
      ...(eixos.eixos ? { eixos: { ...eixos.eixos } } : {}),
      faces,
      baixadoEm: agora().toISOString(),
    };
    gravarManifesto(pasta, manifesto);
    resultados.push({
      familia: pedido.familia,
      pesos: pedido.pesos,
      estado: 'baixada',
      licenca,
      arquivos: [...baixados.values()].map((b) => b.arquivo),
      bytesBaixados,
    });
  }
  if (!existsSync(join(pasta, 'manifesto.json'))) gravarManifesto(pasta, manifesto);
  return { cache: pasta, manifesto: join(pasta, 'manifesto.json'), familias: resultados };
}
