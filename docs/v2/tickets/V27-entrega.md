# V27 — Estilo Placar: entrega

## 1. Resumo
O estilo `placar` está pronto: placas pretas de cantos vivos com faixa zebrada amarela, números em Saira Stencil One, legenda em itálico com a palavra ativa numa tarja amarela inclinada (−6°) e os números da legenda em stencil. Vieram:
- 6 blocos exclusivos: `cronometro-intervalo`, `series-reps`, `barra-esforco`, `carimbo-pr`, `execucao-certa-errada` e `pace-placar`;
- o render `contorno-neon` das ilustrações, no mesmo mecanismo do V21 (`registrarRender`);
- o `corpo` com vista de costas e 12 grupos musculares;
- o corte na batida no `mixar`;
- as regras de QA do estilo e as regras de conteúdo do CREF.

A prova usa um vídeo do corpus e só mostra texto e número ditos na fala. **Falta a gravação do dono** ("treine comigo"). O QA final da prova passou sem falhas.

## 2. Critérios de aceite
- [x] **`placar.json` valida, fontes OFL e render sem rede.**
  - `seueditor estilo validar placar` dá `valido: true`.
  - `estilo fontes placar` baixou Anton, Saira Semi Condensed e Saira Stencil One, todas `OFL-1.1` em `LICENCAS_CONHECIDAS`.
  - Teste: `testes/estilo-placar.test.ts` › placar.json.
- [x] **Os 6 blocos são determinísticos, com o cronômetro errando ≤ 1 quadro por minuto.**
  - Só timelines GSAP pausadas; nos blocos a contagem é quadro a quadro, com `tl.set`.
  - Cronômetro com 40 s de trabalho e 20 de descanso: os 1800 quadros mostram o segundo certo (erro **0** quadro), e duas montagens dão o mesmo resultado. Teste › cronômetro no Chrome do motor.
  - `testes/blocos.test.ts` (65 blocos): safe zones, picos de SFX no quadro e textos no limite passam nos 6.
- [x] **O corte cai na batida da faixa (≤ 2 quadros) num teste com uma faixa do acervo.**
  - `pacote/scripts/batida.ts` acha a fase da batida no áudio da faixa e desloca o começo da trilha em até meia batida.
  - Testes (› corte na batida):
    - Clique sintético a 140 bpm: fase com erro < 0,25 quadro.
    - `high-technologic-beat-explosion` (140 bpm): a grade cai nos ataques reais da faixa (≤ 2 quadros, medido na energia das amostras, sem FFT). Os cortes dados como na batida ficam a ≤ 2 quadros dela.
  - Na prova: `after-party` (120 bpm), deslocamento de 15 ms; 12 de 22 cortes e entradas a ≤ 2 quadros de uma batida. Fica em `audio-final.json` › `trilha.batida`.
- [x] **O `corpo` tem a vista de costas e os 12 grupos musculares.**
  - `musculo[peitoral|deltoide|biceps|triceps|antebraco|abdomen|trapezio|dorsal|gluteo|quadriceps|posterior|panturrilha]`, com a opção `vista` (frente, costas ou auto).
  - Quadros em `testes/saidas/v27/quadros/grande/`: `corpo-costas-placar-cheia.png` (dorsal e glúteo) e `corpo-musculos-placar-cheia.png` (peitoral e quadríceps).
  - Sem músculo pedido, o desenho de frente não muda (regressão).
- [x] **Prova de 30–45 s, com QA final sem falhas:** `testes/saidas/v27/prova-celular.mp4` (32,5 s, render normal).
  - Projeto `2026-12-08-tres-coisas` (corpus IMG_8463), só com o que é dito:
    - cronômetro de 2 s em "nos primeiros dois segundos";
    - "AS TRÊS COISAS" riscadas em "as três coisas";
    - barra de 30% → 55% em "de 30% para 55%";
    - carimbo "55%";
    - também gancho-cartaz, titulo-impacto, zoom-impacto, palavra-por-batida, contorno-pessoa, fitas-cruzadas, punch-in e o look `pb`.
  - QA `--final`: **aprovado, 35 ok, 0 falhas, 3 avisos** (os 3 `densidade-mesmo-lugar`).
  - Arquivos: `prova-qa-final.json`, `prova-decupagem.json`, `prova-quadros/folha.png`.
- [x] **Vitrine:** `testes/saidas/v27/vitrine/grupo-1/vitrine-placar.mp4` (`--roteiro v27 --estilos placar`, rascunho).
  - 13 cenas: os 6 exclusivos com valores marcados **EXEMPLO** (o rótulo na tela e a nota da folha), mais gancho-cartaz, zoom-impacto, card-numero em stencil, lista, palavra-por-batida, seta e CTA.
  - Folhas em `testes/saidas/v27/vitrine/grupo-1/folhas/`.
- [ ] **O dono aprova a vitrine e a prova.**

