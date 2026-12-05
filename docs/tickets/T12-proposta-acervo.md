# T12 — Proposta de acervo (para aprovação)

**Status:** proposta, nada foi baixado. **Base:** D2, D23, `pacote/som/CATALOGO.md`, `pacote/estilos/dinamico-creator.json`.
**Pesquisa feita em:** 2026-12-05, só com leitura de páginas web (licenças, listagens e páginas dos itens).

## Critério usado

O arquivo vai **dentro de um ZIP pago e pode ser extraído** (`.motor/som/`). Então a licença tem de permitir, ao mesmo tempo:

1. redistribuir o arquivo cru, inclusive num produto vendido;
2. o usuário final usar o som em vídeos comerciais e monetizados (Instagram, TikTok, YouTube);
3. o menor risco possível de Content ID ou de reivindicação.

Na prática, isso só fecha com **CC0 ou domínio público**. Quase toda licença "royalty free" de banco de sons (Pixabay, Mixkit, Sonniss, ZapSplat) permite usar o som **dentro** de uma obra, mas proíbe redistribuir o arquivo como arquivo. É exatamente o que o ZIP faz. CC-BY permitiria a redistribuição, mas joga a obrigação de crédito no usuário final em cada vídeo. Isso não é viável no Reels nem no TikTok e, no caso da Incompetech, gera claims automáticos (veja abaixo).

---

## 1. Fontes recomendadas e recusadas

As citações são trechos curtos das páginas oficiais.

| Fonte | Licença | Link da licença | O que permite | Veredito |
| --- | --- | --- | --- | --- |
| **Kenney.nl** (pacotes de áudio) | CC0 1.0 | https://kenney.nl/support · https://creativecommons.org/publicdomain/zero/1.0/ | "all game assets on the asset pages are public domain licensed (CC0)". O `License.txt` do pacote diz: "free to use in personal, educational and commercial projects". | **Recomendada.** CC0 de um autor único e conhecido, que não reempacota terceiros. Cobre UI, tick, click, ding, erro, glitch e impacto. |
| **Freesound.org**, só itens CC0 | CC0 1.0, item a item | https://freesound.org/help/faq/ | No CC0, "you can do pretty much what you want with the sound". | **Recomendada, com conferência item a item.** A licença varia por som: só entram os marcados "Creative Commons 0" na página do item. Cobre whoosh, swoosh, riser, pop, impacto e flash. |
| **Free Music Archive (FMA)**, só artistas que publicam em CC0 | CC0 1.0, por álbum e faixa | https://freemusicarchive.org/License_Guide | O guia diz que, no CC0, "No permission is needed." O FMA declara que não altera a licença do artista. | **Recomendada para as trilhas,** limitada aos artistas que publicam tudo em CC0 (Loyalty Freak Music, HoliznaCC0, Komiku). A licença de cada faixa foi conferida na página dela. |
| FreePD.com | Domínio público (CC0) | https://freepd.com/ | A página atual diz que "[freepd.com] is now permanently closed." O aviso traz "2008-2025". | **Indisponível.** O site saiu do ar em 2025 e não indica para onde foi o acervo. Espelhos de terceiros (archive.org etc.) não dão como confirmar a procedência. Não usar. |
| Pixabay (música e SFX) | Pixabay Content License | https://pixabay.com/service/license-summary/ | Proíbe vender ou distribuir o conteúdo "standalone": "Standalone means where no creative effort has been applied to the Content". | **Recusada.** O arquivo dentro do ZIP é standalone. Além disso, a Pixabay tem histórico de faixas reivindicadas no Content ID por terceiros. |
| Mixkit | Mixkit Free License + User Terms | https://mixkit.co/license/ · https://mixkit.co/terms/ | Os termos (cl. 9.4) proíbem "aggregate or collate an Item(s) and make available on a stock or inventory basis". | **Recusada.** O acervo do ZIP é exatamente agregar e disponibilizar os itens. A cl. 9.2 também proíbe vender cópias sem alteração. |
| Sonniss GDC bundles | Sonniss GDC Bundle License | https://sonniss.com/gdc-bundle-license/ | "Licensee may not distribute, publish, sub-license or otherwise supply the sound effects as sound effects". A proibição cita "sample pack" e "asset pack". | **Recusada.** Pode ir dentro de um vídeo ou jogo pronto, mas não como arquivo de som num pacote. |
| YouTube Audio Library | Termos do YouTube e licença por faixa (alguns CC-BY) | https://support.google.com/youtube/answer/3376882 | A página oficial lida não traz o texto da licença, que só aparece no aviso de download. Fontes secundárias relatam a proibição de distribuir os arquivos separados do vídeo. | **Recusada.** O uso é pensado para vídeos do próprio criador no YouTube, e as faixas "YouTube only" não podem sair da plataforma. Redistribuir o MP3 num ZIP fica fora do escopo. Não consegui ler o trecho oficial exato ("não confirmado"), mas, como não há permissão expressa de redistribuição, a fonte fica de fora. |
| Incompetech (Kevin MacLeod) | CC-BY 4.0 (ou licença paga sem crédito) | https://incompetech.com/music/royalty-free/licenses/ | A opção gratuita "Requires that you credit the music." | **Recusada.** O CC-BY permitiria redistribuir, mas cada vídeo do usuário teria de levar o crédito. A página de Content ID do próprio autor (https://incompetech.com/music/royalty-free/youtube-contentid.html) atribui as reivindicações à falta de crédito na descrição e manda acrescentar o crédito antes de contestar. Ou seja, a música está registrada e gera claim. Isso é inviável no Reels e no TikTok. |
| OpenGameArt (CC0) | Varia por item (CC0, CC-BY, GPL...) | https://opengameart.org/content/faq | — | **Não avaliada.** O site devolveu 403 na leitura e não confirmei os termos. A Kenney já cobre o que a OGA teria de útil, porque também publica lá. |
| ZapSplat (referência) | ZapSplat Standard License | https://www.zapsplat.com/license-agreement | Segundo o resumo da busca (não li a página), a licença proíbe redistribuir os sons em bibliotecas ou apps. | **Recusada.** O mesmo vale para os itens com o nome "zapsplat.com" que aparecem no Freesound: não usar, pela ambiguidade de origem. |

