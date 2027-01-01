#!/bin/bash
# sheetf.sh <framesDir> <out.jpg> first step count : contact sheet from rendered frames
T=$(mktemp -d); for ((i=0;i<$5;i++)); do ln -s "$(printf "$1/f_%05d.jpg" $(($3+i*$4)))" $T/$(printf %03d $i).jpg; done; ffmpeg -v error -y -i $T/%03d.jpg -vf "scale=250:-1,tile=8x$((($5+7)/8)):padding=3" -frames:v 1 $2; rm -r $T
