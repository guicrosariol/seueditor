# Direção editorial: o plano (`decupagem.json`)

O plano diz **que momento é cada trecho da fala e o que entra na tela nele**. É o que separa uma edição "de produtora" de uma edição aleatória: o motion só entra quando reforça o que está sendo dito, e momentos cheios alternam com momentos limpos.

## 1. Material para planejar

- `projetos/<p>/timeline.json` → `transcricao.palavras[]`: cada palavra com `inicio` e `fim` **no tempo editado** (já sem os cortes); `duracaoS` é a duração da edição; `juncoes[].t` são os cortes (bons lugares para punch-in seco e flash).
- `transcricao.texto` da mesma timeline: a fala corrida, para achar os momentos.
- A folha do vídeo com grade (`seueditor folha <pasta do projeto>/normalizados/clipe-01.mp4 --grade`): onde está o rosto, se ele fica alto ou baixo no quadro, o que tem no fundo.
- As notas do `aprendizado.md` (`seueditor aprendizado listar`) e o pedido do usuário. O pedido sempre vence.

Os tempos do plano são em segundos de tempo editado. O compositor arredonda para o quadro (1/30 s).

## 2. Tipos de momento

Leia a fala inteira e marque os momentos. Nem toda frase precisa de bloco: o normal é **um evento a cada 3–5 s**, com respiros.

| `tipo_momento` | O que se ouve | Bloco típico (zona) | Duração |
| --- | --- | --- | --- |
| `gancho` | 0–3 s: promessa, pergunta forte, afirmação polêmica | `gancho-cinetico` (terço superior) | 1,5–3,2 s, começando em 0,1 s |
| `enfase_palavra` | termo central, frase de efeito | `enfase-palavra`; `callout-rosto` quando a palavra fala de algo no rosto/corpo | 0,8–2,5 s (callout até 5) |
| `numero_dado` | valores, percentuais, datas, resultados | `card-numero` | 2–5 s |
| `lista_passos` | "primeiro… segundo…", "3 motivos", características | `lista-progressiva` (2 a 4 itens) | 2,2–6 s |
| `comparacao` | mito × verdade, antes × depois, errado × certo | `antes-depois` | 2–5 s |
| `virada` | "mas…", "só que…", "e hoje…", "o erro é…" | `punch-in-olhos` seco no corte; ou `enfase-palavra` curta | 0,8–2 s |
| `enquadramento` | explicação longa, sem nada para destacar | `punch-in-olhos` suave (micro-variação) | 1–4 s |
| `overlay_ambiente` | momento emotivo ou de atenção no rosto | `spotlight-rosto`; `barra-progresso` em listas longas | 1,5–3 s |
| `transicao` | troca de assunto/exemplo, com corte | `flash-transicao` **exatamente no quadro do corte** (`juncoes[].t`) | 0,3–0,6 s |
| `prova_social` / `outro` | algo único da fala | cena de nível 3 (`references/composicao-hibrida.md`) | 1,2–4 s |
| `explicacao` | história, conexão pessoal | **respiro**: só a pessoa e a legenda (nenhum evento) | — |
| `cta` | "segue", "comenta", "toque em…" | `cta-arroba` (o @ vem do perfil) | 2–6 s, terminando no fim |

## 3. Ritmo (pacing)

Os números vêm do estilo (`movimento.ritmo`). No Dinâmico / Creator:

- **Gancho antes de 3 s**, sempre (o QA reprova sem ele).
- **Nada estático por mais de 6 s**: sem corte, bloco, extra nem punch-in por mais de 1,5× o maior `intervalo_corte_s` (4 s) é aviso; acima de 2× (8 s) é falha. Num trecho longo sem corte, ponha um punch-in suave ou uma ênfase no meio.
- **No máximo 8 s de motion pesado seguido** (`max_motion_seguido_s`; blocos de nível 2/3 e extras contam como pesados). Depois, abra um respiro de ao menos 1 s só com a pessoa e a legenda.
- **Alterne**: bloco → respiro → punch-in → bloco. Dois blocos grandes seguidos sem respiro cansam; o mesmo bloco três vezes seguidas vira template.
- **Entre no tempo da palavra**: o bloco começa 0,1 s antes da palavra-chave (`inicio` da palavra − 0,1) e termina quando a ideia acaba, dentro da duração recomendada.
- **Virada pede quebra**: punch-in seco no corte, flash ou ênfase curta, e o `mixar` já faz um mini-silêncio de 200 ms na trilha antes de eventos `virada` e `transicao`.

