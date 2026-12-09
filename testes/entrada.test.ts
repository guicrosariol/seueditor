// T06: entrada (receber) e normalização.
//
// Os testes de integração usam o ffmpeg do motor de desenvolvimento
// (`testes/saidas/.motor`, ou `SEUEDITOR_MOTOR`) e vídeos sintéticos curtos
// gerados aqui. O corpus real não é usado (lento e fora do git).

import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import type { Envelope } from '../pacote/scripts/cli.ts';
import { binarioDisponivel, executarBinario, pastaMotor } from '../pacote/scripts/motor.ts';
import {
  ALVO,
  conferirSaida,
  planejarEnquadramento,
  planejarNormalizacao,
} from '../pacote/scripts/normalizacao.ts';
import { pastaProjetos, pastaRecebidos, pastaSeuEditor } from '../pacote/scripts/pastas.ts';
import { ehVfr, interpretarProbe, lerRazao, orientacao, sondar } from '../pacote/scripts/probe.ts';
import { dataLocal, slugificar, type Projeto } from '../pacote/scripts/projeto.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const CLI = join(RAIZ, 'pacote', 'scripts', 'seueditor.ts');
const MOTOR_DEV = join(RAIZ, 'testes', 'saidas', '.motor');

// Por padrão, usa o motor de desenvolvimento se ele existir.
if (!process.env.SEUEDITOR_MOTOR?.trim() && existsSync(MOTOR_DEV)) process.env.SEUEDITOR_MOTOR = MOTOR_DEV;
const TEM_FFMPEG = binarioDisponivel('ffmpeg') && binarioDisponivel('ffprobe');
const PULAR = TEM_FFMPEG
  ? false
  : `sem ffmpeg/ffprobe em ${pastaMotor()}/runtime. Instale o motor de desenvolvimento (veja pacote/scripts/LEIAME.md) ou defina SEUEDITOR_MOTOR.`;

// ------------------------------------------------------------------ unidades

describe('pastas.ts', () => {
  it('SEUEDITOR_PASTA sobrescreve a pasta de trabalho e leva a .motor junto', () => {
    const env = { SEUEDITOR_PASTA: '/tmp/se' };
    assert.equal(pastaSeuEditor(env), '/tmp/se');
    assert.equal(pastaRecebidos(env), '/tmp/se/recebidos');
    assert.equal(pastaProjetos(env), '/tmp/se/projetos');
    assert.equal(pastaMotor(env), '/tmp/se/.motor');
    assert.equal(pastaMotor({ ...env, SEUEDITOR_MOTOR: '/m' }), '/m');
  });
});

describe('projeto.ts', () => {
  it('slugifica nomes em PT-BR', () => {
    assert.equal(slugificar('Dicas de Café: 3 erros!'), 'dicas-de-cafe-3-erros');
    assert.equal(slugificar('  ação  '), 'acao');
    assert.equal(slugificar('!!!'), '');
  });
  it('data local AAAA-MM-DD', () => {
    assert.equal(dataLocal(new Date(2026, 11, 4, 23, 59)), '2026-12-04');
  });
});

/** JSON mínimo no formato do `ffprobe -show_streams -show_format -of json`. */
function ffprobeFalso(video: Record<string, unknown>, comAudio = true) {
  return {
    streams: [
      {
        index: 0,
        codec_type: 'video',
        codec_name: 'hevc',
        width: 1920,
        height: 1080,
        pix_fmt: 'yuv420p10le',
        r_frame_rate: '30/1',
        avg_frame_rate: '608700/20291',
        time_base: '1/600',
        ...video,
      },
      ...(comAudio ? [{ index: 1, codec_type: 'audio', codec_name: 'aac', sample_rate: '48000', channels: 2 }] : []),
    ],
    format: { duration: '67.6', format_name: 'mov,mp4', size: '100' },
  };
}

