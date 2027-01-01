#!/bin/bash
# Bundle the scene. NODE_DEPS = folder with node_modules (three, esbuild, @fontsource/poppins)
set -e; cd "$(dirname "$0")"; O=${1:?out dir}; mkdir -p "$O"; F=$NODE_DEPS/node_modules/@fontsource/poppins/files
NODE_PATH=$NODE_DEPS/node_modules $NODE_DEPS/node_modules/.bin/esbuild src/main.js --bundle --minify --outfile="$O/bundle.js" --log-level=warning
cp src/index.html ../../public/app-icon.png "$O/"; for w in 700 800; do cp $F/poppins-latin-$w-normal.woff2 "$O/poppins-$w.woff2"; done
