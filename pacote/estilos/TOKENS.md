# Tokens do estilo: variáveis CSS e campos lidos pelos scripts

Contrato do `estilo.json` (T02). O schema completo está em `estilo.schema.json`. Estilos-base: `dinamico-creator.json` (v1, D21), `editorial.json` (v2, V02), `tech-mono.json` (v2, V03) e `pop-cor.json` (v2, V15).

Quando sugerir cada estilo-base está no campo `quando_usar` de cada JSON (e na skill, `references/sistema-de-estilos.md`). Em resumo: Dinâmico/Creator para energia alta (humor, desafio, react); Editorial para autoridade e acabamento; Tech/Mono para tecnologia e tutorial com dados ou telas; **Pop/Cor** para criadores, tendências, cultura pop, ferramentas criativas e de IA mostradas com energia, moda de rua, beleza, música e games (tom ousado e visual, público jovem).

Os campos opcionais acrescentados na v2 (`tokens.tipografia`, `movimento.desfoque_entrada_px`, os `*_ativa`, `tipo` e `progressiva` da legenda, `italico` nas fontes e `quando_usar`; no V03, `tokens.icones`, `camera_e_legenda.layout_padrao` e o valor `grade-sutil` de `tokens.textura`; no V15, `tokens.ornamento`, `tokens.reforco_texto.modo` e o valor `janela-fundo-claro` de `layout_padrao`) têm padrão igual ao comportamento do Dinâmico/Creator: um estilo sem eles sai idêntico ao da v1.

`seueditor estilo css <estilo> [--perfil perfil.md]` gera um bloco `:root { ... }` com **todas** as variáveis abaixo, nesta ordem e com estes nomes. Os blocos de motion (T13, T14) e as cenas sob medida consomem só estas variáveis, sempre com fallback (`var(--cor-acento, #FFE14D)`). Um teste confere que cada variável desta tabela sai no CSS e que o CSS não tem variável fora dela.

Com `--perfil`, a marca sobrescreve **só cores, fontes e logo** (`--cor-*`, `--fonte-*`, `--peso-*`, `--marca-*`). Movimento, ritmo, legenda (tamanho, caixa, posição...), som e cortes continuam os do estilo. As variáveis da legenda que apontam para tokens (`var(--cor-acento)`) acompanham a marca sozinhas.

## Variáveis CSS

Unidades: tamanhos em `px` num quadro de 1080×1920; durações em `ms` ou `s`. Variáveis sem unidade (mola, escalas, máximos da legenda) são números para o JS ler com `getComputedStyle(document.documentElement).getPropertyValue('--mola-rigidez')`.

### Cores (`tokens.cores.<nome>` → `--cor-<nome>`, `_` vira `-`)

| Variável | Origem | Uso |
| --- | --- | --- |
| `--cor-fundo` | `tokens.cores.fundo` | Fundo de tela cheia e cards escuros. |
| `--cor-superficie` | `tokens.cores.superficie` | Cards e painéis sobre o fundo. |
| `--cor-texto` | `tokens.cores.texto` | Texto principal; palavra inativa da legenda. |
| `--cor-texto-suave` | `tokens.cores.texto_suave` | Rótulos e texto secundário. |
| `--cor-acento` | `tokens.cores.acento` | Destaque: palavra ativa, números, ênfase. |
| `--cor-acento-2` | `tokens.cores.acento_2` | Segundo destaque (comparação, "depois"). |
| `--cor-sobre-acento` | `tokens.cores.sobre_acento` | Texto sobre fundo de acento. Se a marca muda o acento sem dizer esta cor, ela vira preto ou branco pelo contraste. |
| `--cor-contorno` | `tokens.cores.contorno` | Contorno de texto sobre vídeo. |
| `--cor-sucesso` | `tokens.cores.sucesso` | "Certo", "depois", setas positivas. |
| `--cor-alerta` | `tokens.cores.alerta` | "Errado", "antes", erros. |

Cores extras no estilo ou no perfil (`cor_<nome>`) também saem como `--cor-<nome>`. Os blocos da base não dependem delas; os blocos exclusivos dos estilos de nicho (V21–V30) usam as do seu estilo, sempre com um valor de reserva no código:

