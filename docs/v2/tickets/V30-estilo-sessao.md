# V30 — Estilo Sessão (psicologia e bem-estar)

**Fase:** E · Estilos de nicho · **Depende de:** V20 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20), DV5 (é o primeiro estilo com `calmo` como padrão)

## Origem
Criação própria, para psicólogos, terapeutas e criadores de bem-estar. É o **contraponto** dos outros 13: o único estilo em que a edição desacelera de propósito.

## A ideia em uma frase
**Um consultório com luz de fim de tarde**: tons de areia, argila e sálvia sobre linho, **formas orgânicas que respiram no ritmo de uma respiração lenta** (4 s para entrar, 6 s para sair), legenda que aparece como uma brisa, **pausas preservadas** em vez de cortadas, perguntas que ficam na tela para o espectador responder por dentro e um **círculo de respiração** que convida a respirar junto.

## Para quem
- **`quando_usar`:** psicologia, terapia, ansiedade, relacionamentos, autoconhecimento, maternidade, luto, meditação, autocuidado, espiritualidade não religiosa. Tom acolhedor, íntimo e sem pressa. Evite em qualquer conteúdo que precise de energia e ritmo (todos os outros), em saúde clínica com exames (Prontuário) e em história pessoal com virada dramática (Estúdio Noir ou Diário de Cinema).
- **`nichos`:** `psicologia`, `bem-estar`, `relacionamentos`, `meditacao`.

## Tokens (`pacote/estilos/sessao.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Literata | 400, 600, 400 itálico | Perguntas, títulos, palavra de emoção (itálico). |
| `corpo` | Figtree | 400, 600 | Cards e listas. |
| `legenda` | Figtree | 500 | Legenda caixa baixa. |

`tipografia`: `destaque: "italico"` (já existe, V02), `caixa_destaque: "original"`, `contorno_titulo_px: 0`.

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#EFE6DA` | Areia. |
| `superficie` | `#F7F1E8` | Cards. |
| `texto` | `#3E3A36` | |
| `texto_suave` | `#7D746B` | |
| `acento` | `#C08A6B` | Argila. |
| `acento_2` | `#8FA58B` | Sálvia. |
| `sobre_acento` | `#FFFFFF` | |
| `contorno` | `#3E3A36` | |
| `sucesso` | `#8FA58B` | |
| `alerta` | `#B7795F` | Mesmo o "alerta" é suave. |
| extra `lavanda` | `#A9A3C2` | Terceira forma orgânica. |

`textura: "linho"` (V20), `ornamento: "organico"` (V20), raios 18/32/48/999, `sombras.card`: `0 20px 50px rgba(62,58,54,0.10)`.

## Movimento
- `personalidade: "suave"`; entradas de 600 ms `cubic-bezier(0.33, 1, 0.68, 1)`, saídas de 500 ms; `desfoque_entrada_px: 12`; nenhum overshoot.
- **Respiração como relógio do estilo** (`movimento.respiracao: { inspirar_s: 4, expirar_s: 6 }`, V20): as formas orgânicas do fundo e os cards em repouso escalam 1,00 → 1,03 nesse ritmo.
- Ritmo: `densidade: "calmo"` (6–15 eventos/min, DV5), `intervalo_corte_s: [3, 7]`, `transicao_padrao: "dissolver"` (400 ms), `max_motion_seguido_s: 6`.
- **Cortes:** `preservar_pausa_dramatica: true` com `pausa_dramatica_max_ms: 1800` (o dobro dos outros estilos) e `silencio_min_ms: 700`: a pausa de quem pensa antes de falar fica. `respiro_ms: 260`.
- **Sem punch-in** (`punch_in.ativo: false`); `modo: "deriva"` muito lento (1,00 → 1,02 em 10 s).

## Legenda
- Tipo `caixa-progressiva` **sem caixa** (fundo 0%) e com `entrada_palavra: "brisa"` (V20: cada palavra sobe 6 px e aparece em 400 ms), Figtree 500, 50 px, caixa original, branca quente (`#FFF9F2`) com sombra suave (sem contorno); `opacidade_futura: 0`.
- Até 2 linhas, 5 palavras por linha (frases inteiras leem melhor devagar). A palavra de emoção marcada no plano troca para Literata itálico.

## Layout e looks
- `layout_padrao: "tela-cheia"`; `janela` com cantos de 48 px sobre o `linho` para perguntas e exercícios.
- Looks: `sugeridos: ["quente"]` muito leve (intensidade 0,4); bloqueia `pb`, `tinta`, `flash-cor` e `frio`.

## Blocos

