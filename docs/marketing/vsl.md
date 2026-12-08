# VSL do Seu Editor

Rascunho de 2026-12-07. Referência analisada: o vídeo de topo de `fabrica.ninjadasautomacoes.com.br` (22,5 s, 9:16), mais o texto da página de vendas. O vídeo baixado, a transcrição e a folha de quadros ficaram numa pasta temporária, fora do git, porque são conteúdo de terceiros.

---

## 1. Análise da referência

### Roteiro (transcrito) e o que aparece na tela

| Tempo | Fala | Tela |
| --- | --- | --- |
| 0–2 s | "O Claude é péssimo editando vídeo…" | Título fixo no topo: "O Claude é péssimo editando vídeo / A MENOS QUE…" |
| 2–6 s | "…mas se você der pra ele efeitos como este, este e este" | Leque de Reels prontos surgindo em volta dele; transição de rasgo de papel |
| 6–10 s | "com a sua própria marca, você se destaca no feed" | Legenda palavra a palavra, "se destaca" em destaque no topo |
| 10–12 s | "e tem views assim." | Print de Reel com "58.281" views |
| 12–15 s | "Se você quer mais de 100 efeitos de vídeo" | "100+" gigante |
| 15–18 s | "e um jeito de só jogar os seus brutos no Claude Code" | Caixa do Claude com `bruto_1.mp4` e `bruto_2.mp4` |
| 18–21 s | "e ter o seu próprio estilo, sem precisar de CapCut nem do Edits" | Ícones do CapCut e do Edits riscados |
| 21–22,5 s | "agora desce a página e vê tudo o que a fábrica faz." | Cartela "Desce a página e veja tudo" com seta |

### O que funciona (e vamos manter)
1. **Gancho do contra.** "O Claude é péssimo editando vídeo, a menos que…" cita a ferramenta que o público já usa, provoca e abre uma pergunta.
2. **O vídeo é a prova.** Ele foi editado pelo próprio produto. Cada efeito citado aparece na hora em que é falado ("este, este e este").
3. **Inimigo nomeado.** CapCut e Edits riscados. O comprador entende na hora o que está sendo substituído.
4. **Barreira baixa.** "Só jogar os brutos." Nenhuma palavra técnica.
5. **Papel claro.** O vídeo não tenta vender sozinho. Ele só faz a pessoa descer a página.

### O que falta (e vamos melhorar)
1. **Nunca mostra o antes.** A prova mais forte de um editor é o bruto ao lado do editado, e ela não aparece no vídeo. Só aparece mais abaixo, na página.
2. **Não tem dor.** Pula direto para efeitos e views. A dor ("gravei na segunda e na sexta o vídeo ainda está na pasta") só aparece no texto da página.
3. **Não explica por que funciona.** "Efeitos" não convence quem já tentou pedir edição pra IA e recebeu lixo. O mecanismo ("sem a fábrica, a IA adivinha") ficou no texto da página, não na fala.
4. **Prova fraca e solta.** Um print de 58 mil views sem contexto. "Mais de 100 efeitos" no vídeo contra "+400 animações" na página: os números não batem.
5. **Não responde a maior objeção:** "preciso saber programar?". O público vê "Claude Code" e trava.
6. **Diferencial genérico.** "Efeitos + estilo próprio" qualquer concorrente pode dizer. Não há nada que só eles fazem.
7. **Só um formato.** Funciona como teaser de página, mas não serve de anúncio (frio demais) nem de VSL completa.

---

## 2. Nosso posicionamento na VSL

Não brigar por quantidade de efeitos (eles dizem +400; nós temos 34 blocos mais cenas sob medida). Brigar pelo que só o Seu Editor faz e consegue provar na tela:

| Diferencial | Por que importa | Como mostrar |
| --- | --- | --- |
| **Ele enxerga você** (rastreamento de rosto e recorte) | Texto atrás da cabeça, efeito que segue o rosto, legenda que nunca cobre a boca | `texto-atras-pessoa`, `hud-rastreamento`, `callout-rosto` |
| **Confere antes de mostrar** (QA automático) | A IA não entrega legenda cortada nem texto sobre o rosto | Lista de checagens passando, "25 de 25" |
| **Aprende o seu gosto** | "Deixa a legenda menor nos próximos" vale pra sempre | `prompt-digitando` com o pedido e o próximo vídeo já certo |
| **Gráfico que ilustra a frase** (cena sob medida) | Não é efeito aleatório: cada ideia ganha a sua peça | Cena `comparacao-numeros` ou `fluxo-passos` |
| **Roda no Claude, no Codex e no Antigravity** | Usa a assinatura que a pessoa já tem | Três logos (sem riscar nenhum) |
| **Transcrição no seu Mac** | Não sobe o vídeo pra nenhum site | Uma linha, sem exagero |

**Restrições que a VSL precisa respeitar** (D5, D12, DV6): só Mac com Apple Silicon, só vídeo vertical na entrada, sem avatar, voz ou imagem gerada por IA. Isso entra no "pra quem é", nunca escondido.

---

## 3. Três peças, um roteiro-mãe

