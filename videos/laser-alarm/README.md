# Laddu Chor (Laser Alarm): explainer Short

Code-rendered 1080x1920, 30 fps video (about 110 s) for the app's `laser-burglar-alarm` project: a laser on a light sensor
keeps a 2N2222 asleep; break the beam and the buzzer sounds, and a relay latches it on until a hidden button is pressed.
Every frame is a pure function of time. The MP4 itself is not in git.

- `src/world.js` circuit, kitchen set, thief, tiffin and the spin-off models (safe, gate, shop); `src/main.js` timeline,
  cameras, tags and captions. The room, Bittu, Dadi, relay and helpers come from the three earlier video folders.
- `voice.py` sets narration speed and pauses and writes `src/captions.json`; `mix.py` uses the same timing.
- `audio/` narration, Dadi's line, music, footsteps, relay click and bangle were made with ElevenLabs; the rest is
  synthesised in `mix.py`.

## Circuit shown
9V battery; 10k from + to the base; light sensor (LDR) from base to minus; emitter to minus; buzzer from + to the collector.
Relay (9V coil) across the buzzer, 1N4007 across the coil with its band to +, COM through a normally closed reset button to
minus, NO to the collector. The app's own circuit differs: a push button stands in for the beam, the relay is a 5V type, and
it has no laser, LDR, transistor or wired reset. Use a laser under 1 mW and never point it at eyes.

## Rebuild
Needs the same tools as `../emergency-light` (see its README).

    python3 voice.py                                # only if the narration changes
    NODE_DEPS=/path/to/deps bash build.sh out/build
    bash sheet.sh out/build out/sheet.jpg 6 1 5 10 20
    for k in 0 1 2 3; do node ../water-tank-alarm/render.cjs out/build out/frames range 30 $k 4 & done; wait
    python3 mix.py out/mix.wav
    ffmpeg -framerate 30 -i out/frames/f_%05d.jpg -i out/mix.wav -c:v libx264 -crf 20 -maxrate 10M -bufsize 20M \
      -pix_fmt yuv420p -c:a aac -b:a 256k -shortest -movflags +faststart out/laser-alarm.mp4
