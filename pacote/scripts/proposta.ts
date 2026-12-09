// D27: a proposta ao criador. Antes de montar o vídeo, o agente mostra o plano em palavras simples
// (quando, o que a pessoa fala, o que entra) e os vídeos de apoio (B-roll) que deixariam cada
// momento melhor. O criador discute no chat ou manda os vídeos; só depois o vídeo é montado.
//
// Lê o decupagem.json cru (não exige as cenas criadas: a proposta vem antes do `cena criar`).

import type { BlocoMotion } from './catalogo.ts';
import type { Decupagem, EventoPlano, ExtraPlano, PalavraFalada } from './decupagem.ts';

export type TipoLinha = 'texto' | 'animacao' | 'camera' | 'cor' | 'enquadramento' | 'broll' | 'extra' | 'chamada' | 'efeito';

export type LinhaProposta = {
  inicio: number;
  fim: number;
  /** "0:21" (tempo do vídeo já cortado). */
  quando: string;
  fala: string;
  tipo: TipoLinha;
  /** O que entra, em palavras simples. */
  oque: string;
  /** Vídeo de apoio pedido ao criador (o `oque` é a alternativa sem ele). */
  broll?: string;
  /** Id do evento, trecho ou extra no plano. */
  ref: string;
};

export type MudancasProposta = { novas: string[]; mudaram: string[]; sairam: LinhaProposta[] };

export type Proposta = {
  linhas: LinhaProposta[];
  pedidos: { quando: string; broll: string; ref: string }[];
  /** O que mandar ao criador nesta rodada (já termina com a pergunta). */
  texto: string;
  /** A tabela inteira, com Novo/Mudou marcados (é o que vai para proposta.md). */
  completo: string;
  /** A pergunta do fim, que muda se há pedido de vídeo e se é uma rodada de ajuste. */
  fechamento: string;
  /** null na primeira proposta; nas seguintes, o que mudou desde a anterior. */
  mudancas: MudancasProposta | null;
  /** 'inteira' (primeira vez, nada mudou ou 3+ mudanças) ou 'so-mudancas' (1 ou 2). */
  modo: 'inteira' | 'so-mudancas';
};

/** Até quantas mudanças a rodada de ajuste mostra só as linhas que mudaram. Acima disso, o plano inteiro. */
export const LIMITE_SO_MUDANCAS = 2;

const ROTULO: Record<TipoLinha, string> = {
  texto: 'Texto na tela',
  animacao: 'Animação',
  camera: 'Câmera',
  cor: 'Cor',
  enquadramento: 'Enquadramento',
  broll: 'B-roll',
  extra: 'Seu material',
  chamada: 'Chamada final',
  efeito: 'Efeito',
};

const ILUSTRACAO: Record<string, string> = {
  predio: 'o prédio',
  mapa: 'o mapa',
  planta: 'a planta',
  'rosto-anatomia': 'o rosto com os músculos',
  corpo: 'o corpo',
  produto: 'o produto',
  'grafico-objeto': 'o dinheiro',
};

const LAYOUT: Record<string, string> = {
  'tela-cheia': 'Você volta para a tela cheia',
  janela: 'Você numa janela, com espaço para a animação',
  'metade-inferior': 'Tela dividida: você embaixo, a animação em cima',
  'metade-superior': 'Tela dividida: você em cima, a animação embaixo',
  grade: 'Seu vídeo repetido em grade',
  pip: 'Você numa janelinha no canto',
};

const LOOK: Record<string, string> = {
  pb: 'Preto e branco',
  tinta: 'O vídeo numa cor só',
  moody: 'Mais escuro, clima de tensão',
  quente: 'Tom mais quente',
  frio: 'Tom mais frio',
  'flash-cor': 'Flash de cor rápido',
};

