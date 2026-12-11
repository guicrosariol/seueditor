# Seu Editor — Decisões de Implementação (v1)

Decisões fechadas em 2026-12-04, depois da sessão de alinhamento sobre o [planejamento](./planejamento.md). Quando este arquivo e o planejamento divergirem, **vale este arquivo**.

## Produto e público
- **D1.** Produto pago para criadores brasileiros. Skills e conversa em PT-BR; a transcrição fica no idioma original do vídeo.
- **D2.** Só fontes de licença aberta (Google Fonts). Trilhas e SFX só de licença livre com redistribuição permitida.

## Hosts e portabilidade
- **D3.** Roda em três hosts: **app desktop do Claude (aba Code)**, **OpenAI Codex** e **Google Antigravity**. Os três têm acesso local à máquina do usuário.
- **D4.** O núcleo é 100% portátil: `SKILL.md` + `references/` + scripts chamados pelo shell. Subagentes podem ser usados como otimização (QA em paralelo, catalogação), mas toda skill funciona sem eles. Um adaptador gera a definição dos subagentes no formato de cada host. **Sem hooks** e sem recursos exclusivos de um host (por exemplo, os Artifacts do Claude).
- **D5.** Só macOS Apple Silicon na v1. O instalador é organizado para receber um caminho de Windows depois.

## Instalação, runtime e atualização
- **D6.** O ZIP traz `LEIA-ME-AGENTE.md` e `instalar.sh` na raiz. O usuário diz "instale isso", o agente lê o arquivo e roda o script, que instala as skills **em todos os hosts que encontrar** e cria `Documentos/Seu Editor/`. Depois, a skill `seueditor-instalar` cuida das dependências, do autoteste, da marca e do estilo.
- **D7.** O runtime é portátil e autocontido em `Documentos/Seu Editor/.motor/`, **sem sudo e sem Homebrew**: Node 22 LTS (tarball), ffmpeg/ffprobe estáticos baixados na instalação, `whisper-cli` arm64 compilado por nós e embutido no ZIP, modelo `large-v3-turbo` q5 baixado na instalação e o Chrome headless do HyperFrames/Puppeteer. Os scripts **sempre** usam o `.motor/` e nunca o PATH.
- **D8.** O pacote fica separado dos dados do usuário. O `.motor/` (runtime, scripts, estilos-base, blocos, acervo de som) é substituído a cada atualização. `perfil.md`, `aprendizado.md`, `estilos/` (os personalizados), `recebidos/`, `projetos/` e `prontos/` nunca são tocados. Atualizar é mandar o ZIP novo e dizer "atualize".

## Engenharia
- **D9.** Scripts determinísticos em **TypeScript sem build** (type stripping nativo do Node 22), expostos como `seueditor <comando> ... --json`. O agente fica com o julgamento: decupagem, plano editorial, composição e QA visual. Não há backend nem app próprio.
- **D10.** O repositório tem `pacote/` (o que vai no ZIP), `docs/`, `ferramentas/` (gerar ZIP, curar blocos, catalogar áudio, compilar whisper) e `testes/`. O corpus de vídeos fica fora do git.

