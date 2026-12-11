// Empacotamento do ZIP (T22): `ferramentas/gerar-zip.ts`.
//
// - Rápidos: lista de inclusões e exclusões, permissões, ZIP legível pelo
//   `unzip` do sistema, determinismo (mesmos bytes com outras datas nos
//   arquivos), versão semântica, changelog e LICENCAS.md em dia com o runtime.
// - Com os binários de fora (whisper-cli em ferramentas/saida, modelos do
//   MediaPipe no motor de desenvolvimento e acervo de som no disco): o ZIP
//   real gerado duas vezes tem o mesmo SHA-256. Pulado se faltar algo.
// - Lento e opcional (SEUEDITOR_TESTE_ZIP=1): descompacta o ZIP real dentro de
//   testes/saidas/t22/, roda o instalar.sh com HOME e a pasta de dados lá
//   dentro (o runtime é pré-semeado com um clone do motor de desenvolvimento,
//   menos o whisper-cli, que tem de vir do ZIP) e roda `motor verificar` e o
//   `autoteste` da instalação resultante. Nada é baixado.
//
// SEGURANÇA: nada é escrito fora de testes/saidas/t22/ (nem ~/Documents, nem
// as pastas dos hosts).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  DESTINO_MODELOS,
  DESTINO_WHISPER,
  OBRIGATORIOS,
  compararCaminhos,
  dataDos,
  dataNoChangelog,
  gerarZip,
  lerIndiceZip,
  lerVersao,
  listarEntradas,
  listarPacote,
  localizarModelos,
  montarZip,
  shaModelosMediapipe,
} from '../ferramentas/gerar-zip.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PACOTE = join(RAIZ, 'pacote');
const SAIDAS = join(RAIZ, 'testes', 'saidas', 't22');
const MOTOR_DEV = process.env.SEUEDITOR_MOTOR?.trim() || join(RAIZ, 'testes', 'saidas', '.motor');
const WHISPER = join(RAIZ, 'ferramentas', 'saida', 'whisper-cli');

let base: string;
before(() => {
  mkdirSync(SAIDAS, { recursive: true });
  base = mkdtempSync(join(SAIDAS, 'execucao-'));
});
after(() => {
  if (!process.env.SEUEDITOR_MANTER_SAIDAS) rmSync(base, { recursive: true, force: true });
});

function escrever(caminho: string, conteudo: string | Buffer) {
  mkdirSync(dirname(caminho), { recursive: true });
  writeFileSync(caminho, conteudo);
}

const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

/** Cabeçalho Mach-O arm64 falso (o gerador confere só a assinatura sem executar). */
function whisperFalso(caminho: string) {
  const b = Buffer.alloc(64, 7);
  b.writeUInt32LE(0xfeedfacf, 0);
  b.writeUInt32LE(0x0100000c, 4);
  escrever(caminho, b);
}

