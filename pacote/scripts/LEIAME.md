# CLI `seueditor`

TypeScript executado direto pelo Node 22 (type stripping, sem build):

```sh
node seueditor.ts <subcomando> [args] [opções] [--json]
node seueditor.ts --help
```

## Envelope `--json`

Todo subcomando aceita `--json` e escreve **uma linha** de JSON no stdout, inclusive em caso de erro:

```json
{ "ok": true, "dados": { }, "erros": [], "avisos": [] }
```

Itens de `erros` e `avisos`: `{ "codigo": "binario-ausente", "mensagem": "...", "dica": "...", "detalhes": { } }` (`dica` e `detalhes` são opcionais). Com `ok: false`, `dados` é `null`, exceto quando o erro traz um resultado parcial útil (ex.: `motor verificar` devolve o estado de cada componente). Sem `--json`, a saída é texto em PT-BR, e erros e avisos vão para o stderr.

## Códigos de saída

| Código | Significado |
| --- | --- |
| 0 | Sucesso (`ok: true`). |
| 1 | Erro de execução: binário ausente, arquivo inválido, falha do ffmpeg etc. |
| 2 | Uso inválido: subcomando ou opção desconhecida, argumento faltando. |

## Como criar um subcomando

1. Crie `comandos/<nome>.ts` exportando um `Comando` (veja `cli.ts`): `nome`, `descricao`, `opcoes` opcionais e `executar(ctx)`, que devolve `{ dados, avisos?, texto? }`.
2. Para erros esperados, lance `ErroSeuEditor` (sai com 1) ou `ErroUso` (sai com 2), de `erros.ts`.
3. Registre o comando em `comandos/index.ts`.

Subcomandos aninhados (`motor verificar`) são um `Comando` de grupo, com `subcomandos` e sem `executar`.

## Binários

Nunca use binários do PATH. Use `resolverBinario()` e `executarBinario()` de `motor.ts`, que procuram em `Documentos/Seu Editor/.motor/runtime/` (ou em `$SEUEDITOR_MOTOR/runtime/`). Para o HyperFrames, use `executarHyperframes()`, que roda o CLI dele com o Node do runtime e já aponta o Chrome, o ffmpeg, o cache e a configuração para dentro do `.motor` e desliga a telemetria e a atualização automática (`ambienteHyperframes()`; veja `docs/spikes/hyperframes.md`). Só o `motor.ts` pode criar processos: um teste falha se outro módulo de `pacote/` importar `child_process`.

## Runtime (`.motor/runtime/`)

Instalado por `pacote/instalador/runtime.sh` (sem sudo, sem Homebrew, com PATH mínimo do sistema, idempotente, com SHA-256 fixado e retomada de download). Saída: 0 completo, 1 erro, 3 incompleto.

```
runtime/node/bin/node                                    Node 22 LTS (tarball oficial)
runtime/ffmpeg/ffmpeg, runtime/ffmpeg/ffprobe            ffmpeg estático (ffmpeg.martin-riedl.de)
runtime/whisper/whisper-cli                              whisper.cpp com Metal embutido (compilado por nós)
runtime/modelos/ggml-large-v3-turbo-q5_0.bin             modelo de transcrição
runtime/hyperframes/node_modules/hyperframes/...         HyperFrames (npm ci com o package-lock de instalador/hyperframes/)
runtime/chrome/chrome-headless-shell-mac-arm64/chrome-headless-shell   Chrome headless fixado pelo HyperFrames
runtime/mediapipe/node_modules/@mediapipe/tasks-vision/  MediaPipe Tasks Vision 1.2.3 (JS + WASM; npm ci com o package-lock de instalador/mediapipe/)
runtime/mediapipe/modelos/face_landmarker.task           modelos do rastreamento (T09; bucket oficial do MediaPipe, SHA-256 fixado)
runtime/mediapipe/modelos/selfie_segmenter.tflite
runtime/mediapipe/modelos/blaze_face_short_range.tflite
runtime/.instalado/<componente>                          marcas de instalação (versão + checksum)
```

As versões ficam em `runtime.sh` e em `VERSOES_ESPERADAS` (`motor.ts`); um teste garante que concordam. `seueditor motor verificar --json` confere cada componente (versão e caminho) e devolve `ok: false` se algum faltar.

O `whisper-cli` não é baixado: `ferramentas/compilar-whisper.sh` o compila (sem cmake) em `ferramentas/saida/whisper-cli`, o gerador do ZIP o copia para `instalador/bin/whisper-cli` e o `runtime.sh` o instala. Em desenvolvimento, aponte `SEUEDITOR_WHISPER_CLI` para `ferramentas/saida/whisper-cli`:

```sh
SEUEDITOR_WHISPER_CLI=ferramentas/saida/whisper-cli sh pacote/instalador/runtime.sh testes/saidas/.motor
SEUEDITOR_MOTOR=testes/saidas/.motor node pacote/scripts/seueditor.ts motor verificar
```

## Pasta de trabalho (`pastas.ts`)

`pastaSeuEditor()` devolve `~/Documents/Seu Editor`, ou `$SEUEDITOR_PASTA` quando definida (desenvolvimento e testes: nunca escreva em `~/Documents`). Sem `SEUEDITOR_MOTOR`, a `.motor` fica dentro dela. Também há `pastaRecebidos()`, `pastaProjetos()` e `pastaProntos()`.

## Entrada e normalização (T06)

```sh
seueditor receber <arquivos...> --projeto <nome> [--json]
seueditor normalizar --projeto <nome-ou-pasta> [--refazer] [--json]
```

- `receber` valida tudo antes de copiar: arquivo inexistente (`arquivo-inexistente`), ilegível (`arquivo-invalido`), sem áudio (`sem-audio`), horizontal ou quadrado já considerando a rotação (`video-horizontal`/`video-quadrado`, mensagem da D12). Copia cada arquivo intocado para `recebidos/` (SHA-256 conferido) e registra os clipes, na ordem de envio, em `projetos/<AAAA-MM-DD>-<slug>/projeto.json`. Se o projeto já existe, adiciona ao fim; um arquivo já presente no projeto é ignorado com o aviso `clipe-repetido`.
- `normalizar` gera, um por um, `normalizados/clipe-NN.mp4`: rotação aplicada, HDR (HLG/PQ/Dolby Vision 8.4) convertido para SDR BT.709, 30 fps CFR, 1080×1920, H.264 High yuv420p CRF 18 com keyframe a cada 30 quadros, AAC 48 kHz estéreo 256 kbps, sem metadados nem side data. O progresso vai para o stderr. Avisos: `baixa-resolucao` (ampliado com lanczos) e `proporcao-diferente` (encaixado com barras pretas).
- `probe.ts` (`sondar()`) é o probe reutilizável: dimensões efetivas com rotação, fps, VFR, duração, codec, bit depth, cor, HDR, Dolby Vision e áudio.

## Transcrição (T07)

```sh
seueditor transcrever --projeto <nome-ou-pasta> [--idioma <código>|auto] [--clipe clipe-02] [--sem-realinhar] [--refazer] [--json]
```

Para cada clipe normalizado: extrai o áudio em WAV PCM 16 kHz mono (`projetos/<p>/trabalho/transcricao/clipe-NN.wav`, guardado para o T08), roda o `whisper-cli` do motor com `-m <modelo> -f <wav> -l <idioma> -ojf` (JSON cru em `trabalho/transcricao/clipe-NN.whisper.json`), junta os tokens em palavras, mede as pausas na envoltória RMS e realinha as bordas. `--idioma` padrão `auto` (o whisper detecta nos primeiros 30 s); o idioma do resultado é gravado. Clipes já transcritos com as mesmas opções são pulados (`ja-pronto`), a não ser com `--refazer`. Erros: `projeto-ausente`, `idioma-invalido`, `opcoes-conflitantes`, `clipe-inexistente` (uso, saída 2); `clipe-nao-normalizado`, `falha-extrair-audio`, `falha-whisper`, `transcricao-invalida` (saída 1). Avisos: `baixa-confianca`, `idiomas-diferentes`.

### Arquivos

Um arquivo por clipe, `projetos/<p>/transcricoes/clipe-NN.json` (dá para refazer um clipe sem reescrever os outros), e um índice leve `projetos/<p>/transcricao.json` com `{ versao, projeto, clipes: [{ clipe, ordem, arquivo, idioma, duracaoS, palavras, texto }] }` (o `texto` corrido serve para o agente ler a fala sem abrir as palavras). Formato por clipe (`TranscricaoClipe` em `transcricao.ts`):

```jsonc
{
  "versao": 1, "clipe": "clipe-01", "idioma": "pt", "duracaoS": 67.635,
  "modelo": "ggml-large-v3-turbo-q5_0", "realinhado": true,
  "realinhamento": { "bordas": 35, "dentroDePausa": 37 },   // null com --sem-realinhar
  "limiarBaixaConfianca": 0.5,
  "palavras": [
    { "texto": "horrível,", "inicio": 11.01, "fim": 11.56, "confianca": 0.987, "segmento": 0,
      "original": { "inicio": 11.02, "fim": 11.52 } }        // só quando o realinhamento mexeu
    // "baixaConfianca": true aparece quando confianca < 0.5
  ],
  "segmentos": [ { "inicio": 5.0, "fim": 24.74, "texto": "Bom, o Cloud Code ...", "palavras": [0, 42] } ],
  "silencios": [ { "inicio": 0, "fim": 4.48 } ],             // pausas ≥ 0,15 s medidas na envoltória
  "ruido": { "pisoDb": -67.6, "limiarDb": -55.6 },
  "geradoEm": "..."
}
```

- Tempos em segundos, relativos ao início do clipe normalizado (o áudio normalizado começa em 0).
- **Palavras**: token com espaço inicial abre palavra; token só de pontuação cola na anterior sem esticar o tempo dela; pontuação de abertura (`"`, `(`, `¿`) cola na seguinte; os bytes dos tokens são unidos antes de decodificar (o whisper pode partir um caractere UTF-8 em dois tokens: o JSON dele é lido como latin1 por isso). O texto nunca é corrigido.
- **Confiança**: média geométrica das probabilidades dos tokens com letra ou número. Abaixo de 0,5 (`LIMIAR_BAIXA_CONFIANCA`) a palavra ganha `baixaConfianca: true`. No corpus, 12 de 313 palavras (ex.: "EA" onde a fala é "IA", "precisa ter 30" onde provavelmente é "precisava de 30").
- **Silêncios**: janela de 10 ms abaixo de `piso + 12 dB` (piso = percentil 10 da envoltória; limitado a 35 dB abaixo do percentil 99), por ao menos 0,15 s. Limiar relativo, e não o dB fixo do `silencedetect`, porque o nível de gravação muda muito entre celular e app de mensagem.
- `projeto.json` ganha `clipes[].transcricao`: `{ estado, caminho, idioma, modelo, opcoes: { idioma, realinhado, whisper }, palavras, baixaConfianca, tempoS, tempoWhisperS, transcritoEm }` (ou `{ estado: 'falhou', erro }`).

### Medição e escolhas

Corpus (3 clipes, PT-BR). Detalhes e tabela em `testes/saidas/t07/amostra.md` (fora do git); ferramentas em `ferramentas/amostra-transcricao.ts` e `ferramentas/amostra-tabela.ts`.

- **Tempo** (M-series, Metal): clipe de 68 s em 7,9 s, 37 s em 5,7 s, 26 s em 3,5 s (quase tudo é o whisper; extração e análise < 0,3 s).
- **Opções do whisper**: só `-ojf`. Comparadas pela distância entre as bordas das palavras e as pausas medidas: `-dtw large.v3.turbo -nfa` (tempos por DTW) foi bem pior (mediana 155–210 ms contra 85–105 ms; no clipe-03 colocou "o Cloud" 2 s depois da fala); `-ml 1 -sow` não muda os tempos (só divide segmentos); `-wt 0.05…0.5`, `-mc 0` e busca gulosa (`-bs 1 -bo 1`) não melhoraram de forma consistente (`-wt 0.1` pôs as cinco primeiras palavras do clipe-03 dentro dos 4,5 s de silêncio inicial). Transcrever janelas cortadas nas pausas também foi testado: pedaços curtos alucinam ("Obrigado.", "E aí") e o tempo triplica.
- **Precisão**: os tempos do whisper.cpp vêm de heurística e erram 100–300 ms com frequência, sobretudo na primeira palavra de cada segmento (que nasce colada ao fim do segmento anterior, às vezes com duração zero) e em segmentos longos. Na amostra de 60 bordas, contra a borda de energia, o realinhado tem erro médio de 88 ms (mediana 80 ms, máximo 270 ms; 32/60 a até 80 ms). **O alvo de ~80 ms não é garantido**: quem usa os tempos (T08, T13) deve tratar a borda de palavra como ±0,1–0,3 s e se apoiar em `silencios` para cortar.
- **Realinhamento (ligado por padrão; `--sem-realinhar` desliga)**: conservador. Para cada palavra e cada pausa medida: início dentro da pausa vai para o fim dela; fim dentro da pausa vai para o começo; palavra que atravessa a pausa perde a sobra pequena (< 0,15 s); início até 0,2 s depois de uma pausa (com a palavra anterior antes dela) vai para o fim da pausa, e o fim até 0,2 s antes de uma pausa vai para o começo dela. Nunca leva palavra para o outro lado de uma pausa; se aparar deixaria menos de 40% da palavra (ou menos de 80 ms), não mexe e conta em `realinhamento.dentroDePausa` (sinal de que o whisper errou o lugar da palavra). Na amostra: 5 bordas melhores, 1 pior (+30 ms), 54 iguais; no clipe inteiro, o tempo de palavra sobre pausa medida caiu de 9,7 → 7,7 s, 2,2 → 1,1 s e 1,7 → 0,2 s. Melhora e não estraga, por isso fica ligado.
- **Descartado**: um realinhamento agressivo (programação dinâmica que redistribui as palavras pelas "ilhas" de som entre pausas, pelo ritmo de letras, e encaixa as fronteiras internas nos vales de energia) acertava casos em que o whisper erra de lugar, mas errava feio em outros (até 0,7 s, ex.: "testa," levada para antes da pausa) e confundia consoante fricativa fraca com vale entre palavras. A re-transcrição dos recortes não mostrou ganho, então ficou fora.

### Revisão da transcrição (T19)

```sh
seueditor transcricao revisar  --projeto <p> [--json]
seueditor transcricao corrigir --projeto <p> --de "EA" --para "IA" [--clipe clipe-01] [--indice N] [--json]
seueditor transcricao corrigir --projeto <p> --arquivo correcoes.json [--json]     # [{ "de", "para", "clipe"?, "indice"? }]
seueditor transcricao realinhar --projeto <p> [--saida <pasta>] [--simular] [--json]
```

- `revisar`: `dados.clipes[] = { clipe, idioma, palavras, texto, duvidas[], corrigidas }`; `duvidas[] = { clipe, indice, texto, inicio, confianca, contexto }` (as palavras com `baixaConfianca`, com 4 palavras de cada lado e a duvidosa entre colchetes).
- `corrigir` troca só o **texto** de palavras inteiras (comparação pelo núcleo: sem a pontuação das pontas, minúsculo; a pontuação original fica: "EA," → "IA,"). `--de` com várias palavras troca uma sequência pelo mesmo número de palavras (`--de "Cloud Code" --para "Claude Code"`); `--indice` troca só aquela palavra (com `--clipe` em projetos de vários clipes). Tempos, confiança e número de palavras não mudam, e `geradoEm` também não: os cortes continuam valendo (o `cortes timeline` não acusa `cortes-desatualizados`). O texto do whisper fica em `palavras[].textoWhisper`; o arquivo ganha `corrigidoEm`; o índice `transcricao.json` é atualizado. Código: `revisao-transcricao.ts` (puro) e `comandos/transcricao.ts`.
- `dados = { projeto, alteracoes[{ clipe, indice, de, para, inicio }], semEfeito[] }`. Avisos: `correcao-sem-efeito`, `timeline-desatualizada` (rode `cortes timeline` e a sequência a partir do `compor`). Erros: `projeto-ausente`, `argumento-ausente`, `argumento-invalido`, `opcoes-conflitantes`, `clipe-inexistente`, `correcao-invalida` (número de palavras diferente) (saída 2); `clipe-nao-transcrito`, `arquivo-inexistente`, `json-invalido`, `correcoes-invalidas` (saída 1).

