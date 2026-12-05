# T19 — Skill `seueditor` (orquestração)

**Fase:** 5 · Skills · **Depende de:** T06–T18 · **Destrava:** T22, T24 · **Decisões:** D4, D9, D14–D16, seção 7 do planejamento

## Objetivo
Escrever o "cérebro" que conduz o fluxo recorrente do envio do vídeo até a entrega, nos três hosts.

## Escopo
- `pacote/skills/seueditor/SKILL.md` (portátil): passos B1→B13 do fluxo, chamando a CLI e decidindo nos pontos de julgamento. Conversa curta em PT-BR para usuário leigo.
- `references/`:
  - `direcao-editorial.md`: tipos de momento, pacing e hierarquia visual;
  - `sistema-de-estilos.md`;
  - `composicao-hibrida.md`: regra dos 3 níveis;
  - `checklist-qa.md` (do T18);
  - `extras.md`;
  - `ajustes-e-memoria.md`.
- Ajustes: classificar o pedido pela camada afetada (corte, visual ou áudio), refazer só a partir dela e versionar (`v2`, `v3`). Quando o ajuste revela uma regra de gosto reutilizável, grava em `aprendizado.md` e avisa o usuário. O usuário pode pedir para esquecer um item.
- Formato de `perfil.md` e `aprendizado.md` e o merge do aprendizado com o estilo (cortes, volumes, legenda).
- Subagentes opcionais (QA em paralelo), declarados de forma neutra para o adaptador do T20.

## Critérios de aceite
- [ ] No Claude (aba Code), "edita esse vídeo" com o `IMG_8415` chega à prévia sem intervenção técnica, passando pelo QA.
- [ ] O pedido "a música tá alta" gera a `v2` refazendo só o áudio e grava a preferência.
- [ ] A skill funciona com os subagentes desligados.
