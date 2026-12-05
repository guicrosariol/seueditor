# T16 — Montador da composição, prévia e render

**Fase:** 4 · Montagem · **Depende de:** T05, T06, T08, T09, T13, T14 · **Destrava:** T18, T19 · **Decisões:** D16, D19, D20

## Objetivo
Transformar timeline + plano editorial num projeto HyperFrames e gerar a prévia e o MP4.

## Escopo
- Formato do plano: `decupagem.json` (máquina) + `plano.md` (legível). Cada evento traz `{ tipo_momento, inicio, fim, bloco, nivel: 1|2|3, parametros, zona }`, mais os extras posicionados.
- `seueditor compor <projeto>`: gera `composicao/` com o vídeo base seguindo a timeline, a camada de câmera, os blocos copiados para o projeto (nível 2 permite editar a cópia), as cenas sob medida (nível 3), os extras (B-roll sem áudio, prints) e a legenda.
- `seueditor previa <projeto>`: sobe o preview em `localhost` e imprime a URL. Fallback: `--rascunho`, que gera MP4 em 540p.
- `seueditor renderizar <projeto> --versao vN`: aplica a especificação D20 e grava em `prontos/<projeto>-vN.mp4` sem sobrescrever versões anteriores.
- Recompor a partir da camada afetada: mudar só o visual não refaz cortes nem rastreamento.

## Critérios de aceite
- [ ] Um plano escrito à mão para o `IMG_8415` gera uma composição com pelo menos 6 blocos, 1 extra e legenda, com prévia e MP4 final funcionando.
- [ ] O MP4 final cumpre a D20 (verificado pelo T18).
- [ ] Alterar um parâmetro de um bloco e recompor leva menos de 10 s (sem contar o render).
