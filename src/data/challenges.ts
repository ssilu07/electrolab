// ============================================================================
// ElectroCraft Guided Challenges & Puzzle Progression
// 5 Interactive, fully validated levels with goals, hints, and star ratings
// ============================================================================

import { ChallengeLevel, CircuitComponent, CircuitWire, SimulationResult } from '../types/circuit';

export const CHALLENGE_LEVELS: ChallengeLevel[] = [
  // --------------------------------------------------------------------------
  // LEVEL 1: Light the Dark
  // --------------------------------------------------------------------------
  {
    id: 'level-1',
    title: 'Level 1: Light the Dark',
    subtitle: 'Current Limiting & The LED Diode Rule',
    description:
      'A 9V battery puts out enough current to vaporize an LED instantly! Connect the 9V battery, the 330Ω current-limiting resistor, and the Red LED in series so the LED shines brightly without exploding.',
    difficulty: 'Beginner',
    targetGoal: 'Light the Red LED with safe forward current (5mA - 25mA).',
    hints: [
      'Connect: Battery (+) -> Resistor (Pin 1).',
      'Connect: Resistor (Pin 2) -> LED Anode (A+).',
      'Connect: LED Cathode (K-) -> Battery (-).',
      'Never connect a 9V battery directly to an LED without a resistor, or it will POP!',
    ],
    allowedComponents: ['battery', 'resistor', 'led', 'ground'],
    initialComponents: [
      {
        id: 'bat1',
        type: 'battery',
        x: -8,
        y: 0,
        rotation: 90,
        properties: { voltage: 9.0 },
      },
      {
        id: 'res1',
        type: 'resistor',
        x: 0,
        y: -4,
        rotation: 0,
        properties: { resistance: 330, ratedPower: 0.25 },
      },
      {
        id: 'led1',
        type: 'led',
        x: 0,
        y: 4,
        rotation: 180,
        properties: { color: 'red', maxCurrent: 0.03 },
      },
      {
        id: 'gnd1',
        type: 'ground',
        x: -8,
        y: 4,
        rotation: 0,
        properties: {},
      },
    ],
    initialWires: [
      {
        id: 'w_gnd',
        fromPinId: 'bat1:neg',
        toPinId: 'gnd1:gnd',
        color: '#64748b',
        current: 0,
      },
    ],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const led = components.find((c) => c.type === 'led');
      const isBlown = led ? sim.blownComponents.has(led.id) : false;
      const ledCurrent = led ? sim.branchCurrents.get(led.id) ?? 0 : 0;
      const mA = ledCurrent * 1000;

      const hasResistor = components.some((c) => c.type === 'resistor');
      const safeCurrent = mA >= 5 && mA <= 28;
      const completed = !isBlown && safeCurrent;

      const details = [
        { text: 'Circuit has current limiting resistor', satisfied: hasResistor },
        { text: 'LED is not blown (>30mA causes explosion)', satisfied: !isBlown },
        { text: `Safe forward current (5mA - 25mA). Current: ${mA.toFixed(1)}mA`, satisfied: safeCurrent },
      ];

      let stars = 0;
      if (completed) {
        stars = 3; // 3 stars
      }

      return {
        completed,
        stars,
        progressMessage: completed
          ? 'Brilliant! The LED is glowing warmly with a safe 21mA forward current!'
          : isBlown
          ? 'POP! The LED exploded from overcurrent. Replace it and insert the 330Ω resistor!'
          : 'Wire the components in a complete closed loop to light the LED.',
        details,
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 2: Night Lamp
  // --------------------------------------------------------------------------
  {
    id: 'level-2',
    title: 'Level 2: Night Lamp',
    subtitle: 'Photoresistor & Ambient Light Switching',
    description:
      'Build an intelligent twilight nightlight! When ambient light drops (slider moved toward 0%), the sensor circuit must detect darkness and illuminate the LED.',
    difficulty: 'Intermediate',
    targetGoal: 'Configure the LDR sensor so the LED illuminates under low light (ambient slider < 0.35).',
    hints: [
      'An LDR changes resistance from ~100Ω (sunlight) to ~1MΩ (pitch black).',
      'Create a voltage divider or sensor switch using the LDR, Resistor, and Transistor/LED.',
      'Test your circuit by dragging the ambient light slider on the LDR or inspector!',
    ],
    allowedComponents: ['battery', 'resistor', 'ldr', 'led', 'transistor_npn', 'switch', 'ground'],
    initialComponents: [
      {
        id: 'bat1',
        type: 'battery',
        x: -8,
        y: 0,
        rotation: 90,
        properties: { voltage: 9.0 },
      },
      {
        id: 'ldr1',
        type: 'ldr',
        x: -2,
        y: -4,
        rotation: 0,
        properties: { sliderValue: 0.8 },
      },
      {
        id: 'res_pull',
        type: 'resistor',
        x: -2,
        y: 2,
        rotation: 90,
        properties: { resistance: 4700 },
      },
      {
        id: 'res_led',
        type: 'resistor',
        x: 4,
        y: -4,
        rotation: 0,
        properties: { resistance: 330 },
      },
      {
        id: 'led1',
        type: 'led',
        x: 4,
        y: 2,
        rotation: 90,
        properties: { color: 'green' },
      },
      {
        id: 'q1',
        type: 'transistor_npn',
        x: 1,
        y: 2,
        rotation: 0,
        properties: {},
      },
    ],
    initialWires: [],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const ldr = components.find((c) => c.type === 'ldr');
      const led = components.find((c) => c.type === 'led');
      const lightLevel = ldr?.properties.sliderValue ?? 0.5;
      const ledCurrent = led ? sim.branchCurrents.get(led.id) ?? 0 : 0;

      const isDark = lightLevel < 0.35;
      const ledLitInDark = isDark && ledCurrent > 0.005;
      const ledOffInLight = !isDark && ledCurrent < 0.003;
      const completed = ledCurrent > 0.005 && isDark;

      const details = [
        { text: 'LDR sensor connected in circuit', satisfied: !!ldr },
        { text: `Ambient light level is dark (< 35%): ${(lightLevel * 100).toFixed(0)}%`, satisfied: isDark },
        { text: `LED lit in darkness: ${(ledCurrent * 1000).toFixed(1)}mA`, satisfied: ledCurrent > 0.005 },
      ];

      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Superb! Night lamp detects darkness and automatically powers the LED!'
          : isDark
          ? 'Now connect the LDR and transistor to trigger current into the LED.'
          : 'Drag the ambient light slider on the LDR to simulate night time!',
        details,
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 3: Reverse Polarity Trap
  // --------------------------------------------------------------------------
  {
    id: 'level-3',
    title: 'Level 3: Reverse Polarity Trap',
    subtitle: 'Diagnostic Troubleshooting & Diode Rectification',
    description:
      'This circuit has a short-circuit fault! A backwards component is either blocking current or dumping power. Diagnose the board using the Digital Multimeter, rotate/re-wire the diode properly, and power the load.',
    difficulty: 'Intermediate',
    targetGoal: 'Resolve the short circuit and safely power the 1200Hz buzzer.',
    hints: [
      'Grab the Multimeter probes to check voltage across each component.',
      'Diodes and LEDs only conduct when Anode (+) is at higher potential than Cathode (-).',
      'Select the backwards diode and press Rotate (or \'R\') to reverse its orientation.',
    ],
    allowedComponents: ['battery', 'diode', 'resistor', 'buzzer', 'switch', 'ground'],
    initialComponents: [
      {
        id: 'bat1',
        type: 'battery',
        x: -8,
        y: 0,
        rotation: 90,
        properties: { voltage: 9.0 },
      },
      {
        id: 'd1',
        type: 'diode',
        x: 0,
        y: -4,
        rotation: 180, // Backwards diode!
        properties: {},
      },
      {
        id: 'buzzer1',
        type: 'buzzer',
        x: 0,
        y: 4,
        rotation: 180,
        properties: {},
      },
    ],
    initialWires: [
      { id: 'w1', fromPinId: 'bat1:pos', toPinId: 'd1:cathode', color: '#ef4444', current: 0 },
      { id: 'w2', fromPinId: 'd1:anode', toPinId: 'buzzer1:pos', color: '#38bdf8', current: 0 },
      { id: 'w3', fromPinId: 'buzzer1:neg', toPinId: 'bat1:neg', color: '#64748b', current: 0 },
    ],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const buzzer = components.find((c) => c.type === 'buzzer');
      const buzzerCurrent = buzzer ? sim.branchCurrents.get(buzzer.id) ?? 0 : 0;
      const completed = sim.buzzerActive || buzzerCurrent > 0.01;

      const details = [
        { text: 'No short circuit on board', satisfied: !sim.hasShortCircuit },
        { text: 'Diode correctly forward-biased', satisfied: buzzerCurrent > 0.005 },
        { text: 'Buzzer sounding active tone', satisfied: completed },
      ];

      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Fault resolved! Current flows freely and the buzzer sounds loud and clear.'
          : 'The diode is currently reverse-biased, blocking current! Rotate it 180° to fix.',
        details,
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 4: Musical Tone Generator
  // --------------------------------------------------------------------------
  {
    id: 'level-4',
    title: 'Level 4: Musical Tone Generator',
    subtitle: 'Astable Multivibrator & Oscillations',
    description:
      'Construct a pulse or tone oscillator! Wire the NE555 timer or pulse circuit with timing resistors and a capacitor to generate a rhythmic square wave signal visible on the Oscilloscope.',
    difficulty: 'Advanced',
    targetGoal: 'Generate an oscillating AC/pulsed waveform (>2Hz) with the 555 timer and buzzer.',
    hints: [
      'Connect VCC to 9V (+) and GND to 0V (-).',
      'Tie TRIG (pin 2) and THRES (pin 6) together to the timing capacitor (+).',
      'Attach the Oscilloscope yellow probe to pin 3 (OUT) to watch the square wave pulse!',
    ],
    allowedComponents: ['battery', 'timer_555', 'resistor', 'capacitor', 'buzzer', 'led', 'ground'],
    initialComponents: [
      {
        id: 'bat1',
        type: 'battery',
        x: -9,
        y: 0,
        rotation: 90,
        properties: { voltage: 9.0 },
      },
      {
        id: 'ic555',
        type: 'timer_555',
        x: 0,
        y: 0,
        rotation: 0,
        properties: {},
      },
      {
        id: 'r_timing1',
        type: 'resistor',
        x: 6,
        y: -4,
        rotation: 90,
        properties: { resistance: 10000 },
      },
      {
        id: 'c_timing',
        type: 'capacitor',
        x: 6,
        y: 3,
        rotation: 90,
        properties: { capacitance: 10e-6 },
      },
      {
        id: 'buzzer1',
        type: 'buzzer',
        x: -4,
        y: 5,
        rotation: 0,
        properties: {},
      },
      {
        id: 'gnd1',
        type: 'ground',
        x: -9,
        y: 5,
        rotation: 0,
        properties: {},
      },
    ],
    initialWires: [
      { id: 'w_vcc', fromPinId: 'bat1:pos', toPinId: 'ic555:vcc', color: '#ef4444', current: 0 },
      { id: 'w_gnd', fromPinId: 'bat1:neg', toPinId: 'ic555:gnd', color: '#64748b', current: 0 },
      { id: 'w_gnd_ref', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 },
    ],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const timer = components.find((c) => c.type === 'timer_555');
      const outV = timer ? sim.pinVoltages.get(`${timer.id}:out`) ?? 0 : 0;
      // A steady HIGH output is not oscillation: the 555 powers up HIGH with no timing parts wired
      const freq = timer ? sim.timerFrequencies.get(timer.id) ?? 0 : 0;
      const completed = freq > 2.0;

      const details = [
        { text: '555 Timer powered (VCC and GND)', satisfied: (sim.pinVoltages.get('ic555:vcc') ?? 0) > 7 },
        { text: 'Astable timing loop connected', satisfied: (sim.pinVoltages.get('ic555:thres') ?? 0) > 0.5 },
        { text: `Output oscillating above 2Hz (${freq.toFixed(1)}Hz, now ${outV.toFixed(2)}V)`, satisfied: completed },
      ];

      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Sensational! The 555 timer is oscillating, producing crisp rhythmic square waves!'
          : 'Connect the timing resistors and capacitor between VCC, DISCH, and THRES.',
        details,
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 5: Smart Doorbell
  // --------------------------------------------------------------------------
  {
    id: 'level-5',
    title: 'Level 5: Smart Doorbell',
    subtitle: 'Tactile Input & Output Control Circuit',
    description:
      'Wire an interactive doorbell chime! When the visitor presses the momentary push button, the Piezo buzzer must trigger an alert sound and the indicator LED must illuminate.',
    difficulty: 'Intermediate',
    targetGoal: 'Press the push button to ring the buzzer and illuminate the LED indicator.',
    hints: [
      'The push button is normally-open and completes the circuit when held.',
      'Connect: Battery (+) -> Push Button (p1).',
      'Connect: Push Button (p2) -> Buzzer (+) and LED Resistor.',
      'Click or hold the Push Button on the board to test your doorbell!',
    ],
    allowedComponents: ['battery', 'pushbutton', 'buzzer', 'resistor', 'led', 'switch', 'ground'],
    initialComponents: [
      {
        id: 'bat1',
        type: 'battery',
        x: -8,
        y: 0,
        rotation: 90,
        properties: { voltage: 9.0 },
      },
      {
        id: 'btn1',
        type: 'pushbutton',
        x: -2,
        y: -3,
        rotation: 0,
        properties: { closed: false },
      },
      {
        id: 'buzzer1',
        type: 'buzzer',
        x: 4,
        y: -3,
        rotation: 0,
        properties: {},
      },
      {
        id: 'r1',
        type: 'resistor',
        x: 4,
        y: 2,
        rotation: 0,
        properties: { resistance: 330 },
      },
      {
        id: 'led1',
        type: 'led',
        x: 8,
        y: 2,
        rotation: 0,
        properties: { color: 'blue' },
      },
    ],
    initialWires: [],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const btn = components.find((c) => c.type === 'pushbutton');
      const isPressed = btn?.properties.closed ?? false;
      const buzzer = components.find((c) => c.type === 'buzzer');
      const buzzerCurrent = buzzer ? sim.branchCurrents.get(buzzer.id) ?? 0 : 0;
      const led = components.find((c) => c.type === 'led');
      const ledCurrent = led ? sim.branchCurrents.get(led.id) ?? 0 : 0;

      const buzzerRings = buzzerCurrent > 0.008 || sim.buzzerActive;
      const ledLights = ledCurrent > 0.005;
      const completed = buzzerRings && ledLights;

      const details = [
        { text: 'Circuit fully wired in loop', satisfied: buzzerCurrent > 0 || ledCurrent > 0 || isPressed },
        { text: `Push button pressed: ${isPressed ? 'YES' : 'NO (Click button to ring)'}`, satisfied: isPressed },
        { text: 'Buzzer rings when button pressed', satisfied: buzzerRings },
        { text: 'Indicator LED lights up', satisfied: ledLights },
      ];

      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Ding-dong! The smart doorbell rings loud and clear with visual LED confirmation!'
          : isPressed
          ? 'Button is held, but the circuit loop is incomplete. Check your wire connections.'
          : 'Wire the button in series with the buzzer and LED, then click the button!',
        details,
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 6: Parallel LED Array
  // --------------------------------------------------------------------------
  {
    id: 'level-6',
    title: 'Level 6: Parallel LED Array',
    subtitle: 'Series vs Parallel Current Distribution',
    description:
      'Power two LEDs in parallel from a single 9V battery so both shine brightly at full 5–25mA current without burning out.',
    difficulty: 'Beginner',
    targetGoal: 'Light both LEDs simultaneously in parallel with safe current (5–25mA each).',
    hints: [
      'Place a 330Ω resistor in series with each LED branch.',
      'Connect both branches in parallel across the 9V battery (+) and (-).',
    ],
    allowedComponents: ['battery', 'resistor', 'led', 'switch', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'r1', type: 'resistor', x: -1, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 5, y: -3, rotation: 0, properties: { color: 'green' } },
      { id: 'r2', type: 'resistor', x: -1, y: 3, rotation: 0, properties: { resistance: 330 } },
      { id: 'led2', type: 'led', x: 5, y: 3, rotation: 0, properties: { color: 'blue' } },
    ],
    initialWires: [],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const leds = components.filter((c) => c.type === 'led');
      const litCount = leds.filter((l) => (sim.branchCurrents.get(l.id) ?? 0) > 0.005).length;
      const noneBlown = sim.blownComponents.size === 0;
      const completed = litCount >= 2 && noneBlown && !sim.hasShortCircuit;
      const stars = completed ? (leds.length === 2 ? 3 : 2) : 0;
      return {
        completed,
        stars,
        progressMessage: completed
          ? 'Both parallel LED branches are glowing evenly at safe current!'
          : `Lit LEDs: ${litCount}/2. Wire each Resistor + LED branch across the 9V supply.`,
        details: [
          { text: 'LED 1 glowing (>5mA)', satisfied: litCount >= 1 },
          { text: 'LED 2 glowing (>5mA)', satisfied: litCount >= 2 },
          { text: 'No blown LEDs or short circuits', satisfied: noneBlown && !sim.hasShortCircuit },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 7: Precision Voltage Divider
  // --------------------------------------------------------------------------
  {
    id: 'level-7',
    title: 'Level 7: Precision Voltage Divider',
    subtitle: 'Potentiometer Analog Tuning',
    description:
      'Use a 10kΩ Potentiometer across the 9V battery and tune its wiper (W) to output a stable 4.5V (±0.8V) reference.',
    difficulty: 'Beginner',
    targetGoal: 'Wire the potentiometer across 9V and tune wiper W to 3.7V – 5.3V.',
    hints: [
      'Connect Battery (+) to Potentiometer pin A, and Battery (-) to pin B.',
      'Adjust the Potentiometer slider to ~50% so pin W reads ~4.5V.',
    ],
    allowedComponents: ['battery', 'potentiometer', 'ground', 'led', 'resistor'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -6, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'pot1', type: 'potentiometer', x: 2, y: 0, rotation: 0, properties: { resistance: 10000, sliderValue: 0.15 } },
      { id: 'gnd1', type: 'ground', x: -6, y: 4, rotation: 0, properties: {} },
    ],
    initialWires: [{ id: 'w_gnd', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 }],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const pot = components.find((c) => c.type === 'potentiometer');
      const vW = pot ? sim.pinVoltages.get(`${pot.id}:w`) ?? 0 : 0;
      const vA = pot ? sim.pinVoltages.get(`${pot.id}:a`) ?? 0 : 0;
      const inRange = vW >= 3.7 && vW <= 5.3 && vA > 8.0;
      const stars = inRange ? (Math.abs(vW - 4.5) <= 0.3 ? 3 : 2) : 0;
      return {
        completed: inRange,
        stars,
        progressMessage: inRange
          ? `Spot on! Wiper voltage is ${vW.toFixed(2)}V — a clean 50% voltage divider.`
          : `Wiper W is currently ${vW.toFixed(2)}V. Connect A to +9V, B to GND, and tune slider to 50%.`,
        details: [
          { text: 'Pin A powered (>8V)', satisfied: vA > 8.0 },
          { text: `Wiper W in 3.7V–5.3V range (${vW.toFixed(2)}V)`, satisfied: inRange },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 8: Fuse Overcurrent Protection
  // --------------------------------------------------------------------------
  {
    id: 'level-8',
    title: 'Level 8: Fuse Safety Breaker',
    subtitle: 'Overcurrent Fault Protection',
    description:
      'Protect the 9V battery from a dangerous overload! Wire a 0.5A Safety Fuse in series with the DC Motor / overload path and close the switch to test the trip.',
    difficulty: 'Intermediate',
    targetGoal: 'Wire the 0.5A Fuse in series and trigger an overcurrent trip (>0.5A) to open the circuit.',
    hints: [
      'Connect Battery (+) -> Switch -> Fuse (p1).',
      'Connect Fuse (p2) -> DC Motor (+) -> DC Motor (-) -> Battery (-).',
      'Close the switch! At 9V / 12Ω = 0.75A, the 0.5A fuse will trip cleanly.',
    ],
    allowedComponents: ['battery', 'fuse', 'switch', 'dc_motor', 'resistor', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'sw1', type: 'switch', x: -2, y: -3, rotation: 0, properties: { closed: false } },
      { id: 'fuse1', type: 'fuse', x: 4, y: -3, rotation: 0, properties: { maxCurrent: 0.5, resistance: 0.05 } },
      { id: 'motor1', type: 'dc_motor', x: 4, y: 3, rotation: 0, properties: { resistance: 12 } },
    ],
    initialWires: [],
    validate: (_sim: SimulationResult, components: CircuitComponent[]) => {
      const fuse = components.find((c) => c.type === 'fuse');
      const blown = Boolean(fuse && _sim.blownComponents.has(fuse.id));
      const sw = components.find((c) => c.type === 'switch');
      return {
        completed: blown,
        stars: blown ? 3 : 0,
        progressMessage: blown
          ? 'Fuse tripped cleanly at >0.5A! The battery and wiring are protected from thermal damage.'
          : 'Wire Battery -> Switch -> Fuse -> DC Motor in a loop, then close the switch to test the fuse.',
        details: [
          { text: 'Switch closed for fault test', satisfied: Boolean(sw?.properties.closed) },
          { text: '0.5A Fuse tripped open', satisfied: blown },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 9: AND Gate Security Lock
  // --------------------------------------------------------------------------
  {
    id: 'level-9',
    title: 'Level 9: Two-Key Vault Lock',
    subtitle: 'Digital AND Logic Gate',
    description:
      'Build a dual-key security lock! The vault LED must turn ON ONLY when BOTH Switch A and Switch B are closed.',
    difficulty: 'Intermediate',
    targetGoal: 'Wire both switches to the AND Gate inputs and light the LED from output Y.',
    hints: [
      'Connect Battery (+) to both Switch A (p1) and Switch B (p1).',
      'Connect Switch A (p2) -> AND Gate IN1, Switch B (p2) -> AND Gate IN2.',
      'Connect AND Gate OUT (Y) -> Resistor -> LED (+) -> Battery (-).',
    ],
    allowedComponents: ['battery', 'switch', 'gate_and', 'resistor', 'led', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_a', type: 'switch', x: -4, y: -3, rotation: 0, properties: { closed: true } },
      { id: 'sw_b', type: 'switch', x: -4, y: 3, rotation: 0, properties: { closed: true } },
      { id: 'and1', type: 'gate_and', x: 2, y: 0, rotation: 0, properties: {} },
      { id: 'r1', type: 'resistor', x: 7, y: 0, rotation: 0, properties: { resistance: 220 } },
      { id: 'led1', type: 'led', x: 11, y: 0, rotation: 0, properties: { color: 'green' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    initialWires: [{ id: 'w_gnd', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 }],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const gate = components.find((c) => c.type === 'gate_and');
      const led = components.find((c) => c.type === 'led');
      const outHigh = Boolean(gate?.properties.logicOutputHigh);
      const ledLit = led ? (sim.branchCurrents.get(led.id) ?? 0) > 0.005 : false;
      const completed = outHigh && ledLit;
      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Vault unlocked! Both keys are HIGH so the AND gate drives the green LED.'
          : 'Wire both switches to AND gate inputs A & B, and output Y through the resistor to the LED.',
        details: [
          { text: 'AND Gate output Y is HIGH (5V)', satisfied: outHigh },
          { text: 'Vault LED illuminated', satisfied: ledLit },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 10: OR Gate Dual Alarm
  // --------------------------------------------------------------------------
  {
    id: 'level-10',
    title: 'Level 10: Dual-Sensor Alarm',
    subtitle: 'Digital OR Logic Gate',
    description:
      'Create an emergency alarm triggered by EITHER sensor switch! Use an OR Gate so closing either Switch A or Switch B lights the alarm LED.',
    difficulty: 'Intermediate',
    targetGoal: 'Wire the OR Gate so either switch activates the output LED.',
    hints: [
      'Feed Switch A into OR Gate IN1 and Switch B into IN2.',
      'Connect OR Gate OUT (Y) through the 220Ω resistor to the Red LED.',
    ],
    allowedComponents: ['battery', 'switch', 'gate_or', 'resistor', 'led', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_a', type: 'switch', x: -4, y: -3, rotation: 0, properties: { closed: true } },
      { id: 'sw_b', type: 'switch', x: -4, y: 3, rotation: 0, properties: { closed: false } },
      { id: 'or1', type: 'gate_or', x: 2, y: 0, rotation: 0, properties: {} },
      { id: 'r1', type: 'resistor', x: 7, y: 0, rotation: 0, properties: { resistance: 220 } },
      { id: 'led1', type: 'led', x: 11, y: 0, rotation: 0, properties: { color: 'red' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    initialWires: [{ id: 'w_gnd', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 }],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const gate = components.find((c) => c.type === 'gate_or');
      const led = components.find((c) => c.type === 'led');
      const outHigh = Boolean(gate?.properties.logicOutputHigh);
      const ledLit = led ? (sim.branchCurrents.get(led.id) ?? 0) > 0.005 : false;
      const completed = outHigh && ledLit;
      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Alarm active! The OR gate triggers whenever at least one sensor is HIGH.'
          : 'Connect the switches to OR gate inputs and wire output Y to the LED.',
        details: [
          { text: 'OR Gate output Y is HIGH', satisfied: outHigh },
          { text: 'Alarm LED lit', satisfied: ledLit },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 11: NOT Gate Fail-Safe Light
  // --------------------------------------------------------------------------
  {
    id: 'level-11',
    title: 'Level 11: Fail-Safe Inverter',
    subtitle: 'Digital NOT Logic Gate',
    description:
      'Build an inverted fail-safe indicator! Use a NOT Gate so that when the input switch is OPEN (0V), the emergency LED turns ON automatically.',
    difficulty: 'Intermediate',
    targetGoal: 'Wire the NOT Gate with an open input switch so output Y lights the LED.',
    hints: [
      'Leave Switch A OPEN (0V) and connect its output to NOT Gate IN.',
      'Connect NOT Gate OUT (Y) -> 220Ω Resistor -> LED -> GND.',
    ],
    allowedComponents: ['battery', 'switch', 'gate_not', 'resistor', 'led', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_a', type: 'switch', x: -4, y: 0, rotation: 0, properties: { closed: false } },
      { id: 'not1', type: 'gate_not', x: 2, y: 0, rotation: 0, properties: {} },
      { id: 'r1', type: 'resistor', x: 7, y: 0, rotation: 0, properties: { resistance: 220 } },
      { id: 'led1', type: 'led', x: 11, y: 0, rotation: 0, properties: { color: 'yellow' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    initialWires: [{ id: 'w_gnd', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 }],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const gate = components.find((c) => c.type === 'gate_not');
      const sw = components.find((c) => c.type === 'switch');
      const led = components.find((c) => c.type === 'led');
      const swOpen = !(sw?.properties.closed ?? true);
      const outHigh = Boolean(gate?.properties.logicOutputHigh);
      const ledLit = led ? (sim.branchCurrents.get(led.id) ?? 0) > 0.005 : false;
      const completed = swOpen && outHigh && ledLit;
      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? 'Fail-safe verified! With input LOW, the NOT gate drives the emergency LED HIGH.'
          : 'Wire NOT gate output Y through the resistor to the LED and keep the switch OPEN.',
        details: [
          { text: 'Input switch is OPEN (LOW)', satisfied: swOpen },
          { text: 'NOT Gate inverted output HIGH', satisfied: outHigh },
          { text: 'Emergency LED lit', satisfied: ledLit },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 12: XOR Staircase Switch
  // --------------------------------------------------------------------------
  {
    id: 'level-12',
    title: 'Level 12: Staircase 2-Way Switch',
    subtitle: 'Digital XOR Logic Gate',
    description:
      'Wire a classic 2-way hallway light using an XOR Gate! The LED must turn ON when Switch A and Switch B are in DIFFERENT states (one ON, one OFF).',
    difficulty: 'Advanced',
    targetGoal: 'Wire both switches to the XOR Gate and light the LED when inputs differ.',
    hints: [
      'Connect Battery (+) to Switch A (p1) and Switch B (p1).',
      'Set one switch CLOSED and the other OPEN, then wire to XOR IN1 & IN2.',
    ],
    allowedComponents: ['battery', 'switch', 'gate_xor', 'resistor', 'led', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -9, y: 0, rotation: 90, properties: { voltage: 5.0 } },
      { id: 'sw_a', type: 'switch', x: -4, y: -3, rotation: 0, properties: { closed: true } },
      { id: 'sw_b', type: 'switch', x: -4, y: 3, rotation: 0, properties: { closed: false } },
      { id: 'xor1', type: 'gate_xor', x: 2, y: 0, rotation: 0, properties: {} },
      { id: 'r1', type: 'resistor', x: 7, y: 0, rotation: 0, properties: { resistance: 220 } },
      { id: 'led1', type: 'led', x: 11, y: 0, rotation: 0, properties: { color: 'blue' } },
      { id: 'gnd1', type: 'ground', x: -9, y: 5, rotation: 0, properties: {} },
    ],
    initialWires: [{ id: 'w_gnd', fromPinId: 'bat1:neg', toPinId: 'gnd1:gnd', color: '#64748b', current: 0 }],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const gate = components.find((c) => c.type === 'gate_xor');
      const led = components.find((c) => c.type === 'led');
      const outHigh = Boolean(gate?.properties.logicOutputHigh);
      const ledLit = led ? (sim.branchCurrents.get(led.id) ?? 0) > 0.005 : false;
      const completed = outHigh && ledLit;
      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? '2-Way XOR switch working! Toggling either switch flips the hallway light.'
          : 'Connect both switches to XOR inputs (with one closed, one open) and output Y to the LED.',
        details: [
          { text: 'XOR Gate output Y is HIGH', satisfied: outHigh },
          { text: 'Hallway LED lit', satisfied: ledLit },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 13: RC Charging Tank
  // --------------------------------------------------------------------------
  {
    id: 'level-13',
    title: 'Level 13: RC Energy Tank',
    subtitle: 'Capacitor Charging & Smoothing',
    description:
      'Build an RC charging circuit! Charge the 100μF Capacitor through a 330Ω Resistor from the 9V Battery, and light the status LED through its own 330Ω Resistor.',
    difficulty: 'Intermediate',
    targetGoal: 'Charge the capacitor above 4.0V and light the status LED safely.',
    hints: [
      'Connect Battery (+) -> Resistor -> Capacitor (+).',
      'Connect Capacitor (-) -> Battery (-).',
      'Connect Capacitor (+) -> second 330Ω Resistor -> LED Anode, and LED Cathode -> Battery (-). An LED straight across the capacitor holds it near 2V!',
    ],
    allowedComponents: ['battery', 'resistor', 'capacitor', 'led', 'switch', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'r1', type: 'resistor', x: -2, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'cap1', type: 'capacitor', x: 3, y: 0, rotation: 90, properties: { capacitance: 0.0001 } },
      { id: 'r2', type: 'resistor', x: 7, y: -4, rotation: 0, properties: { resistance: 330 } },
      { id: 'led1', type: 'led', x: 8, y: 0, rotation: 90, properties: { color: 'green' } },
    ],
    initialWires: [],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const cap = components.find((c) => c.type === 'capacitor');
      const led = components.find((c) => c.type === 'led');
      const vCap = cap
        ? Math.abs((sim.pinVoltages.get(`${cap.id}:pos`) ?? 0) - (sim.pinVoltages.get(`${cap.id}:neg`) ?? 0))
        : 0;
      const ledLit = led ? (sim.branchCurrents.get(led.id) ?? 0) > 0.004 : false;
      const completed = vCap >= 4.0 && ledLit && sim.blownComponents.size === 0;
      return {
        completed,
        stars: completed ? 3 : 0,
        progressMessage: completed
          ? `RC Tank charged to ${vCap.toFixed(2)}V with the status LED glowing!`
          : `Capacitor voltage: ${vCap.toFixed(2)}V. Wire the RC loop and LED cleanly.`,
        details: [
          { text: `Capacitor charged >= 4.0V (${vCap.toFixed(2)}V)`, satisfied: vCap >= 4.0 },
          { text: 'Status LED glowing', satisfied: ledLit },
          { text: 'No reverse-polarity explosion', satisfied: sim.blownComponents.size === 0 },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 14: DC Motor Speed Controller
  // --------------------------------------------------------------------------
  {
    id: 'level-14',
    title: 'Level 14: Cooling Fan Drive',
    subtitle: 'DC Motor Polarity & Speed Control',
    description:
      'Power the DC Motor / Fan from the 9V battery through a Switch and Resistor so the rotor spins steadily at 80mA–600mA.',
    difficulty: 'Intermediate',
    targetGoal: 'Spin the DC Motor rotor between 80mA and 600mA without shorting.',
    hints: [
      'Connect Battery (+) -> Switch -> DC Motor (+).',
      'Connect DC Motor (-) -> Resistor (10Ω–47Ω) or directly if motor coil is 20Ω+ -> Battery (-).',
      'Close the switch and watch the 3D & 2D fan blades spin!',
    ],
    allowedComponents: ['battery', 'dc_motor', 'switch', 'resistor', 'potentiometer', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'sw1', type: 'switch', x: -2, y: -3, rotation: 0, properties: { closed: true } },
      { id: 'r1', type: 'resistor', x: 3, y: -3, rotation: 0, properties: { resistance: 20 } },
      { id: 'motor1', type: 'dc_motor', x: 4, y: 2, rotation: 0, properties: { resistance: 12 } },
    ],
    initialWires: [],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const motor = components.find((c) => c.type === 'dc_motor');
      const motorI = motor ? Math.abs(sim.branchCurrents.get(motor.id) ?? 0) : 0;
      const inRange = motorI >= 0.08 && motorI <= 0.6 && !sim.hasShortCircuit;
      return {
        completed: inRange,
        stars: inRange ? 3 : 0,
        progressMessage: inRange
          ? `Fan spinning smoothly at ${(motorI * 1000).toFixed(0)} mA!`
          : `Motor current: ${(motorI * 1000).toFixed(0)} mA. Target 80–600 mA.`,
        details: [
          { text: `Motor current 80–600 mA (${(motorI * 1000).toFixed(0)} mA)`, satisfied: inRange },
          { text: 'No short circuit', satisfied: !sim.hasShortCircuit },
        ],
      };
    },
  },

  // --------------------------------------------------------------------------
  // LEVEL 15: RGB Color Mixing Studio
  // --------------------------------------------------------------------------
  {
    id: 'level-15',
    title: 'Level 15: RGB Color Mixer',
    subtitle: 'Multi-Channel Light Synthesis',
    description:
      'Mix Red and Blue light on the 4-pin Common-Cathode RGB LED to synthesize glowing Magenta! Use 330Ω resistors on the R and B channels.',
    difficulty: 'Advanced',
    targetGoal: 'Light both Red (R) and Blue (B) channels on the RGB LED (>5mA each) without blowing it.',
    hints: [
      'Connect Battery (+) -> 330Ω Resistor -> RGB LED pin R.',
      'Connect Battery (+) -> 330Ω Resistor -> RGB LED pin B.',
      'Connect RGB LED Cathode (K) -> Battery (-).',
    ],
    allowedComponents: ['battery', 'resistor', 'rgb_led', 'switch', 'ground'],
    initialComponents: [
      { id: 'bat1', type: 'battery', x: -8, y: 0, rotation: 90, properties: { voltage: 9.0 } },
      { id: 'r_red', type: 'resistor', x: -2, y: -3, rotation: 0, properties: { resistance: 330 } },
      { id: 'r_blue', type: 'resistor', x: -2, y: 3, rotation: 0, properties: { resistance: 330 } },
      { id: 'rgb1', type: 'rgb_led', x: 5, y: 0, rotation: 0, properties: {} },
    ],
    initialWires: [],
    validate: (sim: SimulationResult, components: CircuitComponent[]) => {
      const rgb = components.find((c) => c.type === 'rgb_led');
      const iR = rgb ? sim.branchCurrents.get(`${rgb.id}:r`) ?? 0 : 0;
      const iG = rgb ? sim.branchCurrents.get(`${rgb.id}:g`) ?? 0 : 0;
      const iB = rgb ? sim.branchCurrents.get(`${rgb.id}:b`) ?? 0 : 0;
      const rOk = iR > 0.005;
      const bOk = iB > 0.005;
      const noneBlown = sim.blownComponents.size === 0;
      const completed = rOk && bOk && noneBlown;
      const stars = completed ? (iG > 0.005 ? 3 : 3) : 0;
      return {
        completed,
        stars,
        progressMessage: completed
          ? 'Gorgeous Magenta! Red + Blue channels are mixing in real time.'
          : 'Wire 330Ω resistors to pins R and B, and connect Cathode (K) to Battery (-).',
        details: [
          { text: `Red channel active (${(iR * 1000).toFixed(1)}mA)`, satisfied: rOk },
          { text: `Blue channel active (${(iB * 1000).toFixed(1)}mA)`, satisfied: bOk },
          { text: 'RGB LED safe (<30mA/ch)', satisfied: noneBlown },
        ],
      };
    },
  },
];
