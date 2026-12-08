# V28 — Estilo Planta Baixa (imóveis e arquitetura)

**Fase:** E · Estilos de nicho · **Depende de:** V20, V18, V19 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria. Aproveita as ilustrações `planta`, `predio` e `mapa` do V18, que nasceram de um Reel de imóveis.

## A ideia em uma frase
**A prancha do arquiteto sobre a mesa**: papel-manteiga com linhas de construção apagadas, a planta que **se desenha traço a traço com a lapiseira**, **cotas** que medem os cômodos com setas e números, a **rosa dos ventos** que gira até o norte (o sol da manhã) e, a cada seção, o **carimbo de prancha** no canto ("PRANCHA 02/04 · ESC 1:50").

## Para quem
- **`quando_usar`:** corretores, incorporadoras, arquitetos, designers de interiores, engenheiros, obra e reforma, decoração, "tour pelo apartamento", "quanto custa construir". Tom de especialista que mostra com precisão e bom gosto. Evite em finanças e financiamento puro (Pregão), em decoração com tendência e humor (Pop/Cor) e em direito imobiliário com contrato e lei (Autos).
- **`nichos`:** `imoveis`, `arquitetura`, `decoracao`, `obra`.

## Tokens (`pacote/estilos/planta-baixa.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Jost | 300, 600 | Títulos geométricos, espaçados (+8% de tracking). |
| `corpo` | Jost | 400, 500 | Rótulos de cômodos, cards. |
| `legenda` | Jost | 500 | Legenda caixa alta espaçada. |
| `manuscrita` | Architects Daughter | 400 | Anotações de arquiteto, cotas, observações. |
| `numeros` | Jost | 300 | Metragens, cotas, preço (fino e grande). |

`tipografia`: `destaque: "sublinhado"` (V20: um traço de lapiseira sob a palavra), `contorno_titulo_px: 0`, `caixa_destaque: "alta"`, `tracking_titulo: 0.08` (V20).

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#EDE6D6` | Papel-manteiga. |
| `superficie` | `#F7F3EA` | Cards. |
| `texto` | `#2B2B2B` | Grafite. |
| `texto_suave` | `#7C7666` | Linhas de construção. |
| `acento` | `#C65D3B` | Terracota (o "projeto novo"). |
| `acento_2` | `#8A9A5B` | Verde-sálvia (área externa, vegetação). |
| `sobre_acento` | `#FFFFFF` | |
| `contorno` | `#2B2B2B` | |
| `sucesso` | `#8A9A5B` | |
| `alerta` | `#B23A2A` | "Demolir" (convenção de reforma: vermelho é o que sai). |
| extra `azul_blueprint` | `#1D3B6E` | Modo noturno (variante blueprint). |

`textura: "papel-manteiga"` (V20), `ornamento: "cota"`, raios 0/2/4/999, `sombras.card`: `0 1px 2px rgba(43,43,43,0.12), 0 16px 32px rgba(43,43,43,0.10)`. Variante `blueprint` do estilo (`planta-baixa-blueprint`): fundo `azul_blueprint`, traço branco, mesma tipografia, para vídeos noturnos ou "projeto técnico".

