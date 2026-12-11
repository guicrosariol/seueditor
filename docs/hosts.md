# Hosts: onde ficam skills e subagentes (T20)

Confirmação, nas documentações oficiais, dos caminhos **globais** (do usuário) de skills e subagentes de cada host da D3, e do formato dos subagentes. Páginas lidas em **2026-12-05**. O `pacote/instalar.sh` e o adaptador `pacote/instalador/agentes.ts` seguem esta tabela; se um host mudar de caminho, atualize os dois e esta página.

## Resumo

| Host | Skills (global) | Subagentes (global) | Formato do subagente |
| --- | --- | --- | --- |
| Claude Code / app desktop, aba Code | `~/.claude/skills/<nome>/SKILL.md` | `~/.claude/agents/<nome>.md` | Markdown + frontmatter YAML (`name`, `description`, `model`...) |
| OpenAI Codex | `~/.agents/skills/<nome>/SKILL.md` | `~/.codex/agents/<nome>.toml` (`$CODEX_HOME/agents`) | TOML (`name`, `description`, `developer_instructions`...) |
| Google Antigravity | `~/.gemini/config/skills/<nome>/SKILL.md` | `~/.gemini/config/agents/<nome>/agent.md` | Markdown + frontmatter YAML (`name`, `description`, `model`...) |

**Atenção:** o escopo do ticket supunha `~/.codex/skills` e `~/.gemini/antigravity/skills`. As docs atuais dizem outra coisa (veja abaixo). O instalador usa os caminhos atuais.

## Claude Code (e o app desktop, aba Code)

- **Skills:** confirmado. <https://code.claude.com/docs/en/skills>, tabela de locais: "Personal | `~/.claude/skills/<skill-name>/SKILL.md` | All your projects". Todos os campos do frontmatter são opcionais; `description` é o recomendado.
- **Subagentes:** confirmado. <https://code.claude.com/docs/en/sub-agents>: "User subagents (`~/.claude/agents/`) are personal subagents available in all your projects." Formato: frontmatter YAML seguido do prompt em Markdown; "Only `name` and `description` are required." Campos opcionais usados: `model` (`inherit`, `haiku`, `sonnet`, `opus`...). `tools` omitido = herda todas as ferramentas.
- **Não confirmado:** que o app desktop (aba Code) lê exatamente as mesmas pastas do CLI. A página trata o Claude Code como um só produto e o app desktop roda o Claude Code; o T23 confirma numa conta limpa.

## OpenAI Codex

- **Skills:** confirmado, **com caminho diferente do previsto.** <https://learn.chatgpt.com/docs/build-skills> (para onde `developers.openai.com/codex/skills` redireciona), seção "Where Codex loads local skills": escopo `USER` em `$HOME/.agents/skills`. A página não menciona `~/.codex/skills`. Frontmatter: "The `SKILL.md` file must include `name` and `description`."
- **Subagentes:** confirmado. <https://learn.chatgpt.com/docs/agent-configuration/subagents> (redirecionada de `developers.openai.com/codex/subagents`): "add standalone TOML files under `~/.codex/agents/` for personal agents". Campos obrigatórios: `name`, `description` e `developer_instructions`. Opcionais usados: `model_reasoning_effort`. Exemplo da página: `name = "pr_explorer"`.
- **Não confirmado:**
  - se `$CODEX_HOME` muda a pasta de agentes (o instalador assume `$CODEX_HOME/agents` quando a variável existe, como no resto da config do Codex);
  - se o app desktop do Codex lê `~/.codex/agents` (um tópico do fórum da comunidade pergunta isso, sem resposta oficial);
  - se o `name` com hífen (`seueditor-qa`) é aceito: os exemplos oficiais usam sublinhado. Validar no T25.

## Google Antigravity

