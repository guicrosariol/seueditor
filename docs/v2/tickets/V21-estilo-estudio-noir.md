# V21 — Estilo Estúdio Noir

**Fase:** E · Estilos de nicho · **Depende de:** V20, V10, V18 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20), DV6

## Origem
Referência [R6](../referencias/R6.md) (Pinterest, 11,6 s), analisada quadro a quadro a 4 e 20 quadros/s.

## A ideia em uma frase
Estúdio escuro, legenda branca que "pousa" palavra a palavra, **um único vermelho com brilho** reservado para dinheiro e emoção, e cortes secos para uma **prancheta clara em preto e branco** (grade técnica, sombra de janela, objeto com sombra) que explica a ideia com calma.

## Para quem
- **`quando_usar`:** histórias pessoais com virada ("eu larguei", "eu perdi", "eu decidi"), negócios digitais, renda online, mentalidade, carreira, confissões, bastidores de empreendedor. Tom confessional e sério, com ritmo. Público adulto jovem. Evite em humor e react (aí é o Dinâmico/Creator), em conteúdo leve e colorido (Pop/Cor) e quando o criador grava em ambiente claro sem controle de luz (o estilo depende do contraste; sugira o Editorial).
- **`nichos`:** `negocios`, `historia-pessoal`, `carreira`, `mentalidade`.
- **Gravação (V14):** fundo escuro, uma luz-chave lateral e uma luz prática visível (tubo, abajur). O `tomadas` sugere isso quando o estilo é escolhido; o `conferir-gravacao` avisa `fundo-claro-para-noir` se a média de luminância do fundo passar de 35%.

## Tokens (`pacote/estilos/estudio-noir.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Urbanist | 600, 800 | Gancho, título da prancheta, número ("$30,000" no R6). |
| `corpo` | Urbanist | 500, 700 | Rótulos, listas. |
| `legenda` | Urbanist | 600 | Legenda caixa baixa. |
| `manuscrita` | Kaushan Script | 400 | Palavra de emoção ("*Burnout.*", "*the decision*"). |
| `numeros` | Urbanist | 800 | Contadores. |

`tipografia`: `destaque: "manuscrita"` (valor novo do V20: o destaque troca para a manuscrita, sem tarja), `contorno_titulo_px: 0`, `caixa_destaque: "original"`, `brilho_destaque: { cor: "acento", raio_px: 28, intensidade: 0.85 }`.

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#0B0B0C` | Telas cheias escuras. |
| `superficie` | `#E3E3E1` | Prancheta clara (cena de corte). |
| `texto` | `#FFFFFF` | No estúdio. |
| `texto_suave` | `#5E5E5E` | Texto da prancheta (grafite). |
| `acento` | `#FF2A2A` | **O vermelho.** Só em dinheiro, número e emoção. |
| `acento_2` | `#BDBDBD` | Cinza do arco decorativo. |
| `sobre_acento` | `#FFFFFF` | |
| `contorno` | `#000000` | |
| `sucesso` | `#E9E9E9` | O estilo não usa verde: "certo" é branco. |
| `alerta` | `#FF2A2A` | |

`sombras.card`: `0 24px 40px rgba(0,0,0,0.28), 0 6px 10px rgba(0,0,0,0.18)` (objeto apoiado na prancheta). `sombras.texto`: `0 0 18px rgba(255,255,255,0.18)` (o brilho fraco do branco no R6). Raios: 10/22/28/999. `textura: "prancheta"` (V20), com sombras de janela a 32°. `ornamento: "nenhum"`.

