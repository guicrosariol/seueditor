# Estilo Diário de Cinema (`diario-de-cinema`)

Mini-documentário da vida da pessoa: entrevista em luz baixa intercalada com **B-roll de história**, e cada
frase vira uma **composição tipográfica branca** (palavras pequenas, a palavra-chave enorme, a emoção em
caligrafia, a virada em condensada) que **mora no cenário**: no peito, em arco sobre a cabeça, deitada no
teto ou na mesa, espalhada na parede.

## Quando usar
- Jornada pessoal, "um dia na vida", bastidores, motivação com história, superação, mudança de carreira,
  criadores que gravam B-roll. Tom íntimo, reflexivo e cinematográfico.
- Evite quando não há nenhum B-roll e o vídeo é só explicação técnica (Tech/Mono ou Editorial), em humor
  (Dinâmico/Creator) e em lista rápida de dicas (Pop/Cor). Sem B-roll o estilo funciona só com a entrevista,
  mas o QA avisa `diario-sem-broll`.

## Gravação
O estilo pede B-roll. Com ele, o `tomadas` gera, além do roteiro de falas, uma **lista de planos de
história por frase** (de costas no computador, mãos no teclado, olhando pela janela, andando, paisagem,
silhueta), cada um com 3 a 5 s e o enquadramento. O plano final é sempre o mais aberto. Passe a lista para
a pessoa antes de gravar e receba os planos com `extras receber`.

## As 4 regras de direção
1. **Uma composição por frase**; nunca duas na tela. Nos blocos do estilo, esconda a legenda do trecho.
2. **No máximo uma `chave`, uma `emocao` e uma `virada` por frase.** O QA avisa `composicao-hierarquia`
   (também quando uma frase de 5 palavras ou mais não tem nenhum destaque).
3. **O B-roll entra na frase que ele ilustra**, com corte na fronteira de palavra. O QA avisa
   `broll-meio-palavra` quando um B-roll entra ou sai no meio de uma palavra.
4. **O plano final de virada é o mais aberto do vídeo** (paisagem, janela, céu).

## Legenda
- Tipo `composicao`, âncora `peito`. As palavras **acendem** (45% → 100%) e a frase inteira sai num fade de
  120 ms (`legenda.saida_ms`).
- Papéis: `ligacao` pequena; `normal` Nunito 700; `chave` Nunito 900 enorme; `emocao` Great Vibes com
  brilho lilás; `virada` Barlow Condensed 800 em caixa alta. Force os papéis em `legenda.papeis`
  (`inicio` desempata uma palavra repetida).
- **Âncora por trecho** (`legenda.trechos`): troque a âncora de um pedaço da fala por `arco-cabeca`,
  `topo` (frases de ordem) ou `cenario` (a frase deitada num plano da cena, pelos 4 cantos em % do quadro,
  na ordem sup-esq, sup-dir, inf-dir, inf-esq). Cada trecho começa e termina numa fronteira de frase.

```json
"legenda": {
  "papeis": [{ "palavra": "jornada", "papel": "chave" }, { "palavra": "sozinho", "papel": "emocao" }],
  "trechos": [
    { "inicio": 6.2, "fim": 9.0, "ancora": "cenario", "cantos": "8 8, 92 6, 92 24, 8 26" },
    { "inicio": 14.0, "fim": 16.5, "ancora": "arco-cabeca" }
  ]
}
```

## Arco emocional
Marque o tom de cada trecho em `arco` e o resto é automático:
- **Looks:** `frio` dessaturado nos trechos `baixo`; um `quente` leve no último trecho `alto` (a virada);
  `neutro` fica com a imagem natural. O look do arco não cobre um look que você escreveu e respeita o teto
  de looks (2 por minuto). O que não cabe sai com o aviso `arco-looks-teto`.
- **Trilha:** desce 4 dB nos trechos baixos e o `mixar` alinha a virada da faixa ao começo do último trecho
  alto (a entrada de percussão).

