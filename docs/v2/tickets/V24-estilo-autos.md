# V24 — Estilo Autos (direito)

**Fase:** E · Estilos de nicho · **Depende de:** V20 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria, a pedido do dono ("um para advogados").

## A ideia em uma frase
O vídeo é **um processo físico sendo montado**: papel ofício com a **numeração de folhas no canto ("fls. 03") que avança a cada seção**, legenda datilografada numa tira de papel, artigos de lei com **marca-texto amarelo passando sob o trecho citado**, **carimbos** de DEFERIDO e INDEFERIDO que batem na tela e, no fim, a **assinatura à caneta** com o número da OAB.

## Para quem
- **`quando_usar`:** advogados, contadores, despachantes, consultores; direito do consumidor, trabalhista, previdenciário, família, tributário; "você sabia que tem direito a…", prazos, golpes, contratos. Tom de autoridade clara, com um toque de humor seco. Evite em conteúdo motivacional (Estúdio Noir), em tutorial de software (Tech/Mono) e em finanças de mercado (Pregão).
- **`nichos`:** `direito`, `contabilidade`, `consumidor`, `trabalho`, `previdencia`.

## Tokens (`pacote/estilos/autos.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Libre Caslon Text | 400, 700, 400 itálico | Títulos, gancho, nome da lei. |
| `corpo` | Courier Prime | 400, 700 | Texto de artigo, campos, listas. |
| `legenda` | Courier Prime | 700 | Legenda datilografada. |
| `numeros` | Courier Prime | 700 | Prazos, valores, artigos ("Art. 49"). |
| `manuscrita` | Mrs Saint Delafield | 400 | Assinatura e rubrica. |

`tipografia`: `destaque: "tarja"` com a tarja como **marca-texto** (`marca_texto: true`, V20: borda irregular, 85% de opacidade, passa da esquerda para a direita em 240 ms, levemente torta), `contorno_titulo_px: 0`.

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#0F1B2D` | Marinho (telas do gancho e transições). |
| `superficie` | `#F3EEE2` | Papel ofício. |
| `texto` | `#1A1A1A` | Tinta de máquina. |
| `texto_suave` | `#6B6558` | |
| `acento` | `#FFE45C` | Marca-texto. |
| `acento_2` | `#1F3A93` | Azul-caneta e carimbo azul. |
| `sobre_acento` | `#1A1A1A` | |
| `contorno` | `#1A1A1A` | |
| `sucesso` | `#1F3A93` | DEFERIDO. |
| `alerta` | `#B3261E` | INDEFERIDO, golpe, prazo vencido. |

`textura: "papel-oficio"` (V20), `ornamento: "carimbo"`, raios 2/4/8/999 (papel não tem canto redondo), `sombras.card`: `0 1px 0 rgba(0,0,0,0.12), 0 18px 30px rgba(15,27,45,0.25)` (folha sobre a mesa).

