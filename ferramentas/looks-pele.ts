// Folha comparativa da pele nos looks (V06).
//
//   node ferramentas/looks-pele.ts <rotulo>=<pasta-do-projeto>[#clipe-NN] ... --saida <pasta> [--cor-tinta #hex] [--cor-flash #hex]
//
// Para cada projeto (já normalizado e rastreado): escolhe um quadro com o rosto bem detectado,
// separa os pixels de pele (máscara da pessoa do T09 ∩ zona do rosto ∩ faixa de pele em YCbCr)
// e renderiza o quadro inteiro (1080×1920) no Chrome do motor com cada look, com os mesmos
// filtros SVG que o `compor` põe na composição. Mede a pele na imagem que o Chrome devolveu
// (matiz, croma, giro) e compara com o modelo de `looks.ts`.
//
// Saída: `<saida>/pele-<rotulo>.png` (rosto ampliado + quadro inteiro em cada look, com as
// medidas), `<saida>/pele-looks.png` (os vídeos juntos, só os rostos) e `<saida>/pele-looks.json`.

import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { abrirChrome, executarBinario } from '../pacote/scripts/motor.ts';
import {
  aplicarLook,
  definirLook,
  filtroCss,
  julgarPele,
  LOOKS_PARCIAIS,
  medirPele,
  svgLooks,
  type AvaliacaoPele,
  type Look,
  type Rgb,
} from '../pacote/scripts/looks.ts';
import type { ArquivoRosto, Caixa } from '../pacote/scripts/rastreamento.ts';

const L = 1080;
const A = 1920;
export const LOOKS_FOLHA: readonly Look[] = ['nenhum', 'pb', 'tinta', 'moody', 'quente', 'frio', 'flash-cor'];

type Projeto = { rotulo: string; pasta: string; clipe: string };

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-hide_banner', '-nostdin', '-y', '-v', 'error', ...args], { timeoutMs: 120_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr.slice(-400)}`);
}

/** Quadro do rosto: a amostra detectada (não interpolada) de maior confiança no meio do clipe. */
export function escolherQuadro(rosto: ArquivoRosto): { t: number; zona: Caixa } {
  const n = rosto.amostras.length;
  const meio = rosto.amostras.slice(Math.floor(n * 0.2), Math.ceil(n * 0.8)).filter((a) => a.detectado && !a.interpolado && a.zonas?.rosto);
  const caixaMed = rosto.resumo?.caixaMediana;
  // Prefere o rosto de tamanho típico (perto da caixa mediana) e de frente.
  const nota = (a: (typeof meio)[number]) => (a.confianca ?? 0) - (caixaMed && a.caixa ? Math.abs(a.caixa.w - caixaMed.w) * 2 : 0);
  const a = [...meio].sort((x, y) => nota(y) - nota(x))[0];
  if (!a) throw new Error('nenhum quadro com o rosto detectado');
  return { t: a.t, zona: a.zonas!.rosto! };
}

/** Pixels de pele: máscara da pessoa ∩ miolo da zona do rosto ∩ faixa de pele (YCbCr). */
export function pixelsDePele(rgb: Uint8Array, mascara: Uint8Array, zona: Caixa): number[] {
  const out: number[] = [];
  // Miolo da zona (sem cabelo no topo e sem as bordas): a zona do rosto tem 40% de folga em cima.
  const x0 = Math.round((zona.x + zona.w * 0.2) * L);
  const x1 = Math.round((zona.x + zona.w * 0.8) * L);
  const y0 = Math.round((zona.y + zona.h * 0.35) * A);
  const y1 = Math.round((zona.y + zona.h * 0.85) * A);
  for (let y = Math.max(0, y0); y < Math.min(A, y1); y += 2) {
    for (let x = Math.max(0, x0); x < Math.min(L, x1); x += 2) {
      const i = y * L + x;
      if (mascara[i]! < 128) continue;
      const r = rgb[i * 3]!;
      const g = rgb[i * 3 + 1]!;
      const b = rgb[i * 3 + 2]!;
      const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b;
      const cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
      const yy = 0.299 * r + 0.587 * g + 0.114 * b;
      if (cb < 77 || cb > 127 || cr < 133 || cr > 173 || yy < 40 || yy > 235) continue;
      out.push(i);
    }
  }
  return out;
}

