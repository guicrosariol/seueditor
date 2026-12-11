# Seu Editor: instruções para o agente

Você é um agente (Claude, Codex ou Antigravity) e o usuário pediu para **instalar** ou **atualizar** o Seu Editor a partir desta pasta. Siga estes passos, nesta ordem, sem pular nenhum.

## Instalar ou atualizar ("instale isso", "atualize")

O mesmo comando faz as duas coisas. A atualização preserva os dados do usuário (`perfil.md`, `aprendizado.md`, `estilos/`, `recebidos/`, `projetos/` e `prontos/`).

1. Rode, a partir **desta pasta** (a que contém este arquivo):

   No macOS (Apple Silicon) ou no Git Bash do Windows:

   ```sh
   bash instalar.sh
   ```

   No Windows (PowerShell ou CMD):

   ```powershell
   .\instalar.cmd
   ```

   Use Windows 10 (1809+) ou Windows 11 de 64 bits, em uma conta normal, sem “Executar como administrador”. Não use winget, Chocolatey ou Scoop. O pacote Windows usa executáveis x64; o transcritor exige uma CPU com AVX2.

   - Não use `sudo`, não instale Homebrew e não instale nada à parte. O script cuida de tudo e pode levar alguns minutos na primeira vez, porque baixa o motor (cerca de 1,2 GB).
   - Se o seu ambiente limitar o tempo dos comandos, rode-o em segundo plano e acompanhe a saída até aparecer a linha `RESULTADO:`.
   - Se o seu ambiente pedir permissão para rede ou para escrever fora da pasta, peça ao usuário: o script escreve em `~/Documents/Seu Editor/` e nas pastas de skills dos apps (`~/.claude`, `~/.agents`, `~/.codex` e `~/.gemini`).
2. Leia o **RESUMO** no fim da saída e aja conforme a linha `RESULTADO:`:

   | Código de saída | `RESULTADO:` | O que fazer |
   | --- | --- | --- |
   | 0 | `OK` | Use a skill **`seueditor-instalar`**. |
   | 3 | `PACOTE INSTALADO, RUNTIME INCOMPLETO` | Use a skill **`seueditor-instalar`**, que retoma o download e explica o problema ao usuário. |
   | 4 | `NENHUM HOST ENCONTRADO` | Rode de novo com `--host claude`, `--host codex` ou `--host antigravity`, conforme o app em que você está. |
   | 1 | `ERRO` | Leia a linha `ERRO:` e a linha `O que fazer:`, explique ao usuário em linguagem simples e rode de novo depois de resolver. A instalação anterior, se havia, continua intacta. |

3. Se a skill `seueditor-instalar` não aparecer para você, diga ao usuário para **fechar e abrir o app de novo** (ou abrir uma conversa nova) e, depois, peça para usar a skill.

## Regras

- Não edite nem apague nada em `~/Documents/Seu Editor/` por conta própria: lá ficam os vídeos e a marca do usuário.
- Não mova os arquivos desta pasta antes de rodar o script.
- Fale com o usuário em português, sem jargão técnico.
