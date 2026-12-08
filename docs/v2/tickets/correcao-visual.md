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
