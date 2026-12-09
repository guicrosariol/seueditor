# Direção editorial: o plano (`decupagem.json`)

O plano diz **que momento é cada trecho da fala e o que entra na tela nele**. É o que separa uma edição "de produtora" de uma edição aleatória: o motion só entra quando reforça o que está sendo dito, e momentos cheios alternam com momentos limpos.

## 1. Material para planejar

- `projetos/<p>/timeline.json` → `transcricao.palavras[]`: cada palavra com `inicio` e `fim` **no tempo editado** (já sem os cortes); `duracaoS` é a duração da edição; `juncoes[].t` são os cortes (bons lugares para punch-in seco e flash).
- `transcricao.texto` da mesma timeline: a fala corrida, para achar os momentos.
- A folha do vídeo com grade (`seueditor folha <pasta do projeto>/normalizados/clipe-01.mp4 --grade`): onde está o rosto, se ele fica alto ou baixo no quadro, o que tem no fundo.
- As notas do `aprendizado.md` (`seueditor aprendizado listar`) e o pedido do usuário. O pedido sempre vence.

Os tempos do plano são em segundos de tempo editado. O compositor arredonda para o quadro (1/30 s).

## 2. Tipos de momento

Leia a fala inteira e marque os momentos. Nem toda frase precisa de bloco. Quantos eventos cabem depende da **densidade** (seção 3.1): no `padrao`, um evento a cada 2 a 4 s com respiros; no `intenso`, um a cada 1 a 2 s; no `calmo`, um a cada 4 a 10 s.

O "bloco típico" da tabela é ponto de partida, não lista fechada: para cada frase, procure no catálogo inteiro (`pacote/motion/catalogo.json`, `descricao` e `quando_usar`) o bloco que melhor conta aquela frase, qualquer que seja o estilo (seção 5). Um número de dinheiro pode ser `extrato` ou `juros-compostos`; um tempo, `timer-cozinha` ou `cronometro-intervalo`; os dados de algo, `ficha-imovel`. Varie: o mesmo bloco em toda frase parecida cansa (`densidade-variedade`).

| `tipo_momento` | O que se ouve | Bloco típico (zona) | Duração |
| --- | --- | --- | --- |
| `gancho` | 0–3 s: promessa, pergunta forte, afirmação polêmica | `gancho-cinetico` (terço superior); `gancho-cartaz` para frase curta e forte; `frase-desfoque` para suspense | 1,4–4 s, começando em 0,1 s |
| `enfase_palavra` | termo central, frase de efeito | `enfase-palavra`; `callout-rosto` quando a palavra fala de algo no rosto/corpo; os blocos de ênfase do V04 (seção 5.1) | 0,8–2,5 s (callout até 5) |
| `numero_dado` | valores, percentuais, datas, resultados | `card-numero` (`variante`: `flip` para anos e placares, `timecode` para durações); `numero-pontos` para proporções de 0 a 100% | 2–5 s |
| `lista_passos` | "primeiro… segundo…", "3 motivos", características | `lista-progressiva` (2 a 4 itens) | 2,2–6 s |
| `comparacao` | mito × verdade, antes × depois, errado × certo | `antes-depois` | 2–5 s |
| `virada` | "mas…", "só que…", "e hoje…", "o erro é…" | `punch-in-olhos` seco no corte; ou `enfase-palavra` curta | 0,8–2 s |
| `enquadramento` | explicação longa, sem nada para destacar | `punch-in-olhos` suave (micro-variação) | 1–4 s |
| `overlay_ambiente` | momento emotivo ou de atenção no rosto; acabamento de um trecho | `spotlight-rosto`; `barra-progresso` em listas longas; texturas `grao-filme`, `scanlines`, `vinheta` (seção 5.1) | 1,5–3 s (texturas até 60) |
| `transicao` | troca de assunto/exemplo, com corte | `flash-transicao`, `borrao-movimento`, `glitch-rgb`, `zoom-impacto` ou `rasgo-papel`, **exatamente no quadro do corte** (`juncoes[].t`) | 0,3–1,4 s (cada bloco tem a sua faixa) |
| `prova_social` / `outro` | algo único da fala | cena de nível 3 (`references/cena-sob-medida.md`) | 1,2–4 s |

Cena sob medida (nível 3) em qualquer tipo de momento: quando a frase tem uma estrutura que um bloco só aproxima (números lado a lado, etapas em ordem, antes e hoje, pergunta e resposta, uma parte do rosto), crie a cena daquela frase (`references/cena-sob-medida.md`). Não há número máximo de cenas (DV4); valem o ritmo abaixo e o limite de custo de render do vídeo. Toda cena leva `fala` e `nota`, e nada de look de cor ou troca de layout que a frase não peça.
| `explicacao` | história, conexão pessoal | **respiro**: só a pessoa e a legenda (nenhum evento) | — |
| `cta` | "segue", "comenta", "toque em…" | `cta-arroba` (o @ vem do perfil); `comentario-cta` para "comenta a palavra X"; `cursor-clique` para "toque em…", "clica em…" (seção 5.3) | 2–6 s, terminando no fim |
| `ui_mockup` | a fala descreve uma tela: pedir à IA, receber mensagem, instalar app, editar na linha do tempo, marcar tarefas | interfaces recriadas (seção 5.3) | 1,2–8 s (cada bloco tem a sua faixa) |

## 3. Ritmo (pacing)

Os números vêm do estilo (`movimento.ritmo`). No Dinâmico / Creator:

- **Gancho antes de 3 s**, sempre (o QA reprova sem ele).
- **Nada estático por mais de 6 s**: sem corte, bloco, extra nem punch-in por mais de 1,5× o maior `intervalo_corte_s` (4 s) é aviso; acima de 2× (8 s) é falha. Num trecho longo sem corte, ponha um punch-in suave ou uma ênfase no meio.
- **No máximo 8 s de motion pesado seguido** (`max_motion_seguido_s`; blocos de nível 2/3, cenas sob medida e extras contam como pesados). Depois, abra um respiro de ao menos 1 s só com a pessoa e a legenda. Vale também com muitas cenas de nível 3: entre duas cenas que juntas passam de 8 s, o respiro é obrigatório.
- **Explicação contínua (V19)**: quando várias frases seguidas falam de **um só assunto** (o mesmo imóvel, o mesmo procedimento, o mesmo produto), use **uma** cena `explicacao-continua` com uma etapa por frase, e não uma cena por frase com respiros entre elas. Ela fica fora da conta do motion pesado se cumprir a regra `explicacao-continua`: até 20 s, cada etapa com fala e mudando algo em até 3 s, no máximo 2 cenas assim a cada ~60 s e 1 s de respiro depois (ou um corte para tela cheia). Assuntos diferentes em sequência continuam cenas soltas, com respiro. Veja `references/cena-sob-medida.md`, seção "Explicação contínua".
- **Alterne**: bloco → respiro → punch-in → bloco. Dois blocos grandes seguidos sem respiro cansam; o mesmo bloco três vezes seguidas vira template.
- **Entre no tempo da palavra**: o bloco começa 0,1 s antes da palavra-chave (`inicio` da palavra − 0,1) e termina quando a ideia acaba, dentro da duração recomendada.
- **Virada pede quebra**: punch-in seco no corte, flash ou ênfase curta, e o `mixar` já faz um mini-silêncio de 200 ms na trilha antes de eventos `virada` e `transicao`.

### 3.1 Densidade (`ritmo.densidade`, V11)

A densidade diz **quantos eventos visuais por minuto** o vídeo tem. Vem do estilo (`movimento.ritmo.densidade`, hoje `padrao` nos quatro) e o plano pode trocar:

```json
"ritmo": { "densidade": "intenso" }
```

ou fixar a meta à mão com `"eventos_por_min": [35, 50]` (vence o nível). Use `intenso` quando o usuário pedir "vídeo bem editado", "estilo das referências", "muita coisa acontecendo"; `calmo` para conversa, depoimento, assunto sério.

