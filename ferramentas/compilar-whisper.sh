#!/bin/sh
# Compila o `whisper-cli` (whisper.cpp) para macOS arm64 com Metal, SEM cmake.
#
# Uso:  sh ferramentas/compilar-whisper.sh
# Saída: ferramentas/saida/whisper-cli  (binário autocontido; pasta fora do git)
#
# O binário vai no ZIP do usuário em `instalador/bin/whisper-cli` (o gerador do
# ZIP copia de ferramentas/saida/whisper-cli). O `pacote/instalador/runtime.sh`
# procura o binário nessa posição (ou em $SEUEDITOR_WHISPER_CLI) e o copia para
# `.motor/runtime/whisper/whisper-cli`.
#
# Como compila:
#   - fonte: github.com/ggml-org/whisper.cpp, tag fixada (WHISPER_TAG), obtida
#     com `git clone --depth 1` (só github.com; o tarball de /archive/ redireciona
#     para codeload.github.com) e conferida pelo hash do commit (WHISPER_COMMIT);
#   - só clang/clang++ das Command Line Tools: ggml-base, ggml (registro de
#     backends), ggml-cpu (NEON/dotprod/fp16 para Apple M1+, Accelerate,
#     repack e llamafile sgemm), ggml-metal, whisper e o exemplo cli;
#   - biblioteca Metal EMBUTIDA: o fonte .metal de cada kernel é concatenado
#     com seus headers (como faz o CMakeLists do ggml-metal) e embutido no
#     binário via `.incbin`; o Metal compila os shaders em tempo de execução,
#     então não precisamos do compilador `metal` (que não vem nas CLT);
#   - linkagem estática de tudo (ggml/whisper); dependências dinâmicas só de
#     frameworks do sistema (Foundation, Metal, MetalKit, Accelerate) e libc++.
#
# Requisitos: macOS arm64, Xcode Command Line Tools (clang, git). Sem cmake,
# sem Homebrew, sem sudo.
#
# --------------------------------------------------------------------------
# Alternativa com cmake (NÃO usada; registrada para referência):
#   cmake -B build -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF \
#         -DGGML_METAL=ON -DGGML_METAL_EMBED_LIBRARY=ON -DGGML_NATIVE=OFF \
#         -DGGML_CPU_ARM_ARCH=armv8.5-a+dotprod+fp16 -DWHISPER_BUILD_TESTS=OFF \
#         -DWHISPER_BUILD_SERVER=OFF -DCMAKE_OSX_ARCHITECTURES=arm64
#   cmake --build build --config Release -j --target whisper-cli
#   cp build/bin/whisper-cli ferramentas/saida/whisper-cli
# --------------------------------------------------------------------------

set -eu
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
export LC_ALL=C

WHISPER_TAG=v1.9.6
WHISPER_COMMIT=96ec4d9823e9d0211944172da35f9f29134af990
WHISPER_VERSAO=1.9.6
REPO=https://github.com/ggml-org/whisper.cpp
MACOS_MIN=13.3
CPU_FLAGS="-mcpu=apple-m1"

RAIZ=$(cd "$(dirname "$0")/.." && pwd)
SAIDA="$RAIZ/ferramentas/saida"
FONTE="$SAIDA/fonte/whisper.cpp"
OBJ="$SAIDA/build-whisper"
BIN="$SAIDA/whisper-cli"

[ "$(uname -s)" = Darwin ] && [ "$(uname -m)" = arm64 ] || {
  echo "Este script roda só em macOS arm64." >&2; exit 1; }
command -v clang >/dev/null && command -v clang++ >/dev/null || {
  echo "clang não encontrado. Instale as Command Line Tools: xcode-select --install" >&2; exit 1; }
SDK=$(xcrun --show-sdk-path)

# ---------------------------------------------------------------- fonte
mkdir -p "$SAIDA/fonte"
if [ -d "$FONTE/.git" ] && [ "$(git -C "$FONTE" rev-parse HEAD 2>/dev/null)" = "$WHISPER_COMMIT" ]; then
  echo "Fonte do whisper.cpp $WHISPER_TAG já presente."
else
  rm -rf "$FONTE"
  echo "Baixando whisper.cpp $WHISPER_TAG de $REPO ..."
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$WHISPER_TAG" "$REPO" "$FONTE"
fi
COMMIT=$(git -C "$FONTE" rev-parse HEAD)
if [ "$COMMIT" != "$WHISPER_COMMIT" ]; then
  echo "ERRO: o commit da tag $WHISPER_TAG ($COMMIT) não é o esperado ($WHISPER_COMMIT)." >&2
  exit 1
