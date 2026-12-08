# Correção visual dos 14 estilos: sombras, legibilidade, rosto, topo, legenda

O dono viu a vitrine dos 14 estilos (roteiro v20) e apontou 5 problemas, com 14 recortes. Os testes e o
QA passavam. Este ticket corrige os estilos e os blocos e cria regras de QA que reprovam o que o dono viu.

## O que causava cada problema

1. **Sombras estranhas.** Os tokens `sombras.texto` de vários estilos tinham uma segunda camada larga
   e borrada (até `0 8px 26px`), o `sombras.brilho` era um halo de 24 a 36 px atrás da tarja e do card
   do número, e o `tipografia.brilho_destaque` chegava a 2 × 12 px. A legenda tinha um halo radial
   cinza (`.texto::before`) que, na disposição em escada (linha com `width: 100%`), virava uma mancha
   horizontal atrás de "editou" (Diário e Noir). O halo escondia a falta de contraste.
2. **Texto difícil de ler.** O número do card e o título da lista usavam `--cor-acento` sobre a
   superfície do card (amarelo `#FFE45C` sobre creme nos Autos: 1,10:1). Na ênfase, a palavra branca
   ficava sobre a tarja amarela ou branca (Pregão 1,64, Lousa 1,28, Placar 1,43, Diário 1,00). O filtro
   de giz da Lousa tirava até 85% da letra (ficava oca). A composição do Diário deixava a ligação em
   65% (34 px) e encolhia a linha inteira porque a chave era 231%. O "músculo" do Caderno era manuscrito
   a 120% em vermelho sobre a parede bege, com o contorno creme (que não separa da parede). O reforço
   automático (`fundo: auto`) só ligava abaixo de 1,5 × 1,2 e media sempre o percentil 90 (para o texto
   escuro, o pior fundo é o escuro); a vitrine nem media: ligava a placa só nos estilos de texto escuro.
3. **Coisa no rosto.** A assinatura profissional e o aviso usam a zona fixa `acima-da-legenda`. Com o
   rosto baixo no quadro, essa zona cai sobre os olhos e a testa. A regra `rosto` do QA só olhava olhos
   e boca, e o aviso na testa passava.
4. **Coisa no topo.** O texto no cenário não respeitava a safe area: os cantos da vitrine (7% do
   quadro) punham "O PLANO" a 134 px, embaixo da interface da plataforma. A saída do gancho subia 60 px
   e passava do topo da safe no terço superior. O "editou" no teto era a legenda com o halo (item 1).
5. **Legenda com palavra solta.** A escada (V21) esticava o texto a 100% da faixa e jogava as linhas
   para as bordas: "fosse" ia para o lado oposto, em cima da mão.

## O que mudou

### QA de acabamento (`pacote/scripts/qa-acabamento.ts`, no `seueditor qa` e na vitrine)
Medição nova no Chrome (`medirTextos` em `qa-medicao.ts`): cada texto visível de cada bloco e da
legenda, com o tamanho efetivo, a cor, o contorno, o topo da tinta (canvas) e o que está atrás em 3
pontos (card, tarja, véu ou vídeo).
- `rosto-credencial`: assinatura, OAB, carimbos (médico, decisão, PR) e o aviso nunca tocam a zona do
  rosto inteira (testa ao queixo, com cabelo).
- `texto-no-topo`: nenhum texto acima da safe de cima nem fora do quadro, em qualquer quadro amostrado
  (a sobra da animação conta).
- `texto-pequeno`: 30 px para texto de bloco, 36 px para a legenda (palavra de ligação incluída).
- `contraste-texto`: 3:1 contra o fundo real, sem contar sombra nem halo; contorno de 3 px ou mais só
  ajuda se ele também se separa do fundo.
- `legenda-palavra-solta`: numa frase de 2+ linhas, nenhuma linha a mais de 16% da largura do centro da
  frase e nenhuma palavra a mais de 1,1 em da vizinha.
- `sombra-estilo`: sombra de texto até 4 px de desfoque e 6 px de deslocamento, brilho até 8 px,
  `brilho_destaque` até 6 px, sombra de card até 24 px e 0,3 de opacidade.