- Prontuário: `--cor-grade-ecg`, `--cor-grade-ecg-fina`, `--cor-monitor`, `--cor-monitor-fundo`. Grade do papel de ECG e o monitor da `linha-ecg`.
- Pregão: `--cor-led-apagado`. Pontos apagados dos blocos de LED. (A legenda usava como `progressiva.cor_futura`; na correção visual passou a `texto_suave`, legível sobre a caixa preta.)
- Caderno de Receita: `--cor-manteiga`, `--cor-pauta`, `--cor-margem`. Ilustrações de ingredientes, pauta e margem vermelha do caderno.
- Lousa: `--cor-giz-azul`, `--cor-madeira`. Terceiro giz e a moldura de madeira.
- Planta Baixa: `--cor-azul-blueprint`. Variante blueprint (`estilos/variantes/`).
- Sessão: `--cor-lavanda`, `--cor-legenda`. Formas que respiram e o texto da legenda sobre a caixa translúcida.
- Montador: `--cor-fita`, `--cor-filme`, `--cor-lapis-claro`. A fita crepe (a forma `fita` da `rotulo-pilula` e a fita da `foto-fita`, da `lista-ingredientes` e da `rotulo-bancada`, que sem ela ficam na fita amarela do Caderno), o negativo do painel da legenda e o lápis clareado sobre fundo escuro.

### Fontes (`tokens.fontes.<papel>`)

| Variável | Origem | Uso |
| --- | --- | --- |
| `--fonte-display` | `tokens.fontes.display` | Gancho, títulos, ênfase, números. Valor: `"Família", <fallback>`. |
| `--peso-display-normal` | menor de `tokens.fontes.display.pesos` | |
| `--peso-display-forte` | maior de `tokens.fontes.display.pesos` | |
| `--fonte-corpo` | `tokens.fontes.corpo` | Rótulos, listas, cards, CTA. |
| `--peso-corpo-normal` | menor de `tokens.fontes.corpo.pesos` | |
| `--peso-corpo-forte` | maior de `tokens.fontes.corpo.pesos` | |
| `--fonte-legenda` | `tokens.fontes.legenda` | Legenda palavra-ativa. |
| `--peso-legenda-normal` | menor de `tokens.fontes.legenda.pesos` | |
| `--peso-legenda-forte` | maior de `tokens.fontes.legenda.pesos` | |
| `--fonte-manuscrita` | `tokens.fontes.manuscrita` (opcional, V20; sem ela, a display) | Letra à mão, caligrafia, pincel, giz, assinatura: destaque `manuscrita`, palavra de emoção da legenda `composicao`, anotações. |
| `--peso-manuscrita-normal` | menor peso da manuscrita (ou da reserva) | |
| `--peso-manuscrita-forte` | maior peso da manuscrita (ou da reserva) | |
| `--fonte-numeros` | `tokens.fontes.numeros` (opcional, V20; sem ela, a display) | Números de contadores e cards de número (matriz de pontos, placar, mono). V27: o `card-numero` e os blocos do Placar usam; a legenda também, com `legenda.fonte_numeros: true`. |
| `--peso-numeros-normal` | menor peso | |
| `--peso-numeros-forte` | maior peso | |
| `--fonte-extra` | `tokens.fontes.extra` (opcional, V20; sem ela, o corpo) | Quinta família: condensada da palavra de virada (legenda `composicao`), mono de apoio. |
| `--peso-extra-normal` | menor peso | |
| `--peso-extra-forte` | maior peso | |

### Tamanhos, raios, sombras, espaçamentos e safe area