fi
git -C "$FONTE" diff --quiet || { echo "ERRO: a fonte em $FONTE foi modificada." >&2; exit 1; }

# ---------------------------------------------------------------- gerados
rm -rf "$OBJ"
mkdir -p "$OBJ/gerado" "$OBJ/o"
cat > "$OBJ/gerado/ggml-version.h" <<EOF
#pragma once

#define GGML_VERSION "1.0.0"
#define GGML_COMMIT  "$(echo "$WHISPER_COMMIT" | cut -c1-8)"
EOF

# Biblioteca Metal embutida (replica o add_custom_command do
# ggml/src/ggml-metal/CMakeLists.txt com GGML_METAL_EMBED_LIBRARY=ON).
M="$FONTE/ggml/src/ggml-metal"
KERNELS=$(sed -n '/^set(METALLIB_KERNEL_SOURCES/,/^)/p' "$M/CMakeLists.txt" | sed -n 's#^ *kernels/\(.*\)\.metal *$#\1#p')
[ -n "$KERNELS" ] || { echo "ERRO: lista de kernels Metal não encontrada." >&2; exit 1; }
ASMS=""
for k in $KERNELS; do
  src="$M/kernels/$k.metal"
  headers="$M/kernels/common.h"
  grep -q '#include "dequantize\.h"' "$src" && headers="$headers $M/kernels/dequantize.h"
  grep -q '#include "quantize\.h"' "$src" && headers="$headers $M/kernels/quantize.h"
  grep -q '#include "fa_common\.metal"' "$src" && headers="$headers $M/kernels/fa_common.metal"
  grep -q '#include "fa_vec_common\.metal"' "$src" && headers="$headers $M/kernels/fa_vec_common.metal"
  emb="$OBJ/gerado/ggml-metal-embed-$k.metal"
  # shellcheck disable=SC2086
  cat $headers "$src" \
    | sed -e '/#include "common.h"/d' -e '/#include "dequantize.h"/d' -e '/#include "quantize.h"/d' \
          -e '/#include "fa_common.metal"/d' -e '/#include "fa_vec_common.metal"/d' -e '/#pragma once/d' \
    | sed -e "/__embed_ggml-common.h__/r $FONTE/ggml/src/ggml-common.h" -e '/__embed_ggml-common.h__/d' \
    | sed -e "/#include \"ggml-metal-impl.h\"/r $M/ggml-metal-impl.h" -e '/#include "ggml-metal-impl.h"/d' \
    > "$emb"
  sym=$(echo "$k" | tr '-' '_')
  asm="$OBJ/gerado/ggml-metal-embed-$k.s"
  {
    echo ".section __DATA,__ggml_metallib"
    echo ".globl _ggml_metallib_${sym}_start"
    echo "_ggml_metallib_${sym}_start:"
    echo ".incbin \"$emb\""
    echo ".globl _ggml_metallib_${sym}_end"
    echo "_ggml_metallib_${sym}_end:"
  } > "$asm"
  ASMS="$ASMS $asm"
done

# ---------------------------------------------------------------- compilação
G="$FONTE/ggml"
COMUM="-arch arm64 -isysroot $SDK -mmacosx-version-min=$MACOS_MIN -O3 -DNDEBUG -pthread -w \
 -D_XOPEN_SOURCE=600 -D_DARWIN_C_SOURCE -DGGML_SCHED_MAX_COPIES=4 -DGGML_USE_CPU -DGGML_USE_METAL \
 -I$G/include -I$G/src -I$OBJ/gerado -I$FONTE/include -I$FONTE/src -I$FONTE/examples"
CPU_DEFS="-I$G/src/ggml-cpu $CPU_FLAGS -DGGML_USE_ACCELERATE -DACCELERATE_NEW_LAPACK -DACCELERATE_LAPACK_ILP64 \
 -DGGML_USE_CPU_REPACK -DGGML_USE_LLAMAFILE"
METAL_DEFS="-DGGML_METAL_EMBED_LIBRARY"
WHISPER_DEFS="-DWHISPER_VERSION=\"$WHISPER_VERSAO\""

LISTA="$OBJ/lista.txt"
: > "$LISTA"
# formato: <compilador>|<flags extras>|<fonte>
adicionar() { for f in $3; do echo "$1|$2|$f" >> "$LISTA"; done; }

