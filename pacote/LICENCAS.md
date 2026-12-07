# Licenças do Seu Editor

Este arquivo lista o que vem **dentro** deste ZIP e o que é **baixado na instalação** (pelo `instalador/runtime.sh` ou pelo comando `estilo fontes`), com a fonte e a licença de cada item. Nada daqui exige crédito nos vídeos que você publica.

## Dentro do ZIP

| Item | Onde fica no ZIP | Licença | Observações |
| --- | --- | --- | --- |
| Código do Seu Editor (scripts, skills, blocos de motion, estilos, instalador) | `scripts/`, `skills/`, `motion/`, `estilos/`, `rastreamento/`, `instalador/`, `agentes/`, `autoteste/` | Proprietária (produto pago, uso pessoal do comprador) || Exceto os blocos de motion adaptados do registry do HyperFrames (linha abaixo). |
| Blocos de motion adaptados do registry do HyperFrames (V04): `glitch-rgb`, `borrao-movimento`, `zoom-impacto`, `rasgo-papel`, `grao-filme`, `vinheta`, `rotulo-pilula`, `gancho-cartaz`, `palavra-riscada`, `titulo-impacto`, `texto-glitch`, `texto-neon`, `frase-desfoque`, `palavra-roleta`, `seta-desenhada`, `circulo-desenhado`, `sublinhado-desenhado` | `motion/blocos/<id>/bloco.html` | **Apache 2.0** | Fonte: registry do HyperFrames (https://github.com/heygen-com/hyperframes, pasta `registry/`), tag `v0.10.15`, baixado de raw.githubusercontent.com. Copyright 2026 HeyGen, Inc. Manifesto `registry.json` da tag: SHA-256 `86d1ff1e9ae6490d85cabc0ef2b567ef3e62885ea72b3b4e20958bcee418b08f`; `LICENSE`: SHA-256 `4259155fb06f127687ee7b0a8a3682d45132db0f2da26cbc0b7a2d1e796436b8` (texto completo em [`motion/LICENCA-HYPERFRAMES-REGISTRY.txt`](motion/LICENCA-HYPERFRAMES-REGISTRY.txt)); o repositório não tem arquivo `NOTICE`. Os itens usados não declaram licença nem autor próprios, então valem a licença e o copyright do repositório (itens com autor de fora e sem licença declarada foram descartados). Item de origem de cada bloco: campo `origem` de `motion/catalogo.json`. **Alterações:** todos foram reescritos para o contrato do Seu Editor (tokens do estilo, SFX no quadro, determinismo, marcas de QA); o cabeçalho de cada `bloco.html` diz de qual item veio e o que mudou. |
| Blocos de motion próprios inspirados na descrição de itens do registry: `moldura-tracejada` (`hw-box-label`), `texto-espalhado` (`echo-trail`), variante flip do `card-numero` (`split-flap-board`) | `motion/blocos/<id>/bloco.html` | Proprietária | Só a ideia; nenhum código dos itens. `scanlines` e `numero-pontos` são escritos do zero (o registry não tem equivalente avulso). |
| Acervo de som: 15 trilhas e 48 SFX | `som/faixas/`, `som/sfx/` | **CC0 1.0** (domínio público) | Autor, fonte, data e SHA-256 de cada arquivo em [`som/LICENCAS.md`](som/LICENCAS.md). Pode ser usado em vídeo comercial sem crédito. |
| `whisper-cli` 1.9.6 (whisper.cpp + ggml), compilado para macOS arm64 | `instalador/bin/whisper-cli` | **MIT** | Fonte: https://github.com/ggml-org/whisper.cpp, tag `v1.9.6` (commit `96ec4d9823e9d0211944172da35f9f29134af990`). Copyright (c) 2023-2026 The ggml authors. Texto da licença no fim deste arquivo. |
| Modelos MediaPipe: `face_landmarker.task`, `selfie_segmenter.tflite`, `blaze_face_short_range.tflite` | `instalador/mediapipe/modelos/` | **Apache 2.0** | Fonte: https://storage.googleapis.com/mediapipe-models (Google). SHA-256 fixados em `instalador/runtime.sh`. Licença: https://www.apache.org/licenses/LICENSE-2.0 |

## Baixado na instalação (não vem no ZIP)

Cada download tem versão e SHA-256 fixados em `instalador/runtime.sh` (pacotes npm: integridade sha512 nos `package-lock.json`).

| Item | Versão | Fonte | Licença |
| --- | --- | --- | --- |
| ffmpeg e ffprobe (build estático para macOS arm64) | 9.1 | https://ffmpeg.martin-riedl.de (build de Martin Riedl) | **GPL v3** (build com `--enable-gpl --enable-version3`, inclui x264 e x265). O binário não é modificado nem embutido no ZIP: é baixado direto da fonte acima, que publica o código e a configuração do build. Projeto: https://ffmpeg.org/legal.html |
| Node.js (runtime dos scripts) | 22.23.5 | https://nodejs.org/dist/ | MIT (e licenças de terceiros no `LICENSE` do próprio tarball) |
| Modelo de transcrição `ggml-large-v3-turbo-q5_0.bin` | commit `5359861c` | https://huggingface.co/ggerganov/whisper.cpp | MIT (pesos do Whisper, OpenAI, convertidos para o formato ggml) |
| HyperFrames (motor de composição e render) | 0.10.15 | https://registry.npmjs.org (npm) | Apache 2.0 |
| puppeteer-core e demais dependências do HyperFrames | as do `instalador/hyperframes/package-lock.json` | https://registry.npmjs.org (npm) | Licenças abertas de cada pacote (MIT, Apache 2.0, ISC, BSD), registradas no `package.json` de cada um |
| GSAP (animação dos blocos) | a que vem com o HyperFrames 0.10.15 (`dist/vendor/npm/gsap@<versão>/`) | junto com o HyperFrames, pelo npm | GSAP Standard License (uso gratuito, inclusive comercial): https://gsap.com/standard-license. **Não** vem no ZIP; é copiado do HyperFrames instalado para cada projeto. |
| Chrome headless shell (render e rastreamento) | 158.0.8127.88 | https://storage.googleapis.com/chrome-for-testing-public (Chrome for Testing, Google) | Chromium: BSD 3-Clause e licenças de terceiros (lista completa em `chrome://credits`) |
| MediaPipe Tasks Vision (JS + WASM) | 1.2.3 | https://registry.npmjs.org (`@mediapipe/tasks-vision`) | Apache 2.0 |
| Fontes Anton, Inter e Montserrat | as servidas pelo Google Fonts no dia da instalação | https://fonts.googleapis.com e https://fonts.gstatic.com (comando `estilo fontes`) | **SIL Open Font License 1.1** (https://openfontlicense.org). O manifesto do cache registra a página da licença de cada família. |
| Fontes do estilo Tech/Mono: Space Grotesk, Inter e JetBrains Mono | as servidas pelo Google Fonts no dia do download | https://fonts.googleapis.com e https://fonts.gstatic.com (comando `estilo fontes tech-mono`, uma vez por máquina) | **SIL Open Font License 1.1** (https://openfontlicense.org). Ficam no cache de fontes da `.motor`, como as outras; não vêm no ZIP. |
| Fontes do estilo Editorial: Instrument Serif (com itálico) e Inter Tight | as servidas pelo Google Fonts no dia do download | https://fonts.googleapis.com e https://fonts.gstatic.com (comando `estilo fontes editorial`, uma vez por máquina) | **SIL Open Font License 1.1** (https://openfontlicense.org). Ficam no cache de fontes da `.motor`; não vêm no ZIP. |
| Fonte do estilo Pop/Cor: Archivo | as servidas pelo Google Fonts no dia do download | https://fonts.googleapis.com e https://fonts.gstatic.com (comando `estilo fontes pop-cor`, uma vez por máquina) | **SIL Open Font License 1.1** (https://openfontlicense.org). Fica no cache de fontes da `.motor`; não vem no ZIP. |

Os modelos MediaPipe só são baixados se a cópia que vem no ZIP faltar ou não bater o SHA-256.

## Texto da licença MIT do whisper.cpp

```
MIT License

Copyright (c) 2023-2026 The ggml authors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
