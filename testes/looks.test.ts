// V06: looks de cor por trecho (scripts/looks.ts) e o campo `looks` do plano.
//
// Puro: matrizes, interpolação, modelo do filtro, envelope e marcação/animação (um filtro
// estático por degrau, sets só quando o degrau muda), validação no decupagem.json e a
// grade do V05 usando os mesmos filtros. Proteção de pele: tons de pele sintéticos e, com
// o motor e o corpus, a pele real (máscara do T09 ∩ zona do rosto) de cada vídeo do corpus.

import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { lerCatalogoMotion } from '../pacote/scripts/catalogo.ts';
import { gerarPlanoMd, validarDecupagem, type Decupagem } from '../pacote/scripts/decupagem.ts';
import { carregarEstilo } from '../pacote/scripts/estilo.ts';
import { htmlLayout, resolverLayouts, segmentosDoPlano } from '../pacote/scripts/layout.ts';
import {
  aplicarLook,
  avaliarPele,
  definirLook,
  filtroCss,
  htmlLooks,
  intensidadeLook,
  interpolarLook,
  LOOKS,
  LOOKS_PARCIAIS,
  LOOKS_TRECHO,
  medirCor,
  PASSOS,
  svgLooks,
  vinhetaEm,
  type Rgb,
  type TrechoLookResolvido,
} from '../pacote/scripts/looks.ts';
import { binarioDisponivel, executarBinario } from '../pacote/scripts/motor.ts';
import type { ArquivoRosto } from '../pacote/scripts/rastreamento.ts';
import { escolherQuadro, pixelsDePele } from '../ferramentas/looks-pele.ts';

const RAIZ = fileURLToPath(new URL('../', import.meta.url));

/** Tons de pele sRGB (do claro ao escuro, rosados e oliva), medidos de fotos de referência. */
const PELES: Rgb[] = [
  [0.96, 0.84, 0.76], [0.92, 0.76, 0.66], [0.89, 0.72, 0.62], [0.85, 0.66, 0.55], [0.8, 0.6, 0.5],
  [0.76, 0.58, 0.45], [0.7, 0.5, 0.38], [0.62, 0.44, 0.33], [0.55, 0.37, 0.27], [0.45, 0.3, 0.22],
  [0.36, 0.24, 0.18], [0.28, 0.18, 0.14], [0.86, 0.68, 0.62], [0.78, 0.64, 0.5],
].map((c) => c as Rgb);

