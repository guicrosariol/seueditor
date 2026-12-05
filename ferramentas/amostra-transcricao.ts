// Ferramenta interna (T07): amostra de verificação das bordas de palavra.
//
//   SEUEDITOR_MOTOR=... SEUEDITOR_PASTA=... node ferramentas/amostra-transcricao.ts <pasta-do-projeto> [saida-dir]
//   node ferramentas/amostra-tabela.ts [saida-dir] > <saida-dir>/tabela.md
//
// Para cada clipe transcrito, escolhe 10 palavras por regra fixa (sem olhar
// erro): 4 que começam frase (a anterior termina em pontuação: em geral vêm
// depois de pausa), 3 que terminam em pontuação (em geral antes de pausa) e
// 3 do meio de frase, espaçadas ao longo do clipe. Para cada borda:
// - energia: o cruzamento do limiar piso + 10 dB (com 30 ms de cada lado)
//   mais próximo do tempo do whisper, a até 0,3 s; sem cruzamento (palavras
//   emendadas), a borda do vale de energia mais fundo a até 0,15 s;
// - ouvido: re-transcrição do recorte de 2,5 s que começa (ou termina) na
//   borda realinhada; deveria começar (terminar) pela palavra.
//
// Saída: <saida-dir>/amostra.json e as faixas de envoltória em
// <saida-dir>/envoltorias.txt (r = whisper, a = realinhado, E = energia;
// um caractere por 10 ms, do mais fraco " " ao mais forte "@").

import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { executarBinario, resolverRecurso } from '../pacote/scripts/motor.ts';
import { lerProjeto } from '../pacote/scripts/projeto.ts';
import {
  agruparPalavras,
  detectarSilencios,
  envoltoriaRms,
  lerSaidaWhisper,
  lerWav,
  realinharPalavras,
  type Envoltoria,
  type Palavra,
} from '../pacote/scripts/transcricao.ts';

const [pastaProjeto, saidaArg] = process.argv.slice(2);
if (!pastaProjeto) {
  console.error('uso: node ferramentas/amostra-transcricao.ts <pasta-do-projeto> [saida-dir]');
  process.exit(2);
}
const saidaDir = saidaArg ?? 'testes/saidas/t07';
mkdirSync(join(saidaDir, 'recortes'), { recursive: true });

const PONTUACAO_FINAL = /[.,!?;:…]$/u;

function escolher(palavras: Palavra[]): { i: number; tipo: string }[] {
  const n = palavras.length;
  const aposPausa: number[] = [];
  const antesPausa: number[] = [];
  const meio: number[] = [];
  for (let i = 1; i < n - 1; i++) {
    const anteriorFecha = PONTUACAO_FINAL.test(palavras[i - 1]!.texto);
    const fecha = PONTUACAO_FINAL.test(palavras[i]!.texto);
    if (anteriorFecha && !fecha) aposPausa.push(i);
    else if (fecha && !anteriorFecha) antesPausa.push(i);
    else if (!fecha && !anteriorFecha && !PONTUACAO_FINAL.test(palavras[i + 1]!.texto) && palavras[i]!.texto.length >= 3)
      meio.push(i);
  }
  const espalhar = (lista: number[], k: number) =>
    lista.length <= k ? lista : Array.from({ length: k }, (_, j) => lista[Math.floor(((j + 0.5) * lista.length) / k)]!);
  return [
    ...espalhar(aposPausa, 4).map((i) => ({ i, tipo: 'após pausa' })),
    ...espalhar(antesPausa, 3).map((i) => ({ i, tipo: 'antes de pausa' })),
    ...espalhar(meio, 3).map((i) => ({ i, tipo: 'meio de frase' })),
  ].sort((a, b) => a.i - b.i);
}

