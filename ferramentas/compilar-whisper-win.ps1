# Compila o `whisper-cli.exe` (whisper.cpp) para Windows x64 com linkagem estática, SEM cmake.
#
# Uso:  powershell -NoProfile -ExecutionPolicy Bypass -File ferramentas\compilar-whisper-win.ps1
# Saída: ferramentas\saida\whisper-cli.exe (binário autocontido; pasta fora do git)
#
# O binário vai no ZIP do usuário em `instalador/bin/whisper-cli.exe` (copiado por
# `ferramentas/gerar-zip.ts`). O `pacote/instalador/runtime.ps1` copia esse binário
# para `.motor/runtime/whisper/whisper-cli.exe`.
#
# Como compila:
#   - fonte: github.com/ggml-org/whisper.cpp, tag fixada (WHISPER_TAG), conferida
#     pelo hash exato do commit (WHISPER_COMMIT);
#   - compilador: clang/clang++ do llvm-mingw UCRT x86_64 portátil (baixado em
#     `ferramentas/saida/toolchain/` e conferido por SHA-256 se `-ToolchainBin`
#     não for passado), sem Administrador, sem winget/choco e sem sujar o sistema;
#   - instruções CPU x86-64 AVX2/FMA/F16C/BMI2 + repack + llamafile sgemm;
#   - linkagem `-static`: libc++, libunwind e winpthreads ficam embutidos no .exe,
#     dependendo apenas de DLLs nativas do Windows 10/11 (KERNEL32 / UCRT), sem
#     exigir Visual C++ Redistributable na máquina do criador.

param(
  [string]$ToolchainBin = $env:SEUEDITOR_TOOLCHAIN_BIN,
  [string]$GitExe = $env:SEUEDITOR_GIT
)

$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest

$sysRoot = if ($env:SystemRoot) { $env:SystemRoot } else { 'C:\Windows' }
$env:PATH = "$sysRoot\System32;$sysRoot;$sysRoot\System32\WindowsPowerShell\v1.0"

$WHISPER_TAG = 'v1.9.6'
$WHISPER_COMMIT = '96ec4d9823e9d0211944172da35f9f29134af990'
$WHISPER_VERSAO = '1.9.6'
$REPO = 'https://github.com/ggml-org/whisper.cpp'

$LLVM_MINGW_TAG = '20261202'
$LLVM_MINGW_NOME = "llvm-mingw-$LLVM_MINGW_TAG-ucrt-x86_64"
$LLVM_MINGW_URL = "https://github.com/mstorsjo/llvm-mingw/releases/download/$LLVM_MINGW_TAG/$LLVM_MINGW_NOME.zip"
$LLVM_MINGW_SHA256 = '89853ceeae5863c9e69b13576d0da910b586aff5b250a3a4c2951cd71b497158'

$RAIZ = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$SAIDA = Join-Path $RAIZ 'ferramentas\saida'
$FONTE = Join-Path $SAIDA 'fonte\whisper.cpp'
$OBJ = Join-Path $SAIDA 'build-whisper-win'
$BIN = Join-Path $SAIDA 'whisper-cli.exe'
$CURL = Join-Path $sysRoot 'System32\curl.exe'
$TAR = Join-Path $sysRoot 'System32\tar.exe'

function Falhar([string]$Mensagem) {
  [Console]::Error.WriteLine("ERRO: $Mensagem")
  exit 1
}

if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) {
  Falhar 'Este script roda só no Windows.'
}

# ---------------------------------------------------------------- git
if (-not $GitExe) {
  $candidatosGit = @(
    "$env:ProgramFiles\Git\cmd\git.exe",
    "${env:ProgramFiles(x86)}\Git\cmd\git.exe",
    "$env:LOCALAPPDATA\Programs\Git\cmd\git.exe"
  )
  foreach ($c in $candidatosGit) {
    if (Test-Path -LiteralPath $c) { $GitExe = $c; break }
  }
}

New-Item -ItemType Directory -Force -Path (Join-Path $SAIDA 'fonte') | Out-Null

$precisaClonar = $true
if (Test-Path -LiteralPath (Join-Path $FONTE '.git')) {
  if ($GitExe -and (Test-Path -LiteralPath $GitExe)) {
    $headAtual = (& $GitExe -C $FONTE rev-parse HEAD 2>$null).Trim()
    if ($headAtual -eq $WHISPER_COMMIT) {
      Write-Host "Fonte do whisper.cpp $WHISPER_TAG já presente."
      $precisaClonar = $false
    }
  }
}

