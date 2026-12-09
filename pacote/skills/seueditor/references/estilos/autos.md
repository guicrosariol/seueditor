# Estilo Autos (direito)

O vídeo é **um processo sendo montado no papel**: folha de ofício, numeração de folhas no canto
("fls. 03") que avança a cada seção, legenda datilografada numa tira de papel, artigo de lei com o
marca-texto passando sob o trecho citado, carimbo que bate na tela e, no fim, a assinatura à caneta
com o número da OAB. Tom de autoridade clara, com um toque de humor seco.

Use para advogados, contadores, despachantes e consultores (consumidor, trabalhista, previdenciário,
família, tributário; "você sabia que tem direito a…", prazos, golpes, contratos). Evite em conteúdo
motivacional, tutorial de software e finanças de mercado.

## Regras de direção

1. **Texto de lei só com fonte.** No `artigo-de-lei`, o `texto` só entra se veio do roteiro ou de um
   arquivo do usuário: ponha `"texto_fonte": "roteiro"` (ou `"arquivo"`) e copie o texto **literal**.
   Sem a fonte, deixe `texto` vazio e escreva um `resumo` curto (o bloco mostra "em resumo:"). Nunca
   escreva texto de lei de memória: o `compor` recusa o texto sem fonte (`texto-de-lei-sem-fonte`).
   Ponha em `trecho` as palavras exatas que a fala cita e em `marca_s` o instante (relativo ao bloco)
   em que a fala chega nelas: o marca-texto passa ali.
2. **Uma folha por seção.** Em cada virada de assunto, uma `folha-passando` começando no quadro do
   corte, com o número seguinte (é transição: não conta no teto da assinatura). A `folha-dos-autos`
   (camada fixa do início ao fim, com `trocas` nos mesmos instantes, relativos ao início dela) conta como
   um bloco de assinatura: use quando couber no teto. Três a cinco folhas num vídeo de 60 s; mais que isso
   vira ruído.
3. **O carimbo é o veredito.** `carimbo-decisao` só na conclusão de um ponto ("DEFERIDO",
   "INDEFERIDO", "GOLPE", "PRAZO", "NULO", "URGENTE"; até 12 letras). No máximo um a cada 8 s (o QA
   avisa `autos-carimbos-seguidos`). `cor: "auto"` escolhe azul para DEFERIDO/VÁLIDO e vermelho para o
   resto. Com `papel: true` o carimbo sai sobre uma folha (para quando o fundo atrás é a pessoa).
4. **Prazo é calendário.** "7 dias", "30 dias úteis": `prazo-calendario` com `dias` e, se o prazo é
   em dias úteis, `dias_uteis: true` e `comeca_em` (dia da semana do 1º dia): os fins de semana saem
   riscados "não conta". Com o teto da assinatura já usado, o prazo vai num `card-numero`.
5. **"Você tem direito se…" é `quesitos`.** De 2 a 4 itens curtos (até 40 letras), na ordem da fala.
   `marcados` vazio marca todos; use "1,3" quando a fala diz que um dos itens **não** vale. Com o teto
   já usado, uma `lista-progressiva` com `marcador: "check"`.
