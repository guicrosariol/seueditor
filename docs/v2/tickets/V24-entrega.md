# V24 — Estilo Autos (direito): entrega

## 1. Resumo

O estilo `autos` está no pacote: papel ofício, tinta de máquina, marca-texto amarelo e azul-caneta;
Libre Caslon Text, Courier Prime e Mrs Saint Delafield (OFL, baixadas do Google Fonts). Ligados os
campos do V20 que o Autos usa (só quando o campo está ligado): textura `papel-oficio`, ornamento
`carimbo`, `marca_texto` (gancho, ênfase, legenda e colagem), entrada `datilografia` (letra a letra
até o fim falado, cursor ▍ que pisca na pausa, uma tecla por palavra a −30 dB na mixagem) e a moldura
`grampo` (agora desenhada na colagem, sem o aviso `recurso-ainda-sem-efeito`), mais a moldura nova
`clipe` e o campo `camera_e_legenda.moldura_janela: "grampo"` (a pessoa vira foto grampeada na
janela). 7 blocos exclusivos (`artigo-de-lei`, `carimbo-decisao`, `prazo-calendario`,
`folha-dos-autos`, `folha-passando`, `quesitos`, `assinatura-oab`; o `clipe-print` virou a moldura
`clipe` da colagem), 2 ilustrações (`balanca`, `documento`), regras do estilo (`scripts/autos.ts`:
texto de lei só com fonte, credencial "OAB/UF 000.000", teclas, carimbos espaçados, pausas do canto
"fls."), regras de nicho da OAB e `references/estilos/autos.md`.

Prova com vídeo do corpus (`IMG_8416.MOV`); falta a gravação do dono. A fala do vídeo é outra (reforma
de apartamento): os blocos contam o roteiro do direito de arrependimento por cima dela.

## 2. Critérios de aceite

- [x] `autos.json` valida; fontes OFL; render sem rede. `estilo validar`/teste `estilo-autos`; `estilo fontes autos` (licenças OFL-1.1 no manifesto); render pelo motor local.
- [x] Os 7 blocos exclusivos deterministas; o `artigo-de-lei` recusa texto de lei sem `texto_fonte`. Catálogo válido (66 blocos); recusa no bloco (`texto-de-lei-sem-fonte`, mostra "em resumo:") e no compor (`conferirArtigosDeLei` tira o texto e avisa); vitrine `testes/saidas/v24/vitrine/grupo-1/folhas/b03`/`b04`.
- [x] Legenda datilografada sincronizada (última letra no fim falado, erro ≤ 1 quadro) e tecla dentro do limite. Teste no Chrome do motor em `testes/estilo-autos.test.ts` (10 palavras, 1ª letra no quadro da palavra, completa no último quadro falado e não antes); mixagem da prova: 1 tecla por palavra, −30 dB (`audio-final.json`, `tecla-legenda-*`).
- [x] Ilustrações `balanca` e `documento` com partes nomeadas (`ilustracoes.json`; passam o teste do V18 nos 4 estilos, determinísticas e sem rede).
- [x] Regras de nicho disparam num roteiro de teste (promessa, captação, sigilo) e não disparam no roteiro da prova (teste).
- [~] Prova: `testes/saidas/v24/prova-celular.mp4` (33,9 s, render v2, −14 LUFS), roteiro em `testes/saidas/v24/roteiro-arrependimento.md`, com artigo de lei (texto do roteiro), prazo-calendário, carimbo, quesitos, print com clipe, folhas numeradas e assinatura com OAB + aviso padrão; QA final **aprovado, 0 falhas** (`testes/saidas/v24/qa-final.json`; 1 aviso `densidade-repeticao` da folha-passando, ver §3). **Prova com vídeo do corpus; falta a gravação do dono.**
- [ ] O dono aprova a vitrine (`testes/saidas/v24/vitrine/`) e a prova.

## 3. Decisões provisórias e desvios

