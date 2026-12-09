# Checklist de QA e autocorreção

Use depois de cada `compor` que vai virar render e, sempre, antes de entregar o MP4.
O QA mede a composição no Chrome (quadro a quadro), o áudio e o MP4. Ele não julga
gosto: aponta o que quebra a regra, o instante e a camada onde corrigir.

## 1. Rodar

```sh
seueditor qa <projeto> --json             # composição + audio-final.wav (antes do render)
seueditor qa <projeto> --final --json     # + o MP4 de prontos/ (última versão; --versao vN para outra)
```

- O envelope sai com `ok: true` mesmo reprovado. Olhe `dados.aprovado` e o aviso `qa-reprovado`.
- O relatório fica em `projetos/<p>/qa.json` (o mesmo que `dados`) e as folhas de risco em
  `projetos/<p>/trabalho/qa/folhas/*.png`.
- Leva de 10 a 20 s para um vídeo de 1 min. Use `--sem-folhas` só para conferir rápido no meio de um ajuste.

## 2. Ler o `qa.json`

Cada item de `itens[]`:

| Campo | O que é |
|---|---|
| `regra` | o que foi conferido (tabela da seção 4) |
| `categoria` | `visual`, `ritmo`, `sincronia`, `audio` ou `mp4` |
| `estado` | `ok`, `falha` (tem que corrigir) ou `aviso` (olhe e decida) |
| `t`, `inicio`, `fim` | instante e trecho no **tempo editado** (o da timeline e do vídeo final), em segundos |
| `camada` | onde corrigir: `cortes`, `plano`, `legenda`, `rastreamento`, `mixagem`, `composicao` ou `render` |
| `instancia` | o evento do `decupagem.json` (ex.: `e08-preco`), o extra ou `legenda-1` |
| `mensagem`, `dica` | o problema em PT-BR e o caminho da correção |
| `medidas` | os números (px de invasão, razão de contraste, LUFS, palavra, candidato do corte...) |

Corrija as falhas em ordem de camada, **da mais de baixo para a mais de cima**: `cortes` →
`plano` → `legenda` → `mixagem` → `render`. Uma mudança de corte muda todos os tempos depois
dela, então corrigir o plano antes de corrigir o corte é trabalho perdido.

## 3. Inspecionar as folhas de risco

O QA não vê tudo. Abra as folhas (são imagens: leia cada uma) e confira com os próprios olhos:

- `problemas.png`: cada falha e aviso (o pior quadro e, em trechos longos, o começo e o fim).
  Retângulo **vermelho** = falha, **laranja** = aviso; **ciano** = safe area; **magenta** = olhos e boca.
- `gancho.png`: os primeiros 2,5 s, de 0,5 em 0,5 s. O gancho prende? O texto é legível já no primeiro quadro?
- `transicoes.png`: o quadro antes e o depois de cada junção, entrada de extra e cena em tela cheia. Cada célula é o quadro exato do instante do rótulo.
  Procure pulo de enquadramento, piscada preta, extra que entra fora de hora.
- `rastreamento.png`: começo, meio e fim de cada bloco que segue o rosto. O bloco acompanha a pessoa?
  Texto atrás da pessoa aparece recortado certo?

O que só o olho pega (não vira item no `qa.json`): texto cortado ou com erro de digitação, bloco que
não combina com a fala, máscara da pessoa vazando, B-roll que não tem a ver com o trecho, legenda
legível mas feia. Se achar algo assim, corrija na camada certa como se fosse uma falha.

Se as folhas vierem com o aviso `folhas-sem-render`, elas mostram o vídeo base (sem blocos nem legenda;
as caixas medidas vão desenhadas). Gere o rascunho (`seueditor previa <p> --rascunho`) e rode o QA de novo.

## 4. Como corrigir cada regra

Depois de qualquer correção, siga a **sequência de recomposição** a partir da camada mexida
(seção 5) e rode o QA de novo. Não afrouxe uma regra para passar; se achar que a regra está errada
para o caso, explique ao usuário e registre uma nota no aprendizado
(`seueditor aprendizado gravar --secao visual --nota "..."`).

### Visual (camada `plano`, `legenda`, `rastreamento`, `composicao`)

