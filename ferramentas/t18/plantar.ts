// T18: projeto com defeitos plantados para o critério 1 do QA.
//
// Copia `projetos/2026-12-05-img-8415` (o limpo; nada nele é alterado) para
// `projetos/2026-12-05-img-8415-defeitos` e planta, pela CLI sempre que dá:
//
//   1. corte no meio de palavra: `cortes adicionar` dentro de "sobrancelhas."
//      (clipe-01, 53,55–53,85 s do original) + `cortes timeline`;
//   2. trecho estático longo: tira do plano e04 (punch-in), e05 (card) e e06
//      (ênfase): de 10,1 s a 22,3 s não há corte, bloco, extra nem câmera;
//   3. bloco sobre o rosto: e08-preco na zona `terco-inferior` (olhos e boca ficam nela);
//   4. áudio estourado: depois do `mixar`, +12 dB no audio-final.wav de 40 a
//      44 s (o audio-final.json continua dizendo que está tudo certo: o QA
//      precisa medir o arquivo);
//   5. legenda na safe zone: depois do último `compor`, a faixa de uma frase
//      (perto de 30 s) vai para y = 1560 no plano da legenda do index.html
//      (simula um plano de legenda errado; o `compor` nunca faz isso).
//
// Depois renderiza `prontos/<plantado>-v1.mp4` (apaga os finais anteriores do
// plantado) e grava `testes/saidas/t18/plantado-esperado.json` com o tempo e a
// camada esperados de cada defeito.
//
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor SEUEDITOR_PASTA=$PWD/testes/saidas/trabalho \
//     node ferramentas/t18/plantar.ts

import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { executarCli, type Envelope } from '../../pacote/scripts/cli.ts';
import { comandos } from '../../pacote/scripts/comandos/index.ts';
import { executarBinario } from '../../pacote/scripts/motor.ts';
import { pastaProjetos, pastaProntos } from '../../pacote/scripts/pastas.ts';

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
export const LIMPO = '2026-12-05-img-8415';
export const PLANTADO = '2026-12-05-img-8415-defeitos';
const CATALOGO_SOM = join(RAIZ, 'testes', 'saidas', 't17', 'catalogo', 'catalogo.json');
const EVIDENCIAS = join(RAIZ, 'testes', 'saidas', 't18');

async function cli(argv: string[]): Promise<Envelope<Record<string, unknown>>> {
  let saida = '';
  await executarCli([...argv, '--json'], comandos, { stdout: (t) => (saida += t), stderr: () => {} });
  const env = JSON.parse(saida.trim().split('\n').at(-1)!) as Envelope<Record<string, unknown>>;
  if (!env.ok) throw new Error(`${argv.join(' ')}: ${JSON.stringify(env.erros)}`);
  return env;
}

const origem = join(pastaProjetos(), LIMPO);
const destino = join(pastaProjetos(), PLANTADO);
if (!existsSync(join(origem, 'projeto.json'))) throw new Error(`Falta o projeto limpo ${origem} (rode ferramentas/t16/preparar-projeto.ts).`);
rmSync(destino, { recursive: true, force: true });
const ignorar = ['/composicao/.hyperframes', '/composicao/.thumbnails', '/composicao/.transcode-cache', '/trabalho/qa', '/qa.json', '/previa'];
cpSync(origem, destino, { recursive: true, filter: (f) => !ignorar.some((x) => f.startsWith(origem + x)) });
const pj = JSON.parse(readFileSync(join(destino, 'projeto.json'), 'utf8'));
writeFileSync(join(destino, 'projeto.json'), JSON.stringify({ ...pj, nome: 'IMG 8415 (defeitos plantados)', slug: 'img-8415-defeitos', pasta: PLANTADO }, null, 2) + '\n');
for (const v of [1, 2, 3, 4, 5]) rmSync(join(pastaProntos(), `${PLANTADO}-v${v}.mp4`), { force: true });

// 1. Corte no meio de "sobrancelhas." (53,25–54,20 s no clipe-01).
process.stderr.write('== corte no meio de palavra\n');
await cli(['cortes', 'adicionar', '--projeto', PLANTADO, '--clipe', 'clipe-01', '--inicio', '53.55', '--fim', '53.85', '--motivo', 'T18: defeito plantado (corte no meio de palavra)']);
const tl = (await cli(['cortes', 'timeline', '--projeto', PLANTADO])).dados as { duracaoS: number };
const timeline = JSON.parse(readFileSync(join(destino, 'timeline.json'), 'utf8')) as { duracaoS: number; juncoes: { t: number; de: { clipe: string; t: number }; para: { clipe: string; t: number } }[] };
const juncaoPlantada = timeline.juncoes.find((j) => j.de.t > 53.3 && j.de.t < 54.2);
if (!juncaoPlantada) throw new Error('A junção do corte plantado não apareceu na timeline.');