6. **Credencial no fim, aviso junto.** Termine com a credencial na tela e uma `assinatura-profissional`
   com `modo: "aviso"` (o aviso padrão do estilo). A `assinatura-oab` (o `compor` preenche nome e "OAB/UF
   000.000" com o perfil.md) é a versão do estilo; quando o teto da assinatura já foi usado, a
   `assinatura-profissional` também vale como credencial. Sem conselho e registro no perfil.md, o QA avisa.
7. **Marca-texto nas palavras-chave.** A legenda marca em amarelo as palavras que o plano marca como
   chave; o `enfase-palavra` e o `gancho-cinetico` usam a tarja como marca-texto. Uma ou duas por
   frase, nunca a frase toda.
8. **A pessoa vira foto grampeada.** Quando um bloco ocupa a área livre (artigo, quesitos, carimbo
   com papel), o layout `janela-fundo-claro` põe o vídeo da pessoa como foto grampeada numa folha. Nos
   prints do usuário (conversa, contrato, boleto), use a colagem com `moldura: "grampo"` (folha
   grampeada) ou `"clipe"` (clipe de metal, o `clipe-print` do ticket) e `destaque` na linha citada.
9. **Sigilo.** Print com nome, CPF ou número de processo de cliente: avise o usuário e sugira desfocar
   com o `zoom-em-detalhe` antes de usar. Não escreva o nome do cliente em nenhum bloco.
10. **Looks:** só `pb`, e só para "antigamente / a lei antiga". Nada de look colorido.

## Assinatura

Os blocos desenhados para o Autos. São a marca do estilo: entram **nos momentos mais fortes** (o artigo
que decide o caso, o veredito), no máximo 1 a cada 30 s (2 num vídeo de 1 min; o QA avisa
`assinatura-excesso`). A `folha-passando` é transição e não conta no teto.

| Bloco | Para quê |
| --- | --- |
| `artigo-de-lei` | Norma (Caslon), "Art. 49" (mono), texto datilografado com fonte, marca-texto no trecho; sem fonte, "em resumo:". |
| `carimbo-decisao` | O veredito: carimbo com falhas de tinta, torto, bate com tremor de 2 quadros. |
| `prazo-calendario` | Calendário de mesa que perde as folhas até o prazo; fins de semana riscados em dias úteis. |
| `folha-dos-autos` | Camada fixa "fls. 01" com rubrica no canto superior direito; o número vira em `trocas`. |
| `folha-passando` | Transição: a folha cobre o corte, segura 2 quadros e sobe revelando a cena seguinte. |
| `quesitos` | "( ) … / (X) …": itens datilografados marcados com X de máquina. |
| `assinatura-oab` | A assinatura em manuscrita se desenha (900 ms) sobre a linha; nome e OAB datilografados. |

## O resto do catálogo

Qualquer bloco do catálogo entra, com o acabamento do estilo (papel ofício, Courier datilografada,
marca-texto amarelo). Escolha o bloco que melhor conta cada frase. Combinam bem com direito, por exemplo:
- `mito-fato` (do Prontuário): "mito: o patrão pode descontar…", com a lei como fonte.
- `conta-armada` (da Lousa): a conta da rescisão ou da multa ("40% do FGTS"), conferida.
- `extrato` (do Pregão): a cobrança indevida ou os descontos no salário, linha por linha.
- `ficha-imovel` (do Planta Baixa): os dados de um contrato em linhas "rótulo … valor" (prazo, multa,
  reajuste), só com valores ditos.
- `exercicio-passos` (do Sessão): o passo a passo do que fazer ("junte os prints, registre o B.O.…").

E os da base de sempre: `lista-progressiva` (ou `quesitos`), `card-numero`, `antes-depois` ("lei antiga /
lei nova"), `palavra-riscada`, `sublinhado-desenhado`, `circulo-desenhado`, `seta-desenhada`,
`notificacao` (golpe de WhatsApp), `card-app`, `cta-arroba`.

## Ficam fora

Os efeitos de caráter forte, que o catálogo deixa fora do Autos (o `compor` recusa sem `forcar_estilo`):
`glitch-rgb`, `rasgo-papel`, `grao-filme`, `scanlines`, `titulo-impacto`, `texto-glitch`, `texto-neon`,
`texto-espalhado`, `contorno-pessoa`, `clones-pessoa`, `hud-rastreamento`, `fitas-cruzadas`.

## Cenas e ilustrações

- Todos os padrões de cena entram, com a textura de papel. Combinam bem `pergunta-resposta` ("pergunta do
  cliente / resposta"), `linha-do-tempo` (fases do processo), `comparacao-numeros` (valor cobrado × valor
  devido) e `citacao` (trecho de decisão, com aspas grandes em Caslon). Trecho de decisão também só com fonte.
- Qualquer ilustração entra; as do direito são `balanca` (partes `prato[esquerdo]`, `prato[direito]`, `fiel`, `haste`, `base`,
  `peso`; o prato acendido pende) e `documento` (`documento`, `clausula[n]`, `assinatura`,
  `carimbo`; a cláusula ganha o marca-texto). Os rótulos saem da fala, como em toda ilustração.

## Som

- Trilha: climas `jazz-discreto` e `corporativo-leve` (enquanto o acervo não tem essas faixas, o
  mixar cai para `calmo` e `lo-fi`), −26 dB sob a voz.
- SFX moderados. Na legenda datilografada, o mixar põe **uma tecla por palavra, a −30 dB** (nunca
  mais que isso). O carimbo bate com `impacto-grave`, a folha com `papel`, os quesitos com
  `click-ui`, a tecla com `tecla-ui`. As famílias próprias `maquina-escrever`, `carimbo` e `assinatura`
  entram no estilo quando o acervo for aprovado (com 3 variações cada); até lá tocam a mais próxima.

## Regras de nicho (OAB)

O estilo traz `regras_conteudo` com base no Código de Ética e Disciplina da OAB e no Provimento
205/2021: promessa de resultado ("causa ganha", "100% de sucesso"), captação ("consulta grátis",
preço ou desconto de honorários, "me chama que eu resolvo"), sigilo ("meu cliente", "nome do
cliente") e autopromoção ("o melhor advogado"). **Só avisa**: a fala não é alterada. Mostre os avisos
ao usuário em linguagem simples e deixe ele decidir se corta ou regrava. A lista não substitui a
revisão de um advogado.

## Gravação

Fundo neutro e organizado (estante, parede lisa), luz frontal suave, roupa sóbria. Fale olhando para
a lente, frases curtas; cite o artigo pelo número ("o artigo 49 do Código de Defesa do Consumidor")
e mande o texto do artigo no roteiro, para ele poder aparecer na tela.
