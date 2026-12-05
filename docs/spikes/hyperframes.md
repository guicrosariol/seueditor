# Spike T05: HyperFrames com o vídeo real

Data: 2026-12-05. HyperFrames **0.10.15**, Chrome headless shell 158.0.8127.88, Node 22.23.5 e ffmpeg 9.1, todos do motor de dev (`testes/saidas/.motor`). Máquina: Apple M4, 10 núcleos, 16 GB.

**Resultado:** o HyperFrames serve como motor de render da v1. A animação cai no quadro exato, o vídeo base e o áudio não deslizam, as cores são preservadas, o alfa do WebM funciona, `getVariables()` é por instância e o render é determinístico (dois renders deram arquivos idênticos byte a byte). Um minuto em 1080×1920 renderiza em ~55 s. **Recomendação: seguir com o HyperFrames**, com os ajustes da última seção (dois já aplicados neste ticket).

## Setup

Tudo em `testes/saidas/t05/` (fora do git):

| Arquivo | O que é |
| --- | --- |
| `hf.sh` | Roda `runtime/node/bin/node .../hyperframes/bin/hyperframes.mjs` com `env -i`, `PATH` vazio e o mesmo ambiente de `ambienteHyperframes()`, mais os opt-outs (abaixo). Nunca usa o HyperFrames, o node ou o npx do PATH. |
| `hf-proxy.sh` + `proxy-registro.mjs` | O mesmo, com `NODE_USE_ENV_PROXY=1` e `HTTPS_PROXY` apontando para um proxy local que **registra e recusa** toda saída HTTP(S) do Node (`rede.log`). |
| `gerar.mjs` | Gera `comp/index.html` (legenda a partir de `transcricoes/clipe-01.json`). |
| `comp/` | A composição: `index.html` (raiz 1080×1920, 30 fps, 60 s), `assets/` (clipe-01, `estilo.css`, fontes, `gsap.min.js`, `seueditor-bloco.js`, `alfa.webm`) e `blocos/` (2 instâncias do bloco de exemplo do contrato + 2 instâncias de um bloco-sonda). |
| `medir.sh` | Roda um render, mede o tempo de parede e o pico de memória somado (Node + Chrome) e anota em `medicoes.txt`. |
| `analisar.mjs`, `audio.mjs` | Cor média dos marcadores quadro a quadro e atraso do áudio por correlação cruzada. |

Conteúdo da composição:

- `<video id="base" data-has-audio="true">` com `normalizados/clipe-01.mp4` (0–60 s).
- Marcadores do root timeline (`tl.set`): quadrado magenta em t = 12,000 s (quadro esperado 360) e ciano em 12,400 s (quadro 372); título "TEMPO REAL" em Anton com salto de opacidade e pop de escala em 12,000 s.
- Legenda simples (Montserrat 900, contorno e cor ativa do estilo) com as palavras de 8,3 a 20,3 s da transcrição, em grupos de até 3 palavras.
- Dois blocos-sonda (sub-composição, `<template>`, `data-composition-variables`, `window.__timelines`) montados **ao mesmo tempo** em 20,0 s com valores diferentes (`cor`, `x`, `rotulo`); cada um acende um quadrado em t local = 0 (quadro esperado 600) e escreve na tela o que `getVariables()` devolveu.
- Duas instâncias do `motion/exemplo/bloco.html` do contrato (24,0 s "MILHARES"; 26,0 s "REAIS" / "por minuto").
- `alfa.webm` sintético (VP9 `yuva420p`, 400×400, círculo com alfa em degradê), de 30 a 34 s.
- `:root` do estilo: `seueditor estilo css dinamico-creator --url-fontes fontes/ --saida comp/assets/estilo.css`, fontes copiadas de `.motor/cache/fontes/`.
- GSAP: cópia de `runtime/hyperframes/node_modules/hyperframes/dist/vendor/npm/gsap@3.15.0/dist/gsap.min.js` (veja "GSAP").

Comandos (na pasta `comp/`):

