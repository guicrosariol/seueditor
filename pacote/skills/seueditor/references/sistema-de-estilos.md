# Sistema de estilos: estilo, marca e aprendizado

Um **estilo** não é um template: é um conjunto de regras (cores e fontes de base, física do movimento, ritmo, legenda, som e cortes) que todos os blocos leem. Trocar o estilo, ou a marca, muda todos os blocos de uma vez, sem mexer neles.

## 1. De onde vem cada valor

Quatro camadas, da mais fraca para a mais forte:

| Camada | Arquivo | O que pode mudar |
| --- | --- | --- |
| Estilo-base | `$MOTOR/estilos/<id>.json` (`dinamico-creator`, `editorial`, `tech-mono`, `pop-cor` e os 9 de nicho da seção 2) | Tudo. Nunca edite: é substituído a cada atualização. |
| Estilo do usuário | `$SE/estilos/<id>.json` (mesmo id vence o de base) | Tudo. Ainda não é criado pela v1. |
| Aprendizado | `$SE/aprendizado.md` | Cortes, áudio, legenda e parte do visual (punch-in e ritmo). Vence o estilo. |
| Marca | `$SE/perfil.md` (seção `## Marca`) | **Só** cores, fontes e logo. Vence o estilo nesses campos. |

- O estilo usado é o do `decupagem.json` (`estilo`), ou o do `perfil.md` (`estilo:`), ou o `dinamico-creator`.
- `compor` e `mixar` aplicam sozinhos o estilo, o aprendizado e a marca; `cortes sugerir` aplica a seção `## Cortes`. Você não copia nenhum valor para o plano.
- Para ignorar o aprendizado num teste: `seueditor compor <p> --sem-aprendizado`, `seueditor mixar <p> --sem-aprendizado`, `seueditor cortes sugerir --projeto <p> --sem-aprendizado`.

## 2. Os estilos do pacote e quando sugerir cada um

`seueditor estilo listar` mostra cada estilo com a descrição e o **quando usar** (campo `quando_usar` do JSON). Leia antes de sugerir.

