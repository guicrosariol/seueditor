// Conferência da gravação (V14): depois de `normalizar` e `rastrear`, mede o
// que a edição não resolve e que o criador pode melhorar na próxima gravação.
//
//   - fundo que confunde a máscara: pedaços soltos da máscara fora da pessoa
//     (outra pessoa ou objeto "virando gente"), máscara tremendo de um quadro
//     para o outro, muita borda incerta;
//   - rosto cortado ou fora do quadro: a caixa do rosto encosta na borda, o
//     alto da cabeça sai do quadro, ou o rosto some em boa parte do vídeo;
//   - pouca luz: brilho baixo no rosto (ou no quadro, sem rosto).
//
// As medidas vêm do que já existe: `rosto.json` (caixas do rosto a 10 Hz),
// `mascara.mp4` (matte cinza a 30 fps) e o vídeo normalizado. As funções de
// medida são puras (testáveis sem motor); `conferirGravacao` lê os arquivos
// com o ffmpeg do motor. Os limiares estão em `LIMIARES_GRAVACAO`, medidos no
// corpus (os três vídeos bons não disparam nada) e em vídeos derivados com
// defeito (testes/conferencia-gravacao.test.ts).

import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Mensagem } from './cli.ts';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario } from './motor.ts';
import { rostoEm, type ArquivoRosto, type Caixa } from './rastreamento.ts';

/**
 * Limiares dos avisos de gravação. Cada um diz o que mede e por que tem esse
 * valor; as medidas dos vídeos do corpus e dos casos de teste estão no
 * LEIAME dos scripts (seção V14).
 */
export const LIMIARES_GRAVACAO = {
  // ---------------------------------------------------------------- máscara
  /** Resolução em que a máscara é lida (amostragem por ponto, sem misturar a borda). */
  mascaraLargura: 90,
  mascaraAltura: 160,
  /** Quadros por segundo lidos da máscara (o tremor é medido entre quadros seguidos). */
  mascaraFps: 15,
  /** Valor (0–255) a partir do qual o pixel da máscara conta como pessoa. */
  mascaraCorte: 128,
  /** Pixel "incerto": entre estes valores (a máscara é uma rampa de 0,35 a 0,65 de confiança). */
  mascaraIncertoDe: 32,
  mascaraIncertoAte: 223,
  /**
   * Ilha: pedaço da máscara separado da pessoa principal com pelo menos esta
   * fração do quadro (0,4% ≈ 57 pixels de 90×160; tira os farelos da borda).
   */
  ilhaMinFracaoQuadro: 0.004,
  /** Um quadro "tem ilha" quando as ilhas somam ao menos esta fração da área da pessoa. */
  ilhaMinFracaoPessoa: 0.03,
  /** Aviso `fundo-confunde-mascara` quando há ilha em pelo menos esta fração dos quadros. */
  fracaoQuadrosComIlha: 0.15,
  /**
   * Tremor: pixels que trocam de lado (pessoa ↔ fundo) de um quadro para o
   * seguinte, em fração da área da pessoa; mediana dos quadros. No corpus
   * (gestos de mão incluídos) fica abaixo de 0,02; nos casos de teste, até
   * 0,018. Salvaguarda: nenhum caso real o dispara ainda.
   */
  tremorMediano: 0.05,
  /**
   * Excesso ao lado da cabeça: na altura da zona do rosto (do cabelo ao
   * pescoço), pixels da máscara fora de uma janela de `cabecaJanela` larguras
   * da zona, centrada nela. Pega o fundo grudado na pessoa (outra pessoa
   * atrás, um pôster ou uma TV, um móvel "virando gente"), que não vira ilha.
   * `cabecaFaixa` é a fração da altura da zona medida, a partir do topo.
   */
  cabecaFaixa: 1,
  cabecaJanela: 1.6,
  /** O quadro tem excesso quando os pixels fora da janela passam desta fração da área da faixa. */
  cabecaExcessoMin: 0.15,
  /** Aviso `fundo-confunde-mascara` quando há excesso em pelo menos esta fração dos quadros com rosto. */
  fracaoQuadrosComExcesso: 0.15,
  /**
   * Borda incerta: pixels incertos em fração da área da pessoa; mediana dos
   * quadros. Corpus até 0,023; casos de teste até 0,035. Salvaguarda, como o tremor.
   */
  incertezaMediana: 0.12,

  // ---------------------------------------------------------------- rosto
  /** A caixa do rosto (malha: meio da testa ao queixo) encosta na borda a menos disto (fração do quadro). */
  bordaRosto: 0.004,
  /**
   * O alto da cabeça fica a esta fração da altura da malha acima do topo dela
   * (o topo da malha é o meio da testa). Acima do quadro = cabeça cortada.
   */
  alturaCabecaAcimaDaMalha: 0.45,
  /** Aviso `rosto-cortado` quando o rosto aparece cortado em pelo menos esta fração das amostras com rosto. */
  fracaoRostoCortado: 0.25,
  /** Aviso `rosto-fora-do-quadro` abaixo desta fração de amostras com rosto. */
  fracaoMinimaComRosto: 0.8,

  // ---------------------------------------------------------------- luz
  /** Quadros por segundo lidos do vídeo para medir o brilho. */
  luzFps: 2,
  luzLargura: 180,
  luzAltura: 320,
  /**
   * Brilho (luma 0–1, de 16 a 235) mediano do rosto abaixo disto = pouca luz.
   * No corpus o rosto fica entre 0,41 (WhatsApp) e 0,51; o caso escuro do
   * teste fica em 0,19. Abaixo de 0,3 o rosto some no celular e não aguenta
   * look de cor (V06).
   */
  luzRostoMin: 0.3,
  /** Sem rosto, vale o brilho mediano do quadro inteiro. */
  luzQuadroMin: 0.25,
} as const;

