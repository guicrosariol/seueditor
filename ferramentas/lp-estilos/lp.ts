// Vídeos de demonstração dos estilos para a landing page.
//
// Um único vídeo bruto (corpus v13/3-errado-certo-marca, IMG_8465) serve de
// "fundo" para todos os estilos. A fala real não entra no vídeo final: cada
// estilo tem um roteiro próprio (roteiros/<estilo>.json) cujas frases ocupam
// os mesmos trechos em que a boca mexe na gravação. A transcrição do projeto
// é trocada por esse roteiro (com os tempos das frases reais) e o resto do
// fluxo é o do Seu Editor de verdade: cortes, plano, compor, QA e renderizar.
// No fim, o áudio sai do MP4.
//
// Uso (na raiz do repositório):
//   node ferramentas/lp-estilos/lp.ts preparar <estilo>   projeto + transcrição do roteiro + cortes
//   node ferramentas/lp-estilos/lp.ts plano <estilo>      decupagem.json a partir do roteiro + compor
//   node ferramentas/lp-estilos/lp.ts mudo <estilo>       copia o MP4 final sem áudio para a saída
//
// Pasta de trabalho: testes/saidas/lp-estilos (SEUEDITOR_PASTA). O projeto
// base (2026-12-09-lp-estilos) já está normalizado, transcrito e rastreado.

import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const RAIZ = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');
const SE = join(RAIZ, 'testes', 'saidas', 'lp-estilos');
const MOTOR = join(RAIZ, 'testes', 'saidas', '.motor');
const BASE = join(SE, 'projetos', '2026-12-09-lp-estilos');
const ROTEIROS = join(RAIZ, 'ferramentas', 'lp-estilos', 'roteiros');
const SAIDA = join(SE, 'mudos');

/**
 * Trechos de fala da gravação (tempo do bruto), na ordem. O 15º é a primeira
 * tentativa de uma frase regravada: recebe o mesmo texto do 16º e o
 * `cortes sugerir` o marca como retake, como num vídeo de verdade.
 */
const TRECHOS: [number, number][] = [
  [0.0, 3.01], [3.02, 4.58], [5.03, 6.92], [6.92, 8.48], [8.62, 9.82], [9.82, 11.43],
  [13.14, 14.52], [14.62, 16.12], [16.12, 16.86], [16.86, 17.62], [17.62, 18.26],
  [18.26, 19.16], [19.16, 20.26], [20.26, 22.56],
  [22.56, 24.74], // retake (cópia da frase seguinte)
  [24.74, 27.78], [28.18, 28.97], [28.98, 29.58], [29.58, 31.42], [31.82, 33.17],
  [33.97, 34.51], [35.2, 35.7], [35.7, 36.64], [36.64, 38.64], [38.8, 39.52],
];
const RETAKE = 14;
/** Número de frases do roteiro (os trechos menos o retake). */
export const FRASES = TRECHOS.length - 1;

type Roteiro = {
  estilo: string;
  titulo: string;
  falas: string[];
  [k: string]: unknown;
};

function lerRoteiro(estilo: string): Roteiro {
  const r = JSON.parse(readFileSync(join(ROTEIROS, `${estilo}.json`), 'utf8')) as Roteiro;
  if (r.falas.length !== FRASES) throw new Error(`${estilo}: o roteiro tem ${r.falas.length} falas; precisa de ${FRASES}`);
  return r;
}

function nomeProjeto(estilo: string): string {
  return `lp-${estilo}`;
}

function cli(args: string[]): any {
  const saida = execFileSync(process.execPath, [join(RAIZ, 'pacote', 'scripts', 'seueditor.ts'), ...args, '--json'], {
    env: { ...process.env, SEUEDITOR_MOTOR: MOTOR, SEUEDITOR_PASTA: SE },
    maxBuffer: 256 * 1024 * 1024,
    encoding: 'utf8',
  });
  const linha = saida.trim().split('\n').filter((l) => l.startsWith('{')).pop() ?? '{}';
  const j = JSON.parse(linha);
  if (!j.ok) {
    console.error(JSON.stringify(j.erros, null, 2));
    throw new Error(`${args[0]} falhou`);
  }
  for (const a of j.avisos ?? []) console.warn(`  aviso ${a.codigo}: ${a.mensagem}`);
  return j.dados;
}

