# Seu Editor — Planejamento de Fluxo e Arquitetura de Edição

Documento de referência para o funcionamento do **Seu Editor**, alinhado ao fluxo em [`fluxo.excalidraw`](./fluxo.excalidraw).

> **Decisões de implementação da v1:** ver [`decisoes.md`](./decisoes.md) (prevalece sobre este documento em caso de divergência). Tickets em [`tickets/`](./tickets/README.md). O objetivo é estruturar um editor de vídeo operado por agente que entregue resultado **realmente profissional, dinâmico e consistente com a marca**, sem parecer template repetido.

---

## 1. Visão e Princípios do Produto

O usuário final **não sabe programar e não precisa mexer em pastas ou linhas do tempo complexas**. Ele envia o material bruto pelo chat, informa o que quer e recebe uma edição com cara de produtora — com ritmo, motion pertinente ao que está sendo falado, legendas legíveis e áudio bem mixado.

### Princípios-chave
1. **Edição guiada pelo conteúdo, não por timers fixos:** o motion só entra quando reforça o que está sendo dito. Alternar momentos densos e momentos limpos (respiro) é o que gera percepção de ritmo profissional.
2. **Repertório híbrido (pronto + adaptável + sob medida):** nunca prender o agente a templates fechados, nem fazê-lo reinventar a roda do zero a cada cena.
3. **Estilos desacoplados dos componentes:** estilos são sistemas de *design tokens*, física de movimento e assinatura sonora; os componentes de motion herdam esses tokens automaticamente.
4. **Autocorreção antes de mostrar ao usuário:** o agente inspeciona visualmente quadros e áudio antes de gerar a prévia e antes de entregar o MP4 final.
5. **Evolução contínua:** ajustes que revelam gosto pessoal viram memória persistente aplicada automaticamente nos próximos vídeos.

---

## 2. Fluxo Completo (Usuário e Agente)

O fluxo é dividido em dois momentos distintos para evitar retrabalho: **Setup inicial (1ª vez)** e **Uso recorrente (a cada vídeo)**.

```mermaid
flowchart LR
    subgraph Setup["Setup inicial (1ª vez)"]
        A1["Instala ZIP, verifica\ndependências e testa"] --> A2["Configura e salva marca,\nestilo e pasta de trabalho"]
        A1 -. "Falha / permissão" .-> E1["Orienta usuário e retenta"]
    end

    subgraph Recorrente["Produção de cada vídeo (recorrente)"]
        B1["Preserva original, carrega\nmarca/memória e analisa"] --> B2["Transcreve com tempos e\npreserva a fala original"]
        B1 -. "Sem áudio / inválido" .-> E2["Avisa e orienta no chat"]
        B2 --> B3["Marca pausas, repetições\ne tropeços para corte"]
        B3 --> B4["Aplica cortes e salva\na linha do tempo"]
        B4 --> B5["Planeja edição: gancho,\nmotion, zooms e ritmo"]
        B5 --> B6["Aplica reframe, layout,\nmotion e legendas (safe zones)"]
        B6 --> B7["Trata voz, aplica trilha\n(ducking) e SFX"]
        B7 --> B8{"Confere cortes, sincronia,\nlegendas, safe zones e áudio"}
        B8 -. "Achou erro? Corrige antes" .-> B7
        B8 -- "Tudo ok" --> B9["Mostra prévia no navegador\n(fallback: prévia no chat)"]
        B9 --> B10{"Prévia aprovada?"}
        B10 -- "Ajustes" --> B11["Aplica ajustes na camada\nafetada (v2, v3...)"]
        B11 --> B8
        B11 -. "Aprende" .-> M1["Salva preferências aprendidas\n(próximos vídeos)"]
        B10 -- "Sim" --> B12["Renderiza versão\naprovada em MP4"]
        B12 --> B13["Verifica MP4 final\ne entrega no chat"]
        B13 -. "Ajuste pós-MP4 ou\noutro formato" .-> B11
    end

    A2 -. "1ª vez" .-> B1
```