- `realinhar` corrige **tempos** com a re-transcrição do `cortes conferir`. O whisper às vezes devolve várias palavras seguidas com duração zero no mesmo instante (nos criativos IMG_8484/IMG_8475: "Esse é o vídeo que eu gravei e esse" inteiro em 6,00 s, 35 a 47 palavras por clipe até ~1 s fora), e a legenda sai fora de sincronia. Na re-transcrição do áudio cortado (`<saida>/retranscricao-<clipe>.whisper.json` e `.wav`, padrão `trabalho/cortes/`) os tempos quase sempre vêm certos. Passos (`realinhamento-retranscricao.ts`, puro): tokens → palavras (`agruparPalavras` + `realinharPalavras` nas pausas do áudio editado) e palavras com menos de 60 ms estendidas até a seguinte (teto 0,6 s); alinhamento por texto das palavras **mantidas** na timeline (LCS ponderado sobre o texto normalizado e o `textoWhisper`: igual vale 3, parecida vale 2 — ≥ 4 letras e até um terço de diferença, ex.: Cloud/Claude); tempo editado → original pelo trecho do clipe que contém o início (o fim não atravessa a junção; duração até 1,2 s). Só troca a palavra com desvio > 0,25 s ou duração < 50 ms (desvio > 5 s é tido como alinhamento errado); a vizinha confirmada que ficaria fora de ordem também é trocada; as não confirmadas (e as removidas) cedem lugar, e no fim as palavras ficam em ordem e sem sobreposição. A palavra trocada ganha `realinhadoPorRetranscricao: true` e `original` (se já tinha `original` do `transcrever`, ele fica); os segmentos são refeitos; o arquivo ganha `realinhadoPorRetranscricaoEm` e um `geradoEm` novo, então o `cortes timeline` passa a acusar `cortes-desatualizados`: rode `cortes sugerir` (as decisões ficam), `cortes timeline` e `cortes conferir`. Usa a mesma timeline do `conferir` (cortes.json + transcrição atual). `dados = { projeto, saida, simulado, palavras, clipes[{ clipe, mantidas, alinhadas, trocadas[{ indice, texto, de, para }] }] }`. Aviso: `cortes-desatualizados`. Erros: `projeto-ausente` (saída 2); `retranscricao-ausente`, `retranscricao-desatualizada` (re-transcrição mais velha que o cortes.json ou a transcrição: rode `cortes conferir`), `cortes-desatualizados`, `clipe-nao-transcrito` (saída 1). Medição nos dois criativos: 47 e 50 palavras trocadas, todas a até 0,25 s do conserto manual, em ordem.

## Decupagem técnica e cortes (T08)

```sh
seueditor cortes sugerir  --projeto <p> [--estilo <id-ou-json>] [--aprendizado <md>] [--sem-aprendizado] [--json]
seueditor cortes decidir  --projeto <p> --candidato <id> --acao cortar|manter [--motivo <texto>] [--json]
seueditor cortes decidir  --projeto <p> --arquivo decisoes.json [--json]      # [{ "candidato", "acao", "motivo" }]
seueditor cortes adicionar --projeto <p> --clipe <id> --inicio <s> --fim <s> --motivo <texto> [--tipo retake] [--manter-palavras] [--json]
seueditor cortes timeline --projeto <p> [--json]
seueditor cortes conferir --projeto <p> [--saida <pasta>] [--sem-transcrever] [--json]
```

Fluxo: `sugerir` propõe (o script só propõe) → o agente revisa os candidatos semânticos e grava com `decidir` (e marca com `adicionar` o que o script não achou) → `timeline` aplica decisões e, sem decisão, a sugestão (aviso `candidatos-pendentes`) → `conferir` (QA). Código: `cortes.ts` (puro), `aprendizado.ts`, `conferencia-cortes.ts`, `comandos/cortes.ts`.

### Princípio: palavras dizem o quê, energia diz onde

As bordas do whisper erram ±0,1–0,3 s (às vezes 1 s: ele apaga hesitações e comprime as palavras vizinhas). Então:

- **Ilhas de fala** = trechos entre os `silencios` do T07 (energia abaixo de `ruido.limiarDb`). Ilha com pico abaixo de `limiar + 15 dB` ou com menos de 50 ms é ruído (estalo, respiração fraca) e fica dentro da pausa.
- **Ancoragem**: cada palavra vai para uma ilha (programação dinâmica em ordem; custo = distância da palavra à ilha + 0,25 s por deixar na mesma ilha palavras separadas por `.?!` + 0,15 s por separar palavras sem pontuação, 0,05 s depois de vírgula). Os tempos são encaixados dentro da ilha (`palavrasAncoradas`). Ilhas nunca são cortadas por silêncio, então nenhuma palavra ancorada é cortada no meio.
- **Bordas** só em pausas: na grade de quadros (1/30 s, os trechos têm número inteiro de quadros), no ponto de menor energia entre `respiro` e `respiro + 50 ms` da fala, com o entorno de ±10 ms abaixo do limiar (`escolherPonto`). Sem ponto seguro, `bordasSeguras: false` e retake fica com sugestão `manter`.
- **Crossfade**: `crossfade_ms: 10` em cada trecho; aplicar como fade-out no fim e fade-in no começo do trecho, sem sobrepor (a duração não muda).

### Regras (seção `cortes` do estilo + `aprendizado.md`)

| Tipo | Detecção | Corte | Sugestão |
| --- | --- | --- | --- |
| `silencio` | pausa entre ilhas ≥ `silencio_min_ms`; início/fim do clipe sempre aparados | `[fim da fala + respiro, próxima fala − respiro]` | cortar |
| `pausa-dramatica` | pausa ≥ mínimo depois de `?`, `...`/`…`/`:` (a pausa encosta, com folga de 0,3 s, no vão entre a palavra e a seguinte) ou de virada como última palavra antes dela (`mas`, `porém`, `só que`, `aí`, `e aí`, `resultado`, `olha só`...) | cortar: como silêncio; manter: só o que passa de `pausa_dramatica_max_ms` (`corteSeManter`) | manter se `preservar_pausa_dramatica` |
| `tropeco` | ilha só com muletas (`é`, `ãh`, `hum`, `tipo`, `né`, `então`, `assim`, `bom`, `enfim`, `aí`...; ao menos uma além de `e`); ou uma palavra isolada com baixa confiança | a ilha inteira, de pausa a pausa | cortar se `remover_tropecos` (baixa confiança: manter) |
| `retake` | n-grama (≥ 2 palavras, alguma com ≥ 3 letras) repetido em até 8 palavras / 6 s, com pausa antes da 2ª tentativa ou colado; também palavra cortada e retomada (`pre` → `precisava`) e palavra repetida sem ponto entre elas (`eu eu`). Comparação sem acento, pontuação e caixa | da pausa antes da 1ª tentativa até a pausa antes da última (`mantida`) | cortar se `manter_ultima_tentativa` e bordas seguras |
| `fala-nao-transcrita` | ilha com energia de fala e nenhuma palavra | a ilha | manter (pode ser respiração, retake apagado ou palavras que o whisper pôs no lugar errado) |

`aprendizado.md` (na pasta de trabalho; o T19 escreve nele com `aprendizado gravar`, veja a seção "Aprendizado (T19)"): seção `Cortes` de qualquer nível, itens `- chave: valor` com as chaves de `cortes` (`silencio_min_ms`, `respiro_ms`, `pausa_dramatica_max_ms` em ms inteiros; `manter_ultima_tentativa`, `remover_tropecos`, `preservar_pausa_dramatica` com sim/não). Comentário depois de ` #`, ` (`, ` —`. Prosa na seção é ignorada; chave desconhecida ou valor fora da faixa do schema geram aviso. O aprendizado vence o estilo; se o respiro passar da metade do mínimo, é reduzido (`respiro-ajustado`). `cortes.json` grava os `parametros` efetivos e a `origemParametros` de cada um.

```md
## Cortes
- silencio_min_ms: 600   # pediu cortes menos secos (2026-12-05)
- preservar_pausa_dramatica: sim
```

### `projetos/<p>/cortes.json`

```jsonc
{
  "versao": 1, "projeto": "...", "estilo": "dinamico-creator", "fps": 30,
  "parametros": { "silencio_min_ms": 400, "respiro_ms": 120, "manter_ultima_tentativa": true, "remover_tropecos": true, "preservar_pausa_dramatica": true, "pausa_dramatica_max_ms": 700 },
  "origemParametros": { "silencio_min_ms": "estilo" | "aprendizado" | "padrao", ... }, "aprendizado": "<caminho>" | null,
  "clipes": [{ "clipe": "clipe-01", "ordem": 1, "duracaoS": 67.635, "duracaoUtilS": 67.633, "limiarDb": -54.9,
               "ilhas": [{ "inicio", "fim", "picoDb", "palavras": [0, 3] | null }], "ruidos": [...],
               "palavrasAncoradas": [[inicio, fim], ...],          // mesmos índices de transcricoes/<clipe>.json
               "observacoes": { "palavras", "palavrasForaDeIlha", "ilhasSemPalavra", "falaSemPalavraS" } }],
  "candidatos": [{
    "id": "rt-01-02", "tipo": "silencio|pausa-dramatica|tropeco|retake|fala-nao-transcrita", "clipe": "clipe-01",
    "inicio": 9.9, "fim": 10.6,                    // trecho em questão (tempo original)
    "corte": { "inicio": 9.933, "fim": 11.067 },   // o que sai com "cortar" (bordas na grade de quadros)
    "corteSeManter": { ... } | null,               // só pausa dramática
    "texto": "...", "palavras": [i, j] | null, "sugestao": "cortar|manter", "motivo": "...",
    "semantico": true, "bordasSeguras": true,
    "decisao": { "acao": "cortar|manter", "motivo": "...", "em": "<iso>" } | null,
    "mantida": { "inicio", "fim", "texto" },        // só retake
    "origem": "agente", "pedido": {...}, "niveisBordaDb": [a, b], "manterPalavras": true   // só `cortes adicionar`
  }],
  "decisoesGuardadas": [...],   // decisões de candidatos que sumiram (ex.: silêncio mínimo maior); voltam se reaparecerem
  "geradoEm": "...", "atualizadoEm": "..."
}
```

Ids: `<sil|pd|tr|rt|fnt>-<ordem do clipe>-<seq>`; os do agente terminam em `-m<seq>`. Rodar `sugerir` de novo reaproveita decisões do mesmo tipo e clipe com sobreposição ≥ 50% e recalcula os cortes do agente com os parâmetros novos.

### `projetos/<p>/timeline.json` (para T13, T16, T17)

```jsonc
{
  "versao": 1, "projeto": "...", "fps": 30, "crossfade_ms": 10,
  "duracaoOriginalS": 130.13, "duracaoS": 106.9,
  "trechos": [{ "indice": 0, "clipe": "clipe-01", "inicio": 2.1, "fim": 3.633333,           // tempo original (s)
                "editadoInicio": 0, "editadoFim": 1.533333, "quadros": [63, 109], "crossfade_ms": 10 }],
  "juncoes": [{ "t": 1.533333, "tipo": "corte|clipe", "de": { "clipe", "t" }, "para": { "clipe", "t" } }],  // punch-in nos cortes (T16)
  "clipes": [{ "clipe", "ordem", "duracaoOriginalS", "duracaoEditadaS", "removidos": [{ "inicio", "fim", "candidatos": ["sil-01-03"] }] }],
  "transcricao": {
    "palavras": [{ "texto", "inicio", "fim", "clipe", "indice", "confianca", "baixaConfianca"?, "deslocada"? }],  // tempo EDITADO
    "removidas": [{ "clipe", "indice", "texto", "candidatos" }],
    "cortadasNoMeio": [],      // palavras mantidas que atravessam um corte (deve ser vazio)
    "texto": "..."
  },
  "pendentes": ["pd-01-01"],   // semânticos sem decisão (a sugestão foi usada)
  "contagem": { "silencio": { "candidatos": 36, "cortados": 36 }, ... },
  "geradoEm": "..."
}
```

- Trechos em ordem de envio (D15), unindo os clipes; `quadros` = [início, fim) a 30 fps no clipe normalizado. Os tempos das palavras são os **ancorados** (encaixados na ilha de fala), não os crus do whisper.
- Mapa de tempo (funções puras de `cortes.ts`): `paraEditado(timeline, clipe, t, { encaixar })` → tempo editado, ou `null` se `t` caiu num corte (`encaixar: 'proximo' | 'anterior' | 'seguinte'` leva para a borda do trecho mantido); `paraOriginal(timeline, tEditado, { lado })` → `{ clipe, t }` (trechos semiabertos: na junção vale o começo do seguinte; `lado: 'fim'` dá o fim do anterior). Use para transcrição, `rosto.json` e extras.
- Outros exports: `montarTimeline`, `analisarClipe`, `ancorarPalavras`, `sugerirCortesClipe`, `corteManual`, `intervaloRemovido`, `acaoFinal`, `escolherPonto`, `nivelEm`, `normalizarPalavra`, constantes `FPS_TIMELINE`, `CROSSFADE_MS`, `MULETAS`, `VIRADAS`.
- Erros: `projeto-ausente`, `candidato-inexistente`, `acao-invalida`, `opcoes-conflitantes`, `argumento-ausente`, `argumento-invalido`, `clipe-inexistente` (saída 2); `clipe-nao-transcrito`, `cortes-ausente`, `cortes-invalido`, `cortes-desatualizados` (transcrição mais nova que o cortes.json), `decisoes-invalidas`, `aprendizado-inexistente`, `falha-montar-audio` (saída 1). Avisos: `candidatos-pendentes`, `corte-em-fala`, `palavra-cortada`, `decisoes-mantidas`, `decisoes-guardadas`, `respiro-ajustado`, `aprendizado-*`, `borda-em-fala`, `diferenca-perto-de-corte`, `transcricao-desalinhada`.

### `cortes conferir` (QA)

Monta o áudio editado com o ffmpeg do motor (`atrim` + `afade` de 10 ms + `concat`, a partir dos WAVs 16 kHz do T07) em `<saida>/audio-editado.wav` (padrão `projetos/<p>/trabalho/cortes/`), confere o nível em cada borda de corte no original (±10 ms, abaixo do limiar) e em cada junção do editado (±30 ms; acima de `limiar + 15 dB` é nível de fala), re-transcreve **clipe a clipe** (num áudio de 108 s o whisper pulou uma janela de 30 s inteira) e alinha (Levenshtein por palavra normalizada) com a transcrição remapeada: palavras iguais, trocadas, faltando e sobrando, marcando as que ficam a até 0,3 s de uma junção. Palavra **sobrando** vem com o tempo original: é fala que a transcrição não tem (no corpus, um retake apagado pelo whisper). Também calcula (sem gravar) o que o `transcricao realinhar` trocaria: com palavras de tempo errado, aviso `transcricao-desalinhada` e `desalinhadas[{ clipe, palavras, maiorDesvioS }]` em `dados` e no relatório. Relatório em `<saida>/conferencia.json`.

### Corpus (T08)

Detalhes em `testes/saidas/t08/` (fora do git). Com o Dinâmico (400/120 ms) e as decisões do agente: clipe-01 67,64 → 57,57 s, clipe-02 36,83 → 33,93 s, clipe-03 25,67 → 15,40 s; total 130,13 → 106,90 s em 31 trechos. 62 bordas de corte, 61 abaixo do limiar; a outra é o retake marcado pelo agente, sem pausa entre "explicação" e a 1ª tentativa (vale de −38 dB, 17 dB abaixo da fala). Re-transcrição: 301/310 palavras iguais, nenhuma faltando nem sobrando; as 9 trocas são variação do reconhecimento ("Repare"/"Repara", "18"/"Dezoito", "EA"/"IA", "com"/"como"). `silencio_min_ms` 400 / 600 / 1000 → 106,90 / 110,13 / 112,87 s.

**O whisper apaga repetições e hesitações**: no texto do T07 não há nenhum retake. A energia mostrou duas ilhas sem palavra no clipe-01: uma é respiração (−34 dB) e a outra é "Se você quer", que o whisper pôs 0,6 s depois. Mas a re-transcrição do áudio editado ouviu "vai aparecendo," entre "explicação" e a pausa, antes de "vai ser montada": era um retake que a transcrição tinha apagado, comprimindo as palavras vizinhas 1 s para trás. O script não o achou: as palavras deslocadas cobriram a ilha. O agente o marcou com `cortes adicionar --manter-palavras`. Por isso o `conferir` é parte do fluxo e não só um teste: as palavras sobrando apontam retakes engolidos.