| Estilo | Cara | Sugira quando |
| --- | --- | --- |
| `dinamico-creator` (padrão) | caixa alta pesada, amarelo, punch-ins, SFX percussivos, cortes secos rápidos | humor, desafio, react, unboxing, dica rápida, conteúdo de energia alta; público amplo e jovem |
| `editorial` | revista: serifa de display com destaque em *itálico dourado*, grotesca pesada, legenda em caixa verde com a serifa, verde-garrafa/creme/dourado, entradas mais lentas com desfoque, SFX discretos (sem `pop-seco`), trilha calma | autoridade e bastidor: negócios, carreira, arquitetura e imóveis de alto padrão, design, moda, gastronomia, cultura, livros, tecnologia contada com calma; tom seguro, de quem explica sem gritar; público adulto que valoriza acabamento |
| `tech-mono` | produto/tech: fundo off-white, cards brancos, texto grafite, um acento laranja-tijolo, legenda como etiqueta mono em caixa alta (texto branco numa caixa grafite, 2 a 3 palavras), movimento curto e seco, cliques e pops de interface no som | tecnologia, software, IA, ferramentas e apps, produtividade, tutorial passo a passo, programação, startups, marketing e criação de conteúdo explicados com dados ou telas; tom claro e didático, de quem mostra como funciona; combina com um take só |
| `pop-cor` | pop de cartaz: grotesca extra pesada em caixa alta, preto e branco com um acento verde-limão (tarja do destaque, números), cards pretos com sombra dura verde-limão, legenda como etiqueta preta de uma linha com o texto em verde-limão, entradas rápidas que crescem e assentam, pops e swooshes, trilha animada | criadores de conteúdo, tendências, cultura pop, ferramentas criativas e de IA mostradas com energia, edição e design, música, moda de rua, beleza, games, lançamentos e listas de dicas com personalidade; tom ousado e visual; público jovem e conectado |
| `estudio-noir` | estúdio escuro, legenda branca linear com borda preta, um único vermelho com brilho (nos blocos) para dinheiro e emoção, cortes secos para uma prancheta clara P&B com grade e objeto | história pessoal com virada ("eu larguei", "eu perdi"), negócios digitais, renda online, mentalidade, carreira, confissão; tom sério e confessional; precisa de gravação em fundo escuro (senão, Editorial). Detalhes em `references/estilos/estudio-noir.md` |
| `prontuario` | prontuário vivo: papel de ECG, Manrope com números em mono, legenda em caixa branca com filete verde-cirúrgico, linha de batimento como transição, laudo e faixa de referência que se preenchem com a fala, anatomia em traço azul, carimbo do médico com CRM e RQE; movimento seco, som sutil | médicos, dentistas, fisioterapeutas, enfermeiros, farmacêuticos, nutrição clínica: explicar exame, sintoma, mito e verdade, prevenção, procedimento; tom de autoridade acolhedora; exige a credencial no perfil (regras do CFM só avisam). Detalhes em `references/estilos/prontuario.md` |
| `autos` | processo no papel: papel ofício, Courier datilografada, marca-texto amarelo, carimbos DEFERIDO/INDEFERIDO, folhas numeradas, assinatura à caneta com OAB; movimento seco | advogados, contadores, despachantes; direito do consumidor, trabalhista, previdenciário, família, tributário; prazos, golpes, contratos ("você sabia que tem direito a…"); tom de autoridade clara com humor seco. Exige credencial; regras de publicidade da OAB (só avisa). Detalhes em `references/estilos/autos.md` |
| `pregao` | telão da bolsa: fundo preto, números em matriz de pontos de LED âmbar (Doto), legenda em faixa preta com as palavras futuras em LED apagado e setas ▲/▼ verdes e vermelhas, faixa de cotações, velas, juros compostos calculados, extrato, cortes secos e ritmo de notícia, aviso da CVM | finanças pessoais, investimentos, economia, notícias do mercado, cripto, renda fixa, aposentadoria, dívidas; tom urgente e informado (finanças leves para iniciantes: Pop/Cor). Detalhes em `references/estilos/pregao.md` |
| `caderno-de-receita` | caderno de receitas da família: papel creme pautado com margem vermelha, Fraunces macia + Caveat à mão em tomate, lista de ingredientes ticada na fala, timer, medida caseira, fotos do vídeo com fita, página virando entre etapas, post-it da dica da vó, look quente que protege a cor da comida, trilha que baixa no som de cozinha | receita, confeitaria, marmita, cozinha prática, airfryer, bastidor de restaurante, nutrição com receita (com as regras de nutrição); tom caseiro e afetivo; evite fora da comida. Detalhes em `references/estilos/caderno-de-receita.md` |
| `placar` | parede da academia: preto de piso emborrachado, amarelo e preto de faixa de segurança, títulos condensados enormes, números em stencil de placar, tarja amarela inclinada na palavra falada, cronômetro de intervalo, séries riscadas, barra de esforço, carimbo de recorde, entradas de lado como um sprint, corte na batida | treino, musculação, corrida, crossfit, lutas, mobilidade, esporte amador, técnica de exercício; tom de treinador, direto e motivador (nutrição e receitas: Caderno de Receita; lesões e saúde clínica: Prontuário). Detalhes em `references/estilos/placar.md` |
| `planta-baixa` | prancha de arquiteto: papel-manteiga, Jost fina em caixa alta espaçada, grafite com terracota e sálvia, planta que se desenha com a lapiseira e muda na fala, cotas, rosa dos ventos, carimbo de prancha, legenda com filete acima e abaixo, punch-in em deriva | imóveis, corretores, arquitetura, interiores, obra e reforma, decoração, tour pelo apartamento, quanto custa construir; tom de especialista que mostra com precisão. Detalhes em `references/estilos/planta-baixa.md` |
| `lousa` | sala de aula: lousa verde com moldura de madeira, texto escrito a giz no ritmo da fala (com pó), giz amarelo, rosa e azul, esquemas e contas que se montam, questão A–E com a certa circulada, selo "CAI NA PROVA", apagador entre assuntos, post-it de macete; legenda Lexend para ler rápido; trilha calma | aulas curtas, concursos, vestibular e ENEM, idiomas, matemática, ciências, história, português, macetes e "o que mais cai"; tom de professor claro e paciente. Evite em tutorial de software (Tech/Mono), finanças e carreira. Detalhes em `references/estilos/lousa.md` |
| `sessao` | consultório com luz de fim de tarde: areia, argila e sálvia sobre linho, Literata (perguntas e a palavra de emoção em itálico) e Figtree, formas orgânicas que respiram (4 s entra, 6 s sai), legenda que aparece como uma brisa, pausas preservadas, perguntas que ficam na tela, círculo de respiração; ritmo `calmo`, o único estilo que desacelera | psicologia, terapia, ansiedade, relacionamentos, autoconhecimento, maternidade, luto, meditação, autocuidado; tom acolhedor e sem pressa (energia e ritmo: Dinâmico/Creator ou Pop/Cor; saúde clínica com exames: Prontuário). Detalhes em `references/estilos/sessao.md` |
| `montador` | a identidade do Seu Editor: papel claro, tinta quase preta e um único vermelho de lápis (sublinhado, círculo, X, tique) só no que é decisão; títulos em Archivo condensado e pesado, em caixa alta; números em mono de minutagem; legenda num painel escuro de negativo com as palavras acendendo em papel; rótulos em fita crepe escrita a pincel atômico (`rotulo-pilula` com `forma: fita`); movimento firme e curto, cortes secos | criadores que mostram o próprio processo: edição de vídeo, criação de conteúdo, bastidores de produção, IA aplicada ao trabalho, antes e depois, cursos e infoprodutos com cara de ofício; tom de quem sabe e explica sem hype. Evite em humor e react (Dinâmico/Creator) e em confissão (Estúdio Noir) |

