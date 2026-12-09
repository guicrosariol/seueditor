// QA de acabamento (correção visual dos 14 estilos): regras puras sobre os textos medidos no
// Chrome (`medirTextos` em `qa-medicao.ts`) e sobre os tokens de sombra do estilo. Cobrem o que a
// vitrine dos estilos mostrou e os testes não pegavam:
//
// - `rosto-credencial`: assinatura, credencial, aviso e carimbos nunca encostam no rosto (nem na
//   testa): a credencial é um selo discreto, o rosto é da pessoa;
// - `texto-no-topo`: nenhum texto entra na faixa de cima que a interface da plataforma cobre (safe
//   topo) nem sai do quadro, em nenhum quadro amostrado (a sobra da entrada conta);
// - `texto-pequeno`: o tamanho efetivo na tela (fonte × escala) de cada palavra, inclusive as de
//   ligação da legenda, fica acima do mínimo legível;
// - `contraste-texto`: o texto contra o que está de fato atrás dele (o card, a tarja ou o vídeo),
//   sem contar a sombra nem o halo; só o contorno colado à letra conta como apoio;
// - `legenda-palavra-solta`: uma linha (ou palavra) da legenda que se afasta da frase;
// - `sombra-estilo`: os tokens de sombra do estilo são curtos e nítidos (sem halo grande).

import type { Estilo } from './estilo.ts';
import type { Caixa, Zonas } from './rastreamento.ts';
import { cinzaDeHex, linear, luminanciaComVeu, luminanciaHex, razaoContraste, zonaNaTela, type ItemQa, type MedicaoVisual, type Safe } from './qa.ts';

// ------------------------------------------------------------ tipos

export type VeuTexto = { cor: string; a: number };
/** O que está atrás do texto num ponto: uma cor opaca (card, tarja, caixa) ou o vídeo, com um véu translúcido por cima. */
export type FundoTexto = { tipo: 'cor'; cor: string; veu?: VeuTexto } | { tipo: 'video'; veu?: VeuTexto };

export type TextoMedido = {
  q: number;
  instancia: string | null;
  bloco: string | null;
  texto: string;
  x: number;
  y: number;
  w: number;
  h: number;
  /** Tamanho efetivo na tela (px no 1080×1920): font-size × escala. */
  px: number;
  cor: string;
  contornoPx: number;
  corContorno: string | null;
  sombra: string | null;
  opacidade: number;
  /** Topo da tinta (alto das letras, sem a folga da ascendente da fonte); sem medida, vale `y`. */
  yTinta?: number;
  /** Pé da tinta (sem a folga da descendente da fonte); sem medida, vale `y + h`. */
  yTintaFim?: number;
  /** A caixa do próprio texto (card, tarja, placa) com fundo ou borda visível, no quadro. */
  caixaPai?: { papel: string; x: number; y: number; w: number; h: number };
  /** Só na legenda: a frase e a linha da palavra. */
  frase?: string | null;
  linha?: number | null;
  fundos: FundoTexto[];
};

/** Percentis da luminância (0–255, cinza sRGB) do vídeo sob uma caixa no quadro q. */
export type FundoVideo = (q: number, caixa: Caixa) => { p10: number; p90: number } | null;

// ------------------------------------------------------------ limiares

