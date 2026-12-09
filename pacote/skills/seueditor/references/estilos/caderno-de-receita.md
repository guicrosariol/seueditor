# Estilo Caderno de Receita (`caderno-de-receita`)

Caderno de receitas da família: papel creme pautado com margem vermelha, letra à mão (Caveat) junto da
Fraunces macia, tomate e manjericão como cores, fita crepe segurando tudo. O vídeo continua sendo a
comida e as mãos; o caderno aparece por cima (lista, timer, medida, post-it) ou numa página inteira entre
as etapas (fotos com fita, página virando).

## Quando usar
- Culinária: receita, passo a passo de cozinha, "bolo de caneca", marmita, confeitaria, comida de vó,
  dica de cozinha, substituição de ingrediente. Também nutrição com receita (com as regras abaixo).
- Evite em conteúdo sem comida (use o Editorial para conselho e o Dinâmico/Creator para humor).

## As 5 regras de direção
1. **Tudo o que aparece na tela sai da fala.** Ingrediente, quantidade, tempo, temperatura, medida e
   gramas só entram se a pessoa disse. Sem o dado na fala, não use o bloco (nada de completar a receita).
2. **A lista de ingredientes tica na fala.** Ponha em `ancoras` a palavra de cada ingrediente como a fala
   diz ("farinha", "ovos"): o plano troca as âncoras pelas `marcas` e cada tique cai no quadro em que a
   palavra começa (o `plano` avisa `ancora-nao-ouvida` quando não acha). No fim do vídeo, a mesma lista no
   `modo: "resumo"` (já ticada) serve de resumo.