| Variável | Origem | Uso |
| --- | --- | --- |
| `--tamanho-gancho` | `tokens.tamanhos.gancho` | Título cinético de gancho. |
| `--tamanho-titulo` | `tokens.tamanhos.titulo` | Títulos de card e tela cheia. |
| `--tamanho-destaque` | `tokens.tamanhos.destaque` | Ênfase tipográfica de palavra-chave. |
| `--tamanho-numero` | `tokens.tamanhos.numero` | Card de número com contador. |
| `--tamanho-corpo` | `tokens.tamanhos.corpo` | Texto de lista, card, CTA. |
| `--tamanho-rotulo` | `tokens.tamanhos.rotulo` | Rótulos pequenos, `@`, legendas de card. |
| `--raio-pequeno` | `tokens.raios.pequeno` | Chips, caixa da palavra ativa. |
| `--raio-medio` | `tokens.raios.medio` | Cards. |
| `--raio-grande` | `tokens.raios.grande` | Cards de tela cheia, prints. |
| `--raio-pilula` | `tokens.raios.pilula` | Botões e barras arredondadas. |
| `--sombra-texto` | `tokens.sombras.texto` | `text-shadow` de texto sobre vídeo: curta e nítida (cada camada com desfoque até 4 px e deslocamento até 6 px). Não é ela que dá contraste: o QA mede o texto sem sombra. |
| `--sombra-card` | `tokens.sombras.card` | `box-shadow` de cards: macia mas contida (desfoque até 24 px, opacidade até 0,3). |
| `--sombra-brilho` | `tokens.sombras.brilho` | Brilho do acento (tarja do destaque, card do número): no máximo 8 px de desfoque. Sem brilho, `0 0 0 rgba(0, 0, 0, 0)` (nunca `none`: os blocos somam outras camadas depois dela). |

Correção visual dos 14 estilos: o QA de acabamento (`sombra-estilo`, em `scripts/qa-acabamento.ts`) reprova halo nestes três tokens e em `tipografia.brilho_destaque` (raio até 6 px).
| `--espaco-xs` | `tokens.espacamentos.xs` | |
| `--espaco-sm` | `tokens.espacamentos.sm` | |
| `--espaco-md` | `tokens.espacamentos.md` | |
| `--espaco-lg` | `tokens.espacamentos.lg` | |
| `--espaco-xl` | `tokens.espacamentos.xl` | |
| `--safe-topo` | `tokens.safe_area.topo` | Margem coberta pela interface do app no topo. |
| `--safe-base` | `tokens.safe_area.base` | Faixa inferior (descrição, botões). |
| `--safe-esquerda` | `tokens.safe_area.esquerda` | |
| `--safe-direita` | `tokens.safe_area.direita` | Coluna de botões (curtir, comentar...). |
| `--textura` | `tokens.textura` | `nenhuma`, `grao-sutil`, `grade-sutil` ou, do V20, `prancheta`, `papel-ecg`, `papel-oficio`, `led-escuro`, `papel-pautado`, `piso-emborrachado`, `papel-manteiga`, `quadro-giz` ou `linho` (identificador). `grade-sutil` (Tech/Mono): grade fina sobre o fundo claro, no fundo dos layouts do V05 (`#layout-fundo`, V10) e da colagem. As do V20 pintam também o fundo das cenas em tela cheia (`SeuEditor.cenaCheia`). O desenho de cada uma está em `scripts/texturas.ts` e sai nas três variáveis abaixo. |
| `--textura-fundo` | `tokens.textura` (V20, `scripts/texturas.ts`) | `background-image` da textura (gradientes e grão em SVG com semente fixa); `none` em `nenhuma` e `grao-sutil`. Use junto com `--cor-fundo`, `--textura-tamanho` e `--textura-posicao`. Layout (V05), colagem (V09) e, nas texturas do V20, a cena em tela cheia (`SeuEditor.cenaCheia`) pintam com ela. |
| `--textura-tamanho` | idem | `background-size` de cada camada. |
| `--textura-posicao` | idem | `background-position` de cada camada. |
| `--ornamento` | `tokens.ornamento` (padrão `nenhum`) | `nenhum`, `rabisco` (V04) ou, do V20, `pincel`, `carimbo`, `cota`, `fita-adesiva`, `giz` ou `organico` (identificador). O perfil do traço de cada um (tremor, fervura, espessura, ponta, filtro de tinta/pó) está em `SeuEditor.traco()`; os blocos de traço o aplicam com `SeuEditor.aplicarTraco`. Com `rabisco` (Pop/Cor), os blocos de traço à mão (`circulo-desenhado`, `sublinhado-desenhado`, `seta-desenhada`, `palavra-riscada`, `moldura-tracejada`) desenham o traço mais solto e o fazem "ferver" (troca entre três variações a cada 3 quadros), e a `rotulo-pilula` ganha três riscos no canto. Decisão provisória do V04: até o V15 a variável não saía no CSS. |
| `--faixa-seguranca` | `tokens.faixa_seguranca` (opcional, V20) | `1` liga a faixa zebrada nas bordas das placas (Placar); `0` sem. V27: `SeuEditor.faixaSeguranca(el)` (card-numero e as placas do Placar). |
| `--moldura` | `tokens.moldura` (opcional, V20) | `nenhuma` ou `madeira` (moldura das telas cheias, Lousa). Com `madeira` (V29), `SeuEditor.cenaCheia` e os blocos de giz da Lousa põem a moldura (`SeuEditor.giz.moldura`, cor extra `--cor-madeira`). |
| `--reforco-texto-cor` | `tokens.reforco_texto.cor` (padrão `fundo`) | Tarja translúcida atrás dos blocos de texto sem fundo próprio (ênfase, gancho, texto atrás da pessoa) quando o fundo é claro demais (`fundo: "tarja"`, ou `auto` decidido pelo `compor`). |
| `--reforco-texto-opacidade` | `tokens.reforco_texto.opacidade` (padrão `0.7`) | Opacidade dessa tarja (0,3–0,95). O QA (`contraste-blocos`) usa o mesmo valor. |

