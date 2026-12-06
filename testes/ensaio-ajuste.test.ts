// T19, critério 2 como teste: o pedido "a música tá alta" gera a v2 refazendo
// só o áudio (o resto é provado por hash e data) e grava a preferência no
// aprendizado.md; a mixagem seguinte respeita a preferência, e esquecer a
// preferência volta ao volume do estilo.
//
// Projeto: cópia do `2026-12-05-whatsapp` do T17 (vídeo do WhatsApp cortado,
// plano curto e música do usuário SINTÉTICA), da pasta de trabalho de
// desenvolvimento. Pulado sem o motor ou sem esse projeto. O ensaio completo
// (IMG_8415 do envio à prévia) é `ferramentas/t19/ensaio.ts`.
//
// SEGURANÇA: SEUEDITOR_PASTA e HOME temporários; o motor é o de desenvolvimento.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { binarioDisponivel } from '../pacote/scripts/motor.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const motor = process.env.SEUEDITOR_MOTOR?.trim() || join(RAIZ, 'testes', 'saidas', '.motor');
const NOME = '2026-12-05-whatsapp';
const ORIGEM = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', NOME);
const pronto = binarioDisponivel('ffmpeg', { SEUEDITOR_MOTOR: motor }) && binarioDisponivel('chrome', { SEUEDITOR_MOTOR: motor }) && existsSync(join(ORIGEM, 'timeline.json'));
const pular = pronto ? false : 'sem o motor de desenvolvimento ou sem o projeto 2026-12-05-whatsapp (ferramentas/t17/evidencias.ts)';

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-t19-ajuste-'));
after(() => rmSync(tmp, { recursive: true, force: true }));
const pasta = join(tmp, 'Seu Editor');
const P = join(pasta, 'projetos', NOME);

function cli(args: string[]): Envelope<Record<string, any>> {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...process.env, SEUEDITOR_MOTOR: motor, SEUEDITOR_PASTA: pasta, HOME: join(tmp, 'home') },
    timeout: 600_000,
  });
  const env = JSON.parse(r.stdout.trim().split('\n').at(-1)!) as Envelope<Record<string, any>>;
  assert.equal(env.ok, true, `${args.join(' ')}: ${JSON.stringify(env.erros)}\n${r.stderr.slice(-1500)}`);
  return env;
}

const sha = (arq: string) => createHash('sha256').update(readFileSync(arq)).digest('hex');
const FIXOS = ['cortes.json', 'timeline.json', 'decupagem.json', 'composicao/assets/base.mp4'];
const PASTAS = ['normalizados', 'transcricoes', 'rastreamento'];
function retrato(): Record<string, string> {
  const intocados = [...FIXOS, ...PASTAS.flatMap((d) => readdirSync(join(P, d)).map((f) => `${d}/${f}`))];
  assert.ok(intocados.length >= FIXOS.length + 4, intocados.join(', '));
  return Object.fromEntries(intocados.map((a) => [a, `${sha(join(P, a))}@${statSync(join(P, a)).mtimeMs}`]));
}

