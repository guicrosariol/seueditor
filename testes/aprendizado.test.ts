// T19: aprendizado.md (gravar, listar, esquecer e o merge com o estilo) e a
// revisão da transcrição (`transcricao revisar|corrigir`).
//
// SEGURANÇA: SEUEDITOR_PASTA e HOME apontam para uma pasta temporária.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import {
  aplicarAprendizado,
  carregarEstiloEfetivo,
  esquecerItemTexto,
  gravarAjusteTexto,
  gravarNotaTexto,
  lerAjustesCortes,
  lerAprendizadoTexto,
} from '../pacote/scripts/aprendizado.ts';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { carregarEstilo } from '../pacote/scripts/estilo.ts';
import { corrigirTranscricao, duvidasDaTranscricao, nucleo, trocarNucleo } from '../pacote/scripts/revisao-transcricao.ts';
import type { TranscricaoClipe } from '../pacote/scripts/transcricao.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const tmp = mkdtempSync(join(tmpdir(), 'seueditor-t19-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

function cli(args: string[], pasta: string): { codigo: number | null; env: Envelope<Record<string, any>> } {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...process.env, SEUEDITOR_PASTA: pasta, HOME: join(tmp, 'home') },
  });
  return { codigo: r.status, env: JSON.parse(r.stdout.trim().split('\n').at(-1)!) };
}

const EXEMPLO = `# Aprendizado

Texto livre do topo.

## Cortes
- silencio_min_ms: 600   # menos seco (2026-12-05)
- preservar_pausa_dramatica: sim

## Áudio
- musica.volume_fala_db: -26   # pediu: a música tá alta (2026-12-05)
- sfx.intensidade: sutil
- volume_total: 3
- musica.volume_pausa_db: alto

## Legenda
- tamanho_px: 76
Prosa solta dentro da seção.

## Visual
- Não usar texto atrás da pessoa.
- punch_in.ativo: não
`;

describe('aprendizado.md: leitura', () => {
  it('lê as 4 seções: ajustes, notas, chaves desconhecidas e valores inválidos', () => {
    const l = lerAprendizadoTexto(EXEMPLO);
    assert.deepEqual(l.cortes, { silencio_min_ms: 600, preservar_pausa_dramatica: true });
    assert.deepEqual(l.estilo.audio, { 'musica.volume_fala_db': -26, 'sfx.intensidade': 'sutil' });
    assert.deepEqual(l.estilo.legenda, { tamanho_px: 76 });
    assert.deepEqual(l.estilo.visual, { 'punch_in.ativo': false });
    assert.deepEqual(
      l.itens.map((i) => i.id),
      ['cortes/silencio_min_ms', 'cortes/preservar_pausa_dramatica', 'audio/musica.volume_fala_db', 'audio/sfx.intensidade', 'legenda/tamanho_px', 'visual/nota-1', 'visual/punch_in.ativo'],
    );
    const nota = l.itens.find((i) => i.id === 'visual/nota-1')!;
    assert.equal(nota.tipo, 'nota');
    assert.equal(nota.valor, 'Não usar texto atrás da pessoa.');
    assert.equal(l.itens.find((i) => i.id === 'audio/musica.volume_fala_db')!.comentario, 'pediu: a música tá alta (2026-12-05)');
    assert.deepEqual(l.avisosEstilo.map((a) => a.codigo), ['aprendizado-chave-desconhecida', 'aprendizado-valor-invalido']);
  });

  it('o formato antigo (só ## Cortes) continua igual para o cortes sugerir', () => {
    assert.deepEqual(lerAjustesCortes(EXEMPLO).cortes, { silencio_min_ms: 600, preservar_pausa_dramatica: true });
    assert.deepEqual(lerAjustesCortes(EXEMPLO).avisos, []);
  });
});

