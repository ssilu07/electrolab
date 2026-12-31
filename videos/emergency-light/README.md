# Power-Cut Emergency Light: explainer Short

Code-rendered 1080x1920, 30 fps video (about 92 s) for the app's `emergency-light` project. Three.js draws every
frame as a pure function of time; captions follow the narration's word timings. The MP4 itself is not in git.

- `src/world.js` room, cutaway relay, circuit and street; `src/bittu.js` the character; `src/post.js` lighting pass;
  `src/main.js` timeline, cameras, tags and captions. Shared helpers come from `../water-tank-alarm/src`.
- `audio/` narration, music and effects made with ElevenLabs; other effects are synthesised in `mix.py`.
- The wiring matches `src/data/realExperiments.ts` (id `emergency-light`).

## Rebuild
`NODE_DEPS` is a folder whose `node_modules` has `three`, `esbuild` and `@fontsource/poppins`; Playwright, ffmpeg and numpy are also needed.

    python3 captions.py audio/words.json 1.06     # only if the narration changes
    NODE_DEPS=/path/to/deps bash build.sh out/build
    bash sheet.sh out/build out/sheet.jpg 6 1 5 10 20    # contact sheet of chosen seconds
    for k in 0 1 2 3; do node ../water-tank-alarm/render.cjs out/build out/frames range 30 $k 4 & done; wait
    python3 mix.py out/mix.wav
    ffmpeg -framerate 30 -i out/frames/f_%05d.jpg -i out/mix.wav -c:v libx264 -crf 20 -maxrate 10M -bufsize 20M \
      -pix_fmt yuv420p -c:a aac -b:a 192k -shortest -movflags +faststart out/emergency-light.mp4
