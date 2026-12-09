# Estilo Estúdio Noir (`estudio-noir`)

Clima de estúdio escuro, legenda padrão linear (branca com borda preta), **um único vermelho com brilho** guardado
para o dinheiro e a emoção, e cortes secos para uma **prancheta clara em preto e branco** (grade técnica,
sombra de janela, objeto com sombra) que explica a ideia com calma.

## Quando usar
- Histórias pessoais com virada ("eu larguei", "eu perdi", "eu decidi"), negócios digitais, renda online,
  mentalidade, carreira, confissões, bastidores de empreendedor. Tom confessional e sério, com ritmo.
- Evite em humor e react (use o Dinâmico/Creator) e em conteúdo leve e colorido (Pop/Cor).
- Funciona em qualquer gravação, inclusive em sala clara: o criador escolhe o estilo. Se o
  `conferir-gravacao` avisar `fundo-claro-para-estilo`, passe a dica (fundo escuro, luz lateral, luz prática
  visível deixam o clima mais forte), mas siga com o estilo escolhido. Nunca exija regravação nem troque o estilo
  por causa do fundo.

## As 4 regras de direção
1. **O vermelho é escasso.** No máximo 1 palavra vermelha a cada ~6 s e nunca duas na mesma tela. O
   vermelho vai para dinheiro, número que vira a história e a emoção central ("burnout", "larguei").
   Contam os blocos que pintam no acento (`valor-brilho`, `card-numero`, `numero-gigante`, `enfase-palavra`, `gancho-cinetico`,
   `sublinhado-desenhado`, `circulo-desenhado`). O QA avisa `noir-vermelho-excesso`.
2. **A explicação concreta vai num bloco, o estúdio conta.** A frase que cita uma coisa concreta
   (ferramenta, número, objeto, lugar, um passo da lista) ganha o bloco que melhor a mostra: prancheta,
   ficha, cena desenhada, contador, lista... Opinião e emoção ficam no estúdio, na pessoa.
3. **Uma ideia por prancheta:** um título, um objeto (ou um grupo de até 3), um complemento. Nada de
   lista longa. O QA avisa `noir-prancheta-sem-objeto`.
4. **Entre 2 pranchetas, pelo menos 2 s de estúdio.** O QA avisa `noir-pranchetas-seguidas`. Para duas
   coisas seguidas, use a variante `troca` numa prancheta só.

Com o teto da assinatura (abaixo), a prancheta não é mais o recurso de toda frase concreta. Se o
`densidade-repeticao` ou o `assinatura-excesso` apontarem a prancheta, troque uma delas por outro bloco do
catálogo.

## Legenda
- Legenda padrão, linear: Urbanist 800, branca, com borda preta de 6 px, até 2 linhas centralizadas.
  Sem palavra vermelha na legenda: o vermelho fica com os blocos.
- Durante a prancheta e o quadro emoldurado a legenda some sozinha (o título e o complemento da prancheta
  fazem o papel dela).

## Assinatura
Os blocos desenhados para o Estúdio Noir. São a marca do estilo: entram **nos momentos mais fortes**, no
máximo 1 a cada 30 s (2 num vídeo de 1 min; o QA avisa `assinatura-excesso`).

| Bloco | Camada | Quando |
| --- | --- | --- |
| `prancheta` | tela cheia | A ideia concreta mais forte do vídeo: `titulo` (com `*palavra*` em manuscrita), `complemento`, `objetos` (até 3 ícones: relogio, dinheiro, notebook, celular, cofre, foguete, cafe, alvo, cadeado, maleta, lampada, mudo, tesoura) ou `imagem` (extra do usuário, vira card P&B). `arco: true` desenha o arco cinza. Variante `troca` (`troca`, `troca_s`, `complemento_troca`): o objeto sai e outro entra. |
| `valor-brilho` | sobreposto | O número ou valor que vira a história ("R$ 30 mil", "55%") em vermelho com brilho e um complemento em manuscrita branca. |
| `quadro-emoldurado` | tela cheia | Foto do usuário em P&B numa moldura pendurada sobre a grade: "eu era assim", "o meu primeiro escritório". |

