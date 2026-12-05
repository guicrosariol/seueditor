# T11 — Análise de música

**Fase:** 2 · Pipeline · **Depende de:** T03, T04 · **Destrava:** T12, T17 · **Decisões:** D17

## Objetivo
Gerar metadados de qualquer faixa (do acervo ou do usuário) para o agente escolher e alinhar sem ouvir.

## Escopo
- `seueditor musica analisar <arquivo>`: duração, loudness integrado, curva de energia (janelas de ~0,5 s), BPM aproximado (detecção de onsets) e viradas/drops (saltos de energia).
- A saída segue o schema do `som/catalogo.json` (T03). Os campos subjetivos (clima) ficam para o agente ou para a curadoria preencher.
- Reutilizado pela ferramenta de catalogação do acervo (T12).

## Critérios de aceite
- [ ] Em 5 faixas de referência, o BPM fica a ±3 do valor conhecido (ou do dobro/metade) e o drop principal é detectado a ±1 s.
- [ ] Uma música do usuário enviada como extra aparece no projeto com os metadados completos.
