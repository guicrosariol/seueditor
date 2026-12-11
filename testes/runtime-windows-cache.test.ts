// Regressão de MAX_PATH no PowerShell 5.1: executa as funções reais do runtime,
// extraídas por AST, sem rodar downloads nem instalações de skills.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { after, before, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { gerarPeStub } from './pe-stub.ts';

const RAIZ = fileURLToPath(new URL('..', import.meta.url));
const PS = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');

// Só define as funções do arquivo de produção; o restante do runtime não roda.
const HARNESS = String.raw`param([string]$Fonte, [string]$Motor, [string]$NodeExe, [string]$Alvo)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false)
$tokens = $null
$errors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($Fonte, [ref]$tokens, [ref]$errors)
if ($errors) { throw $errors[0] }
foreach ($nome in @('Msg', 'Erro', 'Falhar', 'ConferirAlvoInterno', 'ExecutarSemPath', 'LimparCacheNpm')) {
  $funcao = $ast.FindAll({ param($n) $n -is [System.Management.Automation.Language.FunctionDefinitionAst] }, $true) | Where-Object { $_.Name -eq $nome } | Select-Object -First 1
  if (-not $funcao) { throw "Funcao ausente: $nome" }
  . ([scriptblock]::Create($funcao.Extent.Text))
}
$MOTOR = [System.IO.Path]::GetFullPath($Motor)
$RUNTIME = Join-Path $MOTOR 'runtime'
$BAIXANDO = Join-Path $MOTOR '.baixando'
$NODE_BIN = $NodeExe
LimparCacheNpm $Alvo
`;

describe('runtime.ps1: limpeza do cache npm em caminhos longos', { skip: process.platform !== 'win32' }, () => {
  let base: string;
  let motor: string;
  let node: string;
  let harness: string;
  before(() => {
    const saidas = join(RAIZ, 'testes', 'saidas', 'w03-cache');
    mkdirSync(saidas, { recursive: true });
    base = mkdtempSync(join(saidas, 'execucao-'));
    motor = join(base, 'usuário com espaços', 'Documents', 'Seu Editor', '.motor');
    node = join(motor, 'runtime', 'node', 'node.exe');
    mkdirSync(dirname(node), { recursive: true });
    // Node real e autocontido da suíte: nunca usa PATH ou depende do motor dev.
    copyFileSync(process.execPath, node);
    harness = join(base, 'cache.ps1');
    writeFileSync(harness, '\uFEFF' + HARNESS);
  });
  after(() => { if (base) rmSync(base, { recursive: true, force: true, maxRetries: 3 }); });

  function limpar(alvo: string, executavel = node) {
    return spawnSync(PS, [
      '-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', harness,
      '-Fonte', join(RAIZ, 'pacote', 'instalador', 'runtime.ps1'),
      '-Motor', motor, '-NodeExe', executavel, '-Alvo', alvo,
    ], { encoding: 'utf8', windowsHide: true, timeout: 30_000 });
  }

  it('remove cache real com caminho maior que 300 caracteres usando Node portátil', () => {
    const cache = join(motor, '.baixando', 'npm-cache');
    const arquivo = join(cache, '_cacache', 'content-v2', 'sha512', '00', 'aa', 'x'.repeat(100), 'y'.repeat(100));
    assert.ok(arquivo.length > 300, `caminho de apenas ${arquivo.length} caracteres`);
    mkdirSync(dirname(arquivo), { recursive: true });
    writeFileSync(arquivo, 'regressão de caminho longo');
    assert.equal(readFileSync(arquivo, 'utf8'), 'regressão de caminho longo');
    const r = limpar(cache);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.doesNotMatch(r.stdout, /AVISO/);
    assert.equal(existsSync(cache), false, 'cache ficou no disco');
    assert.ok(existsSync(node), 'a limpeza atingiu o runtime');
  });

  it('recusa um alvo fora das pastas permitidas e preserva seu conteúdo', () => {
    const fora = join(base, 'dados preservados');
    mkdirSync(fora, { recursive: true });
    const arquivo = join(fora, 'perfil.md');
    writeFileSync(arquivo, 'dados que devem permanecer');
    const r = limpar(fora);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /operação fora das pastas internas do motor/);
    assert.equal(readFileSync(arquivo, 'utf8'), 'dados que devem permanecer');
  });

  it('falha da limpeza opcional gera aviso e permite continuar a instalação', () => {
    const cache = join(motor, '.baixando', 'npm-cache');
    mkdirSync(cache, { recursive: true });
    writeFileSync(join(cache, 'arquivo'), 'cache preservado para próxima tentativa');
    const falha = join(base, 'node-falha.exe');
    writeFileSync(falha, gerarPeStub('', 1));
    const r = limpar(cache, falha);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /AVISO: o cache temporário do npm não pôde ser limpo; a instalação continua/);
    assert.ok(existsSync(join(cache, 'arquivo')));
  });
});
