# T03 — Contratos dos catálogos de motion e de som

**Fase:** 0 · Fundação · **Depende de:** T01 · **Destrava:** T11, T12, T13, T14, T15 · **Decisões:** D17, D22, D23

## Objetivo
Definir o que todo bloco de motion e toda faixa ou SFX precisam declarar para o agente escolher sem errar.

## Escopo
- Schema do `motion/catalogo.json` (seção 4 do planejamento): `funcao`, `camada`, `formatos`, `duracao_recomendada_s`, `zona_padrao`, `parametros` com `max_chars`, `sfx[]` com `t`, `familia` e `ganho_db`. Entra também o campo `usa_rastreamento: "rosto" | "mascara" | null`.
- Contrato de runtime do bloco: quais CSS variables ele consome (com fallback), como recebe parâmetros, como recebe `rosto.json` e a máscara, e como reporta a caixa ocupada em cada quadro (para o QA de colisão).
- Schema do `som/catalogo.json`: clima, energia, BPM, duração, viradas/drops (em segundos), curva de loudness resumida, licença e fonte. A família de SFX segue a mesma estrutura.
- `seueditor catalogo validar motion|som`.

## Critérios de aceite
- [ ] Os dois schemas estão documentados com exemplo e validados por teste.
- [ ] O contrato de runtime do bloco está escrito em `pacote/motion/CONTRATO.md`.
