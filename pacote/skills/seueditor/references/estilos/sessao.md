# Estilo Sessão (`sessao`)

Um consultório com luz de fim de tarde: areia, argila e sálvia sobre linho, **formas orgânicas que
respiram** no ritmo de uma respiração lenta (4 s para entrar, 6 s para sair), legenda que aparece como uma
brisa, **pausas preservadas** em vez de cortadas e perguntas que ficam na tela para o espectador responder
por dentro. É o único estilo em que a edição **desacelera de propósito** (ritmo `calmo`: 6 a 15 eventos
por minuto).

## Quando usar
- Psicologia, terapia, ansiedade, relacionamentos, autoconhecimento, maternidade, luto, meditação,
  autocuidado, espiritualidade não religiosa. Tom acolhedor, íntimo e sem pressa.
- Evite em conteúdo que precise de energia e ritmo (use os outros estilos), em saúde clínica com exames e em
  história pessoal com virada dramática (Estúdio Noir).

## As 5 regras de direção
1. **Menos é o estilo.** Um evento a cada 4 a 10 s basta. Entre dois blocos, deixe a pessoa falar. Nada
   de dois blocos de texto na mesma tela.
2. **Só o que foi dito.** Toda palavra na tela sai da fala: a pergunta como foi feita, a emoção como foi
   nomeada, os passos como foram contados. Nunca invente uma emoção, um passo ou um tempo.
3. **Pausa não é erro.** O corte mantém o silêncio de quem pensa (até 1,8 s). Não peça corte de pausa
   no Sessão. O `densidade` não conta essas pausas como "trecho parado".
4. **A respiração não se corta.** O `respire-comigo` vai sobre um trecho contínuo da gravação, do começo
   da condução ao fim do último ciclo. O QA reprova corte dentro dele (`sessao-respire-com-corte`).
5. **Marque sem apontar.** No lugar de setas, sublinhados à mão e círculos, use a `linha-calma`. Nada de
   pulo, batida, flash ou zoom rápido.

## Legenda
- Linear, sem caixa: Figtree 600, 54 px, caixa original, grafite com contorno creme de 8 px, sem sombra
  (grafite garante o contraste em sala clara; o contorno creme, sobre roupa ou fundo escuro). Cada palavra entra como uma brisa (sobe um pouco
  e aparece em 0,4 s) no momento em que é dita. Até 2 linhas de 4 palavras.
- **Palavra de emoção:** marque no plano e ela troca para Literata itálico (1,12×):
  `"legenda": { "papeis": [{ "palavra": "culpa", "papel": "emocao" }] }`. Só uma por frase, e só uma
  emoção que a pessoa disse.
- Durante o `respire-comigo` (a fala é a contagem) e a `pergunta-para-voce` (a pergunta em tela cheia já é a fala) a legenda some sozinha. Use `"legenda": "manter"` no
  evento se a condução tiver instrução importante.

## Assinatura
Os blocos desenhados para o Sessão. São a marca do estilo: entram **nos momentos mais fortes** (a
respiração conduzida, a pergunta que fica, a emoção nomeada), no máximo 1 a cada 30 s (2 num vídeo de 1 min;
o QA avisa `assinatura-excesso`). As `formas-respirando` também contam: prefira um trecho longo a várias
entradas curtas.

| Bloco | Camada | Quando |
| --- | --- | --- |
| `formas-respirando` | sobreposto (tela toda) | Ambiente: 2 ou 3 formas orgânicas nas bordas que respiram no relógio do estilo, nos trechos de fala sem outro bloco. `posicao: "fundo"` faz um fundo de linho (a pessoa sai) para um card ou cena. Sem SFX. |
| `respire-comigo` | tela cheia | A pessoa conduz uma respiração ("inspira comigo... solta"). `texto_inspirar` e `texto_expirar` com as palavras que ela usa; 1 a 3 ciclos (11,2 s a 32 s). A pessoa fica numa janela redonda (`pessoa: "janela"`). |
| `pergunta-para-voce` | tela cheia | Pergunta dita direto ao espectador ("Qual desses você acreditava?"). Estique o bloco 2 a 4 s além da fala, para a pessoa responder por dentro. |
| `nomeando-emocao` | sobreposto | A emoção nomeada ("isso é culpa"), com o halo da cor da família dela (tabela abaixo). `vizinhas` só se a pessoa disser outras emoções. |
| `linha-calma` | sobreposto | Uma frase curta dita (até 36 caracteres) com uma linha ondulada que se desenha devagar embaixo; sem `frase`, só a linha, para separar duas partes. |
| `exercicio-passos` | sobreposto | Exercício ou sequência numerada dita (técnica 5-4-3-2-1, "primeiro... segundo..."): um passo por vez no mesmo card. Ponha em `marcas_s` o instante (desde o início do bloco) em que cada passo é dito. `tempos` só se a pessoa disser ("30 segundos"). |