| Regra | Correção |
|---|---|
| `safe-zone` (bloco) | No `decupagem.json`, troque a `zona` do evento (`terco-superior`, `centro`, `acima-da-legenda`...) ou encurte o texto do parâmetro. Pelos lados, vale um quadro só (V11): uma entrada que cresce ou desliza para fora da safe é defeito do bloco; avise. |
| `safe-zone` (legenda) | O `compor` sempre põe a legenda dentro da safe area: componha de novo. Se repetir, confira `tokens.safe_area` e `camera_e_legenda.legenda.linha_base_pct` do estilo. |
| `rosto` (bloco cobre olhos/boca) | Mude a `zona` do evento para longe do rosto (normalmente `terco-superior`), mude o trecho ou troque o bloco. Callouts (`ancorado-rosto`) apontam para o rosto, não em cima dele: se cobrirem, escolha um trecho com o rosto mais estável. |
| `rosto` (legenda cobre) | Componha de novo (a legenda desvia de olhos e boca). Se o `compor` avisou `legenda-sem-posicao-livre`, libere espaço: mova ou encurte o bloco do mesmo trecho. |
| `rosto-coberto` (aviso) | Olhe na folha. Se a pessoa some atrás do bloco, mude a `zona`. |
| `colisao-legenda` | Componha de novo. Se o bloco sai da própria zona (texto longo), encurte o texto ou mude a `zona`. |
| `legenda-troca-tela-cheia` | Componha de novo (a legenda quebra a frase na entrada e na saída da tela cheia). Se persistir, ponha o início ou o fim da cena numa pausa da fala. |
| `colisao-blocos` | Separe os dois no tempo ou ponha cada um numa zona. |
| `disputa-atencao` | Um bloco principal por vez: encurte um deles ou separe no tempo. |
| `contraste-legenda` | A legenda caiu num fundo da mesma cor (camisa branca, parede clara...). Ela já procura sozinha um fundo com contraste; se caiu no claro, é porque um bloco ocupa o lugar bom (o `compor` avisou `legenda-pouco-contraste`). Mude o plano: mude a `zona` do bloco daquele trecho (caso **rosto alto + roupa clara**: blocos no `terco-inferior`, a legenda vai para a parede; `references/direcao-editorial.md`, seção 4) ou tire/troque o bloco (ex.: `texto-atras-pessoa` ocupa a área da cabeça). Em último caso, fixe a altura só deste vídeo com `legenda.linha_base_pct` no plano. Nunca grave `linha_base_pct` no aprendizado para um vídeo só. Sobre um print ou cena em tela cheia, o fundo medido é a imagem composta: se o print repete a fala, descreva o texto dele na `descricao` (a legenda some sozinha) ou ponha `"legenda": "ocultar"` no extra; senão, use o print como card `sobreposto`. Só mexa nas cores/contorno do estilo se o problema se repetir em todo vídeo do usuário. Com a legenda em caixa (`caixa-progressiva`), o contraste é do texto contra a caixa (`medidas.comCaixa`): o fundo do vídeo quase não pesa; se falhar, a caixa está clara ou transparente demais no estilo (`progressiva.fundo`, `progressiva.opacidade_fundo`). |
| `texto-na-borda` | O texto de um bloco com fundo próprio (card de número, lista, antes/depois, CTA, callout, gancho/ênfase com tarja, ou a caixa da legenda `caixa-progressiva`) chega a menos da metade do padding da borda do card em algum quadro (inclusive no meio da contagem do card de número). `medidas.lado` diz qual borda. Encurte o texto do evento ou troque a `zona` por uma mais larga e componha de novo. Se o texto já é curto, é defeito do bloco: numa cópia de nível 2, corrija o ajuste de tamanho; num bloco do catálogo, avise. |
| `etapa-invisivel` | Um bloco com etapas (ex.: `planta-desenhando`) tem uma etapa que não aparece 0,6 s depois do tempo dela: some (opacidade ≤ 0,05), não tem área, sai do quadro ou sai do card (`medidas` traz a ação, o tempo, a caixa e o card). É defeito do bloco (em geral, ele mediu o tamanho ao montar, com o clipe ainda escondido). Numa cópia de nível 2, corrija o bloco e componha de novo; num bloco do catálogo, avise. |
| `contraste-blocos` | O texto de um bloco sem fundo próprio (`gancho-cinetico`, `enfase-palavra`, `texto-atras-pessoa`) ficou sobre um fundo claro (camiseta branca, parede clara) e quase some. Mesma métrica e mínimo da legenda. Se o evento tem `"fundo": "nenhum"`, tire (o padrão `auto` liga a tarja escura sozinho) ou ponha `"fundo": "tarja"` nos `parametros` e componha de novo. Se já tinha tarja (`medidas.veu` > 0) e mesmo assim reprovou, mude a `zona` do evento para uma área mais escura do quadro, sem pisar na legenda (que some enquanto o bloco repete a fala). Não troque a cor do texto do estilo por um vídeo só. |
| `texto-pequeno` | Um texto sai na tela abaixo de 30 px (legenda: 36 px) e fica ilegível no celular. Num bloco de nível 1, encurte o parâmetro (menos letras cabem maiores), mude a `zona` para uma maior ou troque o bloco; os blocos do pacote já têm piso de 30 px, então se repetir com o texto curto é defeito do bloco: mande ao suporte. Numa cena ou bloco de nível 2/3 que você escreveu, suba o `font-size` (mínimo 30 px no tamanho final, depois da escala). Na legenda, veja a `dica` (tamanho do papel no estilo). |
| `contraste-texto` | O texto contra o que está de fato atrás dele (o card, a tarja ou o vídeo) fica abaixo de 3:1, sem contar sombra nem halo. Num bloco de nível 1 sobre o vídeo, mude a `zona` ou o trecho, ou use `fundo: "tarja"`. Numa cena sua, troque a cor do texto pela de contraste do estilo (`--cor-sobre-acento` sobre o acento, `--cor-texto` sobre a superfície). Se a `medidas` mostra um fundo que não é o que aparece atrás do texto na folha (ex.: texto branco sobre etiqueta laranja medido contra o card branco), é medida errada: confira na folha, siga e conte ao suporte. |
| `gancho-medido` | Nada visual começa nos primeiros 3 s: ponha `gancho-cinetico`, um punch-in seco ou texto atrás da pessoa antes de 3 s. |
| `layout-area-vazia` | A área livre de um layout dividido (metade, janela, pip), ou a tela de um print, colagem ou cena que tira a pessoa, fica só com o fundo do estilo por mais de 0,3 s (medido nas fotos dos quadros, sem a legenda). No `decupagem.json`, faça o trecho de `layout` começar e acabar com o bloco (até 0,3 s de folga) ou divida-o e volte para `tela-cheia` no buraco; numa tela sem a pessoa, encurte o trecho para o conteúdo. O `compor` já avisa `layout-area-vazia` pelos tempos do plano. |
| `desequilibrio-horizontal` | O conjunto de um bloco ou cena fica puxado para um lado: o centro da caixa do conteúdo, ou o centro da massa visual (cada elemento pesando pela área), fica a mais de 2% da largura do quadro (~22 px) do centro do quadro, 540 px (limiar provisório, V11). As zonas já são simétricas em volta desse centro (de 150 a 930 px). Texto alinhado à esquerda dentro de um card centrado não conta. Ficam de fora os blocos laterais por natureza (`lateral` no catálogo: callout, seta, cursor, menu lateral, HUD...) e os que têm `lado`/`alinhamento` escolhido no plano. Num bloco do pacote ou numa cena de padrão, é defeito do bloco (avise); numa cena própria, centre o card ou a coluna e use a largura. |
| `layout-enquadramento` | Num trecho com layout (janela, metade, grade, pip), menos de 95% da cabeça cabe na área do vídeo (`medidas` traz o segmento e a fração). A pessoa está perto demais da câmera ou se mexe muito para caber: volte aquele trecho para `tela-cheia` no `layout.trechos` do plano (ou troque `janela`/`pip` por `metade-inferior`, que é mais larga) e componha de novo. |
| `colagem-leitura` | Numa colagem (V09), o texto da mídia aparece a menos de 25% (falha) ou 35% (aviso) do tamanho da tela original (`medidas` traz a leitura e as proporções de cada mídia). Troque para `zoom-em-detalhe` na região que importa, tire mídias da `pilha`, ponha a colagem num trecho de layout `tela-cheia` (onde ela cobre a tela) ou divida em dois extras (`references/extras.md`, seção 4). |
| `fallback-rastreamento` (aviso) | O bloco não achou o rosto e usou a posição fixa. Escolha um trecho com rosto estável, outro bloco, ou aceite. |
| `erros-pagina` (aviso) | Componha de novo (com o lint). Se repetir, é bug: mande ao suporte. |
| `folhas-sem-render` (aviso) | Gere o rascunho e rode o QA de novo (seção 3). |