/** Os limiares como números (para testes e medições com valores trocados). */
export type LimiaresGravacao = { readonly [K in keyof typeof LIMIARES_GRAVACAO]: number };

export type CodigoGravacao = 'fundo-confunde-mascara' | 'rosto-cortado' | 'rosto-fora-do-quadro' | 'pouca-luz';

// ------------------------------------------------------------ medidas da máscara

export type MedidaQuadroMascara = {
  /** Fração do quadro ocupada pela máscara (pixels ≥ corte). */
  area: number;
  /** Fração da área da máscara em ilhas (pedaços separados da maior parte, acima do mínimo). */
  ilhas: number;
  /** Pixels incertos em fração da área da máscara. */
  incerteza: number;
};

/** Componentes conexos (vizinhança 4) de uma máscara binária; devolve o tamanho de cada um. */
export function componentes(binaria: Uint8Array, largura: number, altura: number): number[] {
  const rotulo = new Int32Array(largura * altura);
  const tamanhos: number[] = [];
  const pilha: number[] = [];
  for (let i = 0; i < binaria.length; i++) {
    if (!binaria[i] || rotulo[i]) continue;
    const id = tamanhos.length + 1;
    let n = 0;
    rotulo[i] = id;
    pilha.push(i);
    while (pilha.length) {
      const p = pilha.pop()!;
      n++;
      const x = p % largura;
      const y = (p - x) / largura;
      const viz = [x > 0 ? p - 1 : -1, x < largura - 1 ? p + 1 : -1, y > 0 ? p - largura : -1, y < altura - 1 ? p + largura : -1];
      for (const v of viz) {
        if (v >= 0 && binaria[v] && !rotulo[v]) {
          rotulo[v] = id;
          pilha.push(v);
        }
      }
    }
    tamanhos.push(n);
  }
  return tamanhos;
}

