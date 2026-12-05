// `seueditor renderizar <projeto> --versao vN` (T16, D20): render final em
// `prontos/<projeto>-vN.mp4` (1080×1920, 30 fps, H.264 High CRF 18, AAC 48 kHz
// 192 kb/s). Nunca sobrescreve uma versão entregue. Usa o `audio-final.wav` do
// T17 quando existe; senão, o áudio da timeline (sem a normalização da D20).

import { basename } from 'node:path';
import type { Comando, Mensagem } from '../cli.ts';
import { exigirComposicao, lerVersao, renderizarFinal, versoesExistentes } from '../saida.ts';
import { pastaDoProjeto } from './compor.ts';

export const renderizar: Comando = {
  nome: 'renderizar',
  descricao: 'Renderiza o MP4 final (D20) em prontos/<projeto>-vN.mp4, sem sobrescrever versões anteriores.',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'versao', descricao: 'Versão a gravar (v1, v2...). Padrão: a próxima livre.', tipo: 'texto' },
  ],
  async executar(ctx) {
    const pasta = pastaDoProjeto(ctx);
    const projeto = basename(pasta);
    const versao = typeof ctx.opcoes.versao === 'string' ? lerVersao(ctx.opcoes.versao) : Math.max(0, ...versoesExistentes(projeto)) + 1;
    const { comp, avisos } = exigirComposicao(pasta, projeto);
    process.stderr.write(`Renderizando ${projeto} v${versao} (final, D20)...\n`);
    const r = await renderizarFinal(pasta, comp, projeto, versao);
    const todos: Mensagem[] = [...avisos];
    const c = r.conformidade;
    if (!c.ok) todos.push({ codigo: 'fora-da-d20', mensagem: `O MP4 não cumpre a D20: ${c.problemas.join('; ')}.` });
    if (r.audio === 'timeline') {
      todos.push({
        codigo: 'audio-sem-mixagem',
        mensagem: `Áudio da timeline, sem mixagem nem normalização${c.loudness ? ` (${c.loudness.lufs} LUFS, pico ${c.loudness.picoDbtp} dBTP; a D20 pede -14 LUFS e pico abaixo de -1 dBTP)` : ''}.`,
        dica: 'Gere o audio-final.wav (T17), componha e renderize uma nova versão.',
      });
    }
    return {
      dados: { projeto, ...r },
      avisos: todos,
      texto: [
        `Pronto: ${r.arquivo}`,
        `Vídeo: ${c.video.codec} ${c.video.perfil} ${c.video.largura}×${c.video.altura} ${c.video.fps} · Áudio: ${c.audio.codec} ${c.audio.taxa} Hz ${c.audio.canais} canais ${c.audio.kbps} kb/s` +
          (c.loudness ? ` · ${c.loudness.lufs} LUFS` : ''),
        `Duração: ${c.duracaoS.toFixed(2)} s · Tempo: ${r.tempos.totalS.toFixed(1)} s (render ${r.tempos.renderS.toFixed(1)} s)`,
      ].join('\n'),
    };
  },
};
