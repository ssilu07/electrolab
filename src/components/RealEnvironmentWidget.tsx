import React, { useState, useMemo, lazy, Suspense } from 'react';
import { RealExperiment, getLocalizedExperiment } from '../data/realExperiments';
import { CircuitComponent, SimulationResult } from '../types/circuit';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';
import { useI18n } from '../services/i18nService';
import { RealWorldCutawayView } from './RealWorldCutawayView';
import {
  Sun,
  Moon,
  Droplets,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  X,
  ChevronDown,
  ChevronUp,
  Volume2,
  Zap,
  Layers,
  Maximize2,
  Thermometer,
  Activity,
  RotateCcw,
  Power,
  Play,
  Square,
  Fingerprint,
} from 'lucide-react';

const RealWorldStoryModal = lazy(() =>
  import('./RealWorldStoryModal').then((m) => ({ default: m.RealWorldStoryModal }))
);

interface RealEnvironmentWidgetProps {
  experiment: RealExperiment;
  components: CircuitComponent[];
  simulation?: SimulationResult;
  is3D?: boolean;
  onUpdateComponentProperty: (compId: string, updates: Partial<CircuitComponent['properties']>) => void;
  onRepairComponent: (compId: string) => void;
  onClose: () => void;
}

const CUTAWAY_SUPPORTED_IDS = new Set([
  'water-tank-alarm',
  'auto-street-light',
  'staircase-switch',
  'diwali-chaser',
  'police-siren',
  'laser-burglar-alarm',
  'firefly-breathing-led',
  'car-mobile-charger',
  'touch-switch',
]);

function formatResistance(ohms: number): string {
  if (ohms >= 1_000_000) return `${(ohms / 1_000_000).toFixed(2)} MΩ`;
  if (ohms >= 1_000) return `${(ohms / 1_000).toFixed(1)} kΩ`;
  return `${Math.round(ohms)} Ω`;
}