### Ritmo (camada `plano`)

| Regra | Correção |
|---|---|
| `gancho` | Igual ao `gancho-medido`: o plano precisa de um evento visual antes de 3 s. |
| `motion-pesado` | Motion pesado seguido além de `movimento.ritmo.max_motion_seguido_s` (+2 s para falha). Tire ou encurte um bloco do meio, ou abra um respiro de pelo menos 1 s só com a pessoa e a legenda. |
| `estatico` | Trecho longo sem corte, bloco, extra nem câmera (falha acima de 2× o maior `intervalo_corte_s`). Ponha um punch-in suave, uma ênfase ou um extra no meio do trecho. |

#### Densidade (V11, regras `densidade-*`)

A meta vem de `ritmo.densidade` (estilo ou plano; tabela em `direcao-editorial.md`, seção 3.1). Rode `"$CLI" densidade <p>` para ver a contagem por camada e a faixa da linha do tempo (`trabalho/densidade/faixa.png`) antes de mexer.

| Regra | Correção |
|---|---|
| `densidade-eventos` | Eventos visuais por minuto fora da meta (aviso; falha se passar de 20% para fora). Os looks não entram na conta (teto próprio, `references/direcao-editorial.md`, seção 10). Abaixo: ponha eventos **onde a fala pede** (uma palavra forte, uma troca de assunto, um número), de preferência na camada que está faltando. Acima: tire os eventos com o motivo mais fraco. Nunca bata a meta com enfeite. |
| `densidade-parado` | Trecho sem evento visual novo além do limite do nível (3 s no `intenso`; falha acima do dobro). Entradas, saídas e marcas de cena contam; looks não. Ponha um evento leve ligado à frase do meio: punch-in, ênfase curta. |
| `densidade-repeticao` | O mesmo bloco, padrão de cena, look ou layout voltou antes do tempo (8 s no `intenso`; falha abaixo da metade). Troque um deles por outro bloco ou outra camada. |
| `densidade-poluido` / `densidade-entradas` | Três gráficos ao mesmo tempo (falha), dois juntos por mais de 1 s ou quatro entradas no mesmo segundo (aviso). Separe no tempo ou tire um. Um protagonista por vez. |
| `densidade-mesmo-lugar` | Três gráficos seguidos na mesma zona e lado em 10 s. Alterne a zona (cima/centro) ou o lado (`lado`/`alinhamento`). A `area-livre` de um layout aberto não conta. |
| `densidade-respiro` | Gráfico entrando logo depois de uma virada ou transição (antes do respiro do nível). Atrase o gráfico ou tire-o. |
| `densidade-sem-motivo` | Evento sem `fala` ou sem `nota`. Escreva a frase ouvida e o porquê; se não houver porquê, tire o evento. (Em `layout.trechos` e `looks.trechos` a falta já recusa o plano.) |
| `densidade-variedade` | Com 6 ou mais eventos visuais (câmera, transição, ambiente e CTA não contam), poucos tipos de recurso: tipos diferentes ÷ eventos abaixo de 0,5 (aviso). A `mensagem` lista os repetidos. Troque alguns pelo bloco que melhor conta a frase, de todo o catálogo (ficha, contador, lista, cena desenhada, interface...): qualquer bloco entra com o acabamento do estilo (`references/sistema-de-estilos.md`, seção 2). |
| `assinatura-excesso` | Os blocos desenhados para o estilo ativo (`estilo_origem` no catálogo, a assinatura dele) passaram do teto de 1 a cada 30 s (2 num vídeo de 1 min) (aviso). Transição, ambiente e CTA não contam. Guarde a assinatura para os momentos mais fortes e troque as outras por blocos de outros estilos ou da base, que entram com o acabamento do estilo. |

