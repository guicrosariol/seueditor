# Spike 3D (Three.js): relatório

> Spike descartado (D26, 2026-12-09). A branch `spike-3d` foi apagada; este é o relatório dela, e as provas estão em `testes/saidas/spike-3d/` (fora do git). Caminhos `ferramentas/spike-3d/` abaixo não existem mais.

**Pergunta:** cenas 3D em Three.js ficam melhores que as ilustrações SVG do V18/V19 e cabem no custo de render?

**Resposta curta:** cabem no custo e passam no QA. O visual melhora no que tem volume e câmera (cidade, prédio, mapa inclinado). Recomendo o **híbrido**: o SVG continua padrão e o 3D entra como opção para poucos assuntos. Antes de ir para o produto, o three vira asset compartilhado (como o GSAP) e o validador passa a reconhecer esse bloco vendorizado.

Cena de prova: `cena-imovel-3d.html`, as 4 primeiras etapas do `c10-imovel` (V19):

1. título "Residencial Aurora";
2. o prédio numa cidade à noite sobe de 11 a 18 andares, um andar por número do contador;
3. a câmera sobe e inclina até a vista de mapa, a cidade "deita" e o pino cai no lote;
4. a rota é desenhada até o metrô, com os rótulos "4 minutos a pé" e "Metrô".

A cena tem 8,3 s e usa a mesma área livre (painel em cima, pessoa num card embaixo). O sombreamento é toon de 3 faixas, só com cores dos tokens. As janelas vêm de um shader que acende cada uma por um hash da posição, sem acaso. Título, contador, selo e rótulos são HTML posicionados pela projeção 3D.

three **0.170.0** (r170), `build/three.module.min.js`. Tarball: https://registry.npmjs.org/three/-/three-0.170.0.tgz, SHA-256 `4a608a355dcaba72e0e5383cdc814303f5b6060b43c238cdf6932dceb699238d`.

## 1. O WebGL sobe no Chrome do motor?

Sim, nos 4 caminhos, inclusive sem nenhuma flag de GL. Medido com `medir.ts --partes webgl`, em `medidas.json`:

| Caminho | Flags | GPU que o WebGL vê |
| --- | --- | --- |
| `cena validar` / QA (`qa-medicao.ts`) | nenhuma de GL | ANGLE → Vulkan → **SwiftShader** (software) |
| rastreador | `--enable-unsafe-swiftshader` | SwiftShader |
| render do HyperFrames (padrão `browserGpuMode: software`) | `--use-gl=angle --use-angle=swiftshader --enable-unsafe-swiftshader --enable-webgl --ignore-gpu-blocklist --disable-gpu-compositing` | SwiftShader |
| render com `--browser-gpu` no Mac | `--use-gl=angle --use-angle=metal --enable-gpu-rasterization` | ANGLE Metal, **Apple M4** (GPU) |

O render padrão do HyperFrames já usa SwiftShader, e o modo software força a captura por screenshot. O MP4 real sai com o 3D (`folha-previa-mp4.png`, `video-3d.mp4`). Nenhum erro de página e nenhum aviso `sem-webgl`.

## 2. Custo por quadro

### Bancada (`medir.ts`)

Medido no Chrome do motor: seek + captura PNG de 1080×1920, o mesmo trabalho do `cena validar`. São 48 quadros espaçados ao longo da cena, depois de 2 quadros de aquecimento. Estilo Editorial, área livre com canvas de 724×553 px.

| Variante | SwiftShader (render padrão): mediana / p95 (ms) | Metal (M4): mediana / p95 (ms) | Estimativa para 15 s a 30 fps, SwiftShader |
| --- | --- | --- | --- |
| página vazia (sem cena) | 50,3 / 52,4 | 50,1 / 51,9 | 22,6 s |
| **SVG do V19** (`c10-imovel`) | **81,5 / 84,7** | 66,7 / 85,7 | 36,7 s |
| 3D, sombras + MSAA | 98,7 / 117,0 | 66,7 / 74,9 | 44,4 s |
| 3D, sombras, sem AA | 98,9 / 101,8 | 66,5 / 69,0 | 44,5 s |
| **3D, sem sombras, MSAA** | **66,8 / 86,2** | 65,4 / 69,4 | **30,0 s** |
| 3D, sem sombras, sem AA | 66,4 / 68,6 | 65,6 / 68,6 | 29,9 s |
| 3D, sombras, SSAA 2× (`resolucao 2`) | 132,8 / 135,3 | 66,9 / 69,7 | 59,8 s |
| 3D, sombras + MSAA, **tela cheia** (canvas ≈ 1024×1530) | 213,6 / 218,0 | 98,1 / 114,9 | 96,1 s |