| Peça | Duração | Onde | Objetivo |
| --- | --- | --- | --- |
| **A. Topo da página** | ~30 s | Hero da landing | Fazer descer a página |
| **B. Anúncio** | ~45 s | Reels/TikTok pago | Parar o dedo e levar ao clique |
| **C. VSL completa** | ~2 min 30 s | Página e retargeting | Vender sozinha |

A e B são cortes da C. Grava uma vez, edita três vezes, **com o próprio Seu Editor** (essa é a prova).

---

## 4. Roteiro C: VSL completa (~2 min 30 s)

Legenda das colunas: **Fala** é o que você diz. **Tela** é o que o Seu Editor põe (nome do bloco entre crases). Trechos entre colchetes são provas que você precisa gerar antes de gravar.

### Bloco 1 · Gancho com prova (0–12 s)

| Fala | Tela |
| --- | --- |
| "Esse vídeo aqui eu gravei no celular, errando, com pausa, do jeito que saiu." | **Bruto puro**, sem legenda, com o erro e o silêncio à vista. Selo `rotulo-pilula`: "BRUTO" |
| "Aí mandei pro Claude e escrevi uma frase:" | `prompt-digitando`: "edita esse vídeo pro reels" |
| "E ele me devolveu… isso." | Corte seco com `glitch-rgb` para a **versão editada**. `texto-atras-pessoa`: "ISSO" |

> Melhoria sobre a referência: em vez de dizer "a IA é péssima", **mostra** o bruto virando vídeo em 10 segundos. O contra vem logo depois, com mais força.

### Bloco 2 · A dor (12–30 s)

| Fala | Tela |
| --- | --- |
| "Se você grava conteúdo, você conhece essa semana:" | `lista-progressiva` vazia |
| "Grava na segunda. Na sexta, o vídeo ainda tá na pasta." | `timeline-editor` parada, arquivos `segunda.mp4`… `sexta.mp4` |
| "Ou paga editor todo mês, ou perde a noite no CapCut ajustando legenda palavra por palavra." | `card-app` do CapCut com `risco` |
| "E o vídeo que não sai é o cliente que não chega." | `enfase-palavra` em "não chega", look `pb` por 1 s |

### Bloco 3 · Por que a IA sozinha edita mal (30–50 s)

| Fala | Tela |
| --- | --- |
| "Aí você pensa: eu já pago o Claude, pede pra ele editar." | `comentario-cta` com a pergunta |
| "Só que sozinho ele não enxerga o vídeo. Ele adivinha." | `hud-rastreamento` desligado, tela cinza |
| "Corta no meio da palavra, joga legenda em cima da sua boca e põe animação aleatória." | Cena sob medida `antes-depois`: lado ruim (legenda sobre a boca) |
| "O problema não é a IA. É que ninguém ensinou ela a editar." | `titulo-impacto`: "NINGUÉM ENSINOU" |

> Melhoria: aqui entra o mecanismo que a referência deixou só no texto da página. É o argumento que desarma quem já tentou e se frustrou.

### Bloco 4 · O mecanismo (50–1:20)

| Fala | Tela |
| --- | --- |
| "O Seu Editor ensina. Ele é um pacote que você instala no seu agente, e o agente passa a editar como um editor de verdade, em cinco passos." | Logo + `cena fluxo-passos` com 5 casas |
| "Um: escuta tudo e tira silêncio, erro e frase repetida. Fica sempre a última tentativa." | Waveform com os trechos saindo |
| "Dois: enxerga o seu rosto. Por isso consegue pôr o texto atrás da sua cabeça…" | `texto-atras-pessoa` |
| "…e nunca põe nada em cima da sua boca." | `hud-rastreamento` ligado ("ROSTO 0,93"), zona proibida desenhada |
| "Três: planeja frase por frase. Cada ideia ganha uma peça: número vira contador, lista vira lista, comparação vira antes e depois." | `card-numero`, `lista-progressiva`, `antes-depois` em sequência rápida (densidade `intenso`) |
| "Quatro: põe som em cada movimento e deixa o áudio no volume certo pro Instagram." | SFX audíveis; `rotulo-pilula`: "−14 LUFS" (opcional, para o público técnico) |
| "Cinco, e é isso que ninguém faz: antes de te mostrar, ele confere o vídeo quadro por quadro. Legenda cortada, texto em cima do rosto, cor sem contraste. Se achar erro, ele mesmo corrige." | `lista-progressiva` variante `check` passando; selo "25 de 25" |

### Bloco 5 · Demonstração (1:20–1:45)

| Fala | Tela |
| --- | --- |
| "Olha o mesmo pedido em vídeos diferentes." | `layout grade` com 4 vídeos |
| "Um tutorial…" | [ANTES/DEPOIS 1: `testes/saidas/v13/4-tutorial…`, estilo Editorial] |
| "…uma dica rápida…" | [ANTES/DEPOIS 2: `1-tres-coisas-celular`, Tech/Mono] |
| "…um vídeo de oferta." | [ANTES/DEPOIS 3: `3-errado-certo-marca`, Pop/Cor] |
| "Catorze estilos prontos, do creator ao médico, ao advogado e à cozinha, com as suas cores, a sua fonte e o seu @." | Troca de estilo no mesmo trecho: Creator, Editorial, Pop/Cor, Prontuário, Caderno de Receita, Lousa (folha de contato em `testes/saidas/integracao/vitrine/estilos.png`) |

