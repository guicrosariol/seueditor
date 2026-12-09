# Contrato dos blocos de motion

Contrato da v1 (T03; planejamento, seção 4; D16, D18, D22). Vale para os 13 blocos curados (T13, T14) e para as cenas sob medida que o agente escreve (nível 3). Duas partes:

1. **Catálogo** (`catalogo.json`): o que o bloco declara para o agente escolher sem abrir o código.
2. **Runtime**: como o bloco, dentro da composição do HyperFrames, recebe estilo, parâmetros, tempo, rosto e máscara, e como reporta as caixas que ocupa para o QA de colisão.

Arquivos desta pasta (no ZIP: `.motor/motion/`):

| Arquivo | O que é |
| --- | --- |
| `catalogo.json` | Catálogo de verdade: a legenda palavra-ativa (T13, D22 bloco 1), os 9 blocos base do T14 (blocos 2 a 10) e os 3 blocos com rastreamento do T15 (blocos 11 a 13). |
| `catalogo.exemplo.json` | Catálogo de **exemplo** (`exemplo: true`), com o bloco `exemplo-destaque`. Nunca entra numa edição. |
| `catalogo.schema.json` | JSON Schema do catálogo, lido por `scripts/esquema.ts`. |
| `seueditor-bloco.js` | Ajudante de runtime (`window.SeuEditor`): tokens, parâmetros, rosto, plano da legenda, zonas, qualidade do rastreamento, suavização, coleta das caixas de QA e avisos dos blocos. |
| `exemplo/bloco.html` | Bloco mínimo que segue este contrato. |
| `blocos/legenda-palavra-ativa/bloco.html` | Legenda palavra-ativa (T13): desenha o plano de `scripts/legenda.ts` (seção 2.12). Ferramenta de render e medida: `ferramentas/legenda/legenda.ts`. |
| `blocos/<id>/bloco.html` | Cada bloco curado (T14): `gancho-cinetico`, `enfase-palavra`, `card-numero`, `lista-progressiva`, `antes-depois`, `punch-in-olhos`, `flash-transicao`, `barra-progresso`, `cta-arroba`. Vitrine para revisão visual: `ferramentas/vitrine/vitrine.ts`. |
| `blocos/<id>/bloco.html` (T15) | Blocos com rastreamento (seção 2.13): `texto-atras-pessoa` (máscara), `callout-rosto` e `spotlight-rosto` (rosto). Renders e medidas: `ferramentas/blocos-rastreamento/blocos-rastreamento.ts`. |

Validação: `seueditor catalogo validar motion [arquivo] [--json]`. Sem arquivo, valida o `catalogo.json` do pacote. Erro `catalogo-invalido` (saída 1) com `dados.problemas[] = { caminho, codigo, mensagem }`.

---

## 1. Catálogo

```jsonc
{
  "$schema": "./catalogo.schema.json",
  "versao": 1,
  "exemplo": true,                       // só em catálogos de exemplo
  "blocos": [
    {
      "id": "exemplo-destaque",          // slug único
      "nome": "Destaque de palavra (exemplo)",
      "funcao": "enfase_palavra",
      "camada": "sobreposto",
      "formatos": ["9:16"],
      "duracao_recomendada_s": [0.8, 2.0],
      "zona_padrao": "terco-superior",
      "descricao": "Cartão na cor de acento com uma palavra-chave...",
      "quando_usar": "No instante em que a palavra-chave é falada, sem cobrir o rosto.",
      "parametros": {
        "texto":  { "tipo": "string", "rotulo": "Palavra", "obrigatorio": true,  "max_chars": 12, "exemplo": "DINHEIRO" },
        "rotulo": { "tipo": "string", "rotulo": "Rótulo",  "obrigatorio": false, "max_chars": 28, "padrao": "", "exemplo": "o que ninguém conta" }
      },
      "sfx": [
        { "t": 0.0,  "familia": "whoosh-curto", "ganho_db": -16 },
        { "t": 0.3,  "familia": "pop-seco",     "ganho_db": -14 },
        { "t": 0.16, "familia": "whoosh-curto", "ganho_db": -20, "ancora": "fim" }
      ],
      "usa_rastreamento": null,
      "tokens_consumidos": ["--cor-acento", "--fonte-display", "..."],
      "caminho": "exemplo",
      "origem": { "tipo": "proprio", "item": null, "licenca": "LicenseRef-SeuEditor" }
    }
  ]
}
```

O exemplo completo e válido está em `catalogo.exemplo.json`.

### Campos do bloco

| Campo | Obrigatório | Descrição |
| --- | --- | --- |
| `id` | sim | Slug único no catálogo (`card-numero`). |
| `nome` | sim | Nome em PT-BR. |
| `funcao` | sim | Função narrativa (vocabulário abaixo). |
| `camada` | sim | `sobreposto` (fundo transparente sobre o vídeo), `tela_cheia` (cobre 100% do quadro, B-roll gráfico) ou `camera` (transforma o vídeo: punch-in, zoom). |
| `formatos` | sim | `9:16`, `16:9`, `1:1`. Na v1 inclui sempre `9:16` (D21). |
| `duracao_recomendada_s` | sim | `[min, max]` em segundos, `0 < min ≤ max ≤ 60`. |
| `zona_padrao` | sim | Zona do quadro onde o bloco nasce (vocabulário abaixo). O compositor pode trocar pela variável `zona`. |
| `descricao` | sim | O que o bloco mostra e como se move. |
| `quando_usar` | não | Dica curta do momento narrativo. |
| `parametros` | sim | Objeto `{ <id>: parâmetro }` (pode ser `{}`). Ids em `snake_case`. |
| `sfx` | sim | Picos de movimento para o mixer (pode ser `[]`). |
| `estilos` | não | Só nos 12 efeitos de caráter forte (glitch, neon, scanlines...): os estilos em que o bloco cabe. Sem o campo, o bloco entra em todos (o estilo é acabamento). Fora da lista, o `compor` recusa o bloco, a menos que o evento traga `"forcar_estilo": true` e uma `nota`. |
| `estilo_origem` | não | O estilo para o qual o bloco foi desenhado (a assinatura dele). Não restringe: o bloco entra em qualquer estilo com o acabamento do estilo ativo; no estilo de origem conta para o teto de assinatura do QA (`assinatura-excesso`, 1 a cada 30 s). |
| `lateral` | não | `true` nos blocos laterais por natureza (callout, seta, cursor, menu lateral, HUD...): usam a safe assimétrica (`SeuEditor.zona(nome, t, { lateral: true })`) e ficam fora da regra `desequilibrio-horizontal` do QA, que exige o conjunto no centro do quadro. |
| `usa_rastreamento` | sim | `"rosto"` (lê o `rosto.json`), `"mascara"` (texto atrás da pessoa) ou `null`. |
| `tokens_consumidos` | sim | Variáveis CSS do estilo que o bloco usa, todas de `estilos/TOKENS.md`. |
| `caminho` | sim | Pasta do bloco, relativa ao catálogo (`blocos/card-numero`). Tem de ter `bloco.html`. |
| `origem` | sim | `{ tipo, item, versao, url, licenca, adaptacoes }`: `tipo` é `hyperframes-registry` (adaptado de um item do registry; `item` obrigatório, `licenca` do item, ex.: `Apache-2.0`) ou `proprio`. |
| `exemplo` | não | `true` num bloco de exemplo. |

### Parâmetro

| Campo | Descrição |
| --- | --- |
| `tipo` | `string`, `string_list`, `number`, `boolean`, `color` (`#RRGGBB`), `enum`. |
| `obrigatorio` | `true` ou `false`. Opcional exige `padrao`. |
| `max_chars` | Obrigatório em `string` e `string_list` (limite por item). Conta caracteres Unicode. |
| `max_itens` | Obrigatório em `string_list`. |
| `min`, `max` | Limites de `number`. |
| `opcoes` | Obrigatório em `enum`. |
| `padrao` | Valor quando o parâmetro não é informado. |
| `exemplo` | Obrigatório. Do mesmo tipo e dentro dos limites (é conferido). |
| `rotulo`, `descricao` | Texto em PT-BR para o agente e para o painel do HyperFrames. |

No catálogo, `string_list` é uma lista JSON (`["Primeiro", "Segundo"]`); no HyperFrames, que não tem tipo lista, ela vai como `string` com **um item por linha** (`"Primeiro\nSegundo"`), e o bloco a lê com `SeuEditor.lista()`.

### SFX do bloco

`{ t, familia, ganho_db, ancora? }`: `t` em segundos a partir do início do bloco (ou do fim, com `"ancora": "fim"`), `familia` do vocabulário abaixo, `ganho_db` de −40 a 0 relativo ao `som.sfx.volume_db` do estilo. O mixer (T17) alinha o `pico_s` do SFX escolhido (catálogo de som) a esse instante. `t` não pode passar de `duracao_recomendada_s[1]`.

### Vocabulários controlados

**Funções** (`funcao`): `gancho`, `enfase_palavra`, `numero_dado`, `lista_passos`, `comparacao`, `prova_social`, `ui_mockup`, `broll_grafico`, `transicao`, `overlay_ambiente`, `cta` (seção 4 do planejamento), mais `legenda` (bloco 1 da D22) e `enquadramento` (punch-in/zoom, bloco 7).

| Bloco da D22 | `funcao` | `camada` | `usa_rastreamento` |
| --- | --- | --- | --- |
| 1. Legenda palavra-ativa | `legenda` | `sobreposto` | `null` |
| 2. Título cinético de gancho | `gancho` | `sobreposto` | `null` |
| 3. Ênfase tipográfica | `enfase_palavra` | `sobreposto` | `null` |
| 4. Card de número | `numero_dado` | `sobreposto` | `null` |
| 5. Lista progressiva | `lista_passos` | `sobreposto` | `null` |
| 6. Antes/depois | `comparacao` | `sobreposto` ou `tela_cheia` | `null` |
| 7. Punch-in nos olhos | `enquadramento` | `camera` | `rosto` |
| 8. Transição com flash | `transicao` | `tela_cheia` | `null` |
| 9. Barra de progresso | `overlay_ambiente` | `sobreposto` | `null` |
| 10. CTA com @ e logo | `cta` | `sobreposto` | `null` |
| 11. Texto atrás da pessoa | `gancho` ou `enfase_palavra` | `sobreposto` | `mascara` |
| 12. Callout ancorado ao rosto | `enfase_palavra` | `sobreposto` | `rosto` |
| 13. Spotlight que segue o rosto | `overlay_ambiente` | `sobreposto` | `rosto` |

