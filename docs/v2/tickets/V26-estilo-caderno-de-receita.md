# V26 — Estilo Caderno de Receita (culinária)

**Fase:** E · Estilos de nicho · **Depende de:** V20, V09 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria, para culinária, confeitaria e nutrição.

## A ideia em uma frase
O **caderno de receitas da avó** digitalizado: papel pautado com margem vermelha e uma mancha de molho, letra à mão que **escorre como tinta**, ingredientes que **são ticados à caneta** conforme aparecem, fotos do próprio vídeo **presas com fita de papel**, um **timer de cozinha** que gira e toca, e rótulos deitados na bancada em perspectiva.

## Para quem
- **`quando_usar`:** receitas, confeitaria, marmita, cozinha prática, airfryer, restaurante e delivery mostrando bastidores, nutrição (com as regras de nicho). Tom caseiro, afetivo e apetitoso. Evite em nutrição clínica com exame (Prontuário), em fitness com treino (Placar) e em review rápido de lanche com energia alta (Pop/Cor).
- **`nichos`:** `culinaria`, `confeitaria`, `nutricao`, `gastronomia`.
- **Gravação (V14):** o `tomadas` pede um plano de cima da bancada (para os rótulos em perspectiva e a lista de ingredientes) e planos fechados dos passos.

## Tokens (`pacote/estilos/caderno-de-receita.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Fraunces | 600, 900, 600 itálico | Nome da receita, títulos (serifa macia, "comestível"). |
| `corpo` | Fraunces | 400, 600 | Modo de preparo, rótulos. |
| `legenda` | Fraunces | 700 | Legenda. |
| `manuscrita` | Caveat | 500, 700 | Ingredientes, anotações, setas, "dica da vó". |
| `numeros` | Fraunces | 900 | Quantidades, tempo, temperatura. |

`tipografia`: `destaque: "manuscrita"` (V20) na cor de acento, `contorno_titulo_px: 0`, `caixa_destaque: "original"`. Fraunces usa o eixo `SOFT` no máximo (V20: `eixos` nas fontes variáveis, opcional).

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#FFF8EC` | Papel creme. |
| `superficie` | `#FFFDF7` | Cards e a tira da legenda. |
| `texto` | `#3B2A20` | Tinta marrom. |
| `texto_suave` | `#8A7462` | |
| `acento` | `#E4572E` | Tomate. |
| `acento_2` | `#4F7942` | Manjericão. |
| `sobre_acento` | `#FFFFFF` | |
| `contorno` | `#3B2A20` | |
| `sucesso` | `#4F7942` | Ticado. |
| `alerta` | `#C0392B` | "Não faça". |
| extra `manteiga` | `#F6C85F` | Fita adesiva, marca de gordura. |
| extra `pauta` | `#B8D4E8` | Linhas do caderno; margem em `#E8A0A0`. |

`textura: "papel-pautado"` (V20), `ornamento: "fita-adesiva"`, raios 4/14/20/999, `sombras.card`: `0 2px 0 rgba(59,42,32,0.06), 0 14px 24px rgba(59,42,32,0.14)`.

