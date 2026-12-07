# Catálogo de som

Contrato do `som/catalogo.json` (T03; planejamento, seção 5; D2, D17, D20, D23): trilhas e SFX descritos por metadados, porque o agente não ouve áudio. Os campos de medição (loudness, BPM, viradas, drops, pico) saem do analisador (T11); clima, energia e licença são da curadoria (T12).

Arquivos desta pasta (no ZIP: `.motor/som/`):

| Arquivo | O que é |
| --- | --- |
| `catalogo.json` | Acervo de verdade (T12 e V12): 15 trilhas e 104 SFX, todos em CC0. Gerado por `ferramentas/catalogar-som.ts`; não edite à mão. |
| `catalogo.exemplo.json` | **Exemplo** (`exemplo: true`): 1 faixa e 2 SFX fictícios, sem áudio. |
| `catalogo.schema.json` | JSON Schema, lido por `scripts/esquema.ts`. |
| `faixas/`, `sfx/` | Os arquivos de áudio do acervo (caminhos relativos ao catálogo). |
| `LICENCAS.md` | Licença, autor, URL da fonte, data e SHA-256 do original de cada arquivo (gerado). |

## Acervo (T12)

- **Origem:** Kenney.nl, Freesound (só itens CC0) e Free Music Archive (só faixas CC0); listas aprovadas em `docs/tickets/T12-proposta-acervo.md` e `docs/v2/tickets/V12-proposta-acervo.md` (V12: +56 SFX, baixados em 2026-12-07; do Freesound, a prévia pública HQ, como no T12), curadoria em `ferramentas/som/curadoria.json`.
- **Trilhas:** 15 (47 min), MP3 192 kb/s CBR, 48 kHz, estéreo, em −14 LUFS integrado e true peak ≤ −1 dBTP (limitador 4× só quando o ganho passaria disso). `analise.revisado_a_mao: false` até a curadoria ouvir.
- **SFX:** 104 em 17 famílias (pop-seco 7, whoosh-curto 10, whoosh-longo 8, swoosh-texto 6, impacto-grave 8, tick-sutil 5, click-ui 8, riser 7, flash-estalo 4, glitch 8, ding-positivo 4, erro-seco 4, tecla-ui 6, envio-ui 4, notificacao 5, papel 5, camera 5). Itens com vários sons ou cauda longa usam um `trecho` do original, com fades, antes do recorte automático (V12). WAV PCM 16 bit, 48 kHz (mono quando a fonte é mono), silêncio do começo cortado com 5 ms de folga antes do ataque, cauda abaixo de −60 dB do pico aparada, pico verdadeiro em −3 dBTP (um ganho só: a dinâmica fica). `pico_s`: ataque mais forte (blocos de 1 ms da primeira diferença) nas famílias de batida; máximo do envelope de 20 ms em `whoosh-*`, `swoosh-texto` e `riser`. `loudness.integrado_lufs`: o maior LUFS momentâneo abaixo de 0,4 s, o integrado acima.
- **Tamanho:** trilhas 67,9 MB + SFX 12,2 MB = **80,1 MB** no disco; ~77,0 MB dentro do ZIP (MP3 não comprime; os WAV caem ~23%). É quase todo o peso do ZIP fora do runtime. Teto conferido nos testes: 100 MB.
- **Refazer:** `SEUEDITOR_MOTOR=… node ferramentas/catalogar-som.ts` (precisa dos originais em `testes/saidas/t12/baixados/` e `testes/saidas/v12/baixados/`, fora do git). Só os SFX, sem mexer nas trilhas: `--so-sfx testes/saidas/t12/catalogacao.json`.

Validação: `seueditor catalogo validar som [arquivo] [--json]`. Sem arquivo, valida o `catalogo.json` do pacote. Erro `catalogo-invalido` (saída 1) com `dados.problemas[] = { caminho, codigo, mensagem }`.

## Faixa

```jsonc
{
  "id": "exemplo-pulso-neon",
  "titulo": "Pulso Neon (exemplo)",
  "artista": "Artista Fictício",
  "arquivo": "faixas/exemplo-pulso-neon.mp3",
  "origem": "acervo",                       // "acervo" ou "usuario" (D17)
  "clima": ["energetico", "pulso-forte", "moderno"],
  "energia": 4,                             // 1 (quase ambiente) a 5
  "bpm": 124,                               // aproximado; null sem pulso estável
  "duracao_s": 92.4,
  "viradas_s": [8.0, 15.5, 47.9, 55.6, 84.0],   // mudanças de seção, crescentes
  "drops_s": [16.0, 56.0],                       // picos depois de uma preparação, crescentes
  "loudness": {
    "integrado_lufs": -13.2,
    "pico_dbtp": -1.1,
    "lra_lu": 5.4,                          // opcional
    "curva": { "janela_s": 3, "lufs": [-22, -20.8, -19.6, "..."] }   // LUFS de curto prazo por janela
  },
  "licenca": {
    "id": "CC0-1.0",                        // SPDX, ou o nome em slug quando não há SPDX
    "nome": "Creative Commons Zero v1.0 Universal",
    "url": "https://creativecommons.org/publicdomain/zero/1.0/",
    "redistribuicao_permitida": true,       // sempre true (D2, D23)
    "atribuicao": null                      // crédito exigido (CC-BY), ou null
  },
  "fonte": "https://...",                   // página de onde veio
  "notas": "Intro de 8 s com filtro...",    // opcional
  "analise": { "analisador": "seueditor musica analisar", "versao": "0.1.0", "gerado_em": "2026-12-05T00:00:00Z", "revisado_a_mao": true }
}
```

