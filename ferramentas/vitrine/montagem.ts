// Montagem de composições do HyperFrames com os blocos de motion, usada pela
// vitrine (vitrine.ts) e pelo teste dos blocos (testes/blocos.test.ts).
// É o mínimo do que o compositor (T15) vai fazer: CSS do estilo com as fontes
// locais, GSAP do vendor do HyperFrames, ajudante e blocos com o id da instância.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION, type BlocoMotion, type CatalogoMotion } from '../../pacote/scripts/catalogo.ts';
import { aplicarMarca, carregarEstilo, gerarCss, ESTILO_PADRAO, type Estilo, type FaceCss } from '../../pacote/scripts/estilo.ts';
import { facesEmCache, fontesDoEstilo, pastaCacheFontes, slugFamilia } from '../../pacote/scripts/fontes.ts';
import { executarBinario, pastaRuntime } from '../../pacote/scripts/motor.ts';
import { lerPerfil } from '../../pacote/scripts/perfil.ts';

export const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
export const PASTA_VITRINE = fileURLToPath(new URL('./', import.meta.url));

/**
 * As variações da vitrine: o estilo puro, uma marca de teste com cores e display diferentes
 * e os estilos Editorial (V02), Tech/Mono (V03) e Pop/Cor (V15). `estilo` ausente = o padrão (Dinâmico/Creator).
 */
/** `id`: um dos de `MARCAS` ou, no modo `--estilos` (V20), o id de qualquer estilo. */
export type Marca = { id: string; nome: string; perfil: string | null; estilo?: string };
export const MARCAS: readonly Marca[] = [
  { id: 'creator', nome: 'Dinâmico / Creator', perfil: null },
  { id: 'teste', nome: 'Marca de teste (perfil.md)', perfil: join(PASTA_VITRINE, 'marca-teste', 'perfil.md') },
  { id: 'editorial', nome: 'Editorial', perfil: null, estilo: 'editorial' },
  { id: 'tech-mono', nome: 'Tech / Mono', perfil: null, estilo: 'tech-mono' },
  { id: 'pop-cor', nome: 'Pop / Cor', perfil: null, estilo: 'pop-cor' },
];

/** GSAP embutido no HyperFrames do motor (nunca a CDN; spike T05). */
export function caminhoGsap(): string {
  const vendor = join(pastaRuntime(), 'hyperframes', 'node_modules', 'hyperframes', 'dist', 'vendor', 'npm');
  const versoes = existsSync(vendor) ? readdirSync(vendor).filter((d) => d.startsWith('gsap@')).sort() : [];
  const ultima = versoes.at(-1);
  if (!ultima) throw new Error(`GSAP não encontrado em ${vendor}. Instale o motor de desenvolvimento.`);
  return join(vendor, ultima, 'dist', 'gsap.min.js');
}

export function catalogo(): CatalogoMotion {
  return lerCatalogoMotion();
}

/**
 * Estilo com a marca aplicada e pilhas de fonte sem famílias do sistema
 * (`"Anton", sans-serif`): com Impact, Arial, system-ui... o compilador do
 * HyperFrames busca substitutas em fonts.googleapis.com (spike T05).
 */
export function estiloDaMarca(marca: Marca): { estilo: Estilo; css: (urlFonte: (f: FaceCss) => string) => { css: string; faces: FaceCss[] } } {
  const base = carregarEstilo(marca.estilo ?? ESTILO_PADRAO).estilo;
  const perfil = marca.perfil ? lerPerfil(marca.perfil).marca : null;
  const { estilo } = aplicarMarca(base, perfil);
  for (const f of Object.values(estilo.tokens.fontes)) f.fallback = 'sans-serif';
  return {
    estilo,
    css(urlFonte) {
      const { faces, faltando } = facesEmCache(fontesDoEstilo(estilo), pastaCacheFontes());
      if (faltando.length) {
        throw new Error(
          `Fontes fora do cache: ${faltando.map((f) => f.familia).join(', ')}. Rode \`seueditor estilo fontes ${base.id}\`${marca.perfil ? ` --perfil ${marca.perfil}` : ''}.`,
        );
      }
      let css = gerarCss(estilo, { marca: perfil, faces, urlFonte });
      // Logo embutido (data URI): o render não lê file:// e uma URL relativa numa
      // variável CSS depende de onde a var() é usada.
      if (perfil?.logo && existsSync(perfil.logo)) {
        const tipo = perfil.logo.endsWith('.svg') ? 'image/svg+xml' : 'image/png';
        const dados = readFileSync(perfil.logo).toString('base64');
        css = css.replace(/--marca-logo: [^;]+;/, `--marca-logo: url("data:${tipo};base64,${dados}");`);
      }
      return { css, faces };
    },
  };
}

