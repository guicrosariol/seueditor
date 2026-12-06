// Evidências do T12 (acervo de som real) em testes/saidas/t12/:
//   1. Mixagem com o catálogo real (`pacote/som/catalogo.json`) em cópias dos
//      projetos reais IMG_8415 (sem a música de usuário sintética do T17, para
//      a trilha sair do acervo) e IMG_8416: avisos sem-trilha/sem-sfx, −14 ±1
//      LUFS, pico < −1 dBTP, ducking ≥ 18 dB (stems, só nas falas), SFX a ±1
//      quadro (correlação com o próprio arquivo, o método do T17) e o nível
//      de cada SFX em relação à voz (stems).
//   2. Validação do T11 com música real: BPM do `musica analisar` contra uma
//      contagem independente por onsets de grave (bumbo), em 5 trilhas.
//   3. Calibração dos detectores de voz: fala real do corpus injetada no
//      centro de 2 trilhas a −6 e −12 dB (heurística espectral e whisper).
//
// As cópias dos projetos ficam em testes/saidas/t12/trabalho (clones APFS;
// os projetos originais da pasta de trabalho não são tocados).
//
// Uso (na raiz, depois de `node ferramentas/catalogar-som.ts`):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/t12/evidencias.ts [--sem-calibracao]

import { constants, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { executarCli, type Envelope } from '../../pacote/scripts/cli.ts';
import { comandos } from '../../pacote/scripts/comandos/index.ts';
import { lerCatalogoSom, PASTA_SOM } from '../../pacote/scripts/catalogo.ts';
import type { RelatorioMixagem } from '../../pacote/scripts/mixagem.ts';
import { executarBinario } from '../../pacote/scripts/motor.ts';
import { interpretarEbur128 } from '../../pacote/scripts/musica.ts';
import { bpmPorOnsets } from './onsets.ts';
import { lerWav, localizarSfx } from '../../testes/transiente.ts';
import { indicioVoz, RAIZ, transcreverMusica } from '../catalogar-som.ts';

const SAIDA = join(RAIZ, 'testes', 'saidas', 't12');
const TRABALHO = join(SAIDA, 'trabalho');
const ORIGEM = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos');
const FPS = 30;
const { values } = parseArgs({ options: { 'sem-calibracao': { type: 'boolean', default: false } } });
process.env.SEUEDITOR_PASTA = TRABALHO;

async function cli(argv: string[]): Promise<Envelope<Record<string, unknown>>> {
  let out = '';
  await executarCli([...argv, '--json'], comandos, { stdout: (t) => (out += t), stderr: (t) => process.stderr.write(t) });
  return JSON.parse(out) as Envelope<Record<string, unknown>>;
}

async function ffmpegErr(args: string[]): Promise<string> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args], { timeoutMs: 300_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr.slice(-800)}`);
  return r.stderr;
}
async function pcmMono(arquivo: string, taxa: number, inicioS = 0, duracaoS?: number): Promise<Float32Array> {
  const tmp = join(mkdtempSync(join(tmpdir(), 'seueditor-t12-')), 'a.f32');
  await ffmpegErr(['-ss', String(inicioS), ...(duracaoS ? ['-t', String(duracaoS)] : []), '-i', arquivo, '-map', '0:a:0', '-ac', '1', '-ar', String(taxa), '-f', 'f32le', tmp]);
  const b = readFileSync(tmp);
  rmSync(join(tmp, '..'), { recursive: true, force: true });
  return new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
}
async function medir(arquivo: string) {
  const eb = interpretarEbur128(await ffmpegErr(['-i', arquivo, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']));
  return { lufs: eb.integradoLufs, picoDbtp: eb.picoDbtp, lraLu: eb.lraLu };
}
async function medirRegioes(stem: string, regioes: { inicio: number; fim: number }[]): Promise<number | null> {
  const sel = regioes.map((r) => `between(t,${r.inicio},${r.fim})`).join('+');
  return interpretarEbur128(await ffmpegErr(['-i', stem, '-af', `aselect='${sel}',asetpts=N/SR/TB,ebur128`, '-f', 'null', '-'])).integradoLufs;
}
/** Maior LUFS momentâneo de um trecho de um stem. */
async function maiorMomentaneo(stem: string, ini: number, fim: number): Promise<number> {
  const eb = interpretarEbur128(await ffmpegErr(['-ss', String(Math.max(0, ini)), '-t', String(fim - Math.max(0, ini)), '-i', stem, '-af', 'apad=pad_dur=0.5,ebur128', '-f', 'null', '-']));
  return eb.momentaneo.reduce((m, [, v]) => Math.max(m, v), -120);
}
const r2 = (v: number | null) => (v === null ? null : Number(v.toFixed(2)));

// ---------------------------------------------------------------- 1. mixagem com o acervo real

function clonarProjeto(origem: string, destinoNome: string, semMusica: boolean): void {
  const destino = join(TRABALHO, 'projetos', destinoNome);
  if (existsSync(join(destino, 'projeto.json'))) return;
  mkdirSync(join(TRABALHO, 'projetos'), { recursive: true });
  cpSync(join(ORIGEM, origem), destino, { recursive: true, mode: constants.COPYFILE_FICLONE });
  for (const lixo of ['audio-final.wav', 'audio-final.json', 'composicao', 'previa', 'trabalho/mixagem']) rmSync(join(destino, lixo), { recursive: true, force: true });
  const p = JSON.parse(readFileSync(join(destino, 'projeto.json'), 'utf8')) as Record<string, unknown>;
  p.pasta = destinoNome;
  p.slug = destinoNome.slice(11);
  if (semMusica) {
    delete p.musica;
    rmSync(join(destino, 'musica'), { recursive: true, force: true });
  }
  writeFileSync(join(destino, 'projeto.json'), JSON.stringify(p, null, 2) + '\n');
}

async function mixagem(): Promise<{ resultados: Record<string, unknown>[]; saidasCli: Record<string, unknown> }> {
  const projetos = [
    { nome: '2026-12-05-t12-img-8415', origem: '2026-12-05-img-8415', video: 'IMG_8415.MOV (plano de 14 eventos, sem a música de usuário do T17)' },
    { nome: '2026-12-05-t12-img-8416', origem: '2026-12-05-img-8416', video: 'IMG_8416.MOV (plano curto do T17)' },
  ];
  const catalogo = lerCatalogoSom();
  const resultados: Record<string, unknown>[] = [];
  const saidasCli: Record<string, unknown> = {};
  for (const p of projetos) {
    clonarProjeto(p.origem, p.nome, true);
    process.stderr.write(`\n== mixar ${p.nome}\n`);
    const env = await cli(['mixar', p.nome, '--stems', '--sem-aprendizado']);
    saidasCli[p.nome] = env;
    if (!env.ok) throw new Error(`mixar ${p.nome} falhou: ${JSON.stringify(env.erros)}`);
    const pasta = join(TRABALHO, 'projetos', p.nome);
    const rel = JSON.parse(readFileSync(join(pasta, 'audio-final.json'), 'utf8')) as RelatorioMixagem;
    const wav = join(pasta, 'audio-final.wav');
    const med = await medir(wav);
    const w = lerWav(readFileSync(wav));
    let ducking: Record<string, unknown> | null = null;
    if (rel.trilha && rel.stems?.trilha && rel.stems.voz) {
      const reg = rel.trilha.regioesFala;
      const voz = await medirRegioes(rel.stems.voz, reg);
      const trilha = await medirRegioes(rel.stems.trilha, reg);
      ducking = { regioes: reg.length, vozLufs: r2(voz), trilhaLufs: r2(trilha), diferencaDb: voz !== null && trilha !== null ? r2(voz - trilha) : null, doRelatorio: rel.medicoes.ducking };
    }
    const vozStem = rel.stems?.voz ? (await medir(rel.stems.voz)).lufs : null;
    const cache = new Map<string, Float32Array>();
    // O stem dos SFX (sem voz nem trilha) diz se o mixer pôs o pico no lugar;
    // o áudio final (método do T17) diz se ele ainda se acha sob a voz.
    const stem = rel.stems?.sfx ? lerWav(readFileSync(rel.stems.sfx)) : null;
    const sfx = [];
    for (const d of rel.sfx.disparos) {
      let modelo = cache.get(d.sfx);
      if (!modelo) {
        const item = catalogo.sfx.find((x) => x.id === d.sfx)!;
        const m = lerWav(readFileSync(join(PASTA_SOM, item.arquivo)));
        // localizarSfx espera o modelo com os mesmos canais do áudio final.
        modelo = m.canais === 2 ? m.pcm : Float32Array.from({ length: m.pcm.length * 2 }, (_, i) => m.pcm[i >> 1]!);
        cache.set(d.sfx, modelo);
      }
      const loc = localizarSfx(w.pcm, w.taxa, modelo, d.pico_s, d.t, 0.1);
      const erroMs = Number(((loc.t - d.t) * 1000).toFixed(2));
      const locStem = stem ? localizarSfx(stem.pcm, stem.taxa, modelo, d.pico_s, d.t, 0.1) : null;
      const erroStemMs = locStem ? Number(((locStem.t - d.t) * 1000).toFixed(2)) : null;
      const item = catalogo.sfx.find((x) => x.id === d.sfx)!;
      const sfxMomentaneo = rel.stems?.sfx ? await maiorMomentaneo(rel.stems.sfx, d.inicioS, d.inicioS + item.duracao_s) : null;
      sfx.push({
        id: d.id, origem: d.origem, familia: d.familia, sfx: d.sfx, t: d.t, quadro: Math.round((d.t + 0.0005) * FPS),
        transienteS: loc.t, erroMs, correlacao: loc.correlacao, achado: loc.correlacao >= 0.5, dentroDeUmQuadro: Math.abs(erroMs) <= 1000 / FPS,
        noStem: locStem && { t: locStem.t, erroMs: erroStemMs, correlacao: locStem.correlacao, dentroDeUmQuadro: Math.abs(erroStemMs!) <= 1000 / FPS },
        nivelPedidoDb: d.nivelDb, ganhoDb: d.ganhoDb,
        sfxMaiorMomentaneoLufs: sfxMomentaneo === null ? null : r2(sfxMomentaneo),
        relativoAVozDb: sfxMomentaneo !== null && vozStem !== null ? r2(sfxMomentaneo - vozStem) : null,
      });
    }
    const achados = sfx.filter((s) => s.achado);
    const avisos = (env.avisos ?? []).map((a) => a.codigo);
    resultados.push({
      projeto: p.nome,
      video: p.video,
      duracaoS: rel.duracaoS,
      trilha: rel.trilha ? { origem: rel.trilha.origem, id: rel.trilha.id, escolha: rel.trilha.escolha, inicioNaFaixaS: rel.trilha.inicioNaFaixaS, repeticoes: rel.trilha.repeticoes, alinhamento: rel.trilha.alinhamento } : null,
      avisos,
      semAvisoSemTrilhaSemSfx: !avisos.includes('sem-trilha') && !avisos.includes('sem-sfx'),
      loudness: { ...med, ok: med.lufs !== null && Math.abs(med.lufs + 14) <= 1 && med.picoDbtp !== null && med.picoDbtp < -1 },
      ducking: ducking && { ...ducking, ok: (ducking.diferencaDb as number) >= 18 },
      vozStemLufs: r2(vozStem),
      sfx: {
        disparos: sfx.length,
        achados: achados.length,
        dentroDeUmQuadro: achados.filter((s) => s.dentroDeUmQuadro).length,
        maiorErroMs: achados.length ? Math.max(...achados.map((s) => Math.abs(s.erroMs))) : null,
        // Critério do T17: todo SFX achado no áudio final (correlação ≥ 0,5) a ±1 quadro.
        ok: achados.length > 0 && achados.every((s) => s.dentroDeUmQuadro),
        foraDeUmQuadro: achados.filter((s) => !s.dentroDeUmQuadro).map((s) => ({ id: s.id, sfx: s.sfx, erroMs: s.erroMs, correlacao: s.correlacao, noStem: s.noStem })),
        stem: {
          dentroDeUmQuadro: sfx.filter((s) => s.noStem?.dentroDeUmQuadro).length,
          maiorErroMs: Math.max(...sfx.map((s) => Math.abs(s.noStem?.erroMs ?? Infinity))),
          menorCorrelacao: Math.min(...sfx.map((s) => s.noStem?.correlacao ?? -1)),
          ok: sfx.length > 0 && sfx.every((s) => s.noStem?.dentroDeUmQuadro),
        },
        relativoAVozDb: sfx.map((s) => s.relativoAVozDb).filter((v): v is number => v !== null).sort((a, b) => a - b),
        familias: [...new Set(sfx.map((s) => s.familia))],
        arquivos: [...new Set(sfx.map((s) => s.sfx))],
        lista: sfx,
      },
      descartados: rel.sfx.descartados.length,
    });
  }
  return { resultados, saidasCli };
}

// ---------------------------------------------------------------- 2. BPM com música real

async function validarBpm(): Promise<Record<string, unknown>[]> {
  const ids = ['high-technologic-beat-explosion', 'after-party', 'cant-stop-my-feet', 'sunglasses', 'walking-away'];
  const catalogo = lerCatalogoSom();
  const linhas: Record<string, unknown>[] = [];
  for (const id of ids) {
    const f = catalogo.faixas.find((x) => x.id === id)!;
    const env = await cli(['musica', 'analisar', join(PASTA_SOM, f.arquivo)]);
    const a = env.dados as { bpm: { valor: number | null; confianca: number; candidatos: unknown[] } };
    const meio = Math.max(0, f.duracao_s / 2 - 20);
    const contagem = bpmPorOnsets(await pcmMono(join(PASTA_SOM, f.arquivo), 11025, meio, 40), 11025);
    const t11 = a.bpm.valor;
    let relacao = '—';
    if (t11 !== null && contagem.bpm !== null) {
      const r = t11 / contagem.bpm;
      relacao = Math.abs(r - 1) <= 0.04 ? 'igual' : Math.abs(r - 2) <= 0.08 ? 'dobro' : Math.abs(r - 0.5) <= 0.02 ? 'metade' : Math.abs(r - 1.5) <= 0.06 ? '3/2' : Math.abs(r - 2 / 3) <= 0.03 ? '2/3' : 'diferente';
    }
    linhas.push({ id, titulo: f.titulo, bpmPagina: null, bpmT11: t11, confiancaT11: a.bpm.confianca, candidatosT11: a.bpm.candidatos, contagemOnsets: contagem, trechoS: [Number(meio.toFixed(1)), Number((meio + 40).toFixed(1))], relacao });
  }
  return linhas;
}

// ---------------------------------------------------------------- 3. calibração da voz

async function calibrarVoz(): Promise<Record<string, unknown>[]> {
  const voz = await pcmMono(join(ORIGEM, '2026-12-05-img-8415', 'trabalho', 'transcricao', 'clipe-01.wav'), 16000, 0, 60);
  const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);
  const temp = mkdtempSync(join(tmpdir(), 'seueditor-t12-voz-'));
  const linhas: Record<string, unknown>[] = [];
  try {
    for (const id of ['after-party', 'walking-away']) {
      const arq = join(PASTA_SOM, 'faixas', `${id}.mp3`);
      const tmp = join(temp, `${id}.f32`);
      await ffmpegErr(['-t', '60', '-i', arq, '-map', '0:a:0', '-ac', '2', '-ar', '16000', '-f', 'f32le', tmp]);
      const b = readFileSync(tmp);
      const est = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
      const mono = new Float32Array(est.length / 2).map((_, i) => (est[2 * i]! + est[2 * i + 1]!) / 2);
      for (const rel of [null, -6, -12]) {
        const m = est.slice();
        if (rel !== null) {
          const g = (rms(mono) / rms(voz)) * 10 ** (rel / 20);
          for (let i = 0; i < Math.min(voz.length, m.length / 2); i++) {
            m[2 * i]! += voz[i]! * g;
            m[2 * i + 1]! += voz[i]! * g;
          }
        }
        const espectral = indicioVoz(m, 16000);
        const wav = join(temp, `${id}-${rel ?? 'sem'}.wav`);
        await gravarWav(m, wav);
        const transcricao = await transcreverMusica(wav, temp);
        linhas.push({ faixa: id, vozInjetadaDb: rel, espectral: { suspeita: espectral.suspeita, fracaoCentrada: espectral.fracaoCentrada, modulacaoSilabica: espectral.modulacaoSilabica }, whisper: transcricao });
      }
    }
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
  return linhas;
}

async function gravarWav(estereo: Float32Array, destino: string): Promise<void> {
  const f32 = `${destino}.f32`;
  writeFileSync(f32, Buffer.from(estereo.buffer, estereo.byteOffset, estereo.byteLength));
  await ffmpegErr(['-f', 'f32le', '-ar', '16000', '-ac', '2', '-i', f32, '-c:a', 'pcm_s16le', destino]);
}

// ---------------------------------------------------------------- principal

async function main(): Promise<void> {
  mkdirSync(SAIDA, { recursive: true });
  const { resultados, saidasCli } = await mixagem();
  writeFileSync(join(SAIDA, 'mixagem.json'), JSON.stringify(resultados, null, 2) + '\n');
  writeFileSync(join(SAIDA, 'saidas-cli.json'), JSON.stringify(saidasCli, null, 2) + '\n');
  const bpm = await validarBpm();
  writeFileSync(join(SAIDA, 'bpm.json'), JSON.stringify(bpm, null, 2) + '\n');
  const voz = values['sem-calibracao'] ? null : await calibrarVoz();
  if (voz) writeFileSync(join(SAIDA, 'calibracao-voz.json'), JSON.stringify(voz, null, 2) + '\n');
  console.log(JSON.stringify({ mixagem: resultados.map((r) => ({ ...r, sfx: { ...(r.sfx as Record<string, unknown>), lista: undefined } })), bpm, voz }, null, 2));
}

await main();