## Rastreamento de rosto e máscara (T09)

```sh
seueditor rastrear --projeto <p> [--clipe clipe-NN] [--refazer] [--debug [--saida <pasta>]] [--delegate cpu|gpu] [--json]
```

Para cada clipe normalizado: o ffmpeg do motor decodifica todos os quadros em JPEG 540×960 (temporários, em `trabalho/rastreamento/clipe-NN/quadros/`, apagados no fim); um servidor HTTP efêmero em `127.0.0.1` (porta aleatória, `node:http`) serve `rastreamento/pagina.html` + `rastreador.js`, o `@mediapipe/tasks-vision` e os modelos do motor e os quadros; o Chrome headless do motor (puppeteer-core que vem com o HyperFrames, aberto por `abrirChrome()` do `motor.ts`, com `--host-resolver-rules` que derruba qualquer host fora de 127.0.0.1) roda:

- **Máscara**: Selfie Segmenter em todos os quadros (30 fps). A página reduz a confiança para 270×480, faz média temporal [1, 2, 1]/4 centrada e box blur 3×3 duas vezes e manda em RLE por POST; o Node decodifica e passa, em streaming, ao stdin de um ffmpeg que amplia (bicúbico), aplica o limiar suave 0,35–0,65, `gblur` sigma 1,5 e grava `rastreamento/clipe-NN.mascara.mp4` (contrato 2.6).
- **Rosto**: Face Landmarker + BlazeFace (só para a confiança) a cada 3 quadros. As medidas cruas (caixa da malha, olhos, nariz, boca, queixo, testa, caixas dos olhos e da boca, rotação da matriz facial) vão para `trabalho/rastreamento/clipe-NN.bruto.json`; `rastreamento.ts` preenche lacunas de até 0,5 s, suaviza com One Euro bidirecional (minCutoff 0,6 Hz, beta 6; ângulos com a velocidade ÷ 100), deriva as zonas e grava `rastreamento/clipe-NN.rosto.json` (contrato 2.5).

`projeto.json` ganha `clipes[].rastreamento`: `{ estado, rosto, mascara, amostragemHz, fpsMascara, quadros, modelos, fracaoComRosto, tempoS, tempos: { extracaoS, inicioS, mascaraS, rostoS, totalS }, rastreadoEm }` (ou `{ estado: 'falhou', erro }`). Clipe já rastreado com a mesma versão do MediaPipe é pulado (`ja-pronto`), salvo com `--refazer`. Erros: `projeto-ausente`, `clipe-inexistente`, `argumento-invalido` (saída 2); `clipe-nao-normalizado`, `binario-ausente` (motor sem Chrome/MediaPipe), `falha-extrair-quadros`, `falha-rastreamento`, `falha-codificar-mascara`, `falha-debug`, `rosto-invalido` (saída 1). Avisos: `pouco-rosto` (rosto em menos de 50% das amostras) e os da conferência da gravação (V14, abaixo).

**`--debug`** (padrão `trabalho/rastreamento/debug/`): `clipe-NN.rosto-debug.mp4` (540×960, caixas com `drawbox` + `sendcmd`, posicionadas quadro a quadro por `amostraEm`, como um consumidor veria: malha em verde, zona do rosto em amarelo, zonas dos olhos em ciano e da boca em azul, olhos em vermelho, centro dos olhos em branco, pessoa em magenta; quadrado no canto: verde = detectado, laranja = interpolado, vermelho = sem rosto), `clipe-NN.mascara-debug.mp4` (recorte sobre verde-limão ao lado da matte) e folhas 4×3 de 12 quadros espaçados de cada um (`*-folha.png`).

Caixas e zonas ficam presas ao quadro 0–1 (`limitarCaixa`); uma zona toda fora do quadro vem `null` (contrato 2.5).

Exports para T15/T16/T18: `rostoEm`, `amostraEm`, `lerRosto`, `validarRosto`, `montarAmostras`, `derivarZonas`, `limitarCaixa`, `suavizarSerie`, `FiltroOneEuro`, `quadrosAmostrados`, `resumir`, constantes `PARAMETROS_ONE_EURO`, `MARGENS_ZONAS`, `MAX_LACUNA_S`, `AMOSTRAGEM_HZ`, e (T15) `avaliarTrecho` e `LIMIARES_RASTREAMENTO` para o fallback dos blocos com rastreamento (`motion/CONTRATO.md`, 2.13) (`rastreamento.ts`, puro); `rastrearVideo`, `renderDebug`, `filtroMascara`, `decodificarRle` (`rastreador.ts`); `lerRostoDoClipe` (`comandos/rastrear.ts`). Medição de tremor: `node ferramentas/medir-rastreamento.ts <rosto.json> <medidas.json> [minCutoff beta]`.

### Escolhas e medição (corpus, Apple M4, motor de dev)

- **CPU, não GPU**: no chrome-headless-shell o GPU delegate roda sobre WebGL por software (SwiftShader). 10 s de vídeo (máscara a 30 fps + rosto a 10 fps): CPU 3,4 s; GPU 18,8 s; GPU com `--enable-gpu --use-angle=metal` 11,4 s. Os resultados batem (mesmos landmarks a ±0,001). `--delegate gpu` existe só para medir de novo.
- **Interceptação de requisições do Puppeteer: não.** Ela passa cada corpo pelo protocolo de depuração e dobrava o tempo da máscara; a rede fica cortada por `--host-resolver-rules`. Pelo mesmo motivo a máscara viaja em RLE (~20× menor).
- **Máscara a 30 fps direto** (e não 10 fps interpolado): o Selfie Segmenter custa ~5 ms por quadro 540×960, então cabe no tempo e não deixa fantasma em mãos rápidas.
- **Confiança**: o Face Landmarker não expõe score; ela vem do BlazeFace (mesmo detector que o Landmarker usa por dentro), casado pela sobreposição com a caixa da malha.
- **Tempo** (`seueditor rastrear --refazer`, sem `--debug`; a máscara inclui a codificação H.264 em paralelo):

  | Clipe | Duração | Decodificar | Máscara (30 fps) | Rosto (10 Hz) | Total | Total / duração |
  | --- | --- | --- | --- | --- | --- | --- |
  | clipe-01 (iPhone) | 67,6 s | 2,2 s | 21,2 s | 8,2 s | 32,1 s | 0,47× |
  | clipe-02 (iPhone) | 36,8 s | 1,7 s | 12,2 s | 4,5 s | 19,3 s | 0,52× |
  | clipe-03 (WhatsApp) | 25,7 s | 0,7 s | 7,9 s | 3,1 s | 12,0 s | 0,47× |

  Por minuto de vídeo: **máscara ~19 s, rosto ~7,3 s, total ~29 s** (abrir o Chrome e carregar os modelos: 0,3 s). O `--debug` soma ~10–20 s por clipe.
- **Tremor** (`ferramentas/medir-rastreamento.ts`, centro dos olhos em px de 1080×1920): segunda diferença mediana a 10 Hz cru → suavizado: 6,9 → 2,7 (clipe-01), 4,0 → 1,6 (clipe-02), 6,3 → 2,9 (clipe-03). Na janela de 2 s mais parada de cada clipe, o desvio em torno da reta cai de 5,7 → 3,2 px, 3,1 → 2,2 px e 7,5 → 6,0 px (o clipe-03 não tem trecho realmente parado: a janela anda 49 px), e o deslocamento quadro a quadro consultado a 30 fps é de 0,42 / 0,44 / 0,82 px em média (máximo 1,3 / 1,0 / 1,8 px). Desvio médio suavizado × cru: 4–6 px. minCutoff menor (0,3) treme menos mas achata movimento (desvio 8,8 px); maior (1–1,5) segue mais e treme mais.
- **Máscara**: variação média entre quadros seguidos (diferença absoluta da matte em 270×480, escala 0–255): 1,1 / 0,5 / 1,1 (p95 3,2 / 1,4 / 3,1); os picos (até 51) são o movimento de câmera do 1º segundo do clipe-01. As folhas mostram silhueta limpa (cabelo com contorno suave, sem buracos no tronco) nos três clipes, inclusive no do WhatsApp; o ponto fraco são mãos rápidas ou na borda do quadro (dedos cortados ou meio transparentes por alguns quadros, ex. clipe-01 aos ~11 s e clipe-03 aos ~4 s, com as mãos junto às orelhas).

## Gravação: conferência e lista de tomadas (V14)

```sh
seueditor conferir-gravacao --projeto <p> [--clipe clipe-NN] [--estilo <id>] [--json]
seueditor tomadas <roteiro.txt> [--estilo <id>] [--json]
```

**Conferência** (`conferencia-gravacao.ts`, `comandos/conferir-gravacao.ts`): roda sozinha no fim do `rastrear` (`dados.gravacao`, avisos no mesmo envelope; uma falha vira o aviso `conferencia-gravacao-falhou` e não derruba o rastreamento) e grava `trabalho/gravacao.json` (`{ versao, limiares, clipes: [{ clipe, medidas, problemas }] }`). Mede três coisas, sem rodar o MediaPipe de novo:

- **Máscara** (`clipe-NN.mascara.mp4` lida a 15 fps, 90×160 por ponto): por quadro, área (≥ 128), *ilhas* (componentes conexos de vizinhança 4 além do maior, com ≥ 0,4% do quadro, que somam ≥ 3% da pessoa), *excesso ao lado da cabeça* (pixels da máscara na altura da zona do rosto, fora de uma janela de 1,6 largura da zona, ≥ 15% da área da faixa), *tremor* (pixels que trocam de lado entre quadros seguidos ÷ área média) e *borda incerta* (pixels entre 32 e 223 ÷ área).
- **Enquadramento** (`rosto.json`): rosto cortado quando a caixa da malha encosta na borda (0,4%) ou o alto da cabeça (45% da altura da malha acima do topo dela) sai do quadro; fração de amostras com rosto.
- **Luz** (vídeo normalizado a 2 fps, 180×320, plano Y limitado 16–235 → 0–1): mediana do brilho dentro da caixa do rosto de cada instante, e do quadro inteiro.

| Aviso | Dispara quando | Corpus (T24: 8415, 8416, WhatsApp) | Casos de teste |
| --- | --- | --- | --- |
| `pouca-luz` | brilho mediano do rosto < 0,30 (sem rosto: quadro < 0,25) | rosto 0,51 / 0,48 / 0,41 | `eq=brightness=-0.16:gamma=0.75`: 0,19 |
| `rosto-cortado` | rosto cortado em ≥ 25% das amostras com rosto | 1,2% / 0 / 0 | crop da cabeça: 100% (topo) |
| `rosto-fora-do-quadro` | rosto em < 80% das amostras | 99,9% / 100% / 100% | (só unitário) |
| `fundo-confunde-mascara` | ilhas em ≥ 15% dos quadros, excesso em ≥ 15%, tremor mediano ≥ 0,05 ou borda incerta mediana ≥ 0,12 | ilhas ≤ 0,8%, excesso ≤ 4,4%, tremor ≤ 0,016, borda ≤ 0,023 | outra pessoa atrás: ilhas 42%, excesso 21%; pessoa numa TV atrás: excesso 36% |

Os limiares ficam em `LIMIARES_GRAVACAO`. O Selfie Segmenter é robusto a fundos ruidosos e da cor da pele (ruído colorido, manchas em tom de pele e uma pessoa passando quase toda escondida não mudam a máscara: tremor ≤ 0,012); o que o engana é outra pessoa visível (ou um rosto num quadro ou TV). Tremor e borda incerta ficam como salvaguarda, sem caso real que os dispare ainda. Ruído de imagem não é medido. Teste lento: `SEUEDITOR_TESTE_GRAVACAO=1 node --test testes/conferencia-gravacao.test.ts` (deriva os casos do IMG_8416 normalizado do T24 e rastreia cada um).

**Efeitos com máscara** (`efeitos-mascara.ts`, V07): no `compor`, para cada evento de `fundo-trocado`, `contorno-pessoa`, `texto-contorno` e `clones-pessoa`, lê a máscara do trecho a 270×480 e julga o recorte (`avaliarRecorte`: máscara ausente, fonte ampliada > 1,5×, `fundo-confunde-mascara` do clipe, pessoa ausente, ou os limiares do `fundo-confunde-mascara` aplicados só ao trecho via `mascaraConfunde`). Reprovado: sem recorte e aviso `efeito-sem-recorte` (o bloco cai na versão sem recorte). Aprovado: gera o recorte com a borda refinada (`filtroRefinoBorda`, montagem.ts) e, nos blocos de contorno, os caminhos por quadro (`contornosDoTrecho`), injetados em `#seueditor-efeitos`. Folha de perto da borda: `ferramentas/borda-recorte.ts`.

**Lista de tomadas** (`tomadas.ts`, `comandos/tomadas.ts`): divide o roteiro em frases (fim de frase ou quebra de linha), estima o tempo a 2,8 palavras/s (ritmo do corpus depois dos cortes) + 0,3 s por frase e marca cada uma por regras fixas (`gancho` = 1ª frase; `numero`: algarismo, %, R$, número por extenso; `lista`: ordinal no começo da frase ou "N dicas/passos/jeitos..."; `comparacao`: antes…depois, mais/menos…do que, em vez de; `virada`: "mas/só que/porém" no começo, "o segredo/o problema/o erro"; `marca`: palavras com maiúscula fora do começo, juntas, mais apps conhecidos em minúscula; `tela`: print, gravação de tela, "olha aqui"; `cta`: comenta/segue/salva nas 2 últimas frases). As marcas viram técnicas do banco de referências (`EFEITOS_POR_MARCA`) e as tomadas saem de regras fixas (`montarTomadas`). `dados`: `{ roteiro, palavras, duracaoEstimadaS, frases[], tomadas[], material[], tecnicas[], tabela }`. Erros: `roteiro-ausente` (saída 2), `arquivo-inexistente`, `roteiro-vazio`. Aviso: `roteiro-longo` (> 90 s).

## Estilos (T02)

```sh
seueditor estilo validar <arquivo-ou-id> [--json]
seueditor estilo css <estilo> [--perfil perfil.md] [--saida arquivo.css] [--url-fontes prefixo] [--json]
seueditor estilo fontes <estilo> [--perfil perfil.md] [--json]
seueditor estilo sugerir --texto <roteiro.txt|"texto"> [--perfil perfil.md] [--json]            (V20)
seueditor estilo regras <estilo> --texto <roteiro.txt|"texto"> [--perfil perfil.md] [--json]   (V20)
```