if ($precisaClonar) {
  if (-not $GitExe -or -not (Test-Path -LiteralPath $GitExe)) {
    Falhar 'git.exe não encontrado. Instale o Git for Windows ou passe -GitExe <caminho>.'
  }
  if (Test-Path -LiteralPath $FONTE) { Remove-Item -Recurse -Force -LiteralPath $FONTE }
  Write-Host "Baixando whisper.cpp $WHISPER_TAG de $REPO ..."
  & $GitExe -c advice.detachedHead=false clone --quiet --depth 1 --branch $WHISPER_TAG $REPO $FONTE
  if ($LASTEXITCODE -ne 0) { Falhar "git clone falhou ($LASTEXITCODE)." }
}

if ($GitExe -and (Test-Path -LiteralPath $GitExe)) {
  $commit = (& $GitExe -C $FONTE rev-parse HEAD).Trim()
  if ($commit -ne $WHISPER_COMMIT) {
    Falhar "o commit da tag $WHISPER_TAG ($commit) não é o esperado ($WHISPER_COMMIT)."
  }
  & $GitExe -C $FONTE diff --quiet
  if ($LASTEXITCODE -ne 0) { Falhar "a fonte em $FONTE foi modificada." }
}

# ---------------------------------------------------------------- toolchain portátil
if (-not $ToolchainBin) {
  $pastaTc = Join-Path $SAIDA "toolchain\$LLVM_MINGW_NOME"
  $clangCheck = Join-Path $pastaTc 'bin\x86_64-w64-mingw32-clang++.exe'
  if (-not (Test-Path -LiteralPath $clangCheck)) {
    New-Item -ItemType Directory -Force -Path (Join-Path $SAIDA 'toolchain') | Out-Null
    $zipTc = Join-Path $SAIDA "toolchain\$LLVM_MINGW_NOME.zip"
    $precisaBaixar = $true
    if (Test-Path -LiteralPath $zipTc) {
      $shaExistente = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipTc).Hash.ToLowerInvariant()
      if ($shaExistente -eq $LLVM_MINGW_SHA256) { $precisaBaixar = $false }
    }
    if ($precisaBaixar) {
      Write-Host "Baixando toolchain portátil $LLVM_MINGW_NOME (~130 MB, só na primeira vez)..."
      & $CURL -fL --retry 3 --retry-delay 2 --connect-timeout 20 --proto '=https' --proto-redir '=https' -C - -o "$zipTc.parcial" $LLVM_MINGW_URL
      if ($LASTEXITCODE -ne 0) { Falhar "falha ao baixar o llvm-mingw (curl $LASTEXITCODE)." }
      $shaObtido = (Get-FileHash -Algorithm SHA256 -LiteralPath "$zipTc.parcial").Hash.ToLowerInvariant()
      if ($shaObtido -ne $LLVM_MINGW_SHA256) {
        Remove-Item -Force -LiteralPath "$zipTc.parcial"
        Falhar "SHA-256 do llvm-mingw incorreto ($shaObtido != $LLVM_MINGW_SHA256)."
      }
      Move-Item -Force -LiteralPath "$zipTc.parcial" -Destination $zipTc
    }
    Write-Host "Extraindo toolchain em $pastaTc ..."
    $tmpTc = "$pastaTc.tmp"
    if (Test-Path -LiteralPath $tmpTc) { Remove-Item -Recurse -Force -LiteralPath $tmpTc }
    New-Item -ItemType Directory -Force -Path $tmpTc | Out-Null
    & $TAR -xf $zipTc -C $tmpTc --strip-components 1
    if ($LASTEXITCODE -ne 0) { Falhar 'falha ao extrair o llvm-mingw.' }
    if (Test-Path -LiteralPath $pastaTc) { Remove-Item -Recurse -Force -LiteralPath $pastaTc }
    Move-Item -LiteralPath $tmpTc -Destination $pastaTc
  }
  $ToolchainBin = Join-Path $pastaTc 'bin'
}

$CC = Join-Path $ToolchainBin 'x86_64-w64-mingw32-clang.exe'
$CXX = Join-Path $ToolchainBin 'x86_64-w64-mingw32-clang++.exe'
if (-not (Test-Path -LiteralPath $CC)) { $CC = Join-Path $ToolchainBin 'clang.exe' }
if (-not (Test-Path -LiteralPath $CXX)) { $CXX = Join-Path $ToolchainBin 'clang++.exe' }
if (-not (Test-Path -LiteralPath $CC) -or -not (Test-Path -LiteralPath $CXX)) {
  Falhar "clang/clang++ não encontrados em $ToolchainBin."
}

