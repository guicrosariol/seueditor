// Cena sob medida (V10): padrões de cena, `seueditor cena criar|validar`, o limite de custo
// e a regra do dono (a cena ilustra exatamente a frase em que entra; sem "fala" não entra).
// As partes no Chrome (padrões nos 4 estilos e o `cena validar`) são puladas sem o motor.

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import {
  avaliarCusto,
  avaliarCustoVideo,
  conferirHtmlCena,
  conferirParametros,
  criarCena,
  LIMITES_CENA,
  LIMITES_CUSTO,
  lerPadroes,
  marcasDaCitacao,
  PASTA_PADROES_CENA,
  resolverAncoras,
  validarCena,
} from '../pacote/scripts/cenas.ts';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { fundoMarcaNoRosto, zonaPx } from '../pacote/scripts/composicao.ts';
import { analisarLegendaNasTrocas } from '../pacote/scripts/qa.ts';
import type { AmostraRosto } from '../pacote/scripts/rastreamento.ts';
import { validarDecupagem } from '../pacote/scripts/decupagem.ts';
import { ErroSeuEditor } from '../pacote/scripts/erros.ts';
import { variaveisDeclaradas } from '../pacote/scripts/montagem.ts';
import { htmlComIlustracao } from '../pacote/scripts/ilustracoes.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
function falta(): string | false {
  if (!binarioDisponivel('chrome')) return 'sem Chrome no motor';
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();
const PULAR = FALTA ? `${FALTA}. Instale o motor de desenvolvimento ou defina SEUEDITOR_MOTOR.` : false;
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');

const tmp = mkdtempSync(join(tmpdir(), 'seueditor-cenas-'));
after(() => rmSync(tmp, { recursive: true, force: true }));

const padroes = lerPadroes();
const htmlPadrao = (arquivo: string) => readFileSync(join(PASTA_PADROES_CENA, arquivo), 'utf8');

// Fala sintética: "Olha só. E o preço? A partir de 1 milhão e 100. Fechado."
const FALA = ['Olha', 'só.', 'E', 'o', 'preço?', 'A', 'partir', 'de', '1', 'milhão', 'e', '100.', 'Fechado.'];
const PALAVRAS = FALA.map((texto, i) => ({ texto, inicio: 0.2 + i * 0.3, fim: 0.2 + i * 0.3 + 0.25 }));

describe('padrões de cena (V10): biblioteca', () => {
  it('tem os cinco padrões pedidos (e mais), cada um com HTML, exemplo e camadas', () => {
    const ids = padroes.map((p) => p.id);
    for (const id of ['comparacao-numeros', 'fluxo-passos', 'linha-do-tempo', 'antes-depois', 'citacao']) assert.ok(ids.includes(id), id);
    for (const p of padroes) {
      assert.ok(existsSync(join(PASTA_PADROES_CENA, p.arquivo)), p.arquivo);
      assert.ok(p.camadas.length > 0 && p.exemplo && p.quando, p.id);
    }
  });

  for (const p of padroes) {
    it(`${p.id}: passa na conferência estática do contrato (estrutura, determinismo, rede, fontes, tokens, filtros)`, () => {
      const itens = conferirHtmlCena(htmlPadrao(p.arquivo));
      assert.deepEqual(itens.filter((i) => i.estado !== 'ok').map((i) => `${i.regra}: ${i.mensagem}`), []);
      const vars = variaveisDeclaradas(htmlPadrao(p.arquivo))!;
      const { ancoras: _a, ...params } = p.exemplo as Record<string, unknown>;
      assert.equal(conferirParametros(vars, params).estado, 'ok', `${p.id}: o exemplo cabe nos limites`);
    });
  }

  it('a conferência estática acusa relógio, acaso, rede, fonte de fora, blend, seletor composto na raiz e cor fora dos tokens', () => {
    const ruim = htmlPadrao('citacao.html')
      .replace('var tl = gsap.timeline', 'var x = Math.random() + Date.now(); fetch("https://exemplo.com/a.json"); var tl = gsap.timeline')
      .replace('<style>', '<style>\n    @font-face { font-family: X; src: url(x.woff2); }\n    #__BLOCO__.ruim { color: #ff00aa; mix-blend-mode: screen; }');
    const porRegra = Object.fromEntries(conferirHtmlCena(ruim).map((i) => [i.regra, i]));
    assert.equal(porRegra.deterministico!.estado, 'falha');
    assert.match(porRegra.deterministico!.mensagem, /Math\.random/);
    assert.equal(porRegra.rede!.estado, 'falha');
    assert.equal(porRegra.fontes!.estado, 'falha');
    assert.equal(porRegra.filtros!.estado, 'falha');
    assert.equal(porRegra.estrutura!.estado, 'falha');
    assert.match(porRegra.estrutura!.mensagem, /seletor composto/);
    assert.equal(porRegra.tokens!.estado, 'aviso');
  });

  it('fonte mínima no CSS: tamanho fixo abaixo do mínimo reprova', () => {
    const ruim = htmlPadrao('antes-depois.html').replace('font-size: var(--_rotulo);', 'font-size: 22px;');
    const r = conferirHtmlCena(ruim).find((i) => i.regra === 'fonte-css')!;
    assert.equal(r.estado, 'falha');
    assert.match(r.mensagem, /22px/);
    assert.equal(LIMITES_CENA.fonteMinPx, 30);
  });

  it('max_chars: texto acima do maxLength, itens demais e itens de menos', () => {
    const vars = variaveisDeclaradas(htmlPadrao('fluxo-passos.html'))!;
    const r = conferirParametros(vars, { passos: ['Um passo com texto longo demais para caber', 'b', 'c', 'd', 'e'] });
    assert.equal(r.estado, 'falha');
    assert.match(r.mensagem, /caracteres/);
    assert.match(r.mensagem, /itens \(máx\./);
    const poucos = conferirParametros(variaveisDeclaradas(htmlPadrao('linha-do-tempo.html'))!, { datas: ['HOJE'] });
    assert.match(poucos.mensagem, /mín\./);
    assert.equal(conferirParametros(vars, { inexistente: 1 }).estado, 'falha');
  });
});

describe('âncoras → marcas', () => {
  it('cada âncora cai um pouco antes da palavra dita, em ordem, no quadro', () => {
    const r = resolverAncoras(['preço', 'milhão'], PALAVRAS, 1.4, 4.0);
    assert.deepEqual(r.faltando, []);
    // "preço?" em 1.4 (cena começa em 1.4) e "milhão" em 2.9.
    assert.deepEqual(r.marcas, [0, Math.round((2.9 - 1.4 - 0.05) * 30) / 30]);
    assert.ok(r.marcas.every((t) => Math.abs(t * 30 - Math.round(t * 30)) < 1e-9));
  });
  it('âncora que não se ouve fica na lista de faltando (e não volta no tempo)', () => {
    const r = resolverAncoras(['preço', 'desconto'], PALAVRAS, 1.4, 4.0);
    assert.deepEqual(r.faltando, ['desconto']);
    assert.ok(r.marcas[1]! >= r.marcas[0]!);
  });
  it('citação: uma marca por palavra, crescentes', () => {
    const r = marcasDaCitacao('E o preço? A partir de', PALAVRAS, 0.8, 3.0);
    assert.equal(r.marcas.length, 6);
    assert.deepEqual(r.faltando, []);
    for (let i = 1; i < r.marcas.length; i++) assert.ok(r.marcas[i]! >= r.marcas[i - 1]!);
  });
});

describe('limite de custo (DV4)', () => {
  const L = LIMITES_CUSTO;
  it('por cena: ok, aviso e falha pelo tempo por quadro e pela estimativa da cena', () => {
    assert.equal(avaliarCusto({ msPorQuadro: 35, estimativaS: 5 }), 'ok');
    assert.equal(avaliarCusto({ msPorQuadro: L.msPorQuadro.aviso + 1, estimativaS: 1 }), 'aviso');
    assert.equal(avaliarCusto({ msPorQuadro: 35, estimativaS: L.cenaS.aviso + 1 }), 'aviso');
    assert.equal(avaliarCusto({ msPorQuadro: L.msPorQuadro.falha + 1, estimativaS: 1 }), 'falha');
    assert.equal(avaliarCusto({ msPorQuadro: 35, estimativaS: L.cenaS.falha + 1 }), 'falha');
  });
  it('por vídeo: a soma das cenas', () => {
    assert.equal(avaliarCustoVideo(10), 'ok');
    assert.equal(avaliarCustoVideo(L.videoS.aviso + 1), 'aviso');
    assert.equal(avaliarCustoVideo(L.videoS.falha + 1), 'falha');
  });
});

describe('área da cena em tela cheia e da marca no rosto (legenda)', () => {
  const tk = new Map(Object.entries({ '--safe-topo': '240px', '--safe-base': '440px', '--safe-esquerda': '64px', '--safe-direita': '150px', '--legenda-max-linhas': '1', '--legenda-tamanho': '70px', '--espaco-sm': '16px', '--espaco-md': '32px' }));
  it('cena-tela-cheia: do topo da safe area até a faixa da legenda, no pé da safe area', () => {
    const z = zonaPx('cena-tela-cheia', tk)!;
    assert.equal(z.y, 240);
    // pé da safe (1480) − faixa (1 × 70 × 1,25 + 2 × 16) − espaço (32)
    assert.equal(Math.round(z.y + z.h), Math.round(1480 - (87.5 + 32) - 32));
  });
  it('marca no rosto: a área desce até abaixo do alvo (o traço inteiro), conforme o alvo', () => {
    const a = { t: 0, detectado: true, confianca: 1, interpolado: false, caixa: null, rotacao: null, zonas: null, pessoa: null,
      olhos: { esquerdo: { x: 0.4, y: 0.4 }, direito: { x: 0.5, y: 0.4 }, centro: { x: 0.45, y: 0.4 } },
      pontos: { nariz: { x: 0.45, y: 0.45 }, boca: { x: 0.45, y: 0.5 }, queixo: { x: 0.45, y: 0.55 }, testa: { x: 0.45, y: 0.33 } } } as unknown as AmostraRosto;
    const d = 108;
    assert.equal(Math.round(fundoMarcaNoRosto([a], 'testa')!), Math.round(768 - 0.75 * d + 0.35 * d));
    assert.equal(Math.round(fundoMarcaNoRosto([a], 'entre-sobrancelhas')!), Math.round(768 - 0.45 * d + 0.35 * d));
    assert.equal(Math.round(fundoMarcaNoRosto([a], 'boca')!), Math.round(960 + 0.35 * d));
    assert.equal(fundoMarcaNoRosto([{ ...a, olhos: null }], 'testa'), null);
  });
});

describe('QA: legenda na troca da tela cheia', () => {
  const trocas = [{ q: 100, instancia: 'c01', lado: 'entrada' as const }, { q: 250, instancia: 'c01', lado: 'saida' as const }];
  it('frase que segue depois da saída da cena em tela cheia: falha', () => {
    const [r] = analisarLegendaNasTrocas([{ id: 'f1', quadroInicio: 60, quadroFim: 99 }, { id: 'f14', quadroInicio: 238, quadroFim: 262, linhas: ['a IA faz'] }], trocas, 30);
    assert.equal(r!.estado, 'falha');
    assert.match(r!.mensagem, /f14/);
    assert.match(r!.mensagem, /saida|saída/);
  });
  it('frases quebradas na troca (ou a menos de 2 quadros dela): ok; sem tela cheia, nada', () => {
    const [r] = analisarLegendaNasTrocas([{ id: 'f1', quadroInicio: 60, quadroFim: 101 }, { id: 'f2', quadroInicio: 101, quadroFim: 250 }, { id: 'f3', quadroInicio: 250, quadroFim: 280 }], trocas, 30);
    assert.equal(r!.estado, 'ok');
    assert.deepEqual(analisarLegendaNasTrocas([{ id: 'f1', quadroInicio: 0, quadroFim: 50 }], [], 30), []);
  });
});

// ------------------------------------------------------------ projeto sintético

const pastaSe = join(tmp, 'se');
const NOME = '2026-12-07-cenas';
const pasta = join(pastaSe, 'projetos', NOME);

function decupagem(evento: Record<string, unknown>): Record<string, unknown> {
  return { versao: 1, projeto: NOME, estilo: 'dinamico-creator', resumo: 'teste V10', legenda: { ativa: true }, eventos: [evento], extras: [] };
}
const CENA = {
  id: 'c1-preco', tipo_momento: 'numero_dado', inicio: 1.3, fim: 4.0, bloco: null, nivel: 3, camada: 'sobreposto', zona: 'terco-superior', padrao: 'pergunta-resposta',
  parametros: { pergunta: 'E o preço?', detalhe: 'a partir de', resposta: 'R$ 1,1 mi', ancoras: ['preço', 'milhão'] },
  fala: 'E o preço? A partir de 1 milhão e 100.',
  nota: 'A frase pergunta e responde: a pergunta entra no "preço?" e o valor conta no "milhão".',
};
const gravarDec = (d: unknown) => writeFileSync(join(pasta, 'decupagem.json'), JSON.stringify(d, null, 2));
const lerDec = () => JSON.parse(readFileSync(join(pasta, 'decupagem.json'), 'utf8')) as { eventos: Record<string, unknown>[] };

before(() => {
  mkdirSync(pasta, { recursive: true });
  writeFileSync(join(pasta, 'projeto.json'), JSON.stringify({ versao: 1, nome: 'cenas', slug: 'cenas', pasta: NOME, criadoEm: '', atualizadoEm: '', clipes: [] }));
  writeFileSync(join(pasta, 'timeline.json'), JSON.stringify({
    versao: 1, projeto: NOME, fps: 30, crossfade_ms: 10, duracaoOriginalS: 5, duracaoS: 5,
    trechos: [{ indice: 0, clipe: 'clipe-01', inicio: 0, fim: 5, editadoInicio: 0, editadoFim: 5, quadros: [0, 150], crossfade_ms: 10 }],
    juncoes: [], clipes: [],
    transcricao: { palavras: PALAVRAS },
  }));
});

describe('regra do dono: cena de nível 3 sem fala não entra', () => {
  const catalogo = lerCatalogoMotion();
  const validar = (ev: Record<string, unknown>) => {
    mkdirSync(join(pasta, 'cenas'), { recursive: true });
    writeFileSync(join(pasta, 'cenas', 'x.html'), htmlPadrao('pergunta-resposta.html'));
    return validarDecupagem(decupagem({ ...ev, cena: 'cenas/x.html' }), { catalogo, duracaoS: 5, pastaProjeto: pasta, palavras: PALAVRAS });
  };
  it('com fala e nota, o plano passa', () => {
    const r = validar(CENA);
    assert.deepEqual(r.problemas, []);
  });
  it('sem fala: problema obrigatório em eventos[0].fala', () => {
    const { fala: _f, ...sem } = CENA;
    const r = validar(sem);
    assert.equal(r.plano, null);
    assert.ok(r.problemas.some((p) => p.caminho === 'eventos[0].fala' && p.codigo === 'obrigatorio'), JSON.stringify(r.problemas));
  });
  it('sem nota (o motivo): problema obrigatório em eventos[0].nota', () => {
    const { nota: _n, ...sem } = CENA;
    const r = validar(sem);
    assert.ok(r.problemas.some((p) => p.caminho === 'eventos[0].nota' && p.codigo === 'obrigatorio'), JSON.stringify(r.problemas));
  });
  it('fala que não é a que se ouve no trecho: recusada', () => {
    const r = validar({ ...CENA, fala: 'Comprei um carro azul ontem na feira.' });
    assert.ok(r.problemas.some((p) => p.caminho === 'eventos[0].fala' && p.codigo === 'valor'), JSON.stringify(r.problemas));
  });
  it('cena criar recusa o evento sem fala', () => {
    const { fala: _f, ...sem } = CENA;
    gravarDec(decupagem(sem));
    assert.throws(() => criarCena(pasta, 'c1-preco'), (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'cena-sem-fala');
  });
});

describe('seueditor cena criar', () => {
  before(() => {
    rmSync(join(pasta, 'cenas'), { recursive: true, force: true });
    gravarDec(decupagem(CENA));
  });
  it('copia o padrão para cenas/<evento>.html com a fala e o motivo, e grava cena e marcas no plano', () => {
    const r = criarCena(pasta, 'c1-preco');
    assert.equal(r.dados.escrito, true);
    assert.equal(r.dados.padrao, 'pergunta-resposta');
    const html = readFileSync(join(pasta, 'cenas', 'c1-preco.html'), 'utf8');
    assert.match(html, /Fala: "E o preço\? A partir de 1 milhão e 100\."/);
    assert.match(html, /Motivo: A frase pergunta e responde/);
    assert.match(html, /data-seueditor-bloco="cena-pergunta-resposta"/);
    const ev = lerDec().eventos[0]!;
    assert.equal(ev.cena, 'cenas/c1-preco.html');
    assert.deepEqual((ev.parametros as { marcas: number[] }).marcas, [0.033, 1.533]);
  });
  it('sem --forcar não sobrescreve a cena editada (só recalcula as marcas)', () => {
    const arq = join(pasta, 'cenas', 'c1-preco.html');
    writeFileSync(arq, readFileSync(arq, 'utf8') + '\n<!-- editado -->\n');
    const r = criarCena(pasta, 'c1-preco');
    assert.equal(r.dados.escrito, false);
    assert.ok(r.avisos.some((a) => a.codigo === 'cena-existente'));
    assert.match(readFileSync(arq, 'utf8'), /editado/);
    const f = criarCena(pasta, 'c1-preco', { forcar: true });
    assert.equal(f.dados.escrito, true);
    assert.doesNotMatch(readFileSync(arq, 'utf8'), /editado/);
  });
  it('padrão desconhecido ou camada que o padrão não aceita: erro de uso', () => {
    assert.throws(() => criarCena(pasta, 'c1-preco', { padrao: 'nao-existe' }), (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'padrao-desconhecido');
    gravarDec(decupagem({ ...CENA, camada: 'tela_cheia', zona: 'tela-cheia', padrao: 'marca-no-rosto' }));
    assert.throws(() => criarCena(pasta, 'c1-preco'), (e: unknown) => e instanceof ErroSeuEditor && e.codigo === 'padrao-camada');
    gravarDec(decupagem({ ...CENA, cena: 'cenas/c1-preco.html' }));
  });
  it('CLI: envelope JSON e erros de uso (sem evento, evento desconhecido)', () => {
    const cli = (...args: string[]) => {
      const r = spawnSync(process.execPath, [CLI, 'cena', ...args, '--json'], { encoding: 'utf8', env: { ...process.env, SEUEDITOR_PASTA: pastaSe } });
      return { codigo: r.status, env: JSON.parse(r.stdout) as Envelope<{ evento: string }> };
    };
    const ok = cli('criar', NOME, 'c1-preco');
    assert.equal(ok.env.ok, true, JSON.stringify(ok.env.erros));
    assert.equal(ok.env.dados?.evento, 'c1-preco');
    assert.equal(cli('criar', NOME).env.erros[0]?.codigo, 'argumento-ausente');
    assert.equal(cli('validar', NOME, 'nao-tem').env.erros[0]?.codigo, 'evento-desconhecido');
  });
});

describe('seueditor cena validar (Chrome do motor)', { skip: PULAR }, () => {
  before(() => {
    gravarDec(decupagem({ ...CENA, cena: 'cenas/c1-preco.html' }));
    criarCena(pasta, 'c1-preco', { forcar: true });
  });
  it('a cena do exemplo passa: fala, contrato, safe zone, fontes, rede e custo medidos', async () => {
    const { relatorio: r } = await validarCena(pasta, 'c1-preco');
    assert.equal(r.resumo.falhas, 0, JSON.stringify(r.itens.filter((i) => i.estado === 'falha')));
    const regras = new Set(r.itens.map((i) => i.regra));
    for (const x of ['cena-fala', 'cena-marcas', 'cena-estrutura', 'cena-max-chars', 'safe-zone', 'cena-fontes-medidas', 'cena-rede-medida', 'cena-transbordo', 'cena-fonte-minima', 'cena-custo', 'cena-custo-video']) assert.ok(regras.has(x), x);
    assert.ok(r.custo && r.custo.msPorQuadro > 0 && r.custo.quadros === 81);
    assert.ok(existsSync(join(pasta, 'trabalho', 'cenas', 'c1-preco.validacao.json')));
  });
  it('texto pequeno demais no celular e tela cheia que não ocupa a área reprovam a cena', async () => {
    gravarDec(decupagem({ ...CENA, camada: 'tela_cheia', zona: 'tela-cheia', cena: 'cenas/c1-preco.html' }));
    criarCena(pasta, 'c1-preco', { forcar: true });
    const arq = join(pasta, 'cenas', 'c1-preco.html');
    // Tudo encolhido: a cena fica pequena no meio da área e o detalhe abaixo do mínimo.
    writeFileSync(arq, readFileSync(arq, 'utf8').replace("SE.encaixar(pos, esc, z, cheia ? { ampliar: 1.4, preencher: 0.8 } : null);", "SE.encaixar(pos, esc, { x: z.x + z.w * 0.3, y: z.y + z.h * 0.3, w: z.w * 0.4, h: z.h * 0.4 });"));
    const { relatorio: r } = await validarCena(pasta, 'c1-preco');
    const porRegra = Object.fromEntries(r.itens.map((i) => [i.regra, i]));
    assert.equal(porRegra['cena-fonte-minima']?.estado, 'falha', JSON.stringify(porRegra['cena-fonte-minima']));
    assert.equal(porRegra['cena-ocupacao']?.estado, 'falha', JSON.stringify(porRegra['cena-ocupacao']));
    // O padrão como está ocupa a área e passa.
    criarCena(pasta, 'c1-preco', { forcar: true });
    const { relatorio: ok } = await validarCena(pasta, 'c1-preco');
    const okRegra = Object.fromEntries(ok.itens.map((i) => [i.regra, i]));
    assert.equal(okRegra['cena-ocupacao']?.estado, 'ok', JSON.stringify(okRegra['cena-ocupacao']));
    assert.equal(okRegra['cena-fonte-minima']?.estado, 'ok', JSON.stringify(okRegra['cena-fonte-minima']));
    gravarDec(decupagem({ ...CENA, cena: 'cenas/c1-preco.html' }));
    criarCena(pasta, 'c1-preco', { forcar: true });
  });
  it('texto acima do maxLength e fonte fora do estilo reprovam a cena', async () => {
    const d = decupagem({ ...CENA, cena: 'cenas/c1-preco.html', parametros: { ...CENA.parametros, resposta: 'R$ 1.100.000,00 à vista' } });
    gravarDec(d);
    const arq = join(pasta, 'cenas', 'c1-preco.html');
    writeFileSync(arq, readFileSync(arq, 'utf8').replace('font-family: var(--fonte-display, "Anton", sans-serif);', 'font-family: "Comic Neue", cursive;'));
    const { relatorio: r } = await validarCena(pasta, 'c1-preco');
    const falhas = new Set(r.itens.filter((i) => i.estado === 'falha').map((i) => i.regra));
    assert.ok(falhas.has('cena-max-chars'), [...falhas].join(','));
    assert.ok(falhas.has('cena-fontes'), [...falhas].join(','));
    assert.ok(falhas.has('cena-fontes-medidas'), [...falhas].join(','));
  });
});

// ------------------------------------------------------------ padrões nos 4 estilos

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.__erros = [];
window.addEventListener('error', function (e) { window.__erros.push(String(e.message)); });
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else main.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; main.appendChild(s); });
  return !!window.__timelines[inst];
};
// Com tudo na tela (perto do fim): textos visíveis fora da safe area, ou cortados na própria caixa.
window.problemas = function (inst, t, cheia) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var raiz = document.getElementById(inst);
  var out = [];
  Array.prototype.forEach.call(raiz.querySelectorAll('*'), function (el) {
    if (el.children.length || !(el.textContent || '').trim() || el.tagName === 'SCRIPT' || el.tagName === 'STYLE') return;
    var op = 1, a = el;
    while (a && a !== raiz) { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
    if (op < 0.05) return;
    var r = el.getBoundingClientRect();
    if (r.left < 62 || r.right > 1080 - 148 || r.top < 238 || r.bottom > 1920 - 438) out.push('fora da safe: ' + el.textContent.trim().slice(0, 20) + ' ' + Math.round(r.left) + ',' + Math.round(r.top) + ' ' + Math.round(r.width) + 'x' + Math.round(r.height));
    var cs = getComputedStyle(el);
    if (cs.overflow !== 'visible' && el.scrollWidth > el.clientWidth + 2) out.push('cortado: ' + el.textContent.trim().slice(0, 20));
    // Legível no celular: tamanho efetivo (fonte × escala) de pelo menos ${LIMITES_CENA.fonteMinPx} px.
    var px = el.offsetHeight ? parseFloat(cs.fontSize) * (r.height / el.offsetHeight) : 99;
    if (op >= 0.5 && px < ${LIMITES_CENA.fonteMinPx} - 0.5) out.push('fonte pequena: ' + el.textContent.trim().slice(0, 20) + ' ' + px.toFixed(1) + 'px');
  });
  // Tela cheia: o conteúdo ocupa pelo menos ${LIMITES_CENA.ocupacaoMin * 100}% da altura da área da cena.
  if (cheia) {
    var z = window.SeuEditor.zona('cena-tela-cheia', 0);
    var y0 = Infinity, y1 = -Infinity;
    Array.prototype.forEach.call(raiz.querySelectorAll('*'), function (el) {
      if (el.children.length || el.tagName === 'SCRIPT' || el.tagName === 'STYLE' || el.closest('.fundo')) return;
      var op = 1, a = el;
      while (a && a !== raiz) { op *= parseFloat(getComputedStyle(a).opacity) || 0; a = a.parentElement; }
      var r = el.getBoundingClientRect();
      if (op < 0.05 || r.width < 2 || r.height < 2) return;
      y0 = Math.min(y0, r.top); y1 = Math.max(y1, r.bottom);
    });
    var f = (Math.min(z.y + z.h, y1) - Math.max(z.y, y0)) / z.h;
    if (!(f >= ${LIMITES_CENA.ocupacaoMin})) out.push('tela cheia ocupa só ' + Math.round(f * 100) + '% da área');
  }
  return out;
};
</script></body></html>`;

describe('padrões nos 4 estilos (Chrome do motor)', { skip: PULAR }, () => {
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  before(async () => {
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920 });
  });
  after(async () => {
    await nav?.close();
  });
  for (const marca of MARCAS) {
    it(`${marca.nome}: cada padrão monta em cada camada, sem erro, com o texto dentro da safe area e sem corte`, async () => {
      const dir = join(tmp, 'estilos', marca.id);
      mkdirSync(dir, { recursive: true });
      gravarAssets(marca, join(dir, 'assets'));
      writeFileSync(join(dir, 'pagina.html'), PAGINA);
      await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
      const falhas: string[] = [];
      for (const padrao of padroes) {
        const { ancoras: _a, ...exemplo } = padrao.exemplo as Record<string, unknown>;
        const valores = Object.fromEntries(Object.entries(exemplo).map(([k, v]) => [k, Array.isArray(v) ? v.join('\n') : v]));
        for (const camada of padrao.camadas) {
          const dur = padrao.duracao_recomendada_s[1];
          const v = { ...valores, duracao_s: dur, inicio_s: 0, zona: camada === 'tela_cheia' ? 'tela-cheia' : padrao.zona_padrao === 'tela-cheia' ? 'terco-superior' : padrao.zona_padrao };
          // V18: os padrões com ilustração levam o código dela colado (o do exemplo).
          const html = padrao.ilustracao ? htmlComIlustracao(htmlPadrao(padrao.arquivo), String((padrao.exemplo as { ilustracao: string }).ilustracao)) : htmlPadrao(padrao.arquivo);
          const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`);
          if (!ok) {
            falhas.push(`${padrao.id}/${camada}: sem timeline`);
            continue;
          }
          await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
          const probs = await p.evaluate<string[]>(`window.problemas('inst', ${dur - 0.5}, ${camada === 'tela_cheia'})`);
          for (const x of probs) falhas.push(`${padrao.id}/${camada}: ${x}`);
          // Tela cheia: também no fim do primeiro terço (a área não fica vazia esperando o resto entrar).
          if (camada === 'tela_cheia') {
            const cedo = await p.evaluate<string[]>(`window.problemas('inst', ${dur / 3}, true)`);
            for (const x of cedo.filter((y) => /ocupa/.test(y))) falhas.push(`${padrao.id}/${camada} (1º terço): ${x}`);
          }
        }
      }
      const erros = await p.evaluate<string[]>('window.__erros');
      assert.deepEqual([...falhas, ...erros], []);
    });
  }
  it('fluxo-passos com 4 passos lado a lado: os textos não se encostam, em nenhum estilo (V13)', async () => {
    // No Editorial, "Gravei", "Mandei", "Ajustei" e "Postei" saíam colados ("GraveiMandeiAjustei"): a palavra
    // não quebrava e passava da coluna.
    const falhas: string[] = [];
    for (const marca of MARCAS) {
      const dir = join(tmp, 'estilos', marca.id);
      if (!existsSync(join(dir, 'pagina.html'))) {
        mkdirSync(dir, { recursive: true });
        gravarAssets(marca, join(dir, 'assets'));
        writeFileSync(join(dir, 'pagina.html'), PAGINA);
      }
      await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
      for (const passos of ['Gravei\nMandei\nAjustei\nPostei', 'Roteirizo\nGravação\nEdição\nPublicação']) {
        await p.evaluate(`window.montar(${JSON.stringify(htmlPadrao('fluxo-passos.html'))}, 'inst', ${JSON.stringify({ duracao_s: 4, inicio_s: 0, zona: 'terco-superior', titulo: '4 passos', passos })})`);
        await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
        await p.evaluate("void window.__timelines.inst.seek(3.5, false)");
        const caixas = await p.evaluate<{ l: number; r: number; px: number }[]>(`Array.prototype.map.call(document.querySelectorAll('#inst .principal'), function (e) {
          var r = e.getBoundingClientRect(); var f = r.height / (e.offsetHeight || 1);
          return { l: r.left, r: r.left + Math.max(r.width, e.scrollWidth * f), px: parseFloat(getComputedStyle(e).fontSize) * f };
        })`);
        for (let i = 1; i < caixas.length; i++) {
          if (caixas[i]!.l < caixas[i - 1]!.r + 4) falhas.push(`${marca.nome}: "${passos.split('\n')[i - 1]}" encosta em "${passos.split('\n')[i]}"`);
        }
        for (const c of caixas) if (c.px < LIMITES_CENA.fonteMinPx - 0.5) falhas.push(`${marca.nome}: fonte de ${c.px.toFixed(1)} px`);
      }
    }
    assert.deepEqual(falhas, []);
  });

  it('fluxo-passos num card: sem espaço para os detalhes no tamanho legível, eles saem e o QA recebe o aviso', async () => {
    const marca = MARCAS[0]!;
    const dir = join(tmp, 'estilos', marca.id);
    await p.goto(pathToFileURL(join(dir, 'pagina.html')).href, { waitUntil: 'load' });
    const montar = async (valores: Record<string, unknown>) => {
      await p.evaluate(`window.__seueditorAvisos = []; window.montar(${JSON.stringify(htmlPadrao('fluxo-passos.html'))}, 'inst', ${JSON.stringify({ duracao_s: 4, inicio_s: 0, zona: 'terco-superior', ...valores })})`);
      await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
      return p.evaluate<{ avisos: string[]; detalhes: number; principal: number; escala: number }>(`(function () {
        var d = Array.prototype.filter.call(document.querySelectorAll('#inst .detalhe'), function (x) { return getComputedStyle(x).display !== 'none'; });
        var pr = document.querySelector('#inst .principal');
        return { avisos: (window.SeuEditor.qa.avisos() || []).map(function (a) { return a.codigo; }), detalhes: d.length, principal: parseFloat(getComputedStyle(pr).fontSize), escala: parseFloat(document.getElementById('inst-esc').getAttribute('data-escala')) };
      })()`);
    };
    const cheio = await montar({ passos: '4 min a pé do metrô\n72 m² de suíte\nVarandas gourmet', detalhes: 'localização\npor dentro\nárea de lazer' });
    assert.deepEqual(cheio.avisos, ['detalhes-sem-espaco']);
    assert.equal(cheio.detalhes, 0);
    assert.ok(cheio.principal * cheio.escala >= 56 - 0.5, JSON.stringify(cheio));
    const cabe = await montar({ passos: 'Eu gravo\nA IA edita', detalhes: 'no celular\nsozinha' });
    assert.deepEqual(cabe.avisos, []);
    assert.equal(cabe.detalhes, 2);
  });
});
