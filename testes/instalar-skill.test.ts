// T21: skill seueditor-instalar (frontmatter e comandos citados), perfil da
// marca (salvar/validar), prévia da marca e autoteste.
//
// SEGURANÇA: SEUEDITOR_PASTA aponta para uma pasta temporária; nada é escrito
// em ~/Documents nem nas pastas dos hosts. As partes com motor usam o motor de
// desenvolvimento (testes/saidas/.motor) e são puladas se ele não existir.
// Evidências (saída do autoteste e PNG da prévia) vão para testes/saidas/t21/.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Comando, Envelope } from '../pacote/scripts/cli.ts';
import { comandos } from '../pacote/scripts/comandos/index.ts';
import type { ResultadoAutoteste } from '../pacote/scripts/autoteste.ts';
import { montarTextoPerfil } from '../pacote/scripts/marca.ts';
import { binarioDisponivel } from '../pacote/scripts/motor.ts';
import { analisarPerfil } from '../pacote/scripts/perfil.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const SKILL = join(RAIZ, 'pacote', 'skills', 'seueditor-instalar');
const MARCA_TESTE = join(RAIZ, 'ferramentas', 'vitrine', 'marca-teste');
const EVIDENCIAS = join(RAIZ, 'testes', 'saidas', 't21');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
const motor = process.env.SEUEDITOR_MOTOR?.trim() || MOTOR_DEV;
const comMotor = binarioDisponivel('ffmpeg', { SEUEDITOR_MOTOR: motor }) && binarioDisponivel('chrome', { SEUEDITOR_MOTOR: motor });
const semMotor = comMotor ? false : 'sem o motor de desenvolvimento (testes/saidas/.motor)';

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-t21-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

function cli(args: string[], env: Record<string, string>): { codigo: number | null; env: Envelope<Record<string, unknown>>; stderr: string } {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...process.env, SEUEDITOR_MOTOR: motor, HOME: join(tmp, 'home'), ...env },
    timeout: 600_000,
  });
  return { codigo: r.status, env: JSON.parse(r.stdout.trim().split('\n').at(-1)!), stderr: r.stderr };
}

