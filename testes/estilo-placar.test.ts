// Estilo Placar (V27): o estilo, a legenda em itálico com a fonte dos números, os 6 blocos
// exclusivos (cronômetro quadro a quadro no Chrome do motor), as regras do QA do estilo, o render
// `contorno-neon` e os músculos do `corpo`, o corte na batida (sintético e com uma faixa do acervo)
// e as cópias de vídeo da execução certa × errada.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION } from '../pacote/scripts/catalogo.ts';
import { carregarEstilo, gerarCss, validarEstilo } from '../pacote/scripts/estilo.ts';
import { LICENCAS_CONHECIDAS } from '../pacote/scripts/fontes.ts';
import { configDoEstilo } from '../pacote/scripts/legenda.ts';
import { analisarPlacar } from '../pacote/scripts/qa-placar.ts';
import { verificarRegras } from '../pacote/scripts/regras-nicho.ts';
import { arquivoRender, codigoIlustracao } from '../pacote/scripts/ilustracoes.ts';
import { cortarNaBatida, erroParaBatida, escolherDeslocamento, faseDaBatida, instantesDeCorte, monoParaAnalise, VIES_ONSET_S } from '../pacote/scripts/batida.ts';
import { planejarTrilha, TAXA } from '../pacote/scripts/mixagem.ts';
import { envoltoriaOnsets } from '../pacote/scripts/musica.ts';
import { trechosExecucao, videosExecucao } from '../pacote/scripts/execucao-placar.ts';
import { ocultaLegendaPorPadrao } from '../pacote/scripts/composicao.ts';
import { abrirChrome, binarioDisponivel, executarBinario, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { caminhoGsap, gravarAssets, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const FPS = 30;
const { estilo } = carregarEstilo('placar');
const cat = lerCatalogoMotion();
const porId = new Map(cat.blocos.map((b) => [b.id, b]));
const EXCLUSIVOS = ['cronometro-intervalo', 'series-reps', 'barra-esforco', 'carimbo-pr', 'execucao-certa-errada', 'pace-placar'];
const ENTRAM = ['titulo-impacto', 'gancho-cartaz', 'numero-gigante', 'card-numero', 'lista-progressiva', 'zoom-impacto', 'borrao-movimento', 'flash-transicao', 'contorno-pessoa', 'clones-pessoa', 'fundo-trocado', 'seta-desenhada', 'palavra-por-batida', 'fitas-cruzadas', 'antes-depois', 'cta-arroba', 'comentario-cta'];
const FICAM_FORA = ['texto-neon', 'card-vidro', 'prompt-digitando', 'timeline-editor', 'menu-lateral', 'citacao', 'frase-desfoque', 'grao-filme', 'palavra-pendulo'];

describe('estilo Placar (V27): o estilo', () => {
  it('placar.json é válido, com fontes OFL (Anton, Saira Semi Condensed, Saira Stencil One) e os campos do V20 ligados', () => {
    const bruto = JSON.parse(readFileSync(join(RAIZ, 'pacote', 'estilos', 'placar.json'), 'utf8')) as unknown;
    assert.deepEqual(validarEstilo(bruto), []);
    const f = estilo.tokens.fontes;
    assert.equal(f.display.familia, 'Anton');
    assert.equal(f.corpo.familia, 'Saira Semi Condensed');
    assert.equal(f.numeros?.familia, 'Saira Stencil One');
    for (const x of [f.display, f.corpo, f.legenda, f.numeros!]) assert.equal(LICENCAS_CONHECIDAS[x.familia], 'OFL-1.1', x.familia);
    assert.equal(estilo.movimento.ritmo.cortar_na_batida, true);
    assert.equal(estilo.tokens.tipografia?.tarja_inclinacao_graus, -6);
    assert.equal(estilo.tokens.faixa_seguranca, true);
    assert.equal(estilo.tokens.ilustracoes?.render, 'contorno-neon');
    assert.ok(!estilo.camera_e_legenda.looks?.sugeridos?.includes('quente'));
  });

  it('o CSS traz a tarja inclinada, a faixa de segurança e o corte na batida; o Dinâmico/Creator fica neutro', () => {
    const css = gerarCss(estilo);
    assert.match(css, /--tarja-inclinacao:\s*-6deg/);
    assert.match(css, /--faixa-seguranca:\s*1/);
    assert.match(css, /--cortar-na-batida:\s*1/);
    const base = gerarCss(carregarEstilo('dinamico-creator').estilo);
    assert.match(base, /--tarja-inclinacao:\s*0deg/);
    assert.match(base, /--faixa-seguranca:\s*0/);
  });

  it('a legenda entra em itálico com os números na fonte stencil; nos outros estilos o plano não muda', () => {
    const c = configDoEstilo(estilo);
    assert.equal(c.italico, true);
    assert.equal(c.fonteNumeros, 'var(--fonte-numeros)');
    for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) {
      const o = configDoEstilo(carregarEstilo(id).estilo);
      assert.equal(o.italico, undefined, id);
      assert.equal(o.fonteNumeros, undefined, id);
    }
  });

  it('regras de conteúdo: promessa e prescrição avisam, com o CREF e o aviso padrão', () => {
    const rc = estilo.regras_conteudo!;
    assert.equal(rc.conselho, 'CREF');
    assert.ok(rc.aviso_padrao);
    const oc = verificarRegras(rc, 'com esse treino é resultado garantido e você pode treinar com dor'.split(' '));
    assert.deepEqual([...new Set(oc.map((o) => o.codigo))].sort(), ['regra-nicho-prescricao', 'regra-nicho-promessa']);
    assert.deepEqual(verificarRegras(rc, 'faça três séries de doze com descanso de noventa segundos'.split(' ')), []);
  });
});

describe('estilo Placar (V27): catálogo e afinidade', () => {
  it('os 6 blocos exclusivos estão no fim do catálogo, só no Placar', () => {
    // Juntos, depois dos blocos de antes (integração: os de outros estilos de nicho podem vir antes ou depois).
    const pos = cat.blocos.findIndex((b) => b.id === EXCLUSIVOS[0]);
    assert.deepEqual(cat.blocos.slice(pos, pos + EXCLUSIVOS.length).map((b) => b.id), EXCLUSIVOS);
    assert.ok(pos > cat.blocos.findIndex((b) => b.id === 'assinatura-profissional'));
    for (const id of EXCLUSIVOS) assert.equal(porId.get(id)!.estilo_origem, 'placar', id);
  });
  it('os blocos que entram têm o placar na afinidade (ou valem em todos os estilos); os que ficam fora, não', () => {
    for (const id of ENTRAM) {
      const b = porId.get(id);
      assert.ok(b, id);
      assert.ok(!b.estilos || b.estilos.includes('placar'), `${id}: ${b.estilos}`);
    }
    for (const id of FICAM_FORA) {
      const b = porId.get(id);
      if (b?.estilos) assert.ok(!b.estilos.includes('placar'), id);
    }
  });
});

describe('estilo Placar (V27): QA do estilo', () => {
  const ev = (id: string, bloco: string, q: [number, number], parametros: Record<string, unknown> = {}) => ({ id, bloco, quadros: q, parametros });
  it('falha com dois carimbos de recorde e com o look quente; avisa do cronômetro que sai antes do zero', () => {
    const itens = analisarPlacar({
      eventos: [ev('a', 'carimbo-pr', [30, 90]), ev('b', 'carimbo-pr', [300, 360]), ev('c', 'cronometro-intervalo', [400, 460], { trabalho_s: 40, descanso_s: 20 })],
      looks: [{ look: 'quente', quadros: [100, 160] }, { look: 'pb', quadros: [200, 260] }],
      fps: FPS,
    });
    assert.deepEqual(
      itens.map((i) => [i.regra, i.estado]),
      [
        ['placar-carimbo-repetido', 'falha'],
        ['placar-look-quente', 'falha'],
        ['placar-cronometro-curto', 'aviso'],
      ],
    );
    assert.equal(itens[0]!.t, 10);
  });
  it('um carimbo e um cronômetro inteiro passam', () => {
    assert.deepEqual(analisarPlacar({ eventos: [ev('a', 'carimbo-pr', [30, 90]), ev('c', 'cronometro-intervalo', [100, 170], { trabalho_s: 2 })], looks: [], fps: FPS }), []);
  });
});

describe('estilo Placar (V27): ilustrações', () => {
  it('o render contorno-neon é colado na cena (mesmo mecanismo do V21)', () => {
    assert.equal(arquivoRender('contorno-neon'), 'render-contorno-neon.js');
    const cod = codigoIlustracao('corpo', 'contorno-neon');
    assert.match(cod, /B\.registrarRender\('contorno-neon'/);
    assert.match(cod, /B\.usarRender\("contorno-neon"\)/);
    assert.doesNotMatch(codigoIlustracao('corpo'), /B\.usarRender\("/);
  });
  it('o corpo tem a vista de costas e os 12 grupos musculares, com afinidade com o Placar', () => {
    const ils = JSON.parse(readFileSync(join(PASTA_MOTION, 'ilustracoes', 'ilustracoes.json'), 'utf8')) as { ilustracoes: { id: string; partes: string[]; opcoes: Record<string, string>; estilos: string[] }[] };
    const corpo = ils.ilustracoes.find((i) => i.id === 'corpo')!;
    const musculos = corpo.partes.filter((p) => p.startsWith('musculo['));
    assert.equal(musculos.length, 12);
    assert.ok(corpo.opcoes.vista);
    assert.equal(corpo.estilos, undefined); // vale em todos os estilos
    const js = readFileSync(join(PASTA_MOTION, 'ilustracoes', 'corpo.js'), 'utf8');
    for (const m of musculos) assert.ok(js.includes(`'${m}'`), m);
  });
});

describe('estilo Placar (V27): execução certa × errada', () => {
  it('a legenda some durante as duas janelas (tela cheia)', () => {
    assert.equal(ocultaLegendaPorPadrao('execucao-certa-errada', {}), true);
  });
  const e = { id: 'e05', bloco: 'execucao-certa-errada', quadros: [300, 420] as [number, number], parametros: { errado_s: 2, certo_s: -1 } };
  it('duas cópias do vídeo base, uma por lado, no trecho de cada lado (limitado à edição)', () => {
    assert.deepEqual(trechosExecucao(e, FPS, 30), { errado: 2, certo: 10 });
    assert.deepEqual(trechosExecucao({ ...e, parametros: { errado_s: 29 } }, FPS, 30), { errado: 26, certo: 10 });
    let n = 7;
    const v = videosExecucao(e, { fps: FPS, duracaoEdicaoS: 30, z: 31, tempo: 'data-start="10" data-duration="4"', trilha: () => n++ });
    assert.equal(v.length, 2);
    assert.match(v[0]!, /data-lado="errado".*data-media-start="2\.0000" data-track-index="7"/);
    assert.match(v[1]!, /data-lado="certo".*data-media-start="10\.0000" data-track-index="8"/);
    assert.deepEqual(videosExecucao({ ...e, bloco: 'card-numero' }, { fps: FPS, duracaoEdicaoS: 30, z: 1, tempo: '', trilha: () => 0 }), []);
  });
});

// ------------------------------------------------------------ corte na batida

/** Clique sintético (estéreo, 48 kHz): um estalo de 10 ms a cada batida, a partir de `faseS`. */
function cliques(bpm: number, faseS: number, duracaoS: number): Float32Array {
  const n = Math.round(duracaoS * TAXA);
  const out = new Float32Array(2 * n);
  const periodo = 60 / bpm;
  for (let t = faseS; t < duracaoS; t += periodo) {
    const i0 = Math.round(t * TAXA);
    for (let k = 0; k < 480 && i0 + k < n; k++) {
      const s = Math.sin((2 * Math.PI * 1800 * k) / TAXA) * Math.exp(-k / 90) * 0.8;
      out[2 * (i0 + k)] = s;
      out[2 * (i0 + k) + 1] = s;
    }
  }
  return out;
}

describe('estilo Placar (V27): corte na batida', () => {
  it('acha a fase de um clique sintético a 140 bpm (erro abaixo de 1 quadro)', () => {
    const pcm = cliques(140, 0.137, 30);
    const m = monoParaAnalise(pcm, TAXA, 0, 30);
    const o = envoltoriaOnsets(m.amostras, m.taxa);
    const f = faseDaBatida(o.valores, o.fps, 140);
    // O pico do fluxo sai ~40 ms antes do golpe (começo da janela da FFT): corrigido por VIES_ONSET_S.
    assert.ok(Math.abs(erroParaBatida(f.faseS + VIES_ONSET_S, 0.137, 140)) * FPS < 0.25, `fase ${f.faseS}`);
    assert.ok(f.forca > 3);
  });

  it('escolhe o deslocamento que põe mais cortes na batida (≤ 2 quadros), com |δ| ≤ meia batida', () => {
    const bpm = 120; // batida a cada 0,5 s
    const d = escolherDeslocamento([1.1, 2.1, 3.1, 4.37], { inicioS: 10, faseS: 0, bpm, fps: FPS });
    assert.ok(Math.abs(d.deslocamentoS) <= 0.25);
    assert.equal(d.naBatida, 3);
    for (const a of d.acertos.slice(0, 3)) assert.ok(Math.abs(a.erroQuadros) <= 2, `${a.t}: ${a.erroQuadros}`);
  });

  it('desloca o começo da trilha e refaz os segmentos (clique sintético, plano da trilha)', () => {
    const pcm = cliques(140, 0.05, 60);
    const faixa = { duracao_s: 60, viradas_s: [], drops_s: [] };
    const pt = planejarTrilha(faixa, 20, []);
    const instantes = instantesDeCorte({ juncoes: [{ t: 3.21 }, { t: 9.9 }] }, { eventos: [{ quadros: [150, 200] }] });
    const r = cortarNaBatida(pt, pcm, { taxa: TAXA, bpm: 140, duracaoFaixaS: 60, duracaoEdicaoS: 20, instantes, fps: FPS, crossfadeS: 0.4 });
    assert.equal(r.plano.segmentos[0]!.faixaIni, r.relatorio.inicioS);
    assert.ok(r.relatorio.inicioS >= 0);
    assert.ok(r.relatorio.naBatida >= 1);
    // Cada instante dado como na batida cai a ≤ 2 quadros de um clique de verdade.
    for (const a of r.relatorio.acertos.filter((x) => x.naBatida)) {
      assert.ok(Math.abs(erroParaBatida(r.relatorio.inicioS + a.t, 0.05, 140)) * FPS <= 2 + 1e-6, `${a.t}`);
    }
  });

  const FAIXA = join(RAIZ, 'pacote', 'som', 'faixas', 'high-technologic-beat-explosion.mp3');
  const pularFaixa = !existsSync(FAIXA) || !binarioDisponivel('ffmpeg') ? 'sem a faixa do acervo (high-technologic-beat-explosion) ou sem ffmpeg no motor' : false;
  it('com uma faixa do acervo (140 bpm): os cortes dados como na batida caem a ≤ 2 quadros de um pico real da faixa', { skip: pularFaixa }, async () => {
    const tmp = mkdtempSync(join(tmpdir(), 'seueditor-batida-'));
    try {
      const f32 = join(tmp, 'faixa.f32');
      await executarBinario('ffmpeg', ['-v', 'error', '-y', '-i', FAIXA, '-t', '70', '-f', 'f32le', '-ac', '2', '-ar', String(TAXA), f32], { timeoutMs: 60_000 });
      const b = readFileSync(f32);
      const pcm = new Float32Array(b.buffer, b.byteOffset, b.length / 4);
      const pt = planejarTrilha({ duracao_s: 70, viradas_s: [], drops_s: [] }, 32, []);
      const instantes = [0.1, 2.1, 5.16, 6.23, 10.9, 12.53, 14.1, 16.57, 19.17, 20.1, 22.09, 23.3, 24.91, 27.86, 29.6];
      const r = cortarNaBatida(pt, pcm, { taxa: TAXA, bpm: 140, duracaoFaixaS: 70, duracaoEdicaoS: 32, instantes, fps: FPS, crossfadeS: 0.4 });
      assert.ok(r.relatorio.forca > 3, `grade fraca: ${r.relatorio.forca}`);
      assert.ok(r.relatorio.naBatida >= 3, `só ${r.relatorio.naBatida} cortes na batida`);
      // Prova independente (no domínio das amostras, sem a FFT): a energia em janelas de 5 ms da faixa
      // tem um salto forte (ataque de bumbo/caixa) a ≤ 2 quadros de cada corte dado como na batida.
      const J = TAXA / 200;
      const nJ = Math.floor(pcm.length / 2 / J);
      const rms = new Float64Array(nJ);
      for (let j = 0; j < nJ; j++) {
        let s2 = 0;
        for (let k = 0; k < J; k++) {
          const x = (pcm[2 * (j * J + k)]! + pcm[2 * (j * J + k) + 1]!) / 2;
          s2 += x * x;
        }
        rms[j] = Math.sqrt(s2 / J);
      }
      const salto = Array.from({ length: nJ }, (_, j) => (j >= 2 ? Math.max(0, rms[j]! - rms[j - 2]!) : 0));
      // Os ataques fortes (picos locais do salto) no trecho que a edição usa, e o erro de cada um para a
      // grade escolhida. O deslocamento da grade que junta mais ataques (janela de ±20 ms) tem de estar a
      // ≤ 2 quadros de zero: a grade cai no golpe da música, não no contratempo.
      const ini = Math.floor(r.relatorio.inicioS * 200);
      const fim = Math.min(nJ - 1, Math.ceil((r.relatorio.inicioS + 32) * 200));
      const ord = salto.slice(ini, fim).sort((x, y) => x - y);
      const limiar = ord[Math.floor(0.95 * ord.length)]!;
      const erros: number[] = [];
      for (let j = ini + 1; j < fim; j++) {
        if (salto[j]! > limiar && salto[j]! > salto[j - 1]! && salto[j]! >= salto[j + 1]!) erros.push(erroParaBatida(j / 200, r.relatorio.faseS, 140));
      }
      assert.ok(erros.length > 30, `poucos ataques: ${erros.length}`);
      const periodo = 60 / 140;
      let melhor = { d: 0, n: -1 };
      for (let d = -periodo / 2; d < periodo / 2; d += 0.005) {
        const n = erros.filter((e) => Math.abs(erroParaBatida(e, d, 140)) <= 0.02).length;
        if (n > melhor.n) melhor = { d, n };
      }
      assert.ok(Math.abs(melhor.d) * FPS <= 2, `a grade está ${(melhor.d * 1000).toFixed(0)} ms fora dos ataques (${melhor.n} de ${erros.length})`);
      // E cada corte dado como na batida está a ≤ 2 quadros da grade.
      for (const a of r.relatorio.acertos.filter((x) => x.naBatida)) assert.ok(Math.abs(a.erroQuadros) <= 2, `${a.t}: ${a.erroQuadros}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });
});

// ------------------------------------------------------------ cronômetro no Chrome do motor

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
const PULAR = falta();

const PAGINA = `<!doctype html><html><head><meta charset="utf-8">
<link rel="stylesheet" href="assets/estilo.css"><script src="assets/gsap.min.js"></script><script src="assets/seueditor-bloco.js"></script>
<style>html,body{margin:0;background:#333}#main{position:relative;width:1080px;height:1920px;overflow:hidden}</style></head>
<body><div id="main" data-composition-id="main"></div>
<script>
window.montar = function (texto, inst, valores) {
  var main = document.getElementById('main');
  main.innerHTML = '';
  window.__timelines = {};
  var t = document.createElement('template'); t.innerHTML = texto.split('__BLOCO__').join(inst);
  var conteudo = t.content.querySelector('template').content;
  var host = document.createElement('div'); host.style.cssText = 'position:absolute;inset:0';
  main.appendChild(host);
  var scripts = [];
  Array.prototype.forEach.call(conteudo.childNodes, function (n) { if (n.nodeName === 'SCRIPT') scripts.push(n.textContent); else host.appendChild(n.cloneNode(true)); });
  window.__hyperframes = { getVariables: function () { return valores; } };
  scripts.forEach(function (c) { var s = document.createElement('script'); s.textContent = c; host.appendChild(s); });
  return !!window.__timelines[inst];
};
window.valores = function (inst, n) {
  var tl = window.__timelines[inst], el = document.getElementById(inst + '-digitos'), out = [];
  for (var q = 0; q < n; q++) { tl.seek(q / 30 + 0.0005, false); out.push(el.getAttribute('data-valor')); }
  return out;
};
</script></body></html>`;

describe('estilo Placar (V27): cronômetro no Chrome do motor', { skip: PULAR ? `${PULAR}. Instale o motor de desenvolvimento ou defina SEUEDITOR_MOTOR.` : false }, () => {
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;
  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-placar-'));
    gravarAssets({ id: 'placar', nome: 'Placar', perfil: null, estilo: 'placar' }, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  it('40 s de trabalho + 20 de descanso: cada quadro de 1 minuto mostra o segundo certo (erro 0 quadro) e é determinístico', async () => {
    const html = readFileSync(join(PASTA_MOTION, 'blocos', 'cronometro-intervalo', 'bloco.html'), 'utf8');
    const v = { duracao_s: 60, inicio_s: 0, zona: 'terco-superior', trabalho_s: 40, descanso_s: 20, rotulo_trabalho: 'TRABALHO', rotulo_descanso: 'DESCANSO' };
    const ler = async () => {
      assert.ok(await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(html)}, 'inst', ${JSON.stringify(v)})`));
      return pagina.evaluate<string[]>(`window.valores('inst', 1800)`);
    };
    const a = await ler();
    const esperado = Array.from({ length: 1800 }, (_, q) => {
      const resta = q < 1200 ? Math.ceil((1200 - q) / 30) : Math.ceil((1800 - q) / 30);
      return `${Math.floor(resta / 60)}:${String(resta % 60).padStart(2, '0')}`;
    });
    const erros = a.map((x, q) => (x === esperado[q] ? null : `${q}: ${x} ≠ ${esperado[q]}`)).filter(Boolean);
    assert.deepEqual(erros, []);
    assert.deepEqual(await ler(), a);
  });
});
