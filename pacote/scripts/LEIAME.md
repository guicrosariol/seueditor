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

Nunca use binários do PATH. Use `resolverBinario()` e `executarBinario()` de `motor.ts`, que procuram em `Documentos/Seu Editor/.motor/runtime/` (ou em `$SEUEDITOR_MOTOR/runtime/`). Para o HyperFrames, use `executarHyperframes()`, que roda o CLI dele com o Node do runtime e já aponta o Chrome, o ffmpeg e o cache para dentro do `.motor` (`ambienteHyperframes()`). Só o `motor.ts` pode criar processos: um teste falha se outro módulo de `pacote/` importar `child_process`.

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