### Tipografia dos títulos e do destaque (`tokens.tipografia`, opcional, V02)

| Variável | Origem | Uso |
| --- | --- | --- |
| `--contorno-titulo` | `tokens.tipografia.contorno_titulo_px` (padrão `6`) | Contorno (`--cor-contorno`) das palavras grandes da ênfase. `0px` para serifas finas (Editorial). |
| `--destaque-estilo` | `tokens.tipografia.destaque` (padrão `tarja`) | `tarja`: destaque do gancho numa caixa de acento e marca-texto na ênfase. `italico`: destaque na fonte display em itálico, na cor de acento; na ênfase, um fio de acento sob a palavra e o apoio em itálico. Pede `italico: true` em `tokens.fontes.display`. |
| `--destaque-caixa` | `tokens.tipografia.caixa_destaque` (padrão `alta`) | `text-transform` do texto em itálico do destaque (`uppercase`, `lowercase` ou `none`). |
| `--brilho-destaque` | `tokens.tipografia.brilho_destaque` (opcional, V20) | `text-shadow` do brilho na palavra de destaque, no gancho e na ênfase (núcleo fino + dois halos na cor pedida); `none` sem brilho. O QA mede o contraste no núcleo. |
| `--marca-texto` | `tokens.tipografia.marca_texto` (opcional, V20) | `1`: a tarja do destaque vira marca-texto (borda irregular, passando da esquerda para a direita). |
| `--tarja-inclinacao` | `tokens.tipografia.tarja_inclinacao_graus` (padrão `0deg`, V20) | Inclinação (skew) da tarja do destaque. V27: `SeuEditor.inclinarTarja(el)` (enfase-palavra, gancho-cinetico, gancho-cartaz) e a tarja da palavra ativa da legenda em caixa. |
| `--tracking-titulo` | `tokens.tipografia.tracking_titulo` (padrão `0em`, V20) | Espaçamento entre letras dos títulos. |
| `--textura-texto` | `tokens.tipografia.textura_texto` (padrão `nenhuma`, V20) | `giz`: falhas e grão no preenchimento do texto grande. Ligado no V29: `SeuEditor.caber` aplica o filtro de giz a todo texto ≥ 40 px que ele ajusta (`SeuEditor.texturaTexto`), menos a legenda e o que está marcado com `data-sem-giz`. |

### Movimento