### Detalhamento das fases

| Fase | Papel do Usuário | Papel do Agente |
| --- | --- | --- |
| **1. Setup inicial** | Envia o ZIP; define marca (nome, `@`, logo, cores, fontes) e escolhe ou cria um estilo. | Instala dependências (Node, ffmpeg, motor de render), verifica tudo com teste automatizado, cria pasta de trabalho e salva perfil + estilo. |
| **2. Entrada (recorrente)** | Envia um ou mais vídeos, extras (B-rolls, prints, músicas), formato (9:16, 16:9, 1:1) e direcionamento opcional. | Copia o bruto sem alterar o original, carrega marca + estilo + memória aprendida, valida codec/áudio e analisa enquadramento/rosto. |
| **3. Decupagem técnica** | — | Transcreve com timestamps por palavra no idioma original; marca pausas longas, repetições e tropeços; aplica cortes e salva a timeline base. |
| **4. Planejamento editorial** | — | Lê a transcrição cortada + quadros do vídeo e gera o plano da edição (gancho, momentos de motion, zooms, respiros, clima de trilha). |
| **5. Camadas Visual & Áudio** | — | Aplica reframe, layout, componentes/cenas de motion e legendas (respeitando *safe zones*); depois trata voz, insere trilha com *ducking* e SFX sincronizados. |
| **6. Conferência (QA)** | — | Inspeciona frames renderizados e níveis de áudio contra o checklist de qualidade. Se detectar erro, corrige antes de exibir. |
| **7. Revisão e Aprendizado** | Revisa a prévia (navegador ou chat), pede ajustes ou aprova. | Aplica ajustes apenas a partir da camada afetada (corte, visual ou áudio), versiona (`v2`, `v3`) e grava preferências duradouras na memória. |
| **8. Render e Pós-entrega** | Recebe o MP4 final (e pode pedir ajuste pós-MP4 ou outra versão/formato). | Renderiza MP4 final, valida o arquivo entregue e disponibiliza no chat. |

---

## 3. Arquitetura em 4 Camadas para Edição Profissional

Para garantir qualidade de estúdio sem perder flexibilidade, o sistema se apoia em quatro camadas desacopladas:

### Camada 1 — Motor de Renderização e Ferramentas
- **Renderização baseada em Web (HTML + CSS + SVG + JS/GSAP via HyperFrames):** é o motor ideal para edição dirigida por IA porque o agente domina layout responsivo, tipografia, gráficos vetoriais e curvas de animação com precisão de frame, sem depender de templates fechados ou plugins pagos.
- **Processamento de mídia local (ffmpeg / ffprobe):** normalização de áudio, filtros de voz, *ducking*, extração de folhas de quadros (para o agente "enxergar" o vídeo bruto e o renderizado) e empacotamento final em MP4.
- **Transcrição local com timestamps por palavra:** essencial para cortes limpos, sincronia de legenda palavra por palavra e disparo preciso de motion no instante em que uma palavra-chave é falada.

---

### Camada 2 — Repertório Híbrido de Motion (Regra dos 3 Níveis)

Evita os dois extremos que arruínam edições automáticas: *só templates prontos* (fica repetitivo/engessado) e *só geração do zero* (instável, lento e inconsistente).

O agente segue uma hierarquia de decisão por cena:

1. **Nível 1 — Reusar do repertório base (código editável):**
   - Manter uma biblioteca curada e enxuta (**40 a 60 blocos de altíssima qualidade** vale muito mais que 300 blocos medianos).
   - Os blocos devem ser **código-fonte aberto e editável** (HTML/CSS/JS), nunca vídeos fechados sem controle de estilo.
2. **Nível 2 — Adaptar bloco existente:**
   - Quando um bloco atende 80% da necessidade, o agente copia para o projeto e ajusta layout, número de itens, ritmo ou posição para casar perfeitamente com a cena.
