// Peças da montagem de composições do HyperFrames com os blocos de motion
// (T16; vieram de `ferramentas/vitrine/montagem.ts`, usadas pela vitrine do
// T14, pela legenda do T13 e pelos blocos com rastreamento do T15):
//
// - CSS do estilo com as fontes locais e as pilhas de fonte sem famílias do
//   sistema (senão o compilador do HyperFrames busca substitutas em
//   fonts.googleapis.com; spike T05) e o logo embutido (o render não lê file://);
// - GSAP do vendor do HyperFrames (nunca a CDN);
// - HTML do bloco com `__BLOCO__` trocado pelo id da instância;
// - valores dos parâmetros no formato do HyperFrames;
// - recorte da pessoa (`pessoa.webm`: vídeo com a máscara como alfa).

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import type { Mensagem } from './cli.ts';
import { PASTA_MOTION, type BlocoMotion } from './catalogo.ts';
import { ErroSeuEditor } from './erros.ts';
import { carregarEstiloEfetivo, type AjusteAplicado } from './aprendizado.ts';
import { aplicarMarca, gerarCss, type Estilo, type FaceCss } from './estilo.ts';
import { facesEmCache, fontesDoEstilo, pastaCacheFontes, slugFamilia } from './fontes.ts';
import { executarBinario, pastaRuntime } from './motor.ts';
import { lerPerfil, type Marca } from './perfil.ts';

export const FPS = 30;
/**
 * Adianto do host (contrato 2.4): o host começa meio milissegundo antes do
 * quadro, para o evento em t = 0 do bloco cair no quadro certo.
 */
export const ADIANTO_S = 0.0005;

/** GSAP embutido no HyperFrames do motor (nunca a CDN; spike T05). */
export function caminhoGsap(): string {
  const vendor = join(pastaRuntime(), 'hyperframes', 'node_modules', 'hyperframes', 'dist', 'vendor', 'npm');
  const versoes = existsSync(vendor) ? readdirSync(vendor).filter((d) => d.startsWith('gsap@')).sort() : [];
  const ultima = versoes.at(-1);
  if (!ultima) {
    throw new ErroSeuEditor('gsap-ausente', `GSAP não encontrado em ${vendor}.`, {
      dica: 'O HyperFrames do motor está incompleto. Rode `seueditor motor verificar`.',
    });
  }
  return join(vendor, ultima, 'dist', 'gsap.min.js');
}

export type EstiloComposicao = {
  estilo: Estilo;
  marca: Marca | null;
  avisos: Mensagem[];
  /** Ajustes do `aprendizado.md` aplicados (T19). */
  aprendizado?: { arquivo: string | null; aplicados: AjusteAplicado[] };
};

/**
 * Estilo com a marca do perfil (se houver) e pilhas de fonte reduzidas a
 * `"Família", sans-serif` (sem Impact, Arial, system-ui...: spike T05).
 */
export function estiloParaComposicao(ref: string, perfil: string | null, opcoes: { aprendizado?: string | null } = { aprendizado: null }): EstiloComposicao {
  // T19: o aprendizado.md (Legenda, Visual, Audio) entra antes da marca; a marca só troca cores, fontes e logo.
  const efetivo = carregarEstiloEfetivo(ref, { aprendizado: opcoes.aprendizado });
  const lido = perfil ? lerPerfil(perfil) : null;
  const { estilo, marca, avisos } = aplicarMarca(efetivo.estilo, lido?.marca ?? null);
  for (const f of Object.values(estilo.tokens.fontes)) f.fallback = 'sans-serif';
  return { estilo, marca, avisos: [...efetivo.avisos, ...(lido?.avisos ?? []), ...avisos], aprendizado: efetivo.aprendizado };
}

/**
 * Grava em `pastaAssets` o `estilo.css` (fontes em `fontes/<família>/`,
 * relativas ao CSS), o `gsap.min.js` e o `seueditor-bloco.js`.
 */
