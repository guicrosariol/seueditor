# V25 — Estilo Pregão (finanças): entrega

## 1. Resumo
Estilo `pregao` (telão da bolsa: preto, âmbar de LED, números em Doto de matriz de pontos) com 6 blocos exclusivos (`letreiro-led`, `faixa-cotacoes`, `candle-grafico`, `juros-compostos`, `placa-partida`, `extrato`), o render `led` das ilustrações do V18 e a ilustração nova `termometro-mercado`. A legenda ganhou o modo mercado: números em Doto âmbar, setas ▲/▼ nas palavras de alta e queda e as palavras futuras em LED apagado. As contas da tela são feitas de verdade em `scripts/mercado.ts` e o bloco roda a mesma conta, conferida em teste. A faixa de cotações nunca mostra número fora da fala ou do plano: o `compor` limpa e o QA confere. O QA ganhou a regra `fonte-minima-familia` (Doto ≥ 64 px). As regras de nicho seguem a CVM (recomendação e promessa).

## 2. Critérios de aceite
- [x] **`pregao.json` valida; fontes OFL (Doto inclusive); render sem rede; Doto ≥ 64 px com QA de fonte mínima por família.**
  - `seueditor estilo validar pregao`: ok, sem problemas.
  - `estilo fontes pregao`: Chivo, Chivo Mono e Doto vêm do Google Fonts com licença OFL-1.1, registrada em `LICENCAS_CONHECIDAS`.
  - O render da prova roda com a rede cortada, porque a medição do QA usa `--host-resolver-rules`.
  - `tokens.fontes.numeros.min_px: 64` alimenta a regra nova `fonte-minima-familia` (`pacote/scripts/qa-fontes.ts`, medição em `qa-medicao.ts`).
  - Na prova, o QA dá "Doto ≥ 64 px" ok (`testes/saidas/v25/log-qa1.json`). Testes em `testes/estilo-pregao.test.ts`: casos sintéticos e, no Chrome, o menor tamanho de Doto ≥ 64 em juros, extrato e faixa.
- [x] **Os 6 exclusivos são deterministas; `juros-compostos` bate com a planilha em 5 casos.**
  - Determinismo: no Chrome, cada bloco é montado duas vezes e o retrato fica idêntico em 8 instantes (inclui o canvas do letreiro). `blocos.test.ts` também barra Math.random e Date.now.
  - Juros: 5 casos contra =VF da planilha, com valores fixos no teste: 99.931,93, 1.762,34, 60.000, 1.257.452,77 e 8.413,36. A conferência é feita ano a ano pela fórmula fechada, e o trecho `@calculo` do bloco devolve exatamente a mesma curva que `mercado.ts`.
  - No Chrome, com o exemplo do bloco, a tela mostra "R$ 99.932" e "JUROS SOBRE JUROS R$ 39.932" (teste). Juros, extrato e velas aparecem na vitrine com parâmetros de exemplo, não na prova.
  - **Ajuste do maestro:** juros e extrato também só usam números da fala. O `compor` avisa `numero-sem-fonte` e o QA reprova (falha) o `juros-compostos` com aporte, taxa ou prazo que não foram ditos, e o `extrato` com lançamento ou saldo inicial que não foi dito. O resultado da conta é derivado e não precisa estar na fala. Há teste.
- [x] **A `faixa-cotacoes` nunca mostra número fora da fala ou do plano.**
  - O `compor` tira o valor e emite o aviso `cotacao-sem-fonte`. O QA `faixa-cotacoes-numero` confere os valores montados no index (`data-variable-values`).
  - Testes: casos fixos, 40 faixas aleatórias e a leitura do item idêntica no bloco e em `mercado.ts`.
  - A limpeza é testada ("VALOR ▲ 99" vira "VALOR ▲"). Na prova, a faixa leva só palavras e números da fala: METROS ▼ 42, PAREDE ▼, COZINHA ▲, SALA ▲.
- [x] **Regras de nicho disparam com "compre PETR4" e "renda garantida".** Disparam `recomendacao` e `promessa` (teste "regras de nicho (CVM)"). Uma fala explicativa não dispara nada.
- [~] **Prova: "quanto rende R$ 500 por mês em 10 anos" com juros, faixa, letreiro e extrato, QA final sem falhas, `testes/saidas/v25/prova-celular.mp4`.** Juros e extrato ficam de fora, porque a fala do corpus não tem os números deles: só entram quando o dono gravar o roteiro de finanças.
  - Feita com vídeo do corpus (`IMG_8416.MOV`, reforma de apartamento). Falta a gravação do dono com o roteiro de finanças.
  - Plano: `testes/saidas/v25/se/projetos/2026-12-08-prova-pregao/decupagem.json`. Só números e rótulos ditos no trecho:
    - letreiro "DE 42 PARA 30 M2" e "LUZ NATURAL";
    - faixa de cotações;
    - card-numero com 42 M² e com 68 ("mil reais, a obra em 45 dias");
    - placa "TRÊS DECISÕES", lista das 3 decisões e decodifica "A PAREDE" e "CONTÍNUO";
    - aviso CVM.
  - QA de composição aprovado (`log-qa1.json`). QA final em `log-qa-final.json`. Folha de quadros: `testes/saidas/v25/quadros/folha.png`.
  - Achado: o `numero-gigante` com tarja reprova o `texto-na-borda`, porque a fita de dígitos que rola entra na medida do texto (folga de −3136 px). Na prova usei o `card-numero`. Fica para um ajuste no bloco ou na medida.
  - Achado: o `card-numero` com Doto e um texto longo ("68 MIL") saiu maior que o card no render, embora coubesse na página do QA. Suspeita: o `SE.caber` mede com o bloco ainda escondido (ou antes da fonte carregar) e o ajuste adiado não chega a valer. Na prova, o número ficou curto (68). Vale olhar no `caber` compartilhado.
