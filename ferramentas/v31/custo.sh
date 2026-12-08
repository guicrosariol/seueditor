#!/bin/bash
# V31, custo: render em qualidade normal (sem --rascunho) de cada estilo novo com o roteiro dele, um por
# vez, com o tempo medido pela vitrine e a duração do MP4; o relatório normaliza para 60 s de vídeo.
# Uso (na raiz): SEUEDITOR_MOTOR=$PWD/testes/saidas/.motor bash ferramentas/v31/custo.sh
set -u
SAIDA=testes/saidas/v31/custo
mkdir -p "$SAIDA"
: > "$SAIDA/medidas.tsv"
for par in estudio-noir:v21 diario-de-cinema:v22 prontuario:v23 autos:v24 pregao:v25 caderno-de-receita:v26 placar:v27 planta-baixa:v28 lousa:v29 sessao:v30; do
  id=${par%%:*}; rot=${par##*:}
  carga=$(uptime | sed 's/.*averages: //')
  log="$SAIDA/$id.log"
  node ferramentas/vitrine/vitrine.ts --estilos "$id" --roteiro "$rot" --legenda --sem-provas --saida "$SAIDA/$id" > "$log" 2>&1
  seg=$(grep -E "^Render " "$log" | head -1 | sed -E 's/.*\(([0-9.]+) s\)$/\1/')
  mp4=$(ls "$SAIDA/$id"/grupo-1/vitrine-*.mp4 2>/dev/null | grep -v "vitrine.mp4" | head -1)
  dur=$(testes/saidas/.motor/runtime/ffmpeg/ffprobe -v error -show_entries format=duration -of csv=p=0 "$mp4" 2>/dev/null)
  printf "%s\t%s\t%s\t%s\t%s\n" "$id" "$rot" "$seg" "$dur" "$carga" | tee -a "$SAIDA/medidas.tsv"
done
echo FIM
