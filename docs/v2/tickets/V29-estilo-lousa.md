# V29 — Estilo Lousa (educação)

**Fase:** E · Estilos de nicho · **Depende de:** V20 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria, para professores, cursinhos e concurseiros (um nicho enorme no Brasil).

## A ideia em uma frase
**A aula que todo mundo lembra**: quadro verde com marcas de apagador, palavras escritas **a giz em tempo real** (com o pó caindo), fórmulas e esquemas que se montam na lousa, o **apagador que limpa a tela** entre um assunto e outro, questões de prova com **alternativas A–E** em que a certa é circulada e o selo amarelo **"CAI NA PROVA"**.

## Para quem
- **`quando_usar`:** aulas curtas, concursos, vestibular e ENEM, idiomas, matemática, ciências, história, português, macetes e mnemônicos, "o que mais cai". Tom de professor carismático: claro, paciente e com bordão. Evite em tutorial de software (Tech/Mono), em finanças (Pregão) e em conteúdo de carreira e negócios (Estúdio Noir, Editorial).
- **`nichos`:** `educacao`, `concursos`, `idiomas`, `vestibular`.

## Tokens (`pacote/estilos/lousa.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Cabin Sketch | 700 | Títulos a giz, gancho. |
| `corpo` | Patrick Hand | 400 | Texto escrito no quadro, alternativas. |
| `legenda` | Lexend | 600 | Legenda (fonte desenhada para leitura fácil). |
| `manuscrita` | Patrick Hand | 400 | Anotações, setas, "macete". |
| `numeros` | Cabin Sketch | 700 | Números e fórmulas. |

`tipografia`: `destaque: "cor"` (o giz muda de cor: amarelo, rosa, azul), `contorno_titulo_px: 0`, `caixa_destaque: "original"`. Todo texto "a giz" ganha a textura de giz (V20: `tokens.tipografia.textura_texto: "giz"`: falhas e grão no preenchimento, borda levemente irregular).

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#2E4A3B` | Lousa verde. |
| `superficie` | `#263E31` | Lousa mais escura (cards). |
| `texto` | `#F2F0E6` | Giz branco. |
| `texto_suave` | `#B9C3B5` | Giz apagado. |
| `acento` | `#F4D35E` | Giz amarelo. |
| `acento_2` | `#F28CA0` | Giz rosa. |
| `sobre_acento` | `#2E4A3B` | |
| `contorno` | `#1B2E24` | |
| `sucesso` | `#9AD48A` | Giz verde-claro (alternativa certa). |
| `alerta` | `#F28CA0` | Pegadinha. |
| extra `giz_azul` | `#8EC5E8` | Terceira cor de giz. |
| extra `madeira` | `#8B5E3C` | Moldura da lousa. |

`textura: "quadro-giz"` (V20), `ornamento: "giz"`, raios 2/6/10/999, `sombras.card`: `none` (tudo é giz na lousa). Moldura de madeira opcional nas telas cheias (`tokens.moldura: "madeira"`).