| Variável | Origem | Uso |
| --- | --- | --- |
| `--easing-entrada` | `movimento.easings.entrada` | Entrada de elementos. |
| `--easing-saida` | `movimento.easings.saida` | Saída de elementos. |
| `--easing-enfase` | `movimento.easings.enfase` | Pop/ênfase (com overshoot). |
| `--easing-padrao` | `movimento.easings.padrao` | Movimentos neutros (contador, barra de progresso). |
| `--duracao-entrada` | `movimento.duracoes_ms.entrada` | |
| `--duracao-saida` | `movimento.duracoes_ms.saida` | |
| `--duracao-enfase` | `movimento.duracoes_ms.enfase` | |
| `--duracao-transicao` | `movimento.duracoes_ms.transicao` | Flash/transição seca. |
| `--stagger` | `movimento.duracoes_ms.stagger` | Atraso entre itens ou palavras em sequência. |
| `--permanencia-min` | `movimento.duracoes_ms.permanencia_min` | Tempo mínimo de um elemento na tela. |
| `--mola-rigidez` | `movimento.mola.rigidez` | Física de mola (GSAP/JS). |
| `--mola-amortecimento` | `movimento.mola.amortecimento` | |
| `--mola-massa` | `movimento.mola.massa` | |
| `--mola-overshoot` | `movimento.mola.overshoot` | Fração além do alvo (0.12 = 12%). |
| `--punch-in-escala` | `movimento.punch_in.escala` | Escala máxima do punch-in. |
| `--punch-in-duracao` | `movimento.punch_in.duracao_ms` | `0ms` = punch-in seco, no corte. |
| `--ritmo-intervalo-min` | `movimento.ritmo.intervalo_corte_s[0]` | Faixa-alvo entre mudanças visuais. |
| `--ritmo-intervalo-max` | `movimento.ritmo.intervalo_corte_s[1]` | |
| `--ritmo-max-motion-seguido` | `movimento.ritmo.max_motion_seguido_s` | Motion pesado seguido antes de um respiro. |
| `--densidade-motion` | `movimento.ritmo.densidade_motion` | `baixa`, `media` ou `alta`. |
| `--transicao-padrao` | `movimento.ritmo.transicao_padrao` | `corte-seco`, `flash`, `whip` ou `dissolver`. |
| `--desfoque-entrada` | `movimento.desfoque_entrada_px` (opcional, padrão `0`; V02) | Desfoque com que os textos e cards entram, até ficarem nítidos no fim da entrada (`SeuEditor.entrarDesfocado`). No flash de transição, a imagem embaixo sai com o dobro desse desfoque. `0px` = entradas secas (Dinâmico/Creator). |
| `--punch-in-modo` | `movimento.punch_in.modo` (padrão `seco`, V20) | `seco` (punch-in nos cortes) ou `deriva` (zoom lento e contínuo). |
| `--cortar-na-batida` | `movimento.ritmo.cortar_na_batida` (V20) | `1`: cortes e entradas puxados para a batida da faixa. V27: quem lê é o `mixar` (do estilo, não do CSS): desloca o começo da trilha para a batida (`scripts/batida.ts`). |
| `--respiracao-inspirar` | `movimento.respiracao.inspirar_s` (padrão `0s`, V20) | Relógio das formas em repouso (Sessão): tempo de crescer. `0s` = sem respiração. |
| `--respiracao-expirar` | `movimento.respiracao.expirar_s` (padrão `0s`, V20) | Tempo de voltar. |

### Legenda (`camera_e_legenda.legenda`)

**Tipos de legenda** (`legenda.tipo`, V02). O vídeo pode trocar o tipo no plano (`legenda.tipo` no `decupagem.json`) e o usuário, para todos os vídeos, no aprendizado (`legenda/tipo`); o `compor` grava o tipo efetivo no plano da legenda, que vence `--legenda-tipo`.

| Tipo | Como fica | Tokens próprios |
| --- | --- | --- |
| `palavra-ativa` | A palavra falada muda de cor, ganha tarja ou sublinhado e cresce um pouco; contorno e sombra sobre o vídeo. Padrão do Dinâmico/Creator. | `cor_ativa`, `destaque_ativa`, `fundo_ativa`, `escala_ativa`, `contorno`, `sombra` |
| `mista` | Igual à `palavra-ativa`, mas a palavra falada troca de fonte (ex.: serifa itálica no meio da grotesca). Sem os `*_ativa`, sai igual à `palavra-ativa`. | `fonte_ativa`, `italico_ativa`, `peso_ativa`, `caixa_ativa`, `tamanho_ativa_pct` |
| `caixa-progressiva` | A frase inteira numa caixa (cor de superfície, cantos do estilo), tudo na mesma fonte; as palavras ainda não ditas ficam apagadas e acendem uma a uma. A caixa não muda de tamanho. Padrão do Editorial. | `progressiva.*` (fonte, peso, caixa, tamanho, opacidade das futuras, transição, cor/opacidade/raio/padding da caixa, filete) |

Sem `tipo`, vale `mista` se algum `*_ativa` difere da palavra inativa e `palavra-ativa` se não (estilos da v1). O tamanho (`tamanho_px`, e o ajuste `legenda/tamanho_px` do aprendizado) vale igual nos três tipos: na `caixa-progressiva`, o padding da caixa acompanha a escala.