- `ferramentas/vitrine/qa-vitrine.ts` roda tudo isso sobre as composições da vitrine.
- Testes: `testes/qa-acabamento.test.ts` (casos sintéticos dos recortes do dono e as sombras dos 14).

### Blocos e runtime
- `SeuEditor.foraDoRosto` (e `zonaForaDoRosto` no compor e na vitrine, para a legenda desviar): se a
  zona cruza o rosto no trecho, o bloco vai para a faixa livre abaixo do queixo (pé da safe) ou para o
  topo da safe, acima da cabeça. Em assinatura-profissional, assinatura-oab, carimbo-medico,
  carimbo-decisao e carimbo-pr. As linhas pequenas da credencial e do aviso têm piso de 30 px.
- `textoSobreSuperficie`: `--_cor-acento-texto` (acento se contrasta 3:1 com a superfície, senão a
  tinta do estilo) no número do card e no título da lista.
- Ênfase: sem contorno e com o texto sem contraste com o acento, a tarja cobre a palavra inteira desde
  t = 0 e a palavra vai para `--cor-sobre-acento`. No itálico com placa, o apoio na cor de acento sem
  contraste com a placa vai na cor do texto (o mesmo no destaque do gancho).
- Gancho: a saída desce 24 px (antes subia 60); o título deixa 40 px para os acentos das maiúsculas.
- Texto no cenário: cantos acima da safe descem juntos; opção `cor: contorno`; sem `cor` no plano, o
  compor escolhe a cor do estilo que lê na superfície (`corNoCenario`).
- Giz da Lousa: textura discreta sobre a letra cheia (alfa mínimo 0,74, deslocamento 1,6).
- Legenda: sem o halo radial; a escada alterna as linhas dentro da largura da própria frase;
  `equilibrarLinhas` evita a última palavra sozinha sob uma linha de 3+; ligação da composição com
  piso de 36 px.
- Reforço automático: `minimoReforco` (3:1, ou 1,5 só para a palavra da ênfase sem apoio com
  contorno ≥ 3 px) e o percentil pelo tom do texto. A vitrine decide como o compor (`decisoesDaVitrine`).

### Por estilo
| Estilo | Mudança |
|---|---|
| Autos | sombra de texto 1 px clara; card mais contido; número do card na tinta (`#1A1A1A`). |
| Estúdio Noir | sombra dura `2px 3px 0`; brilho do acento 8 px; brilho do destaque 6 px; escada sem halo. |
| Pregão | sombra dura 2 px; brilho 6 px; "DE GRAÇA" escuro sobre a tarja cheia. |
| Prontuário | sombra 1 px; card leve; credencial e aviso no topo da safe, fora do rosto. |
| Caderno de Receita | sombra 1 px creme; chave manuscrita 150% em vermelho escuro `#7E2216`. |
| Diário de Cinema | sombra `0 2px 2px`; brilho do destaque 6 px; composição: ligação 75%, chave 165%, emoção e virada 160%; marca-texto cheio sem `multiply` quando o texto é branco. |
| Lousa | sombra `0 2px 2px`; giz discreto sobre letra cheia; tarja cheia com texto escuro. |
| Placar | sombra dura `0 4px 0`; tarja cheia com texto escuro. |
| Dinâmico/Creator | sem a camada borrada (`0 4px 0` só); placa ligada pelo contraste real. |
| Editorial | sombra `0 2px 2px`; placa verde quando a parede é clara. |
| Planta Baixa | sombra 2 px; card 22 px; legenda numa caixa de papel (`opacidade_fundo` 0,88). |
| Sessão | sombra 1 px; sem halo marrom; `sobre_acento` na tinta `#3E3A36`; destaque e apoio na tinta sobre a placa clara. |
| Pop/Cor | sombra dura `0 3px 0`; mantém o offset do card (`10px 10px 0` acento); "O PLANO" na cor do contorno. |
| Tech/Mono | sombra 1 px clara; brilho zerado; card mais contido. |

`TOKENS.md` documenta os limites das sombras.

## Verificação
- Vitrine v20 em qualidade normal: `testes/saidas/integracao/vitrine-v2/grupo-1..4/` (14 estilos).
  QA de acabamento: 219 falhas antes, 0 depois (`testes/saidas/integracao/vitrine-v2/qa-vitrine.json`).
