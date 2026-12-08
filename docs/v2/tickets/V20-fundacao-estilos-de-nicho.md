# V20 — Fundação dos 10 estilos novos

**Fase:** E · Estilos de nicho · **Depende de:** V02, V03, V15, V16, V18 · **Destrava:** V21–V31 · **Decisões:** DV2 (precisa ser ampliada, veja "Ponto que precisa de você"), DV4, DV6

## Contexto
O dono pediu em 2026-12-07 **10 estilos novos**, completos, além dos 4 de hoje (Dinâmico/Creator, Editorial, Tech/Mono, Pop/Cor):

| Ticket | Estilo | Origem | Para quem |
| --- | --- | --- | --- |
| [V21](V21-estilo-estudio-noir.md) | Estúdio Noir | referência [R6](../referencias/R6.md) (Pinterest) | negócios, renda online, mentalidade, histórias pessoais |
| [V22](V22-estilo-diario-de-cinema.md) | Diário de Cinema | referência [R7](../referencias/R7.md) (Pinterest) | jornada pessoal, vlog com história, motivação, bastidores |
| [V23](V23-estilo-prontuario.md) | Prontuário | criação própria | médicos, dentistas, fisioterapeutas, saúde |
| [V24](V24-estilo-autos.md) | Autos | criação própria | advogados, contadores, direito do consumidor |
| [V25](V25-estilo-pregao.md) | Pregão | criação própria | finanças, investimentos, economia, cripto |
| [V26](V26-estilo-caderno-de-receita.md) | Caderno de Receita | criação própria | culinária, confeitaria, nutrição |
| [V27](V27-estilo-placar.md) | Placar | criação própria | educação física, personal, esporte, corrida |
| [V28](V28-estilo-planta-baixa.md) | Planta Baixa | criação própria | corretores, arquitetos, decoração, obra |
| [V29](V29-estilo-lousa.md) | Lousa | criação própria | professores, concursos, vestibular, idiomas |
| [V30](V30-estilo-sessao.md) | Sessão | criação própria | psicólogos, terapeutas, bem-estar, autocuidado |

Cada estilo tem um ticket próprio com tokens, legenda, movimento, som, blocos exclusivos, cenas e prova. Mas vários deles pedem as **mesmas capacidades novas** do motor (um papel de fonte manuscrita, texturas de fundo, entradas de palavra, regras de nicho). Fazer isso uma vez aqui evita 10 implementações paralelas e incompatíveis.

**Regra de ouro dos 10 estilos:** cada um precisa ser reconhecível **num quadro parado sem a pessoa**. Se a vitrine de dois estilos puder ser trocada sem ninguém notar, um deles ainda não está pronto.

## Objetivo
Deixar o motor pronto para os 10 estilos: schema, CSS, legenda, fundos, ornamentos, regras de nicho, credencial profissional, escolha do estilo e a proposta de SFX, sem mudar em nada os 4 estilos de hoje.

## Escopo

### 1. Schema e tokens (`estilo.schema.json`, `estilo.ts`, `TOKENS.md`)
Todos opcionais, com padrão igual ao comportamento atual (um estilo sem eles sai idêntico):