/**
 * Grava em `pastaAssets` o estilo.css (fontes em `fontes/<família>/`, relativas
 * ao CSS), o gsap.min.js e o seueditor-bloco.js.
 */
export function gravarAssets(marca: Marca, pastaAssets: string): Estilo {
  mkdirSync(pastaAssets, { recursive: true });
  const { estilo, css } = estiloDaMarca(marca);
  const rel = (f: FaceCss) => `fontes/${slugFamilia(f.familia)}/${basename(f.caminho)}`;
  const r = css(rel);
  for (const f of r.faces) {
    const destino = join(pastaAssets, rel(f));
    mkdirSync(dirname(destino), { recursive: true });
    copyFileSync(f.caminho, destino);
  }
  writeFileSync(join(pastaAssets, 'estilo.css'), r.css);
  copyFileSync(caminhoGsap(), join(pastaAssets, 'gsap.min.js'));
  copyFileSync(join(PASTA_MOTION, 'seueditor-bloco.js'), join(pastaAssets, 'seueditor-bloco.js'));
  return estilo;
}

/** HTML do bloco com `__BLOCO__` trocado pelo id da instância. */
export function htmlDoBloco(bloco: BlocoMotion, instancia: string): string {
  return readFileSync(join(PASTA_MOTION, bloco.caminho, 'bloco.html'), 'utf8').replaceAll('__BLOCO__', instancia);
}

/** Valores de exemplo do catálogo no formato do HyperFrames (string_list vira uma linha por item). */
export function valoresExemplo(bloco: BlocoMotion, extra: Record<string, unknown> = {}): Record<string, unknown> {
  const v: Record<string, unknown> = {};
  for (const [id, p] of Object.entries(bloco.parametros)) {
    const x = p.exemplo;
    v[id] = Array.isArray(x) ? x.join('\n') : x;
  }
  return { ...v, ...extra };
}

/**
 * Recorte da pessoa (contrato 2.6, T15): o trecho [inicio, inicio + duracao) do
 * clipe normalizado com a máscara do rastreamento como canal alfa, em WebM VP9
 * `yuva420p` (o HyperFrames preserva o alfa; T05). Os dois vídeos são cortados
 * no mesmo ponto, então o quadro N do WebM é o quadro N do trecho. A máscara é
 * lida em faixa cheia (contrato 2.6). CRF 12: a borda do alfa sai limpa.
 */
export async function gerarPessoa(video: string, mascara: string, inicio: number, duracao: number, destino: string): Promise<void> {
  const args = [
    '-nostdin', '-v', 'error', '-y',
    '-ss', inicio.toFixed(4), '-i', video,
    '-ss', inicio.toFixed(4), '-i', mascara,
    '-t', duracao.toFixed(4),
    '-filter_complex', '[1:v]scale=in_range=full:out_range=full,format=gray[m];[0:v]format=yuv420p[v];[v][m]alphamerge,format=yuva420p[s]',
    '-map', '[s]', '-an',
    '-c:v', 'libvpx-vp9', '-pix_fmt', 'yuva420p', '-crf', '12', '-b:v', '0', '-row-mt', '1', '-deadline', 'good', '-cpu-used', '4', '-auto-alt-ref', '0',
    destino,
  ];
  const r = await executarBinario('ffmpeg', args);
  if (r.codigo !== 0) throw new Error(`ffmpeg (recorte da pessoa) falhou:\n${r.stderr}`);
}