O que os números mostram:

- **A sombra é o custo.** A sombra direcional (mapa 1024², PCF) soma cerca de 32 ms por quadro em SwiftShader. O MSAA quase não pesa. Sem sombras, o 3D sai **mais barato que a cena SVG** (66 contra 81 ms): o SVG do V19 tem centenas de nós com gradiente e filtro, e o rasterizador do Chrome sofre mais com isso que o SwiftShader com ~40 draw calls instanciados.
- **O custo cresce com a área do canvas.** Em tela cheia (2,8× a área) com sombras, o quadro passa de 200 ms (acima do aviso de 120 ms do `cena validar`), e uma cena de 15 s estimaria 96 s, acima da falha de 60 s. Em tela cheia, só sem sombras e sem SSAA.
- **Com GPU (Metal) tudo empata** em ~66 ms (o PNG domina). SSAA 2× e sombras saem de graça.
- `renderWebglMediana` (0,2–0,3 ms) mede só o envio dos comandos. O trabalho do SwiftShader aparece na captura, por isso a coluna que vale é a do quadro inteiro.

### O `cena validar` de verdade

Rodei o `cena validar` numa cópia do projeto do V19, com o `c10-imovel` trocado pelo `c12-imovel-3d` (`prova.sh`). A cena tinha sombras e MSAA, os padrões da cena:

- **50 ms por quadro** (34,8 ms sem a cena: +15,3 ms), estimativa de 12,4 s para os 248 quadros. Fica no "ok" (limites: 120/400 ms por quadro, 20/60 s por cena).
- Para comparar: o `c10-imovel` em SVG mediu 34,5 ms (+1,3 ms) no V19. Uma cena 3D de 15 s com sombras estimaria 22,5 s, um aviso. Sem sombras, ficaria no "ok".

### Render real

| | Tempo |
| --- | --- |
| `cena previa` (HyperFrames draft, a cena com o vídeo por baixo, 248 quadros) | **7,9 s** (rodada final), 10,3 s (primeira rodada) |
| `renderizar` do vídeo inteiro (58,9 s, final, crf 18) com o 3D | **43,2 s** (rodada final), 50,4 s (primeira rodada) |
| `renderizar` do mesmo vídeo com o SVG do V19 (cópia `se-base`) | 49,6 s (o V19 tinha medido 44,4 s) |

O 3D não muda o tempo de render do vídeo de 60 s: a diferença fica dentro do ruído entre rodadas, de ±6 s. A prévia real fica abaixo da estimativa do validador.

## 3. Determinismo

Comparei o SHA-256 do PNG 1080×1920 do mesmo instante (3,0 s, durante a contagem, e 6,6 s, no mapa com a rota) por 6 caminhos:

- direto;
- de novo, depois de passar pelo fim;
- montagem nova, quadro a quadro para frente;
- quadro a quadro de trás para frente;
- num segundo navegador, direto;
- num segundo navegador, depois do fim.

**Resultado: 1 hash por instante em SwiftShader e 1 hash por instante em Metal.** Os dois modos dão imagens diferentes entre si (outro rasterizador), mas cada um é reprodutível.

A primeira rodada deu 2 hashes em 3,0 s. A diferença ficou só no número do contador: um `min-width` medido antes de a fonte carregar, um defeito do HTML e não do WebGL. Corrigido, a rodada seguinte deu 1 hash. Tudo da cena é função de `t`: um "relógio" com setter na timeline redesenha o WebGL a cada seek, as sementes são fixas e as janelas vêm de um hash no shader. Não há estado acumulado entre quadros.

## 4. O que o validador e o QA disseram

`cena validar` da cena 3D: **2 falhas, as duas da varredura estática do código colado do three.** Nada da cena em si.

- `cena-deterministico`: o three r170 contém `Math.random` (UUID dos objetos), `setTimeout`, `requestAnimationFrame` (`setAnimationLoop`), `fetch` (`FileLoader`) e `.play()` (áudio). A cena não usa nenhum deles, e a medição prova o determinismo, mas a regex não tem como saber.
- `cena-rede`: um falso positivo, a regex de URL casa com `//i.test(` dentro de expressões regulares do three. A rede medida (`cena-rede-medida`) passou: nenhuma requisição.

