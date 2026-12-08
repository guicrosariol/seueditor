# V23 — Estilo Prontuário (saúde)

**Fase:** E · Estilos de nicho · **Depende de:** V20, V18 · **Destrava:** V31 · **Decisões:** DV2 (ampliada no V20)

## Origem
Criação própria, a pedido do dono ("um que combine para médicos").

## A ideia em uma frase
O vídeo parece um **prontuário vivo**: papel milimetrado de eletrocardiograma, **a linha do batimento que atravessa a tela e vira transição**, laudos que se preenchem com a fala, faixas de referência com o valor do paciente, anatomia em traço clínico e, no fim, **o carimbo do médico** com nome e CRM. Autoridade calma, nada de sensacionalismo.

## Para quem
- **`quando_usar`:** médicos, dentistas, fisioterapeutas, enfermeiros, farmacêuticos, biomédicos; explicar exame, sintoma, mito e verdade, prevenção, procedimento. Tom de autoridade acolhedora e didática. Evite em estética de energia alta com tendência (Pop/Cor), em humor (Dinâmico/Creator) e em saúde mental e terapia (Sessão, que é mais íntimo).
- **`nichos`:** `saude`, `odontologia`, `fisioterapia`, `nutricao-clinica`.

## Tokens (`pacote/estilos/prontuario.json`)

### Tipografia
| Papel | Família (Google Fonts, OFL) | Pesos | Uso |
| --- | --- | --- | --- |
| `display` | Manrope | 600, 800 | Títulos, números, gancho. |
| `corpo` | Manrope | 500, 700 | Texto de cards. |
| `legenda` | Manrope | 700 | Legenda. |
| `numeros` | IBM Plex Mono | 500, 600 | Valores de exame, unidades, horários, campos de laudo ("ACHADO:", "REF.:"). |

`tipografia`: `destaque: "tarja"` com a tarja em verde-cirúrgico a 14% (marca-texto clínico, não chapado), `contorno_titulo_px: 0`, `caixa_destaque: "original"`.

### Paleta
| Token | Valor | Nota |
| --- | --- | --- |
| `fundo` | `#FBF7F3` | Papel. |
| `superficie` | `#FFFFFF` | Cards de laudo. |
| `texto` | `#1D2528` | Grafite. |
| `texto_suave` | `#5B6B70` | |
| `acento` | `#1F7A6B` | Verde-cirúrgico (pijama de centro cirúrgico). |
| `acento_2` | `#2F6FB2` | Azul de exame. |
| `sobre_acento` | `#FFFFFF` | |
| `contorno` | `#1D2528` | |
| `sucesso` | `#2E9E6B` | Dentro da faixa. |
| `alerta` | `#D64545` | Fora da faixa, "mito". |
| extra `grade_ecg` | `#EFB7B7` | Linhas da textura `papel-ecg` (5 mm) e `#F7DCDC` (1 mm). |
| extra `monitor` | `#19C37D` | Linha do batimento sobre fundo escuro. |

`textura: "papel-ecg"` (V20) nas telas cheias; `ornamento: "cota"`; raios 6/12/16/999; `sombras.card`: `0 1px 0 rgba(29,37,40,0.08), 0 12px 28px rgba(29,37,40,0.10)`.

## Movimento
- `personalidade: "seco"` com pouco overshoot (0.04); entrada 260 ms `cubic-bezier(0.25, 0.9, 0.3, 1)`; `desfoque_entrada_px: 4`.
- Ritmo: `densidade: "padrao"`, `intervalo_corte_s: [2, 4.5]`, `transicao_padrao: "corte-seco"`, com a **transição de batimento** (bloco `linha-ecg`) no lugar do flash entre seções.
- Punch-in: 1,06, suave (180 ms), só em ênfase de alerta.

## Legenda
- Tipo `caixa-progressiva`: caixa branca a 94%, raio 6, **filete vertical de 6 px em verde-cirúrgico à esquerda** (variação nova do V20: `progressiva.filete_lado: "esquerda"`), Manrope 700, 52 px, caixa original, `opacidade_futura: 0.35`, `entrada_palavra: "seca"`, uma linha de até 4 palavras.
- Termos técnicos marcados no plano ganham a fonte `numeros` (mono) dentro da legenda: "TSH", "HbA1c", "mg/dL".

## Layout e looks
- `layout_padrao: "dividida-grafico-em-cima"` quando um bloco de exame ou anatomia ocupa a área livre; tela cheia no resto.
- **Looks: nenhum.** A pele do médico e do paciente fica natural (o estilo bloqueia `tinta`, `flash-cor` e `frio`; `pb` só em imagem histórica).

## Blocos

