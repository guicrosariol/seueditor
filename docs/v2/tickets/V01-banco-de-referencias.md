# V01 — Banco de referências

**Fase:** A · Referência e direção · **Depende de:** T24 (v1 pronta) · **Destrava:** V02, V03, V10 · **Decisões:** DV1

## Objetivo
Transformar Reels de referência em receitas que o agente e o time conseguem reproduzir.

## Escopo
- Ferramenta interna `ferramentas/referencia.ts <video>`. Ela gera:
  - a folha de quadros (reusa o T10);
  - os cortes detectados;
  - a loudness;
  - o espectrograma;
  - a densidade de transientes (SFX por minuto).
- `docs/v2/referencias/`: uma ficha por referência (`<id>.md`, a partir de `_modelo.md`), cada uma como amostra de um estilo de edição, com a assinatura do estilo e uma decomposição por evento (técnica, tipografia, cor, SFX). Cada técnica é marcada como `bloco existente`, `bloco novo`, `cena sob medida` ou `gravação`. O `README.md` da pasta tem o índice por estilo, o índice de técnicas e o passo a passo para adicionar referências.
- Um índice de técnicas, com quantas referências e quais estilos usam cada uma (as transversais primeiro). É o que prioriza o repertório do V04 ao V09.
- Os vídeos ficam fora do git (`testes/saidas/referencias-v2/`).

## Critérios de aceite
- [ ] As 5 referências decompostas, com pelo menos 90% dos eventos visuais classificados.
- [ ] Um índice de técnicas ordenado por frequência, aprovado pelo dono como prioridade do repertório.
