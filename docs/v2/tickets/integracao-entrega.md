# Integração dos estilos de nicho (V21–V30) — entrega

Branch `v2/integracao`, a partir de `v2/base-estilos`. Nenhum push. As decisões abaixo foram tomadas sem o dono, sempre pela opção mais conservadora.

## Merges (`git merge --no-ff`, nesta ordem)

| Ordem | Estilo | Commit do merge |
|---|---|---|
| 1 | V21 Estúdio Noir | `d09cc88` |
| 2 | V23 Prontuário | `9ee4af2` |
| 3 | V24 Autos | `232dbd2` |
| 4 | V25 Pregão | `db42e9f` |
| 5 | V29 Lousa | `96b6084` |
| 6 | V22 Diário de Cinema | `fb45e13` |
| 7 | V26 Caderno de Receita | `2193a7b` |
| 8 | V27 Placar | `1a4e9d5` |
| 9 | V28 Planta Baixa (com a deriva unificada) | `16ad253` |
| 10 | V30 Sessão | `27cf391` |

Entre os merges:
- `587a768`: correções compartilhadas (a) e (b), depois do V27.
- `c60a574`: legenda do Caderno de Receita.

O commit final "Integração V21–V30" traz este documento.

## Como os conflitos foram resolvidos

Regra geral: quando os dois lados acrescentam algo, fica a união (campos, tokens, verificações, licenças, testes). Quando os dois lados mexem na mesma regra, fica uma única versão compartilhada.

- **`catalogo.json`**: merge de 3 vias por `id`, com 113 blocos. Os `tokens_consumidos` viram a união. Exemplos:
  - `legenda-palavra-ativa` consome `--cor-acento`, `--marca-texto`, `--fonte-numeros`, `--peso-numeros-forte`, `--cor-sucesso`, `--cor-alerta` e `--tarja-inclinacao`;
  - `punch-in-olhos` ganhou `--punch-in-modo`.
- **`ilustracoes.json`**: as afinidades de `estilos` viram a união, por exemplo:
  - `predio`, `produto` e `grafico-objeto` com noir e prontuário;
  - `grafico-objeto` com pregão;
  - `corpo` com prontuário e placar;
  - `predio`, `mapa` e `planta` com planta-baixa.

  As ilustrações novas de cada estilo foram acrescentadas no fim.
- **`estilo.ts` e `estilo.schema.json`**: a união dos campos novos:
  - `saida_ms`, `numeros_destaque`, `setas_mercado`, `cor_futura`;
  - `filete_lado` com `todo | esquerda | acima-abaixo`.
- **`legenda.ts`**: a configuração ganhou `marcaTexto`, `mercado`, `trechosAncora`, `saidaMs`, `italico` e `fonteNumeros`.
- **`mixagem.ts`**: uma única cadeia, nesta ordem:
  1. envoltória amostrada;
  2. arco (V22);
  3. envoltória;
  4. passa-alta do Noir;
  5. `som.respeitar_ambiente` (V26).
- **`composicao.ts`**:
  - o layout mantém `grampo`;
  - os looks mantêm o `proteger` do V26;
  - `ocupaAreaLivre` exclui `barra-progresso`, `folha-dos-autos` e `carimbo-prancha`;
  - o laço de plano-cenário cobre `texto-no-cenario`, `rotulo-bancada` e `cota`.
- **`qa.ts` e `comandos/qa.ts`**:
  - `semPessoa` aceita prancheta **ou** página de caderno;
  - o `qa` chama o analisador de cada estilo: Noir, Prontuário, Autos, Pregão, Lousa, Diário, Caderno, Placar e Planta Baixa.
