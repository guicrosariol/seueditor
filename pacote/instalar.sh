#!/bin/bash
# Instalador do Seu Editor (T20; decisões D3, D4, D6, D7 e D8).
#
# Uso:  bash instalar.sh [--sem-runtime] [--host claude|codex|antigravity]... [--ajuda]
#
# O mesmo comando instala e atualiza. Ele:
#   1. cria a pasta de trabalho (Documentos/Seu Editor) e as pastas do usuário;
#   2. monta o motor novo em `.motor.novo/` (scripts, estilos-base, motion,
#      som, rastreamento, instalador, skills e agentes) e só então troca com o
#      `.motor/` atual, levando junto o runtime já baixado (troca atômica);
#   3. roda `instalador/runtime.sh` (Node, ffmpeg, whisper, HyperFrames, Chrome,
#      MediaPipe), que é idempotente: o que já está íntegro não é baixado de novo;
#   4. detecta TODOS os hosts instalados (Claude, Codex, Antigravity), copia as
#      skills para cada um e gera os subagentes no formato de cada host
#      (adaptador `instalador/agentes.ts`, rodado com o Node do runtime);
#   5. registra a instalação em `.motor/instalado.json` e imprime um resumo.
#
# Nunca toca nos dados do usuário (D8): perfil.md, aprendizado.md, estilos/,
# recebidos/, projetos/ e prontos/.
#
# Opções:
#   --sem-runtime   não roda o runtime.sh (nada é baixado). Os subagentes só
#                   são gerados se o Node do runtime já existir.
#   --host <id>     instala nesse host mesmo que ele não seja detectado.
#
# Variáveis (desenvolvimento e testes):
#   HOME                     base das pastas dos hosts e de ~/Documents
#   SEUEDITOR_PASTA          pasta de trabalho (padrão: $HOME/Documents/Seu Editor)
#   SEUEDITOR_MOTOR          pasta .motor (padrão: $SEUEDITOR_PASTA/.motor)
#   SEUEDITOR_APLICATIVOS    pasta de aplicativos para a detecção (padrão: /Applications)
#   CODEX_HOME               pasta de config do Codex (padrão: $HOME/.codex)
#   SEUEDITOR_TESTE_INTERROMPER=troca   mata o instalador no meio da troca (só testes)
#
# Saída: 0 = tudo certo; 1 = erro (a instalação anterior continua intacta);
#        3 = pacote instalado, mas o runtime ficou incompleto;
#        4 = pacote instalado, mas nenhum host foi encontrado.
#
# Compatível com o bash 3.2 do macOS. Sem sudo, sem Homebrew e sem o PATH do usuário.

set -u
# Delegar antes de consumir os argumentos e antes de limpar o PATH do Git Bash.
case $(/usr/bin/uname -s) in
  MINGW*|MSYS*|CYGWIN*)
    PACOTE_WIN=$(cd "$(/usr/bin/dirname "$0")" && pwd)
    INSTALADOR_WIN=$(/usr/bin/cygpath -w "$PACOTE_WIN/instalar.ps1") || exit 1
    WINDOWS_WIN=$(/usr/bin/cygpath -u "${SystemRoot:-C:\\Windows}") || exit 1
    exec "$WINDOWS_WIN/System32/WindowsPowerShell/v1.0/powershell.exe" -NoProfile -ExecutionPolicy Bypass -File "$INSTALADOR_WIN" "$@"
    ;;
esac
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C
umask 022

msg() { printf '%s\n' "$*"; }
erro() { printf 'ERRO: %s\n' "$*" >&2; }
falhar() {
  erro "$1"
  [ -n "${2:-}" ] && printf 'O que fazer: %s\n' "$2" >&2
  limpar_trava
  exit 1
}

# ------------------------------------------------------------------ argumentos

