# Análise aprofundada: Prompt Motion (2026-12-07)

Continuação de [`_inspiracao-prompt-motion.md`](_inspiracao-prompt-motion.md). Aquela seleção olhou a galeria (244 vídeos) atrás de vídeos falados. Esta olha **o que o site está transformando em produto**: a biblioteca de "motion parts" do Prompt Motion Pro, que é exatamente o que o Seu Editor faz com os blocos.

**Regra de uso (a mesma):** só a descrição e a técnica, com palavras nossas. Os vídeos de prévia foram assistidos no navegador; nada foi baixado e nenhum prompt ou código foi copiado.

## 1. O que é o Prompt Motion

- Biblioteca **gratuita** de vídeos de motion feitos com o Claude (Opus 5.5, quase sempre com esforço máximo). Cada vídeo vem com o prompt ou a skill que o gerou, o autor e o post original. Curadoria de @p4nthera_, desde 5/10/2026, 244 vídeos em novembro, ~20 mil visitas/dia, 18 mil+ inscritos.
- Filtros: *Prompt* × *Skill* e tags. Contagem por tag na home: Product UI 111, Kinetic type 104, Music 51, Shapes 43, Particles 43, Charts 34, Diagrams 31, Characters 28, Phone 23, Photos 23, Code 22.
- **Templates** (2 no ar): um filme 3D em three.js (parede de cards em corredores, câmera de cinema, 20 s, 16:9) e um *showreel* de 15 s a 120 BPM. "Explainer", "product film" e "short film" estão anunciados.
- **Customize:** formulário que reescreve um template com objetivo, formato e cores do usuário.
- **Pro (lista de espera, sem preço):** "uma biblioteca de partes de motion testadas que se conecta ao seu chat do Claude; você descreve o filme e o Claude o monta usando as partes nos planos mais difíceis". **É o mesmo modelo do Seu Editor** (agente + repertório curado), só que para filmes de produto 16:9, não para vídeo falado vertical.

## 2. Por que os vídeos parecem caros (regras que eles impõem)

Do template de showreel e do 3D, e confirmado nas 46 prévias:

1. **Um conceito, e cada plano nasce do anterior.** Formas, tipos e cores se transformam; quase não há corte seco nem *crossfade*.
2. **Contenção:** uma família tipográfica (Geist, Inter ou uma display), no máximo 3 cores além de preto e branco, uma cor de acento.
3. **Lista de proibidos:** explosão de partículas, brilho em tudo, *lens flare*, tremor de câmera, RGB split, *crossfade*, easing com quique.
4. **Movimento com causa:** mola e física simples como função do tempo, nunca interpolação linear; o que é empurrado se mexe, o que fica perto acende.
5. **Desfoque de movimento** por média de subquadros e checagem de um quadro por batida antes do render final.
6. **Grade de batida:** 120 BPM, uma técnica por compasso.

O que já fazemos: tokens de estilo (fonte, cores, easings, molas), tudo em função do tempo, SFX no quadro e QA quadro a quadro. O que falta: **transformação entre estados dentro do mesmo bloco** (uma frase que vira outra, uma pílula que vira card, uma palavra que vira janela de vídeo). Os nossos blocos entram, ficam e saem; os deles **mudam de estado**.

## 3. As 46 partes do Pro, uma a uma

Cada linha diz o que a parte faz e o que ela vira no Seu Editor. Status: **novo (V16)** = bloco novo deste ticket; **já temos** = coberto por um bloco atual; **variante** = melhora possível de um bloco atual; **fora** = não serve ao vídeo falado vertical ou depende de material que o bloco não recebe.

### Movimentos de texto

| Parte | O que faz | No Seu Editor |
| --- | --- | --- |
| word-punch | Fundo de cor chapada; uma palavra por batida ("MEETINGS." → "BEFORE" → "UP."), grotesca pesada, troca seca, sem transição. | **novo:** `palavra-por-batida` |
| scramble | Caracteres aleatórios em mono que se resolvem na palavra certa, da esquerda para a direita ("5VC2T/D6" → "PATIENCE"), com um rótulo fixo em cima. | **novo:** `texto-decodifica` |
| swing | Serifa grande, inclinada, pendurada pelo topo: cada palavra entra balançando como um pêndulo amortecido e para reta ("is" → "of" → "hand"). | **novo:** `palavra-pendulo` |
| change / settle | Uma frase se reorganiza em outra: as palavras que continuam deslizam para o novo lugar, as que saem somem, as novas aparecem; no fim, um sublinhado na cor de acento. | **novo:** `frase-reorganiza` |
| rolling-word | "Built for **Sales Teams**" → "Built for **Teams You**": a palavra do fim rola na vertical como um tambor, com as vizinhas apagadas visíveis, e a final acende no acento. | **novo:** `palavra-rolante` (o `palavra-roleta` atual é uma janela fechada, sem frase em volta) |
| reel | Lista de opções passando como um tambor 3D ("Lecture slides / Voice memos / **Any note**…"), que resolve numa frase. | coberto pelo `palavra-rolante` com várias opções |
| fitted-highlight | Uma tarja sólida justa cresce da esquerda para a direita atrás das palavras e o texto inverte de cor. | variante futura do `sublinhado-desenhado` (hoje o marca-texto é translúcido, à mão) |
| text-reveal | Linhas que sobem de trás de uma máscara, serifa. | já temos (`gancho-cinetico`, `frase-desfoque`) |
| tint | Frase com chips de ícone que entram no meio do texto e empurram as palavras. | variante futura (`rotulo-pilula` já faz a pílula) |
| sweep | Linhas de preço em que uma faixa de destaque varre e troca valores. | fora por ora (preço/plano é raro no vídeo falado) |
| in-word / front | Palavra enorme ("OCEAN", "Quiet") com imagem ou vídeo **dentro** das letras. | **novo:** `palavra-janela` (o vídeo da pessoa dentro das letras; vira também transição) |
| text-match-cut | A câmera entra numa palavra marcada de um documento e ela vira o título do plano seguinte. | variante futura da colagem (V09) |