### Escolher entre muitos estilos (V20)

Os 9 estilos de nicho (V21 e V23 a V30: Estúdio Noir, Prontuário, Autos, Pregão, Caderno de Receita, Placar, Planta Baixa, Lousa, Sessão) estão na tabela acima; cada um tem a sua referência em `references/estilos/<id>.md`. Com 14 opções, não escolha de memória: siga a árvore.

1. **Nicho.** Rode `seueditor estilo sugerir --texto roteiro.txt --perfil "$SE/perfil.md" --json`. Ele casa o `nicho:` do perfil e as palavras do roteiro com os `nichos` de cada estilo e devolve **um** estilo, no máximo uma alternativa, e o motivo. O nicho do perfil pesa mais que uma palavra solta do roteiro. Sem nada casado, devolve o `dinamico-creator`.
2. **Tom.** Confira a sugestão com o tom do roteiro. Um mesmo nicho pode ir para estilos diferentes: um advogado contando a própria trajetória fica melhor no Estúdio Noir que no Autos; um nutricionista com receita, no Caderno de Receita. O `quando_usar` de cada estilo (em `estilo listar`) diz também quando **evitar** e qual usar no lugar.
3. **Material.** Alguns estilos dependem da gravação: o Estúdio Noir fica com mais clima em fundo escuro (é dica, não exigência: o `conferir-gravacao --estilo <id>` avisa `fundo-claro-para-estilo` e o estilo segue valendo), o Caderno de Receita e o Planta Baixa pedem planos de B-roll. `seueditor tomadas roteiro.txt --estilo <id>` lista as dicas de gravação e os planos extras do estilo.
4. **Na dúvida**, pergunte ao criador mostrando as duas opções em uma frase cada. Nunca troque o estilo de um projeto aprovado sem pedir.

### Regras de nicho (saúde, direito, finanças...)

Os estilos de nicho regulado trazem `regras_conteudo`: os termos que a norma do conselho desaconselha (promessa de resultado, sensacionalismo...) e o que precisa aparecer (`credencial`, `aviso`).

- **Antes de editar:** `seueditor estilo regras <estilo> --texto roteiro.txt --perfil "$SE/perfil.md"`. Mostre ao criador cada trecho com a mensagem. **Só avisa**: nunca reescreva nem corte a fala por conta própria.
- **No QA:** os avisos `regra-nicho-<id>`, `credencial-ausente`, `assinatura-ausente` e `aviso-padrao-ausente` (nunca falha).
- **Credencial:** vem do `perfil.md` (`conselho: CRM-SP`, `registro`, `especialidade`, `rqe`). Ponha o bloco `assinatura-profissional` nos primeiros 3 s, com os parâmetros vazios: o `compor` preenche nome e credencial com o perfil. Para o aviso padrão do estilo, outro evento `assinatura-profissional` com `"modo": "aviso"` no fim ou junto do CTA.

