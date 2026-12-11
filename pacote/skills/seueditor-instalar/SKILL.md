---
name: seueditor-instalar
description: Use para terminar de instalar, retomar, testar ou atualizar o Seu Editor (editor de vídeo para criadores) e para configurar ou mudar a marca do usuário (nome, @, nicho, logo, cores, fontes) e o estilo dos vídeos. Conduz o motor, o autoteste e a entrevista da marca em português simples.
---

# Seu Editor: instalação, autoteste e marca

O usuário é um criador de conteúdo, não um programador. Fale em português simples, frases curtas, sem jargão ("motor" e "autoteste" podem; "runtime", "envelope", "exit code" não). Faça tudo você mesmo pelos comandos abaixo e só peça ao usuário o que só ele pode fazer: aprovar um comando, mandar um arquivo ou responder uma pergunta.

## Onde as coisas ficam

```sh
SE="$HOME/Documents/Seu Editor"     # pasta de trabalho do usuário
MOTOR="$SE/.motor"                  # programa, substituído a cada atualização
CLI="$MOTOR/bin/seueditor"          # use sempre: "$CLI" <comando> --json
```

No Windows com PowerShell, defina os caminhos assim:

```powershell
$SE = if ($env:SEUEDITOR_PASTA) { $env:SEUEDITOR_PASTA } else { Join-Path $env:USERPROFILE 'Documents\Seu Editor' }
$MOTOR = if ($env:SEUEDITOR_MOTOR) { $env:SEUEDITOR_MOTOR } else { Join-Path $SE '.motor' }
$CLI = Join-Path $MOTOR 'bin\seueditor.cmd'
& $CLI motor verificar --json
```

Os exemplos abaixo e nas references usam sintaxe de shell: no PowerShell, troque `"$CLI"` por `& $CLI`, mantendo os argumentos. Para instalar ou atualizar, rode `.\instalar.cmd` na pasta do ZIP; para registrar subagentes depois, `& "$MOTOR\instalar.cmd"`. No Git Bash, os comandos `bash instalar.sh` e `"$CLI"` continuam válidos. Respeite `SEUEDITOR_PASTA` e `SEUEDITOR_MOTOR` se estiverem definidos; no Bash, ajuste `SE` e `MOTOR` para esses caminhos.

A pasta padrão do Windows é `%USERPROFILE%\Documents\Seu Editor`, sem redirecionamento automático para o OneDrive. Não execute como Administrador e não instale winget, Chocolatey ou Scoop.

- Todo comando da CLI aceita `--json` e devolve uma linha `{ "ok", "dados", "erros", "avisos" }`. Leia `erros[0].mensagem` e `erros[0].dica` e traduza para o usuário.
- Nunca use `sudo`, Homebrew, `npm install` nem o Node ou o ffmpeg do sistema. Tudo vem do motor.
- Não apague nem edite nada em `$SE` à mão. O `perfil.md` e a pasta `marca/` são gravados só pelo `"$CLI" perfil salvar`.
- Se o app pedir permissão para acessar a internet ou para escrever em `Documentos`, explique em uma frase por que precisa e peça para o usuário aprovar.
- Comandos demorados (instalação do motor e autoteste) podem passar do limite de tempo do seu ambiente: rode em segundo plano e acompanhe a saída. Enquanto isso, conte ao usuário o que está acontecendo, em linguagem simples.

## Primeiro passo: em que situação estamos

Leia `"$MOTOR/instalado.json"` (`versao`, `modo`, `versaoAnterior`, `runtime`, `skills`, `hosts[].estadoAgentes`).

| Situação | O que fazer |
| --- | --- |
| O arquivo não existe | O pacote não foi instalado. Peça para o usuário arrastar o ZIP do Seu Editor para a conversa, descompacte e siga o `LEIA-ME-AGENTE.md` de dentro dele (`bash instalar.sh`). Depois volte aqui. |
| O usuário pediu para **atualizar o Seu Editor** (mandou um ZIP novo) | `references/atualizar.md`, seção "Atualizar o Seu Editor". |
| O usuário pediu para **mudar a marca** (cor, logo, @, fonte...) | `references/atualizar.md`, seção "Atualizar a marca". |
| O usuário quer trocar o **estilo** | `references/escolha-do-estilo.md`. |
| Qualquer outro caso (instalação nova, "termine de instalar", algo deu errado) | O roteiro abaixo, do começo. Pule o que já estiver pronto. |

## Roteiro da primeira vez

Antes de começar, diga ao usuário em uma ou duas frases o que vai acontecer: preparar o motor (alguns minutos, só na primeira vez), um teste automático e umas poucas perguntas sobre a marca.

1. **Motor.** Rode `"$CLI" motor verificar --json`. Se `ok` for `false`, ou se `instalado.json` disser `"runtime"` diferente de `"completo"`, siga `references/instalacao-e-retomada.md` até o motor ficar completo.
2. **Fontes.** Se `instalado.json` disser `"fontes"` diferente de `"completo"`, rode `"$CLI" estilo fontes --todos --json` (precisa de internet uma vez; repetir não baixa de novo o que já está no computador). Sem as fontes, o vídeo sai com uma letra genérica.
3. **Subagentes pendentes.** Se algum `hosts[].estadoAgentes` for `"pendente"`, rode `bash "$MOTOR/instalar.sh"` uma vez com o motor completo (é rápido e não baixa nada de novo).
4. **Autoteste.** `references/autoteste.md`. Só siga quando ele terminar verde.
5. **Marca.** `references/entrevista-da-marca.md`: perguntas, `perfil.md` e a prévia em imagem.
6. **Estilo.** `references/escolha-do-estilo.md`.
7. **Fim.** Diga em uma frase que está tudo pronto e que, para editar, é só mandar um vídeo vertical na conversa e dizer o que quer (a skill `seueditor` cuida do resto).

Se o usuário quiser parar no meio, pare. Na próxima conversa, este roteiro recomeça do primeiro passo que não estiver pronto (motor completo, autoteste verde, `perfil.md` existente).

## Subagentes

Esta skill não precisa de subagentes. Se o seu app tiver e você quiser, pode deixar o autoteste rodando num subagente enquanto faz a entrevista da marca; sem eles, faça um depois do outro.
