# Extras: prints, fotos e B-roll (D16)

O usuário pode mandar, junto com a fala, imagens (print de tela, foto, anúncio) e vídeos de apoio (B-roll, gravação de tela). Você descreve cada um e o encaixa no trecho da fala que fala daquele assunto. **O direcionamento do usuário sempre vence** ("põe o print quando eu falo do preço"). Na dúvida, pergunte.

**Pedir material de apoio.** Ao ler a transcrição, note as falas que pedem prova visual: um produto, um anúncio, um orçamento, um app, um resultado ("olha o print", "o anúncio desse prédio", "eu fiz isso no editor"). Se o usuário não mandou nada, ofereça em uma frase, ligada à fala: "Quando você fala do Residencial Aurora (0:20), quer mostrar o anúncio? Manda o print que eu coloco num celular." Peça **antes de planejar** e prefira B-roll a ilustração quando a coisa é real e específica (o imóvel, o lugar, o produto, o procedimento): o vídeo de verdade convence mais que um desenho. Junte os pedidos numa mensagem só, no máximo 3, com o segundo da fala. Não invente material: sem arquivo, siga com as ilustrações e os blocos.

## 1. Receber

```sh
seueditor extras receber --projeto <p> <arquivo1> [<arquivo2> ...]
```

- Aceita PNG, JPG, WEBP e HEIC (foto do iPhone) como print, e MP4, MOV, M4V, WEBM, MKV, AVI e 3GP como B-roll.
- O original fica intocado em `recebidos/`; a cópia de trabalho vai para `projetos/<p>/extras/` (`print-NN.*`, `broll-NN.mp4`). O B-roll sai vertical (1080×1920), 30 fps e **sem o áudio original**.
- Avisos para repassar em uma frase: `recorte-central` (B-roll horizontal: em tela cheia só o meio aparece; diga quanto. Ele ganha também uma cópia inteira, `extras/broll-NN.inteiro.mp4`, usada sozinha pelas colagens: proponha `janela` ou `dispositivo` navegador), `baixa-resolucao` (pode sair menos nítido), `audio-descartado` (o som do B-roll não entra: é o normal). `extra-repetido`: o mesmo arquivo de novo, ignorado.

## 2. Olhar e descrever

Cada extra recebido tem uma imagem para você ver em `dados.recebidos[].folha` (relativa à pasta do projeto; `extras listar` mostra todos) (a folha de quadros do B-roll ou a miniatura do print). Abra e descreva o que mostra. Depois procure na fala (`timeline.json → transcricao.palavras`) o trecho sobre aquele assunto e grave:

```sh
seueditor extras descrever --projeto <p> print-01 --descricao "Anúncio do Residencial Aurora: prédio, 72 m², R$ 1,1 mi" --sugestao-trecho 21.3-23.3 --modo sobreposto --fala "esse é o residencial Aurora"
seueditor extras listar --projeto <p>
```

O trecho é em **tempo editado** (o da timeline), como o resto do plano. `--modo` aceita também as colagens da seção 4.

**Apontar uma região do print.** Para `zoom-em-detalhe` (e o destaque de `janela`/`dispositivo`), gere a grade sobre o print e leia a célula do que importa:

```sh
seueditor folha projetos/<p>/extras/print-02.png --grade --largura 900
```

Num print, a grade é a **fina** (lado curto em 18; ex.: deitado 1920×1080 → colunas A–AF × linhas 1–18), para uma região pegar uma linha de texto só; num vídeo, a do T10 (lado curto em 9). Escreva a região como célula (`C5`) ou retângulo (`Q7:AE7`, cantos opostos), cobrindo a linha que a fala cita, de ponta a ponta. O `compor` lê os pixels do print: o destaque fica justo nas linhas que estão pelo menos metade dentro da região, e o enquadramento final do zoom não corta letra nas bordas. Se a linha cai entre duas linhas da grade, pegue as duas.

## 3. No plano (`decupagem.json` → `extras[]`)

```json
"extras": [
  { "id": "x01-print", "tipo": "print", "arquivo": "extras/print-01.png", "inicio": 21.3, "fim": 23.3,
    "modo": "sobreposto", "zona": "terco-superior", "descricao": "Anúncio do Residencial Aurora" },
  { "id": "x02-broll", "tipo": "broll", "arquivo": "extras/broll-01.mp4", "inicio": 23.3, "fim": 25.9,
    "modo": "tela_cheia", "midia_inicio": 0.5, "descricao": "Apartamento reformado" }
]
```

| Tipo | Modos | Regras |
| --- | --- | --- |
| Print | `sobreposto` (card na `zona`, padrão `terco-superior`) ou `tela_cheia` (imagem inteira sobre um fundo desfocado dela mesma, com zoom lento; `"movimento": "nenhum"` desliga) | 2–4 s. `tela_cheia` quando o print é o assunto (o usuário precisa ler); `sobreposto` quando é apoio. |
| B-roll | `tela_cheia` ou uma colagem (menos `zoom-em-detalhe`) | 1,5–4 s, sem o som original, com a legenda por cima. `midia_inicio`: o segundo do B-roll em que o trecho começa (pule o começo tremido). |

