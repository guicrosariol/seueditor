# V10 — Cena sob medida por frase

**Fase:** C · Direção · **Depende de:** V02, V04, V05, V08 · **Destrava:** V11, V13 · **Decisões:** DV4

## Objetivo
Fazer do nível 3 a regra: o agente cria a cena que ilustra exatamente aquela frase, como o Claude fez nas referências R2 e R5.

## Escopo
- `references/cena-sob-medida.md` na skill `seueditor`: quando criar, como compor com os tokens, padrões de cena e anti-padrões.
- **Biblioteca de padrões de cena:** esqueletos HTML parametrizáveis, a partir dos quais o agente monta. Por exemplo:
  - comparação de números;
  - fluxo de 3 passos;
  - linha do tempo;
  - "antes de X / depois de X";
  - citação.
- `seueditor cena criar|validar|previa <projeto> <evento>`. O `validar` roda o QA do contrato (safe zones, `max_chars`, overflow, rede, fontes, tempo do quadro) antes de entrar na composição.
- Limite de custo: tempo de render por cena e total por vídeo, com aviso ao agente.

## Critérios de aceite
- [ ] Num vídeo do corpus, o agente gera pelo menos 5 cenas sob medida que passam no `cena validar` e no QA do T18 sem intervenção.
- [ ] O dono avalia as cenas como "no nível do repertório" em pelo menos 4 de 5.