describe('probe.ts (interpretação)', () => {
  it('aplica a rotação nas dimensões efetivas e detecta HLG + Dolby Vision 8.4', () => {
    const p = interpretarProbe(
      ffprobeFalso({
        color_transfer: 'arib-std-b67',
        color_primaries: 'bt2020',
        color_space: 'bt2020nc',
        side_data_list: [
          { side_data_type: 'DOVI configuration record', dv_profile: 8, dv_level: 4, dv_bl_signal_compatibility_id: 4 },
          { side_data_type: 'Display Matrix', rotation: -90 },
        ],
      }),
      { arquivo: 'x.mov' },
    );
    assert.equal(p.video.rotacao, 270);
    assert.equal(p.video.largura, 1080);
    assert.equal(p.video.altura, 1920);
    assert.equal(p.video.orientacao, 'vertical');
    assert.equal(p.video.bitDepth, 10);
    assert.equal(p.video.hdr, 'hlg');
    assert.deepEqual(p.video.dolbyVision, { perfil: 8, nivel: 4, compatibilidade: 4 });
    assert.deepEqual(p.video.sideData, ['DOVI configuration record', 'Display Matrix']);
    assert.equal(p.audio?.taxaAmostragem, 48000);
  });

  it('sem rotação, 1920×1080 é horizontal; quadrado não é vertical', () => {
    const p = interpretarProbe(ffprobeFalso({}), { arquivo: 'x.mp4' });
    assert.equal(p.video.orientacao, 'horizontal');
    assert.equal(p.video.hdr, null);
    assert.equal(orientacao(1000, 1000), 'quadrado');
  });

  it('Dolby Vision sem tag de transfer usa a camada compatível', () => {
    const p = interpretarProbe(
      ffprobeFalso({ side_data_list: [{ side_data_type: 'DOVI configuration record', dv_profile: 8, dv_bl_signal_compatibility_id: 4 }] }),
      { arquivo: 'x.mov' },
    );
    assert.equal(p.video.hdr, 'hlg');
  });

  it('detecta VFR pelos intervalos entre pacotes', () => {
    const cfr = { minS: 1 / 30, maxS: 1 / 30, medianaS: 1 / 30 };
    assert.equal(ehVfr(cfr, 1 / 600, 30, 30), false);
    // base de 1 ms: 33/34 ms é arredondamento, não VFR
    assert.equal(ehVfr({ minS: 0.033, maxS: 0.034, medianaS: 0.033 }, 1 / 1000, 30, 30), false);
    assert.equal(ehVfr({ minS: 0.033, maxS: 0.1, medianaS: 0.033 }, 1 / 1000, 30, 30), true);
    const p = interpretarProbe(ffprobeFalso({}), {
      arquivo: 'x',
      pacotes: [0, 20, 40, 80, 100].map((pts) => ({ pts, duracao: null })),
    });
    assert.equal(p.video.vfr, true);
  });

  it('lê razões do ffprobe', () => {
    assert.equal(lerRazao('30000/1001').toFixed(3), '29.970');
    assert.equal(lerRazao('1:1'), 1);
    assert.equal(lerRazao('0/0'), 0);
  });
});

