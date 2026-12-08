# Banco de referências (V01)

Os Reels de referência decompostos evento por evento, para guiar o repertório da v2. **Cada referência é a amostra de um estilo de edição diferente**: o produto vai ter vários estilos, e o banco cresce com novas referências. Os vídeos são conteúdo de terceiros, usados só como estudo: ficam em `testes/saidas/referencias-v2/` (fora do git e do pacote). Aqui só entra texto descritivo nosso.

- Uma ficha por referência: `<id>.md`, a partir de [`_modelo.md`](_modelo.md).
- A ferramenta [`ferramentas/referencia.ts`](../../../ferramentas/referencia.ts) mede o vídeo (cortes, loudness, espectrograma, transientes) e gera as folhas de quadros para olhar.
- A contagem de eventos, o índice de técnicas e a proposta de prioridade abaixo são **gerados** a partir das fichas e do catálogo por `node ferramentas/referencia.ts indice --escrever`. Não edite à mão o que está entre os marcadores `<!-- ... -->`.

## Índice por estilo

| Estilo | Referências | Assinatura em uma linha | Ticket de estilo |
| --- | --- | --- | --- |
| **Tech/Mono** | [R1](R1.md) | Tela dividida (gráfico claro em cima, rosto embaixo), legenda em etiqueta mono caixa alta, UI recriada que se preenche com a fala, um acento laranja. | V03 |
| **Editorial** | [R2](R2.md) | Revista: serifa de display + grotesca pesada, verde-garrafa/creme/dourado, texto atrás da cabeça, prompts e interfaces no mesmo verde, vários planos gravados. | V02 |
| **Pop/Cor** | [R3](R3.md) | Grotesca extra pesada com acento verde-limão e rabiscos, o vídeo vira janela/grade/tela de app, looks de cor (P&B, vermelho, salmão) e glitch RGB. | novo (proposta) |
| **Recorte cinemático** | [R4](R4.md) | Fotografia quente de cinema, muitas locações, tipografia mista que se espalha em volta do corpo, silhueta, HUD de rastreamento, texto no contorno. | novo (proposta); usa tokens do V02 |
| **Vitrine de efeitos** | [R5](R5.md) | Um efeito por segundo com menu lateral marcando o atual; cenas "impressas" (cédula, jornal, quadrinho) e efeitos com máscara. | novo (proposta); é mais catálogo que estilo |
| **Estúdio Noir** | [R6](R6.md) | Estúdio escuro, legenda que pousa palavra a palavra, um único vermelho com brilho (dinheiro e emoção), cortes secos para uma prancheta clara P&B com grade técnica e objeto com sombra. | V21 |
| **Diário de Cinema** | [R7](R7.md) | Composições tipográficas brancas (ligação pequena, chave enorme, emoção em caligrafia, virada condensada) presas ao cenário, sobre entrevista e B-roll de história. Mesma família do R4. | V22 |

**Inspiração de motion (sem decomposição):** [_inspiracao-prompt-motion.md](_inspiracao-prompt-motion.md) — 12 vídeos selecionados do Prompt Motion, com a técnica e o ticket que cada um alimenta.

O planejamento (DV2) previa dois estilos novos, Editorial e Tech/Mono. Olhando as cinco referências como estilos distintos, proponho mais três famílias para o dono decidir se entram como estilos-base depois: **Pop/Cor**, **Recorte cinemático** e **Vitrine de efeitos**. Os três compartilham muito repertório com os dois previstos (looks, máscara, interfaces), então o custo marginal de cada estilo novo é principalmente tokens e regras de ritmo.

### Assinaturas lado a lado

