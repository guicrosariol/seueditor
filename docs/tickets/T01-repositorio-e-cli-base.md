# T01 — Repositório e CLI base

**Fase:** 0 · Fundação · **Depende de:** — · **Destrava:** todos · **Decisões:** D9, D10

## Objetivo
Deixar o repositório pronto para receber código: estrutura, CLI `seueditor` vazia e testes rodando.

## Escopo
- `package.json` com `"type": "module"` e Node 22 fixado em `engines`. `tsconfig.json` só para type-check (`noEmit`), porque a execução usa o type stripping nativo.
- Estrutura `pacote/` (`skills/`, `scripts/`, `estilos/`, `motion/`, `som/`, `instalador/`), `ferramentas/` e `testes/`.
- Entrada da CLI `pacote/scripts/seueditor.ts` com subcomandos registráveis. Toda saída em `--json`, com envelope padrão `{ ok, dados, erros, avisos }` e códigos de saída consistentes.
- Módulo `motor.ts`, que resolve os binários **sempre** a partir de `Documentos/Seu Editor/.motor/runtime/`. A variável `SEUEDITOR_MOTOR` sobrescreve o caminho em dev e testes.
- Testes com `node:test`, mais `npm test` e `npm run typecheck`.

## Critérios de aceite
- [ ] `node pacote/scripts/seueditor.ts --help` lista os subcomandos.
- [ ] `npm test` e `npm run typecheck` passam.
- [ ] Um subcomando de exemplo (`seueditor versao --json`) devolve o envelope padrão.
- [ ] O `motor.ts` falha com mensagem clara em PT-BR quando um binário não existe.
