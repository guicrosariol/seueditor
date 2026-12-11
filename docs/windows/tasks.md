# Instalador Windows — retomada

Origem: plano `plano-instalador-windows.md` do chat Antigravity `640840ed-f637-4f59-ade2-a8abc5591350`. Retomada em 2026-12-09 (America/Sao_Paulo).

## Escopo e decisões

Concluir o suporte Windows x64 existente, preservando o runtime autocontido e os dados do usuário (D3, D4, D6–D10). Os arquivos modificados pela sessão anterior são a base desta implementação. O plano amplia D5/D24 para Windows; a entrega comercial continua condicionada à validação real abaixo.

- Caminho padrão: `%USERPROFILE%\Documents\Seu Editor`, sem consultar o redirecionamento do OneDrive. `SEUEDITOR_PASTA` permite escolher outro local.
- CPU x64 com AVX2 para o whisper estático; não prometer suporte a toda CPU x64 nem a Windows ARM64 sem teste.
- Distribuição universal e variantes por plataforma; não gerar pacote sem os binários e o acervo obrigatório.
- Nenhum teste instala skills nos hosts reais. Em 2026-12-10, o usuário autorizou subir o código e o ZIP em um PR; a preparação usa a branch `codex/windows-installer`, com base `v1`, sem merge automático.

## Tarefas e critérios

- [x] W01: conferir os ajustes existentes de caminhos Windows e ambiente sem PATH em `pacote/scripts/motor.ts`, junctions no QA e encerramento de prévias; validar `motor.test.ts` e `runtime.test.ts`.
- [x] W02: executável existente `ferramentas/saida/whisper-cli.exe` validado por versão e, em 2026-12-10, por transcrição de fala real PT-BR do corpus (24 palavras em 8 s). Quatro palavras retornaram duração zero, comportamento já previsto no pipeline; qualidade editorial não foi aprovada por revisão humana.
- [x] W03: auditado `pacote/instalador/runtime.ps1`; idempotência real e cinco testes HTTP locais aprovados, incluindo retomada com hash fixado, sem rede externa nos testes.
- [x] W04: concluídos `pacote/instalar.ps1`, `instalar.cmd`, delegação de `instalar.sh`; oito testes de detecção, preservação, recuperação, trava e CLI aprovados em ambiente isolado. Smoke Git Bash real de `--ajuda` aprovado.
- [x] W05: atualizados `LEIA-ME-AGENTE.md`, skills e `docs/hosts.md`; testes de instruções/perfil/prévia aprovados e autoteste completo 12/12 após restaurar o acervo pelo pull.
- [ ] W06: ZIP Windows real gerado, PE x64 e reprodutibilidade aprovados. Instalação em perfil isolado com downloads reais e retomada após correção aprovada, motor 8/8 e autoteste 12/12. Restam smoke nos três aplicativos reais, conta Windows separada e transcritor macOS para universal.

## Verificação

Executar `npm run typecheck`, `npm test`, verificação real do motor e `autoteste` em pastas isoladas. Registrar falhas de implementação separadamente de ativos ausentes e testes exclusivos do macOS. Não considerar testes de fixtures como prova de instalação limpa ou de reconhecimento das skills pelos apps.

## Resultado da retomada

### Preparação do pull request — 2026-12-10

