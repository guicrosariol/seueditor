// Regras do QA próprias do estilo Placar (V27). O `seueditor qa` só chama quando o plano usa o
// estilo `placar`; nos outros estilos nada muda.
//
// - `placar-carimbo-repetido` (falha): mais de um `carimbo-pr` no vídeo. O selo de recorde é o clímax;
//   dois tiram o peso dos dois.
// - `placar-look-quente` (falha): o look `quente` deixa a pele suada laranja; o estilo usa moody, pb e
//   flash-cor.
// - `placar-cronometro-curto` (aviso): um `cronometro-intervalo` termina antes de a contagem do
//   trabalho (e do descanso) acabar; o número salta para a saída sem chegar a zero.

import type { ItemQa } from './qa.ts';

export const ESTILO_PLACAR = 'placar';

type EventoPlacar = { id: string; bloco?: string | null; quadros: readonly number[]; parametros: Readonly<Record<string, unknown>> };
type LookPlacar = { look: string; quadros: readonly number[] };

export function analisarPlacar(e: { eventos: readonly EventoPlacar[]; looks?: readonly LookPlacar[]; fps: number }): ItemQa[] {
  const itens: ItemQa[] = [];
  const r3 = (x: number) => Math.round(x * 1000) / 1000;
  const carimbos = e.eventos.filter((x) => x.bloco === 'carimbo-pr');
  if (carimbos.length > 1) {
    const seg = carimbos[1]!;
    itens.push({
      id: 'placar-carimbo-repetido',
      regra: 'placar-carimbo-repetido',
      categoria: 'visual',
      estado: 'falha',
      camada: 'plano',
      t: r3(seg.quadros[0]! / e.fps),
      inicio: r3(seg.quadros[0]! / e.fps),
      fim: r3(seg.quadros[1]! / e.fps),
      mensagem: `O vídeo tem ${carimbos.length} carimbos de recorde (${carimbos.map((c) => c.id).join(', ')}); o estilo Placar usa no máximo um.`,
      dica: 'Deixe só o carimbo-pr do clímax (o recorde dito na fala) e troque os outros por numero-gigante ou barra-esforco.',
    });
  }
  for (const l of e.looks ?? []) {
    if (l.look !== 'quente') continue;
    itens.push({
      id: `placar-look-quente@${(l.quadros[0]! / e.fps).toFixed(2)}`,
      regra: 'placar-look-quente',
      categoria: 'visual',
      estado: 'falha',
      camada: 'plano',
      t: r3(l.quadros[0]! / e.fps),
      inicio: r3(l.quadros[0]! / e.fps),
      fim: r3(l.quadros[1]! / e.fps),
      mensagem: 'O look "quente" deixa a pele suada laranja; o estilo Placar não usa.',
      dica: 'Troque por "moody", "pb" (esforço) ou "flash-cor" (o recorde).',
    });
  }
  for (const c of e.eventos.filter((x) => x.bloco === 'cronometro-intervalo')) {
    const durS = (c.quadros[1]! - c.quadros[0]!) / e.fps;
    const trab = Number(c.parametros.trabalho_s ?? 0);
    const desc = Number(c.parametros.descanso_s ?? 0);
    const total = (Number.isFinite(trab) ? trab : 0) + (Number.isFinite(desc) ? desc : 0);
    if (total > 0 && durS + 1e-6 < total) {
      itens.push({
        id: `placar-cronometro-curto@${c.id}`,
        regra: 'placar-cronometro-curto',
        categoria: 'visual',
        estado: 'aviso',
        camada: 'plano',
        t: r3(c.quadros[0]! / e.fps),
        inicio: r3(c.quadros[0]! / e.fps),
        fim: r3(c.quadros[1]! / e.fps),
        mensagem: `O cronômetro ${c.id} dura ${durS.toFixed(2)} s, menos que a contagem (${total} s): ele sai antes do zero.`,
        dica: 'Aumente a duração do evento ou diminua trabalho_s/descanso_s.',
      });
    }
  }
  return itens;
}
