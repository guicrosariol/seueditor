# T20 — Instalador multi-host (`LEIA-ME-AGENTE.md` + `instalar.sh`)

**Fase:** 5 · Skills · **Depende de:** T01, T04 · **Destrava:** T21, T22, T23, T25 · **Decisões:** D3, D4, D6, D8

## Objetivo
Resolver o "ovo e galinha": o ZIP se instala sozinho a partir de um pedido em linguagem natural.

## Escopo
- **Confirmar nas documentações oficiais** os caminhos atuais de skills e subagentes de cada host: Claude (`~/.claude/skills`, `~/.claude/agents`), Codex (`~/.codex/skills`, `~/.codex/agents` em TOML) e Antigravity (pasta global de skills e agents). Registrar a confirmação em `docs/hosts.md`.
- `LEIA-ME-AGENTE.md` na raiz do ZIP: instruções curtas e inequívocas para qualquer agente ("rode `instalar.sh`, depois use a skill `seueditor-instalar`").
- `instalar.sh`: detecta **todos** os hosts instalados, copia as skills para cada um, gera os subagentes no formato de cada host (adaptador), cria `Documentos/Seu Editor/` e o `.motor/`, e copia scripts, estilos-base, motion e som.
- Modo atualização: substitui só o `.motor/` e as skills, preserva os dados do usuário (D8) e registra a versão instalada.

## Critérios de aceite
- [ ] Numa conta limpa com os 3 hosts, as skills aparecem nos 3.
- [ ] Atualizar de uma versão para outra mantém `perfil.md`, `aprendizado.md`, `estilos/` personalizados e os projetos intactos (teste automatizado com uma pasta de usuário simulada).