## 4. Hierarquia visual

- **Um protagonista por vez**: em cada quadro, o olho sabe para onde olhar (a pessoa e a legenda, ou um bloco em destaque). Nunca dois blocos grandes juntos (o QA acusa `disputa-atencao` e `colisao-blocos`). Um punch-in pode acompanhar um bloco; dois punch-ins não se sobrepõem.
- **Zonas** (`zona` do evento; `null` = a padrão do bloco): `terco-superior` (padrão da maioria), `centro`, `acima-da-legenda`, `terco-inferior` (disputa com a legenda: evite), `ancorado-rosto` (callout), `tela-cheia` (flash, spotlight).
- **Rosto baixo no quadro** (comum no celular apoiado): os olhos ficam perto do terço superior/centro. Use `terco-superior` para cards e CTA e confira nas folhas do QA que nada cobre olhos e boca.
- **A legenda** fica no terço inferior e desvia sozinha do rosto, dos blocos ativos e de fundo claro (ela mede o fundo e procura um lugar com contraste). Se um bloco ocupa o único lugar legível, ela vai para cima de roupa ou parede clara e o `compor` avisa `legenda-pouco-contraste`. O caso clássico: `texto-atras-pessoa` ocupa do topo até a cabeça; com o rosto baixo, a legenda fica sem lugar. Use-o só com a cabeça bem abaixo do terço superior e por pouco tempo, ou troque por `enfase-palavra`.
- Blocos que seguem o rosto (`callout-rosto`, `spotlight-rosto`, `texto-atras-pessoa`) precisam de rosto estável no trecho; com `pouco-rosto` no rastreamento, evite.
- **Rosto alto + roupa clara** (camiseta branca, rosto no terço de cima): o único fundo legível para a legenda é a parede acima da cabeça. Ela vai para lá sozinha; então ponha os blocos com texto (gancho, ênfase, card, lista, CTA) no `terco-inferior`, sobre a roupa (eles têm fundo próprio ou sombra). Se ficarem no `terco-superior`, a legenda é empurrada para a camiseta e o `compor` avisa `legenda-pouco-contraste` (o QA reprova `contraste-legenda`).
- **A legenda some enquanto um bloco repete a fala.** Quando um bloco mostra o que está sendo dito (metade ou mais das palavras significativas do texto do bloco aparecem na fala durante ele, sem contar acento, caixa e pontuação, e com os números comparados pelo valor: "R$ 68 mil", "68.000" e "68 mil reais" são o mesmo número), o `compor` tira da legenda as palavras faladas enquanto o bloco está na tela (e as repetidas) e ela volta, com o resto da frase, quando o bloco sai. Se o bloco for bem mais longo que as palavras repetidas (mais que elas + 3 s), somem só as frases com essas palavras, para não abrir um buraco. Nos blocos com fundo próprio (lista, card de número e CTA) é sempre assim: eles ficam na tela enquanto a pessoa fala de outra coisa, então somem só as frases que repetem o bloco. Valem os blocos sem fundo próprio (`enfase-palavra`: a palavra; `gancho-cinetico` e `texto-atras-pessoa`: o texto) e os com fundo próprio que mostram a fala: `lista-progressiva` (título e itens), `card-numero` (prefixo, valor e sufixo como aparecem, mais o rótulo) e `cta-arroba` (chamada e botão). Uma lista que cobre só um item da fala não esconde nada (o critério é a metade das palavras). `antes-depois`, `callout-rosto` e os blocos sem texto não escondem a legenda. Prints também: o texto deles é a `descricao` do extra (escreva nela o texto principal do print), e o extra aceita o mesmo campo `legenda` (`references/extras.md`). O `compor` lista o que sumiu em `dados.legenda.ocultas`. Para forçar por evento, use `"legenda": "manter"` (nunca some) ou `"legenda": "ocultar"` (some mesmo sem repetir a fala) no evento.
- **Texto de bloco sobre fundo claro.** `gancho-cinetico`, `enfase-palavra` e `texto-atras-pessoa` não têm fundo próprio. Com `fundo: "auto"` (o padrão), o `compor` mede o vídeo sob a zona do bloco e, se o texto branco ficar sem contraste (camiseta branca, parede clara), liga sozinho uma tarja escura translúcida atrás do texto (no texto atrás da pessoa, o escurecimento fica mais forte); a decisão aparece em `dados.reforcos`. Force com `"fundo": "tarja"` ou desligue com `"fundo": "nenhum"` nos `parametros`. O QA confere com a regra `contraste-blocos`.
- **Fixar a altura da legenda só neste vídeo:** `"legenda": { "ativa": true, "linha_base_pct": 30 }` no plano (15 a 80; % da altura do quadro, centro da frase). Com ele, a legenda fica nessa altura e só desvia da boca, dos olhos e dos blocos (não procura contraste). Use só quando o automático não serve; é do vídeo, não do gosto do usuário (não vai para o `aprendizado`).