export const LIMIARES_ACABAMENTO = {
  /** Texto de bloco: o mesmo piso das cenas sob medida (`LIMITES_CENA.fonteMinPx`, V10). */
  minPxBloco: 30,
  /** Palavra da legenda (inclusive a de ligação): lida em movimento, sobre o vídeo. */
  minPxLegenda: 36,
  /** Abaixo desta opacidade o texto está entrando ou saindo (ou é a palavra futura da caixa). */
  opacidadeMin: 0.5,
  /** Contraste do texto com o que está atrás (WCAG, texto grande), sem sombra nem halo. */
  contrasteMin: 3,
  /** Contorno colado à letra que conta como apoio: pelo menos esta espessura e este contraste com o texto. */
  contornoMinPx: 3,
  contrasteTextoContorno: 3,
  /** Tinta do texto além da borda da própria caixa (card, tarja, placa), em px. */
  foraDaCaixaTolPx: 2,
  /** Folga de arredondamento para a faixa de cima (px). */
  topoTolPx: 2,
  /** Linha da legenda cujo centro se afasta do centro da frase mais que esta fração da largura do quadro. */
  linhaSoltaFracao: 0.16,
  /** Diferença máxima (px) entre o início das linhas para a frase contar como alinhada à esquerda. */
  alinhamentoEsquerdaPx: 12,
  /** Palavra separada da vizinha na mesma linha por mais que isto × o tamanho da fonte. */
  palavraSoltaEm: 1.1,
  /** Uma ocorrência só conta com pelo menos esta quantidade de quadros amostrados (ruído de entrada). */
  quadrosMin: 2,
  /** Sombra de texto (tokens): desfoque máximo de cada camada e deslocamento máximo (px). */
  sombraTextoBlurMaxPx: 4,
  sombraTextoDeslocMaxPx: 6,
  /** Brilho do acento (box-shadow da tarja e do destaque) e brilho do destaque (`tokens.brilho`). */
  brilhoBlurMaxPx: 8,
  /** Raio do brilho do destaque (`tipografia.brilho_destaque.raio_px`; a camada mais larga é 2×). */
  brilhoDestaqueRaioMaxPx: 6,
  /** Sombra de card: macia, mas contida. */
  sombraCardBlurMaxPx: 24,
  sombraCardAlfaMax: 0.3,
} as const;

/** Blocos de credencial, assinatura, aviso e carimbo: nunca sobre o rosto. */
export const BLOCOS_CREDENCIAL = new Set(['assinatura-profissional', 'assinatura-oab', 'carimbo-medico', 'carimbo-decisao', 'carimbo-pr']);

const r1 = (x: number) => Math.round(x * 10) / 10;
const r2 = (x: number) => Math.round(x * 100) / 100;
const fmt = (t: number) => `${t.toFixed(2).replace('.', ',')} s`;
const ehLegenda = (t: TextoMedido) => t.bloco === 'legenda-palavra-ativa';

function ok(regra: string, mensagem: string, medidas?: Record<string, unknown>): ItemQa {
  return { id: regra, regra, categoria: 'visual', estado: 'ok', mensagem, ...(medidas ? { medidas } : {}) };
}

/** Agrupa as ocorrências por chave e devolve, para cada grupo com pelo menos `quadrosMin` quadros, a pior. */
function piores<T extends { q: number }>(lista: readonly { chave: string; valor: number; item: T }[], quadrosMin: number = LIMIARES_ACABAMENTO.quadrosMin) {
  const g = new Map<string, { pior: { valor: number; item: T }; qs: Set<number> }>();
  for (const o of lista) {
    const v = g.get(o.chave);
    if (!v) g.set(o.chave, { pior: o, qs: new Set([o.item.q]) });
    else {
      v.qs.add(o.item.q);
      if (o.valor > v.pior.valor) v.pior = o;
    }
  }
  return [...g].filter(([, v]) => v.qs.size >= quadrosMin).map(([chave, v]) => ({ chave, ...v.pior, quadros: [...v.qs].sort((a, b) => a - b) }));
}

// ------------------------------------------------------------ rosto × credencial

/**
 * Assinatura, credencial, aviso e carimbos (`BLOCOS_CREDENCIAL`) não encostam em nenhuma parte do
 * rosto (a caixa do rosto inteira, da testa ao queixo, com a câmera): a regra `rosto` geral só vê
 * olhos e boca, e o aviso na testa passava.
 */