- [ ] **O dono aprova a vitrine e a prova.** Depende do dono.
  - Vitrines: `testes/saidas/v25/vitrine-blocos/` (roteiro v25) e `testes/saidas/v25/vitrine/` (roteiro v20).
  - Ilustrações LED: `testes/saidas/v25/ilustracoes/` (pregão × pop-cor).

## 3. Decisões provisórias e desvios
- **Climas da trilha:** `tenso`, `minimal-tech` e `lo-fi`, porque `eletronico-tenso`, `noticiario` e `lo-fi-urbano` não existem no acervo. Depende da aprovação do acervo (V20-proposta-sfx.md).
- **SFX:** as famílias `sino-pregao` e `ticker` não existem; a regra "sino ≤ 2 por vídeo" está só na referência. Depende da aprovação do acervo (V20-proposta-sfx.md).
- **Cor do LED apagado:** `#2A2116`, em `tokens.cores.led_apagado`. A legenda usa a cor via `legenda.progressiva.cor_futura` (campo novo). O `texto_suave` fica `#7A7A7A` para os rótulos.
- **Juros compostos:** taxa mensal equivalente `(1+a)^(1/12)−1` e aporte no fim do mês, igual a `=VF(taxa_mensal; meses; -aporte; -inicial)`.
- **Números permitidos na faixa:** a faixa aceita número da fala (algarismos, "mil"/"mi", por extenso) ou de outro bloco do plano.
- **Prova com layout tela-cheia:** a prova usa `layout.padrao: tela-cheia`. O `dividida-grafico-em-cima` do estilo derrubava os punch-ins e não chegava à densidade intensa num vídeo de 34 s. O layout do estilo aparece na vitrine.
- **Credenciais:** `CONSELHOS` aceita CNPI, CFP, CEA e ANCORD. A CPA-20 não cabe no campo `conselho` (a sigla tem algarismo) e vai em `especialidade`, como diz a referência.
- **Fora do Pregão, mas sem `estilos` explícito no catálogo:** `palavra-pendulo` e os blocos de rabisco (`circulo-desenhado`, `seta-desenhada`, `sublinhado-desenhado`, `moldura-tracejada`). Não mexi neles; fica para o maestro decidir se ganham uma lista. `palavra-riscada` entra no Pregão pelo ticket. `scanlines` e `hud-rastreamento` já listavam o Pregão (V20).

## 4. Arquivos compartilhados alterados
- `pacote/estilos/estilo.schema.json`, `pacote/scripts/estilo.ts`: campos opcionais `fonte.min_px`, `legenda.numeros_destaque`, `legenda.setas_mercado` e `legenda.progressiva.cor_futura`. `refCor` passou a ser exportado.
- `pacote/scripts/legenda.ts`: `PlanoMercado` (`mercado` na config e no plano, só quando o estilo liga) e `seta` por palavra.
- `pacote/motion/blocos/legenda-palavra-ativa/bloco.html`: modo `.mercado`, com números em Doto ≥ 64 px, setas que acendem e palavra fantasma em LED apagado. Só age com `plano.mercado`.
- `pacote/motion/catalogo.json`: 6 blocos no fim, e os tokens `--fonte-numeros` e `--peso-numeros-forte` em legenda, card-numero, numero-gigante e numero-pontos.
- `card-numero`, `numero-gigante`, `numero-pontos`, `cenas/comparacao-numeros.html`: `var(--fonte-numeros, var(--fonte-display…))`, sem mudança nos outros estilos (regressão).
- `pacote/scripts/fontes.ts`: Chivo, Chivo Mono e Doto entram em `LICENCAS_CONHECIDAS` (OFL-1.1).
- `pacote/motion/ilustracoes/cena.js`: 2 linhas que aplicam `B.renders[B.render]` (paleta e aplicar).
- `pacote/scripts/ilustracoes.ts`: cola `render-<modo>.js` junto com `B.render`.
- `pacote/scripts/cenas.ts`: passa o `tokens.ilustracoes.render` do estilo para a ilustração.
- `pacote/motion/ilustracoes/ilustracoes.json`: o Pregão entra em `grafico-objeto` e há a entrada `termometro-mercado`.
- `pacote/scripts/composicao.ts`: chamadas a `limparCotacoes` e `avisosNumerosForaDaFala` (arquivo novo `mercado.ts`).
- `pacote/scripts/comandos/qa.ts`: chamadas a `analisarFonteMinima`, `analisarCotacoes` e `analisarNumerosDaFala`.
- `pacote/scripts/qa-medicao.ts`: medição opcional de fonte por família (`fontesMinimas`). **Correção:** `montarPaginaQa` passou a usar um replacer por função, porque um `$'` no código de bloco (o `'$'` do letreiro) quebrava a página do QA.
- `pacote/scripts/qa.ts`: campo opcional `MedicaoVisual.fontes`.
- `pacote/scripts/perfil.ts`: CNPI, CFP, CEA e ANCORD em `CONSELHOS`.
- `testes/blocos.test.ts`: 6 entradas em `ESPERADOS`; a contagem vai de 59 para 65. Vai conflitar com os outros estilos: some as contagens no merge.
- `ferramentas/vitrine/vitrine.ts`: `--roteiro v25`. `ferramentas/v18/quadros.ts`: casos do termômetro e `--estilos`.

