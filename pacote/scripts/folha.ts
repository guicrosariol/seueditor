// Folha de quadros (T10): um mosaico de um vídeo numa imagem só, com o
// timestamp em cada quadro e, opcionalmente, uma grade de coordenadas
// rotulada para o agente apontar posições. Serve para brutos, B-rolls e o
// render final (QA, T18).
//
// Como funciona:
//   1. `sondar()` (dimensões de exibição, HDR, duração).
//   2. Um ffmpeg decodifica o trecho e escolhe, por `select`, o primeiro quadro
//      em ou depois de cada instante t = início + k·intervalo (vale para VFR);
//      HDR vira SDR com o mesmo filtro do T06; cada quadro sai em RGB do
//      tamanho da célula num arquivo bruto temporário.
//   3. O mosaico, os rótulos (fonte bitmap de `texto-bitmap.ts`) e a grade
//      são desenhados em TS; um segundo ffmpeg codifica o PNG (stdin).
//
// `planejarFolha()` é pura (testável sem ffmpeg).

import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, extname, join, resolve } from 'node:path';
import { ErroSeuEditor, ErroUso } from './erros.ts';
import { executarBinario, pastaMotor } from './motor.ts';
import { filtroTonemap } from './normalizacao.ts';
import { pastaProjetos, pastaProntos, type Ambiente } from './pastas.ts';
import { ARQUIVO_PROJETO } from './projeto.ts';
import { sondar, type ProbeVideo } from './probe.ts';
import { criarImagem, desenharRotulo, desenharTexto, medirTexto, pintarRetangulo, type Cor, type ImagemRgb } from './texto-bitmap.ts';

export const INTERVALO_PADRAO_S = 2;
/** Folga da busca do ffmpeg antes do primeiro instante (s). */
const FOLGA_BUSCA_S = 0.5;
/** Acima disso o intervalo é aumentado (aviso `intervalo-ajustado`). */
export const MAX_QUADROS = 60;
/** Lado curto da célula de um vídeo 9:16 (240×427). Outras proporções têm a mesma área. */
export const LARGURA_CELULA_PADRAO = 240;
export const ESPACO = 6;
const FUNDO: Cor = [24, 24, 24];
const COR_GRADE: Cor = [255, 214, 0];

export type OpcoesFolha = {
  intervaloS?: number;
  grade?: boolean;
  /** Divisões do lado curto da grade (padrão 9; num print, `DIVISOES_GRADE_PRINT`). */
  divisoesGrade?: number;
  /** Lado curto da célula em px (padrão 240). */
  larguraCelula?: number;
  colunas?: number;
  inicioS?: number;
  fimS?: number;
  /** Texto do cabeçalho (padrão: nome do arquivo). */
  titulo?: string;
  /**
   * Instantes avulsos (s), no lugar de `início + k·intervalo` (T18: folhas de
   * risco). Ordenados e sem repetição; acima de `MAX_QUADROS`, ficam os primeiros.
   */
  instantes?: number[];
  /** Desenha por cima do mosaico antes de gravar (T18: caixas e safe zone). */
  anotar?: (img: ImagemRgb, plano: PlanoFolha) => void;
};

export type Grade = {
  colunas: number;
  linhas: number;
  /** Rótulos das colunas (A, B, C...) e das linhas (1, 2, 3...). */
  rotulosColunas: string[];
  rotulosLinhas: string[];
  /** Largura de uma coluna e altura de uma linha, em % do quadro. */
  colunaPct: number;
  linhaPct: number;
};

export type QuadroFolha = {
  /** Instante (s) no vídeo: o quadro é o primeiro em ou depois dele (até 1 quadro depois). */
  t: number;
  rotulo: string;
  /** Posição da célula no mosaico (px). */
  x: number;
  y: number;
};

export type PlanoFolha = {
  intervaloS: number;
  intervaloAjustado: boolean;
  inicioS: number;
  fimS: number;
  tempos: number[];
  celula: { largura: number; altura: number };
  colunas: number;
  linhas: number;
  cabecalho: number;
  largura: number;
  altura: number;
  escalaRotulo: number;
  grade: Grade | null;
  escalaGrade: number;
  /** Margem em volta de cada quadro (só com a grade): rótulos da grade e timestamp. */
  margem: { topo: number; esquerda: number; base: number };
  quadros: QuadroFolha[];
};

