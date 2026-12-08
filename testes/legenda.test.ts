// Legenda palavra-ativa (T13): plano puro (scripts/legenda.ts) e, no Chrome do
// motor, o bloco motion/blocos/legenda-palavra-ativa. A parte no Chrome é pulada
// sem o motor de desenvolvimento; a parte com o corpus, sem o projeto do corpus.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import type { Timeline } from '../pacote/scripts/cortes.ts';
import { carregarEstilo } from '../pacote/scripts/estilo.ts';
import {
  agruparFrases,
  partesPalavra,
  alturaFrase,
  configDoEstilo,
  palavrasDaTimeline,
  planejarLegenda,
  quebrasDaTimeline,
  redistribuirTempos,
  textoExibido,
  zonasDaEdicao,
  estimadorContraste,
  FOLGA_CONTRASTE,
  type ConfigLegenda,
  type ContrasteLegenda,
  type FundoLegenda,
  type PalavraLegenda,
  type PlanoLegenda,
  type ZonasEm,
} from '../pacote/scripts/legenda.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { lerRosto, type ArquivoRosto } from '../pacote/scripts/rastreamento.ts';
import { luminanciaFundo, razaoContraste } from '../pacote/scripts/qa.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const cfg: ConfigLegenda = configDoEstilo(carregarEstilo('dinamico-creator').estilo);
const SAFE = { esq: cfg.safe.esquerda, dir: 1080 - cfg.safe.direita, topo: cfg.safe.topo, base: 1920 - cfg.safe.base };
const tam = (s: string) => [...s].length;

/** Palavras a partir de uma frase, uma a cada `passo` s. */
function falar(texto: string, inicio = 0.5, passo = 0.3): PalavraLegenda[] {
  return texto.split(' ').map((t, i) => ({ texto: t, inicio: inicio + i * passo, fim: inicio + i * passo + passo * 0.9 }));
}

function conferirPlano(plano: PlanoLegenda, quadros: number): void {
  let anterior = -1;
  let fimFrase = 0;
  for (const f of plano.frases) {
    assert.ok(f.quadroInicio >= fimFrase, `${f.id}: começa antes do fim da anterior`);
    assert.ok(f.quadroFim > f.quadroInicio && f.quadroFim <= quadros, `${f.id}: intervalo`);
    assert.equal(f.palavras[0]!.quadro, f.quadroInicio, `${f.id}: a 1ª palavra fica ativa no 1º quadro da frase`);
    assert.ok(f.linhas.length >= 1 && f.linhas.length <= cfg.maxLinhas, `${f.id}: linhas`);
    for (const [n, l] of f.linhas.entries()) {
      const ws = f.palavras.filter((p) => p.linha === n);
      assert.ok(ws.length <= cfg.maxPalavrasLinha || ws.some((p) => /^R\$$/.test(p.exibido)), `${f.id}: palavras por linha`);
      assert.ok(tam(l) <= cfg.maxCharsLinha || ws.length === 1 || ws.some((p) => /^R\$$/.test(p.exibido)), `${f.id}: "${l}" passa de ${cfg.maxCharsLinha} caracteres`);
    }
    for (const p of f.palavras) {
      assert.ok(p.quadro > anterior, `${f.id}: quadros das palavras estritamente crescentes`);
      assert.ok(p.quadroFim > p.quadro && p.quadroFim <= f.quadroFim, `${f.id}: palavra ativa ao menos 1 quadro`);
      anterior = p.quadro;
    }
    const c = f.caixa;
    assert.ok(c.x >= SAFE.esq && c.x + c.w <= SAFE.dir && c.y >= SAFE.topo && c.y + c.h <= SAFE.base, `${f.id}: faixa fora da safe area ${JSON.stringify(c)}`);
    assert.equal(c.h, alturaFrase(f.linhas.length, cfg));
    fimFrase = f.quadroFim;
  }
}

