// V30: estilo Sessão (psicologia e bem-estar). Tokens, fontes, blocos no catálogo, render aquarela e
// roda de emoções, deriva da câmera, pausas preservadas na densidade, batidas dos blocos, legenda
// escondida no respire-comigo, palavra de emoção na caixa progressiva, regras de QA do estilo e, no
// Chrome do motor, os 6 blocos montando no estilo (formas-respirando com o mesmo quadro em duas execuções).

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { blocosTextoDoPlano, ocultaLegendaPorPadrao, textoQueRepete } from '../pacote/scripts/composicao.ts';
import { analisarDensidade, metaDensidade, type EventoDensidade } from '../pacote/scripts/densidade.ts';
import { carregarEstilo, validarEstilo, variaveisCss } from '../pacote/scripts/estilo.ts';
import { fontesDoEstilo, LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { arquivoRender, codigoIlustracao, lerIlustracoes } from '../pacote/scripts/ilustracoes.ts';
import { configDoEstilo, planejarLegenda } from '../pacote/scripts/legenda.ts';
import { analisarSessao, BLOCOS_DE_ENERGIA } from '../pacote/scripts/qa-sessao.ts';
import { batidasDoBloco, LEGENDA_OCULTA_POR_PADRAO, pausasPreservadas } from '../pacote/scripts/sessao.ts';
import { animDeriva, derivaDaCamera, planosDeriva } from '../pacote/scripts/deriva.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { caminhoGsap, gravarAssets, RAIZ, valoresExemplo, type Marca } from '../ferramentas/vitrine/montagem.ts';

const FPS = 30;
const sessao = carregarEstilo('sessao').estilo;
const creator = carregarEstilo('dinamico-creator').estilo;
const EXCLUSIVOS = ['formas-respirando', 'respire-comigo', 'pergunta-para-voce', 'nomeando-emocao', 'linha-calma', 'exercicio-passos'];

function luz(hex: string): number {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0]! + 0.7152 * v[1]! + 0.0722 * v[2]!;
}
const contraste = (a: string, b: string) => (Math.max(luz(a), luz(b)) + 0.05) / (Math.min(luz(a), luz(b)) + 0.05);

describe('sessao.json', () => {
  it('valida no schema, com os tokens do ticket e os campos do V20 ligados', () => {
    const bruto = JSON.parse(readFileSync(new URL('../pacote/estilos/sessao.json', import.meta.url), 'utf8'));
    assert.deepEqual(validarEstilo(bruto), []);
    assert.equal(sessao.id, 'sessao');
    assert.equal(sessao.tokens.cores.fundo, '#EFE6DA');
    assert.equal(sessao.tokens.cores.acento, '#C08A6B');
    assert.equal(sessao.tokens.cores.acento_2, '#8FA58B');
    assert.equal(sessao.tokens.textura, 'linho');
    assert.equal(sessao.tokens.ornamento, 'organico');
    assert.equal(sessao.tokens.ilustracoes?.render, 'aquarela');
    assert.deepEqual(sessao.movimento.respiracao, { inspirar_s: 4, expirar_s: 6 });
    assert.equal(sessao.movimento.punch_in.modo, 'deriva');
    assert.equal(sessao.movimento.ritmo.densidade, 'calmo');
    assert.equal(sessao.camera_e_legenda.punch_in.ativo, false);
    // Legenda linear com contorno (sem caixa: a caixa ficava vazia com a entrada em brisa).
    assert.equal(sessao.camera_e_legenda.legenda.tipo, undefined);
    assert.ok(sessao.camera_e_legenda.legenda.contorno.largura_px >= 6);
    assert.equal(sessao.camera_e_legenda.legenda.entrada_palavra, 'brisa');
    assert.equal(sessao.cortes.silencio_min_ms, 700);
    assert.equal(sessao.cortes.pausa_dramatica_max_ms, 1800);
    assert.ok(sessao.regras_conteudo?.aviso_padrao?.includes('CVV'));
    for (const n of ['psicologia', 'bem-estar', 'relacionamentos', 'meditacao']) assert.ok(sessao.nichos?.includes(n), n);
  });
  it('pede Literata e Figtree, as duas com licença OFL conhecida', () => {
    const familias = fontesDoEstilo(sessao).map((f) => f.familia);
    assert.ok(familias.includes('Literata') && familias.includes('Figtree'));
    assert.equal(LICENCAS_CONHECIDAS['Literata'], 'OFL-1.1');
    assert.equal(LICENCAS_CONHECIDAS['Figtree'], 'OFL-1.1');
  });
  it('contraste: texto sobre o linho e sobre os cards', () => {
    const c = sessao.tokens.cores;
    assert.ok(contraste(c.texto, c.fundo) >= 7);
    assert.ok(contraste(c.texto, c.superficie) >= 7);
    assert.ok(contraste(c.texto_suave, c.superficie) >= 3.5);
  });
  it('o CSS do estilo leva a respiração e a deriva', () => {
    const css = new Map(variaveisCss(sessao).map((x) => [x.nome, x.valor]));
    assert.equal(css.get('--respiracao-inspirar'), '4s');
    assert.equal(css.get('--respiracao-expirar'), '6s');
    assert.equal(css.get('--punch-in-modo'), 'deriva');
  });
});

