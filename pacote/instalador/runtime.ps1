# Instala o runtime portátil do Seu Editor no Windows em `.motor\runtime\` (decisão D7).
#
# Uso:  powershell -NoProfile -ExecutionPolicy Bypass -File runtime.ps1 [pasta-.motor]
#   pasta .motor: 1º argumento, ou $env:SEUEDITOR_MOTOR, ou
#                 "$HOME\Documents\Seu Editor\.motor".
#
# - Sem Administrador (UAC), sem winget/choco/scoop, sem PATH do usuário: usa só
#   %SystemRoot%\System32 (curl.exe, tar.exe) e o Node que ele mesmo baixa.
# - Idempotente: o que já está instalado e íntegro não é baixado de novo.
# - Downloads interrompidos continuam de onde pararam (curl.exe -C -), em
#   `.motor\.baixando\`. Todo arquivo baixado é conferido por SHA-256 fixado aqui.
#
# Saída: 0 = runtime completo; 1 = erro; 3 = runtime incompleto (algum componente pendente).

param(
  [Parameter(Position = 0)]
  [string]$MotorArg = ''
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [Console]::OutputEncoding

$sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { 'C:\Windows' }
$env:PATH = "$sysRoot\System32;$sysRoot;$sysRoot\System32\WindowsPowerShell\v1.0"

# ------------------------------------------------------------------ versões fixadas

$NODE_VERSAO = 'v22.23.5'
$NODE_URL = "https://nodejs.org/dist/$NODE_VERSAO/node-$NODE_VERSAO-win-x64.zip"
$NODE_SHA256 = '4a191082e9706866830379d577d2cc8a50c776fcd9436a8d061b063ed0d9a0e3'

$FFMPEG_VERSAO = '9.1'
$FFMPEG_URL = 'https://github.com/BtbN/FFmpeg-Builds/releases/download/autobuild-2026-12-09-12-43/ffmpeg-n9.1-16-gc287508b84-win64-gpl-9.1.zip'
$FFMPEG_SHA256 = '7c2a9c855276c3db93c792d38c95bce352d602f7f9cdb321551b54cb2a11d5f3'

$MODELO_NOME = 'ggml-large-v3-turbo-q5_0.bin'
$MODELO_URL = "https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/$MODELO_NOME"
$MODELO_SHA256 = '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2'

$WHISPER_VERSAO = '1.9.6'

$HYPERFRAMES_VERSAO = '0.10.15'

$CHROME_VERSAO = '158.0.8127.88'
$CHROME_URL = "https://storage.googleapis.com/chrome-for-testing-public/$CHROME_VERSAO/win64/chrome-headless-shell-win64.zip"
$CHROME_SHA256 = 'e935ea2d4633495b5e9ab7bc66bcd982806329c0ee9ecbafc1ac9596a3b34cdb'

$MEDIAPIPE_VERSAO = '1.2.3'
$MEDIAPIPE_MODELOS_BASE = 'https://storage.googleapis.com/mediapipe-models'
$MODELO_ROSTO_NOME = 'face_landmarker.task'
$MODELO_ROSTO_URL = "$MEDIAPIPE_MODELOS_BASE/face_landmarker/face_landmarker/float16/1/$MODELO_ROSTO_NOME"
$MODELO_ROSTO_SHA256 = '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff'
$MODELO_MASCARA_NOME = 'selfie_segmenter.tflite'
$MODELO_MASCARA_URL = "$MEDIAPIPE_MODELOS_BASE/image_segmenter/selfie_segmenter/float16/1/$MODELO_MASCARA_NOME"
$MODELO_MASCARA_SHA256 = '191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b'
$MODELO_DETECTOR_NOME = 'blaze_face_short_range.tflite'
$MODELO_DETECTOR_URL = "$MEDIAPIPE_MODELOS_BASE/face_detector/blaze_face_short_range/float16/1/$MODELO_DETECTOR_NOME"
$MODELO_DETECTOR_SHA256 = 'b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f'

$REDE_URL = 'https://nodejs.org/dist/index.json'
$PROTOCOLO = '=https'

function Msg([string]$Texto) { [Console]::Out.WriteLine($Texto) }
function Erro([string]$Texto) { [Console]::Error.WriteLine("ERRO: $Texto") }
function Falhar([string]$Mensagem, [string]$Dica = '') {
  Erro $Mensagem
  if ($Dica) { [Console]::Error.WriteLine("O que fazer: $Dica") }
  exit 1
}

# Só testes (testes/runtime-rede.test.ts): SEUEDITOR_TESTE_SERVIDOR aponta os
# downloads para um servidor HTTP local (só 127.0.0.1).
if ($env:SEUEDITOR_TESTE_SERVIDOR) {
  if ($env:SEUEDITOR_TESTE_SERVIDOR -notmatch '^http://127\.0\.0\.1:(\d+)$') {
    [Console]::Error.WriteLine('ERRO: SEUEDITOR_TESTE_SERVIDOR só aceita http://127.0.0.1:<porta>.')
    exit 1
  }
  $srv = $env:SEUEDITOR_TESTE_SERVIDOR
  $PROTOCOLO = '=http'
  $REDE_URL = "$srv/index.json"
  $NODE_URL = "$srv/node.zip"
  if ($env:SEUEDITOR_TESTE_NODE_SHA256) { $NODE_SHA256 = $env:SEUEDITOR_TESTE_NODE_SHA256 }
  $FFMPEG_URL = "$srv/ffmpeg.zip"
  if ($env:SEUEDITOR_TESTE_FFMPEG_SHA256) { $FFMPEG_SHA256 = $env:SEUEDITOR_TESTE_FFMPEG_SHA256 }
  $MODELO_URL = "$srv/$MODELO_NOME"
  $CHROME_URL = "$srv/chrome.zip"
  $MODELO_ROSTO_URL = "$srv/$MODELO_ROSTO_NOME"
  $MODELO_MASCARA_URL = "$srv/$MODELO_MASCARA_NOME"
  $MODELO_DETECTOR_URL = "$srv/$MODELO_DETECTOR_NOME"
}

# ------------------------------------------------------------------ pastas

$AQUI = $PSScriptRoot
$homeBase = if ($env:USERPROFILE) { $env:USERPROFILE } elseif ($env:HOME) { $env:HOME } else { '' }
if (-not $homeBase -and -not $MotorArg -and -not $env:SEUEDITOR_MOTOR) {
  Falhar 'a variável USERPROFILE (ou HOME) não está definida.'
}

$MOTOR = if ($MotorArg) {
  $MotorArg
} elseif ($env:SEUEDITOR_MOTOR) {
  $env:SEUEDITOR_MOTOR
} elseif ($env:SEUEDITOR_PASTA) {
  Join-Path $env:SEUEDITOR_PASTA '.motor'
} else {
  Join-Path $homeBase 'Documents\Seu Editor\.motor'
}
if (-not [System.IO.Path]::IsPathRooted($MOTOR)) {
  $MOTOR = Join-Path (Get-Location).Path $MOTOR
}
$MOTOR = [System.IO.Path]::GetFullPath($MOTOR)

$RUNTIME = Join-Path $MOTOR 'runtime'
$BAIXANDO = Join-Path $MOTOR '.baixando'
$MARCAS = Join-Path $RUNTIME '.instalado'
$PENDENTES = [System.Collections.Generic.List[string]]::new()

$CURL = Join-Path $sysRoot 'System32\curl.exe'
$TAR = Join-Path $sysRoot 'System32\tar.exe'

# Toda remoção recursiva e troca deve permanecer nas duas pastas do runtime.
# Recusamos também junctions/symlinks, que poderiam levar a dados fora do motor.
function ConferirAlvoInterno([string]$Caminho) {
  $absoluto = [System.IO.Path]::GetFullPath($Caminho).TrimEnd('\')
  $permitido = $false
  foreach ($baseInterna in @($RUNTIME, $BAIXANDO)) {
    if ($absoluto.StartsWith("$baseInterna\", [StringComparison]::OrdinalIgnoreCase)) { $permitido = $true }
  }
  if (-not $permitido) { Falhar "operação fora das pastas internas do motor: $absoluto." }
  $atual = $absoluto
  while ($atual -and $atual.StartsWith($MOTOR.TrimEnd('\'), [StringComparison]::OrdinalIgnoreCase)) {
    if (Test-Path -LiteralPath $atual) {
      $item = Get-Item -LiteralPath $atual -Force
      if (($item.Attributes -band [System.IO.FileAttributes]::ReparsePoint) -ne 0) {
        Falhar "a pasta do motor contém um link ou junction: $atual." 'Use uma pasta local sem links e rode de novo.'
      }
    }
    $atual = [System.IO.Path]::GetDirectoryName($atual)
  }
}

function RemoverArvore([string[]]$Caminhos) {
  foreach ($caminho in $Caminhos) {
    ConferirAlvoInterno $caminho
    if (Test-Path -LiteralPath $caminho) { Remove-Item -Recurse -Force -LiteralPath $caminho }
  }
}

function MoverInterno([string]$De, [string]$Para) {
  ConferirAlvoInterno $De
  ConferirAlvoInterno $Para
  Move-Item -Force -LiteralPath $De -Destination $Para
}

# ------------------------------------------------------------------ verificações iniciais

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
  Falhar 'este instalador de runtime é para Windows.'
}
if (-not [Environment]::Is64BitOperatingSystem) {
  Falhar 'o Seu Editor precisa de um Windows de 64 bits (Windows 10 ou Windows 11).'
}
if ($env:SEUEDITOR_PERMITIR_ADMIN -ne '1') {
  $principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Falhar 'não rode este script como Administrador.' 'Abra o app ou o terminal normalmente (sem "Executar como administrador") e rode de novo.'
  }
}
if (-not (Test-Path -LiteralPath $CURL) -or -not (Test-Path -LiteralPath $TAR)) {
  Falhar 'faltam utilitários nativos do Windows 10/11 (curl.exe ou tar.exe em System32).' 'Atualize para o Windows 10 (versão 1809 ou mais nova) ou Windows 11.'
}

try {
  New-Item -ItemType Directory -Force -Path $RUNTIME, $BAIXANDO, $MARCAS | Out-Null
} catch {
  Falhar "não consegui criar a pasta $RUNTIME." 'Confira se a pasta Documentos existe e se você tem permissão de escrita nela.'
}

function MarcaOk([string]$Nome, [string]$Valor) {
  $arq = Join-Path $MARCAS $Nome
  if (-not (Test-Path -LiteralPath $arq)) { return $false }
  return ([System.IO.File]::ReadAllText($arq).Trim() -eq $Valor)
}

function Marcar([string]$Nome, [string]$Valor) {
  $arq = Join-Path $MARCAS $Nome
  [System.IO.File]::WriteAllText($arq, $Valor, [System.Text.UTF8Encoding]::new($false))
}

function LivreMb() {
  $raiz = [System.IO.Path]::GetPathRoot($MOTOR)
  $drive = [System.IO.DriveInfo]::new($raiz)
  return [int][Math]::Floor($drive.AvailableFreeSpace / 1MB)
}

function ExigirEspaco([int]$NecessarioMb, [string]$OQue) {
  $livre = LivreMb
  if ($livre -lt $NecessarioMb) {
    Falhar "falta espaço em disco para instalar ${OQue}: preciso de uns $NecessarioMb MB livres e há só $livre MB." `
      'Libere espaço (esvazie a Lixeira, apague vídeos antigos) e rode a instalação de novo. O que já foi baixado não se perde.'
  }
}

function Sha256([string]$Caminho) {
  if (-not (Test-Path -LiteralPath $Caminho)) { return '' }
  # Não depende de PSModulePath herdado de outro host/versão do PowerShell.
  $hash = [System.Security.Cryptography.SHA256]::Create()
  $arquivo = [System.IO.File]::OpenRead($Caminho)
  try { return ([BitConverter]::ToString($hash.ComputeHash($arquivo))).Replace('-', '').ToLowerInvariant() }
  finally { $arquivo.Dispose(); $hash.Dispose() }
}

function SemQuarentena([string]$Caminho) {
  if (-not (Test-Path -LiteralPath $Caminho)) { return }
  try {
    $item = Get-Item -LiteralPath $Caminho -Force -ErrorAction SilentlyContinue
    if ($null -eq $item) { return }
    if ($item.PSIsContainer) {
      Get-ChildItem -LiteralPath $Caminho -Recurse -File -Force -ErrorAction SilentlyContinue | ForEach-Object {
        Unblock-File -LiteralPath $_.FullName -ErrorAction SilentlyContinue
      }
    } else {
      Unblock-File -LiteralPath $Caminho -ErrorAction SilentlyContinue
    }
  } catch {
    # ignora sistemas de arquivos sem suporte a Alternate Data Streams
  }
}

function ExecutarSemPath([string]$Executavel, [string[]]$Argumentos, [string]$Cwd = '', [string]$PathExtra = '') {
  $psi = [System.Diagnostics.ProcessStartInfo]::new()
  $psi.FileName = $Executavel
  $psi.Arguments = ($Argumentos | ForEach-Object {
    if ($_ -eq '') { '""' }
    elseif ($_ -match '[\s"]') { '"' + ($_ -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"' }
    else { $_ }
  }) -join ' '
  if ($Cwd) { $psi.WorkingDirectory = $Cwd }
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = [System.Text.UTF8Encoding]::new($false)
  $psi.StandardErrorEncoding = [System.Text.UTF8Encoding]::new($false)
  $chavesPath = @($psi.EnvironmentVariables.Keys | Where-Object { $_ -ieq 'PATH' })
  foreach ($k in $chavesPath) { $psi.EnvironmentVariables.Remove($k) }
  $psi.EnvironmentVariables['PATH'] = $PathExtra
  $proc = [System.Diagnostics.Process]::Start($psi)
  $outTask = $proc.StandardOutput.ReadToEndAsync()
  $errTask = $proc.StandardError.ReadToEndAsync()
  $proc.WaitForExit()
  return @{
    Codigo = $proc.ExitCode
    Stdout = $outTask.Result
    Stderr = $errTask.Result
  }
}

# O cache do npm ultrapassa MAX_PATH em perfis com caminhos longos. O Node
# portátil já instalado remove esses arquivos sem depender do PowerShell 5.1.
# A limpeza é opcional: um cache bloqueado não invalida o componente instalado.
function LimparCacheNpm([string]$Caminho) {
  ConferirAlvoInterno $Caminho
  try {
    $limpeza = ExecutarSemPath $NODE_BIN @(
      '-e', 'require("node:fs").rmSync(process.argv[1], { recursive: true, force: true, maxRetries: 3, retryDelay: 100 })', $Caminho
    )
    if ($limpeza.Codigo -ne 0) { Msg "AVISO: o cache temporário do npm não pôde ser limpo; a instalação continua ($Caminho)." }
  } catch {
    Msg "AVISO: o cache temporário do npm não pôde ser limpo; a instalação continua ($Caminho)."
  }
}

$script:RedeTestada = $false
function ExigirRede() {
  if ($script:RedeTestada) { return }
  $rede = ExecutarSemPath $CURL @('-fsSI', '--connect-timeout', '15', '--proto', $PROTOCOLO, '-o', 'NUL', $REDE_URL)
  if ($rede.Codigo -ne 0) {
    Falhar 'sem conexão com a internet (não consegui acessar nodejs.org).' `
      'Confira o Wi-Fi ou o cabo de rede e rode a instalação de novo.'
  }
  $script:RedeTestada = $true
}

function Baixar([string]$Url, [string]$Destino, [string]$Esperado) {
  $nome = [System.IO.Path]::GetFileName($Destino)
  if ((Test-Path -LiteralPath $Destino) -and ((Sha256 $Destino) -eq $Esperado)) {
    Msg "  $nome já baixado e íntegro."
    return
  }
  if (Test-Path -LiteralPath $Destino) { Remove-Item -Force -LiteralPath $Destino }
  $parcial = "$Destino.parcial"
  $tentativa = 1
  $reiniciou = $false
  :laco while ($true) {
    if ((Test-Path -LiteralPath $parcial) -and ((Get-Item -LiteralPath $parcial).Length -gt 0)) {
      Msg "  Continuando o download de $nome..."
    } else {
      Msg "  Baixando $nome..."
    }
    & $CURL -fL --retry 3 --retry-delay 2 --connect-timeout 20 --speed-limit 1024 --speed-time 60 `
      --proto $PROTOCOLO --proto-redir $PROTOCOLO -C - -o $parcial -sS $Url
    $codigo = $LASTEXITCODE
    switch ($codigo) {
      0 { }
      { $_ -in @(33, 36) } {
        if ($reiniciou) {
          Falhar "o servidor não conseguiu reiniciar o download de $nome (curl $codigo)." 'Tente de novo mais tarde ou em outra rede.'
        }
        if (Test-Path -LiteralPath $parcial) { Remove-Item -Force -LiteralPath $parcial }
        $reiniciou = $true
        continue laco
      }
      18 {
        Falhar "a conexão caiu no meio do download de $nome (curl 18, $Url)." `
          'Confira a internet e rode a instalação de novo. O download continua de onde parou.'
      }
      { $_ -in @(6, 7, 28, 35, 52, 55, 56, 60) } {
        Falhar "não consegui baixar ${nome}: sem conexão com a internet ou o site está fora do ar (curl $codigo, $Url)." `
          'Confira a internet e rode a instalação de novo. O download continua de onde parou.'
      }
      23 {
        Falhar "não consegui gravar ${nome}: o disco provavelmente encheu." `
          'Libere espaço e rode a instalação de novo. O download continua de onde parou.'
      }
      22 {
        Falhar "o servidor recusou o download de $nome (curl 22, $Url)." `
          'Tente de novo mais tarde. Se persistir, avise o suporte do Seu Editor.'
      }
      default {
        Falhar "o download de $nome falhou (curl $codigo, $Url)." `
          'Rode a instalação de novo; ela continua de onde parou.'
      }
    }
    $obtido = Sha256 $parcial
    if ($obtido -eq $Esperado) {
      MoverInterno $parcial $Destino
      return
    }
    if (Test-Path -LiteralPath $parcial) { Remove-Item -Force -LiteralPath $parcial }
    if ($tentativa -ge 2) {
      Falhar "o arquivo $nome chegou corrompido duas vezes (SHA-256 $obtido, esperado $Esperado)." `
        'Confira a conexão (redes de hotel ou empresa às vezes alteram downloads) e rode de novo.'
    }
    Msg "  $nome chegou corrompido; baixando de novo do início..."
    $tentativa++
  }
}

Msg "Seu Editor: instalando o motor em $MOTOR"

# ------------------------------------------------------------------ [1/7] Node

$NODE_BIN = Join-Path $RUNTIME 'node\node.exe'
$NODE_ID = "$NODE_VERSAO $NODE_SHA256"
$nodeJaOk = $false
if ((MarcaOk 'node' $NODE_ID) -and (Test-Path -LiteralPath $NODE_BIN)) {
  $rNode = ExecutarSemPath $NODE_BIN @('--version')
  if ($rNode.Codigo -eq 0 -and $rNode.Stdout.Trim() -eq $NODE_VERSAO) { $nodeJaOk = $true }
}
if ($nodeJaOk) {
  Msg "[1/7] Node ${NODE_VERSAO}: já instalado."
} else {
  Msg "[1/7] Node $NODE_VERSAO"
  ExigirEspaco 300 'o Node'
  ExigirRede
  $zipNode = Join-Path $BAIXANDO 'node.zip'
  Baixar $NODE_URL $zipNode $NODE_SHA256
  $nodeDir = Join-Path $RUNTIME 'node'
  $nodeTmp = Join-Path $RUNTIME 'node.tmp'
  RemoverArvore @($nodeDir)
  RemoverArvore @($nodeTmp)
  New-Item -ItemType Directory -Force -Path $nodeTmp | Out-Null
  & $TAR -xf $zipNode -C $nodeTmp --strip-components 1
  if ($LASTEXITCODE -ne 0) { Falhar 'não consegui extrair o Node.' 'Confira o espaço em disco e rode de novo.' }
  MoverInterno $nodeTmp $nodeDir
  SemQuarentena $nodeDir
  if (-not (Test-Path -LiteralPath $NODE_BIN)) { Falhar 'o Node instalado não contém node.exe.' }
  $rNode = ExecutarSemPath $NODE_BIN @('--version')
  if ($rNode.Codigo -ne 0 -or $rNode.Stdout.Trim() -ne $NODE_VERSAO) {
    Falhar 'o Node instalado não funcionou.'
  }
  Marcar 'node' $NODE_ID
  Remove-Item -Force -LiteralPath $zipNode -ErrorAction SilentlyContinue
}

# ------------------------------------------------------------------ [2/7] ffmpeg / ffprobe

$FF_DIR = Join-Path $RUNTIME 'ffmpeg'
$FFMPEG_BIN = Join-Path $FF_DIR 'ffmpeg.exe'
$FFPROBE_BIN = Join-Path $FF_DIR 'ffprobe.exe'
$FF_ID = "$FFMPEG_VERSAO $FFMPEG_SHA256"

function FfOk() {
  if (-not (Test-Path -LiteralPath $FFMPEG_BIN) -or -not (Test-Path -LiteralPath $FFPROBE_BIN)) { return $false }
  $r1 = ExecutarSemPath $FFMPEG_BIN @('-hide_banner', '-version')
  $r2 = ExecutarSemPath $FFPROBE_BIN @('-hide_banner', '-version')
  if ($r1.Codigo -ne 0 -or $r2.Codigo -ne 0) { return $false }
  $esc = [Regex]::Escape($FFMPEG_VERSAO)
  $l1 = ($r1.Stdout -split "`r?`n")[0]
  $l2 = ($r2.Stdout -split "`r?`n")[0]
  return ($l1 -match "^ffmpeg version n?$esc(?:-|\s)") -and ($l2 -match "^ffprobe version n?$esc(?:-|\s)")
}

if ((MarcaOk 'ffmpeg' $FF_ID) -and (FfOk)) {
  Msg "[2/7] ffmpeg ${FFMPEG_VERSAO}: já instalado."
} else {
  Msg "[2/7] ffmpeg $FFMPEG_VERSAO"
  ExigirEspaco 600 'o ffmpeg'
  ExigirRede
  $zipFf = Join-Path $BAIXANDO 'ffmpeg.zip'
  Baixar $FFMPEG_URL $zipFf $FFMPEG_SHA256
  $ffExt = Join-Path $RUNTIME 'ffmpeg.ext'
  $ffTmp = Join-Path $RUNTIME 'ffmpeg.tmp'
  foreach ($d in @($FF_DIR, $ffExt, $ffTmp)) {
    RemoverArvore @($d)
  }
  New-Item -ItemType Directory -Force -Path $ffExt, $ffTmp | Out-Null
  & $TAR -xf $zipFf -C $ffExt
  if ($LASTEXITCODE -ne 0) {
    RemoverArvore @($ffExt, $ffTmp)
    Falhar 'não consegui extrair o ffmpeg.' 'Confira o espaço em disco e rode de novo.'
  }
  $achouFfmpeg = Get-ChildItem -LiteralPath $ffExt -Recurse -File -Filter 'ffmpeg.exe' | Select-Object -First 1
  $achouFfprobe = Get-ChildItem -LiteralPath $ffExt -Recurse -File -Filter 'ffprobe.exe' | Select-Object -First 1
  if (-not $achouFfmpeg -or -not $achouFfprobe) {
    RemoverArvore @($ffExt, $ffTmp)
    Falhar 'o arquivo do ffmpeg não trouxe ffmpeg.exe e ffprobe.exe.'
  }
  MoverInterno $achouFfmpeg.FullName (Join-Path $ffTmp 'ffmpeg.exe')
  MoverInterno $achouFfprobe.FullName (Join-Path $ffTmp 'ffprobe.exe')
  RemoverArvore @($ffExt)
  MoverInterno $ffTmp $FF_DIR
  SemQuarentena $FF_DIR
  if (-not (FfOk)) { Falhar 'o ffmpeg instalado não funcionou.' }
  Marcar 'ffmpeg' $FF_ID
  Remove-Item -Force -LiteralPath $zipFf -ErrorAction SilentlyContinue
}

# ------------------------------------------------------------------ [3/7] whisper-cli

$WHISPER_ORIGEM = if ($env:SEUEDITOR_WHISPER_CLI) { $env:SEUEDITOR_WHISPER_CLI } else { Join-Path $AQUI 'bin\whisper-cli.exe' }
$WHISPER_DEST = Join-Path $RUNTIME 'whisper\whisper-cli.exe'

function WhisperOk() {
  if (-not (Test-Path -LiteralPath $WHISPER_DEST)) { return $false }
  $rw = ExecutarSemPath $WHISPER_DEST @('--version')
  $saida = "$($rw.Stdout)`n$($rw.Stderr)"
  $esc = [Regex]::Escape($WHISPER_VERSAO)
  return ($rw.Codigo -eq 0) -and ($saida -match "(?m)version:\s*$esc\s*$")
}

$mesmoWhisper = (Test-Path -LiteralPath $WHISPER_DEST) -and ((-not (Test-Path -LiteralPath $WHISPER_ORIGEM)) -or ((Sha256 $WHISPER_ORIGEM) -eq (Sha256 $WHISPER_DEST)))
if ($mesmoWhisper -and (WhisperOk)) {
  Msg "[3/7] whisper-cli ${WHISPER_VERSAO}: já instalado."
} else {
  Msg "[3/7] whisper-cli $WHISPER_VERSAO"
  if (-not (Test-Path -LiteralPath $WHISPER_ORIGEM)) {
    Falhar "o whisper-cli.exe não veio no pacote (esperado em $WHISPER_ORIGEM)." `
      'Baixe o ZIP do Seu Editor de novo e refaça a instalação.'
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $RUNTIME 'whisper') | Out-Null
  $tmpW = "$WHISPER_DEST.tmp"
  Copy-Item -Force -LiteralPath $WHISPER_ORIGEM -Destination $tmpW
  MoverInterno $tmpW $WHISPER_DEST
  SemQuarentena $WHISPER_DEST
  if (-not (WhisperOk)) { Falhar 'o whisper-cli instalado não funcionou.' }
}

# ------------------------------------------------------------------ [4/7] modelo

$MODELO_DEST = Join-Path $RUNTIME "modelos\$MODELO_NOME"
if ((MarcaOk 'modelo' $MODELO_SHA256) -and (Test-Path -LiteralPath $MODELO_DEST) -and ((Sha256 $MODELO_DEST) -eq $MODELO_SHA256)) {
  Msg '[4/7] Modelo de transcrição: já instalado.'
} else {
  Msg "[4/7] Modelo de transcrição ($MODELO_NOME, ~550 MB)"
  New-Item -ItemType Directory -Force -Path (Join-Path $RUNTIME 'modelos') | Out-Null
  $jaTemModeloBaixando = (Test-Path -LiteralPath (Join-Path $BAIXANDO $MODELO_NOME)) -or (Test-Path -LiteralPath (Join-Path $BAIXANDO "$MODELO_NOME.parcial"))
  if (-not $jaTemModeloBaixando) {
    ExigirEspaco 1200 'o modelo de transcrição'
  }
  ExigirRede
  $arqModelo = Join-Path $BAIXANDO $MODELO_NOME
  Baixar $MODELO_URL $arqModelo $MODELO_SHA256
  MoverInterno $arqModelo $MODELO_DEST
  Marcar 'modelo' $MODELO_SHA256
}

# ------------------------------------------------------------------ [5/7] HyperFrames (npm)

$HF_DIR = Join-Path $RUNTIME 'hyperframes'
$HF_LOCK = Join-Path $AQUI 'hyperframes\package-lock.json'
$HF_PKG = Join-Path $AQUI 'hyperframes\package.json'
if (-not (Test-Path -LiteralPath $HF_LOCK) -or -not (Test-Path -LiteralPath $HF_PKG)) {
  Falhar "faltam os arquivos do HyperFrames no pacote ($AQUI\hyperframes)."
}
$HF_ID = "$HYPERFRAMES_VERSAO $(Sha256 $HF_LOCK)"
$HF_MJS = Join-Path $HF_DIR 'node_modules\hyperframes\bin\hyperframes.mjs'
$HF_PKG_INST = Join-Path $HF_DIR 'node_modules\hyperframes\package.json'
$NPM_CLI = Join-Path $RUNTIME 'node\node_modules\npm\bin\npm-cli.js'

function HfOk() {
  if (-not (Test-Path -LiteralPath $HF_MJS) -or -not (Test-Path -LiteralPath $HF_PKG_INST)) { return $false }
  $rh = ExecutarSemPath $NODE_BIN @('-p', 'require(process.argv[1]).version', $HF_PKG_INST)
  return ($rh.Codigo -eq 0) -and ($rh.Stdout.Trim() -eq $HYPERFRAMES_VERSAO)
}

if ((MarcaOk 'hyperframes' $HF_ID) -and (HfOk)) {
  Msg "[5/7] HyperFrames ${HYPERFRAMES_VERSAO}: já instalado."
} else {
  Msg "[5/7] HyperFrames $HYPERFRAMES_VERSAO (npm)"
  ExigirEspaco 800 'o HyperFrames'
  ExigirRede
  New-Item -ItemType Directory -Force -Path $HF_DIR | Out-Null
  Copy-Item -Force -LiteralPath $HF_PKG -Destination (Join-Path $HF_DIR 'package.json')
  Copy-Item -Force -LiteralPath $HF_LOCK -Destination (Join-Path $HF_DIR 'package-lock.json')
  $npmCache = Join-Path $BAIXANDO 'npm-cache'
  $rNpm = ExecutarSemPath $NODE_BIN @(
    $NPM_CLI, 'ci',
    '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error',
    '--registry=https://registry.npmjs.org/', "--cache=$npmCache"
  ) -Cwd $HF_DIR -PathExtra "$(Join-Path $RUNTIME 'node');$sysRoot\System32"
  if ($rNpm.Codigo -ne 0) {
    if ($rNpm.Stderr) { [Console]::Error.WriteLine($rNpm.Stderr.Trim()) }
    Falhar 'o npm não conseguiu instalar o HyperFrames.' 'Confira a internet e o espaço em disco e rode a instalação de novo.'
  }
  SemQuarentena $HF_DIR
  if (-not (HfOk)) { Falhar 'o HyperFrames instalado não funcionou.' }
  Marcar 'hyperframes' $HF_ID
  LimparCacheNpm $npmCache
}

# ------------------------------------------------------------------ [6/7] Chrome headless

$CHROME_DIR = Join-Path $RUNTIME 'chrome'
$CHROME_BIN = Join-Path $CHROME_DIR 'chrome-headless-shell-win64\chrome-headless-shell.exe'
$CHROME_ID = "$CHROME_VERSAO $CHROME_SHA256"

function ChromeOk() {
  if (-not (Test-Path -LiteralPath $CHROME_BIN)) { return $false }
  $rc = ExecutarSemPath $CHROME_BIN @('--version')
  if ($rc.Codigo -ne 0 -or $rc.Stdout -notmatch [Regex]::Escape($CHROME_VERSAO)) { return $false }
  $rd = ExecutarSemPath $NODE_BIN @((Join-Path $AQUI 'conferir-chrome.ts'), $CHROME_BIN)
  return ($rd.Codigo -eq 0)
}

if (-not $CHROME_SHA256) {
  Msg "[6/7] Chrome headless ${CHROME_VERSAO}: PENDENTE (fonte do download ainda não aprovada: $CHROME_URL)."
  $PENDENTES.Add('chrome')
} elseif ((MarcaOk 'chrome' $CHROME_ID) -and (ChromeOk)) {
  Msg "[6/7] Chrome headless ${CHROME_VERSAO}: já instalado."
} else {
  Msg "[6/7] Chrome headless $CHROME_VERSAO"
  ExigirEspaco 700 'o Chrome headless'
  ExigirRede
  $zipChrome = Join-Path $BAIXANDO 'chrome-headless-shell.zip'
  Baixar $CHROME_URL $zipChrome $CHROME_SHA256
  $chromeTmp = "$CHROME_DIR.tmp"
  RemoverArvore @($CHROME_DIR)
  RemoverArvore @($chromeTmp)
  New-Item -ItemType Directory -Force -Path $chromeTmp | Out-Null
  & $TAR -xf $zipChrome -C $chromeTmp
  if ($LASTEXITCODE -ne 0) { Falhar 'não consegui extrair o Chrome headless.' 'Confira o espaço em disco e rode de novo.' }
  MoverInterno $chromeTmp $CHROME_DIR
  SemQuarentena $CHROME_DIR
  if (-not (ChromeOk)) { Falhar 'o Chrome headless instalado não é o build fixado pelo HyperFrames ou não abriu.' }
  Marcar 'chrome' $CHROME_ID
  Remove-Item -Force -LiteralPath $zipChrome -ErrorAction SilentlyContinue
}

# ------------------------------------------------------------------ [7/7] MediaPipe

$MP_DIR = Join-Path $RUNTIME 'mediapipe'
$MP_LOCK = Join-Path $AQUI 'mediapipe\package-lock.json'
$MP_PKG = Join-Path $AQUI 'mediapipe\package.json'
if (-not (Test-Path -LiteralPath $MP_LOCK) -or -not (Test-Path -LiteralPath $MP_PKG)) {
  Falhar "faltam os arquivos do MediaPipe no pacote ($AQUI\mediapipe)."
}
$MP_ID = "$MEDIAPIPE_VERSAO $(Sha256 $MP_LOCK) $MODELO_ROSTO_SHA256 $MODELO_MASCARA_SHA256 $MODELO_DETECTOR_SHA256"
$MP_TV = Join-Path $MP_DIR 'node_modules\@mediapipe\tasks-vision'
$MP_EMBUTIDOS = Join-Path $AQUI 'mediapipe\modelos'

function MpOk() {
  if (-not (Test-Path -LiteralPath (Join-Path $MP_TV 'vision_bundle.mjs'))) { return $false }
  if (-not (Test-Path -LiteralPath (Join-Path $MP_TV 'wasm\vision_wasm_internal.wasm'))) { return $false }
  $rm = ExecutarSemPath $NODE_BIN @('-p', 'require(process.argv[1]).version', (Join-Path $MP_TV 'package.json'))
  if ($rm.Codigo -ne 0 -or $rm.Stdout.Trim() -ne $MEDIAPIPE_VERSAO) { return $false }
  if ((Sha256 (Join-Path $MP_DIR "modelos\$MODELO_ROSTO_NOME")) -ne $MODELO_ROSTO_SHA256) { return $false }
  if ((Sha256 (Join-Path $MP_DIR "modelos\$MODELO_MASCARA_NOME")) -ne $MODELO_MASCARA_SHA256) { return $false }
  if ((Sha256 (Join-Path $MP_DIR "modelos\$MODELO_DETECTOR_NOME")) -ne $MODELO_DETECTOR_SHA256) { return $false }
  return $true
}

if ((MarcaOk 'mediapipe' $MP_ID) -and (MpOk)) {
  Msg "[7/7] MediaPipe ${MEDIAPIPE_VERSAO}: já instalado."
} else {
  Msg "[7/7] MediaPipe $MEDIAPIPE_VERSAO (npm + modelos de rosto e máscara, ~35 MB)"
  ExigirEspaco 150 'o MediaPipe'
  ExigirRede
  New-Item -ItemType Directory -Force -Path (Join-Path $MP_DIR 'modelos') | Out-Null
  Copy-Item -Force -LiteralPath $MP_PKG -Destination (Join-Path $MP_DIR 'package.json')
  Copy-Item -Force -LiteralPath $MP_LOCK -Destination (Join-Path $MP_DIR 'package-lock.json')
  $npmCache = Join-Path $BAIXANDO 'npm-cache'
  $rNpmMp = ExecutarSemPath $NODE_BIN @(
    $NPM_CLI, 'ci',
    '--ignore-scripts', '--omit=dev', '--no-audit', '--no-fund', '--no-update-notifier', '--loglevel=error',
    '--registry=https://registry.npmjs.org/', "--cache=$npmCache"
  ) -Cwd $MP_DIR -PathExtra "$(Join-Path $RUNTIME 'node');$sysRoot\System32"
  if ($rNpmMp.Codigo -ne 0) {
    if ($rNpmMp.Stderr) { [Console]::Error.WriteLine($rNpmMp.Stderr.Trim()) }
    Falhar 'o npm não conseguiu instalar o MediaPipe.' 'Confira a internet e o espaço em disco e rode a instalação de novo.'
  }
  $modelosLista = @(
    @{ Nome = $MODELO_ROSTO_NOME; Url = $MODELO_ROSTO_URL; Sha = $MODELO_ROSTO_SHA256 },
    @{ Nome = $MODELO_MASCARA_NOME; Url = $MODELO_MASCARA_URL; Sha = $MODELO_MASCARA_SHA256 },
    @{ Nome = $MODELO_DETECTOR_NOME; Url = $MODELO_DETECTOR_URL; Sha = $MODELO_DETECTOR_SHA256 }
  )
  foreach ($m in $modelosLista) {
    $embutido = Join-Path $MP_EMBUTIDOS $m.Nome
    if ((Test-Path -LiteralPath $embutido) -and ((Sha256 $embutido) -eq $m.Sha)) {
      Copy-Item -Force -LiteralPath $embutido -Destination (Join-Path $BAIXANDO $m.Nome)
      Msg "  $($m.Nome): veio no pacote."
    }
    Baixar $m.Url (Join-Path $BAIXANDO $m.Nome) $m.Sha
    MoverInterno (Join-Path $BAIXANDO $m.Nome) (Join-Path $MP_DIR "modelos\$($m.Nome)")
  }
  SemQuarentena $MP_DIR
  if (-not (MpOk)) { Falhar 'o MediaPipe instalado não está íntegro.' }
  Marcar 'mediapipe' $MP_ID
  LimparCacheNpm $npmCache
}

# ------------------------------------------------------------------ fim

if ((Test-Path -LiteralPath $BAIXANDO) -and @(Get-ChildItem -LiteralPath $BAIXANDO -Force).Count -eq 0) {
  Remove-Item -Force -LiteralPath $BAIXANDO -ErrorAction SilentlyContinue
}
if ($PENDENTES.Count -gt 0) {
  Msg ''
  Msg "Motor INCOMPLETO. Pendente: $($PENDENTES -join ' ')"
  exit 3
}
Msg ''
Msg "Motor completo em $RUNTIME"
exit 0
