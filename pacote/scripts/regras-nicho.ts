// Regras de nicho (V20): o estilo de um nicho regulado (saúde, direito, finanças...) traz em
// `regras_conteudo` os termos que a norma do conselho desaconselha (promessa de resultado,
// sensacionalismo, depoimento, preço...) e o que precisa aparecer (credencial, aviso padrão).
//
// Tudo aqui só AVISA: nunca bloqueia e nunca reescreve a fala. A decisão é do criador.
// O agente confere o roteiro antes de editar (`seueditor estilo regras`) e o QA confere a fala
// editada (avisos `regra-nicho-<id>`, `credencial-ausente`, `assinatura-ausente`, `aviso-padrao-ausente`).

import type { RegrasConteudo } from './estilo.ts';
import { normalizarPalavra, type PalavraLegenda } from './legenda.ts';
import { textoCredencial, type Credencial } from './perfil.ts';
import type { ItemQa } from './qa.ts';

/** Um termo proibido achado na fala ou no roteiro. `inicio`/`fim` em s (só na fala cronometrada). */
export type OcorrenciaRegra = { regra: string; codigo: string; termo: string; trecho: string; mensagem: string; inicio?: number; fim?: number };

const fmt = (s: number) => `${s.toFixed(1).replace('.', ',')} s`;

/** Palavras comparáveis de um termo ("100%" → ["100"], "sem risco" → ["sem", "risco"]). */
function chavesDoTermo(termo: string): string[] {
  return termo.split(/\s+/).map(normalizarPalavra).filter(Boolean);
}

/**
 * Procura os termos proibidos numa sequência de palavras (fala cronometrada ou roteiro em texto).
 * Casa a sequência inteira do termo, sem diferença de acento, caixa e pontuação; um termo de uma
 * palavra também casa como prefixo de 5+ letras ("garantido" casa "garantida", "garantidos").
 */
export function verificarRegras(regras: RegrasConteudo | undefined, palavras: readonly (PalavraLegenda | string)[]): OcorrenciaRegra[] {
  if (!regras?.proibidos?.length) return [];
  const textos = palavras.map((p) => (typeof p === 'string' ? p : p.texto));
  const chaves = textos.map(normalizarPalavra);
  const out: (OcorrenciaRegra & { pos: number })[] = [];
  for (const r of regras.proibidos) {
    for (const termo of r.termos) {
      const t = chavesDoTermo(termo);
      if (!t.length) continue;
      const casa = (c: string, k: string) => c === k || (t.length === 1 && k.length >= 5 && c.startsWith(k.slice(0, Math.max(5, k.length - 2))));
      for (let i = 0; i + t.length <= chaves.length; i++) {
        if (!t.every((k, j) => casa(chaves[i + j]!, k))) continue;
        const a = Math.max(0, i - 4);
        const b = Math.min(textos.length, i + t.length + 4);
        const trecho = `${a > 0 ? '…' : ''}${textos.slice(a, b).join(' ')}${b < textos.length ? '…' : ''}`;
        const p0 = palavras[i];
        const p1 = palavras[i + t.length - 1];
        const tempo = typeof p0 === 'object' && typeof p1 === 'object' ? { inicio: p0.inicio, fim: p1.fim } : {};
        out.push({
          pos: i,
          regra: r.id,
          codigo: `regra-nicho-${r.id}`,
          termo,
          trecho,
          mensagem: `${r.mensagem} Trecho${'inicio' in tempo ? ` em ${fmt(tempo.inicio!)}` : ''}: "${trecho}".`,
          ...tempo,
        });
      }
    }
  }
  // Um aviso por posição: dois termos da mesma regra que começam na mesma palavra ("emagreça" pelo
  // prefixo e "emagrecer rápido") contam uma vez (V31: antes a chave era o trecho, que muda com o
  // tamanho do termo, e o aviso saía duas vezes).
  const vistos = new Set<string>();
  return out
    .sort((x, y) => x.pos - y.pos)
    .filter((o) => {
      const k = `${o.regra}@${o.pos}`;
      if (vistos.has(k)) return false;
      vistos.add(k);
      return true;
    })
    .map(({ pos: _pos, ...o }) => o);
}

