# Sistema de estilos: estilo, marca e aprendizado

Um **estilo** não é um template: é um conjunto de regras (cores e fontes de base, física do movimento, ritmo, legenda, som e cortes) que todos os blocos leem. Trocar o estilo, ou a marca, muda todos os blocos de uma vez, sem mexer neles.

## 1. De onde vem cada valor

Quatro camadas, da mais fraca para a mais forte:

| Camada | Arquivo | O que pode mudar |
| --- | --- | --- |
| Estilo-base | `$MOTOR/estilos/<id>.json` (v1: `dinamico-creator`) | Tudo. Nunca edite: é substituído a cada atualização. |
| Estilo do usuário | `$SE/estilos/<id>.json` (mesmo id vence o de base) | Tudo. Ainda não é criado pela v1. |
| Aprendizado | `$SE/aprendizado.md` | Cortes, áudio, legenda e parte do visual (punch-in e ritmo). Vence o estilo. |
| Marca | `$SE/perfil.md` (seção `## Marca`) | **Só** cores, fontes e logo. Vence o estilo nesses campos. |

- O estilo usado é o do `decupagem.json` (`estilo`), ou o do `perfil.md` (`estilo:`), ou o `dinamico-creator`.
- `compor` e `mixar` aplicam sozinhos o estilo, o aprendizado e a marca; `cortes sugerir` aplica a seção `## Cortes`. Você não copia nenhum valor para o plano.
- Para ignorar o aprendizado num teste: `seueditor compor <p> --sem-aprendizado`, `seueditor mixar <p> --sem-aprendizado`, `seueditor cortes sugerir --projeto <p> --sem-aprendizado`.

## 2. O que tem num estilo (`estilo.json`)

| Seção | Para que serve | Quem usa |
| --- | --- | --- |
| `tokens` | cores, fontes, tamanhos, raios, sombras, espaçamentos, safe area, `reforco_texto` (tarja atrás dos blocos de texto sobre fundo claro: `cor`, `opacidade`) | blocos (variáveis CSS), legenda, QA |
| `movimento` | easings, durações, mola, punch-in, `ritmo` (`intervalo_corte_s`, `densidade_motion`, `max_motion_seguido_s`) | blocos, QA de ritmo, você ao planejar |
| `camera_e_legenda` | legenda (fonte, tamanho, caixa, cores, contorno, posição, linhas) e punch-in | `compor`, QA |
| `som` | loudness, voz, `musica` (climas, `volume_fala_db`, `volume_pausa_db`, fades), ducking, `sfx` | `mixar` |
| `cortes` | `silencio_min_ms`, `respiro_ms`, retake, tropeços, pausa dramática | `cortes sugerir` |

Os blocos só consomem as variáveis de `$MOTOR/estilos/TOKENS.md` (`--cor-acento`, `--fonte-display`, `--easing-entrada`...). Uma cena de nível 3 usa as mesmas (`references/composicao-hibrida.md`).

Comandos para olhar:

```sh
seueditor estilo listar                                 # estilos disponíveis
seueditor estilo validar dinamico-creator               # confere um estilo
seueditor estilo css dinamico-creator --perfil "$SE/perfil.md"   # as variáveis CSS com a marca
seueditor perfil validar                                # a marca e as fontes em cache
```

## 3. A marca

- O `perfil.md` troca `tokens.cores` (`acento`, `fundo`, `texto`...), `tokens.fontes` (`display`, `corpo`, `legenda`) e o logo. O ritmo, os movimentos, os cortes e o som continuam os do estilo.
- Fonte nova precisa estar no cache: se o `compor` disser `fontes-ausentes`, rode o `estilo fontes` da `dica`.
- Mudar a marca é com a skill `seueditor-instalar` (`perfil salvar`). Depois, recomponha os projetos abertos (`compor` → `renderizar`) se o usuário quiser a marca nova neles.

## 4. O aprendizado

O `aprendizado.md` guarda gosto, não fatos da marca. As chaves que a máquina aplica e as notas que só você lê estão em `references/ajustes-e-memoria.md`. Regra prática:

- "A música tá alta", "a legenda tá grande", "corta menos", "sem zoom": é **ajuste** de uma chave do estilo, gravado com `seueditor aprendizado gravar ... --chave ...`.
- "Não gosto de texto atrás de mim", "prefiro cards em vez de listas": é **nota**, gravada com `--nota`; você a segue ao escrever os próximos planos.
- "Quero a cor da marca roxa": é **marca**, vai para o `perfil.md` pela skill `seueditor-instalar`.
