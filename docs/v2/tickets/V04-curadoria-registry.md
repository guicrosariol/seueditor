# V04 — Curadoria do registry do HyperFrames

**Fase:** B · Repertório · **Depende de:** V01, V02 · **Destrava:** V10, V11 · **Decisões:** DV3

## Objetivo
Trazer do registry do HyperFrames (cerca de 450 blocos) os efeitos que as referências usam, já adaptados ao nosso contrato.

## Escopo
- Baixar o registry (autorizado, raw.githubusercontent.com) numa versão fixa, com checksum.
- Auditar a licença de cada bloco candidato (D2). Bloco sem licença clara não entra.
- Selecionar de 20 a 30 blocos guiados pelo índice do V01. Prioridades:
  - transições: glitch RGB, borrão de movimento, rasgo de papel, zoom de impacto;
  - tipografia cinética;
  - overlays: grão, scanlines, vinheta;
  - destaques.
- Adaptar cada um ao contrato do T03: variáveis, `max_chars`, safe zones, SFX nos picos, tokens com fallback e GSAP do vendor.
- Entradas no `catalogo.json` com a origem `registry` e a versão.

## Critérios de aceite
- [ ] De 20 a 30 blocos novos validam no catálogo e renderizam nos 3 estilos, sem acessar a rede.
- [ ] Os SFX caem no quadro de ataque, com a mesma prova do T14.
- [ ] O dono aprova a vitrine.
