"""Voice + ducked music + synthesised and generated effects -> wav given as argv[1] (cue times match src/main.js)."""
import subprocess, sys
import numpy as np
from voice import voice_track
SR, D = 48000, 100.8; N = int(SR * D); rs = np.random.default_rng(3)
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
# --- effects
bangle = peak(load("bangle"), -6)
def warm(): return sum(np.pad(ding(f), (int(SR * .07 * i), int(SR * .07 * (4 - i)))) for i, f in enumerate([523, 659, 784, 1047]))
for p in [4.75, 7.12, 9.36, 10.95, 17.25, 18.75, 22.35, 24.2, 30.85, 34.0, 47.58, 49.45, 53.62, 58.93, 61.17, 62.95, 68.42, 70.95]: add(whoosh(), p - 0.24, -16)
for p, g in [(3.6, -8), (12.52, -4), (13.48, -8), (14.65, -8), (14.95, -8), (16.85, -10), (24.93, -4), (46.42, -6), (54.2, -9), (55.83, -6), (56.98, -10), (71.92, -5), (73.72, -8), (77.8, -12), (79.35, -12)]: add(thunk(), p, g)
for i, p in enumerate([0.95, 5.1, 5.8, 8.45, 9.85, 20.2, 26.1, 28.5, 35.95, 38.75, 39.95, 41.4, 43.0, 44.35, 51.0, 55.0, 58.15, 59.95, 61.55, 63.1, 63.3, 64.4, 64.9, 68.0, 70.4, 73.9, 78.05, 79.5, 97.75]): add(pop(430 + 45 * (i % 5)), p, -13)
for p in [34.81, 37.31, 39.78, 42.24]: add(ding(1318), p, -18); add(pop(620), p, -10)
for p in [3.64, 46.47]: add(warm(), p, -12)
for p in [57.02, 67.78, 70.18]: add(ding(), p, -13); add(ding(1976), p + 0.09, -17)
add(down(), 17.0, -14); add(pop(300), 31.5, -14); add(crackle(0.25), 32.85, -12)
for p, g in [(4.1, -14), (47.75, -9), (49.2, -5), (57.8, -11), (77.4, -14), (83.4, -13)]: add(bangle, p, g)
for p in [49.32, 49.7, 50.3, 50.9, 51.4, 51.9, 52.3]: add(crackle(), p, -14)
add(thunk(), 52.88, 0); add(crackle(0.5), 52.88, -5); t = tt(0.9); add(fade(band(rs.normal(size=len(t)), 900, 6000) * np.exp(-t * 4) * 0.7, 0.01, 0.2), 52.9, -11)
add(thunk(), 62.3, -2); t = tt(0.3); add(fade(np.tanh(4 * np.sin(2 * np.pi * 120 * t)) * 0.35, 0.01, 0.06), 62.3, -12)
t = tt(1.0); add(fade(band(rs.normal(size=len(t)), 1800, 7000) * 0.3, 0.2, 0.3), 66.9, -19); t = tt(1.7); add(fade(band(rs.normal(size=len(t)), 400, 2600) * (0.7 + 0.3 * np.sin(2 * np.pi * (6 + 4 * t) * t)) * 0.4, 0.2, 0.2), 68.8, -19)
for f, p in [(1319, 73.76), (1047, 74.12)]:
    t = tt(0.75); add(fade((np.sin(2 * np.pi * f * t) + 0.4 * np.sin(4 * np.pi * f * t)) * np.exp(-t * 4) * 0.4, 0.004, 0.1), p, -9)
add(thunk(), 85.55, -12); add(warm(), 85.6, -8); add(ding(1568), 97.9, -15)
# --- voice
v = voice_track(SR, N); on = np.abs(v).max(1) > 0.02; v *= db(-16.5) / np.sqrt((v[on] ** 2).mean())
lv = np.sqrt(np.convolve((v ** 2).mean(1), np.ones(4800) / 4800, "same")) + 1e-6; v *= np.clip((db(-15) / lv) ** 0.3, 0.8, 1.6)[:, None]; voice = v
# --- music: starts with the video, tender part under the finale, held for the gags, ducked under the voice
m = load("music")[:N]; m = np.pad(m, ((0, N - len(m)), (0, 0))); m = rms_norm(m, -22); x = np.arange(N) / SR
ramp = lambda a, b, f: np.clip((x - a) / f, 0, 1) * np.clip((b - x) / f, 0, 1)
low = np.stack([band(m[:, c], 20, 600) for c in (0, 1)], 1); nk = np.maximum.reduce([ramp(a, b, 0.12) for a, b in [(0, 3.62), (7.12, 10.9)]])[:, None]; m = m * (1 - nk) + low * nk * 0.8
hold = (1 - np.maximum.reduce([0.8 * ramp(17.2, 18.75, 0.1), 0.6 * ramp(31.4, 32.9, 0.1), 0.85 * ramp(52.7, 53.6, 0.06), 0.8 * ramp(62.2, 62.95, 0.06), 0.55 * ramp(84.7, 85.6, 0.1)])) * np.clip((D - x) / 1.2, 0, 1)
env = np.abs(voice).max(1); k = int(0.02 * SR); env = env[: N // k * k].reshape(-1, k).max(1); g = np.empty(len(env)); s = 0.0
for i, q in enumerate(env): tgt = 1.0 if q > 0.03 else 0.0; s += (tgt - s) * (0.5 if tgt > s else 0.06); g[i] = s
m *= (hold * db(-7.5 * np.interp(np.arange(N) / k, np.arange(len(g)), g)) * np.clip(x / 0.05, 0, 1))[:, None]
out = voice + bus + m; pk = np.abs(out).max(); out = np.tanh(out * 1.05) / np.tanh(1.05) if pk > 0.95 else out
print("raw peak", round(float(pk), 2))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", "loudnorm=I=-14.5:TP=-2.2:LRA=9,alimiter=limit=0.6:level=false:attack=2:release=40", "-ar", "48000", sys.argv[1]], input=out.astype(np.float32).tobytes(), check=True)