/** 21.3 → "0:21". */
export function tempoCurto(s: number): string {
  const t = Math.max(0, Math.floor(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
}

function curta(s: string, max = 80): string {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length <= max ? t : t.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

function falaDoTrecho(x: { fala?: string; inicio: number; fim: number }, palavras?: PalavraFalada[]): string {
  if (x.fala?.trim()) return curta(x.fala);
  if (!palavras) return '';
  return curta(palavras.filter((p) => p.inicio < x.fim && p.fim > x.inicio).map((p) => p.texto).join(' '));
}

/** O primeiro texto dos parâmetros que aparece na tela (texto, palavra, valor...). */
function textoDosParametros(p: Record<string, unknown>): string {
  for (const k of ['texto', 'palavra', 'frase', 'valor', 'titulo', 'chamada', 'mito', 'antes']) {
    const v = p[k];
    if (typeof v === 'string' && v.trim()) return v.replace(/\*/g, '').trim();
    if (typeof v === 'number') return `${p.prefixo ?? ''}${p.prefixo ? ' ' : ''}${v}${p.sufixo ?? ''}`.trim();
  }
  for (const k of ['itens', 'linhas', 'clipes']) {
    const v = p[k];
    if (Array.isArray(v) && v.length) return v.map((x) => String(x).split('|')[0]).join(', ');
  }
  return '';
}

function tipoDoBloco(def: BlocoMotion): TipoLinha {
  if (def.camada === 'camera' || def.funcao === 'enquadramento') return 'camera';
  if (def.funcao === 'cta') return 'chamada';
  if (def.funcao === 'transicao' || def.funcao === 'overlay_ambiente') return 'efeito';
  if (['enfase_palavra', 'gancho', 'numero_dado', 'lista_passos'].includes(def.funcao)) return 'texto';
  return 'animacao';
}

function descreverCena(e: EventoPlano): string {
  const ils = new Set<string>();
  const p = e.parametros ?? {};
  if (typeof p.ilustracao === 'string') ils.add(p.ilustracao);
  for (const et of e.etapas ?? []) {
    const i = (et as { estado?: { ilustracao?: unknown } }).estado?.ilustracao;
    if (typeof i === 'string') ils.add(i);
  }
  const nomes = [...ils].map((i) => ILUSTRACAO[i] ?? i);
  if (e.padrao === 'explicacao-continua') return nomes.length ? `Painel que se transforma a cada frase: ${nomes.join(', ')}` : 'Painel que se transforma a cada frase';
  if (nomes.length) return `Desenho animado de ${nomes.join(' e ')}`;
  return 'Animação feita para esta frase';
}

/** Linhas seguidas com a mesma fala viram uma linha só na tabela (o que entra junto, separado por +). */
function agrupar(linhas: LinhaProposta[]): LinhaProposta[][] {
  const grupos: LinhaProposta[][] = [];
  for (const l of linhas) {
    const g = grupos[grupos.length - 1];
    if (g && l.fala && g[0]!.fala === l.fala) g.push(l);
    else grupos.push([l]);
  }
  return grupos;
}

function mesmaLinha(a: LinhaProposta, b: LinhaProposta): boolean {
  return a.tipo === b.tipo && a.oque === b.oque && (a.broll ?? '') === (b.broll ?? '') && tempoCurto(a.inicio) === tempoCurto(b.inicio) && tempoCurto(a.fim) === tempoCurto(b.fim);
}

/** Compara pelo `ref` (id no plano) com a proposta anterior. */
export function compararPropostas(anterior: LinhaProposta[], atual: LinhaProposta[]): MudancasProposta {
  const antes = new Map(anterior.map((l) => [l.ref, l]));
  const agora = new Set(atual.map((l) => l.ref));
  const novas: string[] = [];
  const mudaram: string[] = [];
  for (const l of atual) {
    const a = antes.get(l.ref);
    if (!a) novas.push(l.ref);
    else if (!mesmaLinha(a, l)) mudaram.push(l.ref);
  }
  return { novas, mudaram, sairam: anterior.filter((l) => !agora.has(l.ref)) };
}

export function gerarProposta(
  dec: Decupagem,
  catalogo: BlocoMotion[],
  info: { duracaoS: number; palavras?: PalavraFalada[]; nomeEstilo?: string; anterior?: LinhaProposta[] },
): Proposta {
  const porId = new Map(catalogo.map((b) => [b.id, b]));
  const linhas: LinhaProposta[] = [];
  const linha = (x: { inicio: number; fim: number; fala?: string }, tipo: TipoLinha, oque: string, ref: string, broll?: string) =>
    linhas.push({ inicio: x.inicio, fim: x.fim, quando: tempoCurto(x.inicio), fala: falaDoTrecho(x, info.palavras), tipo, oque: curta(oque, 160), ref, ...(broll?.trim() ? { broll: curta(broll, 160) } : {}) });

  for (const e of dec.eventos ?? []) {
    const def = e.bloco ? porId.get(e.bloco) : undefined;
    const tipo: TipoLinha = def ? tipoDoBloco(def) : 'animacao';
    let oque = e.sugestao?.trim() ?? '';
    if (!oque) {
      if (def) {
        const txt = textoDosParametros(e.parametros ?? {});
        oque = tipo === 'camera' ? 'aproxima no seu rosto' : txt ? `“${txt}”` : def.nome;
      } else oque = descreverCena(e);
    }
    linha(e, tipo, oque, e.id, e.broll_sugerido);
  }
  for (const x of (dec.extras ?? []) as ExtraPlano[]) {
    const oque = `${x.tipo === 'broll' ? 'Seu vídeo' : 'Seu print'}${x.descricao ? `: ${x.descricao}` : ''}`;
    linha(x, 'extra', oque, x.id);
  }
  for (const [i, t] of (dec.layout?.trechos ?? []).entries()) linha(t, 'enquadramento', t.sugestao?.trim() || LAYOUT[t.layout] || t.layout, `layout[${i}]`);
  for (const [i, t] of (dec.looks?.trechos ?? []).entries()) linha(t, 'cor', t.sugestao?.trim() || LOOK[t.look] || t.look, `looks[${i}]`);
  linhas.sort((a, b) => a.inicio - b.inicio || a.fim - b.fim);

  const pedidos = linhas.filter((l) => l.broll).map((l) => ({ quando: l.quando, broll: l.broll!, ref: l.ref }));
  const mudancas = info.anterior ? compararPropostas(info.anterior, linhas) : null;
  const marca = (ref: string) => (mudancas?.novas.includes(ref) ? '**Novo:** ' : mudancas?.mudaram.includes(ref) ? '**Mudou:** ' : '');
  const nMudancas = mudancas ? mudancas.novas.length + mudancas.mudaram.length + mudancas.sairam.length : 0;
  const modo: Proposta['modo'] = nMudancas > 0 && nMudancas <= LIMITE_SO_MUDANCAS ? 'so-mudancas' : 'inteira';
  const cel = (s: string) => s.replace(/\|/g, '/');
  const linhaTabela = (g: LinhaProposta[]) => {
    const oque = g.map((l) => marca(l.ref) + (l.broll ? `**B-roll:** ${l.broll}. Se não tiver: ${l.oque}` : `${ROTULO[l.tipo]}: ${l.oque}`)).join(' + ');
    const l = g[0]!;
    return `| ${l.quando} | ${l.fala ? `“${cel(l.fala)}”` : '—'} | ${cel(oque)} |`;
  };
  const saiu = mudancas?.sairam.length
    ? ['', '**Saiu:**', ...mudancas.sairam.map((l) => `- ${l.quando}: ${ROTULO[l.tipo]}: ${l.oque}`)]
    : [];
  const listaPedidos = pedidos.length
    ? ['', '**Vídeos que deixariam melhor** (opcional; vídeo em pé, de 3 a 5 segundos):', ...pedidos.map((p, i) => `${i + 1}. ${p.quando}: ${p.broll}`)]
    : [];
  const ajuste = nMudancas > 0;
  const fechamento = ajuste
    ? pedidos.length
      ? 'Assim fica bom? Se sim, eu monto. Se tiver algum desses vídeos, manda aqui que eu encaixo.'
      : 'Assim fica bom? Se sim, eu monto.'
    : pedidos.length
      ? 'Quer mudar alguma coisa? Se tiver algum desses vídeos, manda aqui que eu encaixo. Se estiver bom, é só dizer *pode seguir*.'
      : 'Quer mudar alguma coisa? Se estiver bom, é só dizer *pode seguir*.';
  const cabecalhoTabela = ['| Quando | Você fala | O que entra |', '|---|---|---|'];
  const completo = [
    `**O plano do seu vídeo** (${tempoCurto(info.duracaoS)} depois dos cortes${info.nomeEstilo ? `, estilo ${info.nomeEstilo}` : ''})`,
    '',
    ...cabecalhoTabela,
    ...agrupar(linhas).map(linhaTabela),
    ...saiu,
    ...listaPedidos,
  ].join('\n');
  const soMudancas = [
    '**O que mudou no plano**',
    '',
    ...(agrupar(linhas).some((g) => g.some((l) => marca(l.ref))) ? [...cabecalhoTabela, ...agrupar(linhas).filter((g) => g.some((l) => marca(l.ref))).map(linhaTabela)] : []),
    ...saiu,
    ...listaPedidos,
  ].join('\n');
  const texto = `${modo === 'so-mudancas' ? soMudancas : completo}\n\n${fechamento}`;
  return { linhas, pedidos, texto, completo, fechamento, mudancas, modo };
}
