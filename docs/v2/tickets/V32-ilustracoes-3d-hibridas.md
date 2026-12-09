# V32 — Ilustrações 3D híbridas (Three.js onde volume e câmera importam)

> **Descartado em 2026-12-09 (D26).** O dono prefere B-roll de verdade a 3D. Fica como registro do spike.

**Fase:** B · Repertório · **Depende de:** V18, V19 · **Decisões:** DV4, DV6

## Contexto
O spike de 2026-12-08 (branch `spike-3d`, relatório em `ferramentas/spike-3d/RELATORIO.md`) refez as 4 primeiras etapas do imóvel do V19 em Three.js r170 e comparou com o SVG nos 4 estilos:

- **Cabe no custo.** O render padrão usa SwiftShader (CPU). O 3D sem sombras custa ~67 ms por quadro, contra ~81 ms do SVG do V19. Com sombras, ~99 ms. Em tela cheia com sombras, ~214 ms, acima do limite. O vídeo de 60 s renderizou no mesmo tempo que a versão SVG.
- **É determinístico.** Deu 1 hash por instante em 6 caminhos de seek, com tudo em função de `t`.
- **O ganho visual é restrito.** Ficaram melhores a cidade à noite, o prédio subindo e a câmera que sobe do prédio até o mapa num plano só. O mapa ficou pior: sem nomes de rua, o pino sem forma e serrilhado de 1 px. Anatomia, texto, gráficos e dinheiro não ganham nada com volume.
- **O produto ainda não aceita.** O three colado na cena custa 690 KB por cena. O `cena validar` acusa `Math.random`, `setTimeout`, `fetch` e uma URL falsa dentro do código do three, que a cena não usa.

A decisão é **híbrida**. O SVG continua o padrão, e o 3D entra como opção em poucas ilustrações prontas e parametrizadas, como as do V18. O agente configura a ilustração e não escreve Three.js do zero.

A DV6 não muda: nada de imagem gerada por IA. O 3D é geometria procedural em código, sem modelos baixados.

## Objetivo
O agente consegue usar uma ilustração 3D (prédio na cidade, a passagem para o mapa inclinado, produto girando) numa cena ou numa explicação contínua, configurada pelos fatos da fala. Ela passa no mesmo QA das cenas SVG e cabe no custo em máquinas mais fracas que um M4.

## Escopo
- **three como asset compartilhado:**
  - `pacote/motion/vendor/three.module.min.js` r170 (MIT), com a licença e o SHA-256 anotados;
  - o compositor copia o arquivo para `assets/` como faz com o `gsap.min.js` e o carrega uma vez no `index.html`, só quando alguma cena usa 3D;
  - o `CONTRATO.md` passa a aceitar `window.THREE` como aceita o GSAP.
- **Validador:**
  - a varredura estática ignora o three reconhecido pelo SHA-256 (allowlist) e continua varrendo o código da cena;
  - as medições dinâmicas continuam valendo (rede medida, determinismo por hash);
  - nova regra `cena-3d-custo`: sombras ligadas em tela cheia são recusadas, e SSAA acima de 1 vira aviso.
- **Base 3D** em `pacote/motion/ilustracoes/3d/`:
  - renderer com relógio de `t` (redesenha a cada seek, sem `setAnimationLoop`);
  - materiais toon de 3 faixas com cores só dos tokens;
  - neblina na cor da superfície;
  - sombras desligadas por padrão;
  - rótulos e textos em HTML posicionados pela projeção 3D, para que o QA de contraste, de borda e de sobreposição continue medindo.
- **Ilustrações 3D da primeira leva**, com as mesmas partes nomeadas e âncoras do V18:
  - `predio-3d`: andares que sobem com o contador, janelas por hash, skyline e órbita lenta;
  - `mapa-3d`: a cidade deitando em vista de mapa, ruas **nomeadas** em HTML projetado, um pino icônico (não uma esfera), rota desenhada e ícone de destino;
  - `produto-3d`: caixa ou frasco girando, com o rótulo em HTML.

  A transição `predio-3d` → `mapa-3d` é um movimento de câmera contínuo dentro da mesma cena. A `planta-3d` (paredes subindo) fica fora desta leva.
- **Configurado pela fala:** os parâmetros saem do que a pessoa diz, como número de andares, nomes de rua, destino, minutos a pé e texto do rótulo. Por exemplo, "18 andares em Pinheiros, a 4 minutos do metrô" vira `andares: {de: 11, ate: 18}`, `destino: metro` e `minutos: 4`. O `cena validar` confere os rótulos contra a fala, como no V18.
- **Integração:**
  - `cena criar --padrao ilustracao-rotulada|ilustracao-contador|explicacao-continua --ilustracao predio-3d`;
  - numa `explicacao-continua`, uma etapa pode trocar entre uma ilustração 3D e uma SVG (por exemplo `mapa-3d` → `planta` SVG) com a transição de painel do V19.
- **Quando usar o 3D:** `references/cena-sob-medida.md` explica que o 3D serve para lugar com volume (prédio, cidade, bairro) ou objeto que gira, e que o SVG é para anatomia, gráficos, dinheiro, planta e qualquer coisa em que o texto manda.
- **Correção já feita no spike:** a montagem da página de QA usa uma função na troca (`$&` no código quebrava o `cena validar` e o `qa`). O commit está na `v19`.

Fora deste ticket:
- modelos GLTF ou de artista (anatomia em 3D);
- texto em geometria 3D;
- render com GPU como padrão;
- o agente escrevendo Three.js livre por vídeo.

## Critérios de aceite
- [ ] As 3 ilustrações 3D renderizam nos 4 estilos sem rede e de forma determinística (mesmo hash em duas execuções e depois de seek para trás).
- [ ] O `cena validar` de uma cena 3D sai sem falhas e sem desligar regra para a cena, só a allowlist do three por hash. Uma cena que embute outra cópia do three, ou que chama `Math.random` no próprio código, continua reprovada.
- [ ] As partes nomeadas animam no quadro da âncora (erro ≤ 1 quadro), medido como no V18.
- [ ] Custo medido no M4 com SwiftShader: cena 3D na área livre ≤ 80 ms por quadro sem sombras, e o vídeo de 60 s com 3D renderiza em até 1,2× o tempo da versão SVG.
- [ ] Custo medido também numa máquina mais fraca (Intel ou Windows), com os números em `testes/saidas/v32/custo.md`.
- [ ] O ZIP cresce no máximo ~200 KB comprimido, com uma cópia só do three.
- [ ] Prova em `testes/saidas/v32/`: o imóvel do V19 com `predio-3d` → `mapa-3d` → `planta` (SVG) → preço, e um trecho de produto com `produto-3d`. QA final sem falhas e folha lado a lado SVG × 3D.
- [ ] O dono aprova o 3D como melhor que o SVG no prédio e no mapa, e o mapa 3D legível (ruas com nome, pino reconhecível).

## Ponto que precisa de você
- **Aprovar** a dependência nova: o three r170 (MIT, ~170 KB comprimido no ZIP).
- **Medir** numa máquina mais fraca que o M4, ou indicar uma. Se o SwiftShader ficar lento demais lá, decidir se o 3D vira opção só com GPU.
- **Aprovar** a prova do imóvel e do produto.
