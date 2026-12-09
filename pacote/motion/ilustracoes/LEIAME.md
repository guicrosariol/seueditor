# Ilustrações temáticas (V18)

Desenhos vetoriais (SVG + GSAP) que uma cena sob medida usa para **mostrar a coisa de que a pessoa fala**: o prédio que sobe andar por andar, o mapa com a rota até o metrô, a planta com a suíte acesa, o rosto com o músculo que faz a ruga. Cada ilustração tem **partes com nome**, e a cena acende, rotula e anima cada parte na palavra da fala (as `ancoras`).

O agente não edita estes arquivos. O `seueditor cena criar <projeto> <evento> --padrao ilustracao-rotulada --ilustracao <id>` copia o padrão e **cola** o código da ilustração dentro da cena (`projetos/<p>/cenas/<evento>.html`), porque a cena não pode carregar script de fora. Como usar: `skills/seueditor/references/cena-sob-medida.md` (seção "Ilustração temática").

| Ilustração | Para a frase que fala de… | Partes | Contador (o desenho muda com o número) | Selo "ilustrativo" |
|---|---|---|---|---|
| `predio` | prédio, andares, lançamento, construção | `predio`, `andar[n]`, `topo`, `entrada`, `skyline`, `regua` | andares sobem até o número | não |
| `mapa` | localização, distância a pé, bairro | `pino`, `rota`, `destino`, `parque`, `rua[n]` | a rota anda com o número | sim |
| `planta` | metragem, cômodos, suíte, varanda | `planta`, `comodo[suite1\|banho1\|banho2\|suite2\|cozinha\|sala\|varanda]` | os cômodos acendem pela área | sim |
| `rosto-anatomia` | músculos do rosto, rugas, Botox | `musculo[frontal\|temporal\|orbicular-olho\|corrugador\|procero\|zigomatico\|masseter\|orbicular-boca]`, `linhas[testa\|11\|pes-de-galinha]`, `regiao[testa\|olhos\|boca\|mandibula]` | — | sim |
| `corpo` | dor, treino, postura, uma região do corpo | `corpo`, `regiao[coluna\|joelho\|abdomen\|ombro\|lombar\|quadril\|pescoco\|peito\|tornozelo\|punho]` | — | sim |
| `produto` | um produto (sérum, pote, caixa) | `produto`, `tampa`, `rotulo`, `conteudo`, `caixa` | o líquido sobe | não |
| `grafico-objeto` | preço, dinheiro, faturamento | `moedas`, `notas`, `cofre`, `pilha[n]` | moedas e notas empilham | não |
| `coracao` (V23) | coração, câmaras, vasos, infarto | `coracao`, `camara[atrio-direito\|atrio-esquerdo\|ventriculo-direito\|ventriculo-esquerdo]`, `vaso[aorta\|pulmonar\|cava-superior\|cava-inferior\|coronaria]` | — | sim |
| `dente` (V23) | cárie, canal, gengiva, implante | `dente`, `coroa`, `esmalte`, `dentina`, `polpa`, `canal`, `raiz`, `gengiva`, `osso` | — | sim |
| `coluna` (V23) | coluna, hérnia, postura, vértebras | `coluna`, `regiao[cervical\|toracica\|lombar\|sacral]`, `vertebra[c1..l5]`, `disco[c2-c3..l5-s1]` | — | sim |

`ilustracoes.json` traz, para cada uma: o arquivo, quando usar, as partes, as opções (`parametros.opcoes`, uma `chave=valor` por linha, listas com `;`), o selo, se aceita contador e um exemplo completo (fala, partes, rótulos e âncoras).

Estrutura:

- `base.js`: utilitários comuns (`B`): cores derivadas só dos tokens do estilo (`B.paleta`), projeção isométrica e caixas 3D (`B.iso`, `B.caixaIso`), gradientes e brilhos, sementes fixas (`B.semente`, nunca `Math.random`), traço desenhado com `pathLength="100"` (`B.traco100`) e escala por atributo (`B.escalar`, o render do HyperFrames não aplica `transform-origin` em SVG).
- `cena.js`: a montagem comum (`B.cena`): zona (tela cheia ou card), fundo de ponta a ponta, selo, cabeçalho do contador (a contagem parte do `de` ou de ~20% do valor, nunca de zero), área do desenho, rótulos com linha de chamada (do lado da parte, quebrados em duas linhas ou acima/abaixo dela; nunca se cruzam nem cobrem o ponto de outra parte) e o tempo de cada parte na marca dela.
- `<id>.js`: o desenho, registrado com `B.registrar(id, { vb, partes, ilustrativo, contador, opcoes, criar(ctx) })`. O `criar` devolve `parte(nome)` (alvos, ponto de chamada e lado), `entrar`, `destacar`, e opcionalmente `contar`, `vida` e `fundo`.

- `render-<modo>.js` (V21; ponto único desde a integração V21–V29): o jeito do estilo desenhar, pedido por `tokens.ilustracoes.render`. Cada arquivo se registra com `B.registrarRender(nome, { paleta, traco, paletaFinal, desenho, semFundo })` (ver `base.js`); o `seueditor cena criar` cola só o render do estilo do plano e chama `B.usarRender(nome)`; sem ele (ou `chapado`), o desenho sai como no V18. `render-pb-sombra.js` (Estúdio Noir): cinzas com sombra de contato. `render-traco-clinico.js` (Prontuário): linha azul (`acento_2`) sobre branco, sem fundo, rótulos em mono. `render-led.js` (Pregão): pontos de painel de LED em âmbar. `render-giz.js` (Lousa): hachura e traço de giz, rótulos manuscritos.
- `continua.js` (V19): a montagem do padrão `explicacao-continua` (`B.continua`): um painel fixo na zona da cena que se transforma a cada etapa, com morph entre ilustrações (o prédio "deita" e vira o mapa; o mapa mergulha no pino e vira a planta), câmera dentro do desenho (o `viewBox` do SVG anda até a parte, nítido em qualquer escala), contador que parte do valor da etapa anterior (nunca de zero; `compacto` escreve "710 mil" e "1,1 mi"), etiqueta de preço, cabeçalho e selo persistentes. Uma instância por ilustração das etapas (todas coladas juntas, com `codigoIlustracoes`).
- Partes do V19 para começar vazio: `moveis` na `planta` (entra só com pisos e paredes; os móveis entram quando a parte é destacada) e `musculos` no `rosto-anatomia` (entra só em traço; os músculos aparecem quando destacados).

Regras (as mesmas das cenas): só tokens do estilo (cores derivadas por mistura, fontes por `var(--fonte-…)`), sem rede, sem relógio nem acaso, timeline pausada. Valem em todos os estilos (sem lista de estilos: o render do estilo dá o acabamento). Testadas nos 4 estilos de base (`testes/ilustracoes.test.ts`) e no Prontuário (`testes/estilo-prontuario.test.ts`).

Para olhar de perto, sem render: `SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor node ferramentas/v18/quadros.ts` (folhas em `testes/saidas/v18/folhas/`).
