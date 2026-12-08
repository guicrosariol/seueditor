// QA de acabamento da vitrine (correção visual dos 14 estilos): roda, sobre as composições da
// vitrine (`<pasta>/**/comp-<estilo>/index.html`), a medição do QA do produto (caixas e textos no
// Chrome do motor) e as regras de `pacote/scripts/qa-acabamento.ts` (credencial no rosto, texto no
// topo, tamanho mínimo, contraste sem sombra, palavra solta da legenda), mais a regra `rosto` geral
// e as sombras de cada estilo. Grava `<pasta>/qa-vitrine.json` e sai com código 1 se houver falha.
//
// Uso (na raiz do repositório, com o motor de desenvolvimento):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/vitrine/qa-vitrine.ts --pasta testes/saidas/integracao/vitrine [--estilos a,b] [--passo 3]

import { existsSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, join, relative, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { analisarContrasteTexto, analisarLegendaSolta, analisarRostoCredencial, analisarSombrasEstilo, analisarTamanhoTexto, analisarTextoForaDaCaixa, analisarTextoNoTopo, type FundoVideo, type TextoMedido } from '../../pacote/scripts/qa-acabamento.ts';
import { analisarVisual, percentilCinza, safeEfetiva, type ItemQa } from '../../pacote/scripts/qa.ts';
import { ALTURA_FUNDO, FPS_QA, jsonDoIndex, LARGURA_FUNDO, medirComposicao, medirTextos, quadrosCinza } from '../../pacote/scripts/qa-medicao.ts';
import { amostraEm, type ArquivoRosto } from '../../pacote/scripts/rastreamento.ts';
import { estiloDaMarca, MARCAS, RAIZ } from './montagem.ts';
import { lerCatalogoMotion } from '../../pacote/scripts/catalogo.ts';

const { values } = parseArgs({ options: { pasta: { type: 'string' }, estilos: { type: 'string' }, passo: { type: 'string' } } });
const pasta = resolve(RAIZ, values.pasta ?? 'testes/saidas/integracao/vitrine');
const so = values.estilos ? new Set(values.estilos.split(',')) : null;
const passo = Number(values.passo ?? 3);

function comps(dir: string): string[] {
  const out: string[] = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (!statSync(p).isDirectory()) continue;
    if (n.startsWith('comp-') && existsSync(join(p, 'index.html'))) out.push(p);
    else if (!n.startsWith('comp-') && n !== 'provas' && n !== 'folhas') out.push(...comps(p));
  }
  return out.sort();
}

/** Clipes do vídeo base (data-start, data-duration, data-media-start). */
function clipesBase(index: string): { ini: number; fim: number; midia: number; src: string }[] {
  return [...index.matchAll(/<video[^>]*class="clip base"[^>]*>/g)]
    .map((m) => m[0])
    .filter((v) => /src="assets\/base\.mp4"/.test(v))
    .map((v) => {
      const at = (n: string) => Number(new RegExp(`${n}="([^"]+)"`).exec(v)?.[1] ?? 'NaN');
      const ini = at('data-start');
      return { ini, fim: ini + at('data-duration'), midia: at('data-media-start'), src: 'assets/base.mp4' };
    })
    .filter((c) => c.fim > c.ini);
}