## Pipeline
- **D11. Normalização na entrada:** o original fica intocado em `recebidos/`. A cópia de trabalho tem rotação aplicada, **HDR convertido para SDR** (conversão de tons de HLG/Dolby Vision para BT.709), **30 fps constantes**, 1080×1920, H.264 com keyframes frequentes e áudio 48 kHz. Uma fonte de baixa resolução é ampliada e o usuário recebe um aviso.
- **D12. Só vídeo vertical na entrada.** Se chegar vídeo horizontal, o agente avisa que ainda não é suportado e pede uma versão vertical, sem tentar recortar.
- **D13. Transcrição:** whisper.cpp local, `large-v3-turbo` q5, com timestamps por palavra. Se os timestamps forem imprecisos, há realinhamento com `silencedetect`.
- **D14. Cortes padrão (moderados):** silêncios acima de ~400 ms são cortados, deixando ~120 ms de respiro. Em repetições (retake), fica a **última** tentativa. Tropeços isolados entre pausas saem. Pausas dramáticas (depois de virada ou pergunta) ficam. Os parâmetros vivem no `estilo.json`, e ajustes do usuário vão para `aprendizado.md`.
- **D15. Vários clipes por edição:** clipes de fala unidos na ordem de envio. O agente confirma no chat se a fala sugerir outra ordem.
- **D16. Extras na v1:** o agente descreve cada extra (folha de quadros do B-roll, a imagem do print) e o encaixa no trecho da fala sobre aquele assunto. O direcionamento do usuário sempre vence. Prints entram como `tela_cheia` com movimento leve ou como card `sobreposto`. B-roll entra em `tela_cheia` **sem o áudio original** e com a legenda mantida. Na dúvida, o agente pergunta.
- **D17. Música do usuário:** substitui a do catálogo. Um script analisa curva de loudness, BPM aproximado e viradas/drops, gerando os mesmos metadados do catálogo.
- **D18. Rastreamento:** MediaPipe **Face Landmarker + Selfie Segmenter** em WASM, dentro do Chrome headless já instalado (sem Python), com amostragem de ~10 fps, interpolação e suavização. O resultado é `rosto.json` mais a máscara da pessoa. Ele alimenta as zonas proibidas para gráficos e legendas, o punch-in centrado nos olhos, os blocos que seguem o rosto e o QA de colisão.
- **D19. Prévia:** servidor de preview do HyperFrames em `localhost`, com fallback para MP4 rascunho em 540p. A decisão de qual vira padrão sai dos testes com usuários.
- **D20. MP4 final:** 1080×1920, 30 fps, H.264 High com CRF ~18, AAC 48 kHz a 192 kbps, -14 LUFS e pico abaixo de -1 dBTP.

## Escopo da v1 (fatia vertical)
- **D21.** Saída só em 9:16, com **1 estilo (Dinâmico/Creator)**.
- **D22.** São **13 blocos** curados a partir do registry do HyperFrames e adaptados ao contrato:
  1. legenda palavra-ativa;
  2. título cinético de gancho;
  3. ênfase tipográfica de palavra-chave;
  4. card de número com contador;
  5. lista progressiva;
  6. comparação antes/depois;
  7. punch-in/zoom suave centrado nos olhos;
  8. transição seca com flash;
  9. barra de progresso ambiente;
  10. card de CTA com `@` e logo;
  11. **texto atrás da pessoa** (segmentação);
  12. **callout ancorado ao rosto**;
  13. **spotlight/vinheta que segue o rosto**.
- **D23.** Acervo próprio de cerca de 15 trilhas e 40 SFX de licença livre, catalogados à mão.
- **D24.** Fica fora da v1: saídas 16:9 e 1:1, entrada horizontal com reframe, Windows e os outros 4 estilos-base.

## Decisões posteriores
- **D25. Estilo como acabamento (2026-12-09).** O estilo muda como o bloco fica (cores, fontes, textura, render das ilustrações, som, legenda), não quais blocos entram. **Por quê:** o dono achou as edições repetitivas: cada guia de nicho fechava um cardápio de blocos e o planejador repetia sempre os mesmos (no Estúdio Noir, 4 pranchetas num vídeo de 57 s); o estilo limitava o que aparecia na tela. **Como fica:**
  - qualquer bloco do catálogo entra em qualquer estilo, com o acabamento do estilo ativo; os blocos desenhados para um estilo levam `estilo_origem` no catálogo e entram em todos os outros;
  - só os 12 efeitos de caráter forte (glitch, neon, scanlines, grão, rasgo, título de impacto, texto espalhado, contorno, clones, HUD, fitas) mantêm a lista `estilos`; fora dela o `compor` recusa, a menos de `forcar_estilo` com nota. A trava vale nos 13 estilos;
  - assinatura com teto: os blocos de origem do estilo ativo entram nos momentos mais fortes, no máximo 1 a cada 30 s (aviso `assinatura-excesso`);
  - variedade: com 6 ou mais eventos visuais, tipos diferentes ÷ eventos abaixo de 0,5 dá o aviso `densidade-variedade`. A meta de direção é escolher, para cada frase, o bloco que melhor a conta, de todo o catálogo;
  - padrões de cena e ilustrações valem em todos os estilos (o render do estilo dá o acabamento);
  - as regras de conteúdo de um bloco (número só da fala, fonte da lei, selo de ilustrativo, conta conferida) vão com ele para qualquer estilo; as regras de direção (vermelho escasso, looks, credencial do nicho) ficam no estilo delas.
