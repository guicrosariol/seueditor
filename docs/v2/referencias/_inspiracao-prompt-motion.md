# Inspiração: seleção do Prompt Motion

Fonte: [prompt-motion.com](https://prompt-motion.com/), uma biblioteca pública de vídeos de motion feitos com o Claude (244 vídeos em 2026-12-07). O dono a sugeriu e pediu a seleção em 2026-12-07.

**Regra de uso:** cada vídeo é de quem o publicou. Aqui ficam só a descrição e a técnica, com palavras nossas. Prompts e código **não** são copiados para o pacote, e nada daqui é baixado. Diferente dos Reels R1–R5, estes vídeos quase nunca têm uma pessoa falando para a câmera; servem como repertório de motion, não como estilo de edição completo. Por isso não são fichas `Rn` e não entram na contagem do índice (o prefixo `_` faz a ferramenta pular este arquivo).

Critério de seleção, entre os 244:
- formato vertical, ou técnica que funciona em vertical;
- serve a um ticket da fila;
- olhei os quadros de cada um.

| # | Vídeo (autor) | O que tem de útil | Técnicas (ids do índice) | Estilo | Ticket |
| ---: | --- | --- | --- | --- | --- |
| P1 | [Talking-head clip edit](https://prompt-motion.com/sab8a-364a5a) (@sab8a) | O único com uma pessoa falando para a câmera. A pessoa fica recortada e o fundo troca a cada frase, cada um num registro: raios pop com nuvens de desenho, gravura antiga, quadrinho em P&B com retícula, holográfico, cartaz. Tem uma barra de busca digitando no começo e palavras em pílula. É o produto concorrente "OpenEdit": tom e ritmo muito próximos do que queremos. | `fundo-trocado`, `impresso-estilizado`, `prompt-digitando`, `rotulo-pilula`, `look-cor` | Pop/Cor | V07, V15, V10 |
| P2 | [Lightspark social promo](https://prompt-motion.com/davidmarcus-a28a60) (@davidmarcus) | Vertical suíço: grotesca fina enorme ("1973."), grade visível, alternância seca entre fundo claro e escuro, uma lista que cresce linha a linha, um cartão de código preto. Pouquíssima cor. | `numero-destaque`, `prompt-digitando`, `gancho-tipografico` | Tech/Mono | V03, V08 |
| P3 | [Kinetic type bumper](https://prompt-motion.com/techhalla-90b8ec) (@techhalla) | Gancho de cartaz: grotesca pesada em caixa alta que entra palavra a palavra e se reorganiza ("STOP SCROLL", "BAD PROMPTING IS"), com a palavra final numa tarja verde-limão, réguas e um terminal mono. | `gancho-tipografico`, `palavra-enfase`, `rotulo-pilula` | Pop/Cor, Tech/Mono | V15, V03, V04 |
| P4 | [Chaotic Claude POV](https://prompt-motion.com/kloss-xyz-15182a) (@kloss_xyz) | Vertical escuro com tipografia mista: serifa itálica delicada contra grotesca condensada enorme num acento laranja, uma palavra por batida, onda sonora feita de barras, "flip" de calendário, uma janela de chat no meio. | `gancho-tipografico`, `numero-destaque`, `comentario-ui` | Editorial, Recorte cinemático | V02, V04, V11 |
| P5 | [Ondefica app motion reel](https://prompt-motion.com/jesscaroline7-1ff7cb) (@jesscaroline7) | Em português. Palavra enorme sobre laranja ("ONDE"), contador grande com uma grade de pontos que se preenche, porcentagem em anel, fotos em hexágono, lista de conquistas com selos. | `numero-destaque`, `palavra-enfase`, `mural-videos` | Pop/Cor | V04 (variantes do `card-numero`), V15 |
| P6 | [Backlink audit data promo](https://prompt-motion.com/palashbagchi11-0a4b6b) (@PalashBagchi11) | Dado contado como história: número grande e uma grade de pontos em que só a fração do número acende em vermelho, barras que descem, linha riscada ("0% dofollow"), valor em dólar. Fundo branco, um acento. | `numero-destaque`, `antes-depois` | Tech/Mono, Editorial | V04 (gráfico de pontos), V10 |
| P7 | [Parenting app hype](https://prompt-motion.com/francoxavier33-d2dfd2) (@francoxavier33) | Interface de app recriada num celular sobre fundo creme com luz suave; mensagens que entram; frase com uma palavra em serifa itálica colorida ("Dinner *planned.*"); cursor piscando. | `print-janela`, `comentario-ui`, `gancho-tipografico` | Editorial | V08, V02 |
| P8 | [Caption app promo](https://prompt-motion.com/gautam-mer1-2ae354) (@gautam_mer1) | Promo de um app de legendas: mostra a legenda palavra a palavra sobre a pessoa, a linha do tempo com as palavras e uma grade "32 looks", o mesmo quadro com 6 estilos de legenda. Bom repertório para os tipos de legenda e para a vitrine. | `legenda-continua`, `timeline-editor` | (transversal) | V02/V03 (tipos de legenda), V08 |
| P9 | [ocrX app launch](https://prompt-motion.com/mehul4795-4a7007) (@mehul4795) | Gancho com palavra riscada ("Stop ~~retyping~~"), nota manuscrita num cartão, idiomas flutuando em volta de um número, interface clara com sombra macia. | `palavra-enfase`, `print-janela`, `texto-espalhado` | Editorial, Tech/Mono | V04, V08 |
| P10 | [Overthinking motion study](https://prompt-motion.com/gizakdag-cf4ae6) (@gizakdag) | Vertical psicodélico: colagem com retícula, perspectiva infinita, palavra repetida em faixas com aberração cromática, perguntas girando em espiral. Excesso de propósito; serve como teto do Pop/Cor. | `texto-espalhado`, `glitch`, `look-cor`, `cena-grafica` | Pop/Cor | V15, V10 |
| P11 | [Engraving-style ad](https://prompt-motion.com/lexnlin-038035) (@LexnLin) | Fundo claro, ilustrações em gravura (rinoceronte, busto) com um único acento laranja, serifa grande, traço de caneta que desenha. | `impresso-estilizado`, `anotacao-mao` | Editorial | V10, V02 |
| P12 | [Blue editorial showreel](https://prompt-motion.com/fionntobin-97b7af) (@fionntobin) | Grade suíça em azul-cobalto e creme, serifa itálica pequena junto a grotesca pesada, números de página, padrões de linhas. É uma paleta alternativa para o Editorial. | `gancho-tipografico`, `rotulo-pilula` | Editorial | V02 (variante de paleta) |

## O que isto muda na fila

- **V07 (efeitos com máscara) e V15 (Pop/Cor):** o P1 é a melhor prova de que "pessoa recortada + fundo que muda de registro a cada frase" funciona num vídeo falado. Vale como referência principal do V07.
- **V04 (curadoria):**
  - variante "grade de pontos que acende a fração", vinda do P5 e do P6;
  - "palavra riscada", vinda do P9;
  - "flip de calendário", vindo do P4, para o `card-numero` e os blocos de ênfase.
- **V08 (interfaces recriadas):** o P2, o P7 e o P9 mostram interfaces limpas em vertical com sombra macia, como alvo de acabamento.
- **Tipos de legenda:** o P8 é bom repertório para os próximos tipos e para uma futura vitrine "escolha a sua legenda".

Não entraram, mas podem ser úteis depois:
- explicadores de quadro branco (@lemomo_ai);
- estilo osciloscópio (@rneayan), possível para o Tech/Mono;
- notícia com cartões (@gigabit_million).