type Palavra = { texto: string; inicio: number; fim: number; confianca: number; segmento: number };

/** Distribui as palavras de cada frase pelo tempo falado do trecho (sem os silêncios), pelo tamanho de cada palavra. */
function palavrasDoRoteiro(falas: string[], silencios: { inicio: number; fim: number }[]) {
  const textos: string[] = [...falas.slice(0, RETAKE), falas[RETAKE]!, ...falas.slice(RETAKE)];
  const palavras: Palavra[] = [];
  const segmentos: { inicio: number; fim: number; texto: string; palavras: [number, number] }[] = [];
  textos.forEach((texto, s) => {
    const [ini, fim] = TRECHOS[s]!;
    // Intervalos falados: o trecho menos os silêncios.
    let falados: [number, number][] = [[ini, fim]];
    for (const sil of silencios) {
      falados = falados.flatMap(([a, b]): [number, number][] => {
        if (sil.fim <= a || sil.inicio >= b) return [[a, b]];
        const r: [number, number][] = [];
        if (sil.inicio - a > 0.05) r.push([a, sil.inicio]);
        if (b - sil.fim > 0.05) r.push([sil.fim, b]);
        return r;
      });
    }
    if (!falados.length) falados = [[ini, fim]];
    const total = falados.reduce((t, [a, b]) => t + (b - a), 0);
    const tokens = texto.split(/\s+/).filter(Boolean);
    const pesos = tokens.map((t) => t.replace(/[^\p{L}\p{N}]/gu, '').length + 2);
    const soma = pesos.reduce((a, b) => a + b, 0);
    // Posição falada → tempo real.
    const tempo = (x: number) => {
      let resta = x;
      for (const [a, b] of falados) {
        if (resta <= b - a + 1e-9) return a + resta;
        resta -= b - a;
      }
      return falados[falados.length - 1]![1];
    };
    const primeira = palavras.length;
    let acc = 0;
    tokens.forEach((t, i) => {
      const a = tempo((acc / soma) * total);
      acc += pesos[i]!;
      const b = tempo((acc / soma) * total);
      palavras.push({ texto: t, inicio: +a.toFixed(3), fim: +Math.max(a + 0.08, b - 0.02).toFixed(3), confianca: 0.95, segmento: s });
    });
    segmentos.push({ inicio: ini, fim, texto, palavras: [primeira, palavras.length - 1] });
  });
  return { palavras, segmentos };
}