describe('looks: matrizes e modelo', () => {
  it('nenhum e intensidade 0 são a identidade; intensidade 1 é o look inteiro', () => {
    for (const look of LOOKS) {
      const d = definirLook(look);
      const zero = interpolarLook(d, 0);
      for (const c of PELES) assert.deepEqual(aplicarLook(c, zero).map((v) => +v.toFixed(6)), c.map((v) => +v.toFixed(6)), look);
      interpolarLook(d, 1).matriz.forEach((v, i) => assert.ok(Math.abs(v - d.matriz[i]!) < 1e-12));
    }
    for (const c of PELES) assert.deepEqual(aplicarLook(c, definirLook('nenhum')), c);
  });

  it('pb tira toda a cor; tinta fica na matiz da cor; flash puxa para a cor', () => {
    for (const c of PELES) {
      const [r, g, b] = aplicarLook(c, definirLook('pb'));
      assert.ok(Math.abs(r - g) < 1e-9 && Math.abs(g - b) < 1e-9);
    }
    const vermelho = medirCor([0.784, 0.216, 0.176]);
    const t = medirCor(aplicarLook([0.8, 0.8, 0.8], definirLook('tinta', '#C8372D')));
    assert.ok(Math.abs(t.matiz - vermelho.matiz) < 3, `matiz da tinta ${t.matiz} × ${vermelho.matiz}`);
    // Cor inválida cai na padrão.
    assert.equal(definirLook('tinta', 'vermelho').cor, '#C8372D');
    const cinza: Rgb = [0.5, 0.5, 0.5];
    const f = medirCor(aplicarLook(cinza, definirLook('flash-cor', '#FF7A59')));
    assert.ok(f.croma > 20 && f.matiz > 20 && f.matiz < 60, `flash salmão: ${JSON.stringify(f)}`);
  });

  it('moody escurece e tem vinheta (bordas mais escuras que o centro)', () => {
    const d = definirLook('moody');
    const meio = aplicarLook([0.6, 0.6, 0.6], d);
    assert.ok(meio[0] < 0.55);
    assert.equal(vinhetaEm(0.5, 0.5, d.vinheta), 1);
    assert.ok(vinhetaEm(0, 0, d.vinheta) < 0.65);
    assert.ok(vinhetaEm(0.5, 0.4, d.vinheta) > 0.99, 'o rosto (centro) não escurece pela vinheta');
  });

  it('proteção de pele: moody, quente, frio e contraste não deixam a pele verde, magenta nem cinza', () => {
    for (const look of LOOKS_PARCIAIS) {
      const d = definirLook(look);
      for (const c of PELES) {
        const a = avaliarPele([c], d);
        assert.ok(a.ok, `${look} em ${c.join(',')}: ${a.motivo}`);
      }
      for (const k of [3, 6, 9]) assert.ok(avaliarPele(PELES, interpolarLook(d, k / PASSOS)).ok, `${look} no degrau ${k}`);
    }
  });

  it('o filtro antigo do frio da grade (hue-rotate 14°) giraria a pele: o novo não gira', () => {
    // hue-rotate(14deg) do V05, pela matriz do spec, num tom de pele médio.
    const rad = (14 * Math.PI) / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const m = [
      0.213 + cos * 0.787 - sin * 0.213, 0.715 - cos * 0.715 - sin * 0.715, 0.072 - cos * 0.072 + sin * 0.928,
      0.213 - cos * 0.213 + sin * 0.143, 0.715 + cos * 0.285 + sin * 0.14, 0.072 - cos * 0.072 - sin * 0.283,
      0.213 - cos * 0.213 - sin * 0.787, 0.715 - cos * 0.715 + sin * 0.715, 0.072 + cos * 0.928 + sin * 0.072,
    ];
    const c: Rgb = [0.8, 0.6, 0.5];
    const velho: Rgb = [0, 1, 2].map((i) => m[i * 3]! * c[0] + m[i * 3 + 1]! * c[1] + m[i * 3 + 2]! * c[2]) as Rgb;
    const giroVelho = medirCor(velho).matiz - medirCor(c).matiz;
    const giroNovo = medirCor(aplicarLook(c, definirLook('frio'))).matiz - medirCor(c).matiz;
    assert.ok(Math.abs(giroVelho) > Math.abs(giroNovo) * 2, `velho ${giroVelho}, novo ${giroNovo}`);
  });
});