# ---------------------------------------------------------------- gerados
if (Test-Path -LiteralPath $OBJ) { Remove-Item -Recurse -Force -LiteralPath $OBJ }
New-Item -ItemType Directory -Force -Path (Join-Path $OBJ 'gerado'), (Join-Path $OBJ 'o') | Out-Null

$curto = $WHISPER_COMMIT.Substring(0, 8)
$versaoH = @"
#pragma once

#define GGML_VERSION "1.0.0"
#define GGML_COMMIT  "$curto"
"@
[System.IO.File]::WriteAllText((Join-Path $OBJ 'gerado\ggml-version.h'), $versaoH, [System.Text.UTF8Encoding]::new($false))

# ---------------------------------------------------------------- lista de compilação
$G = Join-Path $FONTE 'ggml'
$C = Join-Path $G 'src\ggml-cpu'
$E = Join-Path $FONTE 'examples'

$comumArgs = @(
  '-O3', '-DNDEBUG', '-pthread', '-w',
  '-ffunction-sections', '-fdata-sections',
  '-D_CRT_SECURE_NO_WARNINGS', '-DWIN32_LEAN_AND_MEAN', '-DNOMINMAX',
  '-DGGML_SCHED_MAX_COPIES=4', '-DGGML_USE_CPU',
  "-I$G\include", "-I$G\src", "-I$OBJ\gerado",
  "-I$FONTE\include", "-I$FONTE\src", "-I$FONTE\examples"
)

$cpuArgs = @(
  "-I$C",
  '-msse4.2', '-mf16c', '-mfma', '-mbmi2', '-mavx', '-mavx2',
  '-DGGML_SSE42', '-DGGML_F16C', '-DGGML_FMA', '-DGGML_BMI2', '-DGGML_AVX', '-DGGML_AVX2',
  '-DGGML_USE_CPU_REPACK', '-DGGML_USE_LLAMAFILE'
)

$whisperArgs = @("-DWHISPER_VERSION=`"$WHISPER_VERSAO`"")

$unidades = [System.Collections.Generic.List[hashtable]]::new()
function Adicionar([string]$Tipo, [string[]]$Extras, [string[]]$Arquivos) {
  foreach ($arq in $Arquivos) {
    $rel = $arq.Substring($FONTE.Length + 1).Replace('\', '_')
    $unidades.Add(@{
      Tipo = $Tipo
      Extras = $Extras
      Fonte = $arq
      Rel = $arq.Substring($FONTE.Length + 1)
      Obj = (Join-Path $OBJ "o\$rel.o")
    })
  }
}

Adicionar 'c' @() @(
  "$G\src\ggml.c", "$G\src\ggml-alloc.c", "$G\src\ggml-quants.c"
)
Adicionar 'cxx' @() @(
  "$G\src\ggml.cpp", "$G\src\ggml-backend.cpp", "$G\src\ggml-backend-meta.cpp", "$G\src\ggml-opt.cpp",
  "$G\src\ggml-threading.cpp", "$G\src\gguf.cpp", "$G\src\ggml-backend-dl.cpp", "$G\src\ggml-backend-reg.cpp"
)
Adicionar 'c' $cpuArgs @(
  "$C\ggml-cpu.c", "$C\quants.c", "$C\arch\x86\quants.c"
)
Adicionar 'cxx' $cpuArgs @(
  "$C\ggml-cpu.cpp", "$C\repack.cpp", "$C\hbm.cpp", "$C\traits.cpp",
  "$C\amx\amx.cpp", "$C\amx\mmq.cpp", "$C\tiled\tiled.cpp", "$C\tiled\tiled-kernel.cpp",
  "$C\binary-ops.cpp", "$C\unary-ops.cpp", "$C\vec.cpp", "$C\ops.cpp",
  "$C\arch\x86\repack.cpp", "$C\llamafile\sgemm.cpp"
)
Adicionar 'cxx' $whisperArgs @(
  "$FONTE\src\whisper.cpp", "$FONTE\src\aneforge\whisper-aneforge.cpp"
)
Adicionar 'cxx' @() @(
  "$E\common.cpp", "$E\common-ggml.cpp", "$E\common-whisper.cpp", "$E\grammar-parser.cpp", "$E\cli\cli.cpp"
)

$nucleos = [Math]::Max(1, [Environment]::ProcessorCount)
Write-Host "Compilando $($unidades.Count) arquivos com até $nucleos processos..."

$pool = [RunspaceFactory]::CreateRunspacePool(1, $nucleos)
$pool.Open()
$tarefas = [System.Collections.Generic.List[hashtable]]::new()

foreach ($u in $unidades) {
  $ps = [PowerShell]::Create()
  $ps.RunspacePool = $pool
  [void]$ps.AddScript({
    param($u, $cc, $cxx, $comumArgs, $toolchainBin, $sysRoot)
    $exe = if ($u.Tipo -eq 'c') { $cc } else { $cxx }
    $std = if ($u.Tipo -eq 'c') { '-std=c11' } else { '-std=c++17' }
    $psi = [System.Diagnostics.ProcessStartInfo]::new()
    $psi.FileName = $exe
    $todos = @($std) + $comumArgs + $u.Extras + @('-c', $u.Fonte, '-o', $u.Obj)
    $psi.Arguments = ($todos | ForEach-Object {
      if ($_ -match '[\s"]') { '"' + ($_ -replace '"', '\"') + '"' } else { $_ }
    }) -join ' '
    $psi.UseShellExecute = $false
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.EnvironmentVariables['PATH'] = "$toolchainBin;$sysRoot\System32"
    $p = [System.Diagnostics.Process]::Start($psi)
    $out = $p.StandardOutput.ReadToEnd()
    $err = $p.StandardError.ReadToEnd()
    $p.WaitForExit()
    return @{ Rel = $u.Rel; Codigo = $p.ExitCode; Erro = ($out + $err) }
  }).AddArgument($u).AddArgument($CC).AddArgument($CXX).AddArgument($comumArgs).AddArgument($ToolchainBin).AddArgument($sysRoot)
  $tarefas.Add(@{ Ps = $ps; Handle = $ps.BeginInvoke() })
}

$falhas = 0
foreach ($t in $tarefas) {
  $res = $t.Ps.EndInvoke($t.Handle)[0]
  $t.Ps.Dispose()
  if ($res.Codigo -ne 0) {
    [Console]::Error.WriteLine("FALHOU: $($res.Rel)`n$($res.Erro)")
    $falhas++
  } else {
    Write-Host "  ok  $($res.Rel)"
  }
}
$pool.Close()
$pool.Dispose()

