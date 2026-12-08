# V26 — Entrega (Estilo Caderno de Receita)

## 1. Resumo
O estilo `caderno-de-receita` está completo:
- tokens Fraunces (com o eixo SOFT) + Caveat, papel creme, tomate e manjericão;
- 7 blocos exclusivos, as ilustrações `ingredientes-base` e `utensilios` e o render `aquarela`;
- look `quente` com proteção de comida, trilha que respeita o som de cozinha, SFX nos tiques e nas fotos;
- QA de direção e de nutrição, a referência da skill e a vitrine `--roteiro v26`.

A prova usa o melhor vídeo do corpus (tutorial "4 passos"), porque a receita gravada pelo dono ainda não existe. QA final aprovado, sem falhas.

## 2. Critérios
- [x] **`caderno-de-receita.json` valida; fontes OFL; render sem rede.** Fraunces e Caveat são OFL. A Fraunces variável com o eixo SOFT=100 fica em cache em `.motor/cache/fontes/fraunces-soft-100`. Evidência:
  - `testes/estilo-caderno-de-receita.test.ts` (valida o JSON, as fontes e os eixos);
  - `blocos.test.ts`, onde o código dos blocos fica sem URL.
- [x] **7 blocos deterministas; tique ≤ 1 quadro.** Os blocos são `lista-ingredientes`, `timer-cozinha`, `medida-caseira`, `foto-fita`, `rotulo-bancada`, `pagina-virando` e `dica-da-vo`. Evidência:
  - `blocos.test.ts` (66 blocos: determinismo, safe area, overflow, SFX alinhado);
  - o teste Chrome do quadro do tique, em `estilo-caderno-de-receita.test.ts`;
  - na prova, as marcas resolvidas das âncoras (0,1 / 0,967 / 1,4 / 2,133 s) estão em `testes/saidas/v26/prova-decupagem.json`.
- [x] **`quente` + proteção de comida: ΔE ≤ 6.** Tomate 3,49, alface 2,03 e chocolate 1,89, medidos no PNG do Chrome com os filtros reais. Evidência: `testes/saidas/v26/comida/folha-comida.png` e `comida.json`, gerados por `ferramentas/v26/comida.ts`.
- [x] **Ilustrações `utensilios` e `ingredientes-base` com partes nomeadas.**
  - `utensilios`: panela, tampa, forma, batedor.
  - `ingredientes-base`: ovo, farinha, leite, manteiga, tomate, limao.
  - Evidência: as folhas em `testes/saidas/v26/ilustracoes/*.png` (via `ferramentas/v18/quadros.ts`) e o render `pacote/motion/ilustracoes/render-aquarela.js`.
- [ ] **Prova: receita de 30–45 s gravada pelo dono.** Falta a gravação; a prova provisória usa outro vídeo.
  - Arquivo: `testes/saidas/v26/prova-celular.mp4` (31,2 s), feito com `testes/corpus/v13/4-tutorial-4-passos/IMG_8466.MOV` pela CLI completa.
  - Blocos usados: lista ticada na fala, fotos com fita (3 quadros do próprio vídeo), página virando ×3, dica da vó, card-numero, sublinhado e pílula.
  - QA final aprovado: 36 ok, 0 falhas, 3 avisos de densidade, esperados com a página virando. Evidência: `prova-qa-final.json` e `prova-quadros/folha-final*.png`.
  - **Timer, medida e rótulo na bancada não entram:** a fala não tem tempo, medida nem bancada (regra: nada inventado). Os três aparecem na vitrine com valores de exemplo.
- [ ] **O dono aprova a vitrine e a prova.** A vitrine está em `testes/saidas/v26/vitrine/grupo-1/vitrine.html`.

## 3. Decisões provisórias e desvios
- **Legenda** (decisão provisória): tipo `composicao`, porque o ticket diz "mista". Fraunces 700 com a palavra `chave` em Caveat no tomate. Reversível no JSON.
- **Climas** (decisão provisória): `divertido`, `inspirador` e `calmo`.
  - O ticket pede `acustico-alegre`, `bossa` e `jazz-leve`, que não existem no acervo. Depende da aprovação do acervo (V20-proposta-sfx.md).
  - Do mesmo jeito, os SFX `lapis-papel` e `timer-cozinha` viram `papel`, `tick-sutil` e `pop-seco`.
- **Cor da fita e do post-it** (decisão provisória): fixa no bloco (`#F6C85F` e a fita com 72%). O TOKENS.md não tem `--cor-manteiga`, e o blocos.test proíbe token fora da lista.
- **Look `moody`** com a proteção: no Chrome ainda passa de 6 (12,6 no tomate), por causa da vinheta (feImage). O estilo não sugere `moody`, e o critério é só o `quente`.
- **`legenda: "ocultar"`** nos eventos de página e de fotos, em vez de uma lista fixa como o `OCULTAM_LEGENDA` do V21.
- **QA sem rosto sob a página:** `qa.ts` não mede o rosto sob as telas cheias opacas do caderno (`BLOCOS_PAGINA_CADERNO`). É o mesmo padrão do V21, com outro conjunto.
- **Ambiente de cozinha:** só trechos contínuos ≥ 0,75 s fora da fala contam. Isso evita falso positivo em vídeo falado.
- **Blocos sem `estilos` fora do estilo:** o ticket deixa fora `texto-decodifica`, `prompt-digitando`, `timeline-editor` e `menu-lateral`. A exclusão está só na referência da skill; não mexi no catálogo.
- **Cenas:** usam os padrões existentes (`fluxo-passos`, `comparacao-numeros`, `pergunta-resposta`); nenhum padrão novo.
- **Nutrição:** o QA avisa `credencial-ausente` e `assinatura-ausente` só com perfil de nutricionista (nicho "nutri" ou CRN). Avisa `aviso-padrao-ausente` só quando a fala fala de dieta.

