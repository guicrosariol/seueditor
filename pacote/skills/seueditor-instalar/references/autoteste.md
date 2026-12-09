# Autoteste

Confere que o editor funciona de ponta a ponta neste computador: um vídeo curto de teste passa por todos os passos de uma edição de verdade, numa pasta temporária que é apagada no fim. Os vídeos e a marca do usuário não são lidos nem tocados.

## Rodar

```sh
"$CLI" autoteste --json
```

- Leva **de 30 s a 2 minutos** (num Mac M4, ~15 s; a primeira vez é mais lenta porque o modelo de transcrição é carregado do disco).
- O progresso sai em linhas `Autoteste [n/12] ...` (fora do JSON). Antes de rodar, diga ao usuário: "Agora vou fazer um teste rápido com um vídeo de exemplo, para ter certeza de que tudo funciona."
- Não precisa de internet.

## O que ele roda

| # | Passo (`nome`) | O que confere |
| --- | --- | --- |
| 1 | `motor` | Todos os componentes do motor presentes e nas versões certas. |
| 2 | `amostra` | Cria o vídeo de teste com o ffmpeg do motor (ou usa o que veio no pacote). |
| 3 | `receber` | Cópia do vídeo para a pasta de trabalho (temporária). |
| 4 | `normalizar` | Conversão para o formato de trabalho (1080×1920, 30 fps). |
| 5 | `transcrever` | O transcritor e o modelo rodam. |
| 6 | `cortes` | Achar as pausas e montar a linha do tempo. |
| 7 | `rastrear` | O Chrome e o detector de rosto abrem e rodam. |
| 8 | `compor` | A montagem da edição com um bloco animado e a legenda. |
| 9 | `mixar` | A mixagem do áudio (voz tratada e normalizada, trilha do acervo de som e o efeito do bloco) e a nova montagem com esse áudio. |
| 10 | `renderizar` | O MP4 final sai. |
| 11 | `conferir` | O MP4 está no padrão (H.264, 1080×1920, 30 fps, áudio AAC 48 kHz, -14 LUFS e pico abaixo de -1 dBTP). |
| 12 | `qa` | Ainda não disponível nesta versão (aparece como `indisponivel`). |

O vídeo de teste não tem fala de verdade: é normal a transcrição sair vazia ou com uma ou duas palavras soltas, e o rastreamento não achar rosto. O autoteste só cobra palavras e rosto quando o pacote traz um vídeo gravado (`dados.amostra.origem` igual a `embutida`).

## Como ler o resultado

- **Verde:** `ok: true` e `dados.ok: true`. Diga ao usuário: "Teste concluído: está tudo funcionando." Não liste os passos, a não ser que ele pergunte. Os passos `indisponivel` não contam e não são falha; o aviso `passos-indisponiveis` só registra isso.
- **Falhou:** `ok: false`, `erros[0].codigo` é `autoteste-falhou` e `dados.passos[]` traz cada passo com `{ nome, titulo, ok, estado, tempoS, erro?, codigo?, dica? }`. O primeiro com `estado: "falhou"` é o que quebrou; os seguintes ficam `pulado`.
  1. Explique ao usuário em uma frase qual parte falhou, usando o `titulo` (ex.: "o teste parou na transcrição da fala").
  2. Siga a `dica` do passo. Quase sempre ela manda retomar a instalação do motor: vá para `instalacao-e-retomada.md`, depois rode o autoteste de novo.
  3. **Bloqueio do app, não do motor.** Se o `erro` ou os `detalhes` falarem em `EPERM`, `operation not permitted` ou `Failed to launch the browser process`, quem bloqueou foi o modo de segurança do seu app (no Codex, o sandbox): o Chrome do motor precisa abrir e escutar em `127.0.0.1`. Não retome o motor. Explique ao usuário em uma frase que o editor precisa abrir um navegador invisível no próprio computador, peça para ele dar acesso total a esta conversa (no Codex: modo de permissão *Full access*) e rode o autoteste de novo.
  4. Se a falha se repetir depois de retomar o motor, rode `"$CLI" autoteste --manter --json` (a pasta de teste fica em `dados.pasta`), diga ao usuário que é um problema para o suporte e informe o `titulo`, o `erro` e essa pasta.

| Passo que falhou | Causa mais comum |
| --- | --- |
| `motor` | Parte do motor faltando (`detalhes.faltando` diz qual): retome a instalação. |
| `amostra`, `normalizar` | ffmpeg danificado ou disco cheio. |
| `receber` | Sem espaço ou sem permissão na pasta `Seu Editor`. |
| `transcrever` | Modelo de transcrição incompleto ou danificado. |
| `rastrear` | Chrome ou MediaPipe bloqueados ou danificados (o macOS pode pedir permissão para o `chrome-headless-shell`). Com `EPERM` ou `Failed to launch the browser process`: sandbox do app (item 3 acima). |
| `compor` | HyperFrames incompleto ou fontes do estilo fora do computador: rode `"$CLI" estilo fontes dinamico-creator --json` (precisa de internet). |
| `mixar` | ffmpeg danificado ou disco cheio. |
| `renderizar` | Disco cheio, ou Chrome/HyperFrames com problema. |
| `conferir` | MP4 fora do padrão: caso de suporte. |
