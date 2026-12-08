# V22 — Estilo Diário de Cinema: entrega

## 1. Resumo
O estilo `diario-de-cinema` está pronto. A legenda é `composicao` branca: a palavra acende de 45% para 100% e a frase inteira sai num fade de 120 ms. Os papéis usam Nunito (ligação, normal e chave), Great Vibes com brilho lilás (emoção) e Barlow Condensed caixa alta (virada).

A **âncora pode mudar por trecho**: peito, arco sobre a cabeça, `cenario` (a frase projetada num plano pelos 4 cantos) e topo. O V20 tinha deixado esses campos só no contrato; agora também têm efeito:
- **`arco[]`**: escolhe os looks (frio nos baixos, quente leve na virada) e mexe na trilha (desce 4 dB nos baixos e o drop fica alinhado à virada).
- **`extras[].manter_ambiencia_db`**: põe o som original do B-roll, filtrado, por baixo da voz.
- **`punch_in.modo: "deriva"`**: zoom lento contínuo na entrevista e em cada B-roll.

Também entraram:
- 4 blocos exclusivos;
- a lista de B-roll de história por frase no `tomadas`;
- as regras de QA do estilo;
- a reference `references/estilos/diario-de-cinema.md`.

A prova de ponta a ponta usa o IMG_8467 do corpus com 5 B-rolls recortados de outros vídeos do corpus. **Falta a gravação do dono** (entrevista em luz baixa e B-roll de história). O QA final passou sem falhas.

## Rodada de ajustes da prova (pedido do maestro)
1. **B-rolls.** Saíram os 5 recortes de outros vídeos: meio rosto no canto, roupão, a camiseta branca no meio do vídeo de camiseta cinza. Ficaram **2 B-rolls de detalhe recortados do próprio IMG_8467**, sem rosto:
   - teto com a luminária (9,6–11,5 s, com as palavras na parede);
   - mãos gesticulando (14,6–16,6 s).
   - O corpus não tem nenhum plano de quarto vazio, porta, cadeira ou plano aberto sem a pessoa. **Falta o B-roll do dono.**
   - Para manter o ritmo sem os B-rolls, entraram:
     - `vinheta` no trecho baixo (18,5–21,5 s);
     - `palavras-na-parede` no teto acima da cabeça ("ela vai substituir / A PARTE CHATA");
     - `texto-no-plano` no teto ("a cara no vídeo continua sendo SUAS").
2. **Palavras pequenas.**
   - `palavras-na-parede`:
     - as palavras ficam numa coluna de até 640 px no meio da região, em vez de espalhadas pelo quadro;
     - têm halo escuro;
     - nunca ficam abaixo de **44 px**.
     - Se não cabem, o bloco fica em 44 px e avisa `palavras-na-parede-apertada` no QA (aviso de fallback do bloco). O aviso só sai depois que as fontes carregam.
   - `texto-no-plano`: as palavras de ligação passaram de 0,32 em para 0,44 em e as normais de 0,5 em para 0,56 em, com o mesmo halo.
   - **Ainda pequeno:** no celular, as palavras soltas a 44 px e as de ligação projetadas no teto continuam discretas no fundo claro. Subir o mínimo (por exemplo, 56 px) é decisão do dono.
3. **Close-ups da boca.** Não vinham da deriva: eram o B-roll de mãos recortado alto demais, que pegava o queixo e a boca. O novo recorte começa abaixo do queixo.
   - A deriva já parava na escala do punch-in do estilo (1,04).
   - Teste novo: a deriva nunca passa de `punch_in.escala` (≤ 1,04), nem num plano de 600 s.

**Nova prova:** `testes/saidas/v22/prova-celular.mp4` (render v2, normal, 120 s).
- QA `--final`: aprovado, 34 ok, **0 falhas**, 3 avisos de densidade (`parado` 3,9–9,6 s, `poluido` e `mesmo-lugar` no início).
- Folha: `testes/saidas/v22/prova-folha.png`.
- Testes: `estilo-diario-de-cinema` 25/25, `blocos` + `blocos-rastreamento` 32/32, `contrato-v20` + `densidade` ok, typecheck ok.

## 2. Critérios de aceite
- [x] **`diario-de-cinema.json` valida; fontes OFL; render sem rede.**
  - `estilo validar diario-de-cinema` dá `valido: true`.
  - Nunito, Great Vibes e Barlow Condensed estão em `LICENCAS_CONHECIDAS` como `OFL-1.1`, baixadas pelo `estilo fontes`. O render usa o cache local.
  - Teste: `testes/estilo-diario-de-cinema.test.ts` › diario-de-cinema.json.
