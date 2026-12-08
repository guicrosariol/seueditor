# V21 — Estilo Estúdio Noir: entrega

## 1. Resumo
O estilo `estudio-noir` está pronto. Traz estúdio escuro, legenda branca "fantasma" em escada e um único vermelho com brilho (palavra `emocao` em manuscrita, numa linha própria). Os cortes vão para uma prancheta clara P&B com grade, arco e objetos que caem com mola. Vieram também 4 blocos exclusivos, o render `pb-sombra` das ilustrações do V18 (ponto de extensão por nome), as regras de QA do estilo e o corte de ambiência na trilha. A prova de ponta a ponta usa um vídeo do corpus; **falta a gravação do dono em fundo escuro**. O QA final da prova passou sem falhas.

## 2. Critérios de aceite
- [x] **`estudio-noir.json` valida, fontes OFL e render sem rede.**
  - `seueditor estilo validar estudio-noir` dá `valido: true` e nenhum aviso.
  - `estilo fontes estudio-noir` baixou Urbanist e Kaushan Script, licença `OFL-1.1` (`LICENCAS_CONHECIDAS`). O render usa o cache local.
  - Teste: `testes/estilo-estudio-noir.test.ts` › estudio-noir.json.
- [x] **Os 4 blocos exclusivos renderizam deterministas e passam o contraste.** São `prancheta`, `arco-desenhado`, `valor-brilho` e `quadro-emoldurado`.
  - Só timelines GSAP pausadas. O balanço do quadro usa um ease fechado, sem `onUpdate`.
  - Contraste:
    - `#FF2A2A` sobre `#0B0B0C` dá ≥ 4,5:1.
    - O grafite `#5E5E5E` sobre `#E3E3E1` dá ≥ 4,5:1.
    - Sobre a sombra de janela (12% de preto) dá ≥ 3:1.
    - Esses três ficam no teste › contraste.
  - O QA da prova deu `contraste-blocos` ok.
  - Vitrine: 15 blocos em 49 s de render rascunho.
- [x] **Vitrine:** `testes/saidas/v21/vitrine.mp4`.
  - Roteiro próprio `--roteiro v21`: gancho, valor-brilho, 3 pranchetas (ícones; troca; foto), ênfase, frase-desfoque, quadro-emoldurado, número gigante, arco, texto atrás, sublinhado, card-número, lista e CTA.
  - Folhas em `testes/saidas/v21/vitrine/grupo-1/folhas/`.
- [x] **Prova:** `testes/saidas/v21/prova-celular.mp4`, 33,2 s, render normal.
  - Pipeline completo pela CLI (projeto `2026-12-08-prova-noir`, vídeo do corpus IMG_8463, "3 coisas antes de postar").
  - **3 pranchetas ligadas à fala:** "O gancho" (5,2 s), "Legenda na tela" (12,7 s) e "Um corte a cada dois ou três segundos" (19,6 s).
  - **2 vermelhos:** a palavra "alcance" (4,1 s, `emocao`) e o valor "55%" (29,3 s, `valor-brilho`).
  - **QA `--final` (render v3): aprovado, 36 ok, 0 falhas, 3 avisos.**
    - 3 `densidade-repeticao`: 2 da prancheta, esperados no estilo e explicados em `references/estilos/estudio-noir.md`, e 1 do punch-in.
    - Item `estudio-noir` ok.
  - Arquivos: `prova-qa-final.json`, `prova-decupagem.json`, quadros em `prova-quadros/folha.png`.
  - `conferir-gravacao --estilo estudio-noir` avisou `fundo-claro-para-estilo` (55% > 35%), como esperado.
- [x] **Comparação com o R6:** `testes/saidas/v21/comparacao.md`, só com quadros nossos.
- [ ] **O dono aprova a vitrine e a prova.**

## 3. Decisões provisórias e desvios
- **Prova com vídeo do corpus; falta a gravação do dono** em fundo escuro. O contraste de temperatura do R6 (estúdio quente × prancheta fria) só aparece com ela.
- **Legenda:** é o tipo `composicao` (o ticket dizia "mista"). Todos os papéis saem iguais ao normal, menos a `emocao`.
  - A `emocao` sai em manuscrita 150%, vermelha, com brilho (`brilho: true`) e numa linha só dela (`linha_propria: true`). Os dois campos são novos, só na `composicao.emocao`.
  - A legenda ganhou **3 px de contorno preto**. O ticket pedia sem contorno, mas sem ele a legenda reprovava o contraste na parede clara. No estúdio escuro o contorno não aparece.