## Movimento
- `personalidade: "suave"`; entrada `cubic-bezier(0.2, 0.8, 0.2, 1)` em 200 ms; ênfase com overshoot pequeno (`0.08`); `desfoque_entrada_px: 10`.
- **Mola dos objetos** (ícones e ilustrações que caem na prancheta): rigidez 380, amortecimento 18, uma única quicada visível.
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [2, 4]`, `transicao_padrao: "corte-seco"`. Nada de flash, whip ou glitch.
- Punch-in: `escala: 1.08`, seco, centrado nos olhos, nos cortes de silêncio.

## Legenda
- Tipo `mista` com `entrada_palavra: "fantasma"` e `disposicao: "escada"` (V20).
- Urbanist 600, 58 px, caixa original, branca, sem contorno, com a `sombra.texto` (brilho fraco); `max_palavras_por_linha: 3`, `max_linhas: 3` (escada), `ancora: "peito"`.
- Palavra de destaque (marcada no plano ou pela heurística: número, valor, palavra de emoção) troca para a manuscrita **vermelha com brilho**, 1,5× maior, e quebra a linha.
- Na prancheta, a legenda vira grafite (`texto_suave`) e sobe para cima da grade (título) e para baixo dela (complemento), como no R6.

## Layout e looks
- `layout_padrao: "tela-cheia"`. As pranchetas entram como **cena em tela cheia** (a pessoa sai), nunca em tela dividida.
- Looks: `sugeridos: ["pb"]`. O P&B só em trecho de memória ruim ("quando eu estava quebrado"); nenhum look colorido.

## Blocos

### Exclusivos (novos, em `pacote/motion/blocos/`)
1. **`prancheta`** (cena/padrão do V10, também como bloco de `tela_cheia`): fundo `prancheta`, grade quadrada centrada (78% da largura), título acima e complemento abaixo palavra a palavra, e **um objeto** sobre a grade: uma ilustração do V18 renderizada em P&B com sombra de contato, um ícone, ou um extra do usuário (print, foto, logo) dessaturado e recortado em card com sombra. Os objetos caem com a mola em sequência (stagger 90 ms). Variante `troca`: o objeto sai e outro entra mantendo o título (o despertador no lugar do quadro, no R6).
2. **`arco-desenhado`**: arco largo cinza (`acento_2`, 90 px de traço) que se desenha atrás da grade em 400 ms. Só dentro da prancheta. **Removido em 08/12 (decisão do dono):** fora da prancheta não servia para nada e a prancheta já desenha o arco (`arco: true`).
3. **`valor-brilho`**: número ou valor ("R$ 30 mil") em `display` 800 vermelho com brilho, entrando desfocado, com um complemento em manuscrita branca colado embaixo ("de faturamento"). É a versão do estilo para `card-numero`.
4. **`quadro-emoldurado`**: um extra do usuário (foto) em P&B numa moldura preta fina com passe-partout, pendurado sobre a grade. Para "eu era assim", "o meu primeiro escritório".

### Existentes
- **Entram:** `legenda-palavra-ativa`, `enfase-palavra` (com a manuscrita vermelha), `gancho-cinetico`, `texto-atras-pessoa` (branco, sem brilho), `lista-progressiva` (dentro da prancheta, grafite), `card-numero` (usa `valor-brilho` por padrão), `numero-gigante`, `frase-desfoque`, `vinheta`, `grao-filme` (fraco, só no estúdio), `zoom-impacto`, `punch-in-olhos`, `sublinhado-desenhado` (vermelho), `cta-arroba`, interfaces do V08 dentro da prancheta (em P&B).
- **Ficam fora:** `glitch-rgb`, `texto-neon`, `texto-glitch`, `scanlines`, `fitas-cruzadas`, `clones-pessoa`, `texto-espalhado`, `rasgo-papel`, `titulo-impacto`, `flash-transicao`, qualquer bloco com mais de uma cor de acento.

## Cenas e ilustrações
- Todos os padrões do V10 aceitam a textura `prancheta` e o modo P&B; o padrão preferido é a `prancheta` (acima).
- Ilustrações do V18 com `render: "pb-sombra"` (preenchimento em cinzas, traço preto, sombra de contato): `grafico-objeto` (dinheiro, cofre), `produto`, `predio`. Nada de mapa colorido.

## Som
- Trilha: `climas: ["cinematico-escuro", "lo-fi-grave", "tensao-suave"]`, −24 dB sob a fala.
- SFX `intensidade: "moderada"`: `pop-seco` baixo na queda de cada objeto, `impacto-grave` na palavra vermelha, `tick-sutil` na troca de objeto, `whoosh-curto` só no corte para a prancheta. Famílias novas: nenhuma.
- O corte estúdio → prancheta leva um **corte de ambiência** (a trilha perde os graves por 1 s na prancheta: filtro passa-alta 300 Hz), para o ouvido sentir a troca de sala.

## Regras de direção (vão para `references/estilos/estudio-noir.md`)
1. **O vermelho é escasso:** no máximo 1 palavra vermelha a cada ~6 s e nunca duas na mesma tela. QA `noir-vermelho-excesso` (aviso).
2. **A prancheta explica, o estúdio conta:** prancheta só em frase que cita uma coisa concreta (ferramenta, número, objeto, lugar). Opinião e emoção ficam no estúdio.
3. **Uma ideia por prancheta**: um título, um objeto (ou um grupo de até 3), um complemento. Nada de lista longa.
4. Entre 2 pranchetas, pelo menos 2 s de estúdio.

## Critérios de aceite
- [ ] `estudio-noir.json` valida no schema; fontes OFL baixadas pelo `estilo fontes`; render sem rede.
- [ ] Os 4 blocos exclusivos renderizam deterministas, dentro do custo por cena do V10, e passam o QA de contraste (o vermelho sobre o preto e o grafite sobre a prancheta, inclusive sobre as sombras de janela).
- [ ] Vitrine (V20, item 8) com os blocos que entram, em `testes/saidas/v21/vitrine.mp4`.
- [ ] **Prova:** um roteiro de virada pessoal (o dono grava, ou um dos vídeos do V13 regravado em fundo escuro) editado de ponta a ponta pela CLI com pelo menos 3 pranchetas ligadas à fala e 2 palavras vermelhas; QA final sem falhas; `testes/saidas/v21/prova-celular.mp4`.
- [ ] Folha lado a lado com o R6 em `testes/saidas/v21/comparacao.md` (só quadros nossos).
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Gravar (ou indicar) um vídeo em fundo escuro para a prova.
- Aprovar a vitrine e a prova.