- [x] **Os 4 blocos exclusivos são deterministas.** São `texto-no-plano`, `texto-em-arco`, `palavras-na-parede` e `cartela-capitulo`.
  - Só usam timelines GSAP pausadas, sem rede.
  - Passam o contrato do `blocos.test` (SFX no quadro, max_chars, tokens, safe area) e o teste com rastreamento.
  - `texto-no-plano` usa a homografia fixa do `SE.planoCenario` (`matrix3d`, cantos constantes). Por isso não desliza num plano parado (prova: teto do IMG_8467, 0,1–3,9 s).
- [x] **Vitrine:** `testes/saidas/v22/vitrine.mp4` (rascunho), folha `testes/saidas/v22/vitrine-folha.png`.
  - Roteiro `--roteiro v22`: a mesma frase ("a jornada é longa mas vale muito", com chave, emoção e virada) nas 4 âncoras (peito, arco, cenário no teto, topo), depois os 4 blocos.
  - 3 rodadas olhando os quadros:
    - `texto-em-arco` não aparecia, porque as palavras iam para a raiz do bloco; agora vão para um filho.
    - Os papéis valiam só na 1ª cena (agora há um `inicio` por cena).
    - Os cantos do cenário estavam rasos demais para mostrar a perspectiva.
- [x] **`tomadas` gera a lista de B-roll** para o roteiro de teste: `testes/saidas/v22/tomadas.txt` (10 frases → 10 planos de história, 3–5 s, enquadramento, o último aberto).
- [~] **Prova:** `testes/saidas/v22/prova-celular.mp4`, 29,2 s, render normal (v1, 62 s).
  - Pipeline completo pela CLI: receber, normalizar, transcrever, cortes (com 1 retake marcado à mão), rastrear, extras, plano, compor, mixar, compor, qa, renderizar.
  - **QA `--final`: aprovado, 34 ok, 0 falhas, 4 avisos de densidade** (veja a seção 3). O item `diario-de-cinema` deu ok.
  - Arquivos: `prova-qa-final.json`, `prova-decupagem.json`, `prova-folha.png`; comparação em `testes/saidas/v22/comparacao.md`.
  - **Não é a prova pedida:** o dono não gravou o roteiro de jornada com 6–10 B-rolls. Os 5 B-rolls (`testes/saidas/v22/broll/`) são recortes de IMG_8466, IMG_8415, IMG_8465 e IMG_8416.
- [ ] **O dono aprova a vitrine e a prova.**

## 3. Decisões provisórias e desvios
- **Prova com vídeo do corpus.** Faltam a gravação do dono e o B-roll de história.
  - O corpus é um quarto claro, então não dá para ver o "luz baixa / cor da imagem" do R7.
  - A ambiência dos B-rolls é a fala da pessoa nos vídeos de origem (a −28 dB da voz), não som de ambiente.
- **Decisão provisória: contorno de 3 px na legenda.** O ticket pedia "sem contorno", mas sem ele a legenda reprovava `contraste-legenda` em todas as frases (1,6–1,8:1 no quarto claro e na camiseta). É a mesma saída do V21. Num estúdio escuro o contorno quase não aparece.
- **Decisão provisória: na densidade, B-rolls diferentes não são repetição.** Isso vale quando o estilo tem `gravacao.broll_por_frase`. Cada arquivo de B-roll em tela cheia é um recurso próprio (`extra:tela_cheia:<arquivo>`); sem isso, um B-roll por frase reprovava `densidade-repeticao`. Os outros estilos não mudam (teste no `estilo-diario-de-cinema.test.ts`).
- **Avisos que ficaram na prova:**
  - 2 `densidade-mesmo-lugar` e 1 `densidade-poluido`: B-rolls em tela cheia seguidos, e as palavras na parede sobre o B-roll, que é o próprio recurso do estilo.
  - 1 `densidade-parado` (3,9–9,6 s): a legenda no cenário não conta como evento.