**Zonas 9:16** (`zona_padrao`, variável `zona`): `terco-superior`, `centro`, `terco-inferior`, `acima-da-legenda`, `ancorado-rosto`, `tela-cheia`. Geometria na seção 2.8.

**Famílias de SFX** (iguais no catálogo de som e em `estilo.som.sfx.familias`): `pop-seco`, `whoosh-curto`, `whoosh-longo`, `impacto-grave`, `tick-sutil`, `click-ui`, `swoosh-texto`, `riser`, `glitch`, `flash-estalo`, `ding-positivo`, `erro-seco` e, no V12, `tecla-ui`, `envio-ui`, `notificacao`, `papel` e `camera`. Família que o estilo não usa toca a mais próxima que ele usa (`scripts/sfx-denso.ts`). O Dinâmico/Creator usa `pop-seco`, `whoosh-curto`, `impacto-grave`, `tick-sutil`, (V08) `click-ui` e (V12) as cinco de UI e colagem.

### Regras conferidas em código (`scripts/catalogo.ts`)

- Ids únicos; `formatos` inclui `9:16`; `min ≤ max` em `duracao_recomendada_s`.
- `sfx[].t ≤ duracao_recomendada_s[1]`.
- Cada item de `tokens_consumidos` existe em `estilos/TOKENS.md`.
- Camada `tela_cheia` ou `camera` → `zona_padrao: "tela-cheia"`; zona `ancorado-rosto` → `usa_rastreamento: "rosto"`.
- `origem.tipo: "hyperframes-registry"` → `origem.item` preenchido.
- Parâmetros: nome em `snake_case`, fora dos reservados (`duracao_s`, `inicio_s`, `zona`) e sem colidir com uma variável do estilo (`--stagger`, `--textura`); `max_chars`/`max_itens`/`opcoes` conforme o tipo; opcional com `padrao`; `exemplo` e `padrao` dentro dos limites.
- Pasta do bloco: `<caminho>/bloco.html` existe; a raiz tem `data-composition-id="__BLOCO__"`; `data-composition-variables` declara exatamente os parâmetros do catálogo mais os reservados; toda `var(--x)` do HTML está em `tokens_consumidos`, é um parâmetro, ou é local do bloco (começa com `--_`).

---

## 2. Runtime

O bloco é uma **sub-composição do HyperFrames**: um arquivo `bloco.html` com tudo dentro de `<template>` (estilo, marcação e script). O HyperFrames renderiza posicionando uma timeline pausada quadro a quadro, então tudo o que aparece é função do tempo.

### 2.1 Montagem na composição (T15)

O compositor copia a pasta do bloco para o projeto, troca **toda** ocorrência de `__BLOCO__` pelo id da instância (ex.: `destaque-03`; único na composição) e monta um host no `index.html`:

```html
<!-- index.html (raiz 1080×1920): estilo e ajudante antes das cenas -->
<link rel="stylesheet" href="assets/estilo.css">          <!-- seueditor estilo css <estilo> --perfil ... -->
<script src="assets/gsap.min.js"></script>
<script src="assets/seueditor-bloco.js"></script>
<script type="application/json" id="seueditor-rosto">{ ...rosto da edição (2.5)... }</script>

<div id="destaque-03" data-composition-id="destaque-03"
     data-composition-src="blocos/destaque-03/bloco.html"
     class="clip" style="z-index: 30" data-start="12.40" data-duration="1.60" data-track-index="2"
     data-width="1080" data-height="1920"
     data-variable-values='{"duracao_s":1.6,"inicio_s":12.4,"zona":"terco-superior","texto":"DINHEIRO","rotulo":""}'></div>
```

- Host, raiz da cena e chave da timeline usam o mesmo id (regra do HyperFrames). Por isso o bloco nunca escreve o próprio id: usa `__BLOCO__` e prefixa com ele todo `id` interno (`__BLOCO__-cartao`).
- A raiz do bloco tem `data-seueditor-bloco="<id do catálogo>"`, para o QA saber de que bloco veio cada caixa.
- Ordem de pintura: `z-index` (o `data-track-index` é só a faixa do Studio). O host **precisa** de `z-index` maior que o do vídeo base: sem ele, o bloco fica escondido atrás do `<video>` no render (T05).

### 2.2 CSS variables do estilo

O `index.html` inclui o `:root { ... }` gerado por `seueditor estilo css`. O bloco usa **só** as variáveis de `estilos/TOKENS.md`, declaradas em `tokens_consumidos`, **sempre com fallback** igual ao valor do Dinâmico/Creator:

```css
background: var(--cor-acento, #FFE14D);
font-family: var(--fonte-display, "Anton", sans-serif);   /* reserva: só a família e uma genérica (sem fontes do sistema: T05) */
font-size: var(--tamanho-destaque, 168px);
```

No JS, pelo ajudante (o valor do estilo, ou o fallback):

```js
SeuEditor.token('--cor-acento', '#FFE14D')        // "#FFE14D"
SeuEditor.numero('--mola-rigidez', 420)           // 420 (ignora a unidade)
SeuEditor.segundos('--duracao-entrada', 0.26)     // "260ms" → 0.26
SeuEditor.easing('--easing-entrada')              // função de easing para o GSAP a partir do cubic-bezier
```

Nada de cor, fonte ou duração escrita à mão fora do fallback: é isso que faz o bloco mudar com o estilo e com a marca do `perfil.md`. Variáveis locais do bloco começam com `--_` (`--_progresso`).

### 2.3 Parâmetros

- Declarados na raiz do bloco em `data-composition-variables` (lista `{ id, type, label, default }` do HyperFrames; `string_list` vira `type: "string"`). A lista tem os parâmetros do catálogo **e** as três variáveis reservadas, que o compositor sempre preenche:

  | Variável | Tipo | Valor |
  | --- | --- | --- |
  | `duracao_s` | number | Duração da instância (= `data-duration` do host). |
  | `inicio_s` | number | Início da instância na composição (= `data-start` do host). Serve para consultar o rosto. |
  | `zona` | enum | Zona escolhida (padrão: `zona_padrao`). |

- Os valores de cada instância vêm no host, em `data-variable-values` (objeto JSON). O bloco os lê uma vez, na inicialização, chamando `getVariables()` **no próprio script**: `const v = SeuEditor.variaveis(raiz, window.__hyperframes.getVariables())`. Só ali o HyperFrames devolve os valores daquela montagem (padrões declarados + `data-variable-values` do host); no `seueditor-bloco.js`, que roda no escopo da página, `getVariables()` devolve as variáveis da raiz. Confirmado no T05 (`docs/spikes/hyperframes.md`).
- O compositor confere os limites (`max_chars`, `max_itens`, `min`/`max`, `opcoes`) antes de montar; o bloco ainda deve caber sem quebrar (ex.: reduzir a fonte até caber na zona).

### 2.4 Tempo

- O bloco cria **uma** timeline GSAP pausada e a registra no fim do script: `window.__timelines["__BLOCO__"] = tl`.
- Tempo **local**: `0` = `data-start` do host; o bloco termina em `duracao_s`. Use posições absolutas (`tl.fromTo(el, de, para, 0.3)`) e `fromTo` (nunca `from`), e deixe o estado final um quadro antes do fim (`duracao_s - 1/30`).
- **Instantes no quadro (T14):** todo evento que tem SFX acontece num múltiplo de 1/30 s (0,40; 0,80; 1,20...), e o elemento aparece **seco** nesse instante (`tl.set(el, { opacity: 1 }, t)` e depois o `fromTo` de transformação), para que o quadro do pico já mostre o evento e o anterior não. `sfx[].t` é esse mesmo instante.
- **Adianto do host (T14, para o T15):** o compositor monta o host com `data-start` = início do quadro **menos 0,5 ms** e `data-duration` + 0,5 ms (ex.: quadro 492 → `data-start="16.3995"`). O HyperFrames posiciona a cena em `quadro/30` e, pela conta em ponto flutuante, o tempo local do 1º quadro pode sair −1e−15: sem o adianto, o evento em `t = 0` (e um em qualquer instante exato) às vezes só aparece no quadro seguinte (visto na vitrine: o punch-in do quadro 492 só entrava no 493).
- Os instantes de pico (`sfx[].t`) são os da timeline: se a animação muda, o catálogo muda junto.
- Regras do HyperFrames: sem `Date.now()`, `Math.random()` sem semente, `setTimeout`/`requestAnimationFrame`, rede (`fetch`) ou `repeat: -1`; não anime `display`/`visibility` de um `.clip`; não ponha `transform` no CSS de um elemento que o GSAP transforma; sem `play()`/`pause()` em mídia.
- Para consultar o rosto no tempo local `tl`: `SeuEditor.rostoEm(inicio_s + tl)`. Para ler o tempo atual dentro de uma animação, use `onUpdate` da própria timeline (`tl.time()`).

### 2.5 `rosto.json` (produzido pelo T09; formato da v1)

MediaPipe Face Landmarker (malha de 478 pontos) no Chrome headless do motor, a cada 3 quadros (10 amostras/s em 30 fps), com lacunas curtas interpoladas e suavização One Euro bidirecional (D18). Um arquivo por clipe, em `projetos/<p>/rastreamento/clipe-NN.rosto.json`, no tempo do clipe normalizado. Gerado por `seueditor rastrear` (detalhes e medições em `scripts/LEIAME.md`, T09):

