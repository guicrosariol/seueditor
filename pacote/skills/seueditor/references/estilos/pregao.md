# Estilo Pregão (finanças): regras de direção

O telão da bolsa às três da tarde: fundo preto, números em matriz de pontos de LED âmbar com brilho, uma faixa de cotações com as palavras da própria fala e cálculos de verdade. Use em finanças pessoais, investimentos, economia, notícias do mercado, cripto, renda fixa, aposentadoria e dívidas. Para finanças leves e coloridas para iniciantes, prefira o Pop/Cor.

## Números
- Todo número na tela usa a fonte `numeros` (Doto, matriz de pontos). **Nunca abaixo de 64 px**: o QA reprova (`fonte-minima-familia`). Para um número pequeno, use a fonte do corpo ou deixe o número maior.
- Números sempre contam (nunca aparecem prontos). `card-numero`, `numero-gigante`, `numero-pontos` e `comparacao-numeros` já usam a Doto neste estilo.
- Na legenda, números e porcentagens viram Doto âmbar sozinhos (`numeros_destaque`).
- **Nunca invente número.** O `juros-compostos` e o `extrato` calculam o que mostram a partir dos parâmetros. A `faixa-cotacoes` só mostra número que está na fala ou em outro bloco do plano: o `compor` tira o resto (aviso `cotacao-sem-fonte`) e o QA confere (`faixa-cotacoes-numero`).

## Setas de alta e queda na legenda
Estas palavras ganham ▲ verde (alta) ou ▼ vermelho (queda) na hora em que são ditas (`setas_mercado`):
- **Alta:** subiu, sobe, subir, subindo, subiram, alta, altas, lucro, lucros, lucrou, valorizou, valorização, disparou, dispara, cresceu, cresce, crescimento, ganho, ganhos, ganhou, rendeu, rentabilidade, máxima, recorde, avançou, saltou, positivo.
- **Queda:** caiu, cai, cair, caindo, caíram, queda, quedas, prejuízo, prejuízos, desvalorizou, desvalorização, despencou, derreteu, perdeu, perda, perdas, mínima, negativo, recuou, recuo, crash, quebrou, afundou, tombou.

## Assinatura
Os blocos desenhados para o Pregão. São a marca do estilo: entram **nos momentos mais fortes** (a conta que importa, o veredito, o movimento do preço), no máximo 1 a cada 30 s (2 num vídeo de 1 min; o QA avisa `assinatura-excesso`). A `faixa-cotacoes` conta como um evento: uma faixa longa vale mais que várias curtas. O `letreiro-led` conta no teto mesmo quando abre uma seção: use na seção mais forte e corte seco nas outras.

| Bloco | Quando usar |
| --- | --- |
| `letreiro-led` | Frase curta ou número no painel de LED. `entrada: varredura` (acende linha a linha em 6 quadros) é a **transição de seção** do estilo; `letreiro` rola a frase. |
| `faixa-cotacoes` | 4 a 6 itens da fala correndo no alto ou acima da legenda: `JUROS ▲ 13,75%`, `DÓLAR ▼`. Sem número falado, o item é só a palavra com a seta. |
| `candle-grafico` | Velas que se desenham (`tendencia`: alta, queda, lateral, v) com uma marca no ponto citado ("aqui eu comprei"). Sem `dados` reais, leva o selo "ilustrativo". |
| `juros-compostos` | A curva ano a ano calculada de `aporte_inicial`, `aporte_mensal`, `taxa_anual` (% ao ano) e `anos`, com a fórmula, o saldo contando e a faixa de juros sobre juros. Os valores do roteiro têm de ser os da fala. |
| `placa-partida` | Títulos de seção e o veredito: `texto` "VALE A PENA?" vira `texto_final` "DEPENDE". |
| `extrato` | "Para onde vai o seu dinheiro": linhas `data · descrição · valor` entrando uma a uma, débitos em vermelho, saldo final calculado. |

