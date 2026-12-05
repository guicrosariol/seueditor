import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import {
  arquivoCatalogo,
  arquivoCatalogoExemplo,
  CAMADAS_MOTION,
  CLIMAS,
  esquemaCatalogo,
  FAMILIAS_SFX,
  FUNCOES_MOTION,
  lerCatalogo,
  PASTA_MOTION,
  PASTA_SOM,
  TIPOS_PARAMETRO,
  tokensDoEstilo,
  validarCatalogoMotion,
  validarCatalogoSom,
  validarFaixa,
  ZONAS_9_16,
  type CatalogoMotion,
  type CatalogoSom,
} from '../pacote/scripts/catalogo.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import type { Esquema, Problema } from '../pacote/scripts/esquema.ts';
import { PASTA_ESTILOS_BASE, type Estilo } from '../pacote/scripts/estilo.ts';

const CLI = fileURLToPath(new URL('../pacote/scripts/seueditor.ts', import.meta.url));
const temp = mkdtempSync(join(tmpdir(), 'seueditor-catalogo-'));
after(() => rmSync(temp, { recursive: true, force: true }));

const lerJson = <T>(caminho: string): T => JSON.parse(readFileSync(caminho, 'utf8')) as T;
const motionEx = () => lerJson<CatalogoMotion>(arquivoCatalogoExemplo('motion'));
const somEx = () => lerJson<CatalogoSom>(arquivoCatalogoExemplo('som'));
const validarMotion = (c: unknown) => validarCatalogoMotion(c, { pasta: PASTA_MOTION });
const validarSom = (c: unknown) => validarCatalogoSom(c, { pasta: PASTA_SOM });

function rodar(args: string[]) {
  const r = spawnSync(process.execPath, [CLI, ...args], {
    encoding: 'utf8',
    env: { ...process.env, SEUEDITOR_PASTA: join(temp, 'pasta'), SEUEDITOR_MOTOR: join(temp, 'motor') },
  });
  return { codigo: r.status, stdout: r.stdout, stderr: r.stderr };
}

/** Confere que há um problema no `caminho` (e, se dado, com o código e um trecho da mensagem). */
function temProblema(problemas: Problema[], caminho: string, codigo?: string, trecho?: string | RegExp): Problema {
  const p = problemas.find((x) => x.caminho === caminho && (codigo === undefined || x.codigo === codigo));
  assert.ok(p, `esperava problema em "${caminho}"${codigo ? ` (${codigo})` : ''}; vieram:\n${JSON.stringify(problemas, null, 2)}`);
  if (trecho !== undefined) {
    if (typeof trecho === 'string') assert.ok(p.mensagem.includes(trecho), `mensagem sem "${trecho}": ${p.mensagem}`);
    else assert.match(p.mensagem, trecho);
  }
  return p;
}

function enumDe(tipo: 'motion' | 'som', def: string): unknown[] {
  return ((esquemaCatalogo(tipo).$defs as Record<string, Esquema>)[def]!.enum ?? []) as unknown[];
}

// ---------------------------------------------------------------- vocabulários