| | Tech/Mono (R1) | Editorial (R2) | Pop/Cor (R3) | Recorte cinemático (R4) | Vitrine de efeitos (R5) |
| --- | --- | --- | --- | --- | --- |
| **Tipografia** | mono caixa alta (legenda) + grotesca de UI | serifa display/itálica + grotesca pesada; legenda serifada pequena | grotesca extra pesada + script e etiqueta inclinada | serifa itálica + grotesca condensada + mono de HUD, neon, dourado | pílulas com grotesca; serifa clássica nas cenas impressas |
| **Paleta** | off-white, branco, acento laranja-tijolo | verde-garrafa, creme, dourado | cenário quente + verde-limão; off-white nas apresentações | âmbar/marrom de cinema; creme e marinho nas silhuetas | escuro frio + menu verde; creme, verde-cédula, P&B |
| **Ritmo** | 1 plano só; gráfico novo a cada 1–2 s | planos gravados a cada 3–8 s + gráfico a cada 1–2 s | 1 plano; trocas de layout e cor a cada 2–4 s | locação nova a cada 1–4 s; texto a cada ~1 s | 1 efeito por segundo |
| **Layouts** | tela dividida; cena gráfica em tela cheia | fundo trocado; janela recursiva; interface em tela cheia | janela sobre fundo claro; antes/depois empilhado; tela dividida com gravação de tela | sempre tela cheia; silhueta e recorte | menu lateral fixo + tela cheia |
| **Transições** | corte seco, pop | corte seco, desfoque, wipe | corte seco, glitch RGB, banho de cor | borrão de movimento, corte na batida | o próprio efeito (rasgo, mergulho, camadas, partículas) |
| **Som** | voz + música baixa; impacto no gancho; pops de UI | quedas graves por bloco; tons de UI; o mais denso em transientes | música melódica; silêncio antes da virada; bipes e ruído no glitch | batida contínua; música some antes do drop; pancada grave | graves em blocos; tons de UI; whoosh e ruído nos efeitos |

## Contagem de eventos (critério 1 do V01)

Um evento é qualquer mudança visual que um editor teria de fazer (elemento que entra ou muda de estado, corte, look, transição); a legenda contínua e os elementos fixos contam uma vez. Os eventos foram levantados olhando as folhas a 1 quadro/s, as folhas densas a 6 quadros/s nos trechos mais agitados e os quadros antes/depois de cada corte detectado.

<!-- contagem:inicio -->
| Referência | Estilo | Duração (s) | Eventos detectados | Classificados | % | Eventos gráficos (texto ou gráfico) | Gráficos/min | Eventos/min |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| R1 | Tech/Mono | 41,5 | 36 | 36 | 100% | 35 | 50,6 | 52,0 |
| R2 | Editorial | 54,0 | 44 | 44 | 100% | 36 | 40,0 | 48,9 |
| R3 | Pop/Cor | 57,6 | 37 | 37 | 100% | 19 | 19,8 | 38,5 |
| R4 | Recorte cinemático | 33,0 | 33 | 33 | 100% | 28 | 50,9 | 60,0 |
| R5 | Vitrine de efeitos | 26,0 | 25 | 23 | 92% | 17 | 39,2 | 57,7 |
| R6 | Estúdio Noir | 11,6 | 14 | 14 | 100% | 12 | 62,1 | 72,4 |
| R7 | Diário de Cinema | 23,0 | 27 | 27 | 100% | 18 | 47,0 | 70,4 |
| **Total** | | | **216** | **214** | **99%** | | | |
<!-- contagem:fim -->

## Índice de técnicas

Ordenado por número de estilos, depois de referências, depois de ocorrências. **Classificação:** `bloco existente` (já está na v1; o nome entre crases é o bloco), `bloco novo` (componente parametrizável a criar), `cena sob medida` (nível 3, desenhada para a frase) ou `gravação` (não sai da edição; vai para o guia do V14).

