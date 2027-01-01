"""Shared timing: how the raw narration (audio/voice.mp3) is sped up and given pauses.
`python3 voice.py` writes src/captions.json; mix.py imports voice_track()."""
import json, subprocess
import numpy as np
# raw second -> tempo of what follows
TEMPO = [(0, 1.12), (82.36, 1.0), (99.32, 1.05)]
# pause inserted at this raw second (always between two words) -> seconds
GAPS = [(3.70, .3), (18.67, .3), (51.15, .45), (57.86, .15), (84.26, .35), (88.68, .45), (91.55, 1.2), (93.19, .9), (95.94, .35), (98.02, .4), (99.32, .35)]
CUTS = sorted({t for t, _ in TEMPO} | {t for t, _ in GAPS} | {103.2})
def pieces():
    out, pos = [], 0.0
    for a, b in zip(CUTS, CUTS[1:]):
        pos += dict(GAPS).get(a, 0); r = [v for t, v in TEMPO if t <= a][-1]; out.append((a, b, r, pos)); pos += (b - a) / r
    return out
P = pieces()
def T(t):
    a, b, r, p = [q for q in P if q[0] <= t + 1e-9][-1]; return round(p + (min(t, b) - a) / r, 3)
def voice_track(sr, n):
    v = np.zeros((n, 2), np.float32)
    for a, b, r, p in P:
        x = subprocess.run(["ffmpeg", "-v", "error", "-i", "audio/voice.mp3", "-af", f"atrim={a}:{b},asetpts=PTS-STARTPTS,atempo={r}", "-ac", "2", "-ar", str(sr), "-f", "f32le", "-"], capture_output=True, check=True).stdout
        x = np.frombuffer(x, np.float32).reshape(-1, 2).copy(); k = int(.004 * sr); f = np.linspace(0, 1, k)[:, None]; x[:k] *= f; x[-k:] *= f[::-1]; i = int(p * sr); m = min(len(x), n - i); v[i:i + m] += x[:m]
    return v
ROMAN = """
Is lamp mein koi *switch *nahi hai. | Bas *chhuo... | aur *jal *gaya! | Ye Bittu ne apni | *Dadi ke liye banaya hai. | Raat mein Dadi ko | *chashma nahi milta, | toh *switch kahaan se milega? |
Chalo, *banate hain. | Ek *battery, | ek *LED, | aur do *sikke. | Dono sikkon par | *ungli rakho... | aur *kuch *nahi hua. |
*Kyun? | Ungli se *current jaata toh hai, | par itna *kam, | ki LED ko *pata hi nahi chalta. |
Toh laao, *transistor! | *Beech wali taang par | *zara sa current do, | ye use *sau *guna se bhi | zyaada *badha deta hai. | Jaise *phusphusahat ke aage, | *loudspeaker! |
Ab *jodo. | *Ek, battery ka *plus, | *pehle sikke par. | *Do, *doosra sikka, | *beech wali taang par. | *Teen, *LED, | ek side wali taang par. | *Chaar, doosri side wali, | battery ke *minus par. | Ab *chhuo... | *jal *gaya! |
Par ye *kya? | Dadi ki *choodi, | dono sikkon par! | *Seedha current, | aur transistor... | *phusss! | Toh raaste mein lagao, | *10 *kilo *ohm ka *resistor. | Ab ungli ho ya choodi, | sab *safe. |
Aur haan, sirf | *9 *volt ki battery. | Ghar ki *bijli, | *kabhi *nahi! |
Ab isi circuit se | aur *kya-kya banega? | Dono taar *gamle mein daalo, | *geeli *mitti bata dega. | *Tanki mein daalo, | *paani bharte hi bata dega. | LED ki jagah *buzzer lagao, | aur ban gayi, | touch wali *doorbell! |
Ab *asli *jaadu dekho. | Ek sikka *Dadi ne chhua, | ek *Bittu ne. | Light *band. | Phir Dadi ne, | Bittu ka *haath *pakda... | aur light *jal *gayi! |
Current, *dono ke *haathon se | hokar gaya. | Kuch *lightein, | switch se nahi... | *saath se *jalti *hain. |
Ye circuit *khud banakar dekho, | *ElectroLab app mein. |
"""
if __name__ == "__main__":
    words = json.load(open("audio/words.json")); words = words.get("words", words) if isinstance(words, dict) else words
    words = [w for w in words if w.get("type", "word") == "word" and "[" not in w["text"]]; cards, cur, i = [], [], 0
    for tok in ROMAN.split():
        if tok == "|": cards.append(cur); cur = []; continue
        w = words[i]; i += 1; cur.append({"w": tok.lstrip("*"), "k": tok[0] == "*", "s": T(w["start"]), "e": T(w["end"]), "h": w["text"]})
    assert i == len(words), (i, len(words)); json.dump([[{k: q[k] for k in "wkse"} for q in c] for c in cards], open("src/captions.json", "w"), separators=(",", ":"))
    for c in cards: print(f'{c[0]["s"]:6.2f}-{c[-1]["e"]:6.2f}', " ".join(f'{x["w"]}@{x["s"]:.2f}' for x in c), "/", " ".join(x["h"] for x in c))