/** Mede um quadro da máscara (valores 0–255, `largura × altura`). */
export function medirQuadroMascara(quadro: Uint8Array, largura: number, altura: number, L: LimiaresGravacao = LIMIARES_GRAVACAO): MedidaQuadroMascara {
  const total = largura * altura;
  const bin = new Uint8Array(total);
  let pessoa = 0;
  let incertos = 0;
  for (let i = 0; i < total; i++) {
    const v = quadro[i]!;
    if (v >= L.mascaraCorte) {
      bin[i] = 1;
      pessoa++;
    }
    if (v > L.mascaraIncertoDe && v < L.mascaraIncertoAte) incertos++;
  }
  if (!pessoa) return { area: 0, ilhas: 0, incerteza: 0 };
  const tamanhos = componentes(bin, largura, altura).sort((a, b) => b - a);
  const minIlha = L.ilhaMinFracaoQuadro * total;
  const ilhas = tamanhos.slice(1).filter((t) => t >= minIlha).reduce((s, t) => s + t, 0);
  return { area: pessoa / total, ilhas: ilhas / pessoa, incerteza: incertos / pessoa };
}

/**
 * Excesso de máscara ao lado da cabeça num quadro: pixels de pessoa na faixa
 * da zona do rosto (`cabecaFaixa`), fora da janela centrada na cabeça, em fração da
 * área da faixa. `null` sem zona do rosto.
 */
export function excessoCabeca(quadro: Uint8Array, largura: number, altura: number, zona: Caixa | null, L: LimiaresGravacao = LIMIARES_GRAVACAO): number | null {
  if (!zona || zona.w <= 0 || zona.h <= 0) return null;
  const y0 = Math.max(0, Math.floor(zona.y * altura));
  const y1 = Math.min(altura, Math.ceil((zona.y + zona.h * L.cabecaFaixa) * altura));
  const cx = zona.x + zona.w / 2;
  const jx0 = (cx - (zona.w * L.cabecaJanela) / 2) * largura;
  const jx1 = (cx + (zona.w * L.cabecaJanela) / 2) * largura;
  let fora = 0;
  for (let y = y0; y < y1; y++) {
    for (let x = 0; x < largura; x++) {
      if ((x + 0.5 < jx0 || x + 0.5 > jx1) && quadro[y * largura + x]! >= L.mascaraCorte) fora++;
    }
  }
  const areaFaixa = Math.max(1, (y1 - y0) * zona.w * largura);
  return fora / areaFaixa;
}

/** Fração de pixels que mudam de lado (pessoa ↔ fundo) entre dois quadros, sobre a área média. */
export function tremorEntre(a: Uint8Array, b: Uint8Array, corte: number = LIMIARES_GRAVACAO.mascaraCorte): number {
  let trocas = 0;
  let pa = 0;
  let pb = 0;
  for (let i = 0; i < a.length; i++) {
    const x = a[i]! >= corte;
    const y = b[i]! >= corte;
    if (x) pa++;
    if (y) pb++;
    if (x !== y) trocas++;
  }
  const media = (pa + pb) / 2;
  return media > 0 ? trocas / media : 0;
}

export type ResumoMascara = {
  quadros: number;
  areaMediana: number;
  /** Fração dos quadros com ilha (pedaços soltos que somam ≥ `ilhaMinFracaoPessoa` da pessoa). */
  fracaoQuadrosComIlha: number;
  /** Fração dos quadros com rosto em que a máscara se espalha ao lado da cabeça (`excessoCabeca`). */
  fracaoQuadrosComExcesso: number;
  tremorMediano: number;
  incertezaMediana: number;
};