<!-- indice:inicio -->
| # | Técnica | Estilos | Nº de estilos | Referências | Ocorrências | Classificação | Ticket |
| ---: | --- | --- | ---: | --- | ---: | --- | --- |
| 1 | `gancho-tipografico` Gancho/frase tipográfica palavra a palavra, com fonte mista | Diário de Cinema, Editorial, Estúdio Noir, Pop/Cor, Recorte cinemático, Vitrine de efeitos | 6 | R2, R3, R4, R5, R6, R7 | 25 | bloco existente (`gancho-cinetico`; fonte mista nos tokens) | V02 |
| 2 | `troca-plano` Corte para outro plano, ângulo ou locação gravados | Diário de Cinema, Editorial, Estúdio Noir, Pop/Cor, Recorte cinemático | 5 | R2, R3, R4, R6, R7 | 31 | gravação | V14 |
| 3 | `palavra-enfase` Palavra-chave enorme | Diário de Cinema, Editorial, Estúdio Noir, Pop/Cor, Recorte cinemático | 5 | R2, R3, R4, R6, R7 | 14 | bloco existente (`enfase-palavra`) | V02 |
| 4 | `legenda-continua` Legenda contínua da fala | Diário de Cinema, Editorial, Estúdio Noir, Pop/Cor, Tech/Mono | 5 | R1, R2, R3, R6, R7 | 9 | bloco existente (`legenda-palavra-ativa`; variantes por estilo) | V02, V03 |
| 5 | `cta-comente` CTA "comente PALAVRA" (tipográfico ou com caixa) | Editorial, Pop/Cor, Recorte cinemático, Tech/Mono, Vitrine de efeitos | 5 | R1, R2, R3, R4, R5 | 7 | bloco novo | V08 |
| 6 | `numero-destaque` Número, contador, timecode ou flip em destaque | Editorial, Estúdio Noir, Recorte cinemático, Tech/Mono, Vitrine de efeitos | 5 | R1, R2, R4, R5, R6 | 7 | bloco existente (`card-numero`; variantes timecode e flip) | V04 |
| 7 | `cena-grafica` Cena gráfica em tela cheia que ilustra a frase (a pessoa sai) | Editorial, Estúdio Noir, Recorte cinemático, Tech/Mono | 4 | R1, R2, R4, R6 | 12 | cena sob medida | V10 |
| 8 | `rotulo-pilula` Rótulos e títulos em pílula ou etiqueta | Editorial, Pop/Cor, Tech/Mono, Vitrine de efeitos | 4 | R1, R2, R3, R5 | 10 | bloco novo | V04 |
| 9 | `anotacao-mao` Setas, rabiscos e molduras tracejadas desenhados à mão | Pop/Cor, Recorte cinemático, Tech/Mono, Vitrine de efeitos | 4 | R1, R3, R4, R5 | 9 | bloco novo | V04 |
| 10 | `look-cor` Look de cor por trecho (P&B, tinta, moody, frio, flash de cor, fade) | Diário de Cinema, Editorial, Pop/Cor, Recorte cinemático | 4 | R2, R3, R4, R7 | 9 | bloco novo | V06 |
| 11 | `mural-videos` Mural/grade de thumbnails ou Reels | Editorial, Pop/Cor, Tech/Mono, Vitrine de efeitos | 4 | R1, R2, R3, R5 | 9 | bloco novo | V09 |
| 12 | `prompt-digitando` Caixa de prompt, chat, documento ou teclado digitando | Editorial, Pop/Cor, Tech/Mono, Vitrine de efeitos | 4 | R1, R2, R3, R5 | 8 | bloco novo | V08 |
| 13 | `texto-atras` Texto atrás da pessoa | Diário de Cinema, Editorial, Recorte cinemático, Vitrine de efeitos | 4 | R2, R4, R5, R7 | 7 | bloco existente (`texto-atras-pessoa`) | V02 |
| 14 | `camadas-3d` Cartões ou camadas em perspectiva 3D | Editorial, Estúdio Noir, Tech/Mono, Vitrine de efeitos | 4 | R1, R2, R5, R6 | 4 | cena sob medida | V10 |
| 15 | `print-janela` Print ou gravação de tela num cartão, janela ou celular | Editorial, Pop/Cor, Tech/Mono | 3 | R1, R2, R3 | 15 | bloco novo | V09 |
| 16 | `texto-espalhado` Palavras espalhadas, repetidas, em curva ou perspectiva em volta da pessoa | Diário de Cinema, Pop/Cor, Recorte cinemático | 3 | R3, R4, R7 | 11 | bloco novo | V04 |
| 17 | `fundo-trocado` Pessoa recortada sobre fundo liso ou como silhueta | Editorial, Recorte cinemático, Vitrine de efeitos | 3 | R2, R4, R5 | 8 | bloco novo | V07 |
| 18 | `comentario-ui` Caixa de comentário, notificação ou balão de chat | Editorial, Tech/Mono, Vitrine de efeitos | 3 | R1, R2, R5 | 7 | bloco novo | V08 |
| 19 | `impresso-estilizado` Impresso com retrato (revista, jornal, cédula, quadrinho) | Editorial, Estúdio Noir, Vitrine de efeitos | 3 | R2, R5, R6 | 6 | cena sob medida | V10 |
| 20 | `texto-brilho` Texto neon ou metálico | Estúdio Noir, Recorte cinemático | 2 | R4, R6 | 6 | bloco novo | V04 |
| 21 | `video-janela` Vídeo da pessoa em janela/cartão sobre fundo (inclui recursivo) | Editorial, Pop/Cor | 2 | R2, R3 | 6 | bloco novo | V05 |
| 22 | `borrao-movimento` Transição com borrão de movimento ou desfoque | Editorial, Recorte cinemático | 2 | R2, R4 | 4 | bloco novo | V04 |
| 23 | `icone-riscado` Ícone de app genérico riscado | Editorial, Tech/Mono | 2 | R1, R2 | 4 | bloco novo | V08 |
| 24 | `perfil-seguir` Card de perfil com botão seguir | Editorial, Tech/Mono | 2 | R1, R2 | 4 | bloco novo | V08 |
| 25 | `texto-orbita` Texto ancorado em volta da cabeça (órbita, mostrador, pilha) | Diário de Cinema, Vitrine de efeitos | 2 | R5, R7 | 4 | bloco novo | V07 |
| 26 | `faixa-decorativa` Faixa, curva ou arcos decorativos | Estúdio Noir, Recorte cinemático | 2 | R4, R6 | 3 | bloco novo | V04 |
| 27 | `glitch` Glitch RGB, fatiado ou ruído | Pop/Cor, Recorte cinemático | 2 | R3, R4 | 3 | bloco novo | V04 |
| 28 | `grade-icones` Grade de ícones ou personagens montando | Estúdio Noir, Tech/Mono | 2 | R1, R6 | 3 | cena sob medida | V10 |
| 29 | `tela-dividida` Tela dividida: gráfico numa metade, pessoa na outra | Pop/Cor, Tech/Mono | 2 | R1, R3 | 3 | bloco novo | V05 |
| 30 | `antes-depois` Comparação antes/depois (lado a lado, empilhada ou wipe) | Editorial, Pop/Cor | 2 | R2, R3 | 2 | bloco existente (`antes-depois`; variantes wipe e com vídeo) | V05 |
| 31 | `camera-de-cima` Câmera de cima | Diário de Cinema, Recorte cinemático | 2 | R4, R7 | 2 | gravação | V14 |
| 32 | `timeline-editor` Timeline ou player de editor | Editorial, Tech/Mono | 2 | R1, R2 | 2 | bloco novo | V08 |
| 33 | `cards-colunas` Cards em colunas que se preenchem com a fala | Tech/Mono | 1 | R1 | 4 | cena sob medida | V10 |
| 34 | `lista-marcando` Lista que aparece item a item ou vai marcando | Tech/Mono | 1 | R1 | 4 | bloco existente (`lista-progressiva`; variante checklist) | V08 |
| 35 | `variacoes-ia` Variações do próprio vídeo geradas por IA (material do criador) | Pop/Cor | 1 | R3 | 4 | gravação (geração fica fora pela DV6) | V14 |
| 36 | `hud-rastreamento` HUD de rastreamento no rosto (mira, confiança, coordenadas) | Recorte cinemático | 1 | R4 | 3 | bloco novo | V07 |
| 37 | `texto-desfoque` Texto que entra ou se desfaz com desfoque/borrão | Recorte cinemático | 1 | R4 | 3 | bloco novo | V04 |
| 38 | `contorno-texto` Contorno tracejado da pessoa com texto correndo nele | Recorte cinemático | 1 | R4 | 2 | bloco novo | V07 |
| 39 | `grafico-dados` Gráfico de barras ou de linha | Tech/Mono | 1 | R1 | 2 | cena sob medida | V10 |
| 40 | `calendario` Calendário que se preenche | Tech/Mono | 1 | R1 | 1 | cena sob medida | V10 |
| 41 | `clones` Cópias da pessoa recortada | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V07 |
| 42 | `cursor-selecao` Cursor com caixa de seleção e coordenadas | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V08 |
| 43 | `foco-seletivo` Desfoque do fundo / troca de foco com a máscara | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V07 |
| 44 | `mascara-letra` Vídeo dentro das letras, com mergulho na letra | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V07 |
| 45 | `menu-lateral` Menu lateral com o item atual | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V08 |
| 46 | `nota-voz` Nota de voz com forma de onda | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V08 |
| 47 | `particulas` Pessoa se desfazendo em partículas | Vitrine de efeitos | 1 | R5 | 1 | cena sob medida | V10 |
| 48 | `pessoa-texto` Pessoa desenhada com código/texto | Vitrine de efeitos | 1 | R5 | 1 | cena sob medida | V10 |
| 49 | `rasgo-papel` Transição de rasgo de papel | Vitrine de efeitos | 1 | R5 | 1 | bloco novo | V04 |
| 50 | `tipografia-tecnica` Anotações tipográficas de especificação (peso, tracking) | Recorte cinemático | 1 | R4 | 1 | cena sob medida | V10 |
<!-- indice:fim -->