- **D26. Sem 3D; o real vem do B-roll (2026-12-09).** O 3D em Three.js (spike `spike-3d`, ticket V32) fica de fora do produto. **Por quê:** o dono prefere mostrar a coisa de verdade (o prédio, o bairro, o produto) com B-roll a reconstruí-la em 3D; o spike mostrou ganho visual restrito (o mapa ficou pior), 170 KB no ZIP e exceções no validador. **Como fica:**
  - quando a fala mostra uma coisa real e específica (o imóvel, o lugar, o produto, o procedimento), o agente pede o B-roll ou a foto ao criador na proposta (D27); com o material, ele entra em `tela_cheia` ou numa colagem;
  - sem material, seguem as ilustrações vetoriais do V18 e os blocos (2D, com o acabamento do estilo); o agente não inventa material;
  - o V32 fica descartado; a branch `spike-3d` foi apagada; o relatório ficou em `docs/spikes/spike-3d.md`.
- **D27. Proposta antes de montar (2026-12-09).** Depois de transcrever, cortar e planejar, o agente mostra ao criador o plano em palavras simples (quando, o que ele fala, o que entra: texto, animação, câmera, cor, B-roll) e **espera** a resposta antes de criar cenas e compor. **Por quê:** o dono quer que o criador discuta o vídeo no chat antes do render e mande o B-roll onde a IA sugeriu, em vez de receber uma prévia pronta e só então pedir ajustes. **Como fica:**
  - `seueditor proposta <p>` lê o `decupagem.json` (sem exigir as cenas) e devolve a tabela pronta para o chat e a lista de vídeos pedidos; grava `proposta.md` no projeto;
  - no plano, `sugestao` (o que entra, em palavras do criador) em eventos, layouts e looks, e `broll_sugerido` no evento da fala que mostra uma coisa real (no máximo 3 por vídeo); o evento é a alternativa sem o vídeo, e sai do plano quando o vídeo chega como extra;
  - o criador pode pular a proposta ("faz direto"); se for sempre assim, vira nota no aprendizado.

## Critérios de "v1 pronta"

**Extensão Windows em validação (2026-12-09):** o pedido de continuar o instalador do chat Antigravity `640840ed-f637-4f59-ade2-a8abc5591350` amplia o escopo originalmente restrito a macOS em D5/D24. A implementação Windows x64 usa o mesmo contrato portátil de D7/D8; não representa aprovação de lançamento. Estado, critérios e limitações em [`windows/tasks.md`](windows/tasks.md) e [`windows/README.md`](windows/README.md).
1. O setup instala do zero numa **conta de usuário separada do macOS** e o autoteste passa.
2. Os 3 vídeos do corpus, mais um caso com extras e música própria, passam de ponta a ponta no Claude (aba Code) com o QA automático verde.
3. O dono do produto aprova os vídeos ("parece produtora").
4. Um teste rápido do fluxo completo funciona no Codex e no Antigravity.
5. Um ciclo de ajuste gera a `v2` e grava a preferência em `aprendizado.md`.