## Movimento
- `personalidade: "seco"`, entrada 200 ms, sem desfoque; ênfase com "batida" (escala 1,25 → 1 em 90 ms + tremor de 2 quadros na tela inteira, para carimbos).
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [2, 4]`, `transicao_padrao: "corte-seco"`; entre seções, a transição `folha-passando` (abaixo).
- Punch-in: 1,10 seco, nos cortes.

## Legenda
- Tipo `caixa-progressiva` com `entrada_palavra: "datilografia"` (V20): **tira de papel branco** (`superficie`), raio 2, leve sombra, Courier Prime 700, 50 px, caixa original, letras batendo dentro da duração de cada palavra, com um cursor `▍` que pisca na pausa; `opacidade_futura: 0` (as letras futuras não aparecem).
- Palavras-chave marcadas no plano ganham o marca-texto amarelo atrás, passando na hora da palavra.

## Layout e looks
- `layout_padrao: "janela-fundo-claro"` adaptado: o vídeo da pessoa vira uma **foto grampeada** numa folha (V09 `moldura: "grampo"`, nova) quando um bloco de lei ocupa a tela; tela cheia no resto.
- Looks: `sugeridos: ["pb"]` só para "antigamente / a lei antiga". Nenhum look colorido.

## Blocos

### Exclusivos
1. **`artigo-de-lei`**: folha com o cabeçalho da norma (em Caslon: "Código de Defesa do Consumidor"), o número em mono ("Art. 49") e o texto datilografado; o marca-texto passa sob o trecho que a fala cita. **O texto do artigo só aparece se vier do roteiro ou de um arquivo do usuário** (`parametros.texto_fonte: "roteiro" | "arquivo"`). Sem isso, o bloco mostra só a referência e uma paráfrase rotulada "em resumo:". O agente nunca escreve texto de lei de memória.
2. **`carimbo-decisao`**: DEFERIDO (azul), INDEFERIDO (vermelho), URGENTE, PRAZO, NULO, GOLPE: carimbo com textura de tinta com falhas, levemente torto, que bate com tremor e som de carimbo. Aceita um texto curto de até 12 caracteres.
3. **`prazo-calendario`**: um bloco de calendário de mesa que perde as folhas dia a dia até o prazo ("7 dias"), com os fins de semana riscados quando o prazo é em dias úteis (`parametros.dias_uteis`).
4. **`folha-dos-autos`**: camada fixa com a numeração de folhas no canto superior direito ("fls. 01", com rubrica), que avança a cada seção do plano. A transição **`folha-passando`**: a folha atual sobe e revela a próxima embaixo, com sombra e som de papel.
5. **`quesitos`**: lista em caixas datilografadas "( ) … / (X) …" que vão sendo marcadas com um X de máquina. Para "você tem direito se: …".
6. **`assinatura-oab`**: a `assinatura-profissional` do V20 neste estilo: a assinatura em manuscrita se desenha sobre uma linha (traço animado, 900 ms) e, embaixo, datilografados, o nome e "OAB/UF 000.000".
7. **`clipe-print`**: um extra do usuário (print de conversa, contrato, boleto) preso por um clipe metálico desenhado, com o marca-texto passando na linha citada (usa a `regiao` do V09).

### Existentes
- **Entram:** `legenda-palavra-ativa`, `lista-progressiva` (vira `quesitos` por padrão), `card-numero` (mono), `antes-depois` ("lei antiga / lei nova"), `palavra-riscada` (com o ornamento `carimbo`), `sublinhado-desenhado` (azul-caneta), `circulo-desenhado` (azul-caneta), `seta-desenhada`, `pergunta-resposta`, `linha-do-tempo` (andamento do processo), `fluxo-passos`, `citacao`, `notificacao` (variante `mensagem` para golpe de WhatsApp), `card-app` (com `risco`), `cta-arroba`.
- **Ficam fora:** `glitch-rgb`, `texto-neon`, `texto-glitch`, `scanlines`, `clones-pessoa`, `texto-espalhado`, `fitas-cruzadas`, `hud-rastreamento`, `card-vidro`, `palavra-roleta`, `zoom-impacto`.

## Cenas e ilustrações
- Padrões do V10 com a textura de papel: `pergunta-resposta` (vira "pergunta do cliente / resposta"), `linha-do-tempo` (fases do processo), `comparacao-numeros` (valor cobrado × valor devido), `citacao` (trecho de decisão, com aspas tipográficas grandes em Caslon).
- Ilustrações novas pedidas a este ticket: `balanca` (pratos que pendem para um lado conforme a fala) e `documento` (contrato com cláusulas numeradas, uma delas destacável).

## Som
- Trilha: `climas: ["jazz-discreto", "corporativo-leve"]`, −26 dB.
- SFX `intensidade: "moderada"`: famílias novas `maquina-escrever` (tecla e retorno de carro, **muito baixo** na legenda: no máximo 1 tecla por palavra e −30 dB, para não cansar), `carimbo` (batida seca + leve grave), `assinatura` (caneta no papel); `papel` na `folha-passando`; `click-ui` nos quesitos.

## Regras de nicho (`regras_conteudo`, V20)
Base: Código de Ética e Disciplina da OAB e Provimento nº 205/2021 (publicidade e marketing jurídico). **O produto só avisa; o texto final é validado pelo dono com um advogado.**
- `promessa`: "ganho garantido", "causa ganha", "100% de sucesso" → aviso.
- `captacao`: "me chama que eu resolvo", "consulta grátis", menção a preço ou desconto de honorários → aviso.
- `sigilo`: nome ou dado de cliente em print (o agente avisa quando um extra parece ter nome ou CPF visível e sugere desfocar com o `zoom-em-detalhe`) → aviso.
- `credencial` **exigida**: nome e OAB/UF.
- `aviso_padrao`: "Conteúdo informativo. Cada caso precisa ser analisado por um advogado."

## Critérios de aceite
- [ ] `autos.json` valida; fontes OFL; render sem rede.
- [ ] Os 7 blocos exclusivos deterministas; o `artigo-de-lei` recusa texto de lei sem `texto_fonte`.
- [ ] A legenda datilografada fica sincronizada (a última letra da palavra no fim da palavra, erro ≤ 1 quadro) e o som de tecla respeita o limite.
- [ ] Ilustrações `balanca` e `documento` com partes nomeadas.
- [ ] Regras de nicho disparam num roteiro de teste.
- [ ] **Prova:** roteiro "direito de arrependimento em compra online" (7 dias, CDC art. 49) gravado pelo dono, com artigo de lei (texto vindo do roteiro), prazo-calendário, carimbo, quesitos e assinatura; QA final sem falhas; `testes/saidas/v24/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Validar a lista de regras com um advogado.
- Gravar a prova.
