# T15 — 3 blocos que usam o rastreamento

**Fase:** 3 · Repertório · **Depende de:** T09, T14 (padrões estabelecidos) · **Destrava:** T16 · **Decisões:** D18, D22 (blocos 11–13)

## Objetivo
Criar os blocos "assinatura" que só ficam possíveis com rosto e máscara.

## Escopo
- **11. Texto atrás da pessoa**: título grande entre o fundo e a pessoa, usando a máscara. Pensado para o gancho.
- **12. Callout ancorado ao rosto**: rótulo ou seta que acompanha a cabeça com suavização e nunca sai da safe zone.
- **13. Spotlight/vinheta que segue o rosto**: escurecimento das bordas nos momentos de virada.
- Mesmo contrato do T14, com `usa_rastreamento` preenchido e fallback seguro (o bloco se desliga) quando a confiança do rastreamento for baixa.

## Critérios de aceite
- [ ] Os 3 blocos funcionam nos 2 vídeos de iPhone sem serrilhado visível na máscara e sem tremor.
- [ ] Com o rastreamento ruim (vídeo do WhatsApp), o bloco cai no fallback e registra um aviso.