/** Pacote sintético mínimo, com lixo que não pode entrar no ZIP. */
function pacoteSintetico(dir: string): { pacote: string; whisper: string; modelos: string } {
  const pacote = join(dir, 'pacote');
  for (const o of OBRIGATORIOS) escrever(join(pacote, o), `conteúdo de ${o}\n`);
  escrever(join(pacote, 'versao.json'), '{ "versao": "1.2.3" }\n');
  escrever(join(pacote, 'CHANGELOG.md'), '# Changelog\n\n## [1.2.3] - 2026-11-30\n- algo\n\n## [1.2.2] - 2026-10-01\n');
  // runtime.sh com os SHA-256 dos modelos falsos.
  const modelos = join(dir, 'modelos');
  const nomes = { ROSTO: 'face_landmarker.task', MASCARA: 'selfie_segmenter.tflite', DETECTOR: 'blaze_face_short_range.tflite' };
  let runtime = '#!/bin/sh\n';
  for (const [k, nome] of Object.entries(nomes)) {
    const conteudo = Buffer.from(`modelo ${nome} `.repeat(50));
    escrever(join(modelos, nome), conteudo);
    runtime += `MODELO_${k}_NOME=${nome}\nMODELO_${k}_SHA256=${sha(conteudo)}\n`;
  }
  escrever(join(pacote, 'instalador', 'runtime.sh'), runtime);
  escrever(join(pacote, 'som', 'catalogo.json'), JSON.stringify({ faixas: [{ arquivo: 'faixas/a.mp3' }], sfx: [{ arquivo: 'sfx/b.wav' }] }));
  escrever(join(pacote, 'som', 'faixas', 'a.mp3'), Buffer.alloc(5000, 1));
  escrever(join(pacote, 'som', 'sfx', 'b.wav'), Buffer.from(Array.from({ length: 3000 }, (_, i) => (i * 37) % 256)));
  // Lixo.
  escrever(join(pacote, '.DS_Store'), 'x');
  escrever(join(pacote, 'som', 'faixas', '.DS_Store'), 'x');
  escrever(join(pacote, 'som', '._catalogo.json'), 'x');
  escrever(join(pacote, 'skills', '.gitkeep'), '');
  escrever(join(pacote, 'scripts', 'node_modules', 'pacote', 'index.js'), 'x');
  escrever(join(pacote, 'instalador', 'bin', 'whisper-cli'), 'binário velho');
  escrever(join(pacote, 'instalador', 'bin', 'outro'), 'x');
  // Um arquivo com bit de execução que não deve ficar executável, e um .sh sem o bit.
  escrever(join(pacote, 'scripts', 'executavel.ts'), 'x');
  chmodSync(join(pacote, 'scripts', 'executavel.ts'), 0o755);
  chmodSync(join(pacote, 'instalar.sh'), 0o600);
  const whisper = join(dir, 'whisper-cli');
  whisperFalso(whisper);
  return { pacote, whisper, modelos };
}

// ------------------------------------------------------------ lista do pacote real

