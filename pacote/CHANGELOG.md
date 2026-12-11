# Changelog do Seu Editor

Todas as mudanças do pacote ficam registradas aqui. A versão segue o [versionamento semântico](https://semver.org/lang/pt-BR/) (`MAIOR.MENOR.CORREÇÃO`) e é a mesma de `versao.json` e do nome do ZIP.

- **MAIOR:** muda algo que quebra projetos, estilos ou perfis já salvos.
- **MENOR:** recurso novo (bloco, estilo, comando) sem quebrar o que existe.
- **CORREÇÃO:** conserto sem mudar o comportamento esperado.

## [Não lançado] - v2

Os 14 estilos (V20–V30). A versão e a data entram quando o dono aprovar a v2.

### Adicionado
- Instalador Windows x64 com runtime portátil, entrada PowerShell/CMD e Git Bash, lançadores por shell e recuperação de atualizações. Suporte em validação: Windows 10 (1809+)/11, CPU com AVX2 para transcrição.
- Empacotamento universal ou por plataforma (`--plataforma windows|macos|universal`), com verificação PE32+ x64 do transcritor Windows.
- 10 estilos de nicho, além dos 4 de base (Dinâmico/Creator, Editorial, Tech/Mono e Pop/Cor):
  - **Estúdio Noir:** história pessoal com virada.
  - **Diário de Cinema:** mini-documentário com B-roll.
  - **Prontuário:** saúde.
  - **Autos:** direito.
  - **Pregão:** finanças.
  - **Caderno de Receita:** culinária.
  - **Placar:** treino.
  - **Planta Baixa:** imóveis e arquitetura.
  - **Lousa:** aulas e concursos.
  - **Sessão:** psicologia e bem-estar.

  Cada um traz a sua paleta, as suas fontes livres (OFL), a sua legenda, os seus blocos exclusivos e o seu traço nas ilustrações.
- `estilo sugerir` e `estilo regras`: o agente sugere o estilo pelo roteiro e pelo perfil e confere as regras do nicho (CFM, OAB, CVM, CRP…). As regras só avisam.
- Credencial no perfil (`perfil salvar --conselho --uf --registro --especialidade --rqe`) e o bloco `assinatura-profissional`.
- Fundação dos estilos (V20):
  - texturas de fundo;
  - traços à mão;
  - legenda em escada, pilha e `composicao`, com âncoras no peito, no arco sobre a cabeça, no topo e no cenário;
  - texto preso ao cenário;
  - deriva lenta da câmera;
  - arco emocional de looks e trilha;
  - som original do B-roll.
- Ilustrações novas: coração, dente, coluna, balança, documento, termômetro do mercado, globo, célula, eixo de gráfico, ingredientes, utensílios e roda de emoções.

### Corrigido
- O QA de texto encostado na borda olha só a parte visível do texto (o número gigante com tarja não reprova mais).

## [0.1.1] - 2026-12-06

Correções da bateria de testes com vídeos reais (T24).

### Corrigido
- Legenda com contraste: ela procura sozinha um fundo em que dá para ler (sai de cima de roupa ou parede clara), também sobre prints e cenas em tela cheia, e o plano pode fixar a altura só de um vídeo.
- Legenda que não repete a ênfase: enquanto um texto na tela repete o que a pessoa fala, a legenda some e volta quando ele sai. Em lista, card de número e CTA, somem só as palavras repetidas; o resto da frase continua na tela.
- "Legenda menor" e "legenda maior" mudam todas as frases na mesma proporção, inclusive as compridas.
- Tarja automática atrás dos textos sem fundo próprio quando o fundo do vídeo não dá contraste.
- Trilha variada: a música muda entre as que combinam com o clima do vídeo, e o plano pode escolher uma.
- Card de número não encosta na borda durante a contagem.
- Gancho com destaque de várias palavras, pontuação certa ao corrigir a transcrição e callout apontando para cabeça, testa, olhos ou boca.

### Adicionado
- QA novo: contraste dos textos na tela e texto encostado na borda.
- O `compor` mostra as preferências da legenda e do visual que aplicou; o `mixar` mostra só as de áudio.
- Guia de quanto mudar a legenda ("um pouco", padrão, "muito") e aviso de que um vídeo feito antes de uma atualização pode ter pequenas diferenças quando é ajustado.

## [0.1.0] - 2026-12-06

Primeira versão (v1, fatia vertical).

### Adicionado
- Instalador `instalar.sh` para o Claude (aba Code), o OpenAI Codex e o Google Antigravity, com atualização que preserva os dados do usuário.
- Runtime portátil em `Documentos/Seu Editor/.motor/`: Node 22, ffmpeg 9.1, `whisper-cli` 1.9.6 (embutido), modelo `large-v3-turbo` q5, HyperFrames 0.10.15, Chrome headless e MediaPipe (modelos embutidos).
- Skills `seueditor` (edição do vídeo, ajustes e memória) e `seueditor-instalar` (dependências, autoteste, marca e estilo), e o subagente opcional de QA visual.
- Pipeline: entrada e normalização (HDR para SDR, 30 fps), transcrição com timestamps por palavra, cortes, rastreamento de rosto e máscara, folhas de quadros, extras (B-roll e prints), análise de música, composição, prévia, render, mixagem a −14 LUFS e QA automático.
- Estilo Dinâmico/Creator com 13 blocos de motion, 3 deles guiados pelo rosto.
- Acervo de som com 15 trilhas e 48 SFX em CC0.