export function gravarAssetsEstilo(e: EstiloComposicao, pastaAssets: string, perfil: string | null = null): void {
  mkdirSync(pastaAssets, { recursive: true });
  const { faces, faltando } = facesEmCache(fontesDoEstilo(e.estilo), pastaCacheFontes());
  if (faltando.length) {
    throw new ErroSeuEditor('fontes-ausentes', `Fontes fora do cache: ${faltando.map((f) => f.familia).join(', ')}.`, {
      dica: `Rode \`seueditor estilo fontes ${e.estilo.id}${perfil ? ` --perfil "${perfil}"` : ''}\`.`,
    });
  }
  const rel = (f: FaceCss) => `fontes/${slugFamilia(f.familia)}/${basename(f.caminho)}`;
  let css = gerarCss(e.estilo, { marca: e.marca, faces, urlFonte: rel });
  // Logo embutido (data URI): o render não lê file:// e uma URL relativa numa
  // variável CSS depende de onde a var() é usada.
  if (e.marca?.logo && existsSync(e.marca.logo)) {
    const tipo = e.marca.logo.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
    const dados = readFileSync(e.marca.logo).toString('base64');
    css = css.replace(/--marca-logo: [^;]+;/, `--marca-logo: url("data:${tipo};base64,${dados}");`);
  }
  for (const f of faces) {
    const destino = join(pastaAssets, rel(f));
    if (existsSync(destino)) continue;
    mkdirSync(dirname(destino), { recursive: true });
    copyFileSync(f.caminho, destino);
  }
  escreverSeMudou(join(pastaAssets, 'estilo.css'), css);
  escreverSeMudou(join(pastaAssets, 'gsap.min.js'), readFileSync(caminhoGsap()));
  escreverSeMudou(join(pastaAssets, 'seueditor-bloco.js'), readFileSync(join(PASTA_MOTION, 'seueditor-bloco.js')));
}

/** Escreve só se o conteúdo mudou (o preview do HyperFrames recarrega a cada escrita). */
export function escreverSeMudou(arquivo: string, conteudo: string | Buffer): boolean {
  const novo = typeof conteudo === 'string' ? Buffer.from(conteudo) : conteudo;
  try {
    if (readFileSync(arquivo).equals(novo)) return false;
  } catch {
    // não existe
  }
  mkdirSync(dirname(arquivo), { recursive: true });
  writeFileSync(arquivo, novo);
  return true;
}

/** HTML de um bloco (ou cena) com `__BLOCO__` trocado pelo id da instância. */
export function htmlComInstancia(arquivoHtml: string, instancia: string): string {
  return readFileSync(arquivoHtml, 'utf8').replaceAll('__BLOCO__', instancia);
}

/** `bloco.html` de um bloco do catálogo. */
export function arquivoDoBloco(bloco: Pick<BlocoMotion, 'caminho'>): string {
  return join(PASTA_MOTION, bloco.caminho, 'bloco.html');
}

/** Valor de parâmetro no formato do HyperFrames (`string_list` vira um item por linha; contrato 1). */
export function valorHf(v: unknown): unknown {
  return Array.isArray(v) ? v.map(String).join('\n') : v;
}

/** Valores da instância: padrões do catálogo + parâmetros do plano, no formato do HyperFrames. */
export function valoresDaInstancia(bloco: Pick<BlocoMotion, 'parametros'> | null, parametros: Record<string, unknown>, reservados: Record<string, unknown>): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  if (bloco) {
    for (const [id, p] of Object.entries(bloco.parametros)) if (p.padrao !== undefined) v[id] = valorHf(p.padrao);
  }
  for (const [id, x] of Object.entries(parametros)) v[id] = valorHf(x);
  return { ...v, ...reservados };
}

/** Variável declarada num `bloco.html` ou numa cena (`data-composition-variables`, contrato 2.3). */
export type VariavelDeclarada = {
  id: string;
  type: string;
  label?: string;
  default?: unknown;
  /** Limite de caracteres (de cada item, numa lista um por linha). */
  maxLength?: number;
  /** V10: numa lista (um item por linha), quantos itens no máximo e no mínimo. */
  maxItems?: number;
  minItems?: number;
  min?: number;
  max?: number;
  options?: { value: string }[];
};

/** As variáveis declaradas na raiz de um `bloco.html` ou de uma cena; null se não houver ou não for JSON. */
export function variaveisDeclaradas(html: string): VariavelDeclarada[] | null {
  const m = /data-composition-variables='([^']*)'/.exec(html);
  if (!m) return null;
  try {
    const v = JSON.parse(m[1]!.replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&')) as unknown;
    return Array.isArray(v) ? (v as VariavelDeclarada[]) : null;
  } catch {
    return null;
  }
}

/**
 * V10: os padrões declarados numa cena de nível 3, no formato que `valoresDaInstancia` lê.
 * O HyperFrames junta os padrões com os valores do host; o QA monta só com os valores do
 * host. Passar os padrões no host deixa o QA, a prévia e o render iguais.
 */
export function padroesDaCena(arquivoHtml: string): Pick<BlocoMotion, 'parametros'> {
  let vars: VariavelDeclarada[] | null = null;
  try {
    vars = variaveisDeclaradas(readFileSync(arquivoHtml, 'utf8'));
  } catch {
    vars = null;
  }
  const parametros: Record<string, { padrao: unknown }> = {};
  for (const x of vars ?? []) {
    if (['duracao_s', 'inicio_s', 'zona'].includes(x.id) || x.default === undefined) continue;
    parametros[x.id] = { padrao: x.default };
  }
  return { parametros } as unknown as Pick<BlocoMotion, 'parametros'>;
}

