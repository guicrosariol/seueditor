# V20 — Proposta de SFX e trilhas para os 10 estilos de nicho (para aprovação)

**Status:** proposta, **nada foi baixado**. Aguardando aprovação do dono (seção 9). **Base:** V20 (seção 7), V12 (`V12-proposta-acervo.md`), T12 (`docs/tickets/T12-proposta-acervo.md`), `pacote/som/CATALOGO.md`, `pacote/som/LICENCAS.md`.
**Pesquisa feita em:** 2026-12-08, só com leitura de páginas web: freesound.org (página de cada item), freemusicarchive.org (página de cada faixa), opengameart.org (página de cada item), kenney.nl (página de cada pacote) e, para nomes de arquivos da Kenney, o mesmo espelho de texto do V12 (`series-ai/jam-ready-assets` no GitHub).

## Resumo para decidir

- **O que é:** 18 famílias novas de SFX (**70 itens principais e 34 reservas**, uma delas gerada com o ffmpeg) e 17 climas novos de trilha (**34 faixas principais e 14 reservas**).
- **Licença:** todos os itens principais são **CC0**, lida na página do próprio item (Freesound: "Creative Commons 0"; FMA: "CC0 1.0 Universal License" e "AI generated? No"; OpenGameArt: "License(s): CC0"; Kenney: "CC0" na página do pacote). **Nenhum CC-BY, CC-BY-NC ou ND entrou como principal.** Uma reserva de bossa tem licença dupla CC-BY 3.0 **ou** CC0 (usamos a opção CC0).
- **Fontes:** SFX: 68 do Freesound e 2 da Kenney. Trilhas: 31 do FMA, 2 do Freesound (natureza) e 1 do OpenGameArt (bossa).
- **Tamanho estimado:**
  - SFX: **~+19 MB** em WAV 48 kHz 16 bit (+~6 MB com todas as reservas). Os SFX iriam de 12,2 MB para ~31 MB.
  - Trilhas: **~+118 MB** em MP3 192 kb/s, mesmo cortando cada faixa em no máximo 3 min.
  - **Isso estoura o teto de 100 MB** do acervo (`testes/acervo-som.test.ts`; hoje 80,1 MB). Só os SFX já levam a ~99 MB. **Antes de baixar, o dono precisa escolher como o acervo cresce** (seção 9, opções A–D).
- **Famílias fracas:** `bossa` (não achei bossa nova "de verdade" em CC0 com origem limpa), `noticiario` (só há uma vinheta e uma cama de programa de TV, ambas a ouvir) e `natureza` (não há música CC0 "de natureza"; a proposta usa ambiência de campo gravada). `bipe-monitor` tem itens, mas a alternativa mais limpa é **gerar o bipe** com o ffmpeg (seção 8).
- **O que fica pendente:**
  - aprovar a lista e a opção de tamanho (seção 9);
  - ouvir todos os itens antes de catalogar;
  - recortar ~40 arquivos que trazem vários sons ou são longos ("recortar"/"aparar");
  - conferir os nomes da Kenney no ZIP oficial;
  - medir BPM, viradas e loudness das trilhas depois do download (T11/T17), porque nenhuma fonte informa isso;
  - autorizar os domínios do download (seção 10).

---

## 1. Critério

É o mesmo do T12 e do V12: o arquivo vai cru dentro de um ZIP pago, então só entra **CC0** (ou domínio público declarado pelo autor).

- **Fontes aprovadas:** Freesound (só itens "Creative Commons 0" na página do item), Kenney.nl (CC0 por pacote), Free Music Archive (só faixas "CC0 1.0 Universal License" e "AI generated? No" na página da faixa) e OpenGameArt (só itens com CC0 em "License(s)").
- **CC-BY:** não entra. Como diz o T12, ele permitiria redistribuir, mas jogaria a obrigação de crédito em cada vídeo do usuário. Itens com licença dupla (CC-BY **ou** CC0) só entram pela opção CC0.
- **Fontes recusadas:** as mesmas do T12 (Pixabay, Mixkit, Sonniss, YouTube Audio Library, Incompetech, ZapSplat). Nova recusa: **FreePD.com**, que seria uma boa fonte de música em domínio público, **está fora do ar** ("Site Closed", lido em 2026-12-08).
- **Regras por item (iguais ao V12):** licença lida na página do item; fora qualquer item de origem duvidosa (biblioteca comercial, "ripped", gravação de TV, jogo ou filme), qualquer item feito por IA e qualquer arquivo abaixo de 44,1 kHz; preferência por quem descreve gravação ou síntese própria.
- **Gravação "Public Domain / Sound Recording Common Law Protection"** (gravações históricas do FMA) não entra: a proteção de gravações antigas varia por país e não vale o risco.

### Itens conferidos e excluídos nesta pesquisa

| Item | Motivo |
| --- | --- |
| Freesound 380490 (tahur1976, "NYSEBell.wav") | Seria o sino ideal do Pregão, mas a descrição é só "New York Stock Exchange Bell": sem dizer quem gravou, tem cara de gravação tirada de TV. Origem duvidosa. |
| Freesound 843711 (BurntToast48, "paintbrush") | A página diz CC0, mas a descrição diz "licensed under Creative Commons Attribution 4.0". Conflito de licença. |
| Freesound 750305 (DataJuggler, "Typewriter Bell") | A descrição diz que foi criado "using Stable Audio" (IA). |
| Freesound 843184 e 843148 (Sadiquecat, bipes de monitor) | 22,05 kHz e 16 kHz, abaixo do mínimo. O 843148 ainda diz que recria um bipe "from a youtube video". |
| Freesound 189318 (qubodup, "Glass Ding") | CC0 na página, mas a descrição remete a "CC BY attribution requirements" no perfil (o mesmo caso da R9 do V12). |
| Freesound 349662 (insanity54, "c4armed") | Imita um som do jogo Counter-Strike. |
| Freesound 382678 (mricken1, "Writing on Chalkboard") | É casca de laranja tratada para parecer giz; preferimos giz gravado. |
| Freesound 609250, 661435 | Colagens de outros sons do Freesound, sem relação com as famílias. |
| OpenGameArt "Mad Bossa" (Spring Spring) | Licença OGA-BY 3.0 ou CC0, mas é chiptune em formato `.it`, longe de bossa. |
| FMA "(esperanza) linda aflição." (oji) | CC0, mas tem 55 s e o FMA marca "Instrumental: No" (provavelmente cantada). |

---

## 2. Famílias novas e quem usa

| Família | Estilos (tickets) | Itens | Reservas |
| --- | --- | --- | --- |
| `pincel` | Estúdio Noir (V21), Diário de Cinema (V22) | 4 | 2 |
| `carimbo` | Autos (V24), Prontuário (V23) | 4 | 2 |
| `maquina-escrever` | Autos (V24), Diário de Cinema (V22) | 4 | 2 |
| `assinatura` | Autos (V24) | 4 | 2 |
| `bipe-monitor` | Prontuário (V23) | 4 | 1 (+ opção sintética) |
| `sino-pregao` | Pregão (V25), Placar (V27) | 4 | 2 |
| `ticker` | Pregão (V25), Placar (V27) | 4 | 1 |
| `cronometro` | Placar (V27), Lousa (V29) | 4 | 2 |
| `apito` | Placar (V27) | 4 | 2 |
| `anilha` | Placar (V27) | 4 | 2 |
| `giz` | Lousa (V29) | 4 | 2 |
| `apagador` | Lousa (V29) | 3 | 2 |
| `lapis-papel` | Planta Baixa (V28), Lousa (V29), Caderno de Receita (V26) | 4 | 2 |
| `regua` | Planta Baixa (V28) | 3 | 2 |
| `timer-cozinha` | Caderno de Receita (V26) | 4 | 2 |
| `taca` | Sessão (V30), Caderno de Receita (V26) | 4 | 2 |
| `tigela-tibetana` | Sessão (V30) | 4 | 2 |
| `respiracao` | Sessão (V30) | 4 | 2 |
| **Total** | | **70** | **34** |