describe('normalizacao.ts (plano)', () => {
  it('9:16 exato, quase 9:16 (corte ≤ 2%) e fora de 9:16 (barras)', () => {
    assert.equal(planejarEnquadramento(1080, 1920).enquadramento, 'exato');
    const corte = planejarEnquadramento(1080, 1900);
    assert.equal(corte.enquadramento, 'corte');
    assert.match(corte.pos[0]!, /^crop=1080:1920/);
    const barras = planejarEnquadramento(1440, 1920);
    assert.equal(barras.enquadramento, 'barras');
    assert.deepEqual(barras.filtros, ['1080:1440']);
    assert.match(barras.pos[0]!, /^pad=1080:1920/);
  });

  it('HLG usa zscale + tonemap; SDR não', () => {
    const hlg = interpretarProbe(
      ffprobeFalso({ color_transfer: 'arib-std-b67', color_primaries: 'bt2020', color_space: 'bt2020nc', side_data_list: [{ side_data_type: 'Display Matrix', rotation: 90 }] }),
      { arquivo: 'x.mov' },
    );
    const plano = planejarNormalizacao(hlg, 'saida.mp4');
    assert.equal(plano.hdr, 'hlg');
    assert.equal(plano.ampliado, false);
    assert.match(plano.filtroVideo, /^fps=30,sidedata=mode=delete,zscale=tin=arib-std-b67:pin=bt2020:min=bt2020nc:rin=tv:t=linear:npl=100,format=gbrpf32le,zscale=p=bt709,tonemap=tonemap=hable:desat=0,zscale=t=bt709:m=bt709:r=tv,format=yuv420p,eq=saturation=0\.8,scale=1080:1920/);
    for (const a of ['libx264', 'high', 'yuv420p', '-map_metadata', 'cfr']) assert.ok(plano.args.includes(a), a);
    assert.equal(plano.args[plano.args.indexOf('-g') + 1], '30');
    assert.equal(plano.args[plano.args.indexOf('-ar') + 1], '48000');

    const sdr = interpretarProbe(ffprobeFalso({ width: 576, height: 1024, pix_fmt: 'yuv420p', color_transfer: 'bt709' }), { arquivo: 'w.mp4' });
    const p2 = planejarNormalizacao(sdr, 's.mp4');
    assert.equal(p2.hdr, null);
    assert.equal(p2.ampliado, true);
    assert.doesNotMatch(p2.filtroVideo, /tonemap/);
  });

  it('sem áudio não normaliza', () => {
    const p = interpretarProbe(ffprobeFalso({ width: 1080, height: 1920 }, false), { arquivo: 'x.mp4' });
    assert.throws(() => planejarNormalizacao(p, 's.mp4'), { codigo: 'sem-audio' } as object);
  });

  it('conferirSaida aponta o que está fora do padrão', () => {
    const p = interpretarProbe(ffprobeFalso({}), { arquivo: 'x.mp4' });
    const problemas = conferirSaida(p);
    assert.ok(problemas.some((x) => x.startsWith('dimensões')));
    assert.ok(problemas.some((x) => x.startsWith('codec')));
  });
});

// ------------------------------------------------------------------ integração (ffmpeg)

let pasta: string;
let midia: string;

function cli(...args: string[]) {
  const r = spawnSync(process.execPath, [CLI, ...args, '--json'], {
    encoding: 'utf8',
    env: { ...process.env, SEUEDITOR_PASTA: pasta },
  });
  const linhas = r.stdout.trim().split('\n');
  assert.equal(linhas.length, 1, `envelope em uma linha. stderr: ${r.stderr}`);
  return { codigo: r.status, envelope: JSON.parse(linhas[0]!) as Envelope<any> };
}

function sha256(arquivo: string): string {
  return createHash('sha256').update(readFileSync(arquivo)).digest('hex');
}

async function gerar(nome: string, args: string[]): Promise<string> {
  const saida = join(midia, nome);
  const r = await executarBinario('ffmpeg', ['-hide_banner', '-v', 'error', '-y', ...args, saida]);
  assert.equal(r.codigo, 0, r.stderr);
  return saida;
}

/** Vídeo testsrc2 + tom senoidal, H.264/AAC. */
async function gerarVideo(nome: string, w: number, h: number, extra: { segundos?: number; fps?: number; audio?: boolean; vf?: string; args?: string[] } = {}) {
  const d = extra.segundos ?? 1;
  return await gerar(nome, [
    '-f', 'lavfi', '-i', `testsrc2=s=${w}x${h}:r=${extra.fps ?? 25}:d=${d}`,
    ...(extra.audio === false ? [] : ['-f', 'lavfi', '-i', `sine=frequency=440:d=${d}`]),
    ...(extra.vf ? ['-vf', extra.vf] : []),
    ...(extra.args ?? []),
    '-c:v', 'libx264', '-preset', 'ultrafast',
    ...(extra.audio === false ? [] : ['-c:a', 'aac', '-shortest']),
  ]);
}