describe('vocabulários controlados', () => {
  it('as listas do código são as mesmas dos schemas', () => {
    assert.deepEqual(enumDe('motion', 'funcao'), [...FUNCOES_MOTION]);
    assert.deepEqual(enumDe('motion', 'zona'), [...ZONAS_9_16]);
    assert.deepEqual(enumDe('motion', 'familia_sfx'), [...FAMILIAS_SFX]);
    assert.deepEqual(enumDe('som', 'familia_sfx'), [...FAMILIAS_SFX]);
    assert.deepEqual(enumDe('som', 'clima'), [...CLIMAS]);
    const bloco = (esquemaCatalogo('motion').$defs as Record<string, Esquema>).bloco!;
    assert.deepEqual(bloco.properties!.camada!.enum, [...CAMADAS_MOTION]);
    const parametro = (esquemaCatalogo('motion').$defs as Record<string, Esquema>).parametro!;
    assert.deepEqual(parametro.properties!.tipo!.enum, [...TIPOS_PARAMETRO]);
  });

  it('o estilo Dinâmico/Creator só usa famílias de SFX e climas do vocabulário', () => {
    const e = lerJson<Estilo>(join(PASTA_ESTILOS_BASE, 'dinamico-creator.json'));
    for (const f of e.som.sfx.familias) assert.ok((FAMILIAS_SFX as readonly string[]).includes(f), f);
    for (const c of e.som.musica.climas) assert.ok((CLIMAS as readonly string[]).includes(c), c);
  });

  it('os tokens vêm de TOKENS.md', () => {
    const tokens = tokensDoEstilo();
    assert.ok(tokens.length >= 80);
    assert.ok(tokens.includes('--cor-acento'));
    assert.ok(tokens.includes('--legenda-linha-base'));
  });

  it('CONTRATO.md e CATALOGO.md citam cada item dos vocabulários', () => {
    const contrato = readFileSync(join(PASTA_MOTION, 'CONTRATO.md'), 'utf8');
    const catalogo = readFileSync(join(PASTA_SOM, 'CATALOGO.md'), 'utf8');
    for (const v of [...FUNCOES_MOTION, ...ZONAS_9_16, ...FAMILIAS_SFX]) assert.ok(contrato.includes(`\`${v}\``), `CONTRATO.md sem ${v}`);
    for (const v of [...CLIMAS, ...FAMILIAS_SFX]) assert.ok(catalogo.includes(`\`${v}\``), `CATALOGO.md sem ${v}`);
  });
});

// ---------------------------------------------------------------- motion