> Melhoria: a referência mostra efeitos soltos. Aqui é sempre **antes e depois do mesmo vídeo**, com cliente e nicho diferentes. Use só vídeos reais (seus ou de quem testou, com autorização).

### Bloco 6 · Aprende o seu gosto (1:45–2:00)

| Fala | Tela |
| --- | --- |
| "E se você não gostar de alguma coisa, é só falar." | `prompt-digitando`: "a legenda tá grande, deixa menor nos próximos" |
| "Ele refaz só aquilo, e lembra. O próximo vídeo já sai do seu jeito." | Antes/depois da legenda; `notificacao`: "Preferência salva" |

### Bloco 7 · Pra quem é (2:00–2:12)

| Fala | Tela |
| --- | --- |
| "Você não precisa saber editar nem programar. É só conversar em português." | `lista-progressiva` `check` |
| "Precisa de um Mac com chip da Apple e de uma assinatura do Claude, do ChatGPT ou do Gemini que você já tem. E grava em pé, vertical, no celular." | Três logos + ícone de Mac |

> Melhoria: a referência não responde a objeção "preciso programar?". Aqui ela é respondida, e a restrição do Mac aparece antes da oferta, o que evita reembolso.

### Bloco 8 · Oferta e CTA (2:12–2:30)

| Fala | Tela |
| --- | --- |
| "Você instala uma vez, arrastando um arquivo pro seu agente e escrevendo 'instala'." | `cena fluxo-passos`: Arrasta → Instala → Edita |
| "[PREÇO] em pagamento único, com [N] dias de garantia. Se não editar o seu vídeo do jeito que eu mostrei, você pede o dinheiro de volta." | `card-numero` com o preço; selo de garantia |
| "O seu próximo vídeo já tá gravado. Falta quem edite. Clica no botão aqui embaixo." | `cta-arroba` com `botao_depois`; seta para baixo |

---

## 5. Roteiro A: topo da página (~30 s)

Corte do roteiro C. Mantém o formato da referência (só faz descer a página), mas abre com a prova.

> **[Bruto, 2 s]** "Gravei isso no celular, com erro e tudo."
> **[`prompt-digitando`]** "Mandei pro Claude: edita esse vídeo."
> **[Corte seco para o editado]** "E ele me devolveu isso."
> **[`texto-atras-pessoa`, `hud-rastreamento`, `card-numero`]** "Cortou as pausas, pôs texto atrás de mim, efeito que segue o meu rosto e som em cada animação."
> **[`card-app` do CapCut com risco]** "Eu não abri o CapCut. Não arrastei nada numa linha do tempo."
> **[Logo + três hosts]** "Isso é o Seu Editor. Ele ensina o seu Claude, Codex ou Antigravity a editar como um editor de verdade."
> **[Cartela com seta]** "Desce a página e vê o antes e depois de cada vídeo."

Cerca de 75 palavras, o que dá uns 28 a 30 s em ritmo de Reels.

---

## 6. Roteiro B: anúncio (~45 s)

Para público frio, o gancho precisa funcionar sem som e nos primeiros 2 s. Teste três aberturas com o mesmo miolo (blocos 1, 4 resumido e 8):

1. **Contra:** "Pedi pro Claude editar meu vídeo. Ficou horrível. Aí eu ensinei ele." *(versão melhorada do gancho da referência, agora com virada)*
2. **Prova:** bruto e editado lado a lado (`layout metade-superior`), texto fixo: "Mesmo vídeo. Eu só escrevi uma frase."
3. **Dor:** "Se você tem vídeo gravado parado na pasta, assiste isso."

---

## 7. Direção de gravação

- Grave em **uma tomada só**, de propósito com uma ou duas pausas e um erro no bloco 1: o bruto é a prova. Use `seueditor tomadas` para gerar a lista de tomadas a partir deste roteiro.
- Grave os blocos 2 a 8 como **clipes separados**. O Seu Editor junta na ordem (D15).
- Grave a tela real do Claude, do Codex e do Antigravity rodando a edição. Vira B-roll (D16) e prova que não é montagem.
- Edite a VSL **com o Seu Editor**, estilo Creator ou Editorial, densidade `intenso` nos blocos 4 e 5 e `padrao` no resto. No fim da VSL, diga: "este vídeo foi editado pelo Seu Editor".

## 8. Provas para juntar antes de gravar

- [ ] 3 pares antes/depois reais (os da bateria V13 servem se você autorizar o uso).
- [ ] Tempo real de uma edição, do pedido ao MP4, medido no Mac de um comprador típico. Só cite o número se for verdade em máquina comum.
- [ ] Gravação de tela do ciclo "deixa a legenda menor nos próximos".
- [ ] Preço, garantia e o que entra no pacote.
- [ ] Opcional: resultado de views ou depoimento **com contexto** (quem, nicho, antes e depois). Evite um print solto como o da referência.
