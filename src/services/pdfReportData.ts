// ============================================================================
// ElectroLab Multi-Page PDF Lab Report — Data & Circuit Analysis Engine
// Pure TypeScript module (zero heavy dependencies) used by PDF & HTML exporters
// ============================================================================

import {
  CircuitComponent,
  CircuitWire,
  ComponentType,
  SimulationResult,
} from '../types/circuit';
import { COMPONENT_REGISTRY } from '../engine/ComponentRegistry';

export type CostCurrency = 'INR' | 'USD';

export interface LabReportOptions {
  experimentTitle: string;
  studentName: string;
  rollNumber: string;
  collegeName: string;
  instructorName: string;
  subjectName: string;
  date: string;
  objective: string;
  currency: CostCurrency;
  include3DSnapshot: boolean;
  includeSchematic: boolean;
  includeTruthTable: boolean;
  includeVivaQuestions: boolean;
  includeBlankObservations: boolean;
  isProVerified?: boolean;
}

export interface ResistorBand {
  label: string;
  hex: string;
  textHex: string;
}

export interface BomRow {
  index: number;
  type: ComponentType;
  name: string;
  quantity: number;
  designators: string;
  spec: string;
  colorBands?: ResistorBand[];
  unitCostInr: number;
  unitCostUsd: number;
  unitCostDisplay: string;
  lineTotalDisplay: string;
  lineTotalValue: number;
}

export interface PinConnectionRow {
  wireNum: string;
  from: string;
  to: string;
  colorHex: string;
  colorName: string;
  currentText: string;
  currentAmps: number;
  isOverheating: boolean;
}

export type SafetyStatus = 'Safe' | 'Warning' | 'Overloaded' | 'Blown';

export interface MeasurementRow {
  designator: string;
  name: string;
  type: ComponentType;
  nodeVoltageV: string;
  branchCurrentMa: string;
  powerMw: string;
  status: SafetyStatus;
  notes: string;
}

export interface FormulaEntry {
  title: string;
  equation: string;
  substituted: string;
  result: string;
}

export interface TruthTableRow {
  inputs: number[];
  outputs: number[];
}

export interface TruthTableSection {
  title: string;
  booleanExpression: string;
  description: string;
  inputLabels: string[];
  outputLabels: string[];
  rows: TruthTableRow[];
}

export interface VivaItem {
  question: string;
  answer: string;
}

export interface SafetyItem {
  category: string;
  text: string;
  critical: boolean;
}

export interface ObservationTrial {
  trial: string;
  supplyV: string;
  measuredI: string;
  outputV: string;
  powerMw: string;
  remarks: string;
  isBlank: boolean;
}

export interface LabReportData {
  options: LabReportOptions;
  designators: Map<string, string>;
  totalComponents: number;
  totalWires: number;
  activeNodes: number;
  supplyVoltageV: number;
  totalCurrentMa: number;
  totalPowerMw: number;
  hasLogicGates: boolean;
  hasShortCircuit: boolean;
  circuitSummaryTags: string[];
  theoryParagraphs: string[];
  bomRows: BomRow[];
  bomGrandTotalDisplay: string;
  bomGrandTotalValue: number;
  currencySymbol: string;
  wiringRows: PinConnectionRow[];
  measurementRows: MeasurementRow[];
  formulas: FormulaEntry[];
  observationRows: ObservationTrial[];
  truthTables: TruthTableSection[];
  safetyChecklist: SafetyItem[];
  resultParagraph: string;
  conclusionParagraph: string;
  vivaQuestions: VivaItem[];
}

// ============================================================================
// IEC 60062 4-Band Resistor Color Code Helper
// ============================================================================

const IEC_COLORS: { name: string; hex: string; textHex: string }[] = [
  { name: 'Blk', hex: '#1e293b', textHex: '#ffffff' }, // 0
  { name: 'Brn', hex: '#78350f', textHex: '#ffffff' }, // 1
  { name: 'Red', hex: '#dc2626', textHex: '#ffffff' }, // 2
  { name: 'Org', hex: '#ea580c', textHex: '#ffffff' }, // 3
  { name: 'Yel', hex: '#eab308', textHex: '#0f172a' }, // 4
  { name: 'Grn', hex: '#16a34a', textHex: '#ffffff' }, // 5
  { name: 'Blu', hex: '#2563eb', textHex: '#ffffff' }, // 6
  { name: 'Vio', hex: '#7c3aed', textHex: '#ffffff' }, // 7
  { name: 'Gry', hex: '#64748b', textHex: '#ffffff' }, // 8
  { name: 'Wht', hex: '#f8fafc', textHex: '#0f172a' }, // 9
];

const GOLD_BAND: ResistorBand = { label: 'Gld', hex: '#d97706', textHex: '#ffffff' };

export function computeResistorBands(ohms: number): ResistorBand[] {
  if (!Number.isFinite(ohms) || ohms <= 0) {
    return [IEC_COLORS[0], IEC_COLORS[0], IEC_COLORS[0], GOLD_BAND].map((c) =>
      'label' in c ? c : { label: c.name, hex: c.hex, textHex: c.textHex }
    );
  }
  const rounded = Math.max(1, Math.round(ohms));
  const str = String(rounded);
  let d1 = 1;
  let d2 = 0;
  let mult = 0;
  if (str.length >= 2) {
    d1 = parseInt(str[0], 10);
    d2 = parseInt(str[1], 10);
    mult = Math.min(9, Math.max(0, str.length - 2));
  } else {
    d1 = parseInt(str[0], 10);
    d2 = 0;
    mult = 0;
  }
  const c1 = IEC_COLORS[Math.min(9, Math.max(0, d1))];
  const c2 = IEC_COLORS[Math.min(9, Math.max(0, d2))];
  const c3 = IEC_COLORS[Math.min(9, Math.max(0, mult))];
  return [
    { label: c1.name, hex: c1.hex, textHex: c1.textHex },
    { label: c2.name, hex: c2.hex, textHex: c2.textHex },
    { label: c3.name, hex: c3.hex, textHex: c3.textHex },
    GOLD_BAND,
  ];
}

// ============================================================================
// Designators, Formatting & Estimated Market Unit Costs (INR / USD)
// ============================================================================

const DESIGNATOR_PREFIX: Record<ComponentType, string> = {
  battery: 'BAT',
  ac_source: 'VAC',
  ground: 'GND',
  resistor: 'R',
  potentiometer: 'RV',
  capacitor: 'C',
  inductor: 'L',
  led: 'LED',
  rgb_led: 'RGB',
  diode: 'D',
  switch: 'SW',
  pushbutton: 'PB',
  relay: 'K',
  ldr: 'LDR',
  transistor_npn: 'Q',
  buzzer: 'BZ',
  gate_and: 'U',
  gate_or: 'U',
  gate_not: 'U',
  gate_xor: 'U',
  timer_555: 'U',
  dc_motor: 'M',
  fuse: 'F',
};

