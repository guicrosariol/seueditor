# V25 — Estilo Pregão (finanças)

**Fase:** E · Estilos de nicho · **Depende de:** V20, V18 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria, para o nicho de finanças, um dos maiores do Instagram brasileiro.

## A ideia em uma frase
O **telão da bolsa** às três da tarde: preto, números em **matriz de pontos de LED âmbar com brilho**, uma **faixa de cotações** correndo no rodapé com as palavras da própria fala virando "ativos" (▲ verde, ▼ vermelho), gráfico de velas que se desenha, curva de juros compostos calculada de verdade e o **sino de abertura do pregão** no gancho.

## Para quem
- **`quando_usar`:** finanças pessoais, investimentos, economia, notícias do mercado, cripto, renda fixa, aposentadoria, dívidas. Tom urgente e informado, de quem lê o mercado. Evite em finanças "do dia a dia" leve e colorida para iniciantes (Pop/Cor), em história pessoal de negócio (Estúdio Noir) e em contabilidade e impostos com foco legal (Autos).
- **`nichos`:** `financas`, `investimentos`, `economia`, `cripto`.

## Tokens (`pacote/estilos/pregao.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Chivo | 700, 900 | Títulos e gancho. |
| `corpo` | Chivo | 400, 700 | Texto de cards. |
| `legenda` | Chivo | 800 | Legenda caixa alta. |
| `numeros` | Doto | 700, 900 | **Todos os números**: matriz de pontos de LED. |
| extra (`fonte_extra`) | Chivo Mono | 500 | Tickers, códigos de ativo, datas. |

`tipografia`: `destaque: "cor"` (V20: o destaque só muda de cor), `brilho_destaque: { cor: "acento", raio_px: 18, intensidade: 0.7 }`, `contorno_titulo_px: 0`, `caixa_destaque: "alta"`.

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#0A0A0A` | Telão. |
| `superficie` | `#151515` | Cards e faixas. |
| `texto` | `#F2F2F2` | |
| `texto_suave` | `#7A7A7A` | LED apagado: `#2A2116`. |
| `acento` | `#FFB000` | Âmbar de LED. |
| `acento_2` | `#38BDF8` | Azul de índice (raro). |
| `sobre_acento` | `#0A0A0A` | |
| `contorno` | `#000000` | |
| `sucesso` | `#22C55E` | Alta ▲. |
| `alerta` | `#EF4444` | Queda ▼. |

`textura: "led-escuro"` (V20) nas telas cheias; `ornamento: "nenhum"`; raios 2/6/10/999; `sombras.card`: `inset 0 0 0 1px #262626`.

## Movimento
- `personalidade: "snappy"`; entradas de 160 ms; números **sempre contam** (nunca aparecem prontos), com a velocidade de um placar (rolagem por dígito, 30 ms por passo).
- Ritmo: `densidade: "intenso"` por padrão (o nicho tem ritmo de notícia), `intervalo_corte_s: [1.2, 3]`, `transicao_padrao: "corte-seco"`; transição de seção com **varredura de LED** (a tela acende linha a linha em 6 quadros).
- Punch-in: 1,12 seco.

## Legenda
- Tipo `caixa-progressiva`, `entrada_palavra: "led"` (V20): faixa preta (`superficie`), Chivo 800 caixa alta, 52 px, as palavras futuras em "LED apagado" (`texto_suave` a 100%, cor `#2A2116`) e as ditas em branco; números e porcentagens na legenda trocam para Doto âmbar.
- Palavras de alta e queda ("subiu", "caiu", "lucro", "prejuízo") ganham ▲ ou ▼ colorido na hora da palavra (lista de termos em `references/estilos/pregao.md`, o plano pode marcar outros).

## Layout e looks
- `layout_padrao: "dividida-grafico-em-cima"` quando um gráfico ocupa a área livre; tela cheia no resto.
- Looks: `sugeridos: ["frio", "pb"]`; `flash-cor` vermelho só em "crash", "quebrou".

## Blocos

