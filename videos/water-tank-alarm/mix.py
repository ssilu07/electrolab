"""Voice + ducked music + synthesised and generated effects -> audio/mix.wav (cue times match src/main.js)."""
import subprocess, sys
import numpy as np
SR, D = 48000, 90.2; N = int(SR * D); rs = np.random.default_rng(3)
def load(f):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", f"audio/{f}.mp3", "-ac", "2", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
db = lambda x: 10 ** (x / 20)
def rms_norm(a, target): return a * db(target) / (np.sqrt((a ** 2).mean()) + 1e-9)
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
def thunk():   # wooden "tok"
    t = tt(0.22); return (np.sin(2 * np.pi * (150 * t + 30 * (1 - np.exp(-t * 40)))) * np.exp(-t * 26) + 0.35 * band(rs.normal(size=len(t)), 700, 3200) * np.exp(-t * 90)) * 0.8
def pop(f=520):
    t = tt(0.13); return np.sin(2 * np.pi * (f * t + 1400 * t ** 2)) * np.exp(-t * 34) * 0.6
def whoosh(d=0.42):
    t = tt(d); x = rs.normal(size=len(t)); e = np.sin(np.pi * np.clip(t / d, 0, 1)) ** 2.2; k = t / d; return (band(x, 250, 1300) * (1 - k) + band(x, 700, 4200) * k) * e * 0.9
def ding(f=1318):
    t = tt(0.7); return (np.sin(2 * np.pi * f * t) + 0.5 * np.sin(2 * np.pi * f * 1.5 * t)) * np.exp(-t * 7) * 0.3
def buzz(d):   # piezo: hard 2.4 kHz tone chopped into beeps
    t = tt(d); s = np.tanh(3 * np.sin(2 * np.pi * 2350 * t)) + 0.4 * np.sin(2 * np.pi * 4700 * t); return fade(band(s, 900, 7000) * (0.18 + 0.82 * ((t * 6.2) % 1 < 0.6)) * 0.5, 0.005, 0.03)
def boo():
    t = tt(0.9); f = 420 - 160 * t + 22 * np.sin(2 * np.pi * 6 * t); return fade(np.sin(2 * np.pi * np.cumsum(f) / SR) * 0.4, 0.12, 0.35)
# --- effects
water = rms_norm(load("water"), -20); night = rms_norm(load("night"), -30); zap = rms_norm(load("zap"), -17)
add(fade(water[: int(5.6 * SR)], 0.03, 0.25), 0, -4); add(fade(water[int(6 * SR): int(7.7 * SR)], 0.2, 0.3), 11.85, -9); add(fade(water[int(8 * SR): int(13 * SR)], 0.2, 0.15), 78.8, -13)
for w in [1.95, 5.45, 14.05, 17.85, 33.25, 35.15, 40.25, 42.8, 53.85, 59.8, 62.95, 69.55, 76.85, 78.6, 81.25, 84.7, 85.82]: add(whoosh(), w - 0.24, -15)
add(whoosh(0.7), 6.1, -13); add(thunk(), 5.95, -8)
for p in [9.15, 9.98, 27.0, 48.95, 64.75, 71.3, 72.95]: add(thunk(), p, -6)
for i, p in enumerate([7.5, 10.45, 11.4, 27.2, 27.4, 28.1, 28.25, 28.4, 47.5, 52.4, 65.4, 66.85, 73.05, 83.85]): add(pop(430 + 45 * (i % 5)), p, -11)
for p in [16.72, 17.02, 17.32]: add(thunk(), p, -10)
for p in [31.5, 75.6, 81.4]: add(ding(), p, -12)
add(ding(1568), 87.5, -11); add(ding(2093), 87.62, -14)
for a, b, g in [(37.95, 40.2, -15), (56.5, 57.9, -21), (58.0, 66.6, -33), (82.4, 83.75, -18)]: add(buzz(b - a), a, g)
add(fade(zap[: int(0.7 * SR)], 0.005, 0.2), 41.95, -9); add(zap, 46.12, -3)
t = tt(0.5); add(np.sin(2 * np.pi * (95 * t - 60 * t ** 2)) * np.exp(-t * 9), 46.2, -4)
t = tt(2.2); add(band(rs.normal(size=len(t)), 800, 6000) * np.exp(-t * 2.2) * 0.4, 46.25, -16)
add(boo(), 55.75, -14); add(pop(700), 58.38, -8)
add(fade(night[: int(15.7 * SR)], 0.2, 0.3), 53.85, 0); add(fade(night[int(3 * SR): int(4.6 * SR)], 0.05, 0.2), 16.2, 3)
t = tt(0.9); add(fade(np.tanh(4 * np.sin(2 * np.pi * 100 * t)) * 0.3, 0.02, 0.1), 77.45, -17); add(thunk(), 77.78, -4)
t = tt(3.4); add(fade(np.sin(2 * np.pi * np.cumsum(180 + 40 * t ** 2) / SR) * 0.2, 0.3, 0.1), 42.8, -20)
# --- voice
v = load("voice"); v = v * db(-15.5 + 20.9)
vx = np.arange(len(v)) / SR; v *= db(11.5 * np.interp(vx, [53.8, 53.88, 57.75, 57.88], [0, 1, 1, 0]))[:, None]  # lift the whispered line
lv = np.sqrt(np.convolve((v ** 2).mean(1), np.ones(4800) / 4800, "same")) + 1e-6; v *= np.clip((db(-15) / lv) ** 0.3, 0.8, 1.6)[:, None]  # gentle levelling
voice = np.zeros((N, 2), np.float32); voice[: len(v)] = v[:N]
# --- music: end on its own button ending, hold breath for the gags, muffle at night, duck under the voice
m = load("music"); m = m[int(8.1 * SR):][:N]; m = np.pad(m, ((0, N - len(m)), (0, 0))); m = rms_norm(m, -22)
low = np.stack([band(m[:, c], 20, 650) for c in (0, 1)], 1); x = np.arange(N) / SR
ramp = lambda a, b, f: np.clip((x - a) / f, 0, 1) * np.clip((b - x) / f, 0, 1)
nk = ramp(53.8, 69.6, 0.15)[:, None]; m = m * (1 - nk) + low * nk * 0.75
hold = 1 - np.maximum.reduce([ramp(16.0, 17.9, 0.08), ramp(45.15, 47.4, 0.1), 0.6 * ramp(37.9, 40.2, 0.1), 0.6 * ramp(76.8, 78.6, 0.1)])
env = np.abs(voice).max(1); k = int(0.02 * SR); env = env[: N // k * k].reshape(-1, k).max(1); g = np.empty(len(env)); s = 0.0
for i, e in enumerate(env): tgt = 1.0 if e > 0.03 else 0.0; s += (tgt - s) * (0.5 if tgt > s else 0.06); g[i] = s
duck = db(-7 * np.interp(np.arange(N) / k, np.arange(len(g)), g)); start = np.clip(x / 0.05, 0, 1)
m *= (hold * duck * start)[:, None]
out = voice + bus + m
pk = np.abs(out).max(); out = np.tanh(out * 1.05) / np.tanh(1.05) if pk > 0.95 else out
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", "loudnorm=I=-14:TP=-1.2:LRA=9", "-ar", "48000", sys.argv[1]], input=out.astype(np.float32).tobytes(), check=True)
