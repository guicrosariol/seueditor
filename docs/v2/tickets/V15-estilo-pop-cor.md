# V15 — Estilo-base Pop/Cor

**Fase:** A · Referência e direção · **Depende de:** V01 · **Destrava:** V13 · **Decisões:** DV2 (ampliada em 2026-12-06)

## Objetivo
Criar o quarto estilo-base, com o visual da referência R3 (ficha em `docs/v2/referencias/R3.md`).

## Escopo
- `pacote/estilos/pop-cor.json` no schema do T02.
  - **Tipografia:** grotesca extra pesada (Google Fonts, OFL).
  - **Paleta:** fundo claro, preto e um acento verde-limão.
  - **Movimento:** entradas rápidas com escala e rabiscos à mão como ornamento.
- Os blocos da v1 renderizam no estilo novo só com tokens. O que não ficar bom vira ajuste no bloco.
- Aproveita, quando prontos, os rabiscos e pílulas (V04), o vídeo em janela (V05) e os looks de cor (V06). Não depende deles para a primeira vitrine.
- Vitrine no estilo Pop/Cor.

## Critérios de aceite
- [ ] Os blocos da v1 e a legenda renderizam no Pop/Cor, e o dono aprova a vitrine.
- [ ] As fontes são OFL e baixadas pelo `estilo fontes`; o render não acessa a rede.
