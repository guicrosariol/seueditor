// Sincronia das explicações contínuas no MP4 (V19): para cada etapa de cada cena com `etapas`, o
// quadro esperado (início da cena + marca da etapa, a 30 fps) contra o primeiro quadro do render em
// que o painel muda. Mede por pixel no MP4: diferença média (cinza) entre quadros seguidos, dentro
// da caixa do painel (a área livre do layout no início da cena); a mudança começa no primeiro quadro
// da janela [esperado − 3, esperado + 3] cuja diferença passa de 3× o ruído dos quadros antes
// (mínimo 0,6 de 255). Erro aceito: até 1 quadro.
//
// Uso (na raiz do repositório):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v19/sincronia.ts \
//     --projeto <pasta do projeto> --video <mp4> [--saida <json>]

import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { tempoDasEtapas, type EtapaPlano } from '../../pacote/scripts/explicacao-continua.ts';
import { executarBinario } from '../../pacote/scripts/motor.ts';

const FPS = 30;
type Evento = { id: string; inicio: number; fim: number; nivel: number; etapas?: EtapaPlano[]; parametros: Record<string, unknown> };
type Caixa = { x: number; y: number; w: number; h: number };

/** A área livre do layout no quadro q, lida do plano de layout injetado na composição. */
function areaLivre(pasta: string, q: number): Caixa {
  const html = readFileSync(join(pasta, 'composicao', 'index.html'), 'utf8');
  const m = /<script type="application\/json" id="seueditor-layout">([\s\S]*?)<\/script>/.exec(html);
  const plano = m ? (JSON.parse(m[1]!) as { segmentos: { q0: number; q1: number; estado: { areaLivre: Caixa | null } }[] }) : null;
  const seg = plano?.segmentos.find((s) => q >= s.q0 && q < s.q1);
  return seg?.estado.areaLivre ?? { x: 64, y: 240, w: 802, h: 400 };
}

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { projeto: { type: 'string' }, video: { type: 'string' }, saida: { type: 'string' } } });
  const pasta = values.projeto!;
  const dec = JSON.parse(readFileSync(join(pasta, 'decupagem.json'), 'utf8')) as { eventos: Evento[] };
  const cenas = dec.eventos.filter((e) => e.nivel === 3 && Array.isArray(e.etapas) && e.etapas.length);
  const temp = join(pasta, 'trabalho', 'sincronia-v19');
  rmSync(temp, { recursive: true, force: true });
  mkdirSync(temp, { recursive: true });
  const resultado: { evento: string; etapa: number; fala: string; esperado: number; medido: number | null; erroQuadros: number | null; diferencas: number[] }[] = [];
  for (const e of cenas) {
    const q0 = Math.round(e.inicio * FPS);
    const z = areaLivre(pasta, q0 + 15);
    // Só o miolo do painel (longe da borda que entra e sai com o layout), em meia resolução.
    const cx = Math.round(z.x + 12) & ~1, cy = Math.round(z.y + 12) & ~1, cw = Math.round(z.w - 24) & ~1, ch = Math.round(z.h - 24) & ~1;
    const w = cw / 2, h = ch / 2;
    const ts = tempoDasEtapas(e);
    for (let k = 0; k < ts.length; k++) {
      const esperado = q0 + Math.round(ts[k]! * FPS);
      const de = Math.max(1, esperado - 10);
      const n = 15;
      const bruto = join(temp, `${e.id}-${k + 1}.gray`);
      const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', values.video!, '-vf', `select='between(n\\,${de - 1}\\,${de + n - 1})',crop=${cw}:${ch}:${cx}:${cy},scale=${w}:${h}`, '-fps_mode', 'passthrough', '-f', 'rawvideo', '-pix_fmt', 'gray', bruto]);
      if (r.codigo !== 0) throw new Error(`ffmpeg: ${r.stderr}`);
      const buf = readFileSync(bruto);
      const tam = w * h;
      const quadros = Math.floor(buf.length / tam);
      const dif: number[] = [];
      for (let i = 1; i < quadros; i++) {
        let s = 0;
        for (let p = 0; p < tam; p++) s += Math.abs(buf[i * tam + p]! - buf[(i - 1) * tam + p]!);
        dif.push(s / tam);
      }
      // dif[j] = mudança do quadro (de + j − 1) para (de + j).
      const antes = dif.slice(0, Math.max(1, esperado - 3 - de)).slice().sort((a, b) => a - b);
      const ruido = antes[Math.floor(antes.length / 2)] ?? 0;
      const limiar = Math.max(0.6, ruido * 3);
      let medido: number | null = null;
      for (let q = esperado - 3; q <= esperado + 3; q++) {
        const j = q - de;
        if (j >= 0 && j < dif.length && dif[j]! > limiar) {
          medido = q;
          break;
        }
      }
      resultado.push({ evento: e.id, etapa: k + 1, fala: e.etapas![k]!.fala ?? '', esperado, medido, erroQuadros: medido === null ? null : medido - esperado, diferencas: dif.map((x) => Math.round(x * 100) / 100) });
    }
  }
  const erros = resultado.map((x) => (x.erroQuadros === null ? Infinity : Math.abs(x.erroQuadros)));
  const saida = { versao: 1, fps: FPS, toleranciaQuadros: 1, etapas: resultado.length, dentroDaTolerancia: erros.filter((x) => x <= 1).length, maiorErroQuadros: Math.max(...erros), resultado };
  rmSync(temp, { recursive: true, force: true });
  if (values.saida) writeFileSync(values.saida, JSON.stringify(saida, null, 2) + '\n');
  console.log(`${saida.dentroDaTolerancia}/${saida.etapas} etapas dentro de 1 quadro (maior erro ${saida.maiorErroQuadros}).`);
  for (const x of resultado) console.log(`${x.evento} etapa ${x.etapa}: esperado ${x.esperado}, medido ${x.medido ?? '—'} (${x.erroQuadros ?? '—'})`);
}

await principal();