describe('receber e normalizar (ffmpeg do motor)', { skip: PULAR }, () => {
  before(() => {
    pasta = mkdtempSync(join(tmpdir(), 'seueditor-pasta-'));
    midia = mkdtempSync(join(tmpdir(), 'seueditor-midia-'));
  });
  after(() => {
    rmSync(pasta, { recursive: true, force: true });
    rmSync(midia, { recursive: true, force: true });
  });

  it('rejeita vídeo horizontal com a mensagem da D12, sem copiar nada', async () => {
    const h = await gerarVideo('horizontal.mp4', 1920, 1080, { fps: 30 });
    const { codigo, envelope } = cli('receber', h, '--projeto', 'horizontal');
    assert.equal(codigo, 1);
    assert.equal(envelope.ok, false);
    const erro = envelope.erros[0]!;
    assert.equal(erro.codigo, 'video-horizontal');
    assert.match(erro.mensagem, /está na horizontal \(1920×1080\)/);
    assert.match(erro.mensagem, /ainda não trabalha com vídeo horizontal/);
    assert.match(erro.mensagem, /Envie uma versão vertical/);
    assert.match(erro.mensagem, /não vai ser recortado/);
    assert.ok(erro.dica);
    assert.equal(existsSync(join(pasta, 'recebidos')), false);
    assert.equal(existsSync(join(pasta, 'projetos')), false);
  });

  it('rejeita vídeo quadrado como não vertical', async () => {
    const q = await gerarVideo('quadrado.mp4', 480, 480);
    const { codigo, envelope } = cli('receber', q, '--projeto', 'quadrado');
    assert.equal(codigo, 1);
    assert.equal(envelope.erros[0]!.codigo, 'video-quadrado');
  });

  it('rejeita vídeo sem áudio, arquivo corrompido e arquivo inexistente', async () => {
    const mudo = await gerarVideo('mudo.mp4', 360, 640, { audio: false });
    assert.equal(cli('receber', mudo, '--projeto', 'x').envelope.erros[0]!.codigo, 'sem-audio');

    const corrompido = join(midia, 'corrompido.mp4');
    writeFileSync(corrompido, Buffer.from('isto não é um vídeo'.repeat(50)));
    const r = cli('receber', corrompido, '--projeto', 'x');
    assert.equal(r.codigo, 1);
    assert.equal(r.envelope.erros[0]!.codigo, 'arquivo-invalido');
    assert.match(r.envelope.erros[0]!.mensagem, /corrompido/);

    assert.equal(cli('receber', join(midia, 'nao-existe.mov'), '--projeto', 'x').envelope.erros[0]!.codigo, 'arquivo-inexistente');
    assert.equal(existsSync(join(pasta, 'projetos')), false);
  });

  it('exige arquivos (uso inválido); sem --projeto, valida o vídeo antes de criar qualquer projeto', () => {
    const r = cli('receber', 'a.mov');
    assert.equal(r.codigo, 1);
    assert.equal(r.envelope.erros[0]!.codigo, 'arquivo-inexistente');
    assert.equal(existsSync(join(pasta, 'projetos')), false);
    assert.equal(cli('receber', '--projeto', 'x').codigo, 2);
    assert.equal(cli('normalizar').codigo, 2);
  });

  it('recebe (hash intacto, ordem de envio), adiciona ao projeto existente e normaliza', async () => {
    // vertical de baixa resolução
    const vertical = await gerarVideo('vertical.mp4', 360, 640, { segundos: 2 });
    // horizontal no arquivo, mas vertical pela rotação (como o iPhone)
    const deitado = await gerarVideo('deitado.mp4', 640, 360);
    const girado = await gerar('girado.mp4', ['-display_rotation:v:0', '90', '-i', deitado, '-c', 'copy']);
    // HLG sintético (10-bit, BT.2020, arib-std-b67)
    const hlg = await gerarVideo('hlg.mp4', 360, 640, {
      vf: 'setparams=color_primaries=bt2020:color_trc=arib-std-b67:colorspace=bt2020nc:range=tv,format=yuv420p10le',
    });
    // VFR: descarta um trecho de quadros
    const vfr = await gerarVideo('vfr.mp4', 360, 640, {
      segundos: 2,
      fps: 30,
      vf: "select='not(between(n\\,10\\,25))+not(mod(n\\,3))'",
      args: ['-fps_mode', 'vfr'],
    });
    // 3:4 vertical: encaixa com barras
    const tresQuartos = await gerarVideo('tres-quartos.mp4', 480, 640);

    // 1º envio: cria o projeto
    const r1 = cli('receber', vertical, girado, hlg, '--projeto', 'Teste de Café');
    assert.equal(r1.codigo, 0, JSON.stringify(r1.envelope.erros));
    const d1 = r1.envelope.dados;
    assert.equal(d1.criado, true);
    assert.equal(d1.projeto, `${dataLocal()}-teste-de-cafe`);
    assert.deepEqual(d1.recebidos.map((c: any) => c.id), ['clipe-01', 'clipe-02', 'clipe-03']);
    assert.ok(r1.envelope.avisos.some((a) => a.codigo === 'baixa-resolucao'));
    // o original em recebidos/ tem o mesmo hash do enviado
    for (const [c, origem] of [[d1.recebidos[0], vertical], [d1.recebidos[1], girado], [d1.recebidos[2], hlg]] as const) {
      assert.equal(c.sha256, sha256(origem));
      assert.equal(sha256(c.recebido), sha256(origem));
    }
    assert.equal(d1.recebidos[1].largura, 360);
    assert.equal(d1.recebidos[1].altura, 640);
    assert.equal(d1.recebidos[2].hdr, 'hlg');

    // 2º envio (pelo nome, com outra grafia): adiciona ao fim; repetido é ignorado
    const r2 = cli('receber', vfr, tresQuartos, vertical, '--projeto', 'teste de cafe');
    assert.equal(r2.codigo, 0, JSON.stringify(r2.envelope.erros));
    assert.equal(r2.envelope.dados.criado, false);
    assert.deepEqual(r2.envelope.dados.recebidos.map((c: any) => c.id), ['clipe-04', 'clipe-05']);
    assert.equal(r2.envelope.dados.recebidos[0].vfr, true);
    assert.equal(r2.envelope.dados.ignorados.length, 1);
    assert.ok(r2.envelope.avisos.some((a) => a.codigo === 'clipe-repetido'));
    assert.equal(r2.envelope.dados.totalClipes, 5);

    const pastaProjeto = d1.pasta as string;
    const projeto = JSON.parse(readFileSync(join(pastaProjeto, 'projeto.json'), 'utf8')) as Projeto;
    assert.deepEqual(projeto.clipes.map((c) => [c.ordem, c.nomeOriginal]), [
      [1, 'vertical.mp4'],
      [2, 'girado.mp4'],
      [3, 'hlg.mp4'],
      [4, 'vfr.mp4'],
      [5, 'tres-quartos.mp4'],
    ]);
    assert.equal(projeto.clipes[0]!.recebido.caminho, 'recebidos/vertical.mp4');
    assert.equal(projeto.clipes[0]!.normalizado.estado, 'pendente');
    assert.equal(projeto.clipes[1]!.probe.video.rotacao, 90);

    // normalizar
    const n = cli('normalizar', '--projeto', projeto.pasta);
    assert.equal(n.codigo, 0, JSON.stringify(n.envelope.erros));
    const clipes = n.envelope.dados.clipes as any[];
    assert.deepEqual(clipes.map((c) => c.estado), ['pronto', 'pronto', 'pronto', 'pronto', 'pronto']);
    assert.equal(clipes[2].hdrConvertido, 'hlg');
    assert.equal(clipes[0].hdrConvertido, null);
    assert.equal(clipes[4].enquadramento, 'barras');
    assert.ok(n.envelope.avisos.some((a) => a.codigo === 'baixa-resolucao'));
    assert.ok(n.envelope.avisos.some((a) => a.codigo === 'proporcao-diferente'));

    for (const c of clipes) {
      const p = await sondar(c.arquivo);
      assert.deepEqual(conferirSaida(p), [], c.id);
      assert.equal(p.video.largura, ALVO.largura);
      assert.equal(p.video.altura, ALVO.altura);
      assert.equal(p.video.fps, 30);
      assert.equal(p.video.fpsMedio, 30);
      assert.equal(p.video.vfr, false);
      // CFR: todos os quadros a 1/30 s
      assert.ok(Math.abs(p.video.intervaloQuadros!.maxS - 1 / 30) < 1e-3, c.id);
      assert.ok(Math.abs(p.video.intervaloQuadros!.minS - 1 / 30) < 1e-3, c.id);
      assert.equal(p.video.pixFmt, 'yuv420p');
      assert.equal(p.video.cor.transfer, 'bt709');
      assert.equal(p.video.cor.primaries, 'bt709');
      assert.equal(p.video.cor.matriz, 'bt709');
      assert.equal(p.video.dolbyVision, null);
      assert.deepEqual(p.video.sideData, []);
      assert.equal(p.audio?.taxaAmostragem, 48000);
      assert.equal(p.audio?.canais, 2);
    }

    // projeto.json atualizado
    const depois = JSON.parse(readFileSync(join(pastaProjeto, 'projeto.json'), 'utf8')) as Projeto;
    assert.equal(depois.clipes[0]!.normalizado.estado, 'pronto');
    assert.equal(depois.clipes[0]!.normalizado.caminho, 'normalizados/clipe-01.mp4');
    assert.equal(depois.clipes[0]!.normalizado.probe?.video.largura, 1080);
    assert.deepEqual(readdirSync(join(pastaProjeto, 'normalizados')).sort(), [
      'clipe-01.mp4', 'clipe-02.mp4', 'clipe-03.mp4', 'clipe-04.mp4', 'clipe-05.mp4',
    ]);
    // o original continua intacto
    assert.equal(sha256(join(pasta, 'recebidos', 'vertical.mp4')), sha256(vertical));

    // de novo: nada pendente
    const n2 = cli('normalizar', '--projeto', 'Teste de Café');
    assert.equal(n2.codigo, 0);
    assert.ok((n2.envelope.dados.clipes as any[]).every((c) => c.estado === 'ja-pronto'));
  });

  it('sem --projeto: cria um projeto novo "video" e depois "video-2", nunca soma ao que já existe', async () => {
    const v = await gerarVideo('sem-tema.mp4', 360, 640, { segundos: 1 });
    const v2 = await gerarVideo('sem-tema-2.mp4', 360, 640, { segundos: 2 });
    const a = cli('receber', v);
    assert.equal(a.codigo, 0, JSON.stringify(a.envelope.erros));
    const pa = (a.envelope.dados as { projeto: string }).projeto;
    assert.match(pa, /^\d{4}-\d{2}-\d{2}-video(-\d+)?$/);
    const b = cli('receber', v2);
    assert.equal(b.codigo, 0, JSON.stringify(b.envelope.erros));
    const pb = (b.envelope.dados as { projeto: string }).projeto;
    assert.notEqual(pb, pa);
    assert.match(pb, /-video-\d+$/);
  });

  it('normalizar em projeto inexistente dá erro orientativo', () => {
    const r = cli('normalizar', '--projeto', 'nao-existe');
    assert.equal(r.codigo, 1);
    assert.equal(r.envelope.erros[0]!.codigo, 'projeto-inexistente');
  });
});