- V20 (base dos estilos de nicho):
  - `escolha-estilo.ts` (`sugerirEstilo`): casa o `nicho` do perfil (vale 5) e as palavras do roteiro (1 cada, vocabulário PT-BR por nicho) com os `nichos` de cada estilo; devolve 1 sugestão e no máximo 1 alternativa (com ≥ metade dos pontos), cada uma com o `motivo`. Nada casado: `dinamico-creator`.
  - `regras-nicho.ts`: `verificarRegras` (termos de `regras_conteudo.proibidos`, sem acento/caixa/pontuação; termo de uma palavra casa por prefixo de 5+ letras), `credencialAusente` e `analisarRegrasNicho` (itens de QA, **só avisos**: `regra-nicho-<id>`, `credencial-ausente`, `assinatura-ausente`, `aviso-padrao-ausente`). O `qa` roda quando o estilo tem `regras_conteudo`.
  - `perfil.ts`: a credencial na Marca (`conselho` com UF, `uf`, `registro`, `especialidade`, `rqe`; `textoCredencial` → "CRM-SP 123456 · RQE 7890"). Conselho fora de `CONSELHOS` avisa `perfil-conselho-desconhecido`; UF inexistente é erro.
  - `texturas.ts` (`declaracaoTextura`): o CSS das 11 texturas de fundo, usado por `layout.ts`, `colagem.ts` e `cenaCheia` em `seueditor-bloco.js` (contraste do pior caso conferido em `ferramentas/v20/fundos.ts`).
  - `plano-cenario.ts`: homografia dos 4 cantos (`matrizCenario`), convexidade e deriva do plano (`derivaDoPlano`, limite 12 px) para o bloco `texto-no-cenario`.
  - `legenda.ts`: `entrada_palavra`, `disposicao`, `ancora` e o tipo `composicao` (papéis `ligacao`/`normal`/`chave`/`emocao`/`virada`); os campos só entram no plano da legenda quando diferem do padrão, então os 4 estilos-base renderizam igual (conferido por `ferramentas/v20/regressao.ts --comparar`).
  - Contrato para os estilos V21–V30 (validado, sem efeito até o ticket do estilo): `tokens.fontes.<papel>.eixos` (V26; etiqueta de 4 letras, `wght` recusado), `tokens.ilustracoes.render` (V21+), no plano `arco[]` (V22), `extras[].manter_ambiencia_db` (só B-roll, V22) e `moldura: "grampo"` (só janela, V24). No plano, cada um avisa `recurso-ainda-sem-efeito`.
  - V26 (Caderno de Receita) liga, só quando o estilo pede: `tokens.fontes.<papel>.eixos` (`fontes.ts` baixa cada instância com o eixo fixo, `Fraunces:ital,wght,SOFT@0,400,100;…`, numa pasta e chave de manifesto próprias, `chaveFamilia` → "Fraunces [SOFT=100]"; `estilo.ts` põe `font-variation-settings` no `@font-face` e no `#main`), `camera_e_legenda.looks.proteger: "comida"` (`looks.ts`, `protegerComida`: o look parcial com a maior intensidade em que as cores de comida de `CORES_COMIDA` ficam com ΔE ≤ 5,5 e giro ≤ 6°; folha em `ferramentas/v26/comida.ts`) e `som.respeitar_ambiente` (`ambiencia-cozinha.ts`: a trilha desce para −30 dB onde o áudio tem som forte fora da fala; o `mixar` avisa `trilha-baixa-no-ambiente`). Os blocos do estilo usam `caderno-de-receita.ts` (âncoras → marcas da `lista-ingredientes` no plano, fotos da `foto-fita` tiradas do `base.mp4` no compor, SFX que dependem dos parâmetros) e o QA de direção está em `qa-caderno-de-receita.ts`.
  - `conferencia-gravacao.ts` (`avisoFundoParaEstilo`): `fundo-claro-para-estilo` quando a mediana de luz do quadro passa de `gravacao.fundo_max_luminancia`. `tomadas --estilo` devolve `dicasEstilo` e `planosExtra` de `gravacao`.
- V23 (estilo Prontuário, saúde):
  - `qa-prontuario.ts` (`analisarProntuario`), chamado pelo `qa` só quando o estilo é `prontuario`: `mito-fato-sem-fonte` (falha), `valor-fora-da-fala` (os números de laudo, faixa-referencia, regua-medida e linha-ecg têm de se ouvir na fala do trecho, ±2 s), `linha-ecg-fora-do-corte` (o pico do QRS, 0,40 s depois do início, cai num corte com erro ≤ 1 quadro), `antes-depois-sem-nota`, `look-fora-do-estilo` (tinta, flash-cor, frio), `bloco-fora-do-tom` (zoom-impacto, borrao-movimento, palavra-roleta) e `rqe-ausente`.
  - `composicao.ts`: o `carimbo-medico` recebe nome, credencial e especialidade do perfil.md como a assinatura-profissional; `regras-nicho.ts` conta o carimbo como a credencial na tela.
  - `render-traco-clinico.js`: registrado com `B.registrarRender` (o ponto único dos renders, V21); o `seueditor cena criar` cola só o render do estilo do plano (`tokens.ilustracoes.render`) e chama `B.usarRender`. A troca de ilustração numa cena (`htmlComIlustracao`) agora vai até o `return` do embrulho (antes parava no `})();` do base.js e deixava resto).
  - `fontes.ts`: Manrope e IBM Plex Mono como OFL-1.1.
- V27 (Placar):
  - `batida.ts` (`cortarNaBatida`): com `movimento.ritmo.cortar_na_batida` e o BPM da faixa, o `mixar` acha a fase da batida no áudio da faixa (fluxo espectral do `musica.ts`, corrigido em 40 ms) e desloca o começo da trilha em até meia batida para pôr o maior número de cortes e entradas de bloco a ≤ 2 quadros de uma batida. Relatório em `audio-final.json` → `trilha.batida`. Sem o campo, nada muda.
  - `qa-placar.ts` (`analisarPlacar`): só com o estilo `placar`: `placar-carimbo-repetido` e `placar-look-quente` (falhas), `placar-cronometro-curto` (aviso).
  - `execucao-placar.ts` (`videosExecucao`): as duas cópias do vídeo base que o `compor` põe sob o bloco `execucao-certa-errada` (`[]` nos outros blocos).
  - Legenda: `legenda.italico` e `legenda.fonte_numeros` entram no plano só quando ligados. Ilustrações: `render-contorno-neon.js` (mesmo mecanismo do V21) e o `corpo` com vista de costas e 12 músculos.

- `<estilo>` é um id, procurado em `<pasta>/estilos/<id>.json` (estilos do usuário, D8) e depois em `estilos/<id>.json` do pacote (`.motor/estilos/`), ou o caminho de um `.json`.
- Contrato: `estilos/estilo.schema.json` (JSON Schema), interpretado por `esquema.ts` (validador próprio, sem dependências, mensagens PT-BR com o caminho do campo: "Falta o campo obrigatório \`cortes.silencio_min_ms\`."). `estilo.ts` soma as regras entre campos (cor citada existe em `tokens.cores`, peso da legenda existe na fonte, respiro < metade do silêncio mínimo...). Estilo-base da v1: `estilos/dinamico-creator.json`.
- `perfil.md`: a seção `## Marca` com `- chave: valor` (`nome`, `arroba`, `nicho`, `logo`, `cor_<nome>`, `fonte_<papel>: Família (pesos)`), lida por `perfil.ts`. Exemplo: `estilos/perfil.exemplo.md`. A marca sobrescreve só cores, fontes e logo (`aplicarMarca()`).
- Variáveis CSS: lista canônica em `estilos/TOKENS.md` (um teste garante que o CSS e o documento batem). Som, cortes e a política de punch-in são lidos do JSON pelos scripts.
- Fontes: `estilo fontes` baixa com `fetch` (só `fonts.googleapis.com/css2` e `fonts.gstatic.com`), subconjuntos `latin` e `latin-ext`, para `<.motor>/cache/fontes/` com `manifesto.json` (licença, pesos, faces, SHA-256). Idempotente. Sem rede: erro `sem-rede`. Família ou peso que não existe: `fonte-inexistente`. `estilo css` gera um `@font-face` por face em cache e avisa (`fontes-fora-do-cache`) do que falta.
- Erros: `estilo-inexistente`, `json-invalido`, `estilo-invalido` (com `dados.problemas[] = { caminho, codigo, mensagem }`), `perfil-inexistente`, `perfil-invalido` (saída 1); `argumento-ausente` (saída 2). Avisos: `perfil-sem-marca`, `perfil-chave-desconhecida`, `logo-ausente`, `peso-legenda-ajustado`, `fontes-fora-do-cache`.

## Catálogos de motion e de som (T03)

```sh
seueditor catalogo validar motion|som [arquivo] [--json]
```

- Sem `[arquivo]`, valida o catálogo do pacote: `motion/catalogo.json` ou `som/catalogo.json` (no ZIP: `.motor/motion/`, `.motor/som/`). Caminhos relativos dentro do catálogo (pasta do bloco, arquivo de áudio) partem da pasta dele.
- Contratos: `motion/catalogo.schema.json` + `motion/CONTRATO.md` (catálogo **e** runtime do bloco: CSS variables, parâmetros, tempo, `rosto.json`, máscara, caixas de QA) e `som/catalogo.schema.json` + `som/CATALOGO.md`. Exemplos válidos: `catalogo.exemplo.json` em cada pasta (`exemplo: true`); os catálogos de verdade começam vazios.
- `catalogo.ts` soma as regras entre campos (ids únicos, `sfx[].t` dentro da duração, tokens de `estilos/TOKENS.md`, `bloco.html` coerente com o catálogo, viradas/drops dentro da duração e em ordem, curva de loudness do tamanho certo, licença com redistribuição e fonte no acervo, arquivos de áudio existentes fora dos exemplos) e exporta os vocabulários controlados (`FUNCOES_MOTION`, `ZONAS_9_16`, `FAMILIAS_SFX`, `CLIMAS`, `TIPOS_PARAMETRO`, `VARIAVEIS_RESERVADAS`), `validarFaixa()` (música do usuário, D17) e `lerCatalogoMotion()`/`lerCatalogoSom()`.
- Ajudante de runtime dos blocos: `motion/seueditor-bloco.js` (`window.SeuEditor`).
- Erros: `catalogo-inexistente`, `json-invalido`, `catalogo-invalido` (com `dados.problemas[] = { caminho, codigo, mensagem }`) (saída 1); `argumento-ausente`, `argumento-invalido`, `argumentos-demais` (saída 2).

## Acervo de som (T12)

`som/catalogo.json`, `som/faixas/`, `som/sfx/` e `som/LICENCAS.md` são gerados por `ferramentas/catalogar-som.ts` a partir de `ferramentas/som/curadoria.json` (formato, tamanho e critérios em `som/CATALOGO.md`). Para o mixer nada muda: os avisos `sem-trilha`/`sem-sfx` só aparecem se o catálogo do pacote estiver vazio. Evidências: `ferramentas/t12/evidencias.ts` → `testes/saidas/t12/`.

## Música (T11, D17)

```sh
seueditor musica analisar <arquivo> [--catalogo] [--json]        # só mede; nada é gravado
seueditor musica receber <arquivo> --projeto <p> [--json]        # música do usuário no projeto
```

- **Entrada:** mp3, m4a/aac, wav (e flac/ogg/aiff) ou um vídeo (usa o primeiro áudio). Um ffprobe (streams, duração, tags `title`/`artist`) e **um** ffmpeg que, numa passada, mede o `ebur128=peak=true` e decodifica o áudio em PCM float mono 11025 Hz num arquivo temporário. Os dois com `-nostdin` e limite de tempo (30 s e 60 s + a duração). A análise é TS puro (`musica.ts`).
- **`dados` do `analisar`** (`AnaliseMusica`): `duracaoS`, `metadados` (título, artista, codec, canais, `temVideo`), `loudness` (`integradoLufs`, `picoDbtp`, `lraLu`, `curvaLufs`), `energia` (`janelaS: 0.5`, `db[]` RMS em dBFS e `lufs[]` momentâneo médio por janela, `nivel` 1–5), `bpm` (`valor` ou `null`, `estimado`, `confianca` 0–1, `candidatos[]`), `viradas[] = { t, intensidadeDb, direcao: "sobe"|"desce" }`, `drops[] = { t, intensidadeDb }`, `dropPrincipal` e `tempoS`. Com `--catalogo`, `dados` é a faixa no formato do `som/catalogo.json` (`origem: "usuario"`, `arquivo` absoluto).
- **Como mede:**
  - **BPM:** fluxo espectral (FFT 512, salto 64 = 172 quadros/s) menos a média local; autocorrelação; um "pente" soma os picos nos múltiplos 1–4 de cada período (50–220 BPM), com preferência suave por 120 BPM para escolher entre dobro e metade; período refinado pelos picos interpolados. `confianca` = pente no período − mediana do pente, reescalado. Abaixo de **0,35**, `bpm.valor` (e o `bpm` da faixa) é `null` e sai o aviso `bpm-incerto`. Dobro/metade podem acontecer: confira `candidatos`.
  - **Viradas:** energia em passos de 50 ms; em cada instante, potência média dos 2 s seguintes contra a dos 2 s anteriores. Máximos locais de |diferença| ≥ 4 dB, separados por 2 s; o instante é refinado para a subida mais forte entre janelas de 0,3 s (de 1 s antes a 0,5 s depois).
  - **Drops:** o mesmo, na energia **abaixo de 150 Hz** (entrada de bumbo e baixo; uma subida de ruído antes do drop engana a energia cheia): salto ≥ 6 dB que chega a até 4 dB do trecho mais alto. Sem graves na faixa, vale a energia cheia com salto ≥ 5 dB. `dropPrincipal` é o maior salto. Todo drop também entra em `viradas`.
  - **`nivel`/`energia` (1–5):** estimativa provisória (andamento + fração do tempo perto do trecho mais alto; sem pulso, 1–2). A curadoria (T12) ou o agente corrige.
- **`musica receber`:** exige um projeto existente (`projeto-inexistente` senão). Analisa antes de copiar (um arquivo ruim não toca no projeto), copia o original intocado para `projetos/<p>/musica/<nome>` (com SHA-256 conferido) e grava:
  - `musica/faixa.json`: a faixa no formato do catálogo (`origem: "usuario"`, `id: "usuario-<slug>"`, `arquivo` relativo a `musica/`, `clima: []`, `analise.revisado_a_mao: false`), validada por `validarFaixa()`;
  - `musica/analise.json`: a `AnaliseMusica` completa (`arquivo` relativo ao projeto);
  - `projeto.json` → `musica: { arquivo, faixa, analise, nomeOriginal, origem, sha256, bytes, recebidaEm, id, duracaoS, bpm, confiancaBpm, dropPrincipalS }` (caminhos relativos ao projeto).
  - Uma trilha por projeto: outra música **substitui** a anterior (apaga o áudio anterior, aviso `musica-substituida`); a mesma de novo não muda nada (aviso `musica-repetida`).
- **Erros:** `arquivo-ausente`, `argumentos-demais`, `projeto-ausente` (uso, saída 2); `arquivo-inexistente`, `audio-ilegivel`, `sem-audio`, `audio-curto` (< 1 s), `falha-decodificar`, `tempo-esgotado`, `projeto-inexistente`, `copia-divergente`, `faixa-invalida` (saída 1). Avisos: `bpm-incerto`, `extensao-incomum`, `musica-substituida`, `musica-repetida`.
- **Tempo:** ~0,2 s para 30 s de música (M4, motor de dev).
- **Validação:** só com faixas **sintéticas** (`testes/sintese-musica.ts`: 90, 100 com swing, 120 com subida, 128 em vídeo e 140 com acentos no contratempo, mais uma sem bateria). Com música real (T12, 5 trilhas do acervo, `testes/saidas/t12/bpm.json`): 3 batem com uma contagem independente por onsets de grave (±2%), 1 dá o dobro da contagem (bumbo em meio tempo) e 1 é inconclusiva (hip-hop com bumbo sincopado: T11 87,5, contagem 113; ouvir).

### Interfaces para os próximos tickets

- **T12 (catalogação do acervo):** `analisarArquivo(caminho)` + `paraFaixa(analise, { arquivo, origem: 'acervo', clima, energia, licenca, fonte, titulo, artista, notas })` de `musica.ts` dão a faixa pronta para o `som/catalogo.json`; valide com `validarFaixa()`/`validarCatalogoSom()`. A curadoria preenche `clima` (obrigatório no acervo), revisa `energia`, viradas e drops e marca `analise.revisado_a_mao: true`.
- **T17 (mixagem):** se `projeto.json` tem `musica`, ela substitui a do catálogo (D17). Leia `musica/faixa.json` (mesmo formato de uma faixa do catálogo; o áudio é `musica/<faixa.arquivo>`) e, para detalhe, `musica/analise.json` (`energia.lufs` em 0,5 s, `dropPrincipal`, intensidades). Se `arquivo` for um vídeo, use o primeiro áudio (`-map 0:a:0`). `bpm: null` quer dizer sem pulso confiável: alinhe pelas viradas.

## Folhas de quadros e extras (T10, D16)

```sh
seueditor folha <video> [--intervalo 2s] [--grade] [--saida arquivo.png] [--inicio 12s] [--fim 20s] [--largura 240] [--colunas N] [--json]
seueditor extras receber --projeto <p> <arquivos...> [--json]
seueditor extras descrever --projeto <p> <id> --descricao "..." [--sugestao-trecho 12.5-16 [--modo tela_cheia|sobreposto] [--fala "..."]] [--json]
seueditor extras listar --projeto <p> [--json]
```

### `folha` (`folha.ts`, `texto-bitmap.ts`)