## Proposta de prioridade do repertório (para o dono aprovar)

As 10 técnicas mais frequentes que **ainda não existem na v1**, com as **transversais** (aparecem em 2 ou mais estilos) primeiro, porque servem a vários estilos de uma vez. Ficam de fora as de gravação.

<!-- prioridade:inicio -->
| # | Técnica | Alcance | Estilos | Ocorrências | Classificação | Ticket |
| ---: | --- | --- | --- | ---: | --- | --- |
| 1 | `cta-comente` CTA "comente PALAVRA" (tipográfico ou com caixa) | transversal | Editorial, Pop/Cor, Recorte cinemático, Tech/Mono, Vitrine de efeitos | 7 | bloco novo | V08 |
| 2 | `cena-grafica` Cena gráfica em tela cheia que ilustra a frase (a pessoa sai) | transversal | Editorial, Estúdio Noir, Recorte cinemático, Tech/Mono | 12 | cena sob medida | V10 |
| 3 | `rotulo-pilula` Rótulos e títulos em pílula ou etiqueta | transversal | Editorial, Pop/Cor, Tech/Mono, Vitrine de efeitos | 10 | bloco novo | V04 |
| 4 | `anotacao-mao` Setas, rabiscos e molduras tracejadas desenhados à mão | transversal | Pop/Cor, Recorte cinemático, Tech/Mono, Vitrine de efeitos | 9 | bloco novo | V04 |
| 5 | `look-cor` Look de cor por trecho (P&B, tinta, moody, frio, flash de cor, fade) | transversal | Diário de Cinema, Editorial, Pop/Cor, Recorte cinemático | 9 | bloco novo | V06 |
| 6 | `mural-videos` Mural/grade de thumbnails ou Reels | transversal | Editorial, Pop/Cor, Tech/Mono, Vitrine de efeitos | 9 | bloco novo | V09 |
| 7 | `prompt-digitando` Caixa de prompt, chat, documento ou teclado digitando | transversal | Editorial, Pop/Cor, Tech/Mono, Vitrine de efeitos | 8 | bloco novo | V08 |
| 8 | `camadas-3d` Cartões ou camadas em perspectiva 3D | transversal | Editorial, Estúdio Noir, Tech/Mono, Vitrine de efeitos | 4 | cena sob medida | V10 |
| 9 | `print-janela` Print ou gravação de tela num cartão, janela ou celular | transversal | Editorial, Pop/Cor, Tech/Mono | 15 | bloco novo | V09 |
| 10 | `texto-espalhado` Palavras espalhadas, repetidas, em curva ou perspectiva em volta da pessoa | transversal | Diário de Cinema, Pop/Cor, Recorte cinemático | 11 | bloco novo | V04 |
<!-- prioridade:fim -->