| Nível | Eventos por minuto | Parado no máximo | Mesmo bloco de novo só depois de | Respiro depois de uma virada |
| --- | --- | --- | --- | --- |
| `calmo` | 6 a 15 | 8 s | 20 s | 1,5 s |
| `padrao` | 15 a 30 | 5 s | 12 s | 1 s |
| `intenso` | 25 a 60 | 3 s | 8 s | 0,5 s |

**O que conta como evento**: cada bloco, cena de nível 3, extra e trecho de `layout` conta **uma vez, na entrada** (na explicação contínua, cada etapa conta uma vez, na âncora dela; o layout que a cena abre não conta) (a legenda e os cortes não contam). **Os looks não contam** (nem para a meta, nem para o "parado"): são raros e têm teto próprio (seção 10). Punch-in que o `compor` tira (fora da `tela-cheia`) não conta. Para o "parado", contam as entradas, as saídas e as marcas de uma cena de nível 3 (`parametros.marcas`).

A meta do `intenso` (25 a 60) é **provisória** (V11, rodada 3): com os looks fora da conta e os efeitos fortes travados por estilo (seção 5), 30 por minuto deixava de ser alcançável sem inventar eventos. Abaixo da meta, o QA avisa; não invente evento para bater o número.

**As quatro camadas**: um vídeo denso não é um bloco de texto atrás do outro. Reparta os eventos entre as camadas e alterne:

| Camada | O que entra |
| --- | --- |
| texto | ênfases, gancho, número, lista, rótulos, comparações, CTA |
| câmera e layout | punch-in, transições no corte, trechos de `layout` |
| cor | overlays de ambiente (spotlight, texturas); os looks (seção 10) ficam fora da conta |
| UI e cena | interfaces recriadas (5.3), cenas de nível 3, barra de progresso, extras |

No `intenso`, nenhuma camada passa de cerca de metade dos eventos, e texto, câmera e UI aparecem ao menos uma vez a cada 20 a 30 s. A camada de cor fica vazia se a fala não pede overlay: não a preencha com look.

**Regras de variação** (o `seueditor densidade` e o QA conferem):

- **Mesmo bloco**: o mesmo bloco (ou o mesmo padrão de cena, o mesmo look, o mesmo layout) não volta antes do tempo da tabela (8 s no `intenso`).
- **Lado da tela**: não ponha três gráficos seguidos no mesmo lugar (zona e lado) em 10 s; alterne cima/centro, esquerda/direita. A `area-livre` de um layout aberto é o palco dos gráficos e está liberada.
- **Parado**: nenhum trecho sem evento visual novo por mais do que o limite (3 s no `intenso`).
- **Poluído**: no máximo um gráfico de cada vez (dois juntos por mais de 1 s é aviso; três juntos é falha) e não mais de 4 entradas no mesmo segundo.
- **Respiro depois de virada**: depois de uma `virada` ou `transicao`, deixe o respiro da tabela antes do próximo gráfico.
- **Motion pesado**: a regra da seção 3 continua valendo (densidade alta não libera 8 s seguidos de blocos pesados). No `intenso` isso se resolve alternando um bloco pesado com eventos leves: punch-in, troca de layout, ênfase curta.

Antes de compor, rode `seueditor densidade <projeto>`: ele conta os eventos por minuto e por camada, aponta os trechos parados, poluídos e repetidos e grava a faixa da linha do tempo (`trabalho/densidade/faixa.png`) para você olhar.

**Densidade não é enfeite** (regra do dono). Todo evento visual nasce de uma frase:

- Todo evento, trecho de `layout` e trecho de `looks` leva **`fala`** (o trecho exato que se ouve naquela hora) e **`nota`** (por que este visual nesta frase). Sem os dois, o plano é recusado (`layout.trechos` e `looks.trechos`) ou recebe aviso (`densidade-sem-motivo`). A `fala` é conferida com o que se ouve no tempo do trecho.
- Anti-padrões (não faça):
  - **Bater a meta com qualquer coisa**: um punch-in a cada 2 s "para ter movimento", sem a fala pedir. Se não há o que mostrar, prefira `padrao` a inventar. (Look nunca serve para isso: não conta para a meta.)
  - **Fala genérica**: `fala` que não é o trecho ouvido ("parte do meio", "explicação") ou `nota` que só descreve o efeito ("para dar ritmo", "deixar dinâmico"). A nota diz **o que da frase** o visual mostra.
  - **Trocar layout ou cor sem mudança na fala**: layout e look marcam mudança de assunto, tom ou exemplo.
  - **Repetir o mesmo bloco para encher**: varie a camada antes de repetir o bloco.
  - **Empilhar**: três coisas entrando juntas não é densidade, é poluição. Um protagonista por vez (seção 4).

## 4. Hierarquia visual

- **Um protagonista por vez**: em cada quadro, o olho sabe para onde olhar (a pessoa e a legenda, ou um bloco em destaque). Nunca dois blocos grandes juntos (o QA acusa `disputa-atencao` e `colisao-blocos`). Um punch-in pode acompanhar um bloco; dois punch-ins não se sobrepõem.
- **Zonas** (`zona` do evento; `null` = a padrão do bloco): `terco-superior` (padrão da maioria), `centro`, `acima-da-legenda`, `terco-inferior` (disputa com a legenda: evite), `ancorado-rosto` (callout), `tela-cheia` (flash, spotlight).
- **Rosto baixo no quadro** (comum no celular apoiado): os olhos ficam perto do terço superior/centro. Use `terco-superior` para cards e CTA e confira nas folhas do QA que nada cobre olhos e boca.
- **A legenda** fica no terço inferior e desvia sozinha do rosto, dos blocos ativos e de fundo claro (ela mede o fundo e procura um lugar com contraste). Se um bloco ocupa o único lugar legível, ela vai para cima de roupa ou parede clara e o `compor` avisa `legenda-pouco-contraste`. O caso clássico: `texto-atras-pessoa` ocupa do topo até a cabeça; com o rosto baixo, a legenda fica sem lugar. Use-o só com a cabeça bem abaixo do terço superior e por pouco tempo, ou troque por `enfase-palavra`.
- Blocos que seguem o rosto (`callout-rosto`, `spotlight-rosto`, `texto-atras-pessoa`) precisam de rosto estável no trecho; com `pouco-rosto` no rastreamento, evite.
- **Rosto alto + roupa clara** (camiseta branca, rosto no terço de cima): o único fundo legível para a legenda é a parede acima da cabeça. Ela vai para lá sozinha; então ponha os blocos com texto (gancho, ênfase, card, lista, CTA) no `terco-inferior`, sobre a roupa (eles têm fundo próprio ou sombra). Se ficarem no `terco-superior`, a legenda é empurrada para a camiseta e o `compor` avisa `legenda-pouco-contraste` (o QA reprova `contraste-legenda`).
- **A legenda some enquanto um bloco repete a fala.** Quando um bloco mostra o que está sendo dito (metade ou mais das palavras significativas do texto do bloco aparecem na fala durante ele, sem contar acento, caixa e pontuação, e com os números comparados pelo valor: "R$ 68 mil", "68.000" e "68 mil reais" são o mesmo número), o `compor` tira da legenda as palavras faladas enquanto o bloco está na tela (e as repetidas) e ela volta, com o resto da frase, quando o bloco sai. Se o bloco for bem mais longo que as palavras repetidas (mais que elas + 3 s), somem só as frases com essas palavras, para não abrir um buraco. Nos blocos com fundo próprio (lista, card de número e CTA) é sempre assim: eles ficam na tela enquanto a pessoa fala de outra coisa, então somem só as frases que repetem o bloco. Valem os blocos sem fundo próprio (`enfase-palavra`: a palavra; `gancho-cinetico`, `texto-atras-pessoa` e `texto-contorno`: o texto; e os do V04: o texto principal de `gancho-cartaz`, `frase-desfoque`, `palavra-riscada`, `titulo-impacto`, `texto-glitch`, `texto-neon`, `circulo-desenhado`, `sublinhado-desenhado`, `seta-desenhada` e `texto-espalhado`) e os com fundo próprio que mostram a fala: `lista-progressiva` (título e itens), `card-numero` (prefixo, valor e sufixo como aparecem, mais o rótulo), `cta-arroba` (chamada e botão), `rotulo-pilula` (o texto), `palavra-roleta` (a final), `numero-pontos` e `moldura-tracejada` (o rótulo), e as interfaces do V08 (`prompt-digitando`: o pedido; `comentario-cta`: a chamada e a palavra; `notificacao`: título e texto; `card-app`: nome e descrição; `cursor-clique`: o botão; `menu-lateral`: os itens). Uma lista que cobre só um item da fala não esconde nada (o critério é a metade das palavras). `antes-depois`, `callout-rosto` e os blocos sem texto não escondem a legenda. Prints também: o texto deles é a `descricao` do extra (escreva nela o texto principal do print), e o extra aceita o mesmo campo `legenda` (`references/extras.md`). O `compor` lista o que sumiu em `dados.legenda.ocultas`. Para forçar por evento, use `"legenda": "manter"` (nunca some) ou `"legenda": "ocultar"` (some mesmo sem repetir a fala) no evento.
- **Texto de bloco sobre fundo claro.** `gancho-cinetico`, `enfase-palavra`, `texto-atras-pessoa` e os blocos de texto do V04 com parâmetro `fundo` não têm fundo próprio. Com `fundo: "auto"` (o padrão), o `compor` mede o vídeo sob a zona do bloco e, se o texto branco ficar sem contraste (camiseta branca, parede clara), liga sozinho uma tarja escura translúcida atrás do texto (no texto atrás da pessoa, o escurecimento fica mais forte); a decisão aparece em `dados.reforcos`. Force com `"fundo": "tarja"` ou desligue com `"fundo": "nenhum"` nos `parametros`. O QA confere com a regra `contraste-blocos`.
- **Fixar a altura da legenda só neste vídeo:** `"legenda": { "ativa": true, "linha_base_pct": 30 }` no plano (15 a 80; % da altura do quadro, centro da frase). Com ele, a legenda fica nessa altura e só desvia da boca, dos olhos e dos blocos (não procura contraste). Use só quando o automático não serve; é do vídeo, não do gosto do usuário (não vai para o `aprendizado`).