SEM_RUNTIME=0
HOSTS_FORCADOS=""
while [ $# -gt 0 ]; do
  case $1 in
    --sem-runtime) SEM_RUNTIME=1 ;;
    --host)
      shift
      case ${1:-} in
        claude|codex|antigravity) HOSTS_FORCADOS="$HOSTS_FORCADOS $1" ;;
        *) erro "host desconhecido: ${1:-(vazio)}. Use claude, codex ou antigravity."; exit 1 ;;
      esac ;;
    --ajuda|-h|--help) sed -n '2,40p' "$0" | sed 's/^# \{0,1\}//'; exit 0 ;;
    *) erro "opção desconhecida: $1 (veja --ajuda)."; exit 1 ;;
  esac
  shift
done

# ------------------------------------------------------------------ pastas

PACOTE=$(cd "$(dirname "$0")" && pwd)
[ -n "${HOME:-}" ] || { erro "a variável HOME não está definida."; exit 1; }
PASTA=${SEUEDITOR_PASTA:-"$HOME/Documents/Seu Editor"}
case $PASTA in /*) ;; *) PASTA="$(pwd)/$PASTA" ;; esac
MOTOR=${SEUEDITOR_MOTOR:-"$PASTA/.motor"}
case $MOTOR in /*) ;; *) MOTOR="$(pwd)/$MOTOR" ;; esac
MOTOR=${MOTOR%/}
NOVO="$MOTOR.novo"
ANTIGO="$MOTOR.antigo"
TRAVA="$MOTOR.trava"
APLICATIVOS=${SEUEDITOR_APLICATIVOS:-/Applications}
CODEX_DIR=${CODEX_HOME:-"$HOME/.codex"}

# O que vem do pacote para dentro do .motor (D8). `skills`, `agentes` e o
# próprio instalar.sh vão junto para que o motor possa se reinstalar sozinho
# (por exemplo, num host instalado depois).
ITENS_MOTOR="scripts estilos motion som rastreamento instalador skills agentes autoteste versao.json instalar.sh"
# Estado do runtime que sobrevive à troca do .motor.
ITENS_PRESERVADOS="runtime .baixando cache"

# ------------------------------------------------------------------ trava

TEM_TRAVA=0
limpar_trava() { [ $TEM_TRAVA = 1 ] && rm -rf "$TRAVA"; TEM_TRAVA=0; return 0; }
pegar_trava() {
  mkdir -p "$(dirname "$TRAVA")" 2>/dev/null
  if ! mkdir "$TRAVA" 2>/dev/null; then
    dono=$(cat "$TRAVA/pid" 2>/dev/null || true)
    if [ -n "$dono" ] && kill -0 "$dono" 2>/dev/null; then
      erro "já existe uma instalação do Seu Editor em andamento (processo $dono)."
      printf 'O que fazer: espere ela terminar e rode de novo.\n' >&2
      exit 1
    fi
    rm -rf "$TRAVA"   # trava de uma execução interrompida
    mkdir "$TRAVA" 2>/dev/null || { erro "não consegui criar $TRAVA."; exit 1; }
  fi
  printf '%s' $$ > "$TRAVA/pid"
  TEM_TRAVA=1
}

# ------------------------------------------------------------------ verificações

[ "$(uname -s)" = Darwin ] || { erro "o Seu Editor por enquanto só funciona no macOS."; exit 1; }
[ "$(id -u)" != 0 ] || { erro "não rode o instalador como administrador (sudo)."; printf 'O que fazer: rode de novo sem sudo.\n' >&2; exit 1; }
for item in scripts/seueditor.ts versao.json instalador/runtime.sh instalador/agentes.ts; do
  [ -e "$PACOTE/$item" ] || { erro "o pacote está incompleto: falta $item em $PACOTE."; printf 'O que fazer: descompacte o ZIP do Seu Editor de novo e rode o instalar.sh de dentro da pasta descompactada.\n' >&2; exit 1; }
done

versao_de() { # $1 = arquivo JSON com "versao"
  sed -n 's/.*"versao"[[:space:]]*:[[:space:]]*"\([^"]*\)".*/\1/p' "$1" 2>/dev/null | head -n 1
}
VERSAO=$(versao_de "$PACOTE/versao.json")
[ -n "$VERSAO" ] || { erro "não consegui ler a versão em $PACOTE/versao.json."; exit 1; }

