// Regras de QA do estilo Estúdio Noir (V21). Só avisos: direção, não defeito técnico.
//
// - `noir-vermelho-excesso`: o vermelho é escasso. No máximo 1 palavra vermelha a cada ~6 s e nunca
//   duas na mesma tela. Contam as palavras da legenda no papel vermelho (a `emocao` da `composicao`,
//   manuscrita no acento) e os blocos que pintam no acento (valor com brilho, card de número, ênfase...).
// - `noir-pranchetas-seguidas`: entre 2 pranchetas (ou quadros emoldurados), pelo menos 2 s de estúdio.
// - `noir-prancheta-sem-objeto`: uma ideia por prancheta, com o objeto (ícone, foto) sobre a grade.
//
// Chamado pelo `qa` quando o estilo do plano é o `estudio-noir` (comandos/qa.ts).

import type { ItemQa } from './qa.ts';
import type { PlanoLegenda } from './legenda.ts';

export const ID_ESTUDIO_NOIR = 'estudio-noir';

/** Limiares das regras de direção (R6; `references/estilos/estudio-noir.md`). */
export const LIMIARES_NOIR = {
  /** Intervalo mínimo entre duas palavras vermelhas (s). */
  vermelhoIntervaloS: 6,
  /** Estúdio mínimo entre duas pranchetas (s). */
  estudioEntrePranchetasS: 2,
} as const;

/** Blocos que pintam uma palavra ou número no acento (o vermelho do estilo). */
export const BLOCOS_VERMELHOS: ReadonlySet<string> = new Set(['valor-brilho', 'card-numero', 'numero-gigante', 'enfase-palavra', 'gancho-cinetico', 'sublinhado-desenhado', 'circulo-desenhado']);
/** Telas cheias claras do estilo. */
export const BLOCOS_PRANCHETA: ReadonlySet<string> = new Set(['prancheta', 'quadro-emoldurado']);

export type EventoNoir = { id: string; bloco?: string | null; quadros: readonly [number, number] | number[]; parametros?: Readonly<Record<string, unknown>> };
export type Vermelho = { t: number; fim: number; origem: string; texto: string };

const r3 = (x: number) => Math.round(x * 1000) / 1000;

/** O papel da legenda `composicao` que sai no acento (o vermelho), ou null. */
function papelVermelho(legenda: PlanoLegenda | null): string | null {
  const comp = (legenda as { composicao?: Record<string, { cor?: string | null }> } | null)?.composicao;
  if (!comp) return null;
  for (const [papel, c] of Object.entries(comp)) if (c?.cor && /acento\b|acento\)/.test(c.cor) && !/acento-2/.test(c.cor)) return papel;
  return null;
}

/** Os instantes vermelhos do vídeo (s), em ordem: palavras da legenda no papel vermelho e blocos no acento. */
export function vermelhosDoVideo(legenda: PlanoLegenda | null, eventos: readonly EventoNoir[], fps: number): Vermelho[] {
  const out: Vermelho[] = [];
  const papel = papelVermelho(legenda);
  if (legenda && papel) {
    for (const f of legenda.frases) {
      for (const p of f.palavras) {
        if (p.papel === papel) out.push({ t: r3(p.quadro / fps), fim: r3(f.quadroFim / fps), origem: `legenda/${f.id}`, texto: p.exibido.replace(/\n/g, '') });
      }
    }
  }
  for (const e of eventos) {
    if (!e.bloco || !BLOCOS_VERMELHOS.has(e.bloco)) continue;
    const texto = String(e.parametros?.valor ?? e.parametros?.palavra ?? e.parametros?.texto ?? e.parametros?.frase ?? e.bloco);
    out.push({ t: r3(e.quadros[0]! / fps), fim: r3(e.quadros[1]! / fps), origem: e.id, texto });
  }
  return out.sort((a, b) => a.t - b.t);
}