## 5. Os blocos e seus limites

Os textos têm limite de caracteres (`max_chars`): passar dá o aviso `parametro-fora-do-limite`. Escreva textos curtos, em caixa alta onde o bloco é de impacto, sem copiar a frase inteira.

**Bloco e estilo (2026-12-09): o estilo é acabamento, não cardápio.** Para cada frase, escolha **o bloco que melhor conta aquela frase, de todo o catálogo**, inclusive os desenhados para outro estilo (`estilo_origem`: `ficha-imovel`, `extrato`, `juros-compostos`, `mito-fato`, `timer-cozinha`, `conta-armada`, `prancheta`...): eles entram com as cores, fontes, textura e som do estilo do plano. Os blocos de origem do próprio estilo são a assinatura dele: só nos momentos mais fortes, no máximo 1 a cada 30 s (o QA avisa `assinatura-excesso`). **Meta de variedade:** com 6 ou mais eventos visuais (sem contar câmera), use pelo menos metade de tipos diferentes (tipos ÷ eventos ≥ 0,5); abaixo disso o QA avisa `densidade-variedade`. Só os 12 efeitos de caráter forte (glitch, neon, scanlines, grão, rasgo, título de impacto, texto espalhado, contorno, clones, HUD, fitas) têm lista de estilos no catálogo: fora dela o `compor` recusa; para forçar, `"forcar_estilo": true` no evento, com a `nota` dizendo por quê. Detalhes em `references/sistema-de-estilos.md`, seção 2 ("O estilo é acabamento, não cardápio").

**No centro do quadro (V11)**: as zonas dos blocos, cenas, colagens, a área livre dos layouts e a legenda são simétricas em volta do centro do quadro (de 150 a 930 px; a safe da direita é maior por causa dos botões da plataforma). Os blocos e as cenas ficam centrados e usam a largura; o QA reprova o conjunto a mais de ~22 px do centro (`desequilibrio-horizontal`). Só os blocos laterais por natureza (callout, seta, cursor, menu lateral) e os com `lado`/`alinhamento` escolhido ficam de lado.

