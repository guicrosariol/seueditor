// QA de direção do Caderno de Receita (V26). Só avisos (a direção é do agente; o QA aponta).
//
// - `caderno-dica-da-vo-repetida`: a `dica-da-vo` é uma por vídeo.
// - `caderno-look-frio`: nunca `frio`, `pb` nem `tinta` em comida (a comida perde a cor; ticket V26).
// - `caderno-lista-sem-tique`: a `lista-ingredientes` no modo ticar sem `marcas` (as âncoras não foram
//   ouvidas): os tiques caem em instantes fixos, fora da fala.
// - Regras de nutrição (o ticket pede "só quando o perfil indica nutricionista ou o roteiro fala de
//   dieta"): `credencial-ausente` e `assinatura-ausente` quando o perfil é de nutrição (nicho com
//   "nutri" ou conselho CRN); `aviso-padrao-ausente` quando a fala fala de dieta. Os termos de
//   `promessa` (regras_conteudo) correm no QA comum do V20, que só acusa o que a fala diz.

import { credencialAusente } from './regras-nicho.ts';
import { normalizarPalavra, type PalavraLegenda } from './legenda.ts';
import type { Credencial } from './perfil.ts';
import type { ItemQa } from './qa.ts';
import type { RegrasConteudo } from './estilo.ts';

export { ID_CADERNO_DE_RECEITA } from './caderno-de-receita.ts';

/** Telas cheias opacas do estilo (a página do caderno): sob elas a pessoa não aparece e o QA não mede o rosto. */
export const BLOCOS_PAGINA_CADERNO: ReadonlySet<string> = new Set(['pagina-virando', 'foto-fita']);

/** Looks que tiram a cor da comida. */
export const LOOKS_PROIBIDOS_COMIDA: ReadonlySet<string> = new Set(['frio', 'pb', 'tinta']);

/** Palavras que marcam conteúdo de dieta (sem acento, minúsculas; prefixos com 5+ letras). */
export const TERMOS_DIETA: readonly string[] = ['dieta', 'emagrec', 'caloria', 'kcal', 'lowcarb', 'low', 'detox', 'jejum', 'perder peso', 'deficit', 'macros', 'proteina', 'nutricion'];

type EventoQa = { id: string; bloco: string | null; quadros: [number, number]; parametros: Record<string, unknown> };
type LookQa = { look: string; quadros: [number, number] };

/** A fala fala de dieta? Devolve o primeiro termo achado (com o instante), ou null. */
export function falaDeDieta(palavras: readonly PalavraLegenda[]): { termo: string; inicio: number } | null {
  const norm = palavras.map((p) => ({ n: normalizarPalavra(p.texto), inicio: p.inicio }));
  for (let i = 0; i < norm.length; i++) {
    const a = norm[i]!.n;
    const par = `${a} ${norm[i + 1]?.n ?? ''}`;
    for (const t of TERMOS_DIETA) {
      if (t === 'low') {
        if (a === 'low' && norm[i + 1]?.n === 'carb') return { termo: 'low carb', inicio: norm[i]!.inicio };
        continue;
      }
      if (t.includes(' ') ? par.startsWith(t) : t.length >= 5 ? a.startsWith(t) : a === t) return { termo: t, inicio: norm[i]!.inicio };
    }
  }
  return null;
}

/** O perfil é de nutrição (nicho com "nutri" ou conselho CRN)? */
export function perfilDeNutricao(nicho: string | undefined, credencial: Credencial | undefined): boolean {
  return /nutri/i.test(nicho ?? '') || (credencial?.conselho ?? '').toUpperCase().startsWith('CRN');
}

