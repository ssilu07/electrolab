"""Align the romanised caption script 1:1 with ElevenLabs word timings -> src/captions.json
'|' ends a caption card, '*word' is a keyword (stays yellow)."""
import json, sys
ROMAN = """
Tanki phir se *overflow! | Aur neeche, | aunty ke sookhe *kapde, | dobara *geele. | Aaj iska *ilaaj banate hain, | sirf *tees *rupaye mein. |
Ek *battery, | ek *buzzer, | aur do *taar tanki ke andar. | Paani upar aaya, | dono taar jude, | aur baj gaya *alarm! | Par ye toh *baja *hi *nahi. |
Kyunki *paani, | taar jitna achha | *conductor nahi hai. | Isme se *current aata toh hai, | par *boond-boond. | Itne mein toh buzzer ki | *neend bhi nahi khulti. |
Toh beech mein lagao | *transistor. | Iski *teen *taangein hain. | Beech wali par | *zara sa current do, | aur ye *bade current ka | *darwaza khol deta hai. | Yaani paani sirf | *ishaara karta hai, | asli *taakat seedhe | *battery se aati hai. | Aur ab *suno! |
Par agar dono taar | aapas mein *chhoo gaye? | Saara current seedha | beech wali taang mein, | aur transistor... | *phusss! | Isliye raaste mein | ek *resistor, | ek *kilo *ohm. | Ab current utna hi jaayega, | jitna transistor *jhel sake. |
Phir raat ke *do *baje, | tanki *khaali, | aur alarm *chaalu! | Ye *bhoot nahi, | *nami hai. | Geeli hawa se, | *chupke se thoda current | andar aa gaya. | Toh *dus *kilo *ohm ka | ek aur *resistor, | beech wali taang se | battery ke *minus tak. | *Faaltu current, | yahin se *baahar. |
Kaan mein *headphone hain? | Toh ek laal *LED | bhi laga do, | apne *resistor ke saath. |
Aur yaad rakhna, | paani mein sirf | *9 *volt ki battery. | Ghar ki *bijli, | *kabhi *nahi. |
Ab dekho! | Paani *chadha, | taaron ko *chhua, | transistor *khula, | aur alarm *baja! | Motor *band. | Aunty *khush. | Ye circuit *khud banakar dekho, | *ElectroLab app mein. |
"""
words = [w for w in json.load(open(sys.argv[1]))["words"] if w["type"] == "word" and "[" not in w["text"] and "]" not in w["text"]]
cards, cur, i = [], [], 0
for tok in ROMAN.split():
    if tok == "|":
        cards.append(cur); cur = []; continue
    w = words[i]; i += 1
    cur.append({"w": tok.lstrip("*"), "k": tok[0] == "*", "s": w["start"], "e": w["end"], "h": w["text"]})
assert i == len(words), (i, len(words))
json.dump(cards, open("src/captions.json", "w"), ensure_ascii=False)
for c in cards: print(f'{c[0]["s"]:6.2f}-{c[-1]["e"]:6.2f} ', " ".join(x["w"] for x in c), " / ", " ".join(x["h"] for x in c))
