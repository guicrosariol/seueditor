// Catálogo de som sintético para os testes e as evidências do T17 (o acervo
// real do T12 ainda não foi aprovado: nada é baixado).
//
// - SFX: gerados com o `aevalsrc` do ffmpeg do motor, dois por família usada
//   no Dinâmico/Creator (pop-seco, whoosh-curto, impacto-grave, tick-sutil).
//   Cada um tem um transiente seco (ataque instantâneo) num `pico_s` conhecido;
//   o whoosh tem um sopro crescente antes do pico e um estalo nele. O loudness (maior LUFS
//   momentâneo, como pede o CATALOGO.md para sons curtos) e o pico verdadeiro
//   são medidos pelo ebur128 do mesmo ffmpeg.
// - Trilhas: as receitas de `sintese-musica.ts` (BPM e drop conhecidos),
//   analisadas por `analisarArquivo` e convertidas por `paraFaixa`, com clima,
//   energia e uma licença fictícia (CC0) só para passar no contrato.
//
// `gerarCatalogoTeste(pasta)` grava `<pasta>/catalogo.json`, `sfx/*.wav` e
// `faixas/*.wav` e devolve o caminho do catálogo, já validado.

import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { validarCatalogoSom, type CatalogoSom, type Clima, type Faixa, type FamiliaSfx, type Sfx } from '../pacote/scripts/catalogo.ts';
import { executarBinario } from '../pacote/scripts/motor.ts';
import { analisarArquivo, interpretarEbur128, paraFaixa } from '../pacote/scripts/musica.ts';
import { escreverWav, sintetizar, type Receita } from './sintese-musica.ts';

export type ReceitaSfx = { id: string; familia: FamiliaSfx; duracaoS: number; picoS: number; expr: string };

/** `PK` no texto da expressão vira o pico; `t` é o tempo do aevalsrc. */
const pop = (f: number) => `if(gte(t,PK),(0.75*cos(2*PI*${f}*(t-PK))*exp(-(t-PK)*45)+0.35*(2*random(0)-1)*exp(-(t-PK)*400)),0)`;
const whoosh = (f: number) =>
  `if(lt(t,PK),0.22*(2*random(0)-1)*pow(t/PK,3),(0.45*cos(2*PI*${f}*(t-PK))+0.3*(2*random(0)-1))*exp(-(t-PK)*30)+0.5*(2*random(0)-1)*exp(-(t-PK)*350))`;
const impacto = (f: number) =>
  `if(gte(t,PK),(0.85*cos(2*PI*(${f}*(t-PK)+10*(1-exp(-12*(t-PK)))))*exp(-(t-PK)*7)+0.45*(2*random(0)-1)*exp(-(t-PK)*160)),0)`;
const tick = (f: number) => `if(gte(t,PK),0.6*cos(2*PI*${f}*(t-PK))*exp(-(t-PK)*160),0)`;

export const RECEITAS_SFX: ReceitaSfx[] = [
  { id: 'teste-pop-seco-01', familia: 'pop-seco', duracaoS: 0.25, picoS: 0.02, expr: pop(720) },
  { id: 'teste-pop-seco-02', familia: 'pop-seco', duracaoS: 0.3, picoS: 0.03, expr: pop(910) },
  { id: 'teste-whoosh-curto-01', familia: 'whoosh-curto', duracaoS: 0.45, picoS: 0.3, expr: whoosh(1800) },
  { id: 'teste-whoosh-curto-02', familia: 'whoosh-curto', duracaoS: 0.4, picoS: 0.22, expr: whoosh(2300) },
  { id: 'teste-impacto-grave-01', familia: 'impacto-grave', duracaoS: 0.6, picoS: 0.01, expr: impacto(52) },
  { id: 'teste-impacto-grave-02', familia: 'impacto-grave', duracaoS: 0.7, picoS: 0.015, expr: impacto(61) },
  { id: 'teste-tick-sutil-01', familia: 'tick-sutil', duracaoS: 0.08, picoS: 0.005, expr: tick(3500) },
  { id: 'teste-tick-sutil-02', familia: 'tick-sutil', duracaoS: 0.1, picoS: 0.008, expr: tick(4200) },
];

export type ReceitaFaixa = Receita & { clima: Clima[]; energia: 1 | 2 | 3 | 4 | 5 };

