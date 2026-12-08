// Blocos de motion base (T14): catálogo, parâmetros, SFX e, no Chrome do motor,
// safe zones, ataque do movimento no instante de cada SFX e cobertura do punch-in.
// A parte no Chrome é pulada se o motor de desenvolvimento não tiver o Chrome e o
// HyperFrames (de onde vêm o puppeteer-core e o GSAP).

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { FAMILIAS_SFX, lerCatalogoMotion, PASTA_MOTION, validarCatalogoMotion, type BlocoMotion, type FamiliaSfx } from '../pacote/scripts/catalogo.ts';
import { resolverFamilia } from '../pacote/scripts/sfx-denso.ts';
import { carregarEstilo } from '../pacote/scripts/estilo.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const Q = 1 / 30;
const cat = lerCatalogoMotion();
const porId = new Map(cat.blocos.map((b) => [b.id, b]));
const html = (b: BlocoMotion) => readFileSync(join(PASTA_MOTION, b.caminho, 'bloco.html'), 'utf8');
type VarHf = { id: string; type: string; default: unknown; maxLength?: number; options?: { value: string }[] };
const variaveisHtml = (b: BlocoMotion): VarHf[] => JSON.parse(/data-composition-variables='([^']*)'/.exec(html(b))![1]!) as VarHf[];

