# T10 — Folhas de quadros e análise de extras

**Fase:** 2 · Pipeline · **Depende de:** T06 · **Destrava:** T18, T19 · **Decisões:** D16

## Objetivo
Deixar o agente "enxergar" brutos, extras e renders de um jeito barato e preciso.

## Escopo
- `seueditor folha <video> [--intervalo 2s] [--grade]`: gera um mosaico com timestamp em cada quadro e uma grade de coordenadas opcional (para o agente apontar posições).
- `seueditor extras receber <arquivos...>`: aceita B-roll (vídeo, normalizado sem áudio e no formato vertical, com aviso se precisar de recorte central) e prints/imagens. Gera folha ou miniatura para o agente descrever.
- O agente salva a descrição de cada extra em `extras.json` (`{ id, tipo, descricao, sugestao_trecho }`).
- A folha de quadros do **render** (para o QA) reutiliza o mesmo comando.

## Critérios de aceite
- [ ] A folha de um vídeo de 60 s sai legível numa imagem só, com os timestamps visíveis.
- [ ] B-roll horizontal enviado como extra é aceito (com recorte central e aviso). A D12 vale só para a fala.
- [ ] Prints em PNG, JPG e HEIC são aceitos.