- **Papel de fonte `manuscrita`** (`tokens.fontes.manuscrita`) → `--fonte-manuscrita`, `--peso-manuscrita-normal/forte`. Usado em Estúdio Noir (pincel), Diário de Cinema (caligrafia), Caderno de Receita, Planta Baixa (letra de arquiteto), Lousa (giz) e Autos (assinatura). Sem o papel, cai na `display`.
- **Papel de fonte `numeros`** (`tokens.fontes.numeros`) → `--fonte-numeros`. Usado por `card-numero`, `numero-gigante`, `numero-pontos` e pelos contadores novos (Pregão: matriz de pontos; Placar: condensada de placar). Sem o papel, cai na `display`.
- **Brilho do destaque** (`tokens.tipografia.brilho_destaque`: `{ cor, raio_px, intensidade }`) → `--brilho-destaque`: `text-shadow` em camadas (núcleo + halo largo) na palavra de destaque, no gancho e na ênfase. Estúdio Noir (vermelho), Pregão (âmbar de LED), Diário de Cinema (lilás fraco na manuscrita). Contraste no QA medido no núcleo, não no halo.
- **`tokens.textura`** ganha valores novos, cada um um gerador determinístico em SVG/CSS em `pacote/motion/fundos/` (um arquivo por textura, só tokens, sem imagem externa, sem rede):
  - `prancheta` — cinza-claro, sombras diagonais de janela (persiana, 4–6 faixas suaves, ângulo do estilo), grade técnica quadrada com malha fina e grossa e cruzetas nas interseções (Estúdio Noir);
  - `papel-ecg` — papel milimetrado de eletrocardiograma, grade de 1 mm e 5 mm (Prontuário);
  - `papel-oficio` — papel levemente amarelado, margem com furos de grampo e número de folha (Autos);
  - `led-escuro` — preto com grade de pontos apagados de painel de LED (Pregão);
  - `papel-pautado` — caderno pautado com margem vermelha e manchas suaves (Caderno de Receita);
  - `piso-emborrachado` — preto com grânulos e faixas de demarcação (Placar);
  - `papel-manteiga` — papel vegetal sobre planta, com linhas de construção apagadas (Planta Baixa);
  - `quadro-giz` — verde de lousa com marcas de apagador e pó de giz (Lousa);
  - `linho` — trama de tecido cru com variação de tom muito leve (Sessão).
  Toda textura respeita o QA de contraste (texto medido contra o pior ponto da textura) e o custo por quadro do V10.
- **`tokens.ornamento`** ganha `pincel` (traço de pincel seco), `carimbo` (tinta com falhas), `cota` (linhas de cota de desenho técnico), `fita-adesiva` (fita de papel segurando cards e fotos), `giz` (traço com falhas e pó) e `organico` (formas arredondadas que respiram). Cada valor muda o traço dos blocos de anotação à mão (`seta-desenhada`, `circulo-desenhado`, `sublinhado-desenhado`, `moldura-tracejada`, `palavra-riscada`) como o `rabisco` do V04 já faz.
- **`quando_usar` + `nichos`** (lista de etiquetas: `saude`, `direito`, `financas`, `culinaria`, `fitness`, `imoveis`, `educacao`, `psicologia`, `negocios`, `historia-pessoal`...) para o agente sugerir o estilo.
- **Opções pequenas pedidas pelos tickets de estilo** (todas opcionais, padrão = comportamento de hoje):

  | Campo | Valores | Quem pede |
  | --- | --- | --- |
  | `tokens.tipografia.destaque` | + `manuscrita`, `cor`, `sublinhado` | V21, V25, V26, V28, V29 |
  | `tokens.tipografia.marca_texto` | `true`: a tarja vira marca-texto irregular que passa da esquerda para a direita | V24 |
  | `tokens.tipografia.tarja_inclinacao_graus` | −10 a 10 | V27 |
  | `tokens.tipografia.tracking_titulo` | 0 a 0,2 em | V28 |
  | `tokens.tipografia.textura_texto` | `nenhuma`, `giz` | V29 |
  | `tokens.fontes.extra` → `--fonte-extra` | quinta família (condensada, mono de apoio) | V22, V25 |
  | `tokens.fontes.<papel>.eixos` | eixos de fonte variável (`SOFT`, `wdth`...) baixados pelo `estilo fontes` | V26 |
  | `tokens.faixa_seguranca`, `tokens.moldura` | `true` / `madeira` | V27, V29 |
  | `movimento.punch_in.modo` | `seco` (hoje), `deriva` (zoom lento contínuo) | V22, V28, V30 |
  | `movimento.ritmo.cortar_na_batida` | `true`: cortes e entradas no BPM da faixa escolhida | V27 |
  | `movimento.respiracao` | `{ inspirar_s, expirar_s }`: relógio das formas em repouso | V30 |
  | `legenda.progressiva.filete_lado` | `todo` (hoje), `esquerda` | V23 |
  | `legenda.progressiva.opacidade_fundo` | aceita `0` (sem caixa) | V28, V30 |
  | `camera_e_legenda.looks.proteger` | `pele` (hoje), `comida` | V26 |
  | `som.respeitar_ambiente` | `true`: a trilha baixa onde o áudio original tem som forte (cozinha, rua) | V26 |
  | `extras[].manter_ambiencia_db` | volume do áudio original do B-roll (hoje é mudo) | V22 |
  | plano: `arco[]` | tom emocional por trecho (`baixo`, `neutro`, `alto`) que guia looks e trilha | V22 |
  | colagem: `moldura` | + `grampo` | V24 |
  | ilustrações (V18): `render` | `chapado` (hoje), `pb-sombra`, `traco-clinico`, `traco-tecnico`, `led`, `aquarela`, `giz`, `contorno-neon` | V21, V23, V25–V30 |

