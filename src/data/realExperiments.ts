// ============================================================================
// ElectroLab Real-World Experiments & DIY Electronics Catalog
// High-engagement, real-life projects designed for hands-on STEM education
// Dual Language Support: English (Default) & Hindi
// ============================================================================

import { CircuitComponent, CircuitWire } from '../types/circuit';
import { Language } from '../services/i18nService';
import { billingService, SENSORS_PACK_ID, LOGIC_PACK_ID } from '../services/billingService';

export type RealExperimentCategory = 'all' | 'home' | 'festive' | 'security' | 'gadgets';

export interface RealPartItem {
  name: string;
  spec: string;
  qty: string;
  role: string;
}

export interface RealExperiment {
  id: string;
  name: string;
  nameHi: string;
  category: 'home' | 'festive' | 'security' | 'gadgets';
  badge: string;
  badgeHi: string;
  diyCost: string;
  diyCostHi: string;
  difficulty: 'Beginner' | 'Intermediate' | 'Advanced';
  isPro?: boolean;
  packId?: string;
  isBonus?: boolean;
  viralHook: string;
  viralHookHi: string;
  description: string;
  descriptionHi: string;
  howItWorks: string;
  howItWorksHi: string;
  componentsList: string[];
  componentsListHi: string[];
  realParts?: RealPartItem[];
  assemblySteps?: string[];
  assemblyStepsHi?: string[];
  safetyWarning?: string;
  safetyWarningHi?: string;
  environmentType?: 'day_night' | 'water_level' | 'laser_beam' | 'motor_load';
  targetComponentId?: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
}

export function canAccessRealExperiment(exp: RealExperiment): boolean {
  if (!exp.isPro) return true;
  if (exp.packId === SENSORS_PACK_ID) return billingService.hasSensorsPack();
  if (exp.packId === LOGIC_PACK_ID) return billingService.hasLogicPack();
  return billingService.isPro;
}

export function getExperimentBuildGuide(exp: RealExperiment, lang: Language) {
  const defaultParts: RealPartItem[] = exp.componentsList.map((raw) => {
    const qtyMatch = raw.match(/^(\d+x)\s+(.*)$/i);
    const qty = qtyMatch ? qtyMatch[1] : '1x';
    const label = qtyMatch ? qtyMatch[2] : raw;
    return {
      name: label,
      spec: label.includes('LDR')
        ? 'GL5528 (5–10kΩ @ 10 lux)'
        : label.includes('2N2222') || label.includes('BC547') || label.includes('Transistor')
        ? 'BC547B / 2N2222 NPN TO-92'
        : label.includes('Relay')
        ? '5V SPDT Sugar Cube Relay (SRD-05VDC-SL-C)'
        : label.includes('1N4007')
        ? '1N4007 1A 1000V Rectifier Diode'
        : label.includes('10k')
        ? '10kΩ 1/4W ±5% Carbon/Metal Film'
        : label.includes('330')
        ? '330Ω 1/4W ±5% Current Limiter'
        : label.includes('NE555')
        ? 'NE555P DIP-8 Timer IC'
        : label.includes('Buzzer')
        ? '5–12V Active Piezo Buzzer'
        : label.includes('9V')
        ? '9V PP3 Battery + Snap Clip'
        : label.includes('12V')
        ? '12V Regulated DC Supply'
        : 'Standard Breadboard Part',
      qty,
      role: label.includes('Resistor') || label.includes('Limiter')
        ? 'Current limiting / biasing'
        : label.includes('Transistor')
        ? 'Low-side electronic switch'
        : label.includes('Relay')
        ? 'Isolated load switching'
        : label.includes('LDR')
        ? 'Ambient light sensing'
        : label.includes('Diode')
        ? 'Inductive flyback protection'
        : 'Core circuit stage',
    };
  });

  const defaultStepsEn = [
    'Place power rails (+9V/+5V and GND) on a 400-point solderless breadboard with the battery disconnected.',
    'Seat active components (transistor, relay, or IC) firmly across the center trench; double-check pinout flat-face orientation.',
    'Insert resistors, diodes (observe silver cathode band), and indicator LEDs (long leg = anode +).',
    'Route jumper wires neatly along color-coded rails (Red = +, Black/Slate = GND, Blue/Amber = Signal).',
    'Inspect for stray leads or shorts before clipping the battery; test sensor trigger with a multimeter if needed.',
  ];
  const defaultStepsHi = [
    'बैटरी अलग रखकर 400-पॉइंट ब्रेडबोर्ड पर +9V/+5V और GND रेल सेट करें।',
    'ट्रांजिस्टर, रिले या IC को बीच के गैप पर मजबूती से लगाएँ और पिनआउट दिशा जांचें।',
    'रेसिस्टर, डायोड (सिल्वर बैंड = कैथोड) और LED (लंबी पिन = एनोड +) जोड़ें।',
    'जम्पर तार साफ-सुथरे रंग के अनुसार लगाएँ (लाल = +, काला = GND, नीला/पीला = सिग्नल)।',
    'बैटरी जोड़ने से पहले किसी भी शॉर्ट सर्किट की जाँच करें और टेस्टिंग शुरू करें।',
  ];

  const hasMainsRisk =
    exp.components.some((c) => c.type === 'relay') || exp.id === 'staircase-switch';
  const defaultSafetyEn = hasMainsRisk
    ? 'HIGH-VOLTAGE SAFETY: Always test on isolated 5V/9V DC first. NEVER connect breadboards or exposed jumper wires to 120V/230V AC mains. Any AC lamp must be wired inside a fuse-protected, insulated enclosure on the relay COM/NO output side ONLY — keep the low-voltage control side physically separated.'
    : 'LOW-VOLTAGE SAFETY: Keep experiments powered by a 5V–12V DC battery or current-limited supply. Avoid shorting battery terminals, check LED polarity before powering on, and disconnect power before rewiring.';
  const defaultSafetyHi = hasMainsRisk
    ? 'हाई-वोल्टेज सुरक्षा चेतावनी: पहले हमेशा 5V/9V DC पर टेस्ट करें। ब्रेडबोर्ड या खुले तारों को कभी भी 230V AC मेन्स से न जोड़ें। AC लोड केवल इंसुलेटेड बॉक्स और फ्यूज के साथ रिले के COM/NO आउटपुट पर जोड़ें।'
    : 'सुरक्षा चेतावनी: हमेशा 5V–12V DC बैटरी या करंट-लिमिटेड सप्लाई का उपयोग करें। बैटरी टर्मिनल शॉर्ट न करें और वायरिंग बदलने से पहले पावर हटा दें।';

  return {
    parts: exp.realParts ?? defaultParts,
    steps: lang === 'hi' ? (exp.assemblyStepsHi ?? defaultStepsHi) : (exp.assemblySteps ?? defaultStepsEn),
    safety: lang === 'hi' ? (exp.safetyWarningHi ?? defaultSafetyHi) : (exp.safetyWarning ?? defaultSafetyEn),
    hasMainsWarning: hasMainsRisk,
  };
}

export function getLocalizedExperiment(exp: RealExperiment, lang: Language) {
  return {
    ...exp,
    title: lang === 'hi' ? exp.nameHi : exp.name,
    badge: lang === 'hi' ? exp.badgeHi : exp.badge,
    cost: lang === 'hi' ? exp.diyCostHi : exp.diyCost,
    hook: lang === 'hi' ? exp.viralHookHi : exp.viralHook,
    desc: lang === 'hi' ? exp.descriptionHi : exp.description,
    how: lang === 'hi' ? exp.howItWorksHi : exp.howItWorks,
    components: lang === 'hi' ? exp.componentsListHi : exp.componentsList,
  };
}

