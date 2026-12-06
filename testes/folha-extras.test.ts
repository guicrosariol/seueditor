// T10: folhas de quadros e extras (B-roll e prints).
//
// Os vídeos e imagens são sintéticos, gerados pelo ffmpeg do motor. A folha
// de um vídeo de 60 s é conferida pixel a pixel: a cor de cada quadro diz de
// que trecho de 2 s ele veio, e os pixels do rótulo batem com a fonte bitmap.
// O HEIC é montado por testes/heif-sintetico.ts (o ffmpeg não tem muxer HEIF).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import {
  classificarExtra,
  lerSugestaoTrecho,
  planejarBroll,
  planejarRecorte,
  proximoId,
  type ArquivoExtras,
  type Extra,
} from '../pacote/scripts/extras.ts';
import {
  caixaRotulo,
  formatarTempo,
  gerarFolha,
  letraColuna,
  lerDuracao,
  planejarFolha,
  planejarGrade,
  regiaoDaCelula,
  type ResultadoFolha,
} from '../pacote/scripts/folha.ts';
import { binarioDisponivel, executarBinario, pastaMotor } from '../pacote/scripts/motor.ts';
import { interpretarProbe } from '../pacote/scripts/probe.ts';
import { criarProjeto } from '../pacote/scripts/projeto.ts';
import { mascaraTexto, medirTexto } from '../pacote/scripts/texto-bitmap.ts';
import { escreverHeic } from './heif-sintetico.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const TEM_FFMPEG = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe');
const PULAR = TEM_FFMPEG
  ? false
  : `sem ffmpeg/ffprobe em ${pastaMotor()}/runtime. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.`;

function rodar(args: string[], env: Record<string, string> = {}) {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 300_000,
  });
  return { status: r.status, env: JSON.parse(r.stdout) as Envelope<any> };
}

async function ffmpeg(args: string[]): Promise<void> {
  const r = await executarBinario('ffmpeg', ['-nostdin', '-v', 'error', '-y', ...args], { timeoutMs: 300_000 });
  if (r.codigo !== 0) throw new Error(`ffmpeg falhou: ${r.stderr}`);
}

async function ffprobeJson(arquivo: string, extra: string[] = []): Promise<any> {
  const r = await executarBinario('ffprobe', ['-v', 'error', '-show_streams', '-show_format', ...extra, '-of', 'json', arquivo]);
  return JSON.parse(r.stdout);
}

/** Decodifica um PNG em RGB 8 bits. */
async function lerPng(arquivo: string, pasta: string): Promise<{ largura: number; altura: number; px: Buffer }> {
  const j = await ffprobeJson(arquivo);
  const largura = Number(j.streams[0].width);
  const altura = Number(j.streams[0].height);
  const bruto = join(pasta, `px-${Math.random().toString(36).slice(2)}.rgb`);
  await ffmpeg(['-i', arquivo, '-f', 'rawvideo', '-pix_fmt', 'rgb24', bruto]);
  const px = readFileSync(bruto);
  rmSync(bruto);
  return { largura, altura, px };
}

const pixel = (img: { largura: number; px: Buffer }, x: number, y: number) => {
  const i = (y * img.largura + x) * 3;
  return [img.px[i]!, img.px[i + 1]!, img.px[i + 2]!] as const;
};

// ------------------------------------------------------------------ funções puras