export function analisarRostoCredencial(
  medicao: MedicaoVisual,
  fps: number,
  zonasEm: (t: number) => Zonas | null,
  blocos: ReadonlySet<string> = BLOCOS_CREDENCIAL,
  ignorar: (q: number) => boolean = () => false,
): ItemQa[] {
  const ocorr: { chave: string; valor: number; item: { q: number; instancia: string; bloco: string; caixa: Caixa; rosto: Caixa } }[] = [];
  for (const q of medicao.quadros) {
    // Na troca de layout o vídeo anda para o lugar enquanto o bloco entra (ou sai): o rosto passa.
    if (ignorar(q.q)) continue;
    const cx = q.caixas.filter((c) => c.bloco && blocos.has(c.bloco) && c.opacidade >= 0.3 && c.papel !== 'tela-cheia');
    if (!cx.length) continue;
    const z = zonasEm(q.q / fps);
    const rosto = z ? zonaNaTela(z.rosto, q.camera) : null;
    if (!rosto) continue;
    for (const c of cx) {
      const w = Math.min(c.x + c.w, rosto.x + rosto.w) - Math.max(c.x, rosto.x);
      const h = Math.min(c.y + c.h, rosto.y + rosto.h) - Math.max(c.y, rosto.y);
      if (w >= 4 && h >= 4) ocorr.push({ chave: `${c.instancia}`, valor: w * h, item: { q: q.q, instancia: c.instancia ?? '?', bloco: c.bloco!, caixa: { x: c.x, y: c.y, w: c.w, h: c.h }, rosto } });
    }
  }
  const itens: ItemQa[] = piores(ocorr).map((p) => ({
    id: `rosto-credencial/${p.chave}`, regra: 'rosto-credencial', categoria: 'visual', estado: 'falha', camada: 'plano',
    instancia: p.item.instancia, bloco: p.item.bloco, t: r2(p.item.q / fps), inicio: r2(p.quadros[0]! / fps), fim: r2((p.quadros[p.quadros.length - 1]! + 1) / fps),
    mensagem: `O bloco ${p.item.instancia} (${p.item.bloco}) fica sobre o rosto perto de ${fmt(p.item.q / fps)}: credencial, aviso e carimbo vão num lugar fixo, longe do rosto.`,
    dica: 'Deixe a `zona` do evento vazia (o bloco escolhe a faixa livre acima ou abaixo do rosto) ou use uma zona que não cruze o rosto neste trecho, e componha de novo.',
    medidas: { caixa: cx1(p.item.caixa), rosto: cx1(p.item.rosto), quadros: p.quadros.length },
  }));
  return itens.length ? itens : [ok('rosto-credencial', 'Nenhuma credencial, aviso ou carimbo sobre o rosto.')];
}

const cx1 = (c: Caixa) => ({ x: r1(c.x), y: r1(c.y), w: r1(c.w), h: r1(c.h) });

// ------------------------------------------------------------ topo e bordas do quadro

/**
 * Nenhum texto entra na faixa de cima coberta pela interface da plataforma (acima de `safe.topo`)
 * nem sai do quadro por nenhum lado, em nenhum quadro amostrado: a sobra da animação de entrada
 * conta (sem persistência mínima). As laterais e a base seguem na `safe-zone`.
 */
export function analisarTextoNoTopo(textos: readonly TextoMedido[], fps: number, safe: Safe, transicoes: ReadonlySet<string> = new Set()): ItemQa[] {
  const L = LIMIARES_ACABAMENTO;
  const ocorr: { chave: string; valor: number; item: TextoMedido & { lado: string; px: number } }[] = [];
  // Correção visual 2: numa transição em tela cheia (a folha que sobe, a página que vira), o texto que
  // atravessa a borda enquanto a camada passa é o próprio movimento; conta só o texto parado (o mesmo
  // y no quadro amostrado anterior ou no seguinte).
  const ys = new Map<string, Map<number, number>>();
  for (const t of textos) {
    if (!t.bloco || !transicoes.has(t.bloco)) continue;
    const k = `${t.instancia}|${t.texto}`;
    const m = ys.get(k) ?? new Map<number, number>();
    m.set(t.q, t.y);
    ys.set(k, m);
  }
  const parado = (t: TextoMedido): boolean => {
    const m = ys.get(`${t.instancia}|${t.texto}`);
    if (!m) return true;
    const qs = [...m.keys()].sort((a, b) => a - b);
    const i = qs.indexOf(t.q);
    const viz = [qs[i - 1], qs[i + 1]].filter((q): q is number => q !== undefined);
    return viz.length > 0 && viz.some((q) => Math.abs(m.get(q)! - t.y) <= 2);
  };
  for (const t of textos) {
    if (t.bloco && transicoes.has(t.bloco) && !parado(t)) continue;
    const lados: [string, number][] = [
      ['topo', safe.topo - (t.yTinta ?? t.y)],
      ['fora-esquerda', -t.x],
      ['fora-direita', t.x + t.w - 1080],
      ['fora-base', t.y + t.h - 1920],
    ];
    const [lado, excesso] = lados.reduce((a, b) => (b[1] > a[1] ? b : a));
    if (excesso > L.topoTolPx) ocorr.push({ chave: `${t.instancia}|${t.texto}`, valor: excesso, item: { ...t, lado, px: excesso } });
  }
  const itens: ItemQa[] = piores(ocorr, 1).map((p) => {
    const leg = ehLegenda(p.item);
    return {
      id: `texto-no-topo/${p.chave.replace('|', '/')}`, regra: 'texto-no-topo', categoria: 'visual', estado: 'falha', camada: leg ? 'legenda' : 'plano',
      instancia: p.item.instancia ?? undefined, bloco: p.item.bloco, t: r2(p.item.q / fps), inicio: r2(p.quadros[0]! / fps), fim: r2((p.quadros[p.quadros.length - 1]! + 1) / fps),
      mensagem: p.item.lado === 'topo'
        ? `"${p.item.texto}" (${p.item.instancia}) sobe ${Math.round(p.valor)} px acima da faixa segura de cima (${safe.topo} px) perto de ${fmt(p.item.q / fps)}: a interface da plataforma corta o texto.`
        : `"${p.item.texto}" (${p.item.instancia}) sai ${Math.round(p.valor)} px do quadro (${p.item.lado.replace('fora-', '')}) perto de ${fmt(p.item.q / fps)}.`,
      dica: leg ? 'Componha de novo: a legenda fica dentro da safe area. Se persistir, é defeito do plano da legenda.' : 'Mude a `zona` (ou os cantos) do evento para baixo da faixa de cima; se só a entrada sobe, é defeito do bloco (a entrada tem de começar dentro da safe).',
      medidas: { lado: p.item.lado, excessoPx: r1(p.valor), caixa: cx1(p.item), quadros: p.quadros.length },
    };
  });
  return itens.length ? itens : [ok('texto-no-topo', `Nenhum texto entra na faixa de cima (${safe.topo} px) nem sai do quadro.`)];
}