case $PACOTE in
  "$MOTOR"|"$MOTOR"/*) DE_DENTRO_DO_MOTOR=1 ;;
  *) DE_DENTRO_DO_MOTOR=0 ;;
esac

pegar_trava
trap 'limpar_trava' EXIT
trap 'limpar_trava; exit 130' INT TERM

# ------------------------------------------------------------------ recuperação

# Uma execução anterior pode ter sido interrompida no meio da troca. Os nomes
# fixos (.motor.novo, .motor.antigo) permitem retomar daqui:
#  - sem .motor e com .motor.antigo: a troca não terminou; volta o antigo;
#  - com os dois: a troca terminou; traz o runtime do antigo, se ficou lá.
if [ -d "$ANTIGO" ]; then
  if [ ! -d "$MOTOR" ]; then
    mv "$ANTIGO" "$MOTOR" || falhar "não consegui restaurar $MOTOR a partir de $ANTIGO."
    msg "Recuperei a instalação anterior (uma atualização tinha sido interrompida)."
  else
    for item in $ITENS_PRESERVADOS; do
      if [ -e "$ANTIGO/$item" ] && [ ! -e "$MOTOR/$item" ]; then
        mv "$ANTIGO/$item" "$MOTOR/$item" || falhar "não consegui recuperar $item de $ANTIGO."
      fi
    done
    rm -rf "$ANTIGO"
  fi
fi
[ "$DE_DENTRO_DO_MOTOR" = 1 ] || rm -rf "$NOVO"

# ------------------------------------------------------------------ pasta do usuário

MODO=instalacao
VERSAO_ANTERIOR=""
if [ -f "$MOTOR/instalado.json" ]; then
  MODO=atualizacao
  VERSAO_ANTERIOR=$(versao_de "$MOTOR/instalado.json")
fi

if [ "$MODO" = atualizacao ]; then
  msg "Seu Editor $VERSAO: atualizando (versão instalada: ${VERSAO_ANTERIOR:-desconhecida})."
else
  msg "Seu Editor $VERSAO: instalando."
fi
msg "Pasta de trabalho: $PASTA"

# Só cria o que falta; o conteúdo do usuário nunca é tocado (D8).
for sub in recebidos projetos prontos estilos; do
  mkdir -p "$PASTA/$sub" 2>/dev/null ||
    falhar "não consegui criar a pasta $PASTA/$sub." "Confira se a pasta Documentos existe e se você tem permissão de escrita nela."
done

# Lista do que a instalação anterior pôs nos hosts (para remover o que saiu do pacote).
ANTERIORES=""
[ -f "$MOTOR/instalado-arquivos.txt" ] && ANTERIORES=$(cat "$MOTOR/instalado-arquivos.txt")

# ------------------------------------------------------------------ motor novo

if [ "$DE_DENTRO_DO_MOTOR" = 1 ]; then
  # Reinstalação a partir do próprio .motor (ex.: um host novo): não há o que
  # trocar, só skills, agentes e runtime.
  msg "[1/4] Motor: reaproveitando $MOTOR."
else
  msg "[1/4] Motor: preparando os arquivos da versão $VERSAO..."
  mkdir -p "$NOVO" || falhar "não consegui criar $NOVO." "Confira o espaço em disco e as permissões e rode de novo."
  for item in $ITENS_MOTOR; do
    [ -e "$PACOTE/$item" ] || continue
    if ! cp -R "$PACOTE/$item" "$NOVO/$item" 2>/dev/null; then
      rm -rf "$NOVO"
      falhar "não consegui copiar $item para o motor novo. A instalação anterior não foi alterada." \
        "Confira o espaço em disco e se o ZIP foi descompactado por inteiro, e rode de novo."
    fi
  done
  mkdir -p "$NOVO/bin"
  cat > "$NOVO/bin/seueditor" <<'LANCADOR'
#!/bin/sh
# Atalho da CLI do Seu Editor: roda scripts/seueditor.ts com o Node do runtime (nunca o do PATH).
MOTOR=$(cd "$(dirname "$0")/.." && pwd)
NODE="$MOTOR/runtime/node/bin/node"
if [ ! -x "$NODE" ]; then
  echo "ERRO: o Node do Seu Editor não está instalado em $NODE." >&2
  echo "O que fazer: use a skill seueditor-instalar para terminar a instalação." >&2
  exit 1
fi
export SEUEDITOR_MOTOR="${SEUEDITOR_MOTOR:-$MOTOR}"
exec "$NODE" "$MOTOR/scripts/seueditor.ts" "$@"
LANCADOR
  chmod 755 "$NOVO/bin/seueditor" || { rm -rf "$NOVO"; falhar "não consegui preparar $NOVO/bin/seueditor."; }
  xattr -r -d com.apple.quarantine "$NOVO" 2>/dev/null || true

  # Troca: .motor -> .motor.antigo, .motor.novo -> .motor, e o runtime do
  # antigo volta para o novo. Cada passo é um rename (atômico no mesmo disco).
  msg "      Trocando o motor..."
  if [ -d "$MOTOR" ]; then
    mv "$MOTOR" "$ANTIGO" || { rm -rf "$NOVO"; falhar "não consegui mover o motor antigo. A instalação anterior não foi alterada."; }
  fi
  if [ "${SEUEDITOR_TESTE_INTERROMPER:-}" = troca ]; then kill -9 $$; fi
  if ! mv "$NOVO" "$MOTOR"; then
    [ -d "$ANTIGO" ] && mv "$ANTIGO" "$MOTOR"
    rm -rf "$NOVO"
    falhar "não consegui ativar o motor novo. A instalação anterior foi mantida."
  fi
  if [ -d "$ANTIGO" ]; then
    for item in $ITENS_PRESERVADOS; do
      if [ -e "$ANTIGO/$item" ]; then
        rm -rf "$MOTOR/$item"
        mv "$ANTIGO/$item" "$MOTOR/$item" || falhar "não consegui reaproveitar $item do motor anterior (ele ficou em $ANTIGO; rode o instalador de novo)."
      fi
    done
    rm -rf "$ANTIGO"
  fi
  msg "      Motor $VERSAO ativo em $MOTOR"
fi

# ------------------------------------------------------------------ runtime

RUNTIME_ESTADO=pulado
if [ $SEM_RUNTIME = 1 ]; then
  msg "[2/4] Runtime: pulado (--sem-runtime)."
else
  msg "[2/4] Runtime (pode levar alguns minutos na primeira vez):"
  /bin/sh "$MOTOR/instalador/runtime.sh" "$MOTOR"
  case $? in
    0) RUNTIME_ESTADO=completo ;;
    3) RUNTIME_ESTADO=incompleto ;;
    *) RUNTIME_ESTADO=falhou ;;
  esac
fi

NODE="$MOTOR/runtime/node/bin/node"
NODE_OK=0
[ -x "$NODE" ] && "$NODE" -e 'process.exit(0)' >/dev/null 2>&1 && NODE_OK=1

# Fontes de todos os estilos (Google Fonts, uma vez): o vídeo sai com a fonte certa em qualquer
# estilo, mesmo offline depois. Fica no cache, que sobrevive às atualizações.
FONTES_ESTADO=pulado
if [ $SEM_RUNTIME = 0 ] && [ $NODE_OK = 1 ]; then
  msg "      Fontes dos estilos:"
  if SEUEDITOR_MOTOR="$MOTOR" "$NODE" "$MOTOR/scripts/seueditor.ts" estilo fontes --todos; then
    FONTES_ESTADO=completo
  else
    FONTES_ESTADO=falhou
    erro "não consegui baixar as fontes dos estilos (precisa de internet uma vez)."
  fi
fi

# ------------------------------------------------------------------ hosts

detectado() { # $1 = host; imprime o motivo e devolve 0 se o host está instalado
  case $1 in
    claude)
      for m in "$APLICATIVOS/Claude.app" "$HOME/Applications/Claude.app" "$HOME/.claude" "$HOME/.local/bin/claude"; do
        [ -e "$m" ] && { printf '%s' "$m"; return 0; }
      done ;;
    codex)
      for m in "$APLICATIVOS/Codex.app" "$HOME/Applications/Codex.app" "$CODEX_DIR"; do
        [ -e "$m" ] && { printf '%s' "$m"; return 0; }
      done ;;
    antigravity)
      for m in "$APLICATIVOS/Antigravity.app" "$HOME/Applications/Antigravity.app" "$HOME/.gemini/antigravity" "$HOME/.gemini/antigravity-cli"; do
        [ -e "$m" ] && { printf '%s' "$m"; return 0; }
      done ;;
  esac
  return 1
}
pasta_skills() {
  case $1 in
    claude) printf '%s' "$HOME/.claude/skills" ;;
    codex) printf '%s' "$HOME/.agents/skills" ;;
    antigravity) printf '%s' "$HOME/.gemini/config/skills" ;;
  esac
}
pasta_agentes() {
  case $1 in
    claude) printf '%s' "$HOME/.claude/agents" ;;
    codex) printf '%s' "$CODEX_DIR/agents" ;;
    antigravity) printf '%s' "$HOME/.gemini/config/agents" ;;
  esac
}
nome_host() {
  case $1 in
    claude) printf 'Claude (app desktop / Claude Code)' ;;
    codex) printf 'OpenAI Codex' ;;
    antigravity) printf 'Google Antigravity' ;;
  esac
}

SKILLS_NOMES=""
if [ -d "$MOTOR/skills" ]; then
  for s in "$MOTOR/skills"/*/; do
    [ -f "${s}SKILL.md" ] && SKILLS_NOMES="$SKILLS_NOMES $(basename "$s")"
  done
