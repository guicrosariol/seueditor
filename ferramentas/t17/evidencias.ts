// Evidências do T17 (mixagem) nos vídeos reais do corpus, com o catálogo de
// som SINTÉTICO (testes/sintese-sfx.ts) e uma música de usuário sintética
// (testes/sintese-musica.ts, recebida com `musica receber`). Nada é baixado e
// o `pacote/som/catalogo.json` continua vazio.
//
// Projetos (na pasta de trabalho de desenvolvimento):
//   - 2026-12-05-img-8415  (T16: IMG_8415, plano com 13 blocos e B-roll) → música do usuário
//   - 2026-12-05-img-8416  (criado aqui: IMG_8416, plano curto)          → trilha do catálogo
//   - 2026-12-05-whatsapp  (criado aqui: vídeo do WhatsApp, plano curto) → música do usuário
//   - 2026-12-04-corpus-t06 (os 3 vídeos juntos, sem plano)               → trilha do catálogo
//
// Critérios medidos (testes/saidas/t17/criterios.json):
//   1. −14 ±1 LUFS e true peak abaixo de −1 dBTP no audio-final.wav de cada um
//      (ebur128 independente) e no MP4 final do IMG_8415 (render + conferirD20).
//   2. Trilha ≥ 18 dB abaixo da voz nas falas: stems separados (voz e trilha,
//      no ganho do master), só as regiões de fala, loudness integrado de cada.
//   3. SFX a ±1 quadro do pico declarado: o transiente de cada SFX sintético
//      localizado no áudio final por correlação com o próprio transiente (acha
//      o som sob a voz), mais um detector de ataque cego (`testes/transiente.ts`).
//
// Uso (na raiz):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor SEUEDITOR_PASTA=$PWD/testes/saidas/trabalho \
//     node ferramentas/t17/evidencias.ts [--sem-render]

import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { executarCli, type Envelope } from '../../pacote/scripts/cli.ts';
import { comandos } from '../../pacote/scripts/comandos/index.ts';
import type { RelatorioMixagem } from '../../pacote/scripts/mixagem.ts';
import { executarBinario } from '../../pacote/scripts/motor.ts';
import { interpretarEbur128 } from '../../pacote/scripts/musica.ts';
import { pastaProjetos } from '../../pacote/scripts/pastas.ts';
import type { Projeto } from '../../pacote/scripts/projeto.ts';
import { FAIXAS_CURTAS, FAIXAS_LONGAS, gerarCatalogoTeste } from '../../testes/sintese-sfx.ts';
import { escreverWav, RECEITAS, sintetizar } from '../../testes/sintese-musica.ts';
import { detectarTransiente, lerWav, localizarSfx } from '../../testes/transiente.ts';

const RAIZ = fileURLToPath(new URL('../../', import.meta.url));
const SAIDA = join(RAIZ, 'testes', 'saidas', 't17');
const ORIGEM = '2026-12-04-corpus-t06';
const FPS = 30;
const { values } = parseArgs({ options: { 'sem-render': { type: 'boolean', default: false } } });

async function cli(argv: string[]): Promise<Envelope<Record<string, unknown>>> {
  let out = '';
  await executarCli([...argv, '--json'], comandos, { stdout: (t) => (out += t), stderr: (t) => process.stderr.write(t) });
  return JSON.parse(out) as Envelope<Record<string, unknown>>;
}
async function cliOk(argv: string[]): Promise<Envelope<Record<string, unknown>>> {
  const e = await cli(argv);
  if (!e.ok) throw new Error(`${argv.join(' ')} falhou: ${JSON.stringify(e.erros)}`);
  return e;
}

function ligar(de: string, para: string): void {
  mkdirSync(dirname(para), { recursive: true });
  if (existsSync(para)) return;
  try {
    linkSync(de, para);
  } catch {
    copyFileSync(de, para);
  }
}

