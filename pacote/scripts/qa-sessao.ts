// V30: regras do QA próprias do estilo Sessão (psicologia e bem-estar).
//
// O `qa` chama `analisarSessao` só quando o plano usa o estilo `sessao`. Uma regra é `falha` (o
// exercício de respiração cortado no meio quebra a proposta); as outras são avisos de direção.
// - `sessao-respire-com-corte` (falha): uma junção da timeline cai dentro do `respire-comigo`.
// - `sessao-bloco-de-energia` (aviso): bloco do repertório de energia que o Sessão deixa de fora.
// - `sessao-look-bloqueado` (aviso): look que o Sessão bloqueia (pb, tinta, flash-cor, frio).
// - `sessao-sfx-denso` (aviso): dois SFX a menos de `som.sfx.intervalo_min_ms` (8 s no Sessão).
// - `sessao-psicologo-sem-crp` (aviso): a fala diz "psicólogo(a)" e o perfil não tem conselho e registro.

import type { ItemQa } from './qa.ts';

/** Blocos de energia que ficam fora do Sessão (ticket V30, "Ficam fora"). */
export const BLOCOS_DE_ENERGIA: readonly string[] = [
  'glitch-rgb', 'texto-glitch', 'texto-neon', 'scanlines', 'zoom-impacto', 'borrao-movimento', 'flash-transicao', 'titulo-impacto',
  'gancho-cartaz', 'palavra-roleta', 'palavra-por-batida', 'numero-gigante', 'fitas-cruzadas', 'clones-pessoa', 'hud-rastreamento',
  'rasgo-papel', 'notificacao', 'prompt-digitando',
];
/** Looks que o Sessão bloqueia (o `quente` leve é o sugerido). */
export const LOOKS_BLOQUEADOS: readonly string[] = ['pb', 'tinta', 'flash-cor', 'frio'];

const arred = (x: number) => Math.round(x * 1000) / 1000;
const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function analisarSessao(e: {
  fps: number;
  juncoes: readonly number[];
  eventos: readonly { id: string; bloco?: string | null; quadros: [number, number] }[];
  looks: readonly { look: string; inicio: number; fim: number }[];
  /** Disparos de SFX da mixagem (`audio-final.json`), em s. */
  sfx: readonly { id: string; t: number }[];
  intervaloSfxMs: number | null;
  palavras: readonly { texto: string; inicio: number }[];
  /** Conselho e registro preenchidos no perfil.md. */
  temCredencial: boolean;
}): ItemQa[] {
  const itens: ItemQa[] = [];
  const s = (q: number) => q / e.fps;

  // Respiração sem corte: nenhuma junção estritamente dentro do bloco.
  for (const ev of e.eventos.filter((x) => x.bloco === 'respire-comigo')) {
    const [a, b] = [s(ev.quadros[0]), s(ev.quadros[1])];
    const dentro = e.juncoes.filter((t) => t > a + 1e-3 && t < b - 1e-3);
    itens.push(
      dentro.length
        ? {
            id: `sessao-respire-com-corte@${arred(a)}`, regra: 'sessao-respire-com-corte', categoria: 'ritmo', estado: 'falha', camada: 'cortes', instancia: ev.id, bloco: 'respire-comigo',
            t: arred(dentro[0]!), inicio: arred(a), fim: arred(b),
            mensagem: `${ev.id}: o exercício de respiração tem ${dentro.length} corte(s) no meio (${dentro.map((t) => `${t.toFixed(2)} s`).join(', ')}); quem respira junto perde o compasso.`,
            dica: 'Desfaça os cortes desse trecho (`cortes decidir` mantendo o silêncio) ou mova o bloco para um trecho contínuo da gravação.',
            medidas: { juncoes: dentro.map(arred) },
          }
        : { id: `sessao-respire-com-corte@${arred(a)}`, regra: 'sessao-respire-com-corte', categoria: 'ritmo', estado: 'ok', instancia: ev.id, mensagem: `${ev.id}: o exercício de respiração roda sem cortes.` },
    );
  }
  for (const ev of e.eventos.filter((x) => x.bloco && BLOCOS_DE_ENERGIA.includes(x.bloco))) {
    itens.push({
      id: `sessao-bloco-de-energia@${ev.id}`, regra: 'sessao-bloco-de-energia', categoria: 'ritmo', estado: 'aviso', camada: 'plano', instancia: ev.id, bloco: ev.bloco ?? null,
      t: arred(s(ev.quadros[0])),
      mensagem: `${ev.id}: o bloco ${ev.bloco} é do repertório de energia, que o Sessão deixa de fora (a edição desacelera de propósito).`,
      dica: 'Troque por um bloco calmo: linha-calma, nomeando-emocao, frase-desfoque, lista-progressiva, card-vidro ou pergunta-para-voce.',
    });
  }
  for (const l of e.looks.filter((x) => LOOKS_BLOQUEADOS.includes(x.look))) {
    itens.push({
      id: `sessao-look-bloqueado@${arred(l.inicio)}`, regra: 'sessao-look-bloqueado', categoria: 'visual', estado: 'aviso', camada: 'plano', t: arred(l.inicio), inicio: arred(l.inicio), fim: arred(l.fim),
      mensagem: `O look ${l.look} (${l.inicio.toFixed(2)}–${l.fim.toFixed(2)} s) não combina com o Sessão (bloqueados: ${LOOKS_BLOQUEADOS.join(', ')}).`,
      dica: 'Use o quente leve ou nenhum look.',
    });
  }
  if (e.intervaloSfxMs && e.intervaloSfxMs > 0) {
    const ord = [...e.sfx].sort((a, b) => a.t - b.t);
    for (let i = 1; i < ord.length; i++) {
      const d = ord[i]!.t - ord[i - 1]!.t;
      if (d * 1000 < e.intervaloSfxMs - 1) {
        itens.push({
          id: `sessao-sfx-denso@${arred(ord[i]!.t)}`, regra: 'sessao-sfx-denso', categoria: 'audio', estado: 'aviso', camada: 'mixagem', t: arred(ord[i]!.t),
          mensagem: `Dois SFX a ${d.toFixed(1)} s um do outro (${ord[i - 1]!.id} e ${ord[i]!.id}); no Sessão, no máximo 1 a cada ${(e.intervaloSfxMs / 1000).toFixed(0)} s.`,
          dica: 'Tire o SFX do evento menos importante (`sfx: "nenhum"` no evento) e mixe de novo.',
        });
      }
    }
  }
  const psi = e.palavras.find((p) => /^psicolog[oa]s?\b/.test(sem(p.texto).replace(/[^a-z]/g, '')));
  if (psi && !e.temCredencial) {
    itens.push({
      id: 'sessao-psicologo-sem-crp', regra: 'sessao-psicologo-sem-crp', categoria: 'visual', estado: 'aviso', camada: 'plano', t: arred(psi.inicio),
      mensagem: `A fala diz "${psi.texto}" (${psi.inicio.toFixed(2)} s), mas o perfil.md não tem conselho e registro: quem se apresenta como psicólogo precisa do CRP visível.`,
      dica: 'Se for psicólogo(a), preencha `conselho: CRP-UF` e `registro` no perfil.md e ponha a assinatura-profissional; se não for, evite se apresentar como psicólogo(a).',
    });
  }
  return itens;
}
