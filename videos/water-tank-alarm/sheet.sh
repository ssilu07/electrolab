#!/bin/bash
# sheet.sh <build> <out.jpg> t1 t2 ... : contact sheet for review
B=$1; O=$2; shift 2; T=$(mktemp -d); node "$(dirname "$0")/render.cjs" $B $T stills "$@" | grep -vE "ms$|ReadPixels"; n=0; for f in $(ls $T/*.jpg | sort); do printf -v k "%03d" $n; mv $f $T/$k.jpg; n=$((n+1)); done
ffmpeg -v error -y -i $T/%03d.jpg -vf "scale=400:-1,tile=5x$(((n+4)/5)):padding=4" -frames:v 1 $O; rm -r $T
