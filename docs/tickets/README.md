# Tickets da v1

Derivados de [`../decisoes.md`](../decisoes.md). Cada ticket traz objetivo, escopo, dependências e critérios de aceite verificáveis.

- **Progresso:** [`STATUS.md`](STATUS.md) é a fonte da verdade.
- **Execução autônoma:** [`../MAESTRO.md`](../MAESTRO.md) tem o prompt para iniciar ou retomar a implementação.

## Como estão organizados
- **Fundação primeiro, riscos cedo.** O **T05** (spike do HyperFrames com o vídeo HDR real) e a parte de benchmark do **T09** (MediaPipe) vêm antes do investimento nos blocos, porque são as maiores incertezas técnicas.
- **Pipeline em scripts, julgamento nas skills.** As fases 2 a 4 são a CLI `seueditor`, testável sem agente. A fase 5 escreve as skills em cima dela.
- **Trilhas paralelas.** Depois da fundação, há três trilhas independentes que podem andar ao mesmo tempo: **pipeline de dados**, **repertório** e **instalação**.

## Fases e trilhas

| Fase | Pipeline de dados | Repertório | Instalação |
| --- | --- | --- | --- |
| 0 · Fundação | [T01](T01-repositorio-e-cli-base.md) repo e CLI · [T02](T02-contrato-estilo.md) `estilo.json` · [T03](T03-contratos-catalogos.md) catálogos | | |
| 1 · Motor | [T04](T04-runtime-portatil.md) runtime portátil · [T05](T05-spike-hyperframes.md) **spike HyperFrames** | | |
| 2 · Pipeline | [T06](T06-entrada-e-normalizacao.md) entrada/normalização · [T07](T07-transcricao.md) transcrição · [T08](T08-decupagem-tecnica-e-cortes.md) cortes · [T09](T09-rastreamento-mediapipe.md) rastreamento · [T10](T10-folhas-de-quadros-e-extras.md) folhas/extras · [T11](T11-analise-de-musica.md) música | | [T20](T20-instalador-multi-host.md) instalador multi-host |
| 3 · Repertório | | [T12](T12-acervo-de-som.md) acervo de som · [T13](T13-legenda-palavra-ativa.md) legenda · [T14](T14-blocos-base.md) 9 blocos · [T15](T15-blocos-com-rastreamento.md) 3 blocos com rastreamento | |
| 4 · Montagem | [T16](T16-montador-composicao.md) composição/prévia/render · [T17](T17-mixagem-de-audio.md) áudio · [T18](T18-qa-automatico.md) QA | | |
| 5 · Skills | [T19](T19-skill-seueditor.md) skill `seueditor` | | [T21](T21-skill-seueditor-instalar.md) skill `seueditor-instalar` · [T22](T22-empacotamento-zip.md) ZIP |
| 6 · Validação | [T24](T24-bateria-ponta-a-ponta.md) bateria com o corpus | | [T23](T23-teste-instalacao-limpa.md) instalação limpa · [T25](T25-smoke-codex-antigravity.md) Codex e Antigravity |

## Grafo de dependências

```mermaid
flowchart LR
    T01 --> T02 & T03 & T04 & T20
    T04 --> T06 & T07 & T09 & T11
    T06 --> T05 & T07 & T09 & T10
    T02 --> T08 & T13 & T14
    T03 --> T11 & T13 & T14
    T07 --> T08 & T13
    T05 --> T14 & T16
    T11 --> T12 & T17
    T03 --> T12
    T09 --> T15 & T16
    T14 --> T15 & T16
    T08 --> T16 & T17
    T13 --> T16
    T12 --> T17
    T16 --> T18
    T17 --> T18
    T10 --> T18
    T18 --> T19
    T20 --> T21
    T04 --> T21
    T19 & T21 & T15 & T12 --> T22
    T22 --> T23 & T24
    T23 --> T25
```

> O T16 compõe e gera a prévia sem depender do T17. O render final incorpora o `audio-final.wav` do T17 quando ele existir.

## Caminho crítico
T01 → T04 → T06 → T05 → T14 → T16 → T18 → T19 → T22 → T24

## Pendência do dono do produto
- Criar a **conta de usuário limpa no macOS** com os 3 hosts instalados (necessária no T23, mas útil desde o T20).
- Mandar mais brutos para o corpus quando possível (meta de 5 a 10), incluindo um caso com B-roll, print e música própria para o T24.
