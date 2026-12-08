// Folha das 9 texturas do V20 (texturas.ts), cada uma no quadro inteiro (1080×1920) sobre a cor de
// fundo do estilo que a usa, com um título e uma linha de texto na cor de texto dele. Mede, por
// textura, o tempo de pintura (média de 5 capturas em JPEG, para o PNG do ruído não pesar na conta) e o contraste do texto contra o fundo pintado
// (pior caso: percentil 90 da luminância do fundo, contra o texto, nos fundos claros; percentil 10 nos escuros).
//
// Uso (na raiz): SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v20/fundos.ts [--saida <pasta>]
// Saída: <saida>/fundos.png (folha 3×3), <saida>/fundos/<textura>.png e <saida>/fundos.json.

import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { parseArgs } from 'node:util';
import { luminancia } from '../../pacote/scripts/estilo.ts';
import { abrirChrome } from '../../pacote/scripts/motor.ts';
import { cssTextura, TEXTURAS_V20, type Textura } from '../../pacote/scripts/texturas.ts';
import { RAIZ } from '../vitrine/montagem.ts';

const L = 1080;
const A = 1920;

/** Fundo, texto e cores extras do estilo que usa cada textura (tickets V21–V30). */
const AMOSTRAS: Record<string, { estilo: string; fundo: string; texto: string; cores?: Record<string, string> }> = {
  prancheta: { estilo: 'Estúdio Noir (cena clara)', fundo: '#E4E3E0', texto: '#141416', cores: { acento: '#E5322D' } },
  'papel-ecg': { estilo: 'Prontuário', fundo: '#FBF7F3', texto: '#16323F', cores: { alerta: '#D64545', grade_ecg: '#F2B8B0' } },
  'papel-oficio': { estilo: 'Autos', fundo: '#F3EEE2', texto: '#1C1A17' },
  'led-escuro': { estilo: 'Pregão', fundo: '#0A0B0D', texto: '#F4F4F0', cores: { acento: '#FFB000' } },
  'papel-pautado': { estilo: 'Caderno de Receita', fundo: '#FBF7EC', texto: '#2B2118', cores: { acento: '#E4572E', acento_2: '#4F7942', alerta: '#C0392B' } },
  'piso-emborrachado': { estilo: 'Placar', fundo: '#121212', texto: '#F5F5F2' },
  'papel-manteiga': { estilo: 'Planta Baixa', fundo: '#EFECE4', texto: '#1F2A36' },
  'quadro-giz': { estilo: 'Lousa', fundo: '#22342A', texto: '#F2F0E6' },
  linho: { estilo: 'Sessão', fundo: '#ECE5D9', texto: '#3A3029' },
};

