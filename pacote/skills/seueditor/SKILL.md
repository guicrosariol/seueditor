---
name: seueditor
description: Use quando o usuário mandar um vídeo vertical para editar ("edita esse vídeo", "corta as pausas", "põe legenda e música"), pedir um ajuste numa edição ("a música tá alta", "tira esse texto"), uma nova versão, ou pedir para lembrar ou esquecer uma preferência de edição. Também orienta a gravação (roteiro, lista de tomadas, luz, fundo, enquadramento) antes de o criador gravar. Conduz o Seu Editor do vídeo bruto ao MP4 pronto (cortes, legenda, motion, trilha e QA) em português simples.
---

# Seu Editor: do vídeo bruto ao MP4 pronto

O usuário é um criador de conteúdo, não um editor nem um programador. Fale em português simples, em frases curtas, sem jargão ("corte", "legenda", "trilha", "prévia" podem; "timeline", "JSON", "LUFS", "render" não). Você faz a edição inteira pelos comandos abaixo e só fala com o usuário para dar notícia curta do andamento, para fazer uma das perguntas da seção "Quando perguntar" e para entregar.

## Onde as coisas ficam

```sh
SE="$HOME/Documents/Seu Editor"     # pasta de trabalho do usuário
MOTOR="$SE/.motor"                  # programa (substituído a cada atualização)
CLI="$MOTOR/bin/seueditor"          # use sempre: "$CLI" <comando> --json
```

No Windows com PowerShell:

```powershell
$SE = if ($env:SEUEDITOR_PASTA) { $env:SEUEDITOR_PASTA } else { Join-Path $env:USERPROFILE 'Documents\Seu Editor' }
$MOTOR = if ($env:SEUEDITOR_MOTOR) { $env:SEUEDITOR_MOTOR } else { Join-Path $SE '.motor' }
$CLI = Join-Path $MOTOR 'bin\seueditor.cmd'
& $CLI motor verificar --json
```

Nos exemplos abaixo e nas references, substitua `"$CLI"` por `& $CLI` no PowerShell e mantenha os argumentos. No Git Bash, use os exemplos de shell. Respeite `SEUEDITOR_PASTA` e `SEUEDITOR_MOTOR` quando definidos, também no Bash. A pasta padrão Windows é `%USERPROFILE%\Documents\Seu Editor`, sem seguir o redirecionamento de Documentos para o OneDrive. Não execute como Administrador nem use winget, Chocolatey ou Scoop.

- Todo comando aceita `--json` e devolve uma linha `{ "ok", "dados", "erros", "avisos" }`. Leia `erros[0].mensagem` e `erros[0].dica`; os textos já estão em PT-BR. Nas references, `seueditor <comando>` quer dizer `"$CLI" <comando> --json`.
- Cada vídeo vira um projeto em `$SE/projetos/<data>-<tema>/`. O `<p>` dos comandos é o nome dessa pasta (vem em `dados.projeto` do `receber`).
- Você escreve à mão **só**: `projetos/<p>/decupagem.json` (o plano), as cenas `projetos/<p>/cenas/*.html` (nível 3) e as cópias de nível 2 em `projetos/<p>/composicao/blocos/<id>/bloco.html`. Todo o resto é gravado pelos comandos. Arquivos seus de apoio (notas, listas, roteiros em texto, scripts de conferência) vão em `projetos/<p>/trabalho/agente/`, nunca soltos na pasta do projeto nem em `$SE`. Nunca edite nada em `$MOTOR`, e só mexa no `aprendizado.md` e no `perfil.md` pelos comandos `aprendizado` e `perfil`.
- Nunca use `sudo`, Homebrew, `npm install` nem o ffmpeg ou o Node do sistema.
- Comandos demorados (normalizar, rastrear, rascunho, renderizar) podem passar do limite de tempo do seu ambiente: rode em segundo plano e acompanhe. Enquanto isso, diga ao usuário o que está acontecendo em uma frase.

## Primeiro: em que situação estamos

