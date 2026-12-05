# V05 — Layouts de vídeo

**Fase:** B · Repertório · **Depende de:** V01 · **Destrava:** V03, V09, V10 · **Decisões:** DV1

## Objetivo
Tratar o vídeo da pessoa como elemento de layout, não só como fundo (R1, R3).

## Escopo
- Generalizar a camada `camera` do T14 (CONTRATO 2.9) para um **layout de vídeo** com transição animada entre os estados:
  - `tela-cheia`;
  - `janela` (cartão com cantos e sombra sobre um fundo de cor do estilo);
  - `metade-inferior` e `metade-superior` (tela dividida);
  - `grade` (2 a 4 cópias ou variações);
  - `pip`.
- O enquadramento segue o rosto (`rosto.json`) em cada estado, sem cortar a cabeça.
- A legenda e as safe zones se recalculam por layout.
- Performance: o vídeo base é decodificado uma vez só, mesmo com várias cópias na tela.

## Critérios de aceite
- [ ] Os 5 layouts e as transições entre eles renderizam nos 3 vídeos do corpus, com o rosto sempre inteiro.
- [ ] A grade de 4 cópias não dobra o tempo de render em relação à tela cheia.
