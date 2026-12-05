# T09 — Rastreamento de rosto e segmentação (MediaPipe)

**Fase:** 2 · Pipeline · **Depende de:** T04, T06 · **Destrava:** T15, T16, T18 · **Decisões:** D18

## Objetivo
Dar ao sistema a posição exata do rosto, dos olhos e da silhueta da pessoa ao longo do vídeo.

## Escopo
- Página local com `@mediapipe/tasks-vision` (WASM e modelos fixados, embutidos no pacote) rodando no Chrome headless do `.motor`, controlada por Puppeteer.
- `seueditor rastrear <projeto>`:
  - **Face Landmarker** a ~10 fps, com interpolação e suavização (One Euro ou similar), gerando `rosto.json` com caixa do rosto, olhos, boca e confiança por instante;
  - **Selfie Segmenter**, gerando a máscara da pessoa como sequência ou vídeo com alpha, consumível pela composição (formato decidido no spike deste ticket).
- Zonas proibidas derivadas: rosto expandido e boca/olhos, para legenda e gráficos.
- Benchmark de tempo por minuto de vídeo no Mac de referência.

## Critérios de aceite
- [ ] `rosto.json` dos 3 vídeos sobreposto ao vídeo (render de debug) acompanha o rosto sem tremer.
- [ ] A máscara recorta a pessoa de forma limpa em pelo menos 2 dos 3 vídeos (o do WhatsApp tem baixa resolução e serve como caso-limite).
- [ ] Tempo de processamento documentado e menor que 1× a duração do vídeo.