| Pedido | O que fazer |
| --- | --- |
| Vai gravar: mandou um roteiro ou uma ideia, ou pergunta como gravar ("como eu gravo para ficar assim?") | `references/gravacao.md`: a lista de tomadas (seção 9) e os cuidados de gravação. |
| Mandou vídeo(s) para editar | O fluxo abaixo, do passo 1. |
| Pediu um ajuste numa edição já feita ("a música tá alta", "corta esse pedaço", "tira o texto do começo") | `references/ajustes-e-memoria.md`. |
| Pediu para esquecer ou ver as preferências ("esquece que eu gosto da música baixa") | `references/ajustes-e-memoria.md`, seção "Memória". |
| Quer mudar a marca (cor, logo, @, fonte) ou o estilo | Skill `seueditor-instalar`. |
| `"$CLI"` não existe, ou `"$CLI" motor verificar --json` sai com `ok: false` | Skill `seueditor-instalar` (ela retoma a instalação). Depois volte aqui. |

## Fluxo do envio à entrega

Antes de começar, diga em uma frase o que vai acontecer ("Vou transcrever e cortar as pausas e já te mando o plano do vídeo, momento a momento, para você aprovar antes de eu montar. Leva uns minutos.").

O fluxo tem **uma parada obrigatória**: a proposta (passo 9). Você corta, planeja e mostra o plano em palavras simples; o criador discute no chat ou manda os vídeos de apoio; só então você monta, confere e manda a prévia.

### 1. Marca e memória

```sh
"$CLI" perfil validar --json
"$CLI" aprendizado listar --json
```

- `perfil-inexistente`: a marca ainda não foi configurada. Edite assim mesmo (sai com as cores do estilo) e, na entrega, ofereça configurar a marca com a skill `seueditor-instalar`.
- `aprendizado listar`: os **ajustes** (chave e valor) já valem sozinhos nos comandos. As **notas** (texto livre, ex.: "não usar texto atrás da pessoa") são para você seguir ao planejar. Leia todas.
- Estilo: o pacote tem 14 (os 4 de base, os 9 de nicho, cada um com `references/estilos/<id>.md`, e o `montador`, da identidade do Seu Editor; lista em `"$CLI" estilo listar --json`). O do `perfil.md` (`estilo:`) vale. Se o perfil não tem estilo e o criador não pediu um, use `"$CLI" estilo sugerir --texto <roteiro ou transcrição> --perfil "$SE/perfil.md" --json` e confirme pela árvore de `references/sistema-de-estilos.md` (seção 2, "Escolher entre muitos estilos"). Se o estilo tem regras de nicho (saúde, direito, finanças...), confira a fala com `"$CLI" estilo regras <estilo> --texto <...> --json` e conte ao criador o que achar: só avisa, nunca corte por conta própria.

### 2. Receber

```sh
"$CLI" receber <video1> [<video2> ...] --json
```

- Antes da transcrição você ainda não sabe o tema: rode sem `--projeto` e o projeto novo se chama `<data>-video` (`video-2`, `video-3`... se já houver um hoje). Se o criador já disse o tema, use `--projeto "<tema curto>"`. `--projeto` com o nome de um projeto que já existe **soma** os vídeos a ele: use só quando o criador mandar mais partes do mesmo vídeo.

- Vários vídeos: entram na ordem em que foram enviados (D15). Se a fala sugerir outra ordem (ex.: o vídeo 2 é claramente a abertura), pergunte antes de seguir.
- Fotos, prints e vídeos de apoio (B-roll) não entram aqui: veja o passo 7 e `references/extras.md`. Uma música mandada pelo usuário também (passo 7).
- `video-horizontal` ou `video-quadrado`: a v1 só edita vídeo vertical. Diga isso e peça a versão vertical (não tente recortar).
- `sem-audio`, `arquivo-invalido`, `arquivo-inexistente`: diga qual arquivo e peça de novo.

### 3. Normalizar

```sh
"$CLI" normalizar --projeto <p> --json
```

Cerca de 0,5 a 1× a duração do vídeo. Aviso `baixa-resolucao`: avise o usuário em uma frase que a imagem pode sair menos nítida. `proporcao-diferente`: o vídeo ganhou faixas pretas; avise.

### 4. Transcrever e revisar a transcrição

```sh
"$CLI" transcrever --projeto <p> --json
"$CLI" transcricao revisar --projeto <p> --json
```