adicionar c   ""  "$G/src/ggml.c $G/src/ggml-alloc.c $G/src/ggml-quants.c"
adicionar cxx ""  "$G/src/ggml.cpp $G/src/ggml-backend.cpp $G/src/ggml-backend-meta.cpp $G/src/ggml-opt.cpp \
                   $G/src/ggml-threading.cpp $G/src/gguf.cpp $G/src/ggml-backend-dl.cpp $G/src/ggml-backend-reg.cpp"
C=$G/src/ggml-cpu
adicionar c   "$CPU_DEFS" "$C/ggml-cpu.c $C/quants.c $C/arch/arm/quants.c"
adicionar cxx "$CPU_DEFS" "$C/ggml-cpu.cpp $C/repack.cpp $C/hbm.cpp $C/traits.cpp $C/amx/amx.cpp $C/amx/mmq.cpp \
                           $C/tiled/tiled.cpp $C/tiled/tiled-kernel.cpp $C/binary-ops.cpp $C/unary-ops.cpp \
                           $C/vec.cpp $C/ops.cpp $C/arch/arm/repack.cpp $C/llamafile/sgemm.cpp"
adicionar cxx "$METAL_DEFS" "$M/ggml-metal.cpp $M/ggml-metal-device.cpp $M/ggml-metal-common.cpp \
                             $M/ggml-metal-fusion.cpp $M/ggml-metal-ops.cpp $M/ggml-metal-tuning.cpp"
adicionar objc "$METAL_DEFS" "$M/ggml-metal-device.m $M/ggml-metal-context.m"
adicionar asm "" "$ASMS"
adicionar cxx "$WHISPER_DEFS" "$FONTE/src/whisper.cpp $FONTE/src/aneforge/whisper-aneforge.cpp"
E=$FONTE/examples
adicionar cxx "" "$E/common.cpp $E/common-ggml.cpp $E/common-whisper.cpp $E/grammar-parser.cpp $E/cli/cli.cpp"

compilar() {
  linha=$1
  tipo=${linha%%|*}; resto=${linha#*|}
  extras=${resto%%|*}; fonte=${resto#*|}
  rel=${fonte#"$FONTE"/}; [ "$rel" = "$fonte" ] && rel=${fonte#"$OBJ"/}
  obj="$OBJ/o/$(echo "$rel" | tr '/' '_').o"
  case $tipo in
    c)    set -- clang   -std=c11   ;;
    cxx)  set -- clang++ -std=c++17 ;;
    objc) set -- clang   -std=c11 -x objective-c -fno-objc-arc ;;
    asm)  set -- clang   -x assembler ;;
  esac
  # shellcheck disable=SC2086
  if ! "$@" $COMUM $extras -c "$fonte" -o "$obj" 2> "$obj.log"; then
    echo "FALHOU: $rel" >&2; cat "$obj.log" >&2; return 1
  fi
  echo "  ok  $rel"
}

NUCLEOS=$(sysctl -n hw.ncpu)
echo "Compilando $(wc -l < "$LISTA" | tr -d ' ') arquivos com $NUCLEOS processos..."
FALHAS="$OBJ/falhas"
: > "$FALHAS"
# paralelismo simples com jobs em segundo plano, em lotes de $NUCLEOS
n=0
while IFS= read -r linha; do
  ( compilar "$linha" || echo "$linha" >> "$FALHAS" ) &
  n=$((n + 1))
  if [ "$n" -ge "$NUCLEOS" ]; then wait; n=0; fi
done < "$LISTA"
wait
if [ -s "$FALHAS" ]; then
  echo "ERRO: $(wc -l < "$FALHAS" | tr -d ' ') arquivo(s) não compilaram (veja acima)." >&2
  exit 1
fi

# ---------------------------------------------------------------- link
echo "Linkando whisper-cli..."
clang++ -arch arm64 -isysroot "$SDK" -mmacosx-version-min=$MACOS_MIN -O3 -pthread \
  "$OBJ"/o/*.o -o "$BIN.tmp" \
  -framework Foundation -framework Metal -framework MetalKit -framework Accelerate \
  -Wl,-dead_strip
strip -x "$BIN.tmp" 2>/dev/null || true
codesign --force --sign - "$BIN.tmp" 2>/dev/null || true
mv "$BIN.tmp" "$BIN"

echo
echo "Pronto: $BIN"
echo "  whisper.cpp $WHISPER_TAG ($WHISPER_COMMIT)"
echo "  sha256 $(shasum -a 256 "$BIN" | cut -d' ' -f1)"
echo "  dependências dinâmicas:"
otool -L "$BIN" | tail -n +2
