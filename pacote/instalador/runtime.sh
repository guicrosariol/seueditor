#!/bin/sh
# Instala o runtime portátil do Seu Editor em `.motor/runtime/` (decisão D7).
#
# Uso:  sh runtime.sh [pasta-.motor]
#   pasta .motor: 1º argumento, ou $SEUEDITOR_MOTOR, ou
#                 "$HOME/Documents/Seu Editor/.motor".
#
# - Sem sudo, sem Homebrew, sem PATH do usuário: usa só /usr/bin e /bin
#   (curl, tar, unzip, shasum, df, xattr) e, depois, o Node que ele mesmo baixa.
# - Idempotente: o que já está instalado e íntegro não é baixado de novo.
# - Downloads interrompidos continuam de onde pararam (curl -C -), em
#   `.motor/.baixando/`. Todo arquivo baixado é conferido por SHA-256 fixado aqui.
#
# Componentes (versões fixadas abaixo):
#   runtime/node/bin/node                       Node 22 LTS (nodejs.org)
#   runtime/ffmpeg/ffmpeg, runtime/ffmpeg/ffprobe  ffmpeg estático (ffmpeg.martin-riedl.de)
#   runtime/whisper/whisper-cli                 compilado por nós (vem no ZIP, em instalador/bin/)
#   runtime/modelos/ggml-large-v3-turbo-q5_0.bin   modelo (huggingface.co/ggerganov/whisper.cpp)
#   runtime/hyperframes/node_modules/...        HyperFrames + puppeteer-core (registry.npmjs.org, npm ci)
#   runtime/chrome/chrome-headless-shell-mac-arm64/chrome-headless-shell
#                                               Chrome headless da versão fixada pelo HyperFrames
#   runtime/mediapipe/node_modules/@mediapipe/tasks-vision   MediaPipe Tasks Vision (WASM; registry.npmjs.org, npm ci)
#   runtime/mediapipe/modelos/*.task|*.tflite    modelos de rosto e máscara (storage.googleapis.com/mediapipe-models)
#                                               (vêm no ZIP em instalador/mediapipe/modelos/; o download
#                                               só acontece se a cópia embutida faltar ou não bater o SHA-256)
#
# Variáveis opcionais:
#   SEUEDITOR_WHISPER_CLI  caminho do whisper-cli a copiar (padrão: bin/whisper-cli ao lado deste script)
#
# Saída: 0 = runtime completo; 1 = erro; 3 = runtime incompleto (algum componente pendente).

set -u
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C
umask 022

# ------------------------------------------------------------------ versões fixadas

NODE_VERSAO=v22.23.5
NODE_URL=https://nodejs.org/dist/$NODE_VERSAO/node-$NODE_VERSAO-darwin-arm64.tar.gz
NODE_SHA256=e7131995759b61a0170b646010d2ad35a5d37b4cb0d471f3e8317eac6f742f3d

FFMPEG_VERSAO=9.1
FFMPEG_BASE=https://ffmpeg.martin-riedl.de/download/macos/arm64/1795207104_9.1
FFMPEG_SHA256=1f66e9a690a7f1c9e60b012379f8869c11818d1797f45b21dbb2f2564ba61ae1
FFPROBE_SHA256=6ef2df5f575042923a28537ab37adf936f28bf3e7b85de23a1447ed447ec1dbd

MODELO_NOME=ggml-large-v3-turbo-q5_0.bin
MODELO_URL=https://huggingface.co/ggerganov/whisper.cpp/resolve/5359861c739e955e79d9a303bcbc70fb988958b1/$MODELO_NOME
MODELO_SHA256=394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2

WHISPER_VERSAO=1.9.6

# HyperFrames: versão e dependências fixadas em hyperframes/package-lock.json
# (ao lado deste script), com integridade sha512 de cada pacote.
HYPERFRAMES_VERSAO=0.10.15