- **Prancheta:** é bloco de `tela_cheia` (nível 2). Não fiz o padrão de cena `prancheta.html`: as cenas de nível 3 já recebem a textura `prancheta` e o texto grafite (`SE.textoSobreSuperficie` no `cenaCheia`). A prancheta e o quadro escondem a legenda sozinhos (`OCULTAM_LEGENDA`).
- **Objetos:** ícones próprios em tile 3D com sombra. O bloco tem 13 ícones (relogio, dinheiro, notebook, celular, cofre, foguete, cafe, alvo, cadeado, maleta, lampada, mudo, tesoura) e recorre a `SE.icone` para os outros. A `imagem` (extra do usuário) vira card P&B. Sem IA (DV6).
- **Imagem nos blocos:** o `compor` copia o `parametros.imagem` dos blocos de imagem para `assets/imagens/` da composição. O `file://` é bloqueado no localhost do compor.
- **Cards claros nos outros blocos:** num estilo de superfície clara com texto branco (só o Noir), lista, CTA, card-número e as outras interfaces trocam o texto e o acento para grafite (`CARDS_DE_SUPERFICIE` no runtime). Nos 4 estilos de antes o contraste já passa de 3:1 e nada muda.
- **Climas da trilha:** ficaram `tenso`, `misterioso` e `lo-fi`. Os do ticket (`cinematico-escuro`, `lo-fi-grave`, `tensao-suave`) não existem no acervo: **depende da aprovação do acervo (V20-proposta-sfx.md)**. Os SFX usam as famílias existentes (`whoosh-curto`, `pop-seco`, `impacto-grave`, `tick-sutil`).
- **Corte de ambiência:** passa-alta de 300 Hz na trilha no 1º segundo de cada prancheta, com rampas de 60 ms. Fica em `pacote/scripts/ambiencia-noir.ts` e só liga com o estilo `estudio-noir`.
- **QA de rosto:** sob uma tela cheia opaca que tira a pessoa (prancheta ou quadro), o QA não mede olhos e boca, porque a pessoa não está na tela.
- **`flash-transicao`** não tem `estilos` (vale para todos), mas o ticket o põe "fora". Não mexi; o maestro decide.
- **Vitrine:** a ferramenta não esconde a legenda de demonstração nas telas cheias, então ela aparece por cima da prancheta e do quadro. No `compor` real ela some (veja a prova).
- **SFX dos blocos novos:** prancheta e quadro só têm o `whoosh-curto` no corte (t = 0); o `valor-brilho` tem o `impacto-grave` em t = 0. O pop de cada objeto que pousa ficou de fora: os objetos pousam com o título ainda entrando, e o `blocos.test` exige um ataque limpo no quadro do SFX. Fica para o acervo novo (V20-proposta-sfx.md). O `arco-desenhado` é silencioso e entrou na lista `semPicos` do teste.
- **Limite de duração:** prancheta e quadro ficam em 2–4,5 s; `valor-brilho` em 1,4–3,5 s (catálogo e HTML iguais).

## 4. Arquivos compartilhados alterados
- `pacote/estilos/estilo.schema.json`: `brilho` e `linha_propria` (booleanos) só em `composicao.emocao`.
- `pacote/scripts/estilo.ts`: os dois campos no tipo `PapelComposicaoEstilo`.
- `pacote/scripts/fontes.ts`: Urbanist e Kaushan Script em `LICENCAS_CONHECIDAS`.
- `pacote/scripts/legenda.ts`:
  - `PapelComposicao` ganhou `brilho?` e `linhaPropria?`, que só entram quando o estilo liga.
  - Nova função `separarLinhasProprias`, chamada só se algum papel tem linha própria.
- `pacote/motion/blocos/legenda-palavra-ativa/bloco.html`: 1 linha, `textShadow` quando o papel traz `brilho`.
- `pacote/motion/seueditor-bloco.js`:
  - Novas funções `luzCor`, `contrasteCores` e `textoSobreSuperficie`.
  - `cenaCheia` chama `textoSobreSuperficie`, e `variaveis` também, nos blocos de card.
  - Só age quando texto × superfície < 3:1.
- `pacote/motion/ilustracoes/base.js`: registro de render por nome (`registrarRender`, `usarRender`, `render`) e ganchos `paleta`/`traco` em `paleta()`.
- `pacote/motion/ilustracoes/cena.js`: 1 linha que chama `render().desenho` se houver.
- `pacote/motion/ilustracoes/ilustracoes.json`: `estudio-noir` nos `estilos` de `predio`, `produto` e `grafico-objeto`.
- `pacote/scripts/ilustracoes.ts`: `arquivoRender` (`render-<modo>.js`) e o parâmetro `render` em `codigoIlustracao` e `htmlComIlustracao`.
- `pacote/scripts/cenas.ts`: passa o `render` do estilo do plano para a ilustração.
- `pacote/motion/catalogo.json`: 4 blocos novos **no fim**, todos com `estilos: ["estudio-noir"]`.
- `pacote/scripts/composicao.ts`:
  - `valor-brilho` em `REFORCO_SEM_FUNDO` e os textos dos 3 blocos em `TEXTO_DO_BLOCO_COM_FUNDO`.
  - Novo `OCULTAM_LEGENDA`.
  - Novo `BLOCOS_COM_IMAGEM`: copia a imagem para `assets/imagens/` e avisa `imagem-inexistente`.