```jsonc
{
  "versao": 1,
  "clipe": "clipe-01",
  "quadro": { "largura": 1080, "altura": 1920 },
  "duracao_s": 67.633,                 // quadros / fps
  "fps": 30, "quadros": 2029,          // do clipe normalizado
  "amostragem_hz": 10,
  "modelo": { "rosto": "face_landmarker", "mascara": "selfie_segmenter", "detector": "blaze_face_short_range",
              "tasksVision": "1.2.3", "delegate": "CPU" },
  "suavizacao": { "metodo": "one-euro-bidirecional",
                  "parametros": { "minCutoff": 0.6, "beta": 6, "dCutoff": 1, "escalaAngulos": 100 }, "maxLacuna_s": 0.5 },
  "zonas": { "margens": { ... } },     // margens usadas nas zonas (abaixo)
  "mascara": { "arquivo": "clipe-01.mascara.mp4", "fps": 30, "largura": 1080, "altura": 1920 },   // null sem máscara
  "resumo": { "amostras": 677, "detectadas": 676, "interpoladas": 0, "fracaoComRosto": 0.999,
              "uniaoZonaRosto": { "x", "y", "w", "h" }, "caixaMediana": { "x", "y", "w", "h" } },
  "amostras": [
    {
      "t": 0.0,                        // segundos = quadro / fps (quadros 0, 3, 6...)
      "detectado": true,               // false: sem rosto (confianca, caixa, olhos, pontos, rotacao e zonas vêm null)
      "confianca": 0.97,               // score do detector BlazeFace; null se só a malha seguiu o rosto
      "interpolado": false,            // true: lacuna de até 0,5 s preenchida entre duas detecções
      "caixa": { "x": 0.31, "y": 0.22, "w": 0.38, "h": 0.24 },   // caixa da malha: do meio da testa ao queixo, sem cabelo
      "olhos": {
        "esquerdo": { "x": 0.42, "y": 0.31 },   // esquerdo NA IMAGEM (menor x); centro do contorno do olho
        "direito":  { "x": 0.58, "y": 0.31 },
        "centro":   { "x": 0.50, "y": 0.31 }    // alvo do punch-in (D18)
      },
      "pontos": {
        "nariz": { "x": 0.50, "y": 0.36 },      // ponta do nariz
        "boca":  { "x": 0.50, "y": 0.41 },      // meio dos lábios
        "queixo":{ "x": 0.50, "y": 0.46 },
        "testa": { "x": 0.50, "y": 0.24 }       // topo da malha (meio da testa)
      },
      "rotacao": { "yaw": -4.0, "pitch": 2.5, "roll": 1.0 },      // graus, convenção abaixo
      "zonas": {                                 // zonas proibidas para legenda e gráficos (T13, T15, T18); cada uma null se cair toda fora do quadro
        "rosto": { "x", "y", "w", "h" },         // caixa expandida: +18% de w nos lados, +40% de h em cima (cabelo), +12% embaixo
        "olhos": { "x", "y", "w", "h" },         // olhos e sobrancelhas, com folga
        "boca":  { "x", "y", "w", "h" }
      },
      "pessoa": { "caixa": { "x": 0.12, "y": 0.18, "w": 0.76, "h": 0.82 } }  // da máscara no mesmo quadro (pixels ≥ 0,5); null sem pessoa ou sem máscara
    }
  ]
}
```

- Todas as coordenadas são **normalizadas 0–1** no quadro do vídeo normalizado (multiplique por 1080 e 1920 para px). `y` cresce para baixo. Caixas (`caixa`, `pessoa.caixa`, `zonas.*`, `resumo.*`) ficam **dentro do quadro**: os dois cantos são presos a [0, 1] e arredondados a 4 casas, então `x, y ≥ 0` e `x + w, y + h ≤ 1`. Quando o rosto encosta na borda, a zona é cortada; se uma zona cai **toda** fora do quadro (ex.: a boca abaixo da borda de baixo), ela vem `null`, e uma zona não nula sempre tem área (`w, h > 0`). Pontos (`olhos`, `pontos`) não são cortados e podem sair um pouco do quadro. `validarRosto`/`lerRosto` conferem exatamente essas regras.
- Amostras em ordem crescente de `t`, com passo de 0,1 s, cobrindo o clipe todo (a última é a do último múltiplo de 3 quadros).
- `pessoa` não depende do rosto: vem preenchida mesmo com `detectado: false`.
- **Rotação** (imagem não espelhada; conferida no corpus contra a posição do nariz e a linha dos olhos, correlação ≥ 0,92): `yaw > 0` rosto virado para a direita da imagem; `pitch > 0` rosto virado para cima; `roll > 0` cabeça inclinada no sentido horário na imagem. É aproximada (matriz de transformação facial do MediaPipe).
- **Consulta no tempo**: `rostoEm(rosto, t)` / `amostraEm(rosto, t)` em `scripts/rastreamento.ts` (Node, T15/T16) e `SeuEditor.rostoEm(t)` no bloco: interpolação linear entre as duas amostras vizinhas; se só uma delas tem rosto, vale a mais próxima; fora do intervalo, a amostra da ponta. Leitura com validação: `lerRosto(arquivo)` (erro `rosto-invalido`); `validarRosto(dados)` lista os problemas.

**Rosto da edição.** O bloco nunca lê o arquivo por clipe. O compositor (T15) junta os clipes, aplica os cortes (tempo da composição) e as transformações de câmera (punch-in/zoom: coordenadas **na tela**, depois da transformação) e injeta o resultado no `index.html`, no mesmo formato, com `"clipe": null` e `"origem": [{ "clipe", "inicio_s", "fim_s", "deslocamento_s" }]`, dentro de `<script type="application/json" id="seueditor-rosto">` (o HyperFrames não deixa usar rede). Nos trechos de B-roll ou tela cheia sem a pessoa, as amostras vêm com `detectado: false`.

`SeuEditor.rostoEm(t)` devolve a amostra interpolada no instante `t` da composição, ou `null` sem rosto.

### 2.6 Máscara da pessoa (T09; montagem na edição: T15)

- **T09**, por clipe: `projetos/<p>/rastreamento/clipe-NN.mascara.mp4`, matte em tons de cinza (branco = pessoa, preto = fundo; luma = alfa), 1080×1920, 30 fps CFR, **os mesmos quadros** do `normalizados/clipe-NN.mp4` (contagem conferida no corpus), H.264 `yuv420p` faixa cheia (`color_range=pc`; o ffprobe mostra `yuvj420p`), sem áudio. MediaPipe Selfie Segmenter em **todos os quadros** (30 fps, sem interpolação no tempo: coube no tempo), com média temporal [1, 2, 1]/4 centrada, desfoque leve, limiar suave (confiança 0,35 → 0, 0,65 → 1, rampa linear) aplicado depois de ampliar e borda com `gblur` sigma 1,5. Para ler como alfa no ffmpeg: `scale=in_range=full:out_range=full,format=gray` e `alphamerge`.
- **T15**, para a edição: aplica os mesmos cortes e transformações de câmera e gera `assets/pessoa.webm`: o vídeo editado com a matte como canal alfa (VP9 `yuva420p`), o **recorte da pessoa** alinhado à composição.
- Um bloco com `usa_rastreamento: "mascara"` desenha só o que fica **atrás** da pessoa. O compositor monta logo acima dele (`z-index` maior), no mesmo intervalo, o recorte:

  ```html
  <video id="destaque-03-pessoa" class="clip" src="assets/pessoa.webm" muted
         data-start="12.40" data-duration="1.60" data-media-start="12.40" style="z-index: 31"></video>
  ```

- Validado no T05: o render do HyperFrames 0.10.15 preserva o alfa de um WebM VP9 `yuva420p` (inclusive alfa parcial) sobre o vídeo base; os quadros do WebM saem como PNG. O plano B (sequência PNG RGBA desenhada num `<canvas>`) fica só como reserva.

### 2.7 Caixas de QA (para o T18)

O QA de colisão precisa saber, em cada quadro, que retângulos cada bloco ocupa, para comparar com o rosto, a legenda e a safe area.

