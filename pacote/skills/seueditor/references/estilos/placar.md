# Estilo Placar (`placar`)

Academia, corrida e treino. Placas pretas de cantos vivos com faixa zebrada amarela, números em
**stencil**, amarelo de alta visibilidade, legenda em itálico com a palavra ativa numa **tarja amarela
inclinada**, e música com pulso: o começo da trilha é puxado para que a batida caia nos cortes.

## Quando usar
- Treino, "treine comigo", musculação, corrida, ciclismo, crossfit, nutrição esportiva, desafios com
  número (séries, repetições, tempo, pace, carga). Tom de técnico: direto, energético, com contagem.
- Evite em conteúdo calmo, confessional ou de saúde clínica (fisioterapia com dor: prefira o Editorial),
  e quando o vídeo não tem número nenhum para mostrar: o estilo vive do placar.

## As 4 regras de direção
1. **Só número dito.** Toda placa mostra o número que a pessoa fala ("40 segundos", "4 séries de 12",
   "de 30% para 55%"). Nada de pace, carga ou RPE inventado: sem o número na fala, sem placa.
2. **Um recorde por vídeo.** O `carimbo-pr` é o clímax e aparece no máximo uma vez (o QA falha com
   `placar-carimbo-repetido`). Para os outros números use `barra-esforco`, `card-numero` ou `numero-gigante`.
3. **O cronômetro conta de verdade.** `cronometro-intervalo` dura pelo menos `trabalho_s + descanso_s`
   (o QA avisa `placar-cronometro-curto`); a contagem começa no início do bloco e troca no quadro exato
   de cada segundo.
4. **Nunca o look `quente`** (pele suada vira laranja; o QA falha com `placar-look-quente`). Use `pb` no
   esforço ou no custo, `flash-cor` no recorde e `moody` no resto.

## Legenda
- `palavra-ativa` em Saira Semi Condensed 800 **itálica**, caixa alta, 60 px, contorno preto de 6 px, até
  3 palavras numa linha. A palavra ativa ganha a tarja amarela inclinada (−6°) com texto preto.
- Palavras com algarismo ("4", "12", "30%") saem na Saira Stencil One.

## Assinatura
Os blocos desenhados para o Placar. São a marca do estilo: entram **nos momentos mais fortes** do treino
(o número que importa, o recorde), no máximo 1 a cada 30 s (2 num vídeo de 1 min; o QA avisa
`assinatura-excesso`).

| Bloco | Camada | Quando |
| --- | --- | --- |
| `cronometro-intervalo` | sobreposto | Um tempo dito ("40 segundos", "90 de descanso", "os primeiros dois segundos"): `trabalho_s`, `descanso_s`, rótulos de até 14 letras (use palavras da fala). Até 60 s. |
| `series-reps` | sobreposto | "4 séries de 12": `series`, `reps`, `titulo`, `carga` e `riscar_em` (segundos do bloco em que cada série é riscada, na fala "primeira… segunda…"). |
| `barra-esforco` | sobreposto | Um valor numa escala: RPE de 1 a 10 por padrão; `minimo`, `maximo`, `sufixo` e `de` mudam a escala ("de 30% para 55%": `de: 30, valor: 55, minimo: 0, maximo: 100, sufixo: "%"`). O número chega em 1,00 s: comece o bloco 1 s antes da palavra. |
| `carimbo-pr` | sobreposto | O recorde do vídeo ("PR", "55%", rótulo "NOVO RECORDE"). Bate em 0,20 s com flash amarelo. Um por vídeo. |
| `execucao-certa-errada` | tela cheia | A pessoa mostra o jeito errado e o certo: `errado_s` e `certo_s` são os inícios (tempo editado) de cada trecho; o compositor põe as duas cópias do vídeo nas janelas. `linhas_errado`/`linhas_certo`: 3 pontos em % da janela para o ângulo (joelho, coluna), marcados à mão (sem pose automática). A legenda some sozinha durante o bloco. |
| `pace-placar` | sobreposto | Corrida com pace dito ("5:30 por quilômetro"), distância e tempo opcionais. Chegam juntos em 1,20 s. |

## O resto do catálogo
Qualquer bloco do catálogo entra, com o acabamento do estilo (preto, amarelo de segurança, números em
stencil). Escolha o bloco que melhor conta cada frase. Combinam bem com treino, por exemplo:
- `exercicio-passos` (do Sessão): a sequência do exercício, um passo por vez, com o tempo dito.
- `prazo-calendario` (do Autos): o desafio de 30 dias, a contagem até a prova.
- `mito-fato` (do Prontuário): "mito: suar mais emagrece mais", sempre com a fonte dita.
- `respire-comigo` (do Sessão): a respiração conduzida no alongamento ou na volta à calma.
- `lista-ingredientes` (do Caderno de Receita): a refeição pré-treino que a pessoa lista.

