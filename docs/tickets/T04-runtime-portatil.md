# T04 — Runtime portátil (`.motor/runtime`)

**Fase:** 1 · Motor · **Depende de:** T01 · **Destrava:** T05, T06, T07, T09, T21 · **Decisões:** D5, D7, D13

## Objetivo
Instalar todas as dependências sem senha, sem Homebrew e sempre na mesma versão.

## Escopo
- `ferramentas/compilar-whisper.sh`: compila o `whisper-cli` arm64 com Metal, a partir de uma tag fixada do whisper.cpp, e gera o binário que vai no ZIP.
- `pacote/instalador/runtime.sh` (ou `.ts` rodando no Node baixado), idempotente e com checksums:
  - Node 22 LTS (tarball oficial darwin-arm64);
  - ffmpeg/ffprobe estáticos arm64, de fonte fixada;
  - modelo `ggml-large-v3-turbo-q5_0.bin`;
  - HyperFrames e Chrome headless (Puppeteer) instalados dentro de `.motor/`.
- Retomada de download interrompido e mensagem clara em PT-BR para falta de rede ou de disco.
- `seueditor motor verificar --json`: versão e caminho de cada componente.

## Critérios de aceite
- [ ] Numa pasta vazia, o script deixa `.motor/runtime/` completo sem pedir senha.
- [ ] Rodar de novo não baixa nada que já esteja íntegro.
- [ ] `motor verificar` mostra todos os componentes OK.
- [ ] Nenhum script usa binário do PATH (há um teste que roda com PATH vazio).