/** A legenda (T13, D22 bloco 1) e os 9 blocos do T14 (blocos 2 a 10) com função, camada e rastreamento do CONTRATO.md. */
const ESPERADOS: [string, string, string, string | null][] = [
  ['legenda-palavra-ativa', 'legenda', 'sobreposto', null],
  ['gancho-cinetico', 'gancho', 'sobreposto', null],
  ['enfase-palavra', 'enfase_palavra', 'sobreposto', null],
  ['card-numero', 'numero_dado', 'sobreposto', null],
  ['lista-progressiva', 'lista_passos', 'sobreposto', null],
  ['antes-depois', 'comparacao', 'sobreposto', null],
  ['punch-in-olhos', 'enquadramento', 'camera', 'rosto'],
  ['flash-transicao', 'transicao', 'tela_cheia', null],
  ['barra-progresso', 'overlay_ambiente', 'sobreposto', null],
  ['cta-arroba', 'cta', 'sobreposto', null],
  // T15 (blocos 11 a 13): testados a fundo em blocos-rastreamento.test.ts.
  ['texto-atras-pessoa', 'gancho', 'sobreposto', 'mascara'],
  ['callout-rosto', 'enfase_palavra', 'sobreposto', 'rosto'],
  ['spotlight-rosto', 'overlay_ambiente', 'sobreposto', 'rosto'],
  // V04: efeitos de tela cheia e texturas (adaptados do registry do HyperFrames) e blocos de texto.
  ['glitch-rgb', 'transicao', 'tela_cheia', null],
  ['borrao-movimento', 'transicao', 'tela_cheia', null],
  ['zoom-impacto', 'transicao', 'tela_cheia', null],
  ['rasgo-papel', 'transicao', 'tela_cheia', null],
  ['grao-filme', 'overlay_ambiente', 'sobreposto', null],
  ['scanlines', 'overlay_ambiente', 'sobreposto', null],
  ['vinheta', 'overlay_ambiente', 'sobreposto', null],
  ['rotulo-pilula', 'enfase_palavra', 'sobreposto', null],
  ['gancho-cartaz', 'gancho', 'sobreposto', null],
  ['palavra-riscada', 'enfase_palavra', 'sobreposto', null],
  ['titulo-impacto', 'enfase_palavra', 'sobreposto', null],
  ['texto-glitch', 'enfase_palavra', 'sobreposto', null],
  ['texto-neon', 'enfase_palavra', 'sobreposto', null],
  ['frase-desfoque', 'gancho', 'sobreposto', null],
  ['palavra-roleta', 'enfase_palavra', 'sobreposto', null],
  ['numero-pontos', 'numero_dado', 'sobreposto', null],
  ['seta-desenhada', 'enfase_palavra', 'sobreposto', null],
  ['circulo-desenhado', 'enfase_palavra', 'sobreposto', null],
  ['sublinhado-desenhado', 'enfase_palavra', 'sobreposto', null],
  ['moldura-tracejada', 'enfase_palavra', 'sobreposto', null],
  ['texto-espalhado', 'enfase_palavra', 'sobreposto', null],
  // V07: efeitos com máscara e rastreamento (testados a fundo em efeitos-mascara.test.ts).
  ['fundo-trocado', 'broll_grafico', 'tela_cheia', 'mascara'],
  ['contorno-pessoa', 'enfase_palavra', 'sobreposto', 'mascara'],
  ['texto-contorno', 'enfase_palavra', 'sobreposto', 'mascara'],
  ['clones-pessoa', 'broll_grafico', 'tela_cheia', 'mascara'],
  ['hud-rastreamento', 'enfase_palavra', 'sobreposto', 'rosto'],
  // V08: interfaces recriadas (testadas a fundo em interfaces.test.ts).
  ['prompt-digitando', 'ui_mockup', 'sobreposto', null],
  ['comentario-cta', 'cta', 'sobreposto', null],
  ['notificacao', 'ui_mockup', 'sobreposto', null],
  ['card-app', 'ui_mockup', 'sobreposto', null],
  ['timeline-editor', 'ui_mockup', 'sobreposto', null],
  ['cursor-clique', 'ui_mockup', 'sobreposto', null],
  ['menu-lateral', 'ui_mockup', 'sobreposto', null],
  // V16: blocos inspirados no Prompt Motion Pro.
  ['palavra-por-batida', 'gancho', 'sobreposto', null],
  ['palavra-pendulo', 'enfase_palavra', 'sobreposto', null],
  ['palavra-rolante', 'enfase_palavra', 'sobreposto', null],
  ['texto-decodifica', 'enfase_palavra', 'sobreposto', null],
  ['frase-reorganiza', 'enfase_palavra', 'sobreposto', null],
  ['numero-gigante', 'numero_dado', 'sobreposto', null],
  ['palavra-janela', 'transicao', 'tela_cheia', null],
  ['fitas-cruzadas', 'enfase_palavra', 'sobreposto', null],
  ['logo-revelacao', 'cta', 'sobreposto', null],
  ['card-vidro', 'prova_social', 'sobreposto', null],
  ['pilula-morph', 'ui_mockup', 'sobreposto', null],
  // V20: texto preso ao cenário (testado em plano-cenario.test.ts).
  ['texto-no-cenario', 'enfase_palavra', 'sobreposto', null],
  ['assinatura-profissional', 'cta', 'sobreposto', null],
  // V21: blocos do Estúdio Noir (estilo-estudio-noir.test.ts).
  ['prancheta', 'broll_grafico', 'tela_cheia', null],
  ['arco-desenhado', 'overlay_ambiente', 'sobreposto', null],
  ['valor-brilho', 'numero_dado', 'sobreposto', null],
  ['quadro-emoldurado', 'broll_grafico', 'tela_cheia', null],
  // V23: os 6 blocos exclusivos do Prontuário (testados também em estilo-prontuario.test.ts).
  ['linha-ecg', 'transicao', 'tela_cheia', null],
  ['laudo', 'numero_dado', 'sobreposto', null],
  ['faixa-referencia', 'numero_dado', 'sobreposto', null],
  ['mito-fato', 'comparacao', 'sobreposto', null],
  ['carimbo-medico', 'cta', 'sobreposto', null],
  ['regua-medida', 'broll_grafico', 'sobreposto', null],
  // V24 (estilo Autos; testados também em estilo-autos.test.ts).
  ['artigo-de-lei', 'prova_social', 'sobreposto', null],
  ['carimbo-decisao', 'enfase_palavra', 'sobreposto', null],
  ['prazo-calendario', 'numero_dado', 'sobreposto', null],
  ['folha-dos-autos', 'overlay_ambiente', 'sobreposto', null],
  ['folha-passando', 'transicao', 'tela_cheia', null],
  ['quesitos', 'lista_passos', 'sobreposto', null],
  ['assinatura-oab', 'cta', 'sobreposto', null],
  // V25 (Pregão): exclusivos do estilo (testados em estilo-pregao.test.ts).
  ['letreiro-led', 'enfase_palavra', 'sobreposto', null],
  ['faixa-cotacoes', 'overlay_ambiente', 'sobreposto', null],
  ['candle-grafico', 'broll_grafico', 'sobreposto', null],
  ['juros-compostos', 'numero_dado', 'sobreposto', null],
  ['placa-partida', 'enfase_palavra', 'sobreposto', null],
  ['extrato', 'lista_passos', 'sobreposto', null],
  // V29: blocos exclusivos da Lousa (testados em estilo-lousa.test.ts).
  ['escrita-giz', 'enfase_palavra', 'sobreposto', null],
  ['apagador', 'transicao', 'tela_cheia', null],
  ['questao-prova', 'lista_passos', 'sobreposto', null],
  ['selo-cai-na-prova', 'enfase_palavra', 'sobreposto', null],
  ['esquema-giz', 'lista_passos', 'sobreposto', null],
  ['conta-armada', 'numero_dado', 'sobreposto', null],
  ['macete', 'enfase_palavra', 'sobreposto', null],
  // V22 (Diário de Cinema): testados também em estilo-diario-de-cinema.test.ts.
  ['texto-no-plano', 'enfase_palavra', 'sobreposto', null],
  ['texto-em-arco', 'enfase_palavra', 'sobreposto', 'rosto'],
  ['cartela-capitulo', 'transicao', 'tela_cheia', null],
  ['palavras-na-parede', 'enfase_palavra', 'sobreposto', null],
  // V26: blocos do Caderno de Receita (estilo-caderno-de-receita.test.ts).
  ['lista-ingredientes', 'lista_passos', 'sobreposto', null],
  ['timer-cozinha', 'numero_dado', 'sobreposto', null],
  ['medida-caseira', 'numero_dado', 'sobreposto', null],
  ['foto-fita', 'broll_grafico', 'tela_cheia', null],
  ['rotulo-bancada', 'enfase_palavra', 'sobreposto', null],
  ['pagina-virando', 'transicao', 'tela_cheia', null],
  ['dica-da-vo', 'enfase_palavra', 'sobreposto', null],
  // V27: blocos do Placar (estilo-placar.test.ts).
  ['cronometro-intervalo', 'numero_dado', 'sobreposto', null],
  ['series-reps', 'lista_passos', 'sobreposto', null],
  ['barra-esforco', 'numero_dado', 'sobreposto', null],
  ['carimbo-pr', 'enfase_palavra', 'sobreposto', null],
  ['execucao-certa-errada', 'comparacao', 'tela_cheia', null],
  ['pace-placar', 'numero_dado', 'sobreposto', null],
  // V28: blocos da Planta Baixa (estilo-planta-baixa.test.ts).
  ['planta-desenhando', 'broll_grafico', 'sobreposto', null],
  ['cota', 'numero_dado', 'sobreposto', null],
  ['rosa-dos-ventos', 'broll_grafico', 'sobreposto', null],
  ['carimbo-prancha', 'overlay_ambiente', 'sobreposto', null],
  ['ficha-imovel', 'numero_dado', 'sobreposto', null],
  ['traco-lapiseira', 'transicao', 'tela_cheia', null],
  ['moodboard', 'broll_grafico', 'sobreposto', null],
  // V30: exclusivos do Sessão (testados a fundo em estilo-sessao.test.ts).
  ['formas-respirando', 'overlay_ambiente', 'sobreposto', null],
  ['respire-comigo', 'broll_grafico', 'tela_cheia', 'rosto'],
  ['pergunta-para-voce', 'gancho', 'tela_cheia', 'rosto'],
  ['nomeando-emocao', 'enfase_palavra', 'sobreposto', null],
  ['linha-calma', 'enfase_palavra', 'sobreposto', null],
  ['exercicio-passos', 'lista_passos', 'sobreposto', null],
];