- O bloco marca com `data-qa-caixa="<papel>"` cada elemento que **não pode** colidir: o cartão, o título, o card de número. `papel` é livre e curto (`card`, `texto`, `grafico`, `logo`, `legenda`). Elementos decorativos (brilho, vinheta, partículas) ficam sem marca.
- Bloco `tela_cheia`: marca a raiz com `data-qa-caixa="tela-cheia"` (cobrir tudo é intencional). Bloco `camera`: não marca nada (a câmera não ocupa área; o efeito dela já está no rosto da edição).
- **Texto sem fundo próprio** (título, palavra ou frase desenhados direto sobre o vídeo, como no `gancho-cinetico`, na `enfase-palavra` e no `texto-atras-pessoa`): o elemento do texto também leva `data-qa-fundo="<opacidade>"`, a opacidade do véu escuro (`--reforco-texto-cor`) que fica atrás dele (`0` sem véu). Com isso o QA mede o contraste do texto com o vídeo sob a caixa (regra `contraste-blocos`, a mesma métrica do `contraste-legenda`) e `SeuEditor.qa.caixas(t)` devolve também `fundo` (essa opacidade) e `cor` (a `color` calculada do elemento: num elemento sem texto próprio, como a placa de reforço, declare no CSS a cor do texto que fica sobre ela). Blocos com fundo próprio (cards, listas, CTA, callout) não marcam.
- **Ornamento de canto** (regra `desequilibrio-horizontal`, V11): decoração fora do eixo de propósito (os riscos à mão da `rotulo-pilula`) leva `data-qa-ornamento`; o QA não a conta no centro do conteúdo.
- **Texto dentro de um card** (regra `texto-na-borda` do QA, T24): o elemento com fundo próprio que contém texto leva `data-qa-card`. Valor vazio: a folga exigida vem do `padding` calculado do elemento; ou `"x y"` em px, a folga declarada nos lados e em cima/embaixo (placas posicionadas por JS, sem padding no CSS). O texto medido é o dos nós de texto dentro do card e o dos elementos com `data-qa-card-de="<id do card>"` (texto irmão da placa, como no gancho e na ênfase com tarja). `SeuEditor.qa.bordas(t)` devolve, para cada card visível, `{ t, bloco, instancia, papel, card, texto, padding }` (px do quadro), medidos **na diagramação**: as transformações de animação do bloco (a batida com sobra, os deslizes de entrada) são neutralizadas durante a medida. Na horizontal, o texto é a tinta (retângulos de `Range`); na vertical, a caixa do elemento de bloco que tem o texto (a caixa de linha de uma fonte display passa da letra); texto direto no card (pílula, botão) usa a área de conteúdo do card na vertical. O QA mede todo quadro (o card de número entra com cada valor da contagem) e reprova se, em algum lado, a folga ficar abaixo de `LIMIARES_QA.textoNaBordaFracaoPadding` (50%) do padding, com 1 px de tolerância. Marcados: `card-numero`, `lista-progressiva`, `antes-depois` (os dois cards), `cta-arroba` (o card e o botão), `callout-rosto` (a pílula), com `fundo: "tarja"`, a placa do `gancho-cinetico` e da `enfase-palavra` e, no tipo `caixa-progressiva`, a caixa de cada frase da legenda.
- **Etapas de um bloco** (regra `etapa-invisivel` do QA): o bloco que revela partes em etapas (ex.: `planta-desenhando`) marca cada elemento-alvo de uma etapa com `data-qa-etapa="<t>"` (segundos desde o início do bloco, já no quadro) e `data-qa-etapa-acao="<ação>"` (ex.: `titulo`, `rotulo`, `acender`, `demolir`, `nova`, `piso`, `luz`, `cota`; etapa sem alvo, como `remover`, não marca nada). O QA mede cada alvo no quadro de início do bloco + t + 0,6 s (no máximo o último quadro do bloco) e reprova se a opacidade efetiva for ≤ 0,05, a área for zero ou a caixa sair do quadro 1080×1920 ou do `[data-qa-card]` mais próximo que o contém (2 px de tolerância). Lembre: no preview, no render e na página do QA, o clipe que não começa em 0 está escondido (`display: none`, área zero) quando o script do bloco roda; meça o tamanho no quadro, não ao montar (ou use as medidas fixas do quadro 1080×1920).
- Conteúdo desenhado em `<canvas>`/SVG, que o `getBoundingClientRect` não mede, se declara em JS: `window.__seueditorCaixas = window.__seueditorCaixas || {}; window.__seueditorCaixas["__BLOCO__"] = (t) => [{ papel, x, y, w, h }]` (t da composição, px do quadro).
- **Coleta** (T18, no Chrome headless, quadro a quadro): posicionar a composição no instante `t` e chamar `SeuEditor.qa.caixas(t)`, que devolve

  ```jsonc
  [{ "t": 12.5, "bloco": "exemplo-destaque", "instancia": "destaque-03", "papel": "card",
     "x": 120.0, "y": 410.5, "w": 840.0, "h": 260.0, "opacidade": 0.82 }]
  ```

  em px do quadro 1080×1920, medindo cada `[data-qa-caixa]` com `getBoundingClientRect()` relativo à raiz da composição (já com transformações do GSAP), ignorando o que tem opacidade efetiva < 0,05, `display: none`, `visibility: hidden` ou área zero, mais as caixas declaradas em `__seueditorCaixas`.

### 2.8 Zonas do quadro 9:16

Calculadas a partir dos tokens do estilo por `SeuEditor.zona(nome, t, opcoes)`. Área útil = quadro menos a safe area (`--safe-topo`, `--safe-base`, `--safe-esquerda`, `--safe-direita`). **Faixa horizontal simétrica (V11, provisório):** a safe é assimétrica (64 à esquerda, 150 à direita), e um bloco centrado nela ficaria 43 px à esquerda do centro do quadro. Então as zonas usam margem = max(`--safe-esquerda`, `--safe-direita`) dos dois lados (x de 150 a 930, centro em 540), o mesmo para a área livre dos layouts, as cenas, a colagem e a legenda (`SeuEditor.faixaHorizontal()`, `scripts/faixa.ts`). Os blocos `lateral` pedem `SeuEditor.zona(nome, t, { lateral: true })`, com a safe assimétrica. Valores do Dinâmico/Creator (px, 1080×1920):

| Zona | Definição | Dinâmico/Creator (x, y, w, h) |
| --- | --- | --- |
| `tela-cheia` | Quadro inteiro. | 0, 0, 1080, 1920 |
| `terco-superior` | 1º terço da altura útil. | 150, 240, 780, 413 (lateral: 64, 240, 866, 413) |
| `centro` | 2º terço. | 150, 653, 780, 413 |
| `terco-inferior` | 3º terço. Disputa espaço com a legenda: só com a legenda em outra posição. | 150, 1067, 780, 413 |
| `acima-da-legenda` | Faixa de ¼ da altura útil que termina `--espaco-md` acima da legenda (`--legenda-linha-base`, `--legenda-max-linhas` × `--legenda-tamanho` × 1,1). | 150, 871, 780, 310 |
| `ancorado-rosto` | Caixa do rosto no instante `t` (o bloco se posiciona em relação a ela, sem cobri-la). | varia; `null` sem rosto |
| `area-livre` | Área livre do layout do vídeo no instante `t` (2.14). Posta pelo compositor; sem layout, vale o `terco-superior`. | varia |

### 2.9 Camada `camera` (punch-in, zoom)

Um bloco de camada `camera` não desenha nada: transforma os vídeos da pessoa.

- O compositor marca com `data-seueditor-camera` **cada** `<video>` da pessoa (um por trecho da edição). O bloco pega a lista com `SeuEditor.camera()` (procurada no documento da página: dentro do script do bloco, o HyperFrames restringe `document` à cena do bloco) e anima `scale`, `x` e `y` com `transformOrigin: "0px 0px"`. Validado no render do HyperFrames 0.10.15 (T14): o `<video>` com transformação sai ampliado.
- A transformação começa no 1º quadro do bloco e volta a 1 em `t = duracao_s` (o primeiro quadro depois do bloco); o último quadro do bloco ainda está ampliado, para não piscar antes do corte.
- A imagem ampliada cobre sempre o quadro (`x` em `[1080(1−s), 0]`, `y` em `[1920(1−s), 0]`).
- O host de um bloco `camera` não precisa de `z-index` alto (não há nada para pintar).
- O rosto da edição (2.5) já deve vir com as coordenadas **na tela** depois do punch-in: é o compositor quem refaz as zonas com a transformação, não o bloco.

- **Layout do vídeo (V05, 2.14):** com o vídeo fora da tela cheia, o compositor não monta o punch-in (aviso `camera-fora-da-tela-cheia`): a câmera transforma o `<video>`, e o layout, o embrulho dele.

### 2.10 Ajudantes de layout

- `SeuEditor.caber(el, largura, altura, min, aoAjustar)`: reduz a fonte de `el` de 2 em 2 px até o texto caber em largura × altura (altura 0 = sem limite), sem passar de `min`. Roda na montagem e de novo quando a fonte do elemento termina de carregar (a medida depende dela). `aoAjustar(el)` roda depois de cada ajuste (ex.: fixar a largura do número do contador no valor final).
- Os blocos do T14 cabem com os textos **no limite** de `max_chars` em todas as zonas permitidas (conferido em `testes/blocos.test.ts`). Os do T15 também (conferido em `testes/blocos-rastreamento.test.ts`).
- `SeuEditor.desfoque()` e `SeuEditor.entrarDesfocado(tl, alvos, t, duracao, ease)` (V02): o desfoque de entrada do estilo (`--desfoque-entrada`) e o tween `filter: blur(px) → blur(0px)` que o aplica junto da entrada. Com 0 px (Dinâmico/Creator) não acrescenta nada à timeline; use nas entradas de texto e cards para o bloco seguir o estilo sem saber qual é.
- Destaque e legenda por estilo (V02): com `--destaque-estilo: italico` o destaque do `gancho-cinetico` e do `enfase-palavra` é a fonte display em itálico na cor de acento (caixa de `--destaque-caixa`), sem tarja; o tipo de legenda (`tipo` do plano da legenda ou `--legenda-tipo`) escolhe entre `palavra-ativa`, `mista` (a palavra ativa usa `--legenda-ativa-*`) e `caixa-progressiva` (a frase numa caixa `--legenda-caixa-*`, as palavras futuras com `--legenda-opacidade-futura`). Os blocos leem esses tokens; o padrão é o comportamento do Dinâmico/Creator.
- `SeuEditor.pessoa(instancia)`: recortes da pessoa montados para a instância. `SeuEditor.avaliarRastreamento`, `SeuEditor.trajetoria` e `SeuEditor.suavizar`: seção 2.13.

### 2.11 Checklist de um bloco

- [ ] `bloco.html` com tudo dentro de `<template>`; raiz `id` e `data-composition-id` = `__BLOCO__`, `data-seueditor-bloco` = id do catálogo, `data-width="1080" data-height="1920"`, `position: absolute; inset: 0`.
- [ ] `data-composition-variables` com os parâmetros do catálogo + `duracao_s`, `inicio_s`, `zona`.
- [ ] Só variáveis de `TOKENS.md`, com fallback, listadas em `tokens_consumidos`.
- [ ] Uma timeline pausada em tempo local, registrada em `window.__timelines["__BLOCO__"]`; sem relógio, acaso, timers ou rede.
- [ ] `sfx[].t` batem com os picos da timeline, num múltiplo de 1/30 s e menores que `duracao_recomendada_s[0]`.
- [ ] Elementos que não podem colidir com `data-qa-caixa`.
- [ ] Nenhum seletor composto na raiz (`#__BLOCO__.x`, `#__BLOCO__[x]`): o render do HyperFrames ignora; use uma filha.
- [ ] `seueditor catalogo validar motion` sem problemas.

