# T14 — 9 blocos base do repertório

**Fase:** 3 · Repertório · **Depende de:** T02, T03, T05 · **Destrava:** T16 · **Decisões:** D22 (blocos 2–10)

## Objetivo
Curar a partir do registry do HyperFrames e adaptar ao contrato os blocos que cobrem as funções narrativas principais.

## Escopo
Blocos:
- 2: título cinético de gancho;
- 3: ênfase tipográfica;
- 4: card de número com contador;
- 5: lista progressiva;
- 6: comparação antes/depois;
- 7: punch-in/zoom suave centrado nos olhos (camada `camera`, consome `rosto.json`);
- 8: transição seca com flash;
- 9: barra de progresso ambiente;
- 10: card de CTA com `@` e logo.

Para cada bloco:
- consome só CSS variables do estilo, com fallback;
- 9:16 com safe zones;
- parâmetros com `max_chars`;
- SFX declarados nos picos de movimento;
- entrada no `motion/catalogo.json`.

Também uma página de vitrine (`ferramentas/vitrine`) que renderiza cada bloco com parâmetros de exemplo, para revisão visual. Quando nenhum bloco do registry atingir o nível desejado, escreve-se um do zero (nível 3).

## Critérios de aceite
- [ ] Os 9 blocos validam no catálogo e renderizam na vitrine com o estilo Creator e com uma marca de teste diferente (as cores trocam e o movimento se mantém).
- [ ] Os SFX declarados caem no pico visual do movimento (conferido na vitrine).
- [ ] Revisão visual aprovada pelo dono do produto.