// ------------------------------------------------------------ catálogo e arquivos

describe('blocos base (T14): catálogo', () => {
  it('o catálogo valida e tem os 119 blocos (13 do T14/T15, 21 do V04, 5 do V07, 7 do V08, 11 do V16, 2 do V20, 4 do V21, 6 do V23, 7 do V24, 6 do V25, 7 do V29, 4 do V22, 7 do V26, 6 do V27, 7 do V28 e 6 do V30) com função, camada e rastreamento do contrato', () => {
    assert.deepEqual(validarCatalogoMotion(cat, { pasta: PASTA_MOTION }), []);
    assert.equal(cat.blocos.length, ESPERADOS.length);
    assert.equal(cat.blocos.length, 119);
    for (const [id, funcao, camada, rastreamento] of ESPERADOS) {
      const b = porId.get(id);
      assert.ok(b, `falta o bloco ${id}`);
      assert.equal(b.funcao, funcao, id);
      assert.equal(b.camada, camada, id);
      assert.equal(b.usa_rastreamento, rastreamento, id);
      assert.deepEqual(b.formatos, ['9:16'], id);
      assert.match(html(b), new RegExp(`data-seueditor-bloco="${id}"`), `${id}: data-seueditor-bloco`);
    }
  });

  it('a palavra opcional que entra no lugar (nova, final) não tem padrão inventado (V13)', () => {
    // Sem `nova`, a palavra riscada saía com "COLAR" embaixo, um texto que ninguém falou.
    for (const [bloco, param] of [['palavra-riscada', 'nova'], ['palavra-roleta', 'final']] as const) {
      const b = porId.get(bloco)!;
      assert.equal(b.parametros[param]!.padrao, '', `${bloco}.${param}: padrão vazio no catálogo`);
      assert.equal(variaveisHtml(b).find((v) => v.id === param)!.default, '', `${bloco}.${param}: padrão vazio no HTML`);
    }
  });

  it('texto sem fundo próprio (data-qa-fundo) tem cor própria: o QA mede a cor do elemento, não a herdada (V13)', () => {
    // frase-desfoque, sublinhado-desenhado, gancho-cartaz, texto-glitch e texto-neon pintavam os filhos;
    // a caixa medida herdava a cor da página e o contraste-blocos falhava em fundo escuro (1,06:1 a 1,37:1).
    for (const b of cat.blocos) {
      const h = html(b);
      for (const m of h.matchAll(/class="([\w-]+)"[^>]*data-qa-caixa="texto"[^>]*data-qa-fundo/g)) {
        const regra = new RegExp(`#__BLOCO__ \\.${m[1]}\\s*\\{([^}]*)\\}`).exec(h);
        assert.ok(regra && /(^|[;\s])color\s*:/.test(regra[1]!), `${b.id}: .${m[1]} (caixa de texto do QA) sem color própria`);
      }
    }
  });

  it('todo texto tem max_chars, e o HTML declara o mesmo limite (maxLength) e o mesmo padrão', () => {
    for (const b of cat.blocos) {
      const vars = new Map(variaveisHtml(b).map((v) => [v.id, v]));
      for (const [id, p] of Object.entries(b.parametros)) {
        const v = vars.get(id)!;
        if (p.tipo === 'string') {
          assert.ok(Number.isInteger(p.max_chars) && p.max_chars! > 0, `${b.id}.${id}: max_chars`);
          assert.equal(v.maxLength, p.max_chars, `${b.id}.${id}: maxLength do HTML`);
          assert.ok([...String(p.exemplo)].length <= p.max_chars!, `${b.id}.${id}: exemplo cabe`);
        }
        if (p.tipo === 'string_list') {
          assert.ok(p.max_chars! > 0 && p.max_itens! > 0, `${b.id}.${id}: max_chars e max_itens`);
          assert.equal(v.maxLength, p.max_itens! * (p.max_chars! + 1) - 1, `${b.id}.${id}: maxLength = itens × (max_chars + 1) − 1`);
        }
        if (p.tipo === 'enum') assert.deepEqual(v.options!.map((o) => o.value), p.opcoes, `${b.id}.${id}: opções`);
        // string_list vai ao HyperFrames como texto, um item por linha (V21: a primeira lista opcional).
        if (!p.obrigatorio) assert.equal(v.default, p.tipo === 'string_list' ? (p.padrao as string[]).join('\n') : p.padrao, `${b.id}.${id}: padrão igual no HTML`);
      }
      // A zona padrão do catálogo é o padrão e uma das opções da variável zona.
      const zona = vars.get('zona')!;
      assert.equal(zona.default, b.zona_padrao, `${b.id}: zona padrão`);
      assert.ok(zona.options!.some((o) => o.value === b.zona_padrao), `${b.id}: zona padrão entre as opções`);
      const d = vars.get('duracao_s') as VarHf & { min: number; max: number };
      assert.deepEqual([d.min, d.max], b.duracao_recomendada_s, `${b.id}: limites de duracao_s`);
    }
  });

  it('SFX: dentro da menor duração, alinhados ao quadro, em ordem e das famílias do Dinâmico/Creator (ou de uma que cai nelas, V12)', () => {
    const doCreator = carregarEstilo('dinamico-creator').estilo.som.sfx.familias;
    // V12: uma família fora do Creator vale se o `mixar` a troca por uma do Creator (com o acervo completo).
    const todas = new Set<string>(FAMILIAS_SFX);
    const familias = { includes: (f: FamiliaSfx) => !!resolverFamilia(f, todas, doCreator) };
    for (const b of cat.blocos) {
      const [min] = b.duracao_recomendada_s;
      let anterior = -1;
      for (const x of b.sfx) {
        assert.ok(x.t >= 0 && x.t < min, `${b.id}: sfx em ${x.t} s fora da menor duração (${min} s)`);
        assert.ok(Math.abs(x.t * 30 - Math.round(x.t * 30)) < 1e-6, `${b.id}: sfx em ${x.t} s não cai num quadro de 30 fps`);
        // V08: só o envio do prompt (que acompanha a fala até o fim do bloco) é ancorado no fim.
        // V16: e a saída da palavra-janela (as letras abrem de volta para o vídeo no fim).
        if (x.ancora === 'fim') {
          assert.ok(['prompt-digitando', 'palavra-janela'].includes(b.id), `${b.id}: os blocos base não usam SFX ancorado no fim`);
          assert.ok(min - x.t > anterior, `${b.id}: o SFX ancorado no fim cai antes de um SFX do início na menor duração`);
          assert.ok(familias.includes(x.familia), `${b.id}: família ${x.familia} fora do Creator`);
          continue;
        }
        assert.ok(x.t > anterior, `${b.id}: sfx fora de ordem`);
        assert.ok(familias.includes(x.familia), `${b.id}: família ${x.familia} fora do Creator`);
        anterior = x.t;
      }
    }
    // Ambientes, câmera, legenda e texturas (V04) não têm picos; os demais declaram pelo menos um.
    // V21: o arco-desenhado (ornamento da prancheta) é silencioso.
    const semPicos = ['barra-progresso', 'punch-in-olhos', 'legenda-palavra-ativa', 'grao-filme', 'scanlines', 'vinheta', 'arco-desenhado', 'folha-dos-autos', 'formas-respirando', 'linha-calma'];
    for (const b of cat.blocos) {
      if (semPicos.includes(b.id)) assert.equal(b.sfx.length, 0, b.id);
      else assert.ok(b.sfx.length >= 1, b.id);
    }
  });

  it('variáveis do estilo: sempre com fallback, todas declaradas, e sem fontes do sistema', () => {
    const sistema = /Impact|Arial|Helvetica|system-ui|-apple-system|Segoe|Roboto/;
    for (const b of cat.blocos) {
      const h = html(b).replace(/<!--[\s\S]*?-->/g, '');
      for (const m of h.matchAll(/var\(\s*(--[a-z0-9-]+)\s*([,)])/g)) {
        assert.equal(m[2], ',', `${b.id}: var(${m[1]}) sem fallback`);
      }
      for (const m of h.matchAll(/SE\.(?:token|numero|segundos|easing)\('(--[a-z0-9-]+)'/g)) {
        assert.ok(b.tokens_consumidos.includes(m[1]!), `${b.id}: ${m[1]} lido no JS e fora de tokens_consumidos`);
      }
      assert.doesNotMatch(h, sistema, `${b.id}: fonte do sistema numa pilha de reserva (o render buscaria no Google Fonts)`);
      assert.doesNotMatch(h, /Date\.now|Math\.random|setTimeout|setInterval|requestAnimationFrame|fetch\(|repeat:\s*-1|\.play\(\)/, `${b.id}: API proibida pelo HyperFrames`);
      assert.doesNotMatch(h, /cdn\.|https?:\/\//, `${b.id}: acesso à rede`);
      if (b.zona_padrao !== 'tela-cheia') for (const s of ['--safe-topo', '--safe-base', '--safe-esquerda', '--safe-direita']) assert.ok(b.tokens_consumidos.includes(s), `${b.id}: ${s}`);
    }
  });
});

// ------------------------------------------------------------ no Chrome do motor

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return `sem chrome em ${pastaMotor()}/runtime`;
  try {
    caminhoGsap();
  } catch {
    return `sem HyperFrames (GSAP) em ${pastaMotor()}/runtime`;
  }
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();
const PULAR = FALTA ? `${FALTA}. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.` : false;

/** Página de teste: estilo, GSAP e ajudante; monta um bloco como o HyperFrames (variáveis por instância). */
const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}
#cam{position:absolute;left:0;top:0;width:1080px;height:1920px;background:#777}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores, rosto) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorRosto = rosto || null;
  var cam = document.createElement('div'); cam.id = 'cam'; cam.setAttribute('data-seueditor-camera', ''); main.appendChild(cam);
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.id = inst + '-host'; host.style.cssText = 'position:absolute;inset:0;z-index:30';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) {
    if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true));
  });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