- **Libre Caslon Text só 400** (com itálico): o Google Fonts não serve o 700 junto do itálico.
- **`opacidade_futura` 0,1** (mínimo do schema); na datilografia a palavra futura nem aparece.
- **Trilha:** climas `jazz-discreto` e `corporativo-leve` não existem no acervo; o estilo lista também `calmo` e `lo-fi` como saída. **SFX:** as famílias próprias `maquina-escrever`, `carimbo` e `assinatura` ficaram **fora** do `autos.json` (o teste do acervo exige 3 variações por família do estilo e elas não existem); tocam `tecla-ui`, `impacto-grave`, `tick-sutil`/`papel`. A tecla da legenda usa `maquina-escrever` se um dia houver som dela, senão `tecla-ui`. Entram com a aprovação do acervo (`V20-proposta-sfx.md`).
- **`clipe-print` como moldura `clipe` da colagem** (não bloco): só a colagem monta mídia do usuário; marca-texto na `regiao`.
- **`folha-passando` é um bloco separado** (transição de tela cheia) do `folha-dos-autos` (camada fixa). O `folha-dos-autos` some (100 ms) quando um card ocupa o alto (`pausas`, preenchidas pelo compor) e não abre a janela do layout (como a `barra-progresso`).
- **Quesitos:** o 4º item entra sem clique (o SFX em 1,6 s saiu do catálogo: na menor duração ele não batia num ataque).
- **Densidade:** uma `folha-passando` por seção dá o aviso `densidade-repeticao` (regra geral: o mesmo recurso só depois de 12 s). Deixei como aviso; a regra do estilo pede 3–5 folhas num vídeo de 60 s.
- **Janela grampeada:** o `janela-fundo-claro` abre a janela onde há card na área livre (comportamento geral); no modo grampo o fundo é o papel. Os blocos que terminam junto da volta à tela cheia dão o aviso `bloco-cruza-layout` no compor (geral, não falha no QA).
- **QA de área livre:** sob a `folha-passando` a tela é a própria folha (da cor do fundo do modo grampo); esses quadros saem da conta.
- **Legenda em Courier:** largura estimada 0,63 em por letra só quando a fonte da legenda é Courier (a estimativa proporcional deixava a caixa estreita); o cursor ▍ é um pseudo-elemento (fora da medida do texto).
- **Afinidade:** `card-vidro`, `palavra-roleta` e `zoom-impacto` (sem `estilos`) deveriam ficar fora do Autos; não mexi (o maestro decide). Os blocos com `estilos` explícito da lista "ficam fora" não listam `autos`.
- **Texto do CDC art. 49** no roteiro da prova foi escrito por mim como roteiro de teste: o dono confere o texto antes de gravar.
- Cenas (`pergunta-resposta`, `linha-do-tempo`, `comparacao-numeros`, `citacao`) já ganham a textura pelo `cenaCheia` do V20; não mexi nos padrões.

## 4. Arquivos compartilhados alterados

- `pacote/estilos/estilo.schema.json`, `pacote/scripts/estilo.ts`: campo opcional `camera_e_legenda.moldura_janela` (`cartao` | `grampo`).
- `pacote/scripts/fontes.ts`: as 3 famílias do Autos na lista de licenças OFL conhecidas.
- `pacote/motion/catalogo.json`: 7 blocos no fim; `--marca-texto` nos tokens do `gancho-cinetico`, `enfase-palavra` e `legenda-palavra-ativa` (+ `--cor-acento` na legenda).
- `pacote/motion/blocos/gancho-cinetico`, `enfase-palavra`: tarja vira marca-texto só com `--marca-texto: 1`.
- `pacote/motion/blocos/legenda-palavra-ativa`: datilografia letra a letra até o fim falado, cursor, marca-texto nas palavras `marca` (só com a entrada/token ligados).
- `pacote/scripts/legenda.ts`: `marcaTexto` na config e `marca` nas palavras-chave; largura de letra da Courier.
- `pacote/motion/decupagem.schema.json`, `pacote/scripts/decupagem.ts`: moldura `clipe`; `grampo`/`clipe` só na janela, sem o aviso.
- `pacote/scripts/colagem.ts`: folha de papel presa (grampo, clipe), giro e marca-texto no destaque.
- `pacote/scripts/layout.ts`: foto grampeada na janela (opção `grampo`).
- `pacote/scripts/composicao.ts`: passa a moldura e o `grampo`; assinatura-oab do perfil; texto de lei sem fonte; pausas da folha; `folha-dos-autos` não abre a janela.
- `pacote/scripts/regras-nicho.ts`: a `assinatura-oab` conta como credencial.
- `pacote/scripts/comandos/qa.ts`: `analisarAutos` só com o estilo `autos`; quadros sob a `folha-passando` fora da área livre vazia.
- `pacote/scripts/mixagem.ts`: teclas da legenda datilografada (só com a família `tecla-ui` no estilo e a entrada `datilografia` na legenda).
- `pacote/motion/ilustracoes/ilustracoes.json`: `balanca` e `documento` no fim.
- `testes/contrato-v20.test.ts` (grampo sem aviso), `testes/ilustracoes.test.ts` (as 7 do V18 continuam; novas com afinidade própria), `testes/blocos.test.ts` (os 7 blocos, 66 no total; `folha-dos-autos` sem picos de SFX), `testes/escolha-estilo.test.ts` (estilos novos fora da contagem da base), `testes/skill-seueditor.test.ts` (lê `references/estilos/*.md`, sem tentar ler a pasta).
- `pacote/motion/blocos/legenda-palavra-ativa`: o cursor ▍ é `::after` (fora da medida do texto do QA).
- `ferramentas/vitrine/vitrine.ts`: `--roteiro v24`.

