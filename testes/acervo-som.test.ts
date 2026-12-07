// Acervo de som real (T12): o pacote/som/catalogo.json gerado por
// ferramentas/catalogar-som.ts, os arquivos de faixas/ e sfx/ e o LICENCAS.md.

import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { arquivoCatalogo, lerCatalogoMotion, lerCatalogoSom, PASTA_SOM, validarCatalogoSom } from '../pacote/scripts/catalogo.ts';
import { PASTA_ESTILOS_BASE, type Estilo } from '../pacote/scripts/estilo.ts';
import { resolverFamilia } from '../pacote/scripts/sfx-denso.ts';
import { aplicarRecorte, aplicarTrecho, avaliarTranscricao, detectarPico, modoPico, recorteSfx, wavS16 } from '../ferramentas/catalogar-som.ts';
import { bpmPorOnsets } from '../ferramentas/t12/onsets.ts';

/** Teto do acervo dentro do ZIP (trilhas + SFX). */
const TETO_BYTES = 100 * 1024 * 1024;
const catalogo = lerCatalogoSom();

function arquivosEm(sub: string): string[] {
  return readdirSync(join(PASTA_SOM, sub)).filter((n) => !n.startsWith('.') && statSync(join(PASTA_SOM, sub, n)).isFile());
}