A legenda mostra o texto exatamente como está. **Leia o texto inteiro** (`dados.clipes[].texto`) e corrija nomes, marcas e termos que o transcritor errou. Erros típicos: "IA" vira "EA", "GPT" vira "JPT", "Claude" vira "Cloud", nomes próprios e @ do nicho (use o `perfil.md`: nome, nicho). As `duvidas` (palavras de baixa confiança, com contexto) são os primeiros suspeitos.

```sh
"$CLI" transcricao corrigir --projeto <p> --de "EA" --para "IA" --json
"$CLI" transcricao corrigir --projeto <p> --arquivo correcoes.json --json    # várias: [{ "de", "para" }]
```

A correção troca só o texto (o tempo das palavras fica), uma palavra por outra (`--de "Cloud Code" --para "Claude Code"` também vale). A pontuação fica a do original: escreva `--para` sem ponto nem vírgula (`--de "pinheiros" --para "Pinheiros"`). Com `--indice` (de `transcricao revisar`) e `--clipe`, troca só aquela palavra. Não reescreva a fala: corrija só o que foi ouvido errado. Se um nome importante ficar em dúvida, pergunte.

### 5. Cortes

```sh
"$CLI" cortes sugerir --projeto <p> --json
```

O script propõe; você decide os candidatos de julgamento (`cortes.json` → `candidatos[]` com `semantico: true`):

| Tipo | Regra (D14) |
| --- | --- |
| `pausa-dramatica` | Depois de pergunta ou virada ("E o preço?" … "A partir de…"): **manter**. Pausa que só arrasta: cortar. |
| `retake` | Fica a **última** tentativa: cortar. Manter só se as duas tentativas dizem coisas diferentes. |
| `tropeco` | "é…", "ãh", "tipo…" soltos entre pausas: cortar. |
| `fala-nao-transcrita` | Som sem palavra. Curto e fraco (respiração): cortar. Se pode ser fala que o transcritor pôs no lugar errado: **manter** (cortar engoliria palavras). |

Grave tudo de uma vez e monte a linha do tempo:

```sh
"$CLI" cortes decidir --projeto <p> --arquivo decisoes.json --json   # [{ "candidato", "acao": "cortar"|"manter", "motivo" }]
"$CLI" cortes timeline --projeto <p> --json
"$CLI" cortes conferir --projeto <p> --json
```

O `cortes conferir` re-transcreve o áudio cortado. **Palavras "sobrando"** (`trabalho/cortes/conferencia.json` → `retranscricao.diferencas[]` com `tipo: "sobrando"`, e o tempo no original em `original`) quase sempre são um **retake que o transcritor apagou**: ele ouve a tentativa repetida que não está no texto. Marque o trecho da tentativa descartada, de pausa a pausa, mantendo as palavras do texto, e confira de novo:

```sh
"$CLI" cortes adicionar --projeto <p> --clipe clipe-01 --inicio 9.93 --fim 11.1 --tipo retake --manter-palavras --motivo "retake engolido" --json
"$CLI" cortes timeline --projeto <p> --json
"$CLI" cortes conferir --projeto <p> --json
```

Aviso **`transcricao-desalinhada`**: o transcritor pôs várias palavras no mesmo instante e a legenda sairia fora de sincronia. Corrija os tempos com a re-transcrição e refaça os cortes (as decisões ficam):

```sh
"$CLI" transcricao realinhar --projeto <p> --json
"$CLI" cortes sugerir --projeto <p> --json
"$CLI" cortes timeline --projeto <p> --json
"$CLI" cortes conferir --projeto <p> --json
```

As palavras **trocadas** são uma segunda opinião sobre o texto: "Repare"/"Repara" ou "18"/"Dezoito" são só variação do reconhecimento (ignore), mas, se a re-transcrição acerta um termo que a primeira errou (ex.: "conjugador" → "corrugador", o músculo), corrija com `transcricao corrigir` e rode `cortes timeline` de novo. Avisos `palavra-cortada` ou `borda-em-fala`: desfaça o corte (`cortes decidir ... --acao manter`) ou refaça com `cortes adicionar` numa pausa.

### 6. Rastrear o rosto

```sh
"$CLI" rastrear --projeto <p> --json
```