---

## 2. Trilhas (15)

Todas as faixas estão no FMA e foram conferidas uma a uma na página da faixa, com "CC0 1.0 Universal License" e "AI generated: No". O FMA não informa o BPM: o clima vem do gênero e do título, e o BPM sai do T11. **A curadoria ainda precisa ouvir cada uma**, porque o campo "Instrumental" do FMA não é confiável. O álbum *INSTRUMENTAL R&B BEATS* aparece marcado "Instrumental: No", por exemplo. Faixa com voz cantada atrapalha a fala e deve ser trocada.

Base das URLs: `https://freemusicarchive.org/music/`.

| # | Título | Artista | URL da página (após a base) | Licença | Duração | Gênero / pistas | Clima proposto |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | High Technologic Beat Explosion | Loyalty Freak Music | `Loyalty_Freak_Music/ROBOT_DANCE_/Loyalty_Freak_Music_-_ROBOT_DANCE__-_02_High_Technologic_Beat_Explosion/` | CC0 1.0 (faixa) | 3:41 | Electronic, Electro-Punk, Techno | energetico, pulso-forte, moderno |
| 2 | Everyone is so alive | Loyalty Freak Music | `Loyalty_Freak_Music/ROBOT_DANCE_/Loyalty_Freak_Music_-_ROBOT_DANCE__-_01_Everyone_is_so_alive/` | CC0 1.0 (faixa) | 4:15 | Electronic, Techno; instrumental: sim | energetico, moderno |
| 3 | After Party | Loyalty Freak Music | `Loyalty_Freak_Music/ROBOT_DANCE_/Loyalty_Freak_Music_-_ROBOT_DANCE__-_03_After_Party/` | CC0 1.0 (faixa) | 2:57 | Electronic, Techno; instrumental: sim | pulso-forte, moderno |
| 4 | Static Shoes | Loyalty Freak Music | `Loyalty_Freak_Music/MINIMAL_AMBIENT_BOUNCE/Loyalty_Freak_Music_-_MINIMAL_AMBIENT_BOUNCE_-_04_Static_Shoes/` | CC0 1.0 (faixa) | 3:53 | Electronic, Techno, Instrumental | moderno, minimal-tech |
| 5 | One Cool Minute | Loyalty Freak Music | `Loyalty_Freak_Music/MINIMAL_AMBIENT_BOUNCE/Loyalty_Freak_Music_-_MINIMAL_AMBIENT_BOUNCE_-_02_One_Cool_Minute/` | CC0 1.0 (faixa) | 3:13 | Electronic, Techno | moderno, pulso-leve |
| 6 | Sunglasses | Loyalty Freak Music | `Loyalty_Freak_Music/INSTRUMENTAL_RB_BEATS_TO_SING_OR_RAP_ON/Loyalty_Freak_Music_-_INSTRUMENTAL_RB_BEATS_TO_SING_OR_RAP_ON_-_01_Sunglasses/` | CC0 1.0 (faixa) | 2:49 | Hip-Hop (beat para rap) | pulso-forte, moderno |
| 7 | Roller Fever | Loyalty Freak Music | `Loyalty_Freak_Music/ROLLER_DISCO_DANCE_DANCE/Loyalty_Freak_Music_-_ROLLER_DISCO_DANCE_DANCE_-_01_Roller_Fever/` | CC0 1.0 (faixa) | 2:25 | Disco, Dance; **instrumental: não** (ouvir) | energetico, divertido |
| 8 | Can't Stop My Feet ! | Loyalty Freak Music | `Loyalty_Freak_Music/ROLLER_DISCO_DANCE_DANCE/Loyalty_Freak_Music_-_ROLLER_DISCO_DANCE_DANCE_-_04_Cant_Stop_My_Feet_/` | CC0 1.0 (faixa) | 3:05 | Disco, Dance; **instrumental: não** (ouvir) | energetico, pulso-forte |
| 9 | Pop City | Komiku | `Komiku/Helice_Awesome_Dance_Adventure_/pop-city/` | CC0 1.0 (faixa) | 1:36 | trilha de jogo; instrumental: sim | energetico, divertido |
| 10 | Hope and Love | Loyalty Freak Music | `Loyalty_Freak_Music/INSTRUMENTAL_RB_BEATS_TO_SING_OR_RAP_ON/Loyalty_Freak_Music_-_INSTRUMENTAL_RB_BEATS_TO_SING_OR_RAP_ON_-_16_Hope_and_Love/` | CC0 1.0 (faixa) | 4:21 | Hip-Hop | inspirador, emocional |
| 11 | Walking Away (Lofi, Peaceful, Motivating) | HoliznaCC0 | `holiznacc0/public-domain-lofi/walking-away-lofi-peaceful-motivating/` | CC0 1.0 (faixa) | 2:36 | Lo-fi Hip-Hop, Chill-out; instrumental: sim | inspirador, lo-fi |
| 12 | Tokyo Sunset (Lofi, Peaceful, Soft) | HoliznaCC0 | `holiznacc0/public-domain-lofi/tokyo-sunset-lofi-peaceful-soft/` | CC0 1.0 (faixa) | 2:18 | Lo-fi Hip-Hop | calmo, lo-fi |
| 13 | Canon Event (Lofi, Sad, Reflection) | HoliznaCC0 | `holiznacc0/public-domain-lofi/canon-event-lofi-sad-reflection/` | CC0 1.0 (faixa) | 2:33 | Lo-fi Hip-Hop; instrumental: sim | emocional, lo-fi |
| 14 | Never Sleeping (Lofi, Dark, Sad) | HoliznaCC0 | `holiznacc0/public-domain-lofi/never-sleeping-lofi-dark-sad/` | CC0 1.0 (faixa) | 3:04 | Lo-fi Hip-Hop; instrumental: sim | tenso, misterioso |
| 15 | A really dark alley | Loyalty Freak Music | `Loyalty_Freak_Music/WITCHY_BATTY_SPOOKY_HALLOWEEN_IN_SEPTEMBER_/A_really_dark_alley/` | CC0 1.0 (faixa) | 4:16 | Ambient, Halloween | tenso, misterioso |

