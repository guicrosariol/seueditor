# V06 — Looks de cor por trecho

**Fase:** B · Repertório · **Depende de:** V01 · **Destrava:** V10, V11 · **Decisões:** DV1

## Objetivo
Mudar a cor da imagem em momentos de virada (R2 "moody", R3 P&B e vermelho).

## Escopo
- Looks parametrizados por trecho:
  - `pb`;
  - `tinta` (uma cor do estilo, por exemplo vermelho);
  - `moody` (menos exposição, menos saturação, vinheta);
  - `quente` e `frio`;
  - `flash-cor`.
- Aplicação na composição (filtro CSS ou WebGL), com entrada e saída animadas, sem reprocessar o vídeo.
- Proteção de pele: os looks parciais (`moody`, `quente`, `frio`) não podem deixar a pele verde ou cinza. O teste usa a máscara do T09.

## Critérios de aceite
- [ ] Os 6 looks com transição renderizam nos 3 vídeos, e o dono aprova a pele.
- [ ] Trocar de look custa menos de 10% do tempo de render.