- `curva.lufs` tem um valor por janela, do início ao fim: `ceil(duracao_s / janela_s)` valores (±1). Silêncio vale −70.
- Tempos em segundos desde o início do arquivo, dentro de `[0, duracao_s]`.
- **Música do usuário (D17)**: mesmo formato, com `origem: "usuario"`, `arquivo` absoluto (ou relativo à pasta do arquivo que a descreve), `licenca`/`fonte` opcionais e `clima` que pode ficar vazio (`[]`) até o agente preencher. `seueditor musica receber` (T11) grava a faixa em `projetos/<p>/musica/faixa.json` e valida com `validarFaixa()` de `scripts/catalogo.ts`.
- `clima` tem ao menos um item nas faixas do acervo (regra em código).

## SFX

```jsonc
{
  "id": "exemplo-whoosh-curto-01",
  "familia": "whoosh-curto",
  "arquivo": "sfx/exemplo-whoosh-curto-01.wav",
  "duracao_s": 0.42,
  "pico_s": 0.29,                           // instante do transiente: o mixer alinha este ponto ao sfx[].t do bloco
  "loudness": { "integrado_lufs": -19.5, "pico_dbtp": -6.2 },   // em sons < 0,4 s: o maior LUFS momentâneo
  "licenca": { "id": "CC-BY-4.0", "nome": "...", "url": "https://...", "redistribuicao_permitida": true, "atribuicao": "\"Whoosh 01\" por ..." },
  "fonte": "https://...",
  "analise": { "analisador": "seueditor som analisar", "versao": "0.1.0", "gerado_em": "2026-12-05T00:00:00Z" }
}
```

## Vocabulários controlados

**Clima** (`faixas[].clima`, e também `estilo.som.musica.climas`): `energetico`, `pulso-forte`, `pulso-leve`, `moderno`, `minimal-tech`, `inspirador`, `emocional`, `calmo`, `divertido`, `tenso`, `misterioso`, `epico`, `lo-fi`, `organico`, `corporativo`.

**Família de SFX** (`sfx[].familia`, `motion/catalogo.json` → `sfx[].familia`, `estilo.som.sfx.familias`):

| Família | Som | Uso típico |
| --- | --- | --- |
| `pop-seco` | Estalo curto e redondo. | Entrada de card, pop de palavra. |
| `whoosh-curto` | Sopro rápido (< 0,5 s). | Entrada/saída de elemento, troca de cena. |
| `whoosh-longo` | Sopro de 0,5–1,5 s. | Transição de tela cheia, chegada de B-roll gráfico. |
| `impacto-grave` | Batida grave. | Gancho, número grande, virada. |
| `tick-sutil` | Clique bem leve. | Contador, itens de lista, palavra a palavra. |
| `click-ui` | Clique de interface. | Mockup de UI, botão, cursor. |
| `swoosh-texto` | Varredura aguda curta. | Texto cinético deslizando. |
| `riser` | Subida de tensão (1–3 s). | Antes de um drop ou revelação. |
| `glitch` | Ruído digital picotado. | Transição tech, erro. |
| `flash-estalo` | Estalo brilhante. | Transição seca com flash. |
| `ding-positivo` | Sino curto. | "Certo", resultado, sucesso. |
| `erro-seco` | Buzz curto e grave. | "Errado", "antes". |
| `tecla-ui` | Tecla de teclado (V12). | Texto sendo digitado, prompt, terminal. |
| `envio-ui` | "Enviar" de mensagem (V12). | Botão de enviar, comentário publicado. |
| `notificacao` | Ping curto de app (V12). | Notificação, mensagem chegando, pergunta. |
| `papel` | Folha, página, rasgo (V12). | Rasgo de papel, colagem, citação. |
| `camera` | Obturador de câmera (V12). | Print, foto, congelar o quadro. |

Família que o estilo não usa toca a mais próxima que ele usa (`FAMILIAS_PROXIMAS` em `scripts/sfx-denso.ts`); família sem som no acervo também, com o aviso `sfx-familia-substituida`.

## Regras conferidas em código (`scripts/catalogo.ts`)

- Ids únicos em `faixas` e em `sfx`.
- `viradas_s` e `drops_s` dentro da duração e em ordem crescente; `pico_s ≤ duracao_s`.
- `loudness.curva.lufs` com o número de valores certo para a duração e a janela.
- `origem: "acervo"` exige `clima` com ao menos um item, `licenca` (com `redistribuicao_permitida: true`, D2/D23) e `fonte`.
- Os arquivos de áudio existem (relativos à pasta do catálogo), exceto num catálogo ou item com `exemplo: true`.