### 2. Legenda (`legenda-palavra-ativa`, `legenda.ts`, schema)
- **`legenda.entrada_palavra`** (vale nos três tipos de hoje e no novo): `seca` (padrão, como hoje) · `fantasma` (a palavra entra ~115% maior, a 40% de opacidade, deslocada 0,15 em e com desfoque, e assenta em 180–220 ms; R6) · `acender` (aparece a 45% e acende para 100% em 2–3 quadros, sem movimento; R7) · `datilografia` (letra a letra com cursor; Autos) · `led` (pontos acendem em varredura; Pregão) · `giz` (traço revelado da esquerda para a direita com pó; Lousa) · `tinta` (tinta escorre e assenta; Caderno de Receita) · `brisa` (fade de 400 ms com leve subida; Sessão).
- **`legenda.disposicao`**: `linha` (padrão) · `escada` (1–3 palavras por linha, linhas deslocadas alternando o alinhamento, como "And to / Be honest / *the decision*" no R6) · `pilha` (a frase cresce para baixo e some inteira no fim).
- **Tipo novo `composicao`** (R7, usado pelo Diário de Cinema e opcional em outros): cada frase vira uma composição tipográfica em que o **papel da palavra** define a fonte e o tamanho:
  - `ligacao` (artigos, preposições, conectivos: pequena, ~0,45×);
  - `chave` (o substantivo ou verbo que carrega a frase: grande e pesada, ~1,6×);
  - `emocao` (a palavra de sentimento: manuscrita, ~1,4×);
  - `virada` (a palavra que muda o rumo: condensada caixa alta ou itálica pesada, ~1,5×);
  - `normal` (o resto).
  O agente marca os papéis no plano (`legenda.composicao[]`, uma entrada por frase com `palavras[].papel`); sem marcação, uma heurística em PT-BR (lista de palavras de ligação + a palavra mais longa vira `chave`) monta uma composição aceitável. O motor de layout encaixa as palavras com sobreposição leve controlada (nenhuma letra cobre outra mais que 8% da altura), centraliza no eixo de 540 px e respeita o rosto, a safe zone e o `desequilibrio-horizontal` do V11. Máximo de 7 palavras por composição; a frase longa quebra em duas composições.
- **Âncora da legenda** (`legenda.ancora` no estilo e `legenda.trechos[].ancora` no plano): `safe` (padrão, como hoje) · `peito` (abaixo do queixo, pelo `rosto.json`) · `arco-cabeca` (as palavras seguem um arco acima da cabeça) · `cenario` (veja o item 3).
- QA novo `legenda-composicao`: legibilidade (fonte mínima de 30 px na tela para `ligacao`), sobreposição, rosto, safe zone, palavra fora da fala.

