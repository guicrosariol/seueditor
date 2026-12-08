# V27 — Estilo Placar (fitness e esporte)

**Fase:** E · Estilos de nicho · **Depende de:** V20, V07 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria, para educação física, personal trainers e esporte.

## A ideia em uma frase
A **parede da academia**: preto de piso emborrachado, **amarelo e preto de faixa de segurança**, títulos condensados enormes, um **cronômetro de intervalo** com segmentos que conta na tela, **séries × repetições** que vão sendo riscadas, uma **barra de esforço** que enche e, quando o aluno bate a marca, o carimbo **"PR"** (recorde pessoal).

## Para quem
- **`quando_usar`:** treino, musculação, corrida, crossfit, lutas, mobilidade, esporte amador, desafio físico, técnica de exercício. Tom de treinador: direto, motivador e técnico. Evite em nutrição e receitas (Caderno de Receita), em saúde clínica e lesões (Prontuário) e em humor de academia sem treino (Dinâmico/Creator).
- **`nichos`:** `fitness`, `esporte`, `corrida`, `lutas`.

## Tokens (`pacote/estilos/placar.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Anton | 400 | Títulos e gancho, caixa alta, gigantes. |
| `corpo` | Saira Semi Condensed | 500, 800 | Texto de cards, nomes de exercício. |
| `legenda` | Saira Semi Condensed | 800 | Legenda caixa alta, itálica. |
| `numeros` | Saira Stencil One | 400 | Cronômetro, séries, carga, pace. |

`tipografia`: `destaque: "tarja"` com a tarja **inclinada** (V20: `tarja_inclinacao_graus: -6`) em amarelo, `contorno_titulo_px: 0`, `caixa_destaque: "alta"`.

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#0B0B0B` | Piso. |
| `superficie` | `#161616` | Placas. |
| `texto` | `#FFFFFF` | |
| `texto_suave` | `#9A9A9A` | |
| `acento` | `#FFD400` | Amarelo de segurança. |
| `acento_2` | `#FF3B30` | Vermelho do cronômetro e do esforço máximo. |
| `sobre_acento` | `#0B0B0B` | |
| `contorno` | `#0B0B0B` | |
| `sucesso` | `#34C759` | Série concluída. |
| `alerta` | `#FF3B30` | Erro de execução. |

`textura: "piso-emborrachado"` (V20), `ornamento: "nenhum"`, raios 0/4/6/999 (cantos vivos), `sombras.card`: `8px 8px 0 #000`. Faixa decorativa zebrada amarelo/preto a 45° nas bordas das placas (V20: `tokens.faixa_seguranca: true`).

## Movimento
- `personalidade: "snappy"`; entradas de 140 ms **vindas de lado com inclinação** (skew −8° → 0), como um sprint; ênfase com tremor curto (impacto de anilha).
- Ritmo: `densidade: "intenso"`, `intervalo_corte_s: [1, 2.5]`, `transicao_padrao: "whip"`; nos picos, cortes no tempo da batida da música (`ritmo.cortar_na_batida: true`, V20, usa o BPM da faixa escolhida).
- Punch-in: 1,15 seco, alternando; no "vai!", zoom de impacto.

## Legenda
- Tipo `palavra-ativa`, `entrada_palavra: "seca"`: Saira Semi Condensed 800 itálica, caixa alta, 60 px, branca com contorno preto de 6 px; palavra ativa com **tarja amarela inclinada** e texto preto. Máximo 3 palavras por linha, 1 linha.
- Números de treino na legenda ("4 séries", "12 reps", "90 segundos") trocam para a stencil.

## Layout e looks
- `layout_padrao: "tela-cheia"`; `metade-superior` para o `cronometro-intervalo` em vídeos de "treine comigo".
- Looks: `sugeridos: ["moody", "pb", "flash-cor"]` (P&B de alto contraste no esforço, `flash-cor` amarelo no PR). Nunca `quente` (pele suada vira laranja).

## Blocos

