# V29 — Estilo Lousa (educação): entrega

## 1. Resumo

O estilo `lousa` foi criado: lousa verde com moldura de madeira, giz branco, amarelo e rosa, Cabin Sketch e Patrick Hand, e legenda em Lexend. Ele vem com 7 blocos exclusivos de giz e com o render `giz` das ilustrações do V18. Há 3 ilustrações novas: `globo`, `celula` e `eixo-grafico`. As regras da Lousa são:

- a escrita sincronizada com a fala (no máximo +0,3 s);
- a conta errada é recusada;
- a banca e o ano da questão só valem se vierem da fala;
- os SFX caem nas marcas.

A prova de ponta a ponta pela CLI passou no QA final sem falhas. Ela usou o vídeo do corpus `v13/5-tres-mitos`, porque **a aula gravada pelo dono ainda falta**.

## 2. Critérios de aceite

- [x] **`lousa.json` valida, as fontes são OFL e o render não usa rede.** `seueditor estilo validar lousa` passa. As três famílias (Cabin Sketch, Patrick Hand e Lexend) estão no cache como OFL-1.1, vindas de fonts.gstatic.com. Os blocos não fazem chamadas de rede. Teste: `testes/estilo-lousa.test.ts`.
- [x] **Os 7 blocos são determinísticos.** O teste no Chrome busca o mesmo instante em ordens diferentes e compara o estado inteiro do DOM e dos estilos calculados.
  - Nota: os pixels do filtro de giz podem variar 1 nível de cor conforme o histórico de pintura, mesmo com o DOM idêntico.
  - Corrigido no caminho: as partículas de pó guardavam um transform só depois de uma busca para trás.
- [x] **A `escrita-giz` termina cada palavra no máximo 0,3 s depois do fim da fala.** O `compor` preenche as `marcas` pela transcrição (`lousa.ts → marcasEscrita`) e o QA `escrita-giz-sincronia` mede o resultado. Na prova, o pior caso foi **+0,09 s** em 14 palavras ditas. Há teste com fala rápida e um caso de falha de propósito.
- [x] **A `conta-armada` recusa uma conta errada.** A recusa acontece em dois lugares:
  - no plano, como problema `conta-incorreta` em `validarDecupagem`;
  - no bloco, que não mostra nada e avisa `conta-incorreta`.

  Os dois casos estão testados: no TS (`3x = 15 → x = 6` e a soma armada `176`) e no Chrome.
- [x] **As ilustrações `globo`, `celula` e `eixo-grafico` têm partes nomeadas no modo giz.** Elas valem nos 4 estilos base e na Lousa.
  - Folhas: `testes/saidas/v29/folhas/` (Lousa × Creator) e `testes/saidas/v29/folhas2/`, depois das correções da parede celular e dos números dos eixos.
  - O render `giz` refaz todas as ilustrações do V18: hachura de giz, traço claro, filtro de giz e rótulos manuscritos sem a pílula.
- [x] **A legenda Lexend passa o QA de contraste** (`contraste-legenda` ok, pior caso 1,53:1 com mínimo de 1,5:1). Ela fica sobre a lousa (área do layout) e sobre a sala. A margem é apertada, porque a parede clara do corpus fica perto do limite. O `compor` deu um aviso `legenda-pouco-contraste` numa frase (1,50:1), mas o QA final mediu 1,53:1.
- [~] **Prova.** O vídeo final é `testes/saidas/v29/prova-celular.mp4` (31,2 s, -13,9 LUFS, `qa --final` aprovado, 0 falhas e 1 aviso de repetição da `escrita-giz` a 9,5 s). Folha de quadros: `testes/saidas/v29/prova-folha.png`.
  - Tem escrita a giz (3×), esquema, questão A/B com a certa circulada, selo "CAI NA PROVA", apagador, macete e palavra riscada.
  - **Não é a aula do dono.** O vídeo é `testes/corpus/v13/5-tres-mitos/IMG_8467.MOV`, e não houve conta para a `conta-armada`, porque a fala não tem nenhuma.
- [ ] **O dono aprova a vitrine e a prova.** Arquivos para aprovar:
  - vitrine: `testes/saidas/v29/vitrine/grupo-1/vitrine-lousa.mp4`, com o roteiro `--roteiro v29` (os 7 blocos e 2 neutros);
  - rodada 2 dos blocos ajustados: `testes/saidas/v29/vitrine-r2/`.

## 3. Decisões provisórias e desvios