3. **Nível 3 — Compor cena sob medida:**
   - Quando o vídeo exige algo único (ex.: explicar um funil específico, montar um gráfico com os números reais da fala, simular uma interface ou fluxo), o agente cria a cena em HTML/SVG consumindo os **mesmos tokens do estilo ativo**.

---

### Camada 3 — Sistema de Estilos (Tokens + Física + Câmera + Som)

Um **Estilo** não é um template fixo; é um **sistema de direção de arte e ritmo** descrito em um arquivo declarativo (`estilo.json` + instruções curtas). Criar um estilo novo ou adaptar à marca do usuário significa alterar esses parâmetros — e todos os blocos de motion se adaptam automaticamente.

#### Estrutura sugerida de `estilo.json`

```json
{
  "id": "editorial-dinamico",
  "nome": "Editorial Dinâmico",
  "descricao": "Ritmo ágil, tipografia forte, cartões limpos e alto contraste para vídeos falados.",
  "tokens": {
    "cor_fundo": "#0F1115",
    "cor_superficie": "#1B1F27",
    "cor_texto": "#F5F7FA",
    "cor_texto_suave": "#9AA4B2",
    "cor_acento": "#FF5A36",
    "fonte_display": "Space Grotesk",
    "fonte_corpo": "Inter",
    "raio_borda": "14px",
    "sombra": "0 16px 40px rgba(0, 0, 0, 0.35)",
    "textura": "grao-sutil"
  },
  "movimento": {
    "personalidade": "snappy",
    "easing_entrada": "cubic-bezier(0.16, 1, 0.3, 1)",
    "easing_saida": "cubic-bezier(0.7, 0, 0.84, 0)",
    "duracao_entrada_ms": 320,
    "overshoot": "leve",
    "densidade_motion": "alta"
  },
  "camera_e_legenda": {
    "punch_in_cortes": true,
    "zoom_escala": [1.0, 1.08],
    "legenda_estilo": "palavra-ativa-destaque",
    "legenda_posicao": "terco-inferior-safe",
    "respeitar_safe_zones": true
  },
  "som": {
    "trilha_clima": ["moderno", "pulso-leve", "minimal-tech"],
    "trilha_volume_fala_db": -24,
    "trilha_volume_pausa_db": -14,
    "sfx_intensidade": "moderada",
    "sfx_familias": ["pop-seco", "whoosh-curto", "tick-sutil"]
  }
}
```

#### Exemplos de estilos-base iniciais (bem distintos entre si)
1. **Dinâmico / Creator (Reels & TikTok):** cortes secos, tipografia impactante, destaque palavra por palavra, punch-ins frequentes, motion sobreposto + cards rápidos, SFX percussivos.
2. **Editorial / Autoridade (YouTube & LinkedIn):** paleta sóbria, tipografia moderna/serifada, movimentos suaves (*ease-out*), foco em gráficos limpos, dados e citações, muito respiro visual.
3. **Colagem / Storytelling:** texturas de papel/recorte, molduras, destaques estilo marca-texto, B-rolls gráficos em tela cheia, ritmo cadenciado com trilha orgânica.
4. **Tech / Produto (Dark UI):** estética de interface escura, *glassmorphism* discreto, mockups de tela, setas/callouts precisos, sons de UI sutis.
5. **Limpo / Orgânico:** mínimo de motion, foco na fala e no enquadramento, legendas discretas e trilha quase imperceptível (para quando o usuário pede algo mais natural).

> **Integração com a marca do usuário:** quando o usuário configura `perfil.md` (cores, fontes, logo), os tokens da marca sobrescrevem apenas as cores/fontes do estilo escolhido — preservando a física de movimento, ritmo e assinatura sonora.

---

### Camada 4 — Direção Editorial e Decupagem Semântica

Esta é a camada que impede a edição de parecer aleatória. Antes de colocar qualquer animação, o agente analisa a **transcrição com timestamps** + **folha de quadros do vídeo bruto** e produz um roteiro de edição (`plano.md` / `decupagem.json`).

