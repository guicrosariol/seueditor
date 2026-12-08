// Normalização da cópia de trabalho (D11).
//
// Saída: MP4 1080×1920, 30 fps CFR, H.264 High 8-bit (yuv420p) com tags
// BT.709, GOP fixo de 30 quadros (um keyframe por segundo, para corte
// preciso), CRF 18; áudio AAC-LC 48 kHz estéreo a 256 kbps. Metadados,
// capítulos, faixas de dados e side data (Dolby Vision, rotação) não vão
// para a saída.
//
// - Side data dos quadros (Dolby Vision, ambiente de exibição) é removido.
// - Rotação: o ffmpeg aplica a matriz de exibição automaticamente (autorotate).
// - HDR (HLG ou PQ; Dolby Vision 8.4 usa o caminho HLG): conversão de tons
//   para SDR BT.709 com zscale + tonemap (hable) e saturação a 0,8.
// - Enquadramento: se a proporção estiver a até 2% de 9:16, a imagem cobre o
//   quadro e o excedente é cortado no centro; senão, ela é encaixada inteira
//   com barras pretas (nunca corta mais que 2%). Fontes menores que
//   1080×1920 são ampliadas com lanczos.
//
// `planejarNormalizacao()` é pura (testável sem ffmpeg); `normalizarArquivo()`
// roda o ffmpeg do runtime.

import { renameSync, rmSync } from 'node:fs';
import { ErroSeuEditor } from './erros.ts';
import { executarBinario } from './motor.ts';
import type { Enquadramento } from './projeto.ts';
import { sondar, type ProbeStreamVideo, type ProbeVideo, type TipoHdr } from './probe.ts';

export const ALVO = { largura: 1080, altura: 1920, fps: 30 } as const;

/** Desvio máximo de proporção (relativo a 9:16) corrigido com corte em vez de barras. */
export const TOLERANCIA_CORTE = 0.02;

export const CODIFICACAO_VIDEO = [
  '-c:v', 'libx264',
  '-preset', 'medium',
  '-profile:v', 'high',
  '-crf', '18',
  '-g', String(ALVO.fps),
  '-keyint_min', String(ALVO.fps),
  '-sc_threshold', '0',
  '-pix_fmt', 'yuv420p',
  '-color_primaries', 'bt709',
  '-color_trc', 'bt709',
  '-colorspace', 'bt709',
  '-color_range', 'tv',
] as const;

export const CODIFICACAO_AUDIO = [
  '-c:a', 'aac',
  '-b:a', '256k',
  '-ar', '48000',
  '-ac', '2',
  // Preenche buracos/deriva do áudio e alinha o início em 0.
  '-af', 'aresample=48000:async=1:first_pts=0',
] as const;

export type PlanoNormalizacao = {
  hdr: TipoHdr;
  enquadramento: Enquadramento;
  ampliado: boolean;
  /** Fator de escala aplicado (1 = sem mudança de tamanho). */
  fatorEscala: number;
  /** Filtro de vídeo (`-vf`). */
  filtroVideo: string;
  /** Argumentos do ffmpeg, sem o binário. */
  args: string[];
};

function par(n: number): number {
  const r = Math.round(n);
  return r % 2 === 0 ? r : r + 1;
}

/**
 * Saturação depois da conversão HDR→SDR. O `hable` comprime a luz de cada pixel
 * e mantém a proporção entre R, G e B, então a cor sai mais forte que no HDR
 * original (lábios e pele avermelhados, telas de notebook estouradas). O
 * `desat` do tonemap não resolve: ele lava os realces e deixa a pele branca.
 * 0,8 deixa a pele natural sem mudar o brilho (medido em 3 vídeos HLG de iPhone).
 */
export const SATURACAO_HDR = 0.8;

/** Cadeia de conversão HDR→SDR (termina em yuv420p BT.709, faixa limitada). */
export function filtroTonemap(v: ProbeStreamVideo, hdr: Exclude<TipoHdr, null>): string {
  const tin = hdr === 'hlg' ? 'arib-std-b67' : 'smpte2084';
  const pin = v.cor.primaries ?? 'bt2020';
  const min = v.cor.matriz ?? 'bt2020nc';
  const rin = v.cor.faixa === 'pc' ? 'pc' : 'tv';
  return [
    `zscale=tin=${tin}:pin=${pin}:min=${min}:rin=${rin}:t=linear:npl=100`,
    'format=gbrpf32le',
    'zscale=p=bt709',
    'tonemap=tonemap=hable:desat=0',
    'zscale=t=bt709:m=bt709:r=tv',
    'format=yuv420p',
    `eq=saturation=${SATURACAO_HDR}`,
  ].join(',');
}