Cerca de 0,5× a duração; pode rodar em segundo plano enquanto você planeja. Aviso `pouco-rosto`: evite os blocos que seguem o rosto (`callout-rosto`, `spotlight-rosto`, `texto-atras-pessoa`) e o punch-in nesse vídeo.

No fim, o `rastrear` confere a gravação e pode avisar `pouca-luz`, `rosto-cortado`, `rosto-fora-do-quadro` ou `fundo-confunde-mascara` (`references/gravacao.md`, seção 10). Não pare a edição: conte ao criador em uma frase, com a `dica` do aviso ("O vídeo ficou um pouco escuro. Na próxima, grave de frente para a janela."), e siga o que a dica diz para o plano. Para conferir de novo sem rastrear: `"$CLI" conferir-gravacao --projeto <p> --json`.

### 7. Extras e música

- Extras (prints, fotos, B-roll) que vieram junto com o vídeo: `references/extras.md`. Na dúvida sobre onde um extra entra, pergunte (D16); o pedido do usuário sempre vence. Os vídeos de apoio que **faltam** você pede na proposta (passo 9), não aqui.
- Música do usuário: `"$CLI" musica receber <arquivo> --projeto <p> --json`. Ela substitui a do acervo. Sem música do usuário, escolha a trilha pelo clima do vídeo e ponha o id no plano (`"trilha"`, `references/direcao-editorial.md`, seção 8); sem o campo, o `mixar` sorteia uma das faixas que combinam com o estilo.
- Para ver o vídeo (enquadramento, onde está o rosto, o que tem no fundo): `"$CLI" folha <pasta do projeto>/normalizados/clipe-01.mp4 --grade --json` e abra o PNG.

### 8. Plano editorial

Escreva `projetos/<p>/decupagem.json`: os momentos do vídeo e o bloco de cada um, em **tempo editado** (o de `timeline.json` → `transcricao.palavras[]`, que já desconta os cortes). Siga:

- `references/direcao-editorial.md`: tipos de momento, ritmo, hierarquia visual, qual bloco para cada momento, exemplos, layouts do vídeo e looks de cor (quando usar cada um pela fala);
- `references/composicao-hibrida.md`: quando usar o bloco como está (nível 1), adaptar (nível 2) ou criar uma cena (nível 3);
- `references/cena-sob-medida.md`: a cena de nível 3 que ilustra exatamente uma frase (padrões, `cena criar`, `cena validar`, `cena previa`, limite de custo);
- `references/sistema-de-estilos.md`: o que vem do estilo, da marca e do aprendizado.

Densidade (V11): o ritmo vem de `ritmo.densidade` (`calmo`, `padrao`, `intenso`; seção 3.1 da direção editorial). Todo evento, trecho de `layout` e de `looks` leva `fala` e `nota`. Looks são raros (até 2 trechos e 2 `flash-cor` por ~60 s, só em virada forte) e não contam para a meta. O estilo é acabamento, não cardápio: qualquer bloco do catálogo entra em qualquer estilo, com as cores, fontes e som do estilo; escolha para cada frase o bloco que melhor a conta e varie. Os blocos de assinatura do estilo (`estilo_origem`) entram só nos momentos mais fortes, no máximo 1 a cada 30 s, e só os 12 efeitos de caráter forte (glitch, neon, scanlines...) são recusados fora dos estilos deles (`references/sistema-de-estilos.md`, seção 2). Depois da proposta aprovada e das cenas criadas (o `densidade` recusa um evento de nível 3 sem a cena), e antes de compor, confira o ritmo com `"$CLI" densidade <p> --json` (eventos por minuto e por camada, trechos parados, poluídos e repetidos) e olhe a faixa `trabalho/densidade/faixa.png`.

Para cada evento de nível 3, depois da proposta (passo 9) e antes de compor: `"$CLI" cena criar <p> <evento> --json`, `"$CLI" cena validar <p> <evento> --json` e, para olhar, `"$CLI" cena previa <p> <evento> --json` (abra o PNG). Detalhes em `references/cena-sob-medida.md`.

Quando a frase fala de uma coisa que se vê (prédio, endereço, planta, músculo do rosto, região do corpo, produto, dinheiro), a cena pode desenhar a coisa: padrões `ilustracao-rotulada` e `ilustracao-contador` com `cena criar ... --ilustracao <id>` (seção "Ilustração temática" de `references/cena-sob-medida.md`). Os rótulos saem só da fala.