### O estilo é acabamento, não cardápio (2026-12-09)

O estilo muda **como** o bloco fica (cores, fontes, textura, render das ilustrações, som, legenda), não **quais** blocos entram. Escolha para cada frase o bloco que melhor conta aquela frase, de todo o catálogo, e deixe o estilo dar o acabamento.

- **Qualquer bloco entra em qualquer estilo.** Os blocos desenhados para um estilo de nicho trazem no catálogo o campo `estilo_origem` (ex.: `prancheta` → `estudio-noir`, `ficha-imovel` → `planta-baixa`, `juros-compostos` → `pregao`, `mito-fato` → `prontuario`, `timer-cozinha` → `caderno-de-receita`). O campo só diz de onde o bloco veio: ele entra em todos os outros estilos com o acabamento do estilo ativo: as cores, as fontes e a textura são as do estilo do plano, não as do estilo de origem.
- **Assinatura com teto.** No estilo de origem, esses blocos são a assinatura dele: guarde-os para os momentos mais fortes, no máximo **1 a cada 30 s** (2 num vídeo de 1 min). Acima disso o QA avisa `assinatura-excesso`. As transições do estilo (`folha-passando`, `pagina-virando`, `linha-ecg`, `apagador`, `traco-lapiseira`), os blocos de ambiente (`carimbo-medico`, `faixa-cotacoes`, `letreiro-led`, `formas-respirando`...), os de CTA e a câmera são estrutura do vídeo: não contam no teto nem na variedade. A tabela "Assinatura" de cada `references/estilos/<id>.md` diz quando usar cada um.
- **Variedade.** Com 6 ou mais eventos visuais (câmera, transição, ambiente e CTA não contam), tipos de recurso diferentes ÷ eventos abaixo de 0,5 dá o aviso `densidade-variedade`: o vídeo está repetindo os mesmos blocos. Troque alguns pelo bloco que melhor conta a frase (ficha, contador, lista, cena desenhada, interface...).
- **Só os efeitos de caráter forte têm lista de estilos.** São 12: `glitch-rgb`, `rasgo-papel`, `grao-filme`, `scanlines`, `titulo-impacto`, `texto-glitch`, `texto-neon`, `texto-espalhado`, `contorno-pessoa`, `clones-pessoa`, `hud-rastreamento`, `fitas-cruzadas`. O campo `estilos` do bloco no `pacote/motion/catalogo.json` diz onde cada um vale (ex.: glitch e neon só no Pop/Cor e no Dinâmico/Creator; `grao-filme` também no Editorial, no Estúdio Noir e no Caderno de Receita; `scanlines` também no Tech/Mono e no Pregão). A trava vale nos 14 estilos do pacote; um estilo próprio do usuário aceita todos.
- **Fora da lista, o `compor` recusa.** Para usar mesmo assim, ponha `"forcar_estilo": true` no evento **com uma `nota`** que diga por quê (o `compor` aceita e avisa `bloco-forcado-no-estilo`). Prefira trocar o bloco: no Editorial, a ênfase vira `enfase-palavra` ou `frase-desfoque`; no Tech/Mono, `gancho-cartaz`, `card-numero` ou uma interface do V08.
- **Cenas e ilustrações (nível 3) valem em todos os estilos.** Os padrões de cena e as ilustrações não têm lista de estilos; o render do estilo dá o acabamento (giz na Lousa, aquarela no Caderno e no Sessão, LED no Pregão, P&B com sombra no Estúdio Noir, traço técnico no Planta Baixa, traço clínico no Prontuário). O `rosto-anatomia` no Noir sai em P&B com sombra.
- **As regras de conteúdo vão com o bloco.** Número só da fala, fonte da lei, conta conferida, uma ideia por prancheta etc. valem em qualquer estilo onde o bloco aparecer (no QA: `valor-fora-da-fala`, `mito-fato-sem-fonte`, `antes-depois-sem-nota`, `linha-ecg-fora-do-corte`, `noir-prancheta-sem-objeto`, `autos-texto-de-lei-sem-fonte`, `autos-carimbos-seguidos`, `caderno-dica-da-vo-repetida`, `caderno-lista-sem-tique`, `placar-cronometro-curto`, `placar-carimbo-repetido`, `planta-numero-fora-da-fala`, `planta-carimbo-ordem`, `sessao-respire-com-corte`). Já as regras de **direção** de cada estilo (o vermelho escasso do Noir, pranchetas seguidas, looks proibidos, o selo de ilustrativo em todo desenho de imóvel do Planta Baixa, credencial do nicho, regras do conselho) continuam só no estilo delas.

