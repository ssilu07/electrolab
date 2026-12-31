# Water tank alarm: explainer video

90.2 s, 1080x1920, 30 fps. The circuit follows `water-tank-alarm` in `src/data/realExperiments.ts`.
Every frame is drawn by Three.js in headless Chromium as a function of time.

Needs Node, Playwright with Chromium, Python with numpy, ffmpeg, and a folder with
`npm i three esbuild @fontsource/poppins` (called `$DEPS` here). Run from this folder:

```bash
python3 captions.py audio/words.json          # only if the narration changes
NODE_DEPS=$DEPS bash build.sh out/build
for k in 0 1 2 3; do node render.cjs out/build out/fr range 30 $k 4 & done; wait
python3 mix.py out/mix.wav
ffmpeg -framerate 30 -i out/fr/f_%05d.jpg -i out/mix.wav \
  -vf "scale=in_range=full:out_range=tv:out_color_matrix=bt709,format=yuv420p" \
  -c:v libx264 -crf 25 -maxrate 9M -bufsize 14M -color_range tv -colorspace bt709 \
  -color_primaries bt709 -color_trc bt709 -c:a aac -b:a 192k -movflags +faststart out/water-tank-alarm.mp4
```

`render.cjs` skips frames that already exist, so delete the old ones after changing the scene.
Shots, labels and cue times are in `src/main.js`; parts and the set are in `src/world.js`.
Narration, music and three sound effects in `audio/` were made with ElevenLabs.