```sh
../hf.sh lint
../hf.sh check --json
../hf.sh snapshot --at 12.4,20.5,24.5,26.5,31 --no-end -o ../snap-2
../hf.sh render --crf 18 -o ../saida/final-1080-crf18.mp4          # final
../hf.sh render --quality draft -o ../saida/rascunho-1080-draft.mp4  # rascunho
../hf.sh render -c rascunho-540.html --quality draft -o ../saida/rascunho-540.mp4
../hf.sh preview --port 3017 --no-open --foreground
```

## Medições

### Sincronia (render final)

Cor média da região de cada marcador, quadro a quadro (`analisar.mjs`):

| Marcador | Instante | Quadro esperado | Último quadro sem | Primeiro quadro com | Erro |
| --- | --- | --- | --- | --- | --- |
| Magenta (root timeline) | 12,000 s | 360 | 359: `198,181,144` (parede) | 360: `255,0,254` | **0** |
| Ciano (root timeline) | 12,400 s | 372 | 371: `201,186,150` | 372: `0,254,255` | **0** |
| Verde (sub-composição, t local 0) | 20,000 s | 600 | 599: `207,192,158` | 600: `0,255,1` | **0** |

O mesmo vale para o rascunho em 1080 (`--quality draft`). Quadros de evidência: `testes/saidas/t05/evidencias/render-q359.png`, `render-q360.png`, `render-q371.png`, `render-q372.png`, `render-q599.png`, `render-q600.png` e o lado a lado `sincronia-q359-q360.png`.

**Vídeo base sem deslize:** PSNR por quadro entre o render e o `clipe-01.mp4` normalizado, na faixa de baixo do quadro (1080×300 a partir de y = 1610, fora dos gráficos), nos 1800 quadros: mediana **47,3 dB**, p10 46,8 dB, máximo 51,3 dB. Os únicos 60 quadros abaixo de 35 dB são 600–659, em que o texto da sonda cobre a faixa (esperado). Deslocando o normalizado em ±1 quadro, a média cai de 27,5 para 24,4 dB: o alinhamento é o do quadro 0.

**Áudio:** correlação cruzada (mono 48 kHz, trecho de 10 a 40 s) com atraso **0 amostra**, correlação 0,99994 e ganho −0,01 dB. O HyperFrames inclui o áudio do `<video data-has-audio="true">` sem deslocar.

**Preview:** `__player.seek()` cai no tempo pedido (`getTime()` 12,0, 12,4, 30,5, 59,9) e o `<video>` chega ao mesmo `currentTime` em 50–110 ms; os marcadores ficam no estado certo dos dois lados do instante (11,9667 s apagado, 12,000 s aceso).

### Tempos

| O quê | Resultado | Tempo | Pico de RAM (Node + Chrome) |
| --- | --- | --- | --- |
| Render final, 60 s, 1080×1920, `--crf 18` (5 workers, captura por screenshot, GPU) | 81,6 MB, H.264 High | **56,0 s** (1ª vez); 48,9 s (2ª) | 3,5 GB |
| ... etapas (do resumo do CLI, 1ª vez) | compile 0,3 · extract 7,0 · audio 1,9 · setup 1,0 · capture 31,0 · encode 14,5 · assemble 0,5 s | | |
| Rascunho `--quality draft`, 1080×1920 | 33,2 MB, H.264 Constrained Baseline, ~4,4 Mb/s | **26,6 s** | 3,0 GB |
| Rascunho 540×960 (raiz 540×960 com o palco 1080×1920 em `transform: scale(0.5)`) | 10,6 MB | 24,1 s | 2,8 GB |
| `check --json` (lint + runtime + layout + contraste) | | 8,1 s | |
| `snapshot` de 2–5 instantes | | 4–5,5 s | |
| Preview: servidor respondendo em `localhost` | | **0,24 s** | |
| Preview: Studio carregado e composição pronta (player, timelines e vídeo prontos) | | **0,54 s** depois do reload | |
| Preview: seek | exato | 50–110 ms | |

O preview abre e faz seek certo; o Studio carregou no navegador embutido (`evidencias/preview-studio-t12.4.jpg`). Ele gera sozinho proxies leves do vídeo (`?hf-proxy=auto&hf-proxy-box=304x512`) para a miniatura do Studio.