const NIVEIS = ' .:-=+*#%@';
function faixa(env: Envoltoria, a: number, b: number, marcas: Record<string, number>): string {
  const ja = Math.max(0, Math.floor(a / env.janelaS));
  const jb = Math.min(env.db.length, Math.ceil(b / env.janelaS));
  let linha = '';
  let regua = '';
  for (let j = ja; j < jb; j++) {
    const v = env.db[j]!;
    const nivel = Math.max(0, Math.min(NIVEIS.length - 1, Math.floor((v + 72) / 6)));
    linha += NIVEIS[nivel];
    let m = (j - ja) % 10 === 0 ? '|' : ' ';
    for (const [rotulo, t] of Object.entries(marcas)) if (Math.floor(t / env.janelaS) === j) m = rotulo;
    regua += m;
  }
  return `${a.toFixed(2).padStart(6)} ${linha}\n       ${regua}`;
}

/**
 * Borda medida pela energia, perto de `t` (busca em ±0,3 s):
 * - início: a última subida, antes do primeiro trecho de fala da palavra, do
 *   nível do ruído (piso + 10 dB) para fala; entre palavras sem pausa, o fim
 *   do vale mais fundo em volta;
 * - fim: simétrico.
 * Devolve também se a borda é ambígua (sem cruzamento do limiar: vale entre
 * palavras emendadas).
 */
function medirBorda(env: Envoltoria, piso: number, t: number, lado: 'inicio' | 'fim', referencia: number) {
  const j = env.janelaS;
  const limiar = piso + 10;
  const a = Math.max(0, Math.floor((t - 0.3) / j));
  const b = Math.min(env.db.length - 1, Math.ceil((t + 0.3) / j));
  // Cruzamentos do limiar (silêncio → som para início; som → silêncio para fim) com ≥ 30 ms de cada lado.
  const cruzamentos: number[] = [];
  for (let i = a + 3; i <= b - 3; i++) {
    const antes = [env.db[i - 3]!, env.db[i - 2]!, env.db[i - 1]!];
    const depois = [env.db[i]!, env.db[i + 1]!, env.db[i + 2]!];
    if (lado === 'inicio' && antes.every((v) => v < limiar) && depois.every((v) => v >= limiar)) cruzamentos.push(i * j);
    if (lado === 'fim' && antes.every((v) => v >= limiar) && depois.every((v) => v < limiar)) cruzamentos.push(i * j);
  }
  if (cruzamentos.length) {
    const melhor = cruzamentos.reduce((x, y) => (Math.abs(y - referencia) < Math.abs(x - referencia) ? y : x));
    return { t: melhor, criterio: 'limiar', ambiguo: false };
  }
  // Sem pausa: vale mais fundo a ±0,15 s; início = saída do vale, fim = entrada.
  const va = Math.max(0, Math.floor((referencia - 0.15) / j));
  const vb = Math.min(env.db.length - 1, Math.ceil((referencia + 0.15) / j));
  let iMin = va;
  for (let i = va; i <= vb; i++) if (env.db[i]! < env.db[iMin]!) iMin = i;
  let picoE = -Infinity;
  let picoD = -Infinity;
  for (let i = va; i <= iMin; i++) picoE = Math.max(picoE, env.db[i]!);
  for (let i = iMin; i <= vb; i++) picoD = Math.max(picoD, env.db[i]!);
  const prof = Math.min(picoE, picoD) - env.db[iMin]!;
  const teto = env.db[iMin]! + Math.max(6, prof / 2);
  let e = iMin;
  while (e > va && env.db[e - 1]! < teto) e--;
  let d = iMin;
  while (d < vb && env.db[d + 1]! < teto) d++;
  return { t: lado === 'inicio' ? (d + 1) * j : e * j, criterio: `vale ${prof.toFixed(0)} dB`, ambiguo: prof < 6 };
}