## Movimento
- `personalidade: "suave"`, entrada 320 ms `cubic-bezier(0.22, 1, 0.36, 1)`, desfoque 0; **tudo o que é linha se desenha** (stroke-dashoffset) em vez de aparecer.
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [2, 4]`, `transicao_padrao: "dissolver"` curto (180 ms); entre seções, a transição `traco-lapiseira` (abaixo).
- Câmera: sem punch-in brusco; `punch_in.modo: "deriva"` (V20) nos tours e punch-in suave (1,06, 240 ms) na fala.
- **Explicação contínua do V19 é o modo padrão** das cenas deste estilo: a planta persiste e muda de estado.

## Legenda
- Tipo `caixa-progressiva` sem caixa visível (fundo a 0%, V20 permite) e com um **traço fino acima e abaixo** da frase (como a legenda de uma prancha): Jost 500, caixa alta, tracking 0,08, 44 px, `texto` com sombra clara para ler sobre o vídeo, `opacidade_futura: 0.3`.
- Números de metragem e preço trocam para Jost 300 grande dentro da legenda (1,3×).

## Layout e looks
- `layout_padrao: "dividida-grafico-em-cima"` quando a planta ou o mapa ocupam a área livre (com o V19, a planta fica fixa em cima por vários trechos); tela cheia no resto.
- Looks: `sugeridos: ["quente"]` só nos tours (luz de fim de tarde); nada de `frio` em imóvel.

## Blocos

### Exclusivos
1. **`planta-desenhando`**: usa a ilustração `planta` do V18 em modo **2D técnico** (paredes com espessura e hachura, portas com arco de abertura, janelas com 3 linhas), desenhada traço a traço com a lapiseira; os cômodos recebem nome e m² quando a fala cita. Variante `reforma`: paredes que saem em vermelho tracejado e paredes novas em terracota.
2. **`cota`**: linha de cota com setas e o número no meio ("3,20 m"), entrando do centro para as pontas; pode medir um cômodo da planta ou um trecho do vídeo (sobre um plano parado, via `plano-cenario` do V20).
3. **`rosa-dos-ventos`**: a rosa gira até o norte e um arco de sol mostra a face que recebe sol da manhã ou da tarde ("face norte", "sol da manhã nos quartos").
4. **`carimbo-prancha`**: o quadro de legenda de prancha no canto inferior direito (nome do projeto, "PRANCHA 02/04", escala, data), que atualiza a cada seção do plano; fino e discreto.
5. **`ficha-imovel`**: ficha técnica em linhas finas: m², quartos, suítes, vagas, andar, condomínio, preço, com cada linha entrando na palavra; números contando. **Só valores ditos ou passados no plano.**
6. **`traco-lapiseira`**: transição em que uma linha de lapiseira atravessa a tela na diagonal e "apaga" o quadro anterior, revelando o próximo.
7. **`moodboard`**: até 4 extras do usuário (fotos de referência, amostras de material) em cards com sombra e rótulo manuscrito ("porcelanato 120×120", "freijó"), montando um painel de materiais.

### Existentes
- **Entram:** ilustrações `planta`, `predio`, `mapa` (V18), `ilustracao-rotulada`, `ilustracao-contador`, `antes-depois` (reforma, com wipe), `card-numero` (Jost 300), `comparacao-numeros`, `linha-do-tempo` (cronograma de obra), `fluxo-passos`, `lista-progressiva`, `seta-desenhada` e `circulo-desenhado` (traço técnico), `rotulo-pilula` (fino), `moldura-tracejada`, `colagem` (`janela`, `pilha`), `cta-arroba`.
- **Ficam fora:** `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `zoom-impacto`, `fitas-cruzadas`, `titulo-impacto`, `palavra-roleta`, `clones-pessoa`, `hud-rastreamento`, `flash-transicao`.

## Cenas e ilustrações
- `planta` do V18 ganha o modo 2D técnico e a variante reforma (acima); `predio` e `mapa` com `render: "traco-tecnico"` (V20: traço grafite e acento terracota, sem preenchimento chapado).
- Ilustração nova pedida a este ticket: `corte-fachada` (corte vertical com pé-direito cotado e níveis).

## Som
- Trilha: `climas: ["lounge", "house-suave", "piano-moderno"]`, −24 dB.
- SFX `intensidade: "sutil"`: famílias novas `lapis-papel` (traço da lapiseira, em loop curto enquanto a planta se desenha, −28 dB) e `regua` (clique de régua na cota); `papel` no carimbo de prancha; `whoosh-longo` muito baixo na transição.

## Regras de nicho (`regras_conteudo`, V20)
Base: normas do CRECI para anúncio de imóvel e do CAU para arquitetos. **Validação pelo dono com um corretor e um arquiteto.**
- `ilustrativo`: toda planta, mapa ou prédio desenhado leva o selo "imagem ilustrativa" do V18 (obrigatório neste estilo, não só padrão).
- `preco`: preço e condições só quando o plano os traz; aviso se a fala cita "a partir de" sem condições.
- `credencial` opcional: CRECI (corretor) ou CAU (arquiteto).

## Critérios de aceite
- [ ] `planta-baixa.json` e a variante blueprint validam; fontes OFL; render sem rede.
- [ ] Os 7 blocos exclusivos deterministas; a `planta-desenhando` desenha uma planta de 5 cômodos em até 4 s dentro do custo do V10.
- [ ] Prova de explicação contínua (V19) com a planta persistindo por ≥ 12 s e mudando de estado 4 vezes.
- [ ] **Prova:** o roteiro do imóvel do V18 (Residencial Aurora) ou um tour gravado pelo dono, com planta desenhando, cotas, rosa dos ventos, ficha do imóvel e carimbo de prancha; QA final sem falhas; `testes/saidas/v28/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Escolher se a variante blueprint entra já ou fica para depois.
- Validar as regras com um corretor.
