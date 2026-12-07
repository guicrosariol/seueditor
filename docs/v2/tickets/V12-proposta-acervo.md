# V12 — Proposta de ampliação do acervo de SFX (para aprovação)

**Status:** aprovada pelo dono ("Aprovo os dois") e baixada em 2026-12-07: os 56 itens principais, com uma troca (o 808 do Simonaudiosuite, 449696, reprovado na escuta, deu lugar à reserva R4). Catalogação em `ferramentas/som/curadoria.json` e `pacote/som/LICENCAS.md`. **Base:** V12, T12 (`docs/tickets/T12-proposta-acervo.md`), `pacote/som/CATALOGO.md`.
**Pesquisa feita em:** 2026-12-07, só com leitura de páginas web (kenney.nl, freesound.org e, para nomes de arquivos da Kenney, um espelho de texto no GitHub).

## Resumo para decidir

- **O que é:** 56 SFX novos e 9 reservas, para o acervo passar de 48 para **104 SFX** em 17 famílias. Cinco famílias são novas: `tecla-ui`, `envio-ui`, `notificacao`, `papel` e `camera`.
- **Fontes:** 42 itens do Freesound (todos conferidos na página: "Creative Commons 0") e 14 da Kenney (CC0 por pacote). Nas reservas, 8 são do Freesound e 1 da Kenney.
- **Tamanho:** cerca de **+7 MB** em WAV 48 kHz 16 bit (+9 MB com as reservas). Os SFX vão de 5,5 MB para ~12,5 MB e o acervo inteiro para ~80 MB, abaixo do teto de 100 MB.
- **O que fica pendente:**
  - ouvir todos os itens antes de catalogar;
  - recortar 15 arquivos que trazem vários sons (anotados como "recortar");
  - conferir os nomes da Kenney no ZIP oficial;
  - login no Freesound para baixar (o cadastro é com o dono);
  - autorizar os domínios para o download (seção 7).

---

## 1. Critério

É o mesmo do T12: o arquivo vai cru dentro de um ZIP pago, então só entra **CC0**.