- **`regras-nicho.ts`**: `assinatura-profissional`, `carimbo-medico` e `assinatura-oab` contam como assinatura.
- **`sfx-denso.ts`**: primeiro a lousa (`sfxLousa ?? def.sfx`), depois os extras do caderno, depois a ordenação.
- **`enfase-palavra`**: `SE.inclinarTarja` (V27) vem antes do marca-texto.
- **Ocultar a legenda**: três fontes, um só ponto em `blocosTextoDoPlano`:
  - `OCULTAM_LEGENDA` (V21) e `LEGENDA_OCULTA_POR_PADRAO` (V30, o `respire-comigo`) escondem a legenda por padrão;
  - o `legenda` do evento ("ocultar" do V26, ou "manter") sempre vence.
- **Sessão (V30)**:
  - `densidade` recebe `brollPorFrase` (V22) e `movimento` (V30). As batidas das etapas da planta (V28) e dos blocos do Sessão (`exercicio-passos`, `respire-comigo`) contam as duas.
  - O `qa` desconta as pausas preservadas (`pausasPreservadas`).
  - Na legenda, o papel `emocao` da caixa progressiva convive com o marca-texto (V24), o mercado (V25) e o itálico (V27). A classe `sem-caixa` e o filete `acima-abaixo` (V28) saem os dois.
  - `seueditor-bloco.js` ganhou `respiracao`, `respirar` e `formaOrganica`, ao lado do giz e da moldura da Lousa.
  - O catálogo tem 119 blocos e a vitrine tem `--roteiro v30`.
- **`render-aquarela.js` (V26 × V30)**: os dois trouxeram o mesmo modo, com desenhos diferentes. Ficou o do V26:
  - os testes do Caderno e do Sessão aceitam os dois (só conferem o registro e a colagem);
  - o do V26 já tinha a prova do Caderno;
  - o do V30 punha `mix-blend-mode: multiply` e `data-render`, que nenhum teste lê.
  - O Sessão herda a aquarela do Caderno: aguada um pouco mais clara que o acento, traço de caneta na cor do texto e grão de papel.
- **`fontes.ts`**: a união das licenças.
- **`TOKENS.md`**: as linhas da faixa de segurança (V27) e da moldura (V29) foram mantidas.
- **`ferramentas/vitrine/vitrine.ts`**: a escolha de roteiro virou o mapa `ROTEIROS`, com v04 … v29.
- **`ferramentas/v18/quadros.ts`**: aceita `--estilos` (ou `--marcas` com qualquer id) e usa `estiloDaMarca`.
- **Testes de ordem do catálogo**: o `slice(-N)` "blocos do estilo no fim" deixou de valer depois da união. Ele foi trocado por "contíguos depois de `assinatura-profissional`" nos testes de noir, prontuário, lousa, diário, caderno e placar.
- **Testes compartilhados**:
  - `blocos.test`: `ESPERADOS` é a união, com 113 blocos; `semPicos` ganhou `arco-desenhado` e `folha-dos-autos`;
  - `ilustracoes.test`: as 7 ilustrações do V18 têm os 4 estilos-base e as demais têm pelo menos 1 estilo;
  - `escolha-estilo`/`skill-seueditor`: ficaram as versões do V21;
  - `repeticao-contraste`: as listas são a união.

## Render de ilustração unificado

Cada estilo trouxe um jeito próprio de trocar o traço das ilustrações:
- V23 usava a variável `--ilustracao-render`;
- V29 usava `--ilustracoes-render`;
- V25 atribuía `B.render = "..."` e sobrescrevia a função.

Ficou um único mecanismo em `motion/ilustracoes/base.js`:
- Cada `render-<modo>.js` chama `B.registrarRender(nome, { paleta(P, SE), traco(P), paletaFinal(P, SE), desenho(ctx), semFundo })`. Todos os ganchos são opcionais.
- `codigoIlustracao(id, render)` cola só o `render-<modo>.js` escolhido e depois `B.usarRender("<modo>")`.
- O modo vem de `tokens.ilustracoes.render` do estilo do plano: `renderDoEstilo` em `cenas.ts`, e `estiloDaMarca` em `quadros.ts`.
- As duas variáveis CSS saíram, junto com as linhas delas no `TOKENS.md`.
- Em `cena.js`, o `ctx` do `desenho` é um só: `{svg, desenho, g, defs, raiz, fundo, svgFundo, linhas, ID, SE, P, cor, cheia, escala, vb}`.
- `semFundo` pula a arte de fundo.
- Renders portados para essa API: `traco-clinico` (paleta + traço + `semFundo`), `led` (`paletaFinal` + `desenho`) e `giz` (`desenho`). `pb-sombra`, `aquarela`, `contorno-neon` e `traco-tecnico` já usavam a API.
- A documentação está em `pacote/motion/ilustracoes/LEIAME.md` e `pacote/scripts/LEIAME.md`.