describe('lista de entradas do pacote real', () => {
  const esperados = shaModelosMediapipe(join(PACOTE, 'instalador', 'runtime.sh'));
  const entradas = listarEntradas(PACOTE, { whisper: '/x/whisper-cli', modelosMediapipe: '/x/modelos' }, esperados);
  const caminhos = entradas.map((e) => e.caminho);

  it('inclui o que a D6 e o ticket pedem, com LEIA-ME-AGENTE.md e instalar.sh na raiz', () => {
    for (const o of OBRIGATORIOS) assert.ok(caminhos.includes(o), `falta ${o}`);
    for (const p of ['skills/', 'scripts/', 'estilos/', 'motion/blocos/', 'som/', 'agentes/', 'autoteste/', 'rastreamento/', 'instalador/hyperframes/', 'instalador/mediapipe/']) {
      assert.ok(caminhos.some((c) => c.startsWith(p)), `nada em ${p}`);
    }
    assert.ok(caminhos.includes(DESTINO_WHISPER));
    for (const nome of esperados.keys()) assert.ok(caminhos.includes(`${DESTINO_MODELOS}/${nome}`), nome);
    assert.equal(entradas.find((e) => e.caminho === DESTINO_WHISPER)!.origem, '/x/whisper-cli');
  });

  it('inclui o acervo de som (fora do git) quando ele está no disco', { skip: existsSync(join(PACOTE, 'som', 'faixas')) ? false : 'acervo de som ausente' }, () => {
    const cat = JSON.parse(readFileSync(join(PACOTE, 'som', 'catalogo.json'), 'utf8')) as { faixas: { arquivo: string }[]; sfx: { arquivo: string }[] };
    for (const x of [...cat.faixas, ...cat.sfx]) assert.ok(caminhos.includes(`som/${x.arquivo}`), x.arquivo);
  });

  it('exclui testes, corpus, ferramentas, docs, lixo do macOS e node_modules', () => {
    for (const c of caminhos) {
      assert.doesNotMatch(c, /(^|\/)(\.DS_Store|\.gitkeep|node_modules|\._[^/]*)(\/|$)/, c);
      assert.doesNotMatch(c, /^(testes|ferramentas|docs|dist|corpus|pacote)\//, c);
      assert.doesNotMatch(c, /\.test\.ts$/, c);
    }
    // instalador/bin só tem o whisper-cli que vem de fora.
    assert.deepEqual(caminhos.filter((c) => c.startsWith('instalador/bin/')), [DESTINO_WHISPER]);
  });

  it('está em ordem fixa (bytes UTF-8) e sem duplicatas', () => {
    const ordenado = [...caminhos].sort(compararCaminhos);
    assert.deepEqual(caminhos, ordenado);
    assert.equal(new Set(caminhos).size, caminhos.length);
  });

  it('só instalar.sh, os .sh e o whisper-cli são executáveis', () => {
    const exec = entradas.filter((e) => e.modo === 0o755).map((e) => e.caminho);
    assert.ok(exec.includes('instalar.sh') && exec.includes(DESTINO_WHISPER));
    for (const c of exec) assert.ok(c.endsWith('.sh') || c === DESTINO_WHISPER, c);
    for (const e of entradas) assert.ok(e.modo === 0o755 || e.modo === 0o644);
  });
});

// ------------------------------------------------------------ pacote sintético

describe('pacote sintético', () => {
  it('lista sem o lixo e substitui instalador/bin', () => {
    const { pacote } = pacoteSintetico(join(base, 'lista'));
    const c = listarPacote(pacote).map((e) => e.caminho);
    assert.ok(!c.some((x) => /DS_Store|gitkeep|node_modules|\/\._/.test(x)), c.join('\n'));
    assert.ok(!c.some((x) => x.startsWith('instalador/bin')));
    assert.ok(c.includes('som/faixas/a.mp3') && c.includes('scripts/executavel.ts'));
  });

  it('gera o mesmo ZIP byte a byte, mesmo com outras datas nos arquivos, e o unzip o lê com as permissões', () => {
    const dir = join(base, 'determinismo');
    const { pacote, whisper, modelos } = pacoteSintetico(dir);
    const r1 = gerarZip({ plataforma: 'macos', pacote, whisper, modelosMediapipe: modelos, saida: join(dir, 'dist1'), semConferirWhisper: true });
    // Mexe nas datas de tudo e gera de novo noutra pasta.
    for (const f of [join(pacote, 'instalar.sh'), join(pacote, 'som', 'faixas', 'a.mp3'), whisper]) utimesSync(f, new Date('2001-02-03'), new Date('2001-02-03'));
    const r2 = gerarZip({ plataforma: 'macos', pacote, whisper, modelosMediapipe: modelos, saida: join(dir, 'dist2'), semConferirWhisper: true });
    assert.equal(r1.relatorio.sha256, r2.relatorio.sha256);
    const z1 = readFileSync(r1.relatorio.zip);
    assert.ok(z1.equals(readFileSync(r2.relatorio.zip)));
    assert.equal(r1.relatorio.zip.endsWith('seueditor-1.2.3-macos.zip'), true);
    assert.equal(readFileSync(`${r1.relatorio.zip}.sha256`, 'utf8'), `${r1.relatorio.sha256}  seueditor-1.2.3-macos.zip\n`);
    assert.equal(r1.relatorio.data, '2026-11-30');

    // Índice: datas fixas e permissões normalizadas.
    const indice = lerIndiceZip(z1);
    const dos = dataDos('2026-11-30');
    for (const e of indice) {
      assert.equal(e.data, dos.data);
      assert.equal(e.hora, 0);
    }
    const modo = (c: string) => indice.find((e) => e.caminho === c)?.modo;
    assert.equal(modo('instalar.sh'), 0o755);
    assert.equal(modo(DESTINO_WHISPER), 0o755);
    assert.equal(modo('scripts/executavel.ts'), 0o644);
    assert.equal(modo('versao.json'), 0o644);

    // O unzip do sistema confere o CRC e extrai com os bits de execução.
    const windows = process.platform === 'win32';
    const tar = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'tar.exe');
    const t = windows ? spawnSync(tar, ['-tf', r1.relatorio.zip], { encoding: 'utf8' }) : spawnSync('/usr/bin/unzip', ['-tq', r1.relatorio.zip], { encoding: 'utf8' });
    assert.equal(t.status, 0, t.stdout + t.stderr);
    const destino = join(dir, 'extraido');
    mkdirSync(destino, { recursive: true });
    const x = windows ? spawnSync(tar, ['-xf', r1.relatorio.zip, '-C', destino], { encoding: 'utf8' }) : spawnSync('/usr/bin/unzip', ['-q', r1.relatorio.zip, '-d', destino], { encoding: 'utf8' });
    assert.equal(x.status, 0, x.stderr);
    // NTFS não materializa os bits Unix; já conferidos no índice acima.
    if (!windows) {
      assert.equal(statSync(join(destino, 'instalar.sh')).mode & 0o777, 0o755);
      assert.equal(statSync(join(destino, DESTINO_WHISPER)).mode & 0o777, 0o755);
      assert.equal(statSync(join(destino, 'versao.json')).mode & 0o777, 0o644);
    }
    assert.ok(readFileSync(join(destino, DESTINO_WHISPER)).equals(readFileSync(whisper)));
    assert.ok(readFileSync(join(destino, 'som', 'sfx', 'b.wav')).equals(readFileSync(join(pacote, 'som', 'sfx', 'b.wav'))));
    assert.equal(existsSync(join(destino, '.DS_Store')), false);
    assert.equal(existsSync(join(destino, 'instalador', 'bin', 'outro')), false);
  });

  it('recusa acervo incompleto, modelos com SHA-256 errado, versão não semântica e changelog sem a versão', () => {
    const dir = join(base, 'recusas');
    const { pacote, whisper, modelos } = pacoteSintetico(dir);
    const gerar = () => gerarZip({ plataforma: 'macos', pacote, whisper, modelosMediapipe: modelos, saida: join(dir, 'dist'), semConferirWhisper: true });

    rmSync(join(pacote, 'som', 'sfx', 'b.wav'));
    assert.throws(gerar, /acervo de som está incompleto/);
    escrever(join(pacote, 'som', 'sfx', 'b.wav'), 'x');

    const m = join(modelos, 'selfie_segmenter.tflite');
    const bom = readFileSync(m);
    writeFileSync(m, 'corrompido');
    assert.throws(gerar, /SHA-256 diferente/);
    writeFileSync(m, bom);

    writeFileSync(join(pacote, 'versao.json'), '{ "versao": "1.2" }');
    assert.throws(gerar, /não é semântica/);
    writeFileSync(join(pacote, 'versao.json'), '{ "versao": "1.2.4" }');
    assert.throws(gerar, /não tem a entrada da versão 1\.2\.4/);

    writeFileSync(join(pacote, 'versao.json'), '{ "versao": "1.2.3" }');
    writeFileSync(whisper, 'não é Mach-O');
    assert.throws(gerar, /Mach-O arm64/);
  });

  it('montarZip vazio ainda é um ZIP válido', () => {
    const { zip } = montarZip([], '2026-01-01');
    assert.equal(zip.length, 22);
    assert.deepEqual(lerIndiceZip(zip), []);
  });
});