- **Fontes aprovadas:** Kenney.nl (CC0 por pacote; https://kenney.nl/support diz que "all game assets on the asset pages are public domain licensed (CC0)") e Freesound.org (só itens marcados "Creative Commons 0" na página do item).
- **Fontes recusadas:** Pixabay, Mixkit, Sonniss, YouTube Audio Library, Incompetech e ZapSplat, pelos motivos do T12.
- **Regras por item do Freesound:**
  - a licença foi lida na página do item;
  - fora qualquer item com "zapsplat" ou de origem duvidosa (biblioteca comercial, "ripped", jogo ou filme);
  - nada abaixo de 44,1 kHz;
  - preferência por autores que descrevem gravação ou síntese própria.
- **Itens conferidos e excluídos nesta pesquisa:**
  - 173110 (martinbeltov): 32 kHz;
  - 528764 (lartti): a descrição diz "ripped from speech";
  - 268084 (LordHannes): "Created from Logic Samples", origem de terceiros;
  - 474686 (The-Sacha-Rush): sem descrição da origem e com link para portfólio comercial.

---

## 2. Lacunas do acervo atual

| Família | Hoje | Meta | Faltam |
| --- | --- | --- | --- |
| `tecla-ui` (nova) | 0 | 6 | 6 |
| `click-ui` | 5 | 8 | 3 |
| `envio-ui` (nova) | 0 | 4 | 4 |
| `notificacao` (nova) | 0 | 5 | 5 |
| `whoosh-curto` | 4 | 10 | 6 |
| `whoosh-longo` | 5 | 8 | 3 |
| `impacto-grave` | 4 | 8 | 4 |
| `glitch` | 4 | 8 | 4 |
| `riser` | 4 | 7 | 3 |
| `papel` (nova) | 0 | 5 | 5 |
| `camera` (nova) | 0 | 5 | 5 |
| `flash-estalo` | 1 | 4 | 3 |
| `swoosh-texto` | 3 | 6 | 3 |
| `pop-seco` | 5 | 7 | 2 |
| `tick-sutil`, `ding-positivo`, `erro-seco` | 13 | 13 | 0 |
| **Total** | **48** | **104** | **56** |

**Por que a densidade pede mais variantes.** No modo `intenso` (V11) há um evento visual a cada 1 a 2 s. Num vídeo de 60 s, são 30 a 60 SFX. Se a família mais usada (whoosh-curto) tiver só 4 arquivos, cada um toca 8 ou mais vezes, e o ouvido percebe a repetição. A regra de rotação do V12 é não repetir o mesmo arquivo em sequência e espaçar as repetições. Para isso, as famílias mais usadas precisam de 8 a 10 variantes. As famílias de mockup de interface (tecla, clique, envio, notificação) e de colagem (papel, câmera) cobrem os blocos do V08 e do V09, que hoje não têm som próprio.

---

## 3. Itens propostos

Base das URLs do Freesound: `https://freesound.org/people/`. A licença foi lida na página de cada item ("Creative Commons 0"). A duração e o formato são os da página. "Recortar" quer dizer que o arquivo traz vários sons e vamos tirar um deles. "Aparar" quer dizer cortar a cauda longa (reverb ou silêncio).

Da Kenney, os nomes vêm do espelho `series-ai/jam-ready-assets`. A licença CC0 foi lida na página de cada pacote. A Kenney não informa a duração por arquivo, e os originais são `.ogg`.

| # | Família | Arquivo proposto | Fonte | URL da página (Freesound: após a base) | Autor | Licença lida | Duração | Original | Uso (bloco / evento) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | tecla-ui | `tecla-ui-01.wav` | Freesound | `bigmonmulgrew/sounds/378085/` | bigmonmulgrew | CC0 | 0,307 s | WAV 44,1 kHz 16 bit estéreo | Tecla forte; letra a letra em texto digitado (V08) |
| 2 | tecla-ui | `tecla-ui-02.wav` | Freesound | `bigmonmulgrew/sounds/378084/` | bigmonmulgrew | CC0 | 0,371 s | WAV 44,1 kHz 16 bit estéreo | Tecla média; digitação em terminal ou chat |
| 3 | tecla-ui | `tecla-ui-03.wav` | Freesound | `bigmonmulgrew/sounds/378083/` | bigmonmulgrew | CC0 | 0,592 s (aparar) | WAV 44,1 kHz 16 bit estéreo | Tecla suave; digitação rápida sem cansar |
| 4 | tecla-ui | `tecla-ui-04.wav` | Freesound | `yottasounds/sounds/380143/` | yottasounds | CC0 | 0,271 s | WAV 96 kHz 32 bit estéreo | Barra de espaço; fim de palavra, "enter" leve |
| 5 | tecla-ui | `tecla-ui-05.wav` | Freesound | `Capt.Jack/sounds/813210/` | Capt.Jack | CC0 | 0,394 s | WAV 44,1 kHz 16 bit mono | Tecla grande; "enter" de busca ou prompt |
| 6 | tecla-ui | `tecla-ui-06.wav` | Freesound | `Silvacine/sounds/243630/` | Silvacine | CC0 | 27,8 s (recortar 1 toque) | WAV 48 kHz 16 bit estéreo | Tecla de Mac (teclado fino); UI clean |
| 7 | click-ui | `click-ui-06.wav` | Kenney · UI Audio | https://kenney.nl/assets/ui-audio · `click4.ogg` | Kenney | CC0 (pacote) | curto | OGG | Clique de botão em mockup |
| 8 | click-ui | `click-ui-07.wav` | Kenney · UI Audio | idem · `click5.ogg` | Kenney | CC0 (pacote) | curto | OGG | Clique de cursor |
| 9 | click-ui | `click-ui-08.wav` | Kenney · Interface Sounds | https://kenney.nl/assets/interface-sounds · `click_002.ogg` | Kenney | CC0 (pacote) | curto | OGG | Toque em app (tap) |
| 10 | envio-ui | `envio-ui-01.wav` | Freesound | `Qvantor/sounds/879792/` | Qvantor | CC0 | 0,671 s | WAV 48 kHz 24 bit estéreo | "Message Sent Swoosh": mensagem enviada, upload |
| 11 | envio-ui | `envio-ui-02.wav` | Freesound | `Froey_/sounds/760370/` | Froey_ | CC0 | 0,600 s | WAV 44,1 kHz 16 bit mono | Pop de boca gravado; balão de chat enviado |
| 12 | envio-ui | `envio-ui-03.wav` | Freesound | `Qvantor/sounds/878245/` | Qvantor | CC0 | 0,242 s | WAV 48 kHz 24 bit estéreo | "UI Bubble Pop": bolha de chat aparecendo, like |
| 13 | envio-ui | `envio-ui-04.wav` | Kenney · Interface Sounds | https://kenney.nl/assets/interface-sounds · `maximize_002.ogg` | Kenney | CC0 (pacote) | curto | OGG | Envio curtinho (ouvir) |
| 14 | notificacao | `notificacao-01.wav` | Freesound | `GabrielAraujo/sounds/242502/` | GabrielAraujo | CC0 | 0,422 s | WAV 44,1 kHz 16 bit mono | Notificação de celular, pop-up de app |
| 15 | notificacao | `notificacao-02.wav` | Freesound | `Qvantor/sounds/878254/` | Qvantor | CC0 | 0,632 s | WAV 48 kHz 24 bit estéreo | "UI Toast Notification": arpejo curto de sininho |
| 16 | notificacao | `notificacao-03.wav` | Freesound | `Qvantor/sounds/879789/` | Qvantor | CC0 | 1,087 s | WAV 48 kHz 24 bit estéreo | "Kalimba Notification": três notas, tom amigável |
| 17 | notificacao | `notificacao-04.wav` | Kenney · Digital Audio | https://kenney.nl/assets/digital-audio · `twoTone1.ogg` | Kenney | CC0 (pacote) | curto | OGG | Ping de dois tons |
| 18 | notificacao | `notificacao-05.wav` | Kenney · Digital Audio | idem · `twoTone2.ogg` | Kenney | CC0 (pacote) | curto | OGG | Ping de dois tons (variante) |
| 19 | whoosh-curto | `whoosh-curto-05.wav` | Freesound | `Kinoton/sounds/427979/` | Kinoton | CC0 | 14,3 s (13 whooshes; recortar o 1º) | WAV 48 kHz 24 bit estéreo | Vara de bambu gravada; entrada de elemento |
| 20 | whoosh-curto | `whoosh-curto-06.wav` | Freesound | `Kinoton/sounds/427979/` | Kinoton | CC0 | idem (recortar outro) | idem | Saída de elemento, troca de cena |
| 21 | whoosh-curto | `whoosh-curto-07.wav` | Freesound | `susssounds/sounds/752068/` | susssounds | CC0 | 54,8 s (vários; recortar um curto) | WAV 48 kHz 24 bit estéreo | Whoosh grave curto (feito no Serum) |
| 22 | whoosh-curto | `whoosh-curto-08.wav` | Freesound | `ironcross32/sounds/582896/` | ironcross32 | CC0 | 0,852 s (aparar) | WAV 48 kHz 16 bit estéreo | Whoosh descendente; saída ou fecho |
| 23 | whoosh-curto | `whoosh-curto-09.wav` | Freesound | `Qvantor/sounds/878248/` | Qvantor | CC0 | 0,215 s | WAV 48 kHz 24 bit estéreo | "Micro swish": card, swipe, cortes muito rápidos |
| 24 | whoosh-curto | `whoosh-curto-10.wav` | Freesound | `DJT4NN3R/sounds/449996/` | DJT4NN3R | CC0 | 2,678 s (aparar a cauda) | WAV 44,1 kHz 16 bit estéreo | Whoosh médio, de passagem |
| 25 | whoosh-longo | `whoosh-longo-06.wav` | Freesound | `xkeril/sounds/701104/` | xkeril | CC0 | 2,316 s (aparar para ~1,5 s) | WAV 48 kHz 16 bit estéreo | Ar real em estéreo (E→D); transição de tela cheia |
| 26 | whoosh-longo | `whoosh-longo-07.wav` | Freesound | `Kinoton/sounds/558826/` | Kinoton | CC0 | 4,051 s (aparar) | WAV 48 kHz 24 bit estéreo | "Deep Whoosh #6": grave, de passagem; título |
| 27 | whoosh-longo | `whoosh-longo-08.wav` | Freesound | `susssounds/sounds/752068/` | susssounds | CC0 | 54,8 s (recortar um longo) | WAV 48 kHz 24 bit estéreo | Chegada de B-roll gráfico |
| 28 | impacto-grave | `impacto-grave-05.wav` | Freesound | `Simonaudiosuite/sounds/449696/` | Simonaudiosuite | CC0 | 5,517 s (aparar para < 2 s) | WAV 44,1 kHz 24 bit mono | 808 com reverb; gancho, número grande |
| 29 | impacto-grave | `impacto-grave-06.wav` | Freesound | `uzerx/sounds/59537/` | uzerx | CC0 | 0,397 s | WAV 44,1 kHz 16 bit mono | Sub curto (feito no Audacity); virada seca |
| 30 | impacto-grave | `impacto-grave-07.wav` | Freesound | `breo2012/sounds/268608/` | breo2012 | CC0 | 1,831 s | WAV 44,1 kHz 16 bit estéreo | Sub de Roland Juno-106; fim de bloco |
| 31 | impacto-grave | `impacto-grave-08.wav` | Kenney · Sci-fi Sounds | https://kenney.nl/assets/sci-fi-sounds · `lowFrequency_explosion_001.ogg` | Kenney | CC0 (pacote) | curto | OGG | Impacto grave (par do `_000` já em uso) |
| 32 | glitch | `glitch-05.wav` | Freesound | `Qvantor/sounds/881737/` | Qvantor | CC0 | 0,689 s | WAV 48 kHz 24 bit estéreo | "Glitch UI Blip": HUD, erro tech |
| 33 | glitch | `glitch-06.wav` | Freesound | `Qvantor/sounds/881756/` | Qvantor | CC0 | 0,882 s | WAV 48 kHz 24 bit estéreo | "TV Static Burst": corte com estática |
| 34 | glitch | `glitch-07.wav` | Freesound | `The-Sacha-Rush/sounds/657824/` | The-Sacha-Rush | CC0 | 0,909 s | WAV 44,1 kHz 16 bit estéreo | "Tech Glitch 12 Short Hit": transição tech |
| 35 | glitch | `glitch-08.wav` | Kenney · Sci-fi Sounds | https://kenney.nl/assets/sci-fi-sounds · `computerNoise_000.ogg` | Kenney | CC0 (pacote) | curto | OGG | Ruído de computador; tela, terminal |
| 36 | riser | `riser-05.wav` | Freesound | `johnjohnfm/sounds/832275/` | johnjohnfm | CC0 | 8,971 s (recortar ~3 s até o pico) | WAV 48 kHz 32 bit estéreo | Riser EDM; antes de drop |
| 37 | riser | `riser-06.wav` | Freesound | `reathance/sounds/503818/` | reathance | CC0 | 19,912 s (recortar ~3 s) | WAV 44,1 kHz 16 bit estéreo | Sweep ascendente; revelação |
| 38 | riser | `riser-07.wav` | Freesound | `AudioPapkin/sounds/760187/` | AudioPapkin | CC0 | 9,962 s (recortar ~3 s) | WAV 96 kHz 32 bit estéreo | "Riser Hit sfx 115": subida com batida no fim |
| 39 | papel | `papel-01.wav` | Freesound | `SpaceJoe/sounds/484968/` | SpaceJoe | CC0 | 0,476 s | WAV 44,1 kHz 16 bit estéreo | Virar página baixinho; troca de recorte |
| 40 | papel | `papel-02.wav` | Freesound | `WasabiWielder/sounds/334201/` | WasabiWielder | CC0 | 0,680 s | WAV 48 kHz 16 bit estéreo | Papel amassando; nota ou recorte saindo |
| 41 | papel | `papel-03.wav` | Kenney · RPG Audio | https://kenney.nl/assets/rpg-audio · `bookFlip1.ogg` | Kenney | CC0 (pacote) | curto | OGG | Folhear livro; colagem (V09) |
| 42 | papel | `papel-04.wav` | Kenney · Casino Audio | https://kenney.nl/assets/casino-audio · `card-slide-1.ogg` | Kenney | CC0 (pacote) | curto | OGG | Papel deslizando; recorte entrando |
| 43 | papel | `papel-05.wav` | Kenney · Casino Audio | idem · `card-shove-1.ogg` | Kenney | CC0 (pacote) | curto | OGG | Recorte empurrado ou batendo na mesa |
| 44 | camera | `camera-01.wav` | Freesound | `tnk/sounds/538142/` | tnk | CC0 | 0,418 s | WAV 44,1 kHz 16 bit estéreo | Obturador Pentax K20D; foto, print |
| 45 | camera | `camera-02.wav` | Freesound | `lamendoz57/sounds/877266/` | lamendoz57 | CC0 | 5,957 s (recortar 1 disparo) | WAV 48 kHz 24 bit estéreo | Obturador mecânico (Minolta anos 70); foto analógica |
| 46 | camera | `camera-03.wav` | Freesound | `jeiteerei/sounds/790442/` | jeiteerei | CC0 | 17,295 s (recortar 1 disparo) | WAV 96 kHz 24 bit estéreo | Obturador de mirrorless (Sony A7IV); congelar quadro |
| 47 | camera | `camera-04.wav` | Freesound | `paytonfrost/sounds/719672/` | paytonfrost | CC0 | 39,24 s (recortar 1 disparo) | WAV 48 kHz 24 bit mono | Obturador de Sony A7III; print de tela |
| 48 | camera | `camera-05.wav` | Freesound | `semccab/sounds/154374/` | semccab | CC0 | 9,596 s (recortar 1 disparo) | WAV 48 kHz 24 bit estéreo | Obturador rápido; sequência de fotos |
| 49 | flash-estalo | `flash-estalo-02.wav` | Freesound | `Vrymaa/sounds/734667/` | Vrymaa | CC0 | 17,238 s (recortar 1 estalo) | WAV 48 kHz 16 bit mono | Estalo seco de chicote de couro; flash de transição |
| 50 | flash-estalo | `flash-estalo-03.wav` | Freesound | `dylanperitz/sounds/452363/` | dylanperitz | CC0 | 9,026 s (recortar o flash) | WAV 48 kHz 24 bit estéreo | Flash de câmera descartável; flash branco |
| 51 | flash-estalo | `flash-estalo-04.wav` | Kenney · Impact Sounds | https://kenney.nl/assets/impact-sounds · `impactGlass_light_000.ogg` | Kenney | CC0 (pacote) | curto | OGG | Estalo brilhante de vidro (ouvir) |
| 52 | swoosh-texto | `swoosh-texto-04.wav` | Freesound | `Qvantor/sounds/878250/` | Qvantor | CC0 | 0,331 s | WAV 48 kHz 24 bit estéreo | "UI Panel Slide In": texto deslizando e parando |
| 53 | swoosh-texto | `swoosh-texto-05.wav` | Freesound | `videofueralle/sounds/614163/` | videofueralle | CC0 | 1,347 s (aparar) | WAV 48 kHz 16 bit estéreo | Swish de mangueira gravado (E→D); legenda cinética |
| 54 | swoosh-texto | `swoosh-texto-06.wav` | Kenney · Interface Sounds | https://kenney.nl/assets/interface-sounds · `minimize_002.ogg` | Kenney | CC0 (pacote) | curto | OGG | Varredura curta (ouvir) |
| 55 | pop-seco | `pop-seco-06.wav` | Freesound | `hollandm/sounds/691907/` | hollandm | CC0 | 0,500 s | WAV 44,1 kHz 16 bit estéreo | Pop de boca gravado; palavra saltando |
| 56 | pop-seco | `pop-seco-07.wav` | Kenney · Interface Sounds | https://kenney.nl/assets/interface-sounds · `pluck_001.ogg` | Kenney | CC0 (pacote) | curto | OGG | Pop pinçado; entrada de card |

### Reservas (só entram se a audição reprovar algum item acima)

| # | Família | Fonte | URL da página (Freesound: após a base) | Autor | Licença lida | Duração | Original | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | tecla-ui | Freesound | `5ro4/sounds/609534/` | 5ro4 | CC0 | 31,463 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Teclas soltas de teclado mecânico |
| R2 | notificacao | Freesound | `Rickplayer/sounds/530482/` | Rickplayer | CC0 | 0,327 s | **MP3** 124 kbps mono | Só se faltar; origem em MP3 |
| R3 | whoosh-longo | Freesound | `Qvantor/sounds/877976/` | Qvantor | CC0 | 0,871 s | WAV 48 kHz 24 bit estéreo | "Swish Swipe Short"; também serve para whoosh-curto |
| R4 | impacto-grave | Kenney · Impact Sounds | https://kenney.nl/assets/impact-sounds · `impactPunch_heavy_001.ogg` | Kenney | CC0 (pacote) | curto | OGG | Par do `_000` já em uso |
| R5 | riser | Freesound | `rubenrox/sounds/487698/` | rubenrox | CC0 | 24,0 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Granular feito de outros sons do Freesound: origem menos limpa |
| R6 | papel | Freesound | `gfrog/sounds/144110/` | gfrog | CC0 | 1,727 s (aparar) | WAV 96 kHz 16 bit estéreo | Página de caderno espiral |
| R7 | camera | Freesound | `chungus43A/sounds/846172/` | chungus43A | CC0 | 5,21 s (recortar) | **MP3** 209 kbps, 48 kHz | Obturador Canon; origem em MP3 |
| R8 | flash-estalo | Freesound | `juanstrydom2002/sounds/655045/` | juanstrydom2002 | CC0 | 7,9 s (recortar) | WAV 44,1 kHz 24 bit estéreo | Flash e obturador juntos |
| R9 | pop-seco | Freesound | `qubodup/sounds/792928/` | qubodup | CC0 | 0,121 s | WAV 48 kHz 16 bit mono | A página diz CC0, mas a descrição remete a "CC BY attribution requirements" no perfil. Só usar depois de esclarecer |

Também servem de reserva, sem linha própria, estes arquivos dos mesmos pacotes da Kenney:
- `click_003..005` (Interface Sounds) e `mouserelease1` (UI Audio), para clique;
- `maximize_003..009`, para envio;
- `threeTone1/2` (Digital Audio) e `bong_001` (Interface Sounds), para notificação;
- `computerNoise_001..003` (Sci-fi Sounds), para glitch;
- `bookFlip2/3` (RPG Audio) e `card-slide-2..8` (Casino Audio), para papel;
- `scroll_001..005`, para swoosh-texto;
- `drop_001/003/004`, para pop.

---

## 4. Contagem final por família

| Família | Hoje | Novos | Total | Kenney / Freesound (novos) |
| --- | --- | --- | --- | --- |
| tecla-ui | 0 | 6 | 6 | 0 / 6 |
| click-ui | 5 | 3 | 8 | 3 / 0 |
| envio-ui | 0 | 4 | 4 | 1 / 3 |
| notificacao | 0 | 5 | 5 | 2 / 3 |
| whoosh-curto | 4 | 6 | 10 | 0 / 6 |
| whoosh-longo | 5 | 3 | 8 | 0 / 3 |
| impacto-grave | 4 | 4 | 8 | 1 / 3 |
| glitch | 4 | 4 | 8 | 1 / 3 |
| riser | 4 | 3 | 7 | 0 / 3 |
| papel | 0 | 5 | 5 | 3 / 2 |
| camera | 0 | 5 | 5 | 0 / 5 |
| flash-estalo | 1 | 3 | 4 | 1 / 2 |
| swoosh-texto | 3 | 3 | 6 | 1 / 2 |
| pop-seco | 5 | 2 | 7 | 1 / 1 |
| tick-sutil | 5 | 0 | 5 | — |
| ding-positivo | 4 | 0 | 4 | — |
| erro-seco | 4 | 0 | 4 | — |
| **Total** | **48** | **56** | **104** | **14 / 42** |

Mais 9 reservas (8 do Freesound e 1 da Kenney). A nova família `camera` e a `flash-estalo` ficam próximas: a câmera é o clique mecânico do obturador, e o flash é o estalo brilhante da transição.

---

## 5. Estimativa de tamanho

Durações **depois** de recortar e aparar (estimadas para os itens longos e para os da Kenney):

| Família | Soma aproximada |
| --- | --- |
| tecla-ui | ~2,0 s |
| click-ui | ~0,5 s |
| envio-ui | ~1,9 s |
| notificacao | ~3,1 s |
| whoosh-curto | ~2,7 s |
| whoosh-longo | ~4,2 s |
| impacto-grave | ~5,5 s |
| glitch | ~3,3 s |
| riser | ~9,0 s |
| papel | ~2,8 s |
| camera | ~2,0 s |
| flash-estalo | ~1,2 s |
| swoosh-texto | ~1,5 s |
| pop-seco | ~0,6 s |
| **Total dos 56** | **~40 s** |

Em WAV 48 kHz 16 bit, o estéreo ocupa 192 KB/s e o mono 96 KB/s. A maioria das fontes do Freesound é estéreo.

| Conjunto | Tamanho aproximado |
| --- | --- |
| 56 novos | **~7 MB** |
| + 9 reservas (~12 s), se todas entrarem | ~2 MB |
| SFX hoje | 5,5 MB |
| **SFX depois** | **~12,5 MB** (~14,5 MB com as reservas) |
| Acervo inteiro (trilhas 67,9 MB + SFX) | **~80 MB** no disco, abaixo do teto de 100 MB |

Os WAV comprimem cerca de 23% no ZIP. O ganho real no ZIP fica perto de +5,5 MB.

---

## 6. Riscos e pendências

1. **Nomes da Kenney** vieram do espelho `series-ai/jam-ready-assets` (pastas `kenney-*/audio/Audio/`), não do ZIP oficial. Conferir no download. A listagem da Interface Sounds foi lida em duas partes: o `tick_003` não aparece e existe `toggle_001..004`.
2. **Audição obrigatória.** Os itens da Kenney marcados "(ouvir)" foram escolhidos pelo nome (`maximize_002`, `minimize_002`, `impactGlass_light_000`, `pluck_001`). Os 15 itens "recortar" precisam de escolha manual do trecho.
3. **Concentração no Qvantor.** São 8 itens novos e 3 antigos, todos sintetizados no Chisper (o autor publica preset por preset). Não há sinal de IA, mas o autor publica muito e rápido. Se o dono preferir diluir, troque `envio-ui-03` pelo `maximize_003` da Kenney e `glitch-06` pelo `computerNoise_001`.
4. **Origem a ouvir com atenção:**
   - `whoosh-curto-07` e `whoosh-longo-08` (susssounds): um comentário pediu ao autor que reconfirmasse a autoria, e ele respondeu que o som é dele.
   - R5 (rubenrox) é granular feito de sons do próprio Freesound.
   - R9 (qubodup) tem CC0 na página, mas a descrição fala em CC BY.
5. **Arquivos em MP3** (R2 e R7) só como reserva. Os itens principais são todos WAV, menos os da Kenney, que são OGG como no T12.
6. **Taxas acima de 48 kHz** (96 kHz, 32 bit) serão convertidas para 48 kHz 16 bit pelo `ferramentas/catalogar-som.ts`, como já é feito.
7. **Login no Freesound:** o download costuma exigir conta. Criar a conta é decisão do dono, e quem faz o cadastro é ele.
8. **Catálogo e código.** As 5 famílias novas precisam entrar no vocabulário controlado (`CATALOGO.md`, `catalogo.schema.json` e o que valida `familia`) antes de catalogar. Isso fica para a implementação do V12.
9. **Atribuição de cortesia:** como no T12, citar autor e URL no `som/LICENCAS.md`.

---

## 7. Domínios para autorizar o download

Só estes:

- `kenney.nl`: ZIPs dos pacotes Interface Sounds, UI Audio, Digital Audio, Impact Sounds, Sci-fi Sounds, RPG Audio e Casino Audio.
- `freesound.org` e `cdn.freesound.org`: download dos itens da seção 3. **Pode exigir login.** Se o download redirecionar para outro host, confirmar antes.

Nenhum outro domínio deve ser fonte de áudio. O espelho do GitHub serviu só para ler os nomes dos arquivos da Kenney.
