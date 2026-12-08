# Estilo Prontuário (saúde)

O vídeo parece um **prontuário vivo**: papel de eletrocardiograma, a linha do batimento que vira transição, laudos que se preenchem com a fala, a faixa de referência com o valor do paciente, anatomia em traço clínico e o carimbo do médico. Autoridade calma, nada de sensacionalismo.

**Para quem:** médicos, dentistas, fisioterapeutas, enfermeiros, farmacêuticos, nutricionistas clínicos. Explicar exame, sintoma, mito e verdade, prevenção, procedimento. Não use em saúde mental e terapia (tom íntimo) nem em estética de energia alta.

## Antes de editar

1. **Perfil.** A seção Marca do `perfil.md` precisa de `conselho` (com a UF: `CRM-SP`, `CRO-RJ`), `registro` e, se o vídeo citar especialidade, `rqe`. Sem isso o QA avisa `credencial-ausente` (e `rqe-ausente` quando o carimbo mostra especialidade).
2. **Roteiro.** Rode `seueditor estilo regras prontuario --texto <roteiro>` e mostre ao criador o que a norma (CFM 2.336/2023; CFO para dentistas) desaconselha: promessa ("garantido", "100% eficaz", "cura", "sem risco"), sensacionalismo ("milagre", "os médicos não contam", "nunca mais") e autopromoção ("o melhor médico"). **Só avisa:** a decisão é do criador, nunca reescreva a fala.
3. **Fontes.** Todo mito-fato precisa da fonte que o criador cita ("diretriz SBC 2025"). Se ele não disse, pergunte. Sem fonte, o bloco não sai e o QA reprova.

## Os blocos do estilo

| Bloco | Quando | Cuidados |
| --- | --- | --- |
| `carimbo-medico` | Pequeno (`tamanho: pequeno`) nos 3 primeiros segundos; grande no fim, junto do CTA. | Deixe `nome`, `credencial` e `especialidade` vazios: o compor preenche com o perfil.md. Conta como a credencial na tela. |
| `assinatura-profissional` (`modo: aviso`) | No último segundo: "Conteúdo informativo. Não substitui uma consulta." | Exigido pelo estilo. |
| `linha-ecg` | Transição entre seções, no lugar do flash. | Comece o evento **0,40 s antes do corte**: o corte cai no pico do QRS (o QA confere, erro até 1 quadro). `modo: plana` para "parou", "zerou"; `modo: sublinhado` com `texto: "72 bpm"` para uma frequência dita. Em tela cheia (transição e plana) a legenda some sozinha; no `sublinhado` ela fica. |
| `laudo` | O criador lê ou explica um exame. | `achado`, `referencia`, `conclusao` com as palavras e os números ditos; `seta: sobe/desce` se está fora da faixa. Os campos entram em 0,4, 1,2 e 2,0 s: ponha o início ~0,4 s antes do achado ser dito. |
| `faixa-referencia` | "O normal é de 70 a 99, o seu deu 126." | `valor`, `ref_min`, `ref_max` ditos na fala; `faixas: duas` para insuficiente/suficiente. |
| `mito-fato` | Desmentir uma crença de saúde. | `fonte` obrigatória. |
| `regua-medida` | Mostrar o tamanho de algo no extra (pinta numa foto, dente num print). | `zona: area-livre` com o extra no layout dividido; pontos em % da zona; `valor` dito ("6 mm"). |

**Nunca invente número.** Todo número de laudo, faixa, régua e linha-ecg tem de se ouvir na fala do trecho (o QA avisa `valor-fora-da-fala`).

**Entram também:** `legenda-palavra-ativa`, `lista-progressiva` (check), `card-numero`, `antes-depois` (com `nota` de finalidade educativa e autorização do paciente; sem ela, `antes-depois-sem-nota`), `seta-desenhada`, `circulo-desenhado`, `rotulo-pilula`, `pergunta-resposta`, `comparacao-numeros`, `fluxo-passos`, `linha-do-tempo`, `notificacao`, `cta-arroba`, `callout-rosto`.

**Ficam fora:** glitch, neon, scanlines, rasgo, clones, texto espalhado, fitas, `titulo-impacto`, `hud-rastreamento` (o catálogo já recusa sem `nota`) e `zoom-impacto`, `borrao-movimento`, `palavra-roleta` (o QA avisa `bloco-fora-do-tom`).

## Anatomia

Use `cena criar --padrao ilustracao-rotulada --ilustracao <id>` com `coracao` (câmaras e vasos), `dente` (esmalte, dentina, polpa, canal, raiz, gengiva), `coluna` (regiões, vértebras e discos: `disco[l4-l5]`), `corpo`, `rosto-anatomia` ou `produto`. No Prontuário, o desenho sai em **traço clínico** (linha azul sobre branco, rótulos em mono) sem nada a fazer: o estilo pede. Os rótulos saem da fala, como sempre.

## Looks, som e layout

- **Looks:** nenhum por padrão; `pb` só em imagem histórica. `tinta`, `flash-cor` e `frio` avisam `look-fora-do-estilo` (a pele fica natural).
- **Layout:** `dividida-grafico-em-cima` quando um laudo, faixa ou anatomia ocupa a área livre; tela cheia no resto.
- **Som:** trilha calma (`calmo`, `minimal-tech`, `pulso-leve`) a −26 dB; SFX sutis (tick, clique, papel). Nada de whoosh nem impacto.

## Gravação

Fundo claro e limpo (consultório, parede neutra), jaleco ou roupa lisa, luz de frente sem sombra dura. Planos extra úteis: o exame impresso, o modelo anatômico, a mão apontando no print. As dicas completas saem em `seueditor tomadas --estilo prontuario`.