### Cores

Quadro 100 (3,33 s, sem nenhum gráfico), `signalstats`:

| | YAVG | SATAVG | YMIN / YMAX | UAVG / VAVG |
| --- | --- | --- | --- | --- |
| Normalizado | 154,36 | 16,75 | 7 / 245 | 115,9 / 137,9 |
| Render | 154,49 | 16,64 | 9 / 237 | 115,4 / 137,3 |

Quadro 1500: YAVG 152,86 → 153,03, SATAVG 16,90 → 16,97. PSNR do quadro inteiro: 47,4 dB (q100) e 46,0 dB (q1500). Nada lavado nem estourado: os topos perdem poucos níveis (245 → 237, efeito do JPEG intermediário e do x264) e a média não muda. Inspeção visual lado a lado: `evidencias/cores-q100-render-vs-normalizado.png` (esquerda render, direita normalizado), indistinguíveis.

Saída marcada `bt709` / `tv` (limited) nos três campos (primaries, transfer, matrix), igual à entrada: não houve conversão de faixa full/limited. O HyperFrames extrai os quadros do vídeo base com o ffmpeg (JPEG por padrão; `--video-frame-format png` existe para fontes sensíveis a cor) e os desenha no Chrome; fontes com alfa saem sempre em PNG.

### Saída × D20

| | D20 | Render final (`--crf 18`) | Rascunho (`draft`) |
| --- | --- | --- | --- |
| Vídeo | H.264 High, CRF ~18 | H.264 **High**, CRF 18, `yuv420p`, 1080×1920, **30/1 CFR**, 1800 quadros, 11,2 Mb/s | H.264 Constrained Baseline, 1080×1920 |
| Áudio | AAC 48 kHz 192 kb/s | AAC-LC 48 kHz estéreo **192 kb/s** | igual |
| Loudness | −14 LUFS, pico < −1 dBTP | **−21,6 LUFS** (o mesmo do normalizado: o HyperFrames não normaliza) | |
| Contêiner | | MP4 com `moov` no início (faststart), duração 60,000 s em vídeo e áudio, tags `hyperframes_version`/`hyperframes_renderer` | |

O padrão do CLI é `--quality looks` = CRF 16; `--crf 18` dá a D20 exata. Os keyframes saem onde o x264 quiser (0, 1, 1,8, 8,0, 16,3 s...): `--keyframe-interval` existe se precisar. **Falta para a D20: a normalização de loudness** (−14 LUFS / −1 dBTP), que tem de ser feita por nós antes (no áudio do `<video>`/`<audio>`) ou depois do render (passo de áudio no MP4, só a faixa de áudio).

## Pendências do T03

### `getVariables()` por instância: **sim**, com uma ressalva que quebrava o ajudante

- Dentro do script de um bloco, `window.__hyperframes.getVariables()` devolve os valores **daquela instância**: padrões de `data-composition-variables` + `data-variable-values` do host. Duas instâncias do mesmo bloco montadas no mesmo instante receberam cada uma os seus valores (`evidencias` e `snap-3/contact-sheet.jpg`: quadrado verde em x = 64 e laranja em x = 300). Uma chave omitida no host (`rotulo`) volta com o padrão declarado.
- **Mas** o HyperFrames faz isso embrulhando o script do bloco num `window` com escopo (Proxy). O `seueditor-bloco.js` roda no escopo da página, onde `getVariables()` devolve as variáveis da raiz (`{}`). Além disso, o atributo `data-composition-variables` **some** da raiz montada. Resultado: `SeuEditor.variaveis(raiz)` devolvia `{}` e o bloco de exemplo saía **vazio** (texto "", duração `NaN`), confirmado no preview.
- **Corrigido neste ticket:** `SeuEditor.variaveis(raiz, valores)` recebe os valores que o bloco pegou no próprio script (`SE.variaveis(raiz, window.__hyperframes.getVariables())`); sem o argumento, cai no mapa interno `window.__hfVariablesByComp[id]` (não documentado). O ajudante não lê mais o atributo de declaração: um script de fora da cena que seleciona esse atributo fazia o HyperFrames marcar a cena com `data-hf-scene-no-swap` (desliga a troca de cenas). `exemplo/bloco.html` e o `CONTRATO.md` (2.3 e pendências) foram atualizados. Com isso, "MILHARES" e "REAIS / por minuto" aparecem no render (`snap-3/contact-sheet.jpg`).