| Bloco | Parâmetros (máx. caracteres) | Observação |
| --- | --- | --- |
| `gancho-cinetico` | `texto` (40, obrigatório), `destaque` (16; uma palavra ou palavras seguidas do texto, ex.: `SUA TELA`, `CONTEÚDO 2.0`), `fundo` (`auto`, `nenhum`, `tarja`; seção 4) | Até 3 linhas. O destaque ganha uma tarja numa linha só. Fora do texto: aviso `destaque-fora-do-texto`. |
| `enfase-palavra` | `palavra` (14, obrigatório), `apoio` (26), `fundo` (`auto`, `nenhum`, `tarja`; seção 4) | Uma palavra ou duas curtas. |
| `card-numero` | `valor` (número, obrigatório), `casas_decimais`, `prefixo` (4, ex.: `R$`), `sufixo` (5, ex.: `%`, `+`), `rotulo` (32), `variante`: `contador` (padrão), `flip`, `timecode` | Conta até o valor, formato brasileiro, começando em ~20% dele (nunca do zero). `flip`: placas que viram (anos, placares). `timecode`: `valor` em segundos, mostrado como M:SS ou H:MM:SS (872 → 14:32). |
| `lista-progressiva` | `titulo` (28), `itens` (lista de 2 a 4, cada um até 28, obrigatório), `marcador`: `numero` (padrão) ou `check` | Um item a cada 0,4 s: alinhe com a fala. `check` vira lista de checagem (seção 5.3). |
| `antes-depois` | `rotulo_antes` (10), `texto_antes` (28, obrigatório), `rotulo_depois` (10), `texto_depois` (28, obrigatório) | |
| `punch-in-olhos` | `modo`: `seco` (no corte) ou `suave`; `intensidade`: `estilo`, `leve`, `forte` | Camada de câmera; não desenha nada. |
| `flash-transicao` | `tom`: `claro` ou `acento` | Começo **exatamente** num `juncoes[].t`. |
| `barra-progresso` | `inicio_pct`, `fim_pct`, `marcos`, `rotulo` (24) | Ambiente, sem SFX; 3 s ou mais. |
| `cta-arroba` | `chamada` (30), `arroba` (31; padrão: o do perfil), `botao` (12), `botao_depois` (12) | Logo da marca do perfil. Com `botao_depois` (ex.: `SEGUINDO`), o botão é apertado em 1,0 s e troca o texto (seção 5.3). |
| `texto-atras-pessoa` | `texto` (12, obrigatório), `cor`: `texto` ou `acento`, `fundo` (`auto`, `nenhum`, `tarja`) | Veja a seção 4. |
| `callout-rosto` | `texto` (24, obrigatório), `lado`: `auto`, `esquerda`, `direita`; `alvo`: `cabeca` (padrão), `testa`, `olhos`, `boca` | Preso à cabeça. `alvo` diz onde a ponta da linha pousa: na borda da cabeça (padrão, pode cair no cabelo), na testa, nos olhos ou na boca. Use `testa` quando a fala é sobre a testa ou a expressão; não precisa de cópia de nível 2 para isso. |
| `spotlight-rosto` | `intensidade`: `leve`, `media`, `forte` | Vinheta que segue o rosto. |
| `gancho-cartaz` | `texto` (40, obrigatório), `destaque` (16), `fundo` | Uma a três palavras por linha, cada linha enche a largura. Frase de até ~6 palavras. |
| `frase-desfoque` | `frase` (32, obrigatório), `fundo` | Até 2 linhas; as palavras saem do desfoque uma a uma. |
| `rotulo-pilula` | `texto` (24, obrigatório), `forma`: `pilula` ou `etiqueta`; `cor`: `acento` ou `superficie`; `alinhamento`: `esquerda`, `centro`, `direita`; `marcador` (sim/não) | Nome do assunto ou do trecho, 1 a 3 palavras. |
| `palavra-riscada` | `riscada` (16, obrigatório), `nova` (16), `fundo` | Risco em 0,4 s, palavra nova em 0,8 s: comece 0,1 s antes da palavra riscada e deixe a nova cair na fala dela. |
| `titulo-impacto` | `texto` (16, obrigatório), `apoio` (26), `fundo` | Bate seco no 1º quadro: comece **no** quadro da palavra, não antes. |
| `texto-glitch` | `texto` (14, obrigatório), `fundo` | Duas rajadas (0 e 0,9 s). |
| `texto-neon` | `texto` (14, obrigatório), `cor`: `acento` ou `acento-2`; `fundo` | Acende em 0,3 s. Melhor sobre cena escura. |
| `palavra-roleta` | `opcoes` (lista de 3 a 5, cada uma até 14, obrigatório), `final` (14) | Para na final em 1,0 s: alinhe com a fala da palavra final. |
| `numero-pontos` | `percentual` (0 a 100, obrigatório), `rotulo` (32) | Grade 10 × 10; chega no valor em 1,2 s. |
| `seta-desenhada` | `texto` (22, obrigatório), `direcao`: `baixo`, `cima`, `esquerda`, `direita`; `fundo` | A seta aponta para o objeto: ponha a zona do lado oposto. |
| `circulo-desenhado` | `palavra` (14, obrigatório), `apoio` (26), `fundo` | Círculo em 0,3 s. |
| `sublinhado-desenhado` | `frase` (28, obrigatório), `destaque` (16; palavras da frase), `traco`: `sublinhado`, `marca-texto`, `zigue`; `fundo` | Traço em 0,4 s sob o destaque (sem ele, a última palavra). |
| `moldura-tracejada` | `rotulo` (20) | Moldura em volta da **zona** inteira: escolha a zona onde está o objeto (padrão `centro`). |
| `texto-espalhado` | `palavra` (12, obrigatório), `variante`: `faixas` ou `eco`; `fundo` | Ocupa a zona inteira (padrão `centro`); pouca coisa ao redor. |
| `glitch-rgb` | `intensidade`: `leve`, `media`, `forte` | Transição; começo **exatamente** num `juncoes[].t`. 0,3–1 s. |
| `borrao-movimento` | `direcao`: `esquerda`, `direita`, `cima`, `baixo` | Transição; começo no corte. 0,4–1 s. |
| `zoom-impacto` | `forca`: `leve`, `media`, `forte`; `raios` (sim/não) | Transição; começo no corte ou na batida. Centro nos olhos. 0,4–1,2 s. |
| `rasgo-papel` | `texto` (16, opcional, impresso no papel) | Transição; a folha cobre a tela no corte e rasga 0,2 s depois. 0,6–1,4 s. |
| `grao-filme`, `scanlines`, `vinheta` | `intensidade`: `leve`, `media`, `forte` | Texturas de tela cheia, sem SFX e sem caixa de QA. 1–60 s. |
| `fundo-trocado` | `cenario`: `liso`, `degrade` (padrão), `raios`, `reticula`, `grade`, `arcos`; `cor`: `fundo`, `acento`, `acento_2`; `pessoa`: `recorte` ou `silhueta` | Pessoa recortada sobre um fundo novo do estilo (corte seco). 0,8–6 s. Só em tela cheia. Veja 5.2. |
| `contorno-pessoa` | `traco`: `tracejado` ou `luz`; `cor`: `acento` ou `texto` | Traço que segue a borda da pessoa, atrás dela. 1–6 s. Só em tela cheia. |
| `texto-contorno` | `texto` (48, obrigatório), `cor`: `texto` ou `acento`; `linha` (sim/não) | A frase contorna a cabeça por cima, parando antes do pescoço e dos ombros; ela se repete só se couber inteira. 1,5–6 s. Só em tela cheia. |
| `clones-pessoa` | `copias` (1 a 3), `atraso_s` (0 a 0,6), `cenario`: `video`, `liso`, `degrade` | Cópias da pessoa saem de trás dela e repetem o gesto com atraso. 1–5 s. Só em tela cheia. |
| `hud-rastreamento` | `rotulo` (10, padrão `FACE`), `detalhe`: `completo` ou `simples` | Mira e leitura do rastreamento real do rosto. 0,8–5 s. |
| `prompt-digitando` | `texto` (90, obrigatório), `rotulo` (20, padrão `Prompt`) | Caixa de pedido à IA: digita de 0,6 s até 0,8 s antes do fim e envia 0,5 s antes do fim. 2,4–8 s. Seção 5.3. |
| `comentario-cta` | `palavra` (16, obrigatório), `chamada` (28), `arroba` (31; vazio = o do perfil) | Caixa de comentário: a palavra é digitada (0,6 s), enviada (1,4 s) e curtida (2,0 s). 2,4–6 s. |
| `notificacao` | `variante`: `notificacao` ou `mensagem`; `titulo` (28), `texto` (70), `app` (18), `icone`, `hora` (8) | Aviso que desce (selo em 0,6 s) ou balão de mensagem (sai dos três pontinhos em 0,6 s). 1,6–5 s. |
| `card-app` | `nome` (22, obrigatório), `descricao` (40), `icone`, `selo` (12), `risco`: `nenhum`, `riscar`, `riscar-e-tirar` | Ícone + nome de um app genérico. Em 0,6 s o ícone pula (ou é riscado); `riscar-e-tirar` tira o risco em 1,2 s. 1,6–5 s. |
| `timeline-editor` | `titulo` (24), `clipes` (lista de 1 a 4, cada um até 12, obrigatório) | Linha do tempo de editor: clipes caem em 0,6 s, lâmina corta em 1,2 s. 2–6 s. |
| `cursor-clique` | `botao` (20, obrigatório), `botao_depois` (20) | Cursor anda até o botão e clica em 0,6 s. 1,2–4 s. |
| `menu-lateral` | `titulo` (20), `itens` (lista de 2 a 6, cada um até 18), `atual` (1 a 6) | Menu com o item atual realçado; o realce salta para ele em 0,6 s. 1,6–6 s. |
| `palavra-por-batida` | `palavras` (lista de 2 a 6, cada uma até 12, obrigatório), `placa`: `nenhuma` ou `acento`; `fundo` | Uma palavra a cada 0,40 s, troca seca. Comece no quadro da 1ª palavra. 1,2–4 s. |
| `palavra-pendulo` | `palavras` (lista de 1 a 3, cada uma até 12, obrigatório), `fundo` | Palavra pendurada que balança e assenta; uma a cada 0,6 s. 1,4–4 s. |
| `palavra-rolante` | `prefixo` (18), `opcoes` (lista de 2 a 5, cada uma até 14, obrigatório), `final` (14, obrigatório), `fundo` | Tambor que completa a frase do prefixo e para na final em 1,2 s: alinhe com a fala da final. 1,6–4 s. |
| `texto-decodifica` | `texto` (18, obrigatório), `rotulo` (28), `fundo` | Letras embaralhadas que resolvem até 0,9 s. 1,6–4 s. |
| `frase-reorganiza` | `antes` (32, obrigatório), `depois` (32, obrigatório), `destaque` (32; palavras de `depois`), `fundo` | Em 1,0 s a frase `antes` vira a `depois` (as palavras em comum deslizam); sublinhado no destaque em 1,5 s. 2,4–5 s. |
| `numero-gigante` | `valor` (número, obrigatório), `casas_decimais`, `prefixo` (6), `sufixo` (8), `rotulo` (32), `fundo` | Número enorme sem card, dígitos de odômetro que travam até 1,2 s. 2–5 s. |
| `palavra-janela` | `palavra` (10, obrigatório), `cor`: `fundo`, `acento`, `superficie` | Transição: a tela fecha numa cor do estilo com o vídeo **dentro das letras** e abre de volta. Começo num corte ou batida. 1,4–5 s. |
| `fitas-cruzadas` | `texto` (24, obrigatório), `texto_2` (24) | Duas fitas em X com o texto correndo. Lançamento, novidade, promoção. 1,2–4 s. |
| `logo-revelacao` | `nome` (18, obrigatório), `subtitulo` (28), `fundo` | Símbolo da marca (logo do perfil) entra e o nome sai de trás dele em 0,5 s. 1,6–5 s. |
| `card-vidro` | `variante`: `avaliacao` ou `info`; `titulo` (24), `texto` (40), `nota` (0 a 5), `icone` | Card de vidro fosco sobre o vídeo; na avaliação, a nota e as estrelas fecham em 0,8 s. 1,6–5 s. |
| `pilula-morph` | `pilula` (16, obrigatório), `titulo` (24), `texto` (40), `botao` (16) | Pílula que vira card em 0,6 s e botão em 1,6 s (sem botão, volta a pílula). 2,6–6 s. |

