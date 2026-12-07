# Status dos tickets da v2

**Só começa depois da v1 pronta (T24 aprovado).** Mesmas regras e estados do [`../../tickets/STATUS.md`](../../tickets/STATUS.md).

Estados: `pendente` · `em andamento` · `aguardando você` · `feito` · `bloqueado`

| Ticket | Estado | Depende de | Ponto que precisa de você | Notas |
| --- | --- | --- | --- | --- |
| [V01](V01-banco-de-referencias.md) Banco de referências | feito | T24 (v1 pronta) | — | Banco por estilo em `docs/v2/referencias/` (fichas R1–R5, `_modelo.md`, README com índice de técnicas e prioridade). Ferramenta `ferramentas/referencia.ts`. 173 de 175 eventos classificados (99%). **Aprovado pelo dono (2026-12-06):** a prioridade das 10 técnicas transversais e a inclusão do estilo Pop/Cor (V15). Recorte cinemático fica para depois; Vitrine de efeitos é só repertório. Distância medida: referências ~51 eventos/min contra ~17 da v1. |
| [V02](V02-estilo-editorial.md) Estilo-base Editorial | feito | V01 | **aprovar** a vitrine | `pacote/estilos/editorial.json`: Instrument Serif (itálico nos destaques) + Inter Tight 800, verde-garrafa, creme e dourado, entrada de 520 ms com desfoque de 16 px. Legenda: novo tipo `caixa-progressiva` (padrão do Editorial): frase numa caixa verde simples (uma linha, cantos pequenos, sem filete — ajuste pedido pelo dono em 2026-12-07), mesma serifa creme, palavras ainda não ditas a 40%. Tipos `palavra-ativa` (Creator, sem mudança), `mista` e `caixa-progressiva`, escolhidos por plano (`legenda.tipo`), aprendizado (`legenda/tipo`) ou estilo; QA de contraste mede contra a caixa (mín. 3:1). Prova extra: `testes/saidas/v02/caso2-creator-caixa-celular.mp4`. Os 13 blocos renderizam só com tokens; o Creator não mudou (recorte dos blocos idêntico). Vitrine em `testes/saidas/v02/vitrine-celular.mp4`; caso 1 em Editorial em `testes/saidas/v02/caso1-editorial-celular.mp4` (QA 21 ok). Render sem rede provado. **Decisão provisória:** a persistência mínima de invasão no QA acompanha a entrada do estilo (~0,55 s no Editorial). |
| [V03](V03-estilo-tech-mono.md) Estilo-base Tech/Mono | feito | V01 | **aprovar** a vitrine | `pacote/estilos/tech-mono.json`: Space Grotesk + Inter + JetBrains Mono, off-white/grafite, um acento laranja-tijolo, movimento curto e seco. Legenda `caixa-progressiva` em etiqueta mono caixa alta (uma linha, 3 palavras). Os 13 blocos só com tokens; CSS do Creator e Editorial idêntico. Vitrine com os 3 estilos em `testes/saidas/v03/vitrine-celular.mp4`; caso 1 em `testes/saidas/v03/caso1-techmono-celular.mp4` (QA 21 ok). **Decisões provisórias:** legenda no terço inferior até o V05 (tela dividida); campos `textura: grade-sutil`, `icones` e `layout_padrao` sem consumidor até V05/V08/V10; flash vira grafite e spotlight clareia. |
| [V04](V04-curadoria-registry.md) Curadoria do registry do HyperFrames | pendente | V01, V02 | **aprovar** a vitrine | |
| [V05](V05-layouts-de-video.md) Layouts de vídeo | em andamento | V01 | — | |
| [V06](V06-looks-de-cor.md) Looks de cor por trecho | pendente | V01 | **aprovar** a pele nos looks | |
| [V07](V07-efeitos-com-mascara.md) Efeitos avançados com máscara e rastreamento | pendente | T15, V01 | — | |
| [V08](V08-interfaces-recriadas.md) Interfaces recriadas | pendente | V02, V03 | **aprovar** a vitrine | |
| [V09](V09-colagem-material-de-apoio.md) Colagem com o material de apoio | pendente | T10, V05, V08 | — | |
| [V10](V10-cena-sob-medida.md) Cena sob medida por frase | pendente | V02, V04, V05, V08 | **avaliar** as cenas | |
| [V11](V11-ritmo-denso.md) Ritmo denso | pendente | V04, V06, V10 | **aprovar** o ritmo | |
| [V12](V12-sound-design-denso.md) Sound design denso | pendente | T17, V11 | **aprovar** a lista de SFX antes de baixar e o som final | |
| [V13](V13-bateria-nivel-referencia.md) Bateria "nível referência" | pendente | V02–V12, V14 | **gravar** os vídeos e **aprovar** | |
| [V14](V14-guia-de-gravacao.md) Guia de gravação | feito | V01 | — | `references/gravacao.md`; comando `tomadas <roteiro>` (esqueleto da lista de tomadas); `conferir-gravacao` e avisos no fim do `rastrear`: `pouca-luz`, `rosto-cortado`, `rosto-fora-do-quadro`, `fundo-confunde-mascara` (limiares em `LIMIARES_GRAVACAO`). Casos sintéticos disparam e os 3 vídeos bons do corpus não. **Decisões provisórias:** fundo ruim = outra pessoa/rosto atrás (ruído e cor de pele não confundem o segmentador); ruído de imagem e “pouco espaço acima da cabeça” não medidos. **Ponto a reforçar:** o rastreador travou com vídeos SAR≠1:1 ou faixa cheia (o `normalizar` evita, mas falta guarda/tempo-limite). |
| [V15](V15-estilo-pop-cor.md) Estilo-base Pop/Cor | feito | V01 | **aprovar** a vitrine | `pacote/estilos/pop-cor.json`: Archivo (900/800/500) em tudo, off-white, cards pretos com sombra dura verde-limão, tarja verde-limão nos destaques, entradas rápidas com escala. Legenda `caixa-progressiva`: etiqueta preta justa, Archivo 800 caixa alta em verde-limão, uma linha. Placa preta sempre ligada atrás dos títulos (`reforco_texto.modo: sempre`, novo, opcional). CSS dos outros 3 estilos idêntico. Vitrine em `testes/saidas/v15/vitrine-celular.mp4`; caso 1 em `testes/saidas/v15/caso1-popcor-celular.mp4` (QA 21 ok). **Decisões provisórias:** placa sempre ligada; cards pretos (acento ilegível em branco); `ornamento: rabisco` e `layout_padrao: janela-fundo-claro` sem consumidor até V04/V05. |