- **Quadros:** um ffmpeg decodifica o trecho e, por `select`, pega o **primeiro quadro em ou depois** de cada instante `início + k·intervalo` (vale para VFR; o quadro fica até 1 quadro depois do rótulo). HDR vira SDR com o `filtroTonemap` do T06. Cada quadro sai em RGB do tamanho da célula; o mosaico é montado em TS e um segundo ffmpeg grava o PNG (stdin).
- **Layout:** célula de 240×426 para 9:16 (outras proporções com a mesma área; `--largura` muda o lado curto); colunas para o mosaico ficar quase quadrado (60 s a cada 2 s = 8×4, 1974×1762 px). Cabeçalho com nome, duração, trecho e intervalo. Acima de **60 quadros**, o intervalo sobe (aviso `intervalo-ajustado`).
- **Timestamps:** `m:ss` (ou `m:ss.d` com intervalos fracionados), numa caixa escura no canto inferior esquerdo de cada quadro.
- **Texto sem `drawtext`:** o filtro existe no ffmpeg 9.1 do motor, mas o fontconfig do build estático não acha configuração nem cache (`Cannot load default config file`), e `fontfile=` dependeria de uma fonte em disco (o cache do `estilo fontes` pode não existir). Os rótulos usam uma **fonte bitmap 5×7 embutida** (`texto-bitmap.ts`: dígitos, A–Z, `: . , - % / × _ ( ) + =`; acentos são removidos, minúsculas viram maiúsculas). Sai igual em qualquer máquina e os testes conferem os pixels.
- **`--grade`:** linhas finas amarelas em cada quadro; colunas e linhas quase quadradas, com **9 divisões no lado curto** (9:16 → colunas **A–I** × linhas **1–16**, cada célula ≈120×120 px no 1080×1920; horizontal → A–P × 1–9). Os rótulos ficam numa margem em volta do quadro (nada cobre a imagem além das linhas); o timestamp vai para baixo do quadro. `regiaoDaCelula(grade, "C7")` devolve a região em frações 0–1.
- **API (T18):** `OpcoesFolha.instantes` (instantes avulsos, ordenados e sem repetição, até 60; `intervaloS` vira 0 e o ffmpeg decodifica só do primeiro ao último) e `OpcoesFolha.anotar(img, plano)` (desenha no mosaico antes de gravar o PNG). O QA usa as duas nas folhas de risco.
- **Saída padrão:** `projetos/<p>/trabalho/folhas/<nome>[-grade].png` quando o vídeo está num projeto (ou é `prontos/<p>-vN.mp4`); senão `.motor/cache/folhas/`.
- **`dados`** (`ResultadoFolha`): `arquivo`, `largura`/`altura`, `celula`, `colunas`/`linhas`, `intervaloS`, `inicioS`/`fimS`, `quadros[] = { t, rotulo, x, y }` (posição do quadro no mosaico), `quadrosLidos`, `grade` (`colunas`, `linhas`, `rotulosColunas`, `rotulosLinhas`, `colunaPct`, `linhaPct`) ou `null`, `margem`, `video` (`duracaoS`, dimensões, `hdr`, `vfr`), `tempoS`.
- **Erros:** `video-ausente`, `argumentos-demais`, `opcao-invalida`, `saida-invalida`, `trecho-vazio` (uso, saída 2); `arquivo-inexistente`, `arquivo-invalido`, `falha-folha`, `folha-vazia` (saída 1). Avisos: `intervalo-ajustado`, `quadros-faltando`.
- **Tempo:** ~4,5 s para os 60 s do IMG_8415 (HEVC 10 bits HDR, M4, motor de dev); ~0,3 s para um vídeo sintético de 60 s.

### `extras receber` (`extras.ts`)

- **Validação antes de copiar:** todos os arquivos são sondados primeiro; um inválido aborta sem tocar no projeto. Erros: `projeto-ausente`, `arquivo-ausente` (uso); `projeto-inexistente`, `arquivo-inexistente`, `formato-nao-suportado`, `arquivo-invalido`, `imagem-invalida`, `broll-curto-demais` (< 0,5 s), `falha-broll`, `broll-invalido`, `heic-ilegivel`, `falha-miniatura`.
- **Original:** copiado intocado para `recebidos/` (SHA-256 conferido). O mesmo conteúdo de novo no projeto é ignorado (aviso `extra-repetido`).
- **B-roll** (`.mp4 .mov .m4v .webm .mkv .avi .3gp`) → `extras/broll-NN.mp4`: sem áudio, 30 fps CFR, SDR BT.709 (HDR HLG/PQ/Dolby Vision 8.4 pelo filtro do T06), **cover** para 1080×1920 com recorte central, H.264 High CRF 18 yuv420p com **keyframe a cada 15 quadros (0,5 s)**, `+faststart`. A saída é conferida por probe. Avisos: `recorte-central` (proporção mais de 2% longe de 9:16; diz quanto da largura/altura continua visível: 16:9 → 32% da largura), `baixa-resolucao` (ampliado), `audio-descartado` (D16). A D12 não vale para extras.
- **Print:** PNG, JPG/JPEG e WEBP são copiados como vieram (`extras/print-NN.<ext>`; `.jpeg` vira `.jpg`). **HEIC/HEIF** → `extras/print-NN.jpg` (q 2, rotação aplicada, lado maior até 3840 px). O ffmpeg 9.1 do motor **decodifica HEIC**, inclusive as grades de tiles das fotos do iPhone (o probe usa as dimensões da grade, não as do tile). A conversão é em duas etapas (PPM sem perdas, depois JPG), porque a grade vira um filtro complexo implícito que não aceita `-vf`.
- **Para o agente olhar:** `extras/folhas/<id>.png`, a folha do B-roll (intervalo 0,5 s até 12 s, 1 s até 30 s, 2 s acima) ou a miniatura do print (lado maior até 1536 px, sem ampliar).
- **`projetos/<p>/extras.json`:** `{ versao: 1, extras: Extra[] }`, gravado a cada extra pronto. `Extra = { id, tipo: "print"|"broll", arquivo, origem: { nomeOriginal, caminho, recebido, sha256, bytes, recebidoEm, probe }, probe, folha, tratamento: { enquadramento?, visivel?, ampliado?, hdrConvertido?, audioDescartado?, convertidoDe?, reduzido? }, descricao: null, sugestao_trecho: null }`. Caminhos (`arquivo`, `folha`) relativos ao projeto. `probe = { formato, codec, largura, altura, bytes, duracaoS?, fps?, vfr?, hdr?, temAudio? }`.
- **`extras descrever`:** grava `descricao` e/ou `sugestao_trecho = { inicio, fim, modo?, fala? }` (tempo **editado**, o da `timeline.json`; `--sugestao-trecho nenhum` limpa). Erros (uso): `id-ausente`, `extra-inexistente`, `nada-a-gravar`, `descricao-vazia`, `sugestao-invalida`, `sugestao-ausente`, `modo-invalido` (B-roll só em `tela_cheia`).
- **Validação:** só com arquivos sintéticos nos testes (B-roll HLG horizontal, vertical, PNG, JPG, HEIC simples e em grade 2×2 montados por `testes/heif-sintetico.ts`, porque o ffmpeg não tem muxer HEIF). Evidências com o corpus em `testes/saidas/t10/`.

### Interfaces para os próximos tickets

- **T16 (composição):** cada `Extra` vira um item de `decupagem.json → extras[]` com `paraDecupagem(extra, inicio, fim, modo?)`: `{ id, tipo, arquivo, inicio, fim, modo, descricao? }`. O `arquivo` já é relativo ao projeto, no formato e com a extensão que o `decupagem.ts` aceita; o B-roll já está a 30 fps, SDR, 1080×1920 e mudo.
- **T18 (QA):** `seueditor folha prontos/<p>-vN.mp4 --json` (ou `gerarFolha(video, saida, opcoes)`) dá a folha do render com `quadros[].{t, x, y}` para achar cada quadro no PNG; `--grade` + `regiaoDaCelula()` traduzem "C7" em região do quadro; `--inicio/--fim/--intervalo 0.5s/--largura 540` aproximam um trecho.
- **T19 (skill):** depois de `receber`/`normalizar`, `extras receber` → o agente abre cada `folha` → `extras descrever` (descrição + sugestão de trecho pela transcrição) → escreve `extras[]` no `decupagem.json`. Para conferir o bruto ou o render, `folha`. Na dúvida sobre o encaixe, o agente pergunta (D16).

## Composição, prévia e render (T16)

```sh
seueditor compor <projeto> [--estilo <id>] [--perfil <perfil.md> | --sem-perfil] [--sem-aprendizado] [--sem-lint] [--json]
seueditor previa <projeto> [--porta 3017] [--json]      # sobe o preview e imprime a URL
seueditor previa <projeto> --estado | --parar [--json]
seueditor previa <projeto> --rascunho [--json]          # MP4 rascunho em previa/rascunho.mp4
seueditor renderizar <projeto> [--versao vN] [--json]   # prontos/<projeto>-vN.mp4 (D20)
```

O `<projeto>` é posicional ou vem em `--projeto` (nome da pasta ou caminho).

### Plano: `decupagem.json` e `plano.md`

O agente escreve `projetos/<p>/decupagem.json`, validado por `motion/decupagem.schema.json` e pelas regras de `decupagem.ts`. Todos os tempos estão em **tempo editado**, em segundos, e são arredondados para o quadro (30 fps).

- **Topo:** `{ versao: 1, projeto, estilo, resumo, legenda: { ativa }, eventos[], extras[] }`.
- **Evento:** `{ id, tipo_momento, inicio, fim, bloco, nivel: 1|2|3, parametros, zona }`. Opcionais: `cena`, `camada`, `nota` e `fala`.
  - `bloco` é um id do catálogo, ou `null` no nível 3.
  - `zona: null` usa a zona padrão do bloco.
  - O `id` vira o id da instância.
- **Níveis:**
  - **1:** o bloco do catálogo, copiado para `composicao/blocos/<id>/bloco.html` e refeito a cada `compor`.
  - **2:** a mesma cópia, porém editável. Depois de criada, o `compor` nunca a sobrescreve. Os parâmetros continuam vindo do plano.
  - **3:** cena sob medida em `cena` (HTML relativo ao projeto, com o mesmo contrato de um bloco). Exige `camada` (`sobreposto` ou `tela_cheia`) e `zona`.
- **Extra (interface mínima esperada do T10):** `{ id, tipo: "print"|"broll", arquivo, inicio, fim, modo: "sobreposto"|"tela_cheia" }`. Opcionais: `movimento` (`leve` ou `nenhum`), `zona` (só para print sobreposto), `midia_inicio` (segundos dentro do B-roll) e `descricao`.
  - `arquivo` é relativo ao projeto, por exemplo `extras/x.png`.
  - Print: `.png`, `.jpg`, `.jpeg` ou `.webp`. O T10 converte HEIC.
  - B-roll: `.mp4`, `.mov`, `.m4v` ou `.webm`. Entra só em `tela_cheia`, sempre mudo.
  - O T10 deve entregar o B-roll já normalizado: 30 fps, SDR, keyframes frequentes e de preferência vertical. A composição usa `object-fit: cover`.
  - O áudio do arquivo é descartado: o áudio do vídeo é sempre o da timeline, ou o `audio-final.wav`.
- **Problemas (saída 1, `decupagem-invalida`, com `detalhes.problemas[]`):**
  - erros de schema;
  - id reservado ou repetido;
  - intervalo vazio ou fora da edição;
  - bloco desconhecido;
  - parâmetro obrigatório ausente, desconhecido ou de tipo errado;
  - zona proibida;
  - extra sem arquivo ou com extensão errada;
  - dois blocos de câmera, ou dois extras, sobrepostos.
- **Avisos:**
  - `parametro-fora-do-limite` (`max_chars`, `max_itens`, `min` e `max`);
  - `duracao-fora-da-recomendada`;
  - `rastreamento-sob-camera`;
  - `rastreamento-sob-extra`.
- O `plano.md` é gerado a partir do JSON a cada `compor`, numa tabela legível. Não edite o `plano.md` à mão.

### O que o `compor` monta (`projetos/<p>/composicao/`)

- **`assets/base.mp4`:** os trechos da timeline quadro a quadro (libx264 CRF 16, keyframe a cada 0,5 s, sem áudio).
- **`assets/audio-timeline.wav`:** os mesmos trechos, com o crossfade de 10 ms em cada junção.
- **`assets/audio-final.wav`:** link do `projetos/<p>/audio-final.wav` (T17), quando ele existe.
- **Câmera:** o punch-in transforma o vídeo base e os recortes.
- **Blocos e cenas:** um host por instância, com `data-variable-values`.
- **`assets/pessoa/<hash>.webm`:** o recorte com alfa, para blocos com `mascara: true`.
- **Extras:** em `assets/extras/`.
  - B-roll: `<video muted>`.
  - Print em tela cheia: fundo desfocado mais a imagem inteira.
  - Print sobreposto: card do tamanho da imagem, centrado na zona.
- **Legenda:** `planejarLegenda`, em instâncias de até 60 s (`legenda-1`, `legenda-2`...). Posição (T24): além de boca, olhos, rosto e blocos, o custo soma 10 × o déficit de contraste abaixo de 1,2 × o mínimo do QA, medido como o QA mede (percentil 90 da luminância sob a caixa estimada do texto, pior quadro da frase) em quadros do `base.mp4` (um a cada 5, cinza 135×240, cache `trabalho/composicao/fundo-legenda.cinza` pela chave do base; B-roll em tela cheia lido do próprio B-roll; print ou cena em tela cheia, menos transições, fotografado no Chrome do motor sem a legenda, a mesma montagem do render, pela `fotografarComposicao` de `qa-medicao.ts`: o index sem a legenda, um quadro a cada 5 do trecho, cache `trabalho/composicao/fundo-composto.cinza` pela chave da página e dos blocos; o planejamento da legenda passou para o fim do `compor`, depois dos blocos e extras). Blocos que repetem a fala (T24): os de texto, a lista, o card de número, o CTA e os prints (pela `descricao`); números comparados pelo valor (`chavesComparaveis`). Frase sem fundo legível fora dos blocos: aviso `legenda-pouco-contraste`. `legenda.linha_base_pct` no plano fixa a altura só daquele vídeo (sem o custo de contraste).
- **Legenda × bloco que repete a fala (T24):** `blocosTextoDoPlano` passa ao `planejarLegenda` os blocos de `TEXTO_DO_BLOCO` (`enfase-palavra.palavra`, `gancho-cinetico.texto`, `texto-atras-pessoa.texto` e, no V04, os blocos de texto sem fundo próprio: `gancho-cartaz`, `palavra-riscada`, `titulo-impacto`, `texto-glitch`, `texto-neon`, `frase-desfoque`, `circulo-desenhado`, `sublinhado-desenhado`, `seta-desenhada`, `texto-espalhado`; com fundo próprio, em `TEXTO_DO_BLOCO_COM_FUNDO`: `rotulo-pilula`, `palavra-roleta`, `numero-pontos`, `moldura-tracejada`) e os eventos com `legenda` no plano. `blocosQueRepetem`: repete se ≥ metade das palavras significativas do texto (≥ 3 letras ou com número, sem palavras vazias; sem acento, caixa e pontuação) aparece na fala de 0,6 s antes a 0,3 s depois do bloco. Modo `janela`: saem as palavras faladas durante o bloco e as repetidas (mesmo na folga); o resto de cada frase vira frase(s) menor(es), e a frase de antes termina quando o bloco entra; modo `frases` (bloco mais longo que as palavras + 3 s, ou lista, card de número e CTA): em cada frase com palavra repetida saem só as repetidas, as que ficam entre elas e as palavras não significativas coladas nas pontas ("me" em "me manda uma mensagem"); o resto da frase fica ("JEITO,"), e uma sobra que ficaria menos que a `permanencia_min` antes da próxima frase sai também. `"legenda": "manter"` desliga, `"ocultar"` força a janela. Os trechos vão em `plano.ocultas` (e `dados.legenda.ocultas`); os índices das palavras visíveis não mudam.
- **Reforço dos blocos de texto (T24):** para os eventos de `TEXTO_DO_BLOCO` com `fundo: "auto"`, `decidirReforco` mede o fundo (os mesmos quadros em cinza da legenda) sob a zona do bloco (no texto atrás da pessoa, a caixa acima da cabeça, com o véu próprio de 0,58 × 0,75) e resolve `tarja` se o contraste do texto ficar abaixo de `contrasteMinBlocoTexto` × 1,2 (a folga da legenda); senão `nenhum`. A decisão vai para o bloco como `fundo` e para `dados.reforcos`. A tarja usa `--reforco-texto-cor` e `--reforco-texto-opacidade` (`tokens.reforco_texto`, padrão `fundo`/0,7).
  - Desvia da boca e dos olhos (com o zoom do punch-in) e dos blocos ativos.
  - A área de cada bloco é a zona dele. O texto atrás da pessoa ocupa do topo até a cabeça; o callout, a faixa em volta do topo da cabeça.
