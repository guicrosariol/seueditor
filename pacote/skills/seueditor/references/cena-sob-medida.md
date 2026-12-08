# Cena sob medida (nível 3)

Uma cena sob medida é uma animação feita para **uma frase** do vídeo: ela mostra o que a pessoa está dizendo naquele instante, com os números, os nomes e a ordem da fala. É o que separa uma edição de "template" de uma edição feita para o vídeo. Ela usa os mesmos tokens do estilo, o mesmo contrato e o mesmo QA de um bloco do catálogo (`references/composicao-hibrida.md`).

## A regra (não negociável)

**Cada cena ilustra exatamente a frase em que entra.** Por isso, todo evento de nível 3 leva:

- `fala`: a frase, copiada da transcrição, dentro do intervalo do evento. O `compor` e o `cena validar` comparam com o que se ouve de `inicio` a `fim`; se as palavras não batem, a cena é recusada.
- `nota`: por que esta cena ilustra esta frase ("a frase compara dois momentos: a linha para em ANTES no 'custava' e em HOJE no 'hoje'").

Sem `fala` ou sem `nota`, o plano não passa e o `cena criar` recusa.

Mais três regras que valem para o vídeo todo:

- **Nada que a fala não peça.** Não ponha look de cor, troca de layout, fundo trocado nem cena "de enfeite". Se usar um look ou layout, justifique com a frase na `nota` do trecho.
- **Os textos da cena saem da fala.** Encurte, mas não invente: "4 minutos a pé do metrô" vira "4 min a pé do metrô", não "Perto do metrô".
- **Cada item entra na palavra dele** (as `ancoras`, abaixo). Um item que aparece antes de ser dito antecipa a frase; um que aparece depois atrasa.

## Quando criar

Crie uma cena quando a frase tem uma estrutura que um bloco só aproxima:

| A frase… | Padrão | Exemplo |
|---|---|---|
| põe 2 ou 3 números lado a lado | `comparacao-numeros` | "na mão eu levava 3 horas, com a IA 12 minutos" |
| encadeia de 2 a 4 etapas ou fatos, nesta ordem | `fluxo-passos` | "a 4 minutos do metrô, 72 m² de suíte e varandas gourmet" |
| passa por momentos no tempo | `linha-do-tempo` | "custava milhares de reais… e hoje, a IA faz" |
| desmente uma ideia e põe outra no lugar | `antes-depois` | "Botox não preenche rugas, ele relaxa o músculo" |
| é uma declaração para guardar (depoimento, regra) | `citacao` | "eu só gravei e a IA editou tudo" |
| pergunta e responde logo em seguida | `pergunta-resposta` | "E o preço? A partir de 1 milhão e 100" |
| fala de uma parte do rosto da pessoa | `marca-no-rosto` | "o corrugador faz o famoso 11" |
| fala de uma coisa que se pode desenhar e nomeia partes dela | `ilustracao-rotulada` + ilustração | "72 metros quadrados da suíte e varandas gourmet" (planta) |
| dá um número sobre essa coisa | `ilustracao-contador` + ilustração | "18 andares subindo em Pinheiros" (prédio) |

A lista completa, com as camadas, a zona e a duração de cada um: `$MOTOR/motion/cenas/padroes.json`.

Quando **não** criar:

- um bloco do catálogo já diz o mesmo só com parâmetros (um número sozinho é `card-numero`; uma palavra é `enfase-palavra`);
- a frase é explicação, história ou conexão pessoal: é respiro (só a pessoa e a legenda);
- a cena repetiria a legenda palavra por palavra sem acrescentar estrutura (a `citacao` é a exceção, e nela use `"legenda": "ocultar"`).

Não há um número máximo de cenas por vídeo (DV4). O que limita é o ritmo e o custo: o motion pesado seguido (seção "Ritmo" abaixo) e o limite de custo de render por vídeo.

## Ilustração temática (V18)

Quando a frase fala de **uma coisa que se vê** (um prédio, um endereço, uma planta, um músculo, uma região do corpo, um produto, dinheiro), a cena mostra a coisa, e não só o texto. Há 7 ilustrações vetoriais prontas, com partes que têm nome (`$MOTOR/motion/ilustracoes/ilustracoes.json`):