Quando várias frases seguidas falam de **um só assunto** (o mesmo imóvel, o mesmo procedimento), faça uma cena `explicacao-continua` com `etapas` (uma por frase, até 8, cada uma com a própria `fala`): o painel se transforma sem sair da tela (seção "Explicação contínua" de `references/cena-sob-medida.md`).

### 9. Proposta: o criador aprova o plano (pare e espere)

Antes de criar cenas ou compor, mostre o plano ao criador e espere a resposta (D27).

1. **No plano, escreva para o criador.** Em cada evento, trecho de `layout` e de `looks`, ponha `sugestao` (uma frase, até 110 caracteres): o que aparece, em palavras simples, sem nome de bloco nem jargão ("O prédio sobe andar por andar até o 18", "A palavra MILHARES grande, em vermelho", "A câmera chega perto do seu rosto").
2. **Peça B-roll onde a fala mostra algo real.** Quando a frase fala de uma coisa real e específica que o criador pode filmar ou já tem (o imóvel, o bairro, o produto dele, o consultório, o procedimento, o resultado, o app na tela), ponha no evento `broll_sugerido`: o vídeo que deixaria o momento melhor, dito como pedido ("a fachada do Residencial Aurora", "você aplicando o produto na mão"). O próprio evento é o que entra se ele não mandar. No máximo 3 pedidos por vídeo, nos momentos em que o real mais convence. Não peça B-roll de ideia abstrata (preço, conceito, conselho): aí é animação.
3. **Gere e mande a proposta:**

   ```sh
   "$CLI" proposta <p> --json
   ```

   Mande `dados.texto` como está: a tabela quando / você fala / o que entra, a lista de vídeos (se houver) e a pergunta do fim, que já vem pronta e só fala em vídeos quando há pedido. A proposta também fica em `projetos/<p>/proposta.md`.
4. **Pare.** Não crie cenas nem componha antes da resposta.
5. **Com a resposta, leia antes de agir:** a mensagem é aprovação, ajuste, ajuste com aprovação, material, promessa de material, pergunta ou dúvida? Se é ajuste, de qual momento e o que muda? Siga `references/proposta.md`. Em resumo:
   - aprovação ("pode seguir", "bora", "tá ótimo", 👍) ou material sem outro pedido: siga para o passo 10;
   - ajuste com aprovação ("gostei, só tira X"): ajuste e siga, dizendo em uma frase o que mudou;
   - só ajuste: mude o plano, rode `proposta` de novo e mande `dados.texto`. A CLI compara com a proposta anterior: com 1 ou 2 mudanças, manda só o que mudou; com 3 ou mais, o plano inteiro com **Novo**, **Mudou** e **Saiu** marcados;
   - pergunta, dúvida ("hmm", "?") ou promessa de mandar vídeo: responda e não monte.
6. **Exceção:** se o criador pediu para fazer direto ("não precisa me mostrar", "faz tudo sozinho"), pule a espera e mande a prévia. Se ele disser que é sempre assim, grave como nota com `aprendizado` (ex.: "pular a proposta e ir direto para a prévia").

Depois da resposta: `cena criar`, `cena validar` e `densidade` (passo 8) e siga para o passo 10.

### 10. Compor, mixar e compor

```sh
"$CLI" compor <p> --json
"$CLI" mixar <p> --json
"$CLI" compor <p> --json
```

- O primeiro `compor` valida o plano (`decupagem-invalida` traz `detalhes.problemas[]` com o campo e o motivo: corrija o plano e componha de novo) e monta a edição. Leia os `avisos` antes de mixar: `legenda-sem-posicao-livre`, `legenda-pouco-contraste`, `destaque-fora-do-texto`, `parametro-fora-do-limite`, `duracao-fora-da-recomendada`, `bloco-sem-rastreamento`, `rastreamento-sob-camera` (tabela "Avisos e erros" abaixo).
- O `mixar` trata a voz, põe a trilha (abaixa na fala) e os efeitos sonoros dos blocos, em -14 LUFS. O segundo `compor` liga esse áudio na edição (é rápido: só refaz o que mudou).

### 11. Conferir (QA) e corrigir antes de mostrar

