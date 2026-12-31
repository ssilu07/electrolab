"""Voice + ducked music + synthesised and generated effects -> wav given as argv[1] (cue times match src/main.js)."""
import subprocess, sys
import numpy as np
SR, D = 48000, 91.7; N = int(SR * D); rs = np.random.default_rng(3)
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
cut = rms_norm(load("powercut"), -30); click = peak(load("click")[int(0.07 * SR):], -6); glass = peak(load("glass")[int(0.36 * SR):], -9)
for a, b in [(2.45, 10.35), (20.72, 23.1), (77.3, 86.6)]: add(fade(cut[int(3 * SR): int((3 + b - a) * SR)], 0.4, 0.4), a, 0)   # crickets
for p in [2.45, 12.76, 20.72, 35.85, 53.96, 77.3]: add(down(), p, -9); add(thunk(), p, -8)
for p in [10.36, 14.45, 23.1, 40.72]: add(ding(988), p, -17); add(pop(700), p, -14)
for p in [3.3, 4.62, 10.35, 21.3, 23.1, 28.7, 42.12, 51.55, 52.55, 53.5, 54.42, 55.42, 56.95, 59.38, 64.05, 69.78, 73.3, 75.9, 77.62, 86.68]: add(whoosh(), p - 0.24, -16)
for p in [5.06, 6.0, 27.88]: add(pop(300), p, -7); add(whoosh(0.3), p, -14)
for i, p in enumerate([4.75, 6.95, 12.1, 15.9, 16.1, 30.41, 33.0, 34.05, 37.8, 42.75, 44.8, 47.85, 49.22, 49.35, 51.95, 54.95, 61.3, 65.75, 66.66, 69.15, 72.45, 73.8]): add(pop(430 + 45 * (i % 5)), p, -12)
for p in [14.93, 15.83, 16.72, 42.58, 44.68, 65.68]: add(thunk(), p, -6)
for p in [17.3, 17.5, 17.65, 31.0, 43.0, 43.45, 44.95, 46.5, 47.0, 48.0, 48.25]: add(thunk(), p, -13)
add(thunk(), 24.42, -1); add(thunk(), 84.2, -6); add(whoosh(0.5), 28.95, -12); add(whoosh(0.5), 84.0, -14)
for p in [18.45, 19.62, 49.62, 53.97, 57.95, 58.1, 58.25, 58.5, 58.7, 58.95, 59.3]: add(click, p, -10)
for p, g in [(34.93, -3), (40.2, 5), (49.66, -7), (54.89, 1), (64.1, -9), (79.77, 5)]: add(click, p, g); add(thunk(), p, g - 6)
for p in [13.74, 18.47, 49.66, 56.0, 81.25]: add(ding(), p, -12); add(ding(1976), p + 0.09, -16)
add(glass[: int(1.0 * SR)] if len(glass) < SR else fade(glass[: int(2.6 * SR)], 0.002, 0.8), 22.24, 0)
add(hum(4.3), 31.6, -17); add(hum(2.9), 50.0, -24)
for p in [57.95, 58.25, 58.7, 59.3, 61.3, 61.75, 62.2, 63.2]: add(crackle(), p, -10)
add(crackle(0.5), 62.72, -5); t = tt(0.45); add(fade(np.sin(2 * np.pi * np.cumsum(300 + 3200 * t) / SR) * 0.25, 0.02, 0.05), 62.5, -12)   # the spike
t = tt(2.0); add(fade(np.sin(2 * np.pi * np.cumsum(900 * np.exp(-t * 1.1)) / SR) * np.exp(-t) * 0.25, 0.05, 0.2), 67.6, -15)                 # surge calming
t = tt(0.4); add(fade(np.tanh(4 * np.sin(2 * np.pi * 110 * t)) * 0.4, 0.01, 0.08), 75.07, -9); add(thunk(), 75.08, 0)
add(ding(1568), 88.62, -11); add(ding(2093), 88.74, -14)
# --- voice
v = load("voice", "atempo=1.06"); v = rms_norm(v, -17.5)
lv = np.sqrt(np.convolve((v ** 2).mean(1), np.ones(4800) / 4800, "same")) + 1e-6; v *= np.clip((db(-15) / lv) ** 0.3, 0.8, 1.6)[:, None]
voice = np.zeros((N, 2), np.float32); n = min(N, len(v)); voice[:n] = v[:n]
# --- music: ends on its own button; muffled while the power is out, held for the gags, ducked under the voice
m = load("music"); e = np.sqrt(np.convolve((m ** 2).mean(1), np.ones(2400) / 2400, "same")); end = np.nonzero(e > db(-42))[0][-1] + int(0.1 * SR); m = m[max(0, end - N): end][:N]; m = np.pad(m, ((N - len(m), 0), (0, 0))); m = rms_norm(m, -22)
low = np.stack([band(m[:, c], 20, 600) for c in (0, 1)], 1); x = np.arange(N) / SR
ramp = lambda a, b, f: np.clip((x - a) / f, 0, 1) * np.clip((b - x) / f, 0, 1)
nk = np.maximum.reduce([ramp(a, b, 0.12) for a, b in [(2.45, 10.35), (20.72, 23.1), (35.85, 40.2), (53.96, 54.9), (77.3, 81.25)]])[:, None]; m = m * (1 - nk) + low * nk * 0.8
hold = 1 - np.maximum.reduce([0.8 * ramp(22.1, 23.1, 0.08), ramp(39.3, 40.65, 0.12), 0.7 * ramp(56.95, 58.0, 0.1), 0.7 * ramp(75.0, 75.8, 0.06), ramp(79.6, 80.12, 0.05)])
env = np.abs(voice).max(1); k = int(0.02 * SR); env = env[: N // k * k].reshape(-1, k).max(1); g = np.empty(len(env)); s = 0.0
for i, q in enumerate(env): tgt = 1.0 if q > 0.03 else 0.0; s += (tgt - s) * (0.5 if tgt > s else 0.06); g[i] = s
m *= (hold * db(-7.5 * np.interp(np.arange(N) / k, np.arange(len(g)), g)) * np.clip(x / 0.05, 0, 1))[:, None]
out = voice + bus + m; pk = np.abs(out).max(); out = np.tanh(out * 1.05) / np.tanh(1.05) if pk > 0.95 else out
print("voice end", round(len(v) / SR, 2), "music len", round((end) / SR, 2), "raw peak", round(float(pk), 2))
subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ac", "2", "-ar", str(SR), "-i", "-", "-af", "loudnorm=I=-14.5:TP=-2.2:LRA=9,alimiter=limit=0.6:level=false:attack=2:release=40", "-ar", "48000", sys.argv[1]], input=out.astype(np.float32).tobytes(), check=True)
