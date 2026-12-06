// `seueditor mixar <projeto>` (T17): voz tratada + trilha com ducking + SFX,
// masterizados em `projetos/<p>/audio-final.wav` (48 kHz, duração da timeline,
// −14 LUFS, pico abaixo de −1 dBTP), com o relatório em `audio-final.json`.
// Depois, `compor` liga o arquivo na composição e `renderizar` o usa.

import { resolve } from 'node:path';
import type { Comando } from '../cli.ts';
import { ErroUso } from '../erros.ts';
import { mixarProjeto } from '../mixagem.ts';
import { pastaDoProjeto } from './compor.ts';

const n1 = (v: number | null | undefined) => (v === null || v === undefined ? '?' : v.toFixed(1).replace('.', ','));

export const mixar: Comando = {
  nome: 'mixar',
  descricao: 'Mixa voz, trilha (com ducking) e SFX e grava o audio-final.wav (-14 LUFS, pico abaixo de -1 dBTP) e o relatório audio-final.json.',
  uso: '<projeto>',
  opcoes: [
    { nome: 'projeto', descricao: 'Nome ou pasta do projeto (alternativa ao argumento).', tipo: 'texto' },
    { nome: 'estilo', descricao: 'Estilo (id ou caminho do .json). Padrão: o do plano, ou dinamico-creator.', tipo: 'texto' },
    { nome: 'catalogo', descricao: 'Catálogo de som (.json). Padrão: o do Seu Editor.', tipo: 'texto' },
    { nome: 'semente', descricao: 'Semente das escolhas (arquivo de cada SFX, desempate da trilha). Padrão: o nome do projeto.', tipo: 'texto' },
    { nome: 'sem-aprendizado', descricao: 'Ignora o aprendizado.md (só o estilo).' },
    { nome: 'stems', descricao: 'Grava os stems (voz, trilha, SFX) em trabalho/mixagem/stems/ para conferência.' },
  ],
  async executar(ctx) {
    const pasta = pastaDoProjeto(ctx);
    for (const nome of ['estilo', 'catalogo', 'semente'] as const) {
      const v = ctx.opcoes[nome];
      if (v !== undefined && (typeof v !== 'string' || !v.trim())) throw new ErroUso('argumento-invalido', `--${nome} precisa de um valor.`);
    }
    const r = await mixarProjeto(pasta, {
      estilo: typeof ctx.opcoes.estilo === 'string' ? ctx.opcoes.estilo : undefined,
      catalogo: typeof ctx.opcoes.catalogo === 'string' ? resolve(ctx.opcoes.catalogo) : undefined,
      semente: typeof ctx.opcoes.semente === 'string' ? ctx.opcoes.semente : undefined,
      stems: ctx.opcoes.stems === true,
      ...(ctx.opcoes['sem-aprendizado'] ? { aprendizado: null } : {}),
      aoProgresso: (m) => process.stderr.write(`${m}\n`),
    });
    const x = r.relatorio;
    const m = x.medicoes;
    const tr = x.trilha;
    const dados = {
      projeto: x.projeto,
      arquivo: r.arquivo,
      relatorio: r.arquivoRelatorio,
      duracaoS: m.duracaoS,
      loudness: { integradoLufs: m.integradoLufs, picoDbtp: m.picoDbtp, lraLu: m.lraLu, silencioFinalS: m.silencioFinalS },
      voz: { brutaLufs: x.voz.brutaLufs, tratadaLufs: x.voz.tratadaLufs },
      trilha: tr
        ? {
            origem: tr.origem,
            id: tr.id,
            titulo: tr.titulo,
            escolha: tr.escolha,
            inicioNaFaixaS: tr.inicioNaFaixaS,
            repeticoes: tr.repeticoes,
            alinhamento: tr.alinhamento ? { ancora: tr.alinhamento.ancora, ponto: tr.alinhamento.ponto, tEdicaoS: tr.alinhamento.tEdicaoS } : null,
            miniSilencios: tr.miniSilencios.length,
            envoltoria: tr.envoltoria,
          }
        : null,
      ducking: m.ducking,
      sfx: { disparos: x.sfx.disparos.length, descartados: x.sfx.descartados.length, familiasSemSom: x.sfx.familiasSemSom },
      master: { normalizacao: x.master.normalizacao, limitadorDb: x.master.limitadorDb },
      // Só os ajustes de áudio (os da legenda e do visual saem no `compor`).
      aprendizado: x.aprendizado.aplicados.filter((a) => a.id.startsWith('audio/')).map((a) => ({ id: a.id, valor: a.valor, anterior: a.anterior })),
      tempos: x.tempos,
    };
    const linhas = [
      `Pronto: ${r.arquivo}`,
      `Loudness: ${n1(m.integradoLufs)} LUFS, pico ${n1(m.picoDbtp)} dBTP (${m.duracaoS.toFixed(2).replace('.', ',')} s)`,
      `Trilha: ${tr ? `${tr.titulo} (${tr.origem === 'usuario' ? 'música do usuário' : tr.escolha?.criterio === 'plano' ? 'acervo, pedida no plano' : 'acervo'})${tr.alinhamento ? `, ${tr.alinhamento.ponto.tipo} no ${tr.alinhamento.ancora.tipo}` : ''}${tr.repeticoes ? `, ${tr.repeticoes} repetição(ões)` : ''}` : 'nenhuma'}`,
      ...(m.ducking?.diferencaDb != null ? [`Trilha nas falas: ${n1(m.ducking.diferencaDb)} dB abaixo da voz`] : []),
      `SFX: ${x.sfx.disparos.length} disparo(s)${x.sfx.descartados.length ? `, ${x.sfx.descartados.length} descartado(s)` : ''}`,
      `Relatório: ${r.arquivoRelatorio}`,
      `Tempo: ${n1(x.tempos.totalS)} s`,
      `Próximo passo: seueditor compor ${x.projeto} (liga o áudio na composição) e seueditor renderizar ${x.projeto}`,
    ];
    return { dados, avisos: r.avisos, texto: linhas.join('\n') };
  },
};