## Movimento
- `personalidade: "elastico"` leve (overshoot 0.10), entrada 280 ms; cards de foto entram **caindo e girando** 3–6° (como uma foto jogada no caderno) e assentam.
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [1.5, 3.5]`, `transicao_padrao: "corte-seco"`; entre etapas da receita, a transição `pagina-virando` (abaixo).
- Punch-in: 1,10 nos cortes, centro no **quadro** (não nos olhos: o assunto é a comida).

## Legenda
- Tipo `mista`, `entrada_palavra: "tinta"` (V20: a palavra aparece como tinta molhada, levemente borrada e escura, e seca em 220 ms): Fraunces 700, 54 px, `texto` com um contorno creme fino (3 px) para ler sobre a comida; ingrediente e quantidade citados viram **Caveat tomate**, 1,2×.
- Linha base mais baixa (74%): a comida costuma estar no centro do quadro.

## Layout e looks
- `layout_padrao: "tela-cheia"`; a lista de ingredientes e o timer usam o `metade-superior` quando o plano é de cima.
- Looks: `sugeridos: ["quente"]` com proteção extra de **comida** (V20: `looks.proteger: "comida"`: limita o giro de matiz nos vermelhos e verdes para o tomate não virar laranja nem a salada ficar amarela). Nunca `frio` nem `pb` em comida.

## Blocos

### Exclusivos
1. **`lista-ingredientes`**: lista manuscrita em Caveat na margem do caderno; cada ingrediente é **ticado** (✓ desenhado à caneta) e ganha a quantidade na hora em que a fala o cita ("2 xícaras de farinha"). Vira o resumo no fim.
2. **`timer-cozinha`**: timer redondo de cozinha (desenho vetorial) que gira até o tempo citado ("40 minutos a 180 °C") com o número em Fraunces; toca no fim (som de timer). Variante `forno`: o mostrador de temperatura.
3. **`medida-caseira`**: pictograma de xícara, colher de sopa ou colher de chá enchendo até a fração citada (½, ⅓, ¾), com a equivalência em gramas quando o plano trouxer.
4. **`foto-fita`**: um quadro congelado do próprio vídeo (ou um extra do usuário) vira uma foto polaroide presa com fita de papel no caderno, com uma legenda manuscrita embaixo ("ponto certo!"). Até 3 fotos empilhadas (resumo dos passos).
5. **`rotulo-bancada`**: rótulo manuscrito com seta, projetado na bancada em perspectiva (`plano-cenario`, V20) apontando para um ingrediente ("manteiga gelada!").
6. **`pagina-virando`**: transição de página de caderno virando (dobra com sombra), que revela a próxima etapa com o número grande ("Passo 2").
7. **`dica-da-vo`**: um post-it amarelo torto com uma dica curta em Caveat e um coração desenhado. Uma por vídeo.

### Existentes
- **Entram:** `legenda-palavra-ativa`, `lista-progressiva` (vira `lista-ingredientes`), `card-numero` (tempo, temperatura, rendimento), `antes-depois` (massa crua × assada), `seta-desenhada`, `circulo-desenhado`, `sublinhado-desenhado` (ornamento `fita-adesiva` usa traço de caneta), `rotulo-pilula`, `pergunta-resposta`, `fluxo-passos` (modo de preparo), `comentario-cta` ("comente RECEITA"), `cta-arroba`, `palavra-riscada` ("açúcar" riscado → "mel").
- **Ficam fora:** `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `hud-rastreamento`, `texto-decodifica`, `prompt-digitando`, `timeline-editor`, `menu-lateral`, `clones-pessoa`, `fitas-cruzadas`.

## Cenas e ilustrações
- Ilustrações novas pedidas a este ticket, em traço de caneta com aquarela chapada (`render: "aquarela"`, V20): `utensilios` (forma, panela, batedor), `ingredientes-base` (ovo, farinha, leite, manteiga, tomate, limão) com partes nomeadas.
- Padrões preferidos: `fluxo-passos` (preparo), `comparacao-numeros` (receita normal × versão leve, em números), `pergunta-resposta` ("posso trocar por…?").

## Som
- Trilha: `climas: ["acustico-alegre", "bossa", "jazz-leve"]`, −24 dB; a trilha baixa mais (−30 dB) quando o vídeo tem som de cozinha forte (fritura, faca), medido no áudio original (V20: `som.respeitar_ambiente: true`).
- SFX `intensidade: "sutil"`: famílias novas `lapis-papel` (tique da caneta) e `timer-cozinha` (ding de timer), `papel` na página virando, `pop-seco` baixo nas fotos.

## Regras de nicho (`regras_conteudo`, V20)
Só quando o perfil indica nutricionista ou o roteiro fala de dieta (base: normas do CFN; **validação pelo dono com um nutricionista**):
- `promessa`: "emagreça X kg em Y dias", "detox que cura", "queima gordura" → aviso.
- `credencial`: nome e CRN se o perfil for de nutricionista.
- `aviso_padrao` (só em conteúdo de dieta): "Cada organismo é diferente. Procure um nutricionista."

## Critérios de aceite
- [ ] `caderno-de-receita.json` valida; fontes OFL; render sem rede.
- [ ] Os 7 blocos exclusivos deterministas; o tique da `lista-ingredientes` cai na palavra do ingrediente (erro ≤ 1 quadro).
- [ ] O look `quente` com proteção de comida mantém tomate, alface e chocolate dentro de ΔE ≤ 6 numa folha de teste.
- [ ] Ilustrações `utensilios` e `ingredientes-base` com partes nomeadas.
- [ ] **Prova:** uma receita de 30–45 s gravada pelo dono (de cima + passos), com lista ticada, timer, medida, fotos com fita e página virando; QA final sem falhas; `testes/saidas/v26/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Gravar uma receita simples para a prova (bolo de caneca serve).
- Validar a regra de nutrição.