### 3. Texto preso ao cenário (`plano-cenario`)
O agente marca, numa folha de quadros de um plano parado, os 4 cantos de uma superfície (mesa, parede, chão, bancada, céu); o motor projeta a composição nesse plano com `matrix3d` (perspectiva correta). Só vale em plano com câmera parada: o `rastrear` mede o movimento do quadro e recusa com `plano-cenario-instavel` se passar do limiar. Usado no Diário de Cinema (texto deitado na mesa, como no R7), no Caderno de Receita (rótulos na bancada) e na Planta Baixa (cota no chão).

### 4. Regras de nicho e credencial profissional
- **`regras_conteudo`** no estilo (opcional): `{ conselho, norma, proibidos[], exigidos[], aviso_padrao }`. O agente confere o roteiro (ou a transcrição) contra a lista antes de editar e o QA gera avisos `regra-nicho-<id>` com o trecho e o tempo: promessa de resultado ("garantido", "100%", "cura"), sensacionalismo, depoimento de paciente/cliente, preço de consulta, recomendação de compra de ativo etc., conforme o nicho. **É aviso, nunca bloqueio, e nunca reescreve a fala**: a decisão é do criador.
- **Credencial no `perfil.md`**: campos `conselho` (CRM, CRO, OAB, CRP, CRN, CREF, CRECI, CAU, CRC...), `registro` e `especialidade`/`rqe`. Bloco novo `assinatura-profissional`: nome + conselho/UF + número (+ RQE quando o nicho pede), discreto, no terço inferior, nos primeiros 3 s e/ou no fim. O estilo diz se é obrigatório (`regras_conteudo.exigidos: ["credencial"]`) e o QA avisa `credencial-ausente` se o perfil não tiver os campos.
- Selo de rodapé opcional (`aviso_padrao`, ex.: "Conteúdo informativo. Não substitui uma consulta.") no último segundo ou no CTA.

### 5. Escolha do estilo entre 14
- `references/sistema-de-estilos.md` ganha uma **árvore de decisão** curta: nicho do criador (pelo `perfil.md` e pelo roteiro) → tom (autoridade, energia, intimidade, calma) → material disponível (B-roll, prints, só a fala). O agente sugere **um** estilo e no máximo uma alternativa, com o motivo em uma linha.
- `estilo listar --json` devolve `nichos` e `quando_usar`; teste: cada um dos 14 estilos tem `quando_usar` que cita pelo menos um "evite" apontando para outro estilo.
- Aprendizado: o estilo escolhido pelo criador vira preferência (`estilo/padrao`), como já acontece com a legenda.

### 6. Afinidade e catálogo
- Cada bloco do catálogo ganha (ou revisa) `estilos` com os 14 ids. Padrão para os novos: tudo que é neutro (legenda, `lista-progressiva`, `card-numero`, interfaces do V08, cenas do V10) vale em todos; efeitos de energia alta (glitch, neon, espalhado, clones) ficam fora de Prontuário, Autos, Sessão e Lousa. Cada ticket de estilo fecha a sua lista.
- O `plano validar` recusa bloco fora da afinidade (já existe `forcar_estilo` com nota).

### 6b. Gravação por estilo
- O estilo pode trazer `gravacao.dicas` (texto para o `tomadas`), `gravacao.planos_extra` (lista de B-roll por tipo de frase, V22) e limiares próprios para o `conferir-gravacao` (ex.: `fundo-claro-para-noir` no V21).

### 7. Proposta de som (só a lista, sem baixar)
Famílias novas pedidas pelos estilos, no formato do V12 (Freesound CC0 e Kenney CC0, conferidos item a item, com reservas): `pincel` (traço seco), `carimbo`, `maquina-escrever`, `assinatura` (caneta no papel), `bipe-monitor` (monitor cardíaco, curto e limpo), `sino-pregao`, `ticker` (letreiro), `cronometro` (bipe de intervalo), `apito`, `anilha` (impacto metálico), `giz`, `apagador`, `lapis-papel`, `regua`, `timer-cozinha`, `taca` (sino suave), `tigela-tibetana`, `respiracao`. Arquivo: `docs/v2/tickets/V20-proposta-sfx.md`. **O download só acontece depois da aprovação do dono**, como no V12.