- **Ordem de pintura (z):**

  | Camada | z |
  | --- | --- |
  | base | 1 |
  | câmera | 5 |
  | extra em tela cheia | 10 |
  | cena em tela cheia | 12 |
  | spotlight | 20 |
  | bloco sobreposto | 30 |
  | recorte da pessoa | z do bloco + 1 |
  | extra sobreposto | 33 |
  | callout | 35 |
  | bloco de tela cheia (flash) | 38 |
  | legenda | 40 |

- **`rosto.json` da edição:** vai embutido no `index.html` (`<script id="seueditor-rosto">`).
  - Amostras a 10 Hz mais os dois lados de cada junção, com `origem` por trecho.
  - `detectado: false` sob extras em tela cheia.
  - Sem a transformação da câmera: o bloco sobre punch-in não acompanha o zoom.
- **Avisos:**
  - `bloco-sem-rastreamento`: fallback do bloco, pelo mesmo `avaliarTrecho` do runtime;
  - `sem-rastreamento`;
  - `broll-curto`;
  - `copia-orfa`;
  - `audio-final-duracao`;
  - as frases da legenda sem posição livre.
- **Lint:** `hyperframes lint` no fim, salvo com `--sem-lint`.
- **Recompor é incremental.** `trabalho/composicao/manifesto.json` guarda o sha256 dos trechos, a identidade (caminho, tamanho, data) dos arquivos de origem e a codificação.
  - Vídeo base, áudio e recortes só são refeitos se isso mudar.
  - Mudar um parâmetro ou editar uma cópia de nível 2 leva ~1 s, com o lint incluído.

### Prévia e rascunho

- **`previa`:** sobe `hyperframes preview --background` na porta 3017 e imprime `http://localhost:<porta>/#project/composicao`. O estado fica em `trabalho/composicao/previa.json`. O servidor fica no ar até `--parar`.
- **`--rascunho`:** `hyperframes render --quality draft` em `previa/rascunho.mp4`, ~30 s para 60 s de vídeo.
  - **Divergência da D19:** o rascunho sai em **1080×1920**, e não em 540p, porque o `--resolution` do HyperFrames 0.10.15 só tem predefinições de 1080p para cima.
  - Reduzir para 540p exigiria um segundo encode sem ganhar tempo, porque a captura domina.

### Render final (D20)

- `renderizar` renderiza o vídeo (`--crf 18`) e junta o áudio em AAC-LC 48 kHz estéreo 192 kb/s.
  - O áudio é o `audio-final.wav`, se existir, ou o da timeline, com o aviso `audio-sem-mixagem`.
  - `juntarAudioAac` roda com `-nostdin` e limite de tempo. Se estourar o limite, tenta de novo com `-aac_coder fast`.
- **Nunca sobrescreve uma versão.** `prontos/<p>-vN.mp4` existente dá o erro `versao-existente`, com a próxima versão na dica. Sem `--versao`, usa a próxima livre.
- No fim, `conferirD20` mede codec, perfil, resolução, fps, quadros, áudio, LUFS integrado e pico (ebur128) e devolve `dados.conformidade`. Fora da D20, o render ainda sai, com o aviso `fora-da-d20`.

### Interfaces para os próximos tickets

- **T17 (mixagem):**
  - **Saída:** grava `projetos/<p>/audio-final.wav` em PCM 48 kHz, com a duração da timeline (±1 quadro), em tempo editado a partir de 0 e já em -14 LUFS / pico abaixo de -1 dBTP.
  - **Como entra:** o `compor` liga o arquivo em `composicao/assets/audio-final.wav`, e o `renderizar` o usa sem mexer no nível.
  - **Insumos:**
    - eventos com tempos e `bloco` (os SFX de cada bloco estão no catálogo);
    - `timeline.json` (junções);
    - extras.
- **T18 (QA):**
  - `conferirD20(arquivo)` em `saida.ts`;
  - os finais em `prontos/<p>-vN.mp4`;
  - no `index.html`, o JSON `seueditor-legenda` (plano da legenda com caixas por frase) e `seueditor-rosto`;
  - `data-qa-caixa` nos blocos e nos prints;
  - `dados.instancias[]` do `compor`, com id, tipo, bloco, nível, início, fim, zona, z e o veredito do rastreamento.
- **T19 (skill):** a sequência é `compor` → `previa` (o usuário vê) → ajustes no `decupagem.json` ou nas cópias de nível 2 → `compor` → `renderizar`.
  - O agente escreve só o `decupagem.json` e, no nível 3, a cena em `cenas/<nome>.html`.
  - Com o envelope `--json`, `avisos` traz o que corrigir antes do render.

## Mixagem (T17)

```sh
seueditor mixar <projeto> [--estilo <id>] [--catalogo <catalogo.json>] [--semente <texto>] [--stems] [--sem-aprendizado] [--json]
```

Grava `projetos/<p>/audio-final.wav` (PCM s16 48 kHz estéreo, exatamente `quadros × 1600` amostras, em tempo editado a partir de 0, já em −14 LUFS e pico abaixo de −1 dBTP) e o relatório `projetos/<p>/audio-final.json`. Depois: `compor` (liga o arquivo em `composicao/assets/`) e `renderizar` (usa como está). Código: `mixagem.ts` (funções puras + processos) e `comandos/mixar.ts`.

### Etapas

1. **Voz** (ffmpeg): os trechos da timeline com o crossfade de cada junção (`grafoAudioTimeline` de `composicao.ts`, o mesmo do áudio da timeline) → `highpass` em `som.voz.passa_alta_hz` → `afftdn=nr=8:tn=1` (redução leve, com rastreio do ruído; `nf` = menor `limiarDb` do `cortes.json` − 8 dB, entre −80 e −35) → medição → ganho até −20 LUFS → `acompressor` da `som.voz.compressao` (suave 2:1 em −18 dB; média 3:1 em −22 dB; forte 4:1 em −26 dB) → `deesser=i=0.3`.
2. **Trilha:** a música do usuário (`projeto.json.musica` → `musica/faixa.json`, D17); sem ela, o `trilha` do plano (id do catálogo; inexistente = erro `trilha-inexistente`); sem ele, uma das faixas **compatíveis** (pelo menos um clima em comum com `som.musica.climas` e `energia` a até ±1 da energia-alvo do estilo, `som.sfx.intensidade`: sutil 3, moderada 4, forte 5), sorteada pelo hash da semente (o nome do projeto). Sem compatível, a de mais pontos (3 por clima em comum, −1 por nível de energia de distância). Antes do T24 valia sempre a pontuação, e a única faixa com os 3 climas do Creator ganhava todas. Faixas `exemplo` não entram. `trilha.escolha` traz `criterio` (`plano`, `compativel`, `pontuacao`) e `compativeis`.
   - **Alinhamento:** escolhe o começo na faixa para um drop (3 pontos) ou virada (1) cair no gancho (+1) ou no CTA (+1,5) do plano (`tipo_momento` ou `funcao` do bloco), na 1ª passagem ou numa repetição (−0,25 por repetição); empate: o começo mais cedo.
   - **Loop/corte:** se a faixa acaba antes, repete a partir do primeiro drop (ou virada) depois de 1 s, com crossfade de potência constante de 0,4 s que termina no ponto de loop; se sobra, corta no fim da edição (com o fade de saída).
   - **Nível:** a trilha montada é medida e posta no loudness da voz tratada; a envoltória soma `volume_fala_db` nas regiões de fala e `volume_pausa_db` fora (rampas de `ataque_ms` antes da fala e `liberacao_ms` depois), com correção por região (onde o LUFS momentâneo da música passa da média dela, desce até 10 dB), mini-silêncio de 200 ms (rampas de 15 ms) antes dos eventos `virada`/`transicao`/`comparacao` e do ponto alinhado (no máximo um por segundo), e os fades do estilo.
   - **Regiões de fala:** as palavras da transcrição remapeada (`timeline.transcricao.palavras`), com 50 ms antes e 80 ms depois, unidas quando o vão é menor que `ataque + liberação + 50 ms` (mínimo 0,35 s).
3. **SFX:** cada `sfx[].t` dos blocos do plano vira um disparo em `quadro_inicial/30 − 0,5 ms + t` (o adianto do host, CONTRATO 2.4), ou `quadro_final/30 − t` com `ancora: "fim"`; transições (junção de clipes, entrada de extra ou cena de nível 3 em tela cheia) ganham a primeira de `whoosh-curto`/`whoosh-longo`/`flash-estalo`/`glitch` que o estilo usa, a −18 dB. O `pico_s` do arquivo é alinhado ao instante (à amostra). Nível relativo à voz: `ganho_db + (som.sfx.volume_db − (−16)) + intensidade` (sutil −4, moderada 0, forte +3; `nenhuma` desliga), contra o `loudness.integrado_lufs` do SFX no catálogo. Fora: família fora de `som.sfx.familias`, família sem som no catálogo, depois do fim do bloco, fora da edição e o `intervalo_min_ms` (no conflito fica o de maior `ganho_db`; empate, o primeiro). Arquivo: `hash(semente | id do disparo) % n` dentro da família, sem repetir o anterior da mesma família.
4. **Master:** soma em PCM float (TS) → ganho até −14 LUFS → limitador com sobreamostragem 4× (`aresample=192000,alimiter=limit=-2dB:level=0:latency=1`) → `loudnorm` em duas passadas (alvo −14 LUFS, TP −1,5, LRA 20, linear) → s16 48 kHz com `apad`+`atrim` na duração exata. Se o pico verdadeiro final não ficar abaixo de `som.loudness.pico_dbtp`, repete com o limitador em −3,5 dB. A medição final usa `ebur128` e `silencedetect` (−60 dB, 0,25 s) para o silêncio no fim.

Todo ffmpeg roda com `-nostdin` e limite de tempo (proporcional à duração; `OpcoesMixar.timeoutMs` troca todos). Intermediários em `trabalho/mixagem/` (apagados no fim; com `--stems` ficam `stems/voz.wav`, `trilha.wav` e `sfx.wav`, float, no ganho do master, antes do limitador).

### `audio-final.json`

`{ versao, mixador, projeto, geradoEm, arquivo, estilo, semente, duracaoS, quadros, alvo, entradas, voz: { filtros, brutaLufs, tratadaLufs, tratadaPicoDbtp, ruidoDb, ganhoInicialDb }, trilha: null | { origem, id, titulo, arquivo, escolha, inicioNaFaixaS, loopIniS, repeticoes, segmentos[], alinhamento: { ancora, ponto, passagem, tEdicaoS } | null, lufsBase, ganhoBaseDb, envoltoria, regioesFala[{ inicio, fim, correcaoDb }], miniSilencios[{ t, motivo }] }, sfx: { disparos[{ id, origem, evento, t, familia, sfx, arquivo, pico_s, inicioS, nivelDb, ganhoDb }], descartados[{ id, evento, t, familia, motivo }], familiasSemSom }, master: { mixLufs, ganhoInicialDb, limitadorDb, tentativas, loudnorm, normalizacao }, medicoes: { integradoLufs, picoDbtp, lraLu, duracaoS, amostras, silencioFinalS, ducking: { regioesS, vozFalaLufs, trilhaFalaLufs, diferencaDb } | null }, stems, tempos }`.

- **Erros:** `projeto-ausente`, `argumento-inesperado`, `argumento-invalido` (uso, saída 2); `projeto-inexistente`, `timeline-ausente`, `timeline-invalida`, `clipe-nao-normalizado`, `decupagem-invalida`, `estilo-inexistente`, `catalogo-inexistente`, `catalogo-invalido`, `musica-ausente`, `musica-invalida`, `tempo-esgotado`, `ffmpeg-falhou` (saída 1).
- **Avisos:** `sem-decupagem`, `sem-trilha` (catálogo sem faixas e sem música do usuário), `sem-sfx` (o plano pede SFX e o catálogo não tem nenhum), `sfx-familia-ausente`, `trilha-curta`, `trilha-sem-alinhamento`, `voz-muda`, `audio-mudo`, `mixagem-fora-do-alvo`, `silencio-no-fim`, `normalizacao-dinamica`, `trilha-alta-na-fala`.
- **Tempo** (M4, motor de dev): ~4,4 s para 59 s de vídeo com trilha e 22 SFX; ~7,9 s para 107 s (3 clipes, 31 trechos).

### Corpus (T17, catálogo de som sintético)

Feito antes do acervo (T12); a verificação com o acervo real está em `testes/saidas/t12/` (`ferramentas/t12/evidencias.ts`). Aqui, as medições usam `testes/sintese-sfx.ts` (8 SFX do `aevalsrc` com transiente em `pico_s` conhecido, faixas de `sintese-musica.ts`) e uma música de usuário sintética. Gerador: `ferramentas/t17/evidencias.ts`; saída em `testes/saidas/t17/` (`criterios.json`, `resumo.txt`, `saidas-cli.json`).

### Interfaces para os próximos tickets

- **T12 (acervo):** só o `som/catalogo.json` muda. O mixer usa de cada faixa `clima`, `energia`, `duracao_s`, `viradas_s`, `drops_s` (revisados à mão) e o arquivo; de cada SFX `familia`, `pico_s` (instante do transiente, alinhado ao quadro) e `loudness.integrado_lufs` (maior momentâneo em sons curtos: é a base do nível). Confira `pico_s` e o loudness com o ebur128 antes de catalogar; famílias do Dinâmico: `pop-seco`, `whoosh-curto`, `impacto-grave`, `tick-sutil`. Os avisos `sem-trilha`/`sem-sfx` somem sozinhos.
- **T18 (QA):** `audio-final.json` → `medicoes` (LUFS, pico, `silencioFinalS`, `ducking.diferencaDb` ≥ 18), `sfx.disparos[].t` (instante do pico de cada SFX, para conferir contra o quadro do evento) e `trilha.miniSilencios`. `conferirD20` mede o MP4.
- **T19 (skill):** a sequência fica `compor` → `previa` → ajustes → `mixar` → `compor` → `renderizar`. Depois de mudar o `decupagem.json` ou a timeline, mixe de novo (o `renderizar` avisa `composicao-desatualizada` se o `audio-final.wav` for mais novo que a composição). Para trocar a trilha: `musica receber` e `mixar`. Os avisos do `mixar` (`sem-trilha`, `sem-sfx`, `trilha-curta`) viram frases para o usuário.

## QA automático (T18)

```sh
seueditor qa <projeto> [--final [--versao vN]] [--sem-folhas] [--json]
```

Confere a composição (medida no Chrome), o áudio e, com `--final`, o MP4 de `prontos/` (a última versão, ou `--versao`). Grava `projetos/<p>/qa.json` e as folhas de risco em `projetos/<p>/trabalho/qa/folhas/` (as de um QA anterior são apagadas). O envelope sai `ok: true` mesmo reprovado: veja `dados.aprovado` e o aviso `qa-reprovado`. Código: `qa.ts` (regras puras, testáveis com medições sintéticas), `qa-medicao.ts` (Chrome, ffmpeg, ffprobe) e `comandos/qa.ts` (orquestra e grava). O checklist de autocorreção da skill fica em `pacote/skills/seueditor/references/checklist-qa.md`.

### Medição

- **Visual (Chrome):** `qa-medicao.ts` monta `trabalho/qa/pagina/qa.html` a partir do `index.html` (links simbólicos para `assets/` e `blocos/`; `src` de vídeo e áudio tirado). Cada host de bloco é montado no próprio documento (o HTML do bloco vai embutido num JSON, o id do host vira `<id>--qa-host`, os scripts rodam com `window.__hyperframes.getVariables`). Para cada quadro (30 fps, todos), os `.clip` ligam pelo `[início, fim)`, a timeline `main` e a de cada host já começado são posicionadas e o QA lê `SeuEditor.qa.caixas(t)`: blocos (`data-qa-caixa`), prints, a faixa da legenda (com a folga) e a **tinta** da legenda (`legenda-texto`, a união dos `.linha`). A câmera (punch-in) vem da matriz do `#base`; as zonas do rosto (`seueditor-rosto`, sem a câmera) são transformadas por ela. Chrome sem rede (`--host-resolver-rules`), lotes de 240 quadros. ~0,8 s para 1766 quadros.
- **Contraste:** 3 instantes por frase da legenda; o fundo é o quadro do vídeo base (ou do B-roll em tela cheia, ou a foto da composição sem a legenda nos prints e cenas em tela cheia) em cinza 270×480 (ffmpeg, lotes de 40 instantes); luminância = percentil 90 dentro da faixa da frase. Razão WCAG contra a cor do texto (`legenda.cor_inativa`).
- **Ritmo:** pelo plano resolvido (`validarDecupagem`) e pelas junções da timeline. "Pesado" = bloco de nível 2/3 que não é câmera nem `funcao` `legenda`/`overlay_ambiente`/`enquadramento`; extras contam como pesados.
- **Sincronia:** bordas das junções (`de`/`para`, tempo original) contra as palavras ancoradas do `cortes.json` (texto da transcrição); a borda leva o id do candidato do `cortes.json` que a gerou. Palavras do plano da legenda (`seueditor-legenda`, quadro de cada palavra) contra a transcrição remapeada da timeline. SFX: `audio-final.json` → `sfx.disparos`.
- **Áudio:** do MP4 (`--final`) ou do `composicao/assets/audio-final.wav`, decodificado em float 48 kHz estéreo: loudness e pico verdadeiro pelo `ebur128`; clipping, pico por janela de 100 ms e silêncio no fim em TS (`medirPcm`). `ducking.diferencaDb` vem do `audio-final.json`.
- **MP4:** `ffprobe` (streams e o `pts` de cada pacote de vídeo), decodificação completa (`-v error -f null`) e `conferirD20`.

