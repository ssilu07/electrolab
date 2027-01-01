"""Voice + ducked music + synthesised and generated effects -> wav given as argv[1] (cue times match src/main.js)."""
import subprocess, sys
import numpy as np
TAK, OFF = 51.87, 64.4
from voice import voice_track, dadi_start
SR, D = 48000, 110.2; N = int(SR * D); rs = np.random.default_rng(3)
def load(f, af="anull"):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f"audio/{f}.mp3", "-af", af, "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
db = lambda x: 10 ** (x / 20)
def rms_norm(a, target): return a * db(target) / (np.sqrt((a ** 2).mean()) + 1e-9)
def peak(a, p): return a * db(p) / np.abs(a).max()
def tt(d): return np.arange(int(SR * d)) / SR
bus = np.zeros((N, 2), np.float32)
def add(sig, t, g=0.0, pan=0.0):
    if sig.ndim == 1: sig = np.stack([sig * min(1, 1 - pan), sig * min(1, 1 + pan)], 1)
    i = int(t * SR); n = min(len(sig), N - i)
    if n > 0: bus[i:i + n] += sig[:n] * db(g)
def band(x, lo, hi):
    F = np.fft.rfft(x); f = np.fft.rfftfreq(len(x), 1 / SR); F *= 1 / (1 + (lo / np.maximum(f, 1)) ** 4) / (1 + (f / hi) ** 4); return np.fft.irfft(F, len(x))
def fade(a, i=0.02, o=0.05):
    a = a.copy(); ni, no = int(i * SR), int(o * SR); r = np.linspace(0, 1, ni); q = np.linspace(1, 0, no)
    if a.ndim == 2: r, q = r[:, None], q[:, None]
    a[:ni] *= r; a[-no:] *= q; return a
def thunk():
    t = tt(0.22); return (np.sin(2 * np.pi * (150 * t + 30 * (1 - np.exp(-t * 40)))) * np.exp(-t * 26) + 0.35 * band(rs.normal(size=len(t)), 700, 3200) * np.exp(-t * 90)) * 0.8
def pop(f=520):
    t = tt(0.13); return np.sin(2 * np.pi * (f * t + 1400 * t ** 2)) * np.exp(-t * 34) * 0.6
def whoosh(d=0.42):
    t = tt(d); x = rs.normal(size=len(t)); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2.2; k = t / d; return (band(x, 250, 1300) * (1 - k) + band(x, 700, 4200) * k) * e * 0.9
def ding(f=1318):
    t = tt(0.7); return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.5 * t)) * np.exp(-t * 7) * 0.3
def down():   # power dying
    t = tt(0.7); return fade(np.sin(2 * np.pi * np.cumsum(260 * np.exp(-t * 4) + 40) / SR) * np.exp(-t * 3) * 0.7, 0.01, 0.1)