- Preservado o empacotamento macOS legado: sem `--plataforma`, gera `seueditor-<versao>.zip` só com o transcritor macOS. Windows e universal são opções explícitas. Teste de regressão falhou antes da correção e passou depois, sem exigir executáveis ou scripts Windows no pacote legado.
- Auditoria macOS: `runtime.sh` tem o mesmo hash de conteúdo do HEAD (`de5b9890ff2eff34dc38e74d846e34edb5f80aec`), os caminhos Darwin e o encerramento POSIX foram preservados. `bash -n` passou nos dois scripts. A entrada Git Bash foi testada com PATH vazio. Não houve execução nativa em Mac nesta máquina.
- Garantido CRLF no conteúdo `.cmd` do ZIP independentemente das quebras de linha do checkout, evitando avisos do CMD com fontes LF. Teste de regressão cobre ZIP reprodutível com origens LF/CRLF e extração do conteúdo CRLF por `tar`.
- ZIP a subir: `dist/seueditor-0.1.1-windows.zip`, 83.650.048 bytes, 458 arquivos, reproduzido duas vezes. SHA-256 `735d87edd583d1f091c710877781fb065493d1cb038ca3bd1b24da1218dbe54e`. O arquivo anterior `c52abd…` corresponde às evidências históricas abaixo.
- Validação final do PR: **91 testes aprovados**, nenhuma falha e um ignorado por plataforma; typecheck e `git diff --check` aprovados. Logs em `testes/saidas/windows-pr-verificacao-final.log`. São verificações dos componentes alterados, não declaração de que a suíte geral inteira está verde.
- Reinstalação integral do artefato `735d87…` em outro perfil vazio, sem reaproveitar runtime/cache: **instalação em 138,3 s, CLI aprovada, motor 8/8, runtime idempotente e autoteste 12/12 em 75,9 s**, sem erros no wrapper CMD. Skills conferidas nos três perfis isolados. Evidência em `testes/saidas/windows-reinstalacao/do-zero-cU45Tl/resultado.json` e logs adjacentes. Nenhuma configuração real dos hosts foi alterada.

### Reinstalação integral do ZIP final — 2026-12-10, 18h09 (America/Sao_Paulo)

- Repetida a instalação do ZIP final `c52abd090b17a626e5220bd9e1fc907f1d454a22af55f4e18539661867a87400` em **outro perfil isolado vazio**, sem runtime ou cache preexistentes e sem retomada. Extração nova do ZIP, entrada por `instalar.cmd`, Windows PowerShell 5.1, PATH vazio e pasta com espaços/acentos.
- Downloads reais e fontes concluídos na primeira execução: **`RESULTADO: OK` em 101 s**, runtime e fontes registrados como `completo`, `modo: instalacao`, sem versão anterior. Nenhuma correção adicional foi necessária.
- CLI aprovada, motor **8/8** e repetição do runtime aprovada em 2,2 s, sem baixar novamente os sete componentes.
- Skills dos três hosts conferidas byte a byte com o ZIP; subagentes gerados para Claude, Codex e Antigravity nas pastas de teste. Os hosts foram selecionados com `--host`, portanto não se testou a detecção real dos apps nem seu carregamento das skills.
- **Autoteste 12/12 aprovado em 72 s**, incluindo mixagem, render, conferência do MP4 e QA. Fluxo inteiro: aproximadamente 3 min.
- Evidências: `testes/saidas/windows-reinstalacao/do-zero-Obf3VX/resultado.json`, `instalacao.stdout.log`, `motor.stdout.log`, `runtime-idempotente.stdout.log` e `autoteste.stdout.log`. Resumo da execução mais recente em `testes/saidas/windows-reinstalacao/atual.json`.
- Esta rodada resolve a pendência de repetir o ZIP final integralmente do zero. Continua sendo um perfil isolado **na conta Windows atual**, não uma conta separada do sistema. Nenhuma configuração real dos hosts foi alterada.

### Continuação — 2026-12-10