### Exclusivos
1. **`cronometro-intervalo`**: cronômetro de academia em segmentos (stencil vermelho sobre placa preta) com contagem regressiva real ligada ao tempo do vídeo (`trabalho`/`descanso` em segundos), anel de progresso, e o rótulo "TRABALHO" / "DESCANSO". Bipe nos 3 últimos segundos.
2. **`series-reps`**: placa "4 × 12" com as séries como 4 caixas que **são riscadas uma a uma** na fala ("primeira série… segunda…"); carga opcional ("20 kg").
3. **`barra-esforco`**: escala de esforço de 1 a 10 (RPE) que enche do verde ao vermelho até o valor citado.
4. **`carimbo-pr`**: "PR" (ou "NOVO RECORDE") em stencil amarelo dentro de um selo que **bate** com tremor e flash amarelo. No máximo um por vídeo.
5. **`execucao-certa-errada`**: tela dividida com o mesmo movimento duas vezes (dois trechos do vídeo ou dois extras): "ERRADO" com um X vermelho e "CERTO" com check verde, com linhas de ângulo desenhadas sobre o corpo (joelho, coluna) usando a máscara/pose do V07 quando houver.
6. **`pace-placar`**: placar de corrida com pace (min/km), distância e tempo, contando como num relógio esportivo.

### Existentes
- **Entram:** `titulo-impacto`, `gancho-cartaz`, `numero-gigante`, `card-numero` (stencil), `lista-progressiva`, `zoom-impacto`, `borrao-movimento`, `flash-transicao` (amarelo), `contorno-pessoa`, `clones-pessoa` (sequência de movimento), `fundo-trocado`, `seta-desenhada`, `palavra-por-batida`, `fitas-cruzadas` (faixas de segurança), `antes-depois`, `cta-arroba`, `comentario-cta`.
- **Ficam fora:** `texto-neon`, `card-vidro`, `prompt-digitando`, `timeline-editor`, `menu-lateral`, `citacao`, `frase-desfoque`, `grao-filme`, `palavra-pendulo`.

## Cenas e ilustrações
- Ilustração do V18 `corpo` com `render: "contorno-neon-amarelo"` (traço amarelo grosso sobre preto) e os **músculos-alvo** acendendo (peitoral, quadríceps, glúteo, dorsal): pede ampliar o `corpo` do V18 com uma vista de costas e 12 grupos musculares nomeados.
- Padrões preferidos: `fluxo-passos` (treino do dia), `comparacao-numeros` (antes × depois em carga ou tempo), `linha-do-tempo` (12 semanas).

## Som
- Trilha: `climas: ["treino-eletronico", "trap", "rock-pesado"]`, −20 dB (mais alta que nos outros estilos), BPM 120–150, com corte na batida.
- SFX `intensidade: "forte"`: famílias novas `apito` (início de série), `cronometro` (bipes dos 3 últimos segundos), `anilha` (impacto metálico no `carimbo-pr` e nos títulos); `whoosh-curto` nos whips, `impacto-grave`.

## Regras de nicho (`regras_conteudo`, V20)
Base: normas do CONFEF/CREF e bom senso de saúde. **Validação pelo dono com um profissional de educação física.**
- `promessa`: "perca a barriga em 7 dias", "resultado garantido" → aviso.
- `prescricao`: "faça isso todo dia sem descanso", "treine com dor" → aviso.
- `credencial` opcional: nome e CREF.
- `aviso_padrao`: "Procure um profissional de educação física antes de começar."

## Critérios de aceite
- [ ] `placar.json` valida; fontes OFL; render sem rede.
- [ ] Os 6 blocos exclusivos deterministas; o `cronometro-intervalo` bate com o tempo real do vídeo (erro ≤ 1 quadro por minuto).
- [ ] O corte na batida acerta o BPM da faixa (erro ≤ 2 quadros) num teste com uma faixa do acervo.
- [ ] O `corpo` do V18 ganha a vista de costas e os 12 grupos musculares.
- [ ] **Prova:** um "treine comigo" de 30–45 s gravado pelo dono (um exercício, 2 séries), com cronômetro, séries riscadas, execução certa × errada e carimbo PR; QA final sem falhas; `testes/saidas/v27/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Gravar a prova (um exercício simples em casa serve).
- Validar as regras com um profissional de educação física.
