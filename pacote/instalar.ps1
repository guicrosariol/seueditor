# Instalador do Seu Editor para Windows (decisões D3, D4, D6, D7 e D8; plano W04).
#
# Uso:  instalar.cmd [--sem-runtime] [--host claude|codex|antigravity]... [--ajuda]
#   ou: powershell -NoProfile -ExecutionPolicy Bypass -File instalar.ps1 [opções]
#   ou: bash instalar.sh [opções]   (no Git Bash, o instalar.sh delega para cá)
#
# O mesmo comando instala e atualiza. Ele:
#   1. cria a pasta de trabalho (Documentos\Seu Editor) e as pastas do usuário;
#   2. monta o motor novo em `.motor.novo\` e só então troca com o `.motor\`
#      atual, levando junto o runtime já baixado (troca atômica);
#   3. roda `instalador\runtime.ps1` (Node, ffmpeg, whisper, HyperFrames, Chrome,
#      MediaPipe), que é idempotente;
#   4. detecta TODOS os hosts instalados (Claude, Codex, Antigravity), copia as
#      skills para cada um e gera os subagentes no formato de cada host;
#   5. registra a instalação em `.motor\instalado.json` e imprime um resumo.
#
# Nunca toca nos dados do usuário (D8): perfil.md, aprendizado.md, estilos\,
# recebidos\, projetos\ e prontos\.
#
# Opções:
#   --sem-runtime   não roda o runtime.ps1 (nada é baixado). Os subagentes só
#                   são gerados se o Node do runtime já existir.
#   --host <id>     instala nesse host mesmo que ele não seja detectado.
#
# Variáveis (desenvolvimento e testes):
#   USERPROFILE              base das pastas dos hosts e de Documents
#   LOCALAPPDATA, APPDATA    onde os apps dos hosts são procurados
#   SEUEDITOR_PASTA          pasta de trabalho (padrão: %USERPROFILE%\Documents\Seu Editor)
#   SEUEDITOR_MOTOR          pasta .motor (padrão: $SEUEDITOR_PASTA\.motor)
#   CODEX_HOME               pasta de config do Codex (padrão: %USERPROFILE%\.codex)
#   SEUEDITOR_PERMITIR_ADMIN=1           aceita rodar elevado (CI)
#   SEUEDITOR_TESTE_INTERROMPER=troca    mata o instalador no meio da troca (só testes)
#
# Saída: 0 = tudo certo; 1 = erro (a instalação anterior continua intacta);
#        3 = pacote instalado, mas o runtime ficou incompleto;
#        4 = pacote instalado, mas nenhum host foi encontrado.
#
# Windows PowerShell 5.1. Sem Administrador, sem winget/choco e sem o PATH do usuário.

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$OutputEncoding = [Console]::OutputEncoding

$sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { 'C:\Windows' }
$env:PATH = "$sysRoot\System32;$sysRoot;$sysRoot\System32\WindowsPowerShell\v1.0"
$POWERSHELL = Join-Path $sysRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$UTF8 = [System.Text.UTF8Encoding]::new($false)

function Msg([string]$Texto) { [Console]::Out.WriteLine($Texto) }
function Erro([string]$Texto) { [Console]::Error.WriteLine("ERRO: $Texto") }

$script:TemTrava = $false
$script:TRAVA = ''
$script:GuardaTrava = $null
function LimparTrava() {
  if ($script:TemTrava -and $script:TRAVA -and (Test-Path -LiteralPath $script:TRAVA)) {
    Remove-Item -Recurse -Force -LiteralPath $script:TRAVA -ErrorAction SilentlyContinue
  }
  $script:TemTrava = $false
  if ($script:GuardaTrava) { $script:GuardaTrava.Dispose(); $script:GuardaTrava = $null }
}
function Falhar([string]$Mensagem, [string]$Dica = '') {
  Erro $Mensagem
  if ($Dica) { [Console]::Error.WriteLine("O que fazer: $Dica") }
  LimparTrava
  exit 1
}

# ------------------------------------------------------------------ argumentos

$SEM_RUNTIME = $false
$HOSTS_FORCADOS = [System.Collections.Generic.List[string]]::new()
$lista = @($args)
for ($i = 0; $i -lt $lista.Count; $i++) {
  $a = [string]$lista[$i]
  switch -Exact ($a) {
    '--sem-runtime' { $SEM_RUNTIME = $true }
    '--host' {
      $i++
      $h = if ($i -lt $lista.Count) { [string]$lista[$i] } else { '' }
      if ($h -notin @('claude', 'codex', 'antigravity')) {
        $mostrar = if ($h) { $h } else { '(vazio)' }
        Erro "host desconhecido: $mostrar. Use claude, codex ou antigravity."
        exit 1
      }
      $HOSTS_FORCADOS.Add($h)
    }
    { $_ -in @('--ajuda', '-h', '--help') } {
      Get-Content -LiteralPath $PSCommandPath -Encoding UTF8 | Select-Object -Skip 0 -First 40 |
        ForEach-Object { if ($_ -match '^#') { Msg ($_ -replace '^# ?', '') } }
      exit 0
    }
    default { Erro "opção desconhecida: $a (veja --ajuda)."; exit 1 }
  }
}