/** Trilhas curtas (testes): ~30 s. */
export const FAIXAS_CURTAS: ReceitaFaixa[] = [
  { nome: 'teste-quatro-128', bpm: 128, duracaoS: 30, dropS: 15, ritmo: 'quatro', semente: 4, clima: ['energetico', 'pulso-forte'], energia: 4 },
  { nome: 'teste-calmo', bpm: 0, duracaoS: 24, dropS: 10, ritmo: 'sem-bateria', semente: 6, clima: ['calmo'], energia: 1 },
];
/** Trilhas longas (evidências nos projetos reais): ~2 min. */
export const FAIXAS_LONGAS: ReceitaFaixa[] = [
  { nome: 'teste-pulso-124-longa', bpm: 124, duracaoS: 118, dropS: 23.2, ritmo: 'reto', subidaS: 4, semente: 11, clima: ['energetico', 'moderno'], energia: 4 },
];

const LICENCA = { id: 'CC0-1.0', nome: 'Creative Commons Zero v1.0 Universal (faixa sintética de teste)', url: 'https://creativecommons.org/publicdomain/zero/1.0/', redistribuicao_permitida: true as const, atribuicao: null };
const ANALISE = { analisador: 'testes/sintese-sfx.ts', versao: '0.1.0', gerado_em: '2026-12-05T00:00:00Z' };

async function ffmpeg(args: string[]): Promise<string> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args], { timeoutMs: 60_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou (${args.join(' ')}):\n${r.stderr.slice(-1500)}`);
  return r.stderr;
}

/** Gera um SFX e mede o loudness (maior momentâneo, com o som completado com silêncio até 1 s) e o pico verdadeiro. */
export async function gerarSfx(r: ReceitaSfx, pasta: string): Promise<Sfx> {
  const arq = join(pasta, `${r.id}.wav`);
  const expr = r.expr.replaceAll('PK', String(r.picoS));
  await ffmpeg(['-f', 'lavfi', '-i', `aevalsrc=exprs='${expr}':s=48000:d=${r.duracaoS}`, '-ac', '2', '-c:a', 'pcm_s16le', arq]);
  const eb = interpretarEbur128(await ffmpeg(['-i', arq, '-af', 'apad=whole_dur=1,ebur128=peak=true', '-f', 'null', '-']));
  const maxM = Math.max(...eb.momentaneo.map(([, m]) => m));
  return {
    id: r.id,
    familia: r.familia,
    arquivo: `sfx/${r.id}.wav`,
    duracao_s: r.duracaoS,
    pico_s: r.picoS,
    loudness: { integrado_lufs: Number(maxM.toFixed(1)), pico_dbtp: Number((eb.picoDbtp ?? -70).toFixed(1)) },
    licenca: LICENCA,
    fonte: 'https://exemplo.invalid/seueditor/sfx-sintetico',
    notas: 'SFX sintético de teste (T17).',
    analise: ANALISE,
  };
}

export async function gerarFaixa(r: ReceitaFaixa, pasta: string): Promise<Faixa> {
  const arq = join(pasta, `${r.nome}.wav`);
  if (!existsSync(arq)) escreverWav(arq, sintetizar(r));
  const a = await analisarArquivo(arq);
  return paraFaixa(a, {
    id: r.nome,
    titulo: `${r.nome} (sintética)`,
    artista: 'Seu Editor (teste)',
    arquivo: `faixas/${r.nome}.wav`,
    origem: 'acervo',
    clima: r.clima,
    energia: r.energia,
    licenca: LICENCA,
    fonte: 'https://exemplo.invalid/seueditor/faixa-sintetica',
    notas: `Faixa sintética de teste (T17): ${r.bpm || 'sem'} BPM, drop em ${r.dropS} s.`,
  });
}

/** Grava o catálogo sintético em `pasta` e devolve o caminho do `catalogo.json`. */
export async function gerarCatalogoTeste(pasta: string, opcoes: { faixas?: readonly ReceitaFaixa[]; sfx?: readonly ReceitaSfx[] } = {}): Promise<string> {
  mkdirSync(join(pasta, 'sfx'), { recursive: true });
  mkdirSync(join(pasta, 'faixas'), { recursive: true });
  const sfx: Sfx[] = [];
  for (const r of opcoes.sfx ?? RECEITAS_SFX) sfx.push(await gerarSfx(r, join(pasta, 'sfx')));
  const faixas: Faixa[] = [];
  for (const r of opcoes.faixas ?? FAIXAS_CURTAS) faixas.push(await gerarFaixa(r, join(pasta, 'faixas')));
  const cat: CatalogoSom = { versao: 1, descricao: 'Catálogo SINTÉTICO de teste do T17 (não é o acervo).', faixas, sfx };
  const problemas = validarCatalogoSom(cat, { pasta });
  if (problemas.length) throw new Error(`Catálogo de teste inválido:\n${problemas.map((p) => p.mensagem).join('\n')}`);
  const arq = join(pasta, 'catalogo.json');
  writeFileSync(arq, JSON.stringify(cat, null, 2) + '\n');
  return arq;
}