- **Decisão provisória: climas da trilha.** Uso `lo-fi`, `calmo` e `divertido`, no lugar de `acustico-alegre` e `lo-fi-estudo`, que não existem no acervo. Isso depende da aprovação do acervo (V20-proposta-sfx.md).
- **Decisão provisória: SFX.** As famílias `giz` e `apagador` não existem. No lugar delas:
  - o risco usa `swoosh-texto`, a batida do giz usa `tick-sutil` e as passadas do apagador usam `papel`;
  - `ding-positivo` toca na alternativa certa e `erro-seco` em PEGADINHA (por marca, em `lousa.ts → sfxLousa`).

  Isso depende da aprovação do acervo (V20-proposta-sfx.md).
- **Decisão provisória: legenda.** Fica em Lexend 600 e não é giz. É a recomendação do ticket; o dono decide.
- **Decisão provisória: lousa dentro da área livre.** Com `quadro: auto`, o bloco de giz que cai na área livre de um layout (o `dividida-grafico-em-cima` vira `metade-inferior`) não desenha a lousa de madeira, porque a área já é a lousa do estilo.
  - No lugar dela, o bloco desenha um **contorno a giz** desde o começo, para a área livre não ficar vazia enquanto o giz ainda não escreveu. Sem isso, o QA `layout-area-vazia` falhava.
  - `quadro: sim` e `quadro: nao` vencem a regra.
- **Decisão provisória: lado do selo.** O padrão do `lado` do selo é `centro`. Nos cantos, o selo fica com folga dos anéis, porque o canto direito saía da safe zone e o QA o marcava como desequilíbrio.
- **Decisão provisória: tempos dos picos.** Os picos de SFX caem em quadros exatos: 0,10 / 0,40 / 0,70 no `apagador` e 0,20 na `questao-prova`, no `esquema-giz` e na `conta-armada`. A entrada da lousa termina 3 quadros antes do pico, para o risco ser um ataque limpo no teste de SFX.
- **`macete`:** `texto` com até 24 caracteres (o post-it é pequeno); o título encolhe para caber.
- **Os blocos sem `estilos` que o ticket deixa fora não foram mexidos.** São `borrao-movimento`, `zoom-impacto` e `card-vidro`: hoje valem também na Lousa, e o maestro decide. A reference `estilos/lousa.md` diz para não usar.
- **`ESTILOS_CONHECIDOS` inclui `lousa`.** Assim a afinidade dos blocos é aplicada no plano.
- **A prova usa um vídeo do corpus.** As `marcas` da `questao-prova` foram escritas à mão no plano, porque a fala não diz a letra. O selo PEGADINHA ficou de fora da prova por causa do QA de motion pesado e de repetição.
- **`marcas` como parâmetro:** o `compor` calcula as `marcas` da escrita, do esquema e da questão pela transcrição. Por isso o critério de sincronia pode ser testado sem render.

## 4. Arquivos compartilhados alterados

| Arquivo | O que mudou e por quê |
| --- | --- |
| `pacote/motion/catalogo.json` | 7 blocos novos no fim, com `estilos: ["lousa"]` (só acréscimos). |
| `pacote/motion/seueditor-bloco.js` | Seção nova "Lousa (V29)": `texturaTexto` (só com `--textura-texto: giz`, ligada no fim do `caber`), `giz.{escrita, janelas, palavras, cor, traco, desenhar, moldura, contorno, semLousa, filtros}`, e a moldura de madeira no `cenaCheia` só com `--moldura: madeira`. |
| `pacote/motion/ilustracoes/cena.js` | Ligação genérica dos renders: com `--ilustracoes-render` diferente de `chapado`, chama `B.renders[modo](ctx)`. Os outros renders (V21–V28) usam a mesma porta. |
| `pacote/scripts/ilustracoes.ts` | O `codigoIlustracao` cola todos os `render-*.js` (ordenados) entre `cena.js` e o desenho. |
| `pacote/motion/ilustracoes/ilustracoes.json` | `globo`, `celula` e `eixo-grafico` acrescentados no fim. |
| `pacote/scripts/estilo.ts`, `pacote/estilos/TOKENS.md` | Variável `--ilustracoes-render` (padrão `chapado`). `TOKENS.md` descreve os consumidores de `--moldura` e `--textura-texto`. |
| `pacote/scripts/fontes.ts` | Cabin Sketch, Patrick Hand e Lexend em `LICENCAS_CONHECIDAS` (OFL-1.1). |
| `pacote/scripts/decupagem.ts` | `lousa` em `ESTILOS_CONHECIDOS`. `problemasLousa` (recusa de `conta-incorreta` e aviso `questao-sem-fonte`) ligado na validação do evento. |
| `pacote/scripts/composicao.ts` | `preencherMarcasLousa` antes da assinatura profissional (uma linha). |
| `pacote/scripts/sfx-denso.ts` | Os SFX por marca de `sfxLousa`; sem ele, os do catálogo. |
| `pacote/scripts/comandos/qa.ts` | `analisarLousa` só quando o plano tem blocos da Lousa. |
| `testes/ilustracoes.test.ts` | Aceita ilustrações novas com mais estilos: as do V18 continuam com exatamente 4. |
| `ferramentas/vitrine/vitrine.ts` | `--roteiro v29`. |
| `testes/blocos.test.ts` | Os 7 blocos da Lousa em `ESPERADOS` (contagem 66). |
| `testes/escolha-estilo.test.ts` | A base de 4 estilos agora é filtrada dos novos, para não duplicar `lousa`. |
| `testes/skill-seueditor.test.ts` | Lê `references/` de forma recursiva e só os `.md` (a pasta `references/estilos/` quebrava com EISDIR). |
| `ferramentas/v18/quadros.ts` | Casos das ilustrações de aula. Um id que não é marca vale como estilo (`--marcas lousa`). |