## O resto do catálogo
Qualquer bloco do catálogo entra, com o acabamento do estilo: nos cards claros (lista, CTA, card de número)
o texto vira grafite sozinho (a superfície do estilo é clara) e o acento é o vermelho com brilho, que conta
para a regra 1. Escolha o bloco que melhor conta cada frase. Combinam bem com histórias de negócio e
carreira, por exemplo:
- `extrato` (do Pregão): "para onde ia o meu dinheiro", os gastos e o saldo de um mês contado na fala.
- `juros-compostos` (do Pregão): a conta de um aporte ou de uma dívida dita, calculada de verdade.
- `prazo-calendario` (do Autos): "em 30 dias eu larguei tudo", um prazo em dias.
- `cronometro-intervalo` (do Placar): um tempo dito ("os 2 primeiros segundos", "90 segundos de vídeo").
- `ficha-imovel` (do Planta Baixa): os dados de um negócio em linhas "rótulo … valor" (só valores ditos).

E os da base de sempre: `enfase-palavra`, `gancho-cinetico`, `texto-atras-pessoa`, `lista-progressiva`,
`card-numero`, `numero-gigante`, `frase-desfoque`, `sublinhado-desenhado`, `vinheta`, `zoom-impacto`,
`punch-in-olhos` (seco, 1,08), `cta-arroba` e as interfaces do V08.

## Ficam fora
Os efeitos de caráter forte que o catálogo deixa fora do Noir (o `compor` recusa sem `forcar_estilo`):
`glitch-rgb`, `rasgo-papel`, `scanlines`, `titulo-impacto`, `texto-glitch`, `texto-neon`, `texto-espalhado`,
`contorno-pessoa`, `clones-pessoa`, `hud-rastreamento`, `fitas-cruzadas`. O `grao-filme` entra (fraco).
Pela direção do estilo, nada de flash, whip ou glitch: a transição é o corte seco (evite o `flash-transicao`).

## Cenas e ilustrações
- As cenas de nível 3 pintam o fundo com a textura `prancheta`; o texto da cena vira grafite.
- Qualquer ilustração entra e sai em `render: "pb-sombra"` (cinzas, traço preto, sombra de contato):
  `grafico-objeto`, `produto` e `predio` combinam com o nicho, e o `rosto-anatomia` também sai em P&B com sombra.

## Looks e som
- Look só `pb`, e só em memória ruim ("quando eu estava quebrado"). Nenhum look colorido.
- Trilha nos climas `tenso`, `misterioso`, `lo-fi`, a −24 dB sob a fala. SFX moderados: `whoosh-curto` só
  no corte para a prancheta, `pop-seco` baixo na queda do objeto, `impacto-grave` no valor vermelho.
- **Corte de ambiência:** no primeiro segundo de cada prancheta a trilha perde os graves (passa-alta de
  300 Hz), para o ouvido sentir a troca de sala. O `mixar` faz sozinho.

## Exemplo (trecho do plano)
```json
{ "id": "e02-prancheta-gancho", "tipo_momento": "broll_grafico", "inicio": 5.16, "fim": 7.8,
  "bloco": "prancheta", "nivel": 2, "zona": null,
  "parametros": { "titulo": "1. O *gancho*", "complemento": "nos 2 primeiros segundos", "objetos": ["relogio"] },
  "fala": "O gancho. Nos primeiros dois segundos", "nota": "Primeira das 3 coisas: o relógio dos 2 segundos." },
{ "id": "e06-valor-55", "tipo_momento": "numero_dado", "inicio": 29.33, "fim": 30.75,
  "bloco": "valor-brilho", "nivel": 1, "zona": "terco-superior",
  "parametros": { "valor": "55%", "complemento": "de retenção" },
  "fala": "foi de 30% para 55%", "nota": "O resultado da história: o único número vermelho." }
```
