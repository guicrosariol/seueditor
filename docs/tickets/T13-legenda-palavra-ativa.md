# T13 — Legenda palavra-ativa

**Fase:** 3 · Repertório · **Depende de:** T02, T03, T07 · **Destrava:** T16 · **Decisões:** D22 (bloco 1)

## Objetivo
Criar a legenda que mais pesa na percepção de qualidade: legível, sincronizada e fora das zonas proibidas.

## Escopo
- Componente HyperFrames que consome a transcrição remapeada pela timeline.
  - Agrupa palavras em frases curtas (limite de caracteres e de linhas).
  - Destaca a palavra ativa com os tokens do estilo.
- Posicionamento: `terco-inferior-safe` por padrão, desviando das zonas proibidas (rosto e boca, via `rosto.json`), das safe zones do Reels/TikTok/Shorts e de blocos ativos.
- Contraste garantido (sombra, caixa ou gradiente) sobre qualquer fundo.
- Reporta a caixa ocupada para o QA (contrato T03).

## Critérios de aceite
- [ ] Nos 3 vídeos, a palavra ativa muda no quadro certo (erro de no máximo 1 quadro) e nenhuma legenda invade safe zone nem a boca.
- [ ] Palavra longa ou número não quebra o layout.