describe('catálogo de motion', () => {
  it('o catálogo do pacote e o exemplo são válidos', () => {
    assert.deepEqual(validarMotion(lerJson(arquivoCatalogo('motion'))), []);
    assert.deepEqual(validarMotion(motionEx()), []);
    const c = lerCatalogo('motion', arquivoCatalogoExemplo('motion')) as CatalogoMotion;
    assert.equal(c.exemplo, true);
    assert.equal(c.blocos[0]!.id, 'exemplo-destaque');
  });

  it('cobra cada campo obrigatório do bloco com mensagem clara', () => {
    const bloco = (esquemaCatalogo('motion').$defs as Record<string, Esquema>).bloco!;
    assert.ok(bloco.required!.length >= 14);
    for (const campo of bloco.required!) {
      const c = motionEx();
      delete (c.blocos[0] as Record<string, unknown>)[campo];
      const problemas = validarMotion(c);
      temProblema(problemas, `blocos[0].${campo}`, 'obrigatorio', `Falta o campo obrigatório \`blocos[0].${campo}\`.`);
    }
  });

  it('rejeita campo desconhecido e valor fora do vocabulário', () => {
    const c = motionEx();
    (c.blocos[0] as Record<string, unknown>).cor = 'azul';
    c.blocos[0]!.funcao = 'meme' as never;
    c.blocos[0]!.zona_padrao = 'rodape' as never;
    const problemas = validarMotion(c);
    temProblema(problemas, 'blocos[0].cor', 'desconhecido');
    temProblema(problemas, 'blocos[0].funcao', 'valor', '"enfase_palavra"');
    temProblema(problemas, 'blocos[0].zona_padrao', 'valor', '"acima-da-legenda"');
  });

  it('id duplicado', () => {
    const c = motionEx();
    c.blocos.push(structuredClone(c.blocos[0]!));
    temProblema(validarMotion(c), 'blocos[1].id', 'repetido', 'já usado em `blocos[0]`');
  });

  it('sfx fora da duração máxima', () => {
    const c = motionEx();
    c.blocos[0]!.sfx[1]!.t = 2.5;
    temProblema(validarMotion(c), 'blocos[0].sfx[1].t', 'intervalo', 'dura no máximo 2 s');
  });

  it('família de SFX desconhecida', () => {
    const c = motionEx();
    c.blocos[0]!.sfx[0]!.familia = 'buzina' as never;
    temProblema(validarMotion(c), 'blocos[0].sfx[0].familia', 'valor', '"whoosh-curto"');
  });

  it('token que não existe em TOKENS.md', () => {
    const c = motionEx();
    c.blocos[0]!.tokens_consumidos.push('--cor-acentuada');
    temProblema(validarMotion(c), 'blocos[0].tokens_consumidos[18]', 'referencia', 'não existe em estilos/TOKENS.md');
  });

  it('duração mínima maior que a máxima, formato sem 9:16 e zona incoerente com a camada', () => {
    const c = motionEx();
    c.blocos[0]!.duracao_recomendada_s = [3, 2];
    c.blocos[0]!.formatos = ['16:9'];
    c.blocos[0]!.camada = 'tela_cheia';
    const problemas = validarMotion(c);
    temProblema(problemas, 'blocos[0].duracao_recomendada_s', 'intervalo', 'maior que o máximo');
    temProblema(problemas, 'blocos[0].formatos', 'valor', '"9:16"');
    temProblema(problemas, 'blocos[0].zona_padrao', 'valor', '"tela-cheia"');
  });

  it('zona ancorada ao rosto exige rastreamento de rosto; registry exige o item', () => {
    const c = motionEx();
    c.blocos[0]!.zona_padrao = 'ancorado-rosto';
    c.blocos[0]!.origem = { tipo: 'hyperframes-registry', item: null, licenca: 'Apache-2.0' };
    const problemas = validarMotion(c);
    temProblema(problemas, 'blocos[0].usa_rastreamento', 'valor', '"rosto"');
    temProblema(problemas, 'blocos[0].origem.item', 'obrigatorio');
  });

  it('parâmetros: limites por tipo, exemplo dentro do limite, nomes reservados', () => {
    const c = motionEx();
    const p = c.blocos[0]!.parametros;
    delete p.texto!.max_chars;
    p.rotulo!.exemplo = 'um rótulo comprido demais para caber aqui';
    p.lista = { tipo: 'string_list', obrigatorio: true, max_chars: 10, exemplo: ['a'] };
    p.estilo = { tipo: 'enum', obrigatorio: false, exemplo: 'x' };
    p.duracao_s = { tipo: 'number', obrigatorio: true, exemplo: 1 };
    p.stagger = { tipo: 'number', obrigatorio: true, exemplo: 1 };
    p.Titulo = { tipo: 'string', obrigatorio: true, max_chars: 5, exemplo: 'a' };
    const problemas = validarCatalogoMotion(c); // sem pasta: não confere o bloco.html
    temProblema(problemas, 'blocos[0].parametros.texto.max_chars', 'obrigatorio');
    temProblema(problemas, 'blocos[0].parametros.rotulo.exemplo', 'valor', 'acima do limite de 28');
    temProblema(problemas, 'blocos[0].parametros.lista.max_itens', 'obrigatorio');
    temProblema(problemas, 'blocos[0].parametros.estilo.opcoes', 'obrigatorio');
    temProblema(problemas, 'blocos[0].parametros.estilo.padrao', 'obrigatorio');
    temProblema(problemas, 'blocos[0].parametros.duracao_s', 'valor', 'nome reservado');
    temProblema(problemas, 'blocos[0].parametros.stagger', 'valor', 'colide com a variável CSS "--stagger"');
    temProblema(problemas, 'blocos[0].parametros.Titulo', 'formato', 'snake_case');
  });

  describe('pasta do bloco', () => {
    function pastaCom(html: (original: string) => string): string {
      const pasta = mkdtempSync(join(temp, 'motion-'));
      cpSync(join(PASTA_MOTION, 'exemplo'), join(pasta, 'exemplo'), { recursive: true });
      const arq = join(pasta, 'exemplo', 'bloco.html');
      writeFileSync(arq, html(readFileSync(arq, 'utf8')));
      return pasta;
    }

    it('bloco.html ausente', () => {
      const c = motionEx();
      c.blocos[0]!.caminho = 'blocos/nao-existe';
      temProblema(validarMotion(c), 'blocos[0].caminho', 'arquivo', 'blocos/nao-existe/bloco.html');
    });

    it('variável CSS fora de tokens_consumidos ou fora de TOKENS.md', () => {
      const pasta = pastaCom((h) => h.replace('color: var(--cor-sobre-acento', 'outline-color: var(--cor-alerta); color: var(--cor-inventada, red); color: var(--_local, red); color: var(--cor-sobre-acento'));
      const problemas = validarCatalogoMotion(motionEx(), { pasta });
      temProblema(problemas, 'blocos[0].tokens_consumidos', 'referencia', '"--cor-alerta", mas ela não está');
      assert.ok(problemas.some((p) => p.mensagem.includes('"--cor-inventada", que não existe')));
      assert.ok(!problemas.some((p) => p.mensagem.includes('--_local')));
    });

    it('variáveis do HyperFrames diferentes dos parâmetros do catálogo', () => {
      const pasta = pastaCom((h) => h.replace('{"id":"rotulo"', '{"id":"subtitulo"'));
      const problemas = validarCatalogoMotion(motionEx(), { pasta });
      assert.ok(problemas.some((p) => p.mensagem.includes('não declara as variáveis "rotulo"')));
      assert.ok(problemas.some((p) => p.mensagem.includes('que o catálogo não lista: "subtitulo"')));
    });

    it('raiz sem o id de instância __BLOCO__', () => {
      const pasta = pastaCom((h) => h.replace(/data-composition-id="__BLOCO__"/g, 'data-composition-id="destaque"'));
      temProblema(validarCatalogoMotion(motionEx(), { pasta }), 'blocos[0].caminho', 'valor', '__BLOCO__');
    });
  });
});