# ------------------------------------------------------------------ pastas

$PACOTE = [System.IO.Path]::GetFullPath($PSScriptRoot).TrimEnd('\')
$CASA = $env:USERPROFILE
if (-not $CASA) { Erro 'a variável USERPROFILE não está definida.'; exit 1 }

function Absoluto([string]$p) {
  if (-not [System.IO.Path]::IsPathRooted($p)) { $p = Join-Path (Get-Location).Path $p }
  return [System.IO.Path]::GetFullPath($p).TrimEnd('\')
}

$PASTA = if ($env:SEUEDITOR_PASTA) { Absoluto $env:SEUEDITOR_PASTA } else { Join-Path $CASA 'Documents\Seu Editor' }
$MOTOR = if ($env:SEUEDITOR_MOTOR) { Absoluto $env:SEUEDITOR_MOTOR } else { Join-Path $PASTA '.motor' }
$NOVO = "$MOTOR.novo"
$ANTIGO = "$MOTOR.antigo"
$script:TRAVA = "$MOTOR.trava"
$LOCAL = $env:LOCALAPPDATA
$ROAMING = $env:APPDATA
$CODEX_DIR = if ($env:CODEX_HOME) { $env:CODEX_HOME } else { Join-Path $CASA '.codex' }
if ($env:SEUEDITOR_APLICATIVOS) {
  $LOCAL = Absoluto $env:SEUEDITOR_APLICATIVOS
  $ROAMING = $LOCAL
}

# Nunca substituir a pasta dos dados nem uma raiz de volume por um motor.
if ($MOTOR -ieq $PASTA -or $PASTA.StartsWith("$MOTOR\", [StringComparison]::OrdinalIgnoreCase) -or
    $MOTOR -ieq ([System.IO.Path]::GetPathRoot($MOTOR).TrimEnd('\'))) {
  Erro 'SEUEDITOR_MOTOR precisa apontar para uma pasta separada dos dados do usuário.'; exit 1
}

$ITENS_MOTOR = @('scripts', 'estilos', 'motion', 'som', 'rastreamento', 'instalador', 'skills', 'agentes', 'autoteste', 'versao.json', 'instalar.sh', 'instalar.ps1', 'instalar.cmd')
$ITENS_PRESERVADOS = @('runtime', '.baixando', 'cache')

# ------------------------------------------------------------------ verificações

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { Erro 'este instalador é para Windows.'; exit 1 }
if (-not [Environment]::Is64BitOperatingSystem) {
  Erro 'o Seu Editor precisa de um Windows de 64 bits (Windows 10 ou Windows 11).'; exit 1
}
if ($env:SEUEDITOR_PERMITIR_ADMIN -ne '1') {
  $principal = [Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()
  if ($principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
    Erro 'não rode o instalador como Administrador.'
    [Console]::Error.WriteLine('O que fazer: abra o app ou o terminal normalmente (sem "Executar como administrador") e rode de novo.')
    exit 1
  }
}
foreach ($item in @('scripts\seueditor.ts', 'versao.json', 'instalador\runtime.ps1', 'instalador\agentes.ts')) {
  if (-not (Test-Path -LiteralPath (Join-Path $PACOTE $item))) {
    Erro "o pacote está incompleto: falta $item em $PACOTE."
    [Console]::Error.WriteLine('O que fazer: descompacte o ZIP do Seu Editor de novo e rode o instalar.cmd de dentro da pasta descompactada.')
    exit 1
  }
}

function VersaoDe([string]$Arquivo) {
  try {
    $j = [System.IO.File]::ReadAllText($Arquivo, $UTF8) | ConvertFrom-Json
    if ($j.PSObject.Properties.Name -contains 'versao' -and $j.versao) { return [string]$j.versao }
  } catch { }
  return ''
}
$VERSAO = VersaoDe (Join-Path $PACOTE 'versao.json')
if (-not $VERSAO) { Erro "não consegui ler a versão em $PACOTE\versao.json."; exit 1 }

$DE_DENTRO_DO_MOTOR = ($PACOTE -ieq $MOTOR) -or $PACOTE.StartsWith("$MOTOR\", [StringComparison]::OrdinalIgnoreCase)

# ------------------------------------------------------------------ trava

New-Item -ItemType Directory -Force -Path (Split-Path -Parent $script:TRAVA) -ErrorAction SilentlyContinue | Out-Null
# O arquivo exclusivo fecha a corrida entre criar o diretório e gravar o PID.
# DeleteOnClose o remove inclusive se o processo for interrompido.
try {
  $script:GuardaTrava = [System.IO.FileStream]::new("$($script:TRAVA).lock", [System.IO.FileMode]::OpenOrCreate,
    [System.IO.FileAccess]::ReadWrite, [System.IO.FileShare]::None, 1, [System.IO.FileOptions]::DeleteOnClose)
} catch {
  Erro 'já existe uma instalação do Seu Editor em andamento (trava exclusiva ocupada).'; exit 1
}
try { [System.IO.Directory]::CreateDirectory($script:TRAVA) | Out-Null } catch { }
if (Test-Path -LiteralPath (Join-Path $script:TRAVA 'pid')) {
  $dono = ([System.IO.File]::ReadAllText((Join-Path $script:TRAVA 'pid'))).Trim()
  $vivo = $false
  if ($dono -match '^\d+$' -and [int]$dono -ne $PID) { $vivo = $null -ne (Get-Process -Id ([int]$dono) -ErrorAction SilentlyContinue) }
  if ($vivo) {
    Erro "já existe uma instalação do Seu Editor em andamento (processo $dono)."
    [Console]::Error.WriteLine('O que fazer: espere ela terminar e rode de novo.')
    $script:GuardaTrava.Dispose()
    exit 1
  }
}
if (-not (Test-Path -LiteralPath $script:TRAVA)) { Erro "não consegui criar $($script:TRAVA)."; exit 1 }
[System.IO.File]::WriteAllText((Join-Path $script:TRAVA 'pid'), "$PID")
$script:TemTrava = $true

try {

# ------------------------------------------------------------------ utilitários

function MoverDiretorio([string]$De, [string]$Para) {
  for ($t = 1; $t -le 10; $t++) {
    try { [System.IO.Directory]::Move($De, $Para); return $true } catch { Start-Sleep -Milliseconds 300 }
  }
  return $false
}

function RemoverArvore([string]$Caminho) {
  $Caminho = Absoluto $Caminho
  $permitido = $false
  foreach ($basePermitida in @($MOTOR, $NOVO, $ANTIGO,
      (Join-Path $CASA '.claude\skills'), (Join-Path $CASA '.claude\agents'),
      (Join-Path $CASA '.agents\skills'), (Join-Path $CODEX_DIR 'agents'),
      (Join-Path $CASA '.gemini\config\skills'), (Join-Path $CASA '.gemini\config\agents'))) {
    $basePermitida = Absoluto $basePermitida
    if ($Caminho.StartsWith("$basePermitida\", [StringComparison]::OrdinalIgnoreCase) -or
        ($Caminho -ieq $basePermitida -and $basePermitida -in @($NOVO, $ANTIGO))) { $permitido = $true; break }
  }
  if (-not $permitido) { throw "remoção fora das pastas do instalador recusada: $Caminho" }
  if (-not (Test-Path -LiteralPath $Caminho)) { return }
  for ($t = 1; $t -le 5; $t++) {
    try { Remove-Item -Recurse -Force -LiteralPath $Caminho -ErrorAction Stop; return } catch { Start-Sleep -Milliseconds 300 }
  }
  Remove-Item -Recurse -Force -LiteralPath $Caminho -ErrorAction SilentlyContinue
}

function SemQuarentena([string]$Caminho) {
  try {
    Get-ChildItem -LiteralPath $Caminho -Recurse -File -Force -ErrorAction SilentlyContinue |
      ForEach-Object { Unblock-File -LiteralPath $_.FullName -ErrorAction SilentlyContinue }
  } catch { }
}

# Encerra processos que rodam binários de dentro do .motor (prévia esquecida etc.):
# no Windows um .exe aberto impede renomear a pasta.
function EncerrarProcessosDoMotor() {
  try {
    $prefixo = "$MOTOR\"
    # Caminho absoluto: o PSModulePath herdado de PowerShell 7 pode esconder
    # os módulos nativos quando este script roda no Windows PowerShell 5.1.
    Import-Module (Join-Path $PSHOME 'Modules\CimCmdlets\CimCmdlets.psd1') -ErrorAction Stop
    $sid = [Security.Principal.WindowsIdentity]::GetCurrent().User.Value
    Get-CimInstance Win32_Process -ErrorAction Stop |
      Where-Object { $_.ProcessId -ne $PID -and $_.ExecutablePath -and $_.ExecutablePath.StartsWith($prefixo, [StringComparison]::OrdinalIgnoreCase) } |
      ForEach-Object {
        try {
          $dono = Invoke-CimMethod -InputObject $_ -MethodName GetOwnerSid -ErrorAction Stop
          if ($dono.ReturnValue -eq 0 -and $dono.Sid -eq $sid) {
            Msg "      Fechando $([System.IO.Path]::GetFileName($_.ExecutablePath)) (processo $($_.ProcessId)) que usava o motor."
            Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
          }
        } catch { }
      }
  } catch { }
}

function ExecutarNode([string]$Node, [string[]]$Argumentos, [hashtable]$Extra = @{}) {
  $psi = [System.Diagnostics.ProcessStartInfo]::new()
  $psi.FileName = $Node
  $psi.Arguments = ($Argumentos | ForEach-Object {
    if ($_ -eq '') { '""' }
    elseif ($_ -match '[\s"]') { '"' + ($_ -replace '(\\*)"', '$1$1\"' -replace '(\\+)$', '$1$1') + '"' }
    else { $_ }
  }) -join ' '
  $psi.UseShellExecute = $false
  $psi.RedirectStandardOutput = $true
  $psi.RedirectStandardError = $true
  $psi.StandardOutputEncoding = $UTF8
  $psi.StandardErrorEncoding = $UTF8
  foreach ($k in @($psi.EnvironmentVariables.Keys | Where-Object { $_ -ieq 'PATH' })) { $psi.EnvironmentVariables.Remove($k) }
  $psi.EnvironmentVariables['PATH'] = ''
  foreach ($k in $Extra.Keys) { $psi.EnvironmentVariables[$k] = [string]$Extra[$k] }
  $p = [System.Diagnostics.Process]::Start($psi)
  $o = $p.StandardOutput.ReadToEndAsync()
  $e = $p.StandardError.ReadToEndAsync()
  $p.WaitForExit()
  return @{ Codigo = $p.ExitCode; Stdout = $o.Result; Stderr = $e.Result }
}

# ------------------------------------------------------------------ recuperação

if (Test-Path -LiteralPath $ANTIGO) {
  if (-not (Test-Path -LiteralPath $MOTOR)) {
    if (-not (MoverDiretorio $ANTIGO $MOTOR)) { Falhar "não consegui restaurar $MOTOR a partir de $ANTIGO." }
    Msg 'Recuperei a instalação anterior (uma atualização tinha sido interrompida).'
  } else {
    foreach ($item in $ITENS_PRESERVADOS) {
      $de = Join-Path $ANTIGO $item
      $para = Join-Path $MOTOR $item
      if ((Test-Path -LiteralPath $de) -and -not (Test-Path -LiteralPath $para)) {
        if (-not (MoverDiretorio $de $para)) { Falhar "não consegui recuperar $item de $ANTIGO." }
      }
    }
    RemoverArvore $ANTIGO
  }
}
if (-not $DE_DENTRO_DO_MOTOR) { RemoverArvore $NOVO }

# ------------------------------------------------------------------ pasta do usuário

$MODO = 'instalacao'
$VERSAO_ANTERIOR = ''
if (Test-Path -LiteralPath (Join-Path $MOTOR 'instalado.json')) {
  $MODO = 'atualizacao'
  $VERSAO_ANTERIOR = VersaoDe (Join-Path $MOTOR 'instalado.json')
}
if ($MODO -eq 'atualizacao') {
  $mostrarAnt = if ($VERSAO_ANTERIOR) { $VERSAO_ANTERIOR } else { 'desconhecida' }
  Msg "Seu Editor ${VERSAO}: atualizando (versão instalada: $mostrarAnt)."
} else {
  Msg "Seu Editor ${VERSAO}: instalando."
}
Msg "Pasta de trabalho: $PASTA"

foreach ($sub in @('recebidos', 'projetos', 'prontos', 'estilos')) {
  try { New-Item -ItemType Directory -Force -Path (Join-Path $PASTA $sub) | Out-Null }
  catch { Falhar "não consegui criar a pasta $PASTA\$sub." 'Confira se a pasta Documentos existe e se você tem permissão de escrita nela.' }
}

$ANTERIORES = @()
$arqAnteriores = Join-Path $MOTOR 'instalado-arquivos.txt'
if (Test-Path -LiteralPath $arqAnteriores) {
  $ANTERIORES = @([System.IO.File]::ReadAllLines($arqAnteriores, $UTF8) | Where-Object { $_ })
}

# ------------------------------------------------------------------ motor novo

$LANCADOR_CMD = @'
@echo off
rem Atalho da CLI do Seu Editor: roda scripts\seueditor.ts com o Node do runtime (nunca o do PATH).
setlocal
for %%I in ("%~dp0..") do set "MOTOR_SE=%%~fI"
set "NODE_SE=%MOTOR_SE%\runtime\node\node.exe"
if not exist "%NODE_SE%" (
  echo ERRO: o Node do Seu Editor nao esta instalado em %NODE_SE%. 1>&2
  echo O que fazer: use a skill seueditor-instalar para terminar a instalacao. 1>&2
  exit /b 1
)
if "%SEUEDITOR_MOTOR%"=="" set "SEUEDITOR_MOTOR=%MOTOR_SE%"
"%NODE_SE%" "%MOTOR_SE%\scripts\seueditor.ts" %*
exit /b %ERRORLEVEL%
'@

$LANCADOR_SH = @'
#!/bin/sh
# Atalho da CLI do Seu Editor: roda scripts/seueditor.ts com o Node do runtime (nunca o do PATH).
MOTOR=$(cd "$(dirname "$0")/.." && pwd)
NODE="$MOTOR/runtime/node/bin/node"
[ -x "$NODE" ] || NODE="$MOTOR/runtime/node/node.exe"
if [ ! -f "$NODE" ]; then
  echo "ERRO: o Node do Seu Editor não está instalado em $MOTOR/runtime/node." >&2
  echo "O que fazer: use a skill seueditor-instalar para terminar a instalação." >&2
  exit 1
fi
export SEUEDITOR_MOTOR="${SEUEDITOR_MOTOR:-$MOTOR}"
exec "$NODE" "$MOTOR/scripts/seueditor.ts" "$@"
'@

if ($DE_DENTRO_DO_MOTOR) {
  Msg "[1/4] Motor: reaproveitando $MOTOR."
} else {
  Msg "[1/4] Motor: preparando os arquivos da versão $VERSAO..."
  try { New-Item -ItemType Directory -Force -Path $NOVO | Out-Null }
  catch { Falhar "não consegui criar $NOVO." 'Confira o espaço em disco e as permissões e rode de novo.' }
  foreach ($item in $ITENS_MOTOR) {
    $origem = Join-Path $PACOTE $item
    if (-not (Test-Path -LiteralPath $origem)) { continue }
    try {
      Copy-Item -LiteralPath $origem -Destination (Join-Path $NOVO $item) -Recurse -Force -ErrorAction Stop
    } catch {
      RemoverArvore $NOVO
      Falhar "não consegui copiar $item para o motor novo. A instalação anterior não foi alterada." `
        'Confira o espaço em disco e se o ZIP foi descompactado por inteiro, e rode de novo.'
    }
  }
  New-Item -ItemType Directory -Force -Path (Join-Path $NOVO 'bin') | Out-Null
  [System.IO.File]::WriteAllText((Join-Path $NOVO 'bin\seueditor.cmd'), ($LANCADOR_CMD -replace "`r?`n", "`r`n"), [System.Text.Encoding]::ASCII)
  [System.IO.File]::WriteAllText((Join-Path $NOVO 'bin\seueditor'), (($LANCADOR_SH -replace "`r`n", "`n") + "`n"), $UTF8)
  SemQuarentena $NOVO

  Msg '      Trocando o motor...'
  if (Test-Path -LiteralPath $MOTOR) {
    EncerrarProcessosDoMotor
    if (-not (MoverDiretorio $MOTOR $ANTIGO)) {
      RemoverArvore $NOVO
      Falhar 'não consegui mover o motor antigo (algum programa está usando arquivos dele). A instalação anterior não foi alterada.' `
        'Feche prévias ou janelas do Seu Editor abertas e rode de novo.'
    }
  }
  if ($env:SEUEDITOR_TESTE_INTERROMPER -eq 'troca') { Stop-Process -Id $PID -Force }
  if (-not (MoverDiretorio $NOVO $MOTOR)) {
    if (Test-Path -LiteralPath $ANTIGO) { MoverDiretorio $ANTIGO $MOTOR | Out-Null }
    RemoverArvore $NOVO
    Falhar 'não consegui ativar o motor novo. A instalação anterior foi mantida.'
  }
  if (Test-Path -LiteralPath $ANTIGO) {
    foreach ($item in $ITENS_PRESERVADOS) {
      $de = Join-Path $ANTIGO $item
      if (Test-Path -LiteralPath $de) {
        RemoverArvore (Join-Path $MOTOR $item)
        if (-not (MoverDiretorio $de (Join-Path $MOTOR $item))) {
          Falhar "não consegui reaproveitar $item do motor anterior (ele ficou em $ANTIGO; rode o instalador de novo)."
        }
      }
    }
    RemoverArvore $ANTIGO
  }
  Msg "      Motor $VERSAO ativo em $MOTOR"
}

# ------------------------------------------------------------------ runtime

$RUNTIME_ESTADO = 'pulado'
if ($SEM_RUNTIME) {
  Msg '[2/4] Runtime: pulado (--sem-runtime).'
} else {
  Msg '[2/4] Runtime (pode levar alguns minutos na primeira vez):'
  & $POWERSHELL -NoProfile -ExecutionPolicy Bypass -File (Join-Path $MOTOR 'instalador\runtime.ps1') $MOTOR
  switch ($LASTEXITCODE) {
    0 { $RUNTIME_ESTADO = 'completo' }
    3 { $RUNTIME_ESTADO = 'incompleto' }
    default { $RUNTIME_ESTADO = 'falhou' }
  }
}

$NODE = Join-Path $MOTOR 'runtime\node\node.exe'
$NODE_OK = $false
if (Test-Path -LiteralPath $NODE) {
  try { $NODE_OK = (ExecutarNode $NODE @('-e', 'process.exit(0)')).Codigo -eq 0 } catch { $NODE_OK = $false }
}

$FONTES_ESTADO = 'pulado'
if (-not $SEM_RUNTIME -and $NODE_OK) {
  Msg '      Fontes dos estilos:'
  $rf = ExecutarNode $NODE @((Join-Path $MOTOR 'scripts\seueditor.ts'), 'estilo', 'fontes', '--todos') @{ SEUEDITOR_MOTOR = $MOTOR }
  if ($rf.Stdout) { Msg $rf.Stdout.TrimEnd() }
  if ($rf.Codigo -eq 0) { $FONTES_ESTADO = 'completo' }
  else {
    $FONTES_ESTADO = 'falhou'
    if ($rf.Stderr) { [Console]::Error.WriteLine($rf.Stderr.TrimEnd()) }
    Erro 'não consegui baixar as fontes dos estilos (precisa de internet uma vez).'
  }
}

# ------------------------------------------------------------------ hosts

function Marcadores([string]$h) {
  $m = [System.Collections.Generic.List[string]]::new()
  switch ($h) {
    'claude' {
      if ($LOCAL) { $m.AddRange([string[]]@("$LOCAL\AnthropicClaude", "$LOCAL\Programs\Claude", "$LOCAL\Programs\claude", "$LOCAL\Packages\Claude_*")) }
      if ($ROAMING) { $m.AddRange([string[]]@("$ROAMING\Claude", "$ROAMING\npm\claude.cmd")) }
      $m.AddRange([string[]]@("$CASA\.claude", "$CASA\.local\bin\claude.exe"))
    }
    'codex' {
      if ($LOCAL) { $m.AddRange([string[]]@("$LOCAL\Programs\Codex", "$LOCAL\Packages\OpenAI.Codex*")) }
      if ($ROAMING) { $m.AddRange([string[]]@("$ROAMING\Codex", "$ROAMING\npm\codex.cmd")) }
      $m.Add($CODEX_DIR)
    }
    'antigravity' {
      if ($LOCAL) { $m.AddRange([string[]]@("$LOCAL\Programs\Antigravity IDE", "$LOCAL\Programs\Antigravity", "$LOCAL\antigravity")) }
      if ($ROAMING) { $m.AddRange([string[]]@("$ROAMING\Antigravity", "$ROAMING\Antigravity IDE")) }
      $m.AddRange([string[]]@("$CASA\.gemini\antigravity", "$CASA\.gemini\antigravity-cli"))
    }
  }
  return $m
}
function Detectado([string]$h) {
  foreach ($c in (Marcadores $h)) {
    if ($c.Contains('*')) {
      $achou = Get-ChildItem -Path $c -ErrorAction SilentlyContinue | Select-Object -First 1
      if ($achou) { return $achou.FullName }
    } elseif (Test-Path -LiteralPath $c) { return $c }
  }
  return ''
}
function PastaSkills([string]$h) {
  switch ($h) {
    'claude' { return (Join-Path $CASA '.claude\skills') }
    'codex' { return (Join-Path $CASA '.agents\skills') }
    'antigravity' { return (Join-Path $CASA '.gemini\config\skills') }
  }
}
function PastaAgentes([string]$h) {
  switch ($h) {
    'claude' { return (Join-Path $CASA '.claude\agents') }
    'codex' { return (Join-Path $CODEX_DIR 'agents') }
    'antigravity' { return (Join-Path $CASA '.gemini\config\agents') }
  }
}
function NomeHost([string]$h) {
  switch ($h) {
    'claude' { return 'Claude (app desktop / Claude Code)' }
    'codex' { return 'OpenAI Codex' }
    'antigravity' { return 'Google Antigravity' }
  }
}

$SKILLS_NOMES = @()
if (Test-Path -LiteralPath (Join-Path $MOTOR 'skills')) {
  $SKILLS_NOMES = @(Get-ChildItem -LiteralPath (Join-Path $MOTOR 'skills') -Directory |
    Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName 'SKILL.md') } |
    Sort-Object { [System.Text.Encoding]::UTF8.GetBytes($_.Name) -join ',' } |
    ForEach-Object { $_.Name })
  $SKILLS_NOMES = @($SKILLS_NOMES | Sort-Object -CaseSensitive)
}
$AGENTES_QTD = 0
if (Test-Path -LiteralPath (Join-Path $MOTOR 'agentes')) {
  $AGENTES_QTD = @(Get-ChildItem -LiteralPath (Join-Path $MOTOR 'agentes') -File -Filter '*.md' |
    Where-Object { $_.Name -ine 'LEIAME.md' -and -not $_.Name.StartsWith('.') }).Count
}

function CopiarSkill([string]$Nome, [string]$Destino) {
  $tmp = Join-Path $Destino ".$Nome.seueditor-tmp"
  RemoverArvore $tmp
  try {
    Copy-Item -LiteralPath (Join-Path $MOTOR "skills\$Nome") -Destination $tmp -Recurse -Force -ErrorAction Stop
    Get-ChildItem -LiteralPath $tmp -Recurse -Force -File | Where-Object { $_.Name -in @('.gitkeep', '.DS_Store', 'Thumbs.db') } |
      ForEach-Object { Remove-Item -Force -LiteralPath $_.FullName }
    RemoverArvore (Join-Path $Destino $Nome)
    return (MoverDiretorio $tmp (Join-Path $Destino $Nome))
  } catch {
    RemoverArvore $tmp
    return $false
  }
}

Msg '[3/4] Hosts:'
$INSTALADOS = [System.Collections.Generic.List[string]]::new()
$HOSTS_INFO = [System.Collections.Generic.List[object]]::new()
$HOSTS_OK = [System.Collections.Generic.List[string]]::new()
$AGENTES_PENDENTES = $false
$FALHAS_HOST = [System.Collections.Generic.List[string]]::new()
foreach ($h in @('claude', 'codex', 'antigravity')) {
  $motivo = Detectado $h
  $forcado = $HOSTS_FORCADOS.Contains($h)
  if (-not $motivo -and -not $forcado) {
    Msg "  - $(NomeHost $h): não encontrado."
    continue
  }
  if (-not $motivo) { $motivo = "--host $h" }
  $dirS = PastaSkills $h
  $dirA = PastaAgentes $h
  $okH = $true
  try { New-Item -ItemType Directory -Force -Path $dirS | Out-Null } catch { $okH = $false }
  $qtdS = 0
  foreach ($s in $SKILLS_NOMES) {
    if ($okH -and (CopiarSkill $s $dirS)) {
      $INSTALADOS.Add((Join-Path $dirS $s))
      $qtdS++
    } else { $okH = $false }
  }
  $estadoAgentes = 'nenhum'
  if ($AGENTES_QTD -gt 0) {
    if ($NODE_OK) {
      $ra = ExecutarNode $NODE @((Join-Path $MOTOR 'instalador\agentes.ts'), '--origem', (Join-Path $MOTOR 'agentes'), '--host', $h, '--destino', $dirA)
      if ($ra.Codigo -eq 0) {
        foreach ($l in ($ra.Stdout -split "`r?`n")) { if ($l) { $INSTALADOS.Add($l) } }
        $estadoAgentes = 'gerados'
      } else {
        if ($ra.Stderr) { [Console]::Error.WriteLine($ra.Stderr.TrimEnd()) }
        $estadoAgentes = 'falhou'
        $okH = $false
      }
    } else {
      $estadoAgentes = 'pendente'
      $AGENTES_PENDENTES = $true
    }
  }
  $linha = "  - $(NomeHost $h): $qtdS skill(s) em $dirS"
  switch ($estadoAgentes) {
    'gerados' { $linha += "; $AGENTES_QTD subagente(s) em $dirA" }
    'pendente' { $linha += '; subagentes pendentes (falta o Node do runtime)' }
    'falhou' { $linha += '; ERRO ao gerar os subagentes' }
  }
  Msg $linha
  if (-not $okH) { $FALHAS_HOST.Add($h) }
  $HOSTS_OK.Add($h)
  $HOSTS_INFO.Add([ordered]@{ id = $h; detectadoPor = $motivo; skills = $dirS; agentes = $dirA; estadoAgentes = $estadoAgentes })
}

# Remove dos hosts o que a instalação anterior pôs lá e saiu do pacote.
function DentroDeHost([string]$c) {
  $c = Absoluto $c
  foreach ($h in @('claude', 'codex', 'antigravity')) {
    foreach ($base in @((PastaSkills $h), (PastaAgentes $h))) {
      if ($c.StartsWith("$base\", [StringComparison]::OrdinalIgnoreCase) -and $c.Length -gt $base.Length + 1) { return $true }
    }
  }
  return $false
}
foreach ($c in $ANTERIORES) {
  if ($INSTALADOS -contains $c) { continue }
  if (-not (DentroDeHost $c)) { continue }
  if ($AGENTES_PENDENTES -and ($c -match '\\agents\\')) { $INSTALADOS.Add($c); continue }
  RemoverArvore $c
}

# ------------------------------------------------------------------ registro

Msg '[4/4] Registrando a instalação...'
$listaFinal = @($INSTALADOS | Where-Object { $_ } | Sort-Object -Unique -CaseSensitive)
$conteudoLista = if ($listaFinal.Count) { ($listaFinal -join "`n") + "`n" } else { '' }
[System.IO.File]::WriteAllText("$arqAnteriores.tmp", $conteudoLista, $UTF8)
Move-Item -Force -LiteralPath "$arqAnteriores.tmp" -Destination $arqAnteriores

function JsonStr($v) { if ($null -eq $v -or $v -eq '') { return 'null' } ; return ($v | ConvertTo-Json -Compress) }
$hostsJson = ($HOSTS_INFO | ForEach-Object {
  "    { `"id`": $(JsonStr $_.id), `"detectadoPor`": $(JsonStr $_.detectadoPor), `"skills`": $(JsonStr $_.skills), `"agentes`": $(JsonStr $_.agentes), `"estadoAgentes`": $(JsonStr $_.estadoAgentes) }"
}) -join ",`n"
$skillsJson = '[' + (($SKILLS_NOMES | ForEach-Object { JsonStr $_ }) -join ', ') + ']'
$hostsBloco = if ($hostsJson) { "[`n$hostsJson`n  ]" } else { '[]' }
$json = @"
{
  "versao": $(JsonStr $VERSAO),
  "instaladoEm": "$([DateTime]::UtcNow.ToString('yyyy-MM-ddTHH:mm:ssZ'))",
  "modo": "$MODO",
  "versaoAnterior": $(JsonStr $VERSAO_ANTERIOR),
  "plataforma": "win32",
  "pasta": $(JsonStr $PASTA),
  "motor": $(JsonStr $MOTOR),
  "runtime": "$RUNTIME_ESTADO",
  "fontes": "$FONTES_ESTADO",
  "skills": $skillsJson,
  "agentes": $AGENTES_QTD,
  "hosts": $hostsBloco
}
"@
$arqInst = Join-Path $MOTOR 'instalado.json'
[System.IO.File]::WriteAllText("$arqInst.tmp", ($json -replace "`r`n", "`n") + "`n", $UTF8)
Move-Item -Force -LiteralPath "$arqInst.tmp" -Destination $arqInst

# ------------------------------------------------------------------ resumo

$CODIGO = 0
Msg ''
Msg '===== RESUMO DA INSTALAÇÃO DO SEU EDITOR ====='
$sufixo = if ($VERSAO_ANTERIOR) { ", antes $VERSAO_ANTERIOR" } else { '' }
Msg "Versão: $VERSAO ($MODO$sufixo)"
Msg "Pasta de trabalho: $PASTA"
Msg "Motor: $MOTOR"
Msg "CLI (PowerShell): & `"$MOTOR\bin\seueditor.cmd`" <comando> --json"
Msg "CLI (Git Bash):   `"$($MOTOR -replace '\\', '/')/bin/seueditor`" <comando> --json"
switch ($RUNTIME_ESTADO) {
  'completo' { Msg 'Runtime: completo.' }
  'pulado' { Msg 'Runtime: não verificado (--sem-runtime).' }
  'incompleto' { Msg 'Runtime: INCOMPLETO (veja as mensagens acima).'; $CODIGO = 3 }
  'falhou' { Msg 'Runtime: FALHOU (veja o ERRO acima).'; $CODIGO = 3 }
}
switch ($FONTES_ESTADO) {
  'completo' { Msg 'Fontes: as de todos os estilos estão no computador.' }
  'falhou' { Msg 'Fontes: FALTANDO (veja o ERRO acima).'; if ($CODIGO -eq 0) { $CODIGO = 3 } }
}
if ($HOSTS_OK.Count -gt 0) { Msg "Hosts com o Seu Editor: $($HOSTS_OK -join ' ')" }
else { Msg 'Hosts com o Seu Editor: NENHUM encontrado.'; if ($CODIGO -eq 0) { $CODIGO = 4 } }
$skillsTxt = if ($SKILLS_NOMES.Count) { $SKILLS_NOMES -join ' ' } else { '(nenhuma no pacote)' }
Msg "Skills: $skillsTxt"
if ($AGENTES_PENDENTES) { Msg 'Subagentes: pendentes; rode o instalar.cmd de novo depois que o runtime estiver completo.' }
if ($FALHAS_HOST.Count -gt 0) { Msg "Falhas ao instalar em: $($FALHAS_HOST -join ' ') (veja as mensagens acima)."; $CODIGO = 1 }
Msg ''
switch ($CODIGO) {
  0 { Msg 'RESULTADO: OK. Próximo passo: use a skill seueditor-instalar (reinicie o app do host se ela não aparecer).' }
  3 { Msg 'RESULTADO: PACOTE INSTALADO, RUNTIME INCOMPLETO. Próximo passo: use a skill seueditor-instalar, que retoma o runtime.' }
  4 { Msg 'RESULTADO: NENHUM HOST ENCONTRADO. Rode de novo com --host claude, --host codex ou --host antigravity, conforme o app em uso.' }
  1 { Msg 'RESULTADO: ERRO. Leia as mensagens acima e rode o instalar.cmd de novo.' }
}
LimparTrava
exit $CODIGO

} catch {
  Erro "falha inesperada: $($_.Exception.Message)"
  LimparTrava
  exit 1
}