export function mediana(valores: readonly number[]): number {
  if (!valores.length) return 0;
  const v = [...valores].sort((a, b) => a - b);
  const m = v.length >> 1;
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

const r3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Resume os quadros da máscara (bytes seguidos, `largura × altura` por
 * quadro, a `L.mascaraFps`), com o rosto de cada instante quando houver.
 */
export function resumirMascara(
  bytes: Uint8Array,
  largura: number,
  altura: number,
  rosto: Pick<ArquivoRosto, 'amostras'> | null = null,
  L: LimiaresGravacao = LIMIARES_GRAVACAO,
): ResumoMascara {
  const tam = largura * altura;
  const n = Math.floor(bytes.length / tam);
  const medidas: MedidaQuadroMascara[] = [];
  const tremores: number[] = [];
  const excessos: number[] = [];
  let anterior: Uint8Array | null = null;
  for (let k = 0; k < n; k++) {
    const q = bytes.subarray(k * tam, (k + 1) * tam);
    medidas.push(medirQuadroMascara(q, largura, altura, L));
    const a = rosto ? rostoEm(rosto, k / L.mascaraFps) : null;
    const e = excessoCabeca(q, largura, altura, a?.detectado ? a.zonas?.rosto ?? null : null, L);
    if (e !== null) excessos.push(e);
    if (anterior) tremores.push(tremorEntre(anterior, q, L.mascaraCorte));
    anterior = q;
  }
  const comPessoa = medidas.filter((m) => m.area > 0);
  return {
    quadros: n,
    areaMediana: r3(mediana(medidas.map((m) => m.area))),
    fracaoQuadrosComIlha: r3(comPessoa.length ? comPessoa.filter((m) => m.ilhas >= L.ilhaMinFracaoPessoa).length / comPessoa.length : 0),
    fracaoQuadrosComExcesso: r3(excessos.length ? excessos.filter((e) => e >= L.cabecaExcessoMin).length / excessos.length : 0),
    tremorMediano: r3(mediana(tremores)),
    incertezaMediana: r3(mediana(comPessoa.map((m) => m.incerteza))),
  };
}

// ------------------------------------------------------------ medidas do rosto

export type ResumoEnquadramento = {
  amostras: number;
  fracaoComRosto: number;
  /** Fração das amostras com rosto em que ele está cortado (borda ou alto da cabeça fora). */
  fracaoCortado: number;
  /** Lados em que o corte acontece, com a fração das amostras com rosto. */
  lados: { topo: number; base: number; esquerda: number; direita: number };
};

/** O rosto da amostra está cortado? Devolve os lados (vazio = inteiro). */
export function ladosCortados(caixa: Caixa, L: LimiaresGravacao = LIMIARES_GRAVACAO): ('topo' | 'base' | 'esquerda' | 'direita')[] {
  const lados: ('topo' | 'base' | 'esquerda' | 'direita')[] = [];
  const topoCabeca = caixa.y - caixa.h * L.alturaCabecaAcimaDaMalha;
  if (caixa.y <= L.bordaRosto || topoCabeca < 0) lados.push('topo');
  if (caixa.y + caixa.h >= 1 - L.bordaRosto) lados.push('base');
  if (caixa.x <= L.bordaRosto) lados.push('esquerda');
  if (caixa.x + caixa.w >= 1 - L.bordaRosto) lados.push('direita');
  return lados;
}

export function resumirEnquadramento(rosto: Pick<ArquivoRosto, 'amostras'>, L: LimiaresGravacao = LIMIARES_GRAVACAO): ResumoEnquadramento {
  const a = rosto.amostras;
  const com = a.filter((x) => x.detectado && x.caixa && x.caixa.w > 0 && x.caixa.h > 0);
  const lados = { topo: 0, base: 0, esquerda: 0, direita: 0 };
  let cortados = 0;
  for (const x of com) {
    const l = ladosCortados(x.caixa!, L);
    if (l.length) cortados++;
    for (const k of l) lados[k]++;
  }
  const f = (v: number) => (com.length ? r3(v / com.length) : 0);
  return {
    amostras: a.length,
    fracaoComRosto: a.length ? r3(com.length / a.length) : 0,
    fracaoCortado: f(cortados),
    lados: { topo: f(lados.topo), base: f(lados.base), esquerda: f(lados.esquerda), direita: f(lados.direita) },
  };
}

// ------------------------------------------------------------ medidas de luz

export type ResumoLuz = {
  quadros: number;
  /** Luma mediana (0–1, de 16 a 235) dentro da caixa do rosto, ou `null` sem rosto. */
  rostoMediana: number | null;
  /** Luma mediana do quadro inteiro. */
  quadroMediana: number;
};

const luma01 = (y: number) => Math.min(1, Math.max(0, (y - 16) / 219));

/** Brilho médio de um plano Y (limitado, 16–235) numa caixa 0–1. */
export function brilhoNaCaixa(plano: Uint8Array, largura: number, altura: number, caixa: Caixa | null): number {
  const x0 = caixa ? Math.max(0, Math.floor(caixa.x * largura)) : 0;
  const y0 = caixa ? Math.max(0, Math.floor(caixa.y * altura)) : 0;
  const x1 = caixa ? Math.min(largura, Math.ceil((caixa.x + caixa.w) * largura)) : largura;
  const y1 = caixa ? Math.min(altura, Math.ceil((caixa.y + caixa.h) * altura)) : altura;
  let soma = 0;
  let n = 0;
  for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
    soma += plano[y * largura + x]!;
    n++;
  }
  return n ? luma01(soma / n) : 0;
}

