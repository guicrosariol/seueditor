# T08 — Decupagem técnica e cortes

**Fase:** 2 · Pipeline · **Depende de:** T02, T07 · **Destrava:** T16, T17, T19 · **Decisões:** D14, D15

## Objetivo
Gerar a timeline base: tirar pausas, repetições e tropeços sem "engolir" sílabas.

## Escopo
- `seueditor cortes sugerir <projeto>`: aplica as regras da seção `cortes` do estilo, com o merge de `aprendizado.md`.
  - Silêncios acima do limite são cortados, com respiro de cada lado.
  - Candidatos a tropeço (interjeições isoladas entre pausas) são marcados.
  - Candidatos a retake (n-gramas repetidos em sequência) são marcados, com a última tentativa sugerida.
- O agente revisa os candidatos semânticos (retakes, pausa dramática) e grava a decisão. O script só propõe.
- `timeline.json`: lista de trechos `{ clipe, inicio, fim }` em ordem, unindo vários clipes, mais um mapa de tempo original→editado para transcrição, rosto e extras.
- Os cortes caem em fronteira de palavra, com um micro-crossfade de áudio (~10 ms) para evitar clique.

## Critérios de aceite
- [ ] A timeline dos 3 vídeos tem retakes e pausas longas removidos e nenhuma palavra cortada no meio (verificado pela transcrição remapeada).
- [ ] O mapa de tempo converte qualquer timestamp original para o editado e vice-versa (teste de unidade).
- [ ] Mudar `silencio_min_ms` no estilo muda a timeline como esperado.