/** Escala + corte/barras para 1080×1920 a partir das dimensões de exibição. */
export function planejarEnquadramento(largura: number, altura: number) {
  const alvo = ALVO.largura / ALVO.altura;
  const desvio = Math.abs(largura / altura - alvo) / alvo;
  if (desvio < 1e-6) {
    const fator = ALVO.altura / altura;
    return {
      enquadramento: 'exato' as Enquadramento,
      fator,
      filtros: [`${ALVO.largura}:${ALVO.altura}`],
      pos: [] as string[],
    };
  }
  if (desvio <= TOLERANCIA_CORTE) {
    const fator = Math.max(ALVO.largura / largura, ALVO.altura / altura);
    const w = Math.max(ALVO.largura, par(largura * fator));
    const h = Math.max(ALVO.altura, par(altura * fator));
    return {
      enquadramento: 'corte' as Enquadramento,
      fator,
      filtros: [`${w}:${h}`],
      pos: [`crop=${ALVO.largura}:${ALVO.altura}:(iw-ow)/2:(ih-oh)/2`],
    };
  }
  const fator = Math.min(ALVO.largura / largura, ALVO.altura / altura);
  const w = Math.min(ALVO.largura, par(largura * fator));
  const h = Math.min(ALVO.altura, par(altura * fator));
  return {
    enquadramento: 'barras' as Enquadramento,
    fator,
    filtros: [`${w}:${h}`],
    pos: [`pad=${ALVO.largura}:${ALVO.altura}:(ow-iw)/2:(oh-ih)/2:black`],
  };
}

/** Monta o plano (filtro e argumentos do ffmpeg) para um arquivo já sondado. Pura. */
export function planejarNormalizacao(probe: ProbeVideo, saida: string): PlanoNormalizacao {
  const v = probe.video;
  if (!probe.audio) {
    throw new ErroSeuEditor('sem-audio', `O vídeo "${probe.arquivo}" não tem áudio.`, {
      dica: 'Envie o vídeo com o som original da gravação.',
    });
  }
  const hdr = v.hdr;
  const enq = planejarEnquadramento(v.largura, v.altura);

  // Remove o side data dos quadros (RPU do Dolby Vision, ambiente de exibição,
  // HDR) para não confundir players; a rotação já foi aplicada pelo autorotate.
  const cadeia: string[] = [`fps=${ALVO.fps}`, 'sidedata=mode=delete'];
  if (hdr) cadeia.push(filtroTonemap(v, hdr));
  // Sem tag de matriz, assume BT.709 em HD e BT.601 em SD (o padrão do swscale).
  const entradaMatriz = !hdr && !v.cor.matriz && Math.min(v.largura, v.altura) >= 720 ? ':in_color_matrix=bt709' : '';
  cadeia.push(
    `scale=${enq.filtros[0]}:flags=lanczos+accurate_rnd+full_chroma_int${entradaMatriz}:out_color_matrix=bt709:out_range=tv`,
  );
  // Os pixels já estão em BT.709; carimba as tags nos quadros (fontes sem tag
  // ficariam com primaries/transfer indefinidos, e o x264 copia dos quadros).
  cadeia.push(
    ...enq.pos,
    'setsar=1',
    'format=yuv420p',
    'setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709',
  );
  const filtroVideo = cadeia.join(',');

  const args = [
    '-hide_banner',
    '-nostdin',
    '-y',
    '-v', 'error',
    '-progress', 'pipe:1',
    '-nostats',
    '-i', probe.arquivo,
    '-map', `0:${v.indice}`,
    '-map', `0:${probe.audio.indice}`,
    '-map_metadata', '-1',
    '-map_chapters', '-1',
    '-dn',
    '-sn',
    '-vf', filtroVideo,
    '-r', String(ALVO.fps),
    '-fps_mode', 'cfr',
    ...CODIFICACAO_VIDEO,
    ...CODIFICACAO_AUDIO,
    '-movflags', '+faststart',
    '-f', 'mp4',
    saida,
  ];

  return {
    hdr,
    enquadramento: enq.enquadramento,
    ampliado: enq.fator > 1.001,
    fatorEscala: enq.fator,
    filtroVideo,
    args,
  };
}

