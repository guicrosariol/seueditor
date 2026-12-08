// Lista de B-roll de história por frase (V20; `gravacao.broll_por_frase` do estilo, nenhum estilo atual liga).
// O `tomadas --estilo <id>` monta, para cada frase do roteiro, um plano de história (dos `planos_extra`
// do estilo) com duração (3–5 s) e enquadramento, para o criador gravar depois da fala. Determinístico:
// - a última frase fica com o plano mais aberto da lista (paisagem, céu, janela): a virada final;
// - frase de virada ("mas", "até que", "hoje") fica com a silhueta ou a janela, se a lista tiver;
// - as outras giram pela lista, sem repetir o plano da frase anterior.

import type { FraseRoteiro } from './tomadas.ts';

export type PlanoBroll = { frase: number; texto: string; plano: string; duracaoS: number; enquadramento: string; motivo: string };

const sem = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/** Enquadramento sugerido pelo texto do plano. */
export function enquadramentoDoPlano(plano: string): string {
  const p = sem(plano);
  if (/paisagem|ceu|aberto|horizonte|rua/.test(p)) return 'aberto, câmera parada (tripé), horizonte no terço de baixo';
  if (/maos|perto|detalhe|teclado|celular|fone/.test(p)) return 'fechado (detalhe), câmera parada, foco nas mãos';
  if (/silhueta|janela/.test(p)) return 'médio, contra a luz (janela ou parede iluminada), câmera parada';
  if (/de cima|andando/.test(p)) return 'médio ou visto de cima, câmera parada enquanto você passa';
  return 'médio, de costas ou de perfil, câmera parada';
}

/** Duração do plano (s): cobre a frase (2,8 palavras/s) com folga, entre 3 e 5 s. */
export function duracaoBroll(palavras: number): number {
  return Math.min(5, Math.max(3, Math.round((palavras / 2.8 + 1) * 2) / 2));
}

export function brollPorFrase(frases: readonly FraseRoteiro[], planos: readonly string[]): PlanoBroll[] {
  if (!planos.length || !frases.length) return [];
  const indice = (re: RegExp) => planos.findIndex((p) => re.test(sem(p)));
  const aberto = indice(/paisagem|ceu|aberto|horizonte/);
  const contraLuz = planos.map((p, i) => (/silhueta|janela/.test(sem(p)) ? i : -1)).filter((i) => i >= 0);
  let giroLuz = 0;
  const comuns = planos.map((_, i) => i).filter((i) => i !== aberto || planos.length === 1);
  const out: PlanoBroll[] = [];
  let giro = 0;
  let anterior = -1;
  frases.forEach((f, k) => {
    let i: number;
    let motivo: string;
    if (k === frases.length - 1 && aberto >= 0) {
      i = aberto;
      motivo = 'última frase: o plano mais aberto do vídeo (a virada final)';
    } else if (f.marcas.includes('virada') && contraLuz.length && contraLuz[giroLuz % contraLuz.length] !== anterior) {
      i = contraLuz[giroLuz++ % contraLuz.length]!;
      motivo = 'frase de virada: contra a luz';
    } else {
      i = comuns[giro % comuns.length]!;
      if (i === anterior && comuns.length > 1) i = comuns[++giro % comuns.length]!;
      giro++;
      motivo = 'plano de história da frase';
    }
    anterior = i;
    out.push({ frase: f.n, texto: f.texto, plano: planos[i]!, duracaoS: duracaoBroll(f.palavras), enquadramento: enquadramentoDoPlano(planos[i]!), motivo });
  });
  return out;
}

/** Tabela em Markdown da lista de B-roll por frase. */
export function tabelaBroll(lista: readonly PlanoBroll[]): string {
  const esc = (s: string) => s.replace(/\|/g, '\\|');
  return [
    '| Frase | Plano de história | Duração | Enquadramento |',
    '| ---: | --- | ---: | --- |',
    ...lista.map((b) => `| ${b.frase} | ${esc(b.plano)} | ${b.duracaoS.toFixed(1).replace('.', ',')} s | ${esc(b.enquadramento)} |`),
  ].join('\n');
}