// ------------------------------------------------------------ texto fora da própria caixa

/**
 * A tinta do texto (horizontal: a caixa do Range; vertical: do alto das letras ao pé) não sai da
 * caixa em que ele mora (card, tarja, placa, botão com fundo ou borda), em nenhum quadro amostrado:
 * o número que bate com sobra também conta (sem persistência mínima).
 */
export function analisarTextoForaDaCaixa(textos: readonly TextoMedido[], fps: number): ItemQa[] {
  const L = LIMIARES_ACABAMENTO;
  const ocorr: { chave: string; valor: number; item: TextoMedido & { lado: string } }[] = [];
  let medidos = 0;
  for (const t of textos) {
    const c = t.caixaPai;
    if (!c || t.opacidade < L.opacidadeMin) continue;
    medidos++;
    const topo = t.yTinta ?? t.y;
    const pe = t.yTintaFim ?? t.y + t.h;
    const lados: [string, number][] = [
      ['esquerda', c.x - t.x],
      ['direita', t.x + t.w - (c.x + c.w)],
      ['topo', c.y - topo],
      ['base', pe - (c.y + c.h)],
    ];
    const [lado, excesso] = lados.reduce((a, b) => (b[1] > a[1] ? b : a));
    if (excesso > L.foraDaCaixaTolPx) ocorr.push({ chave: `${t.instancia}|${t.texto}`, valor: excesso, item: { ...t, lado } });
  }
  const itens: ItemQa[] = piores(ocorr, 1).map((p) => ({
    id: `texto-fora-da-caixa/${p.chave.replace('|', '/')}`, regra: 'texto-fora-da-caixa', categoria: 'visual', estado: 'falha', camada: ehLegenda(p.item) ? 'legenda' : 'plano',
    instancia: p.item.instancia ?? undefined, bloco: p.item.bloco, t: r2(p.item.q / fps), inicio: r2(p.quadros[0]! / fps), fim: r2((p.quadros[p.quadros.length - 1]! + 1) / fps),
    mensagem: `"${p.item.texto}" (${p.item.instancia}, ${p.item.bloco}) sai ${Math.round(p.valor)} px da própria caixa (${p.item.caixaPai!.papel}, lado ${p.item.lado}) perto de ${fmt(p.item.q / fps)}.`,
    dica: 'É defeito do bloco: o texto tem de caber no card com o padding (inclusive na batida com sobra). Mande o caso para o suporte.',
    medidas: { lado: p.item.lado, excessoPx: r1(p.valor), caixa: cx1(p.item), caixaPai: p.item.caixaPai, quadros: p.quadros.length },
  }));
  return itens.length ? itens : [ok('texto-fora-da-caixa', `Nenhum texto sai da própria caixa (${medidos} medidas).`)];
}

