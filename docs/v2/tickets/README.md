# Tickets da v2

Derivados de [`../planejamento.md`](../planejamento.md). **Só começam depois da v1 pronta (T24 aprovado).** O progresso fica em [`STATUS.md`](STATUS.md).

## Fases

| Fase | Tickets |
| --- | --- |
| A · Referência e direção | [V01](V01-banco-de-referencias.md) banco de referências · [V02](V02-estilo-editorial.md) estilo Editorial · [V03](V03-estilo-tech-mono.md) estilo Tech/Mono · [V15](V15-estilo-pop-cor.md) estilo Pop/Cor |
| B · Repertório | [V04](V04-curadoria-registry.md) registry · [V05](V05-layouts-de-video.md) layouts de vídeo · [V06](V06-looks-de-cor.md) looks de cor · [V07](V07-efeitos-com-mascara.md) efeitos com máscara · [V08](V08-interfaces-recriadas.md) interfaces · [V09](V09-colagem-material-de-apoio.md) colagem · [V16](V16-blocos-prompt-motion.md) blocos do Prompt Motion · [V18](V18-ilustracoes-tematicas.md) ilustrações temáticas · [V32](V32-ilustracoes-3d-hibridas.md) ilustrações 3D híbridas |
| C · Direção | [V10](V10-cena-sob-medida.md) cena sob medida · [V11](V11-ritmo-denso.md) ritmo denso · [V12](V12-sound-design-denso.md) sound design · [V14](V14-guia-de-gravacao.md) guia de gravação · [V19](V19-explicacao-continua.md) explicação contínua |
| D · Validação | [V13](V13-bateria-nivel-referencia.md) bateria "nível referência" |
| E · Estilos de nicho | [V20](V20-fundacao-estilos-de-nicho.md) fundação · [V21](V21-estilo-estudio-noir.md) Estúdio Noir · [V22](V22-estilo-diario-de-cinema.md) Diário de Cinema · [V23](V23-estilo-prontuario.md) Prontuário · [V24](V24-estilo-autos.md) Autos · [V25](V25-estilo-pregao.md) Pregão · [V26](V26-estilo-caderno-de-receita.md) Caderno de Receita · [V27](V27-estilo-placar.md) Placar · [V28](V28-estilo-planta-baixa.md) Planta Baixa · [V29](V29-estilo-lousa.md) Lousa · [V30](V30-estilo-sessao.md) Sessão · [V31](V31-bateria-estilos-de-nicho.md) bateria |

## Grafo de dependências

```mermaid
flowchart LR
    T24 --> V01
    V01 --> V02 & V03 & V05 & V06 & V14 & V15
    T15 --> V07
    V01 --> V07
    V01 & V02 --> V04
    V02 & V03 --> V08
    T10 & V05 & V08 --> V09
    V02 & V04 & V05 & V08 --> V10
    V04 & V06 & V10 --> V11
    T17 & V11 --> V12
    V10 & V05 --> V18
    V10 & V11 & V18 --> V19
    V18 & V19 --> V32
    V02 & V03 & V04 & V05 & V06 & V07 & V08 & V09 & V10 & V11 & V12 & V14 & V15 --> V13
    V02 & V03 & V15 & V16 & V18 --> V20
    V20 --> V21 & V22 & V23 & V24 & V25 & V26 & V27 & V28 & V29 & V30
    V19 --> V28
    V21 & V22 & V23 & V24 & V25 & V26 & V27 & V28 & V29 & V30 --> V31
```

## Caminho crítico
T24 → V01 → V02 → V08 → V10 → V11 → V12 → V13

## Trilhas paralelas depois do V01
- **Estilos:** V02, V03 e V15.
- **Vídeo:** V05, V06 e V07.
- **Repertório:** V04 e depois V08 e V09.
- **Gravação:** V14.

## Trilhas paralelas depois do V20
Os 10 estilos (V21–V30) são independentes entre si: cada um mexe só no seu `estilo.json`, nos seus blocos exclusivos e nas suas ilustrações. O V28 espera o V19 (explicação contínua). O V31 fecha a fase.