- **Climas da trilha:** `emocional`, `inspirador`, `calmo`. Os do ticket (`piano-cinematico`, `ambiente-emocional`, `pos-rock`) não estão no acervo: **depende da aprovação do acervo (V20-proposta-sfx.md)**. Os SFX usam as famílias existentes (`whoosh-longo`, `impacto-grave`, `tick-sutil`).
- **"Atrás do microfone"** (a palavra-chave atrás do objeto com máscara) **não foi feito**. A composição fica sempre na frente.
- **`palavras-na-parede`:** a região vazia é um retângulo em % marcado pelo agente numa folha de quadros. Não é medida pela máscara, como o ticket descreve.
- **Fade da frase:** campo novo `legenda.saida_ms` (0–600) no estilo, que só liga quando o estilo traz o campo.
- **Looks no B-roll:** o B-roll em tela cheia só ganha o look do trecho quando o plano tem `arco`. Sem `arco`, nada muda.
- **Arco → looks:** o baixo mais longo e o último alto entram primeiro, dentro do teto do V11. O que não cabe sai com o aviso `arco-looks-teto`. O arco nunca cobre um look escrito no plano.
- **Arco → trilha:** −4 dB nos baixos, com rampas de 0,6 s. A âncora `virada` (peso 2,5) alinha o drop da faixa. Na prova, o drop ficou em 21,45 s.
- **Ambiência:** passa-alta de 150 Hz, passa-baixa de 6 kHz e rampas de 80 ms. O som vem do arquivo original recebido, porque o B-roll normalizado sai mudo pelo D16. Sem som, o aviso é `ambiencia-muda`.
- **Vitrine, âncora peito:** com o rosto baixo do corpus, o planejador sobe a frase para o alto. Fica igual à do topo, sem correção limpa.
- **Não usei o `brilho` da emoção do V21** (está em outra branch). O brilho vem de `tipografia.brilho_destaque` do V20.
- **Blocos "fora" sem `estilos`:** o ticket põe fora do estilo `card-numero`, `card-app`, `card-vidro`, `lista-progressiva`, `flash-transicao` e `rotulo-pilula`. Esses blocos não têm lista de `estilos` (valem para todos) e não mexi neles. **O maestro decide.**
- **Prova, transcrição:**
  - O whisper juntou um retake ("A ideia é a cara" / "a ideia e a cara no vídeo"). Marquei o corte da 1ª tentativa pela re-transcrição. A legenda mostra "a cara no vídeo continua sendo suas" porque o whisper não transcreveu "a ideia e".
  - O `transcricao realinhar` empilhou "Fica com cara de robô. Mentira." no mesmo instante (7,6 s); a re-transcrição não ouve essas palavras.
  - Os dois problemas são do transcritor e não são do V22.
- **Corrigido no bloco compartilhado:** o `arquear` da `legenda-palavra-ativa` (âncora arco-cabeca) media a posição da palavra pela caixa do texto e não pela linha. Uma linha curta subia até o rosto. A regressão não mudou.

## 4. Arquivos compartilhados alterados
- `pacote/estilos/estilo.schema.json`: `gravacao.broll_por_frase` (booleano) e `legenda.saida_ms` (0–600).
- `pacote/scripts/estilo.ts`: os dois campos nos tipos.
- `pacote/scripts/fontes.ts`: Nunito, Great Vibes e Barlow Condensed (OFL-1.1) em `LICENCAS_CONHECIDAS`.
- `pacote/scripts/legenda.ts`:
  - `trechosAncora` e `saidaMs` na configuração.
  - `ancora`, `cantos` e `saidaMs` no plano da frase.
  - A borda de um trecho quebra a frase. Linha de base do `cenario` pelos cantos.
  - Tudo só age com o campo presente.
- `pacote/motion/blocos/legenda-palavra-ativa/bloco.html`:
  - Âncora por frase.
  - `cenario` projetado com `SE.planoCenario`.
  - Fade de saída quando há `saidaMs`.
  - Correção do `arquear` (1 linha).
- `pacote/scripts/decupagem.ts`:
  - `legenda.trechos` validado (cenário com 4 cantos convexos, sem sobreposição).
  - `arco` vira looks (`arco-looks-teto`).
  - **Saíram os 2 avisos `recurso-ainda-sem-efeito`** (arco e ambiência).
- `pacote/motion/decupagem.schema.json`: `legenda.trechos`; descrições de `arco` e `manter_ambiencia_db`.
- `pacote/scripts/composicao.ts`:
  - Deriva na câmera e nos B-rolls.
  - Look do trecho sobre o B-roll quando há `arco`.
  - `trechosAncora` na legenda.
  - `brollPorFrase` na densidade.
- `pacote/scripts/mixagem.ts`:
  - Âncora `virada`.
  - Ganho do arco na envoltória.
  - Ambiência do B-roll, com o campo `ambiencia` no relatório.
- `pacote/scripts/densidade.ts`: opção `brollPorFrase` em `eventosDensidade` (chave por arquivo de B-roll).
- `pacote/scripts/comandos/qa.ts`:
  - Chama `analisarDiarioDeCinema` quando o estilo é este.
  - Passa `brollPorFrase` para a densidade.
- `pacote/scripts/comandos/densidade.ts`: passa `brollPorFrase`.
- `pacote/scripts/comandos/tomadas.ts`: tabela de B-roll por frase quando o estilo tem `broll_por_frase`.
- `pacote/motion/catalogo.json`: 4 blocos novos **no fim**, com `estilos: ["diario-de-cinema"]`.
- `ferramentas/vitrine/vitrine.ts`: `--roteiro v22` (as 4 âncoras com a mesma frase e os 4 blocos).

