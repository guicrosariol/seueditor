// T11: análise de música e música do usuário no projeto.
//
// As faixas de referência são sintéticas (testes/sintese-musica.ts), com BPM
// e drop conhecidos, codificadas em wav/mp3/m4a/mp4 pelo ffmpeg do motor. Não
// há música real aqui: a lista do acervo depende da aprovação do dono (T12),
// e a validação com faixas reais fica para lá.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { validarFaixa } from '../pacote/scripts/catalogo.ts';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { binarioDisponivel, executarBinario, pastaMotor } from '../pacote/scripts/motor.ts';
import {
  analisarArquivo,
  curvaLufs,
  detectarViradas,
  estimarBpm,
  interpretarEbur128,
  paraFaixa,
  PASSO_FINO_S,
  type AnaliseMusica,
} from '../pacote/scripts/musica.ts';
import { criarProjeto, lerProjeto } from '../pacote/scripts/projeto.ts';
import { escreverWav, RECEITAS, sintetizar } from './sintese-musica.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const TEM_FFMPEG = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe');
const PULAR = TEM_FFMPEG
  ? false
  : `sem ffmpeg/ffprobe em ${pastaMotor()}/runtime. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.`;

function rodar(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 120_000,
  });
  return { status: r.status, env: JSON.parse(r.stdout) as Envelope<unknown> };
}

/** BPM igual a `esperado` ±3, valendo o dobro e a metade. */
function bpmConfere(medido: number, esperado: number): boolean {
  return [esperado, esperado * 2, esperado / 2].some((e) => Math.abs(medido - e) <= 3);
}

// ------------------------------------------------------------------ unidades

describe('musica.ts (funções puras)', () => {
  it('estimarBpm acha o período de um trem de pulsos com ruído', () => {
    const fps = 11025 / 64;
    const n = Math.round(fps * 30);
    let semente = 7;
    const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    for (const bpm of [95, 124, 150]) {
      const v = new Float64Array(n);
      const periodo = (60 * fps) / bpm;
      for (let t = 0; t < n; t += periodo) v[Math.round(t)] = 1 + rnd();
      for (let i = 0; i < n; i++) v[i] = v[i]! + 0.15 * rnd();
      const r = estimarBpm(v, fps);
      assert.ok(r.valor !== null && bpmConfere(r.valor, bpm), `${bpm} → ${r.valor}`);
      assert.ok(r.confianca >= 0.5, `confiança ${r.confianca}`);
    }
  });

  it('estimarBpm em ruído sem pulso dá baixa confiança e bpm null', () => {
    const fps = 11025 / 64;
    const n = Math.round(fps * 30);
    let semente = 3;
    const rnd = () => ((semente = (semente * 16807) % 2147483647) / 2147483647);
    const v = new Float64Array(n);
    for (let i = 0; i < n; i++) v[i] = rnd() ** 4;
    const r = estimarBpm(v, fps);
    assert.equal(r.valor, null);
    assert.ok(r.confianca < 0.35, `confiança ${r.confianca}`);
    assert.equal(estimarBpm(new Float64Array(n), fps).valor, null, 'silêncio');
    assert.equal(estimarBpm(new Float64Array(100), fps).estimado, null, 'curto demais');
  });

  it('detectarViradas acha um degrau de energia e o trata como drop', () => {
    const passos = Math.round(30 / PASSO_FINO_S);
    const p = new Float64Array(passos);
    for (let i = 0; i < passos; i++) p[i] = i * PASSO_FINO_S < 12.3 ? 1e-4 : i * PASSO_FINO_S < 24 ? 0.05 : 0.01;
    const { viradas, drops } = detectarViradas(p);
    assert.equal(drops.length, 1);
    assert.ok(Math.abs(drops[0]!.t - 12.3) <= 0.1, `drop em ${drops[0]!.t}`);
    assert.ok(drops[0]!.intensidadeDb > 20);
    assert.deepEqual(viradas.map((v) => v.direcao), ['sobe', 'desce']);
    assert.ok(Math.abs(viradas[1]!.t - 24) <= 0.1);
  });

  it('interpretarEbur128 lê quadros e resumo; curvaLufs tem um valor por janela', () => {
    const stderr = [
      '[Parsed_ebur128_0 @ 0x1] t: 0.1  TARGET:-23 LUFS    M:-120.7 S:-120.7     I: -70.0 LUFS       LRA:   0.0 LU  FTPK: -18.1 dBFS  TPK: -18.1 dBFS',
      '[Parsed_ebur128_0 @ 0x1] t: 0.6  TARGET:-23 LUFS    M: -20.0 S:-120.7     I: -70.0 LUFS       LRA:   0.0 LU  FTPK: -18.1 dBFS  TPK: -18.1 dBFS',
      '[Parsed_ebur128_0 @ 0x1] t: 0.7  TARGET:-23 LUFS    M: -10.0 S:-120.7     I: -70.0 LUFS       LRA:   0.0 LU  FTPK: -18.1 dBFS  TPK: -18.1 dBFS',
      '[Parsed_ebur128_0 @ 0x2] Summary:',
      '  Integrated loudness:',
      '    I:         -21.8 LUFS',
      '  Loudness range:',
      '    LRA:         3.5 LU',
      '  True peak:',
      '    Peak:      -1.2 dBFS',
    ].join('\n');
    const e = interpretarEbur128(stderr);
    assert.equal(e.momentaneo.length, 3);
    assert.equal(e.integradoLufs, -21.8);
    assert.equal(e.lraLu, 3.5);
    assert.equal(e.picoDbtp, -1.2);
    const c = curvaLufs(e.momentaneo, 1.6);
    assert.equal(c.length, 4);
    assert.equal(c[0], -70); // silêncio preso em −70
    assert.ok(c[1]! > -13 && c[1]! < -12, String(c[1])); // média de potência de −20 e −10
    assert.equal(c[3], c[1]); // janela sem quadros repete a anterior
  });
});

