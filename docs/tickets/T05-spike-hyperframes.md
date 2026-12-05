# T05 — Spike: HyperFrames com o vídeo real (risco técnico)

**Fase:** 1 · Motor · **Depende de:** T04, T06 (pode começar com uma normalização manual) · **Destrava:** T16 · **Decisões:** D11, D19, D20

## Objetivo
Validar cedo o motor de render com o material real, antes de investir nos blocos.

## Escopo
- Composição HyperFrames mínima: o vídeo normalizado do corpus como base, um texto animado com GSAP disparado num timestamp exato e uma legenda simples.
- Medir: sincronia quadro a quadro entre vídeo e animação, tempo de render de 1 minuto em 1080×1920, cores (sem lavar nem estourar depois da conversão HDR→SDR) e funcionamento do preview em `localhost`.
- Testar o render rascunho em 540p.
- Registrar o resultado em `docs/spikes/hyperframes.md`.

## Critérios de aceite
- [ ] MP4 de 1080×1920 a 30 fps renderizado, com animação no quadro esperado (erro de no máximo 1 quadro).
- [ ] Tempos de render e de preview anotados.
- [ ] Riscos e limitações do HyperFrames documentados, com a decisão de seguir ou de ajustar o plano.
