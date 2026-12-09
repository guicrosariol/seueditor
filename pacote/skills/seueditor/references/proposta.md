# Proposta: ler a resposta do criador (D27)

Depois da proposta (SKILL.md, passo 9), o criador responde no chat do jeito dele: curto, com gíria, misturando pedido com aprovação, às vezes mandando arquivo sem dizer nada. Antes de agir, descubra **o que a mensagem é** e, se for ajuste, **o que exatamente muda**.

## 1. O que a mensagem é

Uma mensagem pode ter mais de uma coisa. Separe as partes e trate cada uma.

| A mensagem traz… | Exemplos | O que fazer |
|---|---|---|
| **Só aprovação** | "pode seguir", "bora", "manda ver", "tá ótimo", "perfeito", "show", "gostei", "fechou", 👍 | Siga para o passo 10 sem perguntar mais nada. Os pedidos de B-roll sem vídeo ficam com a alternativa. |
| **Ajuste + aprovação** | "gostei, só tira o preto e branco", "tá bom, mas no preço põe só o número", "pode seguir, tirando a mira" | Faça o ajuste e siga direto para o passo 10. Diga em uma frase o que mudou ("Tirei o preto e branco. Vou montar."). |
| **Só ajuste** | "tira o preto e branco", "no 0:39 quero o desenho do rosto", "achei muita coisa" | Mude o plano, rode `seueditor proposta <p>` de novo e mande `dados.texto` como está. A CLI compara com a proposta anterior: com **1 ou 2 mudanças**, o texto traz só as linhas que mudaram; com **3 ou mais** (ou pedidos que mexem no vídeo todo, como ritmo ou estilo), traz o plano inteiro com **Novo**, **Mudou** e **Saiu** marcados, para ele ver o vídeo completo antes de aprovar. A pergunta do fim ("Assim fica bom? Se sim, eu monto.") já vem no texto. |
| **Material** | um vídeo ou foto, com ou sem texto ("toma a fachada") | `extras receber` e `extras descrever` (`references/extras.md`). Ache o momento: o pedido de B-roll que o arquivo atende, ou o que ele disse ("isso é pro 0:22"). Ponha em `extras[]` no trecho do evento e tire o evento. Se não der para saber onde entra, pergunte citando as opções. Material **sem** outro pedido conta como aprovação do resto. |
| **Promessa de material** | "vou gravar a fachada e te mando", "depois mando o vídeo" | Não monte. Diga que espera ("Combinado, quando mandar eu encaixo e monto.") e pare. |
| **Sem material** | "não tenho esses vídeos", "não tenho" | Siga com as alternativas. Se não veio outro pedido, conta como aprovação: siga para o passo 10. |
| **Pergunta** | "o que é B-roll?", "como fica esse painel?", "por que preto e branco?" | Responda em uma ou duas frases e **não siga**. Para "como fica", mostre a imagem: `cena previa` de uma cena ou `folha` de um momento. Termine perguntando se pode seguir. |
| **Dúvida ou hesitação** | "hmm", "sei lá", "acho que tá bom?", "?" | Não conte como aprovação. Pergunte uma coisa só: "Quer mudar algo ou posso montar?" |
| **Fora da proposta** | "pode deixar a música mais animada?", "coloca minha logo" | Trate como ajuste do plano (trilha, `references/direcao-editorial.md`, seção 8) ou encaminhe (marca: skill `seueditor-instalar`). Depois, o mesmo que "ajuste" ou "ajuste + aprovação". |

Na dúvida entre "ajuste" e "ajuste + aprovação", o que decide é se há um sinal de "pode seguir" (bora, pode, manda, tá bom, fechou...). Sem ele, mostre as linhas que mudaram e pergunte.

## 2. Achar o momento de que ele fala

O criador aponta o momento de vários jeitos. Procure nesta ordem, nas linhas da proposta (`dados.linhas` do `seueditor proposta`, cada uma com `ref`, o id no plano):

