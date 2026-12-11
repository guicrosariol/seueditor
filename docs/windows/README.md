# Instalador Windows

Implementação retomada do chat Antigravity `640840ed-f637-4f59-ade2-a8abc5591350`. Progresso e critérios em [tasks.md](tasks.md).

## Instalar ou atualizar

Na raiz de um pacote completo e descompactado, em PowerShell ou CMD:

```powershell
.\instalar.cmd
```

No Git Bash, `bash instalar.sh` delega ao PowerShell nativo. Não executar como Administrador. Alvo: Windows 10 (1809+) ou 11, x64; whisper CPU estático com AVX2. Windows ARM64 e CPUs sem AVX2 não foram validados.

Pasta padrão: `%USERPROFILE%\Documents\Seu Editor`, sem consultar redirecionamento do OneDrive. `SEUEDITOR_PASTA` muda os dados e `SEUEDITOR_MOTOR` muda o motor. Não há dependência de Node, ffmpeg ou gerenciador de pacotes no PATH do usuário.

```powershell
$SE = Join-Path $env:USERPROFILE 'Documents\Seu Editor'
$CLI = Join-Path $SE '.motor\bin\seueditor.cmd'
& $CLI motor verificar --json
& $CLI autoteste --json
```

Saídas do instalador: `0` sucesso, `1` erro, `3` pacote instalado com runtime/fontes pendentes, `4` nenhum host encontrado (repetir com `--host claude|codex|antigravity`). A atualização substitui o motor e reaproveita runtime/cache; os dados do usuário são preservados.

## Gerar o ZIP

```powershell
node ferramentas/gerar-zip.ts --plataforma windows --json
node ferramentas/gerar-zip.ts --plataforma universal --json
node ferramentas/gerar-zip.ts --plataforma macos --json
```

Sem `--plataforma`, o comando legado continua gerando apenas macOS, com o nome original `seueditor-<versao>.zip` e sem exigir binários Windows. `--plataforma universal` é explícito e exige os dois transcritores; variantes explícitas recebem `-windows` e `-macos`. `--whisper-windows <exe>` indica o transcritor PE32+ x64; `--whisper <arquivo>` indica o Mach-O arm64. Na plataforma nativa também se verifica a versão. O gerador exige os arquivos do acervo e modelos íntegros e não entrega um ZIP incompleto.

O script `ferramentas/compilar-whisper-win.ps1` gera o executável Windows em `ferramentas/saida/whisper-cli.exe`. Os executáveis compilados ficam fora do Git e precisam existir localmente antes do empacotamento. Desde `f838124`, o acervo de áudio e os modelos MediaPipe fazem parte do repositório.

## Evidência e limites desta retomada

O pull até `f838124` trouxe os arquivos do acervo, os modelos e o vídeo WhatsApp. A CLI validou as **15 faixas e os 104 SFX**. O autoteste completo passou **12/12**, incluindo mixagem, render e QA. A amostra do autoteste é sintética; em uma verificação separada, o whisper Windows também transcreveu 24 palavras em português de um trecho real de 8 s do corpus. Quatro palavras retornaram duração zero, comportamento previsto pelo pipeline; a precisão editorial não foi aprovada por revisão humana.

- Motor real Windows: oito componentes aprovados por `motor verificar`; fontes instaladas e acervo íntegro.
- Runtime: testes HTTP locais cobrem queda, retomada `Range`, SHA-256, corrupção e servidor sem retomada. Corrigida a limpeza do cache npm em caminhos longos do PowerShell 5.1; três regressões automatizadas aprovadas.
- Reinstalação integral do ZIP do PR, em perfil novo vazio e sem runtime/cache reaproveitados: **`RESULTADO: OK` em 138,3 s**, CLI aprovada, motor **8/8** e autoteste **12/12 em 75,9 s**. Runtime idempotente confirmado e skills conferidas nos três perfis de teste. Não foi necessário corrigir ou retomar esta instalação. Não equivale a teste em uma conta Windows separada ou nos aplicativos reais.
- Empacotamento do PR: `dist/seueditor-0.1.1-windows.zip`, 83.650.048 bytes, 458 arquivos, duas gerações idênticas. SHA-256 `735d87edd583d1f091c710877781fb065493d1cb038ca3bd1b24da1218dbe54e`; arquivo `.sha256` ao lado. O universal ainda exige o transcritor macOS que falta neste clone.
- A suíte geral contém fixtures antigas com pressupostos POSIX e verificações visuais de custo; seu resultado é separado dos testes do instalador. Não foi declarada aprovação geral.
- Rodada específica final do PR: **91 testes aprovados**, nenhuma falha e um ignorado por plataforma, incluindo regressões do comando macOS legado e do CRLF no CMD. Typecheck e `git diff --check` aprovados. A suíte geral ainda não está verde; contagens, logs e limitações em [tasks.md](tasks.md).
- O isolamento de execução do Codex impede alguns acessos a localhost e a inicialização do Chrome. Os testes HTTP e de navegador foram repetidos fora desse isolamento, sem desligar o sandbox próprio do Chrome.

Pendentes para lançamento: comprovar reconhecimento das skills nos três hosts reais e validar em uma conta Windows separada (o teste atual usa perfil isolado). Para distribuir o universal, falta o transcritor macOS. Não foi feita instalação nas configurações reais dos hosts nesta retomada.

## Compatibilidade macOS

O comando legado de geração do ZIP mantém macOS como padrão e o nome original, sem exigir binário Windows; o universal deve ser pedido explicitamente. O conteúdo de `runtime.sh`, os caminhos Darwin e a rotina POSIX de encerramento foram preservados. A sintaxe dos shells e os contratos de empacotamento foram conferidos, mas a instalação e o autoteste nativos em um Mac continuam pendentes. O ZIP com sufixo `-windows` é destinado exclusivamente ao Windows.
