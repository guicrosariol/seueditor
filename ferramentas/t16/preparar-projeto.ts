// Projeto de teste do T16: só o IMG_8415 (clipe-01 do projeto do corpus).
//
// Cria `projetos/2026-12-05-img-8415/` na pasta de trabalho de desenvolvimento
// com links físicos (sem copiar bytes) para o normalizado, a transcrição e o
// rastreamento do clipe-01 do `2026-12-04-corpus-t06`, e roda `cortes sugerir`
// e `cortes timeline` pela CLI. Copia também o plano escrito à mão
// (`ferramentas/t16/decupagem-img-8415.json`) e os extras de teste.
//
// Uso (na raiz):
//   SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor SEUEDITOR_PASTA=$PWD/testes/saidas/trabalho \
//     node ferramentas/t16/preparar-projeto.ts [--refazer]

import { copyFileSync, existsSync, linkSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { executarCli } from '../../pacote/scripts/cli.ts';
import { comandos } from '../../pacote/scripts/comandos/index.ts';
import { abrirChrome, executarBinario } from '../../pacote/scripts/motor.ts';
import { pastaProjetos } from '../../pacote/scripts/pastas.ts';
import type { Projeto } from '../../pacote/scripts/projeto.ts';

const AQUI = fileURLToPath(new URL('./', import.meta.url));
export const PROJETO_T16 = '2026-12-05-img-8415';
const ORIGEM = '2026-12-04-corpus-t06';

function ligar(de: string, para: string): void {
  mkdirSync(dirname(para), { recursive: true });
  if (existsSync(para)) return;
  try {
    linkSync(de, para);
  } catch {
    copyFileSync(de, para);
  }
}

/** Página de um anúncio fictício (o "print" do residencial), fotografada no Chrome do motor. */
const PAGINA_PRINT = `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;width:1200px;height:900px;font-family:sans-serif;background:#F3F1EC;color:#1C1C1C}
.topo{height:72px;background:#1F3B57;color:#fff;display:flex;align-items:center;padding:0 40px;font-size:28px;font-weight:700;letter-spacing:.04em}
.foto{margin:36px 40px 0;height:430px;border-radius:18px;background:linear-gradient(180deg,#8EC5FF 0%,#CFE6FF 55%,#9CB38A 56%,#6E8B5A 100%);position:relative;overflow:hidden}
.predio{position:absolute;bottom:0;left:430px;width:300px;height:380px;background:linear-gradient(90deg,#D9D4CA,#B9B2A6);border-radius:6px 6px 0 0}
.predio i{position:absolute;width:40px;height:26px;background:#5B7A99;border-radius:3px}
h1{margin:28px 40px 6px;font-size:52px}.sub{margin:0 40px;font-size:26px;color:#555}
.chips{margin:22px 40px;display:flex;gap:14px}.chips span{background:#fff;border:2px solid #1F3B57;border-radius:40px;padding:10px 22px;font-size:24px;font-weight:700;color:#1F3B57}
.preco{position:absolute;right:40px;bottom:120px;font-size:40px;font-weight:800;color:#1F3B57}
</style></head><body><div class="topo">IMÓVEIS · LANÇAMENTO</div><div class="foto"><div class="predio">${Array.from({ length: 18 }, (_, k) => `<i style="left:${30 + (k % 3) * 90}px;top:${20 + Math.floor(k / 3) * 58}px"></i>`).join('')}</div></div>
<h1>Residencial Aurora</h1><p class="sub">Pinheiros · 4 min a pé do metrô</p>
<div class="chips"><span>18 andares</span><span>72 m²</span><span>Varanda gourmet</span></div><div class="preco">a partir de R$ 1,1 mi</div></body></html>`;

async function gerarExtras(pasta: string, clipe02: string): Promise<void> {
  mkdirSync(pasta, { recursive: true });
  const png = join(pasta, 'print-aurora.png');
  if (!existsSync(png)) {
    const nav = await abrirChrome();
    try {
      const pagina = (await nav.newPage()) as unknown as {
        setViewport(v: { width: number; height: number }): Promise<void>;
        setContent(h: string): Promise<void>;
        screenshot(o: { path: string }): Promise<unknown>;
      };
      await pagina.setViewport({ width: 1200, height: 900 });
      await pagina.setContent(PAGINA_PRINT);
      await pagina.screenshot({ path: png });
    } finally {
      await nav.close();
    }
  }
  // B-roll: 4 s de outro vídeo do corpus (IMG_8416, a reforma do apartamento), com o áudio
  // original de propósito (a composição tem de descartá-lo; D16).
  const mp4 = join(pasta, 'broll-apartamento.mp4');
  if (!existsSync(mp4)) {
    const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', '-ss', '12', '-t', '4', '-i', clipe02, '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '18', '-c:a', 'aac', '-b:a', '128k', mp4]);
    if (r.codigo !== 0) throw new Error(`ffmpeg (B-roll) falhou:\n${r.stderr}`);
  }
}

