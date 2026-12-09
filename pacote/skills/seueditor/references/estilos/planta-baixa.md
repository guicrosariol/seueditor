# Estilo Planta Baixa (`planta-baixa`)

**A prancha do arquiteto sobre a mesa:** papel-manteiga com linhas de construção apagadas, a planta que
**se desenha traço a traço com a lapiseira** e muda na fala, **cotas** com o número no meio, a **rosa dos
ventos** que gira até o norte e, a cada seção, o **carimbo de prancha** no canto ("PRANCHA 02/03").
Grafite, terracota para o que é novo, sálvia para área externa, vermelho para o que sai.

## Quando usar
- Corretores, incorporadoras, arquitetos, designers de interiores, engenheiros, obra e reforma, decoração,
  "tour pelo apartamento", "quanto custa construir". Tom de especialista que mostra com precisão.
- Evite em finanças e financiamento puro (Pregão), em decoração com tendência e humor (Pop/Cor) e em
  direito imobiliário com contrato e lei (Autos).
- Variante escura `planta-baixa-blueprint` (em `estilos/variantes/`, fora da lista por enquanto): fundo
  azul de blueprint e traço branco, para vídeo noturno ou "projeto técnico". Use pelo caminho do arquivo.

## As regras de direção
1. **Só o que a fala diz (V11).** Metragem, preço, prazo, nome de cômodo e de material só aparecem se a
   pessoa disse (ou se o criador passou no plano). O QA avisa `planta-numero-fora-da-fala` com o número
   que não está na transcrição. Transcrição duvidosa ("precisa ter 30" quando devia ser "parecia") não
   entra: na dúvida, deixe o número de fora.
2. **Todo desenho de imóvel é ilustrativo.** A `planta-desenhando` leva o selo "Planta ilustrativa"
   sempre; nas cenas com ilustração `planta`, `mapa`, `predio` (e a `corte-fachada`, quando existir), nunca ponha
   `"ilustrativo": "nao"` e, no `predio`, ponha `"ilustrativo": "sim"`. O QA reprova
   (`planta-ilustrativo`): o desenho não é a planta do imóvel.
3. **A planta persiste e muda na palavra.** Uma `planta-desenhando` longa (até 24 s) com `etapas` vale mais
   que várias plantas curtas: cada etapa é uma mudança de estado presa a uma palavra da fala (conta como
   mudança visual para a densidade). Enquanto o V19 (explicação contínua) não existe, é assim que o estilo
   explica uma reforma.
4. **Carimbo numera as seções.** O `carimbo-prancha` vai no começo de uma seção do roteiro (o problema,
   as decisões, o resultado), com o mesmo `total` e a `prancha` subindo de 1 em 1 (o QA avisa
   `planta-carimbo-ordem`). Ele conta no teto da assinatura: num vídeo curto, marque as seções com a
   `traco-lapiseira` (transição, não conta no teto) e guarde o carimbo para quando couber. Com o gráfico em
   cima (layout dividido), ponha o carimbo nos trechos em tela cheia, na zona `terco-superior` (canto de
   cima, longe do rosto). O aviso `densidade-repeticao` da `traco-lapiseira` entre seções é esperado: é o
   marcador do estilo.
5. **Linha se desenha, não aparece.** Traço fino, sem flash, sem glitch, sem zoom brusco; a transição
   entre seções é a `traco-lapiseira`, o resto é corte seco ou dissolver curto.

## As etapas da planta (`planta-desenhando`)
Uma por linha, `"<segundos desde o começo do bloco> <ação> [texto]"`, com o tempo da palavra:

| Ação | O que faz |
| --- | --- |
| `titulo <texto>` | Troca o título da prancha. |
| `rotulo <n> <Nome>[\|área]` | Dá nome ao cômodo n (1 sala, 2 cozinha, 3 quarto, 4 banheiro, 5 varanda); `\|18 m²` põe a área embaixo. |
| `acender <n>` | Pinta o cômodo n de terracota (o que a fala destaca). |
| `demolir [nota]` | A parede entre sala e cozinha fica vermelha tracejada, com a nota à mão (a palavra dita). |
| `remover` | Essa parede sai e o piso fica contínuo. |
| `nova` | A peça nova (marcenaria na parede da sala) se desenha em terracota. |
| `piso` | O piso único se desenha nos cômodos secos. |
| `luz` | A luz da janela da sala entra até a cozinha. |
| `cota <texto>` | A cota de cima se desenha do centro para as pontas com o texto ("42 m²"). |