export type ResultadoNormalizacao = {
  plano: PlanoNormalizacao;
  probe: ProbeVideo;
  tempoS: number;
};

export type OpcoesNormalizar = {
  /** Recebe o progresso de 0 a 1. */
  aoProgresso?: (fracao: number) => void;
  signal?: AbortSignal;
};

/**
 * Normaliza `probe.arquivo` em `saida` (via arquivo `.parcial.mp4` e rename)
 * e confere o resultado com um novo probe. Lança `ErroSeuEditor` se o ffmpeg
 * falhar ou a saída não estiver no padrão.
 */
export async function normalizarArquivo(
  probe: ProbeVideo,
  saida: string,
  opcoes: OpcoesNormalizar = {},
): Promise<ResultadoNormalizacao> {
  const parcial = saida.replace(/\.mp4$/i, '') + '.parcial.mp4';
  const plano = planejarNormalizacao(probe, parcial);
  const duracaoUs = Math.max(1, probe.duracaoS * 1e6);
  let resto = '';
  const inicio = performance.now();
  const r = await executarBinario('ffmpeg', plano.args, {
    timeoutMs: Math.ceil(Math.max(15 * 60_000, probe.duracaoS * 30_000)),
    signal: opcoes.signal,
    aoStdout: (pedaco) => {
      const linhas = (resto + pedaco).split('\n');
      resto = linhas.pop() ?? '';
      for (const linha of linhas) {
        const m = linha.match(/^out_time_us=(\d+)/);
        if (m) opcoes.aoProgresso?.(Math.min(1, Number(m[1]) / duracaoUs));
      }
    },
  });
  const tempoS = (performance.now() - inicio) / 1000;
  if (r.codigo !== 0) {
    rmSync(parcial, { force: true });
    const motivo = r.sinal ? `interrompido (${r.sinal})` : `código ${r.codigo}`;
    throw new ErroSeuEditor('falha-normalizacao', `O ffmpeg não conseguiu normalizar "${probe.arquivo}" (${motivo}).`, {
      dica: 'Tente de novo. Se continuar falhando, exporte o vídeo de novo no celular e envie outra vez.',
      detalhes: { arquivo: probe.arquivo, ffmpeg: r.stderr.trim().slice(-1500) },
    });
  }
  opcoes.aoProgresso?.(1);

  const saidaProbe = await sondar(parcial);
  const problemas = conferirSaida(saidaProbe);
  if (problemas.length) {
    rmSync(parcial, { force: true });
    throw new ErroSeuEditor(
      'normalizacao-invalida',
      `A cópia normalizada de "${probe.arquivo}" saiu fora do padrão: ${problemas.join('; ')}.`,
      { detalhes: { arquivo: probe.arquivo, problemas } },
    );
  }
  renameSync(parcial, saida);
  return { plano, probe: { ...saidaProbe, arquivo: saida }, tempoS };
}

/** Lista o que estiver fora do padrão D11 num arquivo normalizado (vazio = ok). */
export function conferirSaida(p: ProbeVideo): string[] {
  const v = p.video;
  const problemas: string[] = [];
  if (v.largura !== ALVO.largura || v.altura !== ALVO.altura) problemas.push(`dimensões ${v.largura}×${v.altura}`);
  if (v.rotacao !== 0) problemas.push(`rotação ${v.rotacao}°`);
  if (Math.abs(v.fps - ALVO.fps) > 0.001 || Math.abs(v.fpsMedio - ALVO.fps) > 0.05) {
    problemas.push(`fps ${v.fps}/${v.fpsMedio}`);
  }
  if (v.vfr) problemas.push('taxa de quadros variável');
  if (v.codec !== 'h264') problemas.push(`codec ${v.codec}`);
  if (v.pixFmt !== 'yuv420p' || v.bitDepth !== 8) problemas.push(`pixel ${v.pixFmt}`);
  if (v.cor.transfer !== 'bt709' || v.cor.primaries !== 'bt709' || v.cor.matriz !== 'bt709') {
    problemas.push(`cor ${v.cor.transfer}/${v.cor.primaries}/${v.cor.matriz}`);
  }
  if (v.dolbyVision) problemas.push('Dolby Vision na saída');
  if (v.sideData.length) problemas.push(`side data na saída (${v.sideData.join(', ')})`);
  if (!p.audio) problemas.push('sem áudio');
  else if (p.audio.taxaAmostragem !== 48000) problemas.push(`áudio a ${p.audio.taxaAmostragem} Hz`);
  return problemas;
}
