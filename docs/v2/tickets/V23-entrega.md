# V23 — Estilo Prontuário (saúde): entrega

## 1. Resumo

Estilo `prontuario` completo: papel de ECG, legenda em caixa branca com filete verde à esquerda, Manrope + IBM Plex Mono, regras de conteúdo do CFM (só avisos), 6 blocos exclusivos (`linha-ecg`, `laudo`, `faixa-referencia`, `mito-fato`, `carimbo-medico`, `regua-medida`), o render `traco-clinico` das ilustrações (arquivo próprio, colado na cena; os outros estilos seguem `chapado`), 3 ilustrações novas (`coracao`, `dente`, `coluna`) e um QA do estilo (`qa-prontuario.ts`). Prova ponta a ponta pela CLI com o IMG_8415 do corpus: QA final aprovado. **Prova com vídeo do corpus; falta a gravação do dono** (de um médico explicando um exame).

## 2. Critérios de aceite

- [x] `prontuario.json` valida; fontes OFL; render sem rede; textura `papel-ecg` com contraste ≥ 4,5:1 no texto de corpo. Evidência: `seueditor estilo validar prontuario` ok; Manrope e IBM Plex Mono baixadas pelo `estilo fontes` (licença OFL-1.1 no manifesto, `LICENCAS_CONHECIDAS`); `testes/estilo-prontuario.test.ts` (contraste texto/papel ≥ 7, acento/branco ≥ 4,5; o QA de contraste do V20 sobre `papel-ecg` vale para o fundo `#FBF7F3`); blocos e ilustrações sem rede (`blocos.test.ts`, teste "acesso à rede").
- [x] Os 6 blocos exclusivos deterministas; a `linha-ecg` acerta o corte no pico do QRS (erro ≤ 1 quadro). Evidência: `blocos.test.ts` (65 blocos: SFX no quadro do ataque, safe zones em todas as zonas, Creator e Editorial) e `estilo-prontuario.test.ts` (mesmo quadro → mesmo PNG; o brilho do pico acende em 0,40 s e não um quadro antes); QA `linha-ecg-fora-do-corte` (erro ≤ 1 quadro) passou na prova (evento em 37,833 s, corte em 38,233 s). Folhas: `testes/saidas/v23/folhas/*.png`.
- [x] As 3 ilustrações novas (`coracao`, `dente`, `coluna`) com partes nomeadas, no padrão do V18. Evidência: `ilustracoes.json`, `ilustracoes.test.ts` (10 ilustrações × 4 estilos no Chrome), folhas `testes/saidas/v23/folhas/{coracao,dente,coluna}.png` (Prontuário e Creator).
- [x] As regras de nicho disparam num roteiro de teste com promessa, sensacionalismo e sem CRM. Evidência: `estilo-prontuario.test.ts` ("acha promessa, sensacionalismo e melhor médico"; sem falso positivo com "126 mg/dL"; `assinatura-ausente`/`credencial-ausente` do V20).
- [~] **Prova:** QA final sem falhas e `testes/saidas/v23/prova-celular.mp4` (IMG_8415 do corpus, estilo Prontuário, com carimbo pequeno e grande, laudo, faixa de referência, batimento no corte, mito-fato com fonte, rosto anatômico em traço clínico e o aviso). **Prova com vídeo do corpus; falta a gravação do dono**: o vídeo não é de um médico explicando um exame (laudo e faixa usam os números do trecho do imóvel; a fonte do mito-fato é "fonte de teste da prova").
- [ ] O dono aprova a vitrine (`testes/saidas/v23/vitrine/grupo-1/vitrine-prontuario.mp4`, roteiro `--roteiro v23`) e a prova.

## 3. Decisões provisórias e desvios

