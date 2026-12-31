"""Align the romanised script 1:1 with ElevenLabs word timings -> src/captions.json.  python3 captions.py audio/words.json <tempo>
'|' ends a caption card, '*word' is a keyword (yellow). Times are divided by the tempo the voice was sped up by."""
import json, sys
ROMAN = """
Kal Bittu ka *exam hai... | aur *light chali gayi! | *Ghupp andhera. | Kitaab *gaayab, | pen *gaayab, | aur aadha *syllabus... | wo toh pehle se | *gaayab tha. |
Chalo, aisi *light banate hain, | jo bijli jaate hi, | *khud jal jaaye! | Ek *battery, | ek *LED, | aur ek *switch. | Ban gayi | *emergency light! | Bas ek *dikkat... | andhere mein, | switch *dhoondhega kaun? |
Toh humein chahiye | ek *chowkidaar, | jo *bijli par nazar rakhe. | Iska naam hai... | *relay! | Zara *andar jhaanko. | Ye hai *coil. | Bijli mili, | toh coil ban gayi *chumbak, | aur is *patti ko | *neeche kheench liya. | Bijli gayi, | chumbak *khatam, | aur *spring ne patti | wapas *upar phenk di. | *Tak! |
Ab *dimaag lagao. | *Coil ko jodo adapter se, | beech mein ek *switch, | test ke liye. | Aur battery wali *light ko, | *upar wale contact se. | *Hari LED jali, | matlab *bijli hai. | Patti *neeche, | light *band. | Bijli gayi, | patti *upar... | aur light *chaalu! |
Par *ruko... | ye *chingaari kaisi? | Band hote-hote, | coil *ulta jhatka maarti hai. | Kai guna *zyaada volt ka! | Toh coil ke saath lagao, | ek *diode, | *ulti disha mein. | Ab jhatka isi mein | *ghoomkar, *thanda. |
Aur *yaad rakhna, | sirf *sealed adapter ka | *9 *volt. | Seedhe *230 *volt? | *Kabhi *nahi! |
Ab aane do *power *cut! | Poore *mohalle mein andhera... | *Tak! | Aur Bittu ki *khidki | mein *ujaala! | Bas ab... | padhai na karne ka, | koi *bahaana nahi bacha. |
Ye circuit *khud banakar dekho, | *ElectroLab app mein. |
"""
R = float(sys.argv[2]); words = json.load(open(sys.argv[1])); words = words.get("words", words) if isinstance(words, dict) else words
words = [w for w in words if w.get("type", "word") == "word" and "[" not in w["text"] and "]" not in w["text"]]
cards, cur, i = [], [], 0
for tok in ROMAN.split():
    if tok == "|": cards.append(cur); cur = []; continue
    w = words[i]; i += 1; cur.append({"w": tok.lstrip("*"), "k": tok[0] == "*", "s": round(w["start"] / R, 3), "e": round(w["end"] / R, 3), "h": w["text"]})
assert i == len(words), (i, len(words))
json.dump([[{k: q[k] for k in "wkse"} for q in c] for c in cards], open("src/captions.json", "w"), separators=(",", ":"))
for c in cards: print(f'{c[0]["s"]:6.2f}-{c[-1]["e"]:6.2f} ', " ".join(x["w"] for x in c), "  ", " ".join(f'{x["s"]:.2f}' for x in c), " / ", " ".join(x["h"] for x in c))
