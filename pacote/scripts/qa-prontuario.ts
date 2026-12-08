// QA do estilo Prontuário (V23, saúde). Regras do estilo que o QA geral não conhece:
//
// - `mito-fato-sem-fonte` (FALHA): mito-fato sem a fonte citada pelo criador. O bloco já recusa
//   desenhar; o QA reprova para o agente pedir a fonte (afirmação de saúde sem fonte não entra).
// - `valor-fora-da-fala` (aviso): número de laudo, faixa de referência, régua ou linha de ECG que
//   não se ouve na fala do trecho do bloco (o bloco nunca inventa número).
// - `linha-ecg-fora-do-corte` (aviso): a transição de batimento precisa cair com o pico do QRS
//   (0,40 s depois do início do evento) num corte da edição, com erro de até 1 quadro.
// - `antes-depois-sem-nota` (aviso): antes-depois com foto de paciente pede `nota` de finalidade
//   educativa e de autorização (CFM 2.336/2023).
// - `look-fora-do-estilo` (aviso): os looks que o estilo não usa (tinta, flash-cor, frio).
// - `bloco-fora-do-tom` (aviso): blocos sem lista de estilos no catálogo que o ticket deixa de fora
//   do Prontuário (zoom-impacto, borrao-movimento, palavra-roleta). Os que têm lista já pedem `nota`.
// - `rqe-ausente` (aviso): o carimbo ou a assinatura falam em especialidade, mas o perfil não tem RQE.
//
// Tudo é ligado só quando o estilo é o Prontuário (o QA chama `analisarProntuario` só para ele).

import { conferirRotulosNaFala } from './ilustracoes.ts';
import type { PalavraLegenda } from './legenda.ts';
import type { Credencial } from './perfil.ts';
import type { ItemQa } from './qa.ts';

/** Instante do pico do QRS na linha-ecg, a partir do início do evento (s). */
export const PICO_LINHA_ECG_S = 0.4;
/** Looks que o Prontuário não usa (decisão provisória: o schema não tem "looks bloqueados"). */
export const LOOKS_FORA_PRONTUARIO = ['tinta', 'flash-cor', 'frio'] as const;
/** Blocos sem `estilos` no catálogo que o ticket V23 deixa de fora do Prontuário. */
export const BLOCOS_FORA_PRONTUARIO = ['zoom-impacto', 'borrao-movimento', 'palavra-roleta'] as const;
/** Parâmetros com números que precisam estar na fala, por bloco. */
const PARAMETROS_COM_VALOR: Record<string, readonly string[]> = {
  laudo: ['achado', 'referencia'],
  'faixa-referencia': ['valor', 'ref_min', 'ref_max'],
  'regua-medida': ['valor'],
  'linha-ecg': ['texto'],
};
/** Folga antes e depois do evento para achar o número na fala (s): o valor costuma vir junto. */
const FOLGA_FALA_S = 2;

export type EventoProntuario = { id: string; bloco: string | null; quadros: [number, number]; parametros: Record<string, unknown>; nota?: string };
export type EntradaProntuario = {
  eventos: readonly EventoProntuario[];
  looks?: readonly { look: string; quadros: [number, number] }[];
  /** Instantes (s, editados) dos cortes da edição. */
  juncoes: readonly number[];
  palavras: readonly PalavraLegenda[];
  fps: number;
  credencial?: Credencial;
};

const r3 = (x: number) => Number(x.toFixed(3));