Testes compartilhados ajustados:
- `testes/blocos.test.ts`: 4 blocos em `ESPERADOS` (59 → 63). **Conflita com o V21**, que também sobe a contagem.
- `testes/contrato-v20.test.ts`: o arco e a ambiência agora conferem que **não** há `recurso-ainda-sem-efeito` e que o arco gera `frio`/`quente`.
- `testes/escolha-estilo.test.ts`: o `BASE` são os 4 ids de antes (mesma mudança do V21).
- `testes/skill-seueditor.test.ts`: lê também `references/estilos/*.md` (mesma mudança do V21).

Arquivos novos:
- `pacote/estilos/diario-de-cinema.json`
- `pacote/motion/blocos/{texto-no-plano,texto-em-arco,palavras-na-parede,cartela-capitulo}/bloco.html`
- `pacote/scripts/{arco,deriva,ambiencia-broll,qa-diario-de-cinema,tomadas-broll}.ts`
- `pacote/skills/seueditor/references/estilos/diario-de-cinema.md`
- `testes/estilo-diario-de-cinema.test.ts`

## 5. Testes
- `testes/estilo-diario-de-cinema.test.ts`: 25/25 (após a rodada de ajustes).
- `npm run typecheck`: ok.
- `npm test`: 920 testes, 910 passam, 8 pulados, 2 falham (`testes/saidas/v22/logs/npm-test.log`).
  - `gerar-zip.test.ts` (2 testes): "Link simbólico no pacote não é suportado: pacote/som/faixas". É o link da worktree que o brief manda manter; igual no V21; não é do V22.
  - Uma 3ª falha na rodada completa foi de tempo: `ilustracoes.test.ts` › Dinâmico/Creator, "corpo: custo de 423 ms por quadro", com a máquina ocupada. Rodado sozinho logo depois: 23/23. O V22 não mexe em ilustrações.
- Regressão (`node ferramentas/v20/regressao.ts --comparar`, `testes/saidas/v22/regressao.log`): 880 quadros, 1 mudou (`pop-cor/bloco/pilula-morph@0.60`, o instável de antes), 0 faltaram. Sem regressão.

## 6. O que precisa do dono
- **Gravar** o roteiro de jornada (30–45 s) em luz baixa e os 6–10 B-rolls da lista do `tomadas` (`testes/saidas/v22/tomadas.txt`), para a prova definitiva.
- **Aprovar** a vitrine (`testes/saidas/v22/vitrine.mp4`) e a prova (`testes/saidas/v22/prova-celular.mp4`).
- **Acervo:** climas `piano-cinematico`, `ambiente-emocional`, `pos-rock`. Depende da aprovação do acervo (V20-proposta-sfx.md).
- **Decidir:**
  - se o estilo substitui de vez a família "Recorte cinemático" no banco de referências;
  - se os 6 blocos "fora" sem `estilos` (seção 3) ganham uma lista de estilos;
  - se o contorno de 3 px fica.

## 7. Linhas propostas
**STATUS.md (V22, Notas):**
Diário de Cinema feito; aguarda gravação e aprovação. Inclui:
- `diario-de-cinema.json`: Nunito, Great Vibes e Barlow Condensed (OFL). Legenda `composicao` branca que acende, com fade de 120 ms na saída.
- Âncora por trecho no plano (`legenda.trechos`: peito, arco-cabeca, `cenario` projetado pelos 4 cantos, topo).
- `arco[]` ligado: looks frio e quente dentro do teto; trilha −4 dB nos baixos e drop na virada.
- `manter_ambiencia_db` ligado: som original do B-roll filtrado na mixagem.
- `punch_in.modo: "deriva"`.
- 4 blocos: `texto-no-plano`, `texto-em-arco`, `palavras-na-parede`, `cartela-capitulo`.
- `tomadas` com B-roll de história por frase.
- QA `composicao-hierarquia`, `broll-meio-palavra` e `diario-sem-broll`.

Prova com vídeo do corpus e B-rolls recortados: QA final 0 falhas (`testes/saidas/v22/`). **Decisões provisórias:** contorno de 3 px; B-rolls diferentes não contam como repetição; climas do acervo atual; sem "atrás do microfone".

**Tabela "Os estilos do pacote" (`sistema-de-estilos.md`):**
`| `diario-de-cinema` | mini-documentário: entrevista com B-roll de história; cada frase vira uma composição tipográfica branca (chave enorme, emoção em caligrafia, virada condensada) que mora no cenário (peito, arco sobre a cabeça, teto ou mesa, parede); cor só da imagem, look pelo arco emocional | jornada pessoal, "um dia na vida", bastidores, motivação com história, mudança de carreira, vlog, viagem; tom íntimo e cinematográfico; pede B-roll (sem ele, avisa `diario-sem-broll`) |`