describe('blocos do Sessão', () => {
  const cat = lerCatalogoMotion();
  const porId = new Map(cat.blocos.map((b) => [b.id, b]));
  it('os 6 exclusivos estão no catálogo, só para o estilo, próprios e no fim', () => {
    for (const id of EXCLUSIVOS) {
      const b = porId.get(id);
      assert.equal(b?.estilo_origem, 'sessao', id);
      assert.equal(b?.origem.tipo, 'proprio', id);
      assert.ok(readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8').includes(`data-seueditor-bloco="${id}"`));
    }
    assert.deepEqual(cat.blocos.slice(-6).map((b) => b.id), EXCLUSIVOS);
    assert.equal(porId.get('respire-comigo')?.camada, 'tela_cheia');
    assert.equal(porId.get('pergunta-para-voce')?.camada, 'tela_cheia');
  });
  it('SFX: só famílias suaves e no máximo um por bloco; formas e linha calma sem SFX', () => {
    for (const id of EXCLUSIVOS) {
      const sfx = porId.get(id)!.sfx;
      assert.ok(sfx.length <= 1, id);
      for (const x of sfx) assert.ok(sessao.som.sfx.familias.includes(x.familia), `${id}: ${x.familia}`);
    }
    assert.equal(porId.get('formas-respirando')!.sfx.length, 0);
    assert.equal(porId.get('linha-calma')!.sfx.length, 0);
  });
  it('o respire-comigo esconde a legenda por padrão; "manter" no plano vence', () => {
    assert.ok(LEGENDA_OCULTA_POR_PADRAO.has('respire-comigo'));
    const b = blocosTextoDoPlano([
      { id: 'r', bloco: 'respire-comigo', quadros: [30, 390], parametros: {}, legenda: undefined },
      { id: 'm', bloco: 'respire-comigo', quadros: [400, 760], parametros: {}, legenda: 'manter' },
      { id: 'l', bloco: 'linha-calma', quadros: [800, 860], parametros: { frase: '' }, legenda: undefined },
    ] as never);
    assert.equal(b.find((x) => x.id === 'r')?.modo, 'ocultar');
    assert.equal(b.find((x) => x.id === 'm')?.modo, 'manter');
    assert.equal(b.find((x) => x.id === 'l'), undefined, 'linha calma sem frase não esconde nada');
  });
  it('os blocos que mostram a fala entram na comparação com a legenda', () => {
    assert.equal(textoQueRepete('pergunta-para-voce', { pergunta: 'Qual desses você acreditava?', apoio: '' }), 'Qual desses você acreditava?');
    assert.equal(textoQueRepete('nomeando-emocao', { emocao: 'culpa', vizinhas: ['medo'] }), 'culpa medo');
    assert.equal(textoQueRepete('exercicio-passos', { titulo: '', passos: ['Fica com cara de robô', 'Precisa saber programar'] }), 'Fica com cara de robô Precisa saber programar');
    assert.equal(textoQueRepete('linha-calma', { frase: 'Não vai' }), 'Não vai');
  });
});

describe('ilustrações do Sessão', () => {
  it('render aquarela registrado e colado depois do cena.js', () => {
    assert.equal(arquivoRender('aquarela'), 'render-aquarela.js');
    const com = codigoIlustracao('corpo', 'aquarela');
    assert.ok(com.includes("B.registrarRender('aquarela'") && com.includes('B.usarRender("aquarela")'));
  });
  it('roda-emocoes: 8 setores nomeados (partes) e vale no Sessão; o corpo também', () => {
    const ilus = lerIlustracoes();
    const roda = ilus.find((i) => i.id === 'roda-emocoes');
    assert.ok(roda);
    // Sem filtro por estilo: vale no Sessão e em todos os outros.
    assert.equal((roda as { estilos?: string[] }).estilos, undefined);
    assert.ok(ilus.find((i) => i.id === 'corpo'));
    const js = readFileSync(join(PASTA_MOTION, 'ilustracoes', 'roda-emocoes.js'), 'utf8');
    for (const s of ['alegria', 'confianca', 'medo', 'surpresa', 'tristeza', 'aversao', 'raiva', 'expectativa']) assert.ok(js.includes(`'${s}'`), s);
  });
});

describe('deriva da câmera (punch_in.modo: "deriva"; a implementação única de deriva.ts)', () => {
  const planos: [number, number][] = [[0, 4], [4, 16], [16, 16.5]];
  it('só no estilo que pede: o Creator não deriva a câmera', () => {
    assert.equal(derivaDaCamera(creator.movimento.punch_in), null);
  });
  it('um zoom por plano, proporcional ao tempo, no máximo a escala do estilo; plano curto e bloqueios ficam de fora', () => {
    const t = planosDeriva(planos, [[8, 9]]);
    assert.deepEqual(t, [[0, 4], [4, 8], [9, 16]]);
    const d = derivaDaCamera(sessao.movimento.punch_in)!;
    assert.deepEqual(d, { escala: 1.02, periodoS: 10 });
    const linhas = animDeriva(t, '[data-seueditor-camera]', d.escala, d.periodoS);
    // 3 zooms e a volta a 1 antes do intervalo bloqueado.
    assert.equal(linhas.length, 4);
    const escalas = linhas.filter((l) => l.includes('fromTo')).map((l) => Number(/\{ scale: ([\d.]+), duration/.exec(l)![1]));
    for (const e of escalas) assert.ok(e > 1 && e <= sessao.movimento.punch_in.escala + 1e-9, String(e));
    assert.ok(Math.abs(escalas[0]! - (1 + 0.02 * 0.4)) < 1e-4, 'plano de 4 s anda 40% da deriva de 10 s');
    assert.ok(linhas.every((l) => l.includes('"[data-seueditor-camera]"')));
    assert.ok(linhas.some((l) => l.startsWith('tl.set') && l.includes('8.0000')));
  });
});

describe('pausas preservadas e densidade calma', () => {
  const palavras = [
    { inicio: 0, fim: 0.4 },
    { inicio: 0.5, fim: 0.9 },
    { inicio: 2.4, fim: 2.8 }, // pausa de 1,5 s
    { inicio: 2.9, fim: 3.2 },
    { inicio: 9.0, fim: 9.4 }, // pausa de 5,8 s
    { inicio: 9.5, fim: 12 },
  ];
  it('acha os silêncios de pelo menos silencio_min_ms; sem respiração no estilo, nada', () => {
    assert.deepEqual(pausasPreservadas(sessao.movimento, palavras, 700), [[0.9, 2.4], [3.2, 9]]);
    assert.deepEqual(pausasPreservadas(creator.movimento, palavras, 700), []);
  });
  it('a pausa não conta como trecho parado', () => {
    const ev = (id: string, a: number, b: number): EventoDensidade => ({ id, origem: 'evento', camada: 'texto', chave: `bloco:${id}`, inicio: a, fim: b, lugar: 'terco-superior', grafico: true, virada: false, fala: 'x', nota: 'x' });
    const eventos = [ev('a', 0.2, 2), ev('b', 12, 14), ev('c', 22, 23)];
    const meta = metaDensidade('calmo', null);
    const sem = analisarDensidade(eventos, 24, meta).itens.filter((i) => i.regra === 'densidade-parado' && i.estado !== 'ok');
    assert.ok(sem.length >= 1, 'sem as pausas, 10 s parado');
    const com = analisarDensidade(eventos, 24, meta, { pausas: [[3, 9]] }).itens.filter((i) => i.regra === 'densidade-parado' && i.estado !== 'ok');
    assert.ok(com.every((i) => i.inicio !== 2), 'de 2 a 12 s, tirando 6 s de pausa, sobram 4 s');
  });
  it('batidas: os passos do exercício e as fases da respiração mudam a tela por dentro', () => {
    assert.deepEqual(batidasDoBloco('exercicio-passos', { passos: ['a', 'b', 'c'], marcas_s: '0 2.4 4.8' }, 10, 18), [12.4, 14.8]);
    assert.equal(batidasDoBloco('exercicio-passos', { passos: ['a', 'b', 'c'] }, 0, 9).length, 2);
    assert.deepEqual(batidasDoBloco('respire-comigo', {}, 0, 11.4, sessao.movimento), [4.6, 10.6]);
    assert.deepEqual(batidasDoBloco('card-numero', {}, 0, 5), []);
  });
});

describe('legenda: palavra de emoção na legenda linear', () => {
  const palavras = 'isso que você sente é culpa'.split(' ').map((texto, i) => ({ texto, inicio: i * 0.4, fim: i * 0.4 + 0.35 }));
  it('o Sessão leva o desenho da emoção (Literata itálico) e a palavra marcada ganha o papel', () => {
    const cfg = configDoEstilo(sessao);
    assert.equal(sessao.camera_e_legenda.legenda.tipo, undefined);
    assert.ok(cfg.emocaoMarcada);
    assert.equal(cfg.emocaoMarcada!.italico, true);
    assert.equal(cfg.emocaoMarcada!.fonte, 'var(--fonte-display)');
    const plano = planejarLegenda({ config: cfg, palavras, duracaoS: 3, papeis: [{ palavra: 'culpa', papel: 'emocao' }] } as never);
    assert.ok(plano.emocao);
    const ps = plano.frases.flatMap((f) => f.palavras);
    assert.deepEqual(ps.filter((p) => p.papel).map((p) => [p.texto, p.papel]), [['culpa', 'emocao']]);
  });
  it('sem marca no plano, nenhuma palavra muda; os estilos de antes não ganham nada', () => {
    const plano = planejarLegenda({ config: configDoEstilo(sessao), palavras, duracaoS: 3 } as never);
    assert.ok(plano.frases.flatMap((f) => f.palavras).every((p) => !p.papel));
    for (const id of ['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono']) {
      const cfg = configDoEstilo(carregarEstilo(id).estilo);
      assert.equal(cfg.emocaoMarcada, undefined, id);
      const p = planejarLegenda({ config: cfg, palavras, duracaoS: 3, papeis: [{ palavra: 'culpa', papel: 'emocao' }] } as never);
      assert.equal(p.emocao, undefined, id);
    }
  });
  it('a pergunta em tela cheia esconde a legenda (a pergunta já é a fala)', () => {
    assert.equal(ocultaLegendaPorPadrao('pergunta-para-voce'), true);
    assert.equal(ocultaLegendaPorPadrao('respire-comigo'), true);
  });
});

describe('QA do Sessão', () => {
  const base = { fps: FPS, juncoes: [] as number[], eventos: [] as { id: string; bloco: string; quadros: [number, number] }[], looks: [], sfx: [], intervaloSfxMs: 8000, palavras: [], temCredencial: false };
  it('corte dentro do respire-comigo é falha; sem corte, ok', () => {
    const eventos = [{ id: 'r', bloco: 'respire-comigo', quadros: [60, 402] as [number, number] }];
    const com = analisarSessao({ ...base, eventos, juncoes: [1, 5.5, 20] });
    assert.deepEqual(com.map((i) => [i.regra, i.estado]), [['sessao-respire-com-corte', 'falha']]);
    const sem = analisarSessao({ ...base, eventos, juncoes: [2, 13.4] });
    assert.deepEqual(sem.map((i) => [i.regra, i.estado]), [['sessao-respire-com-corte', 'ok']]);
  });
  it('bloco de energia, look bloqueado e SFX denso viram aviso', () => {
    assert.ok(BLOCOS_DE_ENERGIA.includes('glitch-rgb') && !BLOCOS_DE_ENERGIA.includes('lista-progressiva'));
    const itens = analisarSessao({
      ...base,
      eventos: [{ id: 'g', bloco: 'glitch-rgb', quadros: [0, 10] }, { id: 'l', bloco: 'lista-progressiva', quadros: [30, 120] }],
      looks: [{ look: 'pb', inicio: 1, fim: 3 }, { look: 'quente', inicio: 5, fim: 9 }] as never,
      sfx: [{ id: 's1', t: 1 }, { id: 's2', t: 5 }, { id: 's3', t: 20 }] as never,
    });
    assert.deepEqual(itens.map((i) => [i.regra, i.estado]).sort(), [['sessao-bloco-de-energia', 'aviso'], ['sessao-look-bloqueado', 'aviso'], ['sessao-sfx-denso', 'aviso']]);
  });
  it('"psicóloga" na fala sem CRP no perfil vira aviso; com credencial, nada', () => {
    const palavras = [{ texto: 'Sou', inicio: 0 }, { texto: 'psicóloga,', inicio: 0.4 }] as never;
    assert.deepEqual(analisarSessao({ ...base, palavras }).map((i) => i.regra), ['sessao-psicologo-sem-crp']);
    assert.deepEqual(analisarSessao({ ...base, palavras, temCredencial: true }), []);
    assert.deepEqual(analisarSessao({ ...base, palavras: [{ texto: 'psicologia', inicio: 0 }] as never }), []);
  });
});

// ------------------------------------------------------------ no Chrome do motor

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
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

/** Página mínima: estilo, GSAP e ajudante; monta um bloco como o HyperFrames (como em blocos.test.ts). */
const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}
#cam{position:absolute;left:0;top:0;width:1080px;height:1920px;background:#777}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  var cam = document.createElement('div'); cam.id = 'cam'; cam.setAttribute('data-seueditor-camera', ''); main.appendChild(cam);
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
window.desenho = function (inst, t) {
  window.__timelines[inst].seek(t + 0.0005, false);
  return Array.prototype.map.call(document.getElementById(inst).querySelectorAll('path'), function (p) { return p.getAttribute('d'); }).join('|');
};
window.transborda = function (inst) {
  var raiz = document.getElementById(inst);
  return Array.prototype.slice.call(raiz.querySelectorAll('*')).filter(function (e) {
    var temTexto = Array.prototype.some.call(e.childNodes, function (n) { return n.nodeType === 3 && n.textContent.trim(); });
    if (!temTexto || getComputedStyle(e).display === 'none') return false;
    return e.scrollWidth > e.clientWidth + 2;
  }).map(function (e) { return e.id + ' ' + e.scrollWidth + ' > ' + e.clientWidth; });
};
</script></body></html>`;

describe('blocos do Sessão no Chrome do motor', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  const marca: Marca = { id: 'sessao', nome: 'Sessão', perfil: null, estilo: 'sessao' };
  const cat = lerCatalogoMotion();
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-sessao-'));
    gravarAssets(marca, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.setViewport({ width: 1080, height: 1920 });
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    if (pasta) rmSync(pasta, { recursive: true, force: true });
  });
  async function montar(id: string, extra: Record<string, unknown> = {}): Promise<void> {
    const b = cat.blocos.find((x) => x.id === id)!;
    const v = valoresExemplo(b, { duracao_s: b.duracao_recomendada_s[0] + 2, inicio_s: 3, zona: b.zona_padrao, ...extra });
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(readFileSync(join(PASTA_MOTION, b.caminho, 'bloco.html'), 'utf8'))}, 'inst', ${JSON.stringify(v)})`);
    assert.ok(ok, `${id}: sem timeline`);
    await pagina.evaluate('document.fonts.ready.then(() => true)');
  }
  it('os 6 montam no estilo com os valores de exemplo, sem texto vazando', async () => {
    for (const id of EXCLUSIVOS) {
      await montar(id);
      await pagina.evaluate(`window.desenho('inst', 1.5)`);
      assert.deepEqual(await pagina.evaluate<string[]>(`window.transborda('inst')`), [], id);
    }
  });
  it('formas-respirando: o mesmo quadro em duas execuções (desenho e PNG), e o desenho muda com o tempo', async () => {
    const quadro = async () => {
      await montar('formas-respirando', { duracao_s: 8 });
      const d = await pagina.evaluate<string>(`window.desenho('inst', 3.4)`);
      const png = (await pagina.screenshot({ type: 'png' })) as Uint8Array;
      return { d, png: Buffer.from(png).toString('base64') };
    };
    const a = await quadro();
    const b = await quadro();
    assert.ok(a.d.length > 100);
    assert.equal(a.d, b.d);
    assert.equal(a.png, b.png);
    assert.notEqual(await pagina.evaluate<string>(`window.desenho('inst', 5.4)`), a.d);
  });
});