- **Decisão provisória:** tarja "verde-cirúrgico a 14%" não existe no schema (`tipografia.destaque: tarja` é cheia) → tarja cheia em `acento` com texto branco.
- **Decisão provisória:** "100%" sozinho ficou fora dos termos proibidos (casaria "100 mg/dL"); entram "100% garantido", "100% eficaz", "100% seguro", "100% de resultado", "100 por cento", "cem por cento". Somei "curar", "cura definitiva", "resultado garantido", "risco zero", "milagroso", "revolucionário", "chocante", "os médicos não contam", "ninguém te conta" e a regra `melhor-medico` ("o melhor médico", "único que faz").
- **Decisão provisória:** climas `ambiente-limpo`/`corporativo-leve` não existem no acervo → `calmo`, `minimal-tech`, `pulso-leve`. SFX `bipe-monitor` e `carimbo` → `tick-sutil` e `papel`: **depende da aprovação do acervo (V20-proposta-sfx.md)**. Nada foi baixado.
- **Decisão provisória:** "looks bloqueados" não existe no schema → `looks.sugeridos: ["pb"]` e o QA do estilo avisa `look-fora-do-estilo` (tinta, flash-cor, frio).
- **Decisão provisória:** `linha-ecg` é um bloco só (camada `tela_cheia`, função `transicao`) com `modo` transicao/plana/sublinhado; a batida segue o `bpm` do plano (não as sílabas fortes da fala). O evento começa 0,40 s antes do corte (o QA confere).
- **Decisão provisória:** `regua-medida` usa pontos em % da **zona** (não do quadro), para nunca sair da área segura; com `zona: area-livre` cai sobre o extra.
- **Decisão provisória:** `carimbo-medico` é `lateral: true` no catálogo (fica no canto por desenho; fora do `desequilibrio-horizontal`); o texto cabe na zona já na escala 1,3 da carimbada.
- **Decisão provisória:** `faixa-referencia.ref_max` tem padrão 0 (igual ao HTML); os limites vêm sempre do plano.
- **Decisão provisória:** a linha-ecg lê as cores extras `monitor`/`monitor_fundo` (`--cor-monitor*`) por nome montado no JS, com reserva nas cores do contrato (TOKENS.md não lista extras).
- **Desvio (não feito):** "termos técnicos marcados no plano ganham a fonte mono na legenda" (TSH, HbA1c, mg/dL) — pede campo novo no plano + `legenda.ts` + bloco de legenda (compartilhados). Fica para o maestro decidir (V2x seguinte ou rodada 2).
- **Desvio:** os blocos sem `estilos` que o ticket deixa de fora (`zoom-impacto`, `borrao-movimento`, `palavra-roleta`) não foram tocados no catálogo; o QA do Prontuário avisa `bloco-fora-do-tom`. Os que têm lista já ficam de fora (sem `prontuario`). O maestro decide se põe listas.
- **Desvio:** `perfil salvar` não aceita `--conselho/--registro/--especialidade/--rqe` (V20); na prova, as 4 linhas foram escritas à mão no `perfil.md` de teste.
- **Correção de bug pré-existente:** `htmlComIlustracao` (troca de ilustração numa cena já criada) parava no `})();` do `base.js` e deixava código duplicado; agora vai até o `return` do embrulho (teste em `estilo-prontuario.test.ts`).
- Prova: a legenda passa por cima do monitor escuro da `linha-ecg` (como em qualquer tela cheia); avisos `bloco-cruza-layout` do layout automático do estilo, aceitos.

## 4. Arquivos compartilhados alterados

- `pacote/motion/catalogo.json` → 6 blocos novos **no fim** do array (estilos `["prontuario"]`).
- `pacote/motion/ilustracoes/cena.js` → 3 linhas: pega `B.renders[--ilustracao-render]` (paleta antes, `desenho` depois do `criar`, sem fundo se o render pedir). Ponto de junção com o `pb-sombra` do V21.
- `pacote/motion/ilustracoes/ilustracoes.json` → 3 entradas no fim; `prontuario` em `rosto-anatomia`, `corpo`, `produto`. `LEIAME.md` da pasta: 3 linhas na tabela + o parágrafo dos renders.
- `pacote/scripts/ilustracoes.ts` → `rendersIlustracao()` (cola `render-*.js`) e a correção do regex de troca.
- `pacote/scripts/estilo.ts` + `pacote/estilos/TOKENS.md` → variável `--ilustracao-render` (padrão `chapado`; nos 4 estilos não muda nada visível).
- `pacote/scripts/fontes.ts` → Manrope e IBM Plex Mono em `LICENCAS_CONHECIDAS`.
- `pacote/scripts/composicao.ts` → o preenchimento do perfil da `assinatura-profissional` vale também para `carimbo-medico` (com a especialidade à parte).
- `pacote/scripts/regras-nicho.ts` → `carimbo-medico` conta como assinatura.
- `pacote/scripts/comandos/qa.ts` → import + 1 linha: `analisarProntuario` quando `estilo.id === 'prontuario'`.
- `pacote/scripts/LEIAME.md` → seção V23.
- `ferramentas/vitrine/vitrine.ts` → `ROTEIRO_V23` e `--roteiro v23`.
- `testes/blocos.test.ts` → 59 → 65 blocos (ESPERADOS). `testes/escolha-estilo.test.ts` → o estilo novo do pacote não conta duas vezes (ver §5). `testes/ilustracoes.test.ts` → 10 ilustrações; afinidade "4 estilos + prontuário". `testes/skill-seueditor.test.ts` → lê só `.md` em `references/` e inclui `references/estilos/*.md` (a pasta nova quebrava o `readFileSync`).

