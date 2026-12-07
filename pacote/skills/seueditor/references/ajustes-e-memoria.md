# Ajustes e memória

## 1. Ajustes: refazer só a partir da camada afetada

Todo pedido de ajuste mexe numa **camada**. Ache a camada, mude só ela e refaça só dali para a frente. Refazer tudo (normalizar, transcrever, rastrear) desperdiça minutos e pode mudar o que o usuário já aprovou.

| Camada | Pedidos típicos | O que mudar | Sequência |
| --- | --- | --- | --- |
| **Áudio** | "a música tá alta/baixa", "tira a música", "outra música", "os efeitos estão altos", "a voz tá abafada" | `aprendizado gravar --secao audio` (volume da trilha, dos efeitos, compressão da voz) ou `musica receber` (outra música) | `mixar` → `compor` → `renderizar` → `qa --final` |
| **Visual: plano** | "tira o texto do começo", "põe o número maior", "troca a animação dos 20 s", "mais/menos animação" | `decupagem.json` (evento, parâmetro, zona, tempo) ou a cópia de nível 2 | `compor` → `mixar` (os efeitos seguem o plano) → `compor` → `renderizar` → `qa --final` |
| **Visual: legenda** | "legenda menor", "legenda branca", "menos palavras por linha" | `aprendizado gravar --secao legenda` | `compor` → `renderizar` → `qa --final` |
| **Visual: legenda só deste vídeo** | "sobe a legenda nesse vídeo", "nesse vídeo quero a legenda em caixa", legenda sem contraste num vídeo só | `decupagem.json`: `"legenda": { "ativa": true, "linha_base_pct": 30 }` ou `"tipo": "caixa-progressiva"` (nunca o aprendizado) | `compor` → `renderizar` → `qa --final` |
| **Áudio: outra trilha do acervo** | "outra música", "uma música mais calma" | `decupagem.json`: `"trilha": "<id>"` (`references/direcao-editorial.md`, seção 8) | `mixar` → `compor` → `renderizar` → `qa --final` |
| **Visual: marca** | "a cor tá errada", "troca o logo" | `perfil.md` pela skill `seueditor-instalar` | `compor` → `renderizar` → `qa --final` |
| **Corte** | "corta esse pedaço", "deixa aquela pausa", "cortou minha palavra", "corta menos seco" | `cortes decidir` / `cortes adicionar`, ou `aprendizado gravar --secao cortes` + `cortes sugerir` | `cortes timeline` → recalcule o plano (os tempos mudam!) → `compor` → `mixar` → `compor` → `renderizar` → `qa --final` |
| **Texto da fala** | "meu nome tá escrito errado na legenda" | `transcricao corrigir` | `cortes timeline` → `compor` → `renderizar` → `qa --final` |

Regras:

- **Uma versão por rodada de ajuste**: `renderizar` grava a próxima livre (`-v2`, `-v3`...) e nunca sobrescreve a anterior. Antes de entregar, mostre a prévia (`previa <p>`) se o ajuste for visual; ajuste só de áudio pode ir direto para o MP4.
- **Corte muda os tempos de tudo que vem depois**: depois de qualquer mudança de corte, recalcule `inicio`/`fim` dos eventos a partir da `timeline.json` nova antes de compor.
- Ajuste que o usuário não pediu (ex.: o QA acusou `trilha-alta-na-fala`) entra só neste vídeo; não grave preferência.
- **Ajuste só de um vídeo vai no plano (`decupagem.json`), não no aprendizado.** O aprendizado vale para todos os vídeos seguintes; gravar e esquecer depois ("gravar, compor, esquecer") é frágil: na ordem errada o ajuste some no próximo `compor`. Para a legenda: `legenda.linha_base_pct` no plano. Para os blocos: `zona` e parâmetros do evento. Para a trilha: `trilha` no plano. A única exceção é o volume da trilha, que ainda não tem campo no plano: siga o caso "só deste vídeo" do exemplo abaixo (gravar, `mixar`, esquecer logo depois do `mixar`).
- Depois de qualquer ajuste, o QA de novo (`references/checklist-qa.md`).
- **Projeto de antes de uma atualização do Seu Editor** (o `criadoEm` do `projeto.json` é anterior ao `instaladoEm` do `.motor/instalado.json`): o programa novo refaz a composição inteira, então a versão nova pode ter pequenas diferenças além do pedido. Avise o usuário em uma frase ao entregar.

### Exemplo: "a música tá alta"

1. Camada: **áudio**. Nada de cortes, plano, rastreamento ou vídeo base.
2. É gosto (vale para os próximos vídeos)? Pedido genérico como esse, sim. Grave a preferência, abaixando a trilha 4 dB na fala e nas pausas (3–4 dB é uma diferença que se ouve; para "um pouco", 2 dB; para "muito", 6 dB):

   ```sh
   seueditor aprendizado gravar --secao audio --chave musica.volume_fala_db --delta -4 --motivo "pediu: a música tá alta"
   seueditor aprendizado gravar --secao audio --chave musica.volume_pausa_db --delta -4 --motivo "pediu: a música tá alta"
   ```