/** O estilo exige a credencial e o perfil não tem conselho e registro? Devolve a mensagem, ou null. */
export function credencialAusente(regras: RegrasConteudo | undefined, credencial: Credencial | undefined): string | null {
  if (!regras?.exigidos?.includes('credencial')) return null;
  if (textoCredencial(credencial)) return null;
  const falta = [!credencial?.conselho && 'conselho (com a UF, ex.: CRM-SP)', !credencial?.registro && 'registro'].filter(Boolean).join(' e ');
  return `O estilo pede a credencial profissional${regras.conselho ? ` (${regras.conselho})` : ''}, mas o perfil.md não tem ${falta}.`;
}

/**
 * Itens do QA para as regras de nicho (todos `aviso`, nunca `falha`): um `regra-nicho-<id>` por
 * trecho da fala, `credencial-ausente` (perfil sem conselho e registro), `assinatura-ausente`
 * (credencial exigida e nenhuma assinatura no plano) e `aviso-padrao-ausente`.
 */
export function analisarRegrasNicho(e: {
  regras: RegrasConteudo | undefined;
  palavras: readonly PalavraLegenda[];
  credencial: Credencial | undefined;
  eventos: readonly { bloco?: string | null; parametros: Record<string, unknown> }[];
}): ItemQa[] {
  const rc = e.regras;
  if (!rc) return [];
  const itens: ItemQa[] = [];
  const arred = (x: number) => Math.round(x * 1000) / 1000;
  for (const o of verificarRegras(rc, e.palavras)) {
    itens.push({
      id: `${o.codigo}@${(o.inicio ?? 0).toFixed(2)}`,
      regra: o.codigo,
      categoria: 'visual',
      estado: 'aviso',
      camada: 'plano',
      ...(o.inicio !== undefined ? { t: arred(o.inicio), inicio: arred(o.inicio), fim: arred(o.fim ?? o.inicio) } : {}),
      mensagem: o.mensagem,
      dica: `Só um aviso${rc.norma ? ` (${rc.norma})` : ''}: a fala não é alterada. Se quiser, corte o trecho ou regrave a frase.`,
      medidas: { termo: o.termo, trecho: o.trecho },
    });
  }
  const assinaturas = e.eventos.filter((x) => x.bloco === 'assinatura-profissional' || x.bloco === 'carimbo-medico' || x.bloco === 'assinatura-oab'); // V23: o carimbo do Prontuário conta; V24: a assinatura-oab vale como credencial
  const falta = credencialAusente(rc, e.credencial);
  if (falta) {
    itens.push({ id: 'credencial-ausente', regra: 'credencial-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: falta, dica: 'Preencha `conselho` (com a UF) e `registro` na seção Marca do perfil.md e componha de novo.' });
  }
  if (rc.exigidos?.includes('credencial') && !assinaturas.some((x) => x.parametros.modo !== 'aviso')) {
    itens.push({ id: 'assinatura-ausente', regra: 'assinatura-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: 'O estilo pede a credencial na tela, mas o plano não tem o bloco assinatura-profissional.', dica: 'Ponha um evento `assinatura-profissional` nos primeiros 3 s (o compor preenche nome e credencial com o perfil.md).' });
  }
  if (rc.exigidos?.includes('aviso') && !assinaturas.some((x) => x.parametros.modo === 'aviso')) {
    itens.push({ id: 'aviso-padrao-ausente', regra: 'aviso-padrao-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: `O estilo pede o aviso "${rc.aviso_padrao ?? ''}" no vídeo, mas o plano não tem a assinatura-profissional no modo aviso.`, dica: 'Ponha um evento `assinatura-profissional` com `modo: "aviso"` no último segundo ou junto do CTA.' });
  }
  return itens.length ? itens : [{ id: 'regras-nicho', regra: 'regras-nicho', categoria: 'visual', estado: 'ok', mensagem: 'A fala não tem termos que as regras de nicho do estilo desaconselham, e a credencial e o aviso estão no vídeo.' }];
}