## Deriva (V22 × V28 × V30)

Uma única implementação, em `pacote/scripts/deriva.ts`:
- `escalaDeriva(t, escala, periodoS)` é a curva comum. `escalaFinalDeriva` usa essa curva, então o teto de 1,04 vale para os dois.
- `derivaDaCamera(punch_in)` só devolve a deriva da câmera inteira quando `modo === "deriva"` e `duracao_ms >= 1000` (`DERIVA_CAMERA_MIN_MS`). Abaixo disso, a deriva vale só dentro dos eventos de punch-in, via `transformacaoPunchIn`.
- Efeito: o Diário (6000 ms) deriva a câmera toda. A Planta Baixa (240 ms) deriva só nos punch-ins.
- **V30**: o Sessão trazia uma terceira deriva da câmera (`animDeriva`/`trechosDeriva` em `sessao.ts`). Ela saiu, e o Sessão (1,02 em 10000 ms) usa a da câmera inteira. Da versão do V30 ficou `planosDeriva` em `deriva.ts`:
  - os efeitos de câmera e as telas cheias do plano ficam fora da deriva;
  - pedaço de plano com menos de 1 s fica parado;
  - depois de um intervalo bloqueado, a escala volta a 1 (`tl.set`).

  Isso vale também para o Diário. Saíram o `transformOrigin: 50% 38%` (a 1,02, a diferença é de menos de 0,3% da altura) e a parada da deriva no fim do período. Como os planos do Sessão (cortes de 3 a 7 s) são mais curtos que 10 s, a curva é a mesma. O teste de deriva do Sessão foi reescrito sobre `deriva.ts`.
- As suítes do V22 e do V28 passam, e `testes/integracao-estilos.test.ts` prova as duas coisas.
- `pacote/estilos/variantes/` (V28) não aparece em `listarEstilos`, e um teste confere isso.
- As duas mudanças de `densidade` foram mantidas.

## Correções compartilhadas

- **(a) Credencial no `perfil salvar`**:
  - `marca.ts` passou a gravar e reler `conselho`, `uf`, `registro`, `especialidade` e `rqe` (`CHAVES_CREDENCIAL`).
  - `comandos/perfil.ts` ganhou `--conselho/--uf/--registro/--especialidade/--rqe`, e `--remover` funciona para esses campos.
  - Em `perfil.ts`, o conselho aceita região numérica (ex.: `CREFITO-3`), sem checar UF nesse caso.
  - Testes: CRM, CRO, CREFITO, OAB, CNPI e CFP, além da remoção e da UF inválida.
- **(b) `numero-gigante` com tarja reprovava em `texto-na-borda`**:
  - Causa: `bordas()` em `seueditor-bloco.js` media o retângulo do texto inteiro, inclusive a parte escondida pelo `overflow` da tarja.
  - Correção: novo `recorteVisivel(el, ate)`, que recorta x e y pelos ancestrais com `overflow` diferente de `visible`.
  - Um caso novo em `testes/texto-na-borda.test.ts` falha sem a correção e passa com ela.
- **(c) `card-numero` estoura com números longos na Doto**: **não corrigido.** Revisei `SE.caber`: ele refaz o `ajustar` depois de `document.fonts.load`, e o `aoAjustar` remede o maior texto da contagem. Não achei erro claro. Suspeitas a investigar:
  - a captura acontece antes de a promessa de `fonts.load` resolver;
  - a segunda passada mede com o texto final, mas com a largura fixa.
