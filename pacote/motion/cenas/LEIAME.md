# Padrões de cena (V10)

Esqueletos de cena sob medida (nível 3). O agente não edita estes arquivos: o `seueditor cena criar <projeto> <evento>` copia um deles para `projetos/<p>/cenas/<evento>.html`, e a cópia é do projeto. Como usar: `skills/seueditor/references/cena-sob-medida.md`. Contrato: `../CONTRATO.md` (seção "Cenas sob medida").

| Padrão | Quando a frase… | Itens marcados pela fala |
|---|---|---|
| `comparacao-numeros` | põe 2 ou 3 números lado a lado | um por número (`valores`) |
| `fluxo-passos` | encadeia de 2 a 4 etapas, nesta ordem | um por passo (`passos`) |
| `linha-do-tempo` | passa por momentos no tempo | um por parada (`datas`) |
| `antes-depois` | desmente uma ideia e põe outra no lugar | o antes e o depois |
| `citacao` | é uma declaração para guardar | uma por palavra do `texto` |
| `pergunta-resposta` | pergunta e responde logo em seguida | a pergunta e a resposta |
| `marca-no-rosto` | fala de uma parte do rosto da pessoa | o card e o traço |
| `ilustracao-rotulada` (V18) | fala de uma coisa que se pode desenhar (prédio, mapa, planta, músculo, região do corpo, produto) e nomeia partes dela | uma por parte (`partes`, com `rotulos`) |
| `ilustracao-contador` (V18) | dá um número sobre essa coisa (18 andares, R$ 1,1 mi) | o começo e o fim da contagem |
| `explicacao-continua` (V19) | é uma de várias frases seguidas sobre **um só assunto** (o mesmo imóvel, o mesmo procedimento): um painel fica na área livre e se transforma a cada frase | uma por etapa (`etapas[]` do evento) |

`padroes.json` traz, para cada padrão: o arquivo, quando usar, o `tipo_momento`, as camadas aceitas (`sobreposto`, `tela_cheia`), a zona padrão, a duração recomendada, o que as `marcas` marcam, o parâmetro com um item por marca e um exemplo (com as `ancoras`).

Estrutura comum:

- Parâmetros reservados `duracao_s`, `inicio_s`, `zona`; `marcas` (instantes em s desde o começo da cena, um por linha), que o `cena criar` calcula a partir das `ancoras`. Sem `marcas`, os itens se distribuem pela duração.
- Área: a zona do plano; em `zona: "tela-cheia"` (camada `tela_cheia`), a zona `cena-tela-cheia` que `SeuEditor.cenaCheia(raiz, inicio)` devolve (da safe de cima até a faixa da legenda, no pé da safe area), sobre um fundo do estilo (`--cor-superficie` com um brilho de `--cor-acento`) que entra num corte vertical e sai seco, com um fio curto de acento no pé da área: a legenda se encaixa logo abaixo dele. A classe `cheia` vai na `.posicao` (o render do HyperFrames não aplica `#__BLOCO__.cheia`); o `cenaCheia` cuida disso.
- Tela cheia ocupa a área: tipografia de display (`--tamanho-gancho`, `--tamanho-numero`) e `SeuEditor.encaixar(pos, esc, z, { ampliar, preencher })` amplia o conjunto, centrado. Os itens que ainda vão entrar ficam no lugar desde o começo, apagados (na `linha-do-tempo`, o HOJE já posicionado; na `comparacao-numeros`, o rótulo e o trilho; no `antes-depois`, o rótulo do depois; na `pergunta-resposta`, a linha da resposta). O `cena validar` reprova menos de 55% da altura da área no fim do primeiro terço ou com tudo na tela.
- Legível no celular: rótulos com piso de 36 px (`max(36px, var(--tamanho-rotulo))`); o `cena validar` reprova texto abaixo de 30 px na tela (tamanho efetivo, com a escala).
- `.posicao` (na zona) > `#__BLOCO__-esc` (tamanho natural, reduzido por `SeuEditor.encaixar`) > card com `data-qa-caixa` e `data-qa-card` (fora da tela cheia).
- Só tokens do estilo, fontes do estilo, sem rede, timeline pausada e determinística. Valem em todos os estilos, sem lista de estilos: o estilo dá o acabamento (testado nos 4 de base em `testes/cenas.test.ts`).
- `marca-no-rosto` segue os olhos do rastreamento (`SeuEditor.trajetoria`); com rastreamento fraco no trecho, mostra só o card e avisa (`fallback`).
  A linha guia e o traço têm caixas `data-qa-caixa="marca-rosto"` (o QA mede a colisão com a legenda; a legenda desvia até abaixo do traço). O "11" tem metade da distância entre os olhos de altura e espessura proporcional ao rosto.

Os dois padrões de ilustração levam o desenho colado de `../ilustracoes/` (`cena criar --ilustracao <id>`); ver `../ilustracoes/LEIAME.md`. Todo rótulo, título ou detalhe tem de sair da fala: o `cena validar` reprova o que não se ouve (`cena-rotulos-fala`).

A `explicacao-continua` (V19) é diferente: o evento tem `etapas[]` (até 8, cada uma com `fala`, `inicio` e `estado`), o `cena criar` cola as ilustrações de **todas** as etapas (marcador `/*@ilustracoes*/`, com `base.js` e `continua.js`) e calcula o quadro da âncora de cada etapa em `parametros.marcas`; o compor passa as etapas no parâmetro `etapas` (JSON `[{ t, estado }]`). A cena abre o layout `metade-inferior` com `cartao` (a pessoa num card embaixo) da 1ª à última etapa. O painel marca a etapa corrente em `data-etapa` (o `cena validar` confere que cada estado entra no quadro da âncora) e a etiqueta de preço declara o fundo pintado no SVG em `data-qa-fundo-cor` (contraste por etapa). A montagem está em `../ilustracoes/continua.js`.

Para olhar de perto, sem render: `SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/cenas/quadros.ts` (folhas em `testes/saidas/v10/padroes/`).