**Cobertura:** a lista tem 9 faixas para o Creator (energetico, pulso-forte, moderno), 2 de inspirador, 2 de emocional, 2 de tenso e 3 de lo-fi ou calmo. A mesma faixa pode ter mais de um clima.

**Suplentes,** todas CC0 na página do álbum, mas sem conferência por faixa:
- Loyalty Freak Music, *ROBOT DANCE !*: "It feels good to be alive too" (3:40).
- Loyalty Freak Music, *MINIMAL AMBIENT BOUNCE*: "No Cadillac" (2:51) e "Lag" (4:30).
- Loyalty Freak Music, *INSTRUMENTAL R&B BEATS*: "Walking Shoes" (2:47) e "Summer Pride" (2:53).
- Komiku, *Helice Awesome Dance Adventure*: "Dance with two or more" (2:14) e "Everything is groovy" (1:56).
- HoliznaCC0, *Public Domain Lofi*: "Bubbles" (2:27) e "Calm Currents" (2:27).

**Ponto fraco:** 9 das 15 faixas são do mesmo artista. Se uma delas tiver problema de Content ID, o risco se concentra nele. Achar um 4º artista em CC0 com pegada moderna ou eletrônica fica como pendência (seção 5).

---

## 3. SFX (50)

### 3a. Kenney.nl (CC0)