Novos: `pregao.json`, os 6 blocos, `render-led.js`, `termometro-mercado.js`, `scripts/mercado.ts`, `scripts/qa-fontes.ts`, `references/estilos/pregao.md`, `testes/estilo-pregao.test.ts`.

## 5. Testes
- `testes/estilo-pregao.test.ts`: 26 testes, todos passam (inclui a parte no Chrome).
- `testes/blocos.test.ts`: 20 passam e 2 são pulados, como antes.
- `npm run typecheck`: sem erros.
- `npm test` completo, rodado uma vez (`testes/saidas/v25/log-npm-test.txt`): 922 testes, 908 passam, 8 pulados e 6 falham. Destes:
  - 4 vinham de contagens fixas que o V25 muda. Corrigi e rodei os arquivos sozinhos, e passam:
    - `escolha-estilo.test.ts`: o teste esperava exatamente 4 estilos; agora exige ≥ 4, com os 4 do V20 presentes.
    - `ilustracoes.test.ts`: as 7 do V18 continuam exigidas, e as de nicho somam a elas.
    - `skill-seueditor.test.ts` (3 testes): ele lia `references/` sem descer às pastas; agora lê também `references/estilos/*.md`.
  - 2 são do ambiente: em `gerar-zip.test.ts`, `pacote/som/faixas` é um link simbólico da worktree (BRIEF) e o gerador de ZIP recusa links. Não falham fora da worktree.
  - Rodado sozinho com a máquina carregada, `ilustracoes.test.ts` acusou um limite de tempo (`corpo`, 403 ms por quadro, Pop/Cor). É um teste de tempo e passou no `npm test` completo.
- Os arquivos de teste compartilhados alterados por isso: `testes/escolha-estilo.test.ts`, `testes/ilustracoes.test.ts` e `testes/skill-seueditor.test.ts`. Os outros estilos de nicho vão precisar da mesma mudança.
- Regressão (`node ferramentas/v20/regressao.ts --comparar`): 904 quadros, só `pop-cor/bloco/pilula-morph@0.60` mudou (o instável conhecido).

## 6. O que precisa do dono
- Validar `regras_conteudo` (CVM, Resolução nº 20/2021) e o aviso padrão com um profissional certificado (CNPI/CFP).
- Gravar a prova "quanto rende R$ 500 por mês em 10 anos" (a prova atual usa vídeo do corpus).
- Aprovar a vitrine, as ilustrações LED e a prova.
- Acervo de som: `sino-pregao`, `ticker` e os climas `eletronico-tenso`, `noticiario` e `lo-fi-urbano` dependem da aprovação do acervo (V20-proposta-sfx.md).

## 7. Linhas propostas
STATUS.md (Notas):
`Finanças: LED âmbar (Doto ≥ 64 px com QA de fonte mínima), 6 exclusivos (letreiro, faixa de cotações sem número inventado, velas, juros compostos calculados e testados contra =VF, placa de partida, extrato), legenda com números em Doto e setas ▲/▼, render "led" e termômetro do mercado; regras CVM. Prova com vídeo do corpus; falta a gravação do dono.`

sistema-de-estilos.md, tabela "Os estilos do pacote":
`| \`pregao\` | telão da bolsa: fundo preto, números em matriz de pontos de LED âmbar (Doto), legenda em faixa preta com as palavras futuras em LED apagado e setas ▲/▼ verdes e vermelhas, faixa de cotações, velas, juros compostos calculados, extrato, cortes secos e ritmo de notícia, aviso da CVM | finanças pessoais, investimentos, economia, notícias do mercado, cripto, renda fixa, aposentadoria, dívidas; tom urgente e informado (finanças leves para iniciantes: Pop/Cor) |`