3. **Uma dica da vó por vídeo.** O post-it é o achado do vídeo; o QA avisa `caderno-dica-da-vo-repetida`.
4. **Página virando só entre etapas.** Use `pagina-virando` na troca de etapa que a fala anuncia ("agora
   a cobertura", "passo 2") e no máximo uma a cada ~6 s; dentro da etapa, corte seco. Com o estilo, o
   aviso `densidade-repeticao` da página virando (o mesmo recurso antes de 12 s) é esperado: a página é a
   estrutura da receita (como transição, ela não conta no teto da assinatura). Deixe 1 s de vídeo depois
   dela antes do próximo bloco.
5. **Nunca look frio, pb nem tinta na comida.** Só o `quente`, e ele já sai com a proteção de comida do
   estilo (o tomate não vira laranja, a salada não amarela). O QA avisa `caderno-look-frio`.

## Legenda
- Legenda padrão, linear: Fraunces 700 (eixo SOFT, a versão macia) marrom, com borda creme de 6 px, até 2
  linhas centralizadas. A borda creme segura a leitura em cabelo escuro, roupa branca e parede clara.
  A letra à mão (Caveat no tomate) fica nos blocos.

## Assinatura
Os blocos desenhados para o Caderno de Receita. São a marca do estilo: entram **nos momentos mais fortes**
da receita, no máximo 1 a cada 30 s (2 num vídeo de 1 min; o QA avisa `assinatura-excesso`). A
`pagina-virando` é transição e não conta no teto.

| Bloco | Camada | Quando |
| --- | --- | --- |
| `lista-ingredientes` | sobreposto | A pessoa lista os ingredientes. `itens` (até 6, como foram ditos), `quantidades` (só as ditas), `ancoras` (a palavra de cada item). `modo: "resumo"` no fim. |
| `timer-cozinha` | sobreposto | Tempo ou temperatura dita: `valor` em minutos ("40 minutos") ou, com `variante: "forno"`, em °C ("180 graus"). `rotulo` curto da fala ("no forno"). |
| `medida-caseira` | sobreposto | Medida caseira dita: `utensilio` (xicara, colher-sopa, colher-cha), `fracao` ("meia xícara" → `1/2`), `quantidade` como foi dita e `gramas` só se a pessoa disse. |
| `foto-fita` | tela cheia | Resumo visual de 1 a 3 momentos do próprio vídeo: `quadros` (instantes do vídeo editado, em s, onde a comida aparece bem) ou `imagens` (fotos do usuário). `legendas` à mão da fala ("ponto certo!"). |
| `rotulo-bancada` | sobreposto (tela cheia) | Rótulo à mão deitado na bancada, com seta para o ingrediente ("manteiga gelada!"). Precisa dos 4 `cantos` da bancada (folha de quadros) e de câmera parada; o compor desliga sozinho se a câmera anda. |
| `pagina-virando` | tela cheia | Transição entre etapas: `numero` da etapa, `rotulo` ("Passo", ou "Etapa" se é assim que a pessoa fala) e `titulo` da fala ("a calda"). |
| `dica-da-vo` | sobreposto | O truque do vídeo num post-it, até 60 caracteres, da fala. Uma por vídeo. |

Na `pagina-virando` e na `foto-fita` (telas cheias de caderno), ponha `"legenda": "ocultar"` no evento: a
página tem o texto dela e a legenda por cima atrapalha.

Em plano de cima (a câmera olhando a bancada), o trecho da lista e do timer vai no layout
`metade-superior` (o vídeo em cima, a metade de baixo livre) com o bloco na `zona: "terco-inferior"`:
a comida fica inteira e o caderno embaixo.

## O resto do catálogo
Qualquer bloco do catálogo entra, com o acabamento do estilo (papel creme, Fraunces e Caveat, tomate e
manjericão). Escolha o bloco que melhor conta cada frase. Combinam bem com receita, por exemplo:
- `ficha-imovel` (do Planta Baixa): a ficha da receita em linhas "rótulo … valor" (rendimento, tempo,
  porções), só com valores ditos.
- `exercicio-passos` (do Sessão): o modo de preparo um passo por vez, com o tempo de cada um se a pessoa disse.
- `conta-armada` (da Lousa): "pra dobrar a receita", a regra de três ou a soma armada, conferida.
- `mito-fato` (do Prontuário): "mito: lavar o frango tira as bactérias", sempre com a fonte dita.
- `extrato` (do Pregão): quanto custou a marmita, item por item, com o total calculado.

E os da base de sempre: `card-numero` (tempo, temperatura, rendimento), `antes-depois` (massa crua ×
assada), `palavra-riscada` ("açúcar" riscado → "mel"), `seta-desenhada`, `circulo-desenhado`,
`sublinhado-desenhado` (traço de caneta, ornamento `fita-adesiva`), `rotulo-pilula`, `comentario-cta`
("comente RECEITA") e `cta-arroba`.

## Ficam fora
Os efeitos de caráter forte que o catálogo deixa fora do Caderno (o `compor` recusa sem `forcar_estilo`):
`glitch-rgb`, `rasgo-papel`, `scanlines`, `titulo-impacto`, `texto-glitch`, `texto-neon`, `texto-espalhado`,
`contorno-pessoa`, `clones-pessoa`, `hud-rastreamento`, `fitas-cruzadas`. O `grao-filme` entra. Pela direção
do estilo, nada de flash nem whip: a transição é o corte seco ou a página virando.

## Cenas e ilustrações
- Todos os padrões de cena entram; combinam bem `fluxo-passos` (modo de preparo), `comparacao-numeros`
  (receita normal × versão leve, com os números da fala) e `pergunta-resposta` ("posso trocar por…?").
- Qualquer ilustração entra e sai em `render: "aquarela"` (traço de caneta marrom e aguada com o grão do
  papel). As da cozinha: `ingredientes-base` (partes `ovo`, `farinha`, `leite`, `manteiga`, `tomate`, `limao`;
  opção `itens=ovo;farinha;leite` para mostrar só os da fala) e `utensilios` (partes `panela`, `tampa`,
  `forma`, `batedor`). Os rótulos saem da fala, como sempre.

## Looks e som
- Look só `quente`, nas frases de "olha que lindo" (a massa dourando, o recheio escorrendo). A proteção de
  comida limita o look para que tomate, alface e chocolate fiquem com ΔE ≤ 6.
- Trilha nos climas `divertido`, `inspirador` e `calmo`, a −24 dB sob a fala. **Respeita o ambiente:**
  onde o áudio original tem som forte de cozinha fora da fala (fritura, faca, batedeira), a trilha desce
  para −30 dB com rampa, e o `mixar` avisa `trilha-baixa-no-ambiente`. O `mixar` faz sozinho.
- SFX sutis: `papel` na folha e na página, `tick-sutil` em cada tique da lista (o plano de som põe um em
  cada marca), `pop-seco` baixo no timer, na medida, no post-it e em cada foto, `ding-positivo` quando o
  timer toca.

## Nutrição e dieta
Só quando o perfil é de nutricionista (nicho com "nutri" ou conselho CRN) ou a fala fala de dieta
(dieta, emagrecer, calorias, low carb, detox, jejum):
- Perfil de nutricionista: nome e CRN na tela com a `assinatura-profissional` (o QA avisa
  `credencial-ausente` e `assinatura-ausente`).
- Fala de dieta: o aviso "Cada organismo é diferente. Procure um nutricionista." com a
  `assinatura-profissional` no `modo: "aviso"` (o QA avisa `aviso-padrao-ausente`).
- Promessas ("emagreça X kg em Y dias", "detox que cura", "queima gordura") viram aviso do QA. Sugira
  outra frase; quem decide é a pessoa.

## Exemplo (trecho do plano)
```json
{ "id": "e02-ingredientes", "tipo_momento": "lista_passos", "inicio": 3.1, "fim": 9.4,
  "bloco": "lista-ingredientes", "nivel": 1, "zona": "terco-superior",
  "parametros": { "itens": ["Farinha", "Ovos", "Leite"], "quantidades": ["2 xícaras", "3", "1 xícara"],
                  "ancoras": ["farinha", "ovos", "leite"] },
  "fala": "duas xícaras de farinha, três ovos e uma xícara de leite", "nota": "Tica cada um na fala." },
{ "id": "e05-forno", "tipo_momento": "numero_dado", "inicio": 18.2, "fim": 21.0,
  "bloco": "timer-cozinha", "nivel": 1, "zona": "terco-superior",
  "parametros": { "valor": 40, "rotulo": "no forno" },
  "fala": "quarenta minutos no forno", "nota": "O tempo dito." }
```