const { values } = parseArgs({ options: { refazer: { type: 'boolean', default: false } } });
const origem = join(pastaProjetos(), ORIGEM);
const destino = join(pastaProjetos(), PROJETO_T16);
if (!existsSync(join(origem, 'projeto.json'))) throw new Error(`Projeto do corpus não encontrado: ${origem}`);
if (values.refazer) rmSync(destino, { recursive: true, force: true });

const p = JSON.parse(readFileSync(join(origem, 'projeto.json'), 'utf8')) as Projeto;
const clipe = p.clipes.find((c) => c.nomeOriginal === 'IMG_8415.MOV');
if (!clipe) throw new Error('O projeto do corpus não tem o IMG_8415.MOV.');
const novo: Projeto = { ...p, nome: 'IMG 8415', slug: 'img-8415', pasta: PROJETO_T16, clipes: [{ ...clipe, ordem: 1 }] };
mkdirSync(destino, { recursive: true });
writeFileSync(join(destino, 'projeto.json'), JSON.stringify(novo, null, 2) + '\n');
for (const rel of [
  `normalizados/${clipe.id}.mp4`,
  `transcricoes/${clipe.id}.json`,
  `rastreamento/${clipe.id}.rosto.json`,
  `rastreamento/${clipe.id}.mascara.mp4`,
  `trabalho/transcricao/${clipe.id}.wav`,
]) {
  if (existsSync(join(origem, rel))) ligar(join(origem, rel), join(destino, rel));
}
const indice = JSON.parse(readFileSync(join(origem, 'transcricao.json'), 'utf8')) as { projeto: string; clipes: { clipe: string }[] };
writeFileSync(
  join(destino, 'transcricao.json'),
  JSON.stringify({ ...indice, projeto: PROJETO_T16, clipes: indice.clipes.filter((c) => c.clipe === clipe.id) }, null, 2) + '\n',
);

// Extras de teste (print e B-roll), gerados aqui (sem download), e o plano escrito à mão.
await gerarExtras(join(destino, 'extras'), join(origem, 'normalizados', 'clipe-02.mp4'));
copyFileSync(join(AQUI, 'decupagem-img-8415.json'), join(destino, 'decupagem.json'));
mkdirSync(join(destino, 'cenas'), { recursive: true });
copyFileSync(join(AQUI, 'cenas', 'selo-editado.html'), join(destino, 'cenas', 'selo-editado.html'));

if (!existsSync(join(destino, 'timeline.json'))) {
  for (const sub of ['sugerir', 'timeline']) {
    const codigo = await executarCli(['cortes', sub, '--projeto', PROJETO_T16, '--json'], comandos, { stdout: () => {}, stderr: (t) => process.stderr.write(t) });
    if (codigo !== 0) throw new Error(`cortes ${sub} falhou (código ${codigo}).`);
  }
}
console.log(`Projeto pronto: ${destino}`);