describe('looks: envelope e marcação', () => {
  const tr = (look: (typeof LOOKS_TRECHO)[number], q0: number, q1: number, extra: Partial<TrechoLookResolvido> = {}) =>
    ({ inicio: q0 / 30, fim: q1 / 30, look, quadros: [q0, q1] as [number, number], corHex: look === 'tinta' || look === 'flash-cor' ? '#C8372D' : null, ...extra });

  it('animada: sobe e desce em ~0,3 s; seca: inteira do 1º ao último quadro; fora: 0', () => {
    const dur = 90;
    assert.ok(intensidadeLook('pb', 0, dur) > 0 && intensidadeLook('pb', 0, dur) < 0.2);
    assert.equal(intensidadeLook('pb', 9, dur), 1);
    assert.equal(intensidadeLook('pb', 45, dur), 1);
    assert.ok(intensidadeLook('pb', 89, dur) < 0.2);
    assert.equal(intensidadeLook('pb', 90, dur), 0);
    assert.equal(intensidadeLook('pb', 0, dur, 'seca'), 1);
    assert.equal(intensidadeLook('pb', 89, dur, 'seca'), 1);
    for (let k = 1; k < 30; k++) assert.ok(intensidadeLook('pb', k, dur) >= intensidadeLook('pb', k - 1, dur) - 1e-9 || k > 80);
  });

  it('flash-cor: pico em 2 quadros e se apaga até o fim do trecho', () => {
    const dur = 24;
    assert.ok(intensidadeLook('flash-cor', 1, dur) > 0.5);
    assert.ok(intensidadeLook('flash-cor', 2, dur) > 0.95);
    for (let k = 3; k < dur; k++) assert.ok(intensidadeLook('flash-cor', k, dur) <= intensidadeLook('flash-cor', k - 1, dur));
    assert.ok(intensidadeLook('flash-cor', dur - 1, dur) < 0.01);
  });

  it('sem trechos nem looks na grade: null (a página não muda)', () => {
    assert.equal(htmlLooks([], 300, { adiantoS: 0.0005 }), null);
    assert.equal(htmlLooks([], 300, { adiantoS: 0.0005, usosGrade: [{ look: 'nenhum', cor: null }] }), null);
  });

  it('um filtro estático por degrau; sets só quando o degrau muda; none no fim', () => {
    const h = htmlLooks([tr('pb', 30, 120), tr('flash-cor', 150, 170)], 300, { adiantoS: 0.0005 })!;
    for (let k = 1; k <= PASSOS; k++) {
      assert.ok(h.svg.includes(`id="look-pb-${k}"`));
      assert.ok(h.svg.includes(`id="look-flash-cor-c8372d-${k}"`));
    }
    assert.ok(h.svg.includes('color-interpolation-filters="sRGB"'));
    assert.ok(!h.svg.includes('http://www.w3.org/2000/svg"'), 'o <svg> inline não precisa de xmlns');
    assert.equal(h.trocas, h.anim.length);
    assert.ok(h.anim[0]!.startsWith(`tl.set('.look-v', { filter: "url(#look-pb-`));
    assert.ok(h.anim.some((a) => a.includes('"url(#look-pb-12)"')));
    // Volta para none no fim de cada trecho.
    assert.equal(h.anim.filter((a) => a.includes('"none"')).length, 2);
    // Nada de transform (o lint do HyperFrames recusa).
    assert.ok(!h.anim.some((a) => /transform|scale/.test(a)));
    assert.ok(h.embrulhar('<video></video>', 1).includes('class="look-v" style="z-index: 1; filter: none"'));
    assert.ok(h.embrulhar('<video></video>', null).includes('class="look-v" style="filter: none"'));
  });

  it('seca: só dois sets (liga e desliga); começando no quadro 0, o estado inicial vai no CSS', () => {
    const h = htmlLooks([tr('moody', 0, 60, { transicao: 'seca' })], 300, { adiantoS: 0.0005 })!;
    assert.equal(h.anim.length, 1);
    assert.ok(h.embrulhar('x', null).includes('filter: url(#look-moody-12)'));
    assert.ok(h.svg.includes('<feImage'), 'a vinheta do moody fica no filtro');
    assert.ok(h.svg.includes('operator="arithmetic"'));
  });

  it('o custo de trocar de look é só HTML: o svg tem PASSOS filtros por look usado', () => {
    const svg = svgLooks([{ look: 'pb', cor: null }, { look: 'pb', cor: null }, { look: 'frio', cor: null }]);
    assert.equal((svg.match(/<filter /g) ?? []).length, 2 * PASSOS);
    assert.equal(filtroCss('nenhum', null), 'none');
    assert.equal(filtroCss('tinta', '#FF0000', 0), 'none');
  });
});