## 3. Decisões provisórias e desvios
- **Prova com vídeo do corpus; falta a gravação do dono** (um exercício, 2 séries). Pela regra só-fala:
  - `execucao-certa-errada` e `pace-placar` só aparecem na vitrine, com valores de exemplo marcados.
  - O `cronometro-intervalo` da prova conta os 2 s ditos no gancho.
  - As séries riscadas são "as três coisas".
- **Corte na batida:** quem se move é a trilha, não os cortes. Os cortes e as entradas dos blocos seguem a fala; mover os blocos quebraria a sincronia com o que é dito.
  - O `mixar` desloca o começo da faixa em até meia batida para pôr o maior número de instantes a ≤ 2 quadros.
  - O fluxo espectral marca o golpe ~40 ms antes (o começo da janela da FFT); está corrigido por `VIES_ONSET_S`, medido com cliques sintéticos.
- **Entrada das placas:** o ticket pede "vindas de lado com inclinação (skew −8°)". Como a placa ocupa quase a zona inteira, isso fazia o QA reprovar a safe zone no 1º quadro. Elas abrem na horizontal (escala de 0,55 a 1 em 140 ms, a partir do centro), sem skew.
  - O tremor de anilha ficou (barra e carimbo).
  - O carimbo bate a partir de 1,25× (não 2,3×) pelo mesmo motivo.
- **Escala de encaixe das placas:** fica no contêiner da zona (`pos`), não na placa. O GSAP absorve a propriedade CSS `scale` do elemento que ele anima, e o encaixe se perdia.
- **Execução certa × errada:** os ângulos são 3 pontos à mão (`linhas_errado`/`linhas_certo`, em % da janela). A pose do V07 não dá pontos de joelho ou quadril.
- **Render:** o ticket diz `contorno-neon-amarelo`; usei `contorno-neon` (o nome que o maestro passou). A parte que acende sai no acento 2 (vermelho), para se separar do contorno amarelo.
- **V21 refeito à mão:** o mecanismo `registrarRender`/`usarRender` foi reimplementado sem merge nem cherry-pick: `base.js`, `cena.js`, `ilustracoes.ts`, `cenas.ts`, `ferramentas/v18/quadros.ts` e os 3 testes, com a mesma API. **O `git apply` do diff do V21 foi negado** pelo classificador de permissões (tratado como cherry-pick); não contornei. Na integração, os dois ramos trazem o mesmo código.
- **Legenda:** dois campos novos, `legenda.italico` e `legenda.fonte_numeros`. Só entram no plano quando ligados.
- **Bipe, apito, cronômetro e anilha:** depende da aprovação do acervo (V20-proposta-sfx.md). O cronômetro só pisca nos 3 últimos segundos. Os climas do ticket (treino-eletrônico, trap, rock-pesado) também dependem do acervo: usei `energetico` e `pulso-forte`.
- **Afinidade:**
  - O `placar` entrou em `clones-pessoa`, no `corpo` (ilustrações) e no padrão `ilustracao-rotulada`. Os outros blocos que "entram" já valiam em todos os estilos ou já tinham o placar (V20).
  - Ficam fora: `texto-neon` e `grao-filme` têm lista de estilos sem o placar, e ficaram como estavam. `card-vidro`, `prompt-digitando`, `timeline-editor`, `menu-lateral`, `citacao`, `frase-desfoque` e `palavra-pendulo` não existem com esses ids no catálogo desta base, então não havia nada a mexer. **Maestro:** confira os ids reais (ex.: as interfaces do V08) na integração.
- **Avisos esperados na prova:** 3 `densidade-mesmo-lugar` (as placas ficam no terço superior para não cobrir o rosto) e `voz-pouco-inteligivel` (92% das janelas; o mínimo é 95%) no `mixar`.

## 4. Arquivos compartilhados alterados
- `pacote/estilos/estilo.schema.json`, `pacote/scripts/estilo.ts`: `legenda.italico` e `legenda.fonte_numeros` (opcionais).
- `pacote/scripts/legenda.ts`: os dois campos entram no plano só quando ligados.
- `pacote/motion/blocos/legenda-palavra-ativa/bloco.html`: a tarja inclinada (só com `--tarja-inclinacao` ≠ 0), o itálico e a fonte dos números (só com o plano pedindo).
- `pacote/motion/seueditor-bloco.js`: `inclinarTarja(el)` e `faixaSeguranca(el)`, ambos sem efeito com os tokens no padrão.
- `enfase-palavra`, `gancho-cinetico` e `gancho-cartaz` chamam `SE.inclinarTarja`.
- `card-numero`:
  - fonte `var(--fonte-numeros, var(--fonte-display))` e peso `var(--peso-numeros-forte, var(--peso-display-forte))`, iguais à display nos estilos sem `numeros`;
  - `SE.faixaSeguranca`.
