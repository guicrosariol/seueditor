// Blocos com rastreamento (T15, D22 blocos 11 a 13): catálogo, critério do
// fallback (avaliarTrecho no Node), e no Chrome do motor: o mesmo veredito no
// bloco (SeuEditor.avaliarRastreamento), max_chars, safe zone do callout em todos
// os quadros, fallback com aviso, suavização e o ataque do movimento no SFX.
// A parte no Chrome é pulada sem o motor de desenvolvimento; a parte com o
// corpus real é pulada sem os rosto.json do projeto do corpus.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { pathToFileURL } from 'node:url';
import { lerCatalogoMotion, PASTA_MOTION, type BlocoMotion } from '../pacote/scripts/catalogo.ts';
import { abrirChrome, binarioDisponivel, pastaMotor, type NavegadorChrome, type PaginaChrome } from '../pacote/scripts/motor.ts';
import { avaliarTrecho, LIMIARES_RASTREAMENTO, lerRosto, type AmostraRosto, type ArquivoRosto } from '../pacote/scripts/rastreamento.ts';
import { PAGINA_MEDIDA } from '../ferramentas/blocos-rastreamento/pagina.ts';
import { caminhoGsap, gravarAssets, MARCAS, RAIZ } from '../ferramentas/vitrine/montagem.ts';

const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;

const Q = 1 / 30;
const cat = lerCatalogoMotion();
const porId = new Map(cat.blocos.map((b) => [b.id, b]));
const IDS = ['texto-atras-pessoa', 'callout-rosto', 'spotlight-rosto'];
const html = (b: BlocoMotion) => readFileSync(join(PASTA_MOTION, b.caminho, 'bloco.html'), 'utf8');
const PROJETO = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06', 'rastreamento');
const SAFE = { esq: 64, dir: 1080 - 150, topo: 240, base: 1920 - 440 };

// ------------------------------------------------------------ rosto sintético

type Opcoes = { confianca?: number; detectado?: boolean; pessoa?: boolean; centro?: (t: number) => { x: number; y: number }; largura?: number };

/** Amostra com rosto de largura `w` (0–1) centrado em (x, y) (centro da caixa), com zonas e pessoa. */
function amostra(t: number, x: number, y: number, o: Opcoes = {}): AmostraRosto {
  const w = o.largura ?? 0.32;
  const h = w * 0.62;
  const cx = (v: number) => Math.min(1, Math.max(0, v));
  const caixa = (a: number, b: number, c: number, d: number) => {
    const x0 = cx(a), y0 = cx(b), x1 = cx(a + c), y1 = cx(b + d);
    return x1 > x0 && y1 > y0 ? { x: x0, y: y0, w: x1 - x0, h: y1 - y0 } : null;
  };
  if (o.detectado === false) {
    return { t, detectado: false, confianca: null, interpolado: false, caixa: null, olhos: null, pontos: null, rotacao: null, zonas: null, pessoa: o.pessoa === false ? null : { caixa: { x: 0.1, y: 0.3, w: 0.8, h: 0.7 } } } as unknown as AmostraRosto;
  }
  const olho = { x, y: y - 0.1 * h };
  return {
    t,
    detectado: true,
    confianca: o.confianca ?? 0.95,
    interpolado: false,
    caixa: caixa(x - w / 2, y - h / 2, w, h),
    olhos: { esquerdo: { x: x - 0.07, y: olho.y }, direito: { x: x + 0.07, y: olho.y }, centro: olho },
    pontos: { nariz: { x, y }, boca: { x, y: y + 0.2 * h }, queixo: { x, y: y + 0.45 * h }, testa: { x, y: y - 0.5 * h } },
    rotacao: { yaw: 0, pitch: 0, roll: 0 },
    zonas: { rosto: caixa(x - w / 2 - 0.18 * w, y - h / 2 - 0.4 * h, 1.36 * w, 1.52 * h), olhos: caixa(x - 0.4 * w, olho.y - 0.08, 0.8 * w, 0.06), boca: caixa(x - 0.15 * w, y + 0.15 * h, 0.3 * w, 0.05) },
    pessoa: o.pessoa === false ? null : { caixa: caixa(x - 0.4, y - h / 2 - 0.4 * h, 0.8, 1) },
  } as unknown as AmostraRosto;
}

