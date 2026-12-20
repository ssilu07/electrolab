import React, { useState } from 'react';
import { CircuitComponent, SimulationResult } from '../types/circuit';
import { IC_PINOUTS, IcPinInfo, IcPinRole } from '../data/icPinouts';
import { Cpu, Info } from 'lucide-react';

interface IcPinoutDiagramProps {
  component: CircuitComponent;
  simulation: SimulationResult;
}

const ROLE_STYLES: Record<IcPinRole, { dot: string; text: string; pill: string; label: string }> = {
  power: {
    dot: 'bg-rose-400',
    text: 'text-rose-300',
    pill: 'bg-rose-500/15 border-rose-500/40 text-rose-200',
    label: 'PWR',
  },
  ground: {
    dot: 'bg-slate-400',
    text: 'text-slate-300',
    pill: 'bg-slate-500/20 border-slate-400/40 text-slate-200',
    label: 'GND',
  },
  input: {
    dot: 'bg-cyan-400',
    text: 'text-cyan-300',
    pill: 'bg-cyan-500/15 border-cyan-500/40 text-cyan-200',
    label: 'IN',
  },
  output: {
    dot: 'bg-emerald-400',
    text: 'text-emerald-300',
    pill: 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200',
    label: 'OUT',
  },
  control: {
    dot: 'bg-amber-400',
    text: 'text-amber-300',
    pill: 'bg-amber-500/15 border-amber-500/40 text-amber-200',
    label: 'CTRL',
  },
};