Exemplo (fala: "tinha 42 metros quadrados ... essa parede ... separava a cozinha da sala. A gente
derrubou ... trouxe luz natural para a cozinha"):
`["0 cota 42 m²", "2.4 demolir parede", "4.1 rotulo 2 Cozinha", "4.7 rotulo 1 Sala", "5.5 remover", "9.6 luz", "10.6 acender 2"]`.
Variante `reforma`: a parede a demolir já sai vermelha e a peça nova terracota, sem etapas.

## Assinatura
Os blocos desenhados para o Planta Baixa. São a marca do estilo: entram **nos momentos mais fortes** (a
reforma explicada, os dados do imóvel), no máximo 1 a cada 30 s (2 num vídeo de 1 min; o QA avisa
`assinatura-excesso`). A `traco-lapiseira` é transição e não conta no teto. Uma `planta-desenhando` longa,
com etapas, conta uma vez só.

| Bloco | Camada | Quando |
| --- | --- | --- |
| `planta-desenhando` | sobreposto | A planta 2D técnica que se desenha e muda na fala (acima). Use `"zona": null` (a área livre do layout dividido). |
| `cota` | sobreposto | Uma medida dita ("3,20 m") com o rótulo; `cantos` mede um trecho do vídeo parado (plano-cenario). |
| `rosa-dos-ventos` | sobreposto | Orientação dita ("face norte", "sol da manhã nos quartos"): a agulha gira até o norte e o arco do sol marca a face. |
| `carimbo-prancha` | sobreposto | O selo de seção (projeto, `prancha`/`total`; escala e data só se ditas). Não abre o layout. |
| `ficha-imovel` | sobreposto | A ficha em linhas finas (`"Rótulo\|Valor"`, até 6), cada linha na palavra (`marcas`), números contando. Só valores ditos. |
| `traco-lapiseira` | tela cheia | Transição entre seções: a lapiseira atravessa na diagonal e o papel cobre e revela. |
| `moodboard` | sobreposto | Materiais citados (`"Rótulo\|amostra"` ou `"Rótulo\|caminho da imagem"`, até 4): amostras desenhadas `madeira`, `porcelanato`, `concreto`, `marmore`, `granito`, `azulejo`, `cimento` (cimento queimado), `tijolinho`, `linho`, `verde`, `terracota`; uma cor dita na fala como hex (`"Parede\|#1F4E5A"` para "azul-petróleo"); ou fotos do usuário (extras), sempre preferidas. |

## O resto do catálogo
Qualquer bloco do catálogo entra, com o acabamento do estilo (papel-manteiga, Jost fina, grafite e
terracota). Escolha o bloco que melhor conta cada frase. Combinam bem com imóvel e obra, por exemplo:
- `extrato` (do Pregão): o custo da obra item a item, com o total calculado.
- `conta-armada` (da Lousa): a conta do m² ("68 mil em 42 metros"), conferida.
- `prazo-calendario` (do Autos): o prazo da obra ou da entrega em dias.
- `quesitos` (do Autos): "antes de comprar, confira: matrícula, IPTU, condomínio".
- `foto-fita` (do Caderno de Receita): fotos da obra (antes, durante, depois) presas com fita.

E os da base de sempre: `antes-depois` (reforma), `card-numero` (número curto), `lista-progressiva`,
`seta-desenhada`, `circulo-desenhado`, `rotulo-pilula`, `moldura-tracejada`, `cta-arroba` e o
`punch-in-olhos`, que neste estilo é em **deriva** (aproxima devagar e linear, 1,06). Todos os padrões de
cena e ilustrações entram com o render `traco-tecnico` (`planta`, `predio`, `mapa` são as do nicho;
`ilustracao-rotulada`, `ilustracao-contador`, `comparacao-numeros`, `linha-do-tempo` para cronograma de obra,
`fluxo-passos`), e a `colagem` (`janela`, `pilha`).

## Ficam fora
Os efeitos de caráter forte, que o catálogo deixa fora do Planta Baixa (o `compor` recusa sem
`forcar_estilo`): `glitch-rgb`, `rasgo-papel`, `grao-filme`, `scanlines`, `titulo-impacto`, `texto-glitch`,
`texto-neon`, `texto-espalhado`, `contorno-pessoa`, `clones-pessoa`, `hud-rastreamento`, `fitas-cruzadas`.
Pela regra 5 (linha se desenha), evite também o `flash-transicao`, o `zoom-impacto`, o `numero-gigante` com
tarja e o `card-numero` com número longo.

## Legenda
- `caixa-progressiva` sem caixa visível, com um **filete acima e abaixo** da frase (como a legenda de uma
  prancha): Jost 500 em caixa alta, 44 px, grafite com sombra clara, palavras futuras a 30%.

## Regras de nicho (CRECI e CAU)
- Preço e condições só quando a fala ou o plano trazem; "a partir de" sem condições recebe aviso
  (`estilo regras`). Nada de "valorização garantida" nem "últimas unidades" sem prova.
- A credencial (CRECI do corretor, CAU do arquiteto) é opcional: ponha no CTA se o criador tiver.

## Som
- Trilha calma (`calmo`, `lo-fi`, `pulso-leve`) a −24 dB; SFX sutis: `papel` no carimbo, na planta e na
  ficha, `tick-sutil` na cota e na rosa, `whoosh-longo` baixo na transição. As famílias `lapis-papel` e
  `regua` e os climas `lounge`, `house-suave` e `piano-moderno` dependem da aprovação do acervo.
