// Folhas de quadros das explicações contínuas no MP4 (V19), para olhar cada sequência: por cena
// com `etapas`, um quadro antes da cena, a entrada, cada etapa assentada (0,7 s depois da âncora ou
// 2 quadros antes da próxima), o fecho e o respiro depois. Grade de 4 colunas em 360×640.
// Também guarda cada quadro em 540×960 (<saida>/<cena>/q<NN>.png) e o índice com os instantes.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v19/folhas.ts \
//     --video <mp4> --projeto <pasta do projeto> --saida <pasta>

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { tempoDasEtapas, type EtapaPlano } from '../../pacote/scripts/explicacao-continua.ts';
import { executarBinario } from '../../pacote/scripts/motor.ts';

const FPS = 30;
type Evento = { id: string; inicio: number; fim: number; nivel: number; etapas?: EtapaPlano[]; parametros: Record<string, unknown> };

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { video: { type: 'string' }, projeto: { type: 'string' }, saida: { type: 'string' } } });
  const dec = JSON.parse(readFileSync(join(values.projeto!, 'decupagem.json'), 'utf8')) as { eventos: Evento[] };
  const cenas = dec.eventos.filter((e) => e.nivel === 3 && Array.isArray(e.etapas) && e.etapas.length);
  mkdirSync(values.saida!, { recursive: true });
  const indice: Record<string, { q: number; t: number; rotulo: string }[]> = {};
  for (const e of cenas) {
    const q0 = Math.round(e.inicio * FPS);
    const q1 = Math.round(e.fim * FPS);
    const ts = tempoDasEtapas(e).map((t) => q0 + Math.round(t * FPS));
    const lista: { q: number; rotulo: string }[] = [
      { q: q0 - 12, rotulo: 'antes' },
      { q: q0 + 6, rotulo: 'entrada' },
      ...ts.map((q, k) => ({ q: Math.min(q + 21, (ts[k + 1] ?? q1) - 2), rotulo: `etapa ${k + 1}` })),
      { q: q1 - 4, rotulo: 'fecho' },
      { q: q1 + 20, rotulo: 'depois' },
    ];
    const dir = join(values.saida!, e.id);
    rmSync(dir, { recursive: true, force: true });
    mkdirSync(dir, { recursive: true });
    const sel = lista.map((x) => `eq(n\\,${x.q})`).join('+');
    const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', values.video!, '-vf', `select='${sel}',scale=540:960`, '-fps_mode', 'passthrough', join(dir, 'q%02d.png')]);
    if (r.codigo !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
    const linhas = Math.ceil(lista.length / 4);
    const r2 = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-framerate', '1', '-i', join(dir, 'q%02d.png'), '-vf', `scale=360:640,tile=4x${linhas}:padding=6:color=white`, '-frames:v', '1', join(values.saida!, `folha-${e.id}.png`)]);
    if (r2.codigo !== 0) throw new Error(`ffmpeg: ${r2.stderr}`);
    indice[e.id] = lista.map((x) => ({ q: x.q, t: Number((x.q / FPS).toFixed(3)), rotulo: x.rotulo }));
  }
  writeFileSync(join(values.saida!, 'indice.json'), JSON.stringify(indice, null, 2) + '\n');
  console.log(`Folhas: ${Object.keys(indice).map((k) => `folha-${k}.png`).join(', ')}`);
}

await principal();