export const RealEnvironmentWidget: React.FC<RealEnvironmentWidgetProps> = ({
  experiment,
  components,
  simulation,
  is3D = false,
  onUpdateComponentProperty,
  onRepairComponent,
  onClose,
}) => {
  const { lang, t } = useI18n();
  const [isCollapsed, setIsCollapsed] = useState(false);
  // Several switches share one row on phones so the panel leaves room for the circuit
  const sideBySide = (experiment.controls?.length ?? 0) > 1;
  const [showStoryModal, setShowStoryModal] = useState(false);
  // On phones the picture starts closed so the circuit stays visible; the 3D button opens it
  const [showCutaway, setShowCutaway] = useState(
    () => CUTAWAY_SUPPORTED_IDS.has(experiment.id) && window.innerWidth >= 640
  );
  const [cutawayExperimentId, setCutawayExperimentId] = useState(experiment.id);
  if (cutawayExperimentId !== experiment.id) {
    setCutawayExperimentId(experiment.id);
    if (window.innerWidth < 640) setShowCutaway(false);
  }

  const ldrComponent = useMemo(() => components.find((c) => c.type === 'ldr'), [components]);
  const relayComponent = useMemo(() => components.find((c) => c.type === 'relay'), [components]);
  const motorComponent = useMemo(() => components.find((c) => c.type === 'dc_motor'), [components]);
  const stopSwitch = useMemo(() => components.find((c) => c.id === 'sw_stop'), [components]);
  const targetLdrId = ldrComponent?.id || experiment.targetComponentId || 'ldr1';

  const [sliderValue, setSliderValue] = useState<number>(() => {
    if (experiment.environmentType === 'day_night' || ldrComponent) {
      return ldrComponent?.properties.sliderValue ?? 0.15;
    }
    if (experiment.id === 'water-tank-alarm' || experiment.environmentType === 'water_level') {
      return 0.15;
    }
    return 0.5;
  });
  const [laserBroken, setLaserBroken] = useState(false);
  const [touchActive, setTouchActive] = useState(false);

  const loc = getLocalizedExperiment(experiment, lang);

  const hasDayNight = experiment.environmentType === 'day_night' || Boolean(ldrComponent);
  const isWaterTank = experiment.id === 'water-tank-alarm' || experiment.environmentType === 'water_level';
  const isLaserTripwire = experiment.id === 'laser-burglar-alarm' || experiment.environmentType === 'laser_beam';
  const isMotorStarter = experiment.environmentType === 'motor_load' || Boolean(motorComponent && stopSwitch);
  const isTouchSwitch = experiment.id === 'touch-switch';
  const supportsCutaway = CUTAWAY_SUPPORTED_IDS.has(experiment.id);

  // Exact physics matching MnaSolver.ts: r = 100 * 10000^(1 - light)
  const ldrOhms = Math.round(100 * Math.pow(10000, 1 - Math.min(1, Math.max(0, sliderValue))));
  const luxValue = Math.round(Math.min(1, Math.max(0, sliderValue)) * 1000);
  const lightLabel =
    sliderValue <= 0.18
      ? lang === 'hi' ? 'गहरा अंधेरा' : 'Midnight'
      : sliderValue <= 0.35
      ? lang === 'hi' ? 'शाम / छाया' : 'Dusk / Shadow'
      : sliderValue <= 0.7
      ? lang === 'hi' ? 'कमरे की रोशनी' : 'Indoor Light'
      : lang === 'hi' ? 'तेज़ धूप' : 'Bright Daylight';
  const isNightTrigger = sliderValue <= 0.35;
  const isWaterFull = sliderValue >= 0.75;

  // Live Temperature / Load Stress indicator from MnaSolver telemetry
  const loadMetrics = useMemo(() => {
    const relayOn = Boolean(relayComponent?.properties.relayEnergized);
    const totalPower = simulation?.totalPower ?? 0;
    const totalCurrentMa = (simulation?.totalCurrent ?? 0) * 1000;
    const isShort = Boolean(simulation?.hasShortCircuit);

    // Realistic thermal estimate for benchtop 5V–12V DIY loads (ambient 25°C)
    const fallbackPower =
      (relayOn ? 0.36 : 0) +
      (laserBroken ? 0.25 : 0) +
      (isWaterFull && isWaterTank ? 0.18 : 0) +
      (isNightTrigger && hasDayNight ? 0.14 : 0) +
      (stopSwitch?.properties.closed && relayOn ? 0.9 : 0);
    const effectivePower = Math.max(totalPower, fallbackPower);
    const tempC = isShort ? 92 : Math.min(88, Math.round(25 + effectivePower * 28 + (relayOn ? 6 : 0)));
    const stressPct = isShort
      ? 100
      : Math.min(100, Math.round(((tempC - 25) / 55) * 100));

    const tier: 'nominal' | 'warm' | 'critical' = isShort || stressPct >= 75
      ? 'critical'
      : stressPct >= 40
      ? 'warm'
      : 'nominal';

    return {
      tempC,
      stressPct,
      totalPower: effectivePower,
      totalCurrentMa,
      tier,
      isShort,
      relayOn,
    };
  }, [
    simulation,
    relayComponent?.properties.relayEnergized,
    laserBroken,
    isWaterFull,
    isWaterTank,
    isNightTrigger,
    hasDayNight,
    stopSwitch?.properties.closed,
  ]);

  // Handle Day / Night LDR Slider (syncs exact resistance with MnaSolver)
  const handleDayNightChange = (val: number) => {
    const clamped = Math.min(1, Math.max(0, val));
    setSliderValue(clamped);
    NativeBridge.haptic('light');
    onUpdateComponentProperty(targetLdrId, {
      sliderValue: clamped,
      resistance: Math.round(100 * Math.pow(10000, 1 - clamped)),
    });
  };

  // Handle Water Level Slider
  const handleWaterLevelChange = (val: number) => {
    const clamped = Math.min(1, Math.max(0, val));
    setSliderValue(clamped);
    NativeBridge.haptic('light');
    const isFull = clamped >= 0.75;
    if (experiment.targetComponentId) {
      onUpdateComponentProperty(experiment.targetComponentId, { closed: isFull });
    }
  };

  // Handle Laser Tripwire Break Toggle
  const handleToggleLaserBeam = () => {
    const nextBroken = !laserBroken;
    setLaserBroken(nextBroken);
    soundFX.playClick(nextBroken ? 1.6 : 0.9);
    NativeBridge.haptic(nextBroken ? 'warning' : 'light');
    if (experiment.targetComponentId) {
      if (nextBroken) {
        onUpdateComponentProperty(experiment.targetComponentId, { closed: true });
        setTimeout(() => {
          onUpdateComponentProperty(experiment.targetComponentId!, { closed: false });
        }, 350);
      } else {
        onUpdateComponentProperty(experiment.targetComponentId, { closed: false });
      }
    }
  };

  // Handle Motor Starter Start / Stop
  const handleMotorStart = () => {
    soundFX.playConnect();
    NativeBridge.haptic('medium');
    onUpdateComponentProperty('sw_stop', { closed: true });
    onUpdateComponentProperty('btn_start', { closed: true });
    setTimeout(() => {
      onUpdateComponentProperty('btn_start', { closed: false });
    }, 350);
  };

  const handleMotorStop = () => {
    soundFX.playDisconnect();
    NativeBridge.haptic('light');
    onUpdateComponentProperty('sw_stop', { closed: false });
    onUpdateComponentProperty('btn_start', { closed: false });
  };

  // Handle Touch Sensor Pad
  const handleTouchStart = () => {
    setTouchActive(true);
    soundFX.playClick(2.0);
    NativeBridge.haptic('medium');
    if (experiment.targetComponentId) {
      onUpdateComponentProperty(experiment.targetComponentId, { closed: true });
    }
  };

  const handleTouchEnd = () => {
    setTouchActive(false);
    NativeBridge.haptic('light');
    if (experiment.targetComponentId) {
      onUpdateComponentProperty(experiment.targetComponentId, { closed: false });
    }
  };

  return (
    <>
      <div
        data-real-env-panel
        className={`fixed ${
          is3D ? 'top-[104px] sm:top-16' : 'top-16'
        } left-2.5 right-14 sm:right-auto sm:left-4 z-30 sm:w-80 md:w-[340px] max-h-[54vh] sm:max-h-[58vh] overflow-y-auto custom-scrollbar font-sans transition-all duration-300 pointer-events-auto`}
      >
        <div className="bg-slate-950/95 backdrop-blur-2xl border-t border-cyan-400/40 border-x border-cyan-500/25 border-b border-black/80 rounded-2xl sm:rounded-3xl p-2 sm:p-4 shadow-[0_16px_40px_rgba(0,0,0,0.85),0_0_25px_rgba(0,229,255,0.18)] space-y-1.5 sm:space-y-3">
          {/* Header */}
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0 pl-1 sm:pl-0">
              <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-cyan-500 to-blue-600 hidden sm:flex items-center justify-center text-slate-950 shadow-md shadow-cyan-500/30 shrink-0">
                <Sparkles className="w-4 h-4 fill-slate-950" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] uppercase font-mono tracking-wider text-cyan-400 font-bold block leading-none">
                  {t.envTestTitle}
                </span>
                <h4 className="text-xs sm:text-sm font-extrabold text-white leading-tight mt-0.5 truncate sm:max-w-[215px]">
                  {loc.title}
                </h4>
              </div>
            </div>

            <div className="flex items-center sm:gap-1 shrink-0">
              {supportsCutaway && (
                <button
                  onClick={() => setShowStoryModal(true)}
                  className="hidden sm:block p-1 text-cyan-400 hover:text-cyan-200 rounded-lg transition"
                  title="Open 3-Step Visual Story & Cutaway"
                >
                  <Maximize2 className="w-4 h-4" />
                </button>
              )}
              <button
                onClick={() => setIsCollapsed(!isCollapsed)}
                className="w-11 h-11 sm:w-6 sm:h-6 flex items-center justify-center text-slate-400 hover:text-white rounded-lg transition"
                title={isCollapsed ? 'Expand Widget' : 'Collapse Widget'}
              >
                {isCollapsed ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
              </button>
              <button
                onClick={onClose}
                className="w-11 h-11 sm:w-6 sm:h-6 flex items-center justify-center text-slate-400 hover:text-rose-400 rounded-lg transition"
                title="Close Environment Control"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Quick Action Pills */}
          {supportsCutaway && (
            <div className="flex items-center gap-2 pt-0.5">
              <button
                onClick={() => {
                  soundFX.playClick(1.2);
                  setShowStoryModal(true);
                }}
                className="flex-1 py-1.5 px-3 rounded-xl bg-gradient-to-r from-cyan-500/25 via-blue-500/20 to-cyan-500/15 hover:from-cyan-500/35 hover:to-blue-500/30 border border-cyan-400/40 text-cyan-300 font-mono text-[11px] font-bold flex items-center justify-center gap-1.5 transition active:scale-95 shadow-md shadow-cyan-500/15"
              >
                <Zap className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                <span>{t.storyFlowBtn}</span>
              </button>

              <button
                onClick={() => {
                  soundFX.playClick(1.1);
                  setShowCutaway((prev) => !prev);
                }}
                className={`py-1.5 px-2.5 rounded-xl border font-mono text-[11px] font-bold flex items-center justify-center gap-1 transition active:scale-95 ${
                  showCutaway
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-300'
                    : 'bg-slate-900 hover:bg-slate-800 border-white/10 text-slate-400'
                }`}
                title="Toggle visual cutaway"
              >
                <Layers className="w-3.5 h-3.5" />
                <span>3D</span>
              </button>
            </div>
          )}

          {!isCollapsed && (
            <div className="pt-1.5 sm:pt-2 border-t border-white/10 space-y-1.5 sm:space-y-2.5">
              {/* 1. LIVE DAY / NIGHT LIGHT SLIDER FOR LDR */}
              {hasDayNight && (
                <div className="p-2.5 rounded-2xl bg-slate-900/90 border border-amber-400/25 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                      {isNightTrigger ? (
                        <Moon className="w-3.5 h-3.5 text-cyan-300" />
                      ) : (
                        <Sun className="w-3.5 h-3.5 text-amber-400" />
                      )}
                      <span>Day / Night LDR Control</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        isNightTrigger
                          ? 'bg-cyan-500/15 text-cyan-300 border-cyan-400/40'
                          : 'bg-amber-500/15 text-amber-300 border-amber-400/40'
                      }`}
                    >
                      {lightLabel}
                    </span>
                  </div>

                  {/* Live Lux & Resistance Readouts */}
                  <div className="grid grid-cols-2 gap-1.5 font-mono">
                    <div className="px-2 py-1.5 rounded-xl bg-slate-950/90 border border-white/10">
                      <span className="text-[9px] text-slate-400 block uppercase">Ambient Light</span>
                      <span className="text-xs font-extrabold text-amber-300">
                        {luxValue.toLocaleString()} lux
                      </span>
                    </div>
                    <div className="px-2 py-1.5 rounded-xl bg-slate-950/90 border border-white/10">
                      <span className="text-[9px] text-slate-400 block uppercase">LDR Resistance</span>
                      <span className="text-xs font-extrabold text-cyan-300">
                        {formatResistance(ldrOhms)}
                      </span>
                    </div>
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={sliderValue}
                    onChange={(e) => handleDayNightChange(parseFloat(e.target.value))}
                    aria-label="Day Night Light Level Slider"
                    className="block w-full h-11 sm:h-2 rounded-full accent-amber-400 cursor-pointer bg-transparent sm:bg-slate-800"
                  />

                  <div className="flex items-center gap-1.5">
                    {[
                      { label: 'Night (50 lx)', value: 0.05 },
                      { label: 'Dusk (250 lx)', value: 0.25 },
                      { label: 'Day (900 lx)', value: 0.9 },
                    ].map((preset) => (
                      <button
                        key={preset.label}
                        onClick={() => {
                          soundFX.playClick(1.1);
                          handleDayNightChange(preset.value);
                        }}
                        className="flex-1 min-h-[40px] sm:min-h-0 py-1 px-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[9px] font-mono font-bold text-slate-200 transition active:scale-95"
                      >
                        {preset.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* 2. WATER LEVEL SLIDER (Water Tank Alarm) */}
              {isWaterTank && (
                <div className="p-2.5 rounded-2xl bg-slate-900/90 border border-cyan-400/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                      <Droplets className={`w-3.5 h-3.5 ${isWaterFull ? 'text-rose-400 animate-bounce' : 'text-cyan-400'}`} />
                      <span>Water Tank Level</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        isWaterFull
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                          : 'bg-cyan-500/15 text-cyan-300 border-cyan-400/30'
                      }`}
                    >
                      {Math.round(sliderValue * 100)}% • {isWaterFull ? 'PROBE WET' : 'BELOW PROBE'}
                    </span>
                  </div>

                  {/* Animated Mini Fill Bar */}
                  <div className="relative h-2.5 w-full rounded-full bg-slate-950 border border-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        isWaterFull
                          ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                          : 'bg-gradient-to-r from-cyan-600 to-sky-400'
                      }`}
                      style={{ width: `${Math.round(sliderValue * 100)}%` }}
                    />
                    <div
                      className="absolute top-0 bottom-0 w-0.5 bg-rose-400/90"
                      style={{ left: '75%' }}
                      title="75% Alarm Probe Threshold"
                    />
                  </div>

                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={sliderValue}
                    onChange={(e) => handleWaterLevelChange(parseFloat(e.target.value))}
                    aria-label="Water Level Slider"
                    className="block w-full h-11 sm:h-2 rounded-full accent-cyan-400 cursor-pointer bg-transparent sm:bg-slate-800"
                  />

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        soundFX.playClick(0.9);
                        handleWaterLevelChange(0.15);
                      }}
                      className="flex-1 min-h-[40px] sm:min-h-0 py-1 px-2 rounded-lg bg-slate-800 hover:bg-slate-700 border border-white/10 text-[10px] font-mono font-bold text-slate-200 transition active:scale-95"
                    >
                      Drain (15%)
                    </button>
                    <button
                      onClick={() => {
                        soundFX.playClick(1.4);
                        handleWaterLevelChange(0.85);
                      }}
                      className="flex-1 min-h-[40px] sm:min-h-0 py-1 px-2 rounded-lg bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-[10px] font-mono font-bold text-rose-300 transition active:scale-95"
                    >
                      Test Full Alarm (85%)
                    </button>
                  </div>
                </div>
              )}

              {/* 3. LASER BEAM BREAK TOGGLE (Laser Tripwire Alarm) */}
              {isLaserTripwire && (
                <div className="p-2.5 rounded-2xl bg-slate-900/90 border border-rose-500/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                      {laserBroken ? (
                        <ShieldAlert className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                      ) : (
                        <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                      )}
                      <span>Laser Tripwire Beam</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        laserBroken
                          ? 'bg-rose-500/20 text-rose-300 border-rose-500/40 animate-pulse'
                          : 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
                      }`}
                    >
                      {laserBroken ? 'BROKEN • LATCHED' : 'BEAM ARMED'}
                    </span>
                  </div>

                  {/* Visual laser line */}
                  <div className="relative h-6 rounded-xl bg-slate-950 border border-white/10 flex items-center justify-between px-2.5 overflow-hidden">
                    <div className="w-2.5 h-2.5 rounded-full bg-rose-500 shadow-[0_0_8px_#f43f5e]" />
                    <div className="flex-1 mx-2 relative h-0.5 flex items-center justify-center">
                      {laserBroken ? (
                        <>
                          <div className="absolute left-0 right-1/2 h-0.5 bg-rose-500/80 mr-3" />
                          <span className="text-[9px] font-mono font-black text-rose-300 bg-rose-950/90 px-1.5 py-0.5 rounded border border-rose-500/40 z-10">
                            BLOCKED
                          </span>
                        </>
                      ) : (
                        <div className="w-full h-0.5 bg-gradient-to-r from-rose-500 via-red-400 to-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.9)]" />
                      )}
                    </div>
                    <div className={`w-2.5 h-2.5 rounded-full border ${laserBroken ? 'bg-slate-800 border-slate-600' : 'bg-amber-400 border-amber-200 shadow-[0_0_8px_#f59e0b]'}`} />
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={handleToggleLaserBeam}
                      className={`flex-1 py-1.5 px-2.5 rounded-xl text-[11px] font-black flex items-center justify-center gap-1.5 transition active:scale-95 ${
                        laserBroken
                          ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950'
                          : 'bg-rose-500 hover:bg-rose-400 text-white shadow-md shadow-rose-500/25'
                      }`}
                    >
                      {laserBroken ? (
                        <>
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Restore Beam</span>
                        </>
                      ) : (
                        <>
                          <ShieldAlert className="w-3.5 h-3.5" />
                          <span>Break Laser Beam</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              )}

              {/* 4. MOTOR LATCHING STARTER CONTROLS */}
              {isMotorStarter && (
                <div className="p-2.5 rounded-2xl bg-slate-900/90 border border-emerald-400/30 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex items-center gap-1.5 text-[11px] font-bold text-white">
                      <Power className={`w-3.5 h-3.5 ${loadMetrics.relayOn ? 'text-emerald-400 animate-pulse' : 'text-slate-400'}`} />
                      <span>DOL Motor Latch Starter</span>
                    </span>
                    <span
                      className={`text-[10px] font-mono font-bold px-2 py-0.5 rounded-full border ${
                        loadMetrics.relayOn
                          ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                          : 'bg-slate-800 text-slate-400 border-white/10'
                      }`}
                    >
                      {loadMetrics.relayOn ? 'LATCHED ON' : 'STOPPED'}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={handleMotorStart}
                      className="min-h-[44px] sm:min-h-0 py-1.5 px-2.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
                    >
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>START (Latch)</span>
                    </button>
                    <button
                      onClick={handleMotorStop}
                      className="min-h-[44px] sm:min-h-0 py-1.5 px-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 border border-rose-500/40 text-rose-300 font-black text-xs flex items-center justify-center gap-1.5 active:scale-95 transition"
                    >
                      <Square className="w-3 h-3 fill-current" />
                      <span>STOP (Release)</span>
                    </button>
                  </div>
                </div>
              )}

              {/* 5. TOUCH PAD (Touch Switch) */}
              {isTouchSwitch && (
                <button
                  onMouseDown={handleTouchStart}
                  onMouseUp={handleTouchEnd}
                  onMouseLeave={handleTouchEnd}
                  onTouchStart={handleTouchStart}
                  onTouchEnd={handleTouchEnd}
                  className={`w-full py-2 px-3 rounded-xl font-black text-xs flex items-center justify-center gap-2 border transition active:scale-95 ${
                    touchActive
                      ? 'bg-cyan-500 text-slate-950 border-cyan-200 shadow-lg shadow-cyan-500/40'
                      : 'bg-slate-900 hover:bg-slate-800 text-cyan-300 border-cyan-500/40'
                  }`}
                >
                  <Fingerprint className="w-4 h-4" />
                  <span>{touchActive ? 'Skin Current Detected!' : 'Hold Finger to Touch Pad'}</span>
                </button>
              )}

              {/* Controls declared by the experiment itself */}
              {experiment.controls && (
                <div
                  className={`p-1.5 sm:p-2.5 rounded-2xl bg-slate-900/90 border border-cyan-400/25 grid gap-1.5 sm:gap-2 ${
                    sideBySide ? 'grid-cols-3 sm:grid-cols-1' : 'grid-cols-1'
                  }`}
                >
                  {experiment.controls.map((control) => {
                    const target = components.find((c) => c.id === control.targetId);
                    if (!target) return null;
                    const label = lang === 'hi' ? control.labelHi : control.label;
                    const value = target.properties.sliderValue ?? 0.5;
                    const isOn =
                      control.kind === 'toggle'
                        ? Boolean(target.properties.closed)
                        : value >= (control.threshold ?? 0.5);
                    const status = isOn
                      ? (lang === 'hi' ? control.onLabelHi : control.onLabel) ?? (lang === 'hi' ? 'चालू' : 'ON')
                      : (lang === 'hi' ? control.offLabelHi : control.offLabel) ?? (lang === 'hi' ? 'बंद' : 'OFF');

                    if (control.kind === 'toggle') {
                      return (
                        <button
                          key={control.targetId}
                          role="switch"
                          aria-checked={isOn}
                          aria-label={label}
                          onClick={() => {
                            soundFX.playClick(isOn ? 0.9 : 1.3);
                            NativeBridge.haptic('light');
                            onUpdateComponentProperty(control.targetId, { closed: !isOn });
                          }}
                          className={`w-full min-h-[44px] sm:min-h-[40px] py-1.5 rounded-xl border text-[11px] font-bold flex items-center transition active:scale-95 ${
                            sideBySide
                              ? 'flex-col justify-center px-1 leading-tight sm:flex-row sm:justify-between sm:px-2.5 sm:gap-2'
                              : 'justify-between px-2.5 gap-2'
                          } ${
                            isOn
                              ? 'bg-emerald-500/20 border-emerald-500/40 text-emerald-200'
                              : 'bg-slate-800 border-white/10 text-slate-300'
                          }`}
                        >
                          <span className="flex items-center gap-1.5">
                            <Power className={`w-3.5 h-3.5 ${sideBySide ? 'hidden sm:block' : ''}`} />
                            {label}
                          </span>
                          <span className="text-[10px] font-mono">{status}</span>
                        </button>
                      );
                    }
                    return (
                      <label key={control.targetId} className="block px-1 pt-1 sm:p-0 sm:space-y-1.5 text-[11px] font-bold text-white">
                        <span className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5">
                            <Droplets className="w-3.5 h-3.5 text-cyan-300" />
                            {label}
                          </span>
                          <span className="text-[10px] font-mono text-cyan-300">
                            {Math.round(value * 100)}% &bull; {status}
                          </span>
                        </span>
                        <input
                          type="range"
                          min={0}
                          max={1}
                          step={0.01}
                          value={value}
                          aria-label={label}
                          onChange={(e) =>
                            onUpdateComponentProperty(control.targetId, { sliderValue: parseFloat(e.target.value) })
                          }
                          className="block w-full h-11 sm:h-2 rounded-full accent-cyan-400 cursor-pointer bg-transparent sm:bg-slate-800"
                        />
                      </label>
                    );
                  })}
                  {components
                    .filter((c) => c.type === 'fuse' && simulation?.blownComponents.has(c.id))
                    .map((fuse) => (
                      <button
                        key={fuse.id}
                        onClick={() => onRepairComponent(fuse.id)}
                        className="col-span-full w-full min-h-[44px] sm:min-h-[40px] py-1.5 px-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-[11px] font-black flex items-center justify-center gap-1.5 transition active:scale-95"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>{lang === 'hi' ? 'फ्यूज उड़ गया! नया फ्यूज लगाएँ' : 'Fuse blown! Fit a new fuse'}</span>
                      </button>
                    ))}
                </div>
              )}

              {/* 6. TEMPERATURE / LOAD STRESS INDICATOR (hidden on phones to keep the circuit in view) */}
              <div className="hidden sm:block p-2.5 rounded-2xl bg-slate-900/90 border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
                  <span className="flex items-center gap-1.5 font-bold text-slate-200">
                    <Thermometer
                      className={`w-3.5 h-3.5 ${
                        loadMetrics.tier === 'critical'
                          ? 'text-rose-400 animate-pulse'
                          : loadMetrics.tier === 'warm'
                          ? 'text-amber-400'
                          : 'text-emerald-400'
                      }`}
                    />
                    <span>Temp / Load Stress</span>
                  </span>
                  <span
                    className={`font-bold ${
                      loadMetrics.tier === 'critical'
                        ? 'text-rose-300'
                        : loadMetrics.tier === 'warm'
                        ? 'text-amber-300'
                        : 'text-emerald-300'
                    }`}
                  >
                    {loadMetrics.tempC}°C &bull; {loadMetrics.stressPct}%
                    {loadMetrics.isShort ? ' (SHORT!)' : ''}
                  </span>
                </div>

                <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden border border-white/5">
                  <div
                    className={`h-full transition-all duration-300 ${
                      loadMetrics.tier === 'critical'
                        ? 'bg-gradient-to-r from-amber-500 to-rose-500'
                        : loadMetrics.tier === 'warm'
                        ? 'bg-gradient-to-r from-emerald-400 to-amber-400'
                        : 'bg-gradient-to-r from-cyan-400 to-emerald-400'
                    }`}
                    style={{ width: `${Math.max(8, loadMetrics.stressPct)}%` }}
                  />
                </div>

                <div className="flex items-center justify-between text-[9px] font-mono text-slate-400">
                  <span className="flex items-center gap-1">
                    <Activity className="w-2.5 h-2.5 text-cyan-400" />
                    <span>{loadMetrics.totalPower.toFixed(2)} W</span>
                  </span>
                  <span>
                    {loadMetrics.totalCurrentMa > 0
                      ? `${loadMetrics.totalCurrentMa.toFixed(0)} mA live`
                      : loadMetrics.tier === 'critical'
                      ? 'High thermal stress'
                      : loadMetrics.tier === 'warm'
                      ? 'Active coil/load'
                      : 'Safe benchtop range'}
                  </span>
                </div>
              </div>

              {/* Embedded Live Visual Cutaway for supported experiments */}
              {supportsCutaway && showCutaway && (
                <RealWorldCutawayView
                  experiment={experiment}
                  sliderValue={sliderValue}
                  onSliderChange={(val) => {
                    setSliderValue(val);
                    if (isWaterTank) handleWaterLevelChange(val);
                    else if (hasDayNight) handleDayNightChange(val);
                  }}
                  compact={true}
                  components={components}
                  onUpdateComponentProperty={onUpdateComponentProperty}
                  externalLaserLatched={laserBroken}
                  onLaserLatchedChange={setLaserBroken}
                />
              )}

              {/* General Info / Real-Life Cost Badge */}
              <div className="hidden sm:flex items-center justify-between pt-1 text-[10px] font-mono text-slate-400 border-t border-white/5">
                <span className="text-amber-400/80">{t.diyCost}: {loc.cost}</span>
                <span className="flex items-center gap-1 text-slate-300">
                  <Volume2 className="w-3 h-3 text-cyan-400" />
                  <span>{t.liveAudioSync}</span>
                </span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full Real-World Story & Cutaway Modal */}
      {showStoryModal && (
        <Suspense
          fallback={
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/40 backdrop-blur-sm pointer-events-none">
              <div className="flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/80 backdrop-blur-xl border border-cyan-500/25 shadow-[0_0_24px_rgba(34,211,238,0.12)]">
                <span className="w-4 h-4 rounded-full border-2 border-cyan-400/30 border-t-cyan-400 animate-spin" />
                <span className="text-xs font-mono tracking-wide text-cyan-200/90">
                  Loading Story...
                </span>
              </div>
            </div>
          }
        >
          <RealWorldStoryModal
            experiment={experiment}
            sliderValue={sliderValue}
            onSliderChange={
              isWaterTank ? handleWaterLevelChange : handleDayNightChange
            }
            onClose={() => setShowStoryModal(false)}
          />
        </Suspense>
      )}
    </>
  );
};