function preparar(estilo: string) {
  const roteiro = lerRoteiro(estilo);
  const nome = nomeProjeto(estilo);
  const pasta = join(SE, 'projetos', nome);
  rmSync(pasta, { recursive: true, force: true });
  mkdirSync(pasta, { recursive: true });
  for (const sub of ['normalizados', 'rastreamento', 'transcricoes', 'trabalho/rastreamento', 'trabalho/transcricao']) mkdirSync(join(pasta, sub), { recursive: true });
  // Arquivos grandes por link; o resto, cópia.
  for (const rel of ['normalizados/clipe-01.mp4', 'rastreamento/clipe-01.mascara.mp4', 'trabalho/transcricao/clipe-01.wav'])
    symlinkSync(join(BASE, rel), join(pasta, rel));
  for (const rel of ['rastreamento/clipe-01.rosto.json', 'trabalho/rastreamento/clipe-01.bruto.json', 'trabalho/gravacao.json'])
    copyFileSync(join(BASE, rel), join(pasta, rel));
  const projeto = JSON.parse(readFileSync(join(BASE, 'projeto.json'), 'utf8'));
  Object.assign(projeto, { nome, slug: nome, pasta: nome });
  writeFileSync(join(pasta, 'projeto.json'), JSON.stringify(projeto, null, 2) + '\n');

  const base = JSON.parse(readFileSync(join(BASE, 'transcricoes', 'clipe-01.json'), 'utf8'));
  const { palavras, segmentos } = palavrasDoRoteiro(roteiro.falas, base.silencios);
  const transcricao = { ...base, realinhado: false, realinhamento: undefined, palavras, segmentos, geradoEm: new Date().toISOString() };
  writeFileSync(join(pasta, 'transcricoes', 'clipe-01.json'), JSON.stringify(transcricao, null, 2) + '\n');
  const indice = JSON.parse(readFileSync(join(BASE, 'transcricao.json'), 'utf8'));
  indice.projeto = nome;
  indice.clipes[0].palavras = palavras.length;
  indice.clipes[0].texto = palavras.map((p) => p.texto).join(' ');
  writeFileSync(join(pasta, 'transcricao.json'), JSON.stringify(indice, null, 2) + '\n');

  const sug = cli(['cortes', 'sugerir', '--projeto', nome, '--estilo', estilo, '--sem-aprendizado']);
  const cortes = JSON.parse(readFileSync(join(pasta, 'cortes.json'), 'utf8'));
  const pendentes = (cortes.candidatos ?? []).filter((c: any) => c.semantico && !c.decisao);
  if (pendentes.length) {
    const decisoes = pendentes.map((c: any) => ({
      candidato: c.id,
      acao: c.tipo === 'pausa-dramatica' ? 'manter' : 'cortar',
      motivo: c.tipo === 'retake' ? 'fica a última tentativa' : 'arrasta o ritmo',
    }));
    const arq = join(pasta, 'trabalho', 'decisoes.json');
    writeFileSync(arq, JSON.stringify(decisoes, null, 2));
    cli(['cortes', 'decidir', '--projeto', nome, '--arquivo', arq]);
  }
  const tl = cli(['cortes', 'timeline', '--projeto', nome]);
  console.log(`${nome}: ${palavras.length} palavras, ${(sug?.candidatos?.length ?? 0)} candidatos, duração editada ${tl?.duracaoS ?? '?'} s`);
}

/** Frases do roteiro no tempo editado: [inicio, fim] de cada fala (pela primeira e última palavra que ficou). */
function frasesEditadas(estilo: string): { inicio: number; fim: number; texto: string }[] {
  const roteiro = lerRoteiro(estilo);
  const pasta = join(SE, 'projetos', nomeProjeto(estilo));
  const tl = JSON.parse(readFileSync(join(pasta, 'timeline.json'), 'utf8'));
  const pals: { texto: string; inicio: number; fim: number }[] = tl.transcricao.palavras;
  const frases: { inicio: number; fim: number; texto: string }[] = [];
  let k = 0;
  for (const fala of roteiro.falas) {
    const n = fala.split(/\s+/).filter(Boolean).length;
    const ps = pals.slice(k, k + n);
    k += n;
    if (ps.length !== n || ps.map((p) => p.texto).join(' ') !== fala.split(/\s+/).filter(Boolean).join(' '))
      throw new Error(`${estilo}: a timeline não bate com o roteiro em "${fala}" (veio "${ps.map((p) => p.texto).join(' ')}")`);
    frases.push({ inicio: ps[0]!.inicio, fim: ps[ps.length - 1]!.fim, texto: fala });
  }
  return frases;
}