- **Skills:** confirmado, **com caminho diferente do previsto.** <https://antigravity.google/docs/skills.md>: o global, para o app e o CLI, é `~/.gemini/config/skills/<skill-folder>/`. Sobre o caminho antigo, a página diz: "legacy `~/.gemini/antigravity/skills/` is also supported". `description` é obrigatório; `name` é opcional e o padrão é o nome da pasta.
- **Subagentes:** confirmado. <https://antigravity.google/docs/subagents.md>: global em `~/.gemini/config/agents/<name>.md` ou `.../agents/<name>/agent.md`. A página do comando `/agents` do CLI (<https://antigravity.google/docs/cli/commands/agents>) só mostra "Global: ~/.gemini/config/agents/{agent_name}/agent.md". Por isso o instalador usa a forma de pasta (`<nome>/agent.md`), aceita pelas duas páginas. Frontmatter: `name` e `description` obrigatórios; opcionais `tools`, `mainAgent`, `subagent`, `model` (`inherit`, `flash` ou `pro`), `commandExecutionPolicy`, `skills` etc. A página avisa que um nome de ferramenta errado pode travar o subagente, então o adaptador não declara `tools`.
- **Não confirmado:** o Codelab antigo (<https://codelabs.developers.google.com/getting-started-with-antigravity-skills>) ainda cita `~/.gemini/antigravity/skills/`. Se o app instalado do usuário for anterior à pasta `config/`, as skills podem não aparecer. Validar no T25. Se acontecer, a correção é copiar também para a pasta antiga.

## Detecção (o instalador só olha se o caminho existe; não executa nada nem consulta o PATH)

Um host conta como instalado se **qualquer** marcador existir. `$APLICATIVOS` é `/Applications`, ou `SEUEDITOR_APLICATIVOS` nos testes.

| Host | Marcadores |
| --- | --- |
| Claude | `$APLICATIVOS/Claude.app` (bundle `com.anthropic.claudefordesktop`), `~/Applications/Claude.app`, a pasta `~/.claude`, o binário `~/.local/bin/claude` (instalador nativo do CLI) |
| Codex | `$APLICATIVOS/Codex.app`, `~/Applications/Codex.app`, a pasta `~/.codex` (ou `$CODEX_HOME`) |
| Antigravity | `$APLICATIVOS/Antigravity.app` (bundle `com.google.antigravity`), `~/Applications/Antigravity.app`, `~/.gemini/antigravity`, `~/.gemini/antigravity-cli` |

Não usamos `~/.gemini` sozinho como marcador, porque o Gemini CLI também cria essa pasta. A opção `--host <id>` força a instalação num host que não foi detectado.

### Windows

`pacote/instalar.cmd` chama o instalador PowerShell 5.1 (`instalar.ps1`). `bash instalar.sh` no Git Bash delega para o mesmo instalador. Os destinos globais da tabela acima são relativos a `%USERPROFILE%`; agentes do Codex respeitam `CODEX_HOME`. A presença dos arquivos instalados não comprova que o aplicativo recarregou as skills: o smoke nos três hosts continua obrigatório.

O instalador verifica estes marcadores locais, sem executar programas do PATH:

| Host | Marcadores Windows |
| --- | --- |
| Claude | `%LOCALAPPDATA%\AnthropicClaude`, `%LOCALAPPDATA%\Programs\Claude`, `%LOCALAPPDATA%\Packages\Claude_*`, `%APPDATA%\Claude`, `%APPDATA%\npm\claude.cmd`, `%USERPROFILE%\.claude`, `%USERPROFILE%\.local\bin\claude.exe` |
| Codex | `%LOCALAPPDATA%\Programs\Codex`, `%LOCALAPPDATA%\Packages\OpenAI.Codex*`, `%APPDATA%\Codex`, `%APPDATA%\npm\codex.cmd`, `%USERPROFILE%\.codex` (ou `CODEX_HOME`) |
| Antigravity | `%LOCALAPPDATA%\Programs\Antigravity IDE`, `%LOCALAPPDATA%\Programs\Antigravity`, `%LOCALAPPDATA%\antigravity`, `%APPDATA%\Antigravity`, `%APPDATA%\Antigravity IDE`, `%USERPROFILE%\.gemini\antigravity`, `%USERPROFILE%\.gemini\antigravity-cli` |

`SEUEDITOR_APLICATIVOS` isola a detecção de aplicativos nos testes; `USERPROFILE`, `HOME`, `APPDATA`, `LOCALAPPDATA` e `CODEX_HOME` também devem apontar para diretórios de teste. O motor fica em `%USERPROFILE%\Documents\Seu Editor\.motor` por padrão. Os lançadores são `.motor\bin\seueditor.cmd` (PowerShell/CMD) e `.motor/bin/seueditor` (Git Bash). No PowerShell use `& $CLI <comando> --json`.

**Não confirmado:** o nome do bundle do app do Codex no macOS. Ele não estava instalado na máquina de desenvolvimento, e a pasta `~/.codex` cobre o caso.

## Definição neutra dos subagentes (`pacote/agentes/<nome>.md`)

```markdown
---
name: seueditor-qa          # obrigatório; minúsculas, dígitos e hífens; igual ao nome do arquivo
description: Quando usar.   # obrigatório; uma linha
modelo: herdar              # opcional: herdar (padrão) | rapido | forte
---
Instruções do subagente em PT-BR.
```

| Neutro | Claude (`model`) | Codex | Antigravity (`model`) |
| --- | --- | --- | --- |
| `herdar` | `inherit` | (nenhum campo) | `inherit` |
| `rapido` | `haiku` | `model_reasoning_effort = "low"` | `flash` |
| `forte` | `opus` | `model_reasoning_effort = "high"` | `pro` |

As ferramentas não são declaradas: o subagente herda as do host. No Antigravity, o adaptador grava `mainAgent: false` e `subagent: true`.

## Frontmatter das skills (T21)

As skills do pacote usam só `name` e `description`, numa linha cada, o mínimo comum aos três hosts:

- **Codex** segue o padrão Agent Skills (<https://agentskills.io/specification>, lido em 2026-12-05): `name` com 1–64 caracteres, só `a-z`, `0-9` e hífen, sem hífen no começo, no fim ou duplicado, e **igual ao nome da pasta**; `description` com 1–1024 caracteres. Hífen é aceito em skill, então `seueditor-instalar` fica como está. A página do Codex não diz se ele rejeita algo fora disso; a dúvida do hífen continua só para os **subagentes** TOML (ver acima, T25).
- **Claude**: `name` sem "claude"/"anthropic"; `description` sem tags XML.
- **Antigravity**: `description` obrigatório; `name` opcional (padrão: a pasta).

O teste `testes/instalar-skill.test.ts` confere essas regras e que todo `"$CLI" <comando> --opção` citado na skill existe na CLI.