- Na dúvida, pergunte ao usuário mostrando as opções em uma frase cada. Não troque o estilo de um projeto aprovado sem pedir.
- Para usar: `"estilo": "editorial"` no `decupagem.json` (ou `estilo: editorial` no `perfil.md`) e, uma vez por máquina, `seueditor estilo fontes editorial` para baixar as fontes (Instrument Serif e Inter Tight, licença OFL). Sem elas o `compor` para com `fontes-ausentes`.
- No Editorial os blocos mudam sozinhos pelo estilo: o destaque do `gancho-cinetico` e do `enfase-palavra` vira itálico dourado em minúsculas (sem tarja), a legenda vira a `caixa-progressiva` (abaixo) e as entradas ganham desfoque. Você escreve o plano igual; só prefira frases curtas no gancho (a serifa ocupa mais largura).
- O Editorial é mais lento: entradas de 520 ms, cortes mais espaçados (`intervalo_corte_s` 2,5–6) e menos motion seguido. Planeje menos blocos por minuto do que no Creator.
- Tech/Mono: `"estilo": "tech-mono"` e, uma vez por máquina, `seueditor estilo fontes tech-mono` (Space Grotesk, Inter e JetBrains Mono, licença OFL). Os blocos mudam sozinhos: texto grafite, cards brancos com sombra leve, destaque do gancho e da ênfase em tarja laranja com texto branco, legenda `caixa-progressiva` em etiqueta mono de **uma linha** com até 3 palavras.
  - Sobre vídeo escuro, o `compor` liga sozinho a placa clara atrás do gancho, da ênfase e do texto atrás da pessoa (`fundo: "auto"`); não force `"nenhum"` nesses blocos.
  - O ritmo é o do Creator (`intervalo_corte_s` 1,5–4), com entradas curtas (220 ms). A referência troca o gráfico a cada 1 a 2 s com a pessoa fixa: prefira cards, listas e números a punch-ins.
  - O layout padrão do estilo é a tela dividida (`layout_padrao: "dividida-grafico-em-cima"`): enquanto um bloco ocupa a área livre, o `compor` põe a pessoa na metade de baixo (`metade-inferior`), o bloco na metade de cima e a legenda na linha da divisão; sem bloco, o vídeo fica em tela cheia. Para um trecho em tela cheia (gancho, punch-in), use `layout.trechos` no plano (`references/direcao-editorial.md`, seção 9).