const cores = (rgb: Uint8Array, idx: readonly number[]): Rgb[] => idx.map((i) => [rgb[i * 3]! / 255, rgb[i * 3 + 1]! / 255, rgb[i * 3 + 2]! / 255]);

type Medida = { look: Look; chrome: AvaliacaoPele; modelo: AvaliacaoPele; erroMatiz: number; erroCroma: number; parcial: boolean };

function paginaQuadro(png: string, look: Look, cores: { tinta: string; flash: string }): string {
  const cor = look === 'tinta' ? cores.tinta : look === 'flash-cor' ? cores.flash : null;
  return `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;background:#000}
.look-v{position:absolute;left:0;top:0;width:1080px;height:1920px}img{display:block;width:1080px;height:1920px}</style></head><body>
${svgLooks([{ look, cor }])}
<div class="look-v" style="filter: ${filtroCss(look, cor)}"><img src="${png}"></div></body></html>`;
}

async function main(): Promise<void> {
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { saida: { type: 'string' }, 'cor-tinta': { type: 'string' }, 'cor-flash': { type: 'string' } } });
  if (!values.saida || !positionals.length) throw new Error('uso: looks-pele.ts <rotulo>=<pasta> ... --saida <pasta>');
  const saida = resolve(values.saida);
  const trabalho = join(saida, 'trabalho-pele');
  mkdirSync(trabalho, { recursive: true });
  const coresLook = { tinta: values['cor-tinta'] ?? '#C8372D', flash: values['cor-flash'] ?? '#FF7A59' };
  const projetos: Projeto[] = positionals.map((p) => {
    const [rotulo, resto] = p.split('=');
    const [pasta, clipe] = resto!.split('#');
    return { rotulo: rotulo!, pasta: resolve(pasta!), clipe: clipe ?? 'clipe-01' };
  });

  const navegador = await abrirChrome({ args: ['--force-color-profile=srgb', '--disable-lcd-text'] });
  const relatorio: Record<string, unknown>[] = [];
  const linhasFolha: { rotulo: string; t: number; zona: Caixa; quadros: Record<string, string>; medidas: Medida[]; amostras: number }[] = [];
  try {
    const pagina = await navegador.newPage();
    await pagina.setViewport({ width: L, height: A, deviceScaleFactor: 1 });
    for (const p of projetos) {
      const rosto = JSON.parse(readFileSync(join(p.pasta, 'rastreamento', `${p.clipe}.rosto.json`), 'utf8')) as ArquivoRosto;
      const { t, zona } = escolherQuadro(rosto);
      const dir = join(trabalho, p.rotulo);
      mkdirSync(dir, { recursive: true });
      const png = join(dir, 'quadro.png');
      const ss = (t + 0.5 / 30).toFixed(4);
      // O quadro em RGB cru e o PNG feito do cru (sem gAMA/cHRM: o Chrome mostraria outra cor).
      await ffmpeg(['-ss', ss, '-i', join(p.pasta, 'normalizados', `${p.clipe}.mp4`), '-frames:v', '1', '-vf', 'scale=1080:1920:flags=neighbor', '-f', 'rawvideo', '-pix_fmt', 'rgb24', join(dir, 'quadro.rgb')]);
      await ffmpeg(['-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', '1080x1920', '-i', join(dir, 'quadro.rgb'), '-frames:v', '1', png]);
      await ffmpeg(['-ss', ss, '-i', join(p.pasta, 'rastreamento', `${p.clipe}.mascara.mp4`), '-frames:v', '1', '-vf', 'scale=1080:1920:flags=neighbor,format=gray', '-f', 'rawvideo', '-pix_fmt', 'gray', join(dir, 'mascara.gray')]);
      const rgb = new Uint8Array(readFileSync(join(dir, 'quadro.rgb')));
      const mascara = new Uint8Array(readFileSync(join(dir, 'mascara.gray')));
      const pele = pixelsDePele(rgb, mascara, zona);
      if (pele.length < 200) throw new Error(`${p.rotulo}: só ${pele.length} pixels de pele em t=${t}`);
      const antes = medirPele(cores(rgb, pele));
      const medidas: Medida[] = [];
      const quadros: Record<string, string> = {};
      for (const look of LOOKS_FOLHA) {
        const html = join(dir, `look-${look}.html`);
        writeFileSync(html, paginaQuadro(pathToFileURL(png).href, look, coresLook));
        await pagina.goto(pathToFileURL(html).href, { waitUntil: 'load' });
        await pagina.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))');
        const shot = join(dir, `look-${look}.png`);
        await pagina.screenshot({ path: shot, type: 'png' });
        quadros[look] = shot;
        const bruto = join(dir, `look-${look}.rgb`);
        await ffmpeg(['-i', shot, '-f', 'rawvideo', '-pix_fmt', 'rgb24', bruto]);
        const saidaRgb = new Uint8Array(readFileSync(bruto));
        rmSync(bruto);
        const depoisChrome = medirPele(cores(saidaRgb, pele));
        const cor = look === 'tinta' ? coresLook.tinta : look === 'flash-cor' ? coresLook.flash : null;
        const d = definirLook(look, cor);
        const depoisModelo = medirPele(cores(rgb, pele).map((c) => aplicarLook(c, d)));
        const chrome = julgarPele(antes, depoisChrome);
        const modelo = julgarPele(antes, depoisModelo);
        medidas.push({ look, chrome, modelo, erroMatiz: depoisChrome.matiz - depoisModelo.matiz, erroCroma: depoisChrome.croma - depoisModelo.croma, parcial: LOOKS_PARCIAIS.includes(look) });
      }
      linhasFolha.push({ rotulo: p.rotulo, t, zona, quadros, medidas, amostras: pele.length });
      relatorio.push({
        rotulo: p.rotulo,
        projeto: p.pasta,
        t,
        zonaRosto: zona,
        pixelsDePele: pele.length,
        pele: antes,
        looks: medidas.map((m) => ({
          look: m.look,
          parcial: m.parcial,
          ok: m.parcial ? m.chrome.ok : null,
          motivo: m.chrome.motivo,
          matiz: +m.chrome.depois.matiz.toFixed(1),
          croma: +m.chrome.depois.croma.toFixed(1),
          giro: +m.chrome.giro.toFixed(1),
          razaoCroma: +m.chrome.razaoCroma.toFixed(3),
          modelo: { matiz: +m.modelo.depois.matiz.toFixed(1), croma: +m.modelo.depois.croma.toFixed(1) },
        })),
      });
    }

    // Folhas: por vídeo (rosto ampliado em cima, quadro inteiro embaixo) e a geral (só rostos).
    const rotuloLook: Record<string, string> = { nenhum: 'original', pb: 'pb', tinta: 'tinta', moody: 'moody', quente: 'quente', frio: 'frio', 'flash-cor': 'flash-cor' };
    const celula = (linha: (typeof linhasFolha)[number], m: Medida, alto: boolean) => {
      const z = linha.zona;
      // Recorte do rosto: zona inteira com folga, 4:5.
      const cw = z.w * L * 1.25;
      const ch = cw * 1.25;
      const cx = (z.x + z.w / 2) * L - cw / 2;
      const cy = (z.y + z.h * 0.55) * A - ch / 2;
      const w = 300;
      const s = w / cw;
      const tag = m.look === 'nenhum' ? 'referência' : m.parcial ? (m.chrome.ok ? 'pele ok' : 'PELE FALHOU') : 'estilizado';
      const corTag = m.look === 'nenhum' ? '#999' : m.parcial ? (m.chrome.ok ? '#2BE38B' : '#FF4545') : '#BBB';
      const medidaTxt = `matiz ${m.chrome.depois.matiz.toFixed(0)}° · croma ${m.chrome.depois.croma.toFixed(0)}${m.look === 'nenhum' ? '' : ` (${Math.round(m.chrome.razaoCroma * 100)}%)`}`;
      const rostoImg = `<div class="rosto" style="width:${w}px;height:${Math.round(ch * s)}px"><img src="${pathToFileURL(linha.quadros[m.look]!).href}" style="width:${Math.round(L * s)}px;height:${Math.round(A * s)}px;left:${Math.round(-cx * s)}px;top:${Math.round(-cy * s)}px"></div>`;
      const inteiro = alto ? `<img class="inteiro" src="${pathToFileURL(linha.quadros[m.look]!).href}">` : '';
      return `<div class="cel"><div class="nome">${rotuloLook[m.look]}</div>${rostoImg}${inteiro}<div class="tag" style="color:${corTag}">${tag}</div><div class="med">${medidaTxt}</div></div>`;
    };
    const estilo = `<style>html,body{margin:0;background:#111;color:#eee;font:22px/1.3 -apple-system,Helvetica,Arial,sans-serif}
.pag{padding:24px}.lin{display:flex;gap:10px;margin:8px 0 26px}.cel{width:300px}.nome{font-weight:700;font-size:26px;margin-bottom:6px}
.rosto{position:relative;overflow:hidden;border-radius:8px}.rosto img{position:absolute;max-width:none}.inteiro{width:300px;height:533px;display:block;margin-top:8px;border-radius:8px}
.tag{font-weight:700;margin-top:6px}.med{font-size:18px;color:#bbb}h1{font-size:30px;margin:0 0 4px}h2{font-size:24px;margin:10px 0 0}.sub{color:#aaa;font-size:19px}</style>`;
    const cab = (linha: (typeof linhasFolha)[number]) =>
      `<h2>${linha.rotulo} · t = ${linha.t.toFixed(2)} s · ${linha.amostras} pixels de pele (máscara do T09 ∩ rosto)</h2>`;
    const legenda = `<div class="sub">Renderizado no Chrome do motor com os filtros do compor. "pele ok": matiz da pele entre 20° e 75°, giro ≤ 10° e croma entre 70% e 135% do original (looks parciais). Tinta ${coresLook.tinta}, flash ${coresLook.flash} (pico).</div>`;
    const salvar = async (arq: string, corpo: string, largura: number) => {
      const html = join(trabalho, `${arq}.html`);
      writeFileSync(html, `<!doctype html><html><head><meta charset="utf-8">${estilo}</head><body><div class="pag" id="pag">${corpo}</div></body></html>`);
      await pagina.setViewport({ width: largura, height: 800, deviceScaleFactor: 1 });
      await pagina.goto(pathToFileURL(html).href, { waitUntil: 'load' });
      const alt = await pagina.evaluate<number>('document.getElementById("pag").getBoundingClientRect().height');
      await pagina.setViewport({ width: largura, height: Math.ceil(alt), deviceScaleFactor: 1 });
      await pagina.screenshot({ path: join(saida, `${arq}.png`), type: 'png' });
    };
    const larg = 24 * 2 + LOOKS_FOLHA.length * 310;
    for (const linha of linhasFolha) {
      await salvar(`pele-${linha.rotulo}`, `<h1>Pele nos looks · ${linha.rotulo}</h1>${legenda}${cab(linha)}<div class="lin">${linha.medidas.map((m) => celula(linha, m, true)).join('')}</div>`, larg);
    }
    await salvar('pele-looks', `<h1>Pele nos looks · os ${linhasFolha.length} vídeos do corpus</h1>${legenda}${linhasFolha.map((l) => `${cab(l)}<div class="lin">${l.medidas.map((m) => celula(l, m, false)).join('')}</div>`).join('')}`, larg);
  } finally {
    await navegador.close();
  }
  writeFileSync(join(saida, 'pele-looks.json'), JSON.stringify({ geradoEm: new Date().toISOString(), cores: coresLook, videos: relatorio }, null, 2) + '\n');
  for (const r of relatorio as { rotulo: string; looks: { look: string; parcial: boolean; ok: boolean | null; matiz: number; croma: number; giro: number; razaoCroma: number; motivo: string | null; modelo: { matiz: number } }[] }[]) {
    console.log(`\n${r.rotulo}`);
    for (const l of r.looks) console.log(`  ${l.look.padEnd(10)} matiz ${String(l.matiz).padStart(5)}° (modelo ${l.modelo.matiz}°) croma ${String(l.croma).padStart(5)} ${(l.razaoCroma * 100).toFixed(0).padStart(4)}% giro ${String(l.giro).padStart(6)}° ${l.parcial ? (l.ok ? 'ok' : `FALHOU: ${l.motivo}`) : ''}`);
  }
  if (existsSync(trabalho)) console.log(`\nFolhas em ${saida}`);
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  main().catch((e) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