describe('aprendizado.md: merge com o estilo', () => {
  const base = carregarEstilo('dinamico-creator').estilo;

  it('o aprendizado vence o estilo, sem mexer no estilo recebido', () => {
    const l = lerAprendizadoTexto(EXEMPLO);
    const r = aplicarAprendizado(base, l.estilo);
    assert.equal(r.estilo.som.musica.volume_fala_db, -26);
    assert.equal(r.estilo.som.sfx.intensidade, 'sutil');
    assert.equal(r.estilo.camera_e_legenda.legenda.tamanho_px, 76);
    assert.equal(r.estilo.camera_e_legenda.punch_in.ativo, false);
    assert.equal(base.som.musica.volume_fala_db, -22, 'o estilo original mudou');
    assert.deepEqual(r.aplicados.find((a) => a.id === 'audio/musica.volume_fala_db'), { id: 'audio/musica.volume_fala_db', caminho: 'som.musica.volume_fala_db', valor: -26, anterior: -22 });
    assert.deepEqual(r.avisos, []);
  });

  it('valor que quebra o estilo é ignorado com aviso (o resto vale)', () => {
    const r = aplicarAprendizado(base, { audio: { 'sfx.intensidade': 'barulhenta', 'musica.volume_fala_db': -80 }, legenda: { max_linhas: 2 }, visual: {} });
    assert.equal(r.estilo.som.sfx.intensidade, 'moderada');
    assert.equal(r.estilo.som.musica.volume_fala_db, -22);
    assert.equal(r.estilo.camera_e_legenda.legenda.max_linhas, 2);
    assert.deepEqual(r.avisos.map((a) => a.codigo), ['aprendizado-valor-invalido', 'aprendizado-valor-invalido']);
  });

  it('carregarEstiloEfetivo lê o arquivo; null ignora; arquivo ausente não muda nada', () => {
    const arq = join(tmp, 'efetivo.md');
    writeFileSync(arq, '## Audio\n- musica.volume_fala_db: -30\n');
    assert.equal(carregarEstiloEfetivo('dinamico-creator', { aprendizado: arq }).estilo.som.musica.volume_fala_db, -30);
    assert.equal(carregarEstiloEfetivo('dinamico-creator', { aprendizado: null }).estilo.som.musica.volume_fala_db, -22);
    assert.equal(carregarEstiloEfetivo('dinamico-creator', { aprendizado: join(tmp, 'nao-existe.md') }).estilo.som.musica.volume_fala_db, -22);
  });
});

