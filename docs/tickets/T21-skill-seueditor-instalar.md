# T21 — Skill `seueditor-instalar` (setup, autoteste e marca)

**Fase:** 5 · Skills · **Depende de:** T02, T04, T20 · **Destrava:** T22, T23 · **Decisões:** D6, D7

## Objetivo
Levar o usuário leigo da instalação ao primeiro vídeo, com tudo verificado.

## Escopo
- Roda o runtime (T04), com progresso explicado em linguagem simples, e orienta e tenta de novo quando falha (rede, disco, permissão).
- **Autoteste**: um vídeo sintético curto embutido passa pelo pipeline completo (normalizar → transcrever → rastrear → compor → mixar → render → QA). Qualquer falha é explicada.
- Entrevista da marca: nome, `@`, nicho, logo (upload), cores e fontes (sugere do Google Fonts). Gera `perfil.md` e mostra uma prévia de um bloco com a marca aplicada.
- Escolha do estilo (na v1 só o Creator, mas a interface de escolha já existe).
- Modo "atualizar marca" e modo "atualizar Seu Editor" (usa o T20).

## Critérios de aceite
- [ ] Numa conta limpa, o fluxo completo termina com o autoteste verde e o `perfil.md` criado.
- [ ] Com a rede derrubada no meio da instalação, o usuário recebe uma orientação clara e a retomada funciona.
