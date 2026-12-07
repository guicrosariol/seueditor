# Sistema de estilos: estilo, marca e aprendizado

Um **estilo** não é um template: é um conjunto de regras (cores e fontes de base, física do movimento, ritmo, legenda, som e cortes) que todos os blocos leem. Trocar o estilo, ou a marca, muda todos os blocos de uma vez, sem mexer neles.

## 1. De onde vem cada valor

Quatro camadas, da mais fraca para a mais forte:

| Camada | Arquivo | O que pode mudar |
| --- | --- | --- |
| Estilo-base | `$MOTOR/estilos/<id>.json` (`dinamico-creator`, `editorial`, `tech-mono`, `pop-cor`) | Tudo. Nunca edite: é substituído a cada atualização. |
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

### Afinidade bloco × estilo (V11)

Cada estilo tem um caráter, e nem todo bloco combina com ele (regra do dono: "alguns motions não combinavam com o estilo"). O catálogo diz, em `estilos` de cada bloco, com quais estilos ele combina; sem o campo, o bloco combina com os quatro.

| Estilo | Caráter | Fora dele |
| --- | --- | --- |
| `editorial` | sóbrio, serifa, entrada com desfoque | glitch (`glitch-rgb`, `texto-glitch`), `texto-neon`, `texto-espalhado`, `rasgo-papel`, `titulo-impacto`, `clones-pessoa`, `scanlines`, `hud-rastreamento`, `contorno-pessoa` |
| `tech-mono` | seco, grade, mono | `texto-neon`, glitch colorido (`glitch-rgb`, `texto-glitch`), `texto-espalhado`, `rasgo-papel`, `titulo-impacto`, `clones-pessoa`, `grao-filme` |
| `pop-cor` e `dinamico-creator` | barulhentos | aceitam todos (o `texto-neon` só existe nesses dois) |

O `compor` recusa um bloco fora da afinidade do estilo do plano. Para usar mesmo assim, ponha `"forcar_estilo": true` no evento **com uma `nota`** que diga por quê (o `compor` aceita e avisa `bloco-forcado-no-estilo`). Prefira trocar o bloco: no Editorial, a ênfase vira `enfase-palavra` ou `frase-desfoque`; no Tech/Mono, `gancho-cartaz`, `card-numero` ou uma interface do V08.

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