const COMPONENT_UNIT_COST: Record<ComponentType, { inr: number; usd: number }> = {
  battery: { inr: 25, usd: 1.5 },
  ac_source: { inr: 150, usd: 5.0 },
  ground: { inr: 0, usd: 0 },
  resistor: { inr: 2, usd: 0.05 },
  potentiometer: { inr: 20, usd: 0.65 },
  capacitor: { inr: 8, usd: 0.15 },
  inductor: { inr: 18, usd: 0.45 },
  led: { inr: 3, usd: 0.1 },
  rgb_led: { inr: 12, usd: 0.35 },
  diode: { inr: 3, usd: 0.08 },
  switch: { inr: 10, usd: 0.35 },
  pushbutton: { inr: 5, usd: 0.15 },
  relay: { inr: 45, usd: 1.25 },
  ldr: { inr: 15, usd: 0.4 },
  transistor_npn: { inr: 5, usd: 0.12 },
  buzzer: { inr: 20, usd: 0.6 },
  gate_and: { inr: 25, usd: 0.55 },
  gate_or: { inr: 25, usd: 0.55 },
  gate_not: { inr: 22, usd: 0.5 },
  gate_xor: { inr: 28, usd: 0.6 },
  timer_555: { inr: 18, usd: 0.45 },
  dc_motor: { inr: 65, usd: 1.75 },
  fuse: { inr: 10, usd: 0.3 },
};

export function assignComponentDesignators(components: CircuitComponent[]): Map<string, string> {
  const counters: Record<string, number> = {};
  const map = new Map<string, string>();
  for (const c of components) {
    const prefix = DESIGNATOR_PREFIX[c.type] || 'X';
    counters[prefix] = (counters[prefix] || 0) + 1;
    map.set(c.id, `${prefix}${counters[prefix]}`);
  }
  return map;
}

export function formatResistance(ohms: number): string {
  if (ohms >= 1_000_000) return `${(ohms / 1_000_000).toFixed(ohms % 1_000_000 === 0 ? 0 : 2)}MΩ`;
  if (ohms >= 1000) return `${(ohms / 1000).toFixed(ohms % 1000 === 0 ? 0 : 1)}kΩ`;
  return `${Math.round(ohms)}Ω`;
}

export function formatCapacitance(farads: number): string {
  if (farads >= 1e-3) return `${(farads * 1e3).toFixed(1)}mF`;
  if (farads >= 1e-6) return `${(farads * 1e6).toFixed(farads * 1e6 >= 10 ? 0 : 1)}µF`;
  if (farads >= 1e-9) return `${(farads * 1e9).toFixed(0)}nF`;
  return `${(farads * 1e12).toFixed(0)}pF`;
}

export function formatInductance(henries: number): string {
  if (henries >= 1) return `${henries.toFixed(2)}H`;
  if (henries >= 1e-3) return `${(henries * 1e3).toFixed(1)}mH`;
  return `${(henries * 1e6).toFixed(0)}µH`;
}

export function getComponentShortValue(comp: CircuitComponent): string {
  const p = comp.properties;
  switch (comp.type) {
    case 'battery':
      return `${(p.voltage ?? 9).toFixed(1)}V`;
    case 'ac_source':
      return `${(p.voltage ?? 5).toFixed(1)}V / ${p.frequency ?? 60}Hz`;
    case 'resistor':
      return formatResistance(p.resistance ?? 330);
    case 'potentiometer':
      return `${formatResistance(p.resistance ?? 10000)} (${Math.round((p.sliderValue ?? 0.5) * 100)}%)`;
    case 'capacitor':
      return formatCapacitance(p.capacitance ?? 100e-6);
    case 'inductor':
      return formatInductance(p.inductance ?? 0.01);
    case 'led':
      return `${(p.color || 'red').toUpperCase()} LED`;
    case 'rgb_led':
      return 'RGB CC';
    case 'diode':
      return '1N4007';
    case 'switch':
      return p.closed ? 'SPST (ON)' : 'SPST (OFF)';
    case 'pushbutton':
      return p.closed ? 'PB (ON)' : 'PB (NO)';
    case 'relay':
      return `${p.voltage ?? 5}V SPDT`;
    case 'ldr':
      return `${Math.round((p.sliderValue ?? 0.5) * 100)}% Light`;
    case 'transistor_npn':
      return '2N2222';
    case 'buzzer':
      return '5-12V';
    case 'gate_and':
      return '74HC08';
    case 'gate_or':
      return '74HC32';
    case 'gate_not':
      return '74HC04';
    case 'gate_xor':
      return '74HC86';
    case 'timer_555':
      return 'NE555';
    case 'dc_motor':
      return 'DC Motor';
    case 'fuse':
      return `${p.maxCurrent ?? 0.5}A`;
    case 'ground':
      return '0V GND';
    default:
      return '';
  }
}

function getComponentFullSpec(comp: CircuitComponent): string {
  const p = comp.properties;
  switch (comp.type) {
    case 'battery':
      return `${(p.voltage ?? 9).toFixed(1)}V DC Supply`;
    case 'ac_source':
      return `${(p.voltage ?? 5).toFixed(1)}Vpk, ${p.frequency ?? 60}Hz (${p.waveType ?? 'sine'})`;
    case 'resistor':
      return `${formatResistance(p.resistance ?? 330)} ±5%, ${p.ratedPower === 0.5 ? '1/2W' : p.ratedPower === 1 ? '1W' : '1/4W'} Carbon Film`;
    case 'potentiometer':
      return `${formatResistance(p.resistance ?? 10000)} Linear, Wiper @ ${Math.round((p.sliderValue ?? 0.5) * 100)}%`;
    case 'capacitor':
      return `${formatCapacitance(p.capacitance ?? 100e-6)} 25V Electrolytic`;
    case 'inductor':
      return `${formatInductance(p.inductance ?? 0.01)} Axial Ferrite Coil`;
    case 'led':
      return `5mm ${(p.color || 'Red').charAt(0).toUpperCase() + (p.color || 'red').slice(1)} LED, Vf~${getLedVf(p.color).toFixed(1)}V, Max ${Math.round((p.maxCurrent ?? 0.03) * 1000)}mA`;
    case 'rgb_led':
      return '5mm Common-Cathode RGB LED, Max 30mA/ch';
    case 'diode':
      return '1N4007 Silicon Rectifier (1A, 1000V)';
    case 'switch':
      return `SPST Slide/Toggle Switch (${p.closed ? 'Closed' : 'Open'})`;
    case 'pushbutton':
      return 'Momentary Tactile Pushbutton (NO, 4-pin)';
    case 'relay':
      return `SPDT Electromechanical Relay, ${p.voltage ?? 5}V Coil`;
    case 'ldr':
      return `CdS Photoresistor (Light: ${Math.round((p.sliderValue ?? 0.5) * 100)}%)`;
    case 'transistor_npn':
      return '2N2222A NPN BJT (TO-92, Ic max 800mA)';
    case 'buzzer':
      return 'Active Piezo Buzzer (5–12V DC, ~2.4kHz)';
    case 'gate_and':
      return '74HC08 Quad 2-Input AND Gate (DIP-14)';
    case 'gate_or':
      return '74HC32 Quad 2-Input OR Gate (DIP-14)';
    case 'gate_not':
      return '74HC04 Hex Inverter NOT Gate (DIP-14)';
    case 'gate_xor':
      return '74HC86 Quad 2-Input XOR Gate (DIP-14)';
    case 'timer_555':
      return 'NE555P Precision Timer IC (DIP-8, 4.5–16V)';
    case 'dc_motor':
      return 'Brushed DC Hobby Motor (12Ω coil, max 2A)';
    case 'fuse':
      return `Glass Cartridge Safety Fuse (${p.maxCurrent ?? 0.5}A fast-blow)`;
    case 'ground':
      return 'Reference Node (0V Potential)';
    default: {
      const unknownType = comp.type as keyof typeof COMPONENT_REGISTRY;
      return COMPONENT_REGISTRY[unknownType]?.name || String(unknownType);
    }
  }
}

