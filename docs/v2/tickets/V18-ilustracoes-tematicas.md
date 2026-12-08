# V18 — Ilustrações temáticas nas cenas

**Fase:** B · Repertório · **Depende de:** V10, V05 · **Destrava:** V19 · **Decisões:** DV4, DV6

## Contexto
Num Reel concorrente analisado em 2026-12-07 (mesmo roteiro dos nossos exemplos: Residencial Aurora e Botox), a edição de cortes, legenda e layout está no nosso nível. A diferença está **no que aparece na tela**: em vez de só texto e número, a frase é ilustrada com um desenho do assunto:

- **Prédio** em 3D numa cidade à noite, que sobe andar por andar enquanto o contador vai de 11 a 18 ("18 andares subindo em Pinheiros").
- **Mapa** com ruas nomeadas, um pino no endereço e a rota desenhada até o metrô ("a 4 minutos a pé do metrô").
- **Planta** isométrica do apartamento, com cômodos rotulados (suíte 1, suíte 2, varanda) e a metragem ("72 m², duas suítes e varanda gourmet").
- **Rosto anatômico** com os músculos que se acendem e um rótulo com linha-guia ("o frontal faz as linhas horizontais", "o corrugador faz o famoso 11").
- Selo discreto de "imóvel ilustrativo" / "conteúdo ilustrativo" no canto.

As nossas cenas de nível 3 (V10) são de tipografia e estrutura. Não temos como desenhar o objeto de que a pessoa fala.

**Restrição:** a DV6 deixa a geração de imagem por IA fora do produto. As ilustrações são **vetoriais e feitas em código** (SVG + CSS/GSAP, inclusive 3D com `transform`), deterministas e sem rede, como os blocos.

## Objetivo
O agente consegue ilustrar uma frase com um desenho do assunto (lugar, objeto, corpo, processo), animado nas palavras da fala, no nível visual do concorrente.

## Escopo
- **Biblioteca de ilustrações-base** em `pacote/motion/ilustracoes/`, parametrizáveis e só com tokens do estilo. Primeira leva, pelos nichos mais comuns dos criadores:
  - `predio` (andares, altura animada, janelas acesas, skyline ao fundo);
  - `mapa` (malha de ruas, nomes de ruas, pino, rota desenhada, ícone de destino: metrô, escola, praia…);
  - `planta` (cômodos parametrizáveis, rótulos com m², vista isométrica);
  - `rosto-anatomia` (frente, com regiões e músculos acendíveis: frontal, corrugador, orbicular, masseter…);
  - `corpo` (silhueta com regiões: coluna, joelho, abdômen);
  - `produto` (caixa ou frasco genérico com rótulo, para nichos de loja e estética);
  - `grafico-objeto` (moedas, pilha de notas, cofre, para finanças).
- Cada ilustração expõe **partes nomeadas** (`andar[n]`, `rua[nome]`, `comodo[id]`, `musculo[id]`) que a cena acende, rotula ou anima numa âncora da fala.
- **Padrões de cena novos** que usam as ilustrações: `ilustracao-rotulada` (desenho + rótulos com linha-guia entrando na palavra) e `ilustracao-contador` (desenho que muda com o número: andares, m², preço).
- `seueditor cena criar --padrao ilustracao-rotulada --ilustracao <id>`; o `cena validar` passa a conferir se cada rótulo da cena aparece na `fala`.
- Selo "ilustrativo" automático (campo `parametros.ilustrativo`, padrão ligado em mapa, planta e anatomia), pequeno, fora da safe zone dos botões.
- `references/cena-sob-medida.md`: quando ilustrar (a frase cita um lugar, um objeto ou uma parte do corpo) e quando não ilustrar (opinião, história, conexão pessoal = respiro).
- Afinidade com os 4 estilos (`estilos` no catálogo): traço, preenchimento e paleta saem dos tokens.

Fora deste ticket: sequências longas que encadeiam várias ilustrações (V19) e qualquer geração de imagem por IA (DV6).

## Critérios de aceite
- [ ] As 7 ilustrações renderizam nos 4 estilos sem rede, de forma determinística (mesmo hash em duas execuções), dentro do limite de custo por cena do V10.
- [ ] As partes nomeadas animam no quadro da âncora (erro ≤ 1 quadro), medido como no T13.
- [ ] O `cena validar` recusa um rótulo que não está na `fala`.
- [ ] Prova com o roteiro do concorrente (gravado pelo dono, ou o caso do V13 mais próximo): o trecho do imóvel com prédio, mapa e planta, e o trecho do Botox com o rosto anatômico, QA final sem falhas. Saída em `testes/saidas/v18/`.
- [ ] Comparação lado a lado com o Reel concorrente em `testes/saidas/v18/comparacao.md` (só texto e quadros nossos; o vídeo de terceiros fica fora do git).
- [ ] O dono avalia as ilustrações como "no nível do concorrente" em pelo menos 3 de 4 trechos.

## Ponto que precisa de você
- Se o vetorial em código não chegar ao nível do concorrente, decidir se a DV6 abre uma exceção para imagens geradas por IA (com um custo e uma dependência de rede novos).
