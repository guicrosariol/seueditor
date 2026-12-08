# V31 — Bateria dos 10 estilos novos

**Fase:** E · Estilos de nicho · **Depende de:** V20–V30 · **Decisões:** DV2 (ampliada no V20)

## Objetivo
Provar que os 14 estilos convivem: são reconhecíveis entre si, o agente escolhe bem e nenhum dos 4 de antes regrediu.

## Escopo
- **Teste do quadro parado:** uma folha com 1 quadro-chave de cada um dos 14 estilos **sem a pessoa** (só a cena gráfica mais típica). Um avaliador (o dono e mais uma pessoa) acerta qual é qual olhando a lista de nomes. Meta: 14 de 14.
- **Teste do mesmo trecho:** o caso 1 (15 s) nos 14 estilos (vitrine do V20, item 8), em `testes/saidas/v31/mesmo-trecho/`.
- **Teste de escolha:** 14 roteiros-exemplo (um por estilo, mais 4 ambíguos) passados ao agente pelo fluxo normal; o estilo sugerido bate com o esperado em pelo menos 12 de 14 e a sugestão dos ambíguos tem um motivo razoável.
- **Teste de regressão:** os 4 vídeos do V13 renderizados de novo com os estilos antigos: mesmos quadros (hash) ou diferença só onde um bloco ganhou opção nova desligada.
- **Teste de regras de nicho:** os 6 estilos regulados com um roteiro "errado" cada: os avisos certos, nos tempos certos, sem falso positivo nos roteiros corretos.
- **Custo:** render de 60 s em cada estilo novo ≤ 4 min (critério do V13).
- Atualizar `references/sistema-de-estilos.md`, `TOKENS.md`, o `CHANGELOG.md` do pacote e a página de venda (`docs/marketing/`) com os 14 estilos.

## Critérios de aceite
- [ ] Os 5 testes acima com as metas atingidas; relatório em `testes/saidas/v31/relatorio.md`.
- [ ] `npm test` e `npm run typecheck` passam.
- [ ] O dono aprova a bateria.

## Ponto que precisa de você
- Avaliar o teste do quadro parado e a bateria final.