- Roteiros próprios dos estilos novos: `testes/saidas/integracao/vitrine-v2/roteiro-v21..v30/`.
- Antes e depois dos 14 recortes: `testes/saidas/integracao/correcao/antes-depois-01..14.png`
  (e `antes-depois-09b.png`, o Diário do recorte 9). Os recortes 01, 06 e 07 começam no topo do quadro:
  "SOBRE DINHEIRO" (topo ≈ 300 px) e "O PLANO" (≈ 315 px) ficam dentro da safe (240 px); a faixa
  0–200 px é o rótulo da vitrine.
- "O PLANO" ficou escuro no Diário e no Noir porque o branco sobre o teto bege dava 1,6:1. Sem `cor` no
  plano, o `corNoCenario` escolhe a primeira cor do estilo (texto, acento, fundo, contorno) que chega a
  3:1 na superfície medida; nesses estilos é a cor escura de fundo/contorno.
- `npm test`: 1175 testes, 1167 passam, 0 falhas, 8 pulados. `npm run typecheck` limpo.
- Regressão (`ferramentas/v20/regressao.ts --comparar`): 440 de 1552 quadros mudaram (creator 126,
  editorial 125, tech-mono 125, pop-cor 64), em todos os blocos e legendas dessas marcas. Causa: as
  sombras novas sem a camada borrada, a legenda sem halo e o reforço medido. Conferido nas diferenças:
  o novo é melhor, e a base foi gravada de novo (`--gravar`).

## O que fica em aberto
- As palavras de ligação do Diário (39 px) ainda parecem pequenas ao lado da chave; o QA passa (36 px).
- Com o rosto baixo no quadro, credencial, aviso e legenda acabam todos no alto da tela; em vídeo com
  o rosto no meio, a faixa escolhida muda (está no teste, não foi visto em vídeo real).
- O "fosse" do Estúdio Noir continua sozinho na linha (é a palavra de emoção, com linha própria por
  desenho do estilo), mas agora fica junto da frase.
- Os roteiros próprios dos estilos novos (`roteiro-v21..v30`) têm blocos fora do roteiro v20 que o QA
  novo reprova (123 falhas): número gigante acima da safe e sem contraste (Noir), prancheta, esquema de
  giz, texto-no-plano/palavras-na-parede, texto em arco, questão de prova, faixa de cotações, folhas e
  prazo acima da safe, CTA e carimbo da prancheta no rosto, letras pequenas da Planta Baixa e do
  Prontuário. A correção desses blocos fica para a próxima rodada; o QA já os pega.
- As provas dos estilos novos (V21..V30) não foram renderizadas de novo. Mudam: todas (sombras,
  legenda sem halo, reforço medido); além disso V23 (carimbo/assinatura fora do rosto), V24 (assinatura
  OAB, card e lista na tinta), V25 (ênfase em tarja cheia), V26 (chave da legenda), V22 (composição),
  V28 (legenda em caixa de papel), V29 (giz) e V30 (sobre-acento e itálico na tinta).

# Rodada 2 (correção visual 2)

Conferência por captura de quadros da composição (`ferramentas/vitrine/quadros-comp.ts`, novo: monta a
página de QA do `index.html` e fotografa sobre o quadro do vídeo base), sem render de MP4.

## Card do número
- Causa: o pop da batida escalava o card a 1,22 por cima de um padding fixo de 56 px; "R$ 12.000"
  saía 13–15 px pela direita no pico. Agora o padding é o computado do estilo, a folga é `padX + 24` e
  a escala do pop (`sobra`, até 1,22) é medida para o número caber no card com margem (recalculada
  depois das fontes, `tl.invalidate()`). Conferido nos 14 estilos com "R$ 12.000", "R$ 1.250.000",
  "68 MIL" e "+340%": nenhum passa.
- Regra nova do QA (`texto-fora-da-caixa`, em `qa-acabamento.ts`): o texto cuja tinta sai mais de 2 px
  da própria caixa (ancestral `data-qa-card`/`data-qa-caixa` com fundo ou borda) falha. Reprova o
  quadro de antes (13 px no Autos, 14 no Pregão, 15 no Noir) e passa no de agora.

