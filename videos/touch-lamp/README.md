# Dadi ka Touch Lamp: explainer Short

Code-rendered 1080x1920, 30 fps video (about 101 s) for the app's `touch-switch` project: a finger on two coins drives a
2N2222, which lights an LED. Every frame is a pure function of time. The MP4 itself is not in git.

- `src/dadi.js` Dadi (built on Bittu's rig) and the hand-holding poses; `src/world.js` circuit, the spin-off modules
  (soil tester, tank alarm, touch doorbell) and the finished lamp; `src/main.js` timeline, cameras, tags and captions.
  The room, Bittu and lighting pass come from `../emergency-light/src`, helpers from `../water-tank-alarm/src`.
- `voice.py` sets narration speed and pauses and writes `src/captions.json`; `mix.py` uses the same timing.
- `audio/` narration, music and the bangle sound were made with ElevenLabs; other effects are synthesised in `mix.py`.
- The wiring follows `src/data/realExperiments.ts` (id `touch-switch`). The video adds a 10k resistor to the base, which the
  app's circuit does not have, so that metal across the touch pads cannot destroy the transistor.
- The mA figures shown are typical values: skin resistance varies a lot, and dry fingers give a dimmer LED.

## Rebuild
Needs the same tools as `../emergency-light` (see its README).

    python3 voice.py                                # only if the narration changes
    NODE_DEPS=/path/to/deps bash build.sh out/build
    bash sheet.sh out/build out/sheet.jpg 6 1 5 10 20
    for k in 0 1 2 3; do node ../water-tank-alarm/render.cjs out/build out/frames range 30 $k 4 & done; wait
    python3 mix.py out/mix.wav
    ffmpeg -framerate 30 -i out/frames/f_%05d.jpg -i out/mix.wav -c:v libx264 -crf 20 -maxrate 10M -bufsize 20M \
      -pix_fmt yuv420p -c:a aac -b:a 256k -shortest -movflags +faststart out/touch-lamp.mp4