/** As regras do Estúdio Noir sobre o plano (legenda e eventos). */
export function analisarEstudioNoir(e: { legenda: PlanoLegenda | null; eventos: readonly EventoNoir[]; fps: number }): ItemQa[] {
  const itens: ItemQa[] = [];
  const vermelhos = vermelhosDoVideo(e.legenda, e.eventos, e.fps);
  for (let i = 1; i < vermelhos.length; i++) {
    const a = vermelhos[i - 1]!, b = vermelhos[i]!;
    const gap = b.t - a.t;
    const mesmaTela = b.t < a.fim;
    if (gap >= LIMIARES_NOIR.vermelhoIntervaloS && !mesmaTela) continue;
    itens.push({
      id: `noir-vermelho-excesso@${b.t.toFixed(2)}`,
      regra: 'noir-vermelho-excesso',
      categoria: 'visual',
      estado: 'aviso',
      camada: 'plano',
      t: b.t,
      inicio: a.t,
      fim: b.t,
      mensagem: mesmaTela
        ? `Duas palavras vermelhas na mesma tela: "${a.texto}" (${a.t.toFixed(1)} s) e "${b.texto}" (${b.t.toFixed(1)} s).`
        : `Vermelho de novo ${gap.toFixed(1)} s depois: "${a.texto}" (${a.t.toFixed(1)} s) e "${b.texto}" (${b.t.toFixed(1)} s); o estilo pede no máximo 1 a cada ~${LIMIARES_NOIR.vermelhoIntervaloS} s.`,
      dica: 'Guarde o vermelho para o dinheiro e a emoção que viram a história: tire o papel `emocao` da outra palavra (legenda.papeis com papel "normal") ou troque o bloco por um sem acento.',
      medidas: { intervaloS: r3(gap), mesmaTela, a: a.origem, b: b.origem },
    });
  }
  const pranchetas = e.eventos.filter((x) => x.bloco && BLOCOS_PRANCHETA.has(x.bloco)).sort((a, b) => a.quadros[0]! - b.quadros[0]!);
  for (let i = 1; i < pranchetas.length; i++) {
    const a = pranchetas[i - 1]!, b = pranchetas[i]!;
    const estudio = (b.quadros[0]! - a.quadros[1]!) / e.fps;
    if (estudio >= LIMIARES_NOIR.estudioEntrePranchetasS) continue;
    itens.push({
      id: `noir-pranchetas-seguidas@${r3(b.quadros[0]! / e.fps).toFixed(2)}`,
      regra: 'noir-pranchetas-seguidas',
      categoria: 'visual',
      estado: 'aviso',
      camada: 'plano',
      t: r3(b.quadros[0]! / e.fps),
      inicio: r3(a.quadros[1]! / e.fps),
      fim: r3(b.quadros[0]! / e.fps),
      instancia: b.id,
      bloco: b.bloco ?? null,
      mensagem: `Só ${Math.max(0, estudio).toFixed(1)} s de estúdio entre ${a.id} e ${b.id}; o estilo pede pelo menos ${LIMIARES_NOIR.estudioEntrePranchetasS} s (a prancheta explica, o estúdio conta).`,
      dica: 'Junte as duas numa prancheta com a variante troca (troca, troca_s) ou deixe a pessoa falar entre elas.',
      medidas: { estudioS: r3(estudio) },
    });
  }
  for (const p of pranchetas) {
    if (p.bloco !== 'prancheta') continue;
    const objetos = p.parametros?.objetos;
    const temObjeto = String(p.parametros?.imagem ?? '').trim() !== '' || (Array.isArray(objetos) ? objetos.length > 0 : objetos === undefined || String(objetos).trim() !== '');
    if (temObjeto) continue;
    itens.push({ id: `noir-prancheta-sem-objeto/${p.id}`, regra: 'noir-prancheta-sem-objeto', categoria: 'visual', estado: 'aviso', camada: 'plano', instancia: p.id, bloco: 'prancheta', mensagem: `${p.id}: a prancheta está sem objeto sobre a grade.`, dica: 'Ponha 1 a 3 ícones (objetos) ou o extra do usuário (imagem) que a frase cita.' });
  }
  if (!itens.length) {
    itens.push({
      id: 'estudio-noir',
      regra: 'estudio-noir',
      categoria: 'visual',
      estado: 'ok',
      mensagem: `Direção do Estúdio Noir ok: ${vermelhos.length} palavra(s) vermelha(s) espaçadas (≥ ${LIMIARES_NOIR.vermelhoIntervaloS} s) e ${pranchetas.length} prancheta(s) com estúdio entre elas.`,
      medidas: { vermelhos: vermelhos.map((v) => ({ t: v.t, texto: v.texto })), pranchetas: pranchetas.length },
    });
  }
  return itens;
}