1. **Pelo tempo:** "no 0:39", "no segundo 20", "no começo" (as 2 primeiras linhas), "no fim" (as 2 últimas).
2. **Pela fala:** "na parte do botox", "quando eu falo do preço": a linha cuja fala tem essas palavras.
3. **Pelo que entra:** "aquele zoom", "a mira", "o painel do prédio", "o texto verde".
4. **Por tipo, em todas:** "tira os zooms", "menos texto", "sem preto e branco": todas as linhas daquele tipo (Câmera, Texto na tela, Cor...).

Se a referência cai em **duas ou mais linhas** e o pedido não vale para todas ("tira o zoom", com 4 zooms), pergunte qual, citando as linhas: "Tem zoom no 0:05, 0:10, 0:18 e 0:53. Tiro todos ou só algum?". Se cai em **nenhuma**, pergunte o que ele quis dizer, com a fala mais parecida.

## 3. Pedidos de gosto: traduzir em mudança no plano

| Ele diz | Mude no plano |
|---|---|
| "tá muito poluído", "muita coisa", "menos animação" | Tire de 20 a 30% dos eventos: primeiro câmera repetida e texto que repete a fala, depois os mais fracos. Fique dentro da meta de ritmo do `densidade` (`ritmo.densidade: "calmo"` se ele quer bem limpo). Mostre o que saiu. |
| "quero mais dinâmico", "tá parado", "mais coisa" | `ritmo.densidade: "intenso"` e mais eventos nos trechos parados (câmera, ênfase de palavra). |
| "menos texto" | Troque textos na tela por câmera ou animação; mantenha números e o gancho. |
| "mais sério", "menos chamativo" | Tire flash de cor, efeitos fortes e cores de destaque; considere outro estilo e diga qual. |
| "outro estilo", "não gostei das cores" | Proponha 2 estilos com uma frase cada (`references/sistema-de-estilos.md`) e espere a escolha. |
| "gostei do X, põe mais disso" | Mais eventos do mesmo tipo, sem repetir o mesmo bloco seguido (`densidade-repeticao`). |

Depois de mudar, rode `seueditor proposta <p>` **uma vez** e mande `dados.texto` (`dados.modo` diz se veio só o que mudou ou o plano inteiro). Rodar duas vezes na mesma rodada apaga as marcas, porque a segunda compara com a primeira; se isso acontecer, ou se quiser mostrar tudo sem marcas, use `--do-zero`.

## 4. Preferência ou só este vídeo

"Sempre", "nunca", "em todos os vídeos", "eu não gosto de…" é preferência: além de mudar o plano, grave uma nota com `aprendizado` (`references/ajustes-e-memoria.md`, seção 2), por exemplo "não usar preto e branco". Sem essas palavras, mude só este plano.

## 5. Não fique girando

- Depois de **três rodadas** de ajuste na proposta, ofereça montar para ele ver: "Quer que eu monte assim para você ver? Às vezes é mais fácil ajustar vendo."
- Não pergunte duas vezes a mesma coisa. Se ele já aprovou, não peça confirmação de novo.
- Não mostre jargão nas respostas (bloco, evento, decupagem, nível, zona): fale do que aparece na tela.

## 6. Exemplos

**"gostei, só tira essa mira do rosto"**: ajuste + aprovação. A mira é a linha 0:16 ("E hoje, a IA faz"). Tire o evento, diga "Tirei a mira. Vou montar o vídeo." e siga para o passo 10.

**"tá muita coisa"**: só ajuste, de gosto. Tire os zooms repetidos (0:10 e 0:18) e o texto do 0:07, que repete a fala. São 3 mudanças: a `proposta` manda o plano inteiro, com as linhas que saíram em **Saiu**.

**um vídeo da fachada, sem texto**: material. Ele atende o pedido do 0:22. Receba, ponha no trecho do evento do prédio, tire o evento e, como não veio outro pedido, siga para o passo 10: "Encaixei a fachada no 0:22. Vou montar."

**"no botox eu queria que aparecesse o rosto de verdade, vou gravar"**: promessa de material. Ponha o `broll_sugerido` no evento do rosto, responda "Combinado, quando mandar eu encaixo e monto." e pare.

**"o que é esse painel que se transforma?"**: pergunta. Explique em uma frase, mande a imagem do `cena previa` e pergunte se pode seguir.
