# V02 — Estilo-base Editorial

**Fase:** A · Referência e direção · **Depende de:** V01 · **Destrava:** V04–V10 · **Decisões:** DV2

## Objetivo
Criar o segundo estilo-base, com o visual de revista das referências R2 e R4.

## Escopo
- `pacote/estilos/editorial.json` no schema do T02.
  - **Par tipográfico:** serifa itálica (por exemplo, Instrument Serif ou Playfair, do Google Fonts) com grotesca pesada.
  - **Paleta:** sóbria, verde-escuro, creme e um acento metálico.
  - **Movimento:** física mais lenta e entradas com desfoque.
- Legenda em fonte mista: a palavra-chave na serifa itálica e o resto na grotesca (variante do bloco do T13).
- Os 13 blocos da v1 renderizam no estilo novo sem mudar código, só com tokens. O que não ficar bom vira ajuste no bloco.
- Vitrine no estilo Editorial.

## Critérios de aceite
- [ ] Os 13 blocos da v1 e a legenda renderizam no Editorial, e o dono aprova a vitrine.
- [ ] As fontes são OFL e baixadas pelo `estilo fontes`; o render não acessa a rede.
