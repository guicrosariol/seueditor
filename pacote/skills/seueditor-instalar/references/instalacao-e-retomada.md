# Instalação do motor e retomada

O motor são os programas que editam o vídeo (Node, ffmpeg, o transcritor whisper com o modelo, o HyperFrames com o Chrome e o MediaPipe). Ele fica em `Documentos/Seu Editor/.motor/runtime/` e é baixado uma vez, cerca de 1,2 GB. O script é seguro de rodar quantas vezes precisar: o que já está instalado e íntegro não é baixado de novo, e um download interrompido continua de onde parou.

## Rodar (ou retomar)

```sh
sh "$MOTOR/instalador/runtime.sh" "$MOTOR"
```

No Windows com PowerShell:

```powershell
& "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$MOTOR\instalador\runtime.ps1" "$MOTOR"
& $CLI motor verificar --json
```

Para repetir o instalador completo no Windows, use `& "$MOTOR\instalar.cmd"`; se não encontrou o host, acrescente `--host claude`, `--host codex` ou `--host antigravity`. Os códigos 0, 1, 3 e 4 têm os mesmos significados nos dois sistemas. Não rode `runtime.sh` diretamente no Windows.

Rode em segundo plano se o seu ambiente limitar o tempo dos comandos. A saída mostra 7 etapas, `[1/7]` a `[7/7]`. Traduza para o usuário em linguagem simples, sem repetir cada linha:

| Linha | O que dizer |
| --- | --- |
| `[1/7] Node` | "Preparando a base do editor." |
| `[2/7] ffmpeg` | "Baixando o conversor de vídeo." |
| `[3/7] whisper-cli` | "Instalando o transcritor (já veio no pacote)." |
| `[4/7] Modelo de transcrição (~550 MB)` | "Baixando o modelo que entende a fala. É a parte mais demorada: de 2 a 10 minutos, conforme a internet." |
| `[5/7] HyperFrames` | "Instalando o montador das animações." |
| `[6/7] Chrome headless` | "Baixando o navegador invisível que desenha as animações." |
| `[7/7] MediaPipe` | "Baixando o detector de rosto." |
| `... já instalado.` | Não precisa comentar. |
| `Continuando o download de ...` | "A internet tinha caído; estou continuando de onde parou." |
| `Motor completo` | "Motor pronto." |

Depois confirme com `"$CLI" motor verificar --json` (`dados.ok` deve ser `true`).

## Códigos de saída

| Código | Significado | O que fazer |
| --- | --- | --- |
| 0 | Motor completo. | Siga o roteiro. |
| 3 | Motor incompleto: alguma parte ficou pendente (a linha `Motor INCOMPLETO. Pendente:` diz qual). | Explique que falta uma parte e rode de novo. Se a pendência continuar igual, avise que é um problema do pacote e que o suporte precisa saber. |
| 1 | Erro. A linha `ERRO:` diz o que houve e a linha `O que fazer:` diz como resolver. | Veja a tabela abaixo. |

O `instalar.sh` (do ZIP ou `"$MOTOR/instalar.sh"`) tem códigos próprios: 0 tudo certo; **3 pacote instalado, mas o motor ficou incompleto** (é o caso desta página: retome com o `runtime.sh` acima); **4 nenhum app encontrado** (rode `bash "$MOTOR/instalar.sh" --host claude`, `--host codex` ou `--host antigravity`, conforme o app em que você está); 1 erro (leia `ERRO:` e `O que fazer:`).

## Cada falha, o que dizer e como tentar de novo

Sempre: explique em uma frase o que aconteceu, diga o que o usuário pode fazer (se houver algo) e ofereça **tentar de novo** rodando o mesmo comando. Nada do que já foi baixado se perde.

| Mensagem (`ERRO: ...`) | Causa provável | O que dizer ao usuário | Tentar de novo |
| --- | --- | --- | --- |
| `sem conexão com a internet` | Wi-Fi caiu, cabo solto, rede bloqueada. | "Parece que o computador está sem internet. Confere o Wi-Fi para mim? Quando voltar, eu continuo de onde parou." | Quando ele confirmar, rode o `runtime.sh` de novo. |
| `a conexão caiu no meio do download de ...` | A internet oscilou durante o download. | "A internet caiu no meio do download. O que já baixou está guardado; vou continuar dali." | Rode de novo na hora; se cair outra vez, peça para ele conferir a internet. |
| `não consegui baixar ...: sem conexão ... ou o site está fora do ar` | Sem internet ou o site de origem fora do ar. | "Não consegui falar com o site de onde o programa vem. Pode ser a internet ou o site fora do ar por um momento." | Espere um pouco e rode de novo. |
| `o servidor recusou o download` | O site negou o arquivo (fora do ar, bloqueio da rede da empresa). | "O site não liberou o arquivo agora. Se você estiver numa rede de empresa ou escola, ela pode estar bloqueando." | Tente de novo mais tarde ou em outra rede. Se persistir, é caso de suporte. |
| `chegou corrompido duas vezes` | Rede que altera downloads (hotel, empresa, antivírus). | "O arquivo chegou estragado duas vezes. Isso costuma acontecer em redes de hotel ou de empresa." | Rode de novo em outra rede. |
| `falta espaço em disco ... preciso de uns N MB livres e há só M MB` | Disco cheio. | "Falta espaço no computador: preciso de uns N MB livres. Dá para esvaziar a Lixeira ou apagar vídeos antigos?" | Quando ele liberar, rode de novo. |
| `não consegui gravar ...: o disco provavelmente encheu` | O disco encheu durante o download. | Igual ao anterior. | Igual. |
| `não consegui criar a pasta ...` ou `Confira ... permissão de escrita` | Sem permissão em Documentos (o app pode precisar de autorização do macOS). | "O app não conseguiu escrever na sua pasta Documentos. Se aparecer um pedido de permissão, é só permitir." | Depois da permissão, rode de novo. |
| `não rode ... como administrador (sudo)` | Alguém rodou com sudo. | Nada ao usuário. | Rode de novo sem `sudo`. |
| `só funciona no macOS` / `precisa de um Mac com chip Apple` | Script ou arquitetura incorretos. | "O editor precisa de Mac com chip Apple ou de Windows de 64 bits com AVX2." | No Windows, use `instalar.cmd` e `runtime.ps1`. Em outro sistema, não tente instalar. |
| `o npm não conseguiu instalar ...` | Internet ou disco. | "Uma parte do editor não terminou de instalar; vou tentar de novo." | Rode de novo; se repetir, confira internet e espaço. |
| `... instalado não funcionou` / `não é o build fixado` | Arquivo danificado ou bloqueado pelo macOS. | "Uma parte do editor não abriu. Vou reinstalar só ela." | Apague só a pasta daquele componente em `$MOTOR/runtime/` (por exemplo `runtime/chrome`) e rode de novo. Não apague nada fora de `$MOTOR/runtime/`. |

Se a mesma falha voltar três vezes, pare de tentar, explique ao usuário que vai precisar de ajuda e mostre a última linha `ERRO:` para ele mandar ao suporte.