/** Largura e altura de um PNG (IHDR). */
function dimensoesPng(arquivo: string): { largura: number; altura: number } {
  const b = readFileSync(arquivo);
  assert.equal(b.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', 'não é PNG');
  return { largura: b.readUInt32BE(16), altura: b.readUInt32BE(20) };
}

// ------------------------------------------------------------ skill

describe('skill seueditor-instalar', () => {
  const texto = readFileSync(join(SKILL, 'SKILL.md'), 'utf8');
  const m = /^---\n([\s\S]*?)\n---\n/.exec(texto);

  it('frontmatter válido nos 3 hosts: só name e description, name igual à pasta', () => {
    assert.ok(m, 'SKILL.md sem frontmatter');
    const campos = Object.fromEntries(
      m[1]!.split('\n').map((l) => {
        const i = l.indexOf(':');
        assert.ok(i > 0, `linha inválida no frontmatter: ${l}`);
        return [l.slice(0, i).trim(), l.slice(i + 1).trim()];
      }),
    );
    assert.deepEqual(Object.keys(campos).sort(), ['description', 'name']);
    // Agent Skills (Codex): 1–64 caracteres, a-z, 0-9 e hífen, sem hífen nas pontas nem duplo, igual à pasta.
    assert.match(campos.name!, /^[a-z0-9]+(-[a-z0-9]+)*$/);
    assert.ok(campos.name!.length <= 64);
    assert.equal(campos.name, 'seueditor-instalar');
    // Claude: name sem "claude"/"anthropic"; description sem tags XML.
    assert.doesNotMatch(campos.name!, /claude|anthropic/);
    const d = campos.description!;
    assert.ok(d.length >= 20 && d.length <= 1024, `description com ${d.length} caracteres`);
    assert.doesNotMatch(d, /[<>]/);
    assert.doesNotMatch(d, /^["'|>]/, 'description em uma linha simples, sem aspas nem bloco YAML');
  });

  it('as referências citadas existem', () => {
    const citadas = [...texto.matchAll(/references\/([a-z0-9-]+\.md)/g)].map((x) => x[1]!);
    assert.ok(citadas.length >= 5);
    for (const r of new Set(citadas)) assert.ok(existsSync(join(SKILL, 'references', r)), r);
    const existentes = readdirSync(join(SKILL, 'references'));
    for (const r of ['instalacao-e-retomada.md', 'autoteste.md', 'entrevista-da-marca.md', 'escolha-do-estilo.md', 'atualizar.md']) {
      assert.ok(existentes.includes(r), r);
    }
  });

  it('todo `"$CLI" <comando>` citado existe na CLI, com as opções usadas', () => {
    const arquivos = [join(SKILL, 'SKILL.md'), ...readdirSync(join(SKILL, 'references')).map((f) => join(SKILL, 'references', f))];
    let vistos = 0;
    for (const arq of arquivos) {
      for (const linha of readFileSync(arq, 'utf8').split('\n')) {
        for (const x of linha.matchAll(/"\$CLI" ([^`\n|]+)/g)) {
          const tokens = x[1]!.trim().split(/\s+/);
          if (tokens[0]!.startsWith('<')) continue; // `"$CLI" <comando> --json`, a forma geral
          let lista: Comando[] = comandos;
          let atual: Comando | undefined;
          for (const t of tokens) {
            const c = lista.find((y) => y.nome === t);
            if (!c) break;
            atual = c;
            lista = c.subcomandos ?? [];
          }
          assert.ok(atual?.executar, `${arq}: comando inexistente em "${x[0]}"`);
          for (const op of tokens.filter((t) => t.startsWith('--')).map((t) => t.slice(2))) {
            if (op === 'json' || op === 'help') continue;
            assert.ok(atual!.opcoes?.some((o) => o.nome === op), `${arq}: opção --${op} não existe em "${x[0]}"`);
          }
          vistos++;
        }
      }
    }
    assert.ok(vistos >= 15, `só ${vistos} comandos citados`);
  });
});

// ------------------------------------------------------------ perfil

describe('perfil salvar / validar', () => {
  const pasta = join(tmp, 'perfil');
  const env = { SEUEDITOR_PASTA: pasta };
  const perfil = join(pasta, 'perfil.md');

  it('a entrevista gera um perfil.md que valida, com o logo copiado para marca/', () => {
    let r = cli(['perfil', 'salvar', '--nome', 'Lab Teste', '--arroba', 'labteste', '--nicho', 'ciência para curiosos'], env);
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    assert.equal(r.env.dados!.criado, true);
    r = cli(['perfil', 'salvar', '--logo', join(MARCA_TESTE, 'logo.svg'), '--cor-acento', '#22d3ee', '--cor-acento-2', '#A78BFA', '--cor-fundo', '#0B1B3A'], env);
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    r = cli(['perfil', 'salvar', '--fonte-display', 'Poppins (800, 900)', '--estilo', 'dinamico-creator'], env);
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    assert.ok(existsSync(join(pasta, 'marca', 'logo.svg')));

    const v = cli(['perfil', 'validar'], env);
    assert.equal(v.env.ok, true, JSON.stringify(v.env.erros));
    const d = v.env.dados as { valido: boolean; faltando: string[]; marca: Record<string, unknown> };
    assert.equal(d.valido, true);
    assert.deepEqual(d.faltando, []);
    assert.equal(d.marca.arroba, '@labteste');
    assert.equal(d.marca.estilo, 'dinamico-creator');
    assert.deepEqual(d.marca.cores, { acento: '#22D3EE', acento_2: '#A78BFA', fundo: '#0B1B3A' });
    assert.equal(d.marca.logo, join(pasta, 'marca', 'logo.svg'));
    const md = readFileSync(perfil, 'utf8');
    assert.match(md, /## Marca\n\n- nome: Lab Teste\n- arroba: @labteste\n- nicho: ciência para curiosos\n- logo: marca\/logo\.svg\n- estilo: dinamico-creator\n- cor_fundo:/);
  });

  it('atualizar a marca muda só a chave pedida e mantém as notas', () => {
    writeFileSync(perfil, readFileSync(perfil, 'utf8').replace('## Notas\n', '## Notas\n\nTom de voz leve.\n'));
    const r = cli(['perfil', 'salvar', '--cor-acento', '#FF5A36'], env);
    assert.equal(r.env.ok, true);
    assert.equal(r.env.dados!.criado, false);
    const md = readFileSync(perfil, 'utf8');
    assert.match(md, /- cor_acento: #FF5A36/);
    assert.match(md, /- nome: Lab Teste/);
    assert.match(md, /Tom de voz leve\./);
    assert.equal((md.match(/cor_acento:/g) ?? []).length, 1);
  });

  it('valor inválido não estraga o perfil existente', () => {
    const antes = readFileSync(perfil, 'utf8');
    for (const [args, codigo] of [
      [['--cor-acento', 'laranja'], 'perfil-invalido'],
      [['--fonte-display', 'Comic Sans!'], 'perfil-invalido'],
      [['--estilo', 'nao-existe'], 'estilo-inexistente'],
      [['--logo', join(tmp, 'nao-existe.png')], 'logo-inexistente'],
      [['--logo', join(MARCA_TESTE, 'perfil.md')], 'logo-formato'],
    ] as const) {
      const r = cli(['perfil', 'salvar', ...args], env);
      assert.equal(r.env.ok, false, args.join(' '));
      assert.equal(r.env.erros[0]?.codigo, codigo, args.join(' '));
    }
    assert.equal(readFileSync(perfil, 'utf8'), antes);
  });

  it('remover apaga a chave; sem dados é erro de uso', () => {
    let r = cli(['perfil', 'salvar', '--remover', 'cor_acento_2'], env);
    assert.equal(r.env.ok, true);
    assert.doesNotMatch(readFileSync(perfil, 'utf8'), /cor_acento_2/);
    r = cli(['perfil', 'salvar'], env);
    assert.equal(r.env.erros[0]?.codigo, 'nada-a-gravar');
    assert.equal(r.codigo, 2);
  });

  it('perfil validar sem perfil explica o que fazer', () => {
    const r = cli(['perfil', 'validar'], { SEUEDITOR_PASTA: join(tmp, 'vazia') });
    assert.equal(r.env.erros[0]?.codigo, 'perfil-inexistente');
    assert.match(r.env.erros[0]?.dica ?? '', /perfil salvar/);
  });

  it('montarTextoPerfil acrescenta a seção Marca num perfil antigo sem ela', () => {
    const novo = montarTextoPerfil('# Perfil\n\nAnotações minhas.\n', { nome: 'X' });
    assert.match(novo, /Anotações minhas\.\n\n## Marca\n\n- nome: X\n$/);
    assert.equal(analisarPerfil(novo).marca.nome, 'X');
  });

  it('estilo listar mostra o Dinâmico / Creator', () => {
    const r = cli(['estilo', 'listar'], env);
    const estilos = r.env.dados!.estilos as { id: string; nome: string; valido: boolean }[];
    assert.ok(estilos.some((e) => e.id === 'dinamico-creator' && e.valido && e.nome === 'Dinâmico / Creator'));
  });
});

// ------------------------------------------------------------ prévia

describe('marca previa', { skip: semMotor }, () => {
  it('gera o PNG 1080×1920 da marca de teste', () => {
    const saida = join(EVIDENCIAS, 'marca-previa-teste.png');
    mkdirSync(EVIDENCIAS, { recursive: true });
    rmSync(saida, { force: true });
    const r = cli(['marca', 'previa', '--perfil', join(MARCA_TESTE, 'perfil.md'), '--saida', saida], { SEUEDITOR_PASTA: join(tmp, 'previa') });
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    assert.equal(r.env.dados!.arquivo, saida);
    assert.deepEqual(r.env.dados!.blocos, ['gancho-cinetico', 'cta-arroba']);
    assert.deepEqual(dimensoesPng(saida), { largura: 1080, altura: 1920 });
    writeFileSync(join(EVIDENCIAS, 'marca-previa.json'), JSON.stringify(r.env, null, 2) + '\n');
  });

  it('sem perfil, usa o estilo puro; perfil com fonte fora do cache explica o que rodar', () => {
    const pasta = join(tmp, 'previa-fonte');
    mkdirSync(pasta, { recursive: true });
    const r = cli(['marca', 'previa', '--sem-perfil', '--saida', join(pasta, 'puro.png')], { SEUEDITOR_PASTA: pasta });
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros));
    assert.equal(r.env.dados!.perfil, null);
    writeFileSync(join(pasta, 'perfil.md'), '## Marca\n- fonte_display: Fonte Que Nao Existe\n');
    const f = cli(['marca', 'previa'], { SEUEDITOR_PASTA: pasta });
    assert.equal(f.env.erros[0]?.codigo, 'fontes-ausentes');
    assert.match(f.env.erros[0]?.dica ?? '', /estilo fontes/);
  });
});

// ------------------------------------------------------------ autoteste

describe('autoteste', { skip: semMotor }, () => {
  it('termina verde nos passos disponíveis, mede cada um e limpa a pasta', () => {
    const pasta = join(tmp, 'autoteste');
    mkdirSync(pasta, { recursive: true });
    writeFileSync(join(pasta, 'perfil.md'), '## Marca\n- cor_acento: nao-e-cor\n'); // perfil do usuário quebrado: o autoteste não o lê
    const r = cli(['autoteste'], { SEUEDITOR_PASTA: pasta });
    mkdirSync(EVIDENCIAS, { recursive: true });
    writeFileSync(join(EVIDENCIAS, 'autoteste.json'), JSON.stringify(r.env, null, 2) + '\n');
    writeFileSync(join(EVIDENCIAS, 'autoteste-progresso.txt'), r.stderr);
    assert.equal(r.env.ok, true, JSON.stringify(r.env.erros) + r.stderr.slice(-2000));
    assert.equal(r.codigo, 0);
    const d = r.env.dados as unknown as ResultadoAutoteste;
    assert.equal(d.ok, true);
    assert.deepEqual(
      d.passos.map((p) => p.nome),
      ['motor', 'amostra', 'receber', 'normalizar', 'transcrever', 'cortes', 'rastrear', 'compor', 'mixar', 'renderizar', 'conferir', 'qa'],
    );
    for (const p of d.passos) {
      assert.equal(p.estado, 'ok', `${p.nome}: ${p.erro}`);
      assert.equal(p.ok, true);
      assert.equal(typeof p.tempoS, 'number');
    }
    // T18: o QA está ligado; nenhum passo fica indisponível.
    assert.ok(r.env.avisos.every((a) => a.codigo !== 'passos-indisponiveis'), JSON.stringify(r.env.avisos));
    const qa = d.passos.find((p) => p.nome === 'qa')!.detalhes as { resumo: { porCategoria: Record<string, { falhas: number }> } };
    assert.equal(qa.resumo.porCategoria.audio!.falhas, 0, JSON.stringify(qa.resumo));
    // Com a mixagem (T17), o render usa o audio-final.wav e o conferir cobra o loudness.
    assert.equal((d.passos.find((p) => p.nome === 'renderizar')!.detalhes as { audio: string }).audio, 'audio-final');
    const conferido = d.passos.find((p) => p.nome === 'conferir')!.detalhes as { loudness: { lufs: number; picoDbtp: number }; naoConferido: string[] };
    assert.ok(Math.abs(conferido.loudness.lufs + 14) <= 1 && conferido.loudness.picoDbtp < -1, JSON.stringify(conferido.loudness));
    assert.ok(conferido.naoConferido.every((x) => !/loudness/.test(x)), JSON.stringify(conferido.naoConferido));
    assert.equal(existsSync(d.pasta), false, 'a pasta temporária ficou');
    assert.equal(existsSync(join(pasta, '.autoteste')), false);
    assert.equal(existsSync(join(pasta, 'projetos')), false, 'o autoteste escreveu na pasta de trabalho de verdade');
    assert.equal(readFileSync(join(pasta, 'perfil.md'), 'utf8'), '## Marca\n- cor_acento: nao-e-cor\n');
  });

  it('com o motor incompleto, falha no primeiro passo, pula o resto e diz o que fazer', () => {
    const pasta = join(tmp, 'autoteste-sem-motor');
    const falso = join(tmp, 'motor-vazio');
    mkdirSync(falso, { recursive: true });
    const r = cli(['autoteste'], { SEUEDITOR_PASTA: pasta, SEUEDITOR_MOTOR: falso });
    assert.equal(r.codigo, 1);
    assert.equal(r.env.ok, false);
    assert.equal(r.env.erros[0]?.codigo, 'autoteste-falhou');
    assert.match(r.env.erros[0]?.dica ?? '', /Retome a instalação do motor/);
    const d = r.env.dados as unknown as ResultadoAutoteste;
    assert.equal(d.passos[0]!.estado, 'falhou');
    assert.equal(d.passos[0]!.codigo, 'motor-incompleto');
    assert.ok(d.passos.slice(1).every((p) => p.estado === 'pulado' || p.estado === 'indisponivel'));
    mkdirSync(EVIDENCIAS, { recursive: true });
    writeFileSync(join(EVIDENCIAS, 'autoteste-motor-incompleto.json'), JSON.stringify(r.env, null, 2) + '\n');
  });
});
