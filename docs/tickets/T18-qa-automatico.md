# T18 — QA automático e autocorreção

**Fase:** 4 · Montagem · **Depende de:** T09, T10, T16, T17 · **Destrava:** T19, T24 · **Decisões:** seção 6 do planejamento

## Objetivo
Garantir que nenhum erro objetivo chegue ao usuário.

## Escopo
- `seueditor qa <projeto> [--final]` gera um relatório JSON com itens `ok | falha` e o local de cada falha (tempo e camada).
  - **Visual (dados):** colisão entre caixas de blocos e legenda, invasão de safe zone, sobreposição com as zonas do rosto, contraste mínimo da legenda e mais de um bloco grande disputando atenção.
  - **Ritmo:** gancho nos primeiros 3 s, nenhum trecho com mais de 8–10 s de motion pesado seguido e nenhum trecho estático longo demais.
  - **Sincronia:** corte no meio de palavra e legenda fora da janela da palavra.
  - **Áudio:** LUFS, true peak, clipping e silêncio no fim.
  - **MP4 (`--final`):** duração igual à da timeline, FPS constante, áudio presente e arquivo íntegro.
- Gera folhas de quadros do render nos instantes de risco para a **inspeção visual do agente** (o que os dados não pegam).
- `pacote/skills/seueditor/references/checklist-qa.md`.

## Critérios de aceite
- [ ] Um projeto com defeitos plantados (legenda na safe zone, bloco sobre o rosto, áudio estourado) gera falhas apontando o tempo e a camada corretos.
- [ ] Um projeto limpo passa com tudo verde.
