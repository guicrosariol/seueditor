# Status dos tickets da v2

**Só começa depois da v1 pronta (T24 aprovado).** Mesmas regras e estados do [`../../tickets/STATUS.md`](../../tickets/STATUS.md).

Estados: `pendente` · `em andamento` · `aguardando você` · `feito` · `bloqueado`

| Ticket | Estado | Depende de | Ponto que precisa de você | Notas |
| --- | --- | --- | --- | --- |
| [V01](V01-banco-de-referencias.md) Banco de referências | aguardando você | T24 (v1 pronta) | **aprovar** o índice de técnicas e as 3 famílias novas | Banco por estilo em `docs/v2/referencias/` (README com índice por estilo, assinaturas, índice de técnicas e prioridade; fichas R1–R5; `_modelo.md`). Ferramenta `ferramentas/referencia.ts` (folhas, cortes, loudness, espectrograma, transientes; subcomando `indice`). 175 eventos, 173 classificados (99%). Famílias: R1 Tech/Mono, R2 Editorial, R3 Pop/Cor, R4 Recorte cinemático, R5 Vitrine de efeitos (as 3 últimas são proposta). Distância medida: referências ~51 eventos/min contra ~17 da v1; loudness igual. |
| [V02](V02-estilo-editorial.md) Estilo-base Editorial | pendente | V01 | **aprovar** a vitrine | |
| [V03](V03-estilo-tech-mono.md) Estilo-base Tech/Mono | pendente | V01 | **aprovar** a vitrine | |
| [V04](V04-curadoria-registry.md) Curadoria do registry do HyperFrames | pendente | V01, V02 | **aprovar** a vitrine | |
| [V05](V05-layouts-de-video.md) Layouts de vídeo | pendente | V01 | — | |
| [V06](V06-looks-de-cor.md) Looks de cor por trecho | pendente | V01 | **aprovar** a pele nos looks | |
| [V07](V07-efeitos-com-mascara.md) Efeitos avançados com máscara e rastreamento | pendente | T15, V01 | — | |
| [V08](V08-interfaces-recriadas.md) Interfaces recriadas | pendente | V02, V03 | **aprovar** a vitrine | |
| [V09](V09-colagem-material-de-apoio.md) Colagem com o material de apoio | pendente | T10, V05, V08 | — | |
| [V10](V10-cena-sob-medida.md) Cena sob medida por frase | pendente | V02, V04, V05, V08 | **avaliar** as cenas | |
| [V11](V11-ritmo-denso.md) Ritmo denso | pendente | V04, V06, V10 | **aprovar** o ritmo | |
| [V12](V12-sound-design-denso.md) Sound design denso | pendente | T17, V11 | **aprovar** a lista de SFX antes de baixar e o som final | |
| [V13](V13-bateria-nivel-referencia.md) Bateria "nível referência" | pendente | V02–V12, V14 | **gravar** os vídeos e **aprovar** | |
| [V14](V14-guia-de-gravacao.md) Guia de gravação | pendente | V01 | — | |

## Registro
<!-- Uma linha por evento, a mais recente no topo. -->
- 2026-12-06 — V01 — aguardando você: banco de referências por estilo pronto; aprovar a prioridade das técnicas e as famílias Pop/Cor, Recorte cinemático e Vitrine de efeitos.
- 2026-12-06 — v2 — o dono aprovou DV1–DV6 (DV4 com limite de render; DV5 começa em `padrao`); T23 e T25 da v1 ficam para depois. V01 começou.
- 2026-12-06 — V01 — o dono esclareceu: os 5 Reels são estilos de edição diferentes e o produto terá vários estilos; mais referências virão. O banco passa a ser organizado por estilo (um arquivo por referência em `docs/v2/referencias/`) e o índice separa técnicas transversais das específicas de um estilo.
- 2026-12-05 — v2 — planejamento e tickets V01–V14 criados a partir da análise de 5 Reels de referência; as decisões DV1–DV6 aguardam o aval do dono.