### 2.12 Legenda palavra-ativa (T13)

A legenda é um bloco como os outros (sub-composição própria, host com `z-index` acima dos blocos, ex.: 40), mas **não recebe o texto por parâmetro**: o compositor gera o plano no Node e o injeta no `index.html`, como o rosto da edição:

```html
<script type="application/json" id="seueditor-legenda">{ ...planejarLegenda(...)... }</script>
<div id="legenda" data-composition-id="legenda" data-composition-src="blocos/legenda/bloco.html" class="clip" style="z-index: 40"
     data-start="0" data-duration="57.5667" data-track-index="4" data-width="1080" data-height="1920"
     data-variable-values='{"duracao_s":57.5667,"inicio_s":0,"zona":"terco-inferior"}'></div>
```

- **Plano** (`scripts/legenda.ts`, puro e determinístico): `planejarLegenda({ palavras, duracaoS, config: configDoEstilo(estilo), zonasEm, blocos, quebras })`. Redistribui as palavras de duração zero do whisper, agrupa em frases (`--legenda-max-chars`, `--legenda-max-palavras`, `--legenda-max-linhas`; quebra na pontuação final, na vírgula, em pausa > 0,45 s e na troca de clipe; `R$` fica com o número; palavra com mais de 22 caracteres vira frase própria, partida em linhas), dá a cada palavra o quadro em que ela fica ativa (estritamente crescente) e escolhe a faixa de cada frase: a linha-base do estilo (`terco-inferior-safe`) se estiver livre; senão, a posição mais próxima que não cruza a safe area, a boca e os olhos (`rosto.json`, quadro a quadro) nem os `blocos` ativos, preferindo não cobrir a zona do rosto e sem ficar pulando entre frases seguidas (escolha conjunta, programação dinâmica).
- **Bloco**: lê o plano com `SeuEditor.legenda()` e mostra as frases do intervalo `[inicio_s, inicio_s + duracao_s)` (a legenda pode ser dividida em instâncias de até 60 s). Cada evento do quadro `q` entra em `q/30 − 0,5 ms` do tempo local (o mesmo adianto do T14, sem mexer no `data-start`); o do 1º quadro da instância é aplicado na montagem. A palavra ativa troca seca, com a cor (ou caixa, ou sublinhado: `--legenda-destaque-ativa`) e a escala do estilo. Contraste: contorno, sombra e halo escuro. No tipo `caixa-progressiva` (V02, `tipo` no plano), a frase fica numa caixa com o padding da folga do plano (`tipografia.folgaX/folgaY`), as palavras não ditas com opacidade baixa e cada uma acende em `--legenda-transicao-palavra` a partir do quadro dela; a caixa (`data-qa-card`) não muda de tamanho.
- **QA**: cada frase visível tem uma caixa `data-qa-caixa="legenda"`, sempre dentro da faixa planejada (`frases[].caixa`). A variável `zona` existe só pelo contrato: a posição vem do plano.

### 2.13 Blocos com rastreamento e fallback seguro (T15)

Os blocos 11 a 13 (`usa_rastreamento` `"mascara"` ou `"rosto"`) só funcionam com rastreamento bom. Com rastreamento ruim, o bloco **não quebra a edição**: cai numa versão segura e **registra um aviso**.

**Critério** (o mesmo no Node e no bloco). `avaliarTrecho(rosto, inicio, fim, usa)` em `scripts/rastreamento.ts` e `SeuEditor.avaliarRastreamento(inicio, duracao, usa)` no ajudante, com os mesmos limiares (`LIMIARES_RASTREAMENTO`, conferidos em `testes/blocos-rastreamento.test.ts`). Olham as amostras do rosto da edição dentro de `[inicio, fim]` e devolvem `{ ok, codigo, mensagem, medidas }`. O `codigo` é o primeiro critério que falhar, nesta ordem:

| `codigo` | Falha quando |
| --- | --- |
| `rastreamento-ausente` | Não há rosto da edição (`#seueditor-rosto` vazio ou sem amostras). |
| `rosto-ausente` | Menos de 90% das amostras têm rosto (`detectado`). |
| `confianca-baixa` | Menos de 80% das amostras são confiáveis: detectadas, não interpoladas e com `confianca ≥ 0,6`. |
| `rastreamento-instavel` | O centro dos olhos anda mais de 150 px por 0,1 s entre amostras vizinhas. É uma velocidade, para valer com uma amostra por quadro, e não conta entre dois trechos de `origem` (corte da edição). |
| `mascara-ausente` | Só para `"mascara"`: `rosto.mascara` é `null` ou menos de 90% das amostras têm `pessoa`. No bloco, também quando o recorte da pessoa não foi montado. |
| `sem-espaco` | Só no `texto-atras-pessoa`: não cabe o título acima da cabeça, nem na fonte mínima de 90 px. |

Os limiares foram calibrados no corpus. Os trechos dos renders nos dois iPhones e no WhatsApp passam. O clipe-01 de 0,5 s a 2,5 s falha com `confianca-baixa`: lá, o celular balança e a mão cobre o rosto, a confiança cai para 0,505 e há saltos de até 275 px.

**Fallback de cada bloco:**

| Bloco | Fallback (`aviso.fallback`) |
| --- | --- |
| `texto-atras-pessoa` | `sem-mascara`: esconde o recorte da pessoa (`opacity: 0`) e põe o título **na frente**, no topo da zona (`zona`, padrão `terco-superior`), com o escurecimento mais leve. |
| `callout-rosto` | `desligado`: não desenha nada e não tem caixa de QA. |
| `spotlight-rosto` | `vinheta-fixa`: uma vinheta parada, centrada no terço de cima, com 80% da força. |

**Como o aviso chega.** O bloco decide **na montagem**, antes do primeiro quadro, de forma determinística. O texto atrás da pessoa refaz a decisão quando a fonte carrega, e o aviso mais recente é o que vale. O aviso fica registrado de três formas:

1. **`SeuEditor.qa.avisos()`**: devolve `[{ instancia, bloco, codigo, mensagem, fallback, medidas }]`, com um aviso por instância. O QA (T18) lê depois de carregar a página e as fontes, junto com `qa.caixas(t)`.
2. **`data-seueditor-fallback="<codigo>"`** na raiz do bloco.
3. **Console:** `console.warn('[seueditor] aviso <instância> (<bloco>): <codigo> · <mensagem>')`, que aparece no log do render do HyperFrames como `[Browser:WARN]`. Ele se repete uma vez por worker do render.

O montador (T16) **não precisa renderizar para saber**. Ele chama `avaliarTrecho()` com o rosto da edição e o intervalo do bloco antes de montar. Com `ok: false`, pode escolher outro bloco ou outro trecho. Se montar mesmo assim, devolve no envelope da CLI o aviso `{ codigo: "bloco-sem-rastreamento", mensagem, detalhes: { instancia, bloco, motivo: codigo, medidas } }`. O bloco chega à mesma conclusão no render (o teste confere que os dois concordam).

**Alvo do callout (T24).** O `callout-rosto` tem o parâmetro opcional `alvo`: `cabeca` (padrão, o comportamento anterior: a ponta da linha na borda da elipse da zona do rosto, na direção do rótulo), `testa` (70% de `pontos.testa` e 30% de `olhos.centro`, para não pousar no cabelo), `olhos` (`olhos.centro`) ou `boca` (`pontos.boca`). O ponto é amostrado por quadro com `SeuEditor.trajetoria` e suavizado com o mesmo σ da cabeça; a escolha do lado do rótulo não muda. A raiz ganha `data-seueditor-alvo` quando o alvo não é a cabeça.

**Suavização.** `SeuEditor.trajetoria(inicio, dur, alvo, sigmaS)` amostra `alvo(rosto)` em cada quadro, usando o rosto interpolado. Os buracos sem rosto ficam com o vizinho mais próximo. Depois, `SeuEditor.suavizar` aplica uma gaussiana **centrada**, sem atraso, porque o bloco conhece o trecho inteiro na montagem. Como os pesos são convexos, uma série presa à safe zone continua dentro dela. O callout usa σ = 0,2 s e o spotlight, σ = 0,3 s. Os dois aplicam a posição com um `tl.set` por quadro, no mesmo padrão do punch-in.

**Medida de tremor.** O callout e o spotlight expõem a série por quadro em `window.__seueditorTrajetorias[instância]()`, usada pela ferramenta e pelos testes.

**Montagem do texto atrás da pessoa (para o T16):**

- `assets/pessoa.webm`: o vídeo editado com a máscara do T09 como alfa (seção 2.6). Ele precisa dos mesmos cortes e do mesmo tempo do vídeo base. Referência: `gerarPessoa()` em `ferramentas/vitrine/montagem.ts`, com `-ss` igual nos dois vídeos, a máscara em faixa cheia, `alphamerge` e VP9 `yuva420p` com CRF 12. Para ler o alfa de volta no ffmpeg, use `-c:v libvpx-vp9` antes do `-i`, porque o decodificador nativo descarta o alfa.
- O recorte é um `<video class="clip">` com `data-seueditor-pessoa="<instância>"`, no **mesmo intervalo** do host, com o `data-media-start` que alinha o recorte ao vídeo base e `z-index` = host + 1. Se houver um bloco de câmera no mesmo intervalo, ele também leva `data-seueditor-camera`.
- O bloco desenha o escurecimento da parede e o título. Nada que precise ficar na frente da pessoa pode estar num bloco de máscara. A legenda e o callout ficam acima do recorte (`z-index` maior).
- O rosto da edição tem `mascara` não nulo quando há recorte e `pessoa` em cada amostra.
- O `z-index` usado nos renders do T15 vai do fundo para a frente: vídeo base 1, spotlight 20, texto atrás da pessoa 30, recorte 31, callout 35 e legenda 40.

### 2.14 Layout do vídeo (V05)