export function analisarCadernoDeReceita(e: {
  eventos: readonly EventoQa[];
  looks?: readonly LookQa[];
  palavras: readonly PalavraLegenda[];
  regras?: RegrasConteudo;
  nicho?: string;
  credencial?: Credencial;
  fps: number;
}): ItemQa[] {
  const itens: ItemQa[] = [];
  const dicas = e.eventos.filter((x) => x.bloco === 'dica-da-vo');
  if (dicas.length > 1) {
    itens.push({ id: 'caderno-dica-da-vo-repetida', regra: 'caderno-dica-da-vo-repetida', categoria: 'visual', estado: 'aviso', camada: 'plano', t: dicas[1]!.quadros[0] / e.fps, instancia: dicas[1]!.id, bloco: 'dica-da-vo', mensagem: `O vídeo tem ${dicas.length} dicas da vó: no Caderno de Receita é uma por vídeo (a segunda perde a graça).`, dica: 'Fique com a dica mais útil; as outras viram `rotulo-pilula` ou legenda.' });
  }
  for (const l of e.looks ?? []) {
    if (!LOOKS_PROIBIDOS_COMIDA.has(l.look)) continue;
    itens.push({ id: `caderno-look-${l.look}`, regra: 'caderno-look-frio', categoria: 'visual', estado: 'aviso', camada: 'plano', inicio: l.quadros[0] / e.fps, fim: l.quadros[1] / e.fps, t: l.quadros[0] / e.fps, mensagem: `O look \`${l.look}\` tira a cor da comida: o Caderno de Receita nunca usa frio, pb nem tinta.`, dica: 'Use o `quente` (com a proteção de comida do estilo) ou nenhum look.' });
  }
  for (const x of e.eventos) {
    if (x.bloco !== 'lista-ingredientes' || x.parametros.modo === 'resumo') continue;
    const marcas = typeof x.parametros.marcas === 'string' ? x.parametros.marcas.trim() : '';
    if (!marcas) {
      itens.push({ id: `caderno-lista-sem-tique-${x.id}`, regra: 'caderno-lista-sem-tique', categoria: 'visual', estado: 'aviso', camada: 'plano', t: x.quadros[0] / e.fps, instancia: x.id, bloco: 'lista-ingredientes', mensagem: `${x.id}: a lista de ingredientes está sem as marcas da fala; os tiques caem em instantes fixos, fora da palavra.`, dica: 'Ponha em `ancoras` a palavra de cada ingrediente como a fala diz ("farinha", "ovos").' });
    }
  }

  // Nutrição: só com o perfil de nutricionista (credencial) ou a fala de dieta (aviso padrão).
  const assinaturas = e.eventos.filter((x) => x.bloco === 'assinatura-profissional');
  if (perfilDeNutricao(e.nicho, e.credencial)) {
    const falta = credencialAusente({ ...(e.regras ?? {}), exigidos: ['credencial'] } as RegrasConteudo, e.credencial);
    if (falta) itens.push({ id: 'credencial-ausente', regra: 'credencial-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: falta, dica: 'Preencha `conselho` (CRN com a UF) e `registro` na seção Marca do perfil.md e componha de novo.' });
    if (!assinaturas.some((x) => x.parametros.modo !== 'aviso')) {
      itens.push({ id: 'assinatura-ausente', regra: 'assinatura-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: 'O perfil é de nutricionista: o nome e o CRN precisam aparecer, mas o plano não tem o bloco assinatura-profissional.', dica: 'Ponha um evento `assinatura-profissional` nos primeiros 3 s (o compor preenche nome e credencial com o perfil.md).' });
    }
  }
  const dieta = falaDeDieta(e.palavras);
  if (dieta && !assinaturas.some((x) => x.parametros.modo === 'aviso')) {
    const aviso = e.regras?.aviso_padrao ?? 'Cada organismo é diferente. Procure um nutricionista.';
    itens.push({ id: 'aviso-padrao-ausente', regra: 'aviso-padrao-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', t: dieta.inicio, mensagem: `A fala fala de dieta ("${dieta.termo}"): o vídeo precisa do aviso "${aviso}", e o plano não tem a assinatura-profissional no modo aviso.`, dica: 'Ponha um evento `assinatura-profissional` com `modo: "aviso"` no último segundo ou junto do CTA.' });
  }
  return itens.length ? itens : [{ id: 'caderno-de-receita', regra: 'caderno-de-receita', categoria: 'visual', estado: 'ok', mensagem: 'Direção do Caderno de Receita: uma dica da vó no máximo, nenhum look que tire a cor da comida, tiques na fala e regras de nutrição em dia.' }];
}