Arquivos novos:

- `pacote/estilos/lousa.json`
- `pacote/motion/blocos/{escrita-giz,apagador,questao-prova,selo-cai-na-prova,esquema-giz,conta-armada,macete}/bloco.html`
- `pacote/motion/ilustracoes/{render-giz,globo,celula,eixo-grafico}.js`
- `pacote/scripts/lousa.ts`
- `pacote/skills/seueditor/references/estilos/lousa.md`
- `testes/estilo-lousa.test.ts`

## 5. Testes

- `npm run typecheck`: ok.
- `npm test`: 916 testes, 907 passam, 8 pulados, 1 falha (`gerar-zip.test.ts`, "lista de entradas do pacote real" e os dois de ZIP real). Essa falha é do ambiente: nesta worktree `pacote/som/faixas` é um link simbólico, que o `gerar-zip` recusa. Não vem do código do V29.
- `testes/estilo-lousa.test.ts`: 17 de 17. Cobre:
  - o JSON e os tokens, os 7 blocos no catálogo;
  - a conta, a sincronia da escrita, o QA, `questao-sem-fonte` e os SFX;
  - as ilustrações e o render `giz`;
  - no Chrome: determinismo, escrita nas marcas e a conta errada escondida.
- Regressão `node ferramentas/v20/regressao.ts --comparar`: 916 quadros, 1 mudou (`pop-cor/bloco/pilula-morph@0.60`, o único permitido), 0 faltaram.

## 6. O que precisa do dono

- **Gravar a aula** de 30 a 45 s, por exemplo "crase em 3 regras", com uma conta ou fórmula. Depois disso, refazer a prova (falta a gravação).
- **Aprovar** a vitrine (`testes/saidas/v29/vitrine/`) e a prova (`testes/saidas/v29/prova-celular.mp4`).
- **Decidir a legenda:** Lexend (recomendado e atual) ou a giz.
- **Aprovar o acervo de som:** as famílias `giz` e `apagador` e os climas `acustico-alegre` e `lo-fi-estudo` dependem da aprovação do acervo (V20-proposta-sfx.md).
- **Decidir (maestro)** se `borrao-movimento`, `zoom-impacto` e `card-vidro` ganham `estilos` sem a Lousa.

## 7. Linhas propostas

**STATUS.md (Notas):** Lousa feita: `lousa.json` (Cabin Sketch, Patrick Hand e legenda Lexend; lousa verde com giz amarelo, rosa e azul; moldura de madeira; texto a giz). 7 blocos exclusivos: `escrita-giz` (escreve no ritmo da fala, pior caso +0,09 s na prova, limite +0,3 s), `apagador`, `questao-prova` (banca e ano só da fala: `questao-sem-fonte`), `selo-cai-na-prova`, `esquema-giz`, `conta-armada` (recusa `conta-incorreta` no plano e no bloco) e `macete`. Render `giz` das ilustrações (porta genérica `--ilustracoes-render` + `render-<modo>.js`) e as ilustrações `globo`, `celula` e `eixo-grafico`. Prova com o vídeo do corpus 5-tres-mitos (`testes/saidas/v29/prova-celular.mp4`, QA final sem falhas, -13,9 LUFS). **Falta a aula gravada pelo dono.** Decisões provisórias: climas lo-fi, calmo e divertido; SFX de giz e apagador com as famílias atuais; lousa sem madeira e com contorno a giz na área livre do layout.

**sistema-de-estilos.md, "Os estilos do pacote":**

| `lousa` | sala de aula: lousa verde com moldura de madeira, texto escrito a giz no ritmo da fala (com pó), giz amarelo, rosa e azul, esquemas e contas que se montam, questão A–E com a certa circulada, selo "CAI NA PROVA", apagador entre assuntos, post-it de macete; legenda Lexend para ler rápido; layout com a lousa em cima e o professor embaixo; trilha calma | aulas curtas, concursos, vestibular e ENEM, idiomas, matemática, ciências, história, português, macetes e "o que mais cai"; tom de professor claro e paciente. Evite em tutorial de software (Tech/Mono), finanças e carreira |
