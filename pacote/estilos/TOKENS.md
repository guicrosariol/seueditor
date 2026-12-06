# Tokens do estilo: variáveis CSS e campos lidos pelos scripts

Contrato do `estilo.json` (T02). O schema completo está em `estilo.schema.json`; o estilo-base da v1 é `dinamico-creator.json` (D21).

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

Cores extras no estilo ou no perfil (`cor_<nome>`) também saem como `--cor-<nome>`, mas nenhum bloco depende delas.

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
| `--sombra-texto` | `tokens.sombras.texto` | `text-shadow` de texto sobre vídeo. |
| `--sombra-card` | `tokens.sombras.card` | `box-shadow` de cards. |
| `--sombra-brilho` | `tokens.sombras.brilho` | Brilho do acento. |
| `--espaco-xs` | `tokens.espacamentos.xs` | |
| `--espaco-sm` | `tokens.espacamentos.sm` | |
| `--espaco-md` | `tokens.espacamentos.md` | |
| `--espaco-lg` | `tokens.espacamentos.lg` | |
| `--espaco-xl` | `tokens.espacamentos.xl` | |
| `--safe-topo` | `tokens.safe_area.topo` | Margem coberta pela interface do app no topo. |
| `--safe-base` | `tokens.safe_area.base` | Faixa inferior (descrição, botões). |
| `--safe-esquerda` | `tokens.safe_area.esquerda` | |
| `--safe-direita` | `tokens.safe_area.direita` | Coluna de botões (curtir, comentar...). |
| `--textura` | `tokens.textura` | `nenhuma` ou `grao-sutil` (identificador). |
| `--reforco-texto-cor` | `tokens.reforco_texto.cor` (padrão `fundo`) | Tarja translúcida atrás dos blocos de texto sem fundo próprio (ênfase, gancho, texto atrás da pessoa) quando o fundo é claro demais (`fundo: "tarja"`, ou `auto` decidido pelo `compor`). |
| `--reforco-texto-opacidade` | `tokens.reforco_texto.opacidade` (padrão `0.7`) | Opacidade dessa tarja (0,3–0,95). O QA (`contraste-blocos`) usa o mesmo valor. |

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

### Legenda palavra-ativa (`camera_e_legenda.legenda`)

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

## Fontes em cache

`seueditor estilo fontes <estilo> [--perfil perfil.md]` baixa do Google Fonts (só `fonts.googleapis.com/css2` e `fonts.gstatic.com`) os `.woff2` das famílias e pesos do estilo (com a marca aplicada), subconjuntos `latin` e `latin-ext`, para `<.motor>/cache/fontes/` (em dev, `$SEUEDITOR_MOTOR/cache/fontes/`):

```
cache/fontes/manifesto.json     { versao, origem, subconjuntos, familias: { "<Família>": { licenca, licencaUrl, pesos, faces: [{ peso, subconjunto, unicodeRange, arquivo, url, bytes, sha256 }], baixadoEm } } }
cache/fontes/<familia-slug>/<arquivo>.woff2
```

É idempotente (o que já está no cache não é baixado de novo). Depois disso, `estilo css` inclui um `@font-face` por face em cache (`font-display: block`, `src: url("file:///...")`, ou o prefixo de `--url-fontes`). Como o cache fica na `.motor`, uma atualização do pacote pode apagá-lo; basta rodar `estilo fontes` de novo.