### Exclusivos
1. **`formas-respirando`**: 2–3 formas orgânicas (blobs com contorno suave, em argila, sálvia e lavanda a 40–60%) no fundo das telas cheias e atrás de cards, que respiram no relógio do estilo e mudam de forma muito devagar (ruído determinístico pela semente).
2. **`respire-comigo`**: um círculo que cresce em 4 s ("inspire") e diminui em 6 s ("expire"), com a palavra no centro e um contador de ciclos discreto; dura 1–3 ciclos e **pausa a legenda** durante o exercício (o compor respeita o tempo: o trecho do vídeo não é cortado).
3. **`pergunta-para-voce`**: uma pergunta reflexiva em Literata itálico, grande, sozinha na tela por 2–4 s depois de o criador terminar de falar ("O que você faria se não tivesse medo?"); a pessoa continua em janela pequena ou sai.
4. **`nomeando-emocao`**: a palavra de emoção (ex.: "culpa", "alívio") com um halo suave na cor da roda de emoções (mapa de cores em `references/estilos/sessao.md`), e o nome de 2–3 emoções vizinhas em volta, mais apagadas.
5. **`linha-calma`**: uma linha ondulada fina que se desenha devagar sob uma frase ou separa seções (substitui o `sublinhado-desenhado` e as setas).
6. **`exercicio-passos`**: um exercício guiado em passos numerados (1, 2, 3) com um card por passo e o tempo de cada um (ex.: técnica 5-4-3-2-1), avançando com a fala.

### Existentes
- **Entram:** `legenda-palavra-ativa`, `frase-desfoque`, `citacao` (com Literata), `lista-progressiva` (lenta), `pergunta-resposta`, `fluxo-passos`, `card-vidro` (vidro quente), `cta-arroba` (sem SFX).
- **Ficam fora:** praticamente todo o repertório de energia: `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `zoom-impacto`, `borrao-movimento`, `flash-transicao`, `titulo-impacto`, `gancho-cartaz`, `palavra-roleta`, `palavra-por-batida`, `numero-gigante`, `fitas-cruzadas`, `clones-pessoa`, `hud-rastreamento`, `rasgo-papel`, `card-numero` com contador rápido, `notificacao`, `prompt-digitando`.

## Cenas e ilustrações
- Ilustração do V18 `corpo` com `render: "aquarela"` (V20) para exercícios de consciência corporal (onde você sente a ansiedade?). Ilustração nova pedida a este ticket: `roda-emocoes` (setores nomeados que acendem).
- Padrões preferidos: `citacao`, `pergunta-resposta`, `fluxo-passos`.

## Som
- Trilha: `climas: ["ambiente-calmo", "piano-suave", "natureza"]`, −24 dB, `volume_pausa_db: -16` (a trilha sobe um pouco nas pausas preservadas, para o silêncio não parecer erro).
- SFX `intensidade: "sutil"`: famílias novas `tigela-tibetana` (só no início do `respire-comigo`), `taca` (sino suave, só na `pergunta-para-voce`), `respiracao` (inspira/expira, opcional, baixa). No máximo 1 SFX a cada 8 s. Nada de whoosh, pop ou impacto.

## Regras de nicho (`regras_conteudo`, V20)
Base: Código de Ética Profissional do Psicólogo e as resoluções do CFP sobre publicidade e serviços pela internet. **Validação pelo dono com um psicólogo.**
- `promessa`: "cure sua ansiedade", "em 7 dias", "garantido", "acabe com a depressão" → aviso.
- `depoimento`: relato ou print de paciente → aviso (sigilo).
- `diagnostico`: "se você faz isso, você tem TDAH/narcisismo" → aviso (diagnóstico pelo vídeo).
- `credencial` **exigida** para psicólogos: nome e CRP. Para terapeutas sem conselho, o estilo não exige, mas avisa se o roteiro usa "psicólogo".
- `aviso_padrao`: "Este conteúdo não substitui acompanhamento psicológico. Se você estiver em sofrimento, procure ajuda. CVV: 188."

## Critérios de aceite
- [ ] `sessao.json` valida; fontes OFL; render sem rede.
- [ ] Os 6 blocos exclusivos deterministas; `formas-respirando` com o mesmo quadro em duas execuções.
- [ ] O `densidade` mede o estilo dentro de `calmo` (6–15 eventos/min) e o QA não acusa `densidade-parado` em pausas preservadas marcadas pelo estilo (ajuste do V11 por estilo).
- [ ] O `respire-comigo` mantém o vídeo sem cortes durante o exercício.
- [ ] Ilustração `roda-emocoes` com setores nomeados.
- [ ] **Prova:** um vídeo de 45–60 s gravado pelo dono (ex.: "um exercício para quando a ansiedade bate"), com respire-comigo, pergunta para você, nomeando a emoção e exercício em passos; QA final sem falhas; `testes/saidas/v30/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Validar as regras e o aviso padrão com um psicólogo.
- Confirmar que o estilo pode sair do ritmo mínimo que o V11 aprovou para os outros (é `calmo` por natureza).
