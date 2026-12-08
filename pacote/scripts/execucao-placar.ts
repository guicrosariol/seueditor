// Execução certa × errada (V27, estilo Placar): as duas cópias do vídeo da edição que o bloco
// `execucao-certa-errada` encaixa nas janelas da tela dividida.
//
// O compositor chama `videosExecucao` para cada evento do plano, logo antes de montar o host do bloco:
// para os outros blocos devolve [] (nada muda na página). Para a execução, devolve dois
// `<video class="clip">` de `assets/base.mp4` (o mesmo arquivo do vídeo base: o HyperFrames extrai os
// quadros uma vez só), no mesmo intervalo do host e no mesmo z-index (antes dele no HTML: o bloco
// pinta por cima, com as janelas recortadas no fundo), cada um começando no tempo editado do seu
// trecho (`errado_s`; `certo_s`, ou o próprio trecho do bloco com −1). O trecho é limitado ao fim da
// edição. O bloco acha as cópias por `data-seueditor-execucao="<instância>"` e `data-lado`.

export const BLOCO_EXECUCAO = 'execucao-certa-errada';

export type EventoExecucao = { id: string; bloco?: string | null; quadros: readonly [number, number] | number[]; parametros: Readonly<Record<string, unknown>> };

/** Início (s, tempo editado) de cada lado, já limitado para o trecho caber na edição. */
export function trechosExecucao(e: EventoExecucao, fps: number, duracaoEdicaoS: number): { errado: number; certo: number } {
  const ini = e.quadros[0]! / fps;
  const dur = (e.quadros[1]! - e.quadros[0]!) / fps;
  const limite = Math.max(0, duracaoEdicaoS - dur);
  const ler = (x: unknown, padrao: number) => {
    const n = Number(x);
    return Number.isFinite(n) && n >= 0 ? n : padrao;
  };
  const arred = (x: number) => Math.round(Math.min(limite, Math.max(0, x)) * fps) / fps;
  return { errado: arred(ler(e.parametros.errado_s, ini)), certo: arred(ler(e.parametros.certo_s, ini)) };
}

/**
 * As duas cópias do vídeo da edição para o bloco de execução (ou [] para qualquer outro bloco).
 * `tempo`: os atributos `data-start`/`data-duration` do host (os mesmos do recorte da pessoa).
 * `trilha()`: o próximo `data-track-index` livre.
 */
export function videosExecucao(e: EventoExecucao, o: { fps: number; duracaoEdicaoS: number; z: number; tempo: string; trilha: () => number }): string[] {
  if (e.bloco !== BLOCO_EXECUCAO) return [];
  const t = trechosExecucao(e, o.fps, o.duracaoEdicaoS);
  return (['errado', 'certo'] as const).map(
    (lado) =>
      `      <video id="${e.id}-${lado}" class="clip execucao" data-seueditor-execucao="${e.id}" data-lado="${lado}" src="assets/base.mp4" muted playsinline style="z-index: ${o.z}"` +
      ` ${o.tempo} data-media-start="${t[lado].toFixed(4)}" data-track-index="${o.trilha()}"></video>`,
  );
}