describe('looks na grade do V05 (mesmos filtros)', () => {
  it('a grade troca o filter por url() do looks.ts, com a tinta do estilo', async () => {
    const est = carregarEstilo('pop-cor');
    const tk = new Map<string, string>([['--duracao-entrada', '220ms']]);
    const rosto = { amostras: Array.from({ length: 100 }, (_, i) => ({ t: i / 10, detectado: true, confianca: 0.9, interpolado: false, caixa: { x: 0.3, y: 0.4, w: 0.4, h: 0.3 }, olhos: null, pontos: null, rotacao: null, zonas: { rosto: { x: 0.28, y: 0.36, w: 0.44, h: 0.4 }, olhos: null, boca: null }, pessoa: null })) };
    const segs = segmentosDoPlano([{ inicio: 1, fim: 3, layout: 'grade', copias: 2, looks: ['tinta', 'nenhum'], quadros: [30, 90] }], 'tela-cheia', 300);
    const p = resolverLayouts(segs, 'tela-cheia', rosto as never, tk);
    const h = htmlLayout(p, tk, { trilhaRotulos: 80, adiantoS: 0.0005, corTinta: '#C8372D' });
    assert.ok(h.anim.some((a) => a.includes('url(#look-tinta-c8372d-12)')));
    assert.ok(!h.anim.some((a) => /grayscale|hue-rotate|sepia/.test(a)));
    assert.ok(est.estilo.camera_e_legenda.looks?.sugeridos?.includes('tinta'));
  });
});