describe('acervo de som (catálogo real)', () => {
  it('o catálogo real valida (schema + regras) e não é exemplo', () => {
    const bruto = JSON.parse(readFileSync(arquivoCatalogo('som'), 'utf8')) as unknown;
    assert.deepEqual(validarCatalogoSom(bruto, { pasta: PASTA_SOM }), []);
    assert.equal(catalogo.exemplo, undefined);
    assert.ok(catalogo.faixas.length >= 10, `${catalogo.faixas.length} faixas`);
    assert.ok(catalogo.sfx.length >= 100, `${catalogo.sfx.length} SFX`); // V12: ~100
    for (const x of [...catalogo.faixas, ...catalogo.sfx]) assert.equal(x.exemplo, undefined, x.id);
  });

  it('toda família citada no estilo e nos blocos tem ao menos 3 variações (V12: ou cai numa próxima que tem)', () => {
    const familias = new Set<string>();
    const estilos: Estilo[] = [];
    for (const n of readdirSync(PASTA_ESTILOS_BASE).filter((n) => n.endsWith('.json') && !n.includes('schema'))) {
      const e = JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, n), 'utf8')) as Estilo;
      estilos.push(e);
      for (const f of e.som.sfx.familias) familias.add(f);
    }
    assert.ok(familias.size >= 4, [...familias].join());
    const variacoes = (f: string) => catalogo.sfx.filter((s) => s.familia === f).length;
    for (const f of familias) assert.ok(variacoes(f) >= 3, `família ${f}: ${variacoes(f)} variações`);
    // Blocos: as famílias do V12 (e o flash-estalo) ainda esperam o acervo novo
    // (docs/v2/tickets/V12-proposta-acervo.md); até lá, o mixar toca a mais próxima, em todo estilo.
    const pendentes = ['tecla-ui', 'envio-ui', 'notificacao', 'papel', 'camera', 'flash-estalo'];
    const cheias = new Set([...new Set(catalogo.sfx.map((s) => s.familia))].filter((f) => variacoes(f) >= 3));
    for (const b of lerCatalogoMotion().blocos) {
      for (const s of b.sfx ?? []) {
        if (variacoes(s.familia) >= 3) continue;
        assert.ok(pendentes.includes(s.familia), `${b.id}: família ${s.familia} com ${variacoes(s.familia)} variações`);
        for (const e of estilos) assert.ok(resolverFamilia(s.familia, cheias, e.som.sfx.familias), `${b.id}: ${s.familia} sem família próxima no ${e.id}`);
      }
    }
  });

  it('todo arquivo listado existe, e todo arquivo das pastas está no catálogo', () => {
    const listados = new Set([...catalogo.faixas, ...catalogo.sfx].map((x) => x.arquivo));
    for (const a of listados) assert.ok(statSync(join(PASTA_SOM, a)).size > 0, a);
    const naPasta = [...arquivosEm('faixas').map((n) => `faixas/${n}`), ...arquivosEm('sfx').map((n) => `sfx/${n}`)];
    assert.deepEqual(naPasta.sort(), [...listados].sort());
  });

  it('cada item tem licença CC0 com redistribuição e a URL da fonte', () => {
    for (const x of [...catalogo.faixas, ...catalogo.sfx]) {
      assert.equal(x.licenca?.id, 'CC0-1.0', x.id);
      assert.equal(x.licenca?.redistribuicao_permitida, true, x.id);
      assert.match(x.fonte ?? '', /^https:\/\/(kenney\.nl|freesound\.org|freemusicarchive\.org)\//, x.id);
    }
    for (const f of catalogo.faixas) {
      assert.equal(f.origem, 'acervo');
      assert.ok(f.clima.length > 0, f.id);
    }
  });

  it('o LICENCAS.md cobre todos os arquivos, com licença, fonte e SHA-256 do original', () => {
    const md = readFileSync(join(PASTA_SOM, 'LICENCAS.md'), 'utf8');
    for (const x of [...catalogo.faixas, ...catalogo.sfx]) {
      const linha = md.split('\n').find((l) => l.startsWith(`| \`${x.arquivo}\``));
      assert.ok(linha, `${x.arquivo} fora do LICENCAS.md`);
      assert.ok(linha.includes('CC0-1.0'), x.arquivo);
      assert.ok(linha.includes(x.fonte!), `${x.arquivo}: fonte`);
      assert.match(linha, /`[0-9a-f]{64}`/, `${x.arquivo}: SHA-256`);
      assert.match(linha, /\d{4}-\d{2}-\d{2}/, `${x.arquivo}: data`);
    }
  });

  it(`o acervo fica abaixo de ${TETO_BYTES / 1024 / 1024} MB`, () => {
    let total = 0;
    for (const sub of ['faixas', 'sfx']) for (const n of arquivosEm(sub)) total += statSync(join(PASTA_SOM, sub, n)).size;
    assert.ok(total < TETO_BYTES, `${(total / 1e6).toFixed(1)} MB`);
  });

  it('SFX em WAV PCM 16 bit 48 kHz; trilhas em MP3 48 kHz 192 kb/s', () => {
    for (const s of catalogo.sfx) {
      const b = readFileSync(join(PASTA_SOM, s.arquivo));
      assert.equal(b.toString('ascii', 0, 4), 'RIFF', s.id);
      assert.equal(b.readUInt16LE(20), 1, `${s.id}: PCM`);
      assert.equal(b.readUInt32LE(24), 48000, `${s.id}: taxa`);
      assert.equal(b.readUInt16LE(34), 16, `${s.id}: bits`);
      assert.ok(s.pico_s <= s.duracao_s && s.loudness.pico_dbtp <= -2.5 && s.loudness.pico_dbtp >= -3.5, `${s.id}: pico ${s.loudness.pico_dbtp}`);
    }
    for (const f of catalogo.faixas) {
      const b = readFileSync(join(PASTA_SOM, f.arquivo));
      let o = 0;
      if (b.toString('ascii', 0, 3) === 'ID3') o = 10 + ((b[6]! << 21) | (b[7]! << 14) | (b[8]! << 7) | b[9]!);
      while (o < b.length - 4 && !(b[o] === 0xff && (b[o + 1]! & 0xe0) === 0xe0)) o++;
      const versao = (b[o + 1]! >> 3) & 3; // 3 = MPEG-1
      const taxaIdx = (b[o + 2]! >> 2) & 3; // MPEG-1: 0 = 44,1 kHz, 1 = 48 kHz
      const kbpsIdx = b[o + 2]! >> 4; // MPEG-1 camada III: 10 = 160, 11 = 192
      assert.deepEqual([versao, taxaIdx], [3, 1], `${f.id}: MPEG-1 48 kHz`);
      assert.equal(kbpsIdx, 11, `${f.id}: 192 kb/s (índice ${kbpsIdx})`);
      assert.ok(Math.abs(f.loudness.integrado_lufs + 14) <= 0.5, `${f.id}: ${f.loudness.integrado_lufs} LUFS`);
      assert.ok(f.loudness.pico_dbtp <= -1, `${f.id}: pico ${f.loudness.pico_dbtp}`);
    }
  });
});