- **Legenda do Caderno de Receita** (só em `caderno-de-receita.json`):
  - mudança: `tamanho_px` foi de 54 para 60 e `linha_base_pct` de 74 para 66;
  - motivo: na prova do V26, a legenda ficava no peito, sob as mãos, e lia pequena;
  - o estilo continua válido.

## Testes

Com os 10 merges, depois de `27cf391`:
- **`npm test`**: 1121 testes, **1113 ok, 0 falhas**, 8 pulados (161 s).
- **`npm run typecheck`**: ok.

Testes novos ou reescritos na integração:
- `testes/integracao-estilos.test.ts`: credencial no `perfil salvar`; deriva única (Diário, Sessão e Planta Baixa); `variantes/` fora da lista de estilos.
- `testes/texto-na-borda.test.ts`: o caso do `numero-gigante` com tarja.
- O teste de deriva do Sessão, que agora usa `deriva.ts`.
- Os testes de ordem do catálogo, que agora checam contiguidade.

Duas observações:
- Numa rodada anterior, o "ZIP real" falhou uma vez, porque o `caderno-de-receita.json` foi editado no meio da rodada. Passou ao rodar de novo.
- Os testes de custo por quadro e alguns do Chrome oscilam com a máquina carregada; passaram nesta rodada.

## Regressão dos 4 estilos-base

`node ferramentas/v20/regressao.ts --comparar`, depois do V30:
- Resultado: **1552 quadros, 0 mudaram, 0 faltaram.**
- A base (`testes/saidas/v20/regressao/base.json`) tem 808 quadros dos 4 estilos-base (creator, editorial, tech-mono, pop-cor). Os 744 restantes são de blocos novos, sem base.
- Os 4 estilos-base não mudam com nada do que entrou: tarja e faixa do V27, edições dos blocos da base, render unificado, deriva, legenda, `recorteVisivel`.
- `pop-cor/bloco/pilula-morph@0.60` e `pop-cor/bloco/cursor-clique@0.60` também ficaram iguais, então não precisaram de `--so`. Nesta base, gravada às 10:03 na preparação da integração (depois do `2cd092e` do `v2/base-estilos`, de 01:19), os dois batem. Provavelmente a diferença que o V28 e o V30 viram vinha da base antiga (00:10), anterior ao `2cd092e`, como o V30 suspeitou. A rodada isolada no `v2/base` puro não foi feita: os dois quadros não mudaram aqui.

## Vitrine

Rascunho, `--roteiro v20 --legenda --sem-provas`, com os 14 estilos (10 de nicho + 4 da base), em 4 grupos de 4:
- `testes/saidas/integracao/vitrine/grupo-{1..4}/vitrine.mp4` e `folhas/`;
- `testes/saidas/integracao/vitrine/estilos.png`, a folha de contato com um quadro por estilo.

Ilustrações: `testes/saidas/integracao/ilustracoes/corpo.png`, com o caso `corpo` em tela cheia nos 8 estilos que têm render. Saiu com `node ferramentas/v18/quadros.ts --marcas … --casos corpo --cenarios cheia`.

O que vi:
- **Os 14 estilos montam e renderizam.** Cada um tem a tipografia, a cor e a legenda próprias.
- **`card-numero` com a Doto** (Pregão): até "R$ 12.000" cabe no card.
- **Renders de ilustração**: cada estilo sai com o seu, como nas provas dos V:
  - P&B com sombra (Noir);
  - traço clínico azul (Prontuário);
  - LED (Pregão);
  - giz na lousa com moldura (Lousa);
  - aquarela (Caderno);
  - contorno neon (Placar);
  - traço técnico (Planta Baixa);
  - aquarela (Sessão).
- **Sessão**: com a aquarela do V26 sobre o linho, a figura fica clara demais, de baixo contraste. Isso está nas pendências.
- **Legenda do Caderno**: na vitrine, a legenda fica acima da cabeça. A âncora evita o rosto, então a mudança de `linha_base_pct` não aparece neste roteiro. Na frase de duas linhas, "rugas" encosta no topo da cabeça.