const TRANSICOES = new Set(lerCatalogoMotion().blocos.filter((b) => b.funcao === 'transicao').map((b) => b.id));
const resultado: Record<string, { comp: string; itens: ItemQa[]; falhas: number }> = {};
let falhasTotal = 0;
for (const comp of comps(pasta)) {
  const estiloId = basename(comp).replace(/^comp-/, '');
  if (so && !so.has(estiloId)) continue;
  const index = readFileSync(join(comp, 'index.html'), 'utf8');
  const dur = Number(/<div id="main"[^>]*data-duration="([^"]+)"/.exec(index)?.[1] ?? '0');
  const quadros = Math.round(dur * FPS_QA);
  const rosto = jsonDoIndex<ArquivoRosto>(index, 'seueditor-rosto');
  const zonasEm = (t: number) => {
    if (!rosto) return null;
    const a = amostraEm(rosto, t);
    return a && a.detectado ? a.zonas : null;
  };
  let estilo: ReturnType<typeof estiloDaMarca>['estilo'] | null = null;
  try {
    estilo = estiloDaMarca(MARCAS.find((m) => m.id === estiloId) ?? { id: estiloId, nome: estiloId, perfil: null, estilo: estiloId }).estilo;
  } catch {
    estilo = null;
  }
  const safe = safeEfetiva(estilo?.tokens.safe_area);
  const t0 = Date.now();
  const medicao = await medirComposicao(comp, join(comp, '..', `.qa-${estiloId}`), { quadros, passo });
  const textos: TextoMedido[] = await medirTextos(comp, join(comp, '..', `.qa-${estiloId}-textos`), { quadros, passo });
  // Fundo do vídeo sob cada texto: o quadro do base.mp4 do clipe ativo.
  const base = join(comp, 'assets', 'base.mp4');
  const clipes = clipesBase(index);
  const qFonte = (q: number) => {
    const t = q / FPS_QA;
    const c = [...clipes].reverse().find((x) => t >= x.ini - 1e-6 && t < x.fim - 1e-6) ?? clipes[clipes.length - 1];
    return c ? Math.round((c.midia + (t - c.ini)) * FPS_QA) : null;
  };
  const pedidos = [...new Set(textos.filter((t) => t.fundos.some((f) => f.tipo === 'video')).map((t) => qFonte(t.q)).filter((x): x is number => x !== null))];
  const cinzas = pedidos.length && existsSync(base) ? await quadrosCinza(realpathSync(base), pedidos) : new Map<number, Uint8Array>();
  const fundoVideo: FundoVideo = (q, caixa) => {
    const qf = qFonte(q);
    const img = qf === null ? undefined : cinzas.get(qf);
    if (!img) return null;
    const p10 = percentilCinza(img, LARGURA_FUNDO, ALTURA_FUNDO, caixa, 0.1);
    const p90 = percentilCinza(img, LARGURA_FUNDO, ALTURA_FUNDO, caixa, 0.9);
    return p10 === null || p90 === null ? null : { p10, p90 };
  };
  const itens: ItemQa[] = [
    ...analisarVisual({ medicao, fps: FPS_QA, zonasEm, safe, entradaMs: estilo?.movimento.duracoes_ms.entrada }).filter((i) => i.regra === 'rosto'),
    ...analisarRostoCredencial(medicao, FPS_QA, zonasEm),
    ...analisarTextoNoTopo(textos, FPS_QA, safe, TRANSICOES),
    ...analisarTextoForaDaCaixa(textos, FPS_QA),
    ...analisarTamanhoTexto(textos, FPS_QA),
    ...analisarContrasteTexto(textos, FPS_QA, fundoVideo),
    ...analisarLegendaSolta(textos, FPS_QA),
    ...(estilo ? analisarSombrasEstilo(estilo) : []),
  ];
  const falhas = itens.filter((i) => i.estado === 'falha');
  falhasTotal += falhas.length;
  resultado[estiloId] = { comp: relative(RAIZ, comp), itens, falhas: falhas.length };
  const porRegra = new Map<string, number>();
  for (const f of falhas) porRegra.set(f.regra, (porRegra.get(f.regra) ?? 0) + 1);
  console.log(`${estiloId}: ${falhas.length} falha(s) ${[...porRegra].map(([r, n]) => `${r}=${n}`).join(' ')} (${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  for (const f of falhas) console.log(`  - [${f.regra}] ${f.mensagem}`);
}
writeFileSync(join(pasta, 'qa-vitrine.json'), JSON.stringify(resultado, null, 2));
console.log(`Total: ${falhasTotal} falha(s). Relatório: ${relative(RAIZ, join(pasta, 'qa-vitrine.json'))}`);
process.exitCode = falhasTotal ? 1 : 0;