function pagina(t: Textura): string {
  const a = AMOSTRAS[t]!;
  const cores: Record<string, string> = { fundo: a.fundo, texto: a.texto, acento: '#FFE14D', ...a.cores };
  const css = cssTextura({ tokens: { textura: t, cores } } as never);
  const vars = Object.entries(cores).map(([k, v]) => `--cor-${k.replace(/_/g, '-')}: ${v};`).join(' ');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
    :root { ${vars} --textura-fundo: ${css.fundo}; --textura-tamanho: ${css.tamanho}; --textura-posicao: ${css.posicao}; }
    html, body { margin: 0; width: ${L}px; height: ${A}px; overflow: hidden; }
    #q { position: absolute; inset: 0; background-color: var(--cor-fundo);
      background-image: var(--textura-fundo, none); background-size: var(--textura-tamanho, auto); background-position: var(--textura-posicao, 0 0); }
    #t { position: absolute; left: 96px; right: 96px; top: 760px; font: 800 112px/1.02 system-ui, sans-serif; color: var(--cor-texto); letter-spacing: -0.02em; }
    #s { position: absolute; left: 96px; right: 96px; top: 1040px; font: 500 46px/1.3 system-ui, sans-serif; color: var(--cor-texto); }
  </style></head><body><div id="q"></div><div id="t">${t}</div><div id="s">${a.estilo} · o texto precisa ler bem sobre o fundo.</div></body></html>`;
}

/** Luminâncias relativas dos pixels de uma faixa sem texto (y de 1300 a 1900), pela página. */
const MEDIR = `async (b64) => {
  const img = new Image(); img.src = 'data:image/png;base64,' + b64; await img.decode();
  const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
  const g = c.getContext('2d'); g.drawImage(img, 0, 0);
  const d = g.getImageData(0, 1300, img.width, 600).data;
  const lin = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); };
  const ls = [];
  for (let i = 0; i < d.length; i += 4 * 7) ls.push(0.2126 * lin(d[i]) + 0.7152 * lin(d[i + 1]) + 0.0722 * lin(d[i + 2]));
  ls.sort((a, b) => a - b);
  return { p10: ls[Math.floor(ls.length * 0.1)], p50: ls[Math.floor(ls.length * 0.5)], p90: ls[Math.floor(ls.length * 0.9)] };
}`;

type Pagina = {
  setViewport(v: { width: number; height: number; deviceScaleFactor: number }): Promise<void>;
  setContent(html: string, o?: { waitUntil: 'load' }): Promise<void>;
  evaluate<T = unknown>(js: string): Promise<T>;
  screenshot(o: { type: 'png' | 'jpeg'; quality?: number }): Promise<Uint8Array>;
};

const razao = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

async function principal(): Promise<void> {
  const { values } = parseArgs({ options: { saida: { type: 'string', default: join(RAIZ, 'testes', 'saidas', 'v20') } } });
  const saida = values.saida!;
  mkdirSync(join(saida, 'fundos'), { recursive: true });
  const nav = await abrirChrome();
  const relatorio: Record<string, unknown>[] = [];
  const pngs: string[] = [];
  try {
    // A página do motor é a do puppeteer; o tipo do motor.ts só declara o que o pacote usa.
    const p = (await nav.newPage()) as unknown as Pagina;
    await p.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const t of TEXTURAS_V20) {
      await p.setContent(pagina(t), { waitUntil: 'load' });
      await p.evaluate('document.fonts.ready');
      let png: Uint8Array;
      const t0 = performance.now();
      for (let i = 0; i < 5; i++) await p.screenshot({ type: 'jpeg', quality: 80 });
      png = (await p.screenshot({ type: 'png' })) as Uint8Array;
      const ms = (performance.now() - t0) / 5;
      writeFileSync(join(saida, 'fundos', `${t}.png`), png);
      const b64 = Buffer.from(png).toString('base64');
      pngs.push(b64);
      const lum = await p.evaluate<{ p10: number; p50: number; p90: number }>(`(${MEDIR})(${JSON.stringify(b64)})`);
      const a = AMOSTRAS[t]!;
      const lt = luminancia(a.texto);
      const pior = lt < lum.p50 ? lum.p10 : lum.p90; // texto escuro: o pior é o fundo mais escuro
      const contraste = razao(lt, pior);
      relatorio.push({ textura: t, estilo: a.estilo, ms_por_quadro: Number(ms.toFixed(1)), contraste_pior: Number(contraste.toFixed(2)), contraste_medio: Number(razao(lt, lum.p50).toFixed(2)), ok: contraste >= 4.5 });
    }
    // Folha 3×3 (cada quadro a 1/3).
    const celulas = pngs.map((b, i) => `<img src="data:image/png;base64,${b}" style="position:absolute;left:${(i % 3) * 360}px;top:${Math.floor(i / 3) * 640}px;width:360px;height:640px">`).join('');
    await p.setContent(`<!doctype html><html><body style="margin:0;width:${L}px;height:${A}px;position:relative;background:#000">${celulas}</body></html>`, { waitUntil: 'load' });
    writeFileSync(join(saida, 'fundos.png'), (await p.screenshot({ type: 'png' })) as Uint8Array);
  } finally {
    await nav.close();
  }
  writeFileSync(join(saida, 'fundos.json'), JSON.stringify(relatorio, null, 2) + '\n');
  for (const r of relatorio) console.log(`${String(r.textura).padEnd(18)} ${String(r.ms_por_quadro).padStart(6)} ms  contraste pior ${r.contraste_pior}  médio ${r.contraste_medio}  ${r.ok ? 'ok' : 'BAIXO'}`);
}

await principal();
