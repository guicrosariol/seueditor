# Extras: prints, fotos e B-roll (D16)

O usuário pode mandar, junto com a fala, imagens (print de tela, foto, anúncio) e vídeos de apoio (B-roll). Você descreve cada um e o encaixa no trecho da fala que fala daquele assunto. **O direcionamento do usuário sempre vence** ("põe o print quando eu falo do preço"). Na dúvida, pergunte.

## 1. Receber

```sh
seueditor extras receber --projeto <p> <arquivo1> [<arquivo2> ...]
```

- Aceita PNG, JPG, WEBP e HEIC (foto do iPhone) como print, e MP4, MOV, M4V, WEBM, MKV, AVI e 3GP como B-roll.
- O original fica intocado em `recebidos/`; a cópia de trabalho vai para `projetos/<p>/extras/` (`print-NN.*`, `broll-NN.mp4`). O B-roll sai vertical (1080×1920), 30 fps e **sem o áudio original**.
- Avisos para repassar em uma frase: `recorte-central` (B-roll horizontal: só o meio aparece; diga quanto), `baixa-resolucao` (pode sair menos nítido), `audio-descartado` (o som do B-roll não entra: é o normal). `extra-repetido`: o mesmo arquivo de novo, ignorado.

## 2. Olhar e descrever

Cada extra recebido tem uma imagem para você ver em `dados.recebidos[].folha` (relativa à pasta do projeto; `extras listar` mostra todos) (a folha de quadros do B-roll ou a miniatura do print). Abra e descreva o que mostra. Depois procure na fala (`timeline.json → transcricao.palavras`) o trecho sobre aquele assunto e grave:

```sh
seueditor extras descrever --projeto <p> print-01 --descricao "Anúncio do Residencial Aurora: prédio, 72 m², R$ 1,1 mi" --sugestao-trecho 21.3-23.3 --modo sobreposto --fala "esse é o residencial Aurora"
seueditor extras listar --projeto <p>
```

O trecho é em **tempo editado** (o da timeline), como o resto do plano.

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
| B-roll | só `tela_cheia` | 1,5–4 s, sem o som original, com a legenda por cima. `midia_inicio`: o segundo do B-roll em que o trecho começa (pule o começo tremido). |

- **Legenda sobre o print.** Num print em `tela_cheia`, a legenda é posicionada e medida sobre a imagem composta (o print com o fundo desfocado e o zoom), como aparece no vídeo: o `compor` fotografa esse trecho e o QA mede o contraste nele. Escreva na `descricao` o texto principal do print (ex.: "Orçamento: total R$ 68.000 em 45 dias"): se a fala repete esse texto (metade das palavras significativas, números pelo valor), a legenda some enquanto o print está na tela e volta depois (`dados.legenda.ocultas`). O extra aceita `"legenda": "manter"` (nunca some) ou `"ocultar"` (some mesmo sem repetir). Se o print ocupa a área útil inteira e é claro, a legenda que fica não acha lugar legível e o QA reprova `contraste-legenda`: oculte, ou use o print como card `sobreposto`.
- Dois extras não podem se sobrepor no tempo; um bloco que segue o rosto não deve cair sob um extra em tela cheia (`rastreamento-sob-extra`).
- Extras contam como motion pesado no ritmo: depois de um B-roll, um respiro.
- O `mixar` põe um whoosh na entrada de cada extra em tela cheia.

## 4. Quando perguntar

- Não há trecho na fala sobre o assunto do extra.
- Dois extras disputam o mesmo trecho.
- O extra parece não ter relação com o vídeo (pode ter vindo por engano).

Pergunta curta, com a sua sugestão: "Onde você quer o print do anúncio: quando fala do preço (0:35) ou no fim?"
