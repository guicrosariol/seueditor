// T16: montador da composição, prévia e render.
//
// Sem motor: schema e validação do decupagem.json, plano.md, versões (lerVersao,
// versoesExistentes e a recusa de sobrescrever uma versão entregue) e os erros
// de uso da CLI. Com o motor de desenvolvimento (ffmpeg): `compor` num projeto
// sintético (clipe gerado pelo lavfi), recompor incremental (base e áudio
// reaproveitados, cópia de nível 2 preservada) e o AAC com WAV mono quase mudo
// e limite de tempo. A parte com motor é pulada se ele não existir.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { caixaDoTextoNoCenario, comporProjeto, Z } from '../pacote/scripts/composicao.ts';
import { gerarPlanoMd, posicaoDestaque, validarDecupagem, type Decupagem, type ExtraPlano } from '../pacote/scripts/decupagem.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import { binarioDisponivel, executarBinario } from '../pacote/scripts/motor.ts';
import { arquivoVersao, juntarAudioAac, lerVersao, renderizarFinal, versoesExistentes } from '../pacote/scripts/saida.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const comMotor = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe');
const semMotor = comMotor ? false : 'sem o motor de desenvolvimento (testes/saidas/.motor)';

const catalogo = lerCatalogoMotion();
const tmp = mkdtempSync(join(tmpdir(), 'seueditor-t16-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

/** Plano mínimo válido para uma edição de 4 s. */
function planoBase(): Decupagem {
  return {
    versao: 1,
    projeto: 'sintetico',
    estilo: 'dinamico-creator',
    resumo: 'teste',
    legenda: { ativa: true },
    eventos: [
      { id: 'e1-enfase', tipo_momento: 'enfase_palavra', inicio: 0.2, fim: 1.6, bloco: 'enfase-palavra', nivel: 1, zona: null, parametros: { palavra: 'TESTE' } },
      { id: 'e2-numero', tipo_momento: 'numero_dado', inicio: 2.0, fim: 3.8, bloco: 'card-numero', nivel: 2, zona: null, parametros: { valor: 1200, prefixo: 'R$', rotulo: 'por mês' } },
    ],
    extras: [],
  } as unknown as Decupagem;
}

const validar = (d: unknown, pasta = tmp) => validarDecupagem(d, { catalogo, duracaoS: 4, pastaProjeto: pasta });

describe('decupagem.json: schema e validação', () => {
  it('aceita um plano válido e resolve camada, zona e quadros', () => {
    const r = validar(planoBase());
    assert.deepEqual(r.problemas, []);
    assert.ok(r.plano);
    const e = r.plano.eventos.find((x) => x.id === 'e2-numero')!;
    assert.deepEqual(e.quadros, [60, 114]);
    assert.equal(e.camadaFinal, 'sobreposto');
    assert.ok(e.zonaFinal);
  });

  it('recusa campos fora do schema (nível, tipo do campo, campo obrigatório)', () => {
    const d = planoBase() as unknown as { eventos: Record<string, unknown>[] };
    d.eventos[0]!.nivel = 4;
    delete d.eventos[1]!.tipo_momento;
    const r = validar(d);
    assert.equal(r.plano, null);
    assert.ok(r.problemas.some((p) => p.caminho.includes('eventos[0].nivel')), JSON.stringify(r.problemas));
    assert.ok(r.problemas.some((p) => p.codigo === 'obrigatorio' && p.caminho.includes('eventos[1]')), JSON.stringify(r.problemas));
  });

  it('acusa bloco desconhecido, parâmetro obrigatório ausente, id repetido e intervalo fora da edição', () => {
    const d = planoBase();
    d.eventos[0]!.bloco = 'nao-existe';
    d.eventos[1]!.parametros = { rotulo: 'x' };
    d.eventos.push({ ...d.eventos[1]!, id: 'e2-numero', parametros: { valor: 1 }, inicio: 3, fim: 9 });
    const r = validar(d);
    const codigos = r.problemas.map((p) => p.codigo);
    assert.equal(r.plano, null);
    assert.ok(r.problemas.some((p) => p.caminho.includes('eventos[0].bloco')), JSON.stringify(r.problemas));
    assert.ok(codigos.includes('obrigatorio'));
    assert.ok(codigos.includes('repetido'));
    assert.ok(codigos.includes('intervalo'));
  });

  it('nível 3 exige a cena; extra exige o arquivo no projeto', () => {
    const d = planoBase();
    d.eventos.push({ id: 'e3-cena', tipo_momento: 'outro', inicio: 1, fim: 2, bloco: null, nivel: 3, zona: 'centro', parametros: {} } as Decupagem['eventos'][number]);
    d.extras = [{ id: 'x1', tipo: 'print', arquivo: 'extras/nao-tem.png', inicio: 0.5, fim: 1.5, modo: 'sobreposto' } as ExtraPlano];
    const r = validar(d);
    assert.equal(r.plano, null);
    assert.ok(r.problemas.some((p) => p.caminho.startsWith('eventos[2]')), JSON.stringify(r.problemas));
    assert.ok(r.problemas.some((p) => p.caminho.startsWith('extras[0].arquivo')), JSON.stringify(r.problemas));
  });

  it('max_chars estourado vira aviso (não erro); plano.md lista os eventos', () => {
    const d = planoBase();
    d.eventos[0]!.parametros = { palavra: 'UMA PALAVRA LONGA DEMAIS' };
    const r = validar(d);
    assert.deepEqual(r.problemas, []);
    assert.ok(r.avisos.some((a) => a.codigo === 'parametro-fora-do-limite'), JSON.stringify(r.avisos));
    const md = gerarPlanoMd(r.plano!, { projeto: 'sintetico', duracaoS: 4 });
    assert.match(md, /e1-enfase/);
    assert.match(md, /card-numero/);
  });
});

describe('decupagem.json: campos das correções do T24', () => {
  it('gancho-cinetico: destaque de várias palavras vale; fora do texto vira aviso destaque-fora-do-texto', () => {
    assert.deepEqual(posicaoDestaque('ESSE FORMATO VAI TOMAR SUA TELA', 'SUA TELA'), [4, 5]);
    assert.deepEqual(posicaoDestaque('O CONTEÚDO 2.0 VAI TOMAR SUA TELA', 'conteudo 2.0'), [1, 2]);
    assert.deepEqual(posicaoDestaque('NINGUÉM TE CONTA ISSO', ''), [3, 3]);
    assert.equal(posicaoDestaque('NINGUÉM TE CONTA ISSO', 'DINHEIRO'), null);
    assert.equal(posicaoDestaque('SUA NOVA TELA', 'SUA TELA'), null, 'palavras precisam ser seguidas');
    const gancho = (destaque: string) => {
      const d = planoBase();
      d.eventos[0] = { id: 'e0-gancho', tipo_momento: 'gancho', inicio: 0.1, fim: 1.9, bloco: 'gancho-cinetico', nivel: 1, zona: null, parametros: { texto: 'O CONTEÚDO 2.0 CHEGOU', destaque } };
      return validar(d);
    };
    const ok = gancho('CONTEÚDO 2.0');
    assert.deepEqual(ok.problemas, []);
    assert.ok(!ok.avisos.some((a) => a.codigo === 'destaque-fora-do-texto'), JSON.stringify(ok.avisos));
    const fora = gancho('3.0');
    assert.ok(fora.plano, 'aviso, não recusa');
    assert.ok(fora.avisos.some((a) => a.codigo === 'destaque-fora-do-texto' && /3\.0/.test(a.mensagem)), JSON.stringify(fora.avisos));
  });

  it('legenda.linha_base_pct (15–80) e trilha (id) são opcionais e validados pelo schema', () => {
    const d = planoBase() as Decupagem;
    assert.equal(validar(d).plano!.legendaLinhaBasePct, null);
    assert.equal(validar(d).plano!.trilha, null);
    d.legenda = { ativa: true, linha_base_pct: 30 };
    d.trilha = 'after-party';
    const r = validar(d);
    assert.deepEqual(r.problemas, []);
    assert.equal(r.plano!.legendaLinhaBasePct, 30);
    assert.equal(r.plano!.trilha, 'after-party');
    assert.match(gerarPlanoMd(r.plano!, { projeto: 'sintetico', duracaoS: 4 }), /fixa em 30%/);
    for (const ruim of [5, 95, '30']) {
      const x = planoBase() as unknown as { legenda: Record<string, unknown> };
      x.legenda = { ativa: true, linha_base_pct: ruim };
      const v = validar(x);
      assert.equal(v.plano, null, `linha_base_pct ${ruim}`);
      assert.ok(v.problemas.some((p) => p.caminho.includes('linha_base_pct')), JSON.stringify(v.problemas));
    }
    const t = planoBase() as unknown as Record<string, unknown>;
    t.trilha = 'Nome Com Espaço';
    assert.ok(validar(t).problemas.some((p) => p.caminho.includes('trilha')));
  });
});

describe('versões do render final', () => {
  it('lerVersao aceita vN e recusa o resto', () => {
    assert.equal(lerVersao('v1'), 1);
    assert.equal(lerVersao('v12'), 12);
    for (const v of ['1', 'v0', 'v01', 'V2', 'v1.mp4', '']) assert.throws(() => lerVersao(v), (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'versao-invalida');
  });

  it('versoesExistentes só conta <projeto>-vN.mp4', () => {
    const prontos = join(tmp, 'prontos-lista');
    mkdirSync(prontos);
    for (const f of ['p-v1.mp4', 'p-v3.mp4', 'p-v2.mov', 'outro-v9.mp4', 'p-v4.mp4.tmp', '.p-v5.tmp.mp4']) writeFileSync(join(prontos, f), '');
    assert.deepEqual(versoesExistentes('p', prontos), [1, 3]);
    assert.deepEqual(versoesExistentes('p', join(tmp, 'nao-existe')), []);
  });

  it('não sobrescreve uma versão entregue e sugere a próxima', async () => {
    const prontos = join(tmp, 'prontos-final');
    mkdirSync(prontos);
    const v1 = arquivoVersao('p', 1, prontos);
    writeFileSync(v1, 'entregue');
    writeFileSync(arquivoVersao('p', 2, prontos), 'entregue');
    await assert.rejects(renderizarFinal(join(tmp, 'p'), join(tmp, 'p', 'composicao'), 'p', 1, { prontos }), (e: unknown) => {
      assert.ok(e instanceof ErroSeuEditor);
      assert.equal(e.codigo, 'versao-existente');
      assert.match(e.dica ?? '', /v3/);
      return true;
    });
    assert.equal(readFileSync(v1, 'utf8'), 'entregue');
  });
});

describe('CLI: erros de uso', () => {
  const pastaCli = join(tmp, 'cli');
  const nome = '2026-12-05-uso';
  before(() => {
    mkdirSync(join(pastaCli, 'projetos', nome), { recursive: true });
    writeFileSync(join(pastaCli, 'projetos', nome, 'projeto.json'), JSON.stringify({ versao: 1, nome: 'uso', slug: 'uso', pasta: nome, criadoEm: '', atualizadoEm: '', clipes: [] }));
  });
  function cli(...args: string[]): { codigo: number | null; env: Envelope } {
    const r = spawnSync(process.execPath, [CLI, ...args, '--json'], { encoding: 'utf8', env: { ...process.env, SEUEDITOR_PASTA: pastaCli } });
    return { codigo: r.status, env: JSON.parse(r.stdout) as Envelope };
  }
  const casos: [string, string[], string][] = [
    ['compor sem projeto', ['compor'], 'projeto-ausente'],
    ['compor com argumento a mais', ['compor', nome, 'extra'], 'argumento-inesperado'],
    ['compor com --perfil e --sem-perfil', ['compor', nome, '--perfil', 'x.md', '--sem-perfil'], 'opcoes-conflitantes'],
    ['previa com dois modos', ['previa', nome, '--parar', '--rascunho'], 'opcoes-conflitantes'],
    ['previa com porta inválida', ['previa', nome, '--porta', '80'], 'porta-invalida'],
    ['renderizar com versão inválida', ['renderizar', nome, '--versao', '2'], 'versao-invalida'],
  ];
  for (const [titulo, args, codigo] of casos) {
    it(titulo, () => {
      const r = cli(...args);
      assert.equal(r.env.ok, false);
      assert.equal(r.env.erros[0]?.codigo, codigo, JSON.stringify(r.env.erros));
      assert.notEqual(r.codigo, 0);
    });
  }
  it('compor sem timeline explica o passo que falta', () => {
    const r = cli('compor', nome);
    assert.equal(r.env.ok, false);
    assert.equal(r.env.erros[0]?.codigo, 'timeline-ausente');
  });
  it('previa e renderizar sem composição pedem o compor', () => {
    for (const cmd of [['previa', nome, '--rascunho'], ['renderizar', nome]]) {
      const r = cli(...cmd);
      assert.equal(r.env.erros[0]?.codigo, 'composicao-ausente', JSON.stringify(r.env.erros));
    }
  });
});

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { timeoutMs: 120_000 });
  assert.equal(r.codigo, 0, r.stderr);
}
async function probe(arquivo: string): Promise<{ streams: Record<string, string | number>[] }> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-count_frames', '-show_entries', 'stream=codec_type,codec_name,channels,sample_rate,width,height,nb_read_frames', '-of', 'json', arquivo]);
  return JSON.parse(r.stdout);
}

