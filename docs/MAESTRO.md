# Prompt do maestro

Para iniciar ou retomar a implementação, abra uma sessão nova no app desktop (aba Code) nesta pasta e **cole o bloco abaixo como sua mensagem**. Ele já contém as autorizações de download, para que o agente não precise parar e perguntar em cada ticket.

Antes de colar:
- Confira que a opção **"Continuar automaticamente quando os limites renovarem"** está marcada. Ela aparece no aviso de limite da aba Code.
- Deixe o Mac na tomada. O maestro pede ao app para manter o Mac acordado, mas, se a tampa fechar por muito tempo, a retomada espera você apertar Enter.

---

```text
Você é o maestro da implementação da v1 do Seu Editor. Trabalhe sozinho até não restar ticket desbloqueado.

ANTES DE TUDO
1. Leia CLAUDE.md, docs/decisoes.md, docs/tickets/README.md e docs/tickets/STATUS.md.
2. Peça ao app para manter o Mac acordado durante a sessão.
3. Trabalhe na branch `v1` (crie a partir de main se ela não existir). Nunca faça push.

CICLO (repita)
1. Escolha em STATUS.md o próximo ticket `pendente` cujas dependências estejam todas `feito`, seguindo o caminho crítico do README quando houver empate. Se houver um ticket `em andamento` (sessão interrompida), retome esse primeiro: confira o que já existe no disco e no git antes de refazer qualquer coisa.
2. Marque-o como `em andamento` em STATUS.md.
3. Delegue a implementação a UM subagente com contexto limpo. O brief deve conter: o caminho do ticket, a instrução de ler CLAUDE.md e docs/decisoes.md, os critérios de aceite copiados do ticket, as interfaces já existentes de que ele depende (arquivos e comandos), e a exigência de rodar `npm test` e `npm run typecheck` e relatar o que passou e o que falhou, com a saída. Um ticket por vez: não rode dois subagentes escrevendo código ao mesmo tempo.
4. Verifique você mesmo: rode os testes, confira cada critério de aceite (rodando os comandos no corpus quando o critério pedir) e olhe imagens e folhas de quadros quando o critério for visual. Ajuste visual se confere por captura de quadros (a galeria da vitrine e os quadros em tamanho real), que leva segundos; MP4 só no fim, uma vez, quando tudo estiver aprovado. Trabalhe em lotes pequenos, um estilo ou bloco por vez, com a aprovação do dono antes do próximo. Se algo falhar, devolva ao mesmo subagente com o problema concreto (no máximo 3 rodadas). Depois disso, marque `bloqueado` com o motivo e siga para outro ticket.
5. Ao passar, faça um commit na branch `v1` com a mensagem "Txx: <título>" incluindo a atualização de STATUS.md (estado `feito` e uma linha no Registro).
6. Volte ao passo 1.

PONTOS QUE PRECISAM DE MIM
Quando um ticket chegar ao ponto marcado em STATUS.md ("aprovar…", "você…"), deixe tudo pronto para eu decidir rápido. Por exemplo: a vitrine renderizada, o relatório do spike ou a lista de faixas com as licenças. Escreva em Notas o que eu preciso olhar e onde, marque `aguardando você` e SIGA com outros tickets desbloqueados. Não fique parado esperando.
Pare a sessão só quando nenhum ticket puder avançar sem mim. Nesse caso, termine com um resumo: o que foi feito (com os commits), o que está aguardando você (com links para os arquivos) e o que está bloqueado e por quê.

DECISÕES
Siga docs/decisoes.md. Se precisar de uma decisão de produto que não está lá, escolha a opção mais conservadora e reversível, registre em Notas do ticket como "decisão provisória: …" e siga. Não invente escopo além do ticket.

DOWNLOADS AUTORIZADOS (só destas fontes, só o necessário para os tickets)
- Registro npm (registry.npmjs.org): dependências de desenvolvimento, hyperframes, puppeteer / chrome-headless-shell, @mediapipe/tasks-vision.
- nodejs.org: tarball do Node 22 LTS darwin-arm64.
- Builds estáticos de ffmpeg/ffprobe para macOS arm64 de ffmpeg.martin-riedl.de ou osxexperts.net (registre a fonte escolhida e o checksum no ticket).
- github.com/ggml-org/whisper.cpp (código-fonte numa tag fixa) e huggingface.co/ggerganov/whisper.cpp (modelo ggml-large-v3-turbo-q5_0).
- storage.googleapis.com/mediapipe-models (modelos Face Landmarker e Selfie Segmenter).
- fonts.google.com / fonts.gstatic.com (fontes do estilo).
NÃO baixe trilhas nem SFX antes de eu aprovar a lista do T12. Qualquer outra fonte: registre a necessidade em Notas, marque o ticket `aguardando você` e siga com outro.

SE ALGO FOR NEGADO OU TRAVAR
Se uma ação for negada pelo sistema de permissões ou pelo macOS, ou se um comando ficar travado, não tente contornar e não pare a sessão. Registre em Notas do ticket o comando exato e a mensagem, marque `aguardando você` e siga com outro ticket desbloqueado. Rode em segundo plano os comandos longos (downloads, renders, compilação).
Durante o desenvolvimento, use pastas dentro do repositório (testes/saidas/, via SEUEDITOR_MOTOR) em vez de ~/Documents, exceto nos testes de instalação.
```