### 5.1 Quando usar os blocos do V04

- **Ênfase: escolha pelo que a fala faz**, não pelo gosto. Corrige ou troca uma ideia → `palavra-riscada`. Descarta opções até a certa → `palavra-roleta`. Fecha com uma palavra forte → `titulo-impacto` (no máximo 1 ou 2 por vídeo). Marca a palavra que importa → `circulo-desenhado` ou `sublinhado-desenhado`. Aponta para algo na tela → `seta-desenhada` ou `moldura-tracejada`. Dá nome ao trecho → `rotulo-pilula`. Erro, falha, tecnologia → `texto-glitch`. Nome, lugar, clima noturno → `texto-neon`. Palavra-tema que merece a tela → `texto-espalhado`. Na dúvida, `enfase-palavra`.
- **Pelo estilo:** os traços à mão (`circulo-desenhado`, `sublinhado-desenhado`, `seta-desenhada`, `palavra-riscada`, `moldura-tracejada`) servem em todos, mas no Pop/Cor (`ornamento: "rabisco"`) eles saem soltos e "fervendo", como na referência. `texto-glitch`, `glitch-rgb` e `scanlines` combinam com Tech/Mono e Pop/Cor; evite no Editorial, que pede `frase-desfoque`, `borrao-movimento`, `grao-filme` e o marca-texto (`traco: "marca-texto"`).
- **Variedade:** não repita o mesmo bloco de ênfase mais de 2 vezes num vídeo curto; alterne com `enfase-palavra`, com outros blocos do catálogo e com respiros (o QA avisa `densidade-variedade` quando poucos tipos se repetem no vídeo todo). Os blocos de efeito (glitch, zoom, rasgo, texto-glitch, neon, título de impacto) cansam rápido: 1 ou 2 por vídeo.
- **Transições:** só num corte (`juncoes[].t`), com o bloco começando **no** quadro do corte. O borrão é a mais discreta e serve em qualquer estilo; o rasgo, no máximo uma por vídeo.
- **Texturas** (`grao-filme`, `scanlines`, `vinheta`): eventos `overlay_ambiente` longos, em tela cheia. O grão pode cobrir o vídeo todo (leve); as scanlines, só alguns segundos; a vinheta, um trecho sério. Elas não escondem a legenda nem disputam atenção, mas uma de cada vez.

### 5.2 Efeitos com máscara e rastreamento (V07)

São os efeitos mais caros e mais chamativos do catálogo. Cada um precisa de um motivo **na fala**; sem motivo, não use. No máximo 2 ou 3 por vídeo, nunca dois seguidos, nunca um em cima do outro, e sempre num trecho em tela cheia (com outro layout o `compor` tira o efeito e avisa `efeito-fora-da-tela-cheia`).

- **`fundo-trocado`: a fala muda de registro.** "E se eu fosse médico?", "agora imagina no escritório", "no mundo real...": a pessoa fica e o mundo em volta troca, num corte seco. Cubra a frase que vira a chave (ou a pausa logo depois dela) e saia quando o novo assunto começa. `pessoa: "silhueta"` só quando a fala esconde quem é ("um cliente me disse", "imagina alguém que..."). Cenário pelo estilo: `grade` e `reticula` no Tech/Mono, `liso` e `degrade` no Editorial, `raios` e `arcos` no Creator e no Pop/Cor.
- **`contorno-pessoa`: a fala aponta para a própria pessoa.** "Eu", "olha pra mim", "quem faz isso sou eu", uma apresentação. `luz` para revelação e momento solene; `tracejado` para "recorte", "seleção", "edição" (combina com assunto de edição e IA).
- **`texto-contorno`: uma frase-assinatura que merece girar em volta da pessoa.** O fechamento, o bordão, o nome do método. A frase é a fala resumida (a legenda some enquanto ela repete a fala) e curta: o caminho em volta da cabeça tem uns 500 a 800 px, onde cabem de 16 a 25 caracteres. Frase longa demais sai com a fonte menor.
- **`clones-pessoa`: a fala multiplica.** "Eu faço três coisas ao mesmo tempo", "imagina 10 de mim", "cada versão de você". O número de cópias segue a fala quando ela diz um número (até 3).
- **`hud-rastreamento`: a fala é sobre máquina olhando, IA, análise, câmera.** "A IA faz", "o algoritmo vê", "reconhecimento". Os números na tela são reais (confiança, posição, ângulo do rosto); `rotulo` curto (`IA`, `FACE`, `ALVO`).

**Quando o recorte é ruim, o efeito degrada sozinho.** O `compor` mede a máscara de cada trecho antes de gerar o recorte. Vídeo de baixa resolução (WhatsApp, prints de tela), `fundo-confunde-mascara` na conferência da gravação, a pessoa saindo do quadro ou a máscara ruim só naquele trecho (mão passando rente à cabeça, cadeira grudada) fazem o efeito cair na versão sem recorte e o `compor` avisa `efeito-sem-recorte`, com o motivo e as medidas: `fundo-trocado` vira uma janela em volta da cabeça, contorno e texto viram um arco em volta da cabeça, clones somem. O HUD só depende do rosto e some se o rastreamento do rosto for ruim. Diante do aviso: aceite a versão sem recorte se ela ainda serve à fala, mova o efeito para um pedaço do trecho sem o problema (o aviso diz a causa) ou troque por um bloco sem máscara (`enfase-palavra`, `rotulo-pilula`). Se o problema é a gravação, diga ao criador como gravar da próxima vez (`references/gravacao.md`).

O look do trecho (seção 10) vale também na pessoa recortada e nas cópias.

### 5.3 Interfaces recriadas (V08)

São telas genéricas desenhadas com o estilo (cores, fontes, raios e sombra dele), sem marca, logo ou tela de nenhum app real. Servem quando **a fala descreve uma ação numa tela**; sem essa ação na fala, não use. Os textos vêm da fala (resumida), nunca inventados para enfeitar. No máximo 2 ou 3 por vídeo, nunca duas seguidas, e uma por vez.

