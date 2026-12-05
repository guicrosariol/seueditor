# Seu Editor — guia para agentes

Editor de vídeo operado por agente, vendido como um ZIP de skills para criadores brasileiros. Roda no Claude (app desktop, aba Code), no OpenAI Codex e no Google Antigravity.

## Leia antes de mexer
- `docs/decisoes.md`: decisões da v1. **Prevalece** sobre o planejamento.
- `docs/planejamento.md`: visão, fluxo e arquitetura em 4 camadas.
- `docs/tickets/STATUS.md`: o que está feito e o que vem a seguir. `docs/tickets/Txx-*.md` traz o escopo e os critérios de aceite de cada ticket.

## Regras do código
- TypeScript **sem build**, executado pelo type stripping nativo do Node 22. Use só a sintaxe que pode ser removida (nada de `enum`, `namespace` ou parameter properties). Imports com extensão `.ts`.
- Tudo em `pacote/` vai para o ZIP do usuário. Ferramentas internas ficam em `ferramentas/` e testes em `testes/`.
- A CLI é `pacote/scripts/seueditor.ts`. Todo subcomando aceita `--json` e devolve o envelope `{ ok, dados, erros, avisos }`.
- Binários (node, ffmpeg, ffprobe, whisper-cli, Chrome) são **sempre** resolvidos pelo `motor.ts` a partir de `.motor/runtime`, nunca pelo PATH. Em desenvolvimento, use `SEUEDITOR_MOTOR`.
- Skills portáveis: `SKILL.md` + `references/` + chamadas à CLI. Sem hooks e sem recursos exclusivos de um host. Subagentes só como otimização opcional.
- Mensagens ao usuário final, skills e documentação em PT-BR. Nomes de código podem ser em português, desde que de forma consistente.
- Testes com `node:test`. Rode `npm test` e `npm run typecheck` antes de dar um ticket como feito.

## Corpus
`testes/corpus/` tem vídeos brutos reais (fora do git). Veja o `LEIAME.md` da pasta: os vídeos do iPhone são HDR e VFR, e o do WhatsApp tem baixa resolução.