/**
 * Resume o brilho de quadros YUV 4:2:0 (só o plano Y é lido) amostrados a
 * `fps`, com o rosto de cada instante.
 */
export function resumirLuz(
  bytes: Uint8Array,
  largura: number,
  altura: number,
  fps: number,
  rosto: Pick<ArquivoRosto, 'amostras'> | null,
): ResumoLuz {
  const tamY = largura * altura;
  const tamQuadro = tamY + 2 * ((largura >> 1) * (altura >> 1));
  const n = Math.floor(bytes.length / tamQuadro);
  const rostos: number[] = [];
  const quadros: number[] = [];
  for (let k = 0; k < n; k++) {
    const y = bytes.subarray(k * tamQuadro, k * tamQuadro + tamY);
    quadros.push(brilhoNaCaixa(y, largura, altura, null));
    const a = rosto ? rostoEm(rosto, k / fps) : null;
    if (a?.caixa && a.caixa.w > 0 && a.caixa.h > 0) rostos.push(brilhoNaCaixa(y, largura, altura, a.caixa));
  }
  return { quadros: n, rostoMediana: rostos.length ? r3(mediana(rostos)) : null, quadroMediana: r3(mediana(quadros)) };
}

// ------------------------------------------------------------ avaliação

export type MedidasGravacao = {
  mascara: ResumoMascara | null;
  enquadramento: ResumoEnquadramento;
  luz: ResumoLuz | null;
};

export type ResultadoGravacao = {
  clipe: string;
  medidas: MedidasGravacao;
  /** Códigos disparados, na ordem em que valem ser ditos ao criador. */
  problemas: CodigoGravacao[];
};

const pct = (v: number) => `${Math.round(v * 100)}%`;
const LADOS_PT = { topo: 'em cima', base: 'embaixo', esquerda: 'à esquerda', direita: 'à direita' } as const;

/** Decide os problemas a partir das medidas (puro). */
export function avaliarGravacao(m: MedidasGravacao, L: LimiaresGravacao = LIMIARES_GRAVACAO): CodigoGravacao[] {
  const p: CodigoGravacao[] = [];
  if (m.luz) {
    const baixa = m.luz.rostoMediana !== null ? m.luz.rostoMediana < L.luzRostoMin : m.luz.quadroMediana < L.luzQuadroMin;
    if (baixa) p.push('pouca-luz');
  }
  if (m.enquadramento.amostras && m.enquadramento.fracaoComRosto < L.fracaoMinimaComRosto) p.push('rosto-fora-do-quadro');
  if (m.enquadramento.fracaoCortado >= L.fracaoRostoCortado) p.push('rosto-cortado');
  if (m.mascara && mascaraConfunde(m.mascara, L)) p.push('fundo-confunde-mascara');
  return p;
}

/**
 * A máscara resumida passa de algum limiar do `fundo-confunde-mascara` (ilhas, excesso ao lado
 * da cabeça, tremor ou borda incerta). Usado no clipe inteiro (V14) e no trecho de um efeito
 * com recorte (V07, `efeitos-mascara.ts`).
 */
export function mascaraConfunde(m: ResumoMascara, L: LimiaresGravacao = LIMIARES_GRAVACAO): boolean {
  return (
    m.fracaoQuadrosComIlha >= L.fracaoQuadrosComIlha ||
    m.fracaoQuadrosComExcesso >= L.fracaoQuadrosComExcesso ||
    m.tremorMediano >= L.tremorMediano ||
    m.incertezaMediana >= L.incertezaMediana
  );
}