// ------------------------------------------------------------ versão, changelog e licenças

describe('versão, changelog e licenças', () => {
  it('versao.json é semântica, igual ao package.json e tem entrada datada no CHANGELOG', () => {
    const versao = lerVersao(PACOTE);
    const pkg = JSON.parse(readFileSync(join(RAIZ, 'package.json'), 'utf8')) as { version: string };
    assert.equal(pkg.version, versao);
    assert.match(dataNoChangelog(readFileSync(join(PACOTE, 'CHANGELOG.md'), 'utf8'), versao), /^\d{4}-\d{2}-\d{2}$/);
  });

  it('LICENCAS.md cobre som, fontes, MediaPipe, whisper.cpp, ffmpeg e GSAP/HyperFrames com as versões do runtime', () => {
    const lic = readFileSync(join(PACOTE, 'LICENCAS.md'), 'utf8');
    const runtime = readFileSync(join(PACOTE, 'instalador', 'runtime.sh'), 'utf8');
    const v = (nome: string) => new RegExp(`^${nome}=(\\S+)$`, 'm').exec(runtime)![1]!;
    assert.match(lic, /som\/LICENCAS\.md/);
    assert.match(lic, /CC0/);
    assert.match(lic, /Open Font License/);
    assert.match(lic, /Anton/);
    assert.match(lic, /MediaPipe[\s\S]*Apache 2\.0/);
    assert.match(lic, /whisper\.cpp[\s\S]*MIT/);
    assert.match(lic, /GPL v3/);
    assert.match(lic, /GSAP/);
    assert.match(lic, /HyperFrames/);
    assert.ok(lic.includes(v('FFMPEG_VERSAO')), 'versão do ffmpeg');
    assert.ok(lic.includes('ffmpeg.martin-riedl.de'), 'fonte do ffmpeg');
    assert.ok(lic.includes(v('NODE_VERSAO').replace(/^v/, '')), 'versão do Node');
    assert.ok(lic.includes(v('HYPERFRAMES_VERSAO')), 'versão do HyperFrames');
    assert.ok(lic.includes(v('CHROME_VERSAO')), 'versão do Chrome');
    assert.ok(lic.includes(v('MEDIAPIPE_VERSAO')), 'versão do MediaPipe');
    assert.ok(lic.includes(v('WHISPER_VERSAO')), 'versão do whisper');
    const compilar = readFileSync(join(RAIZ, 'ferramentas', 'compilar-whisper.sh'), 'utf8');
    const commit = /^WHISPER_COMMIT=(\S+)$/m.exec(compilar)![1]!;
    assert.ok(lic.includes(commit), 'commit do whisper.cpp');
  });

  it('o runtime.sh aproveita os modelos do MediaPipe que vêm no ZIP', () => {
    const runtime = readFileSync(join(PACOTE, 'instalador', 'runtime.sh'), 'utf8');
    assert.match(runtime, /MP_EMBUTIDOS="\$AQUI\/mediapipe\/modelos"/);
    assert.equal(DESTINO_MODELOS, 'instalador/mediapipe/modelos');
  });
});

