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

Itens de `erros` e `avisos`: `{ "codigo": "binario-ausente", "mensagem": "...", "dica": "...", "detalhes": { } }` (`dica` e `detalhes` são opcionais). Sem `--json`, a saída é texto em PT-BR, e erros e avisos vão para o stderr.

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

Nunca use binários do PATH. Use `resolverBinario()` e `executarBinario()` de `motor.ts`, que procuram em `Documentos/Seu Editor/.motor/runtime/` (ou em `$SEUEDITOR_MOTOR/runtime/`).