Leitura da proposta:
- **As 10 são transversais** (3 a 5 estilos cada). O núcleo é o V08 (CTA "comente", prompt digitando, comentário/notificação), o V09 (print em janela, mural de vídeos) e o V04 (rótulos em pílula, anotações à mão), mais o V07 (fundo trocado), o V06 (looks) e o V10 (cena gráfica em tela cheia). Com isso, qualquer um dos cinco estilos ganha a maior parte do repertório que usa.
- **Logo depois, ainda transversais mas em 2 estilos:** texto espalhado, vídeo em janela, borrão de movimento, glitch, tela dividida, ícone riscado, card de seguir e timeline de editor. São candidatas fortes para a segunda leva (V04, V05, V08).
- **Específicas de um estilo** ficam para quando o estilo for priorizado: cards em colunas, grade de ícones, calendário e gráficos (Tech/Mono, via cenas do V10); HUD, contorno com texto, neon e texto que se desfaz (Recorte cinemático); menu lateral, clones, máscara na letra, órbita e partículas (Vitrine de efeitos).
- **Já existem na v1** e aparecem muito: gancho tipográfico (4 estilos), número em destaque (4), palavra em destaque, texto atrás da pessoa e legenda (3 cada). Não pedem bloco novo, só tokens de cada estilo (V02, V03) e variantes (fonte mista, timecode/flip no contador, wipe no antes/depois, legenda em etiqueta mono ou em caixa serifada).
- **Gravação:** a troca de plano/locação é a técnica com mais ocorrências (18, em 3 estilos). Não sai da edição: entra no guia do V14 como a recomendação número um para quem quer os estilos Editorial e Recorte cinemático.

## Medidas comuns: referências × v1

A mesma ferramenta rodou nas 5 referências e nos 5 vídeos da v1 aprovados no T24 (`testes/saidas/t24r2/entregas/*.mp4`, sem os `-celular`). Para a v1, os eventos vêm da `decupagem.json` de cada projeto (eventos + extras + a legenda contínua), já que não foram decompostos à mão.