describe('folha.ts e texto-bitmap.ts (funções puras)', () => {
  it('lê durações e formata tempos', () => {
    assert.equal(lerDuracao('2s'), 2);
    assert.equal(lerDuracao('1,5s'), 1.5);
    assert.equal(lerDuracao('500ms'), 0.5);
    assert.equal(lerDuracao('1:05'), 65);
    assert.equal(lerDuracao('dois'), null);
    assert.equal(formatarTempo(0, false), '0:00');
    assert.equal(formatarTempo(62, false), '1:02');
    assert.equal(formatarTempo(2.5, true), '0:02.5');
    assert.equal(formatarTempo(3725, false), '1:02:05');
  });

  it('planeja a folha de 60 s: 30 quadros a cada 2 s, mosaico quase quadrado', () => {
    const p = planejarFolha({ duracaoS: 60, largura: 1080, altura: 1920 });
    assert.equal(p.tempos.length, 30);
    assert.deepEqual(p.tempos.slice(0, 3), [0, 2, 4]);
    assert.equal(p.tempos.at(-1), 58);
    assert.deepEqual(p.celula, { largura: 240, altura: 426 });
    assert.equal(p.colunas, 8);
    assert.equal(p.linhas, 4);
    assert.ok(p.largura <= 2048 && p.altura <= 2048, `${p.largura}×${p.altura}`);
    assert.equal(p.quadros[1]!.rotulo, '0:02');
    assert.equal(p.intervaloAjustado, false);
  });

  it('aumenta o intervalo quando passariam de 60 quadros, e recusa trecho vazio', () => {
    const p = planejarFolha({ duracaoS: 600, largura: 1080, altura: 1920 });
    assert.equal(p.intervaloAjustado, true);
    assert.equal(p.intervaloS, 10);
    assert.equal(p.tempos.length, 60);
    assert.throws(() => planejarFolha({ duracaoS: 10, largura: 1080, altura: 1920 }, { inicioS: 12 }), /trecho/);
    const h = planejarFolha({ duracaoS: 10, largura: 1920, altura: 1080 });
    assert.ok(h.celula.largura > h.celula.altura);
  });

  it('a grade de 9:16 é A–I × 1–16 e localiza células', () => {
    const g = planejarGrade(1080, 1920);
    assert.equal(g.colunas, 9);
    assert.equal(g.linhas, 16);
    assert.equal(g.rotulosColunas.join(''), 'ABCDEFGHI');
    assert.deepEqual(regiaoDaCelula(g, 'A1'), { x0: 0, x1: 1 / 9, y0: 0, y1: 1 / 16 });
    assert.deepEqual(regiaoDaCelula(g, 'i16'), { x0: 8 / 9, x1: 1, y0: 15 / 16, y1: 1 });
    assert.throws(() => regiaoDaCelula(g, 'J1'), /não existe/);
    const h = planejarGrade(1920, 1080);
    assert.equal(h.colunas, 16);
    assert.equal(h.linhas, 9);
    assert.equal(letraColuna(26), 'AA');
  });

  it('a fonte bitmap mede e desenha os caracteres do rótulo', () => {
    assert.deepEqual(medirTexto('0:02', 3), { largura: 4 * 18 - 3, altura: 21 });
    const m = mascaraTexto('0:02', 3);
    assert.ok(m.acesos.reduce((s, v) => s + v, 0) > 100);
    // "1" e "7" são diferentes.
    assert.notDeepEqual(mascaraTexto('1', 1).acesos, mascaraTexto('7', 1).acesos);
  });
});

describe('extras.ts (funções puras)', () => {
  it('classifica por extensão e lê a sugestão de trecho', () => {
    assert.deepEqual(classificarExtra('a.PNG'), { tipo: 'print', heic: false });
    assert.deepEqual(classificarExtra('foto.HEIC'), { tipo: 'print', heic: true });
    assert.deepEqual(classificarExtra('clipe.mov'), { tipo: 'broll', heic: false });
    assert.equal(classificarExtra('doc.pdf'), null);
    assert.deepEqual(lerSugestaoTrecho('12.5-16'), { inicio: 12.5, fim: 16 });
    assert.deepEqual(lerSugestaoTrecho('0:12 – 0:16'), { inicio: 12, fim: 16 });
    assert.equal(lerSugestaoTrecho('16-12'), null);
    assert.equal(lerSugestaoTrecho('depois'), null);
  });

  it('recorte central: horizontal mostra 32% da largura; 9:16 é exato', () => {
    const h = planejarRecorte(1920, 1080);
    assert.equal(h.enquadramento, 'recorte');
    assert.ok(Math.abs(h.visivel.largura - 0.316) < 0.002);
    assert.equal(h.visivel.altura, 1);
    assert.equal(h.ampliado, true);
    const v = planejarRecorte(1080, 1920);
    assert.equal(v.enquadramento, 'exato');
    assert.equal(v.ampliado, false);
    assert.equal(planejarRecorte(2160, 3840).ampliado, false);
  });

  it('o plano do B-roll tira o áudio, converte HDR e põe keyframe a cada 15 quadros', () => {
    const probe = interpretarProbe(
      {
        streams: [
          { index: 0, codec_type: 'video', codec_name: 'hevc', width: 1920, height: 1080, r_frame_rate: '30/1', avg_frame_rate: '30/1', time_base: '1/600', pix_fmt: 'yuv420p10le', color_transfer: 'arib-std-b67', color_primaries: 'bt2020', color_space: 'bt2020nc' },
          { index: 1, codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 },
        ],
        format: { duration: '5', format_name: 'mov,mp4' },
      },
      { arquivo: 'b.mov' },
    );
    const p = planejarBroll(probe, 'saida.mp4');
    assert.ok(p.args.includes('-an'));
    assert.equal(p.args[p.args.indexOf('-g') + 1], '15');
    assert.equal(p.args[p.args.indexOf('-keyint_min') + 1], '15');
    assert.match(p.filtroVideo, /tonemap=tonemap=hable/);
    assert.match(p.filtroVideo, /crop=1080:1920/);
    assert.equal(p.hdr, 'hlg');
  });

  it('ids sequenciais por tipo', () => {
    const x = (id: string, tipo: 'print' | 'broll') => ({ id, tipo }) as Extra;
    assert.equal(proximoId([], 'broll'), 'broll-01');
    assert.equal(proximoId([x('print-01', 'print'), x('print-03', 'print'), x('broll-01', 'broll')], 'print'), 'print-04');
  });
});