| A fala diz… | Interface | Parâmetros a partir da fala |
| --- | --- | --- |
| "pedi pra IA…", "é só escrever…", "você digita…", "a IA faz" (mostrando o pedido) | `prompt-digitando` | `texto`: o pedido, curto (até ~35 caracteres por segundo de digitação; o bloco digita de 0,6 s até 0,8 s antes do fim). `rotulo`: para quem é o pedido, genérico (`Para a IA`, `Prompt`), nunca o nome de um produto. |
| "comenta X aqui embaixo", "escreve X nos comentários" | `comentario-cta` | `palavra`: a palavra que a pessoa pede, igual à fala. `chamada`: a frase do pedido. |
| "chegou uma mensagem", "o cliente me mandou…", "recebi um aviso" | `notificacao` (`mensagem` para conversa; `notificacao` para aviso de sistema, venda, agenda) | `titulo`: quem mandou ou o assunto; `texto`: o que a fala conta da mensagem; `app`: tipo genérico (`Mensagens`, `Vendas`, `Agenda`), nunca o nome de um app real. |
| "instala esse app", "a ferramenta que eu uso", "o aplicativo X" | `card-app` | `nome`: o nome que a pessoa diz só se for genérico ou dela; para um produto de outra empresa, descreva (`Editor de vídeo`). `selo`: o que a fala diz (`Grátis`, `Novo`). |
| "parei de usar…", "esquece aquele app", "não precisa mais de…" | `card-app` com `risco: "riscar"` (ou `riscar-e-tirar` quando a fala volta atrás: "não, ainda uso") | O que a pessoa largou, descrito de forma genérica. |
| "editei", "cortei", "a IA montou o vídeo", "a linha do tempo" | `timeline-editor` | `clipes`: as partes do vídeo de que a pessoa fala (gancho, exemplo, CTA…), até 4. Alinhe o corte (1,2 s) com o verbo ("editou", "cortei"). |
| "toque em…", "clica em…", "aperta o botão…" | `cursor-clique` | `botao`: o texto do botão como a pessoa fala. `botao_depois` só quando a fala diz o resultado ("e pronto, instalado"). Comece 0,6 s antes da palavra do botão. |
| "na aba X", "vai em configurações", "agora a parte de…" (seções) | `menu-lateral` | `itens`: as seções que a fala lista; `atual`: a que ela está mostrando. Para andar de seção em seção, um menu por trecho, cada um com o seu `atual`. |
| "checklist", "antes de postar, confira…", itens que vão sendo cumpridos | `lista-progressiva` com `marcador: "check"` | Os itens da fala; cada um é marcado na hora em que é dito (0,4 s entre eles). |
| "me segue", "segue pra parte 2" | `cta-arroba` com `botao_depois: "SEGUINDO"` | `chamada`: o pedido da fala; o botão `SEGUIR` vira `SEGUINDO` em 1,0 s. |

- **Zona:** as interfaces usam o terço superior por padrão e cabem também no centro, no terço inferior, acima da legenda e na área livre dos layouts (`metade-inferior`, `metade-superior`, `janela`, seção 9). Se não couberem no tamanho natural, elas encolhem inteiras (o texto não quebra diferente). Com o rosto baixo, prefira o terço superior.
- **Legenda:** o pedido, a palavra do comentário, a notificação, o nome do app, o botão e os itens do menu escondem a legenda quando repetem a fala (seção 4). A linha do tempo não esconde.
- **SFX:** tecla usa `tecla-ui`; clique, `click-ui`; envio, `envio-ui`; notificação, `notificacao`; entrada, `whoosh-curto`; curtida e marcação, `pop-seco`. Família que o estilo não usa toca a mais próxima que ele usa (V12: no Editorial, o `pop-seco` vira `tick-sutil`).
- **Ritmo:** cada interface conta como motion pesado. Depois dela, um respiro com só a pessoa e a legenda.

### 5.4 Blocos de mudança de estado (V16)

Vêm da análise do Prompt Motion (`docs/v2/referencias/_prompt-motion-pro.md` no repositório). O que eles têm de diferente: **o bloco muda de estado na frente da pessoa** (uma frase vira outra, uma pílula vira card, a tela vira uma palavra). Por isso pedem uma fala que também muda.

| A fala… | Bloco |
| --- | --- |
| Diz palavras soltas com força, em staccato ("Para. De. Adiar.") | `palavra-por-batida` (`placa: "acento"` no Pop/Cor e no Creator; `nenhuma` no Editorial) |
| Diz uma palavra leve, com humor ou ironia ("leve, solto, fácil") | `palavra-pendulo` |
| Completa uma frase passando por opções até a certa ("feito pra vendas, pra times… pra VOCÊ") | `palavra-rolante` (o `palavra-roleta` é para opções soltas, sem frase em volta) |
| Revela um segredo, código, senha ou nome escondido | `texto-decodifica` (casa com o Tech/Mono) |
| Transforma uma ideia em outra que reaproveita palavras ("qualquer vídeo bruto" → "vídeo pronto em minutos") | `frase-reorganiza`. Sem palavra em comum, `palavra-riscada`. Comece ~1 s antes da 2ª frase. |
| Tem um número que é o assunto do trecho | `numero-gigante` (o `card-numero` quando o número é um dado entre outros). Comece ~1,2 s antes de dizer o número. |
| Abre um capítulo ou resume o trecho numa palavra | `palavra-janela`, no máximo 1 por vídeo, num corte. Palavras de 3 a 6 letras. |
| Anuncia lançamento, novidade, promoção, "últimas vagas" | `fitas-cruzadas`, no máximo 1 por vídeo. Nunca em fala calma. |
| Se apresenta ("eu sou o…") ou fecha antes do CTA | `logo-revelacao` |
| Cita uma nota, avaliação ou prova ("nota 4,9 dos alunos") | `card-vidro` (`avaliacao`); para um aviso leve, `info`. Mais elegante que a `notificacao`: combina com Editorial e Tech/Mono. |
| Dá um lembrete ou dica que se desdobra ("anota aí: posta às 18h") | `pilula-morph`; `botao` só quando a fala pede uma ação. |

- **Um por vez e com respiro:** cada um destes conta como motion pesado. Não ponha dois seguidos.
- **Legenda:** como nos outros, a legenda some enquanto o bloco repete a fala (seção 4); o número gigante esconde só as frases repetidas, como o card de número.

O catálogo completo (descrição de cada bloco, SFX e zonas permitidas) está em `$MOTOR/motion/catalogo.json`.

## 6. Formato do `decupagem.json`

```json
{
  "versao": 1,
  "projeto": "2026-12-05-formato-2-0",
  "estilo": "dinamico-creator",
  "resumo": "O criador mostra o formato montado em tempo real, com dois exemplos, e fecha com CTA.",
  "legenda": { "ativa": true },
  "trilha": "after-party",
  "eventos": [
    { "id": "e01-gancho", "tipo_momento": "gancho", "inicio": 0.1, "fim": 2.6,
      "bloco": "gancho-cinetico", "nivel": 1, "zona": null,
      "parametros": { "texto": "ESSE FORMATO VAI TOMAR SUA TELA", "destaque": "SUA TELA" },
      "fala": "Esse novo formato de conteúdo vai aparecer cada vez mais na sua tela.",
      "nota": "Promessa do vídeo no primeiro segundo." },
    { "id": "e04-punch-seco", "tipo_momento": "virada", "inicio": 11.1, "fim": 12.5,
      "bloco": "punch-in-olhos", "nivel": 1, "zona": null, "parametros": { "modo": "seco" },
      "fala": "Por quê? Porque um minuto de animação" },
    { "id": "e05-custo", "tipo_momento": "numero_dado", "inicio": 13.6, "fim": 16.4,
      "bloco": "card-numero", "nivel": 1, "zona": null,
      "parametros": { "valor": 10000, "prefixo": "R$", "sufixo": "+", "rotulo": "por minuto de animação" },
      "fala": "custava milhares de reais para um motion design" },
    { "id": "e08-aurora", "tipo_momento": "lista_passos", "inicio": 27.3, "fim": 32.9,
      "bloco": "lista-progressiva", "nivel": 1, "zona": null,
      "parametros": { "titulo": "Residencial Aurora", "itens": ["4 min a pé do metrô", "72 m² de suíte", "Varanda gourmet"] } },
    { "id": "e13-flash", "tipo_momento": "transicao", "inicio": 50.8, "fim": 51.3,
      "bloco": "flash-transicao", "nivel": 1, "zona": null, "parametros": { "tom": "claro" },
      "nota": "No quadro do corte que abre o fechamento." },
    { "id": "e15-cta", "tipo_momento": "cta", "inicio": 52.1, "fim": 57.8,
      "bloco": "cta-arroba", "nivel": 1, "zona": "terco-superior",
      "parametros": { "chamada": "Toque em Saiba Mais", "botao": "SAIBA MAIS" },
      "nota": "No terço superior: o rosto fica baixo no quadro." }
  ],
  "extras": []
}
```

Campos do plano: `legenda` (`ativa`; opcional `linha_base_pct`, seção 4), `trilha` (opcional, seção 8), `layout` (opcional, seção 9), `eventos`, `extras`.

