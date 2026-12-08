# V22 — Estilo Diário de Cinema

> **Retirado em 08/12 (decisão do dono: não gostou do estilo).** O estilo, os 4 blocos exclusivos, o QA `qa-diario-de-cinema` e as fontes saíram do pacote. Este ticket fica só como histórico.

**Fase:** E · Estilos de nicho · **Depende de:** V20, V07, V14 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20); absorve a família "Recorte cinemático" (R4) que a DV2 deixou para depois

## Origem
Referência [R7](../referencias/R7.md) (Pinterest, 23 s), analisada quadro a quadro a 3 e 15 quadros/s. Mesma família do [R4](../referencias/R4.md).

## A ideia em uma frase
Um mini-documentário da vida do criador: entrevista em luz baixa intercalada com **B-roll de história**, e cada frase vira uma **composição tipográfica branca** (palavras pequenas, palavra-chave enorme, emoção em caligrafia, virada em condensada) que **mora no cenário**: no peito, atrás do microfone, em arco sobre a cabeça, deitada na mesa, espalhada na parede, no céu.

## Para quem
- **`quando_usar`:** jornada pessoal, "um dia na vida", bastidores, motivação com história, superação, mudança de carreira, criadores que gravam B-roll. Tom íntimo, reflexivo e cinematográfico. Evite quando não há nenhum B-roll e o vídeo é só uma explicação técnica (Tech/Mono ou Editorial), em humor (Dinâmico/Creator) e em lista rápida de dicas (Pop/Cor).
- **`nichos`:** `historia-pessoal`, `vlog`, `motivacao`, `criadores`, `viagem`.
- **Gravação (V14):** o estilo pede B-roll. O `tomadas <roteiro>` passa a gerar, para este estilo, uma **lista de planos de história** por frase do roteiro (de costas no computador, mãos no teclado, olhando pela janela, andando, plano aberto de paisagem, silhueta contra uma parede iluminada), com duração (3–5 s cada) e enquadramento. Sem B-roll, o estilo funciona só com a entrevista e avisa `diario-sem-broll`.

## Tokens (`pacote/estilos/diario-de-cinema.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Nunito | 800, 900 | Palavra `chave` da composição. |
| `corpo` | Nunito | 700 | Palavras `ligacao` e `normal`. |
| `legenda` | Nunito | 700 | Quando o tipo `composicao` está desligado. |
| `manuscrita` | Great Vibes | 400 | Palavra `emocao` ("*journey*", "*fine*", "*things*"). |
| condensada (cor extra `fonte_virada`) | Barlow Condensed | 600, 800, 800 itálico | Palavra `virada` ("DOWNHILL", "*WHAT*"). |

O V20 permite uma quinta família por `tokens.fontes.extra` (`--fonte-extra`), usada só pela legenda `composicao` no papel `virada`. `tipografia.brilho_destaque: { cor: "#C9B8FF", raio_px: 10, intensidade: 0.35 }` só na manuscrita.

### Paleta
Só branco sobre a imagem: `texto #FFFFFF`, `texto_suave #FFFFFF` a 45% (o estado "ainda apagado"), `fundo #0E0F0D` (para as poucas telas cheias), `superficie #1A1B18`, `acento #FFFFFF`, `acento_2 #C9B8FF` (lilás do brilho), `contorno #000000`, `sucesso #FFFFFF`, `alerta #FFFFFF`. **Nenhuma cor de acento**: a cor vem da imagem. `textura: "grao-sutil"`, `ornamento: "nenhum"`. `sombras.texto`: `0 2px 14px rgba(0,0,0,0.35)` (só para descolar da imagem, sem contorno).