// ------------------------------------------------------------ tamanho mínimo

/**
 * Tamanho efetivo: cada texto (por instância, frase e texto) no tamanho em que assenta (o maior
 * medido, para a entrada que cresce não contar) fica pelo menos em `minPxLegenda` (legenda) ou
 * `minPxBloco` (blocos).
 */
export function analisarTamanhoTexto(textos: readonly TextoMedido[], fps: number): ItemQa[] {
  const L = LIMIARES_ACABAMENTO;
  const maior = new Map<string, { t: TextoMedido; px: number; qs: number[] }>();
  for (const t of textos) {
    if (t.opacidade < L.opacidadeMin) continue;
    const k = `${t.instancia}|${t.frase ?? ''}|${t.texto}`;
    const v = maior.get(k);
    if (!v) maior.set(k, { t, px: t.px, qs: [t.q] });
    else {
      v.qs.push(t.q);
      if (t.px > v.px) Object.assign(v, { t, px: t.px });
    }
  }
  const itens: ItemQa[] = [];
  for (const [k, v] of maior) {
    const leg = ehLegenda(v.t);
    const min = leg ? L.minPxLegenda : L.minPxBloco;
    if (v.px >= min - 0.5) continue;
    itens.push({
      id: `texto-pequeno/${k.replace(/\|/g, '/')}`, regra: 'texto-pequeno', categoria: 'visual', estado: 'falha', camada: leg ? 'legenda' : 'plano',
      instancia: v.t.instancia ?? undefined, bloco: v.t.bloco, t: r2(v.t.q / fps), inicio: r2(Math.min(...v.qs) / fps), fim: r2((Math.max(...v.qs) + 1) / fps),
      mensagem: `"${v.t.texto}" (${v.t.instancia}${leg ? ', legenda' : `, ${v.t.bloco}`}) sai com ${v.px.toFixed(0)} px na tela (mínimo ${min} px): fica ilegível no celular.`,
      dica: leg ? 'No estilo, suba o `tamanho_pct` do papel (ligação) ou o `tamanho_px` da legenda.' : 'É defeito do bloco ou do estilo: o tamanho do texto tem de ter piso (max(30px, ...)).',
      medidas: { px: r1(v.px), minimo: min, caixa: cx1(v.t) },
    });
  }
  return itens.length ? itens.sort((a, b) => (a.inicio ?? 0) - (b.inicio ?? 0)) : [ok('texto-pequeno', `Todo texto fica com pelo menos ${L.minPxBloco} px (legenda: ${L.minPxLegenda} px) na tela.`)];
}

// ------------------------------------------------------------ contraste real

/** Luminância do que está atrás do texto num ponto (pior caso para a cor do texto); null sem medida do vídeo. */
export function luminanciaAtras(f: FundoTexto, lumTexto: number, video: { p10: number; p90: number } | null): number | null {
  let cinza: number;
  if (f.tipo === 'cor') cinza = cinzaDeHex(f.cor);
  else {
    if (!video) return null;
    // Texto claro: o pior é o fundo mais claro (p90); texto escuro, o mais escuro (p10).
    cinza = lumTexto >= 0.4 ? video.p90 : video.p10;
  }
  if (!f.veu || f.veu.a <= 0) return f.tipo === 'cor' ? luminanciaHex(f.cor) : linear(cinza);
  return luminanciaComVeu(cinza, f.veu.a, cinzaDeHex(f.veu.cor));
}

/**
 * Contraste do texto contra o que está de fato atrás dele (card, tarja ou vídeo), nos 3 pontos
 * medidos, sem contar a sombra nem o halo: pelo menos `contrasteMin` (3:1). Um contorno colado à
 * letra (≥ 3 px) que contraste com o texto conta como apoio. Uma falha por texto (o pior quadro).
 */