## 5. Os blocos e seus limites

Os textos têm limite de caracteres (`max_chars`): passar dá o aviso `parametro-fora-do-limite`. Escreva textos curtos, em caixa alta onde o bloco é de impacto, sem copiar a frase inteira.

| Bloco | Parâmetros (máx. caracteres) | Observação |
| --- | --- | --- |
| `gancho-cinetico` | `texto` (40, obrigatório), `destaque` (16; uma palavra ou palavras seguidas do texto, ex.: `SUA TELA`, `CONTEÚDO 2.0`), `fundo` (`auto`, `nenhum`, `tarja`; seção 4) | Até 3 linhas. O destaque ganha uma tarja numa linha só. Fora do texto: aviso `destaque-fora-do-texto`. |
| `enfase-palavra` | `palavra` (14, obrigatório), `apoio` (26), `fundo` (`auto`, `nenhum`, `tarja`; seção 4) | Uma palavra ou duas curtas. |
| `card-numero` | `valor` (número, obrigatório), `casas_decimais`, `prefixo` (4, ex.: `R$`), `sufixo` (5, ex.: `%`, `+`), `rotulo` (32) | Conta de 0 até o valor, formato brasileiro. |
| `lista-progressiva` | `titulo` (28), `itens` (lista de 2 a 4, cada um até 28, obrigatório) | Um item a cada 0,4 s: alinhe com a fala. |
| `antes-depois` | `rotulo_antes` (10), `texto_antes` (28, obrigatório), `rotulo_depois` (10), `texto_depois` (28, obrigatório) | |
| `punch-in-olhos` | `modo`: `seco` (no corte) ou `suave`; `intensidade`: `estilo`, `leve`, `forte` | Camada de câmera; não desenha nada. |
| `flash-transicao` | `tom`: `claro` ou `acento` | Começo **exatamente** num `juncoes[].t`. |
| `barra-progresso` | `inicio_pct`, `fim_pct`, `marcos`, `rotulo` (24) | Ambiente, sem SFX; 3 s ou mais. |
| `cta-arroba` | `chamada` (30), `arroba` (31; padrão: o do perfil), `botao` (12) | Logo da marca do perfil. |
| `texto-atras-pessoa` | `texto` (12, obrigatório), `cor`: `texto` ou `acento`, `fundo` (`auto`, `nenhum`, `tarja`) | Veja a seção 4. |
| `callout-rosto` | `texto` (24, obrigatório), `lado`: `auto`, `esquerda`, `direita`; `alvo`: `cabeca` (padrão), `testa`, `olhos`, `boca` | Preso à cabeça. `alvo` diz onde a ponta da linha pousa: na borda da cabeça (padrão, pode cair no cabelo), na testa, nos olhos ou na boca. Use `testa` quando a fala é sobre a testa ou a expressão; não precisa de cópia de nível 2 para isso. |
| `spotlight-rosto` | `intensidade`: `leve`, `media`, `forte` | Vinheta que segue o rosto. |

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

