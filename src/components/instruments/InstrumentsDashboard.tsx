import React, { useState, useEffect, useRef } from 'react';
import { soundFX } from '../../audio/SoundFX';
import { NativeBridge } from '../../utils/nativeBridge';
import { Activity, Gauge, Waves, BatteryCharging, Download, Check, Crown } from 'lucide-react';
import {
  BananaJack,
  BncJack,
  InstrumentCase,
  LCD_GHOST,
  LCD_INK,
  LCD_STYLE,
  PanelKey,
  RotaryKnob,
  SevenSegment,
} from './hardware';

interface InstrumentsDashboardProps {
  isPro?: boolean;
  onOpenProModal?: () => void;
}

type InstrumentFilter = 'all' | 'oscilloscope' | 'multimeter' | 'function_gen' | 'power_supply';
type WaveType = 'sine' | 'square' | 'triangle' | 'pwm';
type TriggerMode = 'Rise' | 'Fall';
type DmmMode = 'off' | 'voltage_ac' | 'voltage_dc' | 'resistance' | 'current_ma' | 'continuity';
type DmmTarget = 'psu1' | 'psu2' | 'fg' | 'resistor' | 'lead';

const VOLTS_DIV_STEPS = [0.5, 1, 2, 5];
const TIME_DIV_STEPS = [100, 250, 500, 1000];
const DIVS_X = 8;
const DIVS_Y = 6;
const PWM_DUTY = 0.25;
const SYNC_VOLTS = 5; // The generator's SYNC output is a 0-5 V square wave
const TEST_LOAD_OHMS = 100; // Load resistor across each supply output
const SAMPLE_RESISTOR_OHMS = 560;

const DMM_MODES: { id: DmmMode; mark: string }[] = [
  { id: 'off', mark: 'OFF' },
  { id: 'voltage_ac', mark: 'V~' },
  { id: 'voltage_dc', mark: 'V⎓' },
  { id: 'resistance', mark: 'Ω' },
  { id: 'current_ma', mark: 'mA' },
  { id: 'continuity', mark: '·)))' },
];

const DMM_TARGETS: { id: DmmTarget; label: string }[] = [
  { id: 'psu1', label: 'PSU 1' },
  { id: 'psu2', label: 'PSU 2' },
  { id: 'fg', label: 'GEN' },
  { id: 'resistor', label: '560Ω' },
  { id: 'lead', label: 'WIRE' },
];

/** Unit wave (-1..1) at a phase counted in cycles, starting on its rising edge */
function waveAt(type: WaveType, cycles: number): number {
  const p = ((cycles % 1) + 1) % 1;
  if (type === 'square') return p < 0.5 ? 1 : -1;
  if (type === 'pwm') return p < PWM_DUTY ? 1 : -1;
  if (type === 'triangle') return p < 0.25 ? p * 4 : p < 0.75 ? 2 - p * 4 : p * 4 - 4;
  return Math.sin(p * Math.PI * 2);
}

/** Mean and AC RMS of the unit wave */
const WAVE_STATS: Record<WaveType, { mean: number; rms: number }> = {
  sine: { mean: 0, rms: Math.SQRT1_2 },
  square: { mean: 0, rms: 1 },
  triangle: { mean: 0, rms: 1 / Math.sqrt(3) },
  pwm: { mean: 2 * PWM_DUTY - 1, rms: 2 * Math.sqrt(PWM_DUTY * (1 - PWM_DUTY)) },
};

const WAVE_KEYS: { id: WaveType; label: string; path: string }[] = [
  { id: 'sine', label: 'Sine', path: 'M1 6 C4 -2 7 -2 10 6 S16 14 19 6' },
  { id: 'square', label: 'Square', path: 'M1 11 V2 H10 V11 H19 V2' },
  { id: 'triangle', label: 'Triangle', path: 'M1 11 L7 2 L13 11 L19 2' },
  { id: 'pwm', label: 'PWM', path: 'M1 11 V2 H5 V11 H14 V2 H18 V11' },
];