if ($falhas -gt 0) {
  Falhar "$falhas arquivo(s) não compilaram."
}

# ---------------------------------------------------------------- link estático
Write-Host 'Linkando whisper-cli.exe (-static)...'
$objs = Get-ChildItem -LiteralPath (Join-Path $OBJ 'o') -Filter '*.o' | ForEach-Object { $_.FullName }
$tmpBin = "$BIN.tmp.exe"
if (Test-Path -LiteralPath $tmpBin) { Remove-Item -Force -LiteralPath $tmpBin }

$envAnterior = $env:PATH
try {
  $env:PATH = "$ToolchainBin;$sysRoot\System32"
  & $CXX -static -pthread -O3 $objs -o $tmpBin '-Wl,--gc-sections' -s
  if ($LASTEXITCODE -ne 0) { Falhar "falha ao linkar whisper-cli.exe ($LASTEXITCODE)." }
} finally {
  $env:PATH = $envAnterior
}

Move-Item -Force -LiteralPath $tmpBin -Destination $BIN

# Confere execução com PATH vazio (zero DLLs externas).
$psiVer = [System.Diagnostics.ProcessStartInfo]::new()
$psiVer.FileName = $BIN
$psiVer.Arguments = '--version'
$psiVer.UseShellExecute = $false
$psiVer.RedirectStandardOutput = $true
$psiVer.RedirectStandardError = $true
$psiVer.EnvironmentVariables['PATH'] = ''
$pVer = [System.Diagnostics.Process]::Start($psiVer)
$verOut = $pVer.StandardOutput.ReadToEnd() + $pVer.StandardError.ReadToEnd()
$pVer.WaitForExit()
if ($pVer.ExitCode -ne 0 -or $verOut -notmatch "version:\s*$([Regex]::Escape($WHISPER_VERSAO))") {
  Falhar "whisper-cli.exe não respondeu a versão esperada ($WHISPER_VERSAO): $verOut"
}

$shaBin = (Get-FileHash -Algorithm SHA256 -LiteralPath $BIN).Hash.ToLowerInvariant()
$tamMb = [Math]::Round((Get-Item -LiteralPath $BIN).Length / 1MB, 2)
Write-Host ""
Write-Host "Pronto: $BIN ($tamMb MB)"
Write-Host "  whisper.cpp $WHISPER_TAG ($WHISPER_COMMIT)"
Write-Host "  sha256 $shaBin"

$objdump = Join-Path $ToolchainBin 'llvm-objdump.exe'
if (Test-Path -LiteralPath $objdump) {
  Write-Host '  DLLs importadas:'
  & $objdump -p $BIN | Select-String 'DLL Name:' | ForEach-Object { Write-Host "   $($_.Line.Trim())" }
}