3. Refaça só o áudio e gere a v2:

   ```sh
   seueditor mixar <p>
   seueditor compor <p>
   seueditor renderizar <p>
   seueditor qa <p> --final
   ```

   O `compor` reaproveita o vídeo base e os recortes (`dados.reaproveitados.base: true`); só o áudio muda. O `mixar` mostra em `dados.aprendizado` os ajustes aplicados e em `dados.trilha.envoltoria` os volumes usados.
4. Diga ao usuário em uma frase: "Baixei a música e guardei isso: nos próximos vídeos ela já vem mais baixa." e entregue a v2.

Se o pedido for claramente só deste vídeo ("nesse vídeo a música tá alta porque eu falei baixo"), o volume muda só aqui: grave os dois ajustes, rode o `mixar` e, logo depois dele, esqueça os dois itens (`aprendizado esquecer audio/musica.volume_fala_db` e `aprendizado esquecer audio/musica.volume_pausa_db`). O `audio-final.wav` já ficou com o volume novo; siga com `compor` e `renderizar`.

### Quanto mudar a legenda

O `tamanho_px` muda **todas** as frases na mesma proporção, inclusive as compridas (que já encolhem para caber na largura): no Dinâmico (84 px), 8 px dá cerca de 10%, uma diferença que se vê sem estranhar.

| Pedido | `--delta` do `tamanho_px` |
| --- | --- |
| "um pouco menor" | −4 |
| "a legenda tá grande", "diminui a legenda" (padrão) | −8 |
| "muito menor", "bem pequena" | −12 |
| "um pouco maior" | +4 |
| "a legenda tá pequena", "aumenta a legenda" (padrão) | +8 |
| "muito maior", "bem grande" | +12 |

Para maior, as frases curtas crescem na proporção, mas uma linha comprida para no que cabe na largura da tela. Se o usuário pedir de novo ("ainda tá grande"), aplique outro passo do mesmo tamanho. O `compor` mostra em `dados.aprendizado` as preferências da legenda e do visual que aplicou (id, valor e o valor do estilo em `anterior`).

### Tipo de legenda

São três (`references/sistema-de-estilos.md`): `palavra-ativa` (a palavra falada muda de cor), `mista` (a palavra falada troca de fonte) e `caixa-progressiva` (a frase numa caixa, o que ainda vai ser dito apagado). O tipo independe do estilo. Pedido genérico é gosto (aprendizado, `--secao legenda --chave tipo`); "nesse vídeo" vai no plano (`"legenda": { "tipo": ... }`).

| Pedido | Mudança |
| --- | --- |
| "legenda em caixa", "legenda num quadrado", "quero a legenda dentro de uma caixa", "as palavras aparecendo aos poucos" | `aprendizado gravar --secao legenda --chave tipo --valor caixa-progressiva` |
| "legenda com a palavra colorida", "a palavra que eu falo destacada", "legenda amarela pulando" | `aprendizado gravar --secao legenda --chave tipo --valor palavra-ativa` |
| "a palavra que eu falo em outra fonte", "a palavra em itálico" (num estilo com fonte mista, como o Editorial) | `aprendizado gravar --secao legenda --chave tipo --valor mista` |
| "legenda igual à de antes", "volta a legenda" | Se há `legenda/tipo` no aprendizado (`aprendizado listar`), `aprendizado esquecer legenda/tipo` (volta o tipo do estilo); se o tipo foi trocado só no plano, tire o `tipo` do `decupagem.json`. Se não ficar claro qual era "a de antes", pergunte em uma frase mostrando os tipos. |

O tamanho (`tamanho_px`, gradação acima) vale igual nos três tipos; na caixa, a caixa cresce ou encolhe junto. Diga ao usuário em uma frase o que mudou e se ficou guardado para os próximos vídeos.

### Outros exemplos

| Pedido | Camada e mudança |
| --- | --- |
| "tira o texto que aparece no começo" | Plano: apague o evento do gancho (ou troque por um punch-in seco, para o QA do gancho continuar verde). |
| "a legenda tá grande" | Legenda: `aprendizado gravar --secao legenda --chave tamanho_px --delta -8` (gradação abaixo). |
| "sem zoom" | Visual: `aprendizado gravar --secao visual --chave punch_in.ativo --valor não` e tire os `punch-in-olhos` do plano (agora e nos próximos). |
| "corta menos, ficou picotado" | Corte: `aprendizado gravar --secao cortes --chave silencio_min_ms --valor 600` → `cortes sugerir` → `cortes timeline` → plano recalculado → sequência. |
| "os efeitos estão altos" | Áudio: `aprendizado gravar --secao audio --chave sfx.volume_db --delta -4`. |
| "não gosto de texto atrás de mim" | Nota (só você lê): `aprendizado gravar --secao visual --nota "Não usar texto atrás da pessoa."` e troque o bloco no plano. |

## 2. Memória (`aprendizado.md`)

O `$SE/aprendizado.md` guarda o gosto do usuário, para os próximos vídeos. Quatro seções:

```md
## Cortes
- silencio_min_ms: 600   # pediu cortes menos secos (2026-12-05)

## Audio
- musica.volume_fala_db: -26   # pediu: a música tá alta (2026-12-05)
- musica.volume_pausa_db: -16   # pediu: a música tá alta (2026-12-05)

## Legenda
- tamanho_px: 76   # achou a legenda grande (2026-12-05)

## Visual
- Não usar texto atrás da pessoa.
```

- Linha `- chave: valor` é **ajuste**: `cortes sugerir`, `compor`, `mixar` e `qa` aplicam sozinhos (o aprendizado vence o estilo).
- Linha `- texto livre` é **nota**: só você lê (passo 1 da SKILL) e segue ao planejar.

### Quando gravar

Grave quando o pedido revela uma regra de gosto que vale para outros vídeos: volume, tamanho, ritmo de corte, tipo de animação que ele não gosta. **Não grave** o que é do conteúdo deste vídeo ("tira o texto dos 20 s", "corta a parte do cachorro"). Na dúvida, pergunte em uma frase ("Quer a música mais baixa só nesse ou sempre?"). Sempre que gravar, diga ao usuário em uma frase o que ficou guardado.

### Comandos

```sh
seueditor aprendizado listar                                   # itens, com o id de cada um e os valores efetivos
seueditor aprendizado gravar --secao audio --chave musica.volume_fala_db --valor -26 --motivo "..."
seueditor aprendizado gravar --secao audio --chave musica.volume_fala_db --delta -4 --motivo "..."
seueditor aprendizado gravar --secao visual --nota "Prefere cards a listas."
seueditor aprendizado esquecer audio/musica.volume_fala_db      # o id vem do listar
seueditor aprendizado esquecer visual/nota-1
```

- `--delta` soma ao valor efetivo atual (o do aprendizado, ou o do estilo se ainda não há ajuste). Valor fora da faixa do estilo dá `valor-invalido` e nada é gravado.
- A gravação muda só a linha do item; o resto do arquivo fica como está. Nunca edite o `aprendizado.md` à mão.
- "Esquece que eu gosto da música baixa": `aprendizado listar`, ache o(s) item(ns), `aprendizado esquecer <id>` para cada um, e confirme em uma frase ("Pronto, esqueci: a música volta ao volume normal nos próximos vídeos."). Os vídeos já entregues não mudam.

### Chaves aceitas

| Seção | Chave | O que é |
| --- | --- | --- |
| Cortes | `silencio_min_ms`, `respiro_ms`, `pausa_dramatica_max_ms` (ms) | pausa mínima que é cortada; folga deixada; quanto de uma pausa dramática fica |
| Cortes | `manter_ultima_tentativa`, `remover_tropecos`, `preservar_pausa_dramatica` (sim/não) | regras dos retakes, tropeços e pausas dramáticas |
| Audio | `musica.volume_fala_db`, `musica.volume_pausa_db` | trilha na fala e nas pausas, em dB abaixo da voz (Dinâmico: −22 e −12) |
| Audio | `musica.fade_entrada_ms`, `musica.fade_saida_ms` | fades da trilha |
| Audio | `sfx.volume_db` (−16 é o neutro), `sfx.intensidade` (`nenhuma`, `sutil`, `moderada`, `forte`) | efeitos sonoros |
| Audio | `voz.compressao` (`nenhuma`, `suave`, `media`, `forte`), `ducking.ataque_ms`, `ducking.liberacao_ms` | voz e ducking |
| Legenda | `tipo` (`palavra-ativa`, `mista`, `caixa-progressiva`), `tamanho_px`, `caixa` (`alta`, `baixa`, `original`), `cor_ativa`, `cor_inativa`, `destaque_ativa`, `escala_ativa`, `contorno.largura_px`, `posicao`, `linha_base_pct`, `max_palavras_por_linha`, `max_linhas`, `max_chars_por_linha` | aparência da legenda |
| Visual | `punch_in.ativo`, `punch_in.nos_cortes` (sim/não), `punch_in.escala`, `ritmo.densidade_motion` (`baixa`, `media`, `alta`), `ritmo.densidade` (`calmo`, `padrao`, `intenso`), `ritmo.max_motion_seguido_s`, `ritmo.transicao_padrao` | zoom e ritmo |

Cores e fontes **não** vão para o aprendizado: são da marca (`perfil.md`).

Na seção Visual, a máquina aplica `punch_in.escala` (força do bloco `punch-in-olhos`) e `ritmo.max_motion_seguido_s` e `ritmo.densidade` (limites do QA e meta de eventos por minuto; "quero vídeos mais acelerados" sempre → `ritmo.densidade` `intenso`). As outras (`punch_in.ativo`, `punch_in.nos_cortes`, `ritmo.densidade_motion`, `ritmo.transicao_padrao`) são para **você** seguir ao planejar: o punch-in e as transições só existem quando você os põe no plano. Leia os valores efetivos em `aprendizado listar` (`dados.efetivos`).