describe('compor num projeto sintético', { skip: semMotor }, () => {
  const pasta = join(tmp, 'sintetico');
  const palavras = ['isso', 'aqui', 'é', 'um', 'teste', 'da', 'composição', 'do', 'seu', 'editor'];
  const decupagem = () => JSON.parse(readFileSync(join(pasta, 'decupagem.json'), 'utf8')) as Decupagem;
  const gravarDecupagem = (d: Decupagem) => writeFileSync(join(pasta, 'decupagem.json'), JSON.stringify(d, null, 2));

  before(async () => {
    mkdirSync(join(pasta, 'normalizados'), { recursive: true });
    mkdirSync(join(pasta, 'extras'), { recursive: true });
    // Clipe de 5 s (1080×1920, 30 fps, tom de 440 Hz); a timeline usa 0–2 s e 3–5 s.
    await ffmpeg([
      '-f', 'lavfi', '-i', 'testsrc2=size=1080x1920:rate=30:duration=5', '-f', 'lavfi', '-i', 'sine=frequency=440:sample_rate=48000:duration=5',
      '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '15', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-ac', '2', '-shortest', join(pasta, 'normalizados', 'clipe-01.mp4'),
    ]);
    await ffmpeg(['-f', 'lavfi', '-i', 'color=c=0x3366aa:size=800x600', '-frames:v', '1', join(pasta, 'extras', 'print.png')]);
    writeFileSync(join(pasta, 'projeto.json'), JSON.stringify({
      versao: 1, nome: 'sintetico', slug: 'sintetico', pasta: 'sintetico', criadoEm: '', atualizadoEm: '',
      clipes: [{ id: 'clipe-01', ordem: 1, nomeOriginal: 'clipe-01.mov', origem: '/x', recebido: {}, probe: {}, normalizado: { estado: 'pronto', caminho: 'normalizados/clipe-01.mp4' } }],
    }));
    writeFileSync(join(pasta, 'timeline.json'), JSON.stringify({
      versao: 1, projeto: 'sintetico', fps: 30, crossfade_ms: 10, duracaoOriginalS: 5, duracaoS: 4,
      trechos: [
        { indice: 0, clipe: 'clipe-01', inicio: 0, fim: 2, editadoInicio: 0, editadoFim: 2, quadros: [0, 60], crossfade_ms: 10 },
        { indice: 1, clipe: 'clipe-01', inicio: 3, fim: 5, editadoInicio: 2, editadoFim: 4, quadros: [90, 150], crossfade_ms: 10 },
      ],
      juncoes: [{ t: 2, tipo: 'corte', de: { clipe: 'clipe-01', t: 2 }, para: { clipe: 'clipe-01', t: 3 } }],
      clipes: [],
      transcricao: { palavras: palavras.map((texto, i) => ({ texto, inicio: 0.1 + i * 0.38, fim: 0.1 + i * 0.38 + 0.3 })) },
    }));
    const d = planoBase();
    d.extras = [{ id: 'x1-print', tipo: 'print', arquivo: 'extras/print.png', inicio: 0.4, fim: 1.4, modo: 'sobreposto', zona: 'terco-superior' } as ExtraPlano];
    d.eventos[0]!.inicio = 1.6;
    d.eventos[0]!.fim = 2.0;
    gravarDecupagem(d);
  });

  let primeiro: Awaited<ReturnType<typeof comporProjeto>>;

  it('monta composicao/ com vídeo base quadro a quadro, áudio, blocos, extra e legenda', async () => {
    primeiro = await comporProjeto(pasta, { perfil: null, lint: false });
    const d = primeiro.dados;
    assert.equal(d.quadros, 120);
    assert.equal(d.audio.origem, 'timeline');
    assert.equal(d.reaproveitados.base, false);
    const comp = join(pasta, 'composicao');
    for (const f of ['index.html', 'assets/base.mp4', 'assets/audio-timeline.wav', 'blocos/e1-enfase/bloco.html', 'blocos/e2-numero/bloco.html', 'assets/extras/x1-print.png']) {
      assert.ok(existsSync(join(comp, ...f.split('/'))), f);
    }
    assert.ok(existsSync(join(pasta, 'plano.md')));
    const base = (await probe(join(comp, 'assets', 'base.mp4'))).streams.find((s) => s.codec_type === 'video')!;
    assert.equal(Number(base.nb_read_frames), 120);
    assert.equal(base.width, 1080);
    assert.equal(base.height, 1920);
    const index = readFileSync(join(comp, 'index.html'), 'utf8');
    assert.match(index, /data-composition-id="e1-enfase"/);
    assert.match(index, /data-composition-id="e2-numero"/);
    assert.match(index, /id="x1-print/);
    assert.match(index, /data-composition-id="legenda-1"/);
    assert.match(index, new RegExp(`z-index: ${Z.legenda}`));
    assert.deepEqual(d.instancias.filter((i) => i.tipo !== 'legenda').map((i) => i.id).sort(), ['e1-enfase', 'e2-numero', 'x1-print']);
    assert.ok(d.legenda && d.legenda.frases > 0);
  });

  it('recompor reaproveita base e áudio, mantém a cópia de nível 2 e aplica parâmetro novo', async () => {
    const copia = join(pasta, 'composicao', 'blocos', 'e2-numero', 'bloco.html');
    appendFileSync(copia, '\n<!-- editado à mão -->\n');
    const editada = readFileSync(copia, 'utf8');
    const d = decupagem();
    d.eventos[1]!.parametros = { ...d.eventos[1]!.parametros, rotulo: 'por semana' };
    d.eventos[0]!.parametros = { palavra: 'OUTRA' };
    gravarDecupagem(d);
    const t0 = performance.now();
    const r = await comporProjeto(pasta, { perfil: null, lint: false });
    const s = (performance.now() - t0) / 1000;
    assert.equal(r.dados.reaproveitados.base, true);
    assert.equal(r.dados.reaproveitados.audio, true);
    assert.equal(readFileSync(copia, 'utf8'), editada);
    assert.equal(r.dados.instancias.find((i) => i.id === 'e2-numero')?.preservado, true);
    const index = readFileSync(join(pasta, 'composicao', 'index.html'), 'utf8');
    assert.match(index, /por semana/);
    assert.match(index, /OUTRA/);
    assert.ok(s < 10, `recompor levou ${s.toFixed(1)} s`);
  });

  it('timeline nova refaz o vídeo base', async () => {
    const arq = join(pasta, 'timeline.json');
    const tl = JSON.parse(readFileSync(arq, 'utf8'));
    tl.trechos[1].quadros = [93, 153];
    tl.trechos[1].inicio = 3.1;
    tl.trechos[1].fim = 5.1;
    writeFileSync(arq, JSON.stringify(tl));
    const r = await comporProjeto(pasta, { perfil: null, lint: false });
    assert.equal(r.dados.reaproveitados.base, false);
    assert.equal(r.dados.reaproveitados.audio, false);
  });

  it('plano inválido falha com a lista de problemas e não mexe na composição', async () => {
    const d = decupagem();
    d.eventos[0]!.bloco = 'nao-existe';
    gravarDecupagem(d);
    await assert.rejects(comporProjeto(pasta, { perfil: null, lint: false }), (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'decupagem-invalida');
  });
});

/** WAV PCM s16 mono 48 kHz. */
function wavMono(amostras: Int16Array): Buffer {
  const b = Buffer.alloc(44 + amostras.length * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + amostras.length * 2, 4); b.write('WAVE', 8);
  b.write('fmt ', 12); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
  b.writeUInt32LE(48000, 24); b.writeUInt32LE(96000, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34);
  b.write('data', 36); b.writeUInt32LE(amostras.length * 2, 40);
  Buffer.from(amostras.buffer).copy(b, 44);
  return b;
}

describe('AAC com WAV mono quase mudo (-nostdin e limite de tempo)', { skip: semMotor }, () => {
  const pasta = join(tmp, 'aac');
  const video = join(pasta, 'video.mp4');
  const wav = join(pasta, 'quase-mudo.wav');
  before(async () => {
    mkdirSync(pasta, { recursive: true });
    await ffmpeg(['-f', 'lavfi', '-i', 'color=c=black:size=1080x1920:rate=30:duration=3', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', video]);
    // Silêncio com ±1 LSB esparso (o caso que já travou o AAC do ffmpeg com 100% de CPU).
    const a = new Int16Array(48000 * 3);
    let s = 7;
    for (let i = 0; i < a.length; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; if (s % 97 === 0) a[i] = s % 2 ? 1 : -1; }
    writeFileSync(wav, wavMono(a));
  });

  it('codifica dentro do limite em AAC 48 kHz estéreo', async () => {
    const destino = join(pasta, 'ok.mp4');
    const t0 = performance.now();
    const r = await juntarAudioAac(video, wav, destino, { timeoutMs: 30_000 });
    assert.ok(performance.now() - t0 < 30_000);
    assert.equal(r.tentativas, 1);
    const a = (await probe(destino)).streams.find((x) => x.codec_type === 'audio')!;
    assert.equal(a.codec_name, 'aac');
    assert.equal(a.channels, 2);
    assert.equal(String(a.sample_rate), '48000');
  });

  it('estouro do limite: tenta o codificador rápido e falha com erro claro, sem deixar arquivo', async () => {
    const destino = join(pasta, 'travou.mp4');
    await assert.rejects(juntarAudioAac(video, wav, destino, { timeoutMs: 1 }), (e: unknown) => {
      assert.ok(e instanceof ErroSeuEditor);
      assert.equal(e.codigo, 'audio-aac-falhou');
      assert.match(e.message, /encerrado/);
      return true;
    });
    assert.equal(existsSync(destino), false);
  });
});

describe('caixa do texto no cenário (correção visual 2: a cor do texto sai do fundo dessa caixa)', () => {
  const tk = new Map<string, string>();
  it('texto-no-plano: a caixa dos 4 cantos, cortada no topo da safe', () => {
    const c = caixaDoTextoNoCenario('texto-no-plano', { cantos: '14 10, 86 10, 97 28, 3 28' }, null, tk)!;
    assert.deepEqual([Math.round(c.x), Math.round(c.y), Math.round(c.w), Math.round(c.h)], [32, 240, 1015, 298]);
  });
  it('palavras-na-parede: a região pedida, dentro da safe e com no máximo 640 px de largura', () => {
    const c = caixaDoTextoNoCenario('palavras-na-parede', { regiao: '0 20 100 30' }, null, tk)!;
    assert.ok(c.x >= 64 && c.x + c.w <= 1080 - 150 && c.w <= 640 && c.y === 384);
  });
  it('texto-em-arco: acima do rosto; sem rosto, a faixa de cima; bloco fora da lista: null', () => {
    const c = caixaDoTextoNoCenario('texto-em-arco', {}, { x: 340, y: 700, w: 400, h: 500 }, tk)!;
    assert.ok(c.y >= 240 && c.y + c.h <= 700 + 150 + 1);
    assert.deepEqual(caixaDoTextoNoCenario('texto-em-arco', {}, null, tk), { x: 140, y: 240, w: 800, h: 420 });
    assert.equal(caixaDoTextoNoCenario('card-numero', {}, null, tk), null);
  });
});