fi
AGENTES_QTD=0
if [ -d "$MOTOR/agentes" ]; then
  for a in "$MOTOR/agentes"/*.md; do
    [ -f "$a" ] || continue
    case $(basename "$a") in LEIAME.md|.*) continue ;; esac
    AGENTES_QTD=$((AGENTES_QTD + 1))
  done
fi

# Copia uma skill para a pasta do host sem deixá-la pela metade.
instalar_skill() { # $1 = nome, $2 = pasta de skills do host
  tmp="$2/.$1.seueditor-tmp"
  rm -rf "$tmp"
  cp -R "$MOTOR/skills/$1" "$tmp" || { rm -rf "$tmp"; return 1; }
  rm -rf "$2/$1"
  mv "$tmp" "$2/$1"
}

msg "[3/4] Hosts:"
INSTALADOS=""          # lista de caminhos criados nos hosts (um por linha)
HOSTS_JSON=""
HOSTS_OK=""
AGENTES_PENDENTES=0
FALHAS_HOST=""
for h in claude codex antigravity; do
  motivo=$(detectado $h || true)
  forcado=0
  case " $HOSTS_FORCADOS " in *" $h "*) forcado=1 ;; esac
  if [ -z "$motivo" ] && [ $forcado = 0 ]; then
    msg "  - $(nome_host $h): não encontrado."
    continue
  fi
  [ -z "$motivo" ] && motivo="--host $h"
  dir_s=$(pasta_skills $h)
  dir_a=$(pasta_agentes $h)
  ok_h=1
  mkdir -p "$dir_s" 2>/dev/null || ok_h=0
  qtd_s=0
  for s in $SKILLS_NOMES; do
    if [ $ok_h = 1 ] && instalar_skill "$s" "$dir_s"; then
      INSTALADOS="$INSTALADOS
$dir_s/$s"
      qtd_s=$((qtd_s + 1))
    else
      ok_h=0
    fi
  done
  agentes_estado=nenhum
  if [ $AGENTES_QTD -gt 0 ]; then
    if [ $NODE_OK = 1 ]; then
      if saida=$("$NODE" "$MOTOR/instalador/agentes.ts" --origem "$MOTOR/agentes" --host $h --destino "$dir_a"); then
        INSTALADOS="$INSTALADOS
$saida"
        agentes_estado=gerados
      else
        agentes_estado=falhou
        ok_h=0
      fi
    else
      agentes_estado=pendente
      AGENTES_PENDENTES=1
    fi
  fi
  linha="  - $(nome_host $h): $qtd_s skill(s) em $dir_s"
  case $agentes_estado in
    gerados) linha="$linha; $AGENTES_QTD subagente(s) em $dir_a" ;;
    pendente) linha="$linha; subagentes pendentes (falta o Node do runtime)" ;;
    falhou) linha="$linha; ERRO ao gerar os subagentes" ;;
  esac
  msg "$linha"
  [ $ok_h = 1 ] || FALHAS_HOST="$FALHAS_HOST $h"
  HOSTS_OK="$HOSTS_OK $h"
  esc_m=$(printf '%s' "$motivo" | sed 's/\\/\\\\/g; s/"/\\"/g')
  esc_s=$(printf '%s' "$dir_s" | sed 's/\\/\\\\/g; s/"/\\"/g')
  esc_a=$(printf '%s' "$dir_a" | sed 's/\\/\\\\/g; s/"/\\"/g')
  [ -n "$HOSTS_JSON" ] && HOSTS_JSON="$HOSTS_JSON,"
  HOSTS_JSON="$HOSTS_JSON
    { \"id\": \"$h\", \"detectadoPor\": \"$esc_m\", \"skills\": \"$esc_s\", \"agentes\": \"$esc_a\", \"estadoAgentes\": \"$agentes_estado\" }"
done

# Remove dos hosts o que a instalação anterior pôs lá e saiu do pacote. Só
# apaga caminhos dentro das pastas de skills e agentes conhecidas.
dentro_de_host() {
  for h in claude codex antigravity; do
    case $1 in "$(pasta_skills $h)"/?*|"$(pasta_agentes $h)"/?*) return 0 ;; esac
  done
  return 1
}
REMOVIDOS=0
if [ -n "$ANTERIORES" ]; then
  # Se algum agente ficou pendente, mantém os antigos (não há como regerá-los agora).
  printf '%s\n' "$ANTERIORES" | while IFS= read -r caminho; do
    [ -n "$caminho" ] || continue
    printf '%s\n' "$INSTALADOS" | grep -Fqx -- "$caminho" && continue
    dentro_de_host "$caminho" || continue
    if [ $AGENTES_PENDENTES = 1 ]; then
      case $caminho in */agents/*) printf '%s\n' "$caminho"; continue ;; esac
    fi
    rm -rf "$caminho"
  done > "$MOTOR/.mantidos.txt"
  # Agentes antigos mantidos continuam registrados.
  if [ -s "$MOTOR/.mantidos.txt" ]; then
    INSTALADOS="$INSTALADOS
$(cat "$MOTOR/.mantidos.txt")"
  fi
  rm -f "$MOTOR/.mantidos.txt"
fi

# ------------------------------------------------------------------ registro

msg "[4/4] Registrando a instalação..."
printf '%s\n' "$INSTALADOS" | sed '/^$/d' | sort -u > "$MOTOR/instalado-arquivos.txt.tmp" &&
  mv "$MOTOR/instalado-arquivos.txt.tmp" "$MOTOR/instalado-arquivos.txt"

json_str() { printf '"%s"' "$(printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g')"; }
json_lista() { # palavras -> ["a", "b"]
  saida=""
  for x in $1; do [ -n "$saida" ] && saida="$saida, "; saida="$saida\"$x\""; done
  printf '[%s]' "$saida"
}
if [ -n "$VERSAO_ANTERIOR" ]; then ANT_JSON=$(json_str "$VERSAO_ANTERIOR"); else ANT_JSON=null; fi
[ -n "$HOSTS_JSON" ] && HOSTS_JSON="$HOSTS_JSON
  "
cat > "$MOTOR/instalado.json.tmp" <<JSON
{
  "versao": $(json_str "$VERSAO"),
  "instaladoEm": "$(date -u +%Y-%m-%dT%H:%M:%SZ)",
  "modo": "$MODO",
  "versaoAnterior": $ANT_JSON,
  "pasta": $(json_str "$PASTA"),
  "motor": $(json_str "$MOTOR"),
  "runtime": "$RUNTIME_ESTADO",
  "fontes": "$FONTES_ESTADO",
  "skills": $(json_lista "$SKILLS_NOMES"),
  "agentes": $AGENTES_QTD,
  "hosts": [$HOSTS_JSON]
}
JSON
mv "$MOTOR/instalado.json.tmp" "$MOTOR/instalado.json" || falhar "não consegui gravar $MOTOR/instalado.json."

# ------------------------------------------------------------------ resumo

CODIGO=0
msg ""
msg "===== RESUMO DA INSTALAÇÃO DO SEU EDITOR ====="
msg "Versão: $VERSAO ($MODO${VERSAO_ANTERIOR:+, antes $VERSAO_ANTERIOR})"
msg "Pasta de trabalho: $PASTA"
msg "Motor: $MOTOR"
msg "CLI: \"$MOTOR/bin/seueditor\" <comando> --json"
case $RUNTIME_ESTADO in
  completo) msg "Runtime: completo." ;;
  pulado) msg "Runtime: não verificado (--sem-runtime)." ;;
  incompleto) msg "Runtime: INCOMPLETO (veja as mensagens acima)."; CODIGO=3 ;;
  falhou) msg "Runtime: FALHOU (veja o ERRO acima)."; CODIGO=3 ;;
esac
case $FONTES_ESTADO in
  completo) msg "Fontes: as de todos os estilos estão no computador." ;;
  falhou) msg "Fontes: FALTANDO (veja o ERRO acima)."; [ $CODIGO = 0 ] && CODIGO=3 ;;
esac
if [ -n "$HOSTS_OK" ]; then
  msg "Hosts com o Seu Editor:$HOSTS_OK"
else
  msg "Hosts com o Seu Editor: NENHUM encontrado."
  [ $CODIGO = 0 ] && CODIGO=4
fi
msg "Skills:${SKILLS_NOMES:- (nenhuma no pacote)}"
[ $AGENTES_PENDENTES = 1 ] && msg "Subagentes: pendentes; rode o instalar.sh de novo depois que o runtime estiver completo."
if [ -n "$FALHAS_HOST" ]; then
  msg "Falhas ao instalar em:$FALHAS_HOST (veja as mensagens acima)."
  CODIGO=1
fi
msg ""
case $CODIGO in
  0) msg "RESULTADO: OK. Próximo passo: use a skill seueditor-instalar (reinicie o app do host se ela não aparecer)." ;;
  3) msg "RESULTADO: PACOTE INSTALADO, RUNTIME INCOMPLETO. Próximo passo: use a skill seueditor-instalar, que retoma o runtime." ;;
  4) msg "RESULTADO: NENHUM HOST ENCONTRADO. Rode de novo com --host claude, --host codex ou --host antigravity, conforme o app em uso." ;;
  1) msg "RESULTADO: ERRO. Leia as mensagens acima e rode o instalar.sh de novo." ;;
esac
exit $CODIGO