Os nomes dos arquivos foram lidos numa cópia dos pacotes num repositório público do GitHub (`series-ai/jam-ready-assets`), sem baixar áudio. As páginas oficiais não listam arquivos. **Na hora do download, confira os nomes no ZIP oficial.** Os originais são `.ogg`.

| Arquivo | Pacote | URL | Licença | Família |
| --- | --- | --- | --- | --- |
| `tick_001.ogg` | Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 1.0 | tick-sutil |
| `tick_002.ogg` | Interface Sounds | idem | CC0 1.0 | tick-sutil |
| `tick_004.ogg` | Interface Sounds | idem | CC0 1.0 | tick-sutil |
| `rollover1.ogg` | UI Audio | https://kenney.nl/assets/ui-audio | CC0 1.0 | tick-sutil |
| `rollover2.ogg` | UI Audio | idem | CC0 1.0 | tick-sutil |
| `click1.ogg` | UI Audio | idem | CC0 1.0 | click-ui |
| `click2.ogg` | UI Audio | idem | CC0 1.0 | click-ui |
| `click3.ogg` | UI Audio | idem | CC0 1.0 | click-ui |
| `mouseclick1.ogg` | UI Audio | idem | CC0 1.0 | click-ui |
| `click_001.ogg` | Interface Sounds | https://kenney.nl/assets/interface-sounds | CC0 1.0 | click-ui |
| `glitch_001.ogg` | Interface Sounds | idem | CC0 1.0 | glitch |
| `glitch_002.ogg` | Interface Sounds | idem | CC0 1.0 | glitch |
| `glitch_003.ogg` | Interface Sounds | idem | CC0 1.0 | glitch |
| `glitch_004.ogg` | Interface Sounds | idem | CC0 1.0 | glitch |
| `confirmation_001.ogg` | Interface Sounds | idem | CC0 1.0 | ding-positivo |
| `confirmation_002.ogg` | Interface Sounds | idem | CC0 1.0 | ding-positivo |
| `confirmation_003.ogg` | Interface Sounds | idem | CC0 1.0 | ding-positivo |
| `confirmation_004.ogg` | Interface Sounds | idem | CC0 1.0 | ding-positivo |
| `error_001.ogg` | Interface Sounds | idem | CC0 1.0 | erro-seco |
| `error_002.ogg` | Interface Sounds | idem | CC0 1.0 | erro-seco |
| `error_003.ogg` | Interface Sounds | idem | CC0 1.0 | erro-seco |
| `error_004.ogg` | Interface Sounds | idem | CC0 1.0 | erro-seco |
| `drop_002.ogg` | Interface Sounds | idem | CC0 1.0 | pop-seco (ouvir; reserva) |
| `maximize_001.ogg` | Interface Sounds | idem | CC0 1.0 | swoosh-texto (ouvir) |
| `impactPunch_heavy_000.ogg` | Impact Sounds | https://kenney.nl/assets/impact-sounds | CC0 1.0 | impacto-grave |
| `lowFrequency_explosion_000.ogg` | Sci-fi Sounds | https://kenney.nl/assets/sci-fi-sounds | CC0 1.0 | impacto-grave |