## Legenda digitada (Autos/tech-mono)
- A caixa cresce com o texto digitado, palavra a palavra, numa linha só (sem a 2ª linha vazia).

## Blocos dos roteiros V21–V30
- QA dos 10 roteiros próprios refeitos (`testes/saidas/integracao/r2/roteiro-v21..v30`): **0 falhas
  em todos** (Noir, Diário, Prontuário, Autos, Pregão, Caderno, Placar, Planta, Lousa, Sessão). Vitrine
  v20 com os 14 estilos (`r2/v20all`): 0 falhas.
- O QA atual nos roteiros antigos (`vitrine-v2/roteiro-vXX/qa-vitrine.json`) ainda acha 61 falhas
  reais (as 123 de antes incluíam os falsos positivos abaixo).
- Corrigidos: piso de 30–32 px (laudo, faixa-referencia, mito-fato, prazo-calendario, artigo-de-lei,
  quesitos, barra-esforco, planta-desenhando, ficha-imovel, moodboard, carimbo-prancha); posição longe
  do topo (folha-passando, folha-dos-autos, prazo-calendario, lista-ingredientes, macete); contraste
  (valor-brilho e palavra-riscada com placa medida por `SE.opacidadePlaca`; cta-arroba, macete e
  exercicio-passos com `SE.corLegivel`; texto-no-plano, texto-em-arco e palavras-na-parede ganharam o
  parâmetro `cor`, escolhido pelo compor e pela vitrine no fundo medido, assim como a legenda no
  cenário do Diário); rosto (cta-arroba e carimbo-prancha com `foraDoRosto`); timer-cozinha (rótulo
  revelado por recorte, sem sair do card); gancho-cartaz (o destaque se revela junto com a tarja).
- Ficha-imovel e moodboard: no piso de 30 px, se ainda não cabem na zona, crescem para o centro do
  quadro em vez de passar do topo da safe.
- Legenda: a frase de 4+ palavras em 2 linhas sem nenhuma posição livre é dividida ao meio e cada
  metade procura lugar de novo.
- Diário: palavras de ligação de 75% para 90% (47 px, 0,55 da palavra-chave).

## Falsos positivos (medição corrigida, não a regra)
- Texto recortado por `overflow`, `clip-path` ou máscara horizontal (odômetro, fade da faixa de
  cotações) conta só a parte visível.
- Traço SVG dentro do bloco não é fundo do texto; a tarja filha atrás do texto (z-index negativo) é.
- Transição em tela cheia (folha-passando): o texto em movimento não conta para texto-no-topo; parado,
  conta.
- legenda-palavra-solta ignora a frase ainda sendo digitada.
- execucao-certa-errada é tela cheia opaca: a regra do rosto não se aplica.
- Dado de demonstração da vitrine: os cantos do rotulo-bancada saíram de cima do rosto.

## Testes e regressão
- Novos testes: `texto-fora-da-caixa`, isenção da transição, frase parcial da legenda, divisão da
  frase sem posição livre e `caixaDoTextoNoCenario`.
- `npm test`: 1184 testes, 1176 passam, 0 falhas, 8 pulados. `npm run typecheck` limpo.
- Regressão: 181 de 1552 quadros mudaram, todos em blocos corrigidos acima (13 blocos com 12 quadros
  cada; laudo 8, timer-cozinha 5, palavras-na-parede 4, folha-passando 4, gancho-cartaz 3,
  execucao-certa-errada 1). Card e legenda das marcas base não mudaram. Conferido: os novos quadros
  são os corrigidos; a base foi gravada de novo.
- Antes e depois em `testes/saidas/integracao/correcao-2/`: `card-numero--texto-fora-da-caixa.png`,
  `legenda-digitada-autos.png` e `prazo-calendario--texto-no-topo.png`.

## Em aberto (próxima fase, estilo por estilo)
- Nenhuma falha de QA restante nos roteiros refeitos (todos os 10 estilos em 0).
- Visto e não corrigido: na virada do prazo-calendario, as folhas "1º/2º" se sobrepõem por um instante.
- As provas dos 10 estilos novos não foram renderizadas de novo (corte de escopo).
