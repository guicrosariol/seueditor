# T07 — Transcrição com timestamps por palavra

**Fase:** 2 · Pipeline · **Depende de:** T04, T06 · **Destrava:** T08, T13, T19 · **Decisões:** D13

## Objetivo
Gerar a transcrição palavra por palavra que sustenta cortes, legenda e disparo de motion.

## Escopo
- `seueditor transcrever <projeto>`: roda `whisper-cli` com o `large-v3-turbo` e o idioma detectado (ou forçado), com timestamps por token/palavra.
- Saída `transcricao.json`: `{ clipe, idioma, palavras: [{ texto, inicio, fim, confianca }], segmentos }`.
- Realinhamento opcional das bordas das palavras com `silencedetect` quando o timestamp do whisper estiver deslocado.
- Preservação da fala original: nada de "corrigir" o texto. Só se marca a baixa confiança.

## Critérios de aceite
- [ ] Os 3 vídeos do corpus são transcritos em PT-BR, com tempo de processamento anotado.
- [ ] Erro de borda de palavra abaixo de ~80 ms em uma amostra verificada à mão (10 palavras por vídeo).
- [ ] O realinhamento melhora a amostra ou é desligado por padrão, com a justificativa documentada.
