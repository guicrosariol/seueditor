# Escolha do estilo

O estilo define o jeito da edição: ritmo dos cortes, movimentos, legenda, som e as cores e fontes de base (que a marca pode trocar). A escolha fica gravada no `perfil.md` (chave `estilo`) e vale para os próximos vídeos.

## Listar

```sh
"$CLI" estilo listar --json
```

`dados.estilos[]` traz `{ id, nome, descricao, origem, valido }`. `origem: "base"` vem com o Seu Editor; `"usuario"` é um estilo personalizado em `Seu Editor/estilos/`. Ignore os que vierem com `valido: false` e avise o usuário que aquele estilo tem um problema.

## Conduzir

- **Só um estilo válido** (a v1 tem só o **Dinâmico / Creator**): não faça pergunta. Diga em uma frase qual é e como ele é (use a `descricao`), por exemplo: "Seus vídeos vão sair no estilo Dinâmico: cortes secos, títulos grandes e legenda palavra por palavra com destaque na sua cor." Depois grave a escolha (passo abaixo).
- **Mais de um:** apresente cada um com o `nome` e uma frase da `descricao`, pergunte qual combina mais com os vídeos dele e, se ajudar, mostre a prévia de cada um com a marca: `"$CLI" marca previa --estilo <id> --saida "<pasta temporária>/<id>.png" --json`.

## Gravar

```sh
"$CLI" perfil salvar --estilo dinamico-creator --json
```

Erro `estilo-inexistente`: o id não existe; use um de `estilo listar`. Para voltar ao padrão: `"$CLI" perfil salvar --remover estilo --json`.

Trocar de estilo depois é pedir de novo; os vídeos já entregues não mudam.