describe('catalogar-som (funções puras)', () => {
  const taxa = 48000;

  it('aplicarTrecho (V12): recorta [início, fim] e aplica os fades sem mexer no meio', () => {
    const pcm = new Float32Array(2 * taxa).fill(0.5); // 1 s estéreo
    const t = aplicarTrecho(pcm, 2, taxa, [0.25, 0.75], [0.1, 0.05]);
    assert.equal(t.length, taxa); // 0,5 s × 2 canais
    assert.equal(t[0], 0);
    assert.equal(t[taxa / 2], 0.5); // meio intacto
    assert.ok(t[t.length - 1]! < 0.01);
    assert.equal(aplicarTrecho(pcm, 2, taxa).length, pcm.length);
  });

  it('detectarPico: ataque de um clique depois de ruído baixo, e máximo de um sopro', () => {
    const n = taxa / 2;
    const clique = new Float32Array(n);
    for (let i = 0; i < n; i++) clique[i] = 0.001 * Math.sin(i * 0.3);
    const ini = Math.round(0.123 * taxa);
    for (let i = ini; i < ini + 2400; i++) clique[i] = Math.exp(-(i - ini) / 300) * Math.sin(i * 0.9);
    assert.ok(Math.abs(detectarPico(clique, taxa, 'ataque') - 0.123) <= 0.0015, String(detectarPico(clique, taxa, 'ataque')));
    const sopro = new Float32Array(n);
    let s = 1;
    for (let i = 0; i < n; i++) {
      s = (s * 16807) % 2147483647;
      const env = Math.exp(-(((i / taxa - 0.3) / 0.05) ** 2));
      sopro[i] = env * ((s / 2147483647) * 2 - 1);
    }
    assert.ok(Math.abs(detectarPico(sopro, taxa, 'maximo') - 0.3) <= 0.015, String(detectarPico(sopro, taxa, 'maximo')));
    assert.equal(modoPico('whoosh-curto'), 'maximo');
    assert.equal(modoPico('pop-seco'), 'ataque');
    assert.equal(modoPico('riser', 'ataque'), 'ataque');
  });

  it('recorteSfx: corta o silêncio do começo com folga e não toca no ataque', () => {
    const n = taxa;
    const x = new Float32Array(n);
    const ini = Math.round(0.2 * taxa);
    for (let i = ini; i < ini + 4800; i++) x[i] = 0.8 * Math.exp(-(i - ini) / 800);
    const r = recorteSfx(x, taxa);
    assert.equal(r.inicio, ini - Math.round(0.005 * taxa));
    const y = aplicarRecorte(x, 1, r, taxa);
    // O ataque (primeira amostra não nula) fica intacto, 5 ms depois do novo começo.
    assert.equal(y[Math.round(0.005 * taxa)], x[ini]);
    assert.ok(r.fim < n && r.fim > ini + 4800 * 0.5);
  });

  it('wavS16: cabeçalho PCM 16 bit e saturação', () => {
    const b = wavS16(Float32Array.from([0, 0.5, -1.2, 1.2]), 2, 48000);
    assert.equal(b.length, 44 + 8);
    assert.equal(b.readUInt16LE(22), 2);
    assert.equal(b.readInt16LE(44 + 4), -32768);
    assert.equal(b.readInt16LE(44 + 6), 32767);
  });

  it('avaliarTranscricao: alucinação repetida não é voz; texto variado é', () => {
    assert.equal(avaliarTranscricao(Array(9).fill('Thank you.')).suspeita, false);
    assert.equal(avaliarTranscricao(['*music*', '*Loud music continues*', '[Música]']).suspeita, false);
    assert.equal(avaliarTranscricao(Array(4).fill("I'm going to go to the next video.")).suspeita, false);
    const fala = ['Esse novo formato de conteúdo vai aparecer cada vez mais na sua tela.', 'Repara que eu falo e a explicação vai ser montada em tempo real.', 'Antes, quase ninguém fazia isso.'];
    const r = avaliarTranscricao(fala);
    assert.equal(r.suspeita, true);
    assert.ok(r.palavrasDistintas >= 12);
  });

  it('bpmPorOnsets: bumbo sintético a 120 BPM', () => {
    const t = 11025;
    const x = new Float32Array(t * 20);
    for (let k = 0; k < 40; k++) {
      const ini = Math.round(k * 0.5 * t);
      for (let i = 0; i < 2000 && ini + i < x.length; i++) x[ini + i] = Math.exp(-i / 400) * Math.sin((2 * Math.PI * 60 * i) / t);
    }
    const r = bpmPorOnsets(x, t);
    assert.ok(r.bpm !== null && Math.abs(r.bpm - 120) <= 2, JSON.stringify(r));
  });
});
