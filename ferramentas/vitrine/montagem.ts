// Montagem de composições do HyperFrames com os blocos de motion, usada pela
// vitrine (vitrine.ts) e pelo teste dos blocos (testes/blocos.test.ts).
// É o mínimo do que o compositor (T15) vai fazer: CSS do estilo com as fontes
// locais, GSAP do vendor do HyperFrames, ajudante e blocos com o id da instância.

import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION, type BlocoMotion, type CatalogoMotion } from '../../pacote/scripts/catalogo.ts';
import { aplicarMarca, carregarEstilo, gerarCss, ESTILO_PADRAO, type Estilo, type FaceCss } from '../../pacote/scripts/estilo.ts';
import { facesEmCache, fontesDoEstilo, pastaCacheFontes, slugFamilia } from '../../pacote/scripts/fontes.ts';
import { pastaRuntime } from '../../pacote/scripts/motor.ts';
import { lerPerfil } from '../../pacote/scripts/perfil.ts';

export const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
export const PASTA_VITRINE = fileURLToPath(new URL('./', import.meta.url));

/** As duas marcas da vitrine: o estilo puro e uma marca de teste com cores e display diferentes. */
export type Marca = { id: 'creator' | 'teste'; nome: string; perfil: string | null };
export const MARCAS: readonly Marca[] = [
  { id: 'creator', nome: 'Dinâmico / Creator', perfil: null },
  { id: 'teste', nome: 'Marca de teste (perfil.md)', perfil: join(PASTA_VITRINE, 'marca-teste', 'perfil.md') },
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
  const base = carregarEstilo(ESTILO_PADRAO).estilo;
  const perfil = marca.perfil ? lerPerfil(marca.perfil).marca : null;
  const { estilo } = aplicarMarca(base, perfil);
  for (const f of Object.values(estilo.tokens.fontes)) f.fallback = 'sans-serif';
  return {
    estilo,
    css(urlFonte) {
      const { faces, faltando } = facesEmCache(fontesDoEstilo(estilo), pastaCacheFontes());
      if (faltando.length) {
        throw new Error(
          `Fontes fora do cache: ${faltando.map((f) => f.familia).join(', ')}. Rode \`seueditor estilo fontes dinamico-creator\`${marca.perfil ? ` --perfil ${marca.perfil}` : ''}.`,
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
  const rel = (f: FaceCss) => `fontes/${slugFamilia(f.familia)}/${f.caminho.split('/').at(-1)}`;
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