describe('aprendizado.md: escrita', () => {
  it('gravar cria o arquivo com as 4 seções e troca a chave no lugar, mantendo a prosa', () => {
    let t = gravarAjusteTexto('', 'audio', 'musica.volume_fala_db', -26, 'a música tá alta (2026-12-05)');
    assert.match(t, /^# Aprendizado\n/);
    assert.match(t, /## Cortes\n\n## Audio\n\n- musica\.volume_fala_db: -26   # a música tá alta \(2026-12-05\)\n\n## Legenda\n\n## Visual\n$/);
    t = gravarAjusteTexto(EXEMPLO, 'audio', 'musica.volume_fala_db', -30);
    assert.equal((t.match(/musica\.volume_fala_db/g) ?? []).length, 1);
    assert.match(t, /- musica\.volume_fala_db: -30\n- sfx\.intensidade: sutil/);
    assert.match(t, /Texto livre do topo\.\n/);
    assert.match(t, /Prosa solta dentro da seção\./);
    t = gravarAjusteTexto(t, 'legenda', 'max_linhas', 1);
    assert.equal(lerAprendizadoTexto(t).estilo.legenda.max_linhas, 1);
    t = gravarAjusteTexto(t, 'cortes', 'remover_tropecos', false);
    assert.match(t, /- remover_tropecos: não/);
    assert.equal(lerAprendizadoTexto(t).cortes.remover_tropecos, false);
  });

  it('seção ausente é criada no fim; nota não duplica e não vira ajuste', () => {
    let t = gravarNotaTexto('# Aprendizado\n\n## Cortes\n- respiro_ms: 150\n', 'visual', 'Prefere cards a listas.');
    t = gravarNotaTexto(t, 'visual', 'Prefere cards a listas.');
    assert.equal((t.match(/Prefere cards/g) ?? []).length, 1);
    assert.match(t, /## Visual\n\n- Prefere cards a listas\.\n$/);
    t = gravarNotaTexto(t, 'visual', 'punch_in.ativo: nunca');
    const l = lerAprendizadoTexto(t);
    assert.deepEqual(l.estilo.visual, {});
    assert.equal(l.itens.filter((i) => i.tipo === 'nota').length, 2);
  });

  it('esquecer apaga só o item pedido (ajuste ou nota)', () => {
    let r = esquecerItemTexto(EXEMPLO, 'audio/musica.volume_fala_db');
    assert.equal(r.removido?.chave, 'musica.volume_fala_db');
    assert.doesNotMatch(r.texto, /volume_fala_db/);
    assert.match(r.texto, /sfx\.intensidade: sutil/);
    r = esquecerItemTexto(r.texto, 'visual/nota-1');
    assert.doesNotMatch(r.texto, /texto atrás/);
    assert.match(r.texto, /punch_in\.ativo: não/);
    assert.equal(esquecerItemTexto(r.texto, 'audio/nao-existe').removido, null);
  });
});

describe('aprendizado (CLI)', () => {
  const pasta = join(tmp, 'cli');
  mkdirSync(pasta, { recursive: true });
  const arq = join(pasta, 'aprendizado.md');

  it('gravar --delta parte do valor do estilo e depois do próprio aprendizado', () => {
    let r = cli(['aprendizado', 'gravar', '--secao', 'audio', '--chave', 'musica.volume_fala_db', '--delta', '-4', '--motivo', 'a música tá alta'], pasta);
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    assert.equal(r.env.dados!.anterior, -22);
    assert.equal(r.env.dados!.valor, -26);
    assert.equal(r.env.dados!.efetivo, -26);
    r = cli(['aprendizado', 'gravar', '--secao', 'audio', '--chave', 'musica.volume_fala_db', '--delta', '-2'], pasta);
    assert.equal(r.env.dados!.valor, -28);
    assert.match(readFileSync(arq, 'utf8'), /## Audio\n\n- musica\.volume_fala_db: -28   # \(\d{4}-\d\d-\d\d\)\n/);
  });

  it('valor inválido não grava nada', () => {
    const antes = readFileSync(arq, 'utf8');
    for (const [args, codigo] of [
      [['--secao', 'audio', '--chave', 'musica.volume_fala_db', '--valor', '-90'], 'valor-invalido'],
      [['--secao', 'audio', '--chave', 'sfx.intensidade', '--valor', 'barulhenta'], 'valor-invalido'],
      [['--secao', 'cortes', '--chave', 'silencio_min_ms', '--valor', '50'], 'valor-invalido'],
      [['--secao', 'audio', '--chave', 'volume_total', '--valor', '3'], 'chave-desconhecida'],
      [['--secao', 'som', '--chave', 'x', '--valor', '1'], 'secao-invalida'],
      [['--secao', 'audio', '--chave', 'sfx.intensidade', '--delta', '1'], 'delta-invalido'],
    ] as const) {
      const r = cli(['aprendizado', 'gravar', ...args], pasta);
      assert.equal(r.env.ok, false, args.join(' '));
      assert.equal(r.env.erros[0]!.codigo, codigo, args.join(' '));
    }
    assert.equal(readFileSync(arq, 'utf8'), antes);
  });

  it('listar mostra ids e valores efetivos; esquecer volta ao estilo', () => {
    assert.equal(cli(['aprendizado', 'gravar', '--secao', 'visual', '--nota', 'Não usar texto atrás da pessoa.'], pasta).env.ok, true);
    assert.equal(cli(['aprendizado', 'gravar', '--secao', 'cortes', '--chave', 'silencio_min_ms', '--valor', '600'], pasta).env.ok, true);
    let l = cli(['aprendizado', 'listar'], pasta);
    assert.deepEqual(l.env.dados!.itens.map((i: { id: string }) => i.id), ['cortes/silencio_min_ms', 'audio/musica.volume_fala_db', 'visual/nota-1']);
    assert.equal(l.env.dados!.efetivos['audio/musica.volume_fala_db'], -28);
    assert.equal(l.env.dados!.efetivos['audio/musica.volume_pausa_db'], -12);
    assert.equal(l.env.dados!.efetivos['cortes/silencio_min_ms'], 600);
    const e = cli(['aprendizado', 'esquecer', 'audio/musica.volume_fala_db'], pasta);
    assert.equal(e.env.ok, true);
    l = cli(['aprendizado', 'listar'], pasta);
    assert.equal(l.env.dados!.efetivos['audio/musica.volume_fala_db'], -22);
    assert.equal(cli(['aprendizado', 'esquecer', 'visual/nota-1'], pasta).env.ok, true);
    const nao = cli(['aprendizado', 'esquecer', 'visual/nota-9'], pasta);
    assert.equal(nao.env.erros[0]!.codigo, 'item-inexistente');
    assert.match(readFileSync(arq, 'utf8'), /silencio_min_ms: 600/);
  });
});

// ------------------------------------------------------------------ transcrição

function transcricao(textos: string[]): TranscricaoClipe {
  return {
    versao: 1,
    clipe: 'clipe-01',
    idioma: 'pt',
    duracaoS: textos.length,
    modelo: 'teste',
    realinhado: false,
    realinhamento: null,
    limiarBaixaConfianca: 0.5,
    palavras: textos.map((texto, i) => ({ texto, inicio: i, fim: i + 0.8, confianca: nucleo(texto) === 'ea' ? 0.3 : 0.9, segmento: 0, ...(nucleo(texto) === 'ea' ? { baixaConfianca: true as const } : {}) })),
    segmentos: [{ inicio: 0, fim: textos.length, texto: textos.join(' '), palavras: [0, textos.length - 1] }],
    silencios: [],
    ruido: { pisoDb: -70, limiarDb: -58 },
    geradoEm: '2026-12-05T10:00:00.000Z',
  } as TranscricaoClipe;
}

describe('revisão da transcrição', () => {
  const T = transcricao(['E', 'hoje,', 'a', 'EA', 'faz.', 'O', 'seu', 'JPT', 'ou', 'o', 'Cloud', 'Code,', 'a', 'EA.']);

  it('nucleo e trocarNucleo mantêm a pontuação das pontas', () => {
    assert.equal(nucleo('"EA,"'), 'ea');
    assert.equal(trocarNucleo('EA.', 'IA'), 'IA.');
    assert.equal(trocarNucleo('(Cloud', 'Claude'), '(Claude');
  });

  it('corrige palavras inteiras, todas as ocorrências, sem mudar tempos', () => {
    const r = corrigirTranscricao(T, [{ de: 'EA', para: 'IA' }, { de: 'jpt', para: 'GPT' }, { de: 'Cloud Code', para: 'Claude Code' }, { de: 'GEMINI', para: 'Gemini' }]);
    assert.deepEqual(r.transcricao.palavras.map((p) => p.texto), ['E', 'hoje,', 'a', 'IA', 'faz.', 'O', 'seu', 'GPT', 'ou', 'o', 'Claude', 'Code,', 'a', 'IA.']);
    assert.deepEqual(r.transcricao.palavras.map((p) => [p.inicio, p.fim]), T.palavras.map((p) => [p.inicio, p.fim]));
    assert.equal(r.transcricao.palavras[3]!.textoWhisper, 'EA');
    assert.equal(r.transcricao.palavras[11]!.textoWhisper, undefined, '"Code," não mudou');
    assert.deepEqual(r.ocorrencias, [2, 1, 1, 0]);
    assert.deepEqual(r.semEfeito.map((c) => c.de), ['GEMINI']);
    assert.equal(r.transcricao.segmentos[0]!.texto, 'E hoje, a IA faz. O seu GPT ou o Claude Code, a IA.');
    assert.equal(T.palavras[3]!.texto, 'EA', 'a original mudou');
    assert.throws(() => corrigirTranscricao(T, [{ de: 'Cloud Code', para: 'Claude' }]), /mesmo número de palavras/);
  });

  it('a pontuação das pontas do --de e do --para não duplica (T24: "Pinheiros..")', () => {
    assert.equal(trocarNucleo('pinheiros.', 'Pinheiros.'), 'Pinheiros.');
    assert.equal(trocarNucleo('pinheiros', 'Pinheiros.'), 'Pinheiros');
    assert.equal(trocarNucleo('"EA,"', '"IA"'), '"IA,"');
    assert.equal(trocarNucleo('2.0', '3.0'), '3.0', 'pontuação do meio fica');
    const P = transcricao(['Moro', 'em', 'pinheiros.', 'E', 'pinheiros,', 'é', 'bom']);
    const r = corrigirTranscricao(P, [{ de: 'pinheiros.', para: 'Pinheiros.' }]);
    assert.deepEqual(r.transcricao.palavras.map((p) => p.texto), ['Moro', 'em', 'Pinheiros.', 'E', 'Pinheiros,', 'é', 'bom']);
    assert.deepEqual(r.ocorrencias, [2]);
    const i = corrigirTranscricao(P, [{ indice: 2, de: 'pinheiros.', para: 'Pinheiros!' }]);
    assert.equal(i.transcricao.palavras[2]!.texto, 'Pinheiros.');
  });

  it('com --indice troca só aquela palavra', () => {
    const r = corrigirTranscricao(T, [{ indice: 13, para: 'IA' }]);
    assert.equal(r.transcricao.palavras[3]!.texto, 'EA');
    assert.equal(r.transcricao.palavras[13]!.texto, 'IA.');
    assert.equal(corrigirTranscricao(T, [{ indice: 13, de: 'faz', para: 'IA' }]).semEfeito.length, 1);
  });

  it('dúvidas: palavras de baixa confiança com contexto', () => {
    const d = duvidasDaTranscricao(T);
    assert.deepEqual(d.map((x) => x.indice), [3, 13]);
    assert.equal(d[0]!.contexto, 'E hoje, a [EA] faz. O seu JPT');
  });

  it('CLI: revisar e corrigir num projeto; a timeline fica desatualizada', () => {
    const pasta = join(tmp, 'transcricao');
    const p = join(pasta, 'projetos', '2026-12-05-teste');
    mkdirSync(join(p, 'transcricoes'), { recursive: true });
    writeFileSync(join(p, 'projeto.json'), JSON.stringify({ versao: 1, nome: 'teste', slug: 'teste', pasta: '2026-12-05-teste', clipes: [{ id: 'clipe-01', ordem: 1, transcricao: { estado: 'pronto', caminho: 'transcricoes/clipe-01.json' } }] }));
    writeFileSync(join(p, 'transcricoes', 'clipe-01.json'), JSON.stringify(T));
    writeFileSync(join(p, 'transcricao.json'), JSON.stringify({ versao: 1, projeto: '2026-12-05-teste', clipes: [{ clipe: 'clipe-01', texto: 'velho' }] }));
    writeFileSync(join(p, 'timeline.json'), '{}');
    const rev = cli(['transcricao', 'revisar', '--projeto', '2026-12-05-teste'], pasta);
    assert.equal(rev.env.ok, true, JSON.stringify(rev.env.erros));
    assert.equal(rev.env.dados!.clipes[0].duvidas.length, 2);
    const arq = join(pasta, 'correcoes.json');
    writeFileSync(arq, JSON.stringify([{ de: 'EA', para: 'IA' }, { de: 'Cloud', para: 'Claude' }, { de: 'xyz', para: 'abc' }]));
    const r = cli(['transcricao', 'corrigir', '--projeto', '2026-12-05-teste', '--arquivo', arq], pasta);
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    assert.equal(r.env.dados!.alteracoes.length, 3);
    assert.deepEqual(r.env.avisos.map((a) => a.codigo).sort(), ['correcao-sem-efeito', 'timeline-desatualizada']);
    const salvo = JSON.parse(readFileSync(join(p, 'transcricoes', 'clipe-01.json'), 'utf8')) as TranscricaoClipe & { corrigidoEm: string };
    assert.equal(salvo.geradoEm, T.geradoEm, 'geradoEm mudou (os cortes ficariam desatualizados)');
    assert.ok(salvo.corrigidoEm);
    assert.match(JSON.parse(readFileSync(join(p, 'transcricao.json'), 'utf8')).clipes[0].texto, /a IA faz\. O seu JPT ou o Claude/);
    const u = cli(['transcricao', 'corrigir', '--projeto', '2026-12-05-teste', '--de', 'JPT', '--para', 'GPT'], pasta);
    assert.equal(u.env.dados!.alteracoes[0].para, 'GPT');
    const e = cli(['transcricao', 'corrigir', '--projeto', '2026-12-05-teste', '--de', 'EA'], pasta);
    assert.equal(e.env.erros[0]!.codigo, 'argumento-ausente');
    assert.equal(e.codigo, 2);
  });
});
