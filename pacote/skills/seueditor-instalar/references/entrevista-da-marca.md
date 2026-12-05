# Entrevista da marca

Grava os fatos da marca no `perfil.md` da pasta de trabalho (`Documentos/Seu Editor/perfil.md`) e mostra ao usuário uma prévia dos vídeos com a marca aplicada. A marca troca só **nome, @, logo, cores e fontes**; o ritmo, os movimentos e o som são do estilo.

## Como conduzir

- Antes da primeira pergunta, diga em uma frase que são poucas perguntas e que ele pode pular qualquer uma ou deixar para depois.
- **Uma pergunta por mensagem**, curta. Pergunte só fatos da marca; gosto de edição (ritmo, música, efeitos) se decide em cada vídeo.
- "Pula", "depois" ou "não sei": siga para a próxima, sem insistir. "Para": pare e grave o que já tiver.
- Grave a cada resposta com `"$CLI" perfil salvar` (só as chaves daquela resposta). Assim nada se perde se a conversa parar.

## Perguntas, nesta ordem

1. **Nome** que aparece nos vídeos (da marca ou dele) → `--nome "..."`.
2. **@** principal → `--arroba "@..."` (o `@` é acrescentado se faltar).
3. **Nicho**: sobre o que são os vídeos e para quem → `--nicho "..."`.
4. **Logo**: peça para ele **arrastar o arquivo do logo para a conversa** (PNG com fundo transparente é o ideal; SVG, JPG e WEBP também servem). Use o caminho do arquivo que chegar: `--logo "/caminho/do/arquivo.png"`. A CLI copia para `Seu Editor/marca/logo.<ext>`. Se ele não tiver logo, pule: o CTA usa a inicial do @ num círculo.
5. **Cores**: aceite do jeito que ele disser.
   - Códigos (`#FF5A36`): use direto.
   - Nomes ("laranja e preto"): proponha códigos hexadecimais e confirme.
   - "As do logo": abra a imagem do logo, proponha 2 ou 3 cores com o código e confirme.
   - Mapeie para: a cor principal → `--cor-acento`; a segunda → `--cor-acento-2`; fundo de cards e telas → `--cor-fundo` (escura combina com o estilo Creator); texto → `--cor-texto`. Não precisa preencher todas: o que faltar fica a do estilo. Se trocar o acento, a cor do texto sobre ele (`sobre_acento`) é escolhida sozinha (preto ou branco).
6. **Fontes**: pergunte se a marca tem fontes. Só valem fontes do **Google Fonts** (licença aberta, D2).
   - Se ele disser uma fonte que não é do Google Fonts, explique e sugira a mais parecida de lá.
   - Se não tiver, ofereça manter as do estilo (Anton nos títulos, Inter nos textos, Montserrat na legenda) ou sugira um par. Sugestões de licença OFL: **títulos** Anton, Bebas Neue, Oswald, Archivo Black, Poppins (800, 900), Montserrat (900); **textos** Inter, DM Sans, Lato, Open Sans, Poppins, Space Grotesk; **elegante** Playfair Display nos títulos com Lato nos textos.
   - Grave com `--fonte-display "Família (pesos)"` (títulos e destaques), `--fonte-corpo "Família"` (textos) e, raramente, `--fonte-legenda`.
   - Depois de gravar fontes, baixe-as (precisa de internet, só do Google Fonts):
     ```sh
     "$CLI" estilo fontes dinamico-creator --perfil "$SE/perfil.md" --json
     ```
     Erro `fonte-inexistente`: a família ou o peso não existe no Google Fonts; confira o nome e grave de novo. Erro `sem-rede`: peça para conferir a internet e tente de novo.

Exemplo de uma gravação:

```sh
"$CLI" perfil salvar --nome "Ana Souza" --arroba "@anasouza" --json
"$CLI" perfil salvar --logo "/Users/ana/Downloads/logo.png" --json
"$CLI" perfil salvar --cor-acento "#FF5A36" --cor-fundo "#101014" --json
"$CLI" perfil salvar --fonte-display "Poppins (800, 900)" --fonte-corpo "Inter" --json
```

Erros do `perfil salvar`: `perfil-invalido` (cor ou fonte mal escrita: a mensagem diz qual; o perfil anterior fica intacto), `logo-inexistente` (o caminho não existe: peça para arrastar de novo), `logo-formato` (peça PNG ou SVG).

## Conferir e mostrar a prévia

1. `"$CLI" perfil validar --json`: `dados.faltando` lista o que ainda não foi preenchido (só informativo). O aviso `fontes-fora-do-cache` pede o `estilo fontes` acima.
2. Gere a prévia:
   ```sh
   "$CLI" marca previa --json
   ```
   Ela usa o `perfil.md` da pasta de trabalho e grava um PNG 1080×1920 em `dados.arquivo` (em segundos). O quadro mostra o título de gancho com o nome (o destaque na cor principal, na fonte de títulos) e o card de "seguir" com o logo e o @, sobre o fundo nas cores da marca.
3. **Mostre a imagem ao usuário** (abra ou anexe o PNG na conversa, como o seu app permitir) e pergunte: "Ficou com a cara da sua marca?"
4. Ajustes ("o amarelo ficou forte", "troca a fonte"): grave só o que mudou com `perfil salvar`, baixe fontes novas se houver e gere a prévia de novo. Para comparar com o estilo sem a marca: `"$CLI" marca previa --sem-perfil --saida "<outro>.png" --json`.

Erros da prévia: `fontes-ausentes` (rode o `estilo fontes` acima), `perfil-invalido` (corrija pelo `perfil salvar`), `previa-falhou` (rode `"$CLI" motor verificar --json`; se faltar algo, `instalacao-e-retomada.md`).

## O perfil.md

O `perfil salvar` mantém a seção `## Marca` (lista `- chave: valor`) e não toca no resto do arquivo. Anotações úteis sobre a marca que não são chaves (tom de voz, público, palavras que ele usa) podem ir na seção `## Notas`, escritas por você em texto livre, sem mexer na seção Marca.