/** A faixa da frase cruza a zona `boca` (px, sem margem) em algum quadro? */
function cruzaBoca(plano: PlanoLegenda, zonas: ZonasEm): string[] {
  const ruins: string[] = [];
  for (const f of plano.frases) {
    for (let q = f.quadroInicio; q < f.quadroFim; q++) {
      const b = zonas(q / plano.fps)?.boca;
      if (!b) continue;
      const bx = { x: b.x * 1080, y: b.y * 1920, w: b.w * 1080, h: b.h * 1920 };
      const c = f.caixa;
      if (c.x < bx.x + bx.w && bx.x < c.x + c.w && c.y < bx.y + bx.h && bx.y < c.y + c.h) ruins.push(`${f.id}@q${q}`);
    }
  }
  return ruins;
}

describe('legenda (T13): texto e tempos', () => {
  it('textoExibido tira a pontuação final e mantém números, ?, !, @ e URL', () => {
    assert.equal(textoExibido('tela.'), 'tela');
    assert.equal(textoExibido('Antes,'), 'Antes');
    assert.equal(textoExibido('quê?'), 'quê?');
    assert.equal(textoExibido('2.0'), '2.0');
    assert.equal(textoExibido('1.250.000,00.'), '1.250.000,00');
    assert.equal(textoExibido('@seueditor.oficial'), '@seueditor.oficial');
    assert.equal(textoExibido('seueditor.com.br/curso'), 'seueditor.com.br/curso');
    assert.equal(textoExibido('...'), '...');
  });

  it('redistribui palavras de duração zero de forma determinística, sem sobrepor vizinhas', () => {
    // Caso real do corpus (clipe-01): "Esse" e "novo" com duração zero colados em "formato".
    const entrada = [
      { texto: 'Esse', inicio: 0.17, fim: 0.17 },
      { texto: 'novo', inicio: 0.17, fim: 0.17 },
      { texto: 'formato', inicio: 0.17, fim: 1.24 },
      { texto: 'de', inicio: 1.24, fim: 1.37 },
      { texto: 'mais', inicio: 4.22, fim: 4.36 },
      { texto: 'na', inicio: 4.62, fim: 4.62 },
      { texto: 'sua', inicio: 4.65, fim: 4.82 },
    ];
    const a = redistribuirTempos(entrada, 0.1);
    assert.deepEqual(a, redistribuirTempos(entrada, 0.1), 'determinístico');
    // O grupo ocupa 0,17–1,24, dividido por número de caracteres (4, 4, 7).
    assert.equal(a[0]!.inicio, 0.17);
    assert.equal(a[2]!.fim, 1.24);
    assert.ok(Math.abs(a[0]!.fim - a[0]!.inicio - (1.07 * 4) / 15) < 0.002);
    assert.ok(a[0]!.ajustada && a[1]!.ajustada && a[2]!.ajustada);
    assert.equal(a[3]!.ajustada, undefined, '"de" já tinha duração');
    // "na" sozinho: vai até o início de "sua" e pega o resto da pausa antes dele.
    assert.deepEqual([a[5]!.inicio, a[5]!.fim], [4.55, 4.65]);
    for (let i = 0; i < a.length; i++) {
      assert.ok(a[i]!.fim - a[i]!.inicio >= 0.1 - 1e-9, `${a[i]!.texto}: duração mínima`);
      if (i > 0) assert.ok(a[i]!.inicio >= a[i - 1]!.fim - 1e-9, `${a[i]!.texto}: sobrepõe a anterior`);
    }
  });

  it('agrupa em frases curtas: limite de caracteres, palavras e linhas; quebra na pontuação e na pausa', () => {
    const ps = falar('isso aqui é uma frase bem comprida que precisa virar várias legendas curtas. E esta começa depois do ponto');
    ps.push({ texto: 'pausa', inicio: 30, fim: 30.3 });
    const fr = agruparFrases(ps, cfg);
    for (const f of fr) {
      assert.ok(f.linhas.length <= cfg.maxLinhas);
      for (const l of f.linhas) {
        assert.ok(l.length <= cfg.maxPalavrasLinha);
        assert.ok(tam(l.map((k) => ps[k]!.texto).join(' ')) <= cfg.maxCharsLinha || l.length === 1);
      }
    }
    const textos = fr.map((f) => f.indices.map((k) => ps[k]!.texto).join(' '));
    assert.ok(textos.some((t) => t.endsWith('curtas.')), 'quebra depois do ponto');
    assert.ok(textos.some((t) => t.startsWith('E esta')), 'a frase seguinte começa no "E"');
    assert.equal(textos.at(-1), 'pausa', 'a pausa longa quebra a frase');
    // Quebra forçada (troca de clipe).
    const q = agruparFrases(falar('um dois três quatro'), cfg, [1.05]);
    assert.deepEqual(q.map((f) => f.indices), [[0, 1], [2, 3]]);
  });

  it('palavra enorme (URL, termo) vira uma frase só dela, partida em linhas', () => {
    assert.deepEqual(partesPalavra('seueditor.com.br/curso-completo', 28), ['seueditor.com.br/', 'curso-completo']);
    assert.deepEqual(partesPalavra('pneumoultramicroscopicossilicovulcanoconiose', 28), ['pneumoultramicroscopi-', 'cossilicovulcanoconiose']);
    assert.deepEqual(partesPalavra('inconstitucionalissimamente', 28), ['inconstitucionalissimamente']);
    const longa = 'https://www.exemplo.com.br/promocao/black-friday?cupom=SEUEDITOR';
    const partes = partesPalavra(longa, cfg.maxCharsPalavra);
    assert.equal(partes.join(''), longa, 'sem hífen inventado num corte de URL');
    assert.ok(partes.every((x) => [...x].length <= cfg.maxCharsPalavra));
    const p = planejarLegenda({ palavras: falar(`acessa ${longa} agora`), duracaoS: 3, config: cfg });
    const f = p.frases.find((x) => x.palavras.length === 1 && x.palavras[0]!.texto === longa)!;
    assert.deepEqual(f.linhas, partes);
    assert.equal(f.palavras[0]!.exibido, partes.join('\n'));
    assert.equal(f.caixa.h, alturaFrase(partes.length, cfg));
  });

  it('palavra longa fica sozinha na linha e "R$" fica na mesma linha do número', () => {
    const ps = falar('isso é inconstitucionalissimamente proibido e custou R$ 1.250.000,00 no total');
    const fr = agruparFrases(ps, cfg);
    const linhas = fr.flatMap((f) => f.linhas.map((l) => l.map((k) => ps[k]!.texto).join(' ')));
    assert.ok(linhas.includes('inconstitucionalissimamente'), JSON.stringify(linhas));
    assert.ok(linhas.some((l) => l.includes('R$ 1.250.000,00')), JSON.stringify(linhas));
  });
});