// ------------------------------------------------------------------ com ffmpeg

describe('seueditor folha (ffmpeg do motor)', { skip: PULAR }, () => {
  let pasta: string;
  let video: string;

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-t10-folha-'));
    video = join(pasta, 'sintetico-60s.mp4');
    // Cinza que muda a cada 2 s: o bloco k (t ∈ [2k, 2k+2)) tem luma 16 + (k mod 8)·30.
    await ffmpeg([
      '-f', 'lavfi', '-i', 'nullsrc=s=360x640:r=30:d=60',
      '-vf', "geq=lum='16+mod(floor(T/2)\\,8)*30':cb=128:cr=128,format=yuv420p",
      '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '30', video,
    ]);
  });
  after(() => rmSync(pasta, { recursive: true, force: true }));

  it('gera a folha de 60 s numa imagem só, com o quadro certo e o timestamp em cada célula', async () => {
    const saida = join(pasta, 'folha.png');
    const r = rodar(['folha', video, '--saida', saida]);
    assert.equal(r.status, 0, JSON.stringify(r.env.erros));
    const d = r.env.dados as ResultadoFolha;
    assert.equal(d.quadros.length, 30);
    assert.equal(d.quadrosLidos, 30);
    const img = await lerPng(saida, pasta);
    assert.equal(img.largura, d.largura);
    assert.equal(img.altura, d.altura);

    const plano = planejarFolha({ duracaoS: 60, largura: 360, altura: 640 });
    for (let k = 0; k < d.quadros.length; k++) {
      const q = d.quadros[k]!;
      // Conteúdo: o centro da célula tem o cinza do bloco k.
      const [cr] = pixel(img, q.x + Math.round(d.celula.largura / 2), q.y + Math.round(d.celula.altura / 3));
      const luma = 16 + (k % 8) * 30;
      const esperado = Math.round(((luma - 16) * 255) / 219);
      assert.ok(Math.abs(cr - esperado) <= 6, `quadro ${k}: cinza ${cr}, esperado ${esperado}`);
      // Rótulo: os pixels acesos da fonte são brancos; os apagados, escuros (caixa).
      const c = caixaRotulo(plano, k);
      const m = mascaraTexto(q.rotulo, d.escalaRotulo);
      let acertos = 0;
      for (let y = 0; y < m.altura; y++) {
        for (let x = 0; x < m.largura; x++) {
          const [p] = pixel(img, c.texto.x + x, c.texto.y + y);
          if (m.acesos[y * m.largura + x] ? p > 200 : p < 90) acertos++;
        }
      }
      assert.ok(acertos / (m.largura * m.altura) > 0.98, `rótulo ${q.rotulo}: ${acertos}/${m.largura * m.altura}`);
    }
  });

  it('com --grade, desenha as linhas e põe os rótulos na margem', async () => {
    const saida = join(pasta, 'folha-grade.png');
    const r = rodar(['folha', video, '--grade', '--intervalo', '10s', '--saida', saida]);
    assert.equal(r.status, 0, JSON.stringify(r.env.erros));
    const d = r.env.dados as ResultadoFolha;
    assert.equal(d.grade!.colunas, 9);
    assert.equal(d.grade!.linhas, 16);
    assert.ok(d.margem.topo > 0 && d.margem.esquerda > 0);
    assert.equal(d.quadros.length, 6);
    const img = await lerPng(saida, pasta);
    const q = d.quadros[0]!;
    // Linha vertical entre A e B: amarelada sobre o cinza.
    const xLinha = q.x + Math.round(d.celula.largura / 9);
    const [lr, , lb] = pixel(img, xLinha, q.y + 100);
    assert.ok(lr - lb > 90, `linha da grade: ${lr}/${lb}`);
    // Fora da linha, o cinza do quadro fica intacto.
    const [fr, , fb] = pixel(img, xLinha + 5, q.y + 100);
    assert.ok(Math.abs(fr - fb) < 6);
    // Rótulo "A" em amarelo na margem acima do quadro.
    const mA = mascaraTexto('A', d.escalaGrade);
    let amarelos = 0;
    for (let y = q.y - d.margem.topo; y < q.y; y++) {
      for (let x = q.x; x < q.x + Math.round(d.celula.largura / 9); x++) {
        const [pr, , pb] = pixel(img, x, y);
        if (pr > 200 && pb < 80) amarelos++;
      }
    }
    assert.ok(amarelos >= mA.acesos.reduce((s, v) => s + v, 0) * 0.9, `pixels do "A": ${amarelos}`);
  });

  it('instantes avulsos pegam o quadro certo, mesmo com GOP longo e tempo arredondado ao milésimo (T24: transicoes.png)', async () => {
    // Luma que muda a cada quadro (16 + (n mod 8)·30) e um keyframe só a cada 10 s.
    const v = join(pasta, 'quadros-gop-longo.mp4');
    await ffmpeg([
      '-f', 'lavfi', '-i', 'nullsrc=s=360x640:r=30:d=40',
      '-vf', "geq=lum='16+mod(N\\,8)*30':cb=128:cr=128,format=yuv420p",
      '-c:v', 'libx264', '-preset', 'ultrafast', '-g', '300', '-bf', '2', v,
    ]);
    // Os instantes do QA: "antes" e "depois" de cada corte, em quadros de 30 fps arredondados (3,267 = quadro 98).
    const quadros = [98, 99, 127, 128, 779, 780, 797, 798, 917, 918];
    const instantes = quadros.map((q) => Number((q / 30).toFixed(3)));
    const saida = join(pasta, 'instantes.png');
    const d = await gerarFolha(v, saida, { instantes, larguraCelula: 120 });
    assert.equal(d.quadrosLidos, quadros.length, 'todas as células com quadro (nenhuma cinza)');
    const img = await lerPng(saida, pasta);
    d.quadros.forEach((q, k) => {
      const [cr] = pixel(img, q.x + Math.round(d.celula.largura / 2), q.y + Math.round(d.celula.altura / 3));
      const esperado = Math.round((((quadros[k]! % 8) * 30) * 255) / 219);
      assert.ok(Math.abs(cr - esperado) <= 6, `célula ${q.rotulo} (quadro ${quadros[k]}): cinza ${cr}, esperado ${esperado}`);
    });
  });

  it('folha de um trecho com intervalo fracionado', () => {
    const r = rodar(['folha', video, '--inicio', '10', '--fim', '13', '--intervalo', '0.5s', '--saida', join(pasta, 'trecho.png')]);
    assert.equal(r.status, 0, JSON.stringify(r.env.erros));
    assert.deepEqual(
      r.env.dados.quadros.map((q: { rotulo: string }) => q.rotulo),
      ['0:10.0', '0:10.5', '0:11.0', '0:11.5', '0:12.0', '0:12.5'],
    );
  });

  it('erros de uso', () => {
    const casos: [string[], number, string][] = [
      [['folha'], 2, 'video-ausente'],
      [['folha', video, video], 2, 'argumentos-demais'],
      [['folha', video, '--intervalo', 'abc'], 2, 'opcao-invalida'],
      [['folha', video, '--intervalo', '0'], 2, 'opcao-invalida'],
      [['folha', video, '--saida', join(pasta, 'x.jpg')], 2, 'saida-invalida'],
      [['folha', video, '--inicio', '70', '--saida', join(pasta, 'y.png')], 2, 'trecho-vazio'],
      [['folha', video, '--largura', '10'], 2, 'opcao-invalida'],
      [['folha', join(pasta, 'nao-existe.mp4')], 1, 'arquivo-inexistente'],
    ];
    for (const [args, status, codigo] of casos) {
      const r = rodar(args);
      assert.equal(r.status, status, `${args.join(' ')} → ${JSON.stringify(r.env.erros)}`);
      assert.equal(r.env.ok, false);
      assert.equal(r.env.erros[0]!.codigo, codigo, args.join(' '));
    }
  });
});