### Alfa do WebM: **preservado**

O `alfa.webm` (VP9 `yuva420p`, alfa em degradê) aparece sobre o vídeo base com transparência parcial (`evidencias/alfa-q900-recorte.png`). No canto do quadrado do WebM, onde o alfa é 0, o render bate com o normalizado a 51,5 dB (o vídeo base aparece intacto); no centro do círculo, a cor muda (12 dB, o círculo por cima). O plano B do contrato (sequência PNG num `<canvas>`) fica só como reserva.

### Outro achado do contrato: `z-index` do host

Sem `z-index`, o host do bloco fica **atrás** do `<video>` base (que tem `z-index`) e o bloco some do render e do `snapshot` (o Studio, por outro lado, mostrava). O exemplo do host no `CONTRATO.md` 2.1 ganhou `style="z-index: 30"` e uma nota.

## Rede, telemetria e atualização

- **Telemetria:** PostHog (`us.i.posthog.com`), ligada por padrão na config. Desliga com `HYPERFRAMES_NO_TELEMETRY=1` ou `DO_NOT_TRACK=1` (`src/telemetry/policy.ts`). Os comandos `events` e `feedback` das skills do HyperFrames são telemetria das skills: nunca devem ser rodados.
- **Atualização:** checagem de versão e de skills (`HYPERFRAMES_NO_UPDATE_CHECK=1`) e instalação automática (`HYPERFRAMES_NO_AUTO_INSTALL=1`).
- **Configuração:** sem `HYPERFRAMES_CONFIG_DIR`, o HyperFrames escreve em `~/.hyperframes` (id anônimo, contadores, previews em execução). Com a variável, a config vai para a pasta indicada; na primeira vez ele **copia** a `~/.hyperframes/config.json` existente para lá (na máquina de dev ela já existia, de um uso anterior do HyperFrames). `~/.hyperframes` e `~/.cache/hyperframes` não foram tocados durante o spike.
- **Aplicado neste ticket:** `ambienteHyperframes()` (`motor.ts`) agora define `HYPERFRAMES_CONFIG_DIR=<.motor>/cache/hyperframes-config`, `HYPERFRAMES_NO_TELEMETRY=1`, `DO_NOT_TRACK=1`, `HYPERFRAMES_NO_UPDATE_CHECK=1` e `HYPERFRAMES_NO_AUTO_INSTALL=1` (teste em `testes/runtime.test.ts`). O cache (fontes baixadas, histórico, estado) já ia para `<.motor>/cache/hyperframes` por `HYPERFRAMES_CACHE_DIR`.
- **Rede no render/preview/check:** com o proxy de registro, a **única** saída do Node foi `fonts.googleapis.com:443` (5 conexões por compilação). Com rede, ele baixa e guarda em `<.motor>/cache/hyperframes/fonts/` (anton, impact, inter, montserrat); sem rede, falha em silêncio e o render sai certo com as fontes locais. Não houve acesso a CDN de GSAP nem a outro host. No navegador (preview), todos os pedidos foram para `localhost:3017`.
- **Causa do acesso às fontes:** as famílias de reserva das pilhas do estilo (`Impact`, `'Arial Narrow Bold'`, `system-ui`, `-apple-system`, `'Helvetica Neue'`, `Arial`, `'Arial Black'`). O compilador mapeia essas famílias de sistema para fontes "embutidas" (Arial → Inter, Arial Black → Montserrat, Impact...) e busca no Google Fonts. Com as pilhas reduzidas a `"Anton", sans-serif` / `"Inter", sans-serif` / `"Montserrat", sans-serif`, **zero** conexões, tanto com o CSS em `<link>` quanto embutido em `<style>`, mesmo com os blocos usando `var(--fonte-display, "Anton", Impact, sans-serif)` (`snap-fontes-d/`). As mesmas reservas fazem o `lint` acusar um **erro** `font_family_without_font_face` (impact, arial narrow bold) e o `check` sair com `ok: false`; o render não para (só com `--strict`).
- **Fontes offline:** as `@font-face` do `estilo css` funcionam no render (Anton, Inter e Montserrat corretos sem rede). O prefixo de `--url-fontes` é relativo **ao arquivo CSS**: com o CSS em `assets/estilo.css`, use `--url-fontes fontes/` (com `assets/fontes/` o lint acusa `missing_stylesheet_asset` e as fontes dariam 404).