// Estado do bloco no instante t (tempo local; +0,5 ms como o compositor): caixa e opacidade efetiva de cada elemento.
window.estado = function (inst, t) {
  var tl = window.__timelines[inst];
  tl.seek(t + 0.0005, false);
  var raiz = document.getElementById(inst);
  var els = [raiz].concat(Array.prototype.slice.call(raiz.querySelectorAll('*')));
  return els.map(function (e) {
    var r = e.getBoundingClientRect();
    var o = 1;
    for (var p = e; p && p.nodeType === 1; p = p.parentElement) {
      var cs = getComputedStyle(p);
      if (cs.display === 'none') { o = 0; break; }
      o *= parseFloat(cs.opacity);
    }
    return [o, r.left, r.top, r.width, r.height];
  });
};
window.caixas = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  return SeuEditor.qa.caixas(t);
};
// Texto que não coube na largura: elementos com texto próprio cujo conteúdo passa da caixa (o
// getBoundingClientRect não mostra). Na altura, a caixa do contêiner já cresce com as linhas.
window.transborda = function (inst) {
  var raiz = document.getElementById(inst);
  return Array.prototype.slice.call(raiz.querySelectorAll('*')).filter(function (e) {
    var temTexto = Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    if (!temTexto || getComputedStyle(e).display === 'none') return false;
    return e.scrollWidth > e.clientWidth + 2;
  }).map(function (e) { return e.id + ' ' + e.scrollWidth + ' > ' + e.clientWidth; });
};
window.camera = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  var r = document.getElementById('cam').getBoundingClientRect();
  var m = document.getElementById('main').getBoundingClientRect();
  return { x: r.left - m.left, y: r.top - m.top, w: r.width, h: r.height };
};
</script></body></html>`;

/** Mudança entre dois estados: área visível que muda + deslocamento das caixas visíveis (px). */
function mudanca(a: number[][], b: number[][]): number {
  let d = 0;
  for (let i = 0; i < Math.min(a.length, b.length); i++) {
    const [o1, x1, y1, w1, h1] = a[i]!;
    const [o2, x2, y2, w2, h2] = b[i]!;
    d += Math.abs(o1! * w1! * h1! - o2! * w2! * h2!) / 1000;
    d += Math.max(o1!, o2!) * (Math.abs(x1! - x2!) + Math.abs(y1! - y2!) + Math.abs(w1! - w2!) + Math.abs(h1! - h2!));
  }
  return d;
}

/** Valores de exemplo (formato do HyperFrames) mais os reservados. */
function valores(b: BlocoMotion, dur: number, zona: string, troca: Record<string, unknown> = {}): Record<string, unknown> {
  const v: Record<string, unknown> = { duracao_s: dur, inicio_s: 0, zona };
  for (const [id, p] of Object.entries(b.parametros)) v[id] = Array.isArray(p.exemplo) ? p.exemplo.join('\n') : p.exemplo;
  return { ...v, ...troca };
}

/** Textos no limite: palavras largas até max_chars (o pior caso de largura). */
function noLimite(b: BlocoMotion): Record<string, unknown> {
  const t: Record<string, unknown> = {};
  const largo = (n: number) => Array.from({ length: n }, (_, i) => ((i + 1) % 7 === 0 ? ' ' : 'M')).join('').trimEnd().padEnd(n, 'M');
  for (const [id, p] of Object.entries(b.parametros)) {
    if (p.tipo === 'string') t[id] = largo(p.max_chars!);
    if (p.tipo === 'string_list') t[id] = Array.from({ length: p.max_itens! }, () => largo(p.max_chars!)).join('\n');
    if (p.tipo === 'number' && p.max !== undefined && id === 'valor') t[id] = p.max;
  }
  return t;
}

// Os mesmos testes no Dinâmico/Creator e no Editorial (V02: serifa, movimento mais lento e entradas com desfoque).
for (const marca of [MARCAS.find((m) => m.id === 'creator')!, MARCAS.find((m) => m.id === 'editorial')!]) {
const creator = marca.id === 'creator';
describe(`blocos base (T14) no Chrome do motor: ${marca.nome}`, { skip: PULAR }, () => {
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  const safe = { esq: 64, dir: 1080 - 150, topo: 240, base: 1920 - 440 };

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-blocos-'));
    gravarAssets(marca, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  async function montar(b: BlocoMotion, v: Record<string, unknown>, rosto: unknown = null): Promise<void> {
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(html(b))}, 'inst', ${JSON.stringify(v)}, ${JSON.stringify(rosto)})`);
    assert.ok(ok, `${b.id}: o bloco não registrou a timeline em window.__timelines`);
    await pagina.evaluate('document.fonts.ready.then(() => true)');
  }

  it('safe zones: com o exemplo e com os textos no limite, em toda zona permitida, as caixas ficam na área útil', async () => {
    // A legenda não tem parâmetros de texto (desenha o plano injetado): testada em legenda.test.ts.
    // Os blocos com rastreamento (T15) precisam de rosto: testados em blocos-rastreamento.test.ts.
    // As texturas do V04 (grão, scanlines, vinheta) cobrem a tela inteira de propósito e não têm caixa de QA.
    for (const b of cat.blocos.filter((x) => x.camada === 'sobreposto' && x.funcao !== 'legenda' && x.usa_rastreamento === null && x.zona_padrao !== 'tela-cheia')) {
      const zonas = variaveisHtml(b).find((v) => v.id === 'zona')!.options!.map((o) => o.value);
      const dur = Math.min(b.duracao_recomendada_s[1], 5);
      const ultimoPico = Math.max(0, ...b.sfx.map((x) => x.t));
      // Instantes em repouso: depois do último pico e da sobra dele, antes da saída.
      const instantes = [ultimoPico + 0.5, (ultimoPico + 0.5 + dur - 0.3) / 2, dur - 0.3];
      for (const zona of zonas) {
        for (const [nome, troca] of [['exemplo', {}], ['no limite', noLimite(b)]] as const) {
          await montar(b, valores(b, dur, zona, troca));
          const sobra = await pagina.evaluate<string[]>(`window.transborda('inst')`);
          assert.deepEqual(sobra, [], `${b.id} (${zona}, ${nome}): texto não coube`);
          for (const t of instantes) {
            const cx = await pagina.evaluate<{ papel: string; x: number; y: number; w: number; h: number }[]>(`window.caixas('inst', ${t})`);
            assert.ok(cx.length > 0, `${b.id} (${zona}, ${nome}): nenhuma caixa de QA em ${t} s`);
            for (const c of cx) {
              const onde = `${b.id} (${zona}, ${nome}, ${t.toFixed(2)} s, ${c.papel}): ${JSON.stringify([Math.round(c.x), Math.round(c.y), Math.round(c.w), Math.round(c.h)])}`;
              assert.ok(c.x >= safe.esq - 1 && c.x + c.w <= safe.dir + 1, `${onde} sai da safe area na horizontal`);
              assert.ok(c.y >= safe.topo - 1 && c.y + c.h <= safe.base + 1, `${onde} sai da safe area na vertical`);
            }
          }
        }
      }
    }
  });

  it('palavra-riscada: as palavras entram crescendo sem sair da safe area pelos lados (V13)', async () => {
    // "SEM SOM" entrava a 1,45× e passava 55 px da borda direita no quadro do pop (0,80 s).
    const b = porId.get('palavra-riscada')!;
    for (const [riscada, nova] of [['SOM', 'SEM SOM'], ['SOM', 'X'.repeat(16)]] as const) {
      await montar(b, valores(b, 2, b.zona_padrao, { riscada, nova }));
      for (const t of [0, Q, 0.8, 0.8 + Q, 0.8 + 2 * Q]) {
        for (const c of await pagina.evaluate<{ papel: string; x: number; w: number }[]>(`window.caixas('inst', ${t})`)) {
          assert.ok(c.x >= safe.esq - 1 && c.x + c.w <= safe.dir + 1, `${nova} em ${t.toFixed(2)} s (${c.papel}): ${Math.round(c.x)}–${Math.round(c.x + c.w)} sai da safe`);
        }
      }
    }
  });

  it('palavra-riscada com tarja: a placa cobre só a palavra riscada até a nova entrar, e cresce com ela (V13)', async () => {
    // "PROGRAMAR" ficava num card com a altura da segunda linha, vazio embaixo até 0,8 s.
    const b = porId.get('palavra-riscada')!;
    const placa = (t: number) => pagina.evaluate<{ y: number; h: number; velha: { y: number; h: number } }>(`(function () {
      window.__timelines.inst.seek(${t} + 0.0005, false);
      var r = document.getElementById('inst-reforco').getBoundingClientRect();
      var v = document.getElementById('inst-velha').getBoundingClientRect();
      return { y: r.top, h: r.height, velha: { y: v.top, h: v.height } };
    })()`);
    await montar(b, valores(b, 2.2, b.zona_padrao, { riscada: 'PROGRAMAR', nova: 'TAMBÉM NÃO', fundo: 'tarja' }));
    for (const t of [0.5, 0.6]) {
      const p = await placa(t);
      // Só a palavra riscada (folga de 14 px em cima e embaixo), sem espaço reservado para a nova.
      assert.ok(p.y + p.h <= p.velha.y + p.velha.h + 14 + 2, `${t} s: a placa desce ${Math.round(p.y + p.h - p.velha.y - p.velha.h)} px abaixo da palavra riscada`);
    }
    // No quadro em que a palavra nova bate (0,8 s), a placa já tem a altura final: o texto nunca sai do card.
    const nova = await pagina.evaluate<{ fundo: number; placa: number }>(`(function () {
      window.__timelines.inst.seek(0.8 + 0.0005, false);
      return { fundo: document.getElementById('inst-nova').offsetTop + document.getElementById('inst-nova').offsetHeight, placa: document.getElementById('inst-reforco').offsetTop + document.getElementById('inst-reforco').offsetHeight };
    })()`);
    assert.ok(nova.placa >= nova.fundo, `em 0,8 s a palavra nova passa ${nova.fundo - nova.placa} px da placa`);
    const depois = await placa(1.4);
    const antes = await placa(0.5);
    assert.ok(depois.h > antes.h * 1.6, `a placa não cresceu com a palavra nova: ${Math.round(antes.h)} → ${Math.round(depois.h)} px`);
    // Sem palavra nova, a placa já nasce do tamanho final e não muda.
    await montar(b, valores(b, 2.2, b.zona_padrao, { riscada: 'PROGRAMAR', nova: '', fundo: 'tarja' }));
    assert.equal(Math.round((await placa(0.5)).h), Math.round((await placa(1.4)).h));
  });

  it('gancho-cartaz com tarja: a placa cresce com as linhas, sem retângulo vazio embaixo da 1ª (V13)', async () => {
    // "A IA VAI" ficava 0,6 s sobre uma placa com a altura das três linhas.
    const b = porId.get('gancho-cartaz')!;
    await montar(b, valores(b, 2.3, b.zona_padrao, { texto: 'A IA VAI SUBSTITUIR O CRIADOR?', destaque: 'SUBSTITUIR', fundo: 'tarja' }));
    const medir = (t: number) => pagina.evaluate<{ placa: number; linhas: number[] }>(`(function () {
      window.__timelines.inst.seek(${t} + 0.0005, false);
      var r = document.getElementById('inst-reforco');
      return { placa: r.offsetTop + r.offsetHeight, linhas: Array.prototype.map.call(document.querySelectorAll('#inst .linha'), function (e) { return e.offsetParent.offsetTop + e.offsetTop + e.offsetHeight; }) };
    })()`);
    const cedo = await medir(0.3);
    assert.equal(cedo.linhas.length, 3);
    assert.ok(cedo.placa <= cedo.linhas[0]! + 14 + 2, `em 0,3 s a placa desce ${Math.round(cedo.placa - cedo.linhas[0]!)} px abaixo da 1ª linha`);
    // No quadro em que cada linha bate, a placa já a cobre.
    for (const [t, k] of [[0.6, 1], [0.7, 2]] as const) {
      const m = await medir(t);
      assert.ok(m.placa >= m.linhas[k]!, `em ${t} s a linha ${k + 1} passa ${Math.round(m.linhas[k]! - m.placa)} px da placa`);
    }
  });

  it('seta-desenhada: o texto entra crescendo sem sair da safe area pelos lados (V13)', async () => {
    // "COMENTA AQUI" (seta para baixo) entrava a 1,2× e passava 28 px da borda direita no primeiro quadro.
    const b = porId.get('seta-desenhada')!;
    for (const texto of ['COMENTA AQUI', 'X'.repeat(18)]) {
      await montar(b, valores(b, 2, b.zona_padrao, { texto, direcao: 'baixo' }));
      for (const t of [0, Q, 2 * Q, 0.2, 0.2 + Q]) {
        for (const c of await pagina.evaluate<{ papel: string; x: number; w: number }[]>(`window.caixas('inst', ${t})`)) {
          assert.ok(c.x >= safe.esq - 1 && c.x + c.w <= safe.dir + 1, `${texto} em ${t.toFixed(2)} s (${c.papel}): ${Math.round(c.x)}–${Math.round(c.x + c.w)} sai da safe`);
        }
      }
    }
  });

  it('SFX: o movimento bate no quadro de cada SFX declarado (ataque no quadro, não no anterior)', async () => {
    for (const b of cat.blocos.filter((x) => x.sfx.length && x.usa_rastreamento === null)) {
      const dur = b.duracao_recomendada_s[1] > 4 ? Math.max(b.duracao_recomendada_s[0], 3) : b.duracao_recomendada_s[1];
      await montar(b, valores(b, dur, b.zona_padrao));
      for (const sfx of b.sfx) {
        // SFX ancorado no fim (V08): o instante local é a duração menos t.
        const x = sfx.ancora === 'fim' ? { ...sfx, t: Math.round((dur - sfx.t) * 30) / 30 } : sfx;
        const antes2 = x.t >= 2 * Q ? await pagina.evaluate<number[][]>(`window.estado('inst', ${x.t - 2 * Q})`) : null;
        const antes = x.t >= Q ? await pagina.evaluate<number[][]>(`window.estado('inst', ${x.t - Q})`) : null;
        const agora = await pagina.evaluate<number[][]>(`window.estado('inst', ${x.t})`);
        // Antes do início, o host está escondido: tudo com opacidade 0.
        const vazio = agora.map((e) => [0, e[1]!, e[2]!, e[3]!, e[4]!]);
        const dNoPico = mudanca(antes ?? vazio, agora);
        const dAntes = antes ? mudanca(antes2 ?? vazio, antes) : 0;
        assert.ok(dNoPico > 5, `${b.id}: nada muda no quadro do SFX em ${x.t} s (${dNoPico.toFixed(1)})`);
        assert.ok(dNoPico >= 2 * dAntes, `${b.id}: em ${x.t} s a mudança (${dNoPico.toFixed(1)}) não é um ataque: o quadro anterior já mudava ${dAntes.toFixed(1)}`);
      }
    }
  });

  it('punch-in: cobre o quadro inteiro o tempo todo, usa --punch-in-escala no modo seco e volta a 1 no fim', { skip: !creator && 'a escala esperada é a do Creator' }, async () => {
    const b = porId.get('punch-in-olhos')!;
    const dur = 2;
    // Rosto sintético: olhos andando do centro até perto dos cantos (o pior caso para a cobertura).
    const amostras = Array.from({ length: 31 }, (_, k) => {
      const t = k * 0.1;
      const ex = 0.5 + 0.45 * Math.sin(k / 3);
      const ey = 0.5 + 0.45 * Math.cos(k / 4);
      const p = { x: ex, y: ey };
      return { t, detectado: true, confianca: 0.9, interpolado: false, caixa: { x: ex - 0.1, y: ey - 0.1, w: 0.2, h: 0.2 }, olhos: { esquerdo: p, direito: p, centro: p }, pontos: null, rotacao: null, zonas: null, pessoa: null };
    });
    const rosto = { versao: 1, clipe: null, amostras };
    for (const modo of ['seco', 'suave']) {
      await montar(b, valores(b, dur, 'tela-cheia', { modo }), rosto);
      for (let t = 0; t < dur - 1e-9; t += Q) {
        const r = await pagina.evaluate<{ x: number; y: number; w: number; h: number }>(`window.camera('inst', ${t})`);
        assert.ok(r.x <= 0.5 && r.y <= 0.5 && r.x + r.w >= 1079.5 && r.y + r.h >= 1919.5, `${modo} ${t.toFixed(3)} s: borda aparecendo ${JSON.stringify(r)}`);
        if (modo === 'seco' && t === 0) assert.ok(Math.abs(r.w / 1080 - 1.12) < 0.002, `seco: escala inicial ${r.w / 1080}`);
        if (modo === 'suave' && t === 0) assert.ok(Math.abs(r.w / 1080 - 1) < 0.002, `suave: começa em 1 (${r.w / 1080})`);
      }
      const fim = await pagina.evaluate<{ x: number; y: number; w: number; h: number }>(`window.camera('inst', ${dur})`);
      assert.deepEqual([Math.round(fim.x), Math.round(fim.y), Math.round(fim.w), Math.round(fim.h)], [0, 0, 1080, 1920], `${modo}: não voltou a 1 no fim`);
    }
  });

  it('gancho-cinetico: o destaque aceita várias palavras ("CONTEÚDO 2.0", "SUA TELA") numa tarja só', { skip: !creator && 'no Editorial o destaque é itálico (estilo-editorial.test.ts)' }, async () => {
    const b = porId.get('gancho-cinetico')!;
    const casos: [string, string, string][] = [
      ['ESSE FORMATO VAI TOMAR SUA TELA', 'SUA TELA', 'SUA TELA'],
      ['O CONTEÚDO 2.0 CHEGOU', 'conteudo 2.0', 'CONTEÚDO 2.0'],
      ['NINGUÉM TE CONTA ISSO', 'conta', 'CONTA'],
      ['NINGUÉM TE CONTA ISSO', 'DINHEIRO', 'ISSO'],
    ];
    for (const [texto, destaque, esperado] of casos) {
      await montar(b, valores(b, 2.4, 'terco-superior', { texto, destaque }));
      const r = await pagina.evaluate<{ tarjas: number; texto: string; unidades: number; linhas: number }>(`(function () {
        window.__timelines.inst.seek(1.0005, false);
        var d = document.getElementById('inst-tdest');
        var s = document.querySelector('#inst .palavra.destaque');
        var linhas = Array.prototype.map.call(s.getClientRects(), function (x) { return Math.round(x.top); }).filter(function (v, i, a) { return a.indexOf(v) === i; }).length;
        return { tarjas: document.querySelectorAll('#inst .tarja').length, texto: d ? d.textContent : '', unidades: document.querySelectorAll('#inst .palavra').length, linhas: linhas };
      })()`);
      assert.equal(r.tarjas, 1, `${texto} / ${destaque}`);
      assert.equal(r.texto, esperado, `${texto} / ${destaque}`);
      assert.equal(r.linhas, 1, `${texto} / ${destaque}: o destaque quebrou de linha`);
      assert.equal(r.unidades, texto.split(' ').length - esperado.split(' ').length + 1, `${texto}: unidades`);
    }
  });
});
}