```sh
"$CLI" qa <p> --sem-folhas --json            # rápido, enquanto corrige
"$CLI" previa <p> --rascunho --json          # MP4 rascunho (para as folhas e para o chat)
"$CLI" qa <p> --json                         # com as folhas de risco
```

- `dados.aprovado: false`: corrija cada item com `estado: "falha"` pela tabela de `references/checklist-qa.md`, da camada mais de baixo para a de cima (`cortes` → `plano` → `legenda` → `mixagem` → `render`), refaça a sequência a partir da camada mexida e rode o QA de novo.
- Abra as folhas (`dados.folhas[].arquivo`, são imagens) e confira com os olhos o que o QA não mede: texto com erro, bloco que não combina com a fala, recorte da pessoa vazando.
- A mesma falha voltou depois de **duas** correções: pare, explique ao usuário em uma frase e pergunte como prefere seguir.
- Não mostre nada ao usuário antes do QA aprovado.

### 12. Prévia

```sh
"$CLI" previa <p> --json
```

Mande a URL de `dados.url` ("Pronto! Abre esse link para ver a prévia: …") e pergunte se quer mudar algo. Se o navegador não abrir ou o usuário preferir, mande o rascunho (`projetos/<p>/previa/rascunho.mp4`). Pedidos de ajuste: `references/ajustes-e-memoria.md`.

### 13. Aprovado: MP4 final

```sh
"$CLI" previa <p> --parar --json
"$CLI" renderizar <p> --json
"$CLI" qa <p> --final --json
```

- O `renderizar` grava a próxima versão livre em `$SE/prontos/<p>-vN.mp4` e nunca sobrescreve uma versão entregue.
- O `qa --final` confere o MP4 (duração, quadros, áudio, D20). Falha na camada `render`: renderize de novo.

### 14. Entregar

Diga onde está o arquivo (`$SE/prontos/<p>-vN.mp4`) e resuma em uma ou duas frases o que foi feito (ex.: "Cortei 23 segundos de pausas, pus legenda, 14 animações e a sua música."). Se ficou algum aviso que você olhou e aceitou, diga qual em uma frase. Ofereça ajustes ("Se quiser mudar algo, é só falar.").

## Quando perguntar (e só então)

| Situação | Pergunta curta |
| --- | --- |
| Plano pronto, antes de montar (sempre, passo 9) | A proposta: "Quer mudar alguma coisa? Se tiver algum desses vídeos, manda aqui que eu encaixo." |
| Vários vídeos e a fala sugere outra ordem | "O vídeo 2 parece ser a abertura. Coloco ele primeiro?" |
| Vídeo horizontal | "Esse vídeo está deitado. Consegue me mandar a versão em pé (vertical)?" |
| Extra sem lugar claro na fala | "Onde você quer o print do anúncio: quando fala do preço ou no fim?" |
| Nome ou marca em dúvida na transcrição | "Você fala 'Aurora' ou 'Áurea' no começo?" |
| Pedido de ajuste ambíguo | "Quer a música mais baixa só nesse vídeo ou sempre?" (decide se vira preferência) |
| Mesma falha do QA depois de duas correções | Explique em uma frase, mostre a folha e pergunte como seguir. |

Todo o resto você decide sozinho, pelas references.

## Avisos e erros comuns

