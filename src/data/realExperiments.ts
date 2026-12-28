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

/** A switch or slider shown in the live widget, driving one component of the circuit. */
export interface ExperimentControl {
  kind: 'toggle' | 'slider';
  targetId: string; // toggle sets `closed`, slider sets `sliderValue`
  label: string;
  labelHi: string;
  onLabel?: string;
  onLabelHi?: string;
  offLabel?: string;
  offLabelHi?: string;
  threshold?: number; // slider value at which onLabel applies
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
  controls?: ExperimentControl[];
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
    componentsList: ['1x 9V Battery', '1x LDR (Photoresistor)', '1x 2N2222 NPN Transistor', '1x 100kΩ Resistor', '1x 330Ω Resistor', '1x Amber LED Lamp'],
    componentsListHi: ['1x 9V बैटरी', '1x LDR लाइट सेंसर', '1x 2N2222 NPN ट्रांजिस्टर', '1x 100kΩ रेसिस्टर', '1x 330Ω रेसिस्टर', '1x एम्बर LED लैंप'],
    environmentType: 'day_night',
    targetComponentId: 'ldr1',
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ldr1', type: 'ldr', x: -2, y: 2, rotation: 90, properties: { sliderValue: 0.1, label: 'LDR Light Sensor' } },
      { id: 'r_div', type: 'resistor', x: -2, y: -3, rotation: 0, properties: { resistance: 100000, label: '100kΩ Divider' } },
      { id: 'q1', type: 'transistor_npn', x: 3, y: 2, rotation: 0, properties: { label: '2N2222 Switch' } },
      { id: 'r_led', type: 'resistor', x: 3, y: -3, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led1', type: 'led', x: 7, y: -1, rotation: 90, properties: { color: 'amber', label: 'Street Lamp' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'r_div:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'r_div:p2', toPinId: 'ldr1:p1', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'ldr1:p1', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'ldr1:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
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
      { id: 'bat1', type: 'battery', x: -13, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ic1', type: 'timer_555', x: 0, y: 0, rotation: 0, properties: { label: 'NE555 Pulse Generator' } },
      { id: 'r1', type: 'resistor', x: 6, y: -4, rotation: 90, properties: { resistance: 4700 } },
      { id: 'r2', type: 'resistor', x: 6, y: 0, rotation: 90, properties: { resistance: 10000 } },
      { id: 'c1', type: 'capacitor', x: 6, y: 4, rotation: 90, properties: { capacitance: 22e-6 } },
      { id: 'r_led1', type: 'resistor', x: -9, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_red', type: 'led', x: -5, y: -3, rotation: 0, properties: { color: 'red', label: 'Chaser Red' } },
      { id: 'r_led2', type: 'resistor', x: -9, y: 3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_green', type: 'led', x: -5, y: 3, rotation: 0, properties: { color: 'green', label: 'Chaser Green' } },
      { id: 'gnd1', type: 'ground', x: -13, y: 5, rotation: 0, properties: {} },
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
      { id: 'bat1', type: 'battery', x: -14, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ic1', type: 'timer_555', x: -1, y: 0, rotation: 0, properties: { label: 'Siren Strobe IC' } },
      { id: 'r1', type: 'resistor', x: 5, y: -4, rotation: 90, properties: { resistance: 3300 } },
      { id: 'r2', type: 'resistor', x: 5, y: 0, rotation: 90, properties: { resistance: 8200 } },
      { id: 'c1', type: 'capacitor', x: 5, y: 4, rotation: 90, properties: { capacitance: 10e-6 } },
      { id: 'r_red', type: 'resistor', x: -10, y: -4, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_red', type: 'led', x: -6, y: -4, rotation: 0, properties: { color: 'red', label: 'Police RED' } },
      { id: 'r_blue', type: 'resistor', x: -10, y: 4, rotation: 0, properties: { resistance: 330 } },
      { id: 'led_blue', type: 'led', x: -6, y: 4, rotation: 0, properties: { color: 'blue', label: 'Police BLUE' } },
      { id: 'buzzer1', type: 'buzzer', x: 8, y: -2, rotation: 0, properties: { label: 'High Pitch Siren' } },
      { id: 'gnd1', type: 'ground', x: -14, y: 5, rotation: 0, properties: {} },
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
  // --------------------------------------------------------------------------
  // Power-Cut Emergency Light (relay NC changeover)
  // --------------------------------------------------------------------------
  {
    id: 'emergency-light',
    name: 'Power-Cut Emergency Light',
    nameHi: 'बिजली जाते ही जलने वाली इमरजेंसी लाइट',
    category: 'home',
    badge: 'NEW',
    badgeHi: 'नया',
    diyCost: '$1.50',
    diyCostHi: '₹120',
    difficulty: 'Beginner',
    viralHook: 'The power goes out and a light turns on by itself. How does it know?',
    viralHookHi: 'बिजली गई और लाइट अपने आप जल गई! उसे पता कैसे चला?',
    description:
      'A relay keeps watch on the mains adapter. While power is present the backup lamp stays off; the moment it fails, the relay lets go and connects the backup battery to the emergency lamp.',
    descriptionHi:
      'रिले मेन्स एडाप्टर पर नज़र रखती है। बिजली रहने तक बैकअप लैंप बंद रहता है; बिजली जाते ही रिले छूट जाती है और बैकअप बैटरी को इमरजेंसी लैंप से जोड़ देती है।',
    howItWorks:
      'The adapter feeds the relay coil, which pulls the contact away from NC (Normally Closed), so the emergency lamp is off. When the adapter loses power the coil releases, a spring returns the contact to NC, and the backup battery lights the lamp. No sensor or chip is needed.',
    howItWorksHi:
      'एडाप्टर रिले की कॉइल को चलाता है, जो संपर्क को NC (Normally Closed) से दूर खींचे रखती है, इसलिए इमरजेंसी लैंप बंद रहता है। बिजली जाते ही कॉइल छूटती है, स्प्रिंग संपर्क को वापस NC पर ले आती है और बैकअप बैटरी लैंप जला देती है। किसी सेंसर या चिप की ज़रूरत नहीं।',
    componentsList: ['1x 9V DC Adapter (Mains side)', '1x 9V Backup Battery', '1x Switch (Power Cut)', '1x 9V SPDT Relay', '1x 1N4007 Flyback Diode', '2x 330Ω Resistor', '1x Green LED', '1x Yellow LED'],
    componentsListHi: ['1x 9V DC एडाप्टर (मेन्स)', '1x 9V बैकअप बैटरी', '1x स्विच (बिजली कट)', '1x 9V SPDT रिले', '1x 1N4007 फ्लाईबैक डायोड', '2x 330Ω रेसिस्टर', '1x ग्रीन LED', '1x येलो LED'],
    realParts: [
      { name: '9V DC Adapter', spec: 'Sealed, isolated, ≥200mA', qty: '1x', role: 'Stands for mains power' },
      { name: '9V Backup Battery', spec: '9V PP3 + snap clip', qty: '1x', role: 'Runs the emergency lamp' },
      { name: 'SPDT Relay', spec: '9V DC coil (SRD-09VDC-SL-C)', qty: '1x', role: 'Detects the power cut' },
      { name: '1N4007 Diode', spec: '1A 1000V', qty: '1x', role: 'Absorbs the coil voltage spike' },
      { name: 'LEDs + 330Ω Resistors', spec: '5mm green and yellow, 1/4W', qty: '2x ea', role: 'Mains indicator & emergency lamp' },
      { name: 'Toggle Switch', spec: 'SPST', qty: '1x', role: 'Simulates the power cut' },
    ],
    assemblySteps: [
      'Join the adapter (-) and backup battery (-) to the same GND rail.',
      'Wire adapter (+) through the switch to relay Coil1, and Coil2 to GND. Add the 1N4007 across the coil, silver band towards Coil1.',
      'Add the mains indicator: switch output -> 330Ω -> green LED -> GND.',
      'Wire backup battery (+) to relay COM, then relay NC -> 330Ω -> yellow LED -> GND. Leave NO empty.',
      'Turn the switch on: green is lit, yellow is off. Turn it off: you should hear a click and yellow lights up.',
    ],
    assemblyStepsHi: [
      'एडाप्टर (-) और बैकअप बैटरी (-) को एक ही GND रेल से जोड़ें।',
      'एडाप्टर (+) को स्विच से होते हुए रिले कॉइल1 से और कॉइल2 को GND से जोड़ें। कॉइल के पार 1N4007 लगाएँ, सिल्वर बैंड कॉइल1 की तरफ।',
      'मेन्स इंडिकेटर जोड़ें: स्विच आउटपुट -> 330Ω -> ग्रीन LED -> GND।',
      'बैकअप बैटरी (+) को रिले COM से, फिर रिले NC -> 330Ω -> येलो LED -> GND जोड़ें। NO खाली रहने दें।',
      'स्विच ON करें: ग्रीन जलेगी, येलो बंद। स्विच OFF करें: क्लिक की आवाज़ आएगी और येलो जल उठेगी।',
    ],
    safetyWarning:
      'MAINS SAFETY: Use only the low-voltage DC output of a sealed adapter as the "mains" side. Never connect 120V/230V AC to a breadboard or to the relay coil.',
    safetyWarningHi:
      'मेन्स सुरक्षा: "मेन्स" की जगह केवल सीलबंद एडाप्टर का लो-वोल्टेज DC आउटपुट इस्तेमाल करें। ब्रेडबोर्ड या रिले कॉइल पर कभी भी 230V AC न जोड़ें।',
    controls: [
      { kind: 'toggle', targetId: 'sw_mains', label: 'Mains power', labelHi: 'घर की बिजली', onLabel: 'ON', onLabelHi: 'चालू', offLabel: 'POWER CUT', offLabelHi: 'बिजली गई' },
    ],
    targetComponentId: 'sw_mains',
    components: [
      { id: 'bat_mains', type: 'battery', x: -11, y: -2, rotation: 90, properties: { voltage: 9.0, label: 'Mains Adapter' } },
      { id: 'sw_mains', type: 'switch', x: -7, y: -6, rotation: 0, properties: { closed: true, label: 'Mains Power' } },
      { id: 'r_main', type: 'resistor', x: 0, y: -6, rotation: 0, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_mains', type: 'led', x: 6, y: -6, rotation: 0, properties: { color: 'green', label: 'Mains OK' } },
      { id: 'd_fly', type: 'diode', x: -4, y: 0, rotation: 270, properties: { label: '1N4007 Flyback' } },
      { id: 'rly1', type: 'relay', x: 1, y: 0, rotation: 0, properties: { label: 'Changeover Relay' } },
      { id: 'r_em', type: 'resistor', x: 7, y: -1, rotation: 0, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_em', type: 'led', x: 11, y: 1, rotation: 90, properties: { color: 'yellow', label: 'Emergency Lamp' } },
      { id: 'bat_backup', type: 'battery', x: -1, y: 5, rotation: 0, properties: { voltage: 9.0, label: 'Backup Battery' } },
      { id: 'gnd1', type: 'ground', x: -11, y: 7, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat_mains:pos', toPinId: 'sw_mains:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'sw_mains:p2', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'rly1:coil2', toPinId: 'bat_mains:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'd_fly:cathode', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w5', fromPinId: 'd_fly:anode', toPinId: 'rly1:coil2', color: '#64748b', current: 0 },
      { id: 'w6', fromPinId: 'sw_mains:p2', toPinId: 'r_main:p1', color: '#ef4444', current: 0 },
      { id: 'w7', fromPinId: 'r_main:p2', toPinId: 'led_mains:anode', color: '#22c55e', current: 0 },
      { id: 'w8', fromPinId: 'led_mains:cathode', toPinId: 'bat_mains:neg', color: '#64748b', current: 0 },
      { id: 'w9', fromPinId: 'bat_backup:pos', toPinId: 'rly1:com', color: '#f59e0b', current: 0 },
      { id: 'w10', fromPinId: 'rly1:nc', toPinId: 'r_em:p1', color: '#f59e0b', current: 0 },
      { id: 'w11', fromPinId: 'r_em:p2', toPinId: 'led_em:anode', color: '#f59e0b', current: 0 },
      { id: 'w12', fromPinId: 'led_em:cathode', toPinId: 'bat_backup:neg', color: '#64748b', current: 0 },
      { id: 'w13', fromPinId: 'bat_backup:neg', toPinId: 'bat_mains:neg', color: '#64748b', current: 0 },
      { id: 'w14', fromPinId: 'bat_mains:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // Home Fuse / MCB: overload and short circuit
  // --------------------------------------------------------------------------
  {
    id: 'home-fuse-overload',
    name: 'Home Fuse & Overload Protection',
    nameHi: 'घर का फ्यूज: ओवरलोड से सुरक्षा',
    category: 'home',
    badge: 'NEW',
    badgeHi: 'नया',
    diyCost: '$0.80',
    diyCostHi: '₹60',
    difficulty: 'Beginner',
    viralHook: 'Fan and heater together and the fuse blows. Which one is to blame?',
    viralHookHi: 'पंखा और हीटर साथ चलाए और फ्यूज उड़ गया! गलती किसकी?',
    description:
      'A mini house on one 0.5A fuse: a lamp, a fan and a heater. Each is safe alone, but the fan and heater together draw too much current and the fuse cuts the power to protect the wiring.',
    descriptionHi:
      '0.5A के एक फ्यूज पर छोटा सा घर: लैंप, पंखा और हीटर। अकेले-अकेले सब सुरक्षित हैं, पर पंखा और हीटर साथ चलाने पर करंट सीमा से ज़्यादा हो जाता है और फ्यूज बिजली काटकर तारों को बचा लेता है।',
    howItWorks:
      'Appliances at home are wired in parallel, so their currents add up in the main wire. Lamp 0.02A + fan 0.22A + heater 0.41A is about 0.65A, above the 0.5A rating, so the thin fuse wire melts. A short circuit has almost no resistance, so current shoots up and the fuse blows instantly. An MCB does the same job but can be reset.',
    howItWorksHi:
      'घर के उपकरण पैरेलल में जुड़े होते हैं, इसलिए मुख्य तार में सबका करंट जुड़ जाता है। लैंप 0.02A + पंखा 0.22A + हीटर 0.41A मिलकर लगभग 0.65A, जो 0.5A की सीमा से ज़्यादा है, इसलिए फ्यूज का पतला तार पिघल जाता है। शॉर्ट सर्किट में रेसिस्टेंस लगभग शून्य होता है, करंट बहुत बढ़ जाता है और फ्यूज तुरंत उड़ता है। MCB यही काम करता है, पर उसे दोबारा चालू किया जा सकता है।',
    componentsList: ['1x 9V DC Supply', '1x 0.5A Fuse', '1x 330Ω Resistor', '1x Yellow LED Lamp', '1x DC Motor (Fan)', '1x 22Ω 5W Resistor (Heater)', '3x Switch'],
    componentsListHi: ['1x 9V DC सप्लाई', '1x 0.5A फ्यूज', '1x 330Ω रेसिस्टर', '1x येलो LED लैंप', '1x DC मोटर (पंखा)', '1x 22Ω 5W रेसिस्टर (हीटर)', '3x स्विच'],
    realParts: [
      { name: '9V DC Adapter', spec: 'Current-limited, 1A', qty: '1x', role: 'Main supply' },
      { name: 'Glass Fuse + Holder', spec: '0.5A fast-blow, 5x20mm', qty: '1x', role: 'Cuts power on overload' },
      { name: 'DC Motor', spec: 'Small 9V motor, about 0.2A', qty: '1x', role: 'Fan load' },
      { name: '22Ω Power Resistor', spec: '5W cement (gets hot)', qty: '1x', role: 'Heater load' },
      { name: 'Yellow LED + 330Ω', spec: '5mm + 1/4W', qty: '1x ea', role: 'Lamp load & power indicator' },
      { name: 'Toggle Switches', spec: 'SPST', qty: '2x', role: 'Fan and heater switches' },
    ],
    assemblySteps: [
      'Wire supply (+) to one end of the fuse holder. Everything else connects after the fuse.',
      'Connect the lamp: fuse output -> 330Ω -> LED -> GND.',
      'Connect the fan: fuse output -> switch -> motor -> GND.',
      'Connect the heater: fuse output -> switch -> 22Ω 5W resistor -> GND. Do not touch it, it gets hot.',
      'Run the fan alone, then the heater alone, then both. Do the short-circuit test only in this simulator, never on a real supply.',
    ],
    assemblyStepsHi: [
      'सप्लाई (+) को फ्यूज होल्डर के एक सिरे से जोड़ें। बाकी सब कुछ फ्यूज के बाद जुड़ेगा।',
      'लैंप जोड़ें: फ्यूज आउटपुट -> 330Ω -> LED -> GND।',
      'पंखा जोड़ें: फ्यूज आउटपुट -> स्विच -> मोटर -> GND।',
      'हीटर जोड़ें: फ्यूज आउटपुट -> स्विच -> 22Ω 5W रेसिस्टर -> GND। इसे छुएँ नहीं, यह गर्म होता है।',
      'पहले पंखा अकेला, फिर हीटर अकेला, फिर दोनों चलाएँ। शॉर्ट सर्किट टेस्ट केवल इस सिम्युलेटर में करें, असली सप्लाई पर कभी नहीं।',
    ],
    safetyWarning:
      'FIRE SAFETY: Never replace a blown fuse with a thicker wire or foil; the house wiring then overheats instead. Find and remove the fault first. Never short a real battery or supply, and leave home mains repairs to an electrician.',
    safetyWarningHi:
      'आग से सुरक्षा: उड़े हुए फ्यूज की जगह कभी मोटा तार या फॉइल न लगाएँ, वरना फ्यूज की जगह घर की वायरिंग गर्म होगी। पहले खराबी ढूँढकर हटाएँ। असली बैटरी या सप्लाई को कभी शॉर्ट न करें, और घर की बिजली का काम इलेक्ट्रीशियन से ही कराएँ।',
    controls: [
      { kind: 'toggle', targetId: 'sw_fan', label: 'Fan (0.22A)', labelHi: 'पंखा (0.22A)' },
      { kind: 'toggle', targetId: 'sw_heater', label: 'Heater (0.41A)', labelHi: 'हीटर (0.41A)' },
      { kind: 'toggle', targetId: 'sw_short', label: 'Short circuit!', labelHi: 'शॉर्ट सर्किट!' },
    ],
    targetComponentId: 'fuse1',
    components: [
      { id: 'bat1', type: 'battery', x: -11, y: 0, rotation: 90, properties: { voltage: 9.0, label: 'Main Supply' } },
      { id: 'fuse1', type: 'fuse', x: -6, y: -6, rotation: 0, properties: { resistance: 0.05, maxCurrent: 0.5, label: '0.5A Main Fuse' } },
      { id: 'r_lamp', type: 'resistor', x: -2, y: -2, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_lamp', type: 'led', x: -2, y: 3, rotation: 90, properties: { color: 'yellow', label: 'Room Lamp' } },
      { id: 'sw_fan', type: 'switch', x: 3, y: -3, rotation: 90, properties: { closed: false, label: 'Fan Switch' } },
      { id: 'motor_fan', type: 'dc_motor', x: 3, y: 2, rotation: 90, properties: { resistance: 40, label: 'Fan' } },
      { id: 'sw_heater', type: 'switch', x: 8, y: -3, rotation: 90, properties: { closed: false, label: 'Heater Switch' } },
      { id: 'r_heater', type: 'resistor', x: 8, y: 2, rotation: 90, properties: { resistance: 22, ratedPower: 5, label: '22Ω Heater' } },
      { id: 'sw_short', type: 'switch', x: 12, y: 0, rotation: 90, properties: { closed: false, label: 'Short Circuit Fault' } },
      { id: 'gnd1', type: 'ground', x: -11, y: 7, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'fuse1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'fuse1:p2', toPinId: 'r_lamp:p1', color: '#f59e0b', current: 0 },
      { id: 'w3', fromPinId: 'r_lamp:p2', toPinId: 'led_lamp:anode', color: '#f59e0b', current: 0 },
      { id: 'w4', fromPinId: 'led_lamp:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w5', fromPinId: 'fuse1:p2', toPinId: 'sw_fan:p1', color: '#38bdf8', current: 0 },
      { id: 'w6', fromPinId: 'sw_fan:p2', toPinId: 'motor_fan:pos', color: '#38bdf8', current: 0 },
      { id: 'w7', fromPinId: 'motor_fan:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'fuse1:p2', toPinId: 'sw_heater:p1', color: '#f97316', current: 0 },
      { id: 'w9', fromPinId: 'sw_heater:p2', toPinId: 'r_heater:p1', color: '#f97316', current: 0 },
      { id: 'w10', fromPinId: 'r_heater:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'fuse1:p2', toPinId: 'sw_short:p1', color: '#ef4444', current: 0 },
      { id: 'w12', fromPinId: 'sw_short:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w13', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // Inside a Mobile Charger: bridge rectifier + smoothing capacitor
  // --------------------------------------------------------------------------
  {
    id: 'inside-mobile-charger',
    name: 'Inside a Mobile Charger (AC to DC)',
    nameHi: 'मोबाइल चार्जर के अंदर: AC से DC',
    category: 'gadgets',
    isPro: true,
    badge: 'NEW',
    badgeHi: 'नया',
    diyCost: '$0.90',
    diyCostHi: '₹70',
    difficulty: 'Intermediate',
    viralHook: 'The wall socket gives AC but your phone needs DC. Where does it change?',
    viralHookHi: 'दीवार से AC आती है पर फोन को DC चाहिए। बीच में बदलता कौन है?',
    description:
      'Watch AC become DC in slow motion! Four diodes flip the negative half of the wave, and a capacitor fills the gaps to give a steady supply of about 5V. Switch the capacitor off and the LED starts flickering.',
    descriptionHi:
      'AC को DC बनते हुए स्लो मोशन में देखें! चार डायोड लहर के उल्टे हिस्से को सीधा करते हैं और कैपेसिटर बीच के गड्ढे भरकर लगभग 5V की स्थिर सप्लाई देता है। कैपेसिटर हटाते ही LED टिमटिमाने लगती है।',
    howItWorks:
      'Whichever way the AC pushes, two of the four diodes conduct, so current always leaves the bridge in the same direction. The capacitor charges at each peak and feeds the load between peaks. Real mains is 50Hz, too fast to see, so here it runs at 2Hz with a proportionally larger capacitor. A real charger also has a high-speed transformer stage and a regulator chip that holds exactly 5V.',
    howItWorksHi:
      'AC किसी भी दिशा में धक्का दे, चार में से दो डायोड चालू रहते हैं, इसलिए ब्रिज से करंट हमेशा एक ही दिशा में निकलता है। कैपेसिटर हर पीक पर चार्ज होता है और पीक के बीच लोड को करंट देता है। असली बिजली 50Hz की होती है जो आँख से नहीं दिखती, इसलिए यहाँ 2Hz और उसी अनुपात में बड़ा कैपेसिटर है। असली चार्जर में हाई-स्पीड ट्रांसफॉर्मर और ठीक 5V रखने वाली रेगुलेटर चिप भी होती है।',
    componentsList: ['1x Low-Voltage AC Source', '4x 1N4007 Diode (Bridge)', '1x Smoothing Capacitor', '1x Switch', '1x 330Ω Resistor', '1x Green LED'],
    componentsListHi: ['1x लो-वोल्टेज AC सोर्स', '4x 1N4007 डायोड (ब्रिज)', '1x स्मूदिंग कैपेसिटर', '1x स्विच', '1x 330Ω रेसिस्टर', '1x ग्रीन LED'],
    realParts: [
      { name: '6V AC Adapter', spec: 'Sealed and isolated, 6V AC output (gives about 7V DC)', qty: '1x', role: 'Safe low-voltage AC source' },
      { name: '1N4007 Diodes', spec: '1A 1000V', qty: '4x', role: 'Bridge rectifier' },
      { name: 'Electrolytic Capacitor', spec: '1000µF 25V (enough at 50Hz)', qty: '1x', role: 'Smooths the pulses' },
      { name: 'Toggle Switch', spec: 'SPST', qty: '1x', role: 'Connects the capacitor' },
      { name: 'Green LED + 330Ω', spec: '5mm + 1/4W', qty: '1x ea', role: 'Phone (load)' },
    ],
    assemblySteps: [
      'Build the bridge: join two diode cathodes (silver bands) for DC (+), and two anodes for DC (-).',
      'Connect the two AC wires to the two remaining corners of the bridge.',
      'Connect DC (+) -> 330Ω -> LED -> DC (-).',
      'Connect the capacitor through the switch across DC (+) and DC (-). The striped leg must go to DC (-).',
      'Measure DC (+) with the oscilloscope, with the capacitor switched off and then on.',
    ],
    assemblyStepsHi: [
      'ब्रिज बनाएँ: दो डायोड के कैथोड (सिल्वर बैंड) जोड़कर DC (+), और दो के एनोड जोड़कर DC (-) बनाएँ।',
      'AC के दोनों तार ब्रिज के बचे हुए दो कोनों से जोड़ें।',
      'DC (+) -> 330Ω -> LED -> DC (-) जोड़ें।',
      'कैपेसिटर को स्विच से होते हुए DC (+) और DC (-) के बीच लगाएँ। पट्टी वाली टांग DC (-) की तरफ होनी चाहिए।',
      'ऑसिलोस्कोप से DC (+) देखें, पहले कैपेसिटर बंद करके और फिर चालू करके।',
    ],
    safetyWarning:
      'DANGER: Never open a real phone charger; its capacitor can hold over 300V even when unplugged. Build this only with a sealed low-voltage AC adapter. Connect the capacitor the right way round, or it can burst.',
    safetyWarningHi:
      'खतरा: असली मोबाइल चार्जर कभी न खोलें; प्लग निकालने के बाद भी उसके कैपेसिटर में 300V से ज़्यादा रह सकता है। इसे केवल सीलबंद लो-वोल्टेज AC एडाप्टर से बनाएँ। कैपेसिटर सही दिशा में लगाएँ, वरना वह फट सकता है।',
    controls: [
      { kind: 'toggle', targetId: 'sw_cap', label: 'Smoothing capacitor', labelHi: 'स्मूदिंग कैपेसिटर' },
    ],
    targetComponentId: 'sw_cap',
    components: [
      { id: 'ac1', type: 'ac_source', x: -11, y: 0, rotation: 90, properties: { voltage: 7.0, frequency: 2, waveType: 'sine', label: 'AC Input (slow motion)' } },
      { id: 'd1', type: 'diode', x: -5, y: -4, rotation: 270, properties: { label: 'D1' } },
      { id: 'd2', type: 'diode', x: -1, y: -4, rotation: 270, properties: { label: 'D2' } },
      { id: 'd3', type: 'diode', x: -5, y: 3, rotation: 270, properties: { label: 'D3' } },
      { id: 'd4', type: 'diode', x: -1, y: 3, rotation: 270, properties: { label: 'D4' } },
      { id: 'sw_cap', type: 'switch', x: 4, y: -3, rotation: 90, properties: { closed: true, label: 'Capacitor Switch' } },
      { id: 'c1', type: 'capacitor', x: 4, y: 2, rotation: 90, properties: { capacitance: 0.01, label: 'Smoothing Capacitor' } },
      { id: 'r_load', type: 'resistor', x: 9, y: -3, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_phone', type: 'led', x: 9, y: 2, rotation: 90, properties: { color: 'green', label: 'Phone Charging' } },
      { id: 'gnd1', type: 'ground', x: 4, y: 7, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'ac1:pos', toPinId: 'd1:anode', color: '#06b6d4', current: 0 },
      { id: 'w2', fromPinId: 'd1:anode', toPinId: 'd3:cathode', color: '#06b6d4', current: 0 },
      { id: 'w3', fromPinId: 'ac1:neg', toPinId: 'd2:anode', color: '#a855f7', current: 0 },
      { id: 'w4', fromPinId: 'd2:anode', toPinId: 'd4:cathode', color: '#a855f7', current: 0 },
      { id: 'w5', fromPinId: 'd1:cathode', toPinId: 'd2:cathode', color: '#ef4444', current: 0 },
      { id: 'w6', fromPinId: 'd3:anode', toPinId: 'd4:anode', color: '#64748b', current: 0 },
      { id: 'w7', fromPinId: 'd2:cathode', toPinId: 'sw_cap:p1', color: '#ef4444', current: 0 },
      { id: 'w8', fromPinId: 'sw_cap:p2', toPinId: 'c1:pos', color: '#ef4444', current: 0 },
      { id: 'w9', fromPinId: 'c1:neg', toPinId: 'd4:anode', color: '#64748b', current: 0 },
      { id: 'w10', fromPinId: 'd2:cathode', toPinId: 'r_load:p1', color: '#ef4444', current: 0 },
      { id: 'w11', fromPinId: 'r_load:p2', toPinId: 'led_phone:anode', color: '#22c55e', current: 0 },
      { id: 'w12', fromPinId: 'led_phone:cathode', toPinId: 'd4:anode', color: '#64748b', current: 0 },
      { id: 'w13', fromPinId: 'd4:anode', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },

  // --------------------------------------------------------------------------
  // Smart Irrigation: soil moisture sensor + Darlington pair + relay pump
  // --------------------------------------------------------------------------
  {
    id: 'soil-moisture-pump',
    name: 'Smart Farm: Automatic Water Pump',
    nameHi: 'स्मार्ट खेत: मिट्टी सूखी तो पंप चालू',
    category: 'gadgets',
    isPro: true,
    packId: SENSORS_PACK_ID,
    badge: 'NEW',
    badgeHi: 'नया',
    diyCost: '$1.90',
    diyCostHi: '₹150',
    difficulty: 'Advanced',
    viralHook: 'A field that waters itself when it gets thirsty!',
    viralHookHi: 'ऐसा खेत जो प्यास लगते ही खुद पानी पी ले!',
    description:
      'Two probes in the soil sense moisture. When the soil dries out the pump starts by itself, and when it is wet enough the pump stops, saving both water and electricity.',
    descriptionHi:
      'मिट्टी में लगे दो प्रोब नमी महसूस करते हैं। मिट्टी सूखते ही पंप अपने आप चालू होता है और पर्याप्त गीली होते ही बंद हो जाता है, जिससे पानी और बिजली दोनों बचते हैं।',
    howItWorks:
      'Wet soil conducts well, so it pulls the transistor base down to GND and the pump stays off. Dry soil has high resistance, so the 47kΩ resistor lifts the base above about 1.3V and two transistors (a Darlington pair) switch on the relay and pump. The pair is needed because the sensor current is far too small to drive a relay directly.',
    howItWorksHi:
      'गीली मिट्टी में करंट आसानी से बहता है, इसलिए वह ट्रांजिस्टर के बेस को GND की तरफ खींचे रखती है और पंप बंद रहता है। सूखी मिट्टी का रेसिस्टेंस ज़्यादा होता है, तब 47kΩ रेसिस्टर बेस को लगभग 1.3V से ऊपर उठा देता है और दो ट्रांजिस्टर (डार्लिंगटन जोड़ी) रिले और पंप चालू कर देते हैं। जोड़ी इसलिए चाहिए क्योंकि सेंसर का करंट सीधे रिले चलाने के लिए बहुत कम है।',
    componentsList: ['1x 9V DC Supply', '1x Soil Probe (modelled by a potentiometer)', '1x 47kΩ Resistor', '2x 2N2222 NPN Transistor', '1x 9V SPDT Relay', '1x 1N4007 Flyback Diode', '1x DC Pump Motor', '1x 330Ω Resistor', '1x Blue LED'],
    componentsListHi: ['1x 9V DC सप्लाई', '1x मिट्टी प्रोब (यहाँ पोटेंशियोमीटर)', '1x 47kΩ रेसिस्टर', '2x 2N2222 NPN ट्रांजिस्टर', '1x 9V SPDT रिले', '1x 1N4007 फ्लाईबैक डायोड', '1x DC पंप मोटर', '1x 330Ω रेसिस्टर', '1x ब्लू LED'],
    realParts: [
      { name: 'Soil Probes', spec: '2 stainless steel rods, about 3cm apart', qty: '1 set', role: 'Senses soil moisture' },
      { name: '47kΩ Resistor', spec: '1/4W (use a 100kΩ preset to tune)', qty: '1x', role: 'Sets the dry/wet switching point' },
      { name: '2N2222 / BC547 NPN', spec: 'TO-92', qty: '2x', role: 'Darlington amplifier' },
      { name: 'SPDT Relay', spec: '9V DC coil (SRD-09VDC-SL-C)', qty: '1x', role: 'Switches the pump' },
      { name: '1N4007 Diode', spec: '1A 1000V', qty: '1x', role: 'Absorbs the coil voltage spike' },
      { name: 'Mini DC Pump', spec: '6–9V, about 0.2A', qty: '1x', role: 'Waters the plant' },
      { name: 'Blue LED + 330Ω', spec: '5mm + 1/4W', qty: '1x ea', role: 'Pump running indicator' },
      { name: '9V DC Adapter', spec: 'Sealed, ≥1A', qty: '1x', role: 'Power supply' },
    ],
    assemblySteps: [
      'Wire +9V -> 47kΩ -> base of Q1. Connect one soil probe to the same base and the other probe to GND.',
      'Make the Darlington pair: Q1 emitter to Q2 base, both collectors together, Q2 emitter to GND.',
      'Connect relay Coil1 to +9V and Coil2 to the collectors. Add the 1N4007 across the coil, silver band to +9V.',
      'Wire +9V to relay COM, and relay NO to the pump and to the 330Ω + blue LED. Return both to GND.',
      'Test with dry and then wet soil in a pot. Every soil is different, so adjust the 47kΩ value to set the switching point.',
    ],
    assemblyStepsHi: [
      '+9V -> 47kΩ -> Q1 का बेस जोड़ें। एक मिट्टी प्रोब इसी बेस से और दूसरा GND से जोड़ें।',
      'डार्लिंगटन जोड़ी बनाएँ: Q1 का एमिटर Q2 के बेस से, दोनों कलेक्टर आपस में, और Q2 का एमिटर GND से जोड़ें।',
      'रिले कॉइल1 को +9V और कॉइल2 को कलेक्टरों से जोड़ें। कॉइल के पार 1N4007 लगाएँ, सिल्वर बैंड +9V की तरफ।',
      '+9V को रिले COM से, और रिले NO को पंप तथा 330Ω + ब्लू LED से जोड़ें। दोनों का दूसरा सिरा GND पर।',
      'गमले में पहले सूखी, फिर गीली मिट्टी से टेस्ट करें। हर मिट्टी अलग होती है, इसलिए सही सीमा के लिए 47kΩ की वैल्यू बदलकर देखें।',
    ],
    safetyWarning:
      'WATER + ELECTRICITY: Use only a sealed low-voltage DC supply and pump, and keep the breadboard away from water. Never use this breadboard circuit to switch a 230V farm pump.',
    safetyWarningHi:
      'पानी और बिजली: केवल सीलबंद लो-वोल्टेज DC सप्लाई और पंप इस्तेमाल करें और ब्रेडबोर्ड को पानी से दूर रखें। इस सर्किट से कभी भी 230V का खेत वाला पंप न चलाएँ।',
    controls: [
      { kind: 'slider', targetId: 'soil1', label: 'Soil moisture', labelHi: 'मिट्टी की नमी', onLabel: 'WET', onLabelHi: 'गीली', offLabel: 'DRY', offLabelHi: 'सूखी', threshold: 0.47 },
    ],
    targetComponentId: 'soil1',
    components: [
      { id: 'bat1', type: 'battery', x: -12, y: 0, rotation: 90, properties: { voltage: 9.0, label: '9V DC Supply' } },
      { id: 'r_bias', type: 'resistor', x: -7, y: -3, rotation: 90, properties: { resistance: 47000, label: '47kΩ Bias' } },
      { id: 'soil1', type: 'potentiometer', x: -7, y: 4, rotation: 0, properties: { resistance: 15000, sliderValue: 0.15, label: 'Soil Probe (moisture)' } },
      { id: 'q1', type: 'transistor_npn', x: -3, y: 1, rotation: 0, properties: { label: '2N2222 Sense' } },
      { id: 'q2', type: 'transistor_npn', x: 0, y: 4, rotation: 0, properties: { label: '2N2222 Driver' } },
      { id: 'd_fly', type: 'diode', x: 1, y: -3, rotation: 270, properties: { label: '1N4007 Flyback' } },
      { id: 'rly1', type: 'relay', x: 6, y: -2, rotation: 0, properties: { label: 'Pump Relay' } },
      { id: 'motor_pump', type: 'dc_motor', x: 11, y: 3, rotation: 90, properties: { resistance: 40, label: 'Water Pump' } },
      { id: 'r_led', type: 'resistor', x: 7, y: 3, rotation: 90, properties: { resistance: 330, label: '330Ω Limiter' } },
      { id: 'led_pump', type: 'led', x: 7, y: 7, rotation: 90, properties: { color: 'blue', label: 'Pump ON' } },
      { id: 'gnd1', type: 'ground', x: -12, y: 8, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'r_bias:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'r_bias:p2', toPinId: 'soil1:w', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'soil1:b', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'r_bias:p2', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w5', fromPinId: 'q1:e', toPinId: 'q2:b', color: '#38bdf8', current: 0 },
      { id: 'w6', fromPinId: 'q1:c', toPinId: 'q2:c', color: '#f59e0b', current: 0 },
      { id: 'w7', fromPinId: 'q2:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'bat1:pos', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w9', fromPinId: 'rly1:coil2', toPinId: 'q2:c', color: '#f59e0b', current: 0 },
      { id: 'w10', fromPinId: 'd_fly:cathode', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w11', fromPinId: 'd_fly:anode', toPinId: 'rly1:coil2', color: '#f59e0b', current: 0 },
      { id: 'w12', fromPinId: 'bat1:pos', toPinId: 'rly1:com', color: '#ef4444', current: 0 },
      { id: 'w13', fromPinId: 'rly1:no', toPinId: 'motor_pump:pos', color: '#22c55e', current: 0 },
      { id: 'w14', fromPinId: 'motor_pump:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w15', fromPinId: 'rly1:no', toPinId: 'r_led:p1', color: '#22c55e', current: 0 },
      { id: 'w16', fromPinId: 'r_led:p2', toPinId: 'led_pump:anode', color: '#22c55e', current: 0 },
      { id: 'w17', fromPinId: 'led_pump:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w18', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
];