## Blocos "fica fora" por estilo (ids reais; afinidades não alteradas)

Estes são os blocos que cada entrega listou como "fica fora", conferidos contra o catálogo. Nenhum tem lista `estilos`, então hoje valem em todos os estilos. As afinidades ficaram como estavam e a decisão é do dono.

| Estilo | Ids |
|---|---|
| V21 Estúdio Noir | `flash-transicao` |
| V22 Diário de Cinema | `card-numero`, `card-app`, `card-vidro`, `lista-progressiva`, `flash-transicao`, `rotulo-pilula` |
| V23 Prontuário | `zoom-impacto`, `borrao-movimento`, `palavra-roleta` |
| V24 Autos | `card-vidro`, `palavra-roleta`, `zoom-impacto` |
| V25 Pregão | `palavra-pendulo`, `circulo-desenhado`, `seta-desenhada`, `sublinhado-desenhado`, `moldura-tracejada` |
| V26 Caderno de Receita | `texto-decodifica`, `prompt-digitando`, `timeline-editor`, `menu-lateral` |
| V27 Placar | `card-vidro`, `prompt-digitando`, `timeline-editor`, `menu-lateral`, `frase-desfoque`, `palavra-pendulo` |
| V28 Planta Baixa | `zoom-impacto`, `palavra-roleta`, `flash-transicao` |
| V29 Lousa | `borrao-movimento`, `zoom-impacto`, `card-vidro` |
| V30 Sessão | `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `zoom-impacto`, `borrao-movimento`, `flash-transicao`, `titulo-impacto`, `gancho-cartaz`, `palavra-roleta`, `palavra-por-batida`, `numero-gigante`, `fitas-cruzadas`, `clones-pessoa`, `hud-rastreamento`, `rasgo-papel`, `notificacao`, `prompt-digitando` (`BLOCOS_DE_ENERGIA` em `qa-sessao.ts`: o QA avisa `sessao-bloco-de-energia`) |

Notas sobre o V27:
- `frase-desfoque` e `palavra-pendulo` existem no catálogo; a entrega do V27 dizia que não.
- `citacao` é um padrão de cena (`motion/cenas/citacao.html`), não um bloco.
- `texto-neon` e `grao-filme` já excluem o placar.

## Pendências

- **`card-numero` com a Doto** (item c acima): na vitrine o caso de "R$ 12.000" cabe; números maiores não foram testados.
- **Aquarela no Sessão**: a figura sai pálida sobre o linho. Se o dono quiser mais presença, há duas saídas: um ajuste de paleta só pelo token do Sessão, ou trazer o `multiply` e o traço sépia do render do V30 como opção.
- **Render na cena**: o render da ilustração é gravado no `cena criar`, a partir do estilo do plano. Se o estilo mudar depois, é preciso recriar a cena.
- **Deriva acumulada**: um estilo com deriva na câmera inteira e eventos de punch-in em deriva acumula as duas. Hoje nenhum estilo combina as duas coisas, e o teto de 1,04 vale para cada uma.
- **V23**: os termos em mono na legenda não foram feitos.
- **Sons**: as famílias de som dependem da aprovação do acervo de sons.
- **Testes de tempo**: os testes de custo por quadro (`ilustracoes.test`) e alguns testes de render oscilam com a máquina carregada (load ~90). Passam isolados.
- **`STATUS.md`, `README.md`, `SKILL.md` e `sistema-de-estilos.md`**: não foram tocados, como pedido.
- **Sessão sem gravação do dono**: a prova do V30 usa um vídeo do corpus e tem 34,5 s, sem o `respire-comigo`. As famílias de som `tigela-tibetana`, `taca` e `respiracao` dependem do acervo.
- **Fontes do Sessão**: Literata e Figtree foram copiadas para o cache de desenvolvimento da integração a partir do cache do V30 (não são versionadas).