/**
 * Avisos (código, mensagem simples para repassar ao criador e dica do que
 * muda na edição), um por código, com os clipes afetados.
 */
export function avisosGravacao(resultados: readonly ResultadoGravacao[]): Mensagem[] {
  const avisos: Mensagem[] = [];
  const ordem: CodigoGravacao[] = ['pouca-luz', 'rosto-fora-do-quadro', 'rosto-cortado', 'fundo-confunde-mascara'];
  for (const codigo of ordem) {
    const afetados = resultados.filter((r) => r.problemas.includes(codigo));
    if (!afetados.length) continue;
    const ids = afetados.map((r) => r.clipe).join(', ');
    const detalhes = { porClipe: Object.fromEntries(afetados.map((r) => [r.clipe, r.medidas])) };
    if (codigo === 'pouca-luz') {
      const v = afetados[0]!.medidas.luz!;
      avisos.push({
        codigo,
        mensagem: `O vídeo ficou escuro (${ids}): o rosto está com ${pct(v.rostoMediana ?? v.quadroMediana)} de brilho, e o normal fica acima de ${pct(LIMIARES_GRAVACAO.luzRostoMin)}.`,
        dica: 'Diga ao criador: "Na próxima, grave de frente para uma janela ou com uma luz na frente do rosto, não atrás." Nesta edição, evite looks escuros (P&B, moody) e confira a legenda e o recorte nas folhas.',
        detalhes,
      });
    } else if (codigo === 'rosto-fora-do-quadro') {
      const v = afetados[0]!.medidas.enquadramento;
      avisos.push({
        codigo,
        mensagem: `O rosto não aparece em boa parte do vídeo (${ids}): só em ${pct(v.fracaoComRosto)} do tempo.`,
        dica: 'Diga ao criador: "Na próxima, deixe o rosto sempre dentro da tela, olhando para a câmera." Nesta edição, os efeitos que seguem o rosto (callout, spotlight, texto atrás da pessoa, punch-in) só valem nos trechos com rosto.',
        detalhes,
      });
    } else if (codigo === 'rosto-cortado') {
      const v = afetados[0]!.medidas.enquadramento;
      const lados = (Object.keys(v.lados) as (keyof typeof v.lados)[]).filter((k) => v.lados[k] >= LIMIARES_GRAVACAO.fracaoRostoCortado / 2);
      avisos.push({
        codigo,
        mensagem: `O rosto aparece cortado ${lados.map((l) => LADOS_PT[l]).join(' e ') || 'na borda'} em ${pct(v.fracaoCortado)} do tempo (${ids}).`,
        dica: 'Diga ao criador: "Na próxima, deixe um espaço acima da cabeça (uma mão de distância) e os olhos na altura do primeiro terço da tela." Nesta edição, evite texto atrás da pessoa e punch-in forte; prefira blocos no terço de baixo.',
        detalhes,
      });
    } else {
      const v = afetados[0]!.medidas.mascara!;
      const motivo =
        v.fracaoQuadrosComIlha >= LIMIARES_GRAVACAO.fracaoQuadrosComIlha || v.fracaoQuadrosComExcesso >= LIMIARES_GRAVACAO.fracaoQuadrosComExcesso
          ? 'algo no fundo (outra pessoa, um quadro, um móvel) está sendo confundido com a pessoa'
          : 'o recorte da pessoa fica tremido';
      avisos.push({
        codigo,
        mensagem: `O fundo atrapalha o recorte da pessoa (${ids}): ${motivo}.`,
        dica: 'Diga ao criador: "Na próxima, grave na frente de uma parede lisa, de cor diferente da pele e da roupa, sem gente ou coisas se mexendo atrás." Nesta edição, evite os efeitos com recorte (texto atrás da pessoa, fundo trocado, contorno) ou confira o recorte nas folhas antes.',
        detalhes,
      });
    }
  }
  return avisos;
}

// ------------------------------------------------------------ leitura (motor)