Todo o resto passou:

- etapas no quadro da âncora;
- contraste por etapa;
- rótulos sem sobreposição em nenhum quadro;
- rótulos na fala;
- fonte mínima;
- transbordo;
- texto na borda;
- colisão;
- fontes carregadas;
- timeline registrada;
- sem erros de página;
- custo.

O `qa --final` do vídeo composto com o 3D foi **aprovado, sem falhas**. Os 8 avisos são de ritmo e já existiam no projeto. O "trecho parado" de 30,6–39,7 s vem do pedaço do c10 (planta e preço) que a prova tirou.

**Defeito do produto achado no caminho, corrigido:** `pacote/scripts/qa-medicao.ts` montava a página de QA com `html.replace('</body>', \`...${json}...\`)`. Numa troca por texto, `$&` vira o trecho casado. O three minificado tem `anisotropyMapUv:$&&f(...)`, que virava `$</body>&f(...)`, e o script quebrava com "Unexpected token '<'". Isso afeta qualquer bloco ou cena com `$&`, `$'` ou `` $` `` no código, no `cena validar` e no `qa`. Troquei por uma função na troca. É a única mudança em `pacote/`, em commit separado, e vale levar para a v1.

## 5. Comparação visual (folhas)

`testes/saidas/spike-3d/folhas/<estilo>.png` e `todos.png`: a linha de cima é o SVG do V19, a de baixo o 3D, nos mesmos instantes (0,6; 2,4; 3,4; 4,9; 5,4; 6,2; 7,6 s), nos 4 estilos. O 3D da folha já é o da segunda rodada de melhorias.

- **1ª rodada:** janelas acesas demais nos prédios comuns, o herói sem destaque, a lua fora do quadro, a câmera dentro de um prédio no começo (uma "faixa" cinza), e o Tech Mono enlameado (luz cinza e sol escuro num estilo claro).
- **2ª rodada:** menos janelas acesas fora do herói, nenhum prédio no caminho da câmera e os da frente baixos, a lua presa ao enquadramento, luz e sol a partir da superfície nos estilos claros (o Tech Mono vira uma "maquete" branca), a placa do metrô diferente do pino e a rota mais rápida.

**Ficou melhor em 3D:**

- **Profundidade e atmosfera.** Neblina na cor da superfície, lua, janelas que brilham e sombra toon dão a "cidade à noite" do Reel concorrente. O SVG é um skyline chapado, bonito mas plano.
- **O movimento de câmera.** A órbita lenta em volta do prédio e a grua que sobe e inclina até o mapa, com a cidade "deitando", são o que o SVG só imita com troca de viewBox. A passagem prédio → mapa vira um plano contínuo, sem corte, e lê como "o mesmo lugar visto de cima".
- **O prédio subindo** lê como construção: as janelas aparecem andar por andar porque ficam presas ao mundo.
- **Coerência entre estilos.** As mesmas regras de cor funcionam nos 4: Dinâmico, Editorial e Pop à noite, Tech Mono em maquete clara.

**Ficou pior ou faltou em 3D:**

- **Mapa menos legível.** O SVG tem nomes de rua ("Rua das Flores", "Av. Central"), o parque desenhado e o pino como ícone. No 3D, visto do alto, o pino é uma esfera sobre um cone, menos icônico, e não há nomes de rua (dariam para fazer em HTML projetado, não fiz).
- **Aliasing e serrilhado** em detalhes de 1 px (antena, janelas distantes). O MSAA ajuda e quase não custa, mas linhas finas continuam piores que no SVG, que é vetorial e nítido em qualquer escala.
- **Composição menos controlada.** No SVG cada elemento está onde o designer pôs. No 3D a câmera decide, e cada rótulo e enquadramento exigiu ajuste.
- **Cobertura:** a prova cobre só prédio e mapa. A planta e a etiqueta de preço do c10 continuam só no SVG.

**O que não dá para fazer bem em 3D (procedural, sem assets):**

- **Anatomia** (`rosto-anatomia`, `corpo`): rosto e músculos exigem malhas modeladas (GLTF de artista, com licença e peso). Procedural sai boneco. O SVG com partes nomeadas é muito melhor e mais barato.
- **Texto:** todo texto tem de ficar em HTML por cima (o QA de contraste, de borda e de sobreposição só mede HTML). Texto 3D (geometria ou textura) foge do QA e das fontes do estilo.
- **Gráficos e dinheiro** (`grafico-objeto`, etiqueta de preço): não ganham nada com volume.
- **O que dá bem:** cidade e prédio, mapa inclinado, planta extrudada (paredes subindo), produto (caixa ou frasco girando), dados em barras 3D.

## 6. Custo de levar para o produto

- **Tamanho:** o three colado inline custa **691.648 bytes por cena** (171.516 em gzip). A cena 3D tem 733 KB contra 43 KB sem o three, e duas cenas 3D num vídeo duplicam isso. O certo é o three como **asset compartilhado** (`assets/three.min.js`, copiado pelo compositor como o `gsap.min.js`, carregado uma vez no `index.html`). Então o ZIP cresce ~690 KB (~170 KB comprimido) uma vez. Para isso, o contrato precisa aceitar `window.THREE` como o GSAP.
- **Validador:** reconhecer o three vendorizado pelo SHA-256 (ou pelo asset) e não varrer esse trecho com as regras de `Math.random`, `fetch` e URL. Manter a medição dinâmica (rede, determinismo por hash), que já funciona.
- **Tempo de render por vídeo de 60 s:** praticamente igual. Medi 43–50 s com o 3D contra 44–50 s com o SVG, no M4 com SwiftShader. Pela bancada, uma cena 3D de 15 s sem sombras custa ~30 s de render serial, contra ~37 s do SVG equivalente. Com sombras, ~44 s.
- **Regras de custo sugeridas:** sombras desligadas por padrão no SwiftShader, sem SSAA, canvas só na área livre e não em tela cheia (ou tela cheia sem sombras). O `cena validar` já pega o excesso com os limites atuais.
- **Trabalho de autoria:** cada cena 3D é código de câmera, luz e cor sob medida. Um agente escrevendo Three.js do zero por vídeo é arriscado, como os ajustes desta rodada mostraram. O caminho é o mesmo do V18: **ilustrações 3D prontas e parametrizadas** (`predio-3d`, `mapa-3d`, `planta-3d`), com partes nomeadas e âncoras, que o agente só configura.
- **Risco de máquina:** o render padrão é SwiftShader, que roda em CPU e não depende de GPU. Em máquina fraca (Windows ou Intel antigo) o SwiftShader fica mais lento. A margem medida aqui é de um M4.

## 7. Recomendação: **híbrido**

1. **Não trocar o SVG.** Ele continua o padrão das ilustrações: mais legível, mais barato de autorar e melhor para anatomia, texto, mapa com nomes, planta e preço.
2. **Seguir com o 3D como opção** em 2 ou 3 ilustrações onde volume e câmera são o ponto: `predio-3d` com a transição para `mapa-3d`, e talvez `produto-3d` e `planta-3d`. Mesma interface de etapas e partes da `explicacao-continua`, texto sempre em HTML.
3. **Pré-requisitos** antes de um ticket de produto:
   - three como asset compartilhado e contrato atualizado;
   - validador com allowlist do three por hash;
   - sombras desligadas por padrão no SwiftShader;
   - medir numa máquina mais fraca que o M4.

**Por quê:** o custo não é o problema (cabe nos limites e não muda o render do vídeo) e o determinismo está provado. O ganho visual é real, mas restrito a cidade, prédio e câmera. Fora disso o SVG é igual ou melhor, e o custo de autoria e manutenção do 3D é alto demais para virar o padrão.

## Arquivos

- Código: `ferramentas/spike-3d/` (`cena-imovel-3d.html`, `three.ts`, `montagem.ts`, `quadros.ts`, `medir.ts`, `folhas.ts`, `prova.sh`, `vendor/`).
- Saídas, em `testes/saidas/spike-3d/` (fora do git):
  - `medidas.json`
  - `log-medir.txt`
  - `folhas/` (`todos.png` e uma por estilo)
  - `cena-3d-previa.mp4` (8,3 s, a cena com o vídeo por baixo, render do HyperFrames)
  - `folha-previa-mp4.png`
  - `video-3d.mp4` (vídeo inteiro com a cena 3D)
  - `video-base-svg.mp4`
  - `log-validar-3d.json`
  - `log-qa-3d.json`
  - as cópias de projeto `se-3d/` e `se-base/`

Verificação: `npm run typecheck` sem erros. No `npm test`, 834 testes passaram e 1 falhou: o do ZIP real, que recusa o link simbólico `pacote/som/faixas` deste worktree (é do ambiente, não do spike).