## 4. Arquivos compartilhados alterados
- `pacote/motion/catalogo.json`: os 7 blocos acrescentados no fim.
- `pacote/motion/ilustracoes/base.js`, `cena.js`, `pacote/scripts/ilustracoes.ts`, `cenas.ts`, `ferramentas/v18/quadros.ts`: o ponto de extensão `registrarRender` do V21, refeito igual (o maestro junta só uma vez). `quadros.ts` também ganha os casos `ingredientes` e `utensilios`.
- `pacote/motion/ilustracoes/ilustracoes.json`: 2 ilustrações no fim.
- `pacote/scripts/fontes.ts`: baixa a fonte variável com o eixo (`eixos`) para a pasta `<familia>-<eixo>-<valor>`.
- `pacote/scripts/estilo.ts`: `font-variation-settings`, só quando o papel tem `eixos`.
- `pacote/scripts/looks.ts`: `CORES_COMIDA`, `protegerComida` e o 3º argumento `proteger` em `definirLook`.
- `pacote/scripts/composicao.ts`:
  - proteção de comida nos looks;
  - 6 entradas em TEXTO_DO_BLOCO_COM_FUNDO;
  - `rotulo-bancada` no laço de plano-cenário;
  - fotos da foto-fita.
- `pacote/scripts/mixagem.ts`: o gancho `som.respeitar_ambiente`, ligado só com o campo.
- `pacote/scripts/decupagem.ts`: as âncoras da lista viram `marcas`.
- `pacote/scripts/sfx-denso.ts`: `sfxExtrasCaderno` (tique por marca, pop por foto).
- `pacote/scripts/qa.ts`: `semPessoa` com `BLOCOS_PAGINA_CADERNO`. **Conflita com o `BLOCOS_PRANCHETA` do V21:** junte os dois conjuntos na mesma condição.
- `pacote/scripts/comandos/qa.ts`: os itens de `analisarCadernoDeReceita`.
- `pacote/scripts/LEIAME.md`: 1 linha.
- `ferramentas/vitrine/vitrine.ts`: `--roteiro v26`, as fotos extraídas do vídeo, os SFX extras e a legenda escondida sob as páginas do caderno.
- Testes:
  - `blocos.test.ts`: ESPERADOS e 66 blocos;
  - `escolha-estilo.test.ts`, `skill-seueditor.test.ts`: as mesmas linhas do V21;
  - `ilustracoes.test.ts`: só os 4 estilos-base;
  - `repeticao-contraste.test.ts`: lista COM_FUNDO.

## 5. Testes
- `npm run typecheck`: limpo.
- `npm test` (uma execução completa; log em `testes/saidas/v26/npm-test.log`): 916 testes, 906 passam, 2 falham, 8 pulados. Nenhuma das falhas vem do V26:
  - `testes/gerar-zip.test.ts` (ZIP real, SHA-256, lista de entradas): `pacote/som/faixas` é um link simbólico nesta worktree (link do BRIEF), e o gerador de ZIP não aceita link. É do ambiente; no checkout principal a pasta é real.
  - `testes/ilustracoes.test.ts` (custo por quadro, 410 ms numa máquina carregada): problema de tempo. Rodado sozinho passa 23/23 (`testes/saidas/v26/ilustracoes-rerun.log`).
- Teste do estilo (`testes/estilo-caderno-de-receita.test.ts`): 20/20.
- Regressão (`node ferramentas/v20/regressao.ts --comparar`): 916 quadros, só mudou `pop-cor/bloco/pilula-morph@0.60` (o instável de antes); nenhuma regressão. Log: `testes/saidas/v26/regressao.log`.

## 6. O que precisa do dono
- Gravar uma receita de 30–45 s (bolo de caneca serve), com:
  - um plano de cima da bancada;
  - os passos em plano fechado;
  - a fala com ingredientes, uma medida ("meia xícara") e um tempo ("40 minutos no forno").

  Depois, refazer a prova com lista, timer, medida, fotos e página.
- Aprovar a vitrine (`testes/saidas/v26/vitrine/grupo-1/vitrine.html`) e a prova provisória.
- Validar a regra de nutrição (seção 3).
- Aprovar o acervo de climas e SFX (`acustico-alegre`, `bossa`, `jazz-leve`, `lapis-papel`, `timer-cozinha`) em V20-proposta-sfx.md.

## 7. Linhas propostas
- **STATUS.md (Notas):** `V26 — Caderno de Receita: 7 blocos, ilustrações ingredientes-base/utensilios (render aquarela), look quente com proteção de comida (ΔE ≤ 6), trilha que respeita o ambiente, QA de nutrição. Prova provisória com vídeo do corpus (aguardando a receita gravada pelo dono).`
- **sistema-de-estilos.md (tabela "Os estilos do pacote"):**

```
| `caderno-de-receita` | caderno de receitas da família: papel creme pautado com margem vermelha, Fraunces macia + Caveat à mão em tomate, lista de ingredientes ticada na fala, timer, medida caseira, fotos do vídeo com fita, página virando entre etapas, post-it da dica da vó, look quente que protege a cor da comida, trilha que baixa no som de cozinha | receita, confeitaria, marmita, cozinha prática, airfryer, bastidor de restaurante, nutrição com receita (com as regras de nutrição); tom caseiro e afetivo; evite fora da comida |
```