| A frase fala de… | Ilustração | Partes mais usadas |
|---|---|---|
| prédio, andares, lançamento | `predio` | `andar[n]`, `topo`, `entrada` |
| onde fica, distância a pé | `mapa` | `pino`, `rota`, `destino` |
| metragem, cômodos | `planta` | `planta`, `comodo[suite1]`, `comodo[varanda]` |
| músculos do rosto, rugas, Botox | `rosto-anatomia` | `musculo[frontal]`, `musculo[corrugador]`, `linhas[testa]`, `linhas[11]` |
| dor, treino, postura | `corpo` | `regiao[joelho]`, `regiao[lombar]` |
| um produto (sérum, pote, caixa) | `produto` | `conteudo`, `tampa`, `rotulo` |
| preço, dinheiro | `grafico-objeto` | `moedas`, `notas`, `pilha[n]` |

Dois padrões usam a ilustração:

- `ilustracao-rotulada`: cada parte acende e ganha um rótulo com linha de chamada **na palavra dela**. `partes` e `rotulos` na mesma ordem das `ancoras` (até 4); rótulo `-` acende a parte sem texto (ex.: o pino do mapa no "fica").
- `ilustracao-contador`: o número conta de `de` até `ate` entre as duas âncoras, e o desenho muda junto (os andares sobem, a rota anda, as moedas empilham). `rotulo` e `detalhe` curtos. **A contagem nunca passa por zero**: sem `de` (ou com `de` 0), começa em ~20% do valor, como o `card-numero`; dê um `de` quando a frase parte de um valor ("de 54 para 72 m²") ou quando a cena continua a anterior (11 → 18 andares).

```json
{ "id": "c02-planta", "tipo_momento": "explicacao", "inicio": 30.3, "fim": 34.0,
  "bloco": null, "nivel": 3, "camada": "tela_cheia", "zona": "tela-cheia", "padrao": "ilustracao-rotulada",
  "parametros": { "ilustracao": "planta", "partes": ["planta", "comodo[suite1]", "comodo[varanda]"],
                  "rotulos": ["72 m²", "Suíte", "Varanda gourmet"], "ancoras": ["72", "suíte", "varandas"] },
  "fala": "Por dentro, 72 metros quadrados da suíte e varandas gourmet.",
  "nota": "A planta mostra o que ele descreve: a área inteira no 72, a suíte e a varanda acendem quando ele fala." }
```

Depois: `seueditor cena criar <projeto> c02-planta --ilustracao planta` (o código do desenho vai colado na cena) e `seueditor cena validar <projeto> c02-planta`.

- **Rótulos não se cruzam.** A cena põe cada rótulo do lado da parte, quebrado em duas linhas se precisar, ou acima/abaixo dela, sem cobrir outra parte. O `cena validar` reprova rótulos que se cruzam em qualquer quadro, entrada incluída (`cena-rotulos-sobrepostos`): encurte o rótulo ou use menos partes.
- **Rótulo só com o que se ouve.** Todo rótulo, título e detalhe sai da fala (mesmo radical: "Varanda" vale para "varandas"; números em algarismo ou por extenso; unidades por símbolo como m², R$ e min são livres). O `cena validar` reprova o rótulo que não está na fala (`cena-rotulos-fala`). Nome de rua no mapa é cenário (não é rótulo): use nomes genéricos ou os que a pessoa disse.
- **Selo "ilustrativo".** O mapa, a planta e a anatomia mostram um selo pequeno ("Mapa ilustrativo", "Planta ilustrativa", "Imagem ilustrativa") no canto de cima da cena, fora da área dos botões. `parametros.ilustrativo`: `auto` (padrão da ilustração), `sim` ou `nao`; `selo` troca o texto. Não desligue no imóvel real: o desenho não é a planta dele.
- **Tela cheia ou card.** Em tela cheia o desenho ocupa a área e a pessoa some: use quando a coisa é o assunto da frase. No card (`camada: "sobreposto"`, zona `terco-superior`) a pessoa continua no quadro: bom para o contador de preço logo depois de uma sequência em tela cheia.
- **Sequência de ilustrações.** Prédio, mapa e planta seguidos contam como motion pesado seguido: abra um respiro de 1 s (só a pessoa e a legenda) entre eles quando a soma passa do máximo do estilo (seção "Ritmo e custo").

Quando **não** ilustrar:

- opinião, história, conexão pessoal ou chamada: é respiro, a pessoa fala com quem assiste;
- a coisa não aparece na frase ("isso muda tudo" não é um prédio);
- a frase só tem um número sem a coisa: `card-numero` resolve;
- a mesma ilustração já apareceu há pouco: não repita o desenho, varie (contador no card, só a pessoa).

## Como fazer

1. **Plano.** No `decupagem.json`, o evento de nível 3, com a frase, o motivo, o padrão e as âncoras:

   ```json
   { "id": "c03-preco", "tipo_momento": "numero_dado", "inicio": 33.83, "fim": 36.45,
     "bloco": null, "nivel": 3, "camada": "sobreposto", "zona": "terco-superior",
     "padrao": "pergunta-resposta",
     "parametros": { "pergunta": "E o preço?", "detalhe": "a partir de", "resposta": "R$ 1,1 mi",
                     "ancoras": ["preço", "milhão"] },
     "fala": "E o preço? A partir de 1 milhão e 100.",
     "nota": "A frase pergunta e responde: a pergunta entra no 'preço?' e o valor conta até R$ 1,1 mi no 'milhão'." }
   ```

   - `ancoras`: as palavras da fala em que cada item entra, na ordem dos itens (o que cada padrão marca está em `padroes.json` → `marcas`). Use a palavra como está na transcrição. Na `citacao` não precisa: cada palavra do `texto` acende quando é dita.
   - `inicio`: 0,05–0,1 s antes da primeira âncora; `fim`: quando a ideia acaba (a última palavra da frase + 0,3 s).
   - Textos: respeite os limites de cada padrão (`maxLength` por item, `maxItems`). O `cena validar` reprova o que passa.

2. **Criar.**

   ```sh
   "$CLI" cena criar <p> <evento> --json
   ```

   Copia o padrão para `projetos/<p>/cenas/<evento>.html` (com a fala e o motivo no cabeçalho), grava `cena` e `padrao` no evento e calcula `parametros.marcas` a partir das âncoras. Aviso `ancora-nao-ouvida`: a palavra não está na transcrição do trecho (troque a âncora ou o intervalo). Rodar de novo só recalcula as marcas; `--forcar` copia o padrão outra vez (e perde as suas mudanças no HTML).

3. **Ajustar (opcional).** O HTML é seu: mude o desenho, nunca o contrato (abaixo). Os textos e os instantes continuam vindo do plano.

4. **Validar, antes de compor.**

   ```sh
   "$CLI" cena validar <p> <evento> --json
   ```

   Monta a cena sozinha (com o rosto e o vídeo do trecho) no Chrome do motor e confere: a fala, as marcas, a estrutura, nada de relógio nem acaso, rede, fontes do estilo carregadas, `max_chars`, safe zone, rosto, texto na borda do card, texto vazando, fonte mínima (nada abaixo de 30 px na tela: ilegível no celular), ocupação em tela cheia (o conteúdo cobre pelo menos 55% da altura da área já no primeiro terço da cena, não só no pico) e o custo. Falha: `cena-reprovada`, com o motivo de cada item. Relatório: `projetos/<p>/trabalho/cenas/<evento>.validacao.json`.

5. **Olhar.**

   ```sh
   "$CLI" cena previa <p> <evento> --json
   ```

   Rascunho só da cena (`previa/cenas/<evento>.mp4`) e a folha de quadros (`previa/cenas/<evento>.png`). Abra a folha e confira: o texto cabe, o item entra na palavra, nada cobre o rosto (salvo a `marca-no-rosto`, que aponta para ele).

6. **Compor, mixar, QA.** O fluxo normal (`SKILL.md`, passos 9 em diante). O `seueditor qa` mede a cena junto com a legenda e os outros blocos.

## Compor com os tokens