- Pop/Cor: `"estilo": "pop-cor"` e, uma vez por máquina, `seueditor estilo fontes pop-cor` (Archivo, licença OFL). Os blocos mudam sozinhos: títulos brancos em grotesca 900 numa placa preta, destaque do gancho e da ênfase em tarja verde-limão com texto preto, cards pretos com número verde-limão e sombra dura, legenda `caixa-progressiva` em etiqueta preta de **uma linha** com até 3 palavras.
  - Diferença para o Creator: o Creator é amarelo, condensado e solto sobre o vídeo; o Pop/Cor é mais gráfico (preto, branco e verde-limão, fonte larga, títulos em placas pretas). Se o usuário quer "energia" sem cara de meme, sugira o Pop/Cor.
  - O verde-limão nunca fica direto sobre parede clara: na legenda ele vai na etiqueta preta, e o destaque é tarja com texto preto. O `compor` liga sempre a placa preta atrás do gancho, da ênfase e do texto atrás da pessoa (`fundo: "auto"`, com `reforco_texto.modo: "sempre"` no estilo); não force `"nenhum"` nesses blocos.
  - O ritmo é o do Creator (`intervalo_corte_s` 1,5–3,5), com entradas de 220 ms que passam um pouco do tamanho e assentam. A fonte é larga: gancho com até 5 ou 6 palavras curtas. No `flash-transicao`, prefira `"tom": "acento"` (banho verde-limão, como na referência).
  - O layout padrão do estilo é o vídeo em janela sobre o fundo claro (`layout_padrao: "janela-fundo-claro"`): enquanto um bloco ocupa a área livre, o `compor` põe a pessoa num cartão com cantos e sombra (`janela`) e o bloco no fundo acima dele; sem bloco, o vídeo fica em tela cheia. Looks de cor por cópia existem na `grade` (`references/direcao-editorial.md`, seção 9); looks por trecho (`pb`, `tinta` vermelha, `flash-cor` salmão) na seção 10.
  - Os rabiscos à mão (`ornamento: "rabisco"`, variável `--ornamento`) chegaram no V04: `circulo-desenhado`, `sublinhado-desenhado`, `seta-desenhada`, `palavra-riscada` e `moldura-tracejada` saem com traço solto que "ferve", e a `rotulo-pilula` ganha riscos no canto. O glitch da referência também: `glitch-rgb` (transição) e `texto-glitch` (palavra). Veja `references/direcao-editorial.md`, seção 5.1.

### Tipos de legenda

A legenda tem três tipos (`camera_e_legenda.legenda.tipo`). Cada estilo tem o seu, mas o tipo é independente do estilo: qualquer vídeo pode usar qualquer um.

| Tipo | Como fica | Padrão em |
| --- | --- | --- |
| `palavra-ativa` | A palavra falada muda de cor (ou ganha tarja) e cresce um pouco; contorno sobre o vídeo. | Dinâmico/Creator |
| `mista` | A palavra falada troca de fonte (no Editorial: serifa itálica dourada no meio da grotesca em caixa alta). Só faz diferença num estilo com fonte mista. | (era o do Editorial antes) |
| `caixa-progressiva` | A frase inteira numa caixa, tudo na mesma fonte; o que ainda vai ser dito fica apagado e acende palavra por palavra. | Editorial (caixa verde com a serifa), Tech/Mono (etiqueta grafite com a mono, uma linha), Pop/Cor (etiqueta preta com texto verde-limão, uma linha) |

- Só neste vídeo: `"legenda": { "tipo": "caixa-progressiva" }` no `decupagem.json`. Para todos os próximos: `aprendizado gravar --secao legenda --chave tipo --valor caixa-progressiva` (frases do usuário em `references/ajustes-e-memoria.md`).

#### Opções da legenda que vêm do estilo (V20)

Os estilos novos ligam estas opções no `estilo.json` (`camera_e_legenda.legenda`); você não precisa pô-las no plano.

| Opção | Valores | O que faz |
| --- | --- | --- |
| `entrada_palavra` | `seca` (padrão), `fantasma`, `acender`, `datilografia`, `led`, `giz`, `tinta`, `brisa` | como cada palavra aparece |
| `disposicao` | `linha` (padrão), `escada`, `pilha` | `escada` alterna a margem das linhas; `pilha` empilha uma linha por vez |
| tipo `composicao` | — | a frase vira composição tipográfica: cada palavra ganha um papel (`ligacao` pequena, `chave` grande e pesada, `emocao` manuscrita, `virada` itálica). O papel é automático; para forçar, `"legenda": { "papeis": [{ "palavra": "nunca", "papel": "virada" }] }` no plano. O QA avisa quando a frase passa de 7 palavras ou a ligação fica ilegível. |
| `ancora` | `safe` (padrão), `peito`, `arco-cabeca`, `topo` | onde a legenda fica: na safe area, na altura do peito, em arco sobre a cabeça ou no alto. Também por vídeo: `"legenda": { "ancora": "peito" }` no plano. (`cenario` ainda não está ligado.) |

#### Texto no cenário

