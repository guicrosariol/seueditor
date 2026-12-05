# V11 — Ritmo denso

**Fase:** C · Direção · **Depende de:** V04, V06, V10 · **Destrava:** V12, V13 · **Decisões:** DV5

## Objetivo
Chegar à cadência das referências: um evento visual a cada 1 a 2 s, sem parecer bagunça.

## Escopo
- `ritmo.densidade` no `estilo.json` (`calmo`, `padrao` ou `intenso`), mais a meta de eventos por minuto.
- O plano editorial (T16) passa a distribuir os eventos pela densidade e alterna camadas:
  - texto;
  - câmera (punch-in e layout);
  - cor;
  - UI e cena.
- **Regras de variação:** não repetir o mesmo bloco em menos de N segundos, alternar o lado da tela e deixar respiros depois das viradas.
- QA de densidade: aponta trechos parados (mais de 3 s sem evento) e trechos poluídos (eventos demais sobrepostos).

## Critérios de aceite
- [ ] Com `intenso`, os 3 vídeos do corpus ficam entre 30 e 60 eventos por minuto, sem bloco repetido em menos de 8 s.
- [ ] O dono compara lado a lado com R1 e R2 e aprova o ritmo.