| Variável | Origem | Uso |
| --- | --- | --- |
| `--legenda-fonte` | `legenda.fonte` | `var(--fonte-<papel>)`. |
| `--legenda-peso` | `legenda.peso` | |
| `--legenda-tamanho` | `legenda.tamanho_px` | |
| `--legenda-caixa` | `legenda.caixa` | Valor de `text-transform`: `uppercase`, `lowercase` ou `none`. |
| `--legenda-cor-ativa` | `legenda.cor_ativa` | `var(--cor-<nome>)` ou hexadecimal. |
| `--legenda-cor-inativa` | `legenda.cor_inativa` | |
| `--legenda-destaque-ativa` | `legenda.destaque_ativa` | `cor`, `caixa` ou `sublinhado`. |
| `--legenda-fundo-ativa` | `legenda.fundo_ativa` | Caixa atrás da palavra ativa (`transparent` se ausente). |
| `--legenda-escala-ativa` | `legenda.escala_ativa` | Escala da palavra ativa. |
| `--legenda-contorno-cor` | `legenda.contorno.cor` | |
| `--legenda-contorno-largura` | `legenda.contorno.largura_px` | `-webkit-text-stroke`/`paint-order`. |
| `--legenda-sombra` | `legenda.sombra` | `var(--sombra-<nome>)` ou `none`. |
| `--legenda-posicao` | `legenda.posicao` | `terco-inferior-safe`, `centro` ou `terco-superior-safe`. |
| `--legenda-linha-base` | `legenda.linha_base_pct` | Centro da legenda, em % da altura a partir do topo. |
| `--legenda-max-palavras` | `legenda.max_palavras_por_linha` | Quebra das linhas (JS). |
| `--legenda-max-linhas` | `legenda.max_linhas` | |
| `--legenda-max-chars` | `legenda.max_chars_por_linha` | |
| `--legenda-tipo` | `legenda.tipo` (padrão: `mista` com fonte mista, senão `palavra-ativa`) | Tipo de legenda do estilo (V02); o `tipo` do plano da legenda vence. |
| `--legenda-mista` | `1` se o tipo do estilo é `mista`, senão `0` | Informativo (V02): o bloco decide pelo tipo. Na `mista`, a palavra ativa troca de fonte e cada palavra reserva a largura das duas formas, para a linha não pular. |
| `--legenda-ativa-fonte` | `legenda.fonte_ativa` (padrão: `legenda.fonte`) | `var(--fonte-<papel>)` da palavra ativa (Editorial: a serifa display). |
| `--legenda-ativa-estilo` | `legenda.italico_ativa` (padrão `false`) | `font-style` da palavra ativa: `italic` ou `normal`. Itálico pede `italico: true` na fonte. |
| `--legenda-ativa-peso` | `legenda.peso_ativa` (padrão: `legenda.peso`) | Peso da palavra ativa (um dos pesos da fonte dela). |
| `--legenda-ativa-caixa` | `legenda.caixa_ativa` (padrão: `legenda.caixa`) | `text-transform` da palavra ativa. |
| `--legenda-ativa-tamanho` | `legenda.tamanho_ativa_pct` / 100 (padrão `1`) | Tamanho da palavra ativa em relação ao resto da linha (compensa o olho pequeno de uma serifa). A altura da linha não muda. |
| `--legenda-opacidade-futura` | `legenda.progressiva.opacidade_futura` (padrão `0.4`) | `caixa-progressiva`: opacidade das palavras ainda não ditas. |
| `--legenda-transicao-palavra` | `legenda.progressiva.transicao_ms` (padrão `140ms`) | `caixa-progressiva`: quanto a palavra leva para acender, a partir do quadro dela. |
| `--legenda-caixa-fonte` | `legenda.progressiva.fonte` (padrão: `legenda.fonte`) | `caixa-progressiva`: `var(--fonte-<papel>)` de todas as palavras (Editorial: a serifa display). |
| `--legenda-caixa-peso` | `legenda.progressiva.peso` (padrão: `legenda.peso`) | |
| `--legenda-caixa-caixa` | `legenda.progressiva.caixa` (padrão: `legenda.caixa`) | `text-transform` do texto na caixa. |
| `--legenda-caixa-tamanho` | `legenda.progressiva.tamanho_pct` / 100 (padrão `1`) | Multiplica `--legenda-tamanho` (uma serifa pede letra maior). O plano da legenda já usa esse tamanho. |
| `--legenda-caixa-cor` | `legenda.progressiva.fundo` (padrão `superficie`) | Cor da caixa atrás da frase. O QA mede o contraste do texto contra ela. |
| `--legenda-caixa-opacidade` | `legenda.progressiva.opacidade_fundo` (padrão `0.9`) | Opacidade da caixa (abaixo de 1, o vídeo aparece de leve através dela). |
| `--legenda-caixa-raio` | `legenda.progressiva.raio` (padrão `medio`) | `var(--raio-<nome>)` dos cantos da caixa. |
| `--legenda-caixa-padding-x` | `legenda.progressiva.padding_x_px` (padrão: 42% de `tamanho_px`) | Folga lateral entre o texto e a caixa, no tamanho do estilo (o plano da legenda leva o valor já na escala do ajuste do usuário). |
| `--legenda-caixa-padding-y` | `legenda.progressiva.padding_y_px` (padrão: 20% de `tamanho_px`) | Folga em cima e embaixo. |
| `--legenda-caixa-filete` | `legenda.progressiva.filete` (opcional) | Linha fina por dentro da caixa, a 55% de opacidade (`color-mix`); `transparent` sem filete. |
| `--legenda-caixa-filete-lado` | `legenda.progressiva.filete_lado` (padrão `todo`, V20) | `todo` (o filete contorna a caixa por dentro) ou `esquerda` (barra vertical na borda esquerda). |
| `--legenda-entrada` | `legenda.entrada_palavra` (padrão `seca`, V20) | Como cada palavra aparece: `seca`, `fantasma`, `acender`, `datilografia`, `led`, `giz`, `tinta` ou `brisa` (veja a seção da legenda). |
| `--legenda-disposicao` | `legenda.disposicao` (padrão `linha`, V20) | `linha`, `escada` ou `pilha`. |
| `--legenda-ancora` | `legenda.ancora` (padrão `safe`, V20) | `safe`, `peito`, `arco-cabeca`, `cenario` ou `topo`; o plano da legenda vence por trecho. |