| Vídeo | Duração (s) | Cortes (/min) | Mudanças (/min) | Eventos visuais (/min) | Eventos gráficos (/min) | Loudness (LUFS) / pico (dBTP) | Transientes todos / fortes (/min) | Tipografia predominante |
| --- | ---: | ---: | ---: | ---: | ---: | --- | --- | --- |
| R1 Tech/Mono | 41,5 | 8 (11,6) | 21,7 | 52,0 | 50,6 | −14,7 / −0,7 | 88,2 / 13,0 | mono caixa alta + grotesca de UI |
| R2 Editorial | 54,0 | 18 (20,0) | 22,2 | 48,9 | 40,0 | −14,1 / −0,9 | 143,3 / 35,6 | serifa display/itálica + grotesca pesada |
| R3 Pop/Cor | 57,6 | 18 (18,8) | 24,0 | 38,5 | 19,8 | −14,1 / −1,2 | 80,2 / 24,0 | grotesca extra pesada + script |
| R4 Recorte cinemático | 33,0 | 14 (25,4) | 25,4 | 60,0 | 50,9 | −14,1 / −1,2 | 132,6 / 36,3 | serifa itálica + grotesca condensada + mono |
| R5 Vitrine | 26,0 | 11 (25,4) | 34,6 | 57,7 | 39,2 | −14,1 / −1,2 | 124,6 / 34,6 | pílulas grotescas + serifa clássica |
| **Média referências** | | **(20,2)** | **25,6** | **51,4** | **40,1** | **−14,2 / −1,0** | **113,8 / 28,7** | |
| v1 caso 1 | 57,6 | 7 (7,3) | 12,5 | 15,6 | 11,5 | −14,0 / −1,7 | 104,2 / 46,9 | Anton caixa alta + Montserrat |
| v1 caso 2 | 33,9 | 2 (3,5) | 12,4 | 15,9 | 12,4 | −14,0 / −1,6 | 113,2 / 38,9 | idem |
| v1 caso 3 | 15,4 | 1 (3,9) | 3,9 | 19,5 | 15,6 | −14,1 / −2,1 | 109,1 / 39,0 | idem |
| v1 caso 4 | 91,5 | 11 (7,2) | 13,1 | 15,7 | 11,1 | −14,0 / −1,8 | 110,2 / 50,5 | idem |
| v1 caso 5 | 33,9 | 6 (10,6) | 19,4 | 17,7 | 12,4 | −14,0 / −1,9 | 111,4 / 37,1 | idem |
| **Média v1** | | **(6,5)** | **12,3** | **16,9** | **12,6** | **−14,0 / −1,8** | **109,6 / 42,5** | |

Eventos visuais e gráficos das referências: contagem das fichas (eventos gráficos = camada com texto ou gráfico).

O que os números dizem:
- **Cortes:** a v1 tem cerca de 3× menos cortes visuais por minuto (6,5 × 20,2). Parte disso é gravação (R2 e R4 trocam de plano e locação), parte é layout (R1, R3 e R5 "cortam" trocando a tela de cima, a janela ou o efeito, com um plano só).
- **Eventos:** é a maior distância. A v1 fica em ~17 eventos/min (~13 gráficos/min); as referências em ~51/min (~40 gráficos/min), ou seja, **um evento a cada ~1,2 s contra um a cada ~3,5 s**. Isso confirma a meta do V11 (`intenso`: 30–60 eventos/min).
- **Loudness:** igual. Todas a −14 LUFS; a v1 deixa mais folga de pico (−1,8 × −1,0 dBTP).
- **Transientes:** o proxy **não separa** referência de v1 (113,8/min nas referências × 109,6/min na v1; os fortes até saem maiores na v1: 42,5 × 28,7/min). O detector conta plosivas e ataques da fala, e os cortes de silêncio da v1 também geram ataques. A diferença de som aparece no espectrograma, não na contagem: nas referências há camadas graves longas (quedas, booms) e tons curtos de UI que a v1 não tem. O V12 precisa de uma medida melhor (por exemplo, transientes fora dos trechos de fala, usando a transcrição).
- **Tipografia:** a v1 usa uma família de display (Anton) em todos os eventos; cada referência usa pelo menos duas famílias com papéis diferentes, e quatro das cinco misturam serifa e grotesca.

## Como adicionar uma referência

1. **Guarde o vídeo** em `testes/saidas/referencias-v2/` (fora do git). Não use o vídeo para nada além de estudo.
2. **Rode a ferramenta** (na raiz do repositório; o motor de desenvolvimento é achado sozinho em `testes/saidas/.motor`):
   ```sh
   node ferramentas/referencia.ts testes/saidas/referencias-v2/<arquivo>.mp4 --id R6 --saida testes/saidas/referencias-v2/R6
   ```
   Ela grava em `testes/saidas/referencias-v2/R6/`: `folha-1fps.png` (1 quadro/s, em blocos de 60 s), `densa-*.png` (6 quadros/s nos 3 trechos mais agitados), `cortes.png` (quadro antes e depois de cada corte), `espectrograma.png` e `analise.json` (tudo o que foi medido; o mesmo conteúdo sai em `--json`).