// ------------------------------------------------------------ escape

export const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
export const escHtml = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** JSON seguro dentro de `<script type="application/json">`. */
export const jsonScript = (x: unknown) => JSON.stringify(x).replace(/</g, '\\u003c');

// ------------------------------------------------------------ recorte da pessoa

/** Um trecho da edição: `quadros` quadros do clipe a partir de `midia` (s), com a máscara do mesmo clipe. */
export type SegmentoRecorte = { video: string; mascara: string; midia: number; quadros: number };

/**
 * Recorte da pessoa (contrato 2.6, T15): os segmentos do clipe normalizado,
 * em sequência, com a máscara do rastreamento como canal alfa, em WebM VP9
 * `yuva420p` (o HyperFrames preserva o alfa; T05). Vídeo e máscara são
 * cortados no mesmo ponto (`-ss`) e no mesmo número de quadros, então o
 * quadro N do WebM é o quadro N da sequência. A máscara é lida em faixa
 * cheia (contrato 2.6). CRF 12: a borda do alfa sai limpa.
 */
/**
 * Refino da borda para os efeitos com fundo novo (V07): a matte do T09 tem uma rampa suave
 * (gblur 1,5) que, sobre um fundo diferente do original, deixa um halo da parede em volta do
 * cabelo. O refino "aperta" a rampa (alfa abaixo de 70/255 vira 0, acima de 220/255 vira 1,
 * linear no meio): a borda recua ~1 px e o halo some, sem serrilhar (a rampa continua).
 * Medido nas folhas de perto do V07 (`ferramentas/borda-recorte.ts`).
 */
export const REFINO_BORDA = { de: 70, ate: 220 } as const;
export const filtroRefinoBorda = (r: { de: number; ate: number } = REFINO_BORDA) => `lut=y='clip((val-${r.de})*255/${r.ate - r.de},0,255)'`;

export async function gerarRecortePessoa(segmentos: readonly SegmentoRecorte[], destino: string, opcoes: { timeoutMs?: number; /** Refina a borda (V07, fundo trocado). */ refinar?: boolean } = {}): Promise<void> {
  if (!segmentos.length) throw new ErroSeuEditor('recorte-vazio', 'Recorte da pessoa sem segmentos.');
  const entradas: string[] = [];
  const filtros: string[] = [];
  segmentos.forEach((s, i) => {
    const dur = (s.quadros + 2) / FPS;
    entradas.push('-ss', s.midia.toFixed(4), '-t', dur.toFixed(4), '-i', s.video);
    entradas.push('-ss', s.midia.toFixed(4), '-t', dur.toFixed(4), '-i', s.mascara);
    filtros.push(`[${2 * i}:v]trim=end_frame=${s.quadros},setpts=PTS-STARTPTS,format=yuv420p[v${i}]`);
    filtros.push(`[${2 * i + 1}:v]trim=end_frame=${s.quadros},setpts=PTS-STARTPTS,scale=in_range=full:out_range=full,format=gray${opcoes.refinar ? ',' + filtroRefinoBorda() : ''}[m${i}]`);
  });
  const n = segmentos.length;
  const vs = segmentos.map((_, i) => `[v${i}]`).join('');
  const ms = segmentos.map((_, i) => `[m${i}]`).join('');
  filtros.push(n > 1 ? `${vs}concat=n=${n}:v=1:a=0[v]` : `[v0]null[v]`);
  filtros.push(n > 1 ? `${ms}concat=n=${n}:v=1:a=0[m]` : `[m0]null[m]`);
  filtros.push('[v][m]alphamerge,format=yuva420p[s]');
  const args = [
    '-nostdin', '-v', 'error', '-y',
    ...entradas,
    '-filter_complex', filtros.join(';'),
    '-map', '[s]', '-an', '-r', String(FPS),
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '12', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-auto-alt-ref', '0',
    destino,
  ];
  mkdirSync(dirname(destino), { recursive: true });
  const r = await executarBinario('ffmpeg', args, { timeoutMs: opcoes.timeoutMs });
  if (r.codigo !== 0) throw new ErroSeuEditor('ffmpeg-falhou', `ffmpeg falhou no recorte da pessoa:\n${r.stderr.slice(-2000)}`);
}

/**
 * Recorte de um trecho contínuo de um clipe (forma usada pela vitrine e pelo
 * T15): `duracao` segundos a partir de `inicio`.
 */
export async function gerarPessoa(video: string, mascara: string, inicio: number, duracao: number, destino: string): Promise<void> {
  await gerarRecortePessoa([{ video, mascara, midia: inicio, quadros: Math.round(duracao * FPS) }], destino);
}