export type ResultadoFolha = Omit<PlanoFolha, 'tempos'> & {
  arquivo: string;
  video: { arquivo: string; duracaoS: number; largura: number; altura: number; hdr: string | null; vfr: boolean };
  /** Quadros que o vídeo realmente entregou (pode ser < tempos se o fim não tiver imagem). */
  quadrosLidos: number;
  tempoS: number;
};

const par = (n: number) => Math.max(2, 2 * Math.round(n / 2));

/** `"2s"`, `"2"`, `"1.5s"`, `"500ms"`, `"0:02"` → segundos. `null` se inválido. */
export function lerDuracao(texto: string): number | null {
  const t = texto.trim().toLowerCase().replace(',', '.');
  let m = t.match(/^(\d+(?:\.\d+)?)\s*(ms|s)?$/);
  if (m) return Number(m[1]) / (m[2] === 'ms' ? 1000 : 1);
  m = t.match(/^(\d+):(\d{1,2}(?:\.\d+)?)$/);
  if (m) return Number(m[1]) * 60 + Number(m[2]);
  return null;
}

/** `m:ss` (ou `m:ss.d` quando o instante não é inteiro; `h:mm:ss` acima de 1 h). */
export function formatarTempo(t: number, comDecimo: boolean): string {
  const d = Math.round(t * 10);
  const total = comDecimo ? d / 10 : Math.round(t);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = comDecimo ? s.toFixed(1).padStart(4, '0') : String(Math.floor(s)).padStart(2, '0');
  return h ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Letra(s) da coluna: 0 → A, 25 → Z, 26 → AA. */
export function letraColuna(i: number): string {
  let s = '';
  let n = i;
  do {
    s = String.fromCharCode(65 + (n % 26)) + s;
    n = Math.floor(n / 26) - 1;
  } while (n >= 0);
  return s;
}

/** Divisões do lado curto na grade de um print (V09): o dobro da do vídeo, para uma região pegar uma linha de texto só. */
export const DIVISOES_GRADE_PRINT = 18;

/**
 * Grade de células quase quadradas: o lado curto tem `curto` divisões (padrão 9: 9:16 → 9 colunas
 * A–I × 16 linhas). Num print, `DIVISOES_GRADE_PRINT` (a grade fina).
 */
export function planejarGrade(largura: number, altura: number, curto = 9): Grade {
  const razao = Math.max(largura, altura) / Math.min(largura, altura);
  const longo = Math.min(Math.round((curto * 26) / 9), Math.max(curto, Math.round(curto * razao)));
  const colunas = largura <= altura ? curto : longo;
  const linhas = largura <= altura ? longo : curto;
  return {
    colunas,
    linhas,
    rotulosColunas: Array.from({ length: colunas }, (_, i) => letraColuna(i)),
    rotulosLinhas: Array.from({ length: linhas }, (_, i) => String(i + 1)),
    colunaPct: 100 / colunas,
    linhaPct: 100 / linhas,
  };
}

/**
 * Região (em frações 0–1 do quadro) de uma célula da grade, ex.: `"C7"`.
 * Lança `ErroUso` se a célula não existe nessa grade.
 */
export function regiaoDaCelula(grade: Grade, celula: string): { x0: number; x1: number; y0: number; y1: number } {
  const m = celula.trim().toUpperCase().match(/^([A-Z]+)(\d+)$/);
  const c = m ? grade.rotulosColunas.indexOf(m[1]!) : -1;
  const l = m ? Number(m[2]) - 1 : -1;
  if (c < 0 || l < 0 || l >= grade.linhas) {
    throw new ErroUso('celula-invalida', `A célula "${celula}" não existe na grade ${grade.rotulosColunas[0]}–${grade.rotulosColunas.at(-1)} × 1–${grade.linhas}.`);
  }
  return { x0: c / grade.colunas, x1: (c + 1) / grade.colunas, y0: l / grade.linhas, y1: (l + 1) / grade.linhas };
}

/** Monta o plano da folha (tempos, células, layout). Pura. */
export function planejarFolha(
  video: { duracaoS: number; largura: number; altura: number },
  opcoes: OpcoesFolha = {},
): PlanoFolha {
  let inicioS = Math.max(0, opcoes.inicioS ?? 0);
  let fimS = Math.min(video.duracaoS, opcoes.fimS ?? video.duracaoS);
  if (!(fimS > inicioS)) {
    throw new ErroUso('trecho-vazio', `O trecho ${inicioS.toFixed(2)}–${fimS.toFixed(2)} s está vazio (o vídeo tem ${video.duracaoS.toFixed(2)} s).`, {
      dica: 'Confira --inicio e --fim.',
    });
  }
  const avulsos = opcoes.instantes
    ? [...new Set(opcoes.instantes.filter((t) => Number.isFinite(t) && t >= inicioS && t < fimS).map((t) => Number(t.toFixed(3))))].sort((a, b) => a - b)
    : null;
  if (avulsos && !avulsos.length) {
    throw new ErroUso('trecho-vazio', 'Nenhum dos instantes pedidos cai dentro do vídeo.', { dica: 'Confira os instantes (em segundos).' });
  }
  let intervaloS = opcoes.intervaloS ?? INTERVALO_PADRAO_S;
  if (!(intervaloS > 0)) throw new ErroUso('intervalo-invalido', 'O intervalo precisa ser maior que zero.', { dica: 'Exemplo: --intervalo 2s' });
  const span = fimS - inicioS;
  let intervaloAjustado = false;
  if (Math.ceil(span / intervaloS - 1e-9) > MAX_QUADROS) {
    intervaloS = Math.ceil((span / MAX_QUADROS) * 2) / 2;
    intervaloAjustado = true;
  }
  let tempos: number[];
  if (avulsos) {
    intervaloAjustado = avulsos.length > MAX_QUADROS;
    tempos = avulsos.slice(0, MAX_QUADROS);
    intervaloS = 0;
    // O ffmpeg decodifica só do primeiro ao último instante (mais 0,1 s).
    inicioS = tempos[0]!;
    fimS = Math.min(fimS, tempos.at(-1)! + 0.1);
  } else {
    const n0 = Math.max(1, Math.ceil(span / intervaloS - 1e-9));
    tempos = Array.from({ length: n0 }, (_, k) => Number((inicioS + k * intervaloS).toFixed(3)));
  }
  const n = tempos.length;

  const lado = opcoes.larguraCelula ?? LARGURA_CELULA_PADRAO;
  const area = lado * lado * (16 / 9);
  const cw = par(Math.sqrt((area * video.largura) / video.altura));
  const ch = par((cw * video.altura) / video.largura);
  const colunas = Math.max(1, Math.min(n, opcoes.colunas ?? Math.ceil(Math.sqrt((n * ch) / cw))));
  const linhas = Math.ceil(n / colunas);

  const escalaRotulo = Math.max(2, Math.min(4, Math.round(cw / 80)));
  const cabecalho = 7 * 2 + 4 * 2 + ESPACO;
  const grade = opcoes.grade ? planejarGrade(video.largura, video.altura, opcoes.divisoesGrade ?? 9) : null;
  const escalaGrade = grade ? Math.max(1, Math.min(3, Math.floor(Math.min(cw / grade.colunas, ch / grade.linhas) / 10))) : 0;
  // Com a grade, os rótulos dela e o timestamp ficam numa margem em volta do
  // quadro (nada cobre a imagem além das linhas finas).
  const margem = grade
    ? {
        topo: 7 * escalaGrade + 4,
        esquerda: medirTexto(grade.rotulosLinhas.at(-1)!, escalaGrade).largura + 4,
        base: 7 * escalaRotulo + 4 * escalaRotulo + 2,
      }
    : { topo: 0, esquerda: 0, base: 0 };
  const slotL = cw + margem.esquerda;
  const slotA = ch + margem.topo + margem.base;
  const largura = colunas * slotL + (colunas + 1) * ESPACO;
  const altura = cabecalho + linhas * slotA + (linhas + 1) * ESPACO;
  const comDecimo = tempos.some((t) => Math.abs(t - Math.round(t)) > 0.01);
  const quadros = tempos.map((t, k) => ({
    t,
    rotulo: formatarTempo(t, comDecimo),
    x: ESPACO + (k % colunas) * (slotL + ESPACO) + margem.esquerda,
    y: cabecalho + ESPACO + Math.floor(k / colunas) * (slotA + ESPACO) + margem.topo,
  }));
  return {
    intervaloS,
    intervaloAjustado,
    inicioS,
    fimS,
    tempos,
    celula: { largura: cw, altura: ch },
    colunas,
    linhas,
    cabecalho,
    largura,
    altura,
    escalaRotulo,
    grade,
    escalaGrade,
    margem,
    quadros,
  };
}

/** Desenha a grade e os rótulos dela sobre uma célula já copiada para o mosaico. */
function desenharGrade(img: ImagemRgb, q: QuadroFolha, plano: PlanoFolha): void {
  const g = plano.grade!;
  const { largura: cw, altura: ch } = plano.celula;
  const xs = Array.from({ length: g.colunas + 1 }, (_, i) => q.x + Math.round((i * cw) / g.colunas));
  const ys = Array.from({ length: g.linhas + 1 }, (_, i) => q.y + Math.round((i * ch) / g.linhas));
  for (const x of xs.slice(1, -1)) pintarRetangulo(img, x, q.y, 1, ch, COR_GRADE, 0.55);
  for (const y of ys.slice(1, -1)) pintarRetangulo(img, q.x, y, cw, 1, COR_GRADE, 0.55);
  const e = plano.escalaGrade;
  for (let i = 0; i < g.colunas; i++) {
    const r = g.rotulosColunas[i]!;
    const w = medirTexto(r, e).largura;
    desenharTexto(img, r, Math.round((xs[i]! + xs[i + 1]!) / 2 - w / 2), q.y - plano.margem.topo + 1, e, COR_GRADE);
  }
  for (let j = 0; j < g.linhas; j++) {
    const r = g.rotulosLinhas[j]!;
    const w = medirTexto(r, e).largura;
    desenharTexto(img, r, q.x - 2 - w, Math.round((ys[j]! + ys[j + 1]!) / 2 - (7 * e) / 2), e, COR_GRADE);
  }
}

/** Monta o mosaico em memória a partir dos quadros RGB (célula a célula). Pura. */
export function montarMosaico(plano: PlanoFolha, quadrosRgb: Uint8Array, titulo: string): ImagemRgb {
  const img = criarImagem(plano.largura, plano.altura, FUNDO);
  const { largura: cw, altura: ch } = plano.celula;
  const tamanho = cw * ch * 3;
  const lidos = Math.min(plano.quadros.length, Math.floor(quadrosRgb.length / tamanho));
  desenharRotulo(img, titulo.toUpperCase(), ESPACO, ESPACO / 2, 2, { alfaFundo: 0 });
  for (let k = 0; k < plano.quadros.length; k++) {
    const q = plano.quadros[k]!;
    if (k < lidos) {
      for (let y = 0; y < ch; y++) {
        const o = k * tamanho + y * cw * 3;
        img.dados.set(quadrosRgb.subarray(o, o + cw * 3), ((q.y + y) * img.largura + q.x) * 3);
      }
    } else {
      pintarRetangulo(img, q.x, q.y, cw, ch, [48, 48, 48]);
    }
    if (plano.grade) desenharGrade(img, q, plano);
    const c = caixaRotulo(plano, k);
    desenharRotulo(img, q.rotulo, c.x, c.y, plano.escalaRotulo);
  }
  return img;
}

/** Caixa do rótulo de tempo de um quadro no mosaico (para conferência de pixels). */
export function caixaRotulo(plano: PlanoFolha, k: number): { x: number; y: number; largura: number; altura: number; texto: { x: number; y: number } } {
  const q = plano.quadros[k]!;
  const e = plano.escalaRotulo;
  const { largura, altura } = medirTexto(q.rotulo, e);
  const x = plano.grade ? q.x : q.x + 4;
  const y = plano.grade ? q.y + plano.celula.altura + 2 : q.y + plano.celula.altura - (7 * e + 4 * e) - 4;
  return { x, y, largura: largura + 4 * e, altura: altura + 4 * e, texto: { x: x + 2 * e, y: y + 2 * e } };
}

/** Texto do cabeçalho: `NOME.MP4  60,0 S  A CADA 2 S`. */
function tituloPadrao(arquivo: string, plano: PlanoFolha, duracaoS: number): string {
  const s = (v: number) => (Number.isInteger(v) ? String(v) : v.toFixed(1).replace('.', ','));
  const trecho = plano.inicioS > 0 || plano.fimS < duracaoS - 0.01 ? `  ${formatarTempo(plano.inicioS, true)}-${formatarTempo(plano.fimS, true)}` : '';
  const grade = plano.grade ? `  GRADE ${plano.grade.rotulosColunas[0]}-${plano.grade.rotulosColunas.at(-1)} × 1-${plano.grade.linhas}` : '';
  const passo = plano.intervaloS > 0 ? `a cada ${s(plano.intervaloS)} s` : `${plano.quadros.length} instantes`;
  return `${basename(arquivo)}  ${s(Number(duracaoS.toFixed(1)))} s${plano.intervaloS > 0 ? trecho : ''}  ${passo}${grade}`;
}

/**
 * Pasta padrão da folha: `projetos/<p>/trabalho/folhas/` quando o vídeo está
 * dentro de um projeto (ou é um final `prontos/<p>-vN.mp4`); senão,
 * `<.motor>/cache/folhas/`.
 */
export function pastaPadraoFolhas(video: string, env: Ambiente = process.env): string {
  let d = dirname(resolve(video));
  for (let i = 0; i < 6; i++) {
    if (existsSync(join(d, ARQUIVO_PROJETO))) return join(d, 'trabalho', 'folhas');
    const acima = dirname(d);
    if (acima === d) break;
    d = acima;
  }
  if (dirname(resolve(video)) === resolve(pastaProntos(env))) {
    const p = basename(video, extname(video)).replace(/-v\d+$/, '');
    const pasta = join(pastaProjetos(env), p);
    if (existsSync(join(pasta, ARQUIVO_PROJETO))) return join(pasta, 'trabalho', 'folhas');
  }
  return join(pastaMotor(env), 'cache', 'folhas');
}

/** Duração tratada para uma imagem parada (um quadro). */
const DURACAO_IMAGEM_S = 0.04;

/** Gera a folha de `video` em `saida` (PNG; também aceita uma imagem parada). Devolve o plano e o que foi lido. */
export async function gerarFolha(video: string, saida: string, opcoes: OpcoesFolha = {}, probe?: ProbeVideo): Promise<ResultadoFolha> {
  const inicio = performance.now();
  const p = probe ?? (await sondar(video));
  const v = p.video;
  // V09: uma imagem parada (print) tem duração 0; vira um quadro só, para a grade apontar a `regiao`.
  const imagem = !(p.duracaoS > 0);
  const duracaoS = imagem ? DURACAO_IMAGEM_S : p.duracaoS;
  // No print, a grade é a fina (a mesma que a `regiao` da colagem usa).
  const plano = planejarFolha({ duracaoS, largura: v.largura, altura: v.altura }, imagem ? { ...opcoes, divisoesGrade: opcoes.divisoesGrade ?? DIVISOES_GRADE_PRINT } : opcoes);
  const { largura: cw, altura: ch } = plano.celula;

  const I = plano.intervaloS;
  // Primeiro quadro em ou depois de cada k·I (relativo ao início do trecho);
  // com instantes avulsos, o quadro que começa em [tᵢ, tᵢ + 1/fps).
  const passo = 1 / (v.fps > 0 ? v.fps : 30);
  // A busca (-ss antes do -i) começa uma folga ANTES do primeiro instante. Buscar no próprio
  // instante, arredondado ao milésimo (3,267 para o quadro 98 = 3,2667 s), descartava esse
  // quadro: a folha perdia a 1ª célula e todas as seguintes andavam uma casa (T24: a pessoa
  // aparecia "durante o print" e a última célula ficava cinza). O `select` usa o tempo
  // relativo à busca, então os instantes são deslocados de `desloc`.
  const busca = Math.max(0, plano.inicioS - FOLGA_BUSCA_S);
  const desloc = plano.inicioS - busca;
  const rel = (t: number) => t - plano.inicioS + desloc;
  const selecao = opcoes.instantes
    ? `select='${plano.tempos.map((t) => `between(t\\,${(rel(t) - 0.0005).toFixed(4)}\\,${(rel(t) + passo - 0.001).toFixed(4)})`).join('+')}'`
    : `select='gte(t\\,${(desloc - 0.0005).toFixed(4)})*(isnan(prev_selected_t)+gte(floor((t-${desloc.toFixed(4)}+0.0005)/${I})\\,floor((prev_selected_t-${desloc.toFixed(4)}+0.0005)/${I})+1))'`;
  const cadeia = [selecao, 'sidedata=mode=delete'];
  if (v.hdr) cadeia.push(filtroTonemap(v, v.hdr));
  const matriz = !v.hdr && !v.cor.matriz && Math.min(v.largura, v.altura) >= 720 ? ':in_color_matrix=bt709' : '';
  cadeia.push(`scale=${cw}:${ch}:flags=bicubic${matriz}`, 'setsar=1', 'format=rgb24');

  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-folha-'));
  try {
    const bruto = join(tmp, 'quadros.rgb');
    const args = ['-hide_banner', '-nostdin', '-y', '-v', 'error'];
    if (busca > 0) args.push('-ss', busca.toFixed(3));
    args.push('-i', p.arquivo, '-t', (plano.fimS - busca).toFixed(3));
    args.push('-map', `0:${v.indice}`, '-an', '-sn', '-dn', '-vf', cadeia.join(','), '-fps_mode', 'passthrough');
    args.push('-frames:v', String(plano.tempos.length), '-f', 'rawvideo', '-pix_fmt', 'rgb24', bruto);
    const r = await executarBinario('ffmpeg', args, { timeoutMs: Math.max(120_000, (plano.fimS - plano.inicioS) * 10_000) });
    if (r.codigo !== 0 || !existsSync(bruto)) {
      throw new ErroSeuEditor('falha-folha', `O ffmpeg não conseguiu extrair os quadros de "${basename(video)}".`, {
        dica: 'Confira se o arquivo abre num player. Se for um vídeo recém-exportado, espere terminar de salvar e tente de novo.',
        detalhes: { arquivo: video, ffmpeg: r.stderr.trim().slice(-1500) },
      });
    }
    const rgb = readFileSync(bruto);
    const quadrosLidos = Math.min(plano.tempos.length, Math.floor(rgb.length / (cw * ch * 3)));
    if (quadrosLidos === 0) {
      throw new ErroSeuEditor('folha-vazia', `Nenhum quadro foi lido de "${basename(video)}" no trecho pedido.`, {
        detalhes: { arquivo: video, inicioS: plano.inicioS, fimS: plano.fimS },
      });
    }
    const img = montarMosaico(plano, rgb, opcoes.titulo ?? tituloPadrao(video, plano, duracaoS));
    opcoes.anotar?.(img, plano);
    await salvarPng(img, saida);
    const { tempos: _t, ...resto } = plano;
    return {
      ...resto,
      arquivo: saida,
      video: { arquivo: p.arquivo, duracaoS: p.duracaoS, largura: v.largura, altura: v.altura, hdr: v.hdr, vfr: v.vfr },
      quadrosLidos,
      tempoS: (performance.now() - inicio) / 1000,
    };
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Codifica a imagem RGB em PNG com o ffmpeg do motor (stdin). */
export async function salvarPng(img: ImagemRgb, saida: string): Promise<void> {
  mkdirSync(dirname(saida), { recursive: true });
  const parcial = saida.replace(/\.png$/i, '') + '.parcial.png';
  const r = await executarBinario(
    'ffmpeg',
    ['-hide_banner', '-nostdin', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', `${img.largura}x${img.altura}`, '-i', 'pipe:0', '-frames:v', '1', '-f', 'image2', '-c:v', 'png', parcial],
    { entrada: Buffer.from(img.dados.buffer, img.dados.byteOffset, img.dados.byteLength), timeoutMs: 120_000 },
  );
  if (r.codigo !== 0) {
    rmSync(parcial, { force: true });
    throw new ErroSeuEditor('falha-folha', `Não consegui gravar a folha em "${saida}".`, {
      dica: 'Confira se há espaço livre no disco e se a pasta pode ser escrita.',
      detalhes: { saida, ffmpeg: r.stderr.trim().slice(-1500) },
    });
  }
  renameSync(parcial, saida);
}