async function retranscrever(taxa: number, amostras: Int16Array, a: number, b: number, nome: string) {
  const pad = Math.round(0.3 * taxa);
  const ia = Math.max(0, Math.round(a * taxa));
  const ib = Math.min(amostras.length, Math.round(b * taxa));
  const n = Math.max(0, ib - ia);
  const dados = Buffer.alloc((n + 2 * pad) * 2);
  for (let i = 0; i < n; i++) dados.writeInt16LE(amostras[ia + i]!, (pad + i) * 2);
  const cab = Buffer.alloc(44);
  cab.write('RIFF', 0, 'ascii');
  cab.writeUInt32LE(36 + dados.length, 4);
  cab.write('WAVE', 8, 'ascii');
  cab.write('fmt ', 12, 'ascii');
  cab.writeUInt32LE(16, 16);
  cab.writeUInt16LE(1, 20);
  cab.writeUInt16LE(1, 22);
  cab.writeUInt32LE(taxa, 24);
  cab.writeUInt32LE(taxa * 2, 28);
  cab.writeUInt16LE(2, 32);
  cab.writeUInt16LE(16, 34);
  cab.write('data', 36, 'ascii');
  cab.writeUInt32LE(dados.length, 40);
  const arq = join(saidaDir, 'recortes', `${nome}.wav`);
  writeFileSync(arq, Buffer.concat([cab, dados]));
  if (n === 0) return '';
  const r = await executarBinario('whisper-cli', ['-m', resolverRecurso('modelo'), '-f', arq, '-l', 'pt', '-nt', '-np']);
  return r.stdout.replace(/\s+/g, ' ').trim();
}

const normalizar = (s: string) =>
  s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();

type Linha = {
  clipe: string;
  i: number;
  tipo: string;
  texto: string;
  lado: 'inicio' | 'fim';
  cru: number;
  realinhado: number;
  energia: number;
  criterioEnergia: string;
  ambiguo: boolean;
  /** Re-transcrição do recorte que começa (início) ou termina (fim) na borda realinhada. */
  ouvido: string;
  ouvidoOk: boolean;
};

const projeto = lerProjeto(pastaProjeto);
const linhas: Linha[] = [];
let faixas = '';
for (const clipe of projeto.clipes) {
  const pastaTrab = join(pastaProjeto, 'trabalho', 'transcricao');
  const cru = agruparPalavras(lerSaidaWhisper(readFileSync(join(pastaTrab, `${clipe.id}.whisper.json`))).segmentos);
  const { taxa, amostras } = lerWav(readFileSync(join(pastaTrab, `${clipe.id}.wav`)));
  const env = envoltoriaRms(amostras, taxa);
  const analise = detectarSilencios(env);
  const realinhado = realinharPalavras(cru, analise.silencios).palavras;
  for (const { i, tipo } of escolher(cru)) {
    const r = cru[i]!;
    const a = realinhado[i]!;
    const alvo = normalizar(r.texto).split(' ');
    for (const lado of ['inicio', 'fim'] as const) {
      // Referência para escolher o cruzamento de energia: o tempo do whisper cru.
      const m = medirBorda(env, analise.pisoDb, r[lado], lado, r[lado]);
      const txt = lado === 'inicio'
        ? await retranscrever(taxa, amostras, a.inicio, Math.min(env.duracaoS, a.inicio + 2.5), `${clipe.id}-${i}-ini`)
        : await retranscrever(taxa, amostras, Math.max(0, a.fim - 2.5), a.fim, `${clipe.id}-${i}-fim`);
      const ps = normalizar(txt).split(' ');
      const ouvidoOk = lado === 'inicio' ? ps[0] === alvo[0] : ps[ps.length - 1] === alvo[alvo.length - 1];
      const linha: Linha = {
        clipe: clipe.id, i, tipo, texto: r.texto, lado, cru: r[lado], realinhado: a[lado],
        energia: Math.round(m.t * 1000) / 1000, criterioEnergia: m.criterio, ambiguo: m.ambiguo, ouvido: txt, ouvidoOk,
      };
      linhas.push(linha);
      console.log(JSON.stringify(linha));
      faixas += `\n${clipe.id} #${i} "${r.texto}" (${tipo}) ${lado}: whisper ${r[lado]}  realinhado ${a[lado]}  energia ${m.t.toFixed(2)} (${m.criterio})\n`;
      faixas += faixa(env, Math.min(r[lado], a[lado], m.t) - 0.25, Math.max(r[lado], a[lado], m.t) + 0.25, { r: r[lado], a: a[lado], E: m.t }) + '\n';
    }
  }
}
writeFileSync(join(saidaDir, 'amostra.json'), JSON.stringify(linhas, null, 2) + '\n');
writeFileSync(join(saidaDir, 'envoltorias.txt'), faixas);