- `pacote/scripts/qa.ts`: pula o rosto sob uma prancheta ou quadro opaco (importa `BLOCOS_PRANCHETA`).
- `pacote/scripts/comandos/qa.ts`: chama `analisarEstudioNoir` quando o estilo é `estudio-noir`.
- `pacote/scripts/mixagem.ts`: 1 linha que chama `passaAltaNosTrechos` quando o estilo é `estudio-noir`.
- `ferramentas/vitrine/vitrine.ts`: `--roteiro v21` (`ROTEIRO_V21`) e a cópia da foto do corpus para a composição.
- `ferramentas/v18/quadros.ts`: `--marcas` aceita qualquer id de estilo e usa o `render` dele.

Testes compartilhados ajustados (só para acomodar o V21):
- `testes/blocos.test.ts`:
  - 4 blocos em `ESPERADOS` (59 → 63).
  - `arco-desenhado` em `semPicos`.
  - O padrão de um `string_list` opcional comparado como texto (um item por linha). É a primeira lista opcional do catálogo.
- `testes/repeticao-contraste.test.ts`: `prancheta`, `quadro-emoldurado` e `valor-brilho` na lista de `TEXTO_DO_BLOCO_COM_FUNDO`.
- `testes/ilustracoes.test.ts`: a afinidade exige os 4 estilos de base e aceita os de nicho a mais.
- `testes/escolha-estilo.test.ts`: o `BASE` são os 4 ids de antes. O `estudio-noir` já está no pacote e fica em `NOVOS`.
- `testes/skill-seueditor.test.ts`: lê os `.md` de `references/` e de `references/estilos/` (antes quebrava com a pasta nova, EISDIR).

Arquivos novos:
- `pacote/estilos/estudio-noir.json`
- `pacote/motion/blocos/{prancheta,arco-desenhado,valor-brilho,quadro-emoldurado}/bloco.html`
- `pacote/motion/ilustracoes/render-pb-sombra.js`
- `pacote/scripts/qa-estudio-noir.ts`
- `pacote/scripts/ambiencia-noir.ts`
- `pacote/skills/seueditor/references/estilos/estudio-noir.md`
- `testes/estilo-estudio-noir.test.ts`

## 5. Testes
- `testes/estilo-estudio-noir.test.ts`: 14/14.
- `npm run typecheck`: ok.
- `npm test`: 910 testes, 901 passam, 8 pulados, 1 arquivo falha: `gerar-zip.test.ts` (2 testes), "Link simbólico no pacote não é suportado: pacote/som/faixas". É o link da worktree que o brief manda manter (o acervo fica fora do git); não é do V21. Na primeira rodada falharam também os testes compartilhados que contam blocos, estilos e references; foram ajustados (seção 4) e passam.
- Regressão (`node ferramentas/v20/regressao.ts --comparar`): 880 quadros, 1 mudou (`pop-cor/bloco/pilula-morph@0.60`, o instável de antes), 0 faltaram. Sem regressão.

## 6. O que precisa do dono
- **Gravar** um vídeo em fundo escuro (luz lateral e uma luz prática visível) para a prova definitiva.
- **Aprovar** a vitrine (`testes/saidas/v21/vitrine.mp4`) e a prova (`testes/saidas/v21/prova-celular.mp4`).
- **Acervo de som:** climas `cinematico-escuro`, `lo-fi-grave`, `tensao-suave` e um pop/tique dedicado ao objeto que cai. Depende da aprovação do acervo (V20-proposta-sfx.md).
- **Decidir** se `flash-transicao` sai do Noir (hoje vale para todos).

## 7. Linhas propostas
**STATUS.md (V21, Notas):**
Estúdio Noir feito; aguarda gravação e aprovação. Inclui:
- `estudio-noir.json` com Urbanist e Kaushan Script, OFL.
- Legenda `composicao` com a emoção em manuscrita vermelha com brilho, em linha própria.
- 4 blocos exclusivos: `prancheta` (grade, arco, ícones com mola, variante troca, foto P&B), `valor-brilho`, `quadro-emoldurado` e `arco-desenhado`.
- Ilustrações `render: "pb-sombra"`, com ponto de extensão `render-<modo>.js`.
- QA `noir-vermelho-excesso`, `noir-pranchetas-seguidas` e `noir-prancheta-sem-objeto`.
- Corte de ambiência (passa-alta de 300 Hz no 1º s da prancheta).
- Cards claros com texto grafite automático.

Prova com vídeo do corpus: 3 pranchetas e 2 vermelhos, QA final 0 falhas (`testes/saidas/v21/`). **Decisões provisórias:** contorno de 3 px na legenda, climas do acervo atual, prancheta como bloco de tela cheia (sem padrão de cena novo).

**Tabela "Os estilos do pacote" (`sistema-de-estilos.md`):**
`| `estudio-noir` | estúdio escuro, legenda branca que pousa palavra a palavra em escada, um único vermelho com brilho (manuscrita) para dinheiro e emoção, cortes secos para uma prancheta clara P&B com grade e objeto | história pessoal com virada ("eu larguei", "eu perdi"), negócios digitais, renda online, mentalidade, carreira, confissão; tom sério e confessional; precisa de gravação em fundo escuro (senão, Editorial) |`