describe('ajuste "a música tá alta" (critério 2)', { skip: pular }, () => {
  it('v2 só com o áudio refeito, preferência gravada e respeitada; esquecer volta ao estilo', () => {
    // Cópia só das entradas (a composição e a mixagem são refeitas aqui).
    cpSync(ORIGEM, P, {
      recursive: true,
      filter: (o) => !/[/\\](composicao|previa|qa|mixagem)([/\\]|$)|audio-final\.|qa\.json$/.test(o.slice(ORIGEM.length)),
    });
    // v1, como entregue.
    const m1 = cli(['mixar', NOME]);
    assert.ok(m1.dados!.trilha, 'o projeto precisa de trilha (música do usuário sintética)');
    assert.equal(m1.dados!.trilha.envoltoria.falaDb, -22);
    cli(['compor', NOME, '--sem-lint']);
    cli(['renderizar', NOME, '--versao', 'v1']);
    const v1 = join(pasta, 'prontos', `${NOME}-v1.mp4`);
    const shaV1 = sha(v1);
    const antes = retrato();
    const audioAntes = sha(join(P, 'audio-final.wav'));

    // O pedido: camada áudio → preferência + mixar → compor → renderizar v2.
    const g1 = cli(['aprendizado', 'gravar', '--secao', 'audio', '--chave', 'musica.volume_fala_db', '--delta', '-4', '--motivo', 'pediu: a música tá alta']);
    const g2 = cli(['aprendizado', 'gravar', '--secao', 'audio', '--chave', 'musica.volume_pausa_db', '--delta', '-4', '--motivo', 'pediu: a música tá alta']);
    assert.deepEqual([g1.dados!.anterior, g1.dados!.valor, g2.dados!.anterior, g2.dados!.valor], [-22, -26, -12, -16]);
    const md = readFileSync(join(pasta, 'aprendizado.md'), 'utf8');
    assert.match(md, /## Audio\n\n- musica\.volume_fala_db: -26   # pediu: a música tá alta \(\d{4}-\d\d-\d\d\)\n- musica\.volume_pausa_db: -16/);

    const m2 = cli(['mixar', NOME]);
    assert.deepEqual(m2.dados!.aprendizado.map((a: { id: string; valor: number }) => [a.id, a.valor]), [['audio/musica.volume_fala_db', -26], ['audio/musica.volume_pausa_db', -16]]);
    assert.equal(m2.dados!.trilha.envoltoria.falaDb, -26);
    assert.equal(m2.dados!.trilha.envoltoria.pausaDb, -16);
    assert.ok(m2.dados!.ducking.diferencaDb >= m1.dados!.ducking.diferencaDb + 3, `ducking ${m1.dados!.ducking.diferencaDb} → ${m2.dados!.ducking.diferencaDb} dB`);
    assert.ok(Math.abs(m2.dados!.loudness.integradoLufs + 14) <= 1);
    const c2 = cli(['compor', NOME, '--sem-lint']);
    assert.equal(c2.dados!.reaproveitados.base, true, 'o vídeo base foi refeito');
    assert.ok(c2.dados!.reaproveitados.pessoa.every((x: { reaproveitado: boolean }) => x.reaproveitado));
    cli(['renderizar', NOME, '--versao', 'v2']);
    const v2 = join(pasta, 'prontos', `${NOME}-v2.mp4`);
    assert.ok(existsSync(v2));
    assert.equal(sha(v1), shaV1, 'a v1 mudou');

    // Só o áudio mudou: cortes, transcrição, rastreamento, plano e vídeo base iguais (conteúdo e data).
    assert.deepEqual(retrato(), antes);
    assert.notEqual(sha(join(P, 'audio-final.wav')), audioAntes);
    const qa = cli(['qa', NOME, '--final', '--versao', 'v2', '--sem-folhas']);
    assert.equal(qa.dados!.resumo.porCategoria.audio.falhas, 0, JSON.stringify(qa.dados!.resumo));
    assert.equal(qa.dados!.resumo.porCategoria.mp4.falhas, 0, JSON.stringify(qa.dados!.resumo));

    // A mixagem seguinte respeita a preferência; sem o aprendizado (controle) e depois de esquecer, volta ao estilo.
    assert.equal(cli(['mixar', NOME]).dados!.trilha.envoltoria.falaDb, -26);
    assert.equal(cli(['mixar', NOME, '--sem-aprendizado']).dados!.trilha.envoltoria.falaDb, -22);
    cli(['aprendizado', 'esquecer', 'audio/musica.volume_fala_db']);
    cli(['aprendizado', 'esquecer', 'audio/musica.volume_pausa_db']);
    const m4 = cli(['mixar', NOME]);
    assert.equal(m4.dados!.trilha.envoltoria.falaDb, -22);
    assert.deepEqual(m4.dados!.aprendizado, []);
  });
});
