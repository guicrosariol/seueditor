// V20: a legenda `composicao` nos vídeos do corpus, com e sem papéis marcados, passa o QA
// `legenda-composicao`? Uso: node ferramentas/v20/composicao-corpus.ts <transcricoes/clipe-01.json>...
// Para cada transcrição, monta o plano com os 4 estilos-base trocados para `composicao` (com e sem
// `papeis` marcados pelo "agente": a palavra mais longa de cada 3ª frase vira virada) e roda o QA.
// Imprime um resumo por caso e sai com código 1 se algum item falhar.

import { readFileSync } from 'node:fs';
import { carregarEstilo, type Estilo } from '../../pacote/scripts/estilo.ts';
import { configDoEstilo, planejarLegenda, type PalavraLegenda, type PapelMarcado } from '../../pacote/scripts/legenda.ts';
import { analisarLegendaComposicao } from '../../pacote/scripts/qa.ts';

const arquivos = process.argv.slice(2);
if (!arquivos.length) {
  console.error('Uso: node ferramentas/v20/composicao-corpus.ts <transcricao.json>...');
  process.exit(2);
}

let falhas = 0;
for (const arq of arquivos) {
  const t = JSON.parse(readFileSync(arq, 'utf8')) as { duracaoS: number; palavras: PalavraLegenda[] };
  for (const id of ['dinamico-creator', 'editorial', 'tech-mono', 'pop-cor']) {
    const e = structuredClone(carregarEstilo(id).estilo) as Estilo;
    e.camera_e_legenda.legenda.tipo = 'composicao';
    const cfg = configDoEstilo(e);
    const semPapeis = planejarLegenda({ palavras: t.palavras, duracaoS: t.duracaoS, config: cfg });
    // Papéis "do agente": a palavra mais longa de uma frase a cada três vira `virada`.
    const papeis: PapelMarcado[] = semPapeis.frases
      .filter((_, i) => i % 3 === 0)
      .map((f) => {
        const p = [...f.palavras].sort((a, b) => b.texto.length - a.texto.length)[0]!;
        return { palavra: p.texto, papel: 'virada' as const, inicio: f.inicio };
      });
    const comPapeis = planejarLegenda({ palavras: t.palavras, duracaoS: t.duracaoS, config: cfg, papeis });
    for (const [rotulo, plano] of [['sem papéis', semPapeis], ['com papéis', comPapeis]] as const) {
      const itens = analisarLegendaComposicao(plano as unknown as Parameters<typeof analisarLegendaComposicao>[0]);
      const ruins = itens.filter((i) => i.estado !== 'ok');
      falhas += ruins.filter((i) => i.estado === 'falha').length;
      const papeisUsados = plano.frases.flatMap((f) => f.palavras.map((p) => p.papel ?? 'normal'));
      const conta = (x: string) => papeisUsados.filter((p) => p === x).length;
      console.log(
        `${arq.split('/').slice(-3).join('/')} · ${id} · ${rotulo}: ${plano.frases.length} frases, ` +
          `chave ${conta('chave')}, virada ${conta('virada')}, emocao ${conta('emocao')}, ligacao ${conta('ligacao')} → ` +
          (ruins.length ? ruins.map((i) => `${i.estado} ${i.mensagem}`).join(' | ') : 'ok'),
      );
    }
  }
}
process.exit(falhas ? 1 : 0);