O vídeo da pessoa vira um elemento do quadro. O plano escolhe o layout por trecho (`decupagem.json` → `layout`: `padrao` e `trechos[]`); fora dos trechos, vale o `layout.padrao` do plano no vídeo todo, se o agente o pôs. Sem `layout.padrao`, o `camera_e_legenda.layout_padrao` do estilo (`dividida-grafico-em-cima` → `metade-inferior`; `janela-fundo-claro` → `janela`) só vale **onde um bloco ocupa a área livre** (`trechosDoEstilo`): do início do bloco, menos a transição, até o fim dele; blocos com buraco menor que 1,5 s viram um trecho só, uma sobra de tela cheia menor que 1,5 s até o começo, o fim ou um trecho do plano é engolida, e um pedaço menor que 1 s é estendido ou fica em tela cheia. No resto, tela cheia, para nunca sobrar metade ou fundo vazio. Ocupam a área livre os blocos sobrepostos de zona fixa e os extras `sobreposto`; não ocupam: câmera, tela cheia, `ancorado-rosto` (callout), os de máscara (`texto-atras-pessoa`) e a `barra-progresso` (`ocupaAreaLivre`, em `scripts/composicao.ts`). Os trechos do plano vencem. Geometria e regras em `scripts/layout.ts` (puro).

| Layout | Vídeo (px, 1080×1920) | Área livre (`area-livre`) | Legenda prefere |
| --- | --- | --- | --- |
| `tela-cheia` | o quadro todo (v1) | — | a linha do estilo |
| `metade-inferior` | 0, 960, 1080, 960 | da safe de cima até a divisão menos meia legenda e `--espaco-md` | a divisão (50%) |
| `metade-superior` | 0, 0, 1080, 960 | da divisão mais meia legenda e `--espaco-md` até a safe de baixo | a divisão (50%) |
| `janela` | cartão 3:4 centrado, topo abaixo do terço superior útil, `--raio-grande` e `--sombra-card` | da safe de cima até o topo da janela | a linha do estilo |
| `grade` | 2 (empilhadas), 3 (uma em cima, duas embaixo) ou 4 (2×2) células com vão de 12 px e `--raio-pequeno`; `looks` e `rotulos` por cópia | — (os blocos ficam por cima) | a divisão (50%) |
| `pip` | 360×480 no canto de baixo à esquerda, zoom até 1,5 no rosto, z-index 34 (acima de prints, B-rolls, cenas e cards) | da safe de cima até o topo do PIP | a linha do estilo |

- **Recorte (enquadramento):** cada cópia mostra um recorte do quadro original com a proporção da sua caixa, posto para conter a cabeça (zona `rosto`, com o cabelo) de **todas** as amostras do trecho, com 6% de folga em cima. A fração de amostras com a cabeça inteira vai para o plano (`enquadramento`); abaixo de 95% o compor avisa (`layout-rosto-cortado`) e o QA reprova (`layout-enquadramento`).
- **Transição:** `animada` (padrão) desliza caixa e recorte do estado anterior para o novo em ~1,5 × `--duracao-entrada` (0,3 a 0,6 s, até 40% do trecho), com `--easing-padrao`; o 1º quadro do trecho já se move. Cópias que nascem saem da cópia 1 anterior; as que somem voltam para a cópia 1 nova. `seca` troca no corte.
- **Marcação:** cada cópia é um `<div class="layout-v">` (a cópia 1 também leva `layout-v-0`, junto com os recortes da pessoa) com `clip-path: inset(... round r)` e, pelo GSAP da raiz, `x`, `y`, `scale` (origem 0 0), `display`, `filter` (look) e `z-index`, em `tl.set` no quadro 0 (`immediateRender`) e em cada quadro de troca e transição (meio milissegundo antes, como a legenda). Nada de `transform` no CSS (o lint do HyperFrames recusa). O `<video>` fica dentro do embrulho: o punch-in continua transformando o vídeo. Atrás: `#layout-fundo` (`--cor-fundo`, com a grade da `--textura: grade-sutil`) e um `#layout-cartaoN` com a sombra de cada cópia. No `metade-inferior` com `cartao` (V19, aberto pela explicação contínua), a cópia vira um card: 40 px de margem nos lados, embaixo e abaixo da divisão, cantos `--raio-grande` e o cartão com sombra; a linha-base da legenda desce para a borda de cima do card e a área livre vai até ela. Rótulos da grade: `.clip.layout-rotulo` com `data-qa-caixa="rotulo-layout"` e `data-qa-card`.
- **Decodificação única:** as cópias da grade são `<video>` com o mesmo `src`, `data-start`, `data-duration` e `data-media-start` do vídeo base; o HyperFrames extrai os quadros uma vez só (o lint avisa `duplicate_media_discovery_risk`, esperado).
- **Plano injetado:** `<script type="application/json" id="seueditor-layout">` com o plano (`PlanoLayout`: segmentos, estados, transições, enquadramento), lido por `SeuEditor.layout()`/`zona('area-livre', t)` e pelo QA (fundo composto da legenda e dos blocos, `layout-enquadramento`).
- **Rosto da edição (2.5):** as amostras saem **na tela**, levadas pela cópia 1 (caixas cortadas na parte visível). Na grade, só a cópia 1 conta para a legenda e para o QA de rosto.
- **Zonas dos blocos:** num trecho fora da tela cheia, um bloco sobreposto de zona fixa vai para a `area-livre` (se a zona pedida cobre o vídeo, com aviso `zona-trocada-pelo-layout`); a zona é a do layout no início do bloco (`bloco-cruza-layout` avisa quando ele atravessa uma troca). Prints em card seguem a mesma regra.
- **Legenda:** a troca de layout quebra a frase; a linha-base preferida vem do layout (a divisão na tela dividida e na grade), salvo `legenda.linha_base_pct` no plano. O fundo medido sob ela (e sob os blocos de texto) é a tela composta em cinza (`cinzaComLayout`).
- **Sem layout** (só tela cheia), o `index.html` sai byte a byte igual ao da v1.

### Efeitos sobre a imagem e traços à mão (V04)

- **O efeito fica dentro do bloco.** O HyperFrames posiciona todas as timelines em t = 0 ao carregar: um `tl.set` em t = 0 sobre algo de fora do bloco (um `filter` nos vídeos) aparece antes de o bloco começar. Glitch, borrão e zoom agem sobre a imagem que está embaixo do bloco por uma camada com `backdrop-filter: url(#filtro)`.
- **Um filtro por quadro.** O Chrome não refaz um `backdrop-filter` quando um atributo do filtro SVG muda. Cada quadro do efeito tem o seu filtro estático e a sua camada (criados por JS), e a timeline só troca a camada visível (opacidade 1 num quadro).
- **Sem `mix-blend-mode` dentro do bloco.** O host do bloco tem `z-index` (é um contexto de empilhamento): um blend dentro dele mistura só com o próprio bloco e quebra o `backdrop-filter` dos irmãos. Use composição alfa comum.
- **Namespace do SVG** em elementos criados por JS: leia de um `<svg>` do próprio bloco (`namespaceURI`); o teste recusa qualquer endereço `http(s)://` no bloco.
- **Traço à mão:** curva amostrada com tremor sorteado por semente fixa, desenhada com `pathLength = 100` e `stroke-dashoffset` (o GSAP arredonda o dashoffset para px inteiros: com `pathLength = 1` o traço pularia de nada para inteiro). Com `--ornamento: rabisco` (Pop/Cor) o tremor é maior e o traço troca entre três variações a cada 3 quadros. Um tracejado que se desenha usa uma máscara com traço contínuo (o `dasharray` já está ocupado).

### Looks de cor por trecho (V06)

O plano escolhe um look por trecho (`looks.trechos[]`: `pb`, `tinta`, `moody`, `quente`, `frio`, `flash-cor`); a grade do V05 usa os mesmos filtros (mais `contraste`). Tudo em `scripts/looks.ts`.

- **Onde:** no Chrome, como filtro SVG no embrulho `<div class="look-v">` de cada vídeo da pessoa (vídeo base, recortes da pessoa dos blocos de máscara e cópias da grade). Com layout, o `.look-v` fica **dentro** do embrulho do layout (o layout cuida de geometria e `z-index`; o look, da cor); sem layout, o `.look-v` leva o `z-index` que o vídeo teria. Blocos, extras e legenda não recebem o look.
- **Por que no Chrome e não no ffmpeg:** o recorte da pessoa (`pessoa/<hash>.webm`) sai do normalizado, não do `base.mp4`; um look gravado no base deixaria a pessoa recortada na cor original por cima do vídeo com look. No Chrome o mesmo filtro vale para os dois. Trocar de look também não refaz o vídeo base (só o HTML), e a entrada e a saída animadas saem de graça.
- **Filtro:** `feColorMatrix` + `feComponentTransfer` (tabelas por canal), com `color-interpolation-filters="sRGB"` e região igual à caixa do elemento. A vinheta do `moody` é um `feImage` (gradiente em `data:` no tamanho do quadro) multiplicado por `feComposite operator="arithmetic"`: o alfa do recorte da pessoa se mantém e a vinheta cai no mesmo lugar no base e no recorte.
- **Um filtro por degrau.** Cada look usado gera 12 filtros estáticos (`#look-<look>[-<cor>]-<k>`, k = 1..12, intensidade k/12), num `<svg id="looks-filtros">` no começo do `#main`. A timeline da raiz faz `tl.set('.look-v', { filter: 'url(#…)' })` só nos quadros em que o degrau muda (meio milissegundo antes, como o layout) e `none` no fim do trecho. Nada muda atributo de filtro em tempo de execução (o Chrome não refaz o filtro, V04).
- **Envelope:** `animada` sobe e desce em até 9 quadros (30% do trecho); `seca` liga e desliga no corte; `flash-cor` sobe em 2 quadros e se apaga até o fim do trecho.
- **Pele:** os looks parciais (`moody`, `quente`, `frio`, `contraste`) mantêm a pele com matiz a\*b\* entre 20° e 75°, giro de no máximo 10° e croma entre 70% e 135% do original. `aplicarLook` reproduz em JS o que o Chrome faz (diferença medida abaixo de 1,5°); o teste mede a pele real do corpus com a máscara do T09 (`testes/looks.test.ts`) e `ferramentas/looks-pele.ts` gera a folha comparativa no Chrome.
- **Sem looks** (e sem looks na grade), o `index.html` não muda um byte.

