# V07 — Efeitos avançados com máscara e rastreamento

**Fase:** B · Repertório · **Depende de:** T15, V01 · **Destrava:** V10 · **Decisões:** DV1

## Objetivo
Os efeitos "assinatura" da referência R4, que só existem com o recorte e o rosto da v1.

## Escopo
- Silhueta: a pessoa recortada sobre fundo liso ou em preto chapado.
- Contorno tracejado ou de luz seguindo a borda da máscara.
- **Texto no contorno:** a frase corre por um caminho derivado da borda da máscara, suavizado no tempo.
- HUD de rastreamento: mira no rosto, coordenadas e confiança, com os dados reais do `rosto.json`.
- Clones: cópias da pessoa recortada deslocadas no tempo ou no espaço (R5).
- **Fallback:** com rastreamento ruim, o efeito se desliga e registra um aviso, como no T15.

## Critérios de aceite
- [ ] Os 5 efeitos funcionam nos 2 vídeos de iPhone sem serrilhado nem tremor visíveis.
- [ ] No vídeo do WhatsApp, os efeitos caem no fallback com aviso.