export function analisarContrasteTexto(textos: readonly TextoMedido[], fps: number, fundoVideo: FundoVideo | null, ignorar: (q: number) => boolean = () => false): ItemQa[] {
  const L = LIMIARES_ACABAMENTO;
  const ocorr: { chave: string; valor: number; item: TextoMedido & { c: number; onde: string } }[] = [];
  let medidos = 0;
  let pior = Infinity;
  for (const t of textos) {
    if (t.opacidade < 0.9 || ignorar(t.q)) continue;
    const lt = luminanciaHex(t.cor);
    // Contorno colado à letra (≥ 3 px) que se separa do texto: a letra lê pela borda se a borda
    // também se separar do fundo. Vale o melhor dos dois caminhos.
    const lc = t.contornoPx >= L.contornoMinPx && t.corContorno ? luminanciaHex(t.corContorno) : null;
    const apoio = lc !== null && razaoContraste(lt, lc) >= L.contrasteTextoContorno;
    const video = t.fundos.some((f) => f.tipo === 'video') && fundoVideo ? fundoVideo(t.q, t) : null;
    let c = Infinity;
    let onde = '';
    for (const f of t.fundos) {
      const lb = luminanciaAtras(f, lt, video);
      if (lb === null) continue;
      const cc = apoio ? Math.max(razaoContraste(lt, lb), razaoContraste(lc!, lb)) : razaoContraste(lt, lb);
      if (cc < c) {
        c = cc;
        onde = f.tipo === 'cor' ? `o fundo ${f.cor}` : 'o vídeo';
      }
    }
    if (!Number.isFinite(c)) continue;
    medidos++;
    pior = Math.min(pior, c);
    if (c < L.contrasteMin) ocorr.push({ chave: `${t.instancia}|${t.frase ?? ''}|${t.texto}`, valor: L.contrasteMin - c, item: { ...t, c, onde } });
  }
  const itens: ItemQa[] = piores(ocorr).map((p) => {
    const leg = ehLegenda(p.item);
    return {
      id: `contraste-texto/${p.chave.replace(/\|/g, '/')}`, regra: 'contraste-texto', categoria: 'visual', estado: 'falha', camada: leg ? 'legenda' : 'plano',
      instancia: p.item.instancia ?? undefined, bloco: p.item.bloco, t: r2(p.item.q / fps), inicio: r2(p.quadros[0]! / fps), fim: r2((p.quadros[p.quadros.length - 1]! + 1) / fps),
      mensagem: `"${p.item.texto}" (${p.item.instancia}) tem contraste ${p.item.c.toFixed(2)}:1 com ${p.item.onde} (mínimo ${L.contrasteMin}:1, sem contar sombra nem halo) perto de ${fmt(p.item.q / fps)}.`,
      dica: leg ? 'No estilo: contorno de pelo menos 3 px na cor oposta, ou caixa opaca atrás da legenda.' : 'No estilo: a cor do texto sobre o card (números sobre card claro na cor de tinta do estilo) ou o reforço (tarja) no bloco; a sombra não conta.',
      medidas: { contraste: r2(p.item.c), cor: p.item.cor, fundo: p.item.onde, caixa: cx1(p.item), quadros: p.quadros.length },
    };
  });
  return itens.length ? itens : [ok('contraste-texto', medidos ? `Contraste dos textos ok sem contar sombra (pior ${pior.toFixed(2)}:1; mínimo ${L.contrasteMin}:1).` : 'Sem texto para medir.')];
}

// ------------------------------------------------------------ legenda: palavra solta

/**
 * A legenda é um bloco só: numa frase de 2+ linhas, nenhuma linha se afasta do centro da frase
 * mais que `linhaSoltaFracao` da largura do quadro (a escada que joga a palavra para a borda, em
 * cima da mão), e nenhuma palavra fica separada da vizinha por mais que `palavraSoltaEm` × a fonte.
 */