**Trilhas:** o acervo tem 15 faixas em 12 climas (energético, lo-fi, tenso...). Os estilos pedem climas que não existem: `cinematico-escuro`, `piano-cinematico`, `pos-rock`, `ambiente-limpo`, `corporativo-leve`, `jazz-discreto`, `noticiario`, `acustico-alegre`, `bossa`, `treino-eletronico`, `trap`, `lounge`, `house-suave`, `lo-fi-estudo`, `ambiente-calmo`, `piano-suave`, `natureza`. A mesma proposta lista ~2 faixas por clima novo (CC0 ou licença compatível com revenda, conferida item a item), com BPM, viradas e loudness medidos como no T17.

### 8. Vitrine comparativa
`ferramentas/vitrine` ganha o modo `--estilos <lista>`: o mesmo trecho do caso 1 (15 s) em cada estilo, numa folha de contato com um quadro-chave por estilo e um MP4 2×2 por grupo de 4. Serve de prova para os tickets V21–V30.

## Fora do escopo
- Os tokens, blocos e cenas de cada estilo (V21–V30).
- Qualquer geração de imagem ou vídeo por IA (DV6).
- Saídas 16:9 e 1:1 (DV6).

## Critérios de aceite
- [x] Os 4 estilos atuais renderizam idênticos: `ferramentas/v20/regressao.ts --comparar`, 832 quadros (blocos do catálogo, cenas, legendas e layouts nos 4 estilos) contra a linha de base de antes do V20; só muda `pop-cor/bloco/pilula-morph@0.60`, que já variava entre duas execuções sem mudança nenhuma (mola no meio da transição).
- [x] Os 9 fundos novos renderizam sem rede, de forma determinística, abaixo de 120 ms por quadro (+10 a 25 ms medidos); folha com os 9 em `testes/saidas/v20/fundos.png` (contraste do pior caso 9,5–16:1, em `fundos.json`). Ornamentos em `testes/saidas/v20/ornamentos.png`.
- [x] As 8 entradas de palavra e as 3 disposições funcionam nos 3 tipos de legenda atuais (folha `testes/saidas/v20/legendas.png`); o tipo `composicao` passa o QA `legenda-composicao` nos 3 vídeos do corpus com e sem papéis marcados, nos 4 estilos (24 de 24: `ferramentas/v20/composicao-corpus.ts`). Na rodada 1 o Tech/Mono falhava (ligação a 28 px numa legenda de 51 px): a ligação padrão agora sobe até 30 px; um `tamanho_pct` escrito no estilo fica e o QA avisa.
- [x] `plano-cenario`: a deriva é medida só no retângulo da superfície (a pessoa que se mexe não conta) e superfície lisa conta como parada. Nos vídeos de tripé do corpus e do V13, a parede no alto dá 0 px na maioria das janelas de 3 s; o vídeo do WhatsApp (câmera na mão) dá 54–68 px e é recusado (`plano-cenario-instavel`). **Limite:** a medida é em passos de 8 px (fundo a 135 px de largura), então “≤ 2 px” vale como “sem deslocamento medível”, não como medida fina; o texto não segue a superfície (é fixo), por isso só entra em tripé.
- [x] Regras de nicho: "resultado garantido" gera `regra-nicho-promessa` no tempo certo; perfil sem CRM gera `credencial-ausente` (`testes/regras-nicho.test.ts`, 12 testes; as regras do Prontuário chegam no V23, o teste usa as do ticket).
- [x] A árvore de decisão sugere o estilo esperado em 14 de 14 roteiros-exemplo (um por estilo, os 10 novos com os nichos dos tickets) (`testes/escolha-estilo.test.ts`).
- [x] Lista de SFX entregue para aprovação: `V20-proposta-sfx.md` (o conjunto inteiro não cabe no teto de 100 MB do acervo; opções A–D na seção 9).
- [x] `npm test` e `npm run typecheck` passam.