### Regras e limiares (decisões provisórias)

| Regra | Categoria | Falha / aviso | Camada |
|---|---|---|---|
| `safe-zone` | visual | caixa (bloco ou faixa da legenda) passa > 2 px da safe area por ≥ 0,3 s (pelos lados, num quadro só: V11). Safe = a maior entre a das plataformas (topo 240, base 440, esquerda 64, direita 150) e `tokens.safe_area` do estilo | `plano` / `legenda` |
| `rosto` | visual | bloco ou **tinta** da legenda sobre olhos ou boca (interseção ≥ 4 px nos dois eixos) por ≥ 0,3 s. Não contam: texto atrás da pessoa com recorte (sem fallback), a folga da faixa da legenda, flash em tela cheia | `plano` / `legenda` |
| `rosto-coberto` | visual | aviso: bloco cobre ≥ 30% da zona do rosto (callout ancorado não conta) | `plano` |
| `colisao-legenda`, `colisao-blocos` | visual | interseção ≥ 4 px por ≥ 0,3 s | `plano` |
| `disputa-atencao` | visual | 2+ blocos com ≥ 10% do quadro juntos por ≥ 0,2 s | `plano` |
| `contraste-legenda` | visual | razão < 1,5:1 com contorno ≥ 3 px; < 3:1 sem | `legenda` |
| `texto-na-borda` | visual | texto de bloco com fundo próprio (`data-qa-card`, CONTRATO 2.7) a menos de 50% do padding da borda do card (`textoNaBordaFracaoPadding`, 1 px de tolerância), em qualquer quadro medido, na diagramação (sem as transformações da animação) | `plano` |
| `contraste-blocos` | visual | texto de bloco sem fundo próprio (`data-qa-fundo`) com razão < 1,5:1 (`contrasteMinBlocoTexto`), percentil 90 do fundo sob a caixa medida já com o véu de reforço, pior de até 3 quadros por caixa com o texto inteiro na tela | `plano` |
| `gancho`, `gancho-medido` | ritmo | nenhum evento no plano / nada medido além da legenda nos 3 primeiros s | `plano` |
| `motion-pesado` | ritmo | trecho de pesados com vãos < 1 s: aviso acima de `movimento.ritmo.max_motion_seguido_s` (8), falha acima dele + 2 s | `plano` |
| `estatico` | ritmo | sem corte, bloco, extra nem câmera: aviso > 1,5×, falha > 2× o maior `intervalo_corte_s` (4 → 6 e 8 s) | `plano` |
| `layout-area-vazia` | visual | área livre de um layout dividido (fora da transição), ou a tela de print, colagem que cobre ou cena de nível 3 em tela cheia, com menos de 1,5% dos pixels (0,5% na tela inteira) a mais de 24 níveis de cinza da mediana (o fundo) por mais de 0,3 s; fotos da composição sem a legenda a cada 3 quadros (`fotografarComposicao`); caixa medida de colagem (vídeo, preto na foto) conta como conteúdo (V11) | `plano` |
| `desequilibrio-horizontal` | visual | para cada bloco de zona fixa (sem `lateral` no catálogo, sem `lado`/`alinhamento`, fora de rosto e tela cheia), num quadro a 60% da duração: caixa do conteúdo visível (textos, imagens, svg, fundos com alfa ≥ 0,3 e cards declarados; sem a legenda e sem fundos de tela inteira) e centro de massa por área (`__qaConteudo`); falha quando o centro da caixa ou da massa fica a mais de `LIMIAR_DESEQUILIBRIO` × 1080 (2%, ~22 px, provisório) do centro do quadro (`CENTRO_QUADRO_X` = 540) (V11) | `plano` |
| `densidade-eventos` | ritmo | eventos visuais por minuto (entradas) fora da meta de `ritmo.densidade`: aviso; mais de 20% fora: falha (`densidade.ts`, V11) | `plano` |
| `densidade-parado` | ritmo | vão entre entradas (e marcas de cena de nível 3) acima de `paradoMaxS` do nível: aviso; acima do dobro: falha | `plano` |
| `densidade-repeticao` | ritmo | mesma chave (bloco, padrão de cena, look, layout, modo de extra) de novo antes de `repeticaoMinS`: aviso; antes da metade: falha | `plano` |
| `densidade-poluido`, `densidade-entradas` | ritmo | ≥ 3 gráficos juntos por > 0,2 s: falha; 2 juntos por > 1 s: aviso; ≥ 4 entradas em 1 s: aviso | `plano` |
| `densidade-mesmo-lugar` | ritmo | 3 gráficos seguidos no mesmo lugar (zona efetiva + lado) em 10 s, menos `area-livre`: aviso | `plano` |
| `densidade-respiro` | ritmo | gráfico entrando depois do início de uma virada/transição e antes de `fim + respiroViradaS`: aviso | `plano` |
| `explicacao-continua` | ritmo | cena com `etapas` (V19): mais de 20 s, ou 3 cenas contínuas em menos de 60 s: falha; outro gráfico (não tela cheia) a menos de 1 s depois do fim: aviso. A cena que cumpre a regra (≤ 20 s, toda etapa com fala, alguma mudança a cada ≤ 3 s) não conta como `motion-pesado` | `plano` |
| `cena-continua-sem-fala` | ritmo | etapa de cena contínua sem `fala`: falha | `plano` |
| `densidade-parado` (dentro da cena) | ritmo | cena contínua com mais de 3 s sem mudança (entrada, âncora de etapa, fim da contagem, saída): aviso | `plano` |
| `densidade-sem-motivo` | ritmo | evento de nível 1/2 sem `fala` ou `nota`: aviso (extras isentos) | `plano` |
| `corte-palavra` | sincronia | borda de corte a mais de 30 ms das duas pontas de uma palavra; ou palavra `cortadasNoMeio` da timeline | `cortes` |
| `legenda-sincronia` | sincronia | palavra ativa fora de [início, fim] da palavra falada ± 0,1 s (sem duração no whisper: do fim da cronometrada anterior ao fim da seguinte); texto diferente = `legenda-desatualizada` | `legenda` / `composicao` |
| `sfx-sincronia` | sincronia | aviso: SFX fora do evento (± 1 quadro) ou fora do quadro | `mixagem` |
| `loudness` | audio | integrado fora de −14 ± 1 LUFS | `mixagem` |
| `pico` | audio | pico verdadeiro ≥ −1 dBTP; localizado nas janelas de 100 ms com amostra acima do limite | `mixagem` |
| `clipping` | audio | ≥ 3 amostras seguidas com \|x\| ≥ 0,999 (trechos a menos de 0,25 s se juntam) | `mixagem` |
| `silencio-final` | audio | RMS < −60 dBFS em janelas de 50 ms no fim: aviso > 0,5 s, falha > 1 s | `cortes` |
| `ducking` | audio | aviso: voz < 18 dB acima da trilha na fala | `mixagem` |
| `mp4-duracao`, `mp4-fps`, `mp4-audio`, `mp4-integro`, `d20` | mp4 | duração ≠ timeline ± 1 quadro (vídeo e áudio); FPS nominal/médio ≠ 30/1, algum intervalo ≠ 1/30 s ou nº de quadros ≠ timeline ± 1; sem áudio; erro na decodificação; fora da D20 | `render` |

Avisos de contexto: `audio-sem-mixagem`, `audio-duracao`, `final-desatualizado`, `folhas-sem-render`, `erros-pagina`, `fallback-rastreamento` (o bloco caiu na versão segura) e os de `exigirComposicao` (ex.: `composicao-desatualizada`).

- **Persistência de 0,3 s:** a entrada de estilo dura 260 ms (o botox desliza 7 quadros por fora da safe, o print 4, o selo 3); 0,3 s não acusa entrada e saída e pega qualquer invasão que dá para ler.
- **Contraste 1,5:1 com contorno:** o texto branco com contorno escuro de 6 px é legível sobre parede clara (1,64:1 no img-8415), mas não sobre a camisa branca (1,15–1,18:1, legenda ilegível na folha). O mínimo WCAG para texto grande (3:1) vale sem contorno.
- **Ajuste no `compor`:** ele passa a atualizar o `mtime` do `index.html` mesmo quando o texto não muda; sem isso, um `compor` depois do `mixar` deixava a composição "mais velha" que o `audio-final.wav` e o QA e o `renderizar` acusavam `composicao-desatualizada` à toa.

### `qa.json`

`{ versao: 1, projeto, geradoEm, final: { arquivo, versao } | null, aprovado, resumo: { aprovado, ok, falhas, avisos, porCategoria }, itens[], folhas[], amostragem: { quadros, passo, fps, tempoChromeS }, limiares (LIMIARES_QA + safeEfetiva), fontes: { video, audio }, tempos: { totalS } }`.

- `itens[] = { id, regra, categoria, estado: 'ok'|'falha'|'aviso', t?, inicio?, fim?, camada?, instancia?, bloco?, mensagem, dica?, medidas? }`. Tempos em segundos, **tempo editado**. `id` é estável entre execuções para o mesmo problema (`regra/instancia/...@início`). Itens `ok` trazem o número medido em `medidas` (pior contraste, maior trecho estático...).
- `folhas[] = { grupo: 'problemas'|'gancho'|'transicoes'|'rastreamento', titulo, arquivo, video, instantes[{ t, motivo, itens[], x, y }] }` (`x`, `y` = célula no PNG; `itens` = ids do `qa.json`). Vídeo das folhas: o MP4 final com `--final`; senão o rascunho ou o final mais novo que o `index.html`; senão o vídeo base (aviso `folhas-sem-render`). Anotações: safe area em ciano, olhos e boca em magenta, caixa do item em vermelho (falha) ou laranja (aviso).
- **Erros:** `projeto-ausente`, `opcoes-conflitantes` (`--versao` sem `--final`), `versao-invalida` (uso, saída 2); `projeto-inexistente`, `composicao-ausente`, `final-ausente`, `final-inexistente`, `decupagem-invalida`, `falha-medicao-visual`, `falha-medicao-fundo`, `falha-medicao-audio` (saída 1).
- **Tempo** (M4, motor de dev, img-8415, 59 s): ~14 s com `--final` e folhas (Chrome ~1 s; contraste, áudio e 3–4 folhas no resto).

### Corpus (T18)

- `ferramentas/t18/plantar.ts` copia o projeto limpo para `2026-12-05-img-8415-defeitos` e planta: corte no meio de "sobrancelhas." (`cortes adicionar`), trecho estático (tira e04–e06 do plano), bloco sobre o rosto (`e08-preco` na zona `terco-inferior`), áudio estourado (+12 dB de 40 a 44 s no `audio-final.wav`) e legenda na safe zone (uma frase do plano da legenda em y = 1560). Grava `testes/saidas/t18/plantado-esperado.json`.
- Evidências em `testes/saidas/t18/` (`qa-limpo.*`, `qa-plantado.*`, `folhas-*`, `criterio-1.json`, `criterio-2.json`).
- O img-8415 limpo reprovou de verdade na primeira passada (v3): a legenda das frases f015/f016 caiu sobre a camisa branca (contraste 1,18 e 1,15:1). A causa era o plano: o `texto-atras-pessoa` de `e06-ia-faz` ocupava a área da cabeça e a legenda não tinha posição livre fora do rosto. Corrigido no plano (`e06` virou `enfase-palavra`), sem afrouxar a regra; v4 passa.

### Interfaces para os próximos tickets

- **T19 (skill):** depois do `compor` (e antes de entregar, com `--final`), rode `seueditor qa <p> --json`. Se `dados.aprovado` for falso, para cada item com `estado: 'falha'`, em ordem de camada (`cortes` → `plano` → `legenda` → `mixagem` → `render`): leia `regra`, `instancia`, `inicio`/`fim` e `medidas`, aplique a correção da tabela do `references/checklist-qa.md` (a `dica` do item diz o mesmo em uma frase), recomponha a partir da camada mexida e rode o QA de novo. Abra as folhas de `dados.folhas[].arquivo` e confira o que o QA não mede. Pare depois de duas tentativas na mesma falha e fale com o usuário. As mensagens já estão em PT-BR para repassar.
- **Autoteste:** o passo `qa` roda `qa <p> --final` e só reprova por falha de `mp4` ou `audio` (o vídeo de teste não é editado de verdade; a taxa do AAC só é cobrada com a amostra embutida, como no `conferir`).

## Aprendizado (T19)

```sh
seueditor aprendizado listar   [--estilo <id>] [--arquivo <md>] [--json]
seueditor aprendizado gravar   --secao cortes|audio|legenda|visual --chave <k> (--valor <v> | --delta <n>) [--motivo <texto>] [--estilo <id>] [--arquivo <md>] [--json]
seueditor aprendizado gravar   --secao <s> --nota "<texto livre>" [--arquivo <md>] [--json]
seueditor aprendizado esquecer <id> [--arquivo <md>] [--json]        # id de `listar`: audio/musica.volume_fala_db, visual/nota-1
```

O `aprendizado.md` (pasta de trabalho, D8) tem quatro seções de `- chave: valor` (comentário depois de ` #`, ` (`, ` —`) e notas em texto livre (`- texto` sem `chave:` no começo; a máquina não aplica, o agente lê). Título com ou sem acento, de qualquer nível (`## Áudio` = `## Audio`). Código: `aprendizado.ts` (puro + `carregarEstiloEfetivo`) e `comandos/aprendizado.ts`.

| Seção | Aplicada por | Chaves |
| --- | --- | --- |
| `Cortes` | `cortes sugerir` (`mesclarCortes`, T08) | `silencio_min_ms`, `respiro_ms`, `pausa_dramatica_max_ms`, `manter_ultima_tentativa`, `remover_tropecos`, `preservar_pausa_dramatica` |
| `Audio` → `som.*` | `mixar` | `musica.volume_fala_db`, `musica.volume_pausa_db`, `musica.fade_entrada_ms`, `musica.fade_saida_ms`, `sfx.volume_db`, `sfx.intensidade`, `voz.compressao`, `ducking.ataque_ms`, `ducking.liberacao_ms` |
| `Legenda` → `camera_e_legenda.legenda.*` | `compor`, `qa` | `tamanho_px`, `caixa`, `cor_ativa`, `cor_inativa`, `destaque_ativa`, `escala_ativa`, `contorno.largura_px`, `posicao`, `linha_base_pct`, `max_palavras_por_linha`, `max_linhas`, `max_chars_por_linha` |
| `Visual` | `compor` (`punch_in.escala` → `--punch-in-escala`), `qa` (`ritmo.max_motion_seguido_s`, `ritmo.densidade`); as outras são guia do agente | `punch_in.ativo`, `punch_in.nos_cortes`, `punch_in.escala`, `ritmo.densidade_motion`, `ritmo.densidade`, `ritmo.max_motion_seguido_s`, `ritmo.transicao_padrao` |