- **Legenda sobre o print.** Num print em `tela_cheia`, a legenda é posicionada e medida sobre a imagem composta (o print com o fundo desfocado e o zoom), como aparece no vídeo: o `compor` fotografa esse trecho e o QA mede o contraste nele. Escreva na `descricao` o texto principal do print (ex.: "Orçamento: total R$ 68.000 em 45 dias"): se a fala repete esse texto (metade das palavras significativas, números pelo valor), a legenda some enquanto o print está na tela e volta depois (`dados.legenda.ocultas`). O extra aceita `"legenda": "manter"` (nunca some) ou `"ocultar"` (some mesmo sem repetir). Se o print ocupa a área útil inteira e é claro, a legenda que fica não acha lugar legível e o QA reprova `contraste-legenda`: oculte, ou use o print como card `sobreposto`.
- Dois extras não podem se sobrepor no tempo; um bloco que segue o rosto não deve cair sob um extra em tela cheia (`rastreamento-sob-extra`).
- Extras contam como motion pesado no ritmo: depois de um B-roll, um respiro.
- O `mixar` põe um whoosh na entrada de cada extra em tela cheia, um obturador (`camera`) no print sobreposto, um whoosh no B-roll sobreposto e os SFX das colagens (abaixo).

## 4. Colagens (V09)

Para mostrar o material como ele é (o print legível, a gravação de tela sem recorte, vários vídeos juntos), use um modo de colagem. Tudo é determinístico: o `compor` encaixa a mídia sem distorcer, dentro da safe zone e acima da legenda, com as cores, raios e sombras do estilo.

| Modo | Quando | Mídias | Mín. |
| --- | --- | --- | --- |
| `janela` | Print ou gravação de tela que precisa ser lido (o cartão do estilo, inteiro). Gravação horizontal: aqui, não em `tela_cheia`; a janela ocupa a altura toda e as faixas mostram a gravação desfocada. | 1 | 1,5 s |
| `dispositivo` | O print "é" de um app ou site: `"moldura": "celular"` (padrão; print em pé) ou `"navegador"` (página ou gravação deitada). Moldura genérica, sem marca. | 1 | 1,5 s |
| `pilha` | Vários prints do mesmo assunto que caem um a um ("três orçamentos", "os comentários"). | 2–4 | 2,2 s + 0,5 s por mídia além de 2 |
| `feed` | Muitos vídeos curtos de uma vez ("isso está em todo lugar"); cada um vira um ladrilho 9:16 recortado. | 2–9 | 1,8 s |
| `zoom-em-detalhe` | Um número ou linha de um print ("72 m²", "o total"): mostra o print e aproxima na `regiao`, que ganha um destaque. Só print. | 1 | 2,4 s |

```json
{ "id": "x02-orcamentos", "tipo": "print", "arquivo": "extras/print-03.png",
  "mais_arquivos": ["extras/print-04.png", "extras/print-05.png"],
  "inicio": 12.9, "fim": 15.9, "modo": "pilha", "rotulo": "ORÇAMENTOS DE 1 MINUTO" },
{ "id": "x04-ficha", "tipo": "print", "arquivo": "extras/print-02.png",
  "inicio": 29.2, "fim": 32.9, "modo": "zoom-em-detalhe", "regiao": "I3:L4" }
```

- `mais_arquivos`: as outras mídias (pilha e feed), na ordem em que entram; o tipo de cada uma vem da extensão (prints e vídeos podem se misturar).
- `regiao` (célula da grade, seção 2): obrigatória no `zoom-em-detalhe` (aproxima até 4×); em `janela`/`dispositivo`, a mídia aproxima de leve (até 2,5×) na região e ela ganha o destaque. Use para o texto que a fala cita ficar legível (ex.: o nome no anúncio, a prévia na gravação de tela).
- `rotulo`: título curto acima da colagem (até 40 caracteres). Opcional.
- `movimento: "nenhum"` desliga o zoom lento (ele já não roda no feed, no zoom nem com destaque).
- **Onde fica.** Num trecho de layout `tela-cheia` (o padrão) ou `grade`, a colagem cobre a tela sobre o fundo do estilo, usa a safe zone inteira e a pessoa some; a legenda desce para o pé da safe zone (as frases quebram no começo e no fim da colagem). Num trecho `janela`, `metade-*` ou `pip`, ela ocupa a área livre e a pessoa continua (combine com o `layout` do plano). Não deixe uma colagem atravessar a troca de layout (`colagem-cruza-layout`).
- **SFX no quadro:** whoosh na entrada, um pop por mídia da pilha, um whoosh na aproximação do zoom e um pop no destaque (as famílias do estilo).
- **Legibilidade.** O `compor` avisa `colagem-pequena` (aviso) e `colagem-ilegivel` (o QA reprova `colagem-leitura`) quando o texto da mídia fica pequeno: o print aparece a menos de 35% (ou 25%) do tamanho da tela original. Troque para `zoom-em-detalhe`, tire mídias da pilha, use a colagem num trecho de tela cheia, ou divida em dois extras.
- A legenda continua (D16) e desvia da colagem; o QA mede contraste e texto na borda sobre ela.

## 5. Quando perguntar

- Não há trecho na fala sobre o assunto do extra.
- Dois extras disputam o mesmo trecho.
- O extra parece não ter relação com o vídeo (pode ter vindo por engano).

Pergunta curta, com a sua sugestão: "Onde você quer o print do anúncio: quando fala do preço (0:35) ou no fim?"
