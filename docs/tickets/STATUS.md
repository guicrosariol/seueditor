# Status dos tickets

**Fonte da verdade do progresso.** O maestro lê este arquivo ao começar ou retomar e o atualiza a cada mudança de estado, no mesmo commit do trabalho.

Estados: `pendente` · `em andamento` · `aguardando você` · `feito` · `bloqueado`

| Ticket | Estado | Depende de | Ponto que precisa de você | Notas |
| --- | --- | --- | --- | --- |
| [T01](T01-repositorio-e-cli-base.md) repo e CLI | feito | — | — | TypeScript 7 (nativo); `pacote/versao.json` guarda a versão do ZIP |
| [T02](T02-contrato-estilo.md) `estilo.json` | feito | T01 | — | Fontes Anton, Inter e Montserrat (OFL). O cache de fontes fica em `.motor/cache/fontes/`, que é substituída a cada atualização: o `seueditor-instalar` deve rodar `estilo fontes` de novo. O texto da licença OFL não é baixado (fica no GitHub); o manifesto registra o nome da licença. |
| [T03](T03-contratos-catalogos.md) catálogos | feito | T01 | — | `catalogo.json` vazios; exemplos em `catalogo.exemplo.json`. Contrato em `pacote/motion/CONTRATO.md` (formato provisório do `rosto.json` e da máscara, caixa de QA). Pendências para T13/T15: GSAP local em `assets/` (o runtime não traz o pacote), conferir `getVariables()` por instância e o alfa do WebM no render. |
| [T04](T04-runtime-portatil.md) runtime portátil | feito | T01 | downloads (lista no MAESTRO) | Chrome headless 158.0.8127.88 baixado de `storage.googleapis.com/chrome-for-testing-public` (fonte autorizada pelo dono em 2026-12-05), sha256 `69320f68…64b3`. Ainda vale revisar: o modelo vem pelo redirecionamento do huggingface para `us.aws.cdn.hf.co` (SHA-256 conferido), e o whisper.cpp v1.9.6 vem por `git clone` (commit conferido). |
| [T05](T05-spike-hyperframes.md) spike HyperFrames | feito | T04, T06 | — | **Aprovado pelo dono (2026-12-05).** Relatório em `docs/spikes/hyperframes.md`. Sincronia com erro de 0 quadros, render determinístico, cores preservadas. Ajustes para os próximos tickets: fontes de reserva sem fontes do sistema (evita fonts.googleapis.com); normalizar para −14 LUFS no T17 (o render sai a −21,6); rascunho em 1080 com `--quality draft`; GSAP copiado de `hyperframes/dist/vendor/npm/gsap@<versão>/`; `z-index` nos hosts; `--crf 18` no final. |
| [T06](T06-entrada-e-normalizacao.md) entrada/normalização | feito | T01, T04 | — | Decisões provisórias: só aceita altura > largura (quadrado é rejeitado); proporção a até 2% de 9:16 → corte central, senão barras pretas; áudio AAC 256k na cópia de trabalho; GOP fixo de 30. Comparação HDR em `testes/saidas/t06/`. |
| [T07](T07-transcricao.md) transcrição | feito | T04, T06 | — | **Decisão do dono (2026-12-05):** aceitar ±0,1–0,3 s nas bordas das palavras; os cortes seguem os `silencios` medidos, não as bordas. Reabrir só se a legenda parecer fora de tempo no T24 (opção: alinhador forçado). Amostra em `testes/saidas/t07/amostra.md` (erro médio de 88 ms). |
| [T08](T08-decupagem-tecnica-e-cortes.md) cortes | feito | T02, T07 | — | O corpus vai de 130,1 s para 106,9 s, sem nenhuma palavra cortada no meio (confirmado pela re-transcrição: 301/310 iguais, e as diferenças são só de reconhecimento). Limite: o whisper apagou o único retake do corpus. Ele só aparece no `cortes conferir` (palavras sobrando) e é marcado pelo agente com `cortes adicionar`. O T19 precisa ensinar esse passo na skill. Formato do `aprendizado.md`: seção `## Cortes` com `- chave: valor`. |
| [T09](T09-rastreamento-mediapipe.md) rastreamento | feito | T04, T06 | downloads (MediaPipe) | `@mediapipe/tasks-vision` 1.2.3 (npm, travado no lock) e 3 modelos de `storage.googleapis.com/mediapipe-models` com SHA-256 no `runtime.sh`: face_landmarker, selfie_segmenter (`.tflite`, não existe `.task`) e blaze_face_short_range (para ter a confiança). Decisões provisórias: CPU (a GPU no headless é WebGL por software, mais lenta); máscara direto em 30 fps; rosto a 10 Hz com One Euro nos dois sentidos; lacunas de até 0,5 s interpoladas. Tempo ≈ 0,5× a duração. Ponto fraco: mãos rápidas ou na borda do quadro. Evidências em `testes/saidas/t09/`. |
| [T10](T10-folhas-de-quadros-e-extras.md) folhas/extras | pendente | T06 | — | |
| [T11](T11-analise-de-musica.md) análise de música | pendente | T03, T04 | — | |
| [T12](T12-acervo-de-som.md) acervo de som | pendente | T03, T11 | **aprovar** a lista de faixas e licenças antes de baixar | |
| [T13](T13-legenda-palavra-ativa.md) legenda | feito | T02, T03, T07 | — | Bloco `legenda-palavra-ativa` e `pacote/scripts/legenda.ts` (`planejarLegenda`). Medido no MP4 final: 310 de 310 trocas de palavra com erro de 0 quadros; 0 colisões com safe area e boca em 3.207 quadros. Evidências em `testes/saidas/t13/`. Decisões provisórias: frases quebram na pontuação, na vírgula, em pausa acima de 0,45 s e na troca de clipe; palavra com mais de 22 caracteres vira frase própria e é partida por sílaba ou separador de URL; palavras de duração zero são redistribuídas por número de caracteres; a posição é escolhida para o vídeo inteiro (evita pulos entre topo e base); a frase entra seca. Para o T16: legendas com mais de 60 s viram várias instâncias (limite do schema). Achados do HyperFrames registrados no CONTRATO 2.12. |
| [T14](T14-blocos-base.md) 9 blocos | feito | T02, T03, T05 | **aprovar** a vitrine | **Vitrine aprovada pelo dono (2026-12-05).** `testes/saidas/t14/vitrine.mp4` (as duas marcas lado a lado, 31,7 s) ou `testes/saidas/t14/vitrine.html`; folhas em `testes/saidas/t14/folhas/`. Os 9 blocos foram escritos do zero (o registry do HyperFrames depende de raw.githubusercontent.com; o dono autorizou depois e decidiu usá-lo só como referência no polimento do T24). Os 16 SFX caem no quadro de ataque do movimento (`testes/saidas/t14/provas/`). Decisões provisórias: o host começa 0,5 ms antes do quadro; os tempos dos eventos são múltiplos de 1/30; o punch-in move o `<video data-seueditor-camera>` (CONTRATO 2.9); punch-in e barra de progresso sem SFX. Alerta para o T17: o AAC do ffmpeg 9.1 com `-b:a 192k` num WAV mono quase mudo trava com 100% de CPU. |
| [T15](T15-blocos-com-rastreamento.md) 3 blocos com rastreamento | feito | T09, T14 | **aprovar** a vitrine | **Vitrine aprovada pelo dono (2026-12-05).** `testes/saidas/t15/vitrine/vitrine.mp4` (as duas marcas); folhas em `testes/saidas/t15/folhas/`, provas da máscara em `mascara/`, do tremor em `tremor/` e do fallback em `fallback/`. O vídeo do WhatsApp **não** tem rastreamento ruim (confiança mínima 0,863), então o fallback foi provado num trecho real do clipe-01 (celular balançando, mão no rosto) e num caso com a confiança forçada. Decisões provisórias: fallback se menos de 90% das amostras tem rosto, se menos de 80% são confiáveis (≥ 0,6) ou se há salto acima de 150 px por 0,1 s; aviso por `SeuEditor.qa.avisos()` (CONTRATO 2.13); `max_chars` 12 no texto atrás da pessoa; suavização gaussiana sem atraso. Montagem para o T16 descrita no CONTRATO 2.13 (recorte `pessoa.webm`, ordem de z-index). |
| [T16](T16-montador-composicao.md) composição/prévia/render | em andamento | T05, T06, T08, T09, T13, T14 | — | |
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
- 2026-12-05 — T15 — feito: o dono aprovou os 3 blocos com rastreamento.
- 2026-12-05 — T15 — aguardando você: texto atrás da pessoa, callout no rosto e spotlight, com fallback e aviso.
- 2026-12-05 — T13 — feito: legenda palavra-ativa com troca no quadro exato e desvio da boca e das safe zones.
- 2026-12-05 — T14 — feito: o dono aprovou os 9 blocos; o registry fica para o polimento do T24.
- 2026-12-05 — T14 — o dono autorizou baixar o registry de blocos do HyperFrames (raw.githubusercontent.com) para comparar com os 9 blocos próprios; a vitrine continua aguardando aprovação.
- 2026-12-05 — T09 — correção: zonas presas ao quadro (`limitarCaixa`); zona fora do quadro vira `null`; o `rosto.json` real do corpus valida.
- 2026-12-05 — T14 — aguardando você: 9 blocos base, vitrine nas duas marcas e SFX conferidos no quadro de ataque.
- 2026-12-05 — T09 — feito: `rastrear` gera `rosto.json` (zonas proibidas) e `mascara.mp4` nos 3 clipes, a ≈0,5× a duração.
- 2026-12-05 — T05 — feito: o dono aprovou o spike; seguimos com o HyperFrames.
- 2026-12-05 — T08 — feito: `cortes sugerir|decidir|adicionar|timeline|conferir`, mapa de tempo e `timeline.json`.
- 2026-12-05 — T05 — aguardando você: spike concluído e recomendação de seguir com o HyperFrames; corrigido o `variaveis()` dos blocos.
- 2026-12-05 — T07 — feito: o dono aceitou a tolerância de borda de ±0,1–0,3 s.
- 2026-12-05 — T03 — feito: schemas de motion e som, `catalogo validar`, contrato de runtime do bloco.
- 2026-12-05 — T04 — feito: fonte do Chrome autorizada; `motor verificar` mostra os 7 componentes OK e a reinstalação não baixa nada.
- 2026-12-05 — T02 — feito: schema, estilo `dinamico-creator`, `estilo validar|css|fontes`, merge com `perfil.md`.
- 2026-12-05 — T07 — aguardando você: `transcrever` funciona no corpus, mas o erro de borda (média de 88 ms) passa do critério de 80 ms. Commit do código.
- 2026-12-04 — T06 — feito: `receber` e `normalizar`; corpus em 1080×1920, 30 fps CFR, BT.709, 8-bit; HDR sem ficar lavado.
- 2026-12-04 — T04 — aguardando você: runtime instalado e idempotente, menos o Chrome headless (fonte não autorizada). Commit parcial.
- 2026-12-04 — T01 — feito: CLI `seueditor` com envelope JSON, `motor.ts` e testes (25 passam).