Campos de cada evento: `id` (único, minúsculas com hífen, vira a pasta da instância), `tipo_momento`, `inicio`, `fim`, `bloco` (id do catálogo; `null` no nível 3), `nivel` (1, 2 ou 3), `parametros`, `zona`; `fala` e `nota` (vão para o `plano.md` legível, que o `compor` gera: não edite o `plano.md`; **obrigatórias no nível 3**), `legenda` (`auto`, `manter` ou `ocultar`: a legenda enquanto o evento está na tela; seção 4), `cena`, `camada` e `padrao` (nível 3; `references/cena-sob-medida.md`). Extras: `references/extras.md`.

## 7. Como calcular os tempos

1. Ache a frase em `timeline.json → transcricao.palavras` (compare sem pontuação e sem maiúsculas).
2. `inicio` = `inicio` da primeira palavra − 0,1 (nunca antes de 0,1 s); `fim` = `fim` da última palavra da ideia, puxado para a faixa de duração do bloco.
3. Flash: `inicio` = o `juncoes[].t` mais próximo antes da frase nova; `fim` = `inicio` + 0,5.
4. CTA: termina 0,05 s antes de `duracaoS` e dura no máximo 6 s.
5. Depois de mudar cortes, os tempos mudam: recalcule o plano a partir da timeline nova.

## 8. Trilha (sem música do usuário)

Escolha a trilha pelo **clima do vídeo** e ponha o id no plano (`"trilha": "<id>"`). Sem o campo, o `mixar` sorteia (pelo nome do projeto) uma das faixas que combinam com o estilo, e vídeos diferentes saem com trilhas diferentes. A lista está em `$MOTOR/som/catalogo.json` → `faixas[]` (`id`, `titulo`, `clima`, `energia` de 1 a 5, `bpm`).

| O vídeo é... | Procure `clima` | Energia |
| --- | --- | --- |
| dica rápida, lista, novidade, "olha isso" (o normal no Creator) | `energetico`, `pulso-forte`, `moderno` | 3–5 |
| tutorial calmo, tecnologia, explicação longa | `moderno`, `minimal-tech`, `pulso-leve` | 3 |
| bem-humorado, bastidor, antes e depois leve | `divertido`, `energetico` | 4 |
| história pessoal, conquista, depoimento | `inspirador`, `emocional` | 2 |
| relaxado, rotina, "um dia comigo" | `calmo`, `lo-fi` | 2 |
| polêmica, alerta, erro que custa caro | `tenso`, `misterioso` | 1–2 |

- O pedido do usuário vence ("quero uma música mais calma"); a música dele (`musica receber`) vence tudo.
- Id que não existe: o `mixar` para com `trilha-inexistente` e lista os ids na `dica`.
- Trocar a trilha depois ("outra música"): mude o `trilha` do plano e refaça `mixar` → `compor` → `renderizar`.

## 9. Layout do vídeo

O layout diz onde a pessoa fica no quadro. Sem o campo `layout` no plano, o `compor` usa o layout do
estilo (Tech/Mono: `metade-inferior`; Pop/Cor: `janela`) **só enquanto um bloco ocupa a área livre**
(card, lista, número, gancho, ênfase, CTA, print sobreposto): o vídeo abre o layout no máximo 0,3 s antes
do bloco entrar e volta para `tela-cheia` quando ele sai. Só blocos a até 0,3 s um do outro ficam num
trecho só; com um buraco maior, o vídeo volta para a tela cheia no meio. Callout, punch-in, texto atrás
da pessoa e barra de progresso não abrem layout. Nos outros estilos, tudo fica em `tela-cheia` (o vídeo
de sempre). A transição do layout dura no máximo 0,3 s.

**Layout dividido nunca com a área livre vazia** (V11): metade ou fundo vazio é "layout sem sentido".
Ao pôr um trecho no plano, siga a mesma regra: um layout com área livre (`metade-*`, `janela`, `pip`)
começa no máximo 0,3 s antes do bloco que a ocupa e acaba no máximo 0,3 s depois dele sair; num buraco
maior entre dois blocos, divida o trecho e volte para `tela-cheia`. O `compor` avisa `layout-area-vazia`
e o QA reprova a área livre sem conteúdo visível por mais de 0,3 s (medida nos quadros). Um bloco
pequeno (pílula, palavra riscada) numa metade inteira também parece vazio: prefira um bloco que ocupe a
área (card, número, lista) ou deixe esse bloco na tela cheia. Troque o layout de um trecho quando a troca **ajuda a contar** a fala,
não para enfeitar: no máximo uma troca a cada 4 a 8 s (no `intenso`, a cada 3 a 8 s). Todo trecho leva `fala` e `nota` (seção 3.1).

| Layout | O que é | Quando usar |
| --- | --- | --- |
| `tela-cheia` | A pessoa ocupa o quadro. Único layout com punch-in. | Gancho, frase de impacto, emoção, CTA olho no olho. |
| `metade-inferior` | Tela dividida: pessoa embaixo, metade de cima livre para os blocos, legenda na linha da divisão. | Explicação com dado, gráfico, lista ou print que precisa de espaço (padrão do Tech/Mono). |
| `metade-superior` | O contrário: pessoa em cima, blocos embaixo. | Variar a tela dividida num trecho longo, ou quando o bloco lê melhor embaixo. |
| `janela` | A pessoa num cartão 3:4 com cantos e sombra sobre o fundo do estilo; os blocos ficam no fundo acima dele. | Trecho de "aula" com lista, passos ou números (padrão do Pop/Cor). |
| `grade` | 2 a 4 cópias do mesmo vídeo, cada uma com um `look` e um rótulo curto. | Antes/depois de cor ou de edição (2 cópias empilhadas), "qual filtro?" (4 cópias). Trecho curto (1 a 3 s). |
| `pip` | Janelinha da pessoa no canto de baixo, por cima de print ou B-roll em tela cheia. | Quando a pessoa comenta o que está no print/B-roll: ponha o trecho `pip` **igual** ao do extra `tela_cheia`. |

Formato (tempos no tempo editado, como os eventos):

```json
"layout": {
  "padrao": "metade-inferior",
  "trechos": [
    { "inicio": 0, "fim": 3.2, "layout": "tela-cheia",
      "fala": "você está editando errado", "nota": "Gancho olho no olho: a pessoa inteira." },
    { "inicio": 21.4, "fim": 23.0, "layout": "grade", "copias": 2,
      "looks": ["pb", "nenhum"], "rotulos": ["ANTES", "DEPOIS"],
      "fala": "olha a diferença da cor", "nota": "Ela compara a cor: as duas versões lado a lado." },
    { "inicio": 40.1, "fim": 46.0, "layout": "pip",
      "fala": "nesse print aqui", "nota": "Ela comenta o print: a pessoa vira a janelinha." },
    { "inicio": 52.0, "fim": 58.0, "layout": "tela-cheia", "transicao": "seca",
      "fala": "agora é com você", "nota": "CTA olho no olho: volta a pessoa inteira." }
  ]
}
```

- `fala` e `nota` são **obrigatórios** em cada trecho (V11): a `fala` é o que se ouve no trecho (conferida com a transcrição) e a `nota` diz por que a troca ajuda a contar aquela frase.
- `padrao` (opcional) vale no vídeo todo fora dos trechos, **mesmo sem bloco** (a área livre fica vazia onde não houver bloco). Só ponha se o usuário pediu um layout no vídeo todo; sem ele, vale a regra do estilo acima.
- Trechos sem sobreposição e com pelo menos 1 s (abaixo disso o `compor` avisa `layout-curto`).
- `copias` (2 a 4, padrão 4), `looks` (`nenhum`, `pb`, `tinta`, `moody`, `quente`, `frio`, `contraste`, na ordem cima-esquerda primeiro; os mesmos filtros da seção 10) e `rotulos` (até 16 caracteres) só existem na `grade`.
- `transicao`: `animada` (padrão; o vídeo desliza do layout anterior em cerca de meio segundo) ou `seca` (troca no corte). Use `seca` quando a troca cai num corte da edição ou quando dois trechos estão a menos de 0,5 s um do outro.
- O rosto nunca é cortado: o `compor` enquadra a cabeça inteira dentro da área do layout. Se não couber (rosto muito perto da câmera), ele avisa `layout-rosto-cortado`; volte o trecho para `tela-cheia`.