E os da base de sempre: `gancho-cartaz`, `numero-gigante` (sem tarja), `card-numero` (números em stencil;
prefira números curtos), `lista-progressiva`, `zoom-impacto`, `borrao-movimento`, `flash-transicao`,
`fundo-trocado`, `seta-desenhada`, `palavra-por-batida`, `antes-depois`, `cta-arroba`, `comentario-cta`,
`punch-in-olhos` (seco, 1,15). Dos efeitos fortes, entram no Placar: `titulo-impacto`, `contorno-pessoa`,
`clones-pessoa`, `hud-rastreamento` e `fitas-cruzadas`.

## Ficam fora
Os efeitos de caráter forte que o catálogo deixa fora do Placar (o `compor` recusa sem `forcar_estilo`):
`glitch-rgb`, `rasgo-papel`, `grao-filme`, `scanlines`, `texto-glitch`, `texto-neon`, `texto-espalhado`.

As placas do estilo ocupam o terço superior quase inteiro: alterne com `centro` só quando o rosto estiver
baixo no quadro (o QA falha se a placa cobrir olhos ou boca). O aviso `densidade-mesmo-lugar` é esperado.

## Cenas e ilustrações
- Qualquer ilustração entra e sai em `render: "contorno-neon"`: contorno amarelo com brilho sobre o preto; a parte
  que acende fica vermelha.
- `corpo` tem a vista de costas (`opcoes: "vista=costas"`, ou `auto`) e 12 grupos musculares que acendem:
  `musculo[peitoral|deltoide|biceps|triceps|antebraco|abdomen|trapezio|dorsal|gluteo|quadriceps|posterior|panturrilha]`.
  Peitoral, bíceps, abdômen e quadríceps só de frente; tríceps, trapézio, dorsal, glúteo e posterior só de costas.
- Todos os padrões de cena entram; combinam bem `fluxo-passos` (a sequência do exercício), `comparacao-numeros`
  (antes × depois da carga ou do tempo), `linha-do-tempo` (a semana de treino).

## Looks e som
- Looks: `moody`, `pb`, `flash-cor` (amarelo). Nunca `quente`.
- Trilha com pulso (`energetico`, `pulso-forte`), −20 dB sob a fala. **Corte na batida:** o `mixar` desloca
  o começo da trilha em menos de meia batida para que a grade da música caia no maior número de cortes e
  entradas de bloco (tolerância de 2 quadros); o relatório fica em `audio-final.json` → `trilha.batida`.
  Os cortes não mudam: eles seguem a fala.
- SFX fortes: whoosh na entrada das placas, impacto grave quando o número chega e no carimbo. Apito,
  cronômetro, anilha e o bipe dos 3 últimos segundos dependem da aprovação do acervo novo
  (`V20-proposta-sfx.md`); até lá o cronômetro só pisca.

## Regras de conteúdo (CREF)
- O QA avisa promessa de resultado ("resultado garantido", "perca a barriga em 7 dias") e prescrição
  arriscada ("treine com dor", "todo dia sem descanso"). Só aviso: a fala não muda.
- Aviso padrão: "Procure um profissional de educação física antes de começar." (`assinatura-profissional`
  no modo `aviso`).

## Exemplo (trecho do plano)
```json
{ "id": "e04-cronometro", "tipo_momento": "numero_dado", "inicio": 6.23, "fim": 9.0,
  "bloco": "cronometro-intervalo", "nivel": 2, "zona": "terco-superior",
  "parametros": { "trabalho_s": 2, "descanso_s": 0, "rotulo_trabalho": "PRIMEIROS" },
  "fala": "Nos primeiros dois segundos", "nota": "O cronômetro conta os 2 segundos ditos." },
{ "id": "e11-retencao", "tipo_momento": "numero_dado", "inicio": 27.86, "fim": 29.6,
  "bloco": "barra-esforco", "nivel": 2, "zona": "terco-superior",
  "parametros": { "valor": 55, "de": 30, "minimo": 0, "maximo": 100, "sufixo": "%", "rotulo": "RETENÇÃO" },
  "fala": "a minha retenção foi de 30% para 55%", "nota": "A barra chega a 55% no \"55%\"." }
```
