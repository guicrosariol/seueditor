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

## Estilos (T02)

```sh
seueditor estilo validar <arquivo-ou-id> [--json]
seueditor estilo css <estilo> [--perfil perfil.md] [--saida arquivo.css] [--url-fontes prefixo] [--json]
seueditor estilo fontes <estilo> [--perfil perfil.md] [--json]
```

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