describe('legenda (T13): plano e posição', () => {
  const palavras = falar('primeira frase para testar a posição da legenda com rosto e bloco no caminho', 0.5, 0.28);
  const duracao = 6;

  it('sem rosto e sem blocos: todas as frases na linha-base do estilo', () => {
    const p = planejarLegenda({ palavras, duracaoS: duracao, config: cfg });
    conferirPlano(p, duracao * 30);
    assert.ok(p.frases.length >= 2);
    for (const f of p.frases) {
      assert.equal(f.motivo, 'preferida');
      assert.ok(Math.abs(f.caixa.y + f.caixa.h / 2 - cfg.linhaBase * 1920) <= 1, `${f.id}: centro na linha-base`);
    }
    assert.deepEqual(p, planejarLegenda({ palavras, duracaoS: duracao, config: cfg }), 'determinístico');
  });

  it('desvia da boca em todos os quadros, mesmo com a boca andando', () => {
    // Boca descendo de y = 0,62 a 0,70 (a faixa preferida fica em ~0,62–0,74).
    const zonas: ZonasEm = (t) => {
      const y = 0.62 + 0.08 * Math.min(1, t / duracao);
      return { rosto: { x: 0.25, y: y - 0.3, w: 0.5, h: 0.4 }, olhos: { x: 0.3, y: y - 0.12, w: 0.4, h: 0.06 }, boca: { x: 0.38, y, w: 0.24, h: 0.06 } };
    };
    const p = planejarLegenda({ palavras, duracaoS: duracao, config: cfg, zonasEm: zonas });
    conferirPlano(p, duracao * 30);
    assert.deepEqual(cruzaBoca(p, zonas), []);
    assert.ok(p.frases.every((f) => f.motivo === 'desvio'));
    assert.deepEqual(p.avisos, []);
    // Estável: não fica pulando entre cima e baixo.
    const ys = new Set(p.frases.map((f) => Math.round((f.caixa.y + f.caixa.h / 2) / 200)));
    assert.ok(ys.size <= 2, JSON.stringify(p.frases.map((f) => f.caixa.y)));
  });

  it('desvia de um bloco ativo e volta à linha-base quando ele acaba', () => {
    const bloco = { id: 'card', inicio: 0, fim: 2.5, caixa: { x: 64, y: 1100, w: 866, h: 300 } };
    // Depois de uma pausa (> 1 s sem legenda), a frase seguinte não precisa manter a posição.
    const comPausa = [...palavras, ...falar('depois da pausa', 7, 0.3)];
    const p = planejarLegenda({ palavras: comPausa, duracaoS: 9, config: cfg, blocos: [bloco] });
    conferirPlano(p, 9 * 30);
    for (const f of p.frases) {
      const ativo = f.quadroInicio / 30 < bloco.fim;
      const c = f.caixa;
      const cruza = c.y < bloco.caixa.y + bloco.caixa.h && bloco.caixa.y < c.y + c.h;
      if (ativo) assert.ok(!cruza, `${f.id} cruza o bloco ativo`);
    }
    assert.equal(p.frases.at(-1)!.motivo, 'preferida');
  });

  it('sem posição livre: avisa e fica na de menor cruzamento', () => {
    const tudo: ZonasEm = () => ({ rosto: null, olhos: null, boca: { x: 0, y: 0, w: 1, h: 1 } });
    const p = planejarLegenda({ palavras: falar('a b c'), duracaoS: 3, config: cfg, zonasEm: tudo });
    assert.ok(p.frases.every((f) => f.motivo === 'sem-saida'));
    assert.ok(p.avisos.some((a) => a.codigo === 'legenda-sem-posicao-livre'));
  });

  it('frase longa sem posição livre: divide ao meio e cada metade procura lugar de novo (correção visual 2)', () => {
    const tudo: ZonasEm = () => ({ rosto: null, olhos: null, boca: { x: 0, y: 0, w: 1, h: 1 } });
    const fala = falar('quando a gente fala muito rapido a frase longa nao cabe em lugar nenhum');
    const livre = planejarLegenda({ palavras: fala, duracaoS: 6, config: cfg });
    assert.ok(livre.frases.some((f) => f.palavras.length >= 4 && f.linhas.length >= 2), 'sem obstáculo há frase de 2 linhas');
    const p = planejarLegenda({ palavras: fala, duracaoS: 6, config: cfg, zonasEm: tudo });
    conferirPlano(p, 6 * 30);
    assert.ok(p.frases.length > livre.frases.length, `${p.frases.length} frases (antes ${livre.frases.length})`);
    for (const f of p.frases) assert.ok(f.palavras.length < 4 || f.linhas.length < 2, `${f.id}: ${f.linhas.join(' / ')}`);
    assert.equal(p.frases.flatMap((f) => f.palavras).length, fala.length, 'nenhuma palavra se perde');
  });

  it('contraste do fundo (T24): sai de cima da roupa clara sozinha e mira acima do mínimo do QA', () => {
    // Fundo sintético 135×240: parede média em cima (luma 150) e camiseta branca abaixo de y = 0,55 (luma 240).
    const W = 135;
    const A = 240;
    const img = new Uint8Array(W * A).map((_, i) => (Math.floor(i / W) >= 0.55 * A ? 240 : 150));
    const fundo: FundoLegenda = { largura: W, altura: A, amostras: () => [img] };
    const contraste: ContrasteLegenda = { fundo, luminanciaTexto: 1, minimo: 1.5 };
    const sem = planejarLegenda({ palavras, duracaoS: duracao, config: cfg });
    const com = planejarLegenda({ palavras, duracaoS: duracao, config: cfg, contraste });
    conferirPlano(com, duracao * 30);
    // Sem o fundo: a linha-base (68%) cai na camiseta. Com ele: todas acima de 55%, com contraste.
    assert.ok(sem.frases.every((f) => f.caixa.y + f.caixa.h > 0.55 * 1920));
    for (const f of com.frases) {
      assert.ok(f.caixa.y + 0.85 * f.caixa.h <= 0.55 * 1920, `${f.id} ficou sobre a roupa clara (${f.caixa.y})`);
      assert.ok(f.contraste! >= 1.5 * FOLGA_CONTRASTE, `${f.id}: contraste ${f.contraste}`);
      assert.equal(f.motivo, 'desvio');
    }
    assert.deepEqual(com.avisos, []);
    // A estimativa bate com a medida do QA (percentil 90 na caixa) para a faixa escolhida.
    const f = com.frases[0]!;
    const est = estimadorContraste(contraste, f.quadroInicio, f.quadroFim, { x: f.caixa.x, w: f.caixa.w }, cfg)!;
    const lQa = luminanciaFundo(img, W, A, f.caixa)!;
    assert.ok(Math.abs(est(f.caixa.y, f.caixa.h) - razaoContraste(1, lQa)) < 0.02);
    // Determinístico.
    assert.deepEqual(com, planejarLegenda({ palavras, duracaoS: duracao, config: cfg, contraste }));
  });

  it('contraste: sem fundo legível fora dos blocos, avisa legenda-pouco-contraste; o plano pode fixar a altura', () => {
    const W = 135;
    const A = 240;
    const img = new Uint8Array(W * A).map((_, i) => (Math.floor(i / W) >= 0.55 * A ? 240 : 150));
    const contraste: ContrasteLegenda = { fundo: { largura: W, altura: A, amostras: () => [img] }, luminanciaTexto: 1, minimo: 1.5 };
    // Um card ocupa toda a parte escura: só sobra a camiseta.
    const bloco = { id: 'card', inicio: 0, fim: duracao, caixa: { x: 64, y: 240, w: 866, h: 0.55 * 1920 - 240 } };
    const p = planejarLegenda({ palavras, duracaoS: duracao, config: cfg, blocos: [bloco], contraste });
    assert.ok(p.avisos.length > 0 && p.avisos.every((a) => a.codigo === 'legenda-pouco-contraste'), JSON.stringify(p.avisos));
    // linha_base_pct do plano (o compor passa sem contraste): a frase fica na altura pedida.
    const fixa = planejarLegenda({ palavras, duracaoS: duracao, config: { ...cfg, linhaBase: 0.3 } });
    for (const f of fixa.frases) assert.ok(Math.abs(f.caixa.y + f.caixa.h / 2 - 0.3 * 1920) <= 1);
  });

  it('palavras com o mesmo quadro: empurradas um quadro, cada uma ativa pelo menos um quadro', () => {
    const ps = [
      { texto: 'a', inicio: 1.0, fim: 1.0 },
      { texto: 'b', inicio: 1.0, fim: 1.0 },
      { texto: 'c', inicio: 1.0, fim: 1.01 },
      { texto: 'd', inicio: 1.02, fim: 1.5 },
    ];
    const p = planejarLegenda({ palavras: ps, duracaoS: 3, config: { ...cfg, minPalavraS: 0 } });
    conferirPlano(p, 90);
    assert.deepEqual(p.frases.flatMap((f) => f.palavras.map((x) => x.quadro)), [30, 31, 32, 33]);
  });
});