async function lerQuadros(args: string[], nome: string): Promise<Uint8Array> {
  const tmp = mkdtempSync(join(tmpdir(), 'seueditor-gravacao-'));
  try {
    const saida = join(tmp, 'quadros.raw');
    const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', ...args, saida], { timeoutMs: 10 * 60_000 });
    if (r.codigo !== 0 || !existsSync(saida)) {
      throw new ErroSeuEditor('falha-conferir-gravacao', `O ffmpeg não conseguiu ler ${nome}.`, { detalhes: { stderr: r.stderr.trim().slice(-1500) } });
    }
    return new Uint8Array(readFileSync(saida));
  } finally {
    rmSync(tmp, { recursive: true, force: true });
  }
}

/** Lê a máscara (`mascara.mp4`) em baixa resolução, por ponto, só o plano Y. */
export async function lerMascara(mascara: string, L: LimiaresGravacao = LIMIARES_GRAVACAO): Promise<Uint8Array> {
  return await lerQuadros(
    ['-i', mascara, '-an', '-vf', `fps=${L.mascaraFps},scale=${L.mascaraLargura}:${L.mascaraAltura}:flags=neighbor,format=gray`, '-f', 'rawvideo', '-pix_fmt', 'gray'],
    'a máscara',
  );
}

/** Lê o vídeo normalizado em YUV 4:2:0 (plano Y limitado, 16–235). */
export async function lerVideoLuz(video: string, L: LimiaresGravacao = LIMIARES_GRAVACAO): Promise<Uint8Array> {
  return await lerQuadros(
    ['-i', video, '-an', '-vf', `fps=${L.luzFps},scale=${L.luzLargura}:${L.luzAltura}:flags=area,format=yuv420p`, '-f', 'rawvideo', '-pix_fmt', 'yuv420p'],
    'o vídeo',
  );
}

/** Mede um clipe já normalizado e rastreado. */
export async function conferirGravacao(
  clipe: string,
  arquivos: { video: string; rosto: ArquivoRosto; mascara: string | null },
  L: LimiaresGravacao = LIMIARES_GRAVACAO,
): Promise<ResultadoGravacao> {
  const mascara =
    arquivos.mascara && existsSync(arquivos.mascara)
      ? resumirMascara(await lerMascara(arquivos.mascara, L), L.mascaraLargura, L.mascaraAltura, arquivos.rosto, L)
      : null;
  const luz = resumirLuz(await lerVideoLuz(arquivos.video, L), L.luzLargura, L.luzAltura, L.luzFps, arquivos.rosto);
  const medidas: MedidasGravacao = { mascara, enquadramento: resumirEnquadramento(arquivos.rosto, L), luz };
  return { clipe, medidas, problemas: avaliarGravacao(medidas, L) };
}

/**
 * V20: o estilo fica melhor num fundo escuro (`gravacao.fundo_max_luminancia`, ex.: Estúdio Noir) e a
 * gravação tem o quadro mais claro. É só dica: o estilo vale em qualquer gravação (luma mediana do quadro inteiro). Aviso para o criador, com
 * os clipes; `null` se o estilo não pede nada ou se todos passam.
 */
export function avisoFundoParaEstilo(resultados: readonly ResultadoGravacao[], estilo: { id: string; nome: string; gravacao?: { fundo_max_luminancia?: number } } | null): Mensagem | null {
  const limite = estilo?.gravacao?.fundo_max_luminancia;
  if (limite === undefined) return null;
  const claros = resultados.filter((r) => r.medidas.luz && r.medidas.luz.quadroMediana > limite);
  if (!claros.length) return null;
  return {
    codigo: 'fundo-claro-para-estilo',
    mensagem: `O fundo da gravação está mais claro do que o ideal para o ${estilo!.nome} (${claros.map((r) => `${r.clipe}: ${pct(r.medidas.luz!.quadroMediana)}`).join(', ')}; o clima do estilo fica mais forte até ${pct(limite)}).`,
    dica: 'O estilo funciona assim mesmo. Se quiser mais clima na próxima gravação: fundo escuro e uma luz lateral só no rosto.',
    detalhes: { estilo: estilo!.id, limite, clipes: Object.fromEntries(claros.map((r) => [r.clipe, r.medidas.luz!.quadroMediana])) },
  };
}