### Sincronia (camada `cortes`, `legenda`, `mixagem`)

| Regra | Correção |
|---|---|
| `corte-palavra` | Uma borda de corte cai dentro de uma palavra. `medidas.candidato` diz qual corte: desfaça (`cortes decidir --projeto <p> --candidato <id> --acao manter`) ou refaça com as bordas numa pausa (`cortes adicionar`). Depois `cortes timeline` e a sequência inteira. |
| `legenda-sincronia` | A palavra ativa fora da fala (> 0,1 s): componha de novo (a timeline mudou depois do último `compor`?). Se repetir, rode `cortes conferir` para ver se a transcrição remapeada bate. |
| `legenda-sincronia` (`legenda-desatualizada`, camada `composicao`) | O texto da legenda não bate com a fala da timeline: componha de novo. |
| Legenda sumida num trecho | Não é falha: enquanto um bloco de texto repete a fala, a legenda some de propósito (`dados.legenda.ocultas` do `compor`). Também some sob uma lista, um card de número, um CTA ou um print que repetem a fala. Se o usuário quiser a legenda ali, ponha `"legenda": "manter"` no evento (ou no extra). |
| `sfx-sincronia` (aviso) | O SFX não bate com o evento: mixe de novo depois do último ajuste de plano. |

### Áudio (camada `mixagem`, às vezes `cortes`)