// ------------------------------------------------------------ corpus real

const PROJETO = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06');
const SEM_CORPUS = existsSync(join(PROJETO, 'timeline.json')) ? false : 'sem o projeto do corpus em testes/saidas/trabalho';

describe('legenda (T13) no corpus', { skip: SEM_CORPUS }, () => {
  it('nos 3 clipes: limites, quadros crescentes, safe area e nenhuma frase sobre a boca em nenhum quadro', () => {
    const tl = JSON.parse(readFileSync(join(PROJETO, 'timeline.json'), 'utf8')) as Timeline;
    const rostos: Record<string, ArquivoRosto> = {};
    for (const c of tl.clipes) rostos[c.clipe] = lerRosto(join(PROJETO, 'rastreamento', `${c.clipe}.rosto.json`));
    for (const c of tl.clipes) {
      const tr = tl.trechos.filter((x) => x.clipe === c.clipe);
      const ini = tr[0]!.editadoInicio;
      const fim = tr.at(-1)!.editadoFim;
      const quadros = Math.round((fim - ini) * 30);
      const zonas = zonasDaEdicao(tl, rostos, ini);
      const palavras = palavrasDaTimeline(tl, ini, fim);
      const p = planejarLegenda({ palavras, duracaoS: quadros / 30, config: cfg, zonasEm: zonas, quebras: quebrasDaTimeline(tl, ini) });
      conferirPlano(p, quadros);
      assert.deepEqual(cruzaBoca(p, zonas), [], c.clipe);
      assert.deepEqual(p.avisos, [], c.clipe);
      assert.equal(p.frases.flatMap((f) => f.palavras).length, palavras.length, `${c.clipe}: todas as palavras na legenda`);
    }
  });
});