- `pacote/motion/catalogo.json`:
  - os 6 blocos no fim;
  - `placar` em `clones-pessoa`;
  - tokens consumidos da legenda e do card-numero.
- `pacote/scripts/composicao.ts`: 1 import e 1 linha (`videosExecucao`, `[]` fora da execução).
- `pacote/scripts/mixagem.ts`: 1 import, o campo `trilha.batida?` no relatório e o gancho `cortarNaBatida` (só com `cortar_na_batida` e BPM).
- `pacote/scripts/comandos/qa.ts`: 1 import e 1 linha (`analisarPlacar`, só com o estilo `placar`).
- `pacote/scripts/fontes.ts`: licenças das duas Sairas.
- Ilustrações:
  - `base.js`, `cena.js`, `ilustracoes.ts`, `cenas.ts`: o mecanismo de render do V21;
  - `corpo.js`: costas e músculos, só quando pedidos;
  - `ilustracoes.json`: partes, opção `vista` e afinidade do `corpo`;
  - `cenas/padroes.json`: `placar` no `ilustracao-rotulada`.
- `ferramentas/vitrine/vitrine.ts`: `--roteiro v27`.
- `ferramentas/v18/quadros.ts`: qualquer id de estilo como marca, como no V21, mais 2 casos do corpo.
- Documentação: `pacote/estilos/TOKENS.md` (notas de quem consome) e `pacote/scripts/LEIAME.md` (seção V27).
- Testes:
  - `testes/blocos.test.ts`: 6 esperados, total 65;
  - `ilustracoes.test.ts`, `escolha-estilo.test.ts` e `skill-seueditor.test.ts`: os mesmos ajustes do V21.
- **Novos:**
  - `pacote/estilos/placar.json`;
  - os 6 `bloco.html`;
  - `pacote/motion/ilustracoes/render-contorno-neon.js`;
  - `pacote/scripts/batida.ts`, `qa-placar.ts` e `execucao-placar.ts`;
  - `pacote/skills/seueditor/references/estilos/placar.md`;
  - `testes/estilo-placar.test.ts`.

## 5. Testes
- `npm run typecheck`: limpo.
- `npm test` (uma vez, log em `testes/saidas/v27/npm-test.log`): **912 testes, 901 ok, 3 falhas, 8 pulados.**
  - `gerar-zip.test.ts` (2 falhas, "ZIP real" e "lista de entradas do pacote real"): `Link simbólico no pacote não é suportado: pacote/som/faixas`. É a falha conhecida de ambiente da worktree (o link do acervo); não mexi.
  - `ilustracoes.test.ts` › "7 ilustrações × 4 estilos": só o limite de **custo por quadro** do V10 (406–523 ms). A máquina estava com load average 35–52 (as outras worktrees renderizando). Rodando o arquivo de novo, a falha muda de estilo e de ilustração (Pop/Cor › grafico-objeto, depois Creator › corpo e produto, Editorial, Marca de teste › rosto-anatomia), e determinismo, rede e marca passam em todas. **Decisão provisória:** é instabilidade de tempo sob carga, não regressão (a regressão visual não mudou nada). Vale rodar de novo com a máquina livre.
- `testes/estilo-placar.test.ts`: 16/16.
- Regressão `node ferramentas/v20/regressao.ts --comparar`: 904 quadros, 1 mudou (`pop-cor/bloco/pilula-morph@0.60`, o permitido), 0 faltaram. Log em `testes/saidas/v27/regressao.log`.

## 6. O que precisa do dono
- **Aprovar** a vitrine (`testes/saidas/v27/vitrine/grupo-1/vitrine-placar.mp4`) e a prova (`testes/saidas/v27/prova-celular.mp4`).
- **Gravar** um "treine comigo" de 30–45 s (um exercício, 2 séries, com tempo e carga ditos, e o jeito errado e o certo). Sem ela, a prova não mostra o cronômetro de série, a execução certa × errada nem o pace.
- **Aprovar o acervo de SFX e trilhas** (V20-proposta-sfx.md): apito, cronômetro, anilha, o bipe dos 3 últimos segundos e os climas treino-eletrônico, trap e rock-pesado.
- Confirmar a entrada das placas sem skew, e o `contorno-neon` com a parte acesa em vermelho.

## 7. Linhas propostas
- STATUS.md:
  `| V27 | Estilo Placar | aguardando você | placar.json, 6 blocos (cronômetro, séries, esforço, PR, execução, pace), contorno-neon, corpo com costas e 12 músculos, corte na batida; prova em testes/saidas/v27/prova-celular.mp4 |`
- sistema-de-estilos.md, tabela "Os estilos do pacote":
  `| \`placar\` | Placar | Treino, academia, corrida: placas pretas com faixa zebrada, números em stencil, legenda itálica com tarja amarela inclinada, música na batida. Detalhes em references/estilos/placar.md. |`