function getLedVf(color?: string): number {
  switch ((color || 'red').toLowerCase()) {
    case 'blue':
    case 'white':
      return 3.0;
    case 'green':
      return 2.2;
    case 'yellow':
    case 'amber':
      return 2.1;
    default:
      return 2.0;
  }
}

function getWireColorName(hex: string): string {
  const c = (hex || '').toLowerCase();
  if (c === '#ef4444' || c === '#dc2626') return 'Red';
  if (c === '#3b82f6' || c === '#2563eb' || c === '#0ea5e9' || c === '#38bdf8') return 'Blue';
  if (c === '#22c55e' || c === '#16a34a') return 'Green';
  if (c === '#f59e0b' || c === '#eab308') return 'Amber';
  if (c === '#a855f7' || c === '#9333ea') return 'Violet';
  if (c === '#06b6d4' || c === '#14b8a6') return 'Cyan';
  if (c === '#64748b' || c === '#475569' || c === '#1e293b') return 'Slate/Blk';
  if (c === '#e2e8f0' || c === '#f8fafc' || c === '#ffffff') return 'White';
  return hex.toUpperCase();
}

function getComponentDisplayName(comp: CircuitComponent): string {
  switch (comp.type) {
    case 'battery':
      return `DC Battery (${(comp.properties.voltage ?? 9).toFixed(0)}V)`;
    case 'resistor':
      return `Resistor (${formatResistance(comp.properties.resistance ?? 330)})`;
    case 'capacitor':
      return `Capacitor (${formatCapacitance(comp.properties.capacitance ?? 100e-6)})`;
    case 'inductor':
      return `Inductor (${formatInductance(comp.properties.inductance ?? 0.01)})`;
    case 'led': {
      const col = comp.properties.color || 'red';
      return `${col.charAt(0).toUpperCase() + col.slice(1)} LED (5mm)`;
    }
    case 'potentiometer':
      return `Potentiometer (${formatResistance(comp.properties.resistance ?? 10000)})`;
    default: {
      const unknownType = comp.type as keyof typeof COMPONENT_REGISTRY;
      return COMPONENT_REGISTRY[unknownType]?.name || String(unknownType);
    }
  }
}

export function buildDefaultTitle(components: CircuitComponent[], activeHint?: string | null): string {
  if (activeHint && activeHint.trim().length > 0) return activeHint.trim();
  const types = new Set(components.map((c) => c.type));
  if (types.has('timer_555')) return 'NE555 Timer Oscillator & Pulse Circuit';
  if (types.has('gate_xor')) return 'Digital Logic XOR Gate Verification';
  if (types.has('gate_and')) return 'Digital Logic AND Gate Verification';
  if (types.has('gate_or')) return 'Digital Logic OR Gate Verification';
  if (types.has('gate_not')) return 'Digital Logic NOT Inverter Verification';
  if (types.has('relay') && types.has('buzzer')) return 'SPDT Relay Latching Alarm Circuit';
  if (types.has('relay')) return 'Electromechanical SPDT Relay Control';
  if (types.has('ldr') && types.has('transistor_npn')) return 'Automatic LDR Dark Detector & Switch';
  if (types.has('ldr')) return 'Photoresistor (LDR) Light Sensing Circuit';
  if (types.has('ac_source') && types.has('inductor') && types.has('capacitor'))
    return 'AC Series RLC Resonant Circuit Analysis';
  if (types.has('ac_source')) return 'AC Signal Response & Waveform Analysis';
  if (types.has('transistor_npn')) return 'NPN Transistor (2N2222) Switching Circuit';
  if (types.has('potentiometer') && types.has('led')) return 'Potentiometer Voltage Divider & LED Dimmer';
  if (types.has('capacitor') && types.has('resistor')) return 'RC Charging & Time Constant Analysis';
  if (types.has('led') && types.has('resistor')) return "Ohm's Law & LED Current-Limiting Verification";
  if (types.has('dc_motor')) return 'DC Motor Drive & Load Analysis';
  if (types.has('rgb_led')) return 'Common-Cathode RGB LED Color Mixing';
  return 'DC Circuit Analysis & Verification Lab';
}

export function buildDefaultObjective(components: CircuitComponent[]): string {
  const types = new Set(components.map((c) => c.type));
  if (types.has('timer_555')) {
    return 'To construct and analyze an NE555 timer circuit, verify its output pulse waveform, frequency/duty cycle, and measure node voltages across the timing resistor-capacitor network.';
  }
  if (types.has('gate_and') || types.has('gate_or') || types.has('gate_not') || types.has('gate_xor')) {
    return 'To experimentally verify the Boolean logic expression and complete truth table of the digital logic gate circuit using interactive inputs and indicator output.';
  }
  if (types.has('relay')) {
    return 'To demonstrate electromechanical isolation and switching control using an SPDT relay, verify coil energization threshold, and observe NO/NC load activation.';
  }
  if (types.has('ldr') && types.has('transistor_npn')) {
    return 'To design and test an automatic light-sensing switch using a photoresistor (LDR) voltage divider driving a 2N2222 NPN transistor in saturation/cutoff modes.';
  }
  if (types.has('ac_source') && types.has('inductor') && types.has('capacitor')) {
    return 'To study sinusoidal steady-state behavior, inductive/capacitive reactance, and resonant frequency characteristics of an AC RLC circuit.';
  }
  if (types.has('potentiometer') && types.has('led')) {
    return 'To investigate voltage division using a variable potentiometer and verify safe LED current regulation via a series current-limiting resistor.';
  }
  if (types.has('led') && types.has('resistor')) {
    return "To verify Ohm's Law (V = I × R) and Kirchhoff's Voltage Law (KVL) in a DC series circuit while confirming safe LED forward current and resistor power dissipation.";
  }
  return "To assemble, simulate, and verify node voltages, branch currents, and power dissipation across all components using Modified Nodal Analysis (MNA).";
}

function getPinLabel(pinId: string, designators: Map<string, string>): string {
  const [compId, pinDef] = pinId.split(':');
  const des = designators.get(compId) || compId;
  return `${des}:${(pinDef || '').toUpperCase()}`;
}

function getComponentNodeVoltage(comp: CircuitComponent, sim: SimulationResult): number {
  const pins = COMPONENT_REGISTRY[comp.type]?.pins || [];
  if (pins.length === 0) return 0;
  const vFirst = sim.pinVoltages.get(`${comp.id}:${pins[0].id}`) ?? 0;
  if (pins.length >= 2) {
    const vSecond = sim.pinVoltages.get(`${comp.id}:${pins[1].id}`) ?? 0;
    return vFirst - vSecond;
  }
  return vFirst;
}

// ============================================================================
// Main Analyzer
// ============================================================================

