# Changelog do Seu Editor

Todas as mudanças do pacote ficam registradas aqui. A versão segue o [versionamento semântico](https://semver.org/lang/pt-BR/) (`MAIOR.MENOR.CORREÇÃO`) e é a mesma de `versao.json` e do nome do ZIP.

- **MAIOR:** muda algo que quebra projetos, estilos ou perfis já salvos.
- **MENOR:** recurso novo (bloco, estilo, comando) sem quebrar o que existe.
- **CORREÇÃO:** conserto sem mudar o comportamento esperado.

## [0.1.0] - 2026-12-06

Primeira versão (v1, fatia vertical).

### Adicionado
- Instalador `instalar.sh` para o Claude (aba Code), o OpenAI Codex e o Google Antigravity, com atualização que preserva os dados do usuário.
- Runtime portátil em `Documentos/Seu Editor/.motor/`: Node 22, ffmpeg 9.1, `whisper-cli` 1.9.6 (embutido), modelo `large-v3-turbo` q5, HyperFrames 0.10.15, Chrome headless e MediaPipe (modelos embutidos).
- Skills `seueditor` (edição do vídeo, ajustes e memória) e `seueditor-instalar` (dependências, autoteste, marca e estilo), e o subagente opcional de QA visual.
- Pipeline: entrada e normalização (HDR para SDR, 30 fps), transcrição com timestamps por palavra, cortes, rastreamento de rosto e máscara, folhas de quadros, extras (B-roll e prints), análise de música, composição, prévia, render, mixagem a −14 LUFS e QA automático.
- Estilo Dinâmico/Creator com 13 blocos de motion, 3 deles guiados pelo rosto.
- Acervo de som com 15 trilhas e 48 SFX em CC0.