| Regra | Correção |
|---|---|
| `loudness`, `pico`, `clipping` | Mixe de novo (`mixar` normaliza em −14 LUFS e limita o pico). Se o `audio-final.wav` foi editado à mão, não edite: mixe. Se a falha está no MP4 e não no `audio-final.wav`, renderize de novo. |
| `silencio-final` | Silêncio no fim: corte o fim (o último trecho da timeline) ou estique o fechamento da trilha. |
| `ducking` (aviso) | A trilha está alta na fala: baixe a trilha deste vídeo (`references/ajustes-e-memoria.md`, "a música tá alta", caso "só deste vídeo") e mixe de novo. Não grave preferência se o usuário não pediu. |
| `audio-sem-mixagem` (aviso) | Não há `audio-final.wav`: rode `mixar` e `compor`. |
| `audio-duracao` | A mixagem tem outra duração que a timeline (o plano ou os cortes mudaram depois): mixe de novo. |

### MP4 (camada `render`, só com `--final`)

| Regra | Correção |
|---|---|
| `mp4-duracao`, `mp4-fps`, `mp4-audio`, `mp4-integro`, `d20` | Renderize uma nova versão (`renderizar`). Se repetir, recomponha antes. Se ainda repetir, rode `autoteste` e mande ao suporte. |
| `final-desatualizado` (aviso) | A composição mudou depois do MP4: renderize de novo antes de entregar. |

## 5. Sequência de recomposição

Comece da camada que você mexeu e vá até o fim:

| Mexeu em | Rode |
|---|---|
| cortes (`cortes decidir`/`adicionar`) | `cortes timeline` → `compor` → `mixar` → `compor` → `renderizar` → `qa --final` |
| plano (`decupagem.json`) | `compor` → `mixar` (os SFX seguem o plano) → `compor` → `renderizar` → `qa --final` |
| legenda (só recompor) | `compor` → `renderizar` → `qa --final` |
| som (`aprendizado gravar --secao audio`, música nova) | `mixar` → `compor` → `renderizar` → `qa --final` |
| transcrição (`transcricao corrigir`) | `cortes timeline` → `compor` → `renderizar` → `qa --final` |
| render | `renderizar` → `qa --final` |

Cada `renderizar` grava uma versão nova (`-v2`, `-v3`...). O `qa --final` sem `--versao` confere a última.

## 6. Quando parar

- Aprovado (`dados.aprovado: true`) e as folhas conferidas: entregue.
- Avisos podem ficar se você olhou e eles não atrapalham; diga ao usuário quais ficaram e por quê.
- Se a mesma falha voltar depois de **duas** correções, pare de insistir: explique ao usuário em uma
  frase o que está acontecendo, mostre a folha e pergunte como prefere seguir.