export const InstrumentsDashboard: React.FC<InstrumentsDashboardProps> = ({ isPro = false, onOpenProModal }) => {
  const [activeTab, setActiveTab] = useState<InstrumentFilter>('all');
  const [copiedCsv, setCopiedCsv] = useState(false);

  const [scopeRunning, setScopeRunning] = useState(true);
  const [ch1VoltsDiv, setCh1VoltsDiv] = useState(2);
  const [ch2VoltsDiv, setCh2VoltsDiv] = useState(5);
  const [timeDivUs, setTimeDivUs] = useState(500);
  const [triggerEdge, setTriggerEdge] = useState<TriggerMode>('Rise');
  const scopeCanvasRef = useRef<HTMLCanvasElement>(null);

  const [fgEnabled, setFgEnabled] = useState(true);
  const [fgWaveType, setFgWaveType] = useState<WaveType>('sine');
  const [fgFrequency, setFgFrequency] = useState(1000); // Hz
  const [fgAmplitude, setFgAmplitude] = useState(5); // Vpp
  const [fgOffset, setFgOffset] = useState(0); // V

  const [dmmMode, setDmmMode] = useState<DmmMode>('voltage_dc');
  const [dmmTarget, setDmmTarget] = useState<DmmTarget>('psu1');

  const [psu, setPsu] = useState([
    { on: true, volts: 5 },
    { on: true, volts: 3.3 },
  ]);
  const updatePsu = (channel: number, change: Partial<{ on: boolean; volts: number }>) =>
    setPsu((prev) => prev.map((ch, i) => (i === channel ? { ...ch, ...change } : ch)));

  // The scope is wired to the generator: CH1 on its output, CH2 on SYNC
  const ch1At = (cycles: number) => (fgEnabled ? waveAt(fgWaveType, cycles) * (fgAmplitude / 2) + fgOffset : 0);
  const syncDuty = fgWaveType === 'pwm' ? PWM_DUTY : 0.5;
  const ch2At = (cycles: number) => (fgEnabled && ((cycles % 1) + 1) % 1 < syncDuty ? SYNC_VOLTS : 0);
  // Cycle position at the left edge of the screen, so the chosen edge sits on it
  const startCycle = triggerEdge === 'Rise' ? 0 : syncDuty;

  const paintRef = useRef<() => void>(() => {});
  useEffect(() => {
    paintRef.current = () => {
      const canvas = scopeCanvasRef.current;
      const ctx = canvas?.getContext('2d');
      if (!canvas || !ctx) return;
      const { width: w, height: h } = canvas;
      const cellH = h / DIVS_Y;

      ctx.fillStyle = '#06130f';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(148,200,180,0.2)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let i = 1; i < DIVS_X; i++) {
        ctx.moveTo((i * w) / DIVS_X, 0);
        ctx.lineTo((i * w) / DIVS_X, h);
      }
      for (let j = 1; j < DIVS_Y; j++) {
        ctx.moveTo(0, j * cellH);
        ctx.lineTo(w, j * cellH);
      }
      ctx.stroke();
      // Centre axes with their fine tick marks
      ctx.strokeStyle = 'rgba(148,200,180,0.5)';
      ctx.beginPath();
      ctx.moveTo(0, h / 2);
      ctx.lineTo(w, h / 2);
      ctx.moveTo(w / 2, 0);
      ctx.lineTo(w / 2, h);
      for (let i = 1; i < DIVS_X * 5; i++) {
        const x = (i * w) / (DIVS_X * 5);
        ctx.moveTo(x, h / 2 - 3);
        ctx.lineTo(x, h / 2 + 3);
      }
      for (let i = 1; i < DIVS_Y * 5; i++) {
        const y = (i * h) / (DIVS_Y * 5);
        ctx.moveTo(w / 2 - 3, y);
        ctx.lineTo(w / 2 + 3, y);
      }
      ctx.stroke();

      const cyclesAcross = fgFrequency * timeDivUs * 1e-6 * DIVS_X;
      const trace = (at: (cycles: number) => number, zeroY: number, voltsDiv: number, color: string) => {
        ctx.beginPath();
        for (let x = 0; x <= w; x++) {
          const noise = (Math.random() - 0.5) * 1.6; // Input noise of the front end
          const y = zeroY - (at(startCycle + (x / w) * cyclesAcross) / voltsDiv) * cellH + noise;
          ctx.lineTo(x, Math.max(-4, Math.min(h + 4, y)));
        }
        ctx.lineJoin = 'round';
        ctx.strokeStyle = color;
        ctx.globalAlpha = 0.28;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.globalAlpha = 1;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        // Ground marker
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, zeroY - 6);
        ctx.lineTo(9, zeroY);
        ctx.lineTo(0, zeroY + 6);
        ctx.fill();
      };
      trace(ch2At, cellH * 5, ch2VoltsDiv, '#22d3ee');
      trace(ch1At, cellH * 2, ch1VoltsDiv, '#facc15');
    };
    paintRef.current(); // A held picture still follows the knobs, as a stored trace does
  });

  // Sweep at 15 pictures a second while running; noise is all that changes between knob turns
  const scopeVisible = activeTab === 'all' || activeTab === 'oscilloscope';
  useEffect(() => {
    if (!scopeRunning || !scopeVisible) return;
    const id = window.setInterval(() => {
      if (!document.hidden) paintRef.current();
    }, 66);
    return () => window.clearInterval(id);
  }, [scopeRunning, scopeVisible]);

  const handleExportCsv = () => {
    if (!isPro) {
      soundFX.playClick();
      onOpenProModal?.();
      return;
    }
    const rows = ['Time_us,CH1_V,CH2_V'];
    const spanUs = timeDivUs * DIVS_X;
    for (let i = 0; i <= 200; i++) {
      const us = (i / 200) * spanUs;
      const cycles = startCycle + us * 1e-6 * fgFrequency;
      rows.push(`${us.toFixed(1)},${ch1At(cycles).toFixed(3)},${ch2At(cycles).toFixed(3)}`);
    }
    navigator.clipboard?.writeText(rows.join('\n')).catch(() => {});
    soundFX.playVictory();
    setCopiedCsv(true);
    setTimeout(() => setCopiedCsv(false), 2000);
  };

  // What the generator puts out, as a meter sees it
  const fgDc = fgEnabled ? fgOffset + WAVE_STATS[fgWaveType].mean * (fgAmplitude / 2) : 0;
  const fgAcRms = fgEnabled ? WAVE_STATS[fgWaveType].rms * (fgAmplitude / 2) : 0;

  const readDmm = (): { text: string; unit: string; beep?: boolean } => {
    const psuVolts = (i: number) => (psu[i].on ? psu[i].volts : 0);
    const dc = dmmTarget === 'psu1' ? psuVolts(0) : dmmTarget === 'psu2' ? psuVolts(1) : dmmTarget === 'fg' ? fgDc : 0;
    switch (dmmMode) {
      case 'off':
        return { text: '', unit: '' };
      case 'voltage_dc':
        return { text: dc.toFixed(2), unit: 'V' };
      case 'voltage_ac':
        return { text: (dmmTarget === 'fg' ? fgAcRms : 0).toFixed(2), unit: 'V' };
      case 'current_ma':
        return { text: ((dc / TEST_LOAD_OHMS) * 1000).toFixed(1), unit: 'mA' };
      default: {
        const ohms = dmmTarget === 'resistor' ? SAMPLE_RESISTOR_OHMS : dmmTarget === 'lead' ? 0.2 : null;
        if (ohms === null || (dmmMode === 'continuity' && ohms > 500)) return { text: 'O.L', unit: 'Ω' };
        return { text: ohms.toFixed(1), unit: 'Ω', beep: dmmMode === 'continuity' };
      }
    }
  };
  const dmm = readDmm();
  const beeping = Boolean(dmm.beep) && (activeTab === 'all' || activeTab === 'multimeter');
  useEffect(() => {
    soundFX.updateContinuity(beeping);
    return () => soundFX.stopContinuity();
  }, [beeping]);

  const showFuncGen = activeTab === 'all' || activeTab === 'function_gen';
  const showMultimeter = activeTab === 'all' || activeTab === 'multimeter';
  const showPowerSupply = activeTab === 'all' || activeTab === 'power_supply';
  const freqText = fgFrequency >= 1000 ? `${(fgFrequency / 1000).toFixed(2)}kHz` : `${fgFrequency}Hz`;

  const topTabs: { id: InstrumentFilter; label: string; icon: React.FC<{ className?: string }> }[] = [
    { id: 'oscilloscope', label: 'Oscilloscope', icon: Activity },
    { id: 'multimeter', label: 'Multimeter', icon: Gauge },
    { id: 'function_gen', label: 'Function Gen', icon: Waves },
    { id: 'power_supply', label: 'Power Supply', icon: BatteryCharging },
  ];

  const knob = (label: string, readout: string, props: Omit<React.ComponentProps<typeof RotaryKnob>, 'label'>) => (
    <div className="flex flex-col items-center gap-0.5 min-w-0">
      <span className="text-[9px] font-bold text-neutral-600 whitespace-nowrap">{label}</span>
      <RotaryKnob label={label} valueText={readout} {...props} />
      <span className="text-[10px] font-extrabold whitespace-nowrap">{readout}</span>
    </div>
  );

  return (
    <div className="w-full max-w-2xl mx-auto px-2.5 sm:px-4 pt-1 pb-28 space-y-3 font-sans overflow-x-hidden">
      {/* Bring one instrument forward, or tap it again for the whole bench */}
      <div className="grid grid-cols-4 gap-1.5">
        {topTabs.map((tab) => {
          const Icon = tab.icon;
          const isSelected = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              aria-pressed={isSelected}
              onClick={() => {
                soundFX.playClick(1.15);
                NativeBridge.haptic('light');
                setActiveTab((prev) => (prev === tab.id ? 'all' : tab.id));
              }}
              className={`flex flex-col items-center justify-center gap-1 py-2 px-1 rounded-xl active:scale-95 transition min-w-0 ${
                isSelected ? 'bg-amber-300 text-neutral-900' : 'bg-neutral-900/85 text-neutral-200'
              }`}
              style={{ boxShadow: '0 3px 8px rgba(0,0,0,0.4), inset 0 1px 0 rgba(255,255,255,0.2)' }}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="text-[10px] sm:text-[11px] font-bold leading-tight truncate max-w-full">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {scopeVisible && (
        <InstrumentCase
          name="DIGITAL OSCILLOSCOPE"
          model="ElectroLab ES-2102 · 100 MHz"
          extra={
            <button
              onClick={handleExportCsv}
              title={isPro ? 'Copy Waveform CSV' : 'CSV Export (PRO)'}
              aria-label={isPro ? 'Copy waveform as CSV' : 'CSV export, Pro feature'}
              className="w-9 h-9 rounded-md flex items-center justify-center text-neutral-600"
            >
              {copiedCsv ? (
                <Check className="w-4 h-4 text-emerald-700" />
              ) : isPro ? (
                <Download className="w-4 h-4" />
              ) : (
                <Crown className="w-4 h-4 text-amber-700" />
              )}
            </button>
          }
        >
          <div className="relative rounded-lg p-2 bg-[#101113] shadow-[inset_0_3px_9px_#000,0_1px_0_#fff]">
            <canvas ref={scopeCanvasRef} width={640} height={360} className="w-full aspect-[16/9] block rounded" />
            <div className="absolute inset-2 rounded pointer-events-none bg-[linear-gradient(150deg,rgba(255,255,255,0.1),transparent_36%)]" />
            <div className="pt-1.5 px-0.5 grid grid-cols-[1fr_auto] gap-x-2 text-[10px] font-mono font-bold">
              <span className="text-yellow-300">
                CH1 {ch1VoltsDiv}V {(fgEnabled ? fgAmplitude : 0).toFixed(2)}Vpp {fgAcRms.toFixed(2)}Vrms
              </span>
              <span className="text-neutral-300 text-right">{timeDivUs}µs/div</span>
              <span className="text-cyan-300">
                CH2 {ch2VoltsDiv}V {fgEnabled ? '5.00' : '0.00'}Vpp SYNC
              </span>
              <span className="text-neutral-300 text-right">{fgEnabled ? freqText : '--Hz'}</span>
            </div>
          </div>

          <div className="flex justify-between">
            {knob('CH1 VOLTS/DIV', `${ch1VoltsDiv} V`, {
              value: VOLTS_DIV_STEPS.indexOf(ch1VoltsDiv), min: 0, max: 3, step: 1, size: 46, marks: VOLTS_DIV_STEPS,
              activeMark: VOLTS_DIV_STEPS.indexOf(ch1VoltsDiv), capColor: '#a16207', onChange: (i) => setCh1VoltsDiv(VOLTS_DIV_STEPS[i]),
            })}
            {knob('CH2 VOLTS/DIV', `${ch2VoltsDiv} V`, {
              value: VOLTS_DIV_STEPS.indexOf(ch2VoltsDiv), min: 0, max: 3, step: 1, size: 46, marks: VOLTS_DIV_STEPS,
              activeMark: VOLTS_DIV_STEPS.indexOf(ch2VoltsDiv), capColor: '#0e7490', onChange: (i) => setCh2VoltsDiv(VOLTS_DIV_STEPS[i]),
            })}
            {knob('TIME/DIV', `${timeDivUs} µs`, {
              value: TIME_DIV_STEPS.indexOf(timeDivUs), min: 0, max: 3, step: 1, size: 46, marks: ['.1', '.25', '.5', '1'],
              activeMark: TIME_DIV_STEPS.indexOf(timeDivUs), onChange: (i) => setTimeDivUs(TIME_DIV_STEPS[i]),
            })}
          </div>

          <div className="flex items-center gap-2">
            <PanelKey active={scopeRunning} onClick={() => setScopeRunning((r) => !r)}>
              RUN
            </PanelKey>
            <PanelKey
              onClick={() => setTriggerEdge((e) => (e === 'Rise' ? 'Fall' : 'Rise'))}
              title="Trigger edge"
            >
              TRIG {triggerEdge === 'Rise' ? '↑' : '↓'}
            </PanelKey>
            <div className="flex-1 flex justify-end gap-4">
              <BncJack ring="#eab308" label="CH1" />
              <BncJack ring="#06b6d4" label="CH2" />
            </div>
          </div>
        </InstrumentCase>
      )}

      {showFuncGen && (
        <InstrumentCase
          name="FUNCTION GENERATOR"
          model="ElectroLab FG-05 · 5 kHz"
          extra={
            <PanelKey active={fgEnabled} onClick={() => setFgEnabled((v) => !v)}>
              OUTPUT
            </PanelKey>
          }
        >
          <div className="rounded-lg px-3 py-2 flex items-end justify-between gap-3 bg-[#0b0d0c] shadow-[inset_0_3px_8px_#000,0_1px_0_#fff]">
            <div className="flex items-end gap-1.5">
              <SevenSegment
                text={fgFrequency >= 1000 ? (fgFrequency / 1000).toFixed(3) : String(fgFrequency)}
                height={34}
                digits={4}
                color="#5eead4"
                ghost="rgba(94,234,212,0.07)"
                glow
              />
              <span className="text-xs font-bold text-teal-200">{fgFrequency >= 1000 ? 'kHz' : 'Hz'}</span>
            </div>
            <div className="text-right text-[11px] font-mono font-bold text-teal-200 leading-snug">
              <div>{fgAmplitude.toFixed(2)} Vpp</div>
              <div>{fgOffset >= 0 ? '+' : '−'}{Math.abs(fgOffset).toFixed(2)} V ofs</div>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {WAVE_KEYS.map((w) => (
              <PanelKey key={w.id} active={fgWaveType === w.id} onClick={() => setFgWaveType(w.id)} title={w.label}>
                <svg viewBox="0 0 20 13" className="w-6 h-4" fill="none" stroke="currentColor" strokeWidth={1.8} role="img" aria-label={w.label}>
                  <path d={w.path} />
                </svg>
              </PanelKey>
            ))}
          </div>

          <div className="flex items-end justify-between">
            {knob('FREQUENCY', freqText, { value: fgFrequency, min: 100, max: 5000, step: 100, onChange: setFgFrequency })}
            {knob('AMPLITUDE', `${fgAmplitude.toFixed(1)} V`, { value: fgAmplitude, min: 0.5, max: 12, step: 0.5, onChange: setFgAmplitude })}
            {knob('DC OFFSET', `${fgOffset.toFixed(1)} V`, { value: fgOffset, min: -5, max: 5, step: 0.5, onChange: setFgOffset })}
            <div className="flex flex-col gap-2 pb-1">
              <BncJack ring="#eab308" label="OUT" />
              <BncJack ring="#06b6d4" label="SYNC" />
            </div>
          </div>
        </InstrumentCase>
      )}

      {(showMultimeter || showPowerSupply) && (
        <div className={`grid gap-2.5 ${showMultimeter && showPowerSupply ? 'grid-cols-2' : 'grid-cols-1 max-w-md mx-auto'}`}>
          {showMultimeter && (
            <section
              aria-label="Digital multimeter"
              className="rounded-[26px] p-2 min-w-0"
              style={{
                background: 'linear-gradient(160deg, #ffd23d, #f0ad00 45%, #c98600)',
                boxShadow: '0 16px 28px rgba(0,0,0,0.5), inset 0 2px 1px rgba(255,255,255,0.55), inset 0 -4px 5px rgba(90,50,0,0.5)',
              }}
            >
              <div
                className="h-full rounded-[19px] p-2.5 flex flex-col items-center justify-between gap-2 text-neutral-200"
                style={{ background: 'linear-gradient(165deg, #3a3d42, #1f2124)', boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.7)' }}
              >
                <h2 className="self-stretch text-[10px] font-bold truncate">MULTIMETER DM-99</h2>
                <div className="self-stretch rounded-md px-2 pt-1 pb-1.5" style={LCD_STYLE}>
                  <div className="h-3 text-[8px] font-bold uppercase">{dmmMode === 'off' ? '' : dmmMode.replace('_', ' ')}</div>
                  <div className="flex items-end justify-between gap-1">
                    <SevenSegment text={dmm.text} height={32} digits={4} color={LCD_INK} ghost={LCD_GHOST} />
                    <span className="text-xs font-extrabold leading-none pb-0.5 min-w-[14px]">{dmm.unit}</span>
                  </div>
                </div>
                <RotaryKnob
                  label="Function dial"
                  value={DMM_MODES.findIndex((m) => m.id === dmmMode)}
                  min={0}
                  max={DMM_MODES.length - 1}
                  step={1}
                  size={70}
                  valueText={dmmMode.replace('_', ' ')}
                  onChange={(i) => setDmmMode(DMM_MODES[i].id)}
                  marks={DMM_MODES.map((m) => m.mark)}
                  activeMark={DMM_MODES.findIndex((m) => m.id === dmmMode)}
                  markClassName="text-[10px] font-bold text-neutral-100"
                  activeMarkClassName="!text-amber-300"
                />
                <div className="self-stretch">
                  <p className="text-[9px] text-neutral-400 text-center mb-1">Probes on</p>
                  <div className="flex flex-wrap justify-center gap-1">
                    {DMM_TARGETS.map((t) => (
                      <button
                        key={t.id}
                        aria-pressed={dmmTarget === t.id}
                        onClick={() => {
                          soundFX.playConnect();
                          NativeBridge.haptic('light');
                          setDmmTarget(t.id);
                        }}
                        className={`px-1.5 py-1.5 rounded text-[9px] font-bold ${
                          dmmTarget === t.id ? 'bg-red-700 text-white' : 'bg-neutral-700 text-neutral-200'
                        }`}
                      >
                        {t.label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex gap-6">
                  <BananaJack color="#141517" label="COM" />
                  <BananaJack color="#c81e1e" label="VΩmA" />
                </div>
              </div>
            </section>
          )}

          {showPowerSupply && (
            <InstrumentCase name="POWER SUPPLY" model="PS-152 · 2×15 V">
              <div className="grid grid-cols-2 gap-1.5 flex-1">
                {psu.map((ch, i) => {
                  const led = i === 0 ? '#ff4d3d' : '#4ade80';
                  const amps = ch.on ? ch.volts / TEST_LOAD_OHMS : 0;
                  return (
                    <div key={i} className="flex flex-col items-center justify-between gap-1.5 min-w-0">
                      <div className="self-stretch rounded-md px-1 py-1.5 bg-[#0c0c0d] shadow-[inset_0_2px_6px_#000,0_1px_0_#fff] flex flex-col items-end gap-1.5">
                        {[
                          [(ch.on ? ch.volts : 0).toFixed(1), 'V'],
                          [amps.toFixed(2), 'A'],
                        ].map(([text, unit]) => (
                          <div key={unit} className="flex items-end gap-1">
                            <SevenSegment text={text} height={19} digits={3} color={led} ghost="rgba(255,255,255,0.05)" glow />
                            <span className="text-[9px] font-bold text-neutral-400 leading-none w-2">{unit}</span>
                          </div>
                        ))}
                      </div>
                      {knob(`CH${i + 1}`, `${ch.volts.toFixed(1)} V`, {
                        value: ch.volts, min: 0, max: 15, step: 0.1, size: 48, onChange: (volts) => updatePsu(i, { volts }),
                      })}
                      <PanelKey active={ch.on} lamp={led} onClick={() => updatePsu(i, { on: !ch.on })} className="self-stretch">
                        {ch.on ? 'ON' : 'OFF'}
                      </PanelKey>
                      <div className="flex gap-1.5 pt-1">
                        <BananaJack color="#141517" label="−" />
                        <BananaJack color="#c81e1e" label="+" />
                      </div>
                    </div>
                  );
                })}
              </div>
              <p className="text-[9px] text-neutral-600 text-center leading-tight">100 Ω test load on each output</p>
            </InstrumentCase>
          )}
        </div>
      )}
    </div>
  );
};