export function analisarProntuario(e: EntradaProntuario): ItemQa[] {
  const itens: ItemQa[] = [];
  const seg = (q: number) => q / e.fps;
  const falaEntre = (a: number, b: number) =>
    e.palavras
      .filter((p) => p.fim >= a && p.inicio <= b)
      .map((p) => p.texto)
      .join(' ');
  for (const ev of e.eventos) {
    const ini = seg(ev.quadros[0]);
    const fim = seg(ev.quadros[1]);
    const onde = { t: r3(ini), inicio: r3(ini), fim: r3(fim), instancia: ev.id, bloco: ev.bloco };
    if (ev.bloco === 'mito-fato' && !String(ev.parametros.fonte ?? '').trim()) {
      itens.push({ id: `mito-fato-sem-fonte@${ev.id}`, regra: 'mito-fato-sem-fonte', categoria: 'visual', estado: 'falha', camada: 'plano', ...onde, mensagem: `O mito-fato "${ev.id}" não tem a fonte citada: no Prontuário, afirmação de saúde sem fonte não entra no vídeo.`, dica: 'Pergunte ao criador a fonte (diretriz, estudo, sociedade médica) e ponha em `fonte`, ou tire o bloco.' });
    }
    const chaves = ev.bloco ? PARAMETROS_COM_VALOR[ev.bloco] : undefined;
    if (chaves) {
      const textos = chaves
        .map((k) => ev.parametros[k])
        .filter((v) => v !== undefined && v !== null && String(v).trim() !== '')
        .map((v) => String(v))
        // Só os números contam aqui (as palavras do laudo podem ser termos técnicos não ditos).
        .map((v) => (v.match(/\d+(?:[.,]\d+)?/g) ?? []).join(' '))
        .filter(Boolean);
      // faixa-referencia: um limite 0 (padrão) não precisa ser dito.
      const conferir = ev.bloco === 'faixa-referencia' ? textos.filter((t) => t !== '0') : textos;
      if (conferir.length) {
        const c = conferirRotulosNaFala(conferir, falaEntre(ini - FOLGA_FALA_S, fim + FOLGA_FALA_S));
        if (!c.ok) {
          const nums = c.fora.flatMap((f) => f.faltando);
          itens.push({ id: `valor-fora-da-fala@${ev.id}`, regra: 'valor-fora-da-fala', categoria: 'visual', estado: 'aviso', camada: 'plano', ...onde, mensagem: `O bloco ${ev.bloco} "${ev.id}" mostra ${nums.join(', ')}, que não se ouve na fala do trecho: no Prontuário, o número na tela vem da fala.`, dica: 'Confira o valor com o criador e use o que ele diz (ou mova o bloco para junto da frase).', medidas: { faltando: nums } });
        }
      }
    }
    if (ev.bloco === 'linha-ecg' && (ev.parametros.modo ?? 'transicao') === 'transicao') {
      const pico = ini + PICO_LINHA_ECG_S;
      const perto = e.juncoes.reduce((m, j) => (Math.abs(j - pico) < Math.abs(m - pico) ? j : m), Number.POSITIVE_INFINITY);
      const erroQ = Number.isFinite(perto) ? Math.abs(perto - pico) * e.fps : Number.POSITIVE_INFINITY;
      if (erroQ > 1 + 1e-6) {
        itens.push({ id: `linha-ecg-fora-do-corte@${ev.id}`, regra: 'linha-ecg-fora-do-corte', categoria: 'visual', estado: 'aviso', camada: 'plano', ...onde, t: r3(pico), mensagem: Number.isFinite(perto) ? `O pico da linha-ecg "${ev.id}" (${pico.toFixed(2)} s) fica a ${erroQ.toFixed(1)} quadros do corte mais perto (${perto.toFixed(2)} s): o corte tem de cair no pico (erro até 1 quadro).` : `A linha-ecg "${ev.id}" é uma transição, mas a edição não tem corte.`, dica: Number.isFinite(perto) ? `Comece o evento em ${(perto - PICO_LINHA_ECG_S).toFixed(2)} s (0,40 s antes do corte).` : 'Use `modo: "sublinhado"` ou ponha a transição num corte.', medidas: { pico: r3(pico), corte: Number.isFinite(perto) ? r3(perto) : null, erroQuadros: Number.isFinite(erroQ) ? r3(erroQ) : null } });
      }
    }
    if (ev.bloco === 'antes-depois' && !String(ev.nota ?? '').trim()) {
      itens.push({ id: `antes-depois-sem-nota@${ev.id}`, regra: 'antes-depois-sem-nota', categoria: 'visual', estado: 'aviso', camada: 'plano', ...onde, mensagem: `O antes-depois "${ev.id}" não tem \`nota\`: com foto de paciente, a norma (CFM 2.336/2023) pede finalidade educativa e autorização.`, dica: 'Ponha em `nota` a finalidade educativa e que o paciente autorizou (ou use imagem ilustrativa).' });
    }
    if (ev.bloco && (BLOCOS_FORA_PRONTUARIO as readonly string[]).includes(ev.bloco)) {
      itens.push({ id: `bloco-fora-do-tom@${ev.id}`, regra: 'bloco-fora-do-tom', categoria: 'visual', estado: 'aviso', camada: 'plano', ...onde, mensagem: `O bloco ${ev.bloco} não combina com o tom do Prontuário (autoridade calma, nada de sensacionalismo).`, dica: 'Troque por um corte seco, um rotulo-pilula ou a linha-ecg.' });
    }
  }
  for (const l of e.looks ?? []) {
    if (!(LOOKS_FORA_PRONTUARIO as readonly string[]).includes(l.look)) continue;
    const ini = seg(l.quadros[0]);
    itens.push({ id: `look-fora-do-estilo@${r3(ini)}`, regra: 'look-fora-do-estilo', categoria: 'visual', estado: 'aviso', camada: 'plano', t: r3(ini), inicio: r3(ini), fim: r3(seg(l.quadros[1])), mensagem: `O look ${l.look} não entra no Prontuário (pede só o pb, em ênfase).`, dica: 'Tire o look ou troque por pb.' });
  }
  const temEspecialidade = e.eventos.some((ev) => (ev.bloco === 'carimbo-medico' && String(ev.parametros.especialidade ?? '').trim()) || (ev.bloco === 'assinatura-profissional' && /·\s*\D/.test(String(ev.parametros.credencial ?? ''))));
  if (temEspecialidade && e.credencial?.conselho && /^CRM$/i.test(e.credencial.conselho) && !e.credencial.rqe) {
    itens.push({ id: 'rqe-ausente', regra: 'rqe-ausente', categoria: 'visual', estado: 'aviso', camada: 'plano', mensagem: 'O vídeo mostra uma especialidade, mas o perfil.md não tem RQE: médico só anuncia especialidade com o RQE (CFM 2.336/2023).', dica: 'Preencha `rqe` na seção Marca do perfil.md, ou tire a especialidade do carimbo.' });
  }
  return itens;
}
