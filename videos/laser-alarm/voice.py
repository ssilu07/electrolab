"""Shared timing: how the raw narration (audio/voice.mp3) is sped up and given pauses.
`python3 voice.py` writes src/captions.json; mix.py imports voice_track()."""
import json, subprocess
import numpy as np
# raw second -> tempo of what follows
TEMPO = [(0, 1.15), (85.55, 1.0), (102.02, 1.05)]
# pause inserted at this raw second (always between two words) -> seconds
DADI_AT, DADI_IN, DADI_LEN = 94.96, .40, 5.55     # Dadi's own line (audio/dadi.mp3) plays inside this gap
GAPS = [(3.98, .2), (45.375, .45), (46.335, .5), (49.615, .35), (65.31, .25), (69.375, .25), (72.1, .6), (75.295, .25), (80.38, .3), (82.62, .3), (85.55, .7), (87.58, .3), (89.0, 1.1), (90.415, .45), (91.5, .6), (93.855, .8), (DADI_AT, DADI_IN + DADI_LEN + .25), (98.815, .5), (102.02, .5)]
CUTS = sorted({t for t, _ in TEMPO} | {t for t, _ in GAPS} | {105.2})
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
Rasoi se, roz raat, | ek *laddu *gayab! | Toh aaj Bittu ne, *chor ke liye, | *laser ka *jaal bichhaya hai. |
Chalo, *banate hain. | Idhar *laser, | udhar light *sensor. | Kiran sensor par, toh alarm *chup. | Kiran *kati, toh alarm *chaalu! |
Par *kaise? | Beech mein hai *transistor. | *Roshni mein, sensor | saara current *neeche baha deta hai, | aur transistor *sota rehta hai. | *Andhera hua, | toh wahi current, | transistor ko *jaga deta hai! |
Ab *jodo. | *Ek, battery ke *plus se, | *10 *kilo *ohm, | *beech wali taang par. | *Do, wahin se *sensor, | *minus tak. | *Teen, *buzzer, plus se, | *side wali taang par. | *Chaar, aakhri taang, | *minus par. | Ab *haath beech mein lao... | *baj *gaya! |
Par *ruko... | haath *hataate hi, | alarm *chup! | Chor bhi *gayab, | *laddu bhi. |
Toh lao, *relay! | Iske andar ek *chumbak hai. | Kiran kati, | chumbak ne *patti kheenchi, | aur *tak! | *Raasta jud gaya. | Ab yahi *patti, | chumbak ko *current deti rehti hai. | Yaani relay ne, | *khud ko hi *pakad liya! | Ab chor *bhaage, | ya kiran *laut aaye... | alarm *bajta *rahega! | Band hoga, sirf | is *secret *button se. |
Aur haan, laser, | *aankhon mein *kabhi *nahi! |
Isi circuit se aur | *kya-kya banega? | *Almaari par lagao, | *tijori ka pehredaar. | *Gate par lagao, | ghar ka *guard. | Aur relay *hata do, | toh dukaan ki *doorbell! |
Raat hui. | Sab so gaye. | *Kadmon ki aahat... | Kisi ne *laddu uthaya... | *Pakda *gaya! | Light jali, | aur chor nikli... | *DADI! |
Yaani chori ke saare laddu, | *Bittu hi kha raha tha! | Kuch chor, *saamaan nahi... | *dil *churaate *hain. |
Ye circuit *khud banakar dekho, | *ElectroLab app mein. |
"""
DADI = [("Arre", .16, .4), ("beta...", .48, 1.12), None, ("ye", 2.16, 2.4), ("*laddu", 2.48, 2.8), ("toh", 2.88, 3.04), ("main,", 3.08, 3.52), None, ("roz", 3.68, 4.0), ("tere", 4.04, 4.24), ("*tiffin", 4.32, 4.56), ("mein", 4.64, 4.72), ("rakhti", 4.76, 5.12), ("hoon!", 5.2, 5.68)]
def dadi_start(): a, b, r, p = [q for q in P if abs(q[0] - DADI_AT) < 1e-6][0]; return p - dict(GAPS)[DADI_AT] + DADI_IN - .12   # when dadi.mp3 second 0 plays
if __name__ == "__main__":
    words = json.load(open("audio/words.json")); words = words.get("words", words) if isinstance(words, dict) else words
    words = [w for w in words if w.get("type", "word") == "word" and "[" not in w["text"]]; cards, cur, i = [], [], 0
    for tok in ROMAN.split():
        if tok == "|": cards.append(cur); cur = []; continue
        w = words[i]; i += 1; cur.append({"w": tok.lstrip("*"), "k": tok[0] == "*", "s": T(w["start"]), "e": T(w["end"]), "h": w["text"]})
    o = dadi_start(); extra, cur = [], []
    for q in DADI + [None]:
        if q is None: extra.append(cur); cur = []
        else: cur.append({"w": q[0].lstrip("*"), "k": q[0][0] == "*", "s": round(o + q[1], 3), "e": round(o + q[2], 3), "h": "", "d": 1})
    assert i == len(words), (i, len(words)); cards = sorted(cards + extra, key=lambda c: c[0]["s"]); json.dump([[{k: q[k] for k in "wksed" if k in q} for q in c] for c in cards], open("src/captions.json", "w"), separators=(",", ":"))
    for c in cards: print(f'{c[0]["s"]:6.2f}-{c[-1]["e"]:6.2f}', " ".join(f'{x["w"]}@{x["s"]:.2f}' for x in c), "/", " ".join(x["h"] for x in c))