Se a audição reprovar algum item, estes arquivos dos mesmos pacotes servem de reserva:
- `select_001..008` e `switch_001..007` (Interface Sounds), para tick e click;
- `error_005..008`;
- `pluck_001..002` e `drop_001/003/004`, para pop;
- `impactPunch_heavy_001..004` e `impactSoft_heavy_000..004`, para impacto;
- `twoTone1/2` e `powerUp1..12` (Digital Audio, https://kenney.nl/assets/digital-audio), para ding;
- `scroll_001..005` e `minimize_001..009`, para swoosh.

### 3b. Freesound.org (CC0, conferido na página de cada item)

| Arquivo / item | Autor | URL | Licença | Duração | Família |
| --- | --- | --- | --- | --- | --- |
| Pop 4 | quatricise | https://freesound.org/people/quatricise/sounds/789793/ | CC0 | 0,219 s | pop-seco |
| Pop 9 | D.S.G. | https://freesound.org/people/D.S.G./sounds/328119/ | CC0 | 0,092 s | pop-seco |
| A Very Clear Pop Sound | 9voltfan | https://freesound.org/people/9voltfan/sounds/784918/ | CC0 | 0,094 s (original em MP3) | pop-seco |
| UI Pop-up Open | Qvantor | https://freesound.org/people/Qvantor/sounds/878253/ | CC0 | 0,479 s | pop-seco |
| Whoosh / Dash | Kastenfrosch | https://freesound.org/people/Kastenfrosch/sounds/521999/ | CC0 | 0,166 s | whoosh-curto |
| Swish wipe HZA 16-05-2022.wav | hz37 | https://freesound.org/people/hz37/sounds/667419/ | CC0 | 0,440 s | whoosh-curto |
| FastWhoosh.wav | Psykoosiossi | https://freesound.org/people/Psykoosiossi/sounds/400372/ | CC0 | 0,520 s | whoosh-curto |
| whoosh.wav | lartti | https://freesound.org/people/lartti/sounds/511593/ | CC0 | 0,620 s (aparar) | whoosh-curto |
| whoosh.wav | anagar | https://freesound.org/people/anagar/sounds/267950/ | CC0 | 0,756 s | whoosh-longo |
| Whoosh_1.wav | lzmraul | https://freesound.org/people/lzmraul/sounds/389458/ | CC0 | 0,800 s | whoosh-longo |
| Whoosh Fast Pass-By | Qvantor | https://freesound.org/people/Qvantor/sounds/877978/ | CC0 | 1,311 s | whoosh-longo |
| Double Whoosh | qubodup | https://freesound.org/people/qubodup/sounds/60028/ | CC0 | 1,428 s (FLAC) | whoosh-longo |
| Whoosh2.wav | huw2k8 | https://freesound.org/people/huw2k8/sounds/459940/ | CC0 | 1,524 s | whoosh-longo |
| UI Panel Slide Out | Qvantor | https://freesound.org/people/Qvantor/sounds/878251/ | CC0 | 0,262 s | swoosh-texto |
| BB_1 quick metallic swipe.wav | Yarmonics | https://freesound.org/people/Yarmonics/sounds/441849/ | CC0 | 0,513 s | swoosh-texto |
| boom.wav | Snapper4298 | https://freesound.org/people/Snapper4298/sounds/157245/ | CC0 | 1,714 s | impacto-grave |
| super low bass hit kick drum wAv | phluidbox | https://freesound.org/people/phluidbox/sounds/339437/ | CC0 | 0,330 s | impacto-grave |
| Sub Rush 2 | JarredGibb | https://freesound.org/people/JarredGibb/sounds/263895/ | CC0 | 2,730 s | impacto-grave |
| Riser sound effect short.wav | syntheffects | https://freesound.org/people/syntheffects/sounds/685256/ | CC0 | 3,046 s | riser |
| Riser Hit sfx 050 | AudioPapkin | https://freesound.org/people/AudioPapkin/sounds/711069/ | CC0 | 3,728 s | riser |
| Riser Hit sfx 080 | AudioPapkin | https://freesound.org/people/AudioPapkin/sounds/748365/ | CC0 | 3,013 s | riser |
| BASIC RISER GLITCH | johnjohnfm | https://freesound.org/people/johnjohnfm/sounds/806666/ | CC0 | 4,000 s | riser |
| Camera Flash_Crackle_Near_Mono.wav | _stubb | https://freesound.org/people/_stubb/sounds/406614/ | CC0 | 1,075 s | flash-estalo |
| Flash Bulb | SonicFXAudio | https://freesound.org/people/SonicFXAudio/sounds/762370/ | CC0 | 0,127 s (**8 kHz**, baixa qualidade; provável descarte) | flash-estalo |

### 3c. Contagem por família

| Família | Itens | Mínimo do estilo (3) |
| --- | --- | --- |
| pop-seco | 5 (4 Freesound + 1 Kenney reserva) | ok |
| whoosh-curto | 4 | ok |
| impacto-grave | 5 (3 Freesound + 2 Kenney) | ok |
| tick-sutil | 5 (Kenney) | ok |
| whoosh-longo | 5 | ok |
| click-ui | 5 (Kenney) | ok |
| swoosh-texto | 3 (2 Freesound + 1 Kenney a ouvir) | ok, mas o item da Kenney depende da audição |
| riser | 4 | ok |
| glitch | 4 (Kenney) | ok |
| flash-estalo | 2 (1 de qualidade baixa) | **abaixo de 3** (pendência) |
| ding-positivo | 4 (Kenney) | ok |
| erro-seco | 4 (Kenney) | ok |
| **Total** | **50** | |

As quatro famílias do Creator (pop-seco, whoosh-curto, impacto-grave e tick-sutil) têm 4 ou mais variações cada.

---

## 4. Estimativa de tamanho no ZIP

**Trilhas.** As 15 faixas somam cerca de 48 min (2.880 s).

| Formato | Taxa | Tamanho aproximado |
| --- | --- | --- |
| WAV 44,1 kHz, 16 bit, estéreo | 176 KB/s | ~510 MB |
| MP3 320 kbps | 40 KB/s | ~115 MB |
| MP3 192 kbps CBR | 24 KB/s | ~70 MB |
| AAC (.m4a) 160 kbps | 20 KB/s | ~58 MB |

**SFX.** Os 50 itens somam cerca de 45 s.

| Formato | Tamanho aproximado |
| --- | --- |
| WAV 48 kHz, 16 bit, estéreo | ~9 MB |
| WAV 48 kHz, 16 bit, mono quando a fonte for mono | ~5 MB |
| MP3 ou OGG | ~1 MB |

**Recomendação:** o acervo inteiro fica em torno de **75–80 MB** no ZIP.
- **Trilhas em MP3 192 kbps CBR,** como já prevê o `catalogo.exemplo.json`. O FMA entrega MP3, e reencodar para 192 kbps custa pouca qualidade sob fala. A alternativa é guardar o MP3 original sem reencodar (~100–115 MB) e normalizar o loudness só na mixagem (T17), já que o `loudness` fica no catálogo.
- **SFX em WAV 48 kHz, 16 bit** (mono quando a fonte for mono), sem compressão. O transiente e o `pico_s` ficam exatos, e o arquivo é pequeno.
- Dá para cortar as trilhas em ~90–120 s para reduzir o ZIP para ~45 MB, mas isso tira flexibilidade de duração. **Não recomendo.**

---

## 5. Riscos e pendências

1. **Content ID sobre música CC0 (o maior risco).** O YouTube proíbe usar como referência do Content ID material em domínio público ou em licença aberta: "Public domain footage, recordings, or compositions" (https://support.google.com/youtube/answer/2605065). Mesmo assim, terceiros às vezes registram faixas CC0 por distribuidoras, e o claim chega até alguém contestar. Faixas CC0 populares (Loyalty Freak e HoliznaCC0 têm milhares de downloads) estão mais expostas. Instagram e TikTok têm sistemas próprios de identificação, menos transparentes. Como mitigar:
   - antes de aprovar cada faixa, subir um vídeo de teste não listado no YouTube e ver se aparece reivindicação. Repetir a cada atualização do ZIP;
   - registrar no catálogo (`fonte`, `licenca.url`) a URL da página CC0 da faixa e gravar um print ou arquivo da página no dia do download, como prova;
   - a skill deve orientar o usuário a contestar no YouTube Studio, citando CC0 e a regra de referência inelegível, e deve apontar o `LICENCAS.md`;
   - evitar faixas com voz e "hits" muito reconhecíveis.
2. **Concentração num artista.** 9 das 15 faixas são da Loyalty Freak Music. Pendência: achar mais 1 ou 2 artistas CC0 de pegada moderna ou eletrônica (no FMA, filtrando por CC0) para diluir o risco.
3. **CC0 só vale se quem publicou é o autor.** No Freesound, alguém pode subir em CC0 um som tirado de biblioteca comercial. Como mitigar:
   - preferir autores com descrição de gravação própria (AudioPapkin, qubodup e Yarmonics descrevem equipamento e processo) ou síntese própria (Qvantor);
   - evitar contas com nome de biblioteca, como "zapsplat.com";
   - evitar itens sem descrição. Alguns da lista não têm descrição (phluidbox, D.S.G.): manter só se passarem na audição, ou trocar.
4. **Sons sintetizados ou gerados.** Os itens do Qvantor são síntese (preset do "Chisper"). Não há sinal de IA, mas o autor publica muito e rápido. Risco baixo, apenas registrado.
5. **Nomes dos arquivos da Kenney** vieram de um espelho de terceiros, não do ZIP oficial. Conferir no download.
6. **Faixas talvez cantadas.** O campo "Instrumental" do FMA é inconsistente. Ouvir as 15 faixas e trocar as que tiverem voz em destaque (Roller Fever e Can't Stop My Feet estão em dúvida).
7. **flash-estalo** tem só 1 item bom. Ainda não é exigido pelo Creator, mas falta achar mais 2 no Freesound CC0 (buscas: "snap", "flash", "camera flash").
8. **Download que pode exigir conta (não confirmado).** O Freesound costuma exigir login para baixar, e o FMA talvez também. Criar conta é decisão do dono, e quem faz o cadastro é ele.
9. **Atribuição de cortesia.** Nada aqui exige crédito. Ainda assim, recomendo citar os autores no `som/LICENCAS.md`, por boa prática e para facilitar contestações.
10. **Não avaliadas:** OpenGameArt (403) e Musopen (gravações clássicas em domínio público, útil para calmo e emocional no futuro).

---

## 6. Domínios para autorizar o download

Só estes domínios:

- `kenney.nl`: páginas dos pacotes e download dos ZIPs (Interface Sounds, UI Audio, Impact Sounds, Sci-fi Sounds e, como reserva, Digital Audio).
- `freesound.org`: download dos itens da seção 3b. **Pode exigir login.** Se o download redirecionar para outro host, como `cdn.freesound.org`, confirmar antes.
- `freemusicarchive.org` e `files.freemusicarchive.org`: download das faixas. O host exato do arquivo deve ser confirmado no primeiro download.

Nenhum outro domínio (espelhos, archive.org, GitHub) deve ser fonte de áudio. O espelho do GitHub serviu só para ler os nomes dos arquivos.