## Movimento
- `personalidade: "suave"`; a composição não tem movimento de entrada: as palavras **acendem** (`entrada_palavra: "acender"`, 2–3 quadros de 45% → 100%). A composição inteira sai em 120 ms de fade quando a frase acaba.
- Câmera: **sem punch-in** nas entrevistas (o estilo é contemplativo); em vez disso, `zoom-lento` contínuo (1,00 → 1,04 em 6 s) no A-roll e no B-roll (opção nova do V20 no `punch_in`: `modo: "deriva"`).
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [1.2, 3.5]`, `transicao_padrao: "corte-seco"`. Cortes rápidos em sequência (3 em ~1 s) permitidos só em frase de repetição ("de novo", "todo dia").

## Legenda
- Tipo **`composicao`** (V20), `ancora: "peito"` por padrão; o plano troca a âncora por trecho: `arco-cabeca`, `cenario` (texto deitado na mesa, na parede, no céu) ou `topo` (frases de ordem, espaçadas, como "JUST KEEP ON PUSHING").
- Tamanhos: `ligacao` 34 px, `normal` 52 px, `chave` 120 px, `emocao` 96 px, `virada` 104 px (Barlow Condensed 800, caixa alta; itálico quando a palavra é exclamação).
- **Atrás do objeto:** se a composição cruza o microfone ou o corpo, a palavra `chave` passa atrás (máscara do V07), como "editors" atrás do microfone no R7. Só no A-roll e só com máscara boa (cai para "na frente" com aviso `efeito-sem-recorte`).

## Layout e looks
- `layout_padrao: "tela-cheia"`, sempre.
- Looks: `sugeridos: ["moody", "frio", "pb"]`. **Mapa emocional:** `frio` dessaturado nos trechos baixos ("feel down", "não deu certo"), imagem natural nos altos, um leve `quente` no plano final de virada. O plano marca o arco emocional (`arco: [{ trecho, tom: "baixo" | "neutro" | "alto" }]`) e o compor escolhe o look. Continua valendo o teto de looks do V11.

## Blocos

### Exclusivos
1. **`texto-no-plano`**: a composição projetada num plano do cenário (V20, item 3): mesa, parede, chão, céu. A perspectiva segue os 4 cantos marcados; leve desfoque de profundidade nas palavras mais longe (até 1,5 px).
2. **`texto-em-arco`**: palavras uma a uma num arco acima da cabeça, girando cada palavra para a tangente do arco (raio do arco = 1,4× a largura do rosto, pelo `rosto.json`). Variante do `texto-contorno` do V07, mas sem recorte.
3. **`cartela-capitulo`**: em tela preta, um número pequeno ("02") e um título curto em Great Vibes, por 1,2 s, para dividir capítulos em vídeos de mais de 45 s. Opcional.
4. **`palavras-na-parede`**: palavras soltas espalhadas pela área vazia de um B-roll (medida pela máscara: onde não há pessoa nem objeto), entrando uma a uma, com a palavra-chave em caixa alta cinza a 70% ("FEEL DOWN" no R7).

### Existentes
- **Entram:** `texto-atras-pessoa`, `texto-contorno`, `fundo-trocado` (silhueta), `frase-desfoque`, `vinheta`, `grao-filme`, `borrao-movimento` (só entre B-rolls), `enfase-palavra` (com a composição), `cta-arroba` (branco, sem caixa).
- **Ficam fora:** todos os cards com fundo (`card-numero` com caixa, `card-app`, `card-vidro`, `lista-progressiva`), interfaces do V08, cenas gráficas do V10 em tela cheia, `glitch-rgb`, `texto-neon`, `fitas-cruzadas`, `flash-transicao`, `rotulo-pilula`. O estilo não tem gráfico: se a fala pede um número, ele vira palavra `chave` na composição.

## Som
- Trilha: `climas: ["piano-cinematico", "ambiente-emocional", "pos-rock"]`, −22 dB na fala, sobe a −14 dB nos B-rolls sem fala. A trilha **acompanha o arco emocional**: corte para um trecho mais esparso nos baixos e entrada de percussão na virada (seleção de trecho da faixa pelo arco, sem gerar música).
- SFX `intensidade: "sutil"`: `whoosh-longo` muito baixo na entrada do B-roll de virada; `impacto-grave` só na palavra `virada` mais forte do vídeo; nada em cada palavra. Ambiência do B-roll mantida a −28 dB (o áudio original do B-roll, filtrado), opção nova `broll.manter_ambiencia_db`.

## Regras de direção
1. **Uma composição por frase**; nunca duas composições na tela.
2. **No máximo uma palavra `chave`, uma `emocao` e uma `virada` por composição.** QA `composicao-hierarquia` (aviso).
3. B-roll entra **na frase que ele ilustra**, não no meio da frase (corte na fronteira de palavra; QA `broll-meio-palavra`).
4. O plano final de virada é o mais aberto do vídeo (paisagem, janela, céu).

## Critérios de aceite
- [ ] `diario-de-cinema.json` valida; fontes OFL; render sem rede.
- [ ] Os 4 blocos exclusivos deterministas; `texto-no-plano` sem deslizar num plano parado do corpus.
- [ ] Vitrine em `testes/saidas/v22/vitrine.mp4` com a mesma frase nas 4 âncoras (peito, arco, cenário, topo).
- [ ] `tomadas` gera a lista de B-roll para o roteiro de teste.
- [ ] **Prova:** o dono grava um roteiro de jornada (30–45 s) com 6–10 B-rolls da lista; editado de ponta a ponta pela CLI; QA final sem falhas; `testes/saidas/v22/prova-celular.mp4`; comparação com o R7 em `comparacao.md`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Gravar a prova com B-roll (a lista sai do `tomadas`).
- Decidir se o estilo substitui de vez a família "Recorte cinemático" no banco de referências.