Campos de cada evento: `id` (único, minúsculas com hífen, vira a pasta da instância), `tipo_momento`, `inicio`, `fim`, `bloco` (id do catálogo; `null` no nível 3), `nivel` (1, 2 ou 3), `parametros`, `zona`; opcionais `fala` e `nota` (vão para o `plano.md` legível, que o `compor` gera: não edite o `plano.md`), `legenda` (`auto`, `manter` ou `ocultar`: a legenda enquanto o evento está na tela; seção 4), `cena` e `camada` (nível 3). Extras: `references/extras.md`.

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
(card, lista, número, gancho, ênfase, CTA, print sobreposto): o vídeo abre o layout um pouco antes do
bloco entrar e volta para `tela-cheia` quando ele sai. Blocos a menos de 1,5 s um do outro ficam num
trecho só. Callout, punch-in, texto atrás da pessoa e barra de progresso não abrem layout. Nos outros
estilos, tudo fica em `tela-cheia` (o vídeo de sempre). Assim nunca sobra metade ou fundo vazio.

Ao pôr um trecho no plano, siga a mesma regra: um layout com área livre (`metade-*`, `janela`, `pip`)
só onde há bloco para ocupá-la; feche o trecho quando o bloco sai. Troque o layout de um trecho quando a troca **ajuda a contar** a fala,
não para enfeitar: no máximo uma troca a cada 4 a 8 s.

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
    { "inicio": 0, "fim": 3.2, "layout": "tela-cheia" },
    { "inicio": 21.4, "fim": 23.0, "layout": "grade", "copias": 2,
      "looks": ["pb", "nenhum"], "rotulos": ["ANTES", "DEPOIS"] },
    { "inicio": 40.1, "fim": 46.0, "layout": "pip" },
    { "inicio": 52.0, "fim": 58.0, "layout": "tela-cheia", "transicao": "seca" }
  ]
}
```

- `padrao` (opcional) vale no vídeo todo fora dos trechos, **mesmo sem bloco** (a área livre fica vazia onde não houver bloco). Só ponha se o usuário pediu um layout no vídeo todo; sem ele, vale a regra do estilo acima.
- Trechos sem sobreposição e com pelo menos 1 s (abaixo disso o `compor` avisa `layout-curto`).
- `copias` (2 a 4, padrão 4), `looks` (`nenhum`, `pb`, `quente`, `frio`, `contraste`, na ordem cima-esquerda primeiro) e `rotulos` (até 16 caracteres) só existem na `grade`.
- `transicao`: `animada` (padrão; o vídeo desliza do layout anterior em cerca de meio segundo) ou `seca` (troca no corte). Use `seca` quando a troca cai num corte da edição ou quando dois trechos estão a menos de 0,5 s um do outro.
- O rosto nunca é cortado: o `compor` enquadra a cabeça inteira dentro da área do layout. Se não couber (rosto muito perto da câmera), ele avisa `layout-rosto-cortado`; volte o trecho para `tela-cheia`.

Blocos e legenda com layout:

- Use a zona `area-livre` nos blocos: é a área do quadro sem a pessoa (a metade de cima na `metade-inferior`, o fundo acima da janela). As zonas `terco-superior`, `centro` e `terco-inferior` que caem em cima da pessoa são trocadas por `area-livre` (aviso `zona-trocada-pelo-layout`). Na `grade` e no `pip` não há área livre: use poucos blocos nesses trechos.
- Não ponha um bloco atravessando uma troca de layout (aviso `bloco-cruza-layout`): faça o bloco começar e acabar dentro do trecho.
- Punch-in só em `tela-cheia`: fora dela o `compor` tira o punch-in (aviso `camera-fora-da-tela-cheia`).
- A legenda acompanha o layout sozinha (na linha da divisão nas metades e na grade; fora da pessoa nos outros) e quebra a frase na troca de layout. Não precisa de `linha_base_pct`.
