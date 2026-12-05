# Status dos tickets

**Fonte da verdade do progresso.** O maestro lê este arquivo ao começar ou retomar e o atualiza a cada mudança de estado, no mesmo commit do trabalho.

Estados: `pendente` · `em andamento` · `aguardando você` · `feito` · `bloqueado`

| Ticket | Estado | Depende de | Ponto que precisa de você | Notas |
| --- | --- | --- | --- | --- |
| [T01](T01-repositorio-e-cli-base.md) repo e CLI | feito | — | — | TypeScript 7 (nativo); `pacote/versao.json` guarda a versão do ZIP |
| [T02](T02-contrato-estilo.md) `estilo.json` | pendente | T01 | — | |
| [T03](T03-contratos-catalogos.md) catálogos | pendente | T01 | — | |
| [T04](T04-runtime-portatil.md) runtime portátil | pendente | T01 | downloads (lista no MAESTRO) | |
| [T05](T05-spike-hyperframes.md) spike HyperFrames | pendente | T04, T06 | **aprovar** o resultado do spike | |
| [T06](T06-entrada-e-normalizacao.md) entrada/normalização | pendente | T01, T04 | — | |
| [T07](T07-transcricao.md) transcrição | pendente | T04, T06 | — | |
| [T08](T08-decupagem-tecnica-e-cortes.md) cortes | pendente | T02, T07 | — | |
| [T09](T09-rastreamento-mediapipe.md) rastreamento | pendente | T04, T06 | downloads (MediaPipe) | |
| [T10](T10-folhas-de-quadros-e-extras.md) folhas/extras | pendente | T06 | — | |
| [T11](T11-analise-de-musica.md) análise de música | pendente | T03, T04 | — | |
| [T12](T12-acervo-de-som.md) acervo de som | pendente | T03, T11 | **aprovar** a lista de faixas e licenças antes de baixar | |
| [T13](T13-legenda-palavra-ativa.md) legenda | pendente | T02, T03, T07 | — | |
| [T14](T14-blocos-base.md) 9 blocos | pendente | T02, T03, T05 | **aprovar** a vitrine | |
| [T15](T15-blocos-com-rastreamento.md) 3 blocos com rastreamento | pendente | T09, T14 | **aprovar** a vitrine | |
| [T16](T16-montador-composicao.md) composição/prévia/render | pendente | T05, T06, T08, T09, T13, T14 | — | |
| [T17](T17-mixagem-de-audio.md) áudio | pendente | T02, T08, T11, T12 | — | |
| [T18](T18-qa-automatico.md) QA | pendente | T09, T10, T16, T17 | — | |
| [T19](T19-skill-seueditor.md) skill `seueditor` | pendente | T06–T18 | — | |
| [T20](T20-instalador-multi-host.md) instalador multi-host | pendente | T01, T04 | — | |
| [T21](T21-skill-seueditor-instalar.md) skill `seueditor-instalar` | pendente | T02, T04, T20 | — | |
| [T22](T22-empacotamento-zip.md) ZIP | pendente | T12, T14, T15, T19, T20, T21 | — | |
| [T23](T23-teste-instalacao-limpa.md) instalação limpa | pendente | T22 | **você** cria a conta limpa e roda nos 3 hosts | |
| [T24](T24-bateria-ponta-a-ponta.md) bateria com o corpus | pendente | T19, T22 | **aprovar** os vídeos | |
| [T25](T25-smoke-codex-antigravity.md) Codex e Antigravity | pendente | T22, T23 | **você** roda no Codex e no Antigravity | |

## Registro
<!-- Uma linha por evento, a mais recente no topo: data — ticket — o que aconteceu (commit, bloqueio, decisão). -->
- 2026-12-04 — T01 — feito: CLI `seueditor` com envelope JSON, `motor.ts` e testes (25 passam).
