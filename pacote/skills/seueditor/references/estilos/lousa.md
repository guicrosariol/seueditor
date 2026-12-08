# Estilo Lousa (educação): regras de direção

Leia quando o estilo do vídeo for `lousa` (aulas curtas, concursos, vestibular e ENEM, idiomas, macetes). A ideia: **a aula que todo mundo lembra**. Quadro verde, palavras escritas a giz no ritmo da fala, esquemas que se montam, o apagador entre um assunto e outro, questão de prova com a alternativa certa circulada e o selo "CAI NA PROVA".

## 1. O que o estilo já faz sozinho

- Tudo o que é desenhado sai a giz: textos grandes dos blocos ganham a textura de giz, as ilustrações saem hachuradas a giz (render `giz`) e as telas cheias ganham a moldura de madeira.
- A **legenda não é giz**: Lexend, giz branco com contorno escuro e a palavra ativa em amarelo. Ela é feita para ler rápido. Não peça legenda a giz.
- Layout padrão `dividida-grafico-em-cima`: a lousa em cima, o professor embaixo. Use `tela-cheia` nos trechos sem nada escrito.
- O `compor` calcula sozinho as marcas de tempo (`marcas`) da `escrita-giz`, do `esquema-giz` e da `questao-prova` pela transcrição. **Não escreva `marcas` no plano**, a não ser para corrigir um caso que o QA apontou.

## 2. Qual bloco para cada momento

| Momento da fala | Bloco | Como preencher |
| --- | --- | --- |
| O termo ou a regra da aula ("crase é a mais a") | `escrita-giz` | `texto`: as palavras **como são ditas** (até 3 linhas, com `|`). `cores`: uma cor por palavra (`branco`, `amarelo`, `rosa`, `azul`, `verde`); o termo-chave em amarelo. |
| "São três casos / três regras" | `esquema-giz` | `centro`: o termo; `ramos`: 2 a 5, cada um com palavras ditas no trecho (é por elas que o ramo aparece na hora certa). `tipo: chave` para lista de casos, `mapa` para relações. |
| Uma conta, uma fórmula, uma equação | `conta-armada` | `passos`: um por linha (`3x + 5 = 20`, `3x = 15`, `x = 5`) ou `armada: true` com as parcelas e o resultado. **Confira a conta**: com um passo errado o plano é recusado (`conta-incorreta`). |
| "Olha essa questão" | `questao-prova` | `enunciado` curto, `alternativas` (até 5), `correta` (A–E). A certa é circulada quando o professor diz a letra ("letra B"). `riscar: true` risca as erradas. |
| "Isso cai muito", "pegadinha", "decore" | `selo-cai-na-prova` | `texto`: `CAI NA PROVA`, `PEGADINHA` (cor `rosa`, som de erro) ou `DECORE`. No máximo 2 por vídeo. |
| Um mnemônico ("SOH CAH TOA") | `macete` | O post-it é a única coisa que não é giz: use só para macete. |
| Troca de assunto ("agora o segundo caso") | `apagador` | Transição de 0,8 a 1,4 s. No máximo 1 a cada ~20 s; não use como enfeite. |

Também combinam: `lista-progressiva`, `pergunta-resposta`, `fluxo-passos`, `linha-do-tempo`, `antes-depois`, os traços à mão (`circulo-desenhado`, `seta-desenhada`, `sublinhado-desenhado`, `palavra-riscada`, `moldura-tracejada`), `card-numero`, `comentario-cta` ("comenta a letra") e `cta-arroba`. Ficam fora os blocos de outros mundos (glitch, neon, scanlines, vidro, HUD, zoom de impacto, borrão, grão de filme): não use, mesmo quando o `compor` aceita.

## 3. Ilustrações de aula

Quando a frase fala de uma coisa que se vê, use uma cena `ilustracao-rotulada` (veja `cena-sob-medida.md`). As de aula:

- `globo`: continentes (`continente[america-do-sul]`...), `equador`, `pino` (opção `pino`: "lat lon" ou um continente).
- `celula`: `nucleo`, `mitocondria`, `membrana`, `ribossomo`, `golgi`... (`tipo=vegetal` traz `parede`, `cloroplasto`, `vacuolo`).
- `eixo-grafico`: `curva`, `raiz`, `vertice`, `corte-y`, `eixo-x`, `eixo-y` (opções `tipo`, `a`, `b`, `c`: a função de verdade da aula).

Os rótulos saem só da fala, como em todo estilo.

## 4. Regras de conteúdo

- **Banca e ano** na `questao-prova` (`banca`, `ano`) só quando o professor disse no vídeo. Fora disso o QA avisa `questao-sem-fonte`: tire os campos. Nunca atribua a uma banca uma questão que ela não fez.
- **Conta certa sempre.** O bloco não mostra conta errada; o plano com conta errada é recusado.
- O texto a giz é o que o professor diz, não um resumo inventado. Encurte, mas com as palavras dele.

## 5. Ritmo

- `densidade: padrao`, cortes a cada 2 a 5 s: aula pede respiro. Deixe a escrita terminar antes do próximo bloco (o QA `escrita-giz-sincronia` falha se uma palavra terminar mais de 0,3 s depois de ser dita).
- Um quadro de cada vez na lousa: não empilhe dois blocos de giz no mesmo trecho.
- Punch-in suave (1,08) nos bordões do professor.

## 6. Som

Trilha calma (`lo-fi`, `calmo` ou `divertido`) baixa, a −26 dB. Os efeitos vêm dos blocos: risco (`swoosh-texto`) quando o giz começa a escrever, batida leve (`tick-sutil`) no ponto final e nos ramos, `ding-positivo` na alternativa certa, `erro-seco` na pegadinha, `papel` no apagador e no post-it. Os sons próprios de giz e de apagador dependem da aprovação do acervo (V20-proposta-sfx.md).