| Código | O que fazer |
| --- | --- |
| `binario-ausente`, `motor-incompleto`, `gsap-ausente` | O motor está incompleto: skill `seueditor-instalar`. |
| `fontes-ausentes`, `fontes-fora-do-cache` | Rode o `estilo fontes` que a `dica` mostra (precisa de internet) e repita o comando. |
| `projeto-inexistente`, `projeto-ausente` | Confira o nome da pasta do projeto (`dados.projeto` do `receber`). |
| `clipe-nao-normalizado`, `clipe-nao-transcrito`, `timeline-ausente` | Pulou um passo: rode o passo que falta e siga. |
| `cortes-desatualizados` | A transcrição foi refeita: `cortes sugerir` de novo (as decisões compatíveis ficam). |
| `candidatos-pendentes` | Faltou decidir candidatos de julgamento (passo 5). |
| `timeline-desatualizada` | Depois de `transcricao corrigir`: `cortes timeline`, e a sequência a partir do `compor`. |
| `decupagem-invalida` | Corrija o plano pelo `detalhes.problemas[]` (campo e motivo) e componha de novo. |
| `parametro-fora-do-limite` | Texto maior que o bloco aceita: encurte (`max_chars` no `references/direcao-editorial.md`). |
| `duracao-fora-da-recomendada` | Ajuste `inicio`/`fim` para a faixa do bloco. |
| `legenda-sem-posicao-livre` | Um bloco tomou o lugar da legenda: mude a `zona` dele ou encurte. |
| `legenda-pouco-contraste` | A legenda só achou lugar sobre fundo claro (roupa ou parede clara), porque os blocos ocupam o fundo bom. Mude a `zona` dos blocos daquele trecho (caso "rosto alto + roupa clara" em `references/direcao-editorial.md`, seção 4) e componha de novo. |
| `destaque-fora-do-texto` | O `destaque` do `gancho-cinetico` não está no `texto`: use uma palavra ou palavras seguidas do texto. |
| `trilha-inexistente` | O `trilha` do plano não é um id do acervo: use um id da `dica` (ou tire o campo). |
| `trilha-do-plano-ignorada` | O projeto tem música do usuário, que vence: tire o `trilha` do plano. |
| `regra-nicho-<id>`, `credencial-ausente`, `assinatura-ausente`, `aviso-padrao-ausente` | Regras do nicho do estilo (seção "Regras de nicho" de `references/sistema-de-estilos.md`). Mostre o trecho ao criador; não corte nem reescreva a fala sem ele pedir. Para a credencial, ponha o bloco `assinatura-profissional` (o `compor` preenche com o perfil.md). |
| `plano-cenario-instavel`, `plano-cenario-cantos` | O `texto-no-cenario` saiu sem perspectiva: a câmera mexe ou os cantos não formam uma superfície. Use num plano de tripé ou troque o bloco. |
| `recurso-ainda-sem-efeito` | O plano usou um campo que o contrato já aceita mas que só ganha efeito com o estilo que o pede (`arco`, `manter_ambiencia_db`, moldura `grampo`). Siga: o vídeo sai sem esse efeito. Não precisa contar ao criador. |
| `fundo-claro-para-estilo` | O fundo da gravação é mais claro do que o ideal para o estilo (ex.: Estúdio Noir). Passe a `dica` ao criador como sugestão e siga com o estilo que ele escolheu. |
| `texto-fora-da-fala`, `valor-fora-da-fala`, `numero-sem-fonte`, `cotacao-sem-fonte`, `faixa-cotacoes-numero`, `questao-sem-fonte`, `mito-fato-sem-fonte`, `texto-de-lei-sem-fonte`, `autos-texto-de-lei-sem-fonte`, `planta-numero-fora-da-fala` | Um bloco desenhado para um estilo de nicho (em qualquer estilo) mostra número, cotação, lei ou questão que não está na fala nem numa fonte do plano. Use só o que o criador disse (ou a fonte que ele deu na `nota`); nunca invente o dado. |
| `conta-incorreta`, `conta-invalida`, `conta-nao-conferida` | A conta do `conta-armada` (Lousa) não fecha: confira os números com a fala e corrija o plano. Não mostre conta errada. |
| `fonte-minima-familia`, `led-escuro` | O texto ficou no tamanho mínimo ou com pouco brilho: encurte a frase ou aumente a região (Pregão). |
| `noir-*`, `caderno-*`, `foto-fita-sem-foto`, `trilha-baixa-no-ambiente`, `placar-*`, `planta-*`, `escrita-giz-sincronia`, `linha-ecg-fora-do-corte`, `antes-depois-sem-nota`, `rqe-ausente`, `look-fora-do-estilo`, `bloco-fora-do-tom`, `sessao-*` | Regras de direção de cada estilo de nicho (V21–V30): a `mensagem` diz o que mudar e `references/estilos/<id>.md` explica. Ajuste o plano quando for falha; aviso de regra profissional (`rqe-ausente`, `sessao-psicologo-sem-crp`, `planta-ilustrativo`) segue a linha de `regra-nicho-<id>`: mostre ao criador, sem cortar a fala. |
| `bloco-sem-rastreamento`, `fallback-rastreamento` | O rosto não foi bem seguido naquele trecho e o bloco usou a versão segura. Aceite ou troque por um bloco que não segue o rosto. |
| `pouca-luz`, `rosto-cortado`, `rosto-fora-do-quadro`, `fundo-confunde-mascara` | Conselho para a próxima gravação: repasse em uma frase (passo 6) e ajuste o plano pela `dica` (`references/gravacao.md`, seção 10). |
| `conferencia-gravacao-falhou` | A conferência da gravação não rodou; o rastreamento está bom. Siga e tente `conferir-gravacao` depois. |
| `layout-area-vazia` | Um trecho de `layout` do plano deixa a área livre sem bloco por mais de 0,3 s (layout sem sentido). Ajuste o trecho para começar e acabar com o bloco, ou divida-o e volte para `tela-cheia` no buraco. |
| `camera-fora-da-tela-cheia`, `transicao-fora-da-tela-cheia`, `zona-trocada-pelo-layout`, `bloco-cruza-layout`, `layout-rosto-cortado`, `layout-curto` | Ajustes do layout do vídeo: o `compor` já corrigiu o que dava. Confira na folha e, se quiser, ajuste `layout.trechos` ou os eventos (`references/direcao-editorial.md`, seção 9). |
| `look-curto`, `flash-cor-longo`, `look-cor-desconhecida` | Looks de cor: cubra a frase inteira (1 s ou mais), deixe o flash curto e use uma cor do estilo (`references/direcao-editorial.md`, seção 10). Acima do teto (2 trechos de look e 2 `flash-cor` por ~60 s) o `compor` recusa o plano: guarde o look para uma virada forte. |
| `bloco-forcado-no-estilo` | Um evento usa `forcar_estilo` para um efeito de caráter forte (glitch, neon, scanlines...) fora dos estilos dele. Sem `forcar_estilo`, o `compor` recusa (`references/sistema-de-estilos.md`, seção 2): confira se a `nota` justifica ou troque o bloco. |
| `assinatura-excesso`, `densidade-variedade` | O vídeo repete os mesmos blocos: os de assinatura do estilo passaram de 1 a cada 30 s, ou há poucos tipos de recurso para o número de eventos. Troque alguns eventos por outros blocos do catálogo (de outros estilos ou da base), escolhendo o que melhor conta cada frase: eles entram com o acabamento do estilo. |
| `rastreamento-sob-camera`, `rastreamento-sob-extra` | Bloco que segue o rosto sobre punch-in ou extra: separe no tempo. |
| `sem-trilha`, `sem-sfx` | O acervo de som não está instalado (catálogo vazio) e não há música do usuário: o vídeo sai só com a voz. Diga isso na entrega, ofereça usar uma música dele e sugira refazer a instalação. |
| `trilha-curta`, `trilha-sem-alinhamento` | Normal com música curta ou sem batida marcada; nada a fazer. |
| `trilha-alta-na-fala` | Abaixe a trilha (`references/ajustes-e-memoria.md`, "a música tá alta"), sem gravar preferência se o usuário não pediu. |
| `cena-sem-fala` | Cena de nível 3 sem `fala` ou `nota`: ponha a frase (como se ouve no trecho) e o motivo no evento. |
| `cena-reprovada` | O `cena validar` achou falhas: corrija cada item (`detalhes.relatorio.itens`) e valide de novo (`references/cena-sob-medida.md`). |
| `ancora-nao-ouvida` | Uma âncora da cena não está na fala do trecho: use a palavra como está na transcrição. |
| `qa-reprovado` | Passo 11. |
| `composicao-desatualizada` | Componha de novo antes de renderizar ou de rodar o QA. |
| `versao-existente` | Use a próxima versão da `dica` (ou rode `renderizar` sem `--versao`). |
| `fora-da-d20` | Renderize de novo; se repetir, `"$CLI" autoteste --json` e fale com o suporte. |

## Subagentes (opcional)

A skill funciona igual sem eles. Se o seu app tiver o subagente `seueditor-qa-visual`, você pode mandar cada folha de risco para ele inspecionar em paralelo (ele devolve o que viu e a camada onde corrigir) enquanto confere o `qa.json`; sem ele, abra as folhas você mesmo, uma por uma.
