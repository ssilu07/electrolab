import { ComponentType } from '../types/circuit';

export type IcPinRole = 'power' | 'ground' | 'input' | 'output' | 'control';

export interface IcPinInfo {
  number: number;
  name: string;
  role: IcPinRole;
  description: string;
  /** Optional mapping to the simulator pinDefId on this component */
  simPinId?: string;
}

export interface IcPinoutSpec {
  type: ComponentType;
  partNumber: string;
  packageName: 'DIP-8' | 'DIP-14';
  subtitle: string;
  formula?: string;
  expression?: string;
  vccRange: string;
  pinCount: 8 | 14;
  /** Pins in datasheet order: 1..pinCount */
  pins: IcPinInfo[];
}

const quad2InputGatePins = (gateSymbol: string, gateLabel: string): IcPinInfo[] => [
  { number: 1, name: 'IN 1A', role: 'input', description: `Gate 1 Input A (active in simulator) — feed 0V (LOW) or 5V (HIGH).`, simPinId: 'in1' },
  { number: 2, name: 'IN 1B', role: 'input', description: `Gate 1 Input B (active in simulator) — feed 0V (LOW) or 5V (HIGH).`, simPinId: 'in2' },
  { number: 3, name: 'OUT 1Y', role: 'output', description: `Gate 1 Output Y = ${gateSymbol} (active in simulator).`, simPinId: 'out' },
  { number: 4, name: 'IN 2A', role: 'input', description: `Gate 2 Input A (${gateLabel} channel 2).` },
  { number: 5, name: 'IN 2B', role: 'input', description: `Gate 2 Input B (${gateLabel} channel 2).` },
  { number: 6, name: 'OUT 2Y', role: 'output', description: `Gate 2 Output Y (${gateLabel} channel 2).` },
  { number: 7, name: 'GND', role: 'ground', description: 'Ground reference (0V).' },
  { number: 8, name: 'OUT 3Y', role: 'output', description: `Gate 3 Output Y (${gateLabel} channel 3).` },
  { number: 9, name: 'IN 3A', role: 'input', description: `Gate 3 Input A (${gateLabel} channel 3).` },
  { number: 10, name: 'IN 3B', role: 'input', description: `Gate 3 Input B (${gateLabel} channel 3).` },
  { number: 11, name: 'OUT 4Y', role: 'output', description: `Gate 4 Output Y (${gateLabel} channel 4).` },
  { number: 12, name: 'IN 4A', role: 'input', description: `Gate 4 Input A (${gateLabel} channel 4).` },
  { number: 13, name: 'IN 4B', role: 'input', description: `Gate 4 Input B (${gateLabel} channel 4).` },
  { number: 14, name: 'VCC', role: 'power', description: 'Positive supply voltage (+2V to +6V; 5V typical).' },
];

export const IC_PINOUTS: Partial<Record<ComponentType, IcPinoutSpec>> = {
  gate_and: {
    type: 'gate_and',
    partNumber: '74HC08',
    packageName: 'DIP-14',
    subtitle: 'Quad 2-Input AND Gate',
    expression: 'Y = A · B',
    vccRange: '2V–6V (5V typ.)',
    pinCount: 14,
    pins: quad2InputGatePins('A · B', 'AND'),
  },
  gate_or: {
    type: 'gate_or',
    partNumber: '74HC32',
    packageName: 'DIP-14',
    subtitle: 'Quad 2-Input OR Gate',
    expression: 'Y = A + B',
    vccRange: '2V–6V (5V typ.)',
    pinCount: 14,
    pins: quad2InputGatePins('A + B', 'OR'),
  },
  gate_not: {
    type: 'gate_not',
    partNumber: '74HC04',
    packageName: 'DIP-14',
    subtitle: 'Hex Schmitt / Logic Inverter',
    expression: 'Y = A′ (NOT A)',
    vccRange: '2V–6V (5V typ.)',
    pinCount: 14,
    pins: [
      { number: 1, name: 'IN 1A', role: 'input', description: 'Inverter 1 Input A (active in simulator).', simPinId: 'in' },
      { number: 2, name: 'OUT 1Y', role: 'output', description: 'Inverter 1 Output Y = NOT A (active in simulator).', simPinId: 'out' },
      { number: 3, name: 'IN 2A', role: 'input', description: 'Inverter 2 Input A.' },
      { number: 4, name: 'OUT 2Y', role: 'output', description: 'Inverter 2 Output Y.' },
      { number: 5, name: 'IN 3A', role: 'input', description: 'Inverter 3 Input A.' },
      { number: 6, name: 'OUT 3Y', role: 'output', description: 'Inverter 3 Output Y.' },
      { number: 7, name: 'GND', role: 'ground', description: 'Ground reference (0V).' },
      { number: 8, name: 'OUT 4Y', role: 'output', description: 'Inverter 4 Output Y.' },
      { number: 9, name: 'IN 4A', role: 'input', description: 'Inverter 4 Input A.' },
      { number: 10, name: 'OUT 5Y', role: 'output', description: 'Inverter 5 Output Y.' },
      { number: 11, name: 'IN 5A', role: 'input', description: 'Inverter 5 Input A.' },
      { number: 12, name: 'OUT 6Y', role: 'output', description: 'Inverter 6 Output Y.' },
      { number: 13, name: 'IN 6A', role: 'input', description: 'Inverter 6 Input A.' },
      { number: 14, name: 'VCC', role: 'power', description: 'Positive supply voltage (+2V to +6V; 5V typical).' },
    ],
  },
  gate_xor: {
    type: 'gate_xor',
    partNumber: '74HC86',
    packageName: 'DIP-14',
    subtitle: 'Quad 2-Input XOR Gate',
    expression: 'Y = A ⊕ B',
    vccRange: '2V–6V (5V typ.)',
    pinCount: 14,
    pins: quad2InputGatePins('A ⊕ B', 'XOR'),
  },
  timer_555: {
    type: 'timer_555',
    partNumber: 'NE555',
    packageName: 'DIP-8',
    subtitle: 'Precision Timer / Oscillator',
    formula: 'f = 1.44 / ((R1 + 2·R2) · C1)',
    vccRange: '4.5V–16V (9V typ.)',
    pinCount: 8,
    pins: [
      { number: 1, name: 'GND', role: 'ground', description: 'Ground reference (0V).', simPinId: 'gnd' },
      { number: 2, name: 'TRIG', role: 'input', description: 'Trigger input — pulls OUT HIGH when voltage drops below ⅓ VCC.', simPinId: 'trig' },
      { number: 3, name: 'OUT', role: 'output', description: 'Square-wave output (drives LEDs, buzzers, or logic clocks).', simPinId: 'out' },
      { number: 4, name: 'RST', role: 'control', description: 'Active-LOW Reset — tie to VCC for normal operation; <0.7V forces OUT LOW.', simPinId: 'rst' },
      { number: 5, name: 'CV', role: 'control', description: 'Control Voltage (⅔ VCC internal divider; bypass with 10nF cap to GND).', simPinId: 'ctrl' },
      { number: 6, name: 'THR', role: 'input', description: 'Threshold input — pulls OUT LOW & discharges C1 when above ⅔ VCC.', simPinId: 'thres' },
      { number: 7, name: 'DIS', role: 'control', description: 'Discharge open-collector pin — pulls capacitor C1 to GND when OUT is LOW.', simPinId: 'disch' },
      { number: 8, name: 'VCC', role: 'power', description: 'Positive power supply (+4.5V to +16V).', simPinId: 'vcc' },
    ],
  },
};

export function isLogicOrTimerType(type: ComponentType): boolean {
  return type in IC_PINOUTS;
}