### Exclusivos
1. **`letreiro-led`**: frase curta ou número em matriz de pontos âmbar com brilho; entrada por varredura ou rolagem horizontal (letreiro). Os pontos apagados ficam visíveis atrás (como num painel real).
2. **`faixa-cotacoes`**: fita contínua no rodapé ou no topo (fora da safe dos botões), com 4–6 itens tirados da fala (`JUROS ▲ 13,75%`, `DÓLAR ▼`, `IPCA 4,2%`). **Os números só aparecem se estiverem na fala ou no plano**; sem número, o item é só a palavra com a seta. Velocidade constante, determinística.
3. **`candle-grafico`**: gráfico de velas que se desenha da esquerda para a direita, com tendência por parâmetro (`alta`, `queda`, `lateral`, `v` de recuperação) e uma marca no ponto citado ("aqui eu comprei"). Sem `dados` reais no plano, leva o selo "ilustrativo" do V18.
4. **`juros-compostos`**: a curva de um investimento ano a ano, **calculada** a partir de `aporte_inicial`, `aporte_mensal`, `taxa_anual` e `anos` (fórmula exibida em mono no canto), com o contador do saldo final e a área de "juros sobre juros" destacada. O cálculo é testado.
5. **`placa-partida`**: painel de letras que viram (estilo quadro de partidas) para títulos de seção e para o "veredito" ("VALE A PENA?" → "DEPENDE"). Generaliza a variante `flip` do `card-numero` para palavras.
6. **`extrato`**: extrato bancário em mono com linhas entrando uma a uma (data, descrição, valor), débitos em vermelho, saldo final contando. Para "para onde vai o seu dinheiro".

### Existentes
- **Entram:** `card-numero` (com `numeros` Doto e variantes `flip`/`timecode`), `numero-gigante`, `numero-pontos`, `comparacao-numeros`, `antes-depois`, `lista-progressiva`, `scanlines` (fraco), `texto-decodifica`, `notificacao` (alerta de preço), `card-app` (app de corretora genérico), `prompt-digitando`, `zoom-impacto`, `palavra-riscada`, `rotulo-pilula`, `hud-rastreamento` (só em "análise"), `cta-arroba`.
- **Ficam fora:** `rasgo-papel`, `fitas-cruzadas`, `clones-pessoa`, `texto-neon` (o brilho do estilo é o LED), `texto-espalhado`, `palavra-pendulo`, blocos com ornamento de rabisco.

## Cenas e ilustrações
- Ilustração do V18 `grafico-objeto` com `render: "led"` (V20: preenchimento em pontos âmbar): moedas, cofre, pilha de notas. Ilustração nova pedida a este ticket: `termometro-mercado` (medo ↔ ganância, ponteiro).
- Padrões preferidos: `comparacao-numeros`, `linha-do-tempo` (história de uma crise), `fluxo-passos`.

## Som
- Trilha: `climas: ["eletronico-tenso", "noticiario", "lo-fi-urbano"]`, −24 dB.
- SFX `intensidade: "moderada"`: família nova `sino-pregao` (uma vez, no gancho ou na abertura de seção, nunca mais de 2 por vídeo), família nova `ticker` (estalo leve dos dígitos contando, agrupado: 1 som por número, não por dígito), `ding-positivo` em alta, `erro-seco` em queda, `click-ui`, `tecla-ui`.

## Regras de nicho (`regras_conteudo`, V20)
Base: regras da CVM sobre recomendação de valores mobiliários (Resolução CVM nº 20/2021) e o bom senso de publicidade de investimento. **O produto só avisa; o texto final é validado pelo dono com um profissional certificado.**
- `recomendacao`: "compre X", "venda X", "vai subir", "ação que vai explodir" com nome de ativo → aviso (recomendação individual é atividade de analista credenciado).
- `promessa`: "rentabilidade garantida", "renda passiva garantida", "fique rico", "sem risco" → aviso.
- `aviso_padrao`: "Não é recomendação de investimento. Rentabilidade passada não garante rentabilidade futura."
- `credencial` opcional (CNPI, CFP, CEA, CPA-20): se o perfil tiver, entra na assinatura.

## Critérios de aceite
- [ ] `pregao.json` valida; fontes OFL (Doto inclusive); render sem rede; Doto legível a ≥ 64 px e nunca abaixo disso (QA de fonte mínima por família).
- [ ] Os 6 blocos exclusivos deterministas; o `juros-compostos` bate com uma planilha de referência em 5 casos (teste).
- [ ] A `faixa-cotacoes` nunca mostra número que não está na fala nem no plano (teste).
- [ ] Regras de nicho disparam num roteiro de teste com "compre PETR4" e "renda garantida".
- [ ] **Prova:** roteiro "quanto rende R$ 500 por mês em 10 anos" gravado pelo dono, com juros compostos, faixa de cotações, letreiro LED e extrato; QA final sem falhas; `testes/saidas/v25/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Validar as regras com um profissional de investimentos.
- Gravar a prova.