/** Troca `de`/`ate` (números das falas, a partir de 1) por `inicio`/`fim` no tempo editado e preenche a `fala`. */
function resolverTempos(no: unknown, frases: { inicio: number; fim: number; texto: string }[], duracao: number): unknown {
  if (Array.isArray(no)) return no.map((x) => resolverTempos(x, frases, duracao));
  if (!no || typeof no !== 'object') return no;
  const o: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(no)) o[k] = resolverTempos(v, frases, duracao);
  if (typeof o.de === 'number') {
    const de = o.de as number;
    const ate = (typeof o.ate === 'number' ? o.ate : de) as number;
    const a = frases[de - 1];
    const b = frases[ate - 1];
    if (!a || !b) throw new Error(`fala ${de}..${ate} não existe`);
    const antes = typeof o.antes === 'number' ? (o.antes as number) : 0.05;
    const depois = typeof o.depois === 'number' ? (o.depois as number) : 0.15;
    const inicio = Math.max(0, a.inicio - antes);
    const fim = Math.min(duracao, (typeof o.dura === 'number' ? inicio + (o.dura as number) : b.fim + depois));
    const r: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(o)) {
      if (['de', 'ate', 'antes', 'depois', 'dura'].includes(k)) continue;
      r[k] = v;
      if (k === 'id' || k === 'look' || k === 'layout' || k === 'ancora' || k === 'tom') {
        r.inicio = +inicio.toFixed(3);
        r.fim = +fim.toFixed(3);
      }
    }
    r.inicio = +inicio.toFixed(3);
    r.fim = +fim.toFixed(3);
    // Eventos, looks e trechos de layout levam a frase; legenda e arco não aceitam o campo.
    if (o.fala === undefined && ('id' in o || 'look' in o || 'layout' in o))
      r.fala = frases.slice(de - 1, ate).map((f) => f.texto).join(' ');
    return r;
  }
  return o;
}

function plano(estilo: string) {
  const roteiro = lerRoteiro(estilo);
  const nome = nomeProjeto(estilo);
  const pasta = join(SE, 'projetos', nome);
  const tl = JSON.parse(readFileSync(join(pasta, 'timeline.json'), 'utf8'));
  const duracao = tl.duracaoS ?? tl.duracao ?? 999;
  const frases = frasesEditadas(estilo);
  const { falas: _f, titulo: _t, estilo: _e, $comentario: _c, ...resto } = roteiro as any;
  const decupagem: any = { versao: 1, projeto: nome, estilo, ...(resolverTempos(resto, frases, duracao) as object) };
  // Um bloco gráfico sai antes de o próximo entrar (sem isso, a saída de um cruza a entrada do outro).
  const FOLGA = 0.25;
  const graficos = (decupagem.eventos ?? [])
    .filter((e: any) => !['overlay_ambiente', 'enquadramento', 'transicao'].includes(e.tipo_momento))
    // Assinatura e carimbo moram acima da legenda, fora do caminho dos outros blocos.
    .filter((e: any) => !/^(assinatura-|carimbo-medico)/.test(e.bloco ?? ''))
    .sort((a: any, b: any) => a.inicio - b.inicio);
  for (let i = 0; i + 1 < graficos.length; i++) {
    const [a, b] = [graficos[i], graficos[i + 1]];
    if (b.inicio < a.fim + FOLGA) a.fim = +Math.max(a.inicio + 0.6, b.inicio - FOLGA).toFixed(3);
  }
  // `{t:N}` num parâmetro: segundos da fala N contados do início do bloco (etapas, riscos, marcas).
  for (const ev of decupagem.eventos ?? []) {
    const trocar = (v: unknown): unknown =>
      typeof v === 'string'
        ? v.replace(/\{t:(\d+)\}/g, (_m, n) => Math.max(0, frases[Number(n) - 1]!.inicio - ev.inicio).toFixed(1))
        : Array.isArray(v) ? v.map(trocar) : v;
    for (const k of Object.keys(ev.parametros ?? {})) {
      ev.parametros[k] = trocar(ev.parametros[k]);
      // riscar_em usa vírgula decimal ("0,8 1,6").
      if (k === 'riscar_em' && typeof ev.parametros[k] === 'string') ev.parametros[k] = ev.parametros[k].replace(/\./g, ',');
    }
  }
  writeFileSync(join(pasta, 'decupagem.json'), JSON.stringify(decupagem, null, 2) + '\n');
  writeFileSync(join(pasta, 'trabalho', 'frases.json'), JSON.stringify(frases, null, 2) + '\n');
  const r = cli(['compor', nome, '--sem-aprendizado', '--sem-perfil']);
  console.log(`${nome}: composto (${r?.composicao ?? r?.pasta ?? 'ok'})`);
}

