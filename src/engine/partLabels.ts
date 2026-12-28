import { CircuitComponent, ComponentType } from '../types/circuit';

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