def crackle(d=0.3):
    t = tt(d); return band(rs.normal(size=len(t)), 1500, 9000) * (rs.random(len(t) // 240 + 1).repeat(240)[: len(t)] > 0.45) * np.exp(-t * 11) * 0.6
def hum(d, f=100):
    t = tt(d); return fade((np.sin(2 * np.pi * f * t) + 0.5 * np.sin(4 * np.pi * f * t) + 0.25 * np.sin(6 * np.pi * f * t)) * (0.8 + 0.2 * np.sin(11 * t)) * 0.3, 0.15, 0.12)
def buzz(d):   # two-tone piezo alarm
    t = tt(d); hi = (t * 4) % 1 < 0.5; f = np.where(hi, 2350, 1850); return fade(np.tanh(1.6 * np.sin(2 * np.pi * np.cumsum(f) / SR)) * 0.4, 0.004, 0.02)
def heart():
    t = tt(0.5); q = lambda o, k: np.where(t > o, np.sin(2 * np.pi * 55 * (t - o)) * np.exp(-np.maximum(t - o, 0) * 22), 0) * k; return q(0, 1.0) + q(0.17, 0.7)
# --- effects
RING = [(14.2, 15.52, -12), (25.45, 26.45, -17), (39.9, 42.55, -13), (44.5, 45.05, -16), (49.75, 53.0, -19), (53.0, 58.5, -27), (58.5, 62.2, -19), (62.2, 64.4, -28), (71.85, 73.02, -18), (74.25, 75.28, -18), (84.9, 88.1, -11)]
alarm = np.zeros((N, 2), np.float32)
for a, b, g in RING:
    z = buzz(b - a)[:, None] * db(g); i = int(a * SR); alarm[i:i + len(z)] += z
for p in [3.75, 7.71, 15.56, 23.0, 26.49, 44.5, 46.57, 58.6, 65.3, 68.3, 73.03, 75.3, 85.25, 97.8]: add(whoosh(), p - 0.24, -16)
add(whoosh(0.5), 2.45, -12); add(whoosh(0.35), 44.6, -12); add(whoosh(0.7), 89.95, -8); add(whoosh(0.5), 75.75, -14)
for p, g in [(2.3, -12), (9.3, -6), (10.55, -6), (12.4, -6), (16.62, -8), (29.15, -8), (47.3, -2), (67.55, -5), (70.45, -10), (73.1, -10), (76.35, -10), (90.1, -4), (95.3, -7)]: add(thunk(), p, g)
for i, p in enumerate([5.3, 6.5, 9.4, 10.6, 17.1, 18.85, 21.3, 23.2, 27.9, 28.95, 30.0, 31.5, 32.5, 33.7, 34.95, 36.5, 48.75, 49.05, 50.75, 54.5, 60.1, 63.5, 66.0, 68.5, 71.35, 74.0, 95.8, 100.0, 107.45]): add(pop(430 + 45 * (i % 5)), p, -13)
for p in [30.3, 32.55, 35.4, 37.5]: add(ding(1318), p, -18); add(pop(620), p, -12)
for p in [71.95, 74.45, 77.2]: add(ding(1760), p, -15)
relay = peak(load("relay-click"), -3); add(relay, TAK - 0.02, 2); add(thunk(), TAK, -4); add(crackle(0.25), TAK, -14); add(relay, OFF, -4); add(pop(300), 64.38, -8)
add(down(), 64.42, -18); add(down(), 42.55, -20)
for f, p in [(1319, 77.15), (1047, 77.55)]:
    t = tt(0.9); add(fade((np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 4) * 0.4, 0.004, 0.1), p, -8)
add(crackle(0.25), 87.38, -12); add(pop(300), 87.38, -8)   # tube light switched on
bangle = peak(load("bangle"), -6)
for p, g in [(90.5, -8), (93.0, -14), (101.7, -16)]: add(bangle, p, g)
for i, f in enumerate([523, 659, 784, 1047]): add(ding(f), 101.9 + 0.07 * i, -10)
add(ding(1568), 107.5, -15)
st = load("steps")[: int(3.4 * SR)]; add(fade(peak(st, -15), 0.05, 0.3), 80.6, 0)
for p in [80.9, 81.9, 82.8, 83.5, 84.1, 84.55]: add(heart(), p, -15)
# --- voice
v = voice_track(SR, N); on = np.abs(v).max(1) > 0.02; v *= db(-16.5) / np.sqrt((v[on] ** 2).mean())
lv = np.sqrt(np.convolve((v ** 2).mean(1), np.ones(4800) / 4800, "same")) + 1e-6; v *= np.clip((db(-15) / lv) ** 0.3, 0.8, 1.6)[:, None]; voice = v
for a, b, g in [(21.1, 23.0, 5), (63.4, 64.75, 7), (80.8, 82.4, 5)]: voice[int(a * SR):int(b * SR)] *= db(g)   # lines spoken softly (cuts fall in the pauses)
d = load("dadi"); q = np.abs(d).max(1) > 0.02; d *= db(-15.5) / np.sqrt((d[q] ** 2).mean()); i = int(dadi_start() * SR); d = d[: N - i]; voice[i:i + len(d)] += d
# --- music: starts with the video, tender part under the finale, held for the gags, ducked under the voice
m = load("music")[:N]; m = np.pad(m, ((0, N - len(m)), (0, 0))); m = rms_norm(m, -22); x = np.arange(N) / SR
ramp = lambda a, b, f: np.clip((x - a) / f, 0, 1) * np.clip((b - x) / f, 0, 1)
low = np.stack([band(m[:, c], 20, 500) for c in (0, 1)], 1); nk = np.maximum.reduce([ramp(a, b, 0.15) for a, b in [(0, 3.75), (78.3, 84.8)]])[:, None]; m = m * (1 - nk) + low * nk * 0.22   # night: only the low strings
hold = (1 - np.maximum.reduce([0.8 * ramp(15.5, 16.55, 0.1), 0.7 * ramp(41.4, 43.3, 0.1), 0.85 * ramp(51.5, 52.35, 0.06), 0.7 * ramp(64.4, 65.35, 0.06), 0.9 * ramp(84.2, 84.9, 0.1), 0.85 * ramp(88.9, 90.16, 0.1), 0.45 * ramp(91.5, 97.5, 0.3), 0.3 * ramp(101.7, 105.5, 0.3), 0.45 * ramp(18.0, 38.0, 0.4), 0.4 * ramp(47.9, 64.4, 0.3)])) * np.clip((D - x) / 1.2, 0, 1)
env = np.abs(voice).max(1); k = int(0.02 * SR); env = env[: N // k * k].reshape(-1, k).max(1); g = np.empty(len(env)); s = 0.0
for i, q in enumerate(env): tgt = 1.0 if q > 0.03 else 0.0; s += (tgt - s) * (0.5 if tgt > s else 0.06); g[i] = s
m *= (hold * db(-7.5 * np.interp(np.arange(N) / k, np.arange(len(g)), g)) * np.clip(x / 0.05, 0, 1))[:, None]
alarm *= db(-7 * np.interp(np.arange(N) / k, np.arange(len(g)), g))[:, None]; out = voice + bus + alarm + m; pk = np.abs(out).max(); out = np.tanh(out * 1.05) / np.tanh(1.05) if pk > 0.95 else out
print("raw peak", round(float(pk), 2))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", "loudnorm=I=-14.5:TP=-2.2:LRA=9,alimiter=limit=0.6:level=false:attack=2:release=40", "-ar", "48000", sys.argv[1]], input=out.astype(np.float32).tobytes(), check=True)