## O resto do catálogo
Qualquer bloco do catálogo entra, com o acabamento do estilo (linho, argila e sálvia, Literata e Figtree,
entradas lentas). Escolha o bloco que melhor conta cada frase, sem perder a calma (regra 1). Combinam bem
com terapia e autocuidado, por exemplo:
- `quadro-emoldurado` (do Estúdio Noir): a foto do usuário numa moldura, "eu, aos 20 anos".
- `macete` (da Lousa): um post-it com a frase curta para lembrar ("sentir não é agir").
- `quesitos` (do Autos): "sinais de que é hora de procurar ajuda: …", marcados um a um.
- `foto-fita` (do Caderno de Receita): fotos do usuário presas com fita numa página.
- `esquema-giz` (da Lousa): uma ideia no centro e as partes dela em ramos ("ansiedade: corpo, pensamento,
  comportamento").

E os da base de sempre: `frase-desfoque`, `lista-progressiva` (com duração longa), `card-vidro`, `cta-arroba`,
`assinatura-profissional` e as cenas `citacao`, `pergunta-resposta` e `fluxo-passos`.

## Ficam fora
Os efeitos de caráter forte, que o catálogo deixa fora do Sessão (o `compor` recusa sem `forcar_estilo`):
`glitch-rgb`, `rasgo-papel`, `grao-filme`, `scanlines`, `titulo-impacto`, `texto-glitch`, `texto-neon`,
`texto-espalhado`, `contorno-pessoa`, `clones-pessoa`, `hud-rastreamento`, `fitas-cruzadas`. Pela direção do
estilo (a edição desacelera), evite também os blocos de energia `zoom-impacto`, `borrao-movimento`,
`flash-transicao`, `gancho-cartaz`, `palavra-roleta`, `palavra-por-batida`, `numero-gigante`, `notificacao` e
`prompt-digitando` (o QA avisa `sessao-bloco-de-energia`), e o `card-numero` com contagem rápida.

## Roda de emoções (cores do `nomeando-emocao` e da ilustração `roda-emocoes`)
| Família | Cor | Palavras (exemplos) |
| --- | --- | --- |
| alegria | `#E2B65B` | alegria, alívio, gratidão, orgulho |
| confianca | `#8FA58B` | confiança, calma, paz, acolhimento, amor |
| medo | `#6F9C95` | medo, ansiedade, pânico, insegurança, angústia |
| surpresa | `#86AFC6` | surpresa, susto, confusão |
| tristeza | `#7E8DBB` | tristeza, culpa, solidão, saudade, luto, cansaço |
| aversao | `#A493B8` | vergonha, rejeição, nojo, tédio |
| raiva | `#C0705B` | raiva, irritação, frustração, mágoa |
| expectativa | `#D3965F` | esperança, curiosidade, vontade |

`familia: "auto"` acha a família pela palavra; sem achar, o halo sai na cor de acento (argila). A
ilustração `roda-emocoes` (cena `ilustracao-rotulada`) tem os 8 setores com os nomes acima como partes
(`setor[medo]`): acenda só os setores que a fala cita, com os rótulos como foram ditos.

## Câmera, cenas e looks
- Sem punch-in. A câmera faz uma **deriva** muito lenta (1,00 → 1,02 em 10 s) em cada trecho, sozinha.
- Qualquer ilustração entra e sai em `render: "aquarela"` (traço com borda irregular e grão de papel). As do
  nicho: `corpo` para consciência corporal ("onde você sente a ansiedade?") e `roda-emocoes`.
- Look só `quente`, leve. Bloqueados (o QA avisa `sessao-look-bloqueado`): `pb`, `tinta`, `flash-cor`, `frio`.

## Som
- Trilha nos climas `calmo`, `emocional`, `inspirador`, a −24 dB sob a fala; sobe para −16 dB nas pausas.
- SFX sutis e raros: **no máximo 1 a cada 8 s** (o QA avisa `sessao-sfx-denso`). Nada de whoosh, pop ou
  impacto. O `respire-comigo` e a `pergunta-para-voce` usam um sino suave (`ding-positivo`) no lugar da
  tigela tibetana e da taça, que ainda não estão no acervo.

## Regras de nicho (psicólogos, CRP)
- O QA avisa (nunca reprova) promessa de cura, prazo ou resultado ("cure sua ansiedade", "em 7 dias",
  "garantido"), relato ou print de paciente (sigilo) e diagnóstico pelo vídeo ("você tem TDAH").
- Se a fala diz "psicólogo(a)" e o `perfil.md` não tem `conselho` e `registro`, o QA avisa
  `sessao-psicologo-sem-crp`. Psicólogo põe a `assinatura-profissional` nos primeiros 3 s.
- Todo vídeo leva o aviso padrão (`assinatura-profissional` com `modo: "aviso"` no fim): "Este conteúdo não
  substitui acompanhamento psicológico. Se você estiver em sofrimento, procure ajuda. CVV: 188."
- As regras são um apoio, não um parecer: a responsabilidade ética é do profissional.

## Exemplo (trecho do plano)
```json
{ "id": "e05-pergunta", "tipo_momento": "outro", "inicio": 31.2, "fim": 35.4,
  "bloco": "pergunta-para-voce", "nivel": 1, "zona": "tela-cheia",
  "parametros": { "pergunta": "Qual desses você acreditava?" },
  "fala": "Qual desses você acreditava?", "nota": "A pergunta fica 3 s depois da fala, para responder por dentro." },
{ "id": "e03-emocao", "tipo_momento": "enfase_palavra", "inicio": 24.1, "fim": 27.0,
  "bloco": "nomeando-emocao", "nivel": 1, "zona": "terco-superior",
  "parametros": { "emocao": "culpa" },
  "fala": "isso que você sente é culpa", "nota": "A emoção nomeada, sem vizinhas (ela não disse outras)." }
```
