@echo off
rem Instalador do Seu Editor para Windows: chama o instalar.ps1 (Windows PowerShell 5.1)
rem sem exigir mudança na ExecutionPolicy da máquina. Mesmas opções do instalar.ps1.
setlocal
"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "%~dp0instalar.ps1" %*
exit /b %ERRORLEVEL%