#### Classificação de eventos narrativos

| Tipo de momento | O que o agente identifica na fala | Decisão editorial típica |
| --- | --- | --- |
| **Gancho (`0s–3s`)** | Promessa, pergunta forte, afirmação polêmica | Impacto visual imediato: título cinético, zoom rápido, corte seco ou card-gancho + SFX de entrada. |
| **Palavra-chave / Conceito** | Termo central ou frase de efeito | Ênfase tipográfica curta (`0.8s–1.8s`) alinhada ao instante exato da palavra, sem cobrir o rosto. |
| **Dado / Número / Prova** | Percentuais, valores, datas, resultados | Contador animado, mini gráfico, card de métrica ou print destacado em tela cheia (`1.5s–3.5s`). |
| **Lista / Passo a passo** | "Primeiro...", "Segundo...", "3 motivos..." | Indicador progressivo ou checklist cumulativo que acompanha cada item falado. |
| **Virada / Contraste** | "Mas...", "Só que...", "O erro é..." | Quebra de ritmo: corte de trilha (mini silêncio de 200ms), mudança de enquadramento (punch-in/out) ou transição seca. |
| **Explicação fluida / História** | Narrativa contínua, emoção, conexão pessoal | **Respiro visual:** limpa a tela, mantém apenas quem fala com movimento sutil de câmera (ou só legenda discreta). |
| **CTA / Fechamento** | Chamada para ação, convite, assinatura | Card final leve com `@`/logo da marca e fechamento musical suave. |

#### Regras de ritmo (Pacing)
- **Alternância de densidade:** nunca empilhar motion pesado por mais de ~8–10s seguidos sem dar um respiro, e nunca deixar o quadro totalmente estático por tempo demais sem microvariação (zoom, enquadramento ou elemento de apoio).
- **Hierarquia visual única:** em qualquer frame, o olho precisa saber imediatamente para onde olhar (ou o apresentador + legenda, ou um motion principal em destaque — nunca dois blocos grandes disputando atenção).
- **Consciência espacial do vídeo bruto:** pela folha de quadros, o agente identifica onde está o rosto/olhos do apresentador e evita colocar gráficos sobre o rosto ou sobre elementos já existentes no cenário.

---

## 4. Contrato dos Componentes de Motion

Para que o agente escolha, parametrize e combine componentes sem erro, todo componente do repertório deve seguir um contrato padronizado.

### Taxonomia por função narrativa e camada
- **Funções:** `gancho`, `enfase_palavra`, `numero_dado`, `lista_passos`, `comparacao`, `prova_social`, `ui_mockup`, `broll_grafico`, `transicao`, `overlay_ambiente`, `cta`.
- **Camadas:**
  - `sobreposto`: fundo transparente (`.webm` alpha ou camada HTML direta sobre o vídeo).
  - `tela_cheia`: cobre 100% do quadro por `1.5s–4s` funcionando como B-roll gráfico.
  - `camera`: transforma o vídeo do apresentador (zoom suave, punch-in, split-screen, picture-in-picture, reframe).

### Requisitos de todo componente
1. **Consome CSS Variables do estilo ativo** (`--cor-acento`, `--cor-texto`, `--fonte-display`, `--easing-entrada`, etc.) com fallback seguro.
2. **Responsivo por proporção:** adapta-se nativamente a `9:16` (vertical), `16:9` (horizontal) e `1:1` (quadrado), respeitando *safe zones*.
3. **Declara seus parâmetros e limites de texto:** ex.: título com no máximo 32 caracteres para nunca quebrar layout ou estourar margens.
4. **Declara SFX sincronizados:** lista os instantes relativos (em segundos/ms) onde a animação tem pico de movimento para o mixer disparar o som no frame exato.

### Exemplo de entrada no `motion/catalogo.json`