O bloco `texto-no-cenario` escreve uma frase **numa superfície do vídeo** (parede, mesa, quadro), em perspectiva. Parâmetros: `frase`, `cantos` (os 4 cantos da superfície, `"x y"` em % do quadro, na ordem: em cima à esquerda, em cima à direita, embaixo à direita, embaixo à esquerda, ex. `"18 58, 82 58, 96 76, 4 76"`; marque numa `seueditor folha` do trecho), `cor` e `acabamento` (`solido` ou `tinta`). Só use em plano **fixo** (tripé): o `compor` mede se a câmera mexe e, se o cenário derivar mais de 12 px ou os cantos não formarem um quadrilátero convexo, avisa (`plano-cenario-instavel`, `plano-cenario-cantos`) e põe a frase sem perspectiva.

## 3. O que tem num estilo (`estilo.json`)

| Seção | Para que serve | Quem usa |
| --- | --- | --- |
| `tokens` | cores, fontes (`italico` opcional), tamanhos, raios, sombras, espaçamentos, safe area, `textura` (`grade-sutil` no Tech/Mono), `icones` opcional (`linha` ou `pixel`), `ornamento` opcional (`rabisco` no Pop/Cor), `reforco_texto` (tarja atrás dos blocos de texto sobre fundo claro: `cor`, `opacidade`, `modo` opcional `auto` ou `sempre`), `tipografia` opcional (`destaque`: `tarja` ou `italico`, `caixa_destaque`, `contorno_titulo_px`) | blocos (variáveis CSS), legenda, QA |
| `movimento` | easings, durações, mola, punch-in, `desfoque_entrada_px` opcional, `ritmo` (`intervalo_corte_s`, `densidade_motion`, `max_motion_seguido_s`, `densidade`: `calmo` | `padrao` | `intenso`, a meta de eventos visuais por minuto que o plano pode trocar) | blocos, QA de ritmo, você ao planejar |
| `camera_e_legenda` | legenda (fonte, tamanho, caixa, cores, contorno, posição, linhas; opcional: `tipo`, os `*_ativa` da legenda mista e `progressiva`, os tokens da caixa), punch-in, `layout_padrao` opcional e `looks` opcional (looks sugeridos e cores da tinta e do flash, V06) | `compor`, QA |
| `som` | loudness, voz, `musica` (climas, `volume_fala_db`, `volume_pausa_db`, fades), ducking, `sfx` | `mixar` |
| `cortes` | `silencio_min_ms`, `respiro_ms`, retake, tropeços, pausa dramática | `cortes sugerir` |

Os blocos só consomem as variáveis de `$MOTOR/estilos/TOKENS.md` (`--cor-acento`, `--fonte-display`, `--easing-entrada`...). Uma cena de nível 3 usa as mesmas (`references/composicao-hibrida.md`).

Comandos para olhar:

```sh
seueditor estilo listar                                 # estilos disponíveis e quando usar cada um
seueditor estilo fontes editorial                       # baixa as fontes de um estilo (uma vez)
seueditor estilo validar dinamico-creator               # confere um estilo
seueditor estilo css dinamico-creator --perfil "$SE/perfil.md"   # as variáveis CSS com a marca
seueditor perfil validar                                # a marca e as fontes em cache
```

## 4. A marca

- O `perfil.md` troca `tokens.cores` (`acento`, `fundo`, `texto`...), `tokens.fontes` (`display`, `corpo`, `legenda`) e o logo. O ritmo, os movimentos, os cortes e o som continuam os do estilo.
- Fonte nova precisa estar no cache: se o `compor` disser `fontes-ausentes`, rode o `estilo fontes` da `dica`.
- Mudar a marca é com a skill `seueditor-instalar` (`perfil salvar`). Depois, recomponha os projetos abertos (`compor` → `renderizar`) se o usuário quiser a marca nova neles.

## 5. O aprendizado

O `aprendizado.md` guarda gosto, não fatos da marca. As chaves que a máquina aplica e as notas que só você lê estão em `references/ajustes-e-memoria.md`. Regra prática:

- "A música tá alta", "a legenda tá grande", "corta menos", "sem zoom": é **ajuste** de uma chave do estilo, gravado com `seueditor aprendizado gravar ... --chave ...`.
- "Não gosto de texto atrás de mim", "prefiro cards em vez de listas": é **nota**, gravada com `--nota`; você a segue ao escrever os próximos planos.
- "Quero a cor da marca roxa": é **marca**, vai para o `perfil.md` pela skill `seueditor-instalar`.