### Números e dados

| Parte | O que faz | No Seu Editor |
| --- | --- | --- |
| data-moments | Dígitos em colunas rolando com desfoque de movimento, que travam um a um ("01,268" → "12,480"). | **novo:** `numero-gigante` (odômetro, sem card) |
| number / number-over | Número gigante em serifa, sem card, com uma linha de rótulo pequena, sobre foto ou fundo claro. | **novo:** `numero-gigante` |
| glass-slider | Card de vidro com número que sobe em degraus e uma barra que acompanha. | já temos a ideia no `card-numero`; o vidro vai no `card-vidro` |

### Interface e "kit"

| Parte | O que faz | No Seu Editor |
| --- | --- | --- |
| glass-cards / glass-drops / glass-tabs / glass-lens | Vidro líquido: cards e pílulas foscos sobre a imagem, com borda clara, reflexo que varre e refração. | **novo:** `card-vidro` |
| shape-morph | Uma pílula ("Japan trip") vira notificação, depois card com valor, depois botão, depois some, sempre a mesma forma mudando de tamanho (estilo ilha dinâmica). | **novo:** `pilula-morph` |
| ribbons | Fitas diagonais que cruzam a tela com texto correndo em letreiro ("DROP 07 IS LIVE · FREE RETURNS"). | **novo:** `fitas-cruzadas` |
| logo-reveal | O símbolo gira e entra; o nome desliza de trás dele. | **novo:** `logo-revelacao` |
| ui-moments | Barra de busca digitando e enviando. | já temos (`prompt-digitando`) |

### Imagens (material de apoio)

| Parte | O que faz | No Seu Editor |
| --- | --- | --- |
| carousel, fan, stack, wall, spread, flick, turns, grow, plates | Fotos em carrossel com perspectiva, leque que abre, pilha em profundidade, parede inclinada infinita, nuvem de cards, troca por "peteleco", painéis que viram, foto que cresce até a tela cheia, foto que vira placa. | **fora deste ticket:** blocos não recebem imagem; é trabalho da colagem (V09: hoje `janela`, `dispositivo`, `pilha`, `feed`, `zoom-em-detalhe`). Candidatos para um V17: `leque`, `carrossel`, `parede`, `cresce`. |
| photos, product, phone, end, clearing | Layouts de página de produto 16:9 (título serifado + fotos, celular com app, cartela final). | fora: são layouts de filme de produto, não de vídeo falado. A cartela final já é o `cta-arroba`. |

### Fundos

| Parte | O que faz | No Seu Editor |
| --- | --- | --- |
| aurora, bloom, eclipse, afterglow, bokashi | Degradês animados (aurora que ondula, brilho que abre, arco de luz de eclipse, pôr do sol, papel com luz quente) atrás de um título. | variante futura do `fundo-trocado` (cenários novos atrás da pessoa recortada) |
| slipstream | Transição com riscos horizontais de velocidade que trocam o fundo. | já temos (`borrao-movimento`) |

## 4. Resumo

- Das 46 partes: **19 alimentam 11 blocos novos** neste ticket (V16), 4 já estão cobertas, 8 são variantes de blocos atuais (tarja justa, chips de ícone, corte casado, 5 fundos animados) e 15 ficam fora (9 movimentos de foto que pedem a colagem, 5 layouts de filme de produto 16:9 e a tabela de preços).
- Catálogo: 46 → 57 blocos.
- A maior lição não é a lista: é a **mudança de estado dentro do bloco**. Seis dos onze blocos novos são isso (frase que se reorganiza, pílula que vira card, palavra que vira janela de vídeo, tambor de palavras, odômetro, palavras que trocam no ritmo).
- Próximo passo natural (V17): os movimentos de foto na colagem (`leque`, `carrossel`, `parede`, `cresce`) e os fundos animados no `fundo-trocado`.