```json
{
  "id": "card-estatistica-destaque",
  "funcao": "numero_dado",
  "camada": "sobreposto",
  "formatos": ["9:16", "16:9"],
  "duracao_recomendada_s": [2.0, 4.0],
  "zona_padrao": "terco-superior",
  "descricao": "Cartão animado para destacar um número ou métrica mencionada na fala, com contador crescente e rótulo curto.",
  "parametros": {
    "valor": { "tipo": "string", "max_chars": 10, "exemplo": "+340%" },
    "rotulo": { "tipo": "string", "max_chars": 36, "exemplo": "em retenção nos primeiros 3s" }
  },
  "sfx": [
    { "t": 0.08, "familia": "whoosh-curto", "ganho_db": -16 },
    { "t": 0.42, "familia": "pop-seco", "ganho_db": -14 }
  ]
}
```

---

## 5. Engenharia de Áudio e Sound Design

Áudio bem tratado é metade da percepção de "vídeo profissional". Como o agente não ouve áudio diretamente, ele trabalha com **catálogo descrito por metadados** + **medição objetiva (ffmpeg/loudnorm)**.

1. **Voz em primeiro plano:**
   - Limpeza leve (filtro passa-alta para remover graves/ruído de sala, compressão suave e normalização alvo em torno de `-14 LUFS` para redes sociais).
2. **Trilha sonora inteligente:**
   - Escolhida a partir de `som/catalogo.json` (clima, energia, BPM, pontos de virada/drop da música) casando com o estilo e o tom do vídeo.
   - **Ducking automático:** trilha mais baixa durante a fala (ex.: `-24 dB`) e sobe suavemente em pausas/ganchos/encerramento (ex.: `-14 dB`).
3. **SFX acoplado ao movimento:**
   - Disparado nos timestamps declarados pelos componentes de motion e nas transições relevantes.
   - Volume controlado (`-14` a `-20 dB`) para reforçar fisicalidade sem assustar ou encobrir a voz.

---

## 6. Controle de Qualidade (QA) e Autocorreção

Antes de exibir a prévia ao usuário (`Confere cortes, sincronia, legendas, safe zones e áudio`) e novamente após renderizar o MP4 final, o agente executa uma verificação objetiva:

### Checklist de verificação visual (via folha de quadros / snapshots)
- [ ] **Safe zones:** nenhuma legenda ou motion essencial invade as áreas de interface do Reels/TikTok/Shorts (topo, barra lateral direita e faixa inferior).
- [ ] **Legibilidade e contraste:** texto legível sobre qualquer cena (com sombra, caixa ou gradiente de apoio quando o fundo é claro/poluído).
- [ ] **Sem colisão visual:** legenda não sobrepõe gráficos/cards nem tampa a boca/olhos de quem fala.
- [ ] **Enquadramento (Reframe):** rosto centralizado/bem composto nos cortes 9:16 e 16:9.
- [ ] **Ritmo:** gancho visual forte nos primeiros 3s; equilíbrio entre momentos com motion e momentos de respiro.

### Checklist técnico e de áudio
- [ ] **Sincronia:** cortes sem "engolir" sílabas; legendas alinhadas à fala; SFX alinhados ao pico das animações.
- [ ] **Níveis de áudio:** sem *clipping* (pico abaixo de `-1 dBTP`), voz clara acima da trilha, sem silêncio acidental no fim.
- [ ] **Integridade do MP4:** duração bate com a timeline, FPS constante, áudio presente e arquivo abrindo normalmente.

> **Regra de autocorreção:** qualquer falha detectada no checklist retorna automaticamente para correção na camada afetada **antes** de mostrar a prévia ao usuário.

---

## 7. Memória, Personalização e Versionamento

Separar o que é **fixo da marca**, o que é **estilo visual** e o que é **preferência aprendida** evita conflitos:

| Arquivo | Escopo | Quando muda |
| --- | --- | --- |
| `perfil.md` | Fatos da marca (nome, `@`, nicho, logo, paleta, fontes) | Quando o usuário configura ou pede para alterar a marca. |
| `estilos/<id>.json` | Regras de visual, movimento, legenda e som | Quando o usuário escolhe outro estilo ou cria um estilo próprio. |
| `aprendizado.md` | Preferências de gosto e correções recorrentes (ex.: *"não usar legenda amarela"*, *"manter pausas dramáticas"*, *"música bem baixa"*) | Atualizado automaticamente quando um pedido de ajuste revela regra reutilizável; o usuário pode pedir para esquecer qualquer item. |
| `projetos/<video>/plano.md` | Decupagem e decisões daquele vídeo específico | Gerado no planejamento editorial e atualizado a cada versão (`v1`, `v2`, `v3`), sem sobrescrever entregas anteriores em `prontos/`. |

---

## 8. Estrutura de Pastas Sugerida

### Pasta de trabalho do usuário (`Documentos/Seu Editor/`)

```text
Seu Editor/
├── .motor/                   # DO PACOTE — substituído a cada atualização (D8)
│   ├── runtime/              # Node 22, ffmpeg/ffprobe, whisper-cli, modelo, Chrome
│   ├── scripts/              # CLI `seueditor` (TypeScript)
│   ├── estilos/              # Estilos-base (.json)
│   ├── motion/               # Repertório curado de componentes editáveis + catalogo.json
│   └── som/                  # Trilhas e SFX + catalogo.json (clima, BPM, energia, viradas)
├── perfil.md                 # Dados da marca do usuário
├── aprendizado.md            # Preferências aprendidas ao longo das edições
├── estilos/                  # Só estilos personalizados do usuário (.json)
├── recebidos/                # Cópias intocadas dos vídeos e extras enviados
├── projetos/
│   └── 2026-12-04-tema/
│       ├── normalizados/     # Cópias de trabalho (SDR, 30 fps CFR, 1080×1920)
│       ├── transcricao.json  # Palavras com timestamps
│       ├── rosto.json        # Rastreamento de rosto + máscara da pessoa
│       ├── timeline.json     # Linha do tempo de cortes
│       ├── plano.md          # Decupagem semântica e decisões criativas
│       ├── composicao/       # Projeto HyperFrames (HTML/CSS/JS + componentes adaptados)
│       └── previas/          # Snapshots de QA e versões intermediárias
└── prontos/                  # MP4s finais entregues (versionados: -v1, -v2...)
```

> Tudo fora de `.motor/` é do usuário e nunca é tocado por uma atualização.

### Organização das Skills
1. **`seueditor-instalar`:** instalação do ZIP, verificação de dependências, testes, configuração/atualização da marca e escolha do estilo inicial.
2. **`seueditor`:** orquestração completa do fluxo recorrente, contendo guias modulares em `references/`:
   - `direcao-editorial.md` (decupagem semântica, regras de ritmo e alternância de densidade);
   - `sistema-de-estilos.md` (como aplicar tokens e combinar marca + estilo);
   - `composicao-hibrida.md` (regra dos 3 níveis: repertório → adaptação → cena sob medida);
   - `checklist-qa.md` (critérios objetivos de conferência visual, safe zones e áudio).

---

## 9. Decisões em Aberto e Próximos Passos

### Ponto de decisão de produto
- **Prévia no navegador vs. Entrega direta no chat:** o fluxo atual adota a prévia no navegador para economizar tempo de render antes da aprovação, com fallback para prévia no chat. Vale validar em testes reais com usuários não-técnicos se abrir o navegador gera fluidez ou fricção — e ajustar o padrão conforme o feedback.

### Ordem de execução
A v1 é uma fatia vertical completa (1 estilo, 13 blocos, só 9:16). Escopo e ordem estão em [`decisoes.md`](./decisoes.md) e [`tickets/`](./tickets/README.md). A expansão para 3–5 estilos, 40–60 blocos e os formatos 16:9 e 1:1 vem depois da v1.