- Pull `--ff-only` de `origin/v1`: `23179a9` → `f838124` (inclui acervo, modelos e vídeo WhatsApp do corpus). Alterações locais reaplicadas sem conflitos; stash `codex-installer-before-pull-2026-12-10` mantido como segurança.
- Acervo restaurado pelo Git e validado pela CLI: **15 faixas + 104 SFX**, sem problemas de catálogo. A ausência de áudio descrita abaixo pertence à primeira rodada e foi resolvida.
- Após reaplicar o stash, normalizados novamente `instalar.sh`, `runtime.sh` e os dois `SKILL.md` para LF; scripts PowerShell continuam com BOM UTF-8. Atributos Git conservam os formatos nos próximos checkouts.
- Autoteste completo no motor de desenvolvimento: **12/12 aprovado**, em 282 s, com mixagem, render, conferência MP4 e QA. Evidência em `testes/saidas/windows-pos-pull-autoteste.log`.
- ZIP Windows **final após correção de cache longo**: `dist/seueditor-0.1.1-windows.zip`, 83.650.040 bytes (79,8 MiB), 458 arquivos. Duas gerações idênticas; SHA-256 `c52abd090b17a626e5220bd9e1fc907f1d454a22af55f4e18539661867a87400`.
- Instalação iniciada com perfil vazio e downloads reais: reproduziu falha da limpeza de `npm-cache` >260 caracteres no PowerShell 5.1. Corrigida apenas essa limpeza usando Node portátil, com validação do alvo e aviso em caso de falha opcional. A instalação do ZIP corrigido foi retomada no mesmo perfil com os downloads preservados: **resultado 0, CLI aprovada, motor 8/8 e autoteste 12/12 em 113,9 s**. O runtime ocupa 1.468.094.377 bytes. Logs e resumo: `testes/saidas/w06-real/smoke-clean-current.json` e `conta-limpa-l9AaRp/`.
- Conferidos os hashes do `runtime.ps1` fonte, extraído e instalado: idênticos (`227b81d0…4fb7c7`). Nenhuma configuração real dos hosts foi alterada.
- Regressão durável `testes/runtime-windows-cache.test.ts`: 3/3, cobrindo caminho >300 caracteres, recusa de alvo externo e falha opcional. Rodada específica pós-pull: 86 aprovados, 0 falhas e 1 ignorado; somada à regressão de cache, **89 aprovados**. Logs: `testes/saidas/windows-pos-pull-especificos.log`. Typecheck e `git diff --check` aprovados.
- Suíte geral executada após o pull: 1.230 testes, 1.197 aprovados, 20 falhas, 4 cancelados e 9 ignorados. Inclui expectativas POSIX, fixtures macOS, diferença visual e falhas de CRLF/concorrência; normalização e suítes específicas foram verificadas depois. Log integral: `testes/saidas/windows-pos-pull-suite.log`. Não declarada verde.
- Limites: o perfil de teste é isolado na conta atual, não uma conta Windows separada. O teste começou vazio e foi retomado após o conserto, não foi repetido integralmente do zero com a versão final. Um smoke adicional com cópia de runtime para outro perfil abortou na cópia do harness e não conta como evidência de instalação. O reconhecimento das skills nos aplicativos reais continua pendente.

### Primeira rodada — 2026-12-09

- Typecheck e `git diff --check`: aprovados.
- Motor: 8/8; runtime idempotente: sete etapas sem baixar novamente.
- Testes finais de motor, runtime, HTTP, ZIP e skill de edição: 50 aprovados, 2 ignorados por condições anteriores (checagem shell Unix e acervo ausente).
- Skill de instalação, perfil e prévia de marca: 12 aprovados (seleção sem o autoteste bloqueado pelo acervo).
- Instalador Windows: 8 aprovados. Total específico: 70 aprovados.
- Autoteste: primeiras 8 etapas aprovadas, mixagem bloqueada pelos 119 arquivos de áudio ausentes. Render independente gerou MP4 vertical; não cumpre áudio final sem mixagem.
- A suíte completa foi executada e não ficou verde. Além dos ativos ausentes, há fixtures POSIX e o filtro FFmpeg com caminho Windows em `ferramentas/referencia.ts:278`; este último é uma pendência da ferramenta de análise de referências, fora do instalador distribuído. Não foram enfraquecidas as expectativas desses testes para ocultar falhas.
- Corrigida incompatibilidade extra descoberta no autoteste: extração de nomes de fontes em `pacote/scripts/montagem.ts` e `ferramentas/vitrine/montagem.ts` agora usa `basename`.
- Sem commits, push ou alteração de configurações reais dos hosts.