3. **Olhe os quadros** (folha, densas e cortes) e o espectrograma. Se um trecho ficar ambíguo, gere uma folha mais densa nele com `node pacote/scripts/seueditor.ts folha <video> --inicio <s> --fim <s> --intervalo 0.1s`.
4. **Copie `_modelo.md` para `R6.md`** e preencha: estilo (uma família existente ou uma nova), duração, assinatura, medidas (de `analise.json`) e a tabela de eventos. Use os ids do catálogo abaixo na coluna `Técnicas`. Se faltar uma técnica, **acrescente uma linha no catálogo** com a classificação e o ticket.
5. **Regere os índices:**
   ```sh
   node ferramentas/referencia.ts indice --escrever
   ```
   O comando avisa se alguma técnica usada nas fichas não está no catálogo.
6. Se o estilo for novo, acrescente uma linha no **Índice por estilo** e uma coluna nas **Assinaturas lado a lado**.

## Métodos e limites da ferramenta

- **Cortes:** `scdet` do ffmpeg num vídeo reduzido a 180×320. Corte = quadro com `mafd ≥ 8` que salta `≥ 6` acima da mediana do `mafd` dos 15 quadros anteriores (0,5 s), com 0,3 s no mínimo entre cortes. Calibrado olhando as 5 referências (o critério padrão do `scdet`, score ≥ 10, achava só 3 dos ~18 cortes de R2). Pega cortes secos, trocas de tela inteira (também meia tela), flashes e punch-ins secos. Não pega dissoluções lentas nem gráficos que entram animados, e pode perder um corte entre imagens de brilho quase igual. Por isso a contagem de eventos é feita olhando, e a ferramenta só ajuda a achar onde olhar.
- **Mudanças:** `score` do `scdet` ≥ 4, a 0,3 s uma da outra. Proxy grosseiro de evento visual; subestima (gráficos que entram suaves não aparecem).
- **Loudness:** `ebur128=peak=true` (LUFS integrado, LRA, pico real).
- **Espectrograma:** `showspectrumpic`, frequência em escala log, legenda com tempo e dB.
- **Transientes:** áudio em mono 48 kHz, primeira diferença (realça ataques), energia em blocos de 5 ms; transiente = subida ≥ 12 dB sobre a mediana dos 150 ms anteriores, ≥ 6 dB em 10 ms, no máximo 30 dB abaixo do percentil 99, máximo local em ±10 ms, 100 ms de refratário; "fortes" ≥ 20 dB. Conta também ataques da fala e da música (veja acima).
- **SFX nas fichas:** não ouvimos o áudio. O que está marcado como "inferido" vem do espectrograma (faixas graves longas, tons estreitos, rajadas de ruído) e dos transientes fortes perto do evento.
- **Testes:** `testes/referencia.test.ts` gera um vídeo sintético com 3 cortes e 5 cliques conhecidos (mais movimento e um tom que sobe devagar, que não podem ser detectados) e confere que a ferramenta acha exatamente esses, com tolerância de 1 quadro e 15 ms.

## Catálogo de técnicas

Fonte única de nome, classificação e ticket de cada técnica. As fichas citam os ids.