Novos: `pacote/estilos/autos.json`, `pacote/scripts/autos.ts`, os 7 blocos, `ilustracoes/balanca.js` e `documento.js`, `references/estilos/autos.md`, `testes/estilo-autos.test.ts`.

## 5. Testes

- `npm run typecheck`: limpo.
- `npm test`: 922 testes, 913 passam, 8 pulados, 1 falha de ambiente: `gerar-zip` ("Link simbólico no pacote não é suportado: pacote/som/faixas"), porque na worktree `pacote/som/faixas` e `pacote/som/sfx` são links para o repositório principal; não acontece no checkout normal. Log em `testes/saidas/v24/npm-test.log`.
- `testes/estilo-autos.test.ts`: 24/24 (inclui o Chrome da datilografia).
- Regressão `node ferramentas/v20/regressao.ts --comparar`: 916 quadros, só `pop-cor/bloco/pilula-morph@0.60` mudou (o esperado); `testes/saidas/v24/regressao.log`.

## 6. O que precisa do dono

- Revisar as regras de nicho (OAB) com um advogado (`autos.json` → `regras_conteudo`).
- Gravar a prova (roteiro em `testes/saidas/v24/roteiro-arrependimento.md`; conferir o texto do art. 49).
- Aprovar a vitrine (`testes/saidas/v24/vitrine/`) e a prova (`testes/saidas/v24/prova-celular.mp4`).
- Aprovar o acervo de SFX/trilhas (máquina de escrever, carimbo, assinatura; jazz discreto, corporativo leve).
- Decidir a afinidade de `card-vidro`, `palavra-roleta` e `zoom-impacto` com o Autos.

## 7. Linhas propostas

`STATUS.md` (Notas): Feito com vídeo do corpus (falta a gravação do dono). Estilo `autos` (papel ofício, Caslon/Courier/manuscrita), 7 blocos (artigo de lei com texto só com fonte, carimbo, prazo no calendário, folhas numeradas + folha passando, quesitos, assinatura com OAB), moldura grampo/clipe na colagem e foto grampeada na janela, legenda datilografada sincronizada (≤ 1 quadro) com tecla a −30 dB, ilustrações balança e documento, regras OAB. Prova `testes/saidas/v24/prova-celular.mp4` com QA final sem falhas. **Decisões provisórias:** clipe-print como moldura da colagem; SFX/climas próprios dependem do acervo; Caslon só 400.

`sistema-de-estilos.md` (tabela "Os estilos do pacote"):

| `autos` | processo no papel: papel ofício, Courier datilografada, marca-texto amarelo, carimbos DEFERIDO/INDEFERIDO, folhas numeradas, assinatura à caneta com OAB; movimento seco | advogados, contadores, despachantes; direito do consumidor, trabalhista, previdenciário, família, tributário; prazos, golpes, contratos ("você sabia que tem direito a…"); tom de autoridade clara com humor seco. Exige credencial; regras de publicidade da OAB (só avisa) |