// ---------------------------------------------------------------- som

describe('catálogo de som', () => {
  it('o catálogo do pacote e o exemplo são válidos', () => {
    assert.deepEqual(validarSom(lerJson(arquivoCatalogo('som'))), []);
    const ex = somEx();
    assert.equal(ex.exemplo, true);
    assert.equal(ex.faixas.length, 1);
    assert.equal(ex.sfx.length, 2);
    assert.deepEqual(validarSom(ex), []);
  });

  it('cobra cada campo obrigatório de faixa, SFX e licença', () => {
    const defs = esquemaCatalogo('som').$defs as Record<string, Esquema>;
    for (const [lista, def] of [['faixas', 'faixa'], ['sfx', 'sfx']] as const) {
      for (const campo of defs[def]!.required!) {
        const c = somEx();
        delete (c[lista][0] as Record<string, unknown>)[campo];
        temProblema(validarSom(c), `${lista}[0].${campo}`, 'obrigatorio', `Falta o campo obrigatório \`${lista}[0].${campo}\`.`);
      }
    }
    for (const campo of defs.licenca!.required!) {
      const c = somEx();
      delete (c.sfx[0]!.licenca as Record<string, unknown>)[campo];
      temProblema(validarSom(c), `sfx[0].licenca.${campo}`, 'obrigatorio');
    }
  });

  it('licença sem redistribuição', () => {
    const c = somEx();
    (c.faixas[0]!.licenca as Record<string, unknown>).redistribuicao_permitida = false;
    temProblema(validarSom(c), 'faixas[0].licenca.redistribuicao_permitida', 'valor', 'deve ser true');
  });

  it('faixa do acervo sem licença nem fonte', () => {
    const c = somEx();
    delete c.faixas[0]!.licenca;
    delete c.faixas[0]!.fonte;
    const problemas = validarSom(c);
    temProblema(problemas, 'faixas[0].licenca', 'obrigatorio', 'D2, D23');
    temProblema(problemas, 'faixas[0].fonte', 'obrigatorio');
  });

  it('id duplicado', () => {
    const c = somEx();
    c.sfx[1]!.id = c.sfx[0]!.id;
    temProblema(validarSom(c), 'sfx[1].id', 'repetido');
  });

  it('viradas e drops fora da duração ou fora de ordem; pico depois do fim', () => {
    const c = somEx();
    c.faixas[0]!.drops_s = [16, 95];
    c.faixas[0]!.viradas_s = [8, 15.5, 10];
    c.sfx[0]!.pico_s = 0.5;
    const problemas = validarSom(c);
    temProblema(problemas, 'faixas[0].drops_s[1]', 'intervalo', 'depois do fim da faixa');
    temProblema(problemas, 'faixas[0].viradas_s[2]', 'ordem', 'ordem crescente');
    temProblema(problemas, 'sfx[0].pico_s', 'intervalo', 'depois do fim do som');
  });

  it('curva de loudness com tamanho errado', () => {
    const c = somEx();
    c.faixas[0]!.loudness.curva.lufs = c.faixas[0]!.loudness.curva.lufs.slice(0, 10);
    temProblema(validarSom(c), 'faixas[0].loudness.curva.lufs', 'tamanho', 'pede 31');
  });

  it('clima, energia e família fora do vocabulário', () => {
    const c = somEx();
    c.faixas[0]!.clima = ['sombrio' as never];
    c.faixas[0]!.energia = 7 as never;
    c.sfx[0]!.familia = 'buzina' as never;
    const problemas = validarSom(c);
    temProblema(problemas, 'faixas[0].clima[0]', 'valor', '"energetico"');
    temProblema(problemas, 'faixas[0].energia', 'maximo');
    temProblema(problemas, 'sfx[0].familia', 'valor');
  });

  it('confere os arquivos de áudio fora de catálogos de exemplo', () => {
    const c = somEx();
    delete c.exemplo;
    delete c.faixas[0]!.exemplo;
    delete c.sfx[0]!.exemplo;
    const problemas = validarSom(c);
    temProblema(problemas, 'faixas[0].arquivo', 'arquivo', 'faixas/exemplo-pulso-neon.mp3');
    temProblema(problemas, 'sfx[0].arquivo', 'arquivo');
    assert.ok(!problemas.some((p) => p.caminho === 'sfx[1].arquivo'), 'item com exemplo: true não é conferido');

    const pasta = mkdtempSync(join(temp, 'som-'));
    mkdirSync(join(pasta, 'faixas'));
    mkdirSync(join(pasta, 'sfx'));
    writeFileSync(join(pasta, 'faixas', 'exemplo-pulso-neon.mp3'), '');
    writeFileSync(join(pasta, 'sfx', 'exemplo-pop-seco-01.wav'), '');
    assert.deepEqual(validarCatalogoSom(c, { pasta }), []);
  });

  it('música do usuário (D17): mesmos metadados, licença e fonte opcionais', () => {
    const f = somEx().faixas[0]!;
    f.origem = 'usuario';
    f.arquivo = '/Users/alguem/Musicas/minha.mp3';
    delete f.licenca;
    delete f.fonte;
    delete f.exemplo;
    assert.deepEqual(validarFaixa(f), []);
    temProblema(validarFaixa({ ...f, bpm: 'rápido' }), 'bpm', 'tipo');
    temProblema(validarFaixa(f, { pasta: temp }), 'arquivo', 'arquivo');
  });
});