// ------------------------------------------------------------------ integração

describe('musica analisar (faixas sintéticas)', { skip: PULAR }, () => {
  let pasta = '';
  const arquivos = new Map<string, string>();
  const analises = new Map<string, AnaliseMusica>();

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-t11-'));
    for (const r of RECEITAS) {
      const wav = join(pasta, `${r.nome}.wav`);
      escreverWav(wav, sintetizar(r));
      let arquivo = wav;
      if (r.formato !== 'wav') {
        arquivo = join(pasta, `${r.nome}.${r.formato}`);
        const args =
          r.formato === 'mp3'
            ? ['-nostdin', '-y', '-i', wav, '-c:a', 'libmp3lame', '-b:a', '192k', arquivo]
            : r.formato === 'm4a'
              ? ['-nostdin', '-y', '-i', wav, '-c:a', 'aac', '-b:a', '192k', arquivo]
              : ['-nostdin', '-y', '-f', 'lavfi', '-i', `color=c=0x203040:s=270x480:r=30:d=${r.duracaoS}`, '-i', wav,
                 '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', '-b:a', '192k', '-shortest', arquivo];
        const e = await executarBinario('ffmpeg', args, { timeoutMs: 60_000 });
        assert.equal(e.codigo, 0, e.stderr.slice(-500));
      }
      arquivos.set(r.nome, arquivo);
      analises.set(r.nome, await analisarArquivo(arquivo));
    }
  });
  after(() => rmSync(pasta, { recursive: true, force: true }));

  for (const r of RECEITAS.filter((x) => x.ritmo !== 'sem-bateria')) {
    it(`${r.nome} (${r.formato}): BPM ${r.bpm} ±3 e drop em ${r.dropS.toFixed(2)} s ±1`, () => {
      const a = analises.get(r.nome)!;
      assert.ok(a.bpm.valor !== null, `sem BPM (confiança ${a.bpm.confianca})`);
      assert.ok(bpmConfere(a.bpm.valor, r.bpm), `BPM ${a.bpm.valor}`);
      assert.ok(a.bpm.confianca >= 0.5, `confiança ${a.bpm.confianca}`);
      assert.ok(a.dropPrincipal, 'sem drop');
      assert.ok(Math.abs(a.dropPrincipal.t - r.dropS) <= 1, `drop em ${a.dropPrincipal.t}`);
      assert.ok(Math.abs(a.duracaoS - r.duracaoS) < 0.2, `duração ${a.duracaoS}`);
      assert.equal(a.energia.janelaS, 0.5);
      assert.equal(a.energia.db.length, Math.ceil(a.duracaoS / 0.5));
      assert.equal(a.energia.lufs.length, a.energia.db.length);
      assert.ok(a.loudness.integradoLufs < -10 && a.loudness.integradoLufs > -35, `LUFS ${a.loudness.integradoLufs}`);
      assert.ok(a.loudness.picoDbtp <= 0.5, `pico ${a.loudness.picoDbtp}`);
      // A energia depois do drop é bem maior que a da intro.
      const i = Math.floor(r.dropS / 0.5);
      const media = (v: number[]) => v.reduce((s, x) => s + x, 0) / v.length;
      assert.ok(media(a.energia.lufs.slice(i + 2, i + 10)) - media(a.energia.lufs.slice(Math.max(0, i - 8), i - 1)) > 6);
    });
  }

  it('faixa sem bateria: não inventa BPM (baixa confiança, bpm null)', () => {
    const a = analises.get('sem-bateria')!;
    assert.equal(a.bpm.valor, null);
    assert.ok(a.bpm.confianca < 0.35, `confiança ${a.bpm.confianca}`);
    assert.ok(a.energia.nivel <= 2);
  });

  it('o áudio de um vídeo é aceito e identificado', () => {
    const a = analises.get('quatro-128')!;
    assert.equal(a.metadados.temVideo, true);
    assert.equal(analises.get('reto-90')!.metadados.temVideo, false);
  });

  it('paraFaixa sai no contrato do catálogo de som', () => {
    for (const [nome, a] of analises) {
      const f = paraFaixa(a, { arquivo: arquivos.get(nome)!, origem: 'usuario' });
      assert.deepEqual(validarFaixa(f, { pasta }), [], nome);
      assert.ok(f.id.startsWith('usuario-'));
      assert.deepEqual(f.clima, []);
    }
    // No acervo, clima vazio e sem licença/fonte não passam.
    const f = paraFaixa(analises.get('reto-90')!, { arquivo: 'faixas/x.wav', origem: 'acervo' });
    const codigos = validarFaixa(f).map((p) => `${p.caminho}:${p.codigo}`);
    assert.ok(codigos.includes('clima:obrigatorio'), codigos.join(' '));
    assert.ok(codigos.includes('licenca:obrigatorio'));
  });

  it('CLI: `musica analisar --json` devolve o envelope com a análise', () => {
    const r = rodar(['musica', 'analisar', arquivos.get('swing-100')!]);
    assert.equal(r.status, 0);
    assert.equal(r.env.ok, true);
    const d = r.env.dados as AnaliseMusica;
    assert.ok(bpmConfere(d.bpm.valor!, 100));
    assert.equal(d.analisador, 'seueditor musica analisar');
    const c = rodar(['musica', 'analisar', arquivos.get('sem-bateria')!, '--catalogo']);
    assert.equal(c.status, 0);
    assert.equal((c.env.dados as { bpm: unknown }).bpm, null);
    assert.ok(c.env.avisos.some((a) => a.codigo === 'bpm-incerto'));
  });

  it('CLI: erros de uso e de arquivo', async () => {
    let r = rodar(['musica', 'analisar']);
    assert.equal(r.status, 2);
    assert.equal(r.env.erros[0]!.codigo, 'arquivo-ausente');
    r = rodar(['musica', 'analisar', 'a.mp3', 'b.mp3']);
    assert.equal(r.status, 2);
    assert.equal(r.env.erros[0]!.codigo, 'argumentos-demais');
    r = rodar(['musica', 'analisar', join(pasta, 'nao-existe.mp3')]);
    assert.equal(r.status, 1);
    assert.equal(r.env.erros[0]!.codigo, 'arquivo-inexistente');
    const texto = join(pasta, 'texto.mp3');
    writeFileSync(texto, 'isto não é áudio\n');
    r = rodar(['musica', 'analisar', texto]);
    assert.equal(r.status, 1);
    assert.equal(r.env.erros[0]!.codigo, 'audio-ilegivel');
    const mudo = join(pasta, 'mudo.mp4');
    const e = await executarBinario('ffmpeg', ['-nostdin', '-y', '-f', 'lavfi', '-i', 'color=c=black:s=64x64:r=30:d=1', '-c:v', 'libx264', '-preset', 'ultrafast', mudo], { timeoutMs: 30_000 });
    assert.equal(e.codigo, 0);
    r = rodar(['musica', 'analisar', mudo]);
    assert.equal(r.status, 1);
    assert.equal(r.env.erros[0]!.codigo, 'sem-audio');
  });

  it('CLI: `musica receber` grava a música do usuário no projeto (D17)', () => {
    const trabalho = join(pasta, 'trabalho');
    const env = { SEUEDITOR_PASTA: trabalho };
    // Erros de uso.
    let r = rodar(['musica', 'receber', arquivos.get('reto-90')!], env);
    assert.equal(r.status, 2);
    assert.equal(r.env.erros[0]!.codigo, 'projeto-ausente');
    r = rodar(['musica', 'receber', '--projeto', 'teste musica'], env);
    assert.equal(r.status, 2);
    assert.equal(r.env.erros[0]!.codigo, 'arquivo-ausente');
    r = rodar(['musica', 'receber', arquivos.get('reto-90')!, '--projeto', 'nao existe'], env);
    assert.equal(r.status, 1);
    assert.equal(r.env.erros[0]!.codigo, 'projeto-inexistente');

    const projeto = criarProjeto('teste musica', env);
    r = rodar(['musica', 'receber', arquivos.get('subida-120')!, '--projeto', 'teste musica'], env);
    assert.equal(r.status, 0, JSON.stringify(r.env.erros));
    const p = lerProjeto(projeto);
    assert.ok(p.musica);
    assert.equal(p.musica.arquivo, 'musica/subida-120.m4a');
    assert.ok(existsSync(join(projeto, 'musica', 'subida-120.m4a')));
    assert.ok(bpmConfere(p.musica.bpm!, 120));
    assert.ok(Math.abs(p.musica.dropPrincipalS! - 16) <= 1);
    const faixa = JSON.parse(readFileSync(join(projeto, p.musica.faixa), 'utf8'));
    assert.deepEqual(validarFaixa(faixa, { pasta: join(projeto, 'musica') }), []);
    assert.equal(faixa.origem, 'usuario');
    assert.equal(faixa.arquivo, 'subida-120.m4a');
    assert.ok(faixa.drops_s.length >= 1 && faixa.loudness.curva.lufs.length > 0);
    const analise = JSON.parse(readFileSync(join(projeto, p.musica.analise), 'utf8')) as AnaliseMusica;
    assert.equal(analise.arquivo, 'musica/subida-120.m4a');
    assert.ok(analise.energia.db.length > 0);

    // A mesma música de novo: nada muda.
    r = rodar(['musica', 'receber', arquivos.get('subida-120')!, '--projeto', 'teste musica'], env);
    assert.equal(r.status, 0);
    assert.ok(r.env.avisos.some((a) => a.codigo === 'musica-repetida'));

    // Outra música substitui a anterior.
    r = rodar(['musica', 'receber', arquivos.get('sem-bateria')!, '--projeto', 'teste musica'], env);
    assert.equal(r.status, 0);
    const codigos = r.env.avisos.map((a) => a.codigo);
    assert.ok(codigos.includes('musica-substituida') && codigos.includes('bpm-incerto'), codigos.join(' '));
    const p2 = lerProjeto(projeto);
    assert.equal(p2.musica!.arquivo, 'musica/sem-bateria.mp3');
    assert.equal(p2.musica!.bpm, null);
    assert.ok(!existsSync(join(projeto, 'musica', 'subida-120.m4a')));
  });
});
