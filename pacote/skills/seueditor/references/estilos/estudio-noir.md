# Estilo Estúdio Noir (`estudio-noir`)

Estúdio escuro, legenda branca que "pousa" palavra a palavra, **um único vermelho com brilho** guardado
para o dinheiro e a emoção, e cortes secos para uma **prancheta clara em preto e branco** (grade técnica,
sombra de janela, objeto com sombra) que explica a ideia com calma.

## Quando usar
- Histórias pessoais com virada ("eu larguei", "eu perdi", "eu decidi"), negócios digitais, renda online,
  mentalidade, carreira, confissões, bastidores de empreendedor. Tom confessional e sério, com ritmo.
- Evite em humor e react (use o Dinâmico/Creator), em conteúdo leve e colorido (Pop/Cor) e quando a pessoa
  grava em ambiente claro sem controle de luz: o estilo depende do contraste. Nesse caso o
  `conferir-gravacao` avisa `fundo-claro-para-estilo` (fundo acima de 35% de luminância); sugira o Editorial
  ou peça uma regravação com fundo escuro, uma luz lateral e uma luz prática visível (abajur, tubo).

## As 4 regras de direção
1. **O vermelho é escasso.** No máximo 1 palavra vermelha a cada ~6 s e nunca duas na mesma tela. O
   vermelho vai para dinheiro, número que vira a história e a emoção central ("burnout", "larguei").
   Contam as palavras da legenda no papel `emocao` (manuscrita vermelha com brilho) e os blocos que
   pintam no acento (`valor-brilho`, `card-numero`, `numero-gigante`, `enfase-palavra`, `gancho-cinetico`,
   `sublinhado-desenhado`, `circulo-desenhado`). O QA avisa `noir-vermelho-excesso`.
2. **A prancheta explica, o estúdio conta.** Prancheta só em frase que cita uma coisa concreta
   (ferramenta, número, objeto, lugar, um passo da lista). Opinião e emoção ficam no estúdio, na pessoa.
3. **Uma ideia por prancheta:** um título, um objeto (ou um grupo de até 3), um complemento. Nada de
   lista longa. O QA avisa `noir-prancheta-sem-objeto`.
4. **Entre 2 pranchetas, pelo menos 2 s de estúdio.** O QA avisa `noir-pranchetas-seguidas`. Para duas
   coisas seguidas, use a variante `troca` numa prancheta só.

Com o estilo, o aviso `densidade-repeticao` da prancheta (o mesmo recurso antes de 12 s) é esperado: a
prancheta é o recurso do estilo. Respeite a regra 4 e siga.

## Legenda
- Tipo `composicao`, Urbanist 600, branca, com entrada `fantasma`, disposição `escada` e âncora `peito`.
  Todos os papéis saem iguais ao normal, menos a `emocao`: manuscrita (Kaushan Script) vermelha, 1,5×
  maior, com brilho, numa linha só dela.
- O papel `emocao` é escolhido pela heurística; para forçar a palavra vermelha (ou tirar uma), use
  `"legenda": { "papeis": [{ "palavra": "alcance", "papel": "emocao" }] }` (ou `"papel": "normal"`).
- Durante a prancheta e o quadro emoldurado a legenda some sozinha (o título e o complemento da prancheta
  fazem o papel dela).

## Blocos do estilo
| Bloco | Camada | Quando |
| --- | --- | --- |
| `prancheta` | tela cheia | A ideia concreta da frase: `titulo` (com `*palavra*` em manuscrita), `complemento`, `objetos` (até 3 ícones: relogio, dinheiro, notebook, celular, cofre, foguete, cafe, alvo, cadeado, maleta, lampada, mudo, tesoura) ou `imagem` (extra do usuário, vira card P&B). `arco: true` desenha o arco cinza. Variante `troca` (`troca`, `troca_s`, `complemento_troca`): o objeto sai e outro entra. |
| `valor-brilho` | sobreposto | O número ou valor da história ("R$ 30 mil", "55%") em vermelho com brilho e um complemento em manuscrita branca. Prefira ao `card-numero`. |
| `quadro-emoldurado` | tela cheia | Foto do usuário em P&B numa moldura pendurada sobre a grade: "eu era assim", "o meu primeiro escritório". |
| `arco-desenhado` | sobreposto | Arco largo cinza sobre a grade. Só dentro de uma prancheta (cena de nível 3 com a textura `prancheta`). |

**Entram também:** `enfase-palavra`, `gancho-cinetico`, `texto-atras-pessoa`, `lista-progressiva`,
`card-numero`, `numero-gigante`, `frase-desfoque`, `vinheta`, `grao-filme` (fraco), `zoom-impacto`,
`punch-in-olhos` (seco, 1,08), `sublinhado-desenhado`, `cta-arroba` e as interfaces do V08. Nos cards claros
(lista, CTA, card de número) o texto vira grafite sozinho (a superfície do estilo é clara).

**Ficam fora:** `glitch-rgb`, `texto-neon`, `texto-glitch`, `scanlines`, `fitas-cruzadas`, `clones-pessoa`,
`texto-espalhado`, `rasgo-papel`, `titulo-impacto`, `flash-transicao` e qualquer bloco com mais de uma cor
de acento. Nada de flash, whip ou glitch: a transição é o corte seco.

## Cenas e ilustrações
- As cenas de nível 3 pintam o fundo com a textura `prancheta`; o texto da cena vira grafite.
- Ilustrações do V18 saem em `render: "pb-sombra"` (cinzas, traço preto, sombra de contato):
  `grafico-objeto`, `produto`, `predio`.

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