```json
"arco": [
  { "inicio": 0, "fim": 8.4, "tom": "neutro" },
  { "inicio": 8.4, "fim": 19.0, "tom": "baixo", "nota": "quando deu errado" },
  { "inicio": 19.0, "fim": 31.0, "tom": "alto", "nota": "a virada" }
]
```

## Câmera
Sem punch-in. Em vez dele, uma **deriva** lenta e contínua (1,00 → 1,04 em 6 s), na entrevista e em cada
B-roll de tela cheia, que recomeça a cada corte. Vem do estilo (`punch_in.modo: "deriva"`); não escreva nada.

## Blocos do estilo
| Bloco | Camada | Quando |
| --- | --- | --- |
| `texto-no-plano` | sobreposto | A frase como composição deitada num plano do cenário (teto, mesa, parede, céu), pelos `cantos` em %. `chave` marca a palavra grande. As palavras mais longe desfocam um pouco. |
| `texto-em-arco` | sobreposto | Uma frase curta (até 32 caracteres) palavra a palavra num arco acima da cabeça. Usa o rosto; sem rastreamento, o arco fica fixo no terço de cima. |
| `palavras-na-parede` | sobreposto | Palavras soltas numa área vazia de um B-roll (`regiao` "x y largura altura" em %, marcada por você numa folha de quadros onde não há pessoa nem objeto) e um `destaque` em condensada cinza. |
| `cartela-capitulo` | tela cheia | Tela preta com um `numero` ("02") e um `titulo` em manuscrita. Só em vídeo com mais de 45 s, no máximo uma a cada ~20 s. |

**Entram também:** `texto-atras-pessoa`, `texto-contorno`, `fundo-trocado` (silhueta), `frase-desfoque`,
`vinheta`, `grao-filme`, `borrao-movimento` (só entre B-rolls), `enfase-palavra` (com a composição) e
`cta-arroba`.

**Ficam fora:** cards com fundo (`card-numero`, `card-app`, `card-vidro`, `lista-progressiva`), as
interfaces do V08, as cenas gráficas em tela cheia, `glitch-rgb`, `texto-neon`, `fitas-cruzadas`,
`flash-transicao` e `rotulo-pilula`. O estilo não tem gráfico: um número vira a palavra `chave`.

## Looks e som
- Looks sugeridos: `moody`, `frio`, `pb`. Deixe o arco escolher os looks dos trechos.
- Trilha nos climas `emocional`, `inspirador` e `calmo`, a −22 dB na fala e −14 dB nos B-rolls sem fala.
- SFX sutis: `whoosh-longo` baixo na entrada do B-roll de virada, `impacto-grave` só na palavra `virada`
  mais forte. Nada em cada palavra.
- **Ambiência do B-roll:** com `"manter_ambiencia_db": -28` no extra do plano, o `mixar` traz o som
  original do B-roll (filtrado: só o meio do espectro) por baixo da voz, a −28 dB dela, com rampas curtas.

## Exemplo (trecho do plano)
Em `extras`, o B-roll da virada com a ambiência:
```json
{ "id": "x02-janela", "tipo": "broll", "arquivo": "extras/broll-02.mp4", "inicio": 19.0, "fim": 22.6,
  "modo": "tela_cheia", "manter_ambiencia_db": -28, "descricao": "Olhando pela janela" }
```
Em `eventos`, as palavras na parede acima da janela:
```json
{ "id": "e04-parede", "tipo_momento": "enfase_palavra", "inicio": 19.2, "fim": 21.8,
  "bloco": "palavras-na-parede", "nivel": 1, "zona": "tela-cheia",
  "parametros": { "frase": "e aí tudo", "destaque": "mudou", "regiao": "8 12 84 24" },
  "fala": "e aí tudo mudou", "nota": "Na parede vazia acima da janela." }
```