Blocos e legenda com layout:

- Use a zona `area-livre` nos blocos: é a área do quadro sem a pessoa (a metade de cima na `metade-inferior`, o fundo acima da janela). As zonas `terco-superior`, `centro` e `terco-inferior` que caem em cima da pessoa são trocadas por `area-livre` (aviso `zona-trocada-pelo-layout`). Na `grade` e no `pip` não há área livre: use poucos blocos nesses trechos.
- Não ponha um bloco atravessando uma troca de layout (aviso `bloco-cruza-layout`): faça o bloco começar e acabar dentro do trecho.
- Punch-in só em `tela-cheia`: fora dela o `compor` tira o punch-in (aviso `camera-fora-da-tela-cheia`). O mesmo vale para as transições que mexem na imagem da pessoa, `zoom-impacto` e `borrao-movimento` (aviso `transicao-fora-da-tela-cheia`): num layout, use `flash-transicao`, `glitch-rgb` ou `rasgo-papel`.
- A legenda acompanha o layout sozinha (na linha da divisão nas metades e na grade; fora da pessoa nos outros) e quebra a frase na troca de layout. Não precisa de `linha_base_pct`.

## 10. Looks de cor

Um look muda a cor da imagem num trecho (R2 "moody", R3 P&B e vermelho, R4 frio). É uma **virada forte de registro**, rara: passado contra presente, revelação ou choque, troca de assunto. Sem uma dessas viradas na fala, não ponha look (regra do dono, V11: "a cor foi mudada sem necessidade").

**Teto por vídeo** (em qualquer densidade; o `compor` recusa acima dele): até **2 trechos de look** (`pb`, `tinta`, `moody`, `quente`, `frio`) e, à parte, até **2 `flash-cor`** num vídeo de até cerca de 60 s; a cada minuto a mais, +2 de cada. Os looks **não contam** para a meta de eventos por minuto (seção 3.1).

Motivo fraco e motivo forte (a `nota` tem de dizer a virada):

| Fraco (não ponha look) | Forte (look cabe) |
| --- | --- |
| `moody` em "custava milhares de reais" (o custo é informação, não virada de tom) | `pb` de "Antes, quase ninguém fazia isso" até o "E hoje", com `flash-cor` no "hoje": passado contra presente |
| `quente` nas "varandas gourmet" (descrição do produto) | `tinta` em "ficou horrível": o choque, o vilão da história |
| `frio` numa explicação clínica qualquer (o assunto não virou) | `flash-cor` em "1 milhão" quando o preço é a revelação do vídeo |
| `quente` no convite final "me manda uma mensagem" (fechamento comum) | `pb` na lembrança "quando comecei, editava 4 horas" e volta à cor na troca de assunto |

| Look | O que faz | Quando usar (ligado à fala) | Pele |
| --- | --- | --- | --- |
| `pb` | Preto e branco com um pouco de contraste. | Passado, "antes", "era assim", memória, o jeito velho de fazer, um fato sério. Volte à cor quando a fala volta ao presente ("hoje", "agora"). | Estilizado (sem cor, de propósito) |
| `tinta` | Monocromático na cor do estilo (vermelho no Pop/Cor e no Creator). | Alerta, erro, perigo, raiva, "nunca faça isso", o vilão da história. Trecho curto (1 a 4 s). | Estilizado |
| `moody` | Mais escuro, menos saturado e com vinheta. | Confissão, problema, tensão, dúvida, "a parte que ninguém conta", pausa dramática antes da virada. | Protegida: continua pele |
| `quente` | Puxa para o laranja, um pouco mais vivo. | Conquista, acolhimento, resultado bom, "deu certo", lembrança boa, fechamento. | Protegida |
| `frio` | Sombras azuladas, pele quase intacta. | Análise, explicação técnica ou clínica, distância, "o lado ruim", desmentir um mito. | Protegida |
| `flash-cor` | Banho de uma cor do estilo que sobe em 2 quadros e se apaga. | A palavra de impacto, a revelação, a volta do P&B para a cor ("E hoje..."), o "BUM" de um número. 0,3 a 1,5 s, em cima da palavra. | Estilizado (curto) |

Regras:

- **Quantos looks**: o teto acima (2 trechos + 2 `flash-cor` por ~60 s), igual em todos os níveis; a maior parte do vídeo fica na cor original. O `intenso` não pede mais looks: a densidade vem dos blocos, cenas, layout e câmera. Nunca dois looks seguidos sem a fala mudar de assunto ou de tom, e todo trecho leva `fala` e `nota`.
- **Cubra a frase inteira** (comece na primeira palavra e termine na última, com os tempos de palavra do `transcricao.json`). Abaixo de 1 s o `compor` avisa `look-curto` (menos o `flash-cor`, que é curto de propósito; acima de 1,5 s ele avisa `flash-cor-longo`).
- **Prefira os looks do estilo** (`camera_e_legenda.looks.sugeridos` no `estilo.json`): Creator `flash-cor`, `pb`, `quente`; Editorial `moody`, `pb`, `quente`; Tech/Mono `pb`, `frio`; Pop/Cor `pb`, `tinta`, `flash-cor`. Outro look só se a fala pedir muito.
- **Pele**: os looks parciais (`moody`, `quente`, `frio`) foram ajustados para a pele continuar pele. Use-os em trechos longos à vontade. Os estilizados (`pb`, `tinta`, `flash-cor`) mudam a pele de propósito: use em trechos curtos e com motivo claro.
- **Pouca luz** (aviso `pouca-luz` do `rastrear`): evite `moody` e `pb`, que escurecem ainda mais o rosto.
- `pb` seguido de `flash-cor` é a virada clássica "antes → hoje": termine o `pb` com `"transicao": "seca"` exatamente onde o `flash-cor` começa.
- O look vale no vídeo da pessoa (também no recorte do texto atrás da pessoa e nas cópias da grade), não nos blocos, prints, B-rolls nem na legenda. Pode cair em qualquer layout. Numa `grade` com `looks` por cópia, o look do trecho soma com o da cópia: evite os dois juntos.

Formato (tempos no tempo editado, como os eventos):

```json
"looks": {
  "trechos": [
    { "inicio": 8.85, "fim": 16.6, "look": "pb", "transicao": "seca",
      "fala": "antigamente eu editava tudo na mão", "nota": "Ela fala do passado: P&B até o \"hoje\"." },
    { "inicio": 16.7, "fim": 17.6, "look": "flash-cor",
      "fala": "e hoje", "nota": "A virada para o presente: banho de cor no \"hoje\"." },
    { "inicio": 38.2, "fim": 42.15, "look": "frio",
      "fala": "o problema é técnico", "nota": "Explicação técnica: a cor esfria." },
    { "inicio": 50.75, "fim": 53.55, "look": "quente",
      "fala": "e deu certo", "nota": "O resultado bom: a cor esquenta." }
  ]
}
```

- `fala` e `nota` são **obrigatórios** em cada trecho (V11), como nos eventos: a `fala` é conferida com o que se ouve e a `nota` liga o look à frase. Um look sem motivo é recusado.
- `cor` (só `tinta` e `flash-cor`): nome de uma cor do estilo (`alerta`, `acento`, `acento_2`...) ou `#RRGGBB`. Sem ela vale a do estilo (`camera_e_legenda.looks.cor_tinta`/`cor_flash`). Uma cor que não existe vira o aviso `look-cor-desconhecida`.
- `transicao`: `animada` (padrão; entra e sai em cerca de 0,3 s) ou `seca` (liga e desliga no corte). Use `seca` quando o look começa ou termina num corte, ou colado em outro look.
- Trechos sem sobreposição. Trocar um look é barato: o `compor` só reescreve o HTML (o vídeo base não é refeito).
