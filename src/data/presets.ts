// ============================================================================
// ElectroCraft Ready-to-Run Preset Circuits
// ============================================================================

import { CircuitComponent, CircuitWire } from '../types/circuit';
import { billingService, SENSORS_PACK_ID } from '../services/billingService';

export interface CircuitPreset {
  id: string;
  name: string;
  description: string;
  category: string;
  isPro?: boolean;
  packId?: string;
  formula?: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
}

export function canAccessPreset(preset: CircuitPreset): boolean {
  if (!preset.isPro) return true;
  if (preset.category === 'Sensors' || preset.packId === SENSORS_PACK_ID) {
    return billingService.hasSensorsPack();
  }
  return billingService.canAccessPreset(preset);
}

export const PRESET_CIRCUITS: CircuitPreset[] = [
  {
    id: 'led-dimmer',
    name: 'Potentiometer LED Dimmer',
    category: 'Analog',
    description: 'Smoothly adjust LED brightness in real-time with an analog rotary potentiometer voltage divider.',
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'pot1', type: 'potentiometer', x: -1, y: 0, rotation: 0, properties: { resistance: 10000, sliderValue: 0.65 } },
      { id: 'res1', type: 'resistor', x: 5, y: -2, rotation: 0, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 9, y: 0, rotation: 90, properties: { color: 'amber' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'pot1:a', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:neg', toPinId: 'pot1:b', color: '#64748b', current: 0 },
      { id: 'w3', fromPinId: 'pot1:w', toPinId: 'res1:p1', color: '#f59e0b', current: 0 },
      { id: 'w4', fromPinId: 'res1:p2', toPinId: 'led1:anode', color: '#f59e0b', current: 0 },
      { id: 'w5', fromPinId: 'led1:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w6', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'logic-vault-lock-and',
    name: '2-Key Vault Lock (AND Gate)',
    category: 'Digital',
    isPro: true,
    packId: 'electrolab_pack_logic',
    formula: 'UNLOCK = A · B  |  LOCK = (A · B)′',
    description: 'Dual-key security vault! The green UNLOCKED LED lights ONLY when both Key A and Key B are ON, while the red LOCKED LED turns off.',
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_a', type: 'switch', x: -5, y: -3, rotation: 0, properties: { closed: true, label: 'KEY A' } },
      { id: 'sw_b', type: 'switch', x: -5, y: 3, rotation: 0, properties: { closed: true, label: 'KEY B' } },
      { id: 'and1', type: 'gate_and', x: 1, y: 0, rotation: 0, properties: {} },
      { id: 'not1', type: 'gate_not', x: 5, y: -4, rotation: 0, properties: {} },
      { id: 'r_unlock', type: 'resistor', x: 6, y: 1, rotation: 0, properties: { resistance: 220 } },
      { id: 'led_unlock', type: 'led', x: 10, y: 1, rotation: 0, properties: { color: 'green' } },
      { id: 'r_lock', type: 'resistor', x: 9, y: -4, rotation: 0, properties: { resistance: 220 } },
      { id: 'led_lock', type: 'led', x: 13, y: -4, rotation: 0, properties: { color: 'red' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 6, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw_a:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:pos', toPinId: 'sw_b:p1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'sw_a:p2', toPinId: 'and1:in1', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'sw_b:p2', toPinId: 'and1:in2', color: '#38bdf8', current: 0 },
      { id: 'w5', fromPinId: 'and1:out', toPinId: 'r_unlock:p1', color: '#22c55e', current: 0 },
      { id: 'w6', fromPinId: 'r_unlock:p2', toPinId: 'led_unlock:anode', color: '#22c55e', current: 0 },
      { id: 'w7', fromPinId: 'led_unlock:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'and1:out', toPinId: 'not1:in', color: '#f59e0b', current: 0 },
      { id: 'w9', fromPinId: 'not1:out', toPinId: 'r_lock:p1', color: '#ef4444', current: 0 },
      { id: 'w10', fromPinId: 'r_lock:p2', toPinId: 'led_lock:anode', color: '#ef4444', current: 0 },
      { id: 'w11', fromPinId: 'led_lock:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w12', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'logic-exclusive-or',
    name: 'Staircase Two-Way Switch (XOR Gate)',
    category: 'Digital',
    isPro: true,
    packId: 'electrolab_pack_logic',
    formula: 'LAMP = A ⊕ B',
    description: 'Flip either the downstairs or upstairs switch to toggle the hallway lamp — real-world 74HC86 Exclusive-OR logic.',
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw1', type: 'switch', x: -5, y: -3, rotation: 0, properties: { closed: true, label: 'FLOOR 1' } },
      { id: 'sw2', type: 'switch', x: -5, y: 3, rotation: 0, properties: { closed: false, label: 'FLOOR 2' } },
      { id: 'xor1', type: 'gate_xor', x: 2, y: 0, rotation: 0, properties: {} },
      { id: 'r_out', type: 'resistor', x: 7, y: 0, rotation: 0, properties: { resistance: 220 } },
      { id: 'led1', type: 'led', x: 11, y: 0, rotation: 0, properties: { color: 'blue' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 6, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:pos', toPinId: 'sw2:p1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'sw1:p2', toPinId: 'xor1:in1', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'sw2:p2', toPinId: 'xor1:in2', color: '#38bdf8', current: 0 },
      { id: 'w5', fromPinId: 'xor1:out', toPinId: 'r_out:p1', color: '#22c55e', current: 0 },
      { id: 'w6', fromPinId: 'r_out:p2', toPinId: 'led1:anode', color: '#22c55e', current: 0 },
      { id: 'w7', fromPinId: 'led1:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'logic-night-inverter-not',
    name: 'Automated Night Inverter (NOT Gate)',
    category: 'Digital',
    isPro: true,
    packId: 'electrolab_pack_logic',
    formula: 'LAMP = A′  (74HC04)',
    description: 'Smart streetlight inverter! When the Daylight switch is OFF (0V = Night), the NOT gate drives the amber LED ON automatically.',
    components: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_day', type: 'switch', x: -4, y: 0, rotation: 0, properties: { closed: false, label: 'DAYLIGHT' } },
      { id: 'not1', type: 'gate_not', x: 2, y: 0, rotation: 0, properties: {} },
      { id: 'r_out', type: 'resistor', x: 7, y: 0, rotation: 0, properties: { resistance: 220 } },
      { id: 'led_lamp', type: 'led', x: 11, y: 0, rotation: 0, properties: { color: 'yellow' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw_day:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'sw_day:p2', toPinId: 'not1:in', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'not1:out', toPinId: 'r_out:p1', color: '#f59e0b', current: 0 },
      { id: 'w4', fromPinId: 'r_out:p2', toPinId: 'led_lamp:anode', color: '#f59e0b', current: 0 },
      { id: 'w5', fromPinId: 'led_lamp:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w6', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'logic-half-adder',
    name: 'Half-Adder Logic Demo (XOR + AND)',
    category: 'Digital',
    isPro: true,
    packId: 'electrolab_pack_logic',
    formula: 'SUM = A ⊕ B  |  CARRY = A · B',
    description: 'Core binary arithmetic building block! Combines XOR (green SUM LED) and AND (red CARRY LED) to compute 1-bit binary addition.',
    components: [
      { id: 'bat1', type: 'battery', x: -11, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_a', type: 'switch', x: -6, y: -3, rotation: 0, properties: { closed: true, label: 'BIT A' } },
      { id: 'sw_b', type: 'switch', x: -6, y: 3, rotation: 0, properties: { closed: true, label: 'BIT B' } },
      { id: 'xor1', type: 'gate_xor', x: 1, y: -3, rotation: 0, properties: {} },
      { id: 'and1', type: 'gate_and', x: 1, y: 3, rotation: 0, properties: {} },
      { id: 'r_sum', type: 'resistor', x: 6, y: -3, rotation: 0, properties: { resistance: 220 } },
      { id: 'led_sum', type: 'led', x: 10, y: -3, rotation: 0, properties: { color: 'green' } },
      { id: 'r_carry', type: 'resistor', x: 6, y: 3, rotation: 0, properties: { resistance: 220 } },
      { id: 'led_carry', type: 'led', x: 10, y: 3, rotation: 0, properties: { color: 'red' } },
      { id: 'gnd1', type: 'ground', x: -11, y: 6, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'sw_a:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'bat1:pos', toPinId: 'sw_b:p1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'sw_a:p2', toPinId: 'xor1:in1', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'sw_b:p2', toPinId: 'xor1:in2', color: '#06b6d4', current: 0 },
      { id: 'w5', fromPinId: 'sw_a:p2', toPinId: 'and1:in1', color: '#38bdf8', current: 0 },
      { id: 'w6', fromPinId: 'sw_b:p2', toPinId: 'and1:in2', color: '#06b6d4', current: 0 },
      { id: 'w7', fromPinId: 'xor1:out', toPinId: 'r_sum:p1', color: '#22c55e', current: 0 },
      { id: 'w8', fromPinId: 'r_sum:p2', toPinId: 'led_sum:anode', color: '#22c55e', current: 0 },
      { id: 'w9', fromPinId: 'led_sum:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w10', fromPinId: 'and1:out', toPinId: 'r_carry:p1', color: '#f59e0b', current: 0 },
      { id: 'w11', fromPinId: 'r_carry:p2', toPinId: 'led_carry:anode', color: '#f59e0b', current: 0 },
      { id: 'w12', fromPinId: 'led_carry:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w13', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'timer-555-oscillator',
    name: 'NE555 LED Blinker / Clock Pulse',
    category: 'Oscillators',
    isPro: true,
    packId: 'electrolab_pack_logic',
    formula: 'f = 1.44 / ((R1 + 2·R2) · C1) ≈ 2.65 Hz',
    description: 'Classic NE555 astable oscillator generating continuous square-wave clock pulses (~2.65 Hz, 59.5% duty cycle) with R1=4.7kΩ, R2=10kΩ, C1=22µF.',
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ic1', type: 'timer_555', x: 0, y: 0, rotation: 0, properties: {} },
      { id: 'r1', type: 'resistor', x: 6, y: -4, rotation: 90, properties: { resistance: 4700 } },
      { id: 'r2', type: 'resistor', x: 6, y: 0, rotation: 90, properties: { resistance: 10000 } },
      { id: 'c1', type: 'capacitor', x: 6, y: 4, rotation: 90, properties: { capacitance: 22e-6 } },
      { id: 'r_led', type: 'resistor', x: -6, y: 4, rotation: 0, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: -2, y: 4, rotation: 0, properties: { color: 'green' } },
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
      { id: 'w11', fromPinId: 'ic1:out', toPinId: 'r_led:p1', color: '#22c55e', current: 0 },
      { id: 'w12', fromPinId: 'r_led:p2', toPinId: 'led1:anode', color: '#22c55e', current: 0 },
      { id: 'w13', fromPinId: 'led1:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w14', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'ac-rlc-resonance',
    name: 'AC RLC Resonant Circuit & Filter',
    category: 'AC / RF',
    description: 'AC Signal Generator driving a series Inductor and Capacitor circuit demonstrating resonance and phase shifts.',
    components: [
      { id: 'ac1', type: 'ac_source', x: -8, y: 0, rotation: 90, properties: { voltage: 8.0, frequency: 120, waveType: 'sine' } },
      { id: 'ind1', type: 'inductor', x: -2, y: -4, rotation: 0, properties: { inductance: 0.02 } },
      { id: 'cap1', type: 'capacitor', x: 4, y: -4, rotation: 0, properties: { capacitance: 47e-6 } },
      { id: 'res1', type: 'resistor', x: 8, y: 0, rotation: 90, properties: { resistance: 100 } },
      { id: 'gnd1', type: 'ground', x: -8, y: 4, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'ac1:pos', toPinId: 'ind1:p1', color: '#06b6d4', current: 0 },
      { id: 'w2', fromPinId: 'ind1:p2', toPinId: 'cap1:pos', color: '#06b6d4', current: 0 },
      { id: 'w3', fromPinId: 'cap1:neg', toPinId: 'res1:p1', color: '#06b6d4', current: 0 },
      { id: 'w4', fromPinId: 'res1:p2', toPinId: 'ac1:neg', color: '#64748b', current: 0 },
      { id: 'w5', fromPinId: 'ac1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'relay-latching-alarm',
    name: 'Relay Latching Security Alarm',
    category: 'Electromechanical',
    description: 'Press the push-button trigger: the electromechanical SPDT relay energizes and latches itself ON, continuously sounding the alarm!',
    components: [
      { id: 'bat1', type: 'battery', x: -10, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'btn1', type: 'pushbutton', x: -5, y: -4, rotation: 0, properties: { closed: false } },
      { id: 'rly1', type: 'relay', x: 1, y: 0, rotation: 0, properties: {} },
      { id: 'buzzer1', type: 'buzzer', x: 7, y: 2, rotation: 0, properties: {} },
      { id: 'res1', type: 'resistor', x: 7, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 11, y: -3, rotation: 0, properties: { color: 'red' } },
      { id: 'gnd1', type: 'ground', x: -10, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'btn1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'btn1:p2', toPinId: 'rly1:coil1', color: '#ef4444', current: 0 },
      { id: 'w3', fromPinId: 'rly1:coil2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w4', fromPinId: 'bat1:pos', toPinId: 'rly1:com', color: '#ef4444', current: 0 },
      { id: 'w5', fromPinId: 'rly1:no', toPinId: 'rly1:coil1', color: '#f59e0b', current: 0 }, // Latching loop!
      { id: 'w6', fromPinId: 'rly1:no', toPinId: 'buzzer1:pos', color: '#f59e0b', current: 0 },
      { id: 'w7', fromPinId: 'buzzer1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w8', fromPinId: 'rly1:no', toPinId: 'res1:p1', color: '#f59e0b', current: 0 },
      { id: 'w9', fromPinId: 'res1:p2', toPinId: 'led1:anode', color: '#f59e0b', current: 0 },
      { id: 'w10', fromPinId: 'led1:cathode', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w11', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
  {
    id: 'transistor-dark-detector',
    name: 'Transistor Nightlight Detector',
    category: 'Sensors',
    isPro: true,
    packId: SENSORS_PACK_ID,
    description: 'Automatic nightlight utilizing an LDR light sensor and an NPN BJT switch.',
    components: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'ldr1', type: 'ldr', x: -2, y: -3, rotation: 0, properties: { sliderValue: 0.15 } },
      { id: 'r_div', type: 'resistor', x: -2, y: 2, rotation: 90, properties: { resistance: 10000 } },
      { id: 'q1', type: 'transistor_npn', x: 2, y: 2, rotation: 0, properties: {} },
      { id: 'r_led', type: 'resistor', x: 2, y: -3, rotation: 90, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 6, y: -1, rotation: 90, properties: { color: 'green' } },
      { id: 'gnd1', type: 'ground', x: -8, y: 5, rotation: 0, properties: {} },
    ],
    wires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'ldr1:p1', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'ldr1:p2', toPinId: 'r_div:p1', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'r_div:p1', toPinId: 'q1:b', color: '#38bdf8', current: 0 },
      { id: 'w4', fromPinId: 'r_div:p2', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w5', fromPinId: 'bat1:pos', toPinId: 'r_led:p1', color: '#ef4444', current: 0 },
      { id: 'w6', fromPinId: 'r_led:p2', toPinId: 'led1:anode', color: '#22c55e', current: 0 },
      { id: 'w7', fromPinId: 'led1:cathode', toPinId: 'q1:c', color: '#22c55e', current: 0 },
      { id: 'w8', fromPinId: 'q1:e', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
      { id: 'w9', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
  },
];
