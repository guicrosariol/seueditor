# T23 — Teste de instalação limpa

**Fase:** 6 · Validação · **Depende de:** T22 · **Decisões:** critério 1 da v1

## Objetivo
Provar que um usuário leigo instala do zero.

## Escopo
- **Pré-requisito do dono do produto:** criar uma conta de usuário separada no macOS, sem Node, ffmpeg nem whisper, com os 3 hosts instalados.
- Roteiro em `testes/roteiro-instalacao-limpa.md`: passo a passo do ponto de vista do usuário, o que observar e o tempo total.
- Rodar nos 3 hosts e registrar os resultados e os problemas encontrados.

## Critérios de aceite
- [ ] A instalação termina com o autoteste verde nos 3 hosts, sem senha nem passo técnico.
- [ ] Tempo total e tamanho baixado anotados.
