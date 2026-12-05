# T25 — Teste rápido no Codex e no Antigravity

**Fase:** 6 · Validação · **Depende de:** T22, T23 · **Decisões:** D3, D4, critério 4 da v1

## Objetivo
Confirmar que o núcleo portátil funciona fora do Claude.

## Escopo
- Em cada host: instalar (ou reaproveitar a instalação do T23), editar o `IMG_8416` até a prévia, pedir um ajuste e renderizar o MP4.
- Registrar as diferenças de comportamento (leitura de imagens, subagentes, permissões de shell, abertura do navegador) e ajustar as skills sem quebrar o Claude.

## Critérios de aceite
- [ ] Fluxo completo com MP4 entregue no Codex e no Antigravity.
- [ ] As diferenças encontradas estão documentadas em `docs/hosts.md`.