Qualquer ilustração e padrão de cena entra; as ilustrações saem em pontos de LED (`render: "led"`). As do nicho: `grafico-objeto` (moedas, cofre, notas) e `termometro-mercado` (medo ↔ ganância, com o ponteiro no `valor`).

## O resto do catálogo
Qualquer bloco do catálogo entra, com o acabamento do estilo (fundo preto, números em LED âmbar). Escolha o bloco que melhor conta cada frase. Combinam bem com finanças, por exemplo:
- `conta-armada` (da Lousa): a conta da taxa, a regra de três do rendimento, conferida.
- `prazo-calendario` (do Autos): o vencimento, "em 30 dias", os dias úteis até o resgate.
- `ficha-imovel` (do Planta Baixa): a ficha de um investimento em linhas "rótulo … valor" (valor, taxa, prazo), só com valores ditos.
- `mito-fato` (do Prontuário): "mito: a poupança rende bem", sempre com a fonte dita.
- `barra-esforco` (do Placar): uma escala dita, como o risco de 1 a 10 ou o quanto da renda vai para a dívida.

E os da base de sempre: `card-numero`, `numero-gigante`, `numero-pontos`, `antes-depois`, `lista-progressiva`, `texto-decodifica`, `notificacao` (alerta de preço), `card-app` (corretora genérica), `prompt-digitando`, `zoom-impacto`, `palavra-riscada`, `rotulo-pilula`, `cta-arroba`. Dos efeitos fortes, entram no Pregão: `scanlines` (fraco) e `hud-rastreamento` (só em "análise").

## Ficam fora
Os efeitos de caráter forte que o catálogo deixa fora do Pregão (o `compor` recusa sem `forcar_estilo`): `glitch-rgb`, `rasgo-papel`, `grao-filme`, `titulo-impacto`, `texto-glitch`, `texto-neon` (o brilho do estilo é o LED), `texto-espalhado`, `contorno-pessoa`, `clones-pessoa`, `fitas-cruzadas`.

## Ritmo, looks e layout
- Ritmo de notícia: densidade intensa, cortes secos de 1,2 a 3 s, punch-in 1,12 seco.
- `dividida-grafico-em-cima` quando um gráfico (velas, juros) ocupa a área livre; tela cheia no resto.
- Looks: `frio` e `pb`. O `flash-cor` vermelho **só** em "crash" ou "quebrou".

## Som
- Clima da trilha: `tenso`, `minimal-tech` ou `lo-fi`, a −24 dB.
- SFX moderados: `ding-positivo` em alta, `erro-seco` em queda, `click-ui` e `tecla-ui` nos números e no extrato, `whoosh-curto` na faixa de cotações.
- O sino de abertura do pregão (no gancho ou numa abertura de seção, **no máximo 2 por vídeo**) e o estalo de ticker (1 som por número, não por dígito) ainda não estão no acervo: dependem da aprovação do acervo (V20-proposta-sfx.md).

## Regras de nicho (CVM)
O Seu Editor só avisa; o texto final é responsabilidade do criador, validado com um profissional certificado.
- **Recomendação** ("compre PETR4", "venda", "vai subir", "ação que vai explodir", "hora de comprar"): recomendação individual de ativo é atividade de analista credenciado (Resolução CVM nº 20/2021). Reescreva como explicação ("eu comprei porque...", "o que olhar numa ação").
- **Promessa** ("renda garantida", "rentabilidade garantida", "fique rico", "sem risco", "dinheiro fácil"): investimento não tem retorno garantido. Troque por cenário ("se a taxa ficar em 10% ao ano...").
- Todo vídeo leva o aviso padrão numa `assinatura-profissional` com `modo: aviso` (o `compor` preenche o texto): "Não é recomendação de investimento. Rentabilidade passada não garante rentabilidade futura."
- Credencial opcional: se o perfil.md tiver `conselho` (CNPI, CFP, CEA, ANCORD ou CVM) e `registro`, ela entra na assinatura. A CPA-20 ainda não cabe no campo `conselho` (a sigla tem número): escreva-a em `especialidade`.