export function analyzeCircuitForReport(
  components: CircuitComponent[],
  wires: CircuitWire[],
  simulation: SimulationResult,
  options: LabReportOptions
): LabReportData {
  const designators = assignComponentDesignators(components);
  const typeSet = new Set(components.map((c) => c.type));
  const hasLogicGates =
    typeSet.has('gate_and') ||
    typeSet.has('gate_or') ||
    typeSet.has('gate_not') ||
    typeSet.has('gate_xor');

  const battery = components.find((c) => c.type === 'battery' || c.type === 'ac_source');
  const supplyVoltageV = battery?.properties.voltage ?? 0;
  const totalPowerMw = Math.abs(simulation.totalPower) * 1000; // MnaSolver stores Watts
  // Use true source current when available (avoids double/triple-counting series components in MnaSolver.totalCurrent)
  const rawBatCurrentA = battery ? Math.abs(simulation.branchCurrents.get(battery.id) ?? 0) : 0;
  const derivedSourceCurrentA =
    supplyVoltageV > 0.05 && totalPowerMw > 0 ? (totalPowerMw / 1000) / supplyVoltageV : 0;
  const totalCurrentMa =
    rawBatCurrentA > 0.00001
      ? rawBatCurrentA * 1000
      : derivedSourceCurrentA > 0
      ? derivedSourceCurrentA * 1000
      : Math.abs(simulation.totalCurrent) * 1000;
  const activeNodes = simulation.activeNodeCount || Math.max(0, components.length);
  const currencySymbol = options.currency === 'INR' ? '₹' : '$';

  // Summary tags
  const circuitSummaryTags: string[] = [];
  if (typeSet.has('battery')) circuitSummaryTags.push('DC Supply');
  if (typeSet.has('ac_source')) circuitSummaryTags.push('AC Analysis');
  if (typeSet.has('resistor') || typeSet.has('potentiometer')) circuitSummaryTags.push('Resistive Network');
  if (typeSet.has('led') || typeSet.has('rgb_led')) circuitSummaryTags.push('Optoelectronics');
  if (typeSet.has('capacitor')) circuitSummaryTags.push('RC Transient');
  if (typeSet.has('inductor')) circuitSummaryTags.push('Inductive / RLC');
  if (typeSet.has('timer_555')) circuitSummaryTags.push('NE555 Timer IC');
  if (typeSet.has('relay')) circuitSummaryTags.push('Electromechanical Relay');
  if (typeSet.has('ldr')) circuitSummaryTags.push('Optical Sensor (LDR)');
  if (typeSet.has('transistor_npn')) circuitSummaryTags.push('BJT Switching');
  if (hasLogicGates) circuitSummaryTags.push('Digital Logic');
  if (typeSet.has('dc_motor')) circuitSummaryTags.push('DC Motor Load');
  if (typeSet.has('fuse')) circuitSummaryTags.push('Overcurrent Protection');

  // --------------------------------------------------------------------------
  // 1. Theory & Working Principle
  // --------------------------------------------------------------------------
  const theoryParagraphs: string[] = [];
  theoryParagraphs.push(
    "This experiment is modeled using Modified Nodal Analysis (MNA), a standard SPICE-class linear system formulation that enforces Kirchhoff's Current Law (KCL: sum of currents at every node equals zero) and Kirchhoff's Voltage Law (KVL: sum of voltage drops around any closed loop equals zero)."
  );
  if (typeSet.has('resistor')) {
    theoryParagraphs.push(
      "Ohm's Law & Current Limiting: A linear resistor opposes electron flow according to V = I × R and dissipates electrical energy as heat P = I²R = V²/R. In LED and semiconductor branches, a series resistor safely drops excess source voltage to keep current below the device rating."
    );
  }
  if (typeSet.has('led') || typeSet.has('rgb_led')) {
    theoryParagraphs.push(
      'Light Emitting Diode (LED): When forward-biased above its knee voltage Vf (typically 2.0V for Red, 2.2V for Green, 3.0V for Blue), electrons recombine with holes across the p-n junction and emit photons. LEDs exhibit a sharp exponential I–V curve and must never be connected directly across a stiff voltage source without current limiting.'
    );
  }
  if (typeSet.has('potentiometer')) {
    theoryParagraphs.push(
      'Potentiometer Voltage Divider: A three-terminal potentiometer partitions total resistance R_total into upper and lower segments R1 and R2 as the wiper rotates (0% to 100%). The unloaded wiper output follows V_out = V_in × (R2 / (R1 + R2)), enabling smooth analog control.'
    );
  }
  if (typeSet.has('capacitor') && typeSet.has('inductor') && typeSet.has('ac_source')) {
    theoryParagraphs.push(
      'AC Series RLC Resonance: Under sinusoidal excitation, inductors exhibit reactance X_L = 2πfL (current lags voltage by 90°) while capacitors exhibit X_C = 1/(2πfC) (current leads voltage by 90°). At the resonant frequency f_0 = 1/(2π√(LC)), X_L equals X_C and circuit impedance reaches its minimum value Z = R.'
    );
  } else if (typeSet.has('capacitor')) {
    theoryParagraphs.push(
      'RC Charging & Energy Storage: A capacitor stores charge Q = C × V in an electric field and opposes instantaneous voltage changes. Charged through resistance R, its voltage evolves exponentially as V_C(t) = V_s(1 − e^(−t/RC)), reaching 63.2% of V_s after one time constant τ = RC.'
    );
  }
  if (typeSet.has('timer_555')) {
    theoryParagraphs.push(
      'NE555 Precision Timer IC: Internally comprising two voltage comparators (at 1/3 Vcc and 2/3 Vcc), an SR flip-flop, a discharge transistor, and a push-pull output driver. In astable configuration, the external capacitor charges through (R1 + R2) and discharges through R2, producing a continuous rectangular pulse wave at Pin 3 (OUT).'
    );
  }
  if (typeSet.has('relay')) {
    theoryParagraphs.push(
      'SPDT Electromechanical Relay: Applying rated voltage across coil pins C1–C2 creates a magnetic field that pulls the armature switch from Normally Closed (NC) to Normally Open (NO), providing galvanic isolation between low-power control signals and high-current loads. Wiring NO back to C1 creates a self-latching alarm loop.'
    );
  }
  if (typeSet.has('ldr')) {
    theoryParagraphs.push(
      'Photoresistor (LDR) Sensing: A Cadmium Sulfide (CdS) cell exhibits high dark resistance (tens to hundreds of kΩ) and drops dramatically under bright illumination. Placed in a voltage divider with a fixed resistor, ambient light changes map directly to a usable control voltage.'
    );
  }
  if (typeSet.has('transistor_npn')) {
    theoryParagraphs.push(
      'NPN BJT Switching (2N2222): When base-emitter voltage V_BE exceeds ~0.7V, a small base current I_B drives a much larger collector-emitter current I_C ≈ β × I_B. Operating between cutoff (V_BE < 0.7V, switch OFF) and saturation (V_CE ≈ 0.2V, switch ON) enables solid-state load switching.'
    );
  }
  if (hasLogicGates) {
    theoryParagraphs.push(
      'Combinational Digital Logic: CMOS/TTL logic gates process binary voltage levels (LOW = 0 ≈ 0V, HIGH = 1 ≈ Vcc). Each gate enforces a deterministic Boolean algebra truth table regardless of input transition speed, forming the foundation of adders, multiplexers, and digital controllers.'
    );
  }

  // --------------------------------------------------------------------------
  // 2. Bill of Materials (BOM) — grouped by (type + key spec) so values stay accurate
  // --------------------------------------------------------------------------
  const bomGroups = new Map<
    string,
    {
      type: ComponentType;
      name: string;
      spec: string;
      ids: string[];
      colorBands?: ResistorBand[];
      unitCostInr: number;
      unitCostUsd: number;
    }
  >();

  for (const comp of components) {
    const spec = getComponentFullSpec(comp);
    const key = `${comp.type}__${spec}`;
    const des = designators.get(comp.id) || comp.id;
    const cost = COMPONENT_UNIT_COST[comp.type] || { inr: 10, usd: 0.25 };
    const existing = bomGroups.get(key);
    if (existing) {
      existing.ids.push(des);
    } else {
      bomGroups.set(key, {
        type: comp.type,
        name: getComponentDisplayName(comp),
        spec,
        ids: [des],
        colorBands: comp.type === 'resistor' ? computeResistorBands(comp.properties.resistance ?? 330) : undefined,
        unitCostInr: cost.inr,
        unitCostUsd: cost.usd,
      });
    }
  }

  let bomGrandTotalValue = 0;
  const bomRows: BomRow[] = [];
  let rowIdx = 1;
  bomGroups.forEach((g) => {
    const qty = g.ids.length;
    const unit = options.currency === 'INR' ? g.unitCostInr : g.unitCostUsd;
    const lineTotal = unit * qty;
    bomGrandTotalValue += lineTotal;
    const fmt = (v: number) =>
      options.currency === 'INR'
        ? `${currencySymbol}${v.toFixed(v % 1 === 0 ? 0 : 2)}`
        : `${currencySymbol}${v.toFixed(2)}`;
    bomRows.push({
      index: rowIdx++,
      type: g.type,
      name: g.name,
      quantity: qty,
      designators: g.ids.join(', '),
      spec: g.spec,
      colorBands: g.colorBands,
      unitCostInr: g.unitCostInr,
      unitCostUsd: g.unitCostUsd,
      unitCostDisplay: fmt(unit),
      lineTotalDisplay: fmt(lineTotal),
      lineTotalValue: lineTotal,
    });
  });

  const bomGrandTotalDisplay =
    options.currency === 'INR'
      ? `${currencySymbol}${bomGrandTotalValue.toFixed(bomGrandTotalValue % 1 === 0 ? 0 : 2)}`
      : `${currencySymbol}${bomGrandTotalValue.toFixed(2)}`;

  // --------------------------------------------------------------------------
  // 3. Pin-to-Pin Wiring Table
  // --------------------------------------------------------------------------
  const wiringRows: PinConnectionRow[] = wires.map((w, idx) => {
    const absI = Math.abs(w.current || 0);
    const currentText =
      absI >= 1 ? `${absI.toFixed(2)} A` : absI >= 0.0001 ? `${(absI * 1000).toFixed(2)} mA` : '0.00 mA';
    return {
      wireNum: `W${idx + 1}`,
      from: getPinLabel(w.fromPinId, designators),
      to: getPinLabel(w.toPinId, designators),
      colorHex: w.color || '#3b82f6',
      colorName: getWireColorName(w.color),
      currentText,
      currentAmps: absI,
      isOverheating: Boolean(w.isOverheating),
    };
  });

  // --------------------------------------------------------------------------
  // 4. Live Simulation Measurements & Safety Status Table
  // --------------------------------------------------------------------------
  const measurementRows: MeasurementRow[] = components
    .filter((c) => c.type !== 'ground')
    .map((comp) => {
      const des = designators.get(comp.id) || comp.id;
      const vDrop = getComponentNodeVoltage(comp, simulation);
      const currentA = Math.abs(simulation.branchCurrents.get(comp.id) ?? 0);
      const powerW = Math.abs(simulation.componentPower.get(comp.id) ?? Math.abs(vDrop * currentA));
      const isBlown = simulation.blownComponents.has(comp.id) || Boolean(comp.properties.isBlown);

      let status: SafetyStatus = 'Safe';
      let notes = 'Within nominal rating';

      if (isBlown) {
        status = 'Blown';
        notes = comp.properties.blownReason || 'Exceeded maximum limit';
      } else if (comp.type === 'led' || comp.type === 'rgb_led') {
        const maxI = comp.properties.maxCurrent ?? 0.03;
        if (currentA > maxI) {
          status = 'Overloaded';
          notes = `> ${(maxI * 1000).toFixed(0)}mA limit`;
        } else if (currentA > maxI * 0.78) {
          status = 'Warning';
          notes = 'Near max LED current';
        } else if (currentA > 0.001) {
          notes = 'Forward biased (Lit)';
        } else {
          notes = 'Off / Below Vf';
        }
      } else if (comp.type === 'resistor') {
        const rated = comp.properties.ratedPower ?? 0.25;
        if (powerW > rated) {
          status = 'Overloaded';
          notes = `> ${(rated * 1000).toFixed(0)}mW rating`;
        } else if (powerW > rated * 0.75) {
          status = 'Warning';
          notes = 'High thermal load';
        } else {
          notes = `${((powerW / rated) * 100).toFixed(0)}% of rated W`;
        }
      } else if (comp.type === 'fuse') {
        const maxI = comp.properties.maxCurrent ?? 0.5;
        if (currentA > maxI) {
          status = 'Overloaded';
          notes = 'Trip threshold exceeded';
        } else if (currentA > maxI * 0.75) {
          status = 'Warning';
          notes = 'Approaching fuse rating';
        } else {
          notes = 'Continuity OK';
        }
      } else if (comp.type === 'battery' || comp.type === 'ac_source') {
        notes = simulation.hasShortCircuit ? 'Short circuit detected!' : 'Source active';
        if (simulation.hasShortCircuit) status = 'Overloaded';
      } else if (comp.type === 'relay') {
        notes = comp.properties.relayEnergized ? 'Coil energized (NO)' : 'Idle (NC)';
      } else if (comp.type === 'switch' || comp.type === 'pushbutton') {
        notes = comp.properties.closed ? 'Closed (Conducting)' : 'Open circuit';
      }

      return {
        designator: des,
        name: getComponentDisplayName(comp),
        type: comp.type,
        nodeVoltageV: `${Math.abs(vDrop).toFixed(2)} V`,
        branchCurrentMa: currentA >= 1 ? `${(currentA * 1000).toFixed(0)} mA` : `${(currentA * 1000).toFixed(2)} mA`,
        powerMw: `${(powerW * 1000).toFixed(2)} mW`,
        status,
        notes,
      };
    });

  // --------------------------------------------------------------------------
  // 5. Key Formulas Used (with ACTUAL substituted numbers!)
  // --------------------------------------------------------------------------
  const formulas: FormulaEntry[] = [];
  const firstRes = components.find((c) => c.type === 'resistor');
  const firstLed = components.find((c) => c.type === 'led');
  const firstCap = components.find((c) => c.type === 'capacitor');
  const firstInd = components.find((c) => c.type === 'inductor');
  const firstPot = components.find((c) => c.type === 'potentiometer');
  const resistors = components.filter((c) => c.type === 'resistor');

  if (firstRes && firstLed && supplyVoltageV > 0) {
    const rVal = firstRes.properties.resistance ?? 330;
    const vf = getLedVf(firstLed.properties.color);
    const iCalcMa = Math.max(0, ((supplyVoltageV - vf) / rVal) * 1000);
    formulas.push({
      title: 'LED Series Current Limiting (Ohm + KVL)',
      equation: 'I = (V_s - V_f) / R',
      substituted: `I = (${supplyVoltageV.toFixed(1)}V - ${vf.toFixed(1)}V) / ${rVal}Ω`,
      result: `${iCalcMa.toFixed(2)} mA`,
    });
  } else if (firstRes) {
    const rVal = firstRes.properties.resistance ?? 330;
    const vRes = Math.abs(getComponentNodeVoltage(firstRes, simulation));
    const iResMa = Math.abs(simulation.branchCurrents.get(firstRes.id) ?? vRes / Math.max(0.1, rVal)) * 1000;
    formulas.push({
      title: "Ohm's Law (Resistor Branch)",
      equation: 'I = V / R',
      substituted: `I = ${vRes.toFixed(2)}V / ${rVal}Ω`,
      result: `${iResMa.toFixed(2)} mA`,
    });
  }

  // Always include Power Dissipation
  const calcPowerMw = supplyVoltageV * totalCurrentMa;
  formulas.push({
    title: 'Total Circuit Power Dissipation',
    equation: 'P = V × I',
    substituted: `P = ${supplyVoltageV.toFixed(2)}V × ${(totalCurrentMa / 1000).toFixed(4)}A`,
    result: `${calcPowerMw.toFixed(2)} mW (sim: ${totalPowerMw.toFixed(2)} mW)`,
  });

  if (firstRes) {
    const rVal = firstRes.properties.resistance ?? 330;
    const iA = Math.abs(simulation.branchCurrents.get(firstRes.id) ?? 0);
    const pW = iA * iA * rVal;
    formulas.push({
      title: `Resistor Joule Heating (${designators.get(firstRes.id) || 'R1'})`,
      equation: 'P_R = I² × R',
      substituted: `P_R = (${(iA * 1000).toFixed(2)}mA)² × ${rVal}Ω`,
      result: `${(pW * 1000).toFixed(2)} mW`,
    });
  }

  if (firstPot && supplyVoltageV > 0) {
    const pos = firstPot.properties.sliderValue ?? 0.5;
    const rTot = firstPot.properties.resistance ?? 10000;
    const rLower = rTot * pos;
    const vOut = supplyVoltageV * pos;
    formulas.push({
      title: 'Potentiometer Voltage Divider',
      equation: 'V_out = V_in × (R_2 / R_total)',
      substituted: `V_out = ${supplyVoltageV.toFixed(1)}V × (${formatResistance(rLower)} / ${formatResistance(rTot)})`,
      result: `${vOut.toFixed(2)} V`,
    });
  }

  if (typeSet.has('timer_555') && resistors.length >= 2 && firstCap) {
    const r1 = resistors[0].properties.resistance ?? 4700;
    const r2 = resistors[1].properties.resistance ?? 10000;
    const c = firstCap.properties.capacitance ?? 22e-6;
    const freq = 1.44 / ((r1 + 2 * r2) * c);
    const duty = ((r1 + r2) / (r1 + 2 * r2)) * 100;
    formulas.push({
      title: 'NE555 Astable Frequency & Duty Cycle',
      equation: 'f = 1.44 / ((R1 + 2·R2) × C)',
      substituted: `f = 1.44 / ((${r1} + 2×${r2}) × ${(c * 1e6).toFixed(1)}µF)`,
      result: `${freq.toFixed(2)} Hz (Duty: ${duty.toFixed(1)}%)`,
    });
  } else if (firstCap && firstRes && !typeSet.has('ac_source')) {
    const rVal = firstRes.properties.resistance ?? 330;
    const c = firstCap.properties.capacitance ?? 100e-6;
    const tauMs = rVal * c * 1000;
    formulas.push({
      title: 'RC Charging Time Constant',
      equation: 'τ = R × C',
      substituted: `τ = ${rVal}Ω × ${(c * 1e6).toFixed(1)}µF`,
      result: `${tauMs.toFixed(2)} ms (Full ~ ${(tauMs * 5).toFixed(1)} ms)`,
    });
  }

  if (firstInd && firstCap && typeSet.has('ac_source')) {
    const ac = components.find((c) => c.type === 'ac_source');
    const f = ac?.properties.frequency ?? 60;
    const L = firstInd.properties.inductance ?? 0.01;
    const C = firstCap.properties.capacitance ?? 47e-6;
    const f0 = 1 / (2 * Math.PI * Math.sqrt(L * C));
    const xL = 2 * Math.PI * f * L;
    const xC = 1 / (2 * Math.PI * f * C);
    formulas.push({
      title: 'RLC Resonant Frequency',
      equation: 'f_0 = 1 / (2π√(L × C))',
      substituted: `f_0 = 1 / (2π√(${(L * 1000).toFixed(1)}mH × ${(C * 1e6).toFixed(1)}µF))`,
      result: `${f0.toFixed(1)} Hz (X_L=${xL.toFixed(1)}Ω, X_C=${xC.toFixed(1)}Ω)`,
    });
  }

  if (typeSet.has('transistor_npn')) {
    const qComp = components.find((c) => c.type === 'transistor_npn')!;
    const icMa = Math.abs(simulation.branchCurrents.get(qComp.id) ?? 0) * 1000;
    formulas.push({
      title: 'BJT Current Gain Relation (Assumed β = 100)',
      equation: 'I_C = β × I_B',
      substituted: `I_B(min) = ${icMa.toFixed(2)}mA / 100`,
      result: `${(icMa / 100).toFixed(3)} mA`,
    });
  }

  // --------------------------------------------------------------------------
  // 6. Observation Table (1 Pre-filled Simulation Row + 4 Blank Manual Rows)
  // --------------------------------------------------------------------------
  const primaryOutComp =
    components.find((c) => c.type === 'led' || c.type === 'buzzer' || c.type === 'dc_motor' || c.type === 'rgb_led') ||
    components.find((c) => c.type !== 'battery' && c.type !== 'ac_source' && c.type !== 'ground');
  const outV = primaryOutComp ? Math.abs(getComponentNodeVoltage(primaryOutComp, simulation)) : simulation.oscilloscopeVoltage;

  const observationRows: ObservationTrial[] = [
    {
      trial: 'Trial 1 (Sim)',
      supplyV: `${supplyVoltageV.toFixed(2)} V`,
      measuredI: `${totalCurrentMa.toFixed(2)} mA`,
      outputV: `${outV.toFixed(2)} V`,
      powerMw: `${totalPowerMw.toFixed(2)} mW`,
      remarks: simulation.hasShortCircuit ? 'Short circuit' : simulation.blownComponents.size > 0 ? 'Overload' : 'Verified OK',
      isBlank: false,
    },
  ];
  if (options.includeBlankObservations) {
    for (let i = 2; i <= 5; i++) {
      observationRows.push({
        trial: `Trial ${i} (Lab)`,
        supplyV: '',
        measuredI: '',
        outputV: '',
        powerMw: '',
        remarks: '',
        isBlank: true,
      });
    }
  }

  // --------------------------------------------------------------------------
  // 7. Truth Tables (auto-generated when logic gates are present)
  // --------------------------------------------------------------------------
  const truthTables: TruthTableSection[] = [];
  if (hasLogicGates) {
    const logicComps = components.filter(
      (c) => c.type === 'gate_and' || c.type === 'gate_or' || c.type === 'gate_not' || c.type === 'gate_xor'
    );
    const seenTypes = new Set<string>();
    for (const g of logicComps) {
      if (seenTypes.has(g.type)) continue;
      seenTypes.add(g.type);
      const des = designators.get(g.id) || 'U1';
      if (g.type === 'gate_not') {
        truthTables.push({
          title: `${des} — NOT Inverter (74HC04)`,
          booleanExpression: 'Y = A̅  (NOT A)',
          description: 'Output is logically inverted relative to Input A.',
          inputLabels: ['A'],
          outputLabels: ['Y'],
          rows: [
            { inputs: [0], outputs: [1] },
            { inputs: [1], outputs: [0] },
          ],
        });
      } else if (g.type === 'gate_and') {
        truthTables.push({
          title: `${des} — 2-Input AND Gate (74HC08)`,
          booleanExpression: 'Y = A · B',
          description: 'Output Y is HIGH (1) only when both inputs A and B are HIGH (1).',
          inputLabels: ['A', 'B'],
          outputLabels: ['Y'],
          rows: [
            { inputs: [0, 0], outputs: [0] },
            { inputs: [0, 1], outputs: [0] },
            { inputs: [1, 0], outputs: [0] },
            { inputs: [1, 1], outputs: [1] },
          ],
        });
      } else if (g.type === 'gate_or') {
        truthTables.push({
          title: `${des} — 2-Input OR Gate (74HC32)`,
          booleanExpression: 'Y = A + B',
          description: 'Output Y is HIGH (1) whenever at least one input is HIGH (1).',
          inputLabels: ['A', 'B'],
          outputLabels: ['Y'],
          rows: [
            { inputs: [0, 0], outputs: [0] },
            { inputs: [0, 1], outputs: [1] },
            { inputs: [1, 0], outputs: [1] },
            { inputs: [1, 1], outputs: [1] },
          ],
        });
      } else if (g.type === 'gate_xor') {
        truthTables.push({
          title: `${des} — 2-Input XOR Gate (74HC86)`,
          booleanExpression: 'Y = A ⊕ B = A̅B + AB̅',
          description: 'Output Y is HIGH (1) strictly when inputs A and B differ.',
          inputLabels: ['A', 'B'],
          outputLabels: ['Y'],
          rows: [
            { inputs: [0, 0], outputs: [0] },
            { inputs: [0, 1], outputs: [1] },
            { inputs: [1, 0], outputs: [1] },
            { inputs: [1, 1], outputs: [0] },
          ],
        });
      }
    }
  }

  // --------------------------------------------------------------------------
  // 8. Common Mistakes & Safety Checklist (tailored to components!)
  // --------------------------------------------------------------------------
  const safetyChecklist: SafetyItem[] = [
    {
      category: 'Short-Circuit Check',
      text: 'Before turning ON power, confirm the positive (+) and negative (-) supply rails are NOT bridged directly together.',
      critical: true,
    },
    {
      category: 'Ground Reference',
      text: 'Verify all common return paths share a single 0V reference (GND) to avoid floating node readings.',
      critical: false,
    },
  ];
  if (typeSet.has('led') || typeSet.has('rgb_led')) {
    safetyChecklist.push({
      category: 'LED Polarity & Resistor',
      text: 'Always place a series current-limiting resistor (e.g., 220Ω–470Ω for 9V) and connect Anode (long leg / +) toward supply positive.',
      critical: true,
    });
  }
  if (typeSet.has('capacitor')) {
    safetyChecklist.push({
      category: 'Electrolytic Polarity',
      text: 'Observe + / - polarity markings on electrolytic capacitors; reverse polarity or exceeding voltage rating causes venting/rupture.',
      critical: true,
    });
  }
  if (typeSet.has('relay') || typeSet.has('dc_motor')) {
    safetyChecklist.push({
      category: 'Inductive Flyback Protection',
      text: 'Add a reverse-biased flyback diode (1N4007) across relay coils or DC motors on physical breadboards to suppress inductive voltage spikes.',
      critical: true,
    });
  }
  if (typeSet.has('transistor_npn')) {
    safetyChecklist.push({
      category: 'BJT Pinout Check',
      text: 'Double-check Collector, Base, and Emitter pinout (flat face facing you for 2N2222: E-B-C) and always limit base current.',
      critical: false,
    });
  }
  if (typeSet.has('timer_555')) {
    safetyChecklist.push({
      category: 'NE555 Supply & Reset',
      text: 'Tie Pin 4 (RST) to Vcc when unused, keep Vcc within 4.5V–16V, and place a 0.01µF decoupling capacitor on Pin 5 (CV) for noise immunity.',
      critical: false,
    });
  }
  if (hasLogicGates) {
    safetyChecklist.push({
      category: 'Logic Voltage Levels',
      text: 'Keep CMOS/TTL logic gate inputs strictly within 0V–5V (avoid floating inputs by using pull-down/pull-up resistors).',
      critical: true,
    });
  }
  if (typeSet.has('resistor')) {
    safetyChecklist.push({
      category: 'Power Rating Margin',
      text: 'Ensure 1/4W (250mW) resistors stay below 180–200mW continuous dissipation to prevent thermal drift or scorching.',
      critical: false,
    });
  }
  safetyChecklist.push({
    category: 'Multimeter Connection',
    text: 'Measure voltage in PARALLEL across nodes; measure current strictly in SERIES with the branch (never across the supply!).',
    critical: false,
  });

  // --------------------------------------------------------------------------
  // 9. Auto-Drafted Result & Conclusion
  // --------------------------------------------------------------------------
  const statusSummary = simulation.hasShortCircuit
    ? 'a short-circuit fault condition requiring immediate current limiting'
    : simulation.blownComponents.size > 0
    ? `${simulation.blownComponents.size} overloaded/blown component(s) that exceeded safe ratings`
    : 'stable, safe steady-state operation with zero component overloads';

  const resultParagraph = `The circuit "${options.experimentTitle}" comprising ${components.length} components and ${wires.length} interconnections (${activeNodes} active electrical nodes) was assembled and simulated in ElectroLab using a ${supplyVoltageV.toFixed(2)}V source. Total measured branch current inflow was ${totalCurrentMa.toFixed(2)} mA with total power dissipation of ${totalPowerMw.toFixed(2)} mW, demonstrating ${statusSummary}.`;

  const conclusionParagraph = `All measured branch voltages and currents closely agree with theoretical predictions derived from ${
    hasLogicGates ? 'Boolean algebra truth tables and ' : ''
  }${typeSet.has('timer_555') ? 'NE555 RC timing equations and ' : ''}${
    typeSet.has('ac_source') && typeSet.has('inductor') ? 'AC RLC impedance/reactance theory and ' : ''
  }Ohm's and Kirchhoff's laws. Students should record physical breadboard measurements in the blank observation rows on Page 4 and compare percentage deviation against the simulated baseline to account for resistor tolerances (±5%) and contact resistance.`;

  // --------------------------------------------------------------------------
  // 10. Dynamic Viva Voce Questions & Answers (5–8 tailored questions)
  // --------------------------------------------------------------------------
  const vivaQuestions: VivaItem[] = [];

  if (typeSet.has('resistor') || typeSet.has('battery')) {
    vivaQuestions.push({
      question: "State Ohm's Law and identify its limitation.",
      answer:
        "Ohm's Law states V = I × R at constant temperature. It holds for linear ohmic conductors (resistors) but not for non-linear devices like diodes, LEDs, or transistors.",
    });
  }
  if (typeSet.has('led')) {
    vivaQuestions.push({
      question: 'Why must a series resistor always be connected with an LED?',
      answer:
        'Once forward voltage exceeds Vf (~2V), LED dynamic resistance drops sharply. Without a series resistor, excessive current burns out the p-n junction within milliseconds.',
    });
  }
  if (typeSet.has('resistor')) {
    vivaQuestions.push({
      question: 'What does a gold fourth color band signify on a 4-band resistor?',
      answer:
        'Gold represents a ±5% manufacturing tolerance around the nominal resistance encoded by the first three bands (digit 1, digit 2, and decimal multiplier).',
    });
  }
  if (typeSet.has('potentiometer')) {
    vivaQuestions.push({
      question: 'What is the difference between a rheostat and a potentiometer?',
      answer:
        'A potentiometer uses all three terminals as a variable voltage divider, whereas a rheostat uses only two terminals (one end + wiper) to vary current.',
    });
  }
  if (typeSet.has('capacitor')) {
    vivaQuestions.push({
      question: 'Define the RC time constant (τ) and its physical meaning.',
      answer:
        'τ = R × C (seconds). It is the time required for a charging capacitor to reach 63.2% of the supply voltage (or discharge to 36.8%). Full steady-state occurs at ~5τ.',
    });
  }
  if (typeSet.has('inductor') && typeSet.has('ac_source')) {
    vivaQuestions.push({
      question: 'What happens to impedance and current at resonance in a series RLC circuit?',
      answer:
        'At f₀ = 1/(2π√LC), inductive reactance equals capacitive reactance (XL = XC) and cancels out. Total impedance drops to its minimum (Z = R), maximizing current.',
    });
  }
  if (typeSet.has('timer_555')) {
    vivaQuestions.push({
      question: 'What are the internal comparator reference voltages inside an NE555 timer?',
      answer:
        'Three internal 5kΩ resistors form a voltage divider giving 1/3 Vcc (Trigger threshold) and 2/3 Vcc (Upper threshold). That resistor trio gave the IC its "555" name.',
    });
    vivaQuestions.push({
      question: 'Why is the NE555 astable duty cycle always greater than 50% without a diode?',
      answer:
        'Because the capacitor charges through (R1 + R2) but discharges only through R2. Charging time (tH) is therefore always longer than discharging time (tL).',
    });
  }
  if (typeSet.has('relay')) {
    vivaQuestions.push({
      question: 'Explain the purpose of COM, NO, and NC terminals on an SPDT relay.',
      answer:
        'COM is the moving pole. When the coil is OFF, COM connects to NC (Normally Closed). When energized, the electromagnet snaps COM onto NO (Normally Open).',
    });
    vivaQuestions.push({
      question: 'Why is a flyback diode placed across a relay coil in real hardware?',
      answer:
        'When coil current is suddenly cut, V = L(dI/dt) generates a large reverse voltage spike. The flyback diode safely recirculates this current to protect switches and transistors.',
    });
  }
  if (typeSet.has('ldr')) {
    vivaQuestions.push({
      question: 'How does the resistance of an LDR respond to increasing light intensity?',
      answer:
        'Resistance decreases nonlinearly with light: more incident photons liberate free electron-hole pairs in the CdS semiconductor, increasing conductivity.',
    });
  }
  if (typeSet.has('transistor_npn')) {
    vivaQuestions.push({
      question: 'Name the three operating regions of an NPN Bipolar Junction Transistor (BJT).',
      answer:
        'Cutoff (switch OFF, IB ≈ 0), Active (linear amplifier, IC = β·IB), and Saturation (switch fully ON, VCE ≈ 0.2V).',
    });
  }
  if (typeSet.has('gate_xor')) {
    vivaQuestions.push({
      question: 'Why is the XOR gate commonly used in digital adders and parity checkers?',
      answer:
        'XOR outputs 1 when inputs differ, which directly computes the binary Sum bit of a half-adder (S = A ⊕ B) and detects odd parity across input bits.',
    });
  }
  if (typeSet.has('gate_and') || typeSet.has('gate_or') || typeSet.has('gate_not')) {
    vivaQuestions.push({
      question: 'How do you convert a basic logic gate into its universal counterpart?',
      answer:
        'Adding a NOT inverter to the output of an AND gate yields NAND, and inverting an OR gate yields NOR—both universal gates capable of building any Boolean function.',
    });
  }
  if (typeSet.has('diode')) {
    vivaQuestions.push({
      question: 'What is the typical forward voltage drop of a silicon 1N4007 diode?',
      answer: 'Approximately 0.7V when forward-biased with typical milliampere currents.',
    });
  }
  if (typeSet.has('dc_motor')) {
    vivaQuestions.push({
      question: 'How can you reverse the rotation direction of a brushed DC motor?',
      answer: 'Simply reverse the DC polarity across its terminals (commonly done electronically using an H-bridge).',
    });
  }
  if (typeSet.has('fuse')) {
    vivaQuestions.push({
      question: 'Why is a fuse always connected in series on the positive/live line?',
      answer: 'So that an overcurrent fault melts the filament and physically disconnects power from the entire downstream load.',
    });
  }
  // Ensure at least 6 strong viva questions for any circuit
  const fallbackViva: VivaItem[] = [
    {
      question: "State Kirchhoff's Current Law (KCL) and Voltage Law (KVL).",
      answer:
        'KCL: The algebraic sum of currents entering any node equals zero (charge conservation). KVL: The sum of voltage rises and drops around any closed loop equals zero (energy conservation).',
    },
    {
      question: 'Why must a voltmeter have high input impedance while an ammeter has very low impedance?',
      answer:
        'Voltmeters connect in parallel and must draw negligible current so they do not load the node. Ammeters connect in series and must drop minimal voltage to preserve branch current.',
    },
    {
      question: 'What causes minor differences between simulated values and physical breadboard readings?',
      answer:
        'Resistor manufacturing tolerance (±5%), battery internal resistance, breadboard contact resistance, wire resistance, and multimeter burden voltage.',
    },
  ];
  for (const fv of fallbackViva) {
    if (vivaQuestions.length >= 6) break;
    if (!vivaQuestions.some((q) => q.question === fv.question)) {
      vivaQuestions.push(fv);
    }
  }

  return {
    options,
    designators,
    totalComponents: components.length,
    totalWires: wires.length,
    activeNodes,
    supplyVoltageV,
    totalCurrentMa,
    totalPowerMw,
    hasLogicGates,
    hasShortCircuit: simulation.hasShortCircuit,
    circuitSummaryTags,
    theoryParagraphs,
    bomRows,
    bomGrandTotalDisplay,
    bomGrandTotalValue,
    currencySymbol,
    wiringRows,
    measurementRows,
    formulas,
    observationRows,
    truthTables,
    safetyChecklist,
    resultParagraph,
    conclusionParagraph,
    vivaQuestions: vivaQuestions.slice(0, 8),
  };
}