### Efeitos com máscara e rastreamento (V07)

Cinco blocos: `fundo-trocado`, `contorno-pessoa`, `texto-contorno` e `clones-pessoa` (`usa_rastreamento: "mascara"`) e `hud-rastreamento` (`"rosto"`). O trabalho pesado fica no compositor (`scripts/efeitos-mascara.ts`); o bloco só desenha.

- **Qualidade do recorte medida antes.** Para cada evento de máscara o `compor` lê a máscara do trecho (270×480) e julga, nesta ordem: sem máscara (`mascara-ausente`), fonte ampliada mais de 1,5× (`fonte-baixa-resolucao`: o WhatsApp 576×1024 fica em 1,875×), `fundo-confunde-mascara` na conferência da gravação (`gravacao-confunde-mascara`), pessoa em menos de 90% dos quadros (`pessoa-ausente`) e os mesmos limiares do V14 aplicados só ao trecho (`mascara-ruim-no-trecho`: ilhas, excesso ao lado da cabeça, tremor, borda incerta). Rastreamento do rosto ruim também reprova. Reprovado: o recorte não é gerado, o `compor` avisa `efeito-sem-recorte` (com as medidas em `detalhes`) e o bloco cai na versão sem recorte.
- **Versões sem recorte:** `fundo-trocado` → `janela` (o fundo novo com um vão em volta da cabeça, sem cobrir a pessoa); `contorno-pessoa` e `texto-contorno` → `elipse-cabeca` (arco em volta da zona do rosto suavizada) ou desligado sem rosto; `clones-pessoa` → desligado; `hud-rastreamento` → desligado com rastreamento ruim. O bloco registra o aviso no QA (`SE.qa.aviso`) e marca `data-seueditor-fallback`.
- **Dados do compositor:** `<script type="application/json" id="seueditor-efeitos">` com `{ [instância]: { recorte: { ok, codigo, mensagem }, contorno? } }`, lido por `SeuEditor.efeito(id)`. `contorno.quadros[f]` é o caminho do quadro f do trecho, `[x0, y0, x1, y1, ...]` em px de 1080×1920 (200 pontos).
- **Contorno:** máscara binarizada, maior componente, borda externa (Moore), sem os pontos na borda do quadro e abaixo da faixa `--safe-base` (a legenda), trecho contínuo mais longo, orientado esquerda → cabeça → direita; média ao longo da curva (±24 px), reamostrado por comprimento; gaussiana no tempo (σ = 3 quadros, centrada, sem atraso) e afastado 16 px (`contorno-pessoa`) ou 30 px (`texto-contorno`) para fora pela normal. O bloco só troca o `d` do caminho por quadro (`tl.set(..., { attr: { d } })`); o tremor residual medido no corpus fica em torno de 3 px.
- **Texto no contorno sem letras encavaladas** (rodada 2): o caminho do `texto-contorno` é suavizado de novo (±10 pontos) e cortado antes do ponto em que a curva fecha para fora (pescoço, ombros, cadeira) e as letras vizinhas se encostariam. O corte usa um modelo das letras (`metricasLetra`: retângulos apoiados no caminho, `dy` = 14 px para fora; `caixasDasLetras`, `separacaoCaixas`) com folga mínima de 2 px, nas mesmas frações do comprimento em todos os quadros (a mais conservadora do trecho, para o texto não escorregar). O bloco põe só repetições **inteiras** da frase que cabem no menor caminho do trecho, centradas (`text-anchor: middle` em 50%); com uma repetição maior que o caminho, a fonte encolhe. A frase não anda mais pelo caminho (só o fio tracejado anda).
- **Camadas:** `fundo-trocado` e `clones-pessoa` ficam em tela cheia (z 12; o recorte em 13 e, nos clones, as cópias em 13 e o recorte principal em 14). `contorno-pessoa` e `texto-contorno` ficam em 30 com o recorte em 31: o traço passa **atrás** da pessoa. O HUD fica em 35. Cards, callouts e legenda continuam por cima.
- **Clones:** o compositor monta `<video data-seueditor-clone="<id>" data-clone="k">` (o mesmo recorte, com `data-media-start` atrasado k × `atraso_s`; o recorte começa `atraso_s × copias` antes do trecho). `SeuEditor.clones(id)` devolve as cópias em ordem; o bloco só move, escala e escurece (`filter: brightness`).
- **Borda do recorte:** os recortes dos blocos do V07 usam `filtroRefinoBorda` (montagem.ts): a rampa do alfa é apertada (70→220 de 255), o que tira o halo claro da parede no cabelo sem serrilhar. Os blocos de antes (`texto-atras-pessoa`) seguem com a máscara original. Folha de perto: `ferramentas/borda-recorte.ts`.
- **Look e layout:** recortes e cópias passam pelo mesmo embrulho do look (V06) e do layout (V05), então o look do trecho vale na pessoa recortada. Os efeitos só valem em tela cheia: um evento do V07 num trecho com layout diferente sai do vídeo com o aviso `efeito-fora-da-tela-cheia`.
- **HUD:** os números são os do `rosto.json` da edição (`SeuEditor.rosto()`): confiança da amostra real mais próxima (`--` quando interpolada), centro dos olhos, yaw/pitch, trocados a 10 Hz por camadas (nada muda texto durante o render).

### Interfaces recriadas (V08)

Sete blocos escritos do zero (`funcao: "ui_mockup"`, e `"cta"` no `comentario-cta`): `prompt-digitando`, `comentario-cta`, `notificacao` (variantes `notificacao` e `mensagem`), `card-app` (`risco`: `nenhum`, `riscar`, `riscar-e-tirar`), `timeline-editor`, `cursor-clique` e `menu-lateral`. Mais duas variantes de blocos que já existiam: `lista-progressiva` com `marcador: "check"` (lista de checagem) e `cta-arroba` com `botao_depois` (perfil + seguir → seguindo).

- **Genéricas e do estilo.** Só tokens do estilo (cores, fontes, raios, sombra, espaços, easings). Nenhuma marca, logo, nome de produto ou cópia de tela de app real; os ícones são traços próprios de 24×24 (`SeuEditor.icone(nome)`; nomes em `SeuEditor.icones`), em linha com `currentColor`. `tokens.icones` do estilo é ignorado (decisão provisória). Os textos fixos da interface ("Escreva uma mensagem", "Adicione um comentário", "Nenhum comentário ainda") são em PT-BR; os demais textos vêm dos parâmetros, que vêm da fala.
- **Estrutura e encaixe.** `.posicao` (na zona) > `.escala` (tamanho natural, até 900 px de largura) > card (`data-qa-caixa` e `data-qa-card`). `SeuEditor.encaixar(posicao, escala, zona)` põe a posição na zona e reduz a escala inteira (`scale`, origem no centro) até caber, sem quebrar o texto de outro jeito; grava a escala em `data-escala` e refaz a conta quando as fontes carregam. Devolve o `ajustar`, que os blocos passam ao `caber` dos textos. Assim a interface cabe no terço superior, no centro, no terço inferior, acima da legenda e na `area-livre` dos layouts do V05 (`metade-inferior`, `metade-superior`, `janela`).
- **Digitação sem trocar texto.** `SeuEditor.digitacao(el, texto)` escreve um `span` por caractere (invisíveis) e um marcador de largura zero. O cursor é um `box-shadow` no último caractere visível. `agendar(tl, t0, t1, cor)` põe cada caractere num quadro de 30 fps entre t0 e t1. `piscar(tl, de, ate, alvo)` pisca o cursor parado a cada 0,5 s. `esconder(tl, t)` tira o cursor. Nada muda `textContent` durante o render, exceto o código de tempo da `timeline-editor` (um `tl.set` por quadro, como no `card-numero`).
- **SFX.** Tecla e clique usam `click-ui`; envio e entrada, `whoosh-curto`; aviso, curtida, marcação e pulo de ícone, `pop-seco`. O envio do `prompt-digitando` é o único SFX ancorado no fim (`"ancora": "fim"`, `t = 0,5`): a digitação ocupa a duração toda e o envio acompanha o fim. `click-ui` entrou nas famílias do Dinâmico/Creator e do Pop/Cor (decisão provisória); no Editorial o `pop-seco` cai fora, como já acontecia.
- **Legenda.** Os blocos que mostram a fala escondem a legenda como os demais com fundo próprio (`TEXTO_DO_BLOCO_COM_FUNDO`, `scripts/composicao.ts`): `prompt-digitando` (texto), `comentario-cta` (chamada e palavra), `notificacao` (título e texto), `card-app` (nome e descrição), `cursor-clique` (botão) e `menu-lateral` (itens).
- **Folhas de perto:** `ferramentas/interfaces/quadros.ts` monta cada caso no Chrome do motor (sem render) nos 4 estilos e em 3 cenários (tela cheia sobre o vídeo, `metade-inferior` e `janela`), e grava `medidas.json` com a escala e as caixas de QA.

### Cenas sob medida (V10)

Nível 3 de primeira classe (DV4). Os padrões ficam em `motion/cenas/` (um HTML por padrão e `padroes.json`; veja `motion/cenas/LEIAME.md`): `comparacao-numeros`, `fluxo-passos`, `linha-do-tempo`, `antes-depois`, `citacao`, `pergunta-resposta`, `marca-no-rosto`, `ilustracao-rotulada` e `ilustracao-contador`. `seueditor cena criar` copia um padrão para `projetos/<p>/cenas/<evento>.html`; a cena segue este contrato inteiro, como um bloco.