export function analisarLegendaSolta(textos: readonly TextoMedido[], fps: number): ItemQa[] {
  const L = LIMIARES_ACABAMENTO;
  const porQuadro = new Map<string, TextoMedido[]>();
  for (const t of textos) {
    if (!ehLegenda(t) || !t.frase || t.linha == null || t.opacidade < L.opacidadeMin) continue;
    const k = `${t.q}|${t.frase}`;
    const l = porQuadro.get(k) ?? [];
    l.push(t);
    porQuadro.set(k, l);
  }
  // Correção visual 2: a frase que ainda está entrando (palavra a palavra, datilografia) tem as
  // palavras no lugar final, mas a linha só em parte: mede só os quadros com a frase inteira à vista.
  const inteira = new Map<string, number>();
  for (const lista of porQuadro.values()) inteira.set(lista[0]!.frase!, Math.max(inteira.get(lista[0]!.frase!) ?? 0, lista.length));
  const ocorr: { chave: string; valor: number; item: { q: number; frase: string; texto: string; motivo: string; desvio: number } }[] = [];
  for (const lista of porQuadro.values()) {
    const frase = lista[0]!.frase!;
    if (lista.length < (inteira.get(frase) ?? 0)) continue;
    const q = lista[0]!.q;
    const linhas = new Map<number, TextoMedido[]>();
    for (const t of lista) linhas.set(t.linha!, [...(linhas.get(t.linha!) ?? []), t]);
    const x0 = Math.min(...lista.map((t) => t.x));
    const x1 = Math.max(...lista.map((t) => t.x + t.w));
    const centro = (x0 + x1) / 2;
    if (linhas.size >= 2) {
      // Frase alinhada à esquerda (datilografia do Autos): todas as linhas começam no mesmo x; o bloco
      // é a margem esquerda, não o centro.
      const inicios = [...linhas.values()].map((ws) => Math.min(...ws.map((t) => t.x)));
      const aEsquerda = Math.max(...inicios) - Math.min(...inicios) <= L.alinhamentoEsquerdaPx;
      for (const ws of linhas.values()) {
        const a = Math.min(...ws.map((t) => t.x));
        const b = Math.max(...ws.map((t) => t.x + t.w));
        const desvio = aEsquerda ? Math.abs(a - x0) : Math.abs((a + b) / 2 - centro);
        if (desvio > L.linhaSoltaFracao * 1080) ocorr.push({ chave: frase, valor: desvio, item: { q, frase, texto: ws.map((t) => t.texto).join(' '), motivo: 'linha', desvio } });
      }
    }
    for (const ws of linhas.values()) {
      const ord = [...ws].sort((a, b) => a.x - b.x);
      for (let i = 1; i < ord.length; i++) {
        const gap = ord[i]!.x - (ord[i - 1]!.x + ord[i - 1]!.w);
        const em = Math.max(ord[i]!.px, ord[i - 1]!.px);
        if (gap > L.palavraSoltaEm * em) ocorr.push({ chave: frase, valor: gap, item: { q, frase, texto: ord[i]!.texto, motivo: 'palavra', desvio: gap } });
      }
    }
  }
  const itens: ItemQa[] = piores(ocorr).map((p) => ({
    id: `legenda-palavra-solta/${p.chave}`, regra: 'legenda-palavra-solta', categoria: 'visual', estado: 'falha', camada: 'legenda', instancia: p.chave,
    t: r2(p.item.q / fps), inicio: r2(p.quadros[0]! / fps), fim: r2((p.quadros[p.quadros.length - 1]! + 1) / fps),
    mensagem: p.item.motivo === 'linha'
      ? `Na frase ${p.chave}, a linha "${p.item.texto}" se afasta ${Math.round(p.item.desvio)} px do centro da frase perto de ${fmt(p.item.q / fps)}: a palavra sai da legenda e cai sobre a pessoa.`
      : `Na frase ${p.chave}, "${p.item.texto}" fica ${Math.round(p.item.desvio)} px longe da palavra vizinha perto de ${fmt(p.item.q / fps)}.`,
    dica: 'É defeito do layout da legenda (disposição do estilo): as linhas ficam juntas e centradas na frase.',
    medidas: { motivo: p.item.motivo, desvioPx: Math.round(p.item.desvio), quadros: p.quadros.length },
  }));
  return itens.length ? itens : [ok('legenda-palavra-solta', 'As palavras da legenda ficam juntas, na linha delas.')];
}

// ------------------------------------------------------------ sombras do estilo

export type CamadaSombra = { x: number; y: number; blur: number; alfa: number };

