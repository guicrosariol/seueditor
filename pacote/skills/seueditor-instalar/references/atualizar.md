# Modos de atualização

## Atualizar a marca

Quando o usuário pedir para mudar um dado ("muda minha cor para azul", "troquei de @", "tenho um logo novo", "quero outra fonte"):

1. Grave **só o que mudou**, sem refazer as outras perguntas:
   ```sh
   "$CLI" perfil salvar --cor-acento "#2F6BFF" --json        # cor
   "$CLI" perfil salvar --arroba "@novoarroba" --json         # @
   "$CLI" perfil salvar --logo "/caminho/do/logo-novo.png" --json   # logo (peça para arrastar o arquivo)
   "$CLI" perfil salvar --fonte-display "Bebas Neue" --json   # fonte
   "$CLI" perfil salvar --remover logo --json                 # tirar algo
   ```
   O resto do `perfil.md` fica como estava. Se ainda não existir perfil, o comando cria um com o que ele disse.
2. Fonte nova: baixe com `"$CLI" estilo fontes dinamico-creator --perfil "$SE/perfil.md" --json` (veja `entrevista-da-marca.md`).
3. Mostre a prévia: `"$CLI" marca previa --json` e a imagem de `dados.arquivo`.
4. Diga que vale para os próximos vídeos. Um vídeo já entregue só muda se ele pedir uma nova versão.

## Atualizar o Seu Editor

Quando o usuário mandar um ZIP novo e disser "atualize":

1. Descompacte o ZIP numa pasta temporária e, de dentro dela, rode `bash instalar.sh` no macOS/Git Bash, ou `.\instalar.cmd` no Windows com PowerShell/CMD (igual ao `LEIA-ME-AGENTE.md`). O mesmo comando instala e atualiza. Rode em segundo plano se precisar e espere a linha `RESULTADO:`.
2. Tranquilize o usuário: a atualização **não mexe** em `perfil.md`, `aprendizado.md`, `estilos/`, `recebidos/`, `projetos/` nem `prontos/`. Só o `.motor/` é trocado, e o motor já baixado é reaproveitado (só baixa o que mudou de versão).
3. Confira `"$MOTOR/instalado.json"`: `modo` deve ser `atualizacao`, `versao` a nova e `versaoAnterior` a antiga. Conte ao usuário: "Atualizei o Seu Editor da versão X para a Y."
4. Aja pelo código de saída do `instalar.sh` (tabela em `instalacao-e-retomada.md`): 3 → retome o motor; 4 → `--host`; 1 → leia `ERRO:` e `O que fazer:`. Se a atualização falhar, a versão anterior continua funcionando.
5. Rode o autoteste (`autoteste.md`). Se ele ficar verde, diga que está pronto.
6. Se o app não mostrar as skills novas, peça para ele fechar e abrir o app (ou abrir uma conversa nova).
7. **Vídeos antigos depois da atualização:** quem pede um ajuste num vídeo feito antes da atualização pode ver pequenas mudanças além do que pediu (posição ou quebra da legenda, um texto que some ou volta), porque o programa novo refaz a composição inteira. O projeto é de antes da atualização quando o `criadoEm` do `projetos/<p>/projeto.json` é anterior ao `instaladoEm` do `"$MOTOR/instalado.json"`. Nesse caso, ao entregar o ajuste, avise em uma frase, por exemplo: "Como o Seu Editor foi atualizado depois desse vídeo, a nova versão pode ter pequenas diferenças além do que você pediu."

Sem ZIP novo, "atualizar" não baixa versão nova: explique que a atualização chega como um ZIP novo, enviado pela equipe do Seu Editor.