describe('decupagem.json: campo looks (V06)', () => {
  const catalogo = lerCatalogoMotion();
  const validar = (looks: unknown) => validarDecupagem({ versao: 1, eventos: [], looks } as unknown as Decupagem, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' });

  it('aceita trechos e resolve os quadros; plano.md lista os looks', () => {
    const r = validar({
      trechos: [
        { inicio: 1, fim: 3, look: 'pb', fala: 'Antes, quase ninguém fazia isso.', nota: 'A frase fala do passado: o P&B marca o "antes".' },
        { inicio: 4, fim: 4.6, look: 'flash-cor', cor: 'acento_2', fala: 'E hoje', nota: 'A volta ao presente: o banho de cor marca o "hoje".' },
      ],
    });
    assert.deepEqual(r.problemas, []);
    assert.deepEqual(r.plano!.looks!.map((t) => t.quadros), [[30, 90], [120, 138]]);
    const md = gerarPlanoMd(r.plano!, { projeto: 'p', duracaoS: 10 });
    assert.match(md, /cor `pb` .*“Antes, quase ninguém fazia isso\.” — A frase fala do passado/);
    assert.match(md, /cor `flash-cor` .*“E hoje”/);
  });

  it('V11: look sem fala ou sem nota é recusado; a fala tem de ser a que se ouve no trecho', () => {
    const r = validar({ trechos: [{ inicio: 1, fim: 3, look: 'frio' }] });
    assert.deepEqual(r.problemas.map((p) => p.caminho).sort(), ['looks.trechos[0].fala', 'looks.trechos[0].nota']);
    const palavras = [
      { texto: 'Botox', inicio: 1.1, fim: 1.5 },
      { texto: 'não', inicio: 1.5, fim: 1.7 },
      { texto: 'preenche', inicio: 1.7, fim: 2.2 },
      { texto: 'rugas.', inicio: 2.2, fim: 2.8 },
    ];
    const comFala = (fala: string) =>
      validarDecupagem({ versao: 1, eventos: [], looks: { trechos: [{ inicio: 1, fim: 3, look: 'frio', fala, nota: 'Desmente um mito: o frio dá o tom de análise.' }] } } as unknown as Decupagem, {
        catalogo,
        duracaoS: 10,
        pastaProjeto: '/tmp',
        palavras,
      });
    assert.deepEqual(comFala('Botox não preenche rugas.').problemas, []);
    assert.ok(comFala('O preço do apartamento').problemas.some((p) => p.caminho === 'looks.trechos[0].fala' && /faltam/.test(p.mensagem)));
  });

  it('recusa look desconhecido, sobreposição e cor fora de tinta/flash', () => {
    assert.ok(validar({ trechos: [{ inicio: 1, fim: 3, look: 'sepia' }] }).problemas.length);
    assert.ok(validar({ trechos: [{ inicio: 1, fim: 3, look: 'pb' }, { inicio: 2, fim: 4, look: 'frio' }] }).problemas.some((p) => /sobrepõem/.test(p.mensagem)));
    assert.ok(validar({ trechos: [{ inicio: 1, fim: 3, look: 'moody', cor: 'alerta' }] }).problemas.some((p) => /só vale em tinta e flash-cor/.test(p.mensagem)));
  });

  it('avisa look curto e flash longo; sem o campo, sem looks', () => {
    assert.ok(validar({ trechos: [{ inicio: 1, fim: 1.5, look: 'pb' }] }).avisos.some((a) => a.codigo === 'look-curto'));
    assert.ok(validar({ trechos: [{ inicio: 1, fim: 4, look: 'flash-cor' }] }).avisos.some((a) => a.codigo === 'flash-cor-longo'));
    assert.deepEqual(validarDecupagem({ versao: 1, eventos: [] } as unknown as Decupagem, { catalogo, duracaoS: 10, pastaProjeto: '/tmp' }).plano!.looks, []);
  });
});

// ------------------------------------------------------------ pele real (corpus + máscara do T09)

const CORPUS = join(RAIZ, 'testes', 'saidas', 'trabalho', 'projetos', '2026-12-04-corpus-t06');
const CLIPES = [['clipe-01', 'iPhone HDR (IMG_8415)'], ['clipe-02', 'iPhone (IMG_8416)'], ['clipe-03', 'WhatsApp']] as const;
const faltaCorpus = !binarioDisponivel('ffmpeg')
  ? 'sem ffmpeg no motor (defina SEUEDITOR_MOTOR)'
  : !existsSync(join(CORPUS, 'rastreamento', 'clipe-01.mascara.mp4'))
    ? `sem o corpus rastreado em ${CORPUS}`
    : false;

describe('pele real nos looks parciais (máscara do T09)', { skip: faltaCorpus }, () => {
  for (const [clipe, nome] of CLIPES) {
    it(`${nome}: a pele continua pele em moody, quente, frio e contraste`, async () => {
      const dir = mkdtempSync(join(tmpdir(), 'looks-pele-'));
      try {
        const rosto = JSON.parse(readFileSync(join(CORPUS, 'rastreamento', `${clipe}.rosto.json`), 'utf8')) as ArquivoRosto;
        const { t, zona } = escolherQuadro(rosto);
        const ss = (t + 0.5 / 30).toFixed(4);
        const ff = async (args: string[]) => assert.equal((await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', ...args])).codigo, 0);
        await ff(['-ss', ss, '-i', join(CORPUS, 'normalizados', `${clipe}.mp4`), '-frames:v', '1', '-vf', 'scale=1080:1920', '-f', 'rawvideo', '-pix_fmt', 'rgb24', join(dir, 'q.rgb')]);
        await ff(['-ss', ss, '-i', join(CORPUS, 'rastreamento', `${clipe}.mascara.mp4`), '-frames:v', '1', '-vf', 'scale=1080:1920:flags=neighbor,format=gray', '-f', 'rawvideo', '-pix_fmt', 'gray', join(dir, 'm.gray')]);
        const rgb = new Uint8Array(readFileSync(join(dir, 'q.rgb')));
        const idx = pixelsDePele(rgb, new Uint8Array(readFileSync(join(dir, 'm.gray'))), zona);
        assert.ok(idx.length > 1000, `pixels de pele: ${idx.length}`);
        const cores: Rgb[] = idx.map((i) => [rgb[i * 3]! / 255, rgb[i * 3 + 1]! / 255, rgb[i * 3 + 2]! / 255]);
        for (const look of LOOKS_PARCIAIS) {
          const a = avaliarPele(cores, definirLook(look));
          assert.ok(a.ok, `${nome} ${look}: ${a.motivo}`);
        }
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    });
  }
});