// ---------------------------------------------------------------- CLI

describe('seueditor catalogo validar', () => {
  it('valida os catálogos do pacote por padrão', () => {
    for (const tipo of ['motion', 'som']) {
      const r = rodar(['catalogo', 'validar', tipo, '--json']);
      assert.equal(r.codigo, 0, r.stdout + r.stderr);
      const env = JSON.parse(r.stdout) as Envelope<{ valido: boolean; caminho: string; exemplo: boolean }>;
      assert.equal(env.ok, true);
      assert.equal(env.dados!.valido, true);
      assert.equal(env.dados!.caminho, arquivoCatalogo(tipo as 'motion' | 'som'));
      assert.equal(env.dados!.exemplo, false);
    }
  });

  it('valida um arquivo informado', () => {
    const r = rodar(['catalogo', 'validar', 'som', arquivoCatalogoExemplo('som'), '--json']);
    assert.equal(r.codigo, 0, r.stdout + r.stderr);
    const env = JSON.parse(r.stdout) as Envelope<{ faixas: number; sfx: number; exemplo: boolean }>;
    assert.deepEqual([env.dados!.faixas, env.dados!.sfx, env.dados!.exemplo], [1, 2, true]);
    const t = rodar(['catalogo', 'validar', 'motion', arquivoCatalogoExemplo('motion')]);
    assert.equal(t.codigo, 0, t.stderr);
    assert.match(t.stdout, /válido: 1 bloco \(exemplo\)/);
  });

  it('catálogo inválido: saída 1, catalogo-invalido e dados.problemas', () => {
    const c = motionEx();
    delete (c.blocos[0] as Record<string, unknown>).zona_padrao;
    c.blocos[0]!.sfx[0]!.familia = 'buzina' as never;
    const pasta = mkdtempSync(join(temp, 'cli-'));
    cpSync(join(PASTA_MOTION, 'exemplo'), join(pasta, 'exemplo'), { recursive: true });
    const arq = join(pasta, 'catalogo.json');
    writeFileSync(arq, JSON.stringify(c));
    const r = rodar(['catalogo', 'validar', 'motion', arq, '--json']);
    assert.equal(r.codigo, 1);
    const env = JSON.parse(r.stdout) as Envelope<{ valido: boolean; problemas: Problema[] }>;
    assert.equal(env.ok, false);
    assert.equal(env.erros[0]!.codigo, 'catalogo-invalido');
    assert.equal(env.dados!.valido, false);
    temProblema(env.dados!.problemas, 'blocos[0].zona_padrao', 'obrigatorio');
    temProblema(env.dados!.problemas, 'blocos[0].sfx[0].familia', 'valor');

    const texto = rodar(['catalogo', 'validar', 'motion', arq]);
    assert.equal(texto.codigo, 1);
    assert.match(texto.stderr, /Falta o campo obrigatório `blocos\[0\]\.zona_padrao`/);
  });

  it('erros de uso e de arquivo', () => {
    assert.equal(rodar(['catalogo', 'validar']).codigo, 2);
    const tipo = rodar(['catalogo', 'validar', 'video', '--json']);
    assert.equal(tipo.codigo, 2);
    assert.equal((JSON.parse(tipo.stdout) as Envelope).erros[0]!.codigo, 'argumento-invalido');
    const faltando = rodar(['catalogo', 'validar', 'som', join(temp, 'nao-existe.json'), '--json']);
    assert.equal(faltando.codigo, 1);
    assert.equal((JSON.parse(faltando.stdout) as Envelope).erros[0]!.codigo, 'catalogo-inexistente');
    const quebrado = join(temp, 'quebrado.json');
    writeFileSync(quebrado, '{ "versao": 1, }');
    const json = rodar(['catalogo', 'validar', 'som', quebrado, '--json']);
    assert.equal(json.codigo, 1);
    assert.equal((JSON.parse(json.stdout) as Envelope).erros[0]!.codigo, 'json-invalido');
  });

  it('lerCatalogo lança ErroSeuEditor com os problemas', () => {
    const arq = join(temp, 'som-invalido.json');
    writeFileSync(arq, JSON.stringify({ versao: 2, faixas: [], sfx: [] }));
    assert.throws(
      () => lerCatalogo('som', arq),
      (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'catalogo-invalido' && (e.detalhes?.problemas as Problema[]).length === 1,
    );
  });
});
