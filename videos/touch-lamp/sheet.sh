#!/bin/bash
# sheet.sh <build> <out.jpg> <cols> t1 t2 ... : contact sheet for review, four browsers in parallel
B=$1; O=$2; C=$3; shift 3; T=$(mktemp -d); R="$(dirname "$0")/../water-tank-alarm/render.cjs"; for k in 0 1 2 3; do A=(); i=0; for t in "$@"; do [ $((i%4)) = $k ] && A+=($t); i=$((i+1)); done; [ ${#A[@]} -gt 0 ] && node "$R" $B $T stills "${A[@]}" | grep -vE "ms$|ReadPixels" & done; wait
ffmpeg -v error -y -pattern_type glob -i "$T/*.jpg" -vf "scale=360:-1,tile=${C}x$((($#+C-1)/C)):padding=4" -frames:v 1 -q:v 3 $O; rm -r $T