/** Projeto de um clipe do corpus (links físicos para o normalizado, a transcrição e o rastreamento), com cortes e um plano curto. */
async function projetoDeUmClipe(nomeOriginal: string, pastaNova: string, nome: string): Promise<string> {
  const origem = join(pastaProjetos(), ORIGEM);
  const destino = join(pastaProjetos(), pastaNova);
  const p = JSON.parse(readFileSync(join(origem, 'projeto.json'), 'utf8')) as Projeto;
  const clipe = p.clipes.find((c) => c.nomeOriginal === nomeOriginal);
  if (!clipe) throw new Error(`O projeto do corpus não tem ${nomeOriginal}.`);
  if (!existsSync(join(destino, 'timeline.json'))) {
    mkdirSync(destino, { recursive: true });
    const novo: Projeto = { ...p, nome, slug: pastaNova.slice(11), pasta: pastaNova, clipes: [{ ...clipe, ordem: 1 }] };
    delete novo.musica;
    writeFileSync(join(destino, 'projeto.json'), JSON.stringify(novo, null, 2) + '\n');
    for (const rel of [`normalizados/${clipe.id}.mp4`, `transcricoes/${clipe.id}.json`, `rastreamento/${clipe.id}.rosto.json`, `rastreamento/${clipe.id}.mascara.mp4`, `trabalho/transcricao/${clipe.id}.wav`]) {
      if (existsSync(join(origem, rel))) ligar(join(origem, rel), join(destino, rel));
    }
    const indice = JSON.parse(readFileSync(join(origem, 'transcricao.json'), 'utf8')) as { clipes: { clipe: string }[] };
    writeFileSync(join(destino, 'transcricao.json'), JSON.stringify({ ...indice, projeto: pastaNova, clipes: indice.clipes.filter((c) => c.clipe === clipe.id) }, null, 2) + '\n');
    await cliOk(['cortes', 'sugerir', '--projeto', pastaNova]);
    await cliOk(['cortes', 'timeline', '--projeto', pastaNova]);
  }
  // Plano curto: gancho no começo, uma ênfase no meio e o CTA no fim.
  const tl = JSON.parse(readFileSync(join(destino, 'timeline.json'), 'utf8')) as { duracaoS: number };
  const D = Math.floor(tl.duracaoS * FPS) / FPS;
  const q = (t: number) => Math.round(t * FPS) / FPS;
  writeFileSync(
    join(destino, 'decupagem.json'),
    JSON.stringify(
      {
        versao: 1,
        projeto: pastaNova,
        estilo: 'dinamico-creator',
        resumo: `Plano curto de teste do T17 (${nomeOriginal}).`,
        legenda: { ativa: true },
        eventos: [
          { id: 'e01-gancho', tipo_momento: 'gancho', inicio: 0.1, fim: 2.6, bloco: 'gancho-cinetico', nivel: 1, zona: null, parametros: { texto: 'OLHA ISSO AQUI' } },
          { id: 'e02-enfase', tipo_momento: 'enfase_palavra', inicio: q(D * 0.4), fim: q(D * 0.4 + 1.5), bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'ATENÇÃO' } },
          { id: 'e03-virada', tipo_momento: 'virada', inicio: q(D * 0.6), fim: q(D * 0.6 + 1.2), bloco: 'flash-transicao', nivel: 1, zona: null, parametros: {} },
          { id: 'e04-cta', tipo_momento: 'cta', inicio: q(D - 3.2), fim: q(D - 0.2), bloco: 'cta-arroba', nivel: 1, zona: null, parametros: {} },
        ],
        extras: [],
      },
      null,
      2,
    ) + '\n',
  );
  return destino;
}

async function ffmpegErr(args: string[]): Promise<string> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-hide_banner', '-nostats', '-y', ...args], { timeoutMs: 300_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr.slice(-1000)}`);
  return r.stderr;
}

