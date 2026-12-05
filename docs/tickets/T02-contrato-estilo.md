# T02 — Contrato do `estilo.json` e estilo Dinâmico/Creator

**Fase:** 0 · Fundação · **Depende de:** T01 · **Destrava:** T08, T13, T14, T15, T16, T17 · **Decisões:** D14, D21

## Objetivo
Fechar o contrato declarativo de estilo e criar o primeiro estilo-base.

## Escopo
- JSON Schema do `estilo.json`: `tokens`, `movimento`, `camera_e_legenda`, `som` (seção 3 do planejamento) e uma seção nova, `cortes` (D14: `silencio_min_ms`, `respiro_ms`, `manter_ultima_tentativa`, `remover_tropecos`, `preservar_pausa_dramatica`).
- Estilo `dinamico-creator.json` completo.
- `seueditor estilo validar <arquivo>`.
- `seueditor estilo css <estilo> [--perfil perfil.md]`: gera o bloco `:root { --cor-acento: ...; --easing-entrada: ... }`. A marca do `perfil.md` sobrescreve **só cores, fontes e logo** e preserva movimento, ritmo e som.
- Download e cache das fontes do Google Fonts usadas pelo estilo ou pela marca, para render offline.

## Critérios de aceite
- [ ] O schema valida o estilo-base e rejeita um estilo com campo obrigatório faltando, com mensagem clara.
- [ ] O merge com o perfil é coberto por teste: as cores da marca entram e a física de movimento continua igual.
- [ ] O CSS gerado tem uma variável para cada token consumido pelos blocos.