- Cores: `--cor-superficie` com `--cor-texto` por cima, ou `--cor-acento` com `--cor-sobre-acento`. São os pares que têm contraste nos 4 estilos. `--cor-fundo` não é seguro atrás de texto (no Pop Cor ele é claro e o texto é branco).
- Fontes: `--fonte-display` para o número e a palavra grande; `--fonte-corpo` para rótulos e frases.
- Tamanho: nada abaixo de 36 px no CSS dos rótulos (`max(36px, var(--tamanho-rotulo))`); o `cena validar` reprova texto que fica abaixo de 30 px na tela. Texto longo demais encolhe até esse piso: encurte em vez de forçar.
- Tela cheia: a cena ocupa a área. Use `SeuEditor.cenaCheia(raiz, inicio)` para a área (a legenda se encaixa logo abaixo), tipografia de display e `SeuEditor.encaixar(pos, esc, z, { ampliar: 1.6, preencher: 0.8 })`. Conteúdo pequeno no topo com a área vazia reprova (`cena-ocupacao`), inclusive a metade vazia esperando o resto entrar: deixe os itens futuros no lugar, apagados.
- `fluxo-passos` num card com `detalhes`: se a zona não comporta, os detalhes saem sozinhos (aviso `detalhes-sem-espaco`). Prefira só os textos principais, grandes.
- Tamanhos: comece dos tokens (`--tamanho-numero`, `--tamanho-titulo`, `--tamanho-rotulo`) e deixe o `SeuEditor.caber` reduzir; não amplie.
- Movimento: `--duracao-entrada`, `--easing-entrada`, `--desfoque-entrada` (pelo `SeuEditor.entrarDesfocado`). O Editorial entra devagar e desfocado; o Creator, seco.
- Zona: `terco-superior` por padrão (a pessoa costuma estar no meio e embaixo). `tela_cheia` com `"zona": "tela-cheia"` cobre a pessoa: use só quando a frase não precisa do rosto e diga por quê na `nota`.

## Contrato (o `cena validar` cobra)

- Tudo dentro de `<template>`; a raiz com `data-composition-id="__BLOCO__"`, `data-seueditor-bloco` e `data-composition-variables` (com `duracao_s`, `inicio_s`, `zona`).
- Uma timeline GSAP pausada, registrada em `window.__timelines[ID]`. Proibido: `Date.now()`, `Math.random()`, `setTimeout`, `requestAnimationFrame`, `fetch`, `repeat: -1`, `.play()`.
- Nada de fora: sem URL, `@import`, `<link>` nem `<script src>`. Fontes só por `var(--fonte-…)`; ícones pelo `SeuEditor.icone(nome)`.
- Cores só por `var(--cor-…)` (o valor antigo só como fallback).
- Sem `mix-blend-mode`; um filtro por `backdrop-filter`; traço animado com `pathLength="100"`.
- **Sem seletor composto na raiz** (`#__BLOCO__.cheia`, `#__BLOCO__[x]`): o render do HyperFrames ignora. Ponha a classe numa filha (`#__BLOCO__ .cheia`).
- `data-qa-caixa` em cada elemento que não pode colidir; `data-qa-card` no card com texto; numa cena em tela cheia, `data-qa-caixa="tela-cheia"` na raiz.

## Ritmo e custo

- Cenas contam como **motion pesado**. No máximo 8 s de motion pesado seguido (`max_motion_seguido_s`); depois, um respiro de ao menos 1 s só com a pessoa e a legenda (`references/direcao-editorial.md`, seção 3). Se duas cenas seguidas (ou uma cena e um bloco pesado) passam de 8 s juntas, abra o respiro entre elas.
- **Limite de custo de render (obrigatório).** O `cena validar` cronometra a cena no Chrome do motor (o mesmo trabalho que o render faz por quadro) e estima o render da cena (ms por quadro × quadros). Limites (provisórios):
  - por quadro: aviso acima de 120 ms, falha acima de 400 ms;
  - por cena: aviso acima de 20 s, falha acima de 60 s;
  - por vídeo (soma das cenas de nível 3): aviso acima de 60 s, falha acima de 180 s.

  As cenas ainda não validadas entram no total por uma estimativa conservadora. No aviso, simplifique: menos elementos animados ao mesmo tempo, sem blur nem sombras grandes animadas, cena mais curta. Na falha do vídeo, troque as cenas menos importantes por blocos do catálogo.

## Anti-padrões

- Cena sem frase: "um gráfico bonito aqui" sem número na fala. Recusada.
- Texto da cena que a pessoa não disse, ou na ordem errada.
- Item que entra antes da palavra (âncora errada) ou tudo de uma vez numa frase que enumera.
- Tela cheia sem motivo: tira o rosto, que é o que segura a atenção.
- Look de cor ou troca de layout "para dar ritmo". O ritmo vem dos cortes, das cenas e dos respiros.
- Cenas encadeadas sem respiro, ou a mesma cena três vezes seguidas.
- Texto encolhido até ficar ilegível para caber: encurte o texto ou divida a ideia em duas cenas.