Nenhuma delas duplica família do acervo atual (17 famílias, 104 SFX). Vizinhanças a cuidar no catálogo: `taca` × `ding-positivo` (a taça é mais suave e longa), `ticker` × `tick-sutil` (o ticker é mecânico, de letreiro ou contador), `lapis-papel` × `papel` (o papel é folha mexendo; o lápis é traço), `maquina-escrever` × `tecla-ui` (a `tecla-ui-04` já é uma tecla de máquina de escrever do yottasounds, 380143).

---

## 3. SFX propostos

Base das URLs do Freesound: `https://freesound.org/people/`. A licença foi lida na página de cada item ("Creative Commons 0"). A duração e o formato são os da página. "Recortar" quer dizer que o arquivo traz vários sons ou é longo e vamos tirar um trecho; "aparar" quer dizer cortar cauda ou silêncio.

Da Kenney, os nomes vêm do espelho `series-ai/jam-ready-assets`; a licença CC0 foi lida na página do pacote (kenney.nl/assets/impact-sounds e kenney.nl/assets/interface-sounds, "CC0 License"). A Kenney não informa a duração por arquivo, e os originais são `.ogg`.

| # | Id proposto | Família | Fonte | URL da página (Freesound: após a base) | Autor | Licença conferida | Duração | Original | Descrição | Uso |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `pincel-01` | pincel | Freesound | `BenDrain/sounds/487810/` | BenDrain | CC0 | 3,666 s (recortar 1 traço) | WAV 48 kHz 24 bit estéreo | "Paint Brush 1": pincel em superfície | Traço de pincel seco revelando título (V21) |
| 2 | `pincel-02` | pincel | Freesound | `acrober/sounds/86113/` | acrober | CC0 | 4,871 s (recortar) | AIFF 48 kHz 16 bit estéreo | "normal paint strokes": pinceladas normais | Sublinhado ou moldura com ornamento `pincel` |
| 3 | `pincel-03` | pincel | Freesound | `acrober/sounds/86112/` | acrober | CC0 | 5,305 s (recortar) | AIFF 48 kHz 16 bit estéreo | "faster paint strokes": pinceladas rápidas | Palavra de destaque entrando em pincel |
| 4 | `pincel-04` | pincel | Freesound | `Ches_Bar/sounds/650350/` | Ches_Bar | CC0 | 5,575 s (recortar) | WAV 44,1 kHz 16 bit mono | "Ink.wav": nanquim com pincel | Caligrafia, manuscrita do Diário de Cinema (V22) |
| 5 | `carimbo-01` | carimbo | Freesound | `I.fekry/sounds/470710/` | I.fekry | CC0 | 1,590 s | WAV 44,1 kHz 16 bit estéreo | "traditional rubber stamp": carimbo de borracha | Selo "DEFERIDO", carimbo do Autos (V24) |
| 6 | `carimbo-02` | carimbo | Freesound | `radwoc/sounds/256763/` | radwoc | CC0 | 1,170 s | WAV 48 kHz 24 bit estéreo | Carimbo autotintado, apertar e soltar (M/S) | Carimbo de receituário no Prontuário (V23) |
| 7 | `carimbo-03` | carimbo | Freesound | `whammy/sounds/514486/` | whammy | CC0 | 4,514 s (recortar 1 batida) | WAV 44,1 kHz 16 bit estéreo | "Office stamp", várias batidas | Variante de carimbo, evita repetição |
| 8 | `carimbo-04` | carimbo | Freesound | `Mihacappy/sounds/814249/` | Mihacappy | CC0 | 5,148 s (recortar 1 batida) | WAV 48 kHz 16 bit estéreo | Carimbo mecânico antigo com papel ("approved") | Carimbo dramático, fecho de argumento |
| 9 | `maquina-escrever-01` | maquina-escrever | Freesound | `yottasounds/sounds/380137/` | yottasounds | CC0 | 0,274 s | WAV 96 kHz 32 bit estéreo | Tecla única de máquina antiga | Entrada de palavra `datilografia` (V24) |
| 10 | `maquina-escrever-02` | maquina-escrever | Freesound | `BMacZero/sounds/160678/` | BMacZero | CC0 | 0,116 s | WAV 44,1 kHz 16 bit mono | Tecla única (tirada de gravação CC0 do tams_kp, 43560) | Variante para letra a letra |
| 11 | `maquina-escrever-03` | maquina-escrever | Freesound | `knufds/sounds/345955/` | knufds | CC0 | 2,920 s | WAV 48 kHz 16 bit mono | Sininho de margem e retorno do carro | Fim de parágrafo, troca de bloco |
| 12 | `maquina-escrever-04` | maquina-escrever | Freesound | `_stubb/sounds/406243/` | _stubb | CC0 | 1,056 s | WAV 48 kHz 24 bit mono | "Typewriter ding" de fim de linha | Ding curto sem o carro |
| 13 | `assinatura-01` | assinatura | Freesound | `ListenTonyBoy/sounds/326961/` | ListenTonyBoy | CC0 | 2,540 s | WAV 48 kHz 32 bit mono | Assinatura com caneta sobre fichas | Assinatura do advogado no fecho (V24) |
| 14 | `assinatura-02` | assinatura | Freesound | `deameon1427/sounds/173081/` | deameon1427 | CC0 | 2,226 s | WAV 44,1 kHz 32 bit estéreo | Assinatura com caneta-tinteiro | Variante mais suave |
| 15 | `assinatura-03` | assinatura | Freesound | `Mediaman57/sounds/347150/` | Mediaman57 | CC0 | 3,683 s | WAV 44,1 kHz 16 bit mono | Assinando documento, com papel no fim | Assinatura + folha |
| 16 | `assinatura-04` | assinatura | Freesound | `ffffollron/sounds/751337/` | ffffollron | CC0 | 1,498 s | WAV 48 kHz 16 bit estéreo | Caneta-tinteiro em caderno, curto | Rubrica rápida |
| 17 | `bipe-monitor-01` | bipe-monitor | Freesound | `vestibule-door/sounds/668978/` | vestibule-door | CC0 | 3,323 s (recortar 1 bipe) | WAV 44,1 kHz 24 bit mono | Bipes gerados no Audacity, como monitor | Pulso do card de dado clínico (V23) |
| 18 | `bipe-monitor-02` | bipe-monitor | Freesound | `gustavo.hanke/sounds/517508/` | gustavo.hanke | CC0 | 9,591 s (recortar 1 bipe; tirar o reverb se der) | WAV 44,1 kHz 16 bit estéreo | Bipe senoidal com intervalo de 500 ms (o autor diz "5000 hz"; conferir na escuta) | Variante |
| 19 | `bipe-monitor-03` | bipe-monitor | Freesound | `dansotak/sounds/137698/` | dansotak | CC0 | 70,4 s (recortar 1 bipe) | WAV 48 kHz 24 bit estéreo | Bipes de monitor cardíaco real | Bipe "de verdade", mais sujo |
| 20 | `bipe-monitor-04` | bipe-monitor | Freesound | `TimWalters/sounds/420477/` | TimWalters | CC0 | 0,950 s | WAV 44,1 kHz 32 bit mono | Alerta de "valor alto" para monitoramento | Alerta, dado fora da faixa (ouvir) |
| 21 | `sino-pregao-01` | sino-pregao | Freesound | `Qvantor/sounds/882928/` | Qvantor | CC0 | 4,648 s (aparar para ~2,5 s) | WAV 48 kHz 24 bit estéreo | Campainha elétrica batendo no gongo (Chisper) | Abertura do pregão, gancho (V25) |
| 22 | `sino-pregao-02` | sino-pregao | Freesound | `craigsmith/sounds/438626/` | craigsmith | CC0 | 14,196 s (aparar) | WAV 48 kHz 24 bit mono | Sino de luta de boxe, uma badalada | Início de round, fecho (V25, V27) |
| 23 | `sino-pregao-03` | sino-pregao | Freesound | `TRP/sounds/571096/` | TRP | CC0 | 9:03,663 (recortar 1 sequência) | FLAC 48 kHz 24 bit estéreo | Sino de boxe, vários toques e pulsos | Variante com repique |
| 24 | `sino-pregao-04` | sino-pregao | Freesound | `Mateusz_Chenc/sounds/520998/` | Mateusz_Chenc | CC0 | 32,792 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Sinais de sino de boxe (campainha de bicicleta editada) | Variante leve |
| 25 | `ticker-01` | ticker | Freesound | `ngruber/sounds/261244/` | ngruber | CC0 | 2:04,052 (recortar 2–3 trechos) | AIFF 44,1 kHz 16 bit estéreo | Painel split-flap de estação | Letreiro de cotação virando (V25) |
| 26 | `ticker-02` | ticker | Freesound | `revdrmr/sounds/664698/` | revdrmr | CC0 | 39,742 s (recortar) | WAV 48 kHz 32 bit mono | Contador manual (tally) de 1902 | Contador numérico subindo, placar (V27) |
| 27 | `ticker-03` | ticker | Freesound | `pbimal/sounds/534094/` | pbimal | CC0 | 0,479 s | FLAC 44,1 kHz 24 bit estéreo | Um tique de relógio de parede | Tique por dígito |
| 28 | `ticker-04` | ticker | Freesound | `JJTaynos/sounds/733929/` | JJTaynos | CC0 | 1:07 (recortar) | WAV 48 kHz 24 bit mono | Relógio de xadrez | Tempo correndo, contagem |
| 29 | `cronometro-01` | cronometro | Freesound | `gurie/sounds/368779/` | gurie | CC0 | 3,500 s (recortar) | WAV 44,1 kHz 16 bit mono | Contagem curta feita no Audacity para cronometragem esportiva | Intervalo de treino (V27) |
| 30 | `cronometro-02` | cronometro | Freesound | `vestibule-door/sounds/668985/` | vestibule-door | CC0 | 0,790 s | WAV 44,1 kHz 24 bit mono | Bipe de cronômetro antigo (Zoom H2n) | Disparo do cronômetro |
| 31 | `cronometro-03` | cronometro | Freesound | `cb9382/sounds/875010/` | cb9382 | CC0 | 0,150 s | FLAC 48 kHz 24 bit estéreo | Bipe de relógio digital | Tique de segundo, prova cronometrada (V29) |
| 32 | `cronometro-04` | cronometro | Freesound | `P%C3%B3l/sounds/385928/` | Pól | CC0 | 4,000 s | WAV 48 kHz 24 bit estéreo | Bipes de largada de rali (3, 2, 1) | Contagem regressiva |
| 33 | `apito-01` | apito | Freesound | `Rosa-Orenes256/sounds/538422/` | Rosa-Orenes256 | CC0 | 0,535 s | WAV 48 kHz 16 bit mono | Apito de árbitro curto | Corte, "falta", virada (V27) |
| 34 | `apito-02` | apito | Freesound | `Chaos-Kid/sounds/817398/` | Chaos-Kid | CC0 | 1,815 s | WAV 48 kHz 16 bit mono | Apito de treinador | Início de série |
| 35 | `apito-03` | apito | Freesound | `SpliceSound/sounds/218318/` | SpliceSound | CC0 | 3,329 s (aparar) | WAV 48 kHz 24 bit mono | Apito em ginásio (com sala) | Apito com ambiente, fim de bloco |
| 36 | `apito-04` | apito | Freesound | `connersaw8/sounds/161662/` | connersaw8 | CC0 | 0,893 s | AIFF 44,1 kHz 16 bit estéreo | "Coach" whistle | Variante curta |
| 37 | `anilha-01` | anilha | Freesound | `ZusIsKing/sounds/766862/` | ZusIsKing | CC0 | 4,596 s (recortar) | WAV 48 kHz 24 bit estéreo | Anilhas caindo na academia, forte | Impacto de número grande (V27) |
| 38 | `anilha-02` | anilha | Freesound | `ZusIsKing/sounds/766863/` | ZusIsKing | CC0 | 4,061 s (recortar) | WAV 48 kHz 24 bit estéreo | Barra voltando ao suporte | Fecho de bloco |
| 39 | `anilha-03` | anilha | Freesound | `14FPanskaBubik_Lukas/sounds/418551/` | 14FPanskaBubik_Lukas | CC0 | 2,000 s | WAV 48 kHz 24 bit estéreo | Pesos colocados no halter | Impacto médio |
| 40 | `anilha-04` | anilha | Kenney · Impact Sounds | https://kenney.nl/assets/impact-sounds · `impactPlate_heavy_000.ogg` | Kenney | CC0 (pacote) | curto | OGG | Impacto de chapa pesada (ouvir) | Impacto metálico seco |
| 41 | `giz-01` | giz | Freesound | `joedeshon/sounds/258092/` | joedeshon | CC0 | 0,094 s | WAV 44,1 kHz 16 bit estéreo | Toque de giz no quadro | Ponto, "toque" no item da lousa (V29) |
| 42 | `giz-02` | giz | Freesound | `Breviceps/sounds/447925/` | Breviceps | CC0 | 0,476 s | WAV 44,1 kHz 16 bit estéreo | Traço curto de giz | Sublinhado de giz |
| 43 | `giz-03` | giz | Freesound | `LukeUPF/sounds/233049/` | LukeUPF | CC0 | 2,815 s | WAV 44,1 kHz 24 bit estéreo | Escrita com giz | Entrada de palavra `giz` |
| 44 | `giz-04` | giz | Freesound | `Anthousai/sounds/398491/` | Anthousai | CC0 | 6,095 s (recortar) | WAV 96 kHz 24 bit estéreo | Escrita com giz, centro (Tascam DR-40) | Escrita longa, título da lousa |
| 45 | `apagador-01` | apagador | Freesound | `paulocorona/sounds/334979/` | paulocorona | CC0 | 4,336 s (recortar 1 passada) | WAV 44,1 kHz 16 bit estéreo | Apagador de lousa apagando | Limpar a lousa entre blocos (V29) |
| 46 | `apagador-02` | apagador | Freesound | `Zermonth/sounds/116637/` | Zermonth | CC0 | 18,045 s (recortar) | WAV 48 kHz 24 bit estéreo | Apagador deslizando no porta-giz | Variante |
| 47 | `apagador-03` | apagador | Freesound | `Deathbygeko/sounds/273458/` | Deathbygeko | CC0 | 13,657 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Apagador em quadro branco | Passada rápida (ouvir: é quadro branco) |
| 48 | `lapis-papel-01` | lapis-papel | Freesound | `zembacraftworks/sounds/428338/` | zembacraftworks | CC0 | 2,008 s | WAV 44,1 kHz 16 bit estéreo | Sublinhado rápido no papel | `sublinhado-desenhado`, cota (V28) |
| 49 | `lapis-papel-02` | lapis-papel | Freesound | `ani_music/sounds/632478/` | ani_music | CC0 | 0,778 s | WAV 44,1 kHz 32 bit mono | Lápis, 3 traços | Check de lista, ingrediente (V26) |
| 50 | `lapis-papel-03` | lapis-papel | Freesound | `JellyDaisies/sounds/761665/` | JellyDaisies | CC0 | 0,412 s | WAV 48 kHz 32 bit mono | Rabisco de lápis feito para UI | Seta e círculo desenhados |
| 51 | `lapis-papel-04` | lapis-papel | Freesound | `Tomoyo%20Ichijouji/sounds/211247/` | Tomoyo Ichijouji | CC0 | 1,184 s | WAV 44,1 kHz 16 bit mono | Lapiseira 0,5 em papel duro | Letra de arquiteto (V28) |
| 52 | `regua-01` | regua | Freesound | `an_na_ba_na_na/sounds/486384/` | an_na_ba_na_na | CC0 | 0,970 s | WAV 48 kHz 32 bit estéreo | Régua sobre papel | Régua encostando para traçar a cota (V28) |
| 53 | `regua-02` | regua | Freesound | `lmbubec/sounds/119793/` | lmbubec | CC0 | 0,834 s | WAV 48 kHz 24 bit estéreo | Régua de madeira na bancada | Toque de régua, medida |
| 54 | `regua-03` | regua | Freesound | `jaeger2801/sounds/559293/` | jaeger2801 | CC0 | 2,000 s (aparar) | WAV 44,1 kHz 24 bit estéreo | Régua batendo na mesa | Batida seca, número da medida |
| 55 | `timer-cozinha-01` | timer-cozinha | Freesound | `sethlind/sounds/265012/` | sethlind | CC0 | 4,103 s (aparar) | WAV 48 kHz 16 bit mono | Ding único de forninho | "Pronto!", fim da receita (V26) |
| 56 | `timer-cozinha-02` | timer-cozinha | Freesound | `Qvantor/sounds/882927/` | Qvantor | CC0 | 2,514 s | WAV 48 kHz 24 bit estéreo | Timer mecânico tocando (Chisper) | Tempo de forno |
| 57 | `timer-cozinha-03` | timer-cozinha | Freesound | `CJ4096/sounds/66717/` | CJ4096 | CC0 | 0,557 s | WAV 44,1 kHz 16 bit estéreo | Sininho do timer de corda de micro-ondas | Ding curto, passo concluído |
| 58 | `timer-cozinha-04` | timer-cozinha | Freesound | `dland/sounds/149506/` | dland | CC0 | 8,915 s (recortar o ding, ou tique + ding) | WAV 44,1 kHz 16 bit mono | Timer de cozinha: tiques e um ding | Tempo passando + fim |
| 59 | `taca-01` | taca | Freesound | `ani_music/sounds/198401/` | ani_music | CC0 | 1,591 s | WAV 44,1 kHz 32 bit estéreo | Taça de vinho tocada com hashi, cauda bonita | Sino suave de troca de bloco (V30) |
| 60 | `taca-02` | taca | Freesound | `PappaBert/sounds/417981/` | PappaBert | CC0 | 1,924 s | WAV 96 kHz 24 bit estéreo | Copo de cristal percutido | Variante mais aguda |
| 61 | `taca-03` | taca | Freesound | `Department64/sounds/544402/` | Department64 | CC0 | 4,363 s (aparar) | WAV 48 kHz 16 bit estéreo | Ressonância limpa de taça de cristal (Ré#) | Pausa, respiro entre ideias |
| 62 | `taca-04` | taca | Kenney · Interface Sounds | https://kenney.nl/assets/interface-sounds · `glass_001.ogg` | Kenney | CC0 (pacote) | curto | OGG | "glass" de interface (ouvir) | Brinde, resultado no Caderno de Receita |
| 63 | `tigela-tibetana-01` | tigela-tibetana | Freesound | `Rimych/sounds/616335/` | Rimych | CC0 | 21,097 s (aparar para ~6 s) | WAV 48 kHz 24 bit estéreo | Tigela grande, baqueta macia, close | Abertura e fecho da Sessão (V30) |
| 64 | `tigela-tibetana-02` | tigela-tibetana | Freesound | `steffcaffrey/sounds/449952/` | steffcaffrey | CC0 | 12,765 s (aparar) | WAV 44,1 kHz 24 bit estéreo | Tigela com baqueta dura, harmônico agudo | Marca de exercício |
| 65 | `tigela-tibetana-03` | tigela-tibetana | Freesound | `SamuelGremaud/sounds/518706/` | SamuelGremaud | CC0 | 35,164 s (aparar) | WAV 48 kHz 24 bit estéreo | Tigela tibetana tradicional (Zoom H4n Pro) | Variante grave |
| 66 | `tigela-tibetana-04` | tigela-tibetana | Freesound | `Coleco/sounds/59159/` | Coleco | CC0 | 27,766 s (aparar) | WAV 48 kHz 16 bit estéreo | Tigela percutida | Variante |
| 67 | `respiracao-01` | respiracao | Freesound | `rrehl/sounds/717167/` | rrehl | CC0 | 3,411 s | WAV 44,1 kHz 16 bit estéreo | Inspiração funda e expiração | Pausa guiada (V30, `movimento.respiracao`) |
| 68 | `respiracao-02` | respiracao | Freesound | `giddster/sounds/336531/` | giddster | CC0 | 18,360 s (recortar 1 ciclo) | WAV 44,1 kHz 16 bit estéreo | Respiração calma pelo nariz (Zoom H1) | Respiração de fundo, sutil |
| 69 | `respiracao-03` | respiracao | Freesound | `helenavelikaja/sounds/485402/` | helenavelikaja | CC0 | 1:23,885 (recortar 1 ciclo) | WAV 48 kHz 24 bit mono | Mulher, seis respirações lentas | Ciclo inspirar/expirar com voz feminina |
| 70 | `respiracao-04` | respiracao | Freesound | `beerre/sounds/622601/` | beerre | CC0 | 1:45,016 (recortar) | WAV 48 kHz 16 bit estéreo | Respiração relaxada, sem tratamento | Variante masculina |

### Reservas de SFX (só entram se a audição reprovar algum item acima)

| # | Família | Fonte | URL da página (Freesound: após a base) | Autor | Licença conferida | Duração | Original | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | pincel | Freesound | `saturdaysoundguy/sounds/391442/` | saturdaysoundguy | CC0 | 11,434 s (recortar) | WAV 48 kHz 24 bit mono | "Paint Brush Whoosh": serve também como whoosh texturizado |
| R2 | pincel | Freesound | `BenDrain/sounds/487815/` | BenDrain | CC0 | 6,250 s (recortar) | WAV 48 kHz 24 bit estéreo | "Paint Brush 4", mesmo autor do `pincel-01` |
| R3 | carimbo | Freesound | `eddies2000/sounds/448474/` | eddies2000 | CC0 | 5,234 s (recortar) | WAV 48 kHz 16 bit mono | Carimbo autotintado |
| R4 | carimbo | Freesound | `vladnegrila/sounds/339966/` | vladnegrila | CC0 | 23,442 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Carimbo (Behringer C4) |
| R5 | maquina-escrever | Freesound | `Nox_Sound/sounds/550340/` | Nox_Sound | CC0 | 8,676 s (recortar) | WAV 48 kHz 24 bit mono | 6 teclas e 1 retorno de carro |
| R6 | maquina-escrever | Freesound | `NHumphrey/sounds/204466/` | NHumphrey | CC0 | 1,500 s | WAV 44,1 kHz 24 bit estéreo | Ding de fim de linha de máquina real |
| R7 | assinatura | Freesound | `UnderASpell/sounds/611719/` | UnderASpell | CC0 | 1,049 s | WAV 44,1 kHz 32 bit mono | Caneta de caligrafia, assinatura rápida |
| R8 | assinatura | Freesound | `launchsite/sounds/557344/` | launchsite | CC0 | 7,080 s (recortar) | WAV 48 kHz 16 bit mono | Esferográfica em superfície dura |
| R9 | bipe-monitor | — | (gerado com o ffmpeg, seção 8) | — | sem terceiros | 0,12 s | WAV 48 kHz | Senoide limpa de ~1 kHz: a opção recomendada se a escuta reprovar os bipes acima |
| R10 | sino-pregao | Freesound | `gsparrysound/sounds/582528/` | gsparrysound | CC0 | 13,023 s (recortar) | WAV 44,1 kHz 24 bit estéreo | Campainha dupla de casa antiga |
| R11 | sino-pregao | Freesound | `EricLHansen/sounds/450595/` | EricLHansen | CC0 | 3:00 (recortar o sino do round) | WAV 48 kHz 32 bit estéreo | Academia de boxe; sino de round no meio |
| R12 | ticker | Freesound | `Sadiquecat/sounds/724066/` | Sadiquecat | CC0 | 2:16,360 (recortar) | FLAC 48 kHz 24 bit mono | Medidor de energia mecânico girando |
| R13 | cronometro | Freesound | `Musik-Fan/sounds/696048/` | Musik-Fan | CC0 | 6,000 s | WAV 44,1 kHz 16 bit estéreo | Bipes de "hora certa" antes do noticiário; serve também ao clima `noticiario` |
| R14 | cronometro | Freesound | `cb9382/sounds/875009/` | cb9382 | CC0 | 30,016 s (recortar) | FLAC 48 kHz 24 bit estéreo | Um bipe por segundo |
| R15 | apito | Freesound | `14FPanskaBubik_Lukas/sounds/418564/` | 14FPanskaBubik_Lukas | CC0 | 2,478 s | WAV 48 kHz 24 bit estéreo | Apito em sala grande |
| R16 | apito | Freesound | `strongbot/sounds/568995/` | strongbot | CC0 | 20,546 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Apito de metal, várias durações |
| R17 | anilha | Freesound | `Millavsb/sounds/197899/` | Millavsb | CC0 | 1,586 s | WAV 48 kHz 24 bit estéreo | Pesos derrubados |
| R18 | anilha | Kenney · Impact Sounds | https://kenney.nl/assets/impact-sounds · `impactMetal_heavy_000.ogg` | Kenney | CC0 (pacote) | curto | OGG | Impacto metálico pesado (ouvir) |
| R19 | giz | Freesound | `lezaarth/sounds/232420/` | lezaarth | CC0 | 5,050 s (recortar) | WAV 44,1 kHz 24 bit estéreo | Escrita na lousa (Zoom H2n) |
| R20 | giz | Freesound | `16G_Panska_Neuer_Jiri/sounds/498130/` | 16G_Panska_Neuer_Jiri | CC0 | 9,945 s (recortar) | WAV 48 kHz 24 bit estéreo | Giz batendo na lousa |
| R21 | apagador | Freesound | `serenaimago/sounds/760128/` | serenaimago | CC0 | 12,422 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Apagador batido (pó), não passado |
| R22 | apagador | Freesound | `ekfink/sounds/235504/` | ekfink | CC0 | 7,082 s (recortar) | WAV 48 kHz 24 bit mono | Borracha no bloco + mão varrendo os restos (papel, não lousa) |
| R23 | lapis-papel | Freesound | `versionsin/sounds/876971/` | versionsin | CC0 | 6,997 s (recortar) | WAV 48 kHz 16 bit estéreo | Lápis escrevendo, close |
| R24 | lapis-papel | Freesound | `Anthousai/sounds/337087/` | Anthousai | CC0 | 9,651 s (recortar) | WAV 96 kHz 24 bit estéreo | Caneta atravessando o estéreo (D→E) |
| R25 | regua | Freesound | `an_na_ba_na_na/sounds/486382/` | an_na_ba_na_na | CC0 | 3,078 s | WAV 48 kHz 32 bit estéreo | Régua sobre papel 2 |
| R26 | regua | Freesound | `lmbubec/sounds/119795/` | lmbubec | CC0 | 1,045 s | WAV 48 kHz 24 bit estéreo | Régua de madeira na bancada (C) |
| R27 | timer-cozinha | Freesound | `Kinoton/sounds/468081/` | Kinoton | CC0 | 15,844 s (recortar) | WAV 48 kHz 24 bit estéreo | Timer de ovo: 10 s de tique e toque (autor já no acervo) |
| R28 | timer-cozinha | Freesound | `maphill/sounds/204103/` | maphill | CC0 | 12,633 s (recortar) | WAV 44,1 kHz 16 bit estéreo | Timer de cozinha: tique e campainha |
| R29 | taca | Freesound | `fleurescence/sounds/573160/` | fleurescence | CC0 | 2,015 s | WAV 48 kHz 16 bit mono | Taça tocada com o dedo |
| R30 | taca | Freesound | `BogumilaMerc/sounds/835833/` | BogumilaMerc | CC0 | 2,000 s | WAV 96 kHz 24 bit mono | Duas taças finas brindando |
| R31 | tigela-tibetana | Freesound | `dersinnsspace/sounds/421829/` | dersinnsspace | CC0 | 19,386 s (aparar) | WAV 44,1 kHz 32 bit estéreo | Batida no centro; o autor pede aviso de uso, "not necessary" |
| R32 | tigela-tibetana | Freesound | `SamuelGremaud/sounds/518705/` | SamuelGremaud | CC0 | 1:00,382 (aparar) | WAV 48 kHz 24 bit estéreo | Mesmo autor do `-03` |
| R33 | respiracao | Freesound | `elle-trudgett/sounds/146769/` | elle-trudgett | CC0 | 4,702 s | WAV 44,1 kHz 16 bit mono | Inspiração cheia e expiração longa |
| R34 | respiracao | Freesound | `Unstoppable0/sounds/361869/` | Unstoppable0 | CC0 | 9,978 s (recortar) | WAV 44,1 kHz 32 bit estéreo | Respiração lenta e estável |

Também servem de reserva, sem linha própria, estes arquivos dos mesmos pacotes da Kenney: `impactPlate_heavy_001..004` e `impactPlate_medium_000..004` (anilha), `impactBell_heavy_000..004` (sino grave, ouvir para `sino-pregao`), `glass_002..006` (taça) e `switch_001..007` da Interface Sounds (ticker, ouvir). Nenhum deles está no acervo hoje.

---

## 4. Trilhas propostas (climas novos)

Todas foram conferidas na página da faixa: licença, "AI generated?" e duração. O FMA **não informa BPM nem loudness**; esses campos saem do analisador (T11) depois do download, como no T17. O campo "Instrumental" do FMA não é confiável (o T12 já anotou isso): as faixas do John Bartmann, por exemplo, vêm marcadas "Instrumental: No" sem ter voz aparente. **Toda trilha precisa ser ouvida** antes de catalogar.

Base das URLs do FMA: `https://freemusicarchive.org/music/`.

| # | Id proposto | Clima | Fonte | URL da página (FMA: após a base) | Autor | Licença conferida | Duração | Descrição | Uso (estilo) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| M1 | `hong-kong-noir` | cinematico-escuro | FMA | `John_Bartmann/Royalty-Free_Soundtrack_Music_Album_Two/hong-kong-noir/` | John Bartmann | CC0 1.0 · IA: não | 2:16 | Trilha de suspense noir | Estúdio Noir (V21) |
| M2 | `night-at-the-old-castle` | cinematico-escuro | FMA | `Ondrosik/burnout/night-at-the-old-castle/` | Ondrosik | CC0 1.0 · IA: não | 3:15 | Orquestral sombrio (Classical, Soundtrack) | Estúdio Noir, Diário de Cinema |
| M3 | `breakthrough` | piano-cinematico | FMA | `Ondrosik/whispered/breakthrough-version-2025/` | Ondrosik | CC0 1.0 · IA: não | 3:20 (aparar) | Piano de trilha (álbum "Whispered") | Diário de Cinema (V22), Estúdio Noir |
| M4 | `a-bedtime-confession` | piano-cinematico | FMA | `Ondrosik/whispered/a-bedtime-confession/` | Ondrosik | CC0 1.0 · IA: não | 4:39 (cortar em 3:00) | Piano introspectivo | Diário de Cinema (trecho `baixo` do arco) |
| M5 | `the-black-cat-mask` | pos-rock | FMA | `koi-discovery/fenty-kosmos/the-black-cat-maskmp3/` | Koi-discovery | CC0 1.0 · IA: não | 2:21 | Post-rock progressivo, instrumental | Diário de Cinema (trecho `alto`) |
| M6 | `austral-horizon` | pos-rock | FMA | `koi-discovery/vortex-temporalis/austral-horizon/` | Koi-discovery | CC0 1.0 · IA: não | 7:15 (cortar em 3:00, achar a subida) | Post-rock longo, com crescendo | Diário de Cinema |
| M7 | `burnout` | ambiente-limpo | FMA | `Ondrosik/burnout/burnout/` | Ondrosik | CC0 1.0 · IA: não | 3:16 (aparar) | Ambient eletrônico | Prontuário (V23), Planta Baixa (V28) |
| M8 | `old-key` | ambiente-limpo | FMA | `Loyalty_Freak_Music/MINIMAL_AMBIENT_BOUNCE/Loyalty_Freak_Music_-_MINIMAL_AMBIENT_BOUNCE_-_03_Old_Key/` | Loyalty Freak Music | CC0 1.0 · IA: não | 2:38 | Ambient minimal com pulso leve (mesmo álbum de 2 faixas já no acervo) | Prontuário |
| M9 | `hopeful-start` | corporativo-leve | FMA | `John_Bartmann/Royalty-Free_Soundtrack_Music_Album_Two/hopeful-start/` | John Bartmann | CC0 1.0 · IA: não | 2:12 | Trilha otimista de abertura | Autos (V24), Pregão (V25) |
| M10 | `fresh-start` | corporativo-leve | FMA | `Ondrosik/burnout/fresh-start/` | Ondrosik | CC0 1.0 · IA: não | 1:59 | Eletrônico leve | Autos, Planta Baixa |
| M11 | `busted-jazz-1` | jazz-discreto | FMA | `holiznacc0/busted-guitar-jazz/1-jazz/` | HoliznaCC0 | CC0 1.0 · IA: não | 2:02 | Guitarra jazz lo-fi (Jazz, Lounge) | Autos, Estúdio Noir |
| M12 | `jazzy-detective` | jazz-discreto | FMA | `John_Bartmann/Royalty-Free_Soundtrack_Music_Album_Two/jazzy-detective/` | John Bartmann | CC0 1.0 · IA: não | 1:49 | Jazz de detetive | Autos |
| M13 | `mirror-of-the-week-bed` | noticiario | FMA | `Ondrosik/burnout/mirror-of-the-week-music-bed-1/` | Ondrosik | CC0 1.0 · IA: não | 3:00 | Cama musical de um programa ("Mirror of the week") | Pregão (V25) (ouvir: pode não soar como telejornal) |
| M14 | `mirror-of-the-week-intro` | noticiario | FMA | `Ondrosik/burnout/mirror-of-the-week-intro/` | Ondrosik | CC0 1.0 · IA: não | 0:30 | Vinheta de abertura do mesmo programa | Abertura do Pregão |
| M15 | `hop` | acustico-alegre | FMA | `Monplaisir/Relaxing_Ukulele/Monplaisir_-_Relaxing_Ukulele_-_08_Hop/` | Monplaisir | CC0 1.0 · IA: não | 2:38 | Ukulele alegre | Caderno de Receita (V26) |
| M16 | `go-to-the-picnic` | acustico-alegre | FMA | `Loyalty_Freak_Music/POSITIVE_ATTITUDE_/Loyalty_Freak_Music_-_POSITIVE_ATTITUDE__-_01_Go_to_the_Picnic/` | Loyalty Freak Music | CC0 1.0 · IA: não | 3:07 | Folk positivo | Caderno de Receita |
| M17 | `oriental-bossa` | bossa | FMA | `John_Bartmann/chinese-valentine/oriental-bossa/` | John Bartmann | CC0 1.0 · IA: não | 2:01 | Bossa com timbre oriental (ouvir: pode soar "temática") | Caderno de Receita, Planta Baixa |
| M18 | `bossa-town` | bossa | OpenGameArt | https://opengameart.org/content/bossa-town | KarateStudios | CC0 ("License(s): CC0") | não informada (FLAC 15,7 MB) | "Beach kinda town theme" | Caderno de Receita. **Atenção:** a página pede "please credit" e traz um aviso de atribuição; o CC0 não obriga, mas é o mesmo tipo de ambiguidade da R9 do V12 |
| M19 | `it-feels-good-to-be-alive-too` | treino-eletronico | FMA | `Loyalty_Freak_Music/ROBOT_DANCE_/Loyalty_Freak_Music_-_ROBOT_DANCE__-_04_It_feels_good_to_be_alive_too/` | Loyalty Freak Music | CC0 1.0 · IA: não | 3:40 (cortar) | Eletrônico/techno instrumental (álbum que já tem 3 faixas no acervo) | Placar (V27) |
| M20 | `action-techno` | treino-eletronico | FMA | `Komiku/The_Binge_Watchers__Score_1/Komiku_-_The_Binge_Watchers_-_Score_1_-_20_Action_Techno/` | Komiku | CC0 1.0 · IA: não | 2:39 | Techno de ação | Placar |
| M21 | `handful-of-benjamins` | trap | FMA | `John_Bartmann/happy-trappy-positive-urban-beats/handful-of-benjamins/` | John Bartmann | CC0 1.0 · IA: não | 3:35 (cortar) | Trap positivo | Pregão, Placar |
| M22 | `pantheon` | trap | FMA | `holiznacc0/phonk-aura-farming/pantheon/` | HoliznaCC0 | CC0 1.0 · IA: não | 3:12 (cortar) | Phonk instrumental | Placar, Pregão |
| M23 | `panama-lounge` | lounge | FMA | `John_Bartmann/hot-equatorial-night/panama-lounge/` | John Bartmann | CC0 1.0 · IA: não | 3:22 (cortar) | Lounge latino | Planta Baixa (V28) |
| M24 | `chillin-with-a-drink` | lounge | FMA | `Loyalty_Freak_Music/TO_CHILL_AND_STAY_AWAKE/Loyalty_Freak_Music_-_TO_CHILL_AND_STAY_AWAKE_-_03_Chillin_with_a_drink_at_the_club/` | Loyalty Freak Music | CC0 1.0 · IA: não | 3:42 (cortar) | Jazz eletrônico de clube | Planta Baixa, Estúdio Noir |
| M25 | `play-house-music` | house-suave | FMA | `play-house/music/music-4/` | Play House | CC0 1.0 · IA: não | 1:47 | House minimal | Planta Baixa |
| M26 | `play-house-game` | house-suave | FMA | `play-house/songs-1/game-3/` | Play House | CC0 1.0 · IA: não | 3:08 (cortar) | House minimal | Planta Baixa, Pregão |
| M27 | `mundane` | lo-fi-estudo | FMA | `holiznacc0/lo-fi-and-chill/mundane/` | HoliznaCC0 | CC0 1.0 · IA: não | 2:38 | Lo-fi hip-hop | Lousa (V29) |
| M28 | `creature-comforts` | lo-fi-estudo | FMA | `holiznacc0/lo-fi-and-chill/creature-comforts/` | HoliznaCC0 | CC0 1.0 · IA: não | 2:54 | Lo-fi instrumental | Lousa |
| M29 | `morning-meditation` | ambiente-calmo | FMA | `Ondrosik/burnout/morning-meditation-2/` | Ondrosik | CC0 1.0 · IA: não | 12:09 (cortar em 3:00) | Ambient New Age | Sessão (V30) |
| M30 | `dreamscape` | ambiente-calmo | FMA | `holiznacc0/space-sleep-meditation/dreamscape/` | HoliznaCC0 | CC0 1.0 · IA: não | 21:59 (cortar em 3:00) | Ambient de meditação | Sessão |
| M31 | `on-a-breeze` | piano-suave | FMA | `John_Bartmann/softly-boldly-with-a-piano/on-a-breeze/` | John Bartmann | CC0 1.0 · IA: não | 1:58 | Piano leve | Sessão, Prontuário |
| M32 | `sunday-evening` | piano-suave | FMA | `Ondrosik/whispered/sunday-evening/` | Ondrosik | CC0 1.0 · IA: não | 1:07 | Piano curto | Sessão |
| M33 | `floresta-passaros` | natureza | Freesound | `greysound/sounds/547923/` | greysound | CC0 | 1:53,153 | Ambiência de floresta com pássaros, limpa no iZotope RX (WAV 48 kHz 24 bit estéreo) | Sessão, Caderno de Receita (cama sob a fala) |
| M34 | `riacho-passaros` | natureza | Freesound | `gluckose/sounds/333986/` | gluckose | CC0 | 1:16,000 | Riacho no bosque com pássaros, par de Rode NT5 (WAV 44,1 kHz 16 bit estéreo) | Sessão |

### Reservas de trilhas

| # | Clima | Fonte | URL da página (FMA: após a base) | Autor | Licença conferida | Duração | Nota |
| --- | --- | --- | --- | --- | --- | --- | --- |
| MR1 | cinematico-escuro | FMA | `John_Bartmann/100-ambient-atmospheric-soundtracks-straylight-drones-collection/broken-suspense-master/` | John Bartmann | CC0 1.0 · IA: não | 4:04 | Drone de suspense |
| MR2 | piano-cinematico | FMA | `Ondrosik/whispered/whispered/` | Ondrosik | CC0 1.0 · IA: não | 2:30 | Faixa-título do álbum de piano |
| MR3 | pos-rock | FMA | `holiznacc0/rock-montage/americana-1/` | HoliznaCC0 | CC0 1.0 · IA: não | 1:35 | Marcada Post-Rock/Americana; curta |
| MR4 | jazz-discreto | FMA | `holiznacc0/busted-guitar-jazz/3-jazz/` | HoliznaCC0 | CC0 1.0 · IA: não | 2:42 | Mesmo álbum do M11 |
| MR5 | acustico-alegre | FMA | `Monplaisir/Relaxing_Ukulele/Monplaisir_-_Relaxing_Ukulele_-_01_Red_Hair_Blue_Sky/` | Monplaisir | CC0 1.0 · IA: não | 2:16 | Ukulele |
| MR6 | bossa | FMA | `TRG_Banks/Return_to_Dreamland/Lost_in_Brazil/` | TRG Banks | CC0 1.0 · IA: não | 4:27 | Eletrônico com pegada latina, não é bossa pura |
| MR7 | bossa | OpenGameArt | https://opengameart.org/content/bossa-shop-theme-in-low-fi-and-hd | SpringySpringo | **CC-BY 3.0 ou CC0** (usar a opção CC0) | não informada | Feita com samples do BandLab; "Credit isn't required" |
| MR8 | treino-eletronico | FMA | `Loyalty_Freak_Music/ROLLER_DISCO_DANCE_DANCE/Loyalty_Freak_Music_-_ROLLER_DISCO_DANCE_DANCE_-_07_Sweat_Time_/` | Loyalty Freak Music | CC0 1.0 · IA: não | 2:07 | Disco-rock; o mesmo álbum tem faixas "talvez cantadas" (T12) |
| MR9 | trap | FMA | `John_Bartmann/moody-beats/its-a-trap/` | John Bartmann | CC0 1.0 · IA: não | 1:24 | Trap sombrio, curto |
| MR10 | house-suave | FMA | `holiznacc0/power-pop/retro-synths/` | HoliznaCC0 | CC0 1.0 · IA: não | 3:42 | Disco/synth |
| MR11 | lo-fi-estudo | FMA | `holiznacc0/public-domain-lofi/theta-frequency-lofi-chill-calm/` | HoliznaCC0 | CC0 1.0 · IA: não | 2:06 | Mesmo álbum das 4 faixas lo-fi do acervo |
| MR12 | piano-suave | FMA | `holiznacc0/background-music/drifting-piano/` | HoliznaCC0 | CC0 1.0 · IA: não | 1:50 | Piano |
| MR13 | piano-suave | FMA | `John_Bartmann/softly-boldly-with-a-piano/winter-rain/` | John Bartmann | CC0 1.0 · IA: não | 2:45 | Piano |
| MR14 | natureza | FMA | `holiznacc0/public-domain-lofi/birds-lofi-chill/` | HoliznaCC0 | CC0 1.0 · IA: não | 2:49 | Lo-fi com pássaros: alternativa **musical** ao campo gravado |

---

## 5. Contagem final por família e clima

**SFX**

| Família | Novos | Kenney / Freesound | Reservas |
| --- | --- | --- | --- |
| pincel | 4 | 0 / 4 | 2 |
| carimbo | 4 | 0 / 4 | 2 |
| maquina-escrever | 4 | 0 / 4 | 2 |
| assinatura | 4 | 0 / 4 | 2 |
| bipe-monitor | 4 | 0 / 4 | 1 (gerado) |
| sino-pregao | 4 | 0 / 4 | 2 |
| ticker | 4 | 0 / 4 | 1 |
| cronometro | 4 | 0 / 4 | 2 |
| apito | 4 | 0 / 4 | 2 |
| anilha | 4 | 1 / 3 | 2 |
| giz | 4 | 0 / 4 | 2 |
| apagador | 3 | 0 / 3 | 2 |
| lapis-papel | 4 | 0 / 4 | 2 |
| regua | 3 | 0 / 3 | 2 |
| timer-cozinha | 4 | 0 / 4 | 2 |
| taca | 4 | 1 / 3 | 2 |
| tigela-tibetana | 4 | 0 / 4 | 2 |
| respiracao | 4 | 0 / 4 | 2 |
| **Total** | **70** | **2 / 68** | **34** |

O acervo de SFX passaria de 104 para **174** em 35 famílias.

**Trilhas:** 34 principais em 17 climas novos (2 por clima): 31 do FMA, 2 do Freesound (natureza) e 1 do OpenGameArt (bossa). Por autor: John Bartmann 7, Ondrosik 9, HoliznaCC0 5, Loyalty Freak Music 4, Play House 2, Koi-discovery 2, Monplaisir 1, Komiku 1, KarateStudios 1, greysound 1, gluckose 1. O acervo de trilhas passaria de 15 para **49** e de 12 para 29 climas (sem contar `natureza`, que é ambiência).

---

## 6. Estimativa de tamanho

**SFX**, com as durações **depois** de recortar e aparar (estimadas):

| Família | Soma aproximada |
| --- | --- |
| pincel, carimbo, maquina-escrever, assinatura | ~20 s |
| bipe-monitor, ticker, cronometro, apito | ~14 s |
| sino-pregao, anilha | ~18 s |
| giz, apagador, lapis-papel, regua | ~16 s |
| timer-cozinha, taca | ~16 s |
| tigela-tibetana (4 × ~6 s) | ~24 s |
| respiracao (4 × ~4,5 s) | ~18 s |
| **Total dos 70** | **~126 s** |

Em WAV 48 kHz 16 bit, o estéreo ocupa 192 KB/s e o mono 96 KB/s. Cerca de 70% das fontes são estéreo, então a média fica perto de 160 KB/s.

| Conjunto | Tamanho aproximado |
| --- | --- |
| 70 SFX novos | **~19 MB** |
| + 34 reservas, se todas entrarem | ~6 MB |
| SFX hoje | 12,2 MB |
| **SFX depois** | **~31 MB** |

**Trilhas**, em MP3 192 kb/s (24 KB/s) como as de hoje, com cada faixa cortada em **no máximo 3:00**: as 34 somam ~84 min, ou **~118 MB**.

| Acervo | Hoje | Só SFX | SFX + trilhas |
| --- | --- | --- | --- |
| No disco | 80,1 MB | ~99 MB | **~217 MB** |
| Teto do teste | 100 MB | no limite | **2,2× o teto** |

---

## 7. Riscos e pendências

1. **Teto de 100 MB** (seção 9): é o ponto que trava o download.
2. **Audição obrigatória.** Os itens da Kenney marcados "(ouvir)" foram escolhidos pelo nome. Os ~40 itens "recortar"/"aparar" precisam de escolha manual do trecho.
3. **Autores sintéticos.** `sino-pregao-01` e `timer-cozinha-02` são do Qvantor (síntese no Chisper, como no V12). Com eles, o Qvantor chega a 13 itens no acervo. Se o dono preferir diluir, troque por `R10` e `R27`.
4. **Bipes "gerados no Audacity"** (`bipe-monitor-01`, `-02`) são senoides que qualquer um faria. É mais limpo gerar o nosso (seção 8) e deixar o Freesound só para o bipe "sujo" de monitor real (`-03`).
5. **Concentração de autores nas trilhas:** John Bartmann e Ondrosik somam 16 das 34. Os dois publicam em CC0 de forma consistente (todas as faixas abertas tinham CC0 e "IA: não").
6. **Faixas talvez cantadas:** o FMA marca "Instrumental: No" em todas as do John Bartmann, do Monplaisir e de 4 da Loyalty Freak Music. Ouvir e trocar as que tiverem voz em destaque.
7. **Climas fracos:** `bossa` (M17 pode soar "temática"; M18 tem pedido de crédito), `noticiario` (cama e vinheta de um programa, não de telejornal) e `natureza` (ambiência, não música). Se a escuta reprovar, a saída é deixar esses climas apontarem para climas vizinhos (`bossa` → `lounge` ou `acustico-alegre`; `noticiario` → `corporativo-leve` + `cronometro`/R13).
8. **BPM, viradas e loudness** das trilhas: nenhuma fonte informa. Saem do T11 depois do download; o `cortar_na_batida` do Placar (V27) depende disso.
9. **Faixas longas** (M6, M29, M30 e as de 3:15 a 3:42) serão cortadas em até 3:00 com fade, na catalogação.
10. **Formatos:** 2 itens FLAC, 4 AIFF e 1 com 96 kHz/32 bit serão convertidos para WAV 48 kHz 16 bit pelo `ferramentas/catalogar-som.ts`, como já é feito. Nenhum principal é MP3.
11. **Download do Freesound e do FMA exige login.** Sem login, o V12 usou a prévia pública HQ (MP3) e o arquivo público do player do FMA (`LICENCAS.md`, "Como foi baixado"). Criar conta é decisão do dono.
12. **Catálogo e código.** As 18 famílias e os 17 climas precisam entrar no vocabulário controlado (`CATALOGO.md`, `catalogo.schema.json` e o que valida `familia` e `clima`) antes de catalogar.
13. **Atribuição de cortesia:** como no T12 e no V12, citar autor e URL no `som/LICENCAS.md`, inclusive dos itens que pedem crédito sem obrigar (M18, R31).

---

## 8. Alternativa sintética para bipes

`bipe-monitor` e parte de `cronometro` são senoides puras. Dá para gerar no build, sem terceiros e sem licença, com o ffmpeg que o `motor.ts` já resolve. Exemplo de bipe de monitor de ~1 kHz, 120 ms, com ataque e queda curtos:

```
ffmpeg -f lavfi -i "sine=frequency=1000:duration=0.12" -af "afade=t=in:d=0.005,afade=t=out:st=0.09:d=0.03" -ar 48000 -ac 1 bipe-monitor-sint-01.wav
```

Variações de 880 Hz, 1000 Hz e 1200 Hz dariam 3 arquivos (~70 KB no total). Recomendo isso como **base** da família, com o `bipe-monitor-03` (monitor real) como textura. A licença seria a do próprio produto, anotada no `LICENCAS.md` como "gerado".

---

## 9. Ponto que precisa de você: aprovar antes de baixar

**1. Aprovar a lista de SFX** (70 itens + reservas). Sozinha, ela leva o acervo a ~99 MB, encostado no teto.

**2. Escolher como o acervo cresce**, porque as trilhas não cabem:

| Opção | O que é | Acervo no disco | Custo |
| --- | --- | --- | --- |
| **A** | Subir o teto para ~230 MB e manter as 34 faixas | ~217 MB | O ZIP quase triplica: download mais lento para o comprador |
| **B** | Só 1 faixa por clima novo (17), cortada em 2:00 e em MP3 160 kb/s | ~99 + ~41 = **~140 MB** | Ainda pede teto de ~150 MB; menos variedade |
| **C** | Pacote de nicho separado: o ZIP principal fica como está (+ SFX), e as trilhas dos 10 estilos vão num segundo ZIP opcional, baixado só por quem usa os estilos de nicho | ~99 MB + ~118 MB à parte | Um passo a mais na instalação; o agente precisa saber se o pacote está presente |
| **D** | Reaproveitar climas: apontar `lo-fi-estudo` para as 4 lo-fi do acervo, `corporativo-leve` para `minimal-tech`, `ambiente-calmo` para `calmo`, etc., e baixar só os climas sem par (~10 climas × 1 faixa) | ~99 + ~29 = **~128 MB** | Estilos novos soam mais parecidos com os antigos |

Minha recomendação: **C** se o produto aceitar um segundo download; senão **D** com teto em 130 MB.

**3. Decidir sobre os casos ambíguos:** M18 (Bossa Town, CC0 com "please credit"), MR7 (licença dupla) e se `natureza` pode ser ambiência gravada em vez de música.

**4. Aprovar a alternativa sintética** para os bipes (seção 8).

**5. Login:** confirmar se o download segue sem conta (prévia HQ do Freesound e arquivo do player do FMA, como no V12) ou se você cria as contas.

---

## 10. Domínios para autorizar o download

Só estes:

- `freesound.org` e `cdn.freesound.org`: SFX da seção 3 e as 2 ambiências de natureza. **Pode exigir login.**
- `freemusicarchive.org` e `files.freemusicarchive.org`: trilhas da seção 4. **O botão de download exige login;** o V12 usou o arquivo público do player.
- `kenney.nl`: ZIPs dos pacotes Impact Sounds e Interface Sounds (já baixados no V12; dá para reaproveitar os originais em `testes/saidas/v12/baixados/`, se ainda existirem).
- `opengameart.org`: só se M18 ou MR7 forem aprovados.

Se algum download redirecionar para outro host, confirmar antes. Nenhum outro domínio deve ser fonte de áudio. O espelho do GitHub serviu só para ler os nomes dos arquivos da Kenney.