export const IcPinoutDiagram: React.FC<IcPinoutDiagramProps> = ({ component, simulation }) => {
  const spec = IC_PINOUTS[component.type];
  const [selectedPinNum, setSelectedPinNum] = useState<number>(spec?.pins[0]?.number ?? 1);

  if (!spec) return null;

  const half = spec.pinCount / 2;
  const leftPins = spec.pins.slice(0, half);
  const rightPins = spec.pins.slice(half).reverse();

  const activePin: IcPinInfo =
    spec.pins.find((p) => p.number === selectedPinNum) || spec.pins[0];

  const getLiveVoltage = (pin: IcPinInfo): number | null => {
    if (!pin.simPinId) return null;
    const key = `${component.id}:${pin.simPinId}`;
    return simulation.pinVoltages.has(key) ? (simulation.pinVoltages.get(key) ?? 0) : null;
  };

  const activeVoltage = getLiveVoltage(activePin);
  const activeStyle = ROLE_STYLES[activePin.role];

  return (
    <div className="bg-slate-950/80 border border-cyan-500/25 rounded-2xl p-2.5 flex flex-col gap-2">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          <Cpu className="w-3.5 h-3.5 text-cyan-400 shrink-0" />
          <span className="text-[11px] font-black text-white font-mono tracking-wide truncate">
            {spec.partNumber} Pinout
          </span>
        </div>
        <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-md bg-cyan-500/15 text-cyan-300 border border-cyan-500/30 shrink-0">
          {spec.packageName}
        </span>
      </div>

      {/* DIP Chip Visual Diagram */}
      <div className="relative flex items-stretch justify-between gap-1 py-1">
        {/* Left column pins: 1..half */}
        <div className="flex flex-col justify-between gap-1 w-[40%]">
          {leftPins.map((pin) => {
            const isSelected = activePin.number === pin.number;
            const style = ROLE_STYLES[pin.role];
            const v = getLiveVoltage(pin);
            return (
              <button
                key={pin.number}
                type="button"
                onMouseEnter={() => setSelectedPinNum(pin.number)}
                onFocus={() => setSelectedPinNum(pin.number)}
                onClick={() => setSelectedPinNum(pin.number)}
                className={`flex items-center justify-end gap-1 px-1 py-0.5 rounded-md text-[9px] font-mono transition border ${
                  isSelected
                    ? 'bg-white/10 border-cyan-400/70 text-white shadow-sm'
                    : 'bg-transparent border-transparent text-slate-300 hover:bg-white/5'
                }`}
                title={`Pin ${pin.number}: ${pin.name} — ${pin.description}`}
              >
                <span className="truncate font-bold">{pin.name}</span>
                {v !== null && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      v > 2.0 ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'bg-slate-600'
                    }`}
                  />
                )}
                <span
                  className={`min-w-[14px] text-center px-0.5 rounded text-[8px] font-black text-slate-950 ${style.dot}`}
                >
                  {pin.number}
                </span>
              </button>
            );
          })}
        </div>

        {/* Center IC Silicon Body */}
        <div className="flex-1 min-w-[44px] rounded-lg bg-gradient-to-b from-slate-800 via-slate-900 to-slate-950 border border-slate-600/70 shadow-inner relative flex flex-col items-center justify-center px-1 py-2 overflow-hidden">
          {/* Top DIP Notch */}
          <div className="absolute -top-1.5 left-1/2 -translate-x-1/2 w-5 h-3 rounded-b-full bg-slate-950 border border-slate-600/80" />
          {/* Pin 1 orientation dot */}
          <div className="absolute top-1.5 left-1.5 w-1.5 h-1.5 rounded-full bg-cyan-300/80" />
          <span className="text-[9px] font-mono font-black text-slate-200 tracking-wider [writing-mode:vertical-rl] rotate-180 select-none opacity-90">
            {spec.partNumber}
          </span>
        </div>

        {/* Right column pins: pinCount..half+1 */}
        <div className="flex flex-col justify-between gap-1 w-[40%]">
          {rightPins.map((pin) => {
            const isSelected = activePin.number === pin.number;
            const style = ROLE_STYLES[pin.role];
            const v = getLiveVoltage(pin);
            return (
              <button
                key={pin.number}
                type="button"
                onMouseEnter={() => setSelectedPinNum(pin.number)}
                onFocus={() => setSelectedPinNum(pin.number)}
                onClick={() => setSelectedPinNum(pin.number)}
                className={`flex items-center justify-start gap-1 px-1 py-0.5 rounded-md text-[9px] font-mono transition border ${
                  isSelected
                    ? 'bg-white/10 border-cyan-400/70 text-white shadow-sm'
                    : 'bg-transparent border-transparent text-slate-300 hover:bg-white/5'
                }`}
                title={`Pin ${pin.number}: ${pin.name} — ${pin.description}`}
              >
                <span
                  className={`min-w-[14px] text-center px-0.5 rounded text-[8px] font-black text-slate-950 ${style.dot}`}
                >
                  {pin.number}
                </span>
                {v !== null && (
                  <span
                    className={`w-1.5 h-1.5 rounded-full shrink-0 ${
                      v > 2.0 ? 'bg-emerald-400 shadow-[0_0_6px_rgba(52,211,153,0.9)]' : 'bg-slate-600'
                    }`}
                  />
                )}
                <span className="truncate font-bold">{pin.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Interactive Pin Tooltip Readout */}
      <div className="rounded-xl bg-slate-900/90 border border-white/10 p-2 flex flex-col gap-1">
        <div className="flex items-center justify-between gap-1.5">
          <div className="flex items-center gap-1.5 min-w-0">
            <Info className="w-3 h-3 text-cyan-400 shrink-0" />
            <span className="text-[10px] font-mono font-black text-white truncate">
              Pin {activePin.number}: {activePin.name}
            </span>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            {activeVoltage !== null && (
              <span className="text-[9px] font-mono font-bold text-emerald-300 bg-emerald-500/15 px-1.5 py-0.5 rounded border border-emerald-500/30">
                {activeVoltage.toFixed(2)}V
              </span>
            )}
            <span className={`text-[8px] font-mono font-black px-1.5 py-0.5 rounded border ${activeStyle.pill}`}>
              {activeStyle.label}
            </span>
          </div>
        </div>
        <p className="text-[10px] text-slate-300 leading-snug">{activePin.description}</p>
      </div>
    </div>
  );
};