/** Rosto da edição sintético: amostras de 0,1 s em [0, dur]. */
function rosto(dur: number, o: Opcoes = {}, porAmostra?: (t: number, a: AmostraRosto) => AmostraRosto): ArquivoRosto {
  const amostras: AmostraRosto[] = [];
  for (let k = 0; k * 0.1 <= dur + 1e-9; k++) {
    const t = Number((k * 0.1).toFixed(3));
    const c = o.centro ? o.centro(t) : { x: 0.5, y: 0.45 };
    let a = amostra(t, c.x, c.y, o);
    if (porAmostra) a = porAmostra(t, a);
    amostras.push(a);
  }
  return { versao: 1, clipe: null, quadro: { largura: 1080, altura: 1920 }, duracao_s: dur, fps: 30, amostragem_hz: 10, mascara: { arquivo: 'pessoa.webm', fps: 30, largura: 1080, altura: 1920 }, amostras } as unknown as ArquivoRosto;
}

// ------------------------------------------------------------ catálogo

describe('blocos com rastreamento (T15): catálogo', () => {
  it('os 3 blocos existem com função, camada, rastreamento e zona do contrato, e um SFX no quadro 0', () => {
    const esperado: Record<string, [string, string, string, string]> = {
      'texto-atras-pessoa': ['gancho', 'sobreposto', 'mascara', 'terco-superior'],
      'callout-rosto': ['enfase_palavra', 'sobreposto', 'rosto', 'ancorado-rosto'],
      'spotlight-rosto': ['overlay_ambiente', 'sobreposto', 'rosto', 'tela-cheia'],
    };
    for (const id of IDS) {
      const b = porId.get(id)!;
      assert.ok(b, `falta ${id}`);
      assert.deepEqual([b.funcao, b.camada, b.usa_rastreamento, b.zona_padrao], esperado[id], id);
      assert.deepEqual(b.sfx.map((x) => x.t), [0], `${id}: um pico, no 1º quadro`);
      assert.match(html(b), /SE\.avaliarRastreamento\(/, `${id}: avalia o rastreamento (fallback)`);
      assert.match(html(b), /SE\.qa\.aviso\(/, `${id}: registra aviso no fallback`);
    }
  });

  it('os limiares do Node e do bloco são os mesmos', () => {
    const js = readFileSync(join(PASTA_MOTION, 'seueditor-bloco.js'), 'utf8');
    for (const [k, v] of Object.entries(LIMIARES_RASTREAMENTO)) {
      assert.match(js, new RegExp(`${k}: ${String(v).replace('.', '\\.')},`), `seueditor-bloco.js: ${k} = ${v}`);
    }
  });
});

// ------------------------------------------------------------ avaliarTrecho (Node)

describe('avaliarTrecho: critério do fallback seguro', () => {
  it('rosto bom passa; sem rosto, rosto ausente, confiança baixa, salto e sem máscara falham, nessa ordem', () => {
    assert.equal(avaliarTrecho(rosto(3), 0, 3, 'mascara').ok, true);
    assert.equal(avaliarTrecho(null, 0, 3, 'rosto').codigo, 'rastreamento-ausente');
    assert.equal(avaliarTrecho(rosto(3, {}, (t, a) => (t >= 1 && t < 1.5 ? amostra(t, 0, 0, { detectado: false }) : a)), 0, 3, 'rosto').codigo, 'rosto-ausente');
    assert.equal(avaliarTrecho(rosto(3, {}, (t, a) => (t >= 1 && t < 1.8 ? { ...a, confianca: 0.5 } : a)), 0, 3, 'rosto').codigo, 'confianca-baixa');
    assert.equal(avaliarTrecho(rosto(3, {}, (t, a) => (t >= 1 && t < 1.8 ? { ...a, interpolado: true } : a)), 0, 3, 'rosto').codigo, 'confianca-baixa');
    assert.equal(avaliarTrecho(rosto(3, { centro: (t) => ({ x: t < 1.5 ? 0.3 : 0.6, y: 0.45 }) }), 0, 3, 'rosto').codigo, 'rastreamento-instavel');
    const semPessoa = rosto(3, { pessoa: false });
    assert.equal(avaliarTrecho(semPessoa, 0, 3, 'rosto').ok, true, 'o rosto não precisa da máscara');
    assert.equal(avaliarTrecho(semPessoa, 0, 3, 'mascara').codigo, 'mascara-ausente');
    assert.equal(avaliarTrecho({ ...rosto(3), mascara: null }, 0, 3, 'mascara').codigo, 'mascara-ausente');
    // Só o trecho conta: a confiança baixa fora dele não derruba.
    assert.equal(avaliarTrecho(rosto(6, {}, (t, a) => (t > 3.5 ? { ...a, confianca: 0.2 } : a)), 0, 3, 'rosto').ok, true);
  });

  it('o salto é velocidade por 0,1 s (amostra por quadro) e não conta num corte da edição', () => {
    // Uma amostra por quadro, andando 9 px por quadro (= 27 px por 0,1 s): passa.
    const porQuadro = { ...rosto(0), amostras: Array.from({ length: 91 }, (_, q) => amostra(q / 30, 0.3 + (q * 9) / 1080, 0.45)) };
    const r = avaliarTrecho(porQuadro, 0, 3, 'rosto');
    assert.equal(r.ok, true);
    assert.ok(Math.abs(r.medidas.saltoMaxPx - 27) < 0.5, `salto ${r.medidas.saltoMaxPx}`);
    // Corte em 1,5 s com o rosto mudando de lugar: com origem, não é instabilidade.
    const cortado = { ...rosto(3, { centro: (t) => ({ x: t < 1.5 ? 0.3 : 0.6, y: 0.45 }) }), origem: [{ inicio_s: 0, fim_s: 1.5 }, { inicio_s: 1.5, fim_s: 3 }] };
    assert.equal(avaliarTrecho(cortado, 0, 3, 'rosto').ok, true);
  });

  const corpus = ['clipe-01', 'clipe-02', 'clipe-03'].every((c) => existsSync(join(PROJETO, `${c}.rosto.json`)));
  it('no corpus: a mão na frente do rosto (clipe-01, 0,5–2,5 s) cai no fallback; os trechos dos renders passam', { skip: corpus ? false : 'sem o projeto do corpus (testes/saidas/trabalho)' }, () => {
    const r1 = lerRosto(join(PROJETO, 'clipe-01.rosto.json'));
    const mao = avaliarTrecho(r1, 0.5, 2.5, 'rosto');
    assert.equal(mao.codigo, 'confianca-baixa');
    for (const [clipe, ini] of [['clipe-01', 4.4], ['clipe-02', 5.4], ['clipe-03', 3.4]] as const) {
      const r = lerRosto(join(PROJETO, `${clipe}.rosto.json`));
      for (let k = 0; k < 3; k++) {
        const a = avaliarTrecho(r, ini + 3.4 * k, ini + 3.4 * k + 3, 'mascara');
        assert.equal(a.ok, true, `${clipe} em ${ini + 3.4 * k} s: ${a.codigo} ${JSON.stringify(a.medidas)}`);
      }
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

type Caixa = { papel: string; x: number; y: number; w: number; h: number };

function valores(b: BlocoMotion, dur: number, troca: Record<string, unknown> = {}): Record<string, unknown> {
  const v: Record<string, unknown> = { duracao_s: dur, inicio_s: 0, zona: b.zona_padrao };
  for (const [id, p] of Object.entries(b.parametros)) v[id] = p.exemplo;
  return { ...v, ...troca };
}

/** Texto no limite de max_chars, com palavras largas (o pior caso de largura). */
const largo = (n: number) => Array.from({ length: n }, (_, i) => ((i + 1) % 7 === 0 ? ' ' : 'M')).join('').trimEnd().padEnd(n, 'M');

describe('blocos com rastreamento (T15) no Chrome do motor', { skip: PULAR }, () => {
  let pasta: string;
  let nav: NavegadorChrome;
  let pagina: PaginaChrome;

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-t15-'));
    gravarAssets(MARCAS[0]!, join(pasta, 'assets'));
    writeFileSync(join(pasta, 'pagina.html'), PAGINA_MEDIDA);
    nav = await abrirChrome({ args: ['--allow-file-access-from-files'] });
    pagina = await nav.newPage();
    await pagina.goto(pathToFileURL(join(pasta, 'pagina.html')).href, { waitUntil: 'load' });
  });
  after(async () => {
    await nav?.close();
    rmSync(pasta, { recursive: true, force: true });
  });

  async function montar(id: string, v: Record<string, unknown>, r: unknown, recorte = false): Promise<void> {
    const b = porId.get(id)!;
    const ok = await pagina.evaluate<boolean>(`window.montar(${JSON.stringify(html(b))}, 'inst', ${JSON.stringify(v)}, ${JSON.stringify(r)}, { recorte: ${recorte} })`);
    assert.ok(ok, `${id}: o bloco não registrou a timeline`);
    await pagina.evaluate('document.fonts.ready.then(() => true)');
  }
  const avisos = () => pagina.evaluate<{ instancia: string; bloco: string; codigo: string; fallback: string }[]>('window.avisos()');

  it('o bloco decide igual ao Node (SeuEditor.avaliarRastreamento × avaliarTrecho)', async () => {
    const casos: [string, ArquivoRosto | null, number, number, 'rosto' | 'mascara'][] = [
      ['bom', rosto(4), 0.5, 2, 'mascara'],
      ['nulo', null, 0, 2, 'rosto'],
      ['confiança', rosto(4, {}, (t, a) => (t >= 1 && t < 2 ? { ...a, confianca: 0.4 } : a)), 0.5, 2.5, 'rosto'],
      ['salto', rosto(4, { centro: (t) => ({ x: t < 2 ? 0.3 : 0.6, y: 0.45 }) }), 1, 2, 'rosto'],
      ['sem pessoa', rosto(4, { pessoa: false }), 0, 3, 'mascara'],
      ['curto', rosto(4), 1.02, 0.05, 'rosto'],
    ];
    if (existsSync(join(PROJETO, 'clipe-01.rosto.json'))) {
      const r1 = lerRosto(join(PROJETO, 'clipe-01.rosto.json'));
      for (let t = 0; t < 12; t += 0.7) casos.push([`clipe-01 ${t.toFixed(1)}`, r1, t, 2, 'mascara']);
    }
    const b = porId.get('spotlight-rosto')!;
    for (const [nome, r, ini, dur, usa] of casos) {
      await montar(b.id, valores(b, 1), r);
      const js = await pagina.evaluate<{ ok: boolean; codigo: string | null; medidas: unknown }>(`SeuEditor.avaliarRastreamento(${ini}, ${dur}, ${JSON.stringify(usa)})`);
      const ts = avaliarTrecho(r, ini, ini + dur, usa);
      assert.deepEqual({ ok: js.ok, codigo: js.codigo, medidas: js.medidas }, { ok: ts.ok, codigo: ts.codigo, medidas: ts.medidas }, nome);
    }
  });

  it('callout: com o exemplo e no limite de max_chars, o rótulo fica na safe zone em TODOS os quadros, fora da zona do rosto', async () => {
    const b = porId.get('callout-rosto')!;
    const dur = 3;
    // Cabeça andando por perto das bordas (pior caso para a safe zone) e uma cabeça parada alta.
    const rostos = {
      andando: rosto(dur, { centro: (t) => ({ x: 0.5 + 0.3 * Math.sin(t * 1.3), y: 0.4 + 0.12 * Math.cos(t) }) }),
      // Andando com espaço acima da cabeça o tempo todo: aqui o rótulo não pode cobrir o rosto.
      comEspaco: rosto(dur, { centro: (t) => ({ x: 0.5 + 0.2 * Math.sin(t * 1.3), y: 0.5 + 0.06 * Math.cos(t * 2) }) }),
      alta: rosto(dur, { centro: () => ({ x: 0.5, y: 0.2 }) }),
      canto: rosto(dur, { centro: () => ({ x: 0.85, y: 0.3 }) }),
    };
    for (const [nomeR, r] of Object.entries(rostos)) {
      for (const lado of ['auto', 'esquerda', 'direita']) {
        for (const [nomeT, texto] of [['exemplo', 'EU, 3 ANOS ATRÁS'], ['no limite', largo(24)]]) {
          await montar(b.id, valores(b, dur, { lado, texto }), r);
          assert.deepEqual(await avisos(), [], `${nomeR} ${lado} ${nomeT}: sem aviso`);
          const quadros = await pagina.evaluate<Caixa[][]>(`window.percorrer('inst', ${Math.round(dur * 30)})`);
          quadros.forEach((cx, q) => {
            // No último quadro o rótulo já saiu (estado final um quadro antes do fim).
            assert.ok(q === quadros.length - 1 || cx.length === 1, `${nomeR} ${lado} ${nomeT} q${q}: ${cx.length} caixas`);
            for (const c of cx) {
              const onde = `${nomeR} ${lado} ${nomeT} q${q}: ${JSON.stringify([c.x, c.y, c.w, c.h].map(Math.round))}`;
              assert.ok(c.x >= SAFE.esq - 0.5 && c.x + c.w <= SAFE.dir + 0.5, `${onde} sai da safe zone na horizontal`);
              assert.ok(c.y >= SAFE.topo - 0.5 && c.y + c.h <= SAFE.base + 0.5, `${onde} sai da safe zone na vertical`);
            }
          });
          // Fora da zona do rosto quando há espaço acima da cabeça.
          if (nomeR === 'comEspaco') {
            const a = r.amostras;
            quadros.forEach((cx, q) => {
              const z = a[Math.min(a.length - 1, Math.round(q / 3))]!.zonas!.rosto!;
              for (const c of cx) {
                const w = Math.min(c.x + c.w, (z.x + z.w) * 1080) - Math.max(c.x, z.x * 1080);
                const h = Math.min(c.y + c.h, (z.y + z.h) * 1920) - Math.max(c.y, z.y * 1920);
                assert.ok(!(w > 0 && h > 0), `${lado} ${nomeT} q${q}: rótulo sobre a zona do rosto (${w.toFixed(0)}×${h.toFixed(0)})`);
              }
            });
          }
        }
      }
    }
  });

  it('callout: o parâmetro alvo leva a ponta da linha para a testa, os olhos ou a boca (padrão: borda da cabeça)', async () => {
    const b = porId.get('callout-rosto')!;
    assert.equal(b.parametros.alvo?.padrao, 'cabeca');
    assert.deepEqual(b.parametros.alvo?.opcoes, ['cabeca', 'testa', 'olhos', 'boca']);
    const dur = 2;
    const r = rosto(dur, { centro: () => ({ x: 0.5, y: 0.5 }) });
    const a = r.amostras[10]!;
    const esperado: Record<string, { x: number; y: number }> = {
      testa: { x: (0.7 * a.pontos!.testa.x + 0.3 * a.olhos!.centro.x) * 1080, y: (0.7 * a.pontos!.testa.y + 0.3 * a.olhos!.centro.y) * 1920 },
      olhos: { x: a.olhos!.centro.x * 1080, y: a.olhos!.centro.y * 1920 },
      boca: { x: a.pontos!.boca.x * 1080, y: a.pontos!.boca.y * 1920 },
    };
    const ponto = async () => pagina.evaluate<{ x: number; y: number; alvo: string | null }>(
      `(window.__timelines.inst.seek(1.0005, false), { x: +document.getElementById('inst-ponto').getAttribute('cx'), y: +document.getElementById('inst-ponto').getAttribute('cy'), alvo: document.getElementById('inst').getAttribute('data-seueditor-alvo') })`,
    );
    for (const [alvo, e] of Object.entries(esperado)) {
      await montar(b.id, valores(b, dur, { alvo, lado: 'auto' }), r);
      const p = await ponto();
      assert.equal(p.alvo, alvo);
      assert.ok(Math.abs(p.x - e.x) < 1 && Math.abs(p.y - e.y) < 1, `${alvo}: ${JSON.stringify(p)} × ${JSON.stringify(e)}`);
    }
    // Padrão (e "cabeca"): na borda da elipse da zona do rosto, fora da testa.
    const z = a.zonas!.rosto!;
    for (const alvo of [undefined, 'cabeca']) {
      const v = valores(b, dur, { lado: 'auto' });
      if (alvo) v.alvo = alvo;
      else delete v.alvo;
      await montar(b.id, v, r);
      const p = await ponto();
      assert.equal(p.alvo, null);
      const cx = (z.x + z.w / 2) * 1080, cy = (z.y + z.h / 2) * 1920;
      const d = Math.hypot((p.x - cx) / (z.w * 540), (p.y - cy) / (z.h * 960));
      assert.ok(Math.abs(d - 1) < 0.05, `${alvo ?? 'padrão'}: ponto fora da borda da cabeça (${d.toFixed(3)})`);
    }
  });

  it('callout: a posição suavizada não treme com um rosto ruidoso (aceleração máxima < 1 px/quadro²)', async () => {
    const b = porId.get('callout-rosto')!;
    // Ruído determinístico de ±12 px a 10 Hz em cima de um movimento lento.
    let s = 7;
    const ruido = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff - 0.5) * 2;
    const r = rosto(4, {}, (t, a) => {
      const dx = (12 / 1080) * ruido();
      const dy = (12 / 1920) * ruido();
      return amostra(t, 0.5 + 0.05 * Math.sin(t) + dx, 0.45 + dy);
    });
    await montar(b.id, valores(b, 4), r);
    const traj = await pagina.evaluate<{ rotulo: { x: number; y: number }[] }>(`window.trajetoria('inst')`);
    let max = 0;
    for (let i = 1; i < traj.rotulo.length - 1; i++) {
      const [p, c, n] = [traj.rotulo[i - 1]!, traj.rotulo[i]!, traj.rotulo[i + 1]!];
      max = Math.max(max, Math.hypot(n.x - 2 * c.x + p.x, n.y - 2 * c.y + p.y));
    }
    assert.ok(max < 1, `aceleração máxima ${max.toFixed(2)} px/quadro²`);
  });

  it('texto atrás da pessoa: no limite de max_chars cabe na largura útil (com a escala da entrada) e o topo fica na safe zone', async () => {
    const b = porId.get('texto-atras-pessoa')!;
    for (const [nomeR, y] of [['cabeça baixa', 0.55], ['cabeça média', 0.4], ['cabeça alta', 0.3]] as const) {
      for (const texto of ['DINHEIRO', largo(12)]) {
        await montar(b.id, valores(b, 3, { texto }), rosto(3, { centro: () => ({ x: 0.5, y }) }), true);
        const sobra = await pagina.evaluate<number>(`(() => { const e = document.getElementById('inst-titulo'); return e.scrollWidth - e.clientWidth; })()`);
        assert.ok(sobra <= 2, `${nomeR} ${texto}: texto não coube (${sobra} px)`);
        for (const t of [0, 0.5, 1.5, 2.6]) {
          const cx = await pagina.evaluate<Caixa[]>(`window.caixas('inst', ${t})`);
          for (const c of cx) {
            const onde = `${nomeR} ${texto} ${t} s: ${JSON.stringify([c.x, c.y, c.w, c.h].map(Math.round))}`;
            assert.ok(c.x >= SAFE.esq - 1 && c.x + c.w <= SAFE.dir + 1, `${onde} sai da safe zone na horizontal`);
            assert.ok(c.y >= SAFE.topo - 1, `${onde} sai da safe zone em cima`);
          }
        }
        const av = await avisos();
        if (nomeR !== 'cabeça alta') assert.deepEqual(av, [], `${nomeR} ${texto}: sem aviso`);
        else assert.ok(av.length === 0 || av[0]!.codigo === 'sem-espaco', `${nomeR}: ${JSON.stringify(av)}`);
      }
    }
  });

  it('texto atrás da pessoa: a base das letras fica abaixo do topo da cabeça (o cabelo cobre) e o recorte fica visível', async () => {
    const b = porId.get('texto-atras-pessoa')!;
    const r = rosto(3, { centro: () => ({ x: 0.5, y: 0.5 }) });
    await montar(b.id, valores(b, 3), r, true);
    const topoCabeca = r.amostras[10]!.pessoa!.caixa.y * 1920;
    const t = await pagina.evaluate<{ y: number; h: number; fallback: string | null }>(`window.caixaTitulo('inst', 1.5)`);
    assert.equal(t.fallback, null);
    assert.ok(t.y < topoCabeca && t.y + t.h > topoCabeca, `título ${t.y.toFixed(0)}–${(t.y + t.h).toFixed(0)} × topo da cabeça ${topoCabeca.toFixed(0)}`);
    assert.equal(await pagina.evaluate('window.recorteVisivel("inst")'), true);
  });

  it('fallback: rastreamento fraco → texto na frente sem recorte, callout desligado, vinheta fixa, sempre com aviso', async () => {
    const fraco = rosto(3, {}, (t, a) => ({ ...a, confianca: 0.3 }));
    // Texto atrás da pessoa: com rastreamento fraco e sem recorte montado.
    for (const [r, recorte, codigo] of [[fraco, true, 'confianca-baixa'], [rosto(3), false, 'mascara-ausente'], [null, true, 'rastreamento-ausente']] as const) {
      await montar('texto-atras-pessoa', valores(porId.get('texto-atras-pessoa')!, 3), r, recorte);
      const av = await avisos();
      assert.deepEqual(av.map((a) => [a.instancia, a.bloco, a.codigo, a.fallback]), [['inst', 'texto-atras-pessoa', codigo, 'sem-mascara']]);
      if (recorte) assert.equal(await pagina.evaluate('window.recorteVisivel("inst")'), false, `${codigo}: recorte escondido`);
      const t = await pagina.evaluate<{ y: number; fallback: string }>(`window.caixaTitulo('inst', 1.5)`);
      assert.equal(t.fallback, codigo);
      assert.ok(t.y >= SAFE.topo - 2 && t.y < 660, `fallback: título no terço superior (${t.y.toFixed(0)})`);
    }
    // Callout: nada na tela.
    await montar('callout-rosto', valores(porId.get('callout-rosto')!, 3), fraco);
    assert.deepEqual((await avisos()).map((a) => [a.codigo, a.fallback]), [['confianca-baixa', 'desligado']]);
    for (const t of [0, 0.5, 2]) assert.deepEqual(await pagina.evaluate(`window.caixas('inst', ${t})`), [], `callout desligado em ${t} s`);
    // Spotlight: vinheta fixa.
    await montar('spotlight-rosto', valores(porId.get('spotlight-rosto')!, 3), fraco);
    assert.deepEqual((await avisos()).map((a) => [a.codigo, a.fallback]), [['confianca-baixa', 'vinheta-fixa']]);
    const c = await pagina.evaluate<{ centro: { x: number; y: number }[] }>(`window.trajetoria('inst')`);
    assert.ok(c.centro.every((p) => p.x === 540 && Math.abs(p.y - 806.4) < 0.01), 'vinheta fixa no terço de cima');
    // E sem aviso com rastreamento bom.
    for (const id of IDS) {
      await montar(id, valores(porId.get(id)!, 3), rosto(3), true);
      assert.deepEqual(await avisos(), [], `${id}: aviso com rastreamento bom`);
    }
  });

  it('SFX: o movimento bate no quadro 0 (ataque no quadro do pico)', async () => {
    for (const id of IDS) {
      const b = porId.get(id)!;
      await montar(id, valores(b, 2.4), rosto(2.4), true);
      const agora = await pagina.evaluate<number[][]>(`window.estado('inst', 0)`);
      const depois = await pagina.evaluate<number[][]>(`window.estado('inst', ${Q})`);
      // Antes do início, o host está escondido: área visível 0. No quadro 0, o bloco já aparece.
      const area = (e: number[][]) => e.slice(1).reduce((s, x) => s + x[0]! * x[3]! * x[4]!, 0);
      assert.ok(area(agora) > 20_000, `${id}: nada visível no quadro do SFX (${area(agora).toFixed(0)})`);
      // E o quadro 0 já é o "pico": a mudança de 0 para 1 é menor que a entrada inteira (de nada para o quadro 0).
      const mud = agora.slice(1).reduce((s, x, i) => s + Math.abs(x[0]! * x[3]! * x[4]! - depois[i + 1]![0]! * depois[i + 1]![3]! * depois[i + 1]![4]!), 0);
      assert.ok(mud < area(agora), `${id}: o ataque não está no quadro 0 (${mud.toFixed(0)} ≥ ${area(agora).toFixed(0)})`);
    }
  });
});