// ------------------------------------------------------------ bloco no Chrome

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return `sem HyperFrames (GSAP) em ${pastaMotor()}/runtime`;
  }
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#888}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores, plano, modo) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorLegenda = plano;
  document.documentElement.style.setProperty('--legenda-destaque-ativa', modo || 'cor');
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
window.ativas = function (inst, t) {
  window.__timelines[inst].seek(t, false);
  return Array.prototype.map.call(document.querySelectorAll('#' + inst + ' .p[data-ativa="1"]'), function (e) { return +e.getAttribute('data-palavra'); });
};
window.tamanhos = function (inst) {
  return Array.prototype.map.call(document.querySelectorAll('#' + inst + ' .frase'), function (f) {
    var tx = f.querySelector('.texto');
    return { frase: f.getAttribute('data-frase'), linhas: Array.prototype.map.call(f.querySelectorAll('.linha'), function (l) { return parseFloat(getComputedStyle(l).fontSize); }), largura: tx.scrollWidth, faixa: f.clientWidth };
  });
};
window.estado = function (inst, t) {
  window.__timelines[inst].seek(t, false);
  var caixas = SeuEditor.qa.caixas(t).filter(function (c) { return c.papel === 'legenda'; });
  var transborda = Array.prototype.filter.call(document.querySelectorAll('#' + inst + ' .frase'), function (f) {
    if (getComputedStyle(f).opacity === '0') return false;
    var tx = f.querySelector('.texto');
    return tx.scrollWidth > f.clientWidth + 1 || tx.scrollHeight > f.clientHeight + 1;
  }).map(function (f) {
    var tx = f.querySelector('.texto');
    return [f.getAttribute('data-frase'), tx.scrollWidth, tx.scrollHeight, f.clientWidth, f.clientHeight].join(' ');
  });
  var ativa = document.querySelector('#' + inst + ' .p[data-ativa="1"]');
  var cs = ativa ? getComputedStyle(ativa) : null;
  return { caixas: caixas, transborda: transborda, cor: cs && cs.color, fundo: cs && cs.backgroundColor, sublinhado: cs && cs.textDecorationLine };
};
</script></body></html>`;

describe('legenda (T13): bloco no Chrome do motor', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  const bloco = readFileSync(join(PASTA_MOTION, 'blocos', 'legenda-palavra-ativa', 'bloco.html'), 'utf8');
  const palavras = falar(
    'Isso é inconstitucionalissimamente proibido. Custou R$ 1.250.000,00 em 2024. Me segue no @seueditor.oficial agora. Acessa seueditor.com.br/curso-completo hoje. Link: https://exemplo.com.br/promo pneumoultramicroscopicossilicovulcanoconiose https://www.exemplo.com.br/promocao/black-friday?cupom=SEUEDITOR',
    0.5,
    0.37,
  );
  const plano = planejarLegenda({ palavras, duracaoS: 14, config: cfg });

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-legenda-'));
    gravarAssets(MARCAS[0]!, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  async function montar(p: PlanoLegenda, valores: Record<string, unknown>, modo = 'cor'): Promise<void> {
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(bloco)}, 'leg', ${JSON.stringify(valores)}, ${JSON.stringify(p)}, ${JSON.stringify(modo)})`);
    assert.ok(ok, 'o bloco não registrou a timeline');
    await pagina.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 200)))');
  }

  it('o catálogo aponta para este bloco', () => {
    const b = lerCatalogoMotion().blocos.find((x) => x.id === 'legenda-palavra-ativa');
    assert.ok(b && b.funcao === 'legenda' && b.caminho === 'blocos/legenda-palavra-ativa');
  });

  it('a palavra ativa muda exatamente no quadro do plano (com o erro de ponto flutuante do HyperFrames)', async () => {
    await montar(plano, { duracao_s: 14, inicio_s: 0, zona: 'terco-inferior' });
    for (const f of plano.frases) {
      for (const p of f.palavras) {
        const q = p.quadro;
        for (const t of [q / 30, q / 30 - 1e-12]) assert.deepEqual(await pagina.evaluate<number[]>(`window.ativas('leg', ${t})`), [p.indice], `"${p.exibido}" no quadro ${q}`);
        if (q > f.quadroInicio) assert.notDeepEqual(await pagina.evaluate<number[]>(`window.ativas('leg', ${(q - 1) / 30})`), [p.indice], `"${p.exibido}" já ativa no quadro ${q - 1}`);
      }
      assert.deepEqual(await pagina.evaluate<number[]>(`window.ativas('leg', ${(f.quadroInicio - 1) / 30})`).then((a) => a.filter((i) => f.palavras.some((p) => p.indice === i))), [], `${f.id} aparece antes`);
    }
  });

  it('palavra longa, número grande, URL e @: cabem na faixa e ficam na safe area', async () => {
    await montar(plano, { duracao_s: 14, inicio_s: 0, zona: 'terco-inferior' });
    for (const f of plano.frases) {
      const e = await pagina.evaluate<{ caixas: { x: number; y: number; w: number; h: number }[]; transborda: string[] }>(`window.estado('leg', ${(f.quadroInicio + 1) / 30})`);
      assert.deepEqual(e.transborda, [], `${f.id} (${f.linhas.join(' / ')}) não coube`);
      assert.equal(e.caixas.length, 1, `${f.id}: uma caixa de QA`);
      const c = e.caixas[0]!;
      assert.ok(c.x >= SAFE.esq - 0.5 && c.x + c.w <= SAFE.dir + 0.5 && c.y >= SAFE.topo - 0.5 && c.y + c.h <= SAFE.base + 0.5, `${f.id}: ${JSON.stringify(c)}`);
      assert.ok(c.y >= f.caixa.y - 0.5 && c.y + c.h <= f.caixa.y + f.caixa.h + 0.5, `${f.id}: caixa real fora da faixa planejada`);
    }
  });

  it('uma instância parcial mostra só as frases do intervalo, no tempo local', async () => {
    const f = plano.frases[2]!;
    const inicio = f.quadroInicio / 30;
    await montar(plano, { duracao_s: (f.quadroFim - f.quadroInicio) / 30, inicio_s: inicio, zona: 'terco-inferior' });
    assert.deepEqual(await pagina.evaluate<number[]>(`window.ativas('leg', 0)`), [f.palavras[0]!.indice]);
    const ult = f.palavras.at(-1)!;
    assert.deepEqual(await pagina.evaluate<number[]>(`window.ativas('leg', ${(ult.quadro - f.quadroInicio) / 30})`), [ult.indice]);
  });

  it('legenda menor (T24): tamanho_px 76 sobre 84 reduz todas as linhas na mesma proporção, até as compridas', async () => {
    const fala = falar('O problema era essa parede. Espaçamento parecer contínuo agora. Marcenaria até o teto. Só isso já trouxe luz. Pneumoultramicroscopico sim.', 0.5, 0.4);
    const p84 = planejarLegenda({ palavras: fala, duracaoS: 12, config: cfg });
    const cfg76: ConfigLegenda = { ...cfg, tamanhoPx: 76, tamanhoReferenciaPx: 84, folgaY: Math.ceil(76 * 0.14) };
    const p76 = planejarLegenda({ palavras: fala, duracaoS: 12, config: cfg76 });
    assert.deepEqual(p76.frases.map((f) => f.linhas), p84.frases.map((f) => f.linhas));
    const valores = { duracao_s: 12, inicio_s: 0, zona: 'terco-inferior' };
    type Medida = { frase: string; linhas: number[]; largura: number; faixa: number };
    await montar(p84, valores);
    const a = await pagina.evaluate<Medida[]>(`window.tamanhos('leg')`);
    await pagina.evaluate(`document.documentElement.style.setProperty('--legenda-tamanho', '76px')`);
    try {
      await montar(p76, valores);
      const b = await pagina.evaluate<Medida[]>(`window.tamanhos('leg')`);
      // Há linhas que já encolhiam a 84 (as compridas) e linhas que não.
      assert.ok(a.some((m) => m.linhas.some((t) => t < 84)) && a.some((m) => m.linhas.every((t) => t === 84)), JSON.stringify(a));
      a.forEach((m, i) => {
        m.linhas.forEach((t, k) => assert.ok(Math.abs(b[i]!.linhas[k]! / t - 76 / 84) < 0.005, `${m.frase} linha ${k}: ${t} → ${b[i]!.linhas[k]}`));
        assert.ok(b[i]!.largura <= b[i]!.faixa + 1, `${m.frase}: não coube`);
      });
    } finally {
      await pagina.evaluate(`document.documentElement.style.removeProperty('--legenda-tamanho')`);
    }
  });

  it('destaque do estilo: cor, caixa ou sublinhado', async () => {
    const t = (plano.frases[0]!.quadroInicio + 1) / 30;
    await montar(plano, { duracao_s: 14, inicio_s: 0, zona: 'terco-inferior' }, 'cor');
    const cor = await pagina.evaluate<{ cor: string }>(`window.estado('leg', ${t})`);
    assert.equal(cor.cor, 'rgb(255, 225, 77)');
    await montar(plano, { duracao_s: 14, inicio_s: 0, zona: 'terco-inferior' }, 'caixa');
    const caixa = await pagina.evaluate<{ fundo: string; cor: string }>(`window.estado('leg', ${t})`);
    assert.equal(caixa.fundo, 'rgb(255, 225, 77)');
    assert.equal(caixa.cor, 'rgb(10, 10, 15)');
    await montar(plano, { duracao_s: 14, inicio_s: 0, zona: 'terco-inferior' }, 'sublinhado');
    const sub = await pagina.evaluate<{ sublinhado: string }>(`window.estado('leg', ${t})`);
    assert.equal(sub.sublinhado, 'underline');
  });
});
