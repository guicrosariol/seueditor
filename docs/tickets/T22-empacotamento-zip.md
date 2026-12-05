# T22 — Empacotamento do ZIP

**Fase:** 5 · Skills · **Depende de:** T12, T14, T15, T19, T20, T21 · **Destrava:** T23, T24, T25 · **Decisões:** D6, D8, D10

## Objetivo
Gerar o artefato distribuível, versionado e reproduzível.

## Escopo
- `ferramentas/gerar-zip.ts`: monta `dist/seueditor-<versao>.zip` com `LEIA-ME-AGENTE.md`, `instalar.sh`, skills, scripts, estilos-base, motion, som, `whisper-cli` arm64 e os modelos MediaPipe.
- Exclui testes, corpus e ferramentas internas. Inclui `LICENCAS.md` (som, fontes, MediaPipe, whisper.cpp, ffmpeg).
- Versão semântica e changelog.
- Relatório de tamanho do ZIP (meta: abaixo de ~300 MB, porque o modelo do whisper e o ffmpeg são baixados na instalação).

## Critérios de aceite
- [ ] O ZIP gerado em duas execuções seguidas tem o mesmo conteúdo.
- [ ] O ZIP descompactado e instalado pelo T20 funciona sem nada do repositório.
