# T17 — Tratamento de voz, trilha com ducking e SFX

**Fase:** 4 · Montagem · **Depende de:** T08, T11, T12, T02 · **Destrava:** T18, T19 · **Decisões:** D17, D20

## Objetivo
Gerar o áudio final com voz em primeiro plano, trilha inteligente e SFX no quadro certo.

## Escopo
- Voz: passa-alta, redução leve de ruído, compressão suave e de-esser leve, aplicados aos trechos da timeline.
- Trilha: do catálogo ou do usuário. Ducking guiado pelas regiões de fala da transcrição remapeada (`trilha_volume_fala_db` e `trilha_volume_pausa_db` do estilo), com rampas suaves. Viradas da música alinhadas ao gancho ou ao CTA quando possível. Mini-silêncio de ~200 ms nas viradas/contrastes do plano.
- SFX: disparados nos instantes `t` declarados pelos blocos posicionados, mais as transições, com `ganho_db` e variação aleatória entre arquivos da família.
- Master: loudnorm em duas passadas para -14 LUFS, true peak abaixo de -1 dBTP e sem silêncio acidental no fim.
- `seueditor mixar <projeto>`: gera `audio-final.wav`, que o render (T16) usa.

## Critérios de aceite
- [ ] Nos 3 vídeos, a medição dá -14 ±1 LUFS e true peak abaixo de -1 dBTP.
- [ ] A trilha durante a fala mede pelo menos 18 dB abaixo da voz.
- [ ] O SFX de um bloco cai a ±1 quadro do pico declarado.