## Entrega (2026-12-08)

- **Schema e tokens:** `estilo.schema.json`, `estilo.ts`, `TOKENS.md` (texturas, ornamentos, papel `manuscrita`, `nichos`, `regras_conteudo`, `gravacao`, campos da legenda). Os 4 estilos-base ganharam `nichos` e um "Evite" no `quando_usar`.
- **Fundos e ornamentos:** `texturas.ts` (`declaracaoTextura`, usado por `layout.ts`, `colagem.ts` e `cenaCheia`); perfis de traço em `seueditor-bloco.js` (`SE.traco`, `SE.aplicarTraco`) nos 6 blocos desenhados à mão.
- **Legenda:** `legenda.ts` e `legenda-palavra-ativa` (8 entradas, escada e pilha, tipo `composicao` com papéis, âncoras peito/arco-cabeça/topo); QA `legenda-composicao`; `legenda.ancora` e `legenda.papeis` no plano.
- **Texto no cenário:** `plano-cenario.ts` + bloco `texto-no-cenario` (homografia dos 4 cantos; recusa com câmera andando ou cantos ruins).
- **Regras de nicho:** `regras-nicho.ts`, credencial no `perfil.ts`, bloco `assinatura-profissional` (o `compor` preenche com o perfil.md), `estilo regras`, avisos no `qa`.
- **Escolha:** `escolha-estilo.ts` + `estilo sugerir`; árvore em `references/sistema-de-estilos.md`; `SKILL.md` (passo 1 e avisos).
- **Gravação:** `conferir-gravacao --estilo` (`fundo-claro-para-estilo`), `tomadas --estilo` (dicas e planos extras).
- **Afinidade:** enum `estilos` do catálogo com os 14 ids; afinidades novas para os blocos citados pelos tickets V21–V30.
- **Vitrine comparativa:** `ferramentas/vitrine/vitrine.ts --estilos a,b,... --roteiro v20` (grupos de 4 em grade 2×2 e `estilos.png` com um quadro-chave por estilo).
- **Ferramentas:** `ferramentas/v20/` (`regressao.ts`, `fundos.ts`, `ornamentos.ts`, `legendas.ts`, `composicao-corpus.ts`).
- **Contrato completo (rodada 2, 2026-12-08):** entraram os 5 campos que faltavam na lista do item 1: `tokens.fontes.<papel>.eixos`, `tokens.ilustracoes.render`, `arco[]` no plano, `extras[].manter_ambiencia_db` e a moldura `grampo`. Validam e recusam o que não faz sentido (`wght` nos eixos, ambiência num print, grampo fora da janela, arco sobreposto); no plano avisam `recurso-ainda-sem-efeito` até o ticket do estilo ligar o efeito (`testes/contrato-v20.test.ts`).
- **Ficam para os tickets de estilo:** âncora `cenario` da legenda e `trechos[].ancora` (V21/V22); eixos de fonte (V26); punch-in de deriva, `cortar_na_batida`, `respeitar_ambiente`, proteção de comida e moldura (cada estilo liga o seu); o conteúdo de `regras_conteudo`, `gravacao` e a lista de afinidade de cada estilo.

## Ponto que precisa de você
- **Ampliar a DV2** para os 10 estilos novos (hoje ela fecha em 4).
- **Aprovar a lista de SFX** antes do download.
- **Revisar as regras de nicho** dos estilos regulados (Prontuário, Autos, Pregão, Caderno de Receita na parte de nutrição, Placar, Sessão) com alguém da área. O produto avisa; não dá parecer jurídico nem ético.