## Movimento
- `personalidade: "suave"`; o texto **se escreve** (traço revelado da esquerda para a direita, à velocidade de quem escreve: ~12 caracteres/s, ajustado para caber na fala), nunca aparece pronto.
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [2, 5]` (aula pede respiro), `transicao_padrao: "corte-seco"`; troca de assunto com a transição `apagador` (abaixo).
- Punch-in: 1,08 suave nos bordões.

## Legenda
- Tipo `palavra-ativa`, `entrada_palavra: "seca"`: Lexend 600, 54 px, giz branco com contorno escuro (`contorno`, 5 px) para ler sobre a sala; a palavra ativa em giz amarelo. **A legenda é a única coisa que não é desenhada a giz**: é feita para ler rápido (acessibilidade e alunos com dislexia).
- Termos-chave marcados no plano ("crase", "mitocôndria", "present perfect") viram `enfase` a giz na lousa, não na legenda.

## Layout e looks
- `layout_padrao: "dividida-grafico-em-cima"`: a lousa ocupa a metade de cima e o professor a de baixo sempre que há conteúdo escrito; tela cheia no resto. É o estilo que mais usa tela dividida.
- Looks: nenhum sugerido.

## Blocos

### Exclusivos
1. **`escrita-giz`**: texto (até 3 linhas) escrito a giz na lousa, com pó caindo do traço e a cor de giz por palavra (`parametros.cores`). Base de todos os outros.
2. **`apagador`**: transição: um apagador desenhado varre a lousa em 2–3 passadas, deixando a marca embaçada (que fica como textura de fundo da próxima tela).
3. **`questao-prova`**: enunciado curto + alternativas A–E escritas a giz; na fala da resposta, a certa é **circulada** em verde-claro e as erradas são riscadas uma a uma (opcional). Para concursos: o rodapé com banca e ano **só se vierem do roteiro**.
4. **`selo-cai-na-prova`**: selo amarelo redondo, desenhado a giz grosso, com "CAI NA PROVA" ou outro texto curto ("PEGADINHA", "DECORE"), que entra com uma batida.
5. **`esquema-giz`**: mapa mental ou esquema de chaves `{` montado a giz: um termo central e 2–5 ramos que se escrevem na fala, com setas.
6. **`conta-armada`**: conta ou fórmula armada a giz passo a passo (soma, regra de três, fórmula de Bhaskara), com os passos aparecendo na fala e o resultado sublinhado duas vezes. Os números vêm do plano; o bloco **confere a conta** e recusa resultado errado (`conta-incorreta`).
7. **`macete`**: post-it de papel (a única coisa que não é giz) colado na borda da lousa com o mnemônico ("SOH CAH TOA").

### Existentes
- **Entram:** `legenda-palavra-ativa`, `lista-progressiva` (escrita a giz), `pergunta-resposta`, `fluxo-passos`, `linha-do-tempo` (história), `antes-depois` ("errado / certo"), `palavra-riscada`, `seta-desenhada`, `circulo-desenhado`, `sublinhado-desenhado` e `moldura-tracejada` (todos com o ornamento `giz`), `card-numero` (a giz), `comentario-cta` ("comente a letra"), `cta-arroba`.
- **Ficam fora:** `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `card-vidro`, `fitas-cruzadas`, `clones-pessoa`, `hud-rastreamento`, `zoom-impacto`, `borrao-movimento`, `titulo-impacto`, `grao-filme`.

## Cenas e ilustrações
- Todas as ilustrações do V18 com `render: "giz"` (V20: traço de giz, preenchimento hachurado a giz). Ilustrações novas pedidas a este ticket: `globo` (continentes, pino), `celula` (organelas nomeadas), `eixo-grafico` (plano cartesiano com função desenhando).
- Padrões preferidos: `pergunta-resposta`, `fluxo-passos`, `linha-do-tempo`.

## Som
- Trilha: `climas: ["acustico-alegre", "lo-fi-estudo"]`, −26 dB.
- SFX `intensidade: "moderada"`: famílias novas `giz` (risco de giz em loop curto enquanto escreve, −26 dB; batida de giz no ponto final e no círculo) e `apagador` (passadas); `ding-positivo` na alternativa certa, `erro-seco` na pegadinha.

## Regras de nicho
Sem conselho profissional. Uma regra de qualidade: `questao-prova` com banca e ano só quando vierem do roteiro (aviso `questao-sem-fonte`, para o professor não atribuir a uma banca uma questão que ela não fez).

## Critérios de aceite
- [ ] `lousa.json` valida; fontes OFL; render sem rede.
- [ ] Os 7 blocos exclusivos deterministas; a `escrita-giz` termina a palavra antes do fim da palavra falada (ou no máximo 0,3 s depois).
- [ ] `conta-armada` recusa uma conta errada (teste).
- [ ] Ilustrações `globo`, `celula` e `eixo-grafico` com partes nomeadas em modo giz.
- [ ] Legenda Lexend passa o QA de contraste sobre a sala do professor e sobre a lousa.
- [ ] **Prova:** uma aula de 30–45 s gravada pelo dono (ex.: "crase em 3 regras"), com escrita a giz, esquema, questão com alternativas, selo "cai na prova" e apagador; QA final sem falhas; `testes/saidas/v29/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Gravar a prova.
- Decidir se a legenda fica em Lexend (mais legível, recomendado) ou também a giz.