### Exclusivos
1. **`linha-ecg`**: a linha do batimento (complexo P-QRS-T) desenhada da esquerda para a direita. Três usos: **transição** (a linha atravessa a tela inteira sobre um fundo escuro com a cor `monitor`, e o corte acontece no pico do QRS), **sublinhado** de um número (frequência, pressão) e **linha plana** para "parou", "zerou" (com bipe contínuo curto). Batidas ligadas às sílabas fortes da fala ou a um BPM do plano.
2. **`laudo`**: card de laudo com cabeçalho em mono ("LAUDO · HEMOGRAMA"), campos que se preenchem com a fala ("ACHADO:", "REFERÊNCIA:", "CONCLUSÃO:"), valor fora da faixa em `alerta` com a seta "↑" ou "↓". Os valores vêm do plano (a fala), nunca inventados.
3. **`faixa-referencia`**: barra horizontal com a faixa normal (verde, rotulada) e um marcador que desliza até o valor citado ("vitamina D: 18 ng/mL · ref. 30–100"). Variante com duas faixas (insuficiente / suficiente).
4. **`mito-fato`**: "MITO" em vermelho é riscado e dá lugar a "FATO" em verde-cirúrgico, com a **fonte citada pelo criador** num rodapé mono ("Fonte: diretriz SBC 2025"). Sem `fonte` no plano, o bloco recusa (`mito-fato-sem-fonte`).
5. **`carimbo-medico`**: a versão do estilo para a `assinatura-profissional` do V20: o carimbo retangular de consultório (nome, especialidade, CRM-UF e RQE) entra como uma carimbada (escala 1,3 → 1, 90 ms, leve rotação de −2°, textura de tinta azul com falhas). Nos 3 primeiros segundos, pequeno no canto inferior esquerdo; no fim, grande ao lado do CTA.
6. **`regua-medida`**: régua milimetrada com cota que mede algo do extra do usuário (uma pinta numa foto, um dente num print) e mostra o valor ("6 mm").

### Existentes
- **Entram:** `legenda-palavra-ativa`, `lista-progressiva` (variante `check`), `card-numero` (mono), `antes-depois` (com regra de nicho), `seta-desenhada` e `circulo-desenhado` (com o ornamento `cota`, traço técnico), `rotulo-pilula`, `pergunta-resposta`, `comparacao-numeros`, `fluxo-passos`, `linha-do-tempo`, `notificacao` (lembrete de exame), `cta-arroba`, `callout-rosto`.
- **Ficam fora:** `glitch-rgb`, `texto-glitch`, `texto-neon`, `scanlines`, `rasgo-papel`, `clones-pessoa`, `texto-espalhado`, `fitas-cruzadas`, `zoom-impacto`, `borrao-movimento`, `titulo-impacto`, `palavra-roleta`, `hud-rastreamento` (passa ideia de vigilância).

## Cenas e ilustrações
- Ilustrações do V18 com `render: "traco-clinico"` (V20): traço fino `acento_2` sobre o papel, regiões que acendem em `acento` com rótulo de linha-guia em mono: `rosto-anatomia`, `corpo`, `produto` (frasco, sem marca). Ilustrações novas pedidas a este ticket: `coracao` (câmaras e vasos), `dente` (coroa, raiz, canal), `coluna` (vértebras numeradas).
- Padrões de cena preferidos: `pergunta-resposta`, `fluxo-passos` (conduta), `comparacao-numeros` (antes e depois do tratamento, em números), `linha-do-tempo` (evolução).

## Som
- Trilha: `climas: ["ambiente-limpo", "corporativo-leve"]`, −26 dB.
- SFX `intensidade: "sutil"`: família nova `bipe-monitor` (um bipe por batida da `linha-ecg`, limpo, ~1 kHz, −20 dB), `click-ui` nos campos do laudo, `tick-sutil` no marcador da faixa, família nova `carimbo` no carimbo médico. Nada de whoosh nem impacto grave.

## Regras de nicho (`regras_conteudo`, V20)
Base: Resolução CFM nº 2.336/2023 (publicidade médica) e, para dentistas, as normas do CFO. **O produto só avisa; o texto final da regra é validado pelo dono com um profissional.**
- `promessa`: "garantido", "100%", "resultado definitivo", "sem risco", "cura" → aviso.
- `sensacionalismo`: "milagre", "segredo que os médicos escondem", "nunca mais" → aviso.
- `antes-depois`: o bloco `antes-depois` com foto de paciente pede `nota` de finalidade educativa e de autorização; sem ela, aviso.
- `credencial` **exigida**: nome, CRM-UF e RQE quando o vídeo cita especialidade; sem os campos no `perfil.md`, aviso `credencial-ausente`.
- `aviso_padrao`: "Conteúdo informativo. Não substitui uma consulta." no fim.

## Critérios de aceite
- [ ] `prontuario.json` valida; fontes OFL; render sem rede; textura `papel-ecg` com contraste ≥ 4,5:1 no texto de corpo.
- [ ] Os 6 blocos exclusivos deterministas; a `linha-ecg` acerta o corte no pico do QRS (erro ≤ 1 quadro).
- [ ] As 3 ilustrações novas (`coracao`, `dente`, `coluna`) com partes nomeadas, no padrão do V18.
- [ ] As regras de nicho disparam num roteiro de teste com promessa, sensacionalismo e sem CRM.
- [ ] **Prova:** roteiro de um médico explicando um exame (o dono grava como ator, ou um criador da área), com laudo, faixa de referência, uma anatomia, um mito-fato com fonte e o carimbo; QA final sem falhas; `testes/saidas/v23/prova-celular.mp4`.
- [ ] O dono aprova a vitrine e a prova.

## Ponto que precisa de você
- Validar a lista de regras com um médico (e, se quiser, com um dentista).
- Gravar ou conseguir o vídeo da prova.