/** Camadas de um `text-shadow`/`box-shadow` (px e alfa aproximado; `color-mix(... N%)` vale N/100). */
export function camadasSombra(css: string | null | undefined): CamadaSombra[] {
  if (!css || css.trim() === 'none') return [];
  const camadas: string[] = [];
  let prof = 0;
  let atual = '';
  for (const ch of css) {
    if (ch === '(') prof++;
    if (ch === ')') prof--;
    if (ch === ',' && prof === 0) {
      camadas.push(atual);
      atual = '';
    } else atual += ch;
  }
  if (atual.trim()) camadas.push(atual);
  return camadas.map((c) => {
    const s = c.trim();
    if (/^inset\b/.test(s)) return { x: 0, y: 0, blur: 0, alfa: 0 };
    const semCor = s.replace(/(rgba?|hsla?|color-mix|var)\([^()]*(\([^()]*\)[^()]*)*\)/g, ' ').replace(/#[0-9a-f]{3,8}\b/gi, ' ');
    const nums = [...semCor.matchAll(/(-?\d*\.?\d+)(px)?/g)].map((m) => Number(m[1]));
    let alfa = 1;
    const rg = /rgba?\(([^)]*)\)/.exec(s);
    if (rg) {
      const p = rg[1]!.split(/[\s,/]+/).filter(Boolean);
      if (p.length >= 4) alfa = Number(p[3]);
    }
    const mix = /color-mix\([^,]*,[^%]*?(\d+(?:\.\d+)?)%/.exec(s);
    if (mix) alfa = Number(mix[1]) / 100;
    if (/transparent\s*$/.test(s) && !rg && !mix) alfa = 0;
    return { x: nums[0] ?? 0, y: nums[1] ?? 0, blur: nums[2] ?? 0, alfa };
  });
}

/**
 * Tokens de sombra do estilo: uma sombra de texto curta e nítida (cada camada com desfoque até
 * `sombraTextoBlurMaxPx` e deslocamento até `sombraTextoDeslocMaxPx`), o brilho do acento e o do
 * destaque sem halo grande (`brilhoBlurMaxPx`) e a sombra de card macia mas contida.
 */
export function analisarSombrasEstilo(estilo: Pick<Estilo, 'id' | 'tokens'>): ItemQa[] {
  const L = LIMIARES_ACABAMENTO;
  const s = estilo.tokens.sombras;
  const problemas: string[] = [];
  for (const c of camadasSombra(s.texto)) {
    if (c.alfa <= 0.02) continue;
    if (c.blur > L.sombraTextoBlurMaxPx) problemas.push(`sombras.texto com desfoque de ${c.blur} px (máximo ${L.sombraTextoBlurMaxPx})`);
    if (Math.hypot(c.x, c.y) > L.sombraTextoDeslocMaxPx) problemas.push(`sombras.texto deslocada ${Math.round(Math.hypot(c.x, c.y))} px (máximo ${L.sombraTextoDeslocMaxPx})`);
  }
  for (const c of camadasSombra(s.brilho)) {
    if (c.alfa > 0.02 && c.blur > L.brilhoBlurMaxPx) problemas.push(`sombras.brilho com desfoque de ${c.blur} px (máximo ${L.brilhoBlurMaxPx})`);
  }
  for (const c of camadasSombra(s.card)) {
    if (c.alfa <= 0.02) continue;
    if (c.blur > L.sombraCardBlurMaxPx) problemas.push(`sombras.card com desfoque de ${c.blur} px (máximo ${L.sombraCardBlurMaxPx})`);
    if (c.blur > 2 && c.alfa > L.sombraCardAlfaMax) problemas.push(`sombras.card com opacidade ${c.alfa} (máximo ${L.sombraCardAlfaMax})`);
  }
  // O brilho do destaque vira 3 camadas (r/12, r e 2r): o raio do token é o que importa.
  const b = (estilo.tokens.tipografia as { brilho_destaque?: { raio_px?: number; intensidade?: number } | null } | undefined)?.brilho_destaque;
  if (b && typeof b.raio_px === 'number' && (b.intensidade ?? 1) > 0 && b.raio_px > L.brilhoDestaqueRaioMaxPx) problemas.push(`tipografia.brilho_destaque.raio_px de ${b.raio_px} px (máximo ${L.brilhoDestaqueRaioMaxPx})`);
  return problemas.length
    ? [{ id: `sombra-estilo/${estilo.id}`, regra: 'sombra-estilo', categoria: 'visual', estado: 'falha', camada: 'composicao', mensagem: `O estilo ${estilo.id} tem sombra que vira halo: ${problemas.join('; ')}.`, dica: 'Sombras curtas e nítidas: o contraste vem do contorno, da caixa ou do lugar, não do halo.', medidas: { problemas } }]
    : [ok('sombra-estilo', `As sombras do estilo ${estilo.id} são curtas e nítidas.`)];
}