// ------------------------------------------------------------ ZIP real

function semFontes(): string | false {
  if (!existsSync(WHISPER)) return 'whisper-cli ausente em ferramentas/saida';
  if (!existsSync(join(PACOTE, 'som', 'faixas'))) return 'acervo de som ausente';
  try {
    localizarModelos(shaModelosMediapipe(join(PACOTE, 'instalador', 'runtime.sh')));
  } catch {
    return 'modelos do MediaPipe ausentes';
  }
  return false;
}

describe('ZIP real', { skip: semFontes() }, () => {
  it('duas execuções seguidas geram o mesmo SHA-256 e cabem na meta', () => {
    const a = gerarZip({ plataforma: 'macos', saida: join(base, 'real-1') });
    const b = gerarZip({ plataforma: 'macos', saida: join(base, 'real-2') });
    assert.equal(a.relatorio.sha256, b.relatorio.sha256);
    assert.ok(a.relatorio.dentroDaMeta, `${a.relatorio.bytes} bytes`);
    assert.deepEqual(a.avisos, []);
    const indice = lerIndiceZip(readFileSync(a.relatorio.zip));
    assert.equal(indice[0]!.caminho, 'CHANGELOG.md');
    assert.ok(indice.some((e) => e.caminho === 'LEIA-ME-AGENTE.md' && e.modo === 0o644));
    assert.ok(indice.some((e) => e.caminho === 'instalar.sh' && e.modo === 0o755));
    assert.ok(indice.some((e) => e.caminho === DESTINO_WHISPER && e.modo === 0o755 && e.bytes === statSync(WHISPER).size));
  });
});

// ------------------------------------------------------------ instalação a partir do ZIP (lenta, opcional)

const motorDevCompleto = existsSync(join(MOTOR_DEV, 'runtime', '.instalado', 'mediapipe')) && existsSync(join(MOTOR_DEV, 'runtime', 'chrome'));
const pularInstalacao = !process.env.SEUEDITOR_TESTE_ZIP ? 'defina SEUEDITOR_TESTE_ZIP=1' : semFontes() || (motorDevCompleto ? false : 'motor de desenvolvimento incompleto');