export const REAL_EXPERIMENTS: RealExperiment[] = [
  // --------------------------------------------------------------------------
  // 1. Automatic Street Light / Night Lamp (LDR + Transistor)
  // --------------------------------------------------------------------------
  {
    id: 'auto-street-light',
    name: 'Automatic Street Light & Night Lamp',
    nameHi: 'अंधेरा होते ही लाइट अपने आप ऑन',
    category: 'home',
    badge: 'POPULAR #1',
    badgeHi: 'लोकप्रिय #1',
    diyCost: '$0.30',
    diyCostHi: '₹25',
    difficulty: 'Beginner',
    viralHook: 'How does a street light turn on automatically? Learn in 1 minute!',
    viralHookHi: 'स्ट्रीट लाइट अपने आप कैसे चालू हो जाती है? जानिए 1 मिनट में!',
    description:
      'Dark-activated automatic street light circuit using an LDR light sensor and an NPN transistor switch. When daylight fades, the light automatically turns ON!',
    descriptionHi:
      'LDR लाइट सेंसर और NPN ट्रांजिस्टर स्विच से बना ऑटोमैटिक स्ट्रीट लाइट सर्किट। जैसे ही अंधेरा होता है, लाइट अपने आप जल उठती है!',
    howItWorks:
      'In daylight, the LDR has very low resistance (100Ω), keeping base voltage below 0.7V so the transistor stays OFF. When darkness falls, LDR resistance surges to 100kΩ, raising base voltage and saturating the transistor to switch ON the lamp!',
    howItWorksHi:
      'दिन की रोशनी में LDR का रेजिस्टेंस कम (100Ω) रहता है, जिससे बेस वोल्टेज 0.7V से नीचे रहता है और ट्रांजिस्टर OFF रहता है। जैसे ही अंधेरा होता है, LDR का रेजिस्टेंस बढ़कर 100kΩ हो जाता है, बेस वोल्टेज बढ़ता है और ट्रांजिस्टर ON होकर बल्ब जला देता है।',
    componentsList: ['1x 9V Battery', '1x LDR (Photoresistor)', '1x 2N2222 NPN Transistor', '1x 10kΩ Resistor', '1x 330Ω Resistor', '1x Amber LED Lamp'],
    componentsListHi: ['1x 9V बैटरी', '1x LDR लाइट सेंसर', '1x 2N2222 NPN ट्रांजिस्टर', '1x 10kΩ रेसिस्टर', '1x 330Ω रेसिस्टर', '1x एम्बर LED लैंप'],
    environmentType: 'day_night',
    targetComponentId: 'ldr1',
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ldr1', type: 'ldr', x: -2, y: -3, rotation: 0, properties: { sliderValue: 0.1, label: 'LDR Light Sensor' } },
      { id: 'r_div', type: 'resistor', x: -2, y: 2, rotation: 90, properties: { resistance: 10000, label: '10kΩ Divider' } },
      { id: 'q1', type: 'transistor_npn', x: 3, y: 2, rotation: 0, properties: { label: '2N2222 Switch' } },
      { id: 'r_led', type: 'resistor', x: 3, y: -3, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led1', type: 'led', x: 7, y: -1, rotation: 90, properties: { color: 'amber', label: 'Street Lamp' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'ldr1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'ldr1:p2', toPinId: 'r_div:p1', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'r_div:p1', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'r_div:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w5', fromPinId: 'bat1:pos', toPinId: 'r_led:p1', color: '#ef4444', current: 0 },
      { id: 'w6', fromPinId: 'r_led:p2', toPinId: 'led1:anode', color: '#f59e0b', current: 0 },
      { id: 'w7', fromPinId: 'led1:cathode', toPinId: 'q1:c', color: '#f59e0b', current: 0 },
      { id: 'w8', fromPinId: 'q1:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w9', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 2. Water Tank Overflow Alarm (पानी की टंकी अलार्म)
  // --------------------------------------------------------------------------
  {
    id: 'water-tank-alarm',
    name: 'Water Tank Overflow Alarm & Buzzer',
    nameHi: 'पानी की टंकी भरते ही बजने वाला अलार्म',
    category: 'home',
    isPro: true,
    packId: SENSORS_PACK_ID,
    badge: 'MOST USEFUL',
    badgeHi: 'सबसे उपयोगी',
    diyCost: '$0.35',
    diyCostHi: '₹30',
    difficulty: 'Beginner',
    viralHook: 'Stop water overflow! Build this smart tank alarm circuit under $1.',
    viralHookHi: 'घर की टंकी का पानी बहना बंद करो! ₹30 में वाटर अलार्म सर्किट।',
    description:
      'Stops clean water wastage! When the water level reaches the top probe, the conductive water closes the circuit, triggering an NPN transistor to sound a loud acoustic buzzer.',
    descriptionHi:
      'पानी की बर्बादी रोकें! जैसे ही पानी ऊपर तक भरता है, इलेक्ट्रोड टच होकर NPN ट्रांजिस्टर को ट्रिगर करते हैं और लाउड बजर बजने लगता है।',
    howItWorks:
      'Two probe wires hang inside the water tank. When the water level rises to touch both probes, conductive water delivers base current to the NPN transistor, driving the loud buzzer and flashing the alert LED.',
    howItWorksHi:
      'टंकी के अंदर 2 तार (इलेक्ट्रोड) लगे होते हैं। जब पानी ऊपर तक भरता है, तो पानी से करंट पास होकर बेस तक पहुँचता है। NPN ट्रांजिस्टर स्विच ऑन हो जाता है और लाउड बजर + रेड अलर्ट LED चालू हो जाती है।',
    componentsList: ['1x 9V Battery', '1x Pushbutton (Water Probe)', '1x 2N2222 Transistor', '1x 1kΩ Resistor', '1x Piezo Buzzer', '1x Red LED', '1x 330Ω Resistor'],
    componentsListHi: ['1x 9V बैटरी', '1x वाटर प्रोब सेंसर', '1x 2N2222 ट्रांजिस्टर', '1x 1kΩ रेसिस्टर', '1x पीज़ो बजर', '1x रेड LED', '1x 330Ω रेसिस्टर'],
    realParts: [
      { name: 'BC547 / 2N2222 NPN', spec: 'TO-92, hFE 100–300, 45V', qty: '1x', role: 'Switches buzzer & alert LED' },
      { name: 'Active Piezo Buzzer', spec: '5–12V DC, ~85–108 dB', qty: '1x', role: 'Loud overflow alarm' },
      { name: 'Probe Wires', spec: 'Insulated copper / SS304 rods', qty: '2x', role: 'Water-level conductivity sensor' },
      { name: 'Base & Pull-Down Resistors', spec: '1kΩ + 10kΩ 1/4W ±5%', qty: '2x', role: 'Base limit & noise prevention' },
      { name: 'Red LED + Limiter', spec: '5mm Red LED + 330Ω 1/4W', qty: '1x ea', role: 'Visual tank-full alert' },
      { name: '9V Battery + Clip', spec: '6F22 / PP3 + snap connector', qty: '1x', role: 'Isolated DC power source' },
    ],
    assemblySteps: [
      'Insert BC547/2N2222 NPN across three breadboard rows; note Emitter, Base, Collector pinout.',
      'Wire 10kΩ pull-down resistor from Base to GND rail to prevent false triggers from damp air.',
      'Connect 1kΩ base resistor from the water probe input row to transistor Base.',
      'Place the piezo buzzer (+) and 330Ω + Red LED anode to +9V, tying both negative legs to Collector.',
      'Connect Emitter to GND rail, clip 9V battery, and dip both probe wires into a glass of tap water to verify.',
    ],
    assemblyStepsHi: [
      'BC547/2N2222 NPN को ब्रेडबोर्ड की 3 अलग-अलग पंक्तियों में लगाएँ और E-B-C पिनआउट जांचें।',
      'नमी से झूठे अलार्म को रोकने के लिए बेस से GND तक 10kΩ पुल-डाउन रेसिस्टर जोड़ें।',
      'वाटर प्रोब इनपुट से बेस तक 1kΩ बेस रेसिस्टर जोड़ें।',
      'बज़र (+) और 330Ω + रेड LED को +9V से तथा दोनों के नेगेटिव सिरे कलेक्टर से जोड़ें।',
      'एमिटर को GND से जोड़ें, बैटरी लगाएँ और दोनों प्रोब तारों को पानी के गिलास में डुबोकर टेस्ट करें।',
    ],
    safetyWarning:
      'CRITICAL WATER SAFETY: Only use an isolated 9V DC battery for water tank probes. NEVER run AC mains or non-isolated USB adapters into water. Use stainless steel probes (not bare copper long-term) to prevent corrosion.',
    safetyWarningHi:
      'पानी सुरक्षा चेतावनी: टंकी के प्रोब में केवल अलग 9V DC बैटरी का उपयोग करें। पानी में कभी भी AC मेन्स या नॉन-आइसोलेटेड चार्जर न डालें। जंग से बचने के लिए स्टेनलेस स्टील प्रोब लगाएँ।',
    environmentType: 'water_level',
    targetComponentId: 'probe_btn',
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'probe_btn', type: 'pushbutton', x: -2, y: -4, rotation: 0, properties: { closed: false, label: 'Water Probe Sensor' } },
      { id: 'r_base', type: 'resistor', x: 2, y: -4, rotation: 0, properties: { resistance: 1000, label: '1kΩ Base' } },
      { id: 'r_pull', type: 'resistor', x: 2, y: 0, rotation: 90, properties: { resistance: 10000, label: '10kΩ Pull-down' } },
      { id: 'q1', type: 'transistor_npn', x: 4, y: 0, rotation: 0, properties: { label: 'Buzzer Driver' } },
      { id: 'buzzer1', type: 'buzzer', x: -2, y: 2, rotation: 0, properties: { label: 'Overflow Siren' } },
      { id: 'r_led', type: 'resistor', x: 8, y: -2, rotation: 90, properties: { resistance: 330 } },
      { id: 'led_alert', type: 'led', x: 8, y: 2, rotation: 90, properties: { color: 'red', label: 'Tank Full LED' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'probe_btn:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'probe_btn:p2', toPinId: 'r_base:p1', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'r_base:p2', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'bat1:pos', toPinId: 'buzzer1:pos', color: '#ef4444', current: 0 },
      { id: 'w5', fromPinId: 'buzzer1:neg', toPinId: 'q1:c', color: '#f59e0b', current: 0 },
      { id: 'w6', fromPinId: 'bat1:pos', toPinId: 'r_led:p1', color: '#ef4444', current: 0 },
      { id: 'w7', fromPinId: 'r_led:p2', toPinId: 'led_alert:anode', color: '#ef4444', current: 0 },
      { id: 'w8', fromPinId: 'led_alert:cathode', toPinId: 'q1:c', color: '#f59e0b', current: 0 },
      { id: 'w9', fromPinId: 'q1:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w10', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'r_pull:p1', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w12', fromPinId: 'r_pull:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 3. Staircase 2-Way Light Wiring (सीढ़ियों की 2-वे वायरिंग)
  // --------------------------------------------------------------------------
  {
    id: 'staircase-switch',
    name: 'Staircase 2-Way Switch Wiring',
    nameHi: 'सीढ़ियों की 2-वे स्विच वायरिंग',
    category: 'home',
    badge: 'ELECTRICIAN SECRET',
    badgeHi: 'इलेक्ट्रीशियन सीक्रेट',
    diyCost: '$0.50',
    diyCostHi: '₹40',
    difficulty: 'Beginner',
    viralHook: 'Electricians charge $50 for this — learn 2-way wiring in 30 seconds!',
    viralHookHi: 'इलेक्ट्रीशियन इस वायरिंग का ₹500 लेते हैं — खुद सीखो 30 सेकंड में!',
    description:
      'Classic 2-Way staircase light circuit. Turn the light ON from downstairs, walk up the stairs, and turn it OFF from upstairs using dual SPDT switches.',
    descriptionHi:
      'सीढ़ियों की क्लासिक 2-वे वायरिंग। नीचे से स्विच ऑन करो तो लाइट ऑन, ऊपर जाके दूसरे स्विच से ऑफ!',
    howItWorks:
      'Two traveler wires connect between the two switches. When both switches connect to the same traveler line, current flows to illuminate the lamp. Flipping either switch breaks or restores the path from either floor.',
    howItWorksHi:
      'दो SPDT स्विचों के बीच 2 ट्रैवलर तार जुड़े होते हैं। जब दोनों स्विच एक ही लाइन पर कनेक्ट होते हैं, सर्किट पूरा हो जाता है और लाइट जल उठती है। किसी भी एक स्विच को फ्लिप करने पर पाथ टूट जाता है।',
    componentsList: ['1x 9V DC Power Supply', '2x Toggle Switches (SPST/SPDT Pair)', '1x 330Ω Resistor', '1x Bright Amber Lamp', '1x Ground'],
    componentsListHi: ['1x 9V DC सप्लाई', '2x टॉगल स्विच (2-वे पेयर)', '1x 330Ω रेसिस्टर', '1x एम्बर लैंप', '1x ग्राउंड'],
    components: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'sw_downstairs', type: 'switch', x: -4, y: -2, rotation: 0, properties: { closed: true, label: 'Downstairs Switch' } },
      { id: 'sw_upstairs', type: 'switch', x: 2, y: -2, rotation: 0, properties: { closed: true, label: 'Upstairs Switch' } },
      { id: 'r_lamp', type: 'resistor', x: 6, y: 0, rotation: 0, properties: { resistance: 330, label: 'Current Limiter' } },
      { id: 'lamp', type: 'led', x: 10, y: 0, rotation: 90, properties: { color: 'amber', label: 'Staircase Lamp' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw_downstairs:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'sw_downstairs:p2', toPinId: 'sw_upstairs:p1', color: '#f59e0b', current: 0 },
      { id: 'w3', fromPinId: 'sw_upstairs:p2', toPinId: 'r_lamp:p1', color: '#22c55e', current: 0 },
      { id: 'w4', fromPinId: 'r_lamp:p2', toPinId: 'lamp:anode', color: '#22c55e', current: 0 },
      { id: 'w5', fromPinId: 'lamp:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w6', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 4. Festive Running Chaser Lights (दिवाली की भागने वाली झालर)
  // --------------------------------------------------------------------------
  {
    id: 'diwali-chaser',
    name: 'Festive Running LED Chaser Light',
    nameHi: 'दिवाली की भागने वाली रनिंग LED झालर',
    category: 'festive',
    isPro: true,
    packId: LOGIC_PACK_ID,
    badge: 'FESTIVE SPECIAL',
    badgeHi: 'दिवाली स्पेशल',
    diyCost: '$0.40',
    diyCostHi: '₹35',
    difficulty: 'Intermediate',
    viralHook: 'Broken string lights? Build your own running LED chaser for festivals!',
    viralHookHi: 'दिवाली की झालर खराब हो गई? ऐसे बनती है असली रनिंग LED!',
    description:
      'Multi-color decorative festive light generator! Uses an NE555 timer generating rapid pulses to oscillate and illuminate LEDs in a dynamic visual sequence.',
    descriptionHi:
      'मल्टी-कलर सजावटी रनिंग लाइट जनरेटर! NE555 टाइमर की रैपिड पल्स से LEDs बारी-बारी से जलती हैं।',
    howItWorks:
      'The NE555 operates in astable multivibrator mode. The periodic charging and discharging of the timing capacitor produces continuous 0V-to-9V clock pulses that alternate between LED stages.',
    howItWorksHi:
      'NE555 टाइमर Astable मोड में ऑसिलेट करता है। कैपेसिटर की चार्जिंग-डिस्चार्जिंग साइकिल से आउटपुट पिन 3 पर निरंतर पल्स बनती है जिससे LEDs मिलकर शानदार रनिंग लाइट इफ़ेक्ट बनाते हैं।',
    componentsList: ['1x 9V Battery', '1x NE555 Timer IC', '1x 4.7kΩ Resistor', '1x 10kΩ Resistor', '1x 22µF Capacitor', '3x Color LEDs (Red, Amber, Green)'],
    componentsListHi: ['1x 9V बैटरी', '1x NE555 टाइमर IC', '1x 4.7kΩ रेसिस्टर', '1x 10kΩ रेसिस्टर', '1x 22µF कैपेसिटर', '3x कलर LEDs'],
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ic1', type: 'timer_555', x: 0, y: 0, rotation: 0, properties: { label: 'NE555 Pulse Generator' } },
      { id: 'r1', type: 'resistor', x: 6, y: -4, rotation: 90, properties: { resistance: 4700 } },
      { id: 'r2', type: 'resistor', x: 6, y: 0, rotation: 90, properties: { resistance: 10000 } },
      { id: 'c1', type: 'capacitor', x: 6, y: 4, rotation: 90, properties: { capacitance: 22e-6 } },
      { id: 'r_led1', type: 'resistor', x: -6, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_red', type: 'led', x: -2, y: -3, rotation: 0, properties: { color: 'red', label: 'Chaser Red' } },
      { id: 'r_led2', type: 'resistor', x: -6, y: 3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_green', type: 'led', x: -2, y: 3, rotation: 0, properties: { color: 'green', label: 'Chaser Green' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'ic1:vcc', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:pos', toPinId: 'ic1:rst', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'bat1:neg', toPinId: 'ic1:gnd', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'bat1:pos', toPinId: 'r1:p1', color: '#ef4444', current: 0 },
      { id: 'w5', fromPinId: 'r1:p2', toPinId: 'ic1:disch', color: '#38bdf8', current: 0 },
      { id: 'w6', fromPinId: 'ic1:disch', toPinId: 'r2:p1', color: '#38bdf8', current: 0 },
      { id: 'w7', fromPinId: 'r2:p2', toPinId: 'ic1:thres', color: '#38bdf8', current: 0 },
      { id: 'w8', fromPinId: 'ic1:thres', toPinId: 'ic1:trig', color: '#38bdf8', current: 0 },
      { id: 'w9', fromPinId: 'ic1:trig', toPinId: 'c1:pos', color: '#38bdf8', current: 0 },
      { id: 'w10', fromPinId: 'c1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'ic1:out', toPinId: 'r_led1:p1', color: '#22c55e', current: 0 },
      { id: 'w12', fromPinId: 'r_led1:p2', toPinId: 'led_red:anode', color: '#22c55e', current: 0 },
      { id: 'w13', fromPinId: 'led_red:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w14', fromPinId: 'bat1:pos', toPinId: 'led_green:anode', color: '#ef4444', current: 0 },
      { id: 'w15', fromPinId: 'led_green:cathode', toPinId: 'r_led2:p1', color: '#f59e0b', current: 0 },
      { id: 'w16', fromPinId: 'r_led2:p2', toPinId: 'ic1:out', color: '#f59e0b', current: 0 },
      { id: 'w17', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 5. Police Siren & Dual Strobe Beacon (पुलिस सायरन और फ्लैशर)
  // --------------------------------------------------------------------------
  {
    id: 'police-siren',
    name: 'Police Siren & Dual Strobe Flasher',
    nameHi: 'असली पुलिस सायरन और रेड-ब्लू फ्लैशर',
    category: 'festive',
    isPro: true,
    packId: LOGIC_PACK_ID,
    badge: 'EMERGENCY TECH',
    badgeHi: 'इमरजेंसी टेक',
    diyCost: '$0.35',
    diyCostHi: '₹30',
    difficulty: 'Intermediate',
    viralHook: 'DIY emergency police car strobe lights & acoustic siren!',
    viralHookHi: 'घर पर बनाएं असली पुलिस सायरन और फ्लैशर लाइट!',
    description:
      'Creates emergency vehicle red-blue alternating strobes with a simultaneous acoustic piezo siren pulse generator.',
    descriptionHi:
      'रेड-ब्लू बारी-बारी से बहुत तेज़ फ्लैश करने वाली LED स्ट्रोब और साथ में लाउड पुलिस सायरन जनरेटर!',
    howItWorks:
      'When the 555 output transitions HIGH, the red LED and buzzer pulse ON. When it transitions LOW, the blue LED sinks current and turns ON, generating an authentic patrol car effect.',
    howItWorksHi:
      'Astable 555 टाइमर जब हाई होता है, रेड LED और सायरन चालू होता है; जब लो होता है, ब्लू LED चालू होती है। यह तेज फ्लिक दोनों रंगों में असली पुलिस पेट्रोल कार जैसी लुक देता है।',
    componentsList: ['1x 9V Battery', '1x NE555 Timer IC', '1x Piezo Buzzer Siren', '1x Red LED', '1x Blue LED', '2x 330Ω Resistors', '1x 10µF Capacitor'],
    componentsListHi: ['1x 9V बैटरी', '1x NE555 टाइमर IC', '1x पीज़ो सायरन', '1x रेड LED', '1x ब्लू LED', '2x 330Ω रेसिस्टर', '1x 10µF कैपेसिटर'],
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ic1', type: 'timer_555', x: -1, y: 0, rotation: 0, properties: { label: 'Siren Strobe IC' } },
      { id: 'r1', type: 'resistor', x: 5, y: -4, rotation: 90, properties: { resistance: 3300 } },
      { id: 'r2', type: 'resistor', x: 5, y: 0, rotation: 90, properties: { resistance: 8200 } },
      { id: 'c1', type: 'capacitor', x: 5, y: 4, rotation: 90, properties: { capacitance: 10e-6 } },
      { id: 'r_red', type: 'resistor', x: -6, y: -4, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_red', type: 'led', x: -2, y: -4, rotation: 0, properties: { color: 'red', label: 'Police RED' } },
      { id: 'r_blue', type: 'resistor', x: -6, y: 4, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_blue', type: 'led', x: -2, y: 4, rotation: 0, properties: { color: 'blue', label: 'Police BLUE' } },
      { id: 'buzzer1', type: 'buzzer', x: 8, y: -2, rotation: 0, properties: { label: 'High Pitch Siren' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'ic1:vcc', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:pos', toPinId: 'ic1:rst', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'bat1:neg', toPinId: 'ic1:gnd', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'bat1:pos', toPinId: 'r1:p1', color: '#ef4444', current: 0 },
      { id: 'w5', fromPinId: 'r1:p2', toPinId: 'ic1:disch', color: '#38bdf8', current: 0 },
      { id: 'w6', fromPinId: 'ic1:disch', toPinId: 'r2:p1', color: '#38bdf8', current: 0 },
      { id: 'w7', fromPinId: 'r2:p2', toPinId: 'ic1:thres', color: '#38bdf8', current: 0 },
      { id: 'w8', fromPinId: 'ic1:thres', toPinId: 'ic1:trig', color: '#38bdf8', current: 0 },
      { id: 'w9', fromPinId: 'ic1:trig', toPinId: 'c1:pos', color: '#38bdf8', current: 0 },
      { id: 'w10', fromPinId: 'c1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'ic1:out', toPinId: 'r_red:p1', color: '#ef4444', current: 0 },
      { id: 'w12', fromPinId: 'r_red:p2', toPinId: 'led_red:anode', color: '#ef4444', current: 0 },
      { id: 'w13', fromPinId: 'led_red:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w14', fromPinId: 'bat1:pos', toPinId: 'led_blue:anode', color: '#3b82f6', current: 0 },
      { id: 'w15', fromPinId: 'led_blue:cathode', toPinId: 'r_blue:p1', color: '#3b82f6', current: 0 },
      { id: 'w16', fromPinId: 'r_blue:p2', toPinId: 'ic1:out', color: '#3b82f6', current: 0 },
      { id: 'w17', fromPinId: 'ic1:out', toPinId: 'buzzer1:pos', color: '#f59e0b', current: 0 },
      { id: 'w18', fromPinId: 'buzzer1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w19', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 6. Laser Tripwire Burglar Alarm (चोर पकड़ने वाला लेज़र अलार्म)
  // --------------------------------------------------------------------------
  {
    id: 'laser-burglar-alarm',
    name: 'Laser Tripwire Burglar Alarm (Self-Latching)',
    nameHi: 'चोर पकड़ने वाला लेज़र अलार्म (लैचिंग रिले)',
    category: 'security',
    isPro: true,
    packId: SENSORS_PACK_ID,
    badge: 'SPY GADGET',
    badgeHi: 'जासूस गैजेट',
    diyCost: '$0.60',
    diyCostHi: '₹50',
    difficulty: 'Advanced',
    viralHook: 'Build a laser tripwire alarm for your room that never shuts off!',
    viralHookHi: 'अपने कमरे में लगाओ चोर पकड़ने वाला सीक्रेट अलार्म!',
    description:
      'High-security perimeter defense. As soon as an intruder walks through and cuts the invisible laser beam, the electromechanical relay locks ON and screams continuously!',
    descriptionHi:
      'जैसे ही चोर लेज़र बीम को काटता है, रिले तुरंत ऑन होकर लॉक हो जाता है और लाउड अलार्म बजता रहता है!',
    howItWorks:
      'A laser shines onto the LDR. The moment an intruder interrupts the beam, the brief darkness triggers the relay coil. The relay Normally-Open (NO) contacts close, feeding power back into the coil in a self-latching feedback loop!',
    howItWorksHi:
      'लेज़र बीम LDR पर गिर रही होती है। जैसे ही चोर बीच में पैर रखता है, LDR पर छाया पड़ती है और रिले ट्रिगर होता है। रिले का नॉर्मली-ओपन कॉन्टैक्ट खुद की कॉइल को पॉवर देकर सर्किट को लॉक (Latch) कर देता है।',
    componentsList: ['1x 9V Battery', '1x Tactile Push Button (Disarm / Reset)', '1x SPDT 5V Relay', '1x LDR Sensor', '1x Piezo Buzzer', '1x Red Alarm LED'],
    componentsListHi: ['1x 9V बैटरी', '1x रीसेट बटन', '1x SPDT 5V रिले', '1x LDR सेंसर', '1x पीज़ो बजर', '1x रेड अलार्म LED'],
    realParts: [
      { name: '5V SPDT Sugar Cube Relay', spec: 'SRD-05VDC-SL-C (5-pin)', qty: '1x', role: 'Self-latching alarm lock' },
      { name: 'GL5528 LDR Photoresistor', spec: '5–10kΩ @ 10 lux, 1MΩ dark', qty: '1x', role: 'Detects laser beam break' },
      { name: 'BC547 / 2N2222 NPN', spec: 'TO-92 NPN transistor', qty: '1x', role: 'Amplifies LDR trigger to relay coil' },
      { name: '1N4007 Flyback Diode', spec: '1A 1000V rectifier diode', qty: '1x', role: 'Protects transistor from coil spike' },
      { name: '10kΩ & 330Ω Resistors', spec: '1/4W ±5% film resistors', qty: '2x', role: 'Sensor divider & LED limiter' },
      { name: 'Piezo Buzzer + Red LED', spec: '5–12V active buzzer + 5mm LED', qty: '1x ea', role: 'Continuous breach siren & beacon' },
    ],
    assemblySteps: [
      'Seat the 5V SPDT Sugar Cube Relay across the center trench (verify coil pins vs COM/NO/NC pins).',
      'Solder/insert the 1N4007 flyback diode directly across the relay coil (silver cathode band toward +V).',
      'Wire the latch loop: +V to relay COM, and relay NO back to Coil1 (through a Normally-Closed Reset switch).',
      'Connect trigger input (LDR + NPN stage or momentary pushbutton) between +V and Coil1, and Coil2 to GND.',
      'Attach piezo buzzer and 330Ω + Red LED to relay NO and GND. Trip once to verify it stays latched until reset.',
    ],
    assemblyStepsHi: [
      '5V SPDT शुगर क्यूब रिले को ब्रेडबोर्ड पर लगाएँ और Coil, COM, NO, NC पिन पहचानें।',
      'रिले कॉइल के पार 1N4007 फ्लाईबैक डायोड लगाएँ (सिल्वर बैंड +V की ओर रखें)।',
      'लैचिंग लूप बनाएँ: +V को COM से और NO को कॉइल1 से जोड़ें (बीच में रीसेट बटन रखें)।',
      'ट्रिगर इनपुट (LDR/ट्रांजिस्टर या पुशबटन) को +V और कॉइल1 के बीच तथा कॉइल2 को GND से जोड़ें।',
      'NO से बज़र और 330Ω + रेड LED जोड़कर टेस्ट करें — एक बार ट्रिगर होने पर अलार्म लॉक रहेगा।',
    ],
    safetyWarning:
      'LASER & RELAY SAFETY: Never shine a laser pointer toward anyone’s eyes (use a low-power <1mW Class 2 module). Keep the 5V/9V control breadboard isolated from AC mains; add a 1N4007 diode across the relay coil to prevent voltage spikes.',
    safetyWarningHi:
      'लेज़र और रिले सुरक्षा: लेज़र बीम कभी भी किसी की आँखों में न डालें (<1mW क्लास-2 लेज़र ही इस्तेमाल करें)। लो-वोल्टेज ब्रेडबोर्ड को AC मेन्स से हमेशा अलग रखें और रिले कॉइल पर 1N4007 डायोड अवश्य लगाएँ।',
    environmentType: 'laser_beam',
    targetComponentId: 'btn1',
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'btn1', type: 'pushbutton', x: -5, y: -4, rotation: 0, properties: { closed: false, label: 'Tripwire Trigger' } },
      { id: 'rly1', type: 'relay', x: 1, y: 0, rotation: 0, properties: { label: 'Latching SPDT Relay' } },
      { id: 'buzzer1', type: 'buzzer', x: 7, y: 2, rotation: 0, properties: { label: 'Intruder Alarm' } },
      { id: 'res1', type: 'resistor', x: 7, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 11, y: -3, rotation: 0, properties: { color: 'red', label: 'Breach Detected' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'btn1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'btn1:p2', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'rly1:coil2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'bat1:pos', toPinId: 'rly1:com', color: '#ef4444', current: 0 },
      { id: 'w5', fromPinId: 'rly1:no', toPinId: 'rly1:coil1', color: '#f59e0b', current: 0 },
      { id: 'w6', fromPinId: 'rly1:no', toPinId: 'buzzer1:pos', color: '#f59e0b', current: 0 },
      { id: 'w7', fromPinId: 'buzzer1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'rly1:no', toPinId: 'res1:p1', color: '#f59e0b', current: 0 },
      { id: 'w9', fromPinId: 'res1:p2', toPinId: 'led1:anode', color: '#f59e0b', current: 0 },
      { id: 'w10', fromPinId: 'led1:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 7. Firefly / Mood Breathing LED (रिलैक्सिंग ब्रीदिंग लाइट)
  // --------------------------------------------------------------------------
  {
    id: 'firefly-breathing-led',
    name: 'Firefly & Breathing Mood LED',
    nameHi: 'जुगनू जैसी रिलैक्सिंग ब्रीदिंग लाइट',
    category: 'festive',
    badge: 'AESTHETIC',
    badgeHi: 'एस्थेटिक',
    diyCost: '$0.20',
    diyCostHi: '₹15',
    difficulty: 'Beginner',
    viralHook: 'Analog capacitor magic: make an LED breathe like a living firefly!',
    viralHookHi: 'कैपेसिटर का असली जादू देखो: जुगनू जैसी ब्रीदिंग लाइट!',
    description:
      'Relaxing analog aesthetic circuit! Uses capacitor charge-storage (RC time constant) to gently fade an LED in and out like a real living firefly.',
    descriptionHi:
      'कैपेसिटर चार्ज-स्टोरेज से LED को धीरे-धीरे जलने और स्मूथली फेड होकर बुझने वाली जुगनू लाइट!',
    howItWorks:
      'Closing the switch rapidly charges the 100µF capacitor to 9V. When the switch opens, the capacitor discharges gradually through the LED and current-limiting resistor, resulting in a mesmerizing organic decay curve.',
    howItWorksHi:
      'स्विच ऑन होने पर 100µF कैपेसिटर बिजली स्टोर करता है। स्विच ऑफ करने पर कैपेसिटर स्टोर्ड चार्ज को धीरे-धीरे छोड़ता है जिससे LED तुरंत नहीं बुझती बल्कि बहुत स्मूथली फेड होती है।',
    componentsList: ['1x 9V Battery', '1x Toggle Switch', '1x 100µF Capacitor', '1x 1kΩ Resistor', '1x 330Ω Resistor', '1x Amber LED'],
    componentsListHi: ['1x 9V बैटरी', '1x टॉगल स्विच', '1x 100µF कैपेसिटर', '1x 1kΩ रेसिस्टर', '1x 330Ω रेसिस्टर', '1x एम्बर LED'],
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'sw1', type: 'switch', x: -3, y: -3, rotation: 0, properties: { closed: true, label: 'Charge Switch' } },
      { id: 'r_charge', type: 'resistor', x: 2, y: -3, rotation: 0, properties: { resistance: 1000 } },
      { id: 'c1', type: 'capacitor', x: 2, y: 2, rotation: 90, properties: { capacitance: 0.0001, label: '100µF Energy Store' } },
      { id: 'r_led', type: 'resistor', x: 6, y: -1, rotation: 90, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 6, y: 3, rotation: 90, properties: { color: 'amber', label: 'Firefly Glow' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'sw1:p2', toPinId: 'r_charge:p1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'r_charge:p2', toPinId: 'c1:pos', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'c1:pos', toPinId: 'r_led:p1', color: '#38bdf8', current: 0 },
      { id: 'w5', fromPinId: 'r_led:p2', toPinId: 'led1:anode', color: '#f59e0b', current: 0 },
      { id: 'w6', fromPinId: 'led1:cathode', toPinId: 'c1:neg', color: '#64748b', current: 0 },
      { id: 'w7', fromPinId: 'c1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 8. 12V Car to 5V USB Phone Charger (कार मोबाइल चार्जर)
  // --------------------------------------------------------------------------
  {
    id: 'car-mobile-charger',
    name: '12V Car Battery to 5V USB Fast Charger',
    nameHi: 'गाड़ी की 12V बैटरी से फोन चार्ज करने वाला 5V सर्किट',
    category: 'gadgets',
    isPro: true,
    packId: SENSORS_PACK_ID,
    badge: 'LIFE HACK',
    badgeHi: 'लाइफ हैक',
    diyCost: '$0.25',
    diyCostHi: '₹20',
    difficulty: 'Intermediate',
    viralHook: 'Emergency phone charging from a 12V motorcycle or car battery!',
    viralHookHi: 'इमरजेंसी में बाइक या कार की 12V बैटरी से फोन चार्ज कैसे करें?',
    description:
      'Step-down voltage regulation demonstrating how high voltage car lead-acid batteries are safely stepped down to 5.0V USB standard for mobile devices.',
    descriptionHi:
      'गाड़ी की 12V बैटरी से सुरक्षित 5.0V USB आउटपुट बनाकर स्मार्टफोन चार्ज करने वाला सर्किट!',
    howItWorks:
      'Car batteries supply 12V to 14.4V which would fry a phone. An input decoupling capacitor and voltage regulator stage stabilize the output to exactly 5.0V with clean ripple filtering.',
    howItWorksHi:
      'कार की बैटरी 12V से 14V तक देती है, जिससे फोन ब्लास्ट हो सकता है। कैपेसिटर फिल्टर और रेगुलेटर स्टेज से यह वोल्टेज ठीक 5.0V पर लॉक हो जाता है।',
    componentsList: ['1x 12V DC Battery', '1x 100µF Filter Capacitor', '1x 10kΩ Potentiometer (Calibrated Divider)', '1x 10µF Smoothing Capacitor', '1x 5V Green LED', '1x 330Ω Resistor'],
    componentsListHi: ['1x 12V बैटरी', '1x 100µF फिल्टर कैपेसिटर', '1x 10kΩ वोल्टेज रेगुलेटर', '1x 10µF स्मूथिंग कैपेसिटर', '1x 5V ग्रीन LED', '1x 330Ω रेसिस्टर'],
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 12.0, label: '12V Car Battery' } },
      { id: 'c_in', type: 'capacitor', x: -3, y: 2, rotation: 90, properties: { capacitance: 0.0001, label: 'Input Filter' } },
      { id: 'pot1', type: 'potentiometer', x: 1, y: -2, rotation: 0, properties: { resistance: 10000, sliderValue: 0.42, label: '5.0V Voltage Regulator' } },
      { id: 'c_out', type: 'capacitor', x: 5, y: 2, rotation: 90, properties: { capacitance: 10e-6, label: 'Ripple Filter' } },
      { id: 'r_usb', type: 'resistor', x: 9, y: -1, rotation: 90, properties: { resistance: 330 } },
      { id: 'led_usb', type: 'led', x: 9, y: 3, rotation: 90, properties: { color: 'green', label: '5V Phone Charging LED' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'pot1:a', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:pos', toPinId: 'c_in:pos', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'c_in:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'pot1:b', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w5', fromPinId: 'pot1:w', toPinId: 'c_out:pos', color: '#22c55e', current: 0 },
      { id: 'w6', fromPinId: 'c_out:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w7', fromPinId: 'pot1:w', toPinId: 'r_usb:p1', color: '#22c55e', current: 0 },
      { id: 'w8', fromPinId: 'r_usb:p2', toPinId: 'led_usb:anode', color: '#22c55e', current: 0 },
      { id: 'w9', fromPinId: 'led_usb:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w10', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // 9. Touch-Sensitive Magic Switch (उंगली छूते ही लाइट ऑन)
  // --------------------------------------------------------------------------
  {
    id: 'touch-switch',
    name: 'Touch-Sensitive Magic Light Switch',
    nameHi: 'उंगली छूते ही जलने वाला मैजिक स्विच',
    category: 'gadgets',
    isPro: true,
    packId: SENSORS_PACK_ID,
    badge: 'MAGIC TRICK',
    badgeHi: 'मैजिक ट्रिक',
    diyCost: '$0.25',
    diyCostHi: '₹20',
    difficulty: 'Beginner',
    viralHook: 'Light up an LED with zero buttons — just the touch of your finger!',
    viralHookHi: 'बिना बटन दबाए केवल उंगली छूने से लाइट चालू!',
    description:
      'Ultra-sensitive biometric touch circuit! Uses an NPN transistor amplifier to detect the nano-ampere electrostatic current flowing through your finger.',
    descriptionHi:
      'अल्ट्रा-सेंसिटिव टच सर्किट! NPN ट्रांजिस्टर एम्पलीफायर से उंगली के मामूली नैनो-एम्पियर करंट को पकड़कर लाइट ऑन करता है।',
    howItWorks:
      'When your skin bridges the two touch terminals, your body resistance (~50kΩ-100kΩ) injects a few micro-amperes into the base. The high-gain transistor amplifies this current by 200x to light the high-intensity LED!',
    howItWorksHi:
      'जब आप उंगली से दो तारों को छूते हैं, आपके शरीर का मामूली रेजिस्टेंस बैटरी से बेस में थोड़ा करंट भेजता है। ट्रांजिस्टर इस करंट को 200 गुना एम्पलीफाई करके तुरंत LED जला देता है!',
    componentsList: ['1x 9V Battery', '1x Pushbutton (Touch Terminals)', '1x 2N2222 High Gain Transistor', '1x 330Ω Resistor', '1x Bright Blue LED'],
    componentsListHi: ['1x 9V बैटरी', '1x टच टर्मिनल्स', '1x 2N2222 हाई-गेन ट्रांजिस्टर', '1x 330Ω रेसिस्टर', '1x ब्राइट ब्लू LED'],
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'touch_probe', type: 'pushbutton', x: -2, y: -3, rotation: 0, properties: { closed: false, label: 'Touch Finger Here' } },
      { id: 'q1', type: 'transistor_npn', x: 2, y: 1, rotation: 0, properties: { label: 'Nano-Amp Amplifier' } },
      { id: 'r_led', type: 'resistor', x: 6, y: -2, rotation: 90, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 6, y: 2, rotation: 90, properties: { color: 'blue', label: 'Magic Touch Glow' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'touch_probe:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'touch_probe:p2', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'bat1:pos', toPinId: 'r_led:p1', color: '#ef4444', current: 0 },
      { id: 'w4', fromPinId: 'r_led:p2', toPinId: 'led1:anode', color: '#3b82f6', current: 0 },
      { id: 'w5', fromPinId: 'led1:cathode', toPinId: 'q1:c', color: '#3b82f6', current: 0 },
      { id: 'w6', fromPinId: 'q1:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w7', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // BONUS 1 (Power & Sensors Pack): Auto Street Light Relay Controller
  // --------------------------------------------------------------------------
  {
    id: 'bonus-auto-street-light-relay',
    name: 'Auto Street Light Relay Controller',
    nameHi: 'ऑटो स्ट्रीट लाइट रिले कंट्रोलर (बोनस)',
    category: 'home',
    isPro: true,
    packId: SENSORS_PACK_ID,
    isBonus: true,
    badge: 'BONUS • RELAY',
    badgeHi: 'बोनस • रिले',
    diyCost: '$0.75',
    diyCostHi: '₹65',
    difficulty: 'Intermediate',
    viralHook: 'Upgrade your LDR night lamp with a real 5V SPDT relay to switch heavy lamps!',
    viralHookHi: 'LDR नाइट लैंप को असली 5V रिले से जोड़कर बड़ी लाइट कंट्रोल करें!',
    description:
      'Production-grade dusk-to-dawn controller combining a GL5528 LDR divider, BC547/2N2222 NPN driver, 1N4007 flyback protection diode, and a 5V SPDT Sugar Cube Relay.',
    descriptionHi:
      'GL5528 LDR डिवाइडर, BC547/2N2222 NPN ड्राइवर, 1N4007 फ्लाईबैक डायोड और 5V SPDT रिले के साथ असली स्ट्रीट लाइट कंट्रोलर।',
    howItWorks:
      'As ambient lux drops below ~250 lux, LDR resistance climbs sharply, pulling the NPN transistor base above 0.7V. The transistor sinks current through the relay coil, snapping COM→NO closed to illuminate the lamp while the 1N4007 diode suppresses coil flyback spikes.',
    howItWorksHi:
      'अंधेरा होने पर LDR का रेजिस्टेंस बढ़ता है, जिससे NPN ट्रांजिस्टर बेस वोल्टेज 0.7V पार करता है। रिले कॉइल एनर्जाइज़ होकर COM→NO संपर्क बंद कर देती है और लैंप जल उठता है।',
    componentsList: ['1x 9V Battery', '1x GL5528 LDR', '1x BC547/2N2222 NPN', '1x 5V SPDT Sugar Cube Relay', '1x 1N4007 Flyback Diode', '1x 10kΩ Resistor', '1x 330Ω Resistor', '1x Amber Lamp LED'],
    componentsListHi: ['1x 9V बैटरी', '1x GL5528 LDR', '1x BC547/2N2222 NPN', '1x 5V SPDT रिले', '1x 1N4007 फ्लाईबैक डायोड', '1x 10kΩ रेसिस्टर', '1x 330Ω रेसिस्टर', '1x एम्बर लैंप LED'],
    realParts: [
      { name: 'GL5528 LDR', spec: '5–10kΩ @ 10 lux, ~1MΩ dark', qty: '1x', role: 'Dusk/dawn light sensor' },
      { name: 'BC547 / 2N2222 NPN', spec: 'TO-92 NPN, 500mA–800mA Ic', qty: '1x', role: 'Relay coil low-side driver' },
      { name: '5V SPDT Sugar Cube Relay', spec: 'SRD-05VDC-SL-C (10A 250VAC contact)', qty: '1x', role: 'Galvanically isolated load switch' },
      { name: '1N4007 Flyback Diode', spec: '1A 1000V rectifier diode', qty: '1x', role: 'Clamps inductive back-EMF spikes' },
      { name: '10kΩ Pull-up Resistor', spec: '1/4W ±5% metal film (or 10kΩ pot)', qty: '1x', role: 'Sets darkness trigger threshold' },
      { name: '330Ω Resistor + Amber LED', spec: '1/4W ±5% + 5mm high-bright LED', qty: '1x ea', role: 'Safe low-voltage lamp test load' },
    ],
    assemblySteps: [
      'Place a 10kΩ pull-up resistor from +9V to a sensor node row, and connect the GL5528 LDR from that row to GND.',
      'Wire the sensor node to the Base of BC547/2N2222 NPN; tie Emitter directly to GND rail.',
      'Seat the 5V SPDT Sugar Cube Relay and wire Coil1 to +V, Coil2 to the transistor Collector.',
      'Place the 1N4007 flyback diode across the coil with the silver cathode band facing +V (reverse-biased).',
      'On the isolated contact side, feed +V to COM and connect NO → 330Ω → Amber LED → GND. Cover the LDR to hear the relay click ON!',
    ],
    assemblyStepsHi: [
      '+9V से एक सेंसर रो तक 10kΩ रेसिस्टर और उस रो से GND तक GL5528 LDR लगाएँ।',
      'सेंसर रो को BC547/2N2222 के बेस से और एमिटर को GND रेल से जोड़ें।',
      '5V SPDT शुगर क्यूब रिले की कॉइल1 को +V से और कॉइल2 को कलेक्टर से जोड़ें।',
      'कॉइल के पार 1N4007 डायोड लगाएँ (सिल्वर बैंड +V की तरफ रहे)।',
      'COM को +V से और NO को 330Ω + एम्बर LED से GND पर जोड़ें। LDR ढककर रिले का क्लिक सुनें!',
    ],
    safetyWarning:
      'AC MAINS ISOLATION WARNING: Never plug a breadboard into 120V/230V AC mains! Always validate the circuit with the low-voltage 5V/9V LED load first. If later controlling a real AC bulb, use a soldered PCB relay module with opto-isolation, a proper inline fuse, creepage slots, and a sealed insulated enclosure — keep low-voltage control wires completely separated from AC mains.',
    safetyWarningHi:
      'AC मेन्स आइसोलेशन चेतावनी: ब्रेडबोर्ड को कभी भी 230V AC से न जोड़ें! पहले हमेशा 5V/9V LED लोड पर टेस्ट करें। असली AC बल्ब के लिए केवल ऑप्टो-आइसोलेटेड PCB रिले मॉड्यूल, फ्यूज और इंसुलेटेड बॉक्स का उपयोग करें।',
    environmentType: 'day_night',
    targetComponentId: 'ldr1',
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 9.0, label: '9V Control Supply' } },
      { id: 'r_pull', type: 'resistor', x: -5, y: -3, rotation: 90, properties: { resistance: 10000, label: '10kΩ Pull-up' } },
      { id: 'ldr1', type: 'ldr', x: -5, y: 3, rotation: 90, properties: { sliderValue: 0.15, label: 'GL5528 LDR' } },
      { id: 'q1', type: 'transistor_npn', x: -1, y: 2, rotation: 0, properties: { label: 'BC547/2N2222' } },
      { id: 'd_fly', type: 'diode', x: 1, y: -3, rotation: 90, properties: { label: '1N4007 Flyback' } },
      { id: 'rly1', type: 'relay', x: 4, y: 0, rotation: 0, properties: { label: '5V SPDT Relay' } },
      { id: 'r_lamp', type: 'resistor', x: 9, y: -2, rotation: 90, properties: { resistance: 330, label: '330Ω Load' } },
      { id: 'led_lamp', type: 'led', x: 9, y: 3, rotation: 90, properties: { color: 'amber', label: 'Street Lamp Load' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'r_pull:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'r_pull:p2', toPinId: 'ldr1:p1', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'ldr1:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'r_pull:p2', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w5', fromPinId: 'q1:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w6', fromPinId: 'bat1:pos', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w7', fromPinId: 'rly1:coil2', toPinId: 'q1:c', color: '#f59e0b', current: 0 },
      { id: 'w8', fromPinId: 'd_fly:cathode', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w9', fromPinId: 'd_fly:anode', toPinId: 'rly1:coil2', color: '#f59e0b', current: 0 },
      { id: 'w10', fromPinId: 'bat1:pos', toPinId: 'rly1:com', color: '#ef4444', current: 0 },
      { id: 'w11', fromPinId: 'rly1:no', toPinId: 'r_lamp:p1', color: '#22c55e', current: 0 },
      { id: 'w12', fromPinId: 'r_lamp:p2', toPinId: 'led_lamp:anode', color: '#22c55e', current: 0 },
      { id: 'w13', fromPinId: 'led_lamp:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w14', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // BONUS 2 (Power & Sensors Pack): Dark-Activated Buzzer Alarm
  // --------------------------------------------------------------------------
  {
    id: 'bonus-dark-buzzer-alarm',
    name: 'Dark-Activated Buzzer Alarm',
    nameHi: 'अंधेरा होते ही बजने वाला बज़र अलार्म (बोनस)',
    category: 'security',
    isPro: true,
    packId: SENSORS_PACK_ID,
    isBonus: true,
    badge: 'BONUS • ALARM',
    badgeHi: 'बोनस • अलार्म',
    diyCost: '$0.40',
    diyCostHi: '₹35',
    difficulty: 'Beginner',
    viralHook: 'Lights cut out or someone blocks the sensor? Instant piezo siren!',
    viralHookHi: 'लाइट चली जाए या सेंसर पर छाया पड़े — तुरंत बजेगा लाउड अलार्म!',
    description:
      'Power-outage & shadow security monitor! Uses a GL5528 LDR in a pull-up voltage divider feeding a BC547/2N2222 transistor to trigger an audible piezo buzzer and warning LED whenever darkness strikes.',
    descriptionHi:
      'पावर कट और शैडो सिक्योरिटी मॉनिटर! अंधेरा होते ही GL5528 LDR और NPN ट्रांजिस्टर मिलकर लाउड बज़र और रेड अलर्ट LED चालू कर देते हैं।',
    howItWorks:
      'In bright room light, the GL5528 LDR conducts strongly (<1kΩ), holding the transistor base close to 0V so the buzzer stays silent. When the room goes dark, LDR resistance climbs toward 1MΩ, biasing the base above 0.7V so the NPN saturates and sounds the alarm.',
    howItWorksHi:
      'तेज रोशनी में LDR का रेजिस्टेंस कम रहता है, जिससे बेस 0V के पास रहता है और बज़र शांत रहता है। अंधेरे में रेजिस्टेंस बढ़ने से ट्रांजिस्टर ON होकर बज़र और अलर्ट LED बजा देता है।',
    componentsList: ['1x 9V Battery', '1x GL5528 LDR', '1x BC547/2N2222 NPN', '1x 10kΩ Resistor', '1x Piezo Buzzer', '1x 330Ω Resistor', '1x Red Alert LED'],
    componentsListHi: ['1x 9V बैटरी', '1x GL5528 LDR', '1x BC547/2N2222 NPN', '1x 10kΩ रेसिस्टर', '1x पीज़ो बज़र', '1x 330Ω रेसिस्टर', '1x रेड अलर्ट LED'],
    realParts: [
      { name: 'GL5528 LDR', spec: '5mm Photoresistor (5–10kΩ @ 10 lux)', qty: '1x', role: 'Detects light drop / shadow' },
      { name: 'BC547 / 2N2222 NPN', spec: 'TO-92 NPN switching transistor', qty: '1x', role: 'Drives buzzer & warning LED' },
      { name: '10kΩ Pull-up Resistor', spec: '1/4W ±5% (swap for 50kΩ pot to tune)', qty: '1x', role: 'Sensitivity threshold divider' },
      { name: 'Active Piezo Buzzer', spec: '5–12V DC continuous tone', qty: '1x', role: 'Loud darkness / blackout alert' },
      { name: 'Red LED + 330Ω', spec: '5mm diffused red + 1/4W resistor', qty: '1x ea', role: 'Visual alarm beacon' },
      { name: '9V Battery + Clip', spec: 'PP3 battery with snap lead', qty: '1x', role: 'Portable DC power supply' },
    ],
    assemblySteps: [
      'Connect 10kΩ resistor from +9V to a tie row, then connect GL5528 LDR from that row to GND.',
      'Insert BC547/2N2222 NPN transistor and bridge the divider tie row directly to Base (B).',
      'Connect Emitter (E) cleanly to the GND rail.',
      'Wire the active piezo buzzer (+) to +9V and (−) to Collector (C), plus 330Ω + Red LED in parallel.',
      'Clip in the 9V battery, shine your phone flashlight on the LDR (silent), then cup your hand over it to hear the siren!',
    ],
    assemblyStepsHi: [
      '+9V से एक रो तक 10kΩ रेसिस्टर और उस रो से GND तक GL5528 LDR जोड़ें।',
      'BC547/2N2222 ट्रांजिस्टर लगाकर डिवाइडर रो को बेस (B) से जोड़ें।',
      'एमिटर (E) को सीधे GND रेल से जोड़ें।',
      'पीज़ो बज़र (+) को +9V से, (−) को कलेक्टर (C) से तथा समानांतर में 330Ω + रेड LED जोड़ें।',
      '9V बैटरी लगाएँ, LDR पर टॉर्च मारकर शांत स्थिति जांचें और हाथ से ढककर अलार्म टेस्ट करें।',
    ],
    safetyWarning:
      'LOW-VOLTAGE & ACOUSTIC SAFETY: Power only with 5V–9V DC. Active piezo buzzers can exceed 90 dB up close — avoid holding it directly next to ears during testing.',
    safetyWarningHi:
      'सुरक्षा चेतावनी: केवल 5V–9V DC से चलाएँ। पीज़ो बज़र की आवाज़ तेज (90 dB+) हो सकती है — टेस्टिंग के समय कान के बहुत पास न रखें।',
    environmentType: 'day_night',
    targetComponentId: 'ldr1',
    components: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 9.0, label: '9V Battery' } },
      { id: 'r_pull', type: 'resistor', x: -4, y: -3, rotation: 90, properties: { resistance: 10000, label: '10kΩ Pull-up' } },
      { id: 'ldr1', type: 'ldr', x: -4, y: 3, rotation: 90, properties: { sliderValue: 0.12, label: 'GL5528 LDR' } },
      { id: 'q1', type: 'transistor_npn', x: 1, y: 1, rotation: 0, properties: { label: 'BC547/2N2222' } },
      { id: 'buzzer1', type: 'buzzer', x: 5, y: -3, rotation: 0, properties: { label: 'Darkness Siren' } },
      { id: 'r_led', type: 'resistor', x: 6, y: 2, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_alert', type: 'led', x: 9, y: 2, rotation: 90, properties: { color: 'red', label: 'Alarm LED' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'r_pull:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'r_pull:p2', toPinId: 'ldr1:p1', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'ldr1:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'r_pull:p2', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w5', fromPinId: 'q1:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w6', fromPinId: 'bat1:pos', toPinId: 'buzzer1:pos', color: '#ef4444', current: 0 },
      { id: 'w7', fromPinId: 'buzzer1:neg', toPinId: 'q1:c', color: '#f59e0b', current: 0 },
      { id: 'w8', fromPinId: 'bat1:pos', toPinId: 'r_led:p1', color: '#ef4444', current: 0 },
      { id: 'w9', fromPinId: 'r_led:p2', toPinId: 'led_alert:anode', color: '#ef4444', current: 0 },
      { id: 'w10', fromPinId: 'led_alert:cathode', toPinId: 'q1:c', color: '#f59e0b', current: 0 },
      { id: 'w11', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // BONUS 3 (Power & Sensors Pack): Relay Motor Latching Starter (DOL)
  // --------------------------------------------------------------------------
  {
    id: 'bonus-relay-motor-latching-starter',
    name: 'Relay Motor Latching Starter (DOL)',
    nameHi: 'रिले मोटर लैचिंग स्टार्टर / DOL (बोनस)',
    category: 'gadgets',
    isPro: true,
    packId: SENSORS_PACK_ID,
    isBonus: true,
    badge: 'BONUS • POWER',
    badgeHi: 'बोनस • पावर',
    diyCost: '$0.95',
    diyCostHi: '₹80',
    difficulty: 'Intermediate',
    viralHook: 'Learn how real factory Start/Stop motor starters hold themselves ON!',
    viralHookHi: 'फैक्ट्री की मोटरें एक बार Start दबाने पर लगातार कैसे चलती रहती हैं?',
    description:
      'Classic industrial Direct-On-Line (DOL) latching motor starter! Tap START once and the SPDT relay seals itself ON to spin the DC motor continuously until the STOP switch breaks the holding loop.',
    descriptionHi:
      'क्लासिक इंडस्ट्रियल DOL मोटर स्टार्टर! एक बार START दबाने पर रिले खुद को लॉक कर लेती है और मोटर लगातार घूमती रहती है जब तक STOP स्विच न दबाएँ।',
    howItWorks:
      'Pressing the momentary START button energizes the 5V SPDT relay coil. Its Normally-Open (NO) contact snaps closed, bridging power back to the coil in parallel with START (a seal-in latch). Opening the STOP switch de-energizes the coil, stopping the motor safely until START is pressed again — providing no-volt release protection!',
    howItWorksHi:
      'START बटन दबाते ही रिले कॉइल चालू हो जाती है और NO संपर्क बंद होकर खुद की कॉइल को बिजली देता रहता है (सील-इन लैच)। STOP स्विच खोलते ही कॉइल बंद हो जाती है और मोटर सुरक्षित रूप से रुक जाती है।',
    componentsList: ['1x 9V DC Supply', '1x STOP Switch (NC)', '1x START Pushbutton (NO)', '1x 5V SPDT Sugar Cube Relay', '1x 1N4007 Flyback Diode', '1x DC Motor', '1x 330Ω Resistor', '1x Green RUN LED'],
    componentsListHi: ['1x 9V DC सप्लाई', '1x STOP स्विच (NC)', '1x START पुशबटन (NO)', '1x 5V SPDT रिले', '1x 1N4007 फ्लाईबैक डायोड', '1x DC मोटर', '1x 330Ω रेसिस्टर', '1x ग्रीन RUN LED'],
    realParts: [
      { name: '5V SPDT Sugar Cube Relay', spec: 'SRD-05VDC-SL-C (or 12V coil)', qty: '1x', role: 'Seal-in holding contactor' },
      { name: '1N4007 Flyback Diode', spec: '1A 1000V rectifier diode', qty: '1x', role: 'Suppresses motor & coil spikes' },
      { name: 'Brushed DC Motor', spec: '3–9V hobby motor (≤500mA)', qty: '1x', role: 'Rotating mechanical load' },
      { name: 'START & STOP Switches', spec: '1x Momentary NO + 1x NC Toggle', qty: '2x', role: 'Safe latch start & emergency stop' },
      { name: 'Green LED + 330Ω', spec: '5mm green LED + 1/4W resistor', qty: '1x ea', role: 'Motor running indicator' },
      { name: '9V Battery / Regulated PSU', spec: '9V DC ≥500mA recommended', qty: '1x', role: 'Control & motor power source' },
    ],
    assemblySteps: [
      'Wire the STOP (Normally-Closed) switch in series with the +9V supply rail so cutting it kills both control and latch power.',
      'Connect the momentary START button between the STOP output and relay Coil1; tie Coil2 to GND.',
      'Add the 1N4007 flyback diode across Coil1 (cathode silver band) and Coil2 (anode).',
      'Create the self-latch: wire STOP output to relay COM, and loop relay NO back to Coil1.',
      'Connect the DC motor and 330Ω + Green RUN LED between relay NO and GND. Tap START to latch ON, then toggle STOP to release!',
    ],
    assemblyStepsHi: [
      'STOP स्विच को +9V सप्लाई के साथ सीरीज में लगाएँ ताकि इसे खोलते ही पूरा सिस्टम सुरक्षित रुक जाए।',
      'START पुशबटन को STOP आउटपुट और रिले कॉइल1 के बीच जोड़ें; कॉइल2 को GND से जोड़ें।',
      'कॉइल1 (सिल्वर बैंड कैथोड) और कॉइल2 (एनोड) के पार 1N4007 फ्लाईबैक डायोड लगाएँ।',
      'सेल्फ-लैच बनाएँ: STOP आउटपुट को COM से और NO को वापस कॉइल1 से जोड़ें।',
      'NO और GND के बीच DC मोटर व 330Ω + ग्रीन RUN LED जोड़ें। START दबाकर लैच टेस्ट करें।',
    ],
    safetyWarning:
      'INDUCTIVE LOAD & MAINS SAFETY: Keep the DC motor clear of loose hair/wires before latching. Real factory DOL starters control 230V/400V AC contactors — NEVER connect AC mains to a hobby breadboard or 5V sugar-cube relay exposed pins.',
    safetyWarningHi:
      'इंडक्टिव लोड और मेन्स सुरक्षा: मोटर चलाने से पहले घूमने वाले हिस्से खुले रखें। असली फैक्ट्री DOL स्टार्टर 230V/400V AC कॉन्टैक्टर का उपयोग करते हैं — ब्रेडबोर्ड पर कभी भी AC मेन्स न जोड़ें।',
    environmentType: 'motor_load',
    targetComponentId: 'btn_start',
    components: [
      { id: 'bat1', type: 'battery', x: -11, y: 0, rotation: 90, properties: { voltage: 9.0, label: '9V DC Supply' } },
      { id: 'sw_stop', type: 'switch', x: -7, y: -3, rotation: 0, properties: { closed: true, label: 'NC STOP' } },
      { id: 'btn_start', type: 'pushbutton', x: -2, y: -3, rotation: 0, properties: { closed: false, label: 'NO START' } },
      { id: 'd_fly', type: 'diode', x: 0, y: 3, rotation: 90, properties: { label: '1N4007 Flyback' } },
      { id: 'rly1', type: 'relay', x: 3, y: 0, rotation: 0, properties: { label: 'DOL Latch Relay' } },
      { id: 'motor1', type: 'dc_motor', x: 9, y: -2, rotation: 0, properties: { resistance: 12, label: 'DC Motor Load' } },
      { id: 'r_led', type: 'resistor', x: 8, y: 3, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_run', type: 'led', x: 12, y: 3, rotation: 90, properties: { color: 'green', label: 'RUN Indicator' } },
      { id: 'gnd1', type: 'ground', x: -11, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw_stop:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'sw_stop:p2', toPinId: 'btn_start:p1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'btn_start:p2', toPinId: 'rly1:coil1', color: '#f59e0b', current: 0 },
      { id: 'w4', fromPinId: 'rly1:coil2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w5', fromPinId: 'd_fly:cathode', toPinId: 'rly1:coil1', color: '#f59e0b', current: 0 },
      { id: 'w6', fromPinId: 'd_fly:anode', toPinId: 'rly1:coil2', color: '#64748b', current: 0 },
      { id: 'w7', fromPinId: 'sw_stop:p2', toPinId: 'rly1:com', color: '#ef4444', current: 0 },
      { id: 'w8', fromPinId: 'rly1:no', toPinId: 'rly1:coil1', color: '#22c55e', current: 0 },
      { id: 'w9', fromPinId: 'rly1:no', toPinId: 'motor1:pos', color: '#22c55e', current: 0 },
      { id: 'w10', fromPinId: 'motor1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'rly1:no', toPinId: 'r_led:p1', color: '#22c55e', current: 0 },
      { id: 'w12', fromPinId: 'r_led:p2', toPinId: 'led_run:anode', color: '#22c55e', current: 0 },
      { id: 'w13', fromPinId: 'led_run:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w14', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
];
