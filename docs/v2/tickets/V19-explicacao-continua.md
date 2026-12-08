# V19 — Explicação contínua (cena que se transforma com a fala)

**Fase:** C · Direção · **Depende de:** V10, V11, V18 · **Decisões:** DV4, DV5

## Contexto
No Reel concorrente analisado em 2026-12-07, a explicação "vai sendo montada em tempo real": um painel fica fixo na metade de cima e **se transforma** a cada frase, sem sair da tela:

- **Residencial Aurora, cerca de 15 s:** título → prédio subindo (11 → 18 andares) → o prédio vira o mapa (4 min a pé do metrô) → o mapa vira a planta vazia → a planta se mobília (54 → 72 m², suítes, varanda) → a etiqueta do preço (R$ 710 mil → R$ 1,1 milhão).
- **Botox, cerca de 12 s:** "Botox ≠ preenche" → rosto em traço → músculos → zoom no frontal com rótulo → zoom entre as sobrancelhas, corrugador e "o famoso 11".

Os elementos persistem e mudam de estado (o mesmo prédio, o mesmo rosto, o mesmo card com título e "imóvel ilustrativo"). Isso é o oposto de cenas soltas que entram e saem.

Hoje, duas regras nossas quebram esse formato:
- **motion pesado:** no máximo 8 s seguidos, depois 1 s de respiro só com a pessoa (`direcao-editorial.md` §3);
- **mesmo bloco ou padrão:** não volta antes de 8 s no `intenso` (§3).

## Objetivo
O agente consegue planejar um trecho de 8 a 20 s em que **uma única cena** acompanha várias frases seguidas e muda de estado em cada uma, sem violar o ritmo nem deixar a tela "parada".

## Escopo
- **Cena com etapas:** um evento de nível 3 passa a aceitar `etapas[]`, cada uma com `fala`, `inicio` e `estado` (o que entra, sai, muda ou é rotulado). O `cena validar` confere cada `fala` contra o áudio, como já faz com a cena inteira.
- **Transições entre estados dentro da cena:** morph de ilustração (prédio → mapa → planta), zoom de câmera dentro da ilustração (rosto inteiro → testa → sobrancelhas), contador que parte do valor anterior (não do zero) e cabeçalho persistente.
- **Regra de ritmo nova, `explicacao-continua`:**
  - o limite de 8 s de motion pesado não vale para uma cena com etapas, desde que cada etapa mude algo visível em até 3 s (sem tela parada) e cada etapa tenha a sua `fala`;
  - teto de 20 s por cena contínua e de 2 cenas contínuas por ~60 s;
  - respiro obrigatório de ≥ 1 s depois da cena (só a pessoa e a legenda) ou troca de layout para tela cheia;
  - na densidade (V11), cada etapa conta como um evento.
- **Layout:** a cena contínua usa `metade-superior` com a pessoa num card arredondado embaixo e a legenda acompanhando o card (como no concorrente); o layout abre no início da primeira etapa e fecha no fim da última.
- **QA:** `densidade-parado` mede dentro da cena (alguma mudança a cada ≤ 3 s); `cena-continua-sem-fala` falha se uma etapa não tiver fala; o QA de contraste e de borda roda em cada etapa.
- `references/cena-sob-medida.md` e `direcao-editorial.md`: quando uma sequência de frases é **um** assunto (o mesmo imóvel, o mesmo procedimento) e merece uma cena contínua, e quando são assuntos diferentes e pedem cenas separadas.

## Critérios de aceite
- [ ] O plano aceita uma cena com até 8 etapas; o `cena validar` recusa etapa sem `fala`, ou com fala que não bate com o áudio.
- [ ] Nenhum aviso `motion-pesado` numa cena contínua de até 20 s que cumpre a regra; aviso quando uma etapa fica mais de 3 s sem mudança.
- [ ] O contador de etapas consecutivas parte do valor anterior (11 → 18; 54 → 72; 710 mil → 1,1 mi), sem passar por zero.
- [ ] Prova com o roteiro do concorrente: a sequência do imóvel (≥ 5 etapas, com as ilustrações do V18) e a do Botox (≥ 4 etapas com zoom dentro do rosto), QA final sem falhas, em `testes/saidas/v19/`.
- [ ] O dono aprova as duas sequências como "explicação montada em tempo real".