- **Merge** (`carregarEstiloEfetivo(ref, { aprendizado })`): estilo → aprendizado (Audio, Legenda, Visual) → marca do `perfil.md` (só cores, fontes e logo, `aplicarMarca`). Cada ajuste é aplicado e o estilo inteiro validado (`validarEstilo`); um valor que quebraria o estilo é ignorado com o aviso `aprendizado-valor-invalido`, e os outros valem. `mixar`, `compor` e `qa` usam o arquivo da pasta de trabalho; `--sem-aprendizado` (ou `aprendizado: null` na API) ignora. O `audio-final.json` grava `aprendizado: { arquivo, aplicados[{ id, caminho, valor, anterior }] }` e o envelope do `mixar` traz `dados.aprendizado` (só os ajustes `audio/*`) e `dados.trilha.envoltoria` (volumes usados). O envelope do `compor` traz `dados.aprendizado` com os ajustes que mudaram o que ele desenha (`legenda/*` e `visual/punch_in.escala`), cada um com `{ id, valor, anterior }`. **Tamanho da legenda (T24):** o `compor` passa o `tamanho_px` do estilo (o `anterior` do ajuste) como `tamanhoReferenciaPx`; o plano da legenda leva `tipografia.escala` = `tamanho_px / tamanhoReferenciaPx` (ausente quando é 1), o bloco encaixa cada linha na largura no tamanho do estilo e multiplica o resultado pela escala, e `caixaTexto` estima a largura do mesmo jeito. Assim "legenda menor" reduz todas as frases na mesma proporção.
- **`gravar`**: valida antes de gravar (faixas do schema e regras do estilo de referência: `--estilo`, o `estilo:` do `perfil.md` ou o `dinamico-creator`) e grava de forma atômica, trocando só a linha da chave (uma por seção; repetidas são apagadas) ou acrescentando no fim da seção; cria o arquivo (com as 4 seções) e a seção se faltarem. `--delta` soma ao valor efetivo atual (aprendizado, ou estilo). O `--motivo` vira comentário com a data. `dados = { arquivo, id, secao, chave, valor, anterior, efetivo, estilo }`.
- **`listar`**: `dados = { arquivo, existe, estilo, itens[{ id, secao, tipo: 'ajuste'|'nota', chave, valor, comentario, linha, efetivo? }], efetivos: { "<secao>/<chave>": valor } }`.
- **`esquecer`**: apaga o item (todas as linhas da chave na seção, ou a linha da nota). `dados = { arquivo, removido }`.
- **Erros:** `argumento-ausente`, `secao-invalida`, `chave-desconhecida`, `valor-invalido` (de uso), `delta-invalido`, `opcoes-conflitantes`, `nota-vazia` (saída 2); `valor-invalido` (fora da faixa do estilo), `item-inexistente` (saída 1). Avisos: `aprendizado-chave-desconhecida`, `aprendizado-valor-invalido`.

## Autoteste, perfil e prévia da marca (T21)

```sh
seueditor autoteste [--manter] [--json]
seueditor perfil validar [perfil.md] [--estilo <id>] [--json]
seueditor perfil salvar [--perfil perfil.md] [--nome ..] [--arroba ..] [--nicho ..] [--logo arquivo] [--estilo id]
                        [--cor-<nome> #hex]... [--fonte-<papel> "Família (pesos)"]... [--remover chave,chave] [--json]
seueditor marca previa [--perfil perfil.md | --sem-perfil] [--estilo <id>] [--saida arquivo.png] [--momento 1.8] [--json]
seueditor estilo listar [--json]
```

### `autoteste` (`autoteste.ts`)

- Roda numa pasta temporária, `<pasta de trabalho>/.autoteste/<id>/`, que faz as vezes da pasta de trabalho durante o teste (`SEUEDITOR_PASTA` trocada no próprio processo; o motor é o mesmo). `perfil.md`, `aprendizado.md`, `estilos/` e os projetos do usuário não são lidos nem tocados. A pasta é apagada no fim (com `--manter`, fica para o suporte); restos de execuções interrompidas com mais de 6 h são removidos.
- Cada passo chama o subcomando da CLI no mesmo processo (`executarCli` com `--json`) e lê o envelope: `motor` (`motor verificar`), `amostra`, `receber`, `normalizar`, `transcrever`, `cortes` (`sugerir` + `timeline`), `rastrear`, `compor` (grava um `decupagem.json` mínimo: `enfase-palavra` + legenda; `--sem-perfil`; lint), `mixar`, `renderizar`, `conferir` (D20 sobre a `conformidade` do render), `qa`.
- **Vídeo:** `pacote/autoteste/amostra.mp4`, se existir (no ZIP: `.motor/autoteste/`; veja o `LEIAME.md` da pasta); nesse caso o autoteste exige palavras transcritas e rosto em ≥ 50% das amostras. Sem ele, o ffmpeg do motor gera 6 s de `testsrc2` 1080×1920 com rajadas de tom de 220 Hz (0,9 s) e pausas (0,6 s): exercita todos os passos, mas o whisper devolve zero palavras ou uma alucinação curta ("Thank you.") e o rastreamento não acha rosto (aviso `pouco-rosto`, não é falha).
- **`mixar` (T17):** `mixar` e depois `compor --sem-perfil --sem-lint` (liga o `audio-final.wav` na composição). Com o acervo do pacote (T12), a mixagem leva uma trilha do acervo e o SFX do bloco; com o catálogo vazio (acervo ausente), sai só com a voz tratada e normalizada (avisos `sem-trilha` e `sem-sfx`).
- **`conferir`:** cobra H.264 High, 1080×1920, 30/1 e AAC 48 kHz estéreo e, com o `audio-final.wav` (sempre, desde o T17), -14 ±1 LUFS e pico < -1 dBTP. A taxa do áudio (192 kb/s) só é cobrada com a amostra embutida: no tom sintético o AAC do ffmpeg fica em ~160 kb/s (vai em `detalhes.naoConferido`).
- **Saída:** `dados = { ok, versao, motor, pasta, mantida, amostra: { origem: 'embutida'|'sintetica', duracaoS }, passos[], tempoTotalS, resumo }`, `passos[] = { nome, titulo, ok: true|false|null, estado: 'ok'|'falhou'|'pulado'|'indisponivel', tempoS, erro?, codigo?, dica?, detalhes? }`. Com falha: `ok: false`, erro `autoteste-falhou` (saída 1) com a dica do passo e `dados` completo; os passos seguintes ficam `pulado`. Aviso `passos-indisponiveis`. O progresso (`Autoteste [n/12] ...`) vai para o stderr.
- **`qa` (T18):** `qa <p> --final`; o passo reprova só por falha de `mp4` ou `audio` (visual, ritmo e sincronia dependem do conteúdo: no tom sintético a legenda tem pouco contraste com o `testsrc2`). A taxa do AAC fica de fora sem a amostra embutida, como no `conferir`. `detalhes = { resumo, folhas }`. Um passo novo ainda sem implementação pode entrar com `pendente: 'Txx'` (aparece como `indisponivel`, aviso `passos-indisponiveis`).
- **Tempo:** ~15–17 s no M4 com o motor de dev (render ~6 s, transcrição ~3 s, rastreamento ~3 s, QA ~1,6 s).

### `perfil` e `marca previa` (`marca.ts`)

- `perfil salvar` cria o `perfil.md` (modelo com "Como preencher" e "Notas") ou atualiza **só as chaves passadas** na seção `## Marca`, na ordem `nome, arroba, nicho, logo, estilo, cor_*, fonte_*`; o resto do arquivo (notas, prosa dentro da seção) fica intacto. O texto novo é validado por `analisarPerfil` antes de gravar (gravação atômica): valor inválido não estraga o perfil. `--logo` copia o arquivo para `<pasta do perfil>/marca/logo.<ext>` (PNG, SVG, JPG ou WEBP). `--estilo` precisa existir em `estilo listar`. Erros: `perfil-invalido`, `logo-inexistente`, `logo-formato`, `estilo-inexistente` (saída 1); `cor-desconhecida`, `chave-desconhecida`, `nada-a-gravar` (saída 2).
- Chave nova no perfil: `estilo: <id>` (`Marca.estilo`), o estilo escolhido na skill. `perfil validar` e `marca previa` usam esse estilo quando não recebem `--estilo`.
- `perfil validar` devolve `{ arquivo, valido, marca, faltando[], fontes: { emCache, faltando }, estilo }`; aviso `fontes-fora-do-cache` com o `estilo fontes` a rodar.
- `marca previa` monta em `.motor/cache/marca-previa/composicao/` uma composição de 3 s com `gancho-cinetico` (o nome, com a última palavra em destaque) e `cta-arroba` (logo e @), sobre um degradê `--cor-superficie` → `--cor-fundo` e uma silhueta, e tira um quadro com `hyperframes snapshot --at 1.8 --no-end`. Saída padrão `.motor/cache/marca-previa/previa.png` (1080×1920). Sem `--perfil`, usa `<pasta>/perfil.md` se existir. Erros: `fontes-ausentes` (rode `estilo fontes`), `perfil-invalido`, `previa-falhou`, `momento-invalido`. ~1,3 s.
- `estilo listar`: `dados.estilos[] = { id, origem: 'usuario'|'base', nome, descricao, valido, caminho }`.

## Cenas sob medida (V10)

`cenas.ts` + `comandos/cena.ts`: `seueditor cena criar|validar|previa <projeto> <evento>`.
`ilustracoes.ts` (V18): o catálogo de `motion/ilustracoes/`, o código da ilustração colado na cena (`cena criar --ilustracao <id>`) e a conferência de que os rótulos saem da fala (`cena validar`, regra `cena-rotulos-fala`).
`explicacao-continua.ts` (V19): a explicação contínua. `conferirEtapas` (plano: até 8 etapas, cada uma com `fala` ouvida no trecho dela, em ordem, estado conhecido, ilustração do catálogo; etapa sem fala é `cena-continua-sem-fala`), `marcasDasEtapas` (o quadro da âncora de cada etapa, para o `cena criar`), `parametroEtapas` (o parâmetro `etapas` que o compor passa à cena), `layoutDaCena` (o trecho `metade-inferior` com `cartao` que a cena abre sozinha, marcado `doEstilo` e `daCena`), `medirCenaContinua` e `analisarCenasContinuas` (a regra `explicacao-continua` do QA).

- `criar`: copia um padrão de `motion/cenas/` para `projetos/<p>/cenas/<evento>.html` e grava no evento `cena`, `padrao` e `parametros.marcas` (das `ancoras` da fala, pela transcrição da timeline). Recusa evento sem `fala` ou `nota` (`cena-sem-fala`). Não sobrescreve a cena sem `--forcar`.
- `validar`: composição mínima em `trabalho/cenas/<evento>/` medida pelo `medirComposicao` (com os ganchos `aoAbrir`, para ouvir a rede, e `depois`, para fontes, transbordo, fonte mínima, ocupação em tela cheia e o tempo por quadro) e pelas regras do `qa.ts`. Limites de legibilidade e ocupação em `LIMITES_CENA`. Relatório em `trabalho/cenas/<evento>.validacao.json`; com falha, sai `cena-reprovada` (código 1).
- V19, cena contínua (evento com `etapas`): o `criar` cola as ilustrações de todas as etapas (`htmlComIlustracoes`) e grava uma marca por etapa; o `validar` acrescenta `cena-etapa-fala` e `cena-rotulos-fala` por etapa, `cena-etapas-no-quadro` (o `data-etapa` do painel muda no quadro da âncora), `cena-contraste-etapas` (texto contra o fundo próprio, ≥ 3:1, no quadro assentado de cada etapa; `data-qa-fundo-cor` declara um fundo pintado em SVG) e o transbordo em cada etapa. A composição mínima recebe o `seueditor-layout` do trecho que vale na cena (a zona `area-livre` fica onde fica no vídeo).
- `previa`: render draft da composição mínima (`renderHf`, de `saida.ts`) em `previa/cenas/<evento>.mp4` e a folha `.png`; o tempo real de render entra no relatório da validação (`custo.previaS`).
- Limite de custo (DV4): `LIMITES_CUSTO` (por quadro, por cena, por vídeo); a soma do vídeo usa a última validação de cada cena de nível 3 do plano.

## Densidade e ritmo denso (V11)

`densidade.ts` + `comandos/densidade.ts`: `seueditor densidade <projeto> [--faixa <png>] [--sem-faixa]`.

- Nível em `movimento.ritmo.densidade` do estilo (`calmo` | `padrao` | `intenso`; sem o campo, `padrao`), trocado pelo `ritmo` do plano (`densidade` ou `eventos_por_min: [min, max]`, que vence). `metaDensidade` devolve a faixa e os limites do nível (`METAS_DENSIDADE`): calmo 6–15/min, parado 8 s, repetição 20 s, respiro 1,5 s; padrão 15–30, 5, 12, 1; intenso 25–60, 3, 8, 0,5 (rodada 3: era 30–60; looks não contam para a meta nem para o parado, e a saída de um evento conta como mudança para o parado).
- `eventosDensidade(plano, catalogo, { layoutEstilo, descartados })` (V19: a cena contínua vira um evento por etapa, da âncora dela à próxima, com chave própria): um evento por entrada de bloco, cena de nível 3, extra, trecho de `layout` (menos os automáticos do estilo) e trecho de `looks`, com a camada (`texto`, `camera`, `cor`, `ui-cena`), a chave de repetição, o lugar efetivo (zonas que caem na pessoa viram `area-livre` com layout aberto; `:esquerda`/`:direita` pelo `lado`/`alinhamento`), se é gráfico, se é virada, `fala`/`nota` e as `batidas` (marcas da cena). Punch-ins fora da tela cheia (`camerasForaDaTelaCheia`) entram em `descartados`, como o `compor` faz.
- `analisarDensidade(eventos, duracaoS, meta)`: itens no formato do QA (categoria `ritmo`, camada `plano`) e o `resumo` (eventos/min, por camada, maior parado, menor repetição, gráficos juntos, sem motivo). Usado pelo `compor` (avisos e `dados.densidade`), pelo `qa` e pelo comando.
- O comando grava `trabalho/densidade/faixa.txt` (uma coluna por segundo, uma linha por camada) e `faixa.png` (`faixaImagem`, 36 px/s).
- Validação do plano (`decupagem.ts`): `layout.trechos[]` e `looks.trechos[]` exigem `fala` e `nota`, e a `fala` é conferida com a transcrição (`conferirFala`, a mesma das cenas de nível 3).
- V11, rodada 3: `tetoLooks(duracaoS)` (`decupagem.ts`) dá o teto de looks por vídeo (2 trechos e, à parte, 2 `flash-cor` por ~60 s; problema `maximo` em `looks.trechos` acima dele). Os looks não contam em `analisarDensidade` (meta, camadas e "parado"; o resumo traz `looks` à parte) e, no "parado", as saídas também contam. Afinidade bloco × estilo: `estilos` no catálogo, conferida pelo `validarDecupagem` (`ESTILOS_CONHECIDOS`; fora dela é problema, com `forcar_estilo` + `nota` vira o aviso `bloco-forcado-no-estilo`). `SE.encaixar(..., { largura, otico })` centra a cena em tela cheia pela massa visual (fluxo-passos e linha-do-tempo); os padrões fluxo-passos e linha-do-tempo centram a coluna no card; o `antes-depois` empilha os cards numa zona alta e não quebra número e unidade.
- Faixa horizontal simétrica (V11, rodada 4; `faixa.ts`): `faixaHorizontal(esq, dir, lateral)` dá x de max(esq, dir) a 1080 − max(esq, dir) (150 a 930). Usada por `zonaPx` (com `lateral`), pela área livre dos layouts (`layout.ts`), pela colagem em tela cheia, pela faixa da legenda (`legenda.ts`) e pelo QA; o runtime tem a mesma conta (`SeuEditor.faixaHorizontal`, `SeuEditor.zona(nome, t, { lateral })`), conferida por teste. A safe-zone do QA reprova pelos lados sem persistência mínima (entrada que cresce ou desliza para fora).
- Layout sem área livre vazia (V11, rodada 2): `FOLGA_LAYOUT_Q` = 9 quadros (0,3 s). O `trechosDoEstilo` abre no máximo a folga antes do bloco, junta só blocos com buraco até a folga (a tela cheia entre dois trechos dura pelo menos a folga) e estende trecho curto só dentro dela; `quadrosTransicao` não passa da folga. `vaziosNaAreaLivre` dá os buracos de um trecho do plano (aviso `layout-area-vazia` no `compor`). `TRANSICOES_SO_TELA_CHEIA` (`zoom-impacto`, `borrao-movimento`) saem fora da tela cheia (aviso `transicao-fora-da-tela-cheia`) e não contam na densidade. A colagem que cobre a tela já entra com o primeiro item visível (e os ladrilhos do feed).
