# Seu Editor — Planejamento da v2 ("nível referência")

Rascunho de 2026-12-05. **Nada aqui vale antes de a v1 estar pronta** (T24 aprovado). As decisões da v1 em [`../decisoes.md`](../decisoes.md) continuam valendo. Este documento só acrescenta. As decisões DV1–DV6 foram aprovadas pelo dono em 2026-12-06. Na DV4, o limite de custo de render por vídeo é obrigatório; na DV5, o nível inicial é `padrao`.

## 1. Objetivo
Levar a edição do nível "produtora competente" (v1) ao nível dos Reels de referência que o dono escolheu. Esses Reels têm:
- um gráfico novo a cada 1 a 2 segundos;
- tipografia editorial;
- interfaces recriadas;
- efeitos com o recorte da pessoa;
- som denso.

A v2 não troca o motor. O HyperFrames, o rastreamento e o pipeline da v1 são a base. Dois dos cinco Reels de referência foram feitos justamente com o Claude gerando motion em HTML.

## 2. Referências analisadas
Os vídeos, as folhas de quadros (1 quadro por segundo) e os espectrogramas estão em `testes/saidas/referencias-v2/`, fora do git, porque são conteúdo de terceiros, usado só como estudo.

| Id | Link | Duração | O que define o vídeo | O que a v1 já cobre |
| --- | --- | --- | --- | --- |
| R1 | instagram.com/reel/DdXrJp8M_-B | 41,5 s | Tela dividida (gráfico em cima, rosto embaixo), etiqueta mono maiúscula como legenda, telas de app recriadas, ícones e listas surgindo | Legenda, cortes. Falta o layout dividido e a UI |
| R2 | instagram.com/reel/DeUUFJQu8cw | 54,0 s | Gancho tipográfico serifado, texto atrás da cabeça ("CLAUDE" de capa de revista), caixa de prompt digitando, timeline falsa, mudança de cor ("moody"), colagem de Reels, CTA com comentário digitado | Texto atrás da pessoa (T15), CTA simples |
| R3 | instagram.com/reel/DeHOnn7OJ5G | 57,6 s | Vídeo encolhendo numa janela sobre fundo claro, grade de 4 "estilos", antes/depois empilhado, telas de app, P&B, filtro vermelho, transição de glitch RGB, "GENJUTSU" repetido | Antes/depois, flash. Falta janela, grade, looks e glitch |
| R4 | instagram.com/reel/DfMiYjYRbMI | 33,0 s | Texto atrás da pessoa, silhueta recortada sobre fundo claro, HUD de rastreamento ("FACE 0.932"), contorno tracejado, texto correndo pelo contorno, transições com borrão de movimento, várias locações, câmera de cima | Recorte e rastreamento (T09). Falta o efeito; locações e câmera são gravação |
| R5 | instagram.com/reel/DgWXC7XMH8O | 26,0 s | 20 efeitos em 20 s: clones, gravura de cédula, jornal, quadrinho "IMPACT", camadas explodindo, palavras em rascunho, nota de voz, menu lateral marcando o efeito atual | Quase nada. É vitrine de efeitos artesanais |

**Medições comuns:**
- todos a −14 LUFS integrados, igual à meta da v1 (D20);
- espectrogramas com dezenas de transientes curtos (cliques, whooshes, impactos) por cima da voz e de uma música baixa;
- cortes visuais grandes a cada 2 a 6 s, mais um evento gráfico a cada 1 a 2 s.

## 3. O que separa a v1 das referências
1. **Volume e acabamento do repertório.** A v1 tem 13 blocos; cada referência usa de 10 a 20 gráficos diferentes.
2. **Cena sob medida por frase** (nível 3 da Camada 2 do planejamento). Na v1 ela existe, mas é exceção. Nas referências é a regra: o gráfico ilustra exatamente aquela frase.
3. **Direção visual.** O estilo editorial (serifa itálica com grotesca pesada, cores sóbrias) aparece em 4 das 5 referências. A v1 só tem o Dinâmico/Creator.
4. **Layouts de vídeo.** O vídeo da pessoa vira um elemento: janela, metade da tela, grade, recorte sobre fundo.
5. **Recriação de interface:** caixa de prompt, comentário, notificação, timeline e cursor.
6. **Sound design denso**, com um SFX para cada evento visual.
7. **Gravação**, como locações, câmera de cima e luz. Não sai da edição, mas a v2 pode orientar o criador.

## 4. Decisões (aprovadas pelo dono em 2026-12-06)
- **DV1. Escopo:** os itens 1 a 6 da seção 3 entram na v2. O item 7 entra só como guia de gravação.
- **DV2. Estilos:** a v2 traz mais dois estilos-base, **Editorial** (R2, R4) e **Tech/Mono** (R1), além do Dinâmico/Creator. Os outros estilos da D24 continuam fora. **Ampliada em 2026-12-06:** entra também o **Pop/Cor** (R3, ticket V15); o Recorte cinemático (R4) fica para depois e a Vitrine de efeitos (R5) é só repertório.
- **DV3. Registry do HyperFrames:** é fonte de nível 1 e 2. Cada bloco trazido passa por auditoria de licença e é adaptado ao contrato do T03. Download autorizado pelo dono em 2026-12-05 (raw.githubusercontent.com).
- **DV4. Nível 3 de primeira classe:** o agente pode criar cenas sob medida em qualquer evento, com os mesmos tokens, o mesmo contrato e o mesmo QA dos blocos. Há um limite de custo de render por vídeo.
- **DV5. Densidade de ritmo configurável no estilo:** `calmo`, `padrao` ou `intenso`. Nas referências, `intenso` é um evento visual a cada 1 a 2 s.
- **DV6. Continua fora:** saída 16:9 e 1:1, entrada horizontal, Windows, geração de imagem e vídeo por IA, avatar e voz sintética.

## 5. Organização
Tickets em [`tickets/`](tickets/README.md), numerados **V01–V14**, para não se misturar com os T01–T25 da v1. Quatro fases:

| Fase | Tickets |
| --- | --- |
| A · Referência e direção | V01 banco de referências · V02 estilo Editorial · V03 estilo Tech/Mono |
| B · Repertório | V04 curadoria do registry · V05 layouts de vídeo · V06 looks de cor · V07 efeitos com máscara · V08 interfaces recriadas · V09 colagem de material de apoio |
| C · Direção | V10 cena sob medida por frase · V11 ritmo denso · V12 sound design denso · V14 guia de gravação |
| D · Validação | V13 bateria "nível referência" |

**Caminho crítico:** T24 → V01 → V02 → V08 → V10 → V11 → V12 → V13.

## 6. Riscos
- **Tempo de render:** mais blocos e cenas sob medida deixam o render mais lento. Há uma meta de render no V13.
- **Consistência do nível 3:** cenas geradas por frase podem variar demais. O QA automático e os padrões de cena do V10 são a defesa.
- **Fadiga do som:** um SFX a cada evento cansa se não houver variação e hierarquia (V12).
- **Licenças:** registry, novas fontes e novos SFX passam pela D2.