describe('instalação a partir do ZIP', { skip: pularInstalacao }, () => {
  it('descompactado e instalado pelo instalar.sh, passa no motor verificar e no autoteste sem nada do repositório', () => {
    const dir = join(base, 'instalacao');
    const evid = join(SAIDAS, 'evidencias');
    mkdirSync(evid, { recursive: true });
    const { relatorio } = gerarZip({ plataforma: 'macos', saida: join(dir, 'dist') });

    // 1. Descompacta com o unzip do sistema.
    const zip = join(dir, 'zip');
    const u = spawnSync('/usr/bin/unzip', ['-q', relatorio.zip, '-d', zip], { encoding: 'utf8' });
    assert.equal(u.status, 0, u.stderr);

    // 2. HOME, pasta de dados e aplicativos dentro de testes/saidas/t22. O
    // runtime é um clone (APFS) do motor de desenvolvimento, sem o whisper-cli:
    // ele tem de sair do ZIP. Nada é baixado.
    const home = join(dir, 'home');
    const pasta = join(dir, 'Seu Editor');
    const aplicativos = join(dir, 'aplicativos');
    mkdirSync(join(home, '.claude'), { recursive: true });
    mkdirSync(aplicativos, { recursive: true });
    mkdirSync(join(pasta, '.motor'), { recursive: true });
    for (const item of ['runtime', 'cache']) {
      if (!existsSync(join(MOTOR_DEV, item))) continue;
      const c = spawnSync('/bin/cp', ['-cR', join(MOTOR_DEV, item), join(pasta, '.motor', item)]);
      if (c.status !== 0) cpSync(join(MOTOR_DEV, item), join(pasta, '.motor', item), { recursive: true });
    }
    rmSync(join(pasta, '.motor', 'runtime', 'whisper'), { recursive: true, force: true });

    const env = { HOME: home, SEUEDITOR_PASTA: pasta, SEUEDITOR_APLICATIVOS: aplicativos, PATH: '/usr/bin:/bin' };
    const inst = spawnSync('/bin/bash', [join(zip, 'instalar.sh')], { cwd: zip, env, encoding: 'utf8', timeout: 600_000 });
    writeFileSync(join(evid, 'instalar.log'), inst.stdout + inst.stderr);
    assert.equal(inst.status, 0, inst.stdout + inst.stderr);
    assert.match(inst.stdout, /\[3\/7\] whisper-cli 1\.9\.6\n/);
    assert.match(inst.stdout, /RESULTADO: OK/);
    assert.doesNotMatch(inst.stdout, /Baixando/);
    const motor = join(pasta, '.motor');
    assert.ok(readFileSync(join(motor, 'runtime', 'whisper', 'whisper-cli')).equals(readFileSync(join(zip, DESTINO_WHISPER))));
    assert.ok(existsSync(join(home, '.claude', 'skills', 'seueditor', 'SKILL.md')));

    // 3. A CLI instalada (fora do repositório) com o Node do runtime.
    const cli = join(motor, 'bin', 'seueditor');
    const verif = spawnSync(cli, ['motor', 'verificar', '--json'], { cwd: pasta, env, encoding: 'utf8', timeout: 120_000 });
    writeFileSync(join(evid, 'motor-verificar.json'), verif.stdout);
    assert.equal(verif.status, 0, verif.stdout + verif.stderr);
    const v = JSON.parse(verif.stdout) as { ok: boolean; dados: { motor: string; componentes: { nome: string; ok: boolean }[] } };
    assert.equal(v.ok, true);
    assert.equal(v.dados.motor, motor);
    assert.ok(v.dados.componentes.every((c) => c.ok), verif.stdout);

    const auto = spawnSync(cli, ['autoteste', '--json'], { cwd: pasta, env, encoding: 'utf8', timeout: 600_000 });
    writeFileSync(join(evid, 'autoteste.json'), auto.stdout);
    writeFileSync(join(evid, 'autoteste-progresso.txt'), auto.stderr);
    assert.equal(auto.status, 0, auto.stdout.slice(-3000) + auto.stderr.slice(-2000));
    const a = JSON.parse(auto.stdout) as { ok: boolean; dados: { motor: string; passos: { nome: string; estado: string }[] } };
    assert.equal(a.ok, true);
    assert.equal(a.dados.motor, motor);
    for (const p of a.dados.passos) assert.equal(p.estado, 'ok', p.nome);
    writeFileSync(join(evid, 'zip.json'), JSON.stringify(relatorio, null, 2) + '\n');
  });
});