### Marca (`perfil.md`)

| Variável | Origem | Uso |
| --- | --- | --- |
| `--marca-nome` | `nome` do perfil | String CSS (`content: var(--marca-nome)`); `""` sem perfil. |
| `--marca-arroba` | `arroba` do perfil | String CSS, ex.: `"@anasouza"`; `""` sem perfil. |
| `--marca-logo` | `logo` do perfil | `url("file:///.../logo.png")`, ou `none` sem logo ou com o arquivo ausente. |

## Campos lidos direto do JSON (sem variável CSS)

Os scripts leem estes campos com `carregarEstilo()` / `aplicarMarca()` de `scripts/estilo.ts`:

| Campo | Quem usa |
| --- | --- |
| `cortes.silencio_min_ms`, `cortes.respiro_ms`, `cortes.manter_ultima_tentativa`, `cortes.remover_tropecos`, `cortes.preservar_pausa_dramatica`, `cortes.pausa_dramatica_max_ms` | T08 (cortes, D14). |
| `camera_e_legenda.punch_in.*` (`ativo`, `nos_cortes`, `alternar`, `centro`), `camera_e_legenda.respeitar_safe_area`, `camera_e_legenda.evitar_rosto` | T14/T15 (punch-in e composição). |
| `som.loudness` (`alvo_lufs` -14, `pico_dbtp` -1, D20), `som.voz`, `som.musica` (volumes em dB relativos à voz), `som.ducking`, `som.sfx` | T17 (áudio). |
| `movimento.ritmo`, `movimento.personalidade` | Agente, no plano editorial. |
| `quando_usar` (opcional) | `estilo listar`: assunto, tom e público para o agente sugerir o estilo. |
| `tokens.icones` (opcional, V03; padrão `linha`) | Interfaces recriadas e cenas gráficas (V08, V10): ícones de `linha` (contorno fino) ou `pixel`. Nenhum bloco da v1 desenha ícones. |
| `camera_e_legenda.layout_padrao` (opcional, V03; padrão `tela-cheia`) | Agente e compor do V05: `dividida-grafico-em-cima` (cena gráfica na metade de cima, rosto na de baixo; padrão do Tech/Mono) ou `janela-fundo-claro` (o vídeo encolhe numa janela sobre o `fundo` claro do estilo; padrão do Pop/Cor, V15). O `compor` (V05) usa `metade-inferior` ou `janela` só onde um bloco ocupa a área livre; no resto, tela cheia. O `layout` do plano vence. |
| `camera_e_legenda.looks` (opcional, V06) | Agente e `compor`: `sugeridos` (looks que combinam com o estilo; o agente prefere estes) e `cor_tinta`/`cor_flash` (nome em `tokens.cores` ou hex) para os looks `tinta` e `flash-cor`. Sem o objeto: tinta #C8372D e flash #FF7A59. Não sai variável CSS. |
| `tokens.reforco_texto.modo` (opcional, V15; padrão `auto`) | `compor` (e a vitrine): `auto` liga a tarja de reforço só quando mede pouco contraste no fundo; `sempre` liga em todo bloco de texto com `fundo: "auto"` (Pop/Cor: placa preta atrás dos títulos brancos, também sobre parede clara). Um `fundo` explícito no plano vence. Não sai variável CSS. |
| `tokens.ornamento` (opcional, V15; padrão `nenhum`) | Blocos de rabiscos e pílulas (V04): `rabisco` liga os traços à mão (setas, círculos, sublinhados) no acento como ornamento. Não sai variável CSS; nenhum bloco da v1 desenha ornamentos. |
| `tokens.fontes.<papel>.min_px` (opcional, V25) | QA (`fonte-minima-familia`): o menor tamanho na tela (px em 1080×1920) em que a família fica legível (Doto pede 64). |
| `camera_e_legenda.legenda.saida_ms` (opcional, V22) | Plano da legenda (`saidaMs`): a frase inteira sai num fade desta duração. Ausente ou 0: some seca. |
| `camera_e_legenda.legenda.numeros_destaque`, `setas_mercado`, `progressiva.cor_futura` (opcionais, V25) | Plano da legenda (`mercado`): números na fonte `numeros` na cor de acento, setas ▲/▼ nas palavras de alta e queda (`scripts/mercado.ts`) e a cor das palavras ainda não ditas. |
| `camera_e_legenda.legenda.composicao.emocao.linha_propria` (opcional, V21) | Legenda `composicao`: a palavra de emoção fica sozinha na linha dela. |
| `camera_e_legenda.moldura_janela` (opcional, V24) | `compor` e colagem: `cartao` (padrão) ou `grampo` (foto presa por grampo no layout `janela`). |
| `gravacao.broll_por_frase` (opcional, V22) | `tomadas --estilo` e densidade: um plano de B-roll de história por frase do roteiro. |
| `tokens.fontes.<papel>.italico` (opcional) | `estilo fontes`: baixa também as faces itálicas dos pesos (eixo `ital` do Google Fonts). Se a família não tiver itálico (ex.: a display da marca), fica só a normal e o manifesto registra `semItalico`. |

## Fontes em cache

`seueditor estilo fontes <estilo> [--perfil perfil.md]` baixa do Google Fonts (só `fonts.googleapis.com/css2` e `fonts.gstatic.com`) os `.woff2` das famílias e pesos do estilo (com a marca aplicada), subconjuntos `latin` e `latin-ext`, para `<.motor>/cache/fontes/` (em dev, `$SEUEDITOR_MOTOR/cache/fontes/`):

```
cache/fontes/manifesto.json     { versao, origem, subconjuntos, familias: { "<Família>": { licenca, licencaUrl, pesos, italico?, semItalico?, faces: [{ peso, estilo, subconjunto, unicodeRange, arquivo, url, bytes, sha256 }], baixadoEm } } }
cache/fontes/<familia-slug>/<arquivo>.woff2
```

É idempotente (o que já está no cache não é baixado de novo). Depois disso, `estilo css` inclui um `@font-face` por face em cache (`font-display: block`, `src: url("file:///...")`, ou o prefixo de `--url-fontes`). Como o cache fica na `.motor`, uma atualização do pacote pode apagá-lo; basta rodar `estilo fontes` de novo.