async function medir(arquivo: string): Promise<{ lufs: number | null; picoDbtp: number | null; lraLu: number | null }> {
  const eb = interpretarEbur128(await ffmpegErr(['-i', arquivo, '-map', '0:a:0', '-af', 'ebur128=peak=true', '-f', 'null', '-']));
  return { lufs: eb.integradoLufs, picoDbtp: eb.picoDbtp, lraLu: eb.lraLu };
}

/** Loudness integrado só das regiões de fala de um stem (WAV float). */
async function medirRegioes(stem: string, regioes: { inicio: number; fim: number }[]): Promise<number | null> {
  const sel = regioes.map((r) => `between(t,${r.inicio},${r.fim})`).join('+');
  const eb = interpretarEbur128(await ffmpegErr(['-i', stem, '-af', `aselect='${sel}',asetpts=N/SR/TB,ebur128`, '-f', 'null', '-']));
  return eb.integradoLufs;
}

const r2 = (v: number | null) => (v === null ? null : Number(v.toFixed(2)));

async function main(): Promise<void> {
  mkdirSync(SAIDA, { recursive: true });
  // Catálogo sintético (curtas + uma longa) e uma música de usuário sintética.
  const pastaCat = join(SAIDA, 'catalogo');
  rmSync(pastaCat, { recursive: true, force: true });
  const catalogo = await gerarCatalogoTeste(pastaCat, { faixas: [...FAIXAS_CURTAS, ...FAIXAS_LONGAS] });
  const musicaUsuario = join(SAIDA, 'musica-usuario-subida-120.wav');
  escreverWav(musicaUsuario, sintetizar(RECEITAS.find((r) => r.nome === 'subida-120')!));

  const projetos: { pasta: string; musica: boolean; video: string }[] = [
    { pasta: '2026-12-05-img-8415', musica: true, video: 'IMG_8415.MOV' },
    { pasta: '2026-12-05-img-8416', musica: false, video: 'IMG_8416.MOV' },
    { pasta: '2026-12-05-whatsapp', musica: true, video: 'whatsapp-2026-12-03.mp4' },
    { pasta: ORIGEM, musica: false, video: 'os 3 vídeos juntos' },
  ];
  await projetoDeUmClipe('IMG_8416.MOV', '2026-12-05-img-8416', 'IMG 8416');
  await projetoDeUmClipe('whatsapp-2026-12-03.mp4', '2026-12-05-whatsapp', 'WhatsApp');

  const resultados: Record<string, unknown>[] = [];
  const saidasCli: Record<string, unknown> = {};
  for (const p of projetos) {
    const pasta = join(pastaProjetos(), p.pasta);
    const proj = JSON.parse(readFileSync(join(pasta, 'projeto.json'), 'utf8')) as Projeto;
    if (p.musica && !proj.musica) await cliOk(['musica', 'receber', musicaUsuario, '--projeto', p.pasta]);
    if (!p.musica && proj.musica) throw new Error(`${p.pasta} tem música do usuário; a evidência pede a trilha do catálogo.`);
    process.stderr.write(`\n== ${p.pasta} (${p.video})\n`);
    const env = await cliOk(['mixar', p.pasta, '--catalogo', catalogo, '--stems']);
    saidasCli[p.pasta] = env;
    const rel = JSON.parse(readFileSync(join(pasta, 'audio-final.json'), 'utf8')) as RelatorioMixagem;
    const wav = join(pasta, 'audio-final.wav');
    const med = await medir(wav);
    const w = lerWav(readFileSync(wav));
    // Critério 2: stems separados, só nas falas.
    let ducking: Record<string, unknown> | null = null;
    if (rel.trilha && rel.stems?.trilha && rel.stems.voz) {
      const reg = rel.trilha.regioesFala;
      const voz = await medirRegioes(rel.stems.voz, reg);
      const trilha = await medirRegioes(rel.stems.trilha, reg);
      ducking = { regioes: reg.length, segundos: r2(reg.reduce((s, r) => s + r.fim - r.inicio, 0)), vozLufs: r2(voz), trilhaLufs: r2(trilha), diferencaDb: voz !== null && trilha !== null ? r2(voz - trilha) : null };
    }
    // Critério 3: transiente de cada SFX no áudio final.
    // Dois detectores: o de ataque (cego: só o áudio) e a correlação com o
    // transiente do SFX sintético (acha o som mesmo sob a voz). O critério usa
    // a correlação; o ataque cego vale onde o SFX não está mascarado.
    const cacheSfx = new Map<string, Float32Array>();
    const catJson = JSON.parse(readFileSync(catalogo, 'utf8')) as { sfx: { id: string; arquivo: string }[] };
    const sfx = rel.sfx.disparos.map((d) => {
      let modelo = cacheSfx.get(d.sfx);
      if (!modelo) {
        modelo = lerWav(readFileSync(join(pastaCat, catJson.sfx.find((x) => x.id === d.sfx)!.arquivo))).pcm;
        cacheSfx.set(d.sfx, modelo);
      }
      const loc = localizarSfx(w.pcm, w.taxa, modelo, d.pico_s, d.t, 0.1);
      const tr = detectarTransiente(w.pcm, w.taxa, d.t, 0.1);
      const erroMs = Number(((loc.t - d.t) * 1000).toFixed(2));
      const erroAtaqueMs = Number(((tr.t - d.t) * 1000).toFixed(1));
      return {
        id: d.id, origem: d.origem, familia: d.familia, sfx: d.sfx, picoDeclaradoS: d.t, quadro: Math.round((d.t + 0.0005) * FPS),
        transienteS: loc.t, erroMs, correlacao: loc.correlacao, achado: loc.correlacao >= 0.5,
        ataqueCego: { t: tr.t, erroMs: erroAtaqueMs, forcaDb: tr.forcaDb, dentroDeUmQuadro: Math.abs(erroAtaqueMs) <= 1000 / FPS },
        ganhoDb: d.ganhoDb,
      };
    });
    const nitidos = sfx.filter((s) => s.achado && s.origem === 'bloco');
    resultados.push({
      projeto: p.pasta,
      video: p.video,
      duracaoS: rel.duracaoS,
      amostras: w.pcm.length / w.canais,
      amostrasEsperadas: rel.quadros * 1600,
      taxa: w.taxa,
      trilha: rel.trilha ? { origem: rel.trilha.origem, id: rel.trilha.id, inicioNaFaixaS: rel.trilha.inicioNaFaixaS, repeticoes: rel.trilha.repeticoes, alinhamento: rel.trilha.alinhamento, miniSilencios: rel.trilha.miniSilencios } : null,
      criterio1: { audioFinal: med, ok: med.lufs !== null && Math.abs(med.lufs + 14) <= 1 && med.picoDbtp !== null && med.picoDbtp < -1, normalizacao: rel.master.normalizacao, silencioFinalS: rel.medicoes.silencioFinalS },
      criterio2: ducking && { ...ducking, doRelatorio: rel.medicoes.ducking, ok: (ducking.diferencaDb as number) >= 18 },
      criterio3: {
        disparos: sfx.length,
        dosBlocos: sfx.filter((s) => s.origem === 'bloco').length,
        dosBlocosAchados: nitidos.length,
        ataqueCegoDentroDeUmQuadro: sfx.filter((s) => s.ataqueCego.dentroDeUmQuadro).length,
        dentroDeUmQuadro: nitidos.filter((s) => Math.abs(s.erroMs) <= 1000 / FPS).length,
        maiorErroMs: nitidos.length ? Math.max(...nitidos.map((s) => Math.abs(s.erroMs))) : null,
        todosOsDeBlocoDentroDeUmQuadro: sfx.filter((s) => s.origem === 'bloco' && Math.abs(s.erroMs) <= 1000 / FPS).length,
        ok: nitidos.length > 0 && nitidos.every((s) => Math.abs(s.erroMs) <= 1000 / FPS),
        sfx,
      },
      avisos: (env.avisos ?? []).map((a) => a.codigo),
    });
  }

  // MP4 final do IMG_8415: compor (liga o audio-final.wav) + renderizar + D20.
  let mp4: Record<string, unknown> | null = null;
  if (!values['sem-render']) {
    const p = '2026-12-05-img-8415';
    process.stderr.write(`\n== compor + renderizar ${p}\n`);
    const comp = await cliOk(['compor', p]);
    const ren = await cliOk(['renderizar', p]);
    saidasCli[`renderizar ${p}`] = ren;
    const d = ren.dados as { arquivo: string; audio: string; conformidade: { ok: boolean; loudness: { lufs: number; picoDbtp: number } | null; audio: unknown; problemas: string[] } };
    const med = await medir(d.arquivo);
    mp4 = {
      arquivo: d.arquivo,
      audio: d.audio,
      composicaoAudio: (comp.dados as { audio: unknown }).audio,
      conformidade: d.conformidade,
      medicaoIndependente: med,
      avisos: (ren.avisos ?? []).map((a) => a.codigo),
      semAvisoAudioSemMixagem: !(ren.avisos ?? []).some((a) => a.codigo === 'audio-sem-mixagem'),
      ok: d.audio === 'audio-final' && d.conformidade.ok && med.lufs !== null && Math.abs(med.lufs + 14) <= 1 && med.picoDbtp !== null && med.picoDbtp < -1,
    };
  }

  const criterios = {
    geradoEm: new Date().toISOString(),
    catalogo: { arquivo: catalogo, nota: 'SINTÉTICO (testes/sintese-sfx.ts); o pacote/som/catalogo.json continua vazio.' },
    musicaUsuario,
    projetos: resultados,
    mp4Final: mp4,
  };
  writeFileSync(join(SAIDA, 'criterios.json'), JSON.stringify(criterios, null, 2) + '\n');
  writeFileSync(join(SAIDA, 'saidas-cli.json'), JSON.stringify(saidasCli, null, 2) + '\n');
  // Resumo legível.
  const linhas = ['Critérios do T17 (catálogo de som sintético, música de usuário sintética)', ''];
  for (const r of resultados as { projeto: string; video: string; criterio1: { audioFinal: { lufs: number; picoDbtp: number } }; criterio2: { diferencaDb: number } | null; criterio3: { dosBlocos: number; dosBlocosAchados: number; dentroDeUmQuadro: number; maiorErroMs: number | null; disparos: number; ataqueCegoDentroDeUmQuadro: number }; trilha: { origem: string; id: string } | null }[]) {
    linhas.push(
      `${r.projeto} (${r.video}): ${r.criterio1.audioFinal.lufs} LUFS, pico ${r.criterio1.audioFinal.picoDbtp} dBTP; ` +
        `trilha ${r.trilha ? `${r.trilha.origem}:${r.trilha.id}` : '—'} ${r.criterio2 ? `${r.criterio2.diferencaDb} dB abaixo da voz nas falas` : ''}; ` +
        `SFX de bloco: ${r.criterio3.dentroDeUmQuadro} de ${r.criterio3.dosBlocosAchados} achados (de ${r.criterio3.dosBlocos}) a ±1 quadro, maior erro ${r.criterio3.maiorErroMs} ms; ataque cego a ±1 quadro em ${r.criterio3.ataqueCegoDentroDeUmQuadro}/${r.criterio3.disparos}`,
    );
  }
  if (mp4) {
    const m = mp4 as { arquivo: string; medicaoIndependente: { lufs: number; picoDbtp: number }; semAvisoAudioSemMixagem: boolean; ok: boolean };
    linhas.push('', `MP4 final: ${m.arquivo}: ${m.medicaoIndependente.lufs} LUFS, pico ${m.medicaoIndependente.picoDbtp} dBTP, sem audio-sem-mixagem: ${m.semAvisoAudioSemMixagem}, ok: ${m.ok}`);
  }
  writeFileSync(join(SAIDA, 'resumo.txt'), linhas.join('\n') + '\n');
  console.log(linhas.join('\n'));
}

await main();