<!-- catalogo:inicio -->
| id | Técnica | Classificação | Ticket |
| --- | --- | --- | --- |
| `legenda-continua` | Legenda contínua da fala | bloco existente (`legenda-palavra-ativa`; variantes por estilo) | V02, V03 |
| `gancho-tipografico` | Gancho/frase tipográfica palavra a palavra, com fonte mista | bloco existente (`gancho-cinetico`; fonte mista nos tokens) | V02 |
| `palavra-enfase` | Palavra-chave enorme | bloco existente (`enfase-palavra`) | V02 |
| `texto-atras` | Texto atrás da pessoa | bloco existente (`texto-atras-pessoa`) | V02 |
| `numero-destaque` | Número, contador, timecode ou flip em destaque | bloco existente (`card-numero`; variantes timecode e flip) | V04 |
| `antes-depois` | Comparação antes/depois (lado a lado, empilhada ou wipe) | bloco existente (`antes-depois`; variantes wipe e com vídeo) | V05 |
| `lista-marcando` | Lista que aparece item a item ou vai marcando | bloco existente (`lista-progressiva`; variante checklist) | V08 |
| `tela-dividida` | Tela dividida: gráfico numa metade, pessoa na outra | bloco novo | V05 |
| `video-janela` | Vídeo da pessoa em janela/cartão sobre fundo (inclui recursivo) | bloco novo | V05 |
| `print-janela` | Print ou gravação de tela num cartão, janela ou celular | bloco novo | V09 |
| `mural-videos` | Mural/grade de thumbnails ou Reels | bloco novo | V09 |
| `prompt-digitando` | Caixa de prompt, chat, documento ou teclado digitando | bloco novo | V08 |
| `comentario-ui` | Caixa de comentário, notificação ou balão de chat | bloco novo | V08 |
| `perfil-seguir` | Card de perfil com botão seguir | bloco novo | V08 |
| `icone-riscado` | Ícone de app genérico riscado | bloco novo | V08 |
| `timeline-editor` | Timeline ou player de editor | bloco novo | V08 |
| `menu-lateral` | Menu lateral com o item atual | bloco novo | V08 |
| `cursor-selecao` | Cursor com caixa de seleção e coordenadas | bloco novo | V08 |
| `nota-voz` | Nota de voz com forma de onda | bloco novo | V08 |
| `cta-comente` | CTA "comente PALAVRA" (tipográfico ou com caixa) | bloco novo | V08 |
| `look-cor` | Look de cor por trecho (P&B, tinta, moody, frio, flash de cor, fade) | bloco novo | V06 |
| `fundo-trocado` | Pessoa recortada sobre fundo liso ou como silhueta | bloco novo | V07 |
| `hud-rastreamento` | HUD de rastreamento no rosto (mira, confiança, coordenadas) | bloco novo | V07 |
| `contorno-texto` | Contorno tracejado da pessoa com texto correndo nele | bloco novo | V07 |
| `clones` | Cópias da pessoa recortada | bloco novo | V07 |
| `texto-orbita` | Texto ancorado em volta da cabeça (órbita, mostrador, pilha) | bloco novo | V07 |
| `mascara-letra` | Vídeo dentro das letras, com mergulho na letra | bloco novo | V07 |
| `foco-seletivo` | Desfoque do fundo / troca de foco com a máscara | bloco novo | V07 |
| `glitch` | Glitch RGB, fatiado ou ruído | bloco novo | V04 |
| `borrao-movimento` | Transição com borrão de movimento ou desfoque | bloco novo | V04 |
| `texto-desfoque` | Texto que entra ou se desfaz com desfoque/borrão | bloco novo | V04 |
| `texto-espalhado` | Palavras espalhadas, repetidas, em curva ou perspectiva em volta da pessoa | bloco novo | V04 |
| `anotacao-mao` | Setas, rabiscos e molduras tracejadas desenhados à mão | bloco novo | V04 |
| `rotulo-pilula` | Rótulos e títulos em pílula ou etiqueta | bloco novo | V04 |
| `texto-brilho` | Texto neon ou metálico | bloco novo | V04 |
| `faixa-decorativa` | Faixa, curva ou arcos decorativos | bloco novo | V04 |
| `rasgo-papel` | Transição de rasgo de papel | bloco novo | V04 |
| `cena-grafica` | Cena gráfica em tela cheia que ilustra a frase (a pessoa sai) | cena sob medida | V10 |
| `cards-colunas` | Cards em colunas que se preenchem com a fala | cena sob medida | V10 |
| `grade-icones` | Grade de ícones ou personagens montando | cena sob medida | V10 |
| `calendario` | Calendário que se preenche | cena sob medida | V10 |
| `grafico-dados` | Gráfico de barras ou de linha | cena sob medida | V10 |
| `impresso-estilizado` | Impresso com retrato (revista, jornal, cédula, quadrinho) | cena sob medida | V10 |
| `camadas-3d` | Cartões ou camadas em perspectiva 3D | cena sob medida | V10 |
| `pessoa-texto` | Pessoa desenhada com código/texto | cena sob medida | V10 |
| `particulas` | Pessoa se desfazendo em partículas | cena sob medida | V10 |
| `tipografia-tecnica` | Anotações tipográficas de especificação (peso, tracking) | cena sob medida | V10 |
| `troca-plano` | Corte para outro plano, ângulo ou locação gravados | gravação | V14 |
| `camera-de-cima` | Câmera de cima | gravação | V14 |
| `variacoes-ia` | Variações do próprio vídeo geradas por IA (material do criador) | gravação (geração fica fora pela DV6) | V14 |
<!-- catalogo:fim -->