# Chrome headless shell: a versão é a que o HyperFrames 0.10.15 fixa
# (CHROME_VERSION em dist/chunk-*.js). A única fonte oficial do binário é o
# bucket do Chrome for Testing (storage.googleapis.com), aprovado pelo dono em
# 2026-12-05. Além do SHA-256 do zip, conferir-chrome.ts compara o digest da
# pasta com o que o HyperFrames fixa. Com CHROME_SHA256 vazio, o passo é
# pulado e o runtime fica incompleto (saída 3).
CHROME_VERSAO=158.0.8127.88
CHROME_URL=https://storage.googleapis.com/chrome-for-testing-public/$CHROME_VERSAO/mac-arm64/chrome-headless-shell-mac-arm64.zip
CHROME_SHA256=69320f6869c4defbbdac8b8fa83aef65dc63975e83bbd06899b75dbea5c464b3

# MediaPipe (rastreamento de rosto e máscara da pessoa, T09/D18): o pacote npm
# @mediapipe/tasks-vision (JS + WASM, fixado em mediapipe/package-lock.json) e
# três modelos do bucket oficial do MediaPipe, cada um com URL versionada e
# SHA-256. Rodam dentro do Chrome headless acima, sem rede.
MEDIAPIPE_VERSAO=1.2.3
MEDIAPIPE_MODELOS_BASE=https://storage.googleapis.com/mediapipe-models
MODELO_ROSTO_NOME=face_landmarker.task
MODELO_ROSTO_URL=$MEDIAPIPE_MODELOS_BASE/face_landmarker/face_landmarker/float16/1/$MODELO_ROSTO_NOME
MODELO_ROSTO_SHA256=64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff
MODELO_MASCARA_NOME=selfie_segmenter.tflite
MODELO_MASCARA_URL=$MEDIAPIPE_MODELOS_BASE/image_segmenter/selfie_segmenter/float16/1/$MODELO_MASCARA_NOME
MODELO_MASCARA_SHA256=191ac9529ae506ee0beefa6b2c945a172dab9d07d1e802a290a4e4038226658b
MODELO_DETECTOR_NOME=blaze_face_short_range.tflite
MODELO_DETECTOR_URL=$MEDIAPIPE_MODELOS_BASE/face_detector/blaze_face_short_range/float16/1/$MODELO_DETECTOR_NOME
MODELO_DETECTOR_SHA256=b4578f35940bf5a1a655214a1cce5cab13eba73c1297cd78e1a04c2380b0152f

# Teste de conexão feito antes do primeiro download.
REDE_URL=https://nodejs.org/dist/index.json
PROTOCOLO='=https'

# Só testes (testes/runtime-rede.test.ts): SEUEDITOR_TESTE_SERVIDOR aponta
# todos os downloads para um servidor HTTP local (só 127.0.0.1), para simular
# queda de rede e retomada sem baixar nada de verdade. O SHA-256 continua
# sendo conferido; SEUEDITOR_TESTE_NODE_SHA256 troca o do Node pelo do
# arquivo falso do teste.
if [ -n "${SEUEDITOR_TESTE_SERVIDOR:-}" ]; then
  porta_teste=${SEUEDITOR_TESTE_SERVIDOR#http://127.0.0.1:}
  case $porta_teste in
    ''|*[!0-9]*) printf 'ERRO: SEUEDITOR_TESTE_SERVIDOR só aceita http://127.0.0.1:<porta>.\n' >&2; exit 1 ;;
  esac
  PROTOCOLO='=http'
  REDE_URL=$SEUEDITOR_TESTE_SERVIDOR/index.json
  NODE_URL=$SEUEDITOR_TESTE_SERVIDOR/node.tar.gz
  NODE_SHA256=${SEUEDITOR_TESTE_NODE_SHA256:-$NODE_SHA256}
  FFMPEG_BASE=$SEUEDITOR_TESTE_SERVIDOR/ffmpeg
  MODELO_URL=$SEUEDITOR_TESTE_SERVIDOR/$MODELO_NOME
  CHROME_URL=$SEUEDITOR_TESTE_SERVIDOR/chrome.zip
  MODELO_ROSTO_URL=$SEUEDITOR_TESTE_SERVIDOR/$MODELO_ROSTO_NOME
  MODELO_MASCARA_URL=$SEUEDITOR_TESTE_SERVIDOR/$MODELO_MASCARA_NOME
  MODELO_DETECTOR_URL=$SEUEDITOR_TESTE_SERVIDOR/$MODELO_DETECTOR_NOME
fi

# ------------------------------------------------------------------ pastas