Não foi possível cortar a rede do processo inteiro com `sandbox-exec`: o Chrome headless aborta (SIGTRAP) dentro de um sandbox do macOS. Por isso o teste de rede é pelo proxy (cobre o Node, onde mora o compilador; o Chrome só pediu `localhost`).

## GSAP

O runtime não traz o pacote npm `gsap`, mas o **HyperFrames 0.10.15 já embute o GSAP 3.15.0** (e 3.14.2) em `dist/vendor/npm/gsap@3.15.0/dist/` (`gsap.min.js`, `CustomEase`, `MotionPathPlugin`; licença padrão da GreenSock no cabeçalho). Ele usa essa cópia para servir localmente um `<script src="https://cdn.jsdelivr.net/npm/gsap@3.15.0/dist/gsap.min.js">` sem rede. O spike copiou esse `gsap.min.js` para `assets/gsap.min.js` e funcionou no lint, no preview e no render. **Não foi preciso instalar o `gsap` do npm**: o instalador ficou como estava. O T15 deve copiar o arquivo desse caminho (a versão muda junto com o HyperFrames fixado).

## Rascunho em 540p

O CLI não tem escala para baixo: `--resolution` só aceita predefinições iguais ou maiores (1080p, 1440p, 4K, via `deviceScaleFactor`). Alternativas testadas:

1. `--quality draft` em 1080×1920: **26,6 s** para 60 s (metade do final), sincronia exata, 4,4 Mb/s. É a melhor opção. Se o arquivo precisar ser leve, um `scale=540:-2` com o ffmpeg do motor depois custa poucos segundos.
2. Raiz 540×960 com o palco 1080×1920 em `transform: scale(0.5)` (`comp/rascunho-540.html`): 24,1 s (quase nada mais rápido, porque a extração do vídeo e o Chrome dominam) e **os blocos em sub-composição somem** (o host deixa de ser filho direto da raiz). Descartado.

## Riscos e limitações

