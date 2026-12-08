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
   estrutura da receita. Deixe 1 s de vídeo depois dela antes do próximo bloco.
5. **Nunca look frio, pb nem tinta na comida.** Só o `quente`, e ele já sai com a proteção de comida do
   estilo (o tomate não vira laranja, a salada não amarela). O QA avisa `caderno-look-frio`.

## Legenda
- Tipo `composicao`, Fraunces 700 (com o eixo SOFT, a versão macia) na cor de texto, com o halo creme
  e a entrada `tinta`. A palavra `chave` sai em Caveat no tomate, 20% maior; os outros papéis saem iguais.
- Para escolher a palavra em letra à mão: `"legenda": { "papeis": [{ "palavra": "gelada", "papel": "chave" }] }`.

## Blocos do estilo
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

**Entram também:** `legenda-palavra-ativa`, `lista-progressiva` (prefira a `lista-ingredientes`),
`card-numero` (tempo, temperatura, rendimento), `antes-depois` (massa crua × assada), `seta-desenhada`,
`circulo-desenhado`, `sublinhado-desenhado` (traço de caneta, ornamento `fita-adesiva`), `rotulo-pilula`,
`palavra-riscada` ("açúcar" riscado → "mel"), `comentario-cta` ("comente RECEITA") e `cta-arroba`.

**Ficam fora:** `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `hud-rastreamento`,
`texto-decodifica`, `prompt-digitando`, `timeline-editor`, `menu-lateral`, `clones-pessoa`,
`fitas-cruzadas`. Nada de flash nem whip: a transição é o corte seco ou a página virando.

## Cenas e ilustrações
- Padrões preferidos: `fluxo-passos` (modo de preparo), `comparacao-numeros` (receita normal × versão
  leve, com os números da fala) e `pergunta-resposta` ("posso trocar por…?").
- Ilustrações em `render: "aquarela"` (traço de caneta marrom e aguada com o grão do papel):
  `ingredientes-base` (partes `ovo`, `farinha`, `leite`, `manteiga`, `tomate`, `limao`; opção
  `itens=ovo;farinha;leite` para mostrar só os da fala) e `utensilios` (partes `panela`, `tampa`, `forma`,
  `batedor`). Os rótulos saem da fala, como sempre.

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
