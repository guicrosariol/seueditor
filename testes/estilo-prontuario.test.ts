// Estilo Prontuário (V23, saúde): o JSON e os tokens, as regras de conteúdo (CFM), os 6 blocos
// exclusivos no catálogo, o render `traco-clinico` das ilustrações (colado na cena, sem efeito nos
// outros estilos), as 3 ilustrações novas (coração, dente, coluna), o QA do estilo
// (qa-prontuario.ts) e, no Chrome do motor, a linha-ecg no pico, o determinismo dos blocos e o
// traço clínico. A parte no Chrome é pulada sem o motor de desenvolvimento.

import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { lerPadroes, PASTA_PADROES_CENA } from '../pacote/scripts/cenas.ts';
import { gerarCss, luminancia, PASTA_ESTILOS_BASE, validarEstilo, variaveisCss, type Estilo } from '../pacote/scripts/estilo.ts';
import { LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { arquivoRender, codigoIlustracao, conferirRotulosNaFala, htmlComIlustracao, lerIlustracoes, textosDaCena } from '../pacote/scripts/ilustracoes.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { analisarProntuario, PICO_LINHA_ECG_S, type EventoProntuario } from '../pacote/scripts/qa-prontuario.ts';
import { ocultaLegendaPorPadrao } from '../pacote/scripts/composicao.ts';
import { analisarRegrasNicho, verificarRegras } from '../pacote/scripts/regras-nicho.ts';
import { gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';
import { MARCA_PRONTUARIO } from '../ferramentas/v23/quadros.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const ler = (id: string): Estilo => JSON.parse(readFileSync(join(PASTA_ESTILOS_BASE, `${id}.json`), 'utf8')) as Estilo;
const pront = (): Estilo => ler('prontuario');
const vars = (e: Estilo) => new Map(variaveisCss(e).map((v) => [v.nome, v.valor]));
const contraste = (a: string, b: string) => {
  const [x, y] = [luminancia(a), luminancia(b)].sort((m, n) => n - m) as [number, number];
  return (x + 0.05) / (y + 0.05);
};
const falar = (texto: string, passo = 0.4) => texto.split(' ').map((t, i) => ({ texto: t, inicio: i * passo, fim: i * passo + passo * 0.9 }));
const QUATRO = ['dinamico-creator', 'editorial', 'pop-cor', 'tech-mono'];
const EXCLUSIVOS = ['linha-ecg', 'laudo', 'faixa-referencia', 'mito-fato', 'carimbo-medico', 'regua-medida'];

// ---------------------------------------------------------------- estilo

describe('estilo Prontuário (V23): JSON e tokens', () => {
  it('valida no schema, com "quando_usar", fundo papel claro e ECG, filete à esquerda e traço clínico', () => {
    const e = pront();
    assert.deepEqual(validarEstilo(e), []);
    assert.equal(e.id, 'prontuario');
    assert.ok((e.quando_usar ?? '').length > 40);
    assert.ok(luminancia(e.tokens.cores.fundo) > 0.8);
    assert.equal(e.tokens.textura, 'papel-ecg');
    assert.equal(e.tokens.ilustracoes?.render, 'traco-clinico');
    assert.equal(e.camera_e_legenda.legenda.progressiva?.filete_lado, 'esquerda');
    assert.equal(e.camera_e_legenda.layout_padrao, 'dividida-grafico-em-cima');
  });

  it('contraste: texto no papel, branco no acento, acento e alerta legíveis no card branco', () => {
    const c = pront().tokens.cores;
    assert.ok(contraste(c.texto, c.fundo) >= 7);
    assert.ok(contraste(c.sobre_acento, c.acento) >= 4.5);
    assert.ok(contraste(c.acento, c.superficie) >= 4.5);
    assert.ok(contraste(c.alerta, c.superficie) >= 3);
    assert.ok(contraste(c.acento_2, c.superficie) >= 4.5);
  });

  it('o CSS do Prontuário tem exatamente as variáveis de TOKENS.md, na mesma ordem (mais as cores extras)', () => {
    const doc = [...readFileSync(join(PASTA_ESTILOS_BASE, 'TOKENS.md'), 'utf8').matchAll(/^\| `(--[a-z0-9-]+)` \|/gm)].map((m) => m[1]!);
    const extras = new Set(['--cor-grade-ecg', '--cor-grade-ecg-fina', '--cor-monitor', '--cor-monitor-fundo']);
    const noCss = [...gerarCss(pront()).matchAll(/^\s+(--[a-z0-9-]+):/gm)].map((m) => m[1]!).filter((v) => !extras.has(v));
    assert.deepEqual(noCss, doc);
    assert.equal(pront().tokens.ilustracoes?.render, 'traco-clinico');
  });

  it('os 4 estilos do pacote não mudam: sem regras de conteúdo e com as ilustrações chapadas', () => {
    for (const id of QUATRO) {
      const e = ler(id);
      assert.deepEqual(validarEstilo(e), [], id);
      assert.equal(e.regras_conteudo, undefined, id);
      assert.equal(arquivoRender(e.tokens.ilustracoes?.render), null, id);
    }
  });

  it('fontes OFL do Google Fonts: Manrope e IBM Plex Mono', () => {
    const f = pront().tokens.fontes;
    assert.equal(f.display.familia, 'Manrope');
    assert.equal(f.numeros?.familia, 'IBM Plex Mono');
    assert.equal(LICENCAS_CONHECIDAS['Manrope'], 'OFL-1.1');
    assert.equal(LICENCAS_CONHECIDAS['IBM Plex Mono'], 'OFL-1.1');
  });

  it('som: só climas e famílias de SFX do acervo do pacote, sutil, sem whoosh nem impacto', () => {
    const acervo = JSON.parse(readFileSync(join(RAIZ, 'pacote', 'som', 'catalogo.json'), 'utf8')) as { faixas: { clima: string | string[] }[]; sfx: { familia: string }[] };
    const s = pront().som;
    for (const c of s.musica.climas) assert.ok(acervo.faixas.some((f) => ([] as string[]).concat(f.clima).includes(c)), `clima ${c}`);
    for (const f of s.sfx.familias) assert.ok(acervo.sfx.some((x) => x.familia === f), `família ${f}`);
    assert.ok(!s.sfx.familias.some((f) => /whoosh|impacto/.test(f)));
  });
});

// ---------------------------------------------------------------- regras de conteúdo (CFM)

describe('Prontuário: regras de conteúdo (CFM)', () => {
  const rc = pront().regras_conteudo!;
  it('conselho, norma, credencial e aviso exigidos', () => {
    assert.match(rc.conselho ?? '', /CRM/);
    assert.match(rc.norma ?? '', /2\.336\/2023/);
    assert.deepEqual([...(rc.exigidos ?? [])].sort(), ['aviso', 'credencial']);
    assert.equal(rc.aviso_padrao, 'Conteúdo informativo. Não substitui uma consulta.');
  });
  it('acha promessa, sensacionalismo e "melhor médico" num roteiro ruim', () => {
    const o = verificarRegras(rc, falar('Esse tratamento é 100% garantido, o milagre que os médicos não contam: cura definitiva e sem risco. Eu sou o melhor médico da cidade'));
    const regras = new Set(o.map((x) => x.regra));
    assert.ok(regras.has('promessa'), JSON.stringify(o));
    assert.ok(regras.has('sensacionalismo'));
    assert.ok(regras.has('melhor-medico'));
  });
  it('sem falso positivo num roteiro correto com números de exame', () => {
    const fala = 'A sua glicemia deu 126 mg/dL e o normal é até 99. Isso pede uma nova dosagem: converse com o seu médico. Procure atendimento se tiver sintomas';
    assert.deepEqual(verificarRegras(rc, falar(fala)), []);
  });
  it('o carimbo-medico conta como a credencial na tela', () => {
    const base = { regras: rc, palavras: falar('cada caso é um caso'), credencial: { conselho: 'CRM', uf: 'SP', registro: '123456', rqe: '7890' } };
    const aviso = { id: 'a', bloco: 'assinatura-profissional', parametros: { modo: 'aviso' } };
    const sem = analisarRegrasNicho({ ...base, eventos: [aviso] as never });
    assert.ok(sem.some((x) => x.regra === 'assinatura-ausente'));
    const com = analisarRegrasNicho({ ...base, eventos: [aviso, { id: 'c', bloco: 'carimbo-medico', parametros: { tamanho: 'pequeno' } }] as never });
    assert.ok(!com.some((x) => x.regra === 'assinatura-ausente'), JSON.stringify(com));
  });
});

// ---------------------------------------------------------------- catálogo

describe('Prontuário: blocos no catálogo (V23)', () => {
  const cat = lerCatalogoMotion();
  const porId = new Map(cat.blocos.map((b) => [b.id, b]));
  it('os 6 exclusivos estão no fim do catálogo, só com o Prontuário', () => {
    // Juntos, na ordem, depois dos blocos de antes (integração: os de outros estilos de nicho podem vir depois).
    const pos = cat.blocos.findIndex((b) => b.id === EXCLUSIVOS[0]);
    assert.deepEqual(cat.blocos.slice(pos, pos + EXCLUSIVOS.length).map((b) => b.id), EXCLUSIVOS);
    assert.ok(pos > cat.blocos.findIndex((b) => b.id === 'assinatura-profissional'));
    for (const id of EXCLUSIVOS) {
      assert.deepEqual(porId.get(id)!.estilos, ['prontuario'], id);
      assert.ok(existsSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html')), id);
    }
    assert.equal(porId.get('linha-ecg')!.sfx[0]!.t, PICO_LINHA_ECG_S);
  });
  it('os blocos que ficam fora não ganharam o Prontuário; os que entram não têm lista que o exclua', () => {
    for (const id of ['glitch-rgb', 'texto-glitch', 'texto-neon', 'scanlines', 'rasgo-papel', 'clones-pessoa', 'texto-espalhado', 'fitas-cruzadas', 'titulo-impacto', 'hud-rastreamento']) {
      assert.ok(!(porId.get(id)!.estilos ?? []).includes('prontuario'), id);
    }
    for (const id of ['legenda-palavra-ativa', 'lista-progressiva', 'card-numero', 'antes-depois', 'seta-desenhada', 'circulo-desenhado', 'rotulo-pilula', 'pergunta-resposta', 'comparacao-numeros', 'fluxo-passos', 'linha-do-tempo', 'notificacao', 'cta-arroba', 'callout-rosto']) {
      const b = porId.get(id);
      if (!b) continue;
      assert.ok(!b.estilos || b.estilos.includes('prontuario'), id);
    }
  });
});

// ---------------------------------------------------------------- ilustrações

describe('Prontuário: legenda sob a linha-ecg', () => {
  it('some na linha-ecg em tela cheia (transição e plana) e fica no sublinhado', () => {
    assert.equal(ocultaLegendaPorPadrao('linha-ecg', {}), true);
    assert.equal(ocultaLegendaPorPadrao('linha-ecg', { modo: 'plana' }), true);
    assert.equal(ocultaLegendaPorPadrao('linha-ecg', { modo: 'sublinhado' }), false);
    assert.equal(ocultaLegendaPorPadrao('laudo', {}), false);
  });
});

describe('Prontuário: ilustrações (V23)', () => {
  const ils = lerIlustracoes();
  it('coração, dente e coluna: partes, exemplo com rótulos da fala, afinidade com os 4 estilos e o Prontuário', () => {
    for (const id of ['coracao', 'dente', 'coluna']) {
      const i = ils.find((x) => x.id === id)!;
      assert.ok(i, id);
      assert.ok(i.partes.length >= 3, id);
      assert.deepEqual([...i.estilos].sort(), [...QUATRO, 'prontuario'].sort(), id);
      assert.ok(conferirRotulosNaFala(textosDaCena(i.exemplo.padrao, i.exemplo.parametros), i.exemplo.fala).ok, id);
    }
    for (const id of ['rosto-anatomia', 'corpo', 'produto']) assert.ok(ils.find((x) => x.id === id)!.estilos.includes('prontuario'), id);
  });
  it('o render traco-clinico vai colado na cena (um arquivo próprio) e trocar a ilustração não deixa resto', () => {
    assert.equal(arquivoRender('traco-clinico'), 'render-traco-clinico.js');
    assert.match(codigoIlustracao('coracao', 'traco-clinico'), /B\.registrarRender\('traco-clinico'/);
    assert.match(codigoIlustracao('coracao', 'traco-clinico'), /B\.usarRender\("traco-clinico"\)/);
    assert.doesNotMatch(codigoIlustracao('coracao'), /traco-clinico/);
    const padrao = readFileSync(join(PASTA_PADROES_CENA, lerPadroes().find((p) => p.id === 'ilustracao-rotulada')!.arquivo), 'utf8');
    const um = htmlComIlustracao(padrao, 'coracao', 'traco-clinico');
    const dois = htmlComIlustracao(um, 'dente', 'traco-clinico');
    assert.equal(dois, htmlComIlustracao(padrao, 'dente', 'traco-clinico'));
  });
});

// ---------------------------------------------------------------- QA do estilo

describe('Prontuário: QA do estilo (qa-prontuario.ts)', () => {
  const fps = 30;
  const ev = (id: string, bloco: string, a: number, b: number, parametros: Record<string, unknown> = {}, nota?: string): EventoProntuario => ({ id, bloco, quadros: [Math.round(a * fps), Math.round(b * fps)], parametros, ...(nota ? { nota } : {}) });
  const palavras = falar('a sua glicemia deu 126 e o normal é até 99 então vamos repetir o exame');
  const regras = (x: ReturnType<typeof analisarProntuario>) => x.map((i) => i.regra).sort();

  it('mito-fato sem fonte reprova; com fonte passa', () => {
    const r = analisarProntuario({ eventos: [ev('m', 'mito-fato', 1, 4, { mito: 'x', fato: 'y' })], juncoes: [], palavras, fps });
    assert.equal(r[0]!.regra, 'mito-fato-sem-fonte');
    assert.equal(r[0]!.estado, 'falha');
    assert.deepEqual(analisarProntuario({ eventos: [ev('m', 'mito-fato', 1, 4, { mito: 'x', fato: 'y', fonte: 'diretriz SBC 2025' })], juncoes: [], palavras, fps }), []);
  });
  it('número do laudo que não se ouve avisa; o que se ouve passa', () => {
    assert.deepEqual(analisarProntuario({ eventos: [ev('l', 'laudo', 1, 4, { achado: 'glicemia 126 mg/dL', referencia: 'até 99 mg/dL' })], juncoes: [], palavras, fps }), []);
    const r = analisarProntuario({ eventos: [ev('l', 'laudo', 1, 4, { achado: 'glicemia 140 mg/dL' })], juncoes: [], palavras, fps });
    assert.deepEqual(regras(r), ['valor-fora-da-fala']);
    assert.deepEqual(r[0]!.medidas!.faltando, ['140']);
  });
  it('linha-ecg: o corte no pico (até 1 quadro) passa; longe dele avisa com o início certo', () => {
    const e = ev('e', 'linha-ecg', 2, 3);
    assert.deepEqual(analisarProntuario({ eventos: [e], juncoes: [2.4 + 1 / fps], palavras, fps }), []);
    const r = analisarProntuario({ eventos: [e], juncoes: [2.6], palavras, fps });
    assert.deepEqual(regras(r), ['linha-ecg-fora-do-corte']);
    assert.match(r[0]!.dica!, /2,20|2\.20/);
    // O sublinhado não é transição.
    assert.deepEqual(analisarProntuario({ eventos: [ev('e', 'linha-ecg', 2, 3, { modo: 'sublinhado' })], juncoes: [], palavras, fps }), []);
  });
  it('antes-depois sem nota, look de cor, bloco fora do tom e especialidade sem RQE avisam', () => {
    const r = analisarProntuario({
      eventos: [ev('a', 'antes-depois', 1, 3), ev('z', 'zoom-impacto', 3, 4), ev('c', 'carimbo-medico', 0, 3, { especialidade: 'Cardiologia' })],
      looks: [{ look: 'tinta', quadros: [60, 120] }, { look: 'pb', quadros: [150, 180] }],
      juncoes: [],
      palavras,
      fps,
      credencial: { conselho: 'CRM', uf: 'SP', registro: '123456' },
    });
    assert.deepEqual(regras(r), ['antes-depois-sem-nota', 'bloco-fora-do-tom', 'look-fora-do-estilo', 'rqe-ausente']);
    assert.ok(r.every((x) => x.estado === 'aviso'));
  });
});

// ---------------------------------------------------------------- Chrome

function falta(): string | false {
  if (!binarioDisponivel('chrome')) return 'sem Chrome no motor';
  if (!existsSync(join(pastaMotor(), 'runtime', 'hyperframes', 'node_modules', 'puppeteer-core', 'package.json'))) return 'sem puppeteer-core';
  return false;
}
const FALTA = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#888}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  window.__seueditorAvisos = [];
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) { if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else main.appendChild(n.cloneNode(true)); });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; main.appendChild(s); });
  return !!window.__timelines[inst];
};
window.op = function (el) { var o = 1; while (el && el.id !== 'main') { o *= parseFloat(getComputedStyle(el).opacity); el = el.parentElement; } return o; };
</script></body></html>`;

describe('Prontuário no Chrome (V23): blocos e traço clínico', { skip: FALTA ? `${FALTA}. Defina SEUEDITOR_MOTOR.` : false }, () => {
  const cat = lerCatalogoMotion();
  let pasta: string;
  let nav: NavegadorChrome;
  let p: PaginaChrome;
  const bloco = (id: string) => readFileSync(join(PASTA_MOTION, 'blocos', id, 'bloco.html'), 'utf8');
  const exemplo = (id: string, extra: Record<string, unknown> = {}) => {
    const b = cat.blocos.find((x) => x.id === id)!;
    const v: Record<string, unknown> = { duracao_s: Math.min(b.duracao_recomendada_s[1], 4), inicio_s: 0, zona: b.zona_padrao };
    for (const [k, x] of Object.entries(b.parametros)) v[k] = x.exemplo;
    return { ...v, ...extra };
  };
  const montar = async (texto: string, valores: Record<string, unknown>) => {
    const ok = await p.evaluate<boolean>(`window.montar(${JSON.stringify(texto)}, 'b', ${JSON.stringify(valores)})`);
    assert.ok(ok);
    await p.evaluate('document.fonts.ready.then(() => new Promise((r) => setTimeout(r, 150)))');
  };
  const seek = (t: number) => p.evaluate(`window.__timelines.b.seek(${t}, false); 0`);
  const foto = async () => createHash('sha256').update((await p.screenshot({ type: 'png' })) as Uint8Array).digest('hex');

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-prontuario-chrome-'));
    gravarAssets(MARCA_PRONTUARIO, join(pasta, 'assets'));
    gravarAssets(MARCAS.find((m) => m.id === 'editorial')!, join(pasta, 'editorial', 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    writeFileSync(join(pasta, 'editorial', 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    p = await nav.newPage();
    await p.setViewport({ width: 1080, height: 1920 });
    await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  it('linha-ecg: o ponto do pico acende exatamente no quadro de 0,40 s (nem um quadro antes)', async () => {
    await montar(bloco('linha-ecg'), exemplo('linha-ecg', { duracao_s: 1, texto: '' }));
    const brilho = async (t: number) => {
      await seek(t);
      return p.evaluate<number>("parseFloat(getComputedStyle(document.getElementById('b-brilho')).opacity)");
    };
    assert.equal(await brilho(PICO_LINHA_ECG_S - 1 / 30), 0);
    assert.ok((await brilho(PICO_LINHA_ECG_S)) > 0.3);
  });

  it('os 6 blocos montam sem aviso, e o mesmo quadro dá o mesmo PNG por outro caminho', async () => {
    for (const id of EXCLUSIVOS) {
      const v = exemplo(id);
      await montar(bloco(id), v);
      const avisos = await p.evaluate<string[]>('(window.SeuEditor.qa.avisos() || []).map(function (a) { return a.codigo; })');
      assert.deepEqual(avisos, [], id);
      const t = Number(v.duracao_s) - 0.5;
      await seek(t);
      const h1 = await foto();
      await montar(bloco(id), v);
      await seek(0.1);
      await seek(t);
      assert.equal(await foto(), h1, id);
    }
  });

  it('mito-fato sem fonte não desenha e avisa; carimbo vazio avisa credencial-ausente', async () => {
    await montar(bloco('mito-fato'), exemplo('mito-fato', { fonte: '' }));
    assert.deepEqual(await p.evaluate<string[]>('window.SeuEditor.qa.avisos().map(function (a) { return a.codigo; })'), ['mito-fato-sem-fonte']);
    await montar(bloco('carimbo-medico'), exemplo('carimbo-medico', { nome: '', credencial: '' }));
    assert.deepEqual(await p.evaluate<string[]>('window.SeuEditor.qa.avisos().map(function (a) { return a.codigo; })'), ['credencial-ausente']);
  });

  it('traço clínico: no Prontuário a ilustração sai em linha azul sobre branco; no Editorial, chapada como antes', async () => {
    const padrao = readFileSync(join(PASTA_PADROES_CENA, lerPadroes().find((x) => x.id === 'ilustracao-rotulada')!.arquivo), 'utf8');
    // O `cena criar` cola o render do estilo do plano: no Prontuário o traco-clinico; no Editorial, nenhum.
    const comRender = htmlComIlustracao(padrao, 'coracao', 'traco-clinico');
    const semRender = htmlComIlustracao(padrao, 'coracao', null);
    const i = lerIlustracoes().find((x) => x.id === 'coracao')!;
    const ex = i.exemplo.parametros as Record<string, unknown>;
    const lista = (x: unknown) => (Array.isArray(x) ? x.join('\n') : x);
    const valores = { ...Object.fromEntries(Object.entries(ex).filter(([k]) => k !== 'ancoras').map(([k, x]) => [k, lista(x)])), duracao_s: 4, inicio_s: 0, zona: 'tela-cheia', marcas: '0.7\n1.9' };
    const traco = async (html: string) => {
      await montar(html, valores);
      await seek(3.2);
      return p.evaluate<{ render: string; azuis: number }>(`(function () {
        var azul = getComputedStyle(document.documentElement).getPropertyValue('--cor-acento-2').trim().toLowerCase();
        var n = 0;
        document.querySelectorAll('#main svg [stroke]').forEach(function (el) { if (String(el.getAttribute('stroke')).toLowerCase() === azul) n++; });
        var g = document.querySelector('#main svg [data-render]');
        return { render: g ? g.getAttribute('data-render') : 'chapado', azuis: n };
      })()`);
    };
    const a = await traco(comRender);
    assert.equal(a.render, 'traco-clinico');
    assert.ok(a.azuis > 5, JSON.stringify(a));
    await p.goto(pathToFileURL(join(pasta, 'editorial', 'pagina.html')).href, { waitUntil: 'load' });
    const b = await traco(semRender);
    assert.equal(b.render, 'chapado');
    await p.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
});