// 2 e 3. Plano: estático longo e bloco sobre o rosto.
process.stderr.write('== plano\n');
const dec = JSON.parse(readFileSync(join(destino, 'decupagem.json'), 'utf8')) as { projeto: string; eventos: { id: string; inicio: number; fim: number; zona: string | null; nota?: string }[] };
dec.projeto = PLANTADO;
dec.eventos = dec.eventos.filter((e) => !['e04-punch-seco', 'e05-custo', 'e06-ia-faz'].includes(e.id));
const preco = dec.eventos.find((e) => e.id === 'e08-preco')!;
preco.zona = 'terco-inferior';
preco.nota = 'T18: defeito plantado (zona terco-inferior: cobre os olhos e a boca).';
for (const e of dec.eventos) e.fim = Math.min(e.fim, Math.floor((tl.duracaoS - 0.05) * 10) / 10);
writeFileSync(join(destino, 'decupagem.json'), JSON.stringify(dec, null, 2) + '\n');

process.stderr.write('== compor + mixar\n');
await cli(['compor', PLANTADO, '--sem-lint']);
await cli(['mixar', PLANTADO, '--catalogo', CATALOGO_SOM]);

// 4. Áudio estourado de 40 a 44 s.
process.stderr.write('== áudio estourado\n');
const wav = join(destino, 'audio-final.wav');
const tmp = join(destino, 'audio-final.estourado.wav');
const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-i', wav, '-af', "volume=12dB:enable='between(t,40,44)'", '-c:a', 'pcm_s16le', '-ar', '48000', tmp]);
if (r.codigo !== 0) throw new Error(r.stderr);
rmSync(wav);
cpSync(tmp, wav);
rmSync(tmp);
await cli(['compor', PLANTADO]);

// 5. Legenda na safe zone: a frase que cobre 30 s vai para y = 1560.
process.stderr.write('== legenda na safe zone\n');
const arqIndex = join(destino, 'composicao', 'index.html');
let html = readFileSync(arqIndex, 'utf8');
const re = /(<script type="application\/json" id="seueditor-legenda">)([\s\S]*?)(<\/script>)/;
const m = re.exec(html)!;
const plano = JSON.parse(m[2]!) as { frases: { id: string; quadroInicio: number; quadroFim: number; inicio: number; fim: number; caixa: { x: number; y: number; w: number; h: number } }[] };
// A frase que cobre 30 s; se a legenda some ali (bloco repetindo a fala), a mais perto de 30 s.
const perto = (f: { quadroInicio: number; quadroFim: number }) => (f.quadroInicio <= 900 && f.quadroFim > 900 ? 0 : Math.min(Math.abs(f.quadroInicio - 900), Math.abs(f.quadroFim - 900)));
const frase = [...plano.frases].sort((a, b) => perto(a) - perto(b))[0]!;
const yOriginal = frase.caixa.y;
frase.caixa.y = 1560;
html = html.replace(re, (_t, a: string, _b: string, c: string) => `${a}${JSON.stringify(plano)}${c}`);
writeFileSync(arqIndex, html);

process.stderr.write('== renderizar v1\n');
const ren = (await cli(['renderizar', PLANTADO, '--versao', 'v1'])).dados as { arquivo: string };

const esperado = {
  projeto: PLANTADO,
  final: ren.arquivo,
  defeitos: [
    { defeito: 'legenda na safe zone', regra: 'safe-zone', camada: 'legenda', instancia: 'legenda-1', frase: frase.id, inicio: frase.inicio, fim: frase.fim, nota: `faixa da frase movida de y=${yOriginal} para y=1560 (a base da safe area é 1480)` },
    { defeito: 'bloco sobre o rosto', regra: 'rosto', camada: 'plano', instancia: 'e08-preco', inicio: preco.inicio, fim: preco.fim, nota: 'zona terco-inferior' },
    { defeito: 'áudio estourado', regra: 'clipping', camada: 'mixagem', inicio: 40, fim: 44, nota: '+12 dB no audio-final.wav' },
    { defeito: 'corte no meio de palavra', regra: 'corte-palavra', camada: 'cortes', t: juncaoPlantada.t, palavra: 'sobrancelhas.', nota: 'cortes adicionar 53,55–53,85 s (original)' },
    { defeito: 'trecho estático longo', regra: 'estatico', camada: 'plano', inicio: 10.1, fim: 22.3, nota: 'sem e04, e05 e e06' },
  ],
};
mkdirSync(EVIDENCIAS, { recursive: true });
writeFileSync(join(EVIDENCIAS, 'plantado-esperado.json'), JSON.stringify(esperado, null, 2) + '\n');
process.stderr.write(`Pronto: ${destino}\n`);
