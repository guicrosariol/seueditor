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
- `docs/v2/referencias.md`: para cada referência (R1–R5 e as próximas), uma decomposição por segundo (evento, técnica, tipografia, cor, SFX). Cada técnica é marcada como `bloco existente`, `bloco novo`, `cena sob medida` ou `gravação`.
- Um índice de técnicas, com quantas referências usam cada uma. É o que prioriza o repertório do V04 ao V09.
- Os vídeos ficam fora do git (`testes/saidas/referencias-v2/`).

## Critérios de aceite
- [ ] As 5 referências decompostas, com pelo menos 90% dos eventos visuais classificados.
- [ ] Um índice de técnicas ordenado por frequência, aprovado pelo dono como prioridade do repertório.