function mudo(estilo: string) {
  const nome = nomeProjeto(estilo);
  const prontos = join(SE, 'prontos');
  const versoes = readdirSync(prontos).filter((f) => f.startsWith(`${nome}-v`) && f.endsWith('.mp4')).sort((a, b) => parseInt(a.slice(nome.length + 2)) - parseInt(b.slice(nome.length + 2)));
  const ultimo = versoes.pop();
  if (!ultimo) throw new Error(`${nome}: nenhum MP4 em prontos/`);
  mkdirSync(SAIDA, { recursive: true });
  const ffmpeg = join(MOTOR, 'runtime', 'ffmpeg', 'ffmpeg');
  const bin = existsSync(ffmpeg) ? ffmpeg : join(MOTOR, 'runtime', 'bin', 'ffmpeg');
  const destino = join(SAIDA, `${estilo}.mp4`);
  execFileSync(bin, ['-y', '-v', 'error', '-i', join(prontos, ultimo), '-map', '0:v:0', '-c', 'copy', '-an', '-movflags', '+faststart', destino]);
  console.log(`${destino} (de ${ultimo})`);
}

/** Mixa (o áudio sai depois, mas o compor espera a mixagem), compõe de novo, confere e renderiza. */
function final(estilo: string) {
  const nome = nomeProjeto(estilo);
  cli(['mixar', nome, '--sem-aprendizado']);
  cli(['compor', nome, '--sem-aprendizado', '--sem-perfil']);
  try {
    const qa = cli(['qa', nome, '--sem-folhas']);
    const falhas = (qa?.itens ?? qa?.verificacoes ?? []).filter((i: any) => i.estado === 'falha');
    console.log(`${nome}: QA ${qa?.aprovado ? 'aprovado' : 'reprovado'}${falhas.length ? ': ' + falhas.map((f: any) => `${f.camada}/${f.id}`).join(', ') : ''}`);
  } catch (e) {
    console.log(`${nome}: QA não rodou (${(e as Error).message})`);
  }
  cli(['renderizar', nome]);
  mudo(estilo);
}

/** Versão leve para a landing page (720×1280, sem áudio) e o pôster, em ../landing-page/public/videos/estilos. */
function web(estilo: string) {
  const destino = resolve(RAIZ, '..', 'landing-page', 'public', 'videos', 'estilos');
  mkdirSync(destino, { recursive: true });
  const ffmpeg = join(MOTOR, 'runtime', 'ffmpeg', 'ffmpeg');
  const bin = existsSync(ffmpeg) ? ffmpeg : join(MOTOR, 'runtime', 'bin', 'ffmpeg');
  const origem = join(SAIDA, `${estilo}.mp4`);
  execFileSync(bin, ['-y', '-v', 'error', '-i', origem, '-an', '-vf', 'scale=720:1280:flags=lanczos', '-c:v', 'libx264', '-preset', 'slow', '-crf', '29', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', join(destino, `${estilo}.mp4`)]);
  execFileSync(bin, ['-y', '-v', 'error', '-ss', '1.5', '-i', origem, '-frames:v', '1', '-vf', 'scale=540:960', '-q:v', '4', join(destino, `${estilo}.jpg`)]);
  console.log(join(destino, `${estilo}.mp4`));
}

const [acao, ...estilos] = process.argv.slice(2);
const acoes: Record<string, (e: string) => void> = { preparar, plano, mudo, final, web };
const fazer = acao ? acoes[acao] : undefined;
if (!fazer || !estilos.length) {
  console.error('uso: node ferramentas/lp-estilos/lp.ts preparar|plano|final|mudo|web <estilo> [...]');
  process.exit(2);
}
for (const e of estilos) fazer(e);