## Registro
<!-- Uma linha por evento, a mais recente no topo. -->
- 2026-12-07 — V02, V03, V15 — feito: o dono aprovou a legenda simplificada do Editorial, o Tech/Mono e o Pop/Cor.
- 2026-12-07 — V15 — aguardando você: estilo Pop/Cor pronto; aprovar a vitrine e o caso 1.
- 2026-12-07 — V03 — aguardando você: estilo Tech/Mono pronto; aprovar a vitrine e o caso 1.
- 2026-12-07 — V02 — legenda do Editorial simplificada a pedido do dono (uma linha, menor, sem filete); QA do caso 1: 21 ok.
- 2026-12-07 — V14 — feito: guia de gravação, lista de tomadas e avisos pós-recebimento.
- 2026-12-07 — V02 — aguardando você: a pedido do dono, tipos de legenda; Editorial passa a usar a `caixa-progressiva`.
- 2026-12-06 — V02 — aguardando você: estilo Editorial pronto; aprovar a vitrine e o caso 1.
- 2026-12-06 — V01 — feito: o dono aprovou a prioridade e a inclusão do estilo Pop/Cor (novo ticket V15). V02 começou.
- 2026-12-06 — V01 — aguardando você: banco de referências por estilo pronto; aprovar a prioridade das técnicas e as famílias Pop/Cor, Recorte cinemático e Vitrine de efeitos.
- 2026-12-06 — v2 — o dono aprovou DV1–DV6 (DV4 com limite de render; DV5 começa em `padrao`); T23 e T25 da v1 ficam para depois. V01 começou.
- 2026-12-06 — V01 — o dono esclareceu: os 5 Reels são estilos de edição diferentes e o produto terá vários estilos; mais referências virão. O banco passa a ser organizado por estilo (um arquivo por referência em `docs/v2/referencias/`) e o índice separa técnicas transversais das específicas de um estilo.
- 2026-12-05 — v2 — planejamento e tickets V01–V14 criados a partir da análise de 5 Reels de referência; as decisões DV1–DV6 aguardam o aval do dono.