| Tema | Achado | Impacto / o que fazer |
| --- | --- | --- |
| Rede | Só `fonts.googleapis.com`, por causa das famílias de reserva do estilo. | Tirar as reservas de sistema das pilhas de fonte do estilo (T02) ou o compositor (T15) reescrevê-las. Depois disso, render 100% offline. |
| Telemetria e atualização | PostHog e checagem de versão ligados por padrão; config em `~/.hyperframes`. | Resolvido em `ambienteHyperframes()`. Toda chamada ao HyperFrames tem de passar por `executarHyperframes()`. |
| Lint | Erro `font_family_without_font_face` com as reservas atuais; aviso `timeline_track_too_dense` com mais de ~10 clipes num arquivo. | Some com o ajuste das fontes. A legenda deve ir para uma sub-composição própria (o lint recomenda e o Studio fica mais legível). |
| Variáveis por instância | Funcionam, mas só dentro do script do bloco. | Corrigido no ajudante e no contrato. |
| `z-index` | Host sem `z-index` fica atrás do vídeo base no render, mas aparece no Studio. | Compositor sempre põe `z-index` nos hosts; o QA (T18) não pode confiar só no preview. |
| Alfa | WebM VP9 `yuva420p` preservado. | Nenhum. |
| Desempenho | 60 s em ~55 s (final) e ~27 s (rascunho) num M4 de 10 núcleos. Captura (31 s) e encode (14,5 s) dominam. | Máquinas mais fracas (M1 8 GB) devem ser bem mais lentas e entram no modo de pouca memória (1 worker) com ≤ 8 GB. Medir no T16/T20. |
| Memória | Pico de 3,5 GB (5 Chromes + Node + ffmpeg). | Em Mac de 8 GB, o HyperFrames liga sozinho o `--low-memory-mode`. Medir. |
| Determinismo | Dois renders finais idênticos byte a byte (`cmp`). | Bom para cache e QA. |
| Áudio | Passa o áudio do vídeo base sem deslocar e reencoda para AAC 192 kb/s. Não normaliza loudness (−21,6 LUFS no corpus). | Normalizar para −14 LUFS / −1 dBTP é nosso (antes ou depois do render). |
| Cores | Sem conversão errada; bt709 limited de ponta a ponta; PSNR ~47 dB contra o normalizado. Extração em JPEG por padrão. | Nenhum. `--video-frame-format png` se aparecer banding em algum material. |
| Preview | Servidor em 0,24 s, Studio pronto em ~0,5 s, seek exato. O Studio é um editor completo (timeline, inspector) que escreve nos arquivos e guarda histórico em `<.motor>/cache/hyperframes/history`. | Ok para a D19. Decidir no T16 se o usuário vê o Studio inteiro ou só o player (`hyperframes-player`). |
| Dependência do HyperFrames | CLI grande e em evolução rápida (0.10.x), com Studio, nuvem, skills e telemetria; APIs como `__hfVariablesByComp` não são documentadas. | Fixar a versão (já é feito), usar só `lint`/`check`/`snapshot`/`render`/`preview` e reexecutar este spike a cada atualização. |
| Chrome em sandbox | O Chrome headless não roda dentro de `sandbox-exec`. | Não dá para isolar a rede do processo pelo macOS; depender do ajuste das fontes e do proxy nos testes. |

## Recomendação

**Seguir com o HyperFrames como motor de render e de preview**, com estes ajustes ao plano:

1. **Feitos neste ticket:** `ambienteHyperframes()` com telemetria, atualização e config desligadas/isoladas; `SeuEditor.variaveis(raiz, valores)` e o bloco de exemplo corrigidos; `CONTRATO.md` com `getVariables()`, alfa, `z-index` do host e origem do GSAP atualizados.
2. **T02 (estilo):** pilhas de fonte só com a família do estilo e uma genérica (`"Anton", sans-serif`), sem fontes de sistema. Isso zera a rede e o erro do lint. Documentar que `--url-fontes` é relativo ao CSS.
3. **T15 (compositor):** copiar o `gsap.min.js` de `hyperframes/dist/vendor/npm/gsap@<versão>/dist/`; sempre `z-index` nos hosts; legenda numa sub-composição; render final com `--crf 18`; rodar `lint`/`check` com `--strict` depois do ajuste das fontes.
4. **T16 (prévia):** D19 confirmada. O preview em `localhost` é rápido e exato; o rascunho é o próprio `--quality draft` em 1080 (~27 s por minuto), sem 540p nativo.
5. **Áudio:** incluir a normalização para −14 LUFS / −1 dBTP no pipeline (o HyperFrames não faz).

## Arquivos de evidência

Em `testes/saidas/t05/`:

- MP4: `saida/final-1080-crf18.mp4` (final), `saida/final-1080-crf18-b.mp4` (repetição, idêntica), `saida/rascunho-1080-draft.mp4`, `saida/rascunho-540.mp4`.
- Quadros: `evidencias/render-q359.png`, `render-q360.png`, `render-q371.png`, `render-q372.png`, `render-q599.png`, `render-q600.png`, `render-q900.png`, `sincronia-q359-q360.png`, `cores-q100-render-vs-normalizado.png`, `alfa-q900-recorte.png`, `rascunho-540-q372-q615-q735-q900.png`, `preview-studio-t12.4.jpg`; `quadros/q{100,900,1500}-{R,O}.png` (render × normalizado).
- Snapshots: `snap-2/`, `snap-3/` (blocos com variáveis por instância), `snap-fontes-d/` (render sem nenhum acesso à rede).
- Logs: `render-*.log`, `medicoes.txt`, `rede.log`, `psnr-regiao.log`, `check.json`.