- **Ilustrações (V18):** os padrões `ilustracao-rotulada` e `ilustracao-contador` levam um desenho de `motion/ilustracoes/` (`cena criar --ilustracao <id>`), colado dentro da cena entre `/* ilustracao: <id> … */` e a chamada (a cena não carrega script de fora). O desenho usa só os tokens do estilo (cores derivadas por mistura), sementes fixas e `pathLength="100"` nos traços. Todo texto que a cena escreve (`rotulos`, `detalhes`, `titulo`; no contador, `rotulo` e `detalhe`) sai da fala: o `cena validar` reprova o texto que não se ouve (`cena-rotulos-fala`) confere que a ilustração colada é a pedida (`cena-ilustracao`) e que os rótulos (`data-qa-caixa="rotulo"`) não se cruzam em nenhum quadro (`cena-rotulos-sobrepostos`). No contador, a contagem nunca passa por zero (`de` ausente ou 0 = ~20% do valor). Mapa, planta e anatomia levam o selo "ilustrativo" (`parametros.ilustrativo`: `auto`, `sim`, `nao`).
- **Explicação contínua (V19):** o padrão `explicacao-continua` recebe as etapas do evento no parâmetro `etapas` (JSON `[{ t, estado }]`, `t` em s desde o começo da cena: o quadro da âncora de cada etapa, calculado pelo `cena criar` e passado pelo compor) e traz coladas, entre `/* ilustracoes: <ids> … */` e `/* fim das ilustracoes */`, todas as ilustrações das etapas, com `base.js` e `continua.js`. O painel marca a etapa corrente em `data-etapa` (o `cena validar` confere que ela muda no quadro da âncora, `cena-etapas-no-quadro`). Um texto desenhado sobre um fundo pintado em SVG (a etiqueta de preço) declara a cor desse fundo em `data-qa-fundo-cor="#rrggbb"` no elemento do texto ou num pai, para o contraste por etapa (`cena-contraste-etapas`, ≥ 3:1). A cena abre o layout `metade-inferior` com `cartao: true` (a pessoa num card com 40 px de margem e `--raio-grande`, sombra `--sombra-card`, a legenda na borda de cima do card) da 1ª à última etapa.
- **Regra do dono:** cada cena ilustra exatamente a frase em que entra. O evento de nível 3 exige `fala` (comparada com o que se ouve no intervalo, com 0,6 s de folga; pelo menos 60% das palavras significativas) e `nota` (o motivo). Sem elas, `validarDecupagem` recusa o plano e o `cena criar` recusa o evento.
- **Marcas pela fala:** `parametros.ancoras` (palavras da fala, uma por item) viram `parametros.marcas` (s desde o começo da cena, 0,05 s antes da palavra, no quadro). Na `citacao`, uma marca por palavra do texto.
- **Tela cheia ocupa a área:** na camada `tela_cheia` (`zona: "tela-cheia"`), a área da cena é a zona `cena-tela-cheia` (`SeuEditor.zona` e `zonaPx`): da safe de cima até a faixa da legenda, que fica no pé da safe area (`--legenda-max-linhas` × `--legenda-tamanho` × 1,25 + 2 × `--espaco-sm`, mais `--espaco-md` de folga). `SeuEditor.cenaCheia(raiz, inicio)` prepara a cena (classe `cheia` na `.posicao`, `data-qa-caixa="tela-cheia"`, um fio curto de `--cor-acento` no pé da área, logo acima da legenda) e devolve a área. A tipografia vai à escala de display (`--tamanho-gancho`, `--tamanho-numero`) e `SeuEditor.encaixar(pos, esc, z, { ampliar, preencher })` amplia o conjunto, centrado, até ocupar a área. O compositor tira essa área da legenda (a legenda se encaixa logo abaixo, como parte do quadro) e, durante a cena, trata o rosto da edição como fora da tela (como num extra em tela cheia). O `cena validar` reprova a cena em tela cheia cujo conteúdo cubra menos de 55% da altura da área no fim do primeiro terço da cena ou com tudo na tela (`LIMITES_CENA.ocupacaoMin`, decisão provisória): os itens que ainda vão entrar ficam no lugar desde o começo, apagados (a área não fica vazia esperando). A legenda não atravessa a entrada nem a saída da cena: o compositor quebra a frase nas duas trocas e o QA reprova a frase que atravessa (`legenda-troca-tela-cheia`).
- **Fonte mínima (legível no celular):** nenhum texto da cena fica abaixo de 30 px em 1080×1920, o menor texto aceito nos blocos do catálogo (`--tamanho-rotulo` do Tech Mono). O `cena validar` mede o tamanho efetivo (fonte × escala dos embrulhos) de 3 em 3 quadros e reprova o texto que fica abaixo do mínimo por 0,3 s ou mais (as entradas que crescem de pequeno não contam); a conferência estática reprova `font-size` fixo abaixo dele. Os padrões usam piso de 36 px nos rótulos (`max(36px, var(--tamanho-rotulo))`). O `fluxo-passos` num card larga os detalhes sozinho quando a zona não os comporta com o texto principal ≥ 56 px e o detalhe ≥ 38 px (aviso de plano B `detalhes-sem-espaco`). Decisão provisória (`LIMITES_CENA` em `scripts/cenas.ts`).
- **Marca no rosto ocupa até o traço:** o traço e a linha guia passam sobre o rosto de propósito, mas ocupam área. A cena publica duas caixas invisíveis `data-qa-caixa="marca-rosto"` (a guia e o traço, quadro a quadro): o QA mede a colisão delas com a legenda e não cobra rosto delas. O compositor tira da legenda a área do topo da safe até 0,35 × a distância entre os olhos abaixo do alvo (`fundoMarcaNoRosto`, mesma conta do alvo da cena).
- **Seletor composto na raiz:** o render do HyperFrames não aplica `#__BLOCO__.classe` nem `#__BLOCO__[atributo]` (a página de QA aplica, o vídeo não). Classe de estado vai numa filha (`#__BLOCO__ .cheia`). O `cena validar` reprova.
- **Limites declarados:** além de `maxLength` (por item, numa lista um por linha), as variáveis aceitam `maxItems` e `minItems`. O compositor passa os padrões declarados da cena no host (o QA monta só com os valores do host).
- **`cena validar`** (antes de compor): composição mínima em `trabalho/cenas/<evento>/` (assets do estilo do plano, rosto da edição, a cena no instante 0 com `inicio_s` = início do evento e o trecho do vídeo base, se já existe) medida no Chrome do motor com as regras do QA (`analisarVisual` sem gancho e sem legenda, `analisarTextoNaBorda`) mais: fala, marcas, estrutura, determinismo, rede (estática e requisições no Chrome), fontes (estática e faces carregadas), tokens, filtros, `max_chars`, transbordo, fonte mínima (estática e medida), ocupação em tela cheia, erros de página e custo.
- **Custo (decisão provisória):** tempo de seek + captura por quadro em 1080×1920 no Chrome do motor (mediana de 24 quadros); estimativa da cena = ms × quadros. Limites: 120/400 ms por quadro, 20/60 s por cena, 60/180 s por vídeo (aviso/falha; `LIMITES_CUSTO` em `scripts/cenas.ts`). No caso 1 os padrões custam ~34 ms por quadro (≈ o mesmo quadro sem a cena); o render draft real de uma cena saiu ~2,5× a estimativa (o vídeo entra), por isso os limites são folgados.
- **Folhas de perto:** `ferramentas/cenas/quadros.ts` monta cada padrão nos 4 estilos, no terço superior e em tela cheia, sobre quadros do caso 1.

### Pendências conhecidas

- **SFX de itens que faltam** (T17): a `lista-progressiva` declara um SFX por item (até 4). Com menos itens, os SFX dos itens que não existem não têm imagem. O contrato não tem SFX condicional; até lá, o mixer descarta os SFX de item além de `itens.length` (o 1º SFX é o do painel).
- **Pilhas de fonte do estilo** (T02/T15): o `dinamico-creator.json` ainda traz reservas do sistema (`Impact`, `Arial`, `system-ui`...). A vitrine troca todas por `sans-serif` antes de gerar o CSS (`ferramentas/vitrine/montagem.ts`); o compositor (T15) precisa fazer o mesmo, ou o estilo mudar, senão o render acessa fonts.googleapis.com.
- **Logo da marca**: `--marca-logo` sai como `url("file:///...")`, que o render não lê. A vitrine troca por um data URI; o compositor (T15) precisa fazer o mesmo (ou copiar o logo para `assets/` e usar um caminho relativo ao documento).

- **GSAP offline**: o `index.html` carrega `assets/gsap.min.js` (cópia local), que o T15 copia de `.motor/runtime/hyperframes/node_modules/hyperframes/dist/vendor/npm/gsap@3.15.0/dist/gsap.min.js` (o HyperFrames 0.10.15 já traz o GSAP 3.15.0 embutido; T05).
- ~~`getVariables()` por instância~~: resolvido no T05. Dentro do script do bloco, `window.__hyperframes.getVariables()` devolve os valores daquela instância (padrões + `data-variable-values`), inclusive com duas instâncias do mesmo bloco ao mesmo tempo. O atributo `data-composition-variables` some da raiz montada, por isso o ajudante recebe os valores como argumento (2.3).
- ~~Alfa do WebM~~: resolvido no T05 (2.6).
- ~~Formato do `rosto.json` e da máscara~~: fixado no T09 (2.5, 2.6). Mudou em relação ao provisório do T03: campos `fps`, `quadros`, `mascara`, `resumo`, `zonas` (por amostra e margens no topo) e `geradoEm`; `modelo` ganhou `detector`, `tasksVision` e `delegate`; com `detectado: false`, `confianca` e `zonas` também vêm `null`, e `pessoa` continua preenchida; cada zona pode vir `null` sozinha quando cai toda fora do quadro (correção depois do T14: antes saía uma caixa de altura 0 abaixo da borda, recusada pela validação); a máscara sai a 30 fps direto (não 10 fps interpolado). O ajudante `SeuEditor.rostoEm` passou a usar a vizinha mais próxima quando só uma tem rosto (igual a `scripts/rastreamento.ts`).