AQUI=$(cd "$(dirname "$0")" && pwd)
MOTOR=${1:-${SEUEDITOR_MOTOR:-"$HOME/Documents/Seu Editor/.motor"}}
case $MOTOR in /*) ;; *) MOTOR="$(pwd)/$MOTOR" ;; esac
RUNTIME="$MOTOR/runtime"
BAIXANDO="$MOTOR/.baixando"
MARCAS="$RUNTIME/.instalado"
PENDENTES=""

msg() { printf '%s\n' "$*"; }
erro() { printf 'ERRO: %s\n' "$*" >&2; }
falhar() { erro "$1"; [ -n "${2:-}" ] && printf 'O que fazer: %s\n' "$2" >&2; exit 1; }

# ------------------------------------------------------------------ verificações iniciais

[ "$(uname -s)" = Darwin ] || falhar "o Seu Editor por enquanto só funciona no macOS."
[ "$(uname -m)" = arm64 ] || falhar "o Seu Editor precisa de um Mac com chip Apple (M1 ou mais novo)."
[ "$(id -u)" != 0 ] || falhar "não rode este script como administrador (sudo)." "Rode de novo sem sudo."

mkdir -p "$RUNTIME" "$BAIXANDO" "$MARCAS" 2>/dev/null ||
  falhar "não consegui criar a pasta $RUNTIME." "Confira se a pasta Documentos existe e se você tem permissão de escrita nela."

marca_ok() { [ -f "$MARCAS/$1" ] && [ "$(cat "$MARCAS/$1")" = "$2" ]; }
marcar() { printf '%s' "$2" > "$MARCAS/$1"; }

# Espaço livre (MB) na pasta do motor.
livre_mb() { df -Pk "$MOTOR" | awk 'NR==2 { print int($4 / 1024) }'; }

exigir_espaco() { # $1 = MB necessários, $2 = o que vai ser instalado
  livre=$(livre_mb)
  if [ "$livre" -lt "$1" ]; then
    falhar "falta espaço em disco para instalar $2: preciso de uns $1 MB livres e há só $livre MB." \
      "Libere espaço (esvazie a Lixeira, apague vídeos antigos) e rode a instalação de novo. O que já foi baixado não se perde."
  fi
}

sha256() { shasum -a 256 "$1" | awk '{ print $1 }'; }

# Baixa $1 para $2 conferindo o SHA-256 $3. Retoma downloads interrompidos.
baixar() {
  url=$1; destino=$2; esperado=$3; nome=$(basename "$destino")
  if [ -f "$destino" ] && [ "$(sha256 "$destino")" = "$esperado" ]; then
    msg "  $nome já baixado e íntegro."
    return 0
  fi
  rm -f "$destino"
  parcial="$destino.parcial"
  tentativa=1
  while :; do
    if [ -s "$parcial" ]; then msg "  Continuando o download de $nome..."; else msg "  Baixando $nome..."; fi
    curl -fL --retry 3 --retry-delay 2 --connect-timeout 20 --speed-limit 1024 --speed-time 60 \
      --proto "$PROTOCOLO" --proto-redir "$PROTOCOLO" -C - -o "$parcial" --progress-bar "$url"
    codigo=$?
    case $codigo in
      0) ;;
      33|36) # o servidor não aceitou continuar: recomeça do zero
        rm -f "$parcial"; continue ;;
      18)
        falhar "a conexão caiu no meio do download de $nome (curl 18, $url)." \
          "Confira a internet e rode a instalação de novo. O download continua de onde parou." ;;
      6|7|28|35|52|55|56|60)
        falhar "não consegui baixar $nome: sem conexão com a internet ou o site está fora do ar (curl $codigo, $url)." \
          "Confira a internet e rode a instalação de novo. O download continua de onde parou." ;;
      23)
        falhar "não consegui gravar $nome: o disco provavelmente encheu." \
          "Libere espaço e rode a instalação de novo. O download continua de onde parou." ;;
      22)
        falhar "o servidor recusou o download de $nome (curl 22, $url)." \
          "Tente de novo mais tarde. Se persistir, avise o suporte do Seu Editor." ;;
      *)
        falhar "o download de $nome falhou (curl $codigo, $url)." "Rode a instalação de novo; ela continua de onde parou." ;;
    esac
    obtido=$(sha256 "$parcial")
    if [ "$obtido" = "$esperado" ]; then
      mv "$parcial" "$destino"
      return 0
    fi
    rm -f "$parcial"
    if [ $tentativa -ge 2 ]; then
      falhar "o arquivo $nome chegou corrompido duas vezes (SHA-256 $obtido, esperado $esperado)." \
        "Confira a conexão (redes de hotel ou empresa às vezes alteram downloads) e rode de novo."
    fi
    msg "  $nome chegou corrompido; baixando de novo do início..."
    tentativa=$((tentativa + 1))
  done
}

# Tira a quarentena do macOS (arquivos vindos de ZIP baixado no navegador).
sem_quarentena() { xattr -r -d com.apple.quarantine "$1" 2>/dev/null || true; }

# Teste rápido de conexão antes de começar a baixar (só se houver algo a baixar).
REDE_TESTADA=0
exigir_rede() {
  [ $REDE_TESTADA = 1 ] && return 0
  if ! curl -fsSI --connect-timeout 15 --proto "$PROTOCOLO" -o /dev/null "$REDE_URL"; then
    falhar "sem conexão com a internet (não consegui acessar nodejs.org)." \
      "Confira o Wi-Fi ou o cabo de rede e rode a instalação de novo."
  fi
  REDE_TESTADA=1
}

msg "Seu Editor: instalando o motor em $MOTOR"

# ------------------------------------------------------------------ Node

NODE_BIN="$RUNTIME/node/bin/node"
NODE_ID="$NODE_VERSAO $NODE_SHA256"
if marca_ok node "$NODE_ID" && [ "$("$NODE_BIN" --version 2>/dev/null)" = "$NODE_VERSAO" ]; then
  msg "[1/7] Node $NODE_VERSAO: já instalado."
else
  msg "[1/7] Node $NODE_VERSAO"
  exigir_espaco 300 "o Node"
  exigir_rede
  baixar "$NODE_URL" "$BAIXANDO/node.tar.gz" "$NODE_SHA256"
  rm -rf "$RUNTIME/node" "$RUNTIME/node.tmp"
  mkdir -p "$RUNTIME/node.tmp"
  tar -xzf "$BAIXANDO/node.tar.gz" -C "$RUNTIME/node.tmp" --strip-components 1 ||
    falhar "não consegui extrair o Node." "Confira o espaço em disco e rode de novo."
  mv "$RUNTIME/node.tmp" "$RUNTIME/node"
  sem_quarentena "$RUNTIME/node"
  [ "$("$NODE_BIN" --version 2>/dev/null)" = "$NODE_VERSAO" ] || falhar "o Node instalado não funcionou."
  marcar node "$NODE_ID"
  rm -f "$BAIXANDO/node.tar.gz"
fi

# ------------------------------------------------------------------ ffmpeg / ffprobe

FF_ID="$FFMPEG_VERSAO $FFMPEG_SHA256 $FFPROBE_SHA256"
ff_ok() {
  "$RUNTIME/ffmpeg/ffmpeg" -hide_banner -version 2>/dev/null | head -1 | grep -q "^ffmpeg version $FFMPEG_VERSAO-" &&
    "$RUNTIME/ffmpeg/ffprobe" -hide_banner -version 2>/dev/null | head -1 | grep -q "^ffprobe version $FFMPEG_VERSAO-"
}
if marca_ok ffmpeg "$FF_ID" && ff_ok; then
  msg "[2/7] ffmpeg $FFMPEG_VERSAO: já instalado."
else
  msg "[2/7] ffmpeg $FFMPEG_VERSAO"
  exigir_espaco 400 "o ffmpeg"
  exigir_rede
  baixar "$FFMPEG_BASE/ffmpeg.zip" "$BAIXANDO/ffmpeg.zip" "$FFMPEG_SHA256"
  baixar "$FFMPEG_BASE/ffprobe.zip" "$BAIXANDO/ffprobe.zip" "$FFPROBE_SHA256"
  rm -rf "$RUNTIME/ffmpeg" "$RUNTIME/ffmpeg.tmp"
  mkdir -p "$RUNTIME/ffmpeg.tmp"
  unzip -q -o "$BAIXANDO/ffmpeg.zip" ffmpeg -d "$RUNTIME/ffmpeg.tmp" &&
    unzip -q -o "$BAIXANDO/ffprobe.zip" ffprobe -d "$RUNTIME/ffmpeg.tmp" ||
    falhar "não consegui extrair o ffmpeg." "Confira o espaço em disco e rode de novo."
  chmod 755 "$RUNTIME/ffmpeg.tmp/ffmpeg" "$RUNTIME/ffmpeg.tmp/ffprobe"
  mv "$RUNTIME/ffmpeg.tmp" "$RUNTIME/ffmpeg"
  sem_quarentena "$RUNTIME/ffmpeg"
  ff_ok || falhar "o ffmpeg instalado não funcionou."
  marcar ffmpeg "$FF_ID"
  rm -f "$BAIXANDO/ffmpeg.zip" "$BAIXANDO/ffprobe.zip"
fi

# ------------------------------------------------------------------ whisper-cli

WHISPER_ORIGEM=${SEUEDITOR_WHISPER_CLI:-"$AQUI/bin/whisper-cli"}
WHISPER_DEST="$RUNTIME/whisper/whisper-cli"
whisper_ok() { "$WHISPER_DEST" --version 2>&1 | grep -q "version: $WHISPER_VERSAO\$"; }
if [ -f "$WHISPER_DEST" ] && { [ ! -f "$WHISPER_ORIGEM" ] || cmp -s "$WHISPER_ORIGEM" "$WHISPER_DEST"; } && whisper_ok; then
  msg "[3/7] whisper-cli $WHISPER_VERSAO: já instalado."
else
  msg "[3/7] whisper-cli $WHISPER_VERSAO"
  [ -f "$WHISPER_ORIGEM" ] ||
    falhar "o whisper-cli não veio no pacote (esperado em $WHISPER_ORIGEM)." \
      "Baixe o ZIP do Seu Editor de novo e refaça a instalação."
  mkdir -p "$RUNTIME/whisper"
  cp "$WHISPER_ORIGEM" "$WHISPER_DEST.tmp" && chmod 755 "$WHISPER_DEST.tmp" && mv "$WHISPER_DEST.tmp" "$WHISPER_DEST" ||
    falhar "não consegui copiar o whisper-cli."
  sem_quarentena "$WHISPER_DEST"
  whisper_ok || falhar "o whisper-cli instalado não funcionou."
fi

# ------------------------------------------------------------------ modelo

MODELO_DEST="$RUNTIME/modelos/$MODELO_NOME"
if marca_ok modelo "$MODELO_SHA256" && [ -f "$MODELO_DEST" ] && [ "$(sha256 "$MODELO_DEST")" = "$MODELO_SHA256" ]; then
  msg "[4/7] Modelo de transcrição: já instalado."
else
  msg "[4/7] Modelo de transcrição ($MODELO_NOME, ~550 MB)"
  mkdir -p "$RUNTIME/modelos"
  if [ ! -f "$BAIXANDO/$MODELO_NOME" ] && [ ! -f "$BAIXANDO/$MODELO_NOME.parcial" ]; then
    exigir_espaco 1200 "o modelo de transcrição"
  fi
  exigir_rede
  baixar "$MODELO_URL" "$BAIXANDO/$MODELO_NOME" "$MODELO_SHA256"
  mv "$BAIXANDO/$MODELO_NOME" "$MODELO_DEST" || falhar "não consegui mover o modelo para $MODELO_DEST."
  marcar modelo "$MODELO_SHA256"
fi

# ------------------------------------------------------------------ HyperFrames (npm)

HF_DIR="$RUNTIME/hyperframes"
HF_LOCK="$AQUI/hyperframes/package-lock.json"
HF_PKG="$AQUI/hyperframes/package.json"
[ -f "$HF_LOCK" ] && [ -f "$HF_PKG" ] || falhar "faltam os arquivos do HyperFrames no pacote ($AQUI/hyperframes)."
HF_ID="$HYPERFRAMES_VERSAO $(sha256 "$HF_LOCK")"
HF_MJS="$HF_DIR/node_modules/hyperframes/bin/hyperframes.mjs"
hf_ok() {
  [ -f "$HF_MJS" ] &&
    [ "$("$NODE_BIN" -p "require('$HF_DIR/node_modules/hyperframes/package.json').version" 2>/dev/null)" = "$HYPERFRAMES_VERSAO" ]
}
if marca_ok hyperframes "$HF_ID" && hf_ok; then
  msg "[5/7] HyperFrames $HYPERFRAMES_VERSAO: já instalado."
else
  msg "[5/7] HyperFrames $HYPERFRAMES_VERSAO (npm)"
  exigir_espaco 800 "o HyperFrames"
  exigir_rede
  mkdir -p "$HF_DIR"
  cp "$HF_PKG" "$HF_LOCK" "$HF_DIR/"
  # npm do Node baixado (nunca o do PATH). --ignore-scripts: nenhum pacote roda
  # instalador próprio (o puppeteer-core não baixa Chrome; o esbuild e o sharp
  # usam os binários dos pacotes opcionais do próprio registry).
  ( cd "$HF_DIR" &&
    PATH="$RUNTIME/node/bin:/usr/bin:/bin" "$NODE_BIN" "$RUNTIME/node/lib/node_modules/npm/bin/npm-cli.js" ci \
      --ignore-scripts --omit=dev --no-audit --no-fund --no-update-notifier --loglevel=error \
      --registry=https://registry.npmjs.org/ --cache="$BAIXANDO/npm-cache" ) ||
    falhar "o npm não conseguiu instalar o HyperFrames." \
      "Confira a internet e o espaço em disco e rode a instalação de novo."
  sem_quarentena "$HF_DIR"
  hf_ok || falhar "o HyperFrames instalado não funcionou."
  marcar hyperframes "$HF_ID"
  rm -rf "$BAIXANDO/npm-cache"
fi

# ------------------------------------------------------------------ Chrome headless

CHROME_DIR="$RUNTIME/chrome"
CHROME_BIN="$CHROME_DIR/chrome-headless-shell-mac-arm64/chrome-headless-shell"
CHROME_ID="$CHROME_VERSAO $CHROME_SHA256"
chrome_ok() {
  "$CHROME_BIN" --version 2>/dev/null | grep -q "$CHROME_VERSAO" &&
    "$NODE_BIN" "$AQUI/conferir-chrome.ts" "$CHROME_BIN" >/dev/null 2>&1
}
if [ -z "$CHROME_SHA256" ]; then
  msg "[6/7] Chrome headless $CHROME_VERSAO: PENDENTE (fonte do download ainda não aprovada: $CHROME_URL)."
  PENDENTES="$PENDENTES chrome"
elif marca_ok chrome "$CHROME_ID" && chrome_ok; then
  msg "[6/7] Chrome headless $CHROME_VERSAO: já instalado."
else
  msg "[6/7] Chrome headless $CHROME_VERSAO"
  exigir_espaco 700 "o Chrome headless"
  exigir_rede
  baixar "$CHROME_URL" "$BAIXANDO/chrome-headless-shell.zip" "$CHROME_SHA256"
  rm -rf "$CHROME_DIR" "$CHROME_DIR.tmp"
  mkdir -p "$CHROME_DIR.tmp"
  unzip -q -o "$BAIXANDO/chrome-headless-shell.zip" -d "$CHROME_DIR.tmp" ||
    falhar "não consegui extrair o Chrome headless." "Confira o espaço em disco e rode de novo."
  mv "$CHROME_DIR.tmp" "$CHROME_DIR"
  sem_quarentena "$CHROME_DIR"
  chrome_ok || falhar "o Chrome headless instalado não é o build fixado pelo HyperFrames ou não abriu."
  marcar chrome "$CHROME_ID"
  rm -f "$BAIXANDO/chrome-headless-shell.zip"
fi

# ------------------------------------------------------------------ MediaPipe

MP_DIR="$RUNTIME/mediapipe"
MP_LOCK="$AQUI/mediapipe/package-lock.json"
MP_PKG="$AQUI/mediapipe/package.json"
[ -f "$MP_LOCK" ] && [ -f "$MP_PKG" ] || falhar "faltam os arquivos do MediaPipe no pacote ($AQUI/mediapipe)."
MP_ID="$MEDIAPIPE_VERSAO $(sha256 "$MP_LOCK") $MODELO_ROSTO_SHA256 $MODELO_MASCARA_SHA256 $MODELO_DETECTOR_SHA256"
MP_TV="$MP_DIR/node_modules/@mediapipe/tasks-vision"
MP_EMBUTIDOS="$AQUI/mediapipe/modelos"
mp_ok() {
  [ -f "$MP_TV/vision_bundle.mjs" ] && [ -f "$MP_TV/wasm/vision_wasm_internal.wasm" ] &&
    [ "$("$NODE_BIN" -p "require('$MP_TV/package.json').version" 2>/dev/null)" = "$MEDIAPIPE_VERSAO" ] &&
    [ "$(sha256 "$MP_DIR/modelos/$MODELO_ROSTO_NOME" 2>/dev/null)" = "$MODELO_ROSTO_SHA256" ] &&
    [ "$(sha256 "$MP_DIR/modelos/$MODELO_MASCARA_NOME" 2>/dev/null)" = "$MODELO_MASCARA_SHA256" ] &&
    [ "$(sha256 "$MP_DIR/modelos/$MODELO_DETECTOR_NOME" 2>/dev/null)" = "$MODELO_DETECTOR_SHA256" ]
}
if marca_ok mediapipe "$MP_ID" && mp_ok; then
  msg "[7/7] MediaPipe $MEDIAPIPE_VERSAO: já instalado."
else
  msg "[7/7] MediaPipe $MEDIAPIPE_VERSAO (npm + modelos de rosto e máscara, ~35 MB)"
  exigir_espaco 150 "o MediaPipe"
  exigir_rede
  mkdir -p "$MP_DIR/modelos"
  cp "$MP_PKG" "$MP_LOCK" "$MP_DIR/"
  ( cd "$MP_DIR" &&
    PATH="$RUNTIME/node/bin:/usr/bin:/bin" "$NODE_BIN" "$RUNTIME/node/lib/node_modules/npm/bin/npm-cli.js" ci \
      --ignore-scripts --omit=dev --no-audit --no-fund --no-update-notifier --loglevel=error \
      --registry=https://registry.npmjs.org/ --cache="$BAIXANDO/npm-cache" ) ||
    falhar "o npm não conseguiu instalar o MediaPipe." \
      "Confira a internet e o espaço em disco e rode a instalação de novo."
  # Os modelos vêm no ZIP (T22), em instalador/mediapipe/modelos/. A cópia
  # embutida só é aproveitada se o SHA-256 bater; senão, baixa como antes.
  for m in "$MODELO_ROSTO_NOME:$MODELO_ROSTO_SHA256" "$MODELO_MASCARA_NOME:$MODELO_MASCARA_SHA256" "$MODELO_DETECTOR_NOME:$MODELO_DETECTOR_SHA256"; do
    m_nome=${m%%:*}; m_sha=${m#*:}
    if [ -f "$MP_EMBUTIDOS/$m_nome" ] && [ "$(sha256 "$MP_EMBUTIDOS/$m_nome")" = "$m_sha" ]; then
      cp "$MP_EMBUTIDOS/$m_nome" "$BAIXANDO/$m_nome" && msg "  $m_nome: veio no pacote."
    fi
  done
  baixar "$MODELO_ROSTO_URL" "$BAIXANDO/$MODELO_ROSTO_NOME" "$MODELO_ROSTO_SHA256"
  baixar "$MODELO_MASCARA_URL" "$BAIXANDO/$MODELO_MASCARA_NOME" "$MODELO_MASCARA_SHA256"
  baixar "$MODELO_DETECTOR_URL" "$BAIXANDO/$MODELO_DETECTOR_NOME" "$MODELO_DETECTOR_SHA256"
  for m in "$MODELO_ROSTO_NOME" "$MODELO_MASCARA_NOME" "$MODELO_DETECTOR_NOME"; do
    mv "$BAIXANDO/$m" "$MP_DIR/modelos/$m" || falhar "não consegui mover o modelo $m para $MP_DIR/modelos."
  done
  sem_quarentena "$MP_DIR"
  mp_ok || falhar "o MediaPipe instalado não está íntegro."
  marcar mediapipe "$MP_ID"
  rm -rf "$BAIXANDO/npm-cache"
fi

# ------------------------------------------------------------------ fim

rmdir "$BAIXANDO" 2>/dev/null || true
if [ -n "$PENDENTES" ]; then
  msg ""
  msg "Motor INCOMPLETO. Pendente:$PENDENTES"
  exit 3
fi
msg ""
msg "Motor completo em $RUNTIME"
exit 0