Novos: `pacote/estilos/prontuario.json`, `pacote/motion/blocos/{linha-ecg,laudo,faixa-referencia,mito-fato,carimbo-medico,regua-medida}/bloco.html`, `pacote/motion/ilustracoes/{coracao,dente,coluna,render-traco-clinico}.js`, `pacote/scripts/qa-prontuario.ts`, `pacote/skills/seueditor/references/estilos/prontuario.md`, `ferramentas/v23/quadros.ts`, `testes/estilo-prontuario.test.ts`.

## 5. Testes

- `npm run typecheck`: sem erros.
- `npm test` (uma vez, completo): 921 testes, 910 passam, 8 pulados, 3 falhas — nenhuma do V23 depois da correção:
  - `escolha-estilo.test.ts` ("os 4 estilos do pacote têm nichos"): o teste do V20 contava os estilos-base (agora 5) e somava o Prontuário duas vezes. **Corrigido** (o estilo já no pacote entra com o JSON de verdade, no lugar do nicho do ticket; os 14 continuam 14): 6/6 rodando o arquivo sozinho. Os outros estilos V21–V30 vão bater no mesmo teste; a correção serve a todos.
  - `gerar-zip.test.ts` (2 testes): "Link simbólico no pacote não é suportado: pacote/som/faixas" — é o link da worktree pedido pelo BRIEF, não do V23 (no repositório principal não há link).
  - `ilustracoes.test.ts` (Editorial, "coluna: custo de 443 ms por quadro"): tempo sob carga; rodando o arquivo sozinho, **26/26 passam** (`testes/saidas/v23/log-ilustracoes-sozinho.txt`).
- `testes/estilo-prontuario.test.ts`: 22/22. `testes/blocos.test.ts`: 20/20 (+2 pulados por estilo). `testes/skill-seueditor.test.ts`: 7/7.
- Regressão `node ferramentas/v20/regressao.ts --comparar`: 904 quadros, 1 mudou (`pop-cor/bloco/pilula-morph@0.60`, o instável de antes), 0 faltaram (`testes/saidas/v23/log-regressao.txt`).
- Prova: `compor` → `mixar` → `compor` → `qa` (aprovado) → `renderizar` (v1, 59,3 s, −14 LUFS, conformidade ok) → `qa --final` (aprovado; 3 avisos de ritmo). Logs e `prova.sh` em `testes/saidas/v23/`; folha `testes/saidas/v23/folha-prova.png`.

## 6. O que precisa do dono

- **Validar a lista de regras** (`regras_conteudo` em `prontuario.json`) com um médico e, se quiser, com um dentista (CFO).
- **Gravar** (ou conseguir) o vídeo da prova: um médico explicando um exame, citando valores, faixa normal, uma fonte e a credencial.
- **Aprovar** a vitrine (`testes/saidas/v23/vitrine/`) e a prova (`testes/saidas/v23/prova-celular.mp4`).
- **Acervo de som:** `bipe-monitor` e `carimbo` dependem da aprovação do acervo (V20-proposta-sfx.md).
- Decidir os termos técnicos em mono na legenda (desvio acima) e o `perfil salvar` com a credencial.

## 7. Linhas propostas

**STATUS.md (Notas do V23):** Feito, aguardando você. `prontuario.json` (papel de ECG, Manrope + IBM Plex Mono, legenda com filete à esquerda), 6 blocos exclusivos (`linha-ecg` com o corte no pico do QRS ≤ 1 quadro, `laudo`, `faixa-referencia`, `mito-fato` que recusa sem fonte, `carimbo-medico`, `regua-medida`), render `traco-clinico` das ilustrações (`render-traco-clinico.js`), ilustrações `coracao`, `dente`, `coluna`, regras CFM (só avisos) e QA do estilo (`qa-prontuario.ts`: fonte, número fora da fala, batimento fora do corte, antes-depois sem nota, looks, RQE). Prova com o IMG_8415 do corpus (QA final aprovado); falta a gravação do dono. **Decisões provisórias:** tarja cheia; "100%" só em expressões; climas `calmo`/`minimal-tech`/`pulso-leve` e SFX `tick-sutil`/`papel` até o acervo; looks bloqueados pelo QA. **Fica:** termos técnicos em mono na legenda.

**`sistema-de-estilos.md`, tabela "Os estilos do pacote":**

| `prontuario` | prontuário vivo: papel de ECG, Manrope com números em mono, legenda em caixa branca com filete verde-cirúrgico, linha de batimento como transição, laudo e faixa de referência que se preenchem com a fala, anatomia em traço azul, carimbo do médico com CRM e RQE; movimento seco, som sutil | médicos, dentistas, fisioterapeutas, enfermeiros, farmacêuticos, nutrição clínica: explicar exame, sintoma, mito e verdade, prevenção, procedimento; tom de autoridade acolhedora; exige a credencial no perfil (regras do CFM só avisam) |