describe('seueditor extras (ffmpeg do motor)', { skip: PULAR }, () => {
  let pasta: string;
  let trabalho: string;
  let projeto: string;
  let env: Record<string, string>;
  const arq: Record<string, string> = {};

  before(async () => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-t10-extras-'));
    trabalho = join(pasta, 'trabalho');
    env = { SEUEDITOR_PASTA: trabalho };
    projeto = criarProjeto('extras teste', { ...process.env, SEUEDITOR_PASTA: trabalho });
    const fontes = join(pasta, 'fontes');
    mkdirSync(fontes, { recursive: true });
    // B-roll horizontal, HDR (HLG, HEVC 10 bits), 25 fps, com áudio.
    arq.broll = join(fontes, 'broll horizontal.mov');
    await ffmpeg([
      '-f', 'lavfi', '-i', 'testsrc2=s=1280x720:r=25:d=3', '-f', 'lavfi', '-i', 'sine=f=440:d=3',
      '-vf', 'setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc',
      '-c:v', 'libx265', '-x265-params', 'log-level=error', '-tag:v', 'hvc1', '-pix_fmt', 'yuv420p10le',
      '-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc', '-c:a', 'aac', '-shortest', arq.broll,
    ]);
    // B-roll vertical SDR 9:16, sem áudio.
    arq.vertical = join(fontes, 'vertical.mp4');
    await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=1080x1920:r=30:d=2', '-c:v', 'libx264', '-preset', 'ultrafast', '-pix_fmt', 'yuv420p', arq.vertical]);
    arq.png = join(fontes, 'print.png');
    await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=1170x2532:d=1', '-frames:v', '1', arq.png]);
    arq.jpg = join(fontes, 'foto.jpeg');
    await ffmpeg(['-f', 'lavfi', '-i', 'testsrc2=s=800x600:d=1', '-frames:v', '1', '-q:v', '3', arq.jpg]);
    arq.heic = join(fontes, 'foto.heic');
    await escreverHeic(arq.heic, 320, 240, { pasta: fontes });
    arq.heicGrade = join(fontes, 'iphone.heic');
    await escreverHeic(arq.heicGrade, 512, 384, { pasta: fontes, grade: [2, 2] });
    arq.txt = join(fontes, 'notas.txt');
    writeFileSync(arq.txt, 'oi');
  });
  after(() => rmSync(pasta, { recursive: true, force: true }));

  it('recebe B-roll horizontal (recorte e aviso), vertical, PNG, JPG e HEIC (simples e em grade)', async () => {
    const r = rodar(['extras', 'receber', '--projeto', projeto, arq.broll!, arq.vertical!, arq.png!, arq.jpg!, arq.heic!, arq.heicGrade!], env);
    assert.equal(r.status, 0, JSON.stringify(r.env.erros));
    const recebidos = r.env.dados.recebidos as Extra[];
    assert.deepEqual(
      recebidos.map((x) => [x.id, x.arquivo]),
      [
        ['broll-01', 'extras/broll-01.mp4'],
        ['broll-02', 'extras/broll-02.mp4'],
        ['print-01', 'extras/print-01.png'],
        ['print-02', 'extras/print-02.jpg'],
        ['print-03', 'extras/print-03.jpg'],
        ['print-04', 'extras/print-04.jpg'],
      ],
    );
    const codigos = r.env.avisos.map((a: { codigo: string; detalhes?: { id?: string } }) => `${a.codigo}:${a.detalhes?.id}`);
    assert.ok(codigos.includes('recorte-central:broll-01'), codigos.join());
    assert.ok(codigos.includes('audio-descartado:broll-01'));
    assert.ok(!codigos.some((c: string) => c.endsWith(':broll-02') && c.startsWith('recorte')), 'o vertical não gera aviso de recorte');

    // B-roll: 1080×1920, 30 fps CFR, H.264 SDR BT.709, sem áudio, keyframe a cada 0,5 s.
    const b = await ffprobeJson(join(projeto, 'extras', 'broll-01.mp4'));
    const v = b.streams.find((s: any) => s.codec_type === 'video');
    assert.equal(b.streams.filter((s: any) => s.codec_type === 'audio').length, 0);
    assert.deepEqual([v.width, v.height, v.codec_name, v.r_frame_rate, v.color_transfer, v.color_primaries, v.pix_fmt], [1080, 1920, 'h264', '30/1', 'bt709', 'bt709', 'yuv420p']);
    const pk = await executarBinario('ffprobe', ['-v', 'error', '-select_streams', 'v', '-show_entries', 'packet=pts_time,flags', '-of', 'csv=p=0', join(projeto, 'extras', 'broll-01.mp4')]);
    const chaves = pk.stdout.split('\n').filter((l) => l.includes('K')).map((l) => Number(l.split(',')[0]));
    assert.deepEqual(chaves, [0, 0.5, 1, 1.5, 2, 2.5]);

    const b1 = recebidos[0]!;
    assert.equal(b1.tratamento.enquadramento, 'recorte');
    assert.equal(b1.tratamento.hdrConvertido, true);
    assert.equal(b1.tratamento.audioDescartado, true);
    assert.equal(b1.origem.probe.hdr, 'hlg');
    assert.equal(b1.probe.fps, 30);
    assert.equal(b1.probe.temAudio, false);

    // Prints: PNG e JPG copiados como vieram; HEIC convertido para JPG com as dimensões certas (a grade inteira).
    assert.equal(readFileSync(join(projeto, 'extras', 'print-01.png')).equals(readFileSync(arq.png!)), true);
    assert.equal(readFileSync(join(projeto, 'extras', 'print-02.jpg')).equals(readFileSync(arq.jpg!)), true);
    const p3 = recebidos[4]!;
    assert.deepEqual([p3.probe.codec, p3.probe.largura, p3.probe.altura, p3.tratamento.convertidoDe], ['mjpeg', 320, 240, 'heic']);
    const p4 = recebidos[5]!;
    assert.deepEqual([p4.origem.probe.largura, p4.origem.probe.altura], [512, 384], 'probe do HEIC em grade usa a grade');
    assert.deepEqual([p4.probe.largura, p4.probe.altura], [512, 384]);
    // O JPG do HEIC em grade tem a imagem montada: o canto superior direito (tile 2) é colorido, não preto.
    const jpg = await lerPng(join(projeto, 'extras', 'print-04.jpg'), pasta);
    const [cr, cg, cb] = pixel(jpg, 500, 150);
    assert.ok(cr + cg + cb > 150, `tile direito vazio? ${cr},${cg},${cb}`);

    // Folha (B-roll) e miniatura (print) para o agente descrever.
    for (const x of recebidos) assert.ok(existsSync(join(projeto, x.folha)), x.folha);
    const fb = r.env.dados.folhas['broll-01'];
    assert.equal(fb.intervaloS, 0.5);
    assert.equal(fb.quadrosLidos, 6);
    const mini = await ffprobeJson(join(projeto, 'extras', 'folhas', 'print-01.png'));
    assert.deepEqual([mini.streams[0].width, mini.streams[0].height], [710, 1536]);

    // Originais intocados em recebidos/.
    assert.ok(readdirSync(join(trabalho, 'recebidos')).includes('broll horizontal.mov'));

    // extras.json
    const ej = JSON.parse(readFileSync(join(projeto, 'extras.json'), 'utf8')) as ArquivoExtras;
    assert.equal(ej.versao, 1);
    assert.equal(ej.extras.length, 6);
    for (const x of ej.extras) {
      for (const k of ['id', 'tipo', 'arquivo', 'origem', 'probe', 'folha']) assert.ok(k in x, `${x.id} sem ${k}`);
      assert.equal(x.descricao, null);
      assert.equal(x.sugestao_trecho, null);
      assert.ok(!x.arquivo.startsWith('/'), 'arquivo relativo ao projeto');
    }
  });

  it('o mesmo arquivo de novo é ignorado com aviso', () => {
    const r = rodar(['extras', 'receber', '--projeto', projeto, arq.png!], env);
    assert.equal(r.status, 0);
    assert.equal(r.env.dados.recebidos.length, 0);
    assert.equal(r.env.avisos[0]!.codigo, 'extra-repetido');
    assert.equal(r.env.dados.repetidos[0].id, 'print-01');
  });

  it('descrever grava a descrição e a sugestão no extras.json; listar mostra o que falta', () => {
    const r = rodar(['extras', 'descrever', '--projeto', projeto, 'print-01', '--descricao', 'Print de um app com barras coloridas.', '--sugestao-trecho', '12.5-16', '--modo', 'sobreposto', '--fala', 'olha esse app'], env);
    assert.equal(r.status, 0, JSON.stringify(r.env.erros));
    const ej = JSON.parse(readFileSync(join(projeto, 'extras.json'), 'utf8')) as ArquivoExtras;
    const x = ej.extras.find((e) => e.id === 'print-01')!;
    assert.equal(x.descricao, 'Print de um app com barras coloridas.');
    assert.deepEqual(x.sugestao_trecho, { inicio: 12.5, fim: 16, modo: 'sobreposto', fala: 'olha esse app' });
    const l = rodar(['extras', 'listar', '--projeto', projeto], env);
    assert.equal(l.status, 0);
    assert.ok(!l.env.dados.semDescricao.includes('print-01'));
    assert.ok(l.env.dados.semDescricao.includes('broll-01'));
    const limpa = rodar(['extras', 'descrever', '--projeto', projeto, 'print-01', '--sugestao-trecho', 'nenhum'], env);
    assert.equal(limpa.env.dados.extra.sugestao_trecho, null);
  });

  it('erros: nada é copiado se um arquivo da lista for inválido', () => {
    const antes = readFileSync(join(projeto, 'extras.json'), 'utf8');
    const casos: [string[], number, string][] = [
      [['extras', 'receber', arq.png!], 2, 'projeto-ausente'],
      [['extras', 'receber', '--projeto', projeto], 2, 'arquivo-ausente'],
      [['extras', 'receber', '--projeto', 'nao-existe', arq.png!], 1, 'projeto-inexistente'],
      [['extras', 'receber', '--projeto', projeto, arq.vertical!, join(pasta, 'sumiu.png')], 1, 'arquivo-inexistente'],
      [['extras', 'receber', '--projeto', projeto, arq.jpg!, arq.txt!], 1, 'formato-nao-suportado'],
      [['extras', 'descrever', '--projeto', projeto, 'print-99', '--descricao', 'x'], 2, 'extra-inexistente'],
      [['extras', 'descrever', '--projeto', projeto, 'print-01'], 2, 'nada-a-gravar'],
      [['extras', 'descrever', '--projeto', projeto, 'print-01', '--sugestao-trecho', '16-12'], 2, 'sugestao-invalida'],
      [['extras', 'descrever', '--projeto', projeto, 'print-01', '--descricao', 'x', '--modo', 'lateral', '--sugestao-trecho', '1-2'], 2, 'modo-invalido'],
      [['extras', 'descrever', '--projeto', projeto, 'broll-01', '--sugestao-trecho', '1-2', '--modo', 'sobreposto'], 2, 'modo-invalido'],
      [['extras', 'descrever', '--projeto', projeto], 2, 'id-ausente'],
    ];
    for (const [args, status, codigo] of casos) {
      const r = rodar(args, env);
      assert.equal(r.status, status, `${args.join(' ')} → ${JSON.stringify(r.env.erros)}`);
      assert.equal(r.env.erros[0]!.codigo, codigo, args.join(' '));
    }
    const depois = JSON.parse(readFileSync(join(projeto, 'extras.json'), 'utf8')) as ArquivoExtras;
    assert.equal(depois.extras.length, (JSON.parse(antes) as ArquivoExtras).extras.length);
    assert.ok(!readdirSync(join(trabalho, 'recebidos')).includes('sumiu.png'));
  });
});
