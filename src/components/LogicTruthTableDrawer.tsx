import React, { useMemo, useState } from 'react';
import { CircuitComponent, CircuitWire, SimulationResult } from '../types/circuit';
import { IC_PINOUTS } from '../data/icPinouts';
import { soundFX } from '../audio/SoundFX';
import { Table2, ChevronDown, ChevronUp, RotateCcw, Zap, Activity, Power } from 'lucide-react';

interface LogicTruthTableDrawerProps {
  component: CircuitComponent;
  components: CircuitComponent[];
  wires: CircuitWire[];
  simulation: SimulationResult;
  onUpdateComponent: (id: string, partial: Partial<CircuitComponent['properties']>) => void;
}

/**
 * Finds a switch or pushbutton connected to the given pin via direct wire hops.
 */
function findConnectedSwitch(
  targetPinId: string,
  components: CircuitComponent[],
  wires: CircuitWire[]
): CircuitComponent | null {
  const compMap = new Map(components.map((c) => [c.id, c]));
  const visited = new Set<string>([targetPinId]);
  const queue: string[] = [targetPinId];

  while (queue.length > 0) {
    const curr = queue.shift()!;
    for (const w of wires) {
      let next: string | null = null;
      if (w.fromPinId === curr) next = w.toPinId;
      else if (w.toPinId === curr) next = w.fromPinId;
      if (!next || visited.has(next)) continue;
      visited.add(next);
      const compId = next.split(':')[0];
      const comp = compMap.get(compId);
      if (!comp) continue;
      if (comp.type === 'switch' || comp.type === 'pushbutton') {
        return comp;
      }
      queue.push(next);
    }
  }
  return null;
}

/**
 * Attempts to detect R1, R2, and C1 connected to an NE555 timer in astable mode.
 */
function detect555AstableParts(
  timerId: string,
  components: CircuitComponent[],
  wires: CircuitWire[]
): { r1: number; r2: number; c1: number; detected: boolean } {
  const compMap = new Map(components.map((c) => [c.id, c]));
  const neighborsOfPin = (pinId: string): CircuitComponent[] => {
    const found = new Set<string>();
    for (const w of wires) {
      if (w.fromPinId === pinId) found.add(w.toPinId.split(':')[0]);
      else if (w.toPinId === pinId) found.add(w.fromPinId.split(':')[0]);
    }
    return Array.from(found)
      .map((id) => compMap.get(id))
      .filter((c): c is CircuitComponent => Boolean(c));
  };

  const dischNeighbors = neighborsOfPin(`${timerId}:disch`).filter((c) => c.type === 'resistor');
  const thresNeighbors = neighborsOfPin(`${timerId}:thres`);
  const trigNeighbors = neighborsOfPin(`${timerId}:trig`);

  // Find capacitor attached to thres or trig
  const capCandidates = [...thresNeighbors, ...trigNeighbors].filter((c) => c.type === 'capacitor');
  const cComp = capCandidates[0];

  // R2 connects disch to thres/trig; R1 connects disch to vcc/bat+
  const r2Comp = dischNeighbors.find((r) =>
    wires.some(
      (w) =>
        (w.fromPinId.startsWith(`${r.id}:`) && (w.toPinId === `${timerId}:thres` || w.toPinId === `${timerId}:trig`)) ||
        (w.toPinId.startsWith(`${r.id}:`) && (w.fromPinId === `${timerId}:thres` || w.fromPinId === `${timerId}:trig`))
    )
  );
  const r1Comp = dischNeighbors.find((r) => r.id !== r2Comp?.id);

  if (r1Comp && r2Comp && cComp) {
    return {
      r1: r1Comp.properties.resistance ?? 4700,
      r2: r2Comp.properties.resistance ?? 10000,
      c1: cComp.properties.capacitance ?? 22e-6,
      detected: true,
    };
  }

  // Fallback to any 2 resistors + 1 capacitor in the circuit for educational display
  const resistors = components.filter((c) => c.type === 'resistor');
  const caps = components.filter((c) => c.type === 'capacitor');
  if (resistors.length >= 2 && caps.length >= 1) {
    return {
      r1: resistors[0].properties.resistance ?? 4700,
      r2: resistors[1].properties.resistance ?? 10000,
      c1: caps[0].properties.capacitance ?? 22e-6,
      detected: false,
    };
  }

  return { r1: 4700, r2: 10000, c1: 22e-6, detected: false };
}

function formatResistance(r: number): string {
  if (r >= 1_000_000) return `${(r / 1_000_000).toFixed(1)}MΩ`;
  if (r >= 1000) return `${(r / 1000).toFixed(r % 1000 === 0 ? 0 : 1)}kΩ`;
  return `${Math.round(r)}Ω`;
}

function formatCap(c: number): string {
  if (c >= 1e-3) return `${(c * 1000).toFixed(1)}mF`;
  if (c >= 1e-6) return `${(c * 1e6).toFixed(c * 1e6 >= 10 ? 0 : 1)}µF`;
  return `${(c * 1e9).toFixed(0)}nF`;
}

export const LogicTruthTableDrawer: React.FC<LogicTruthTableDrawerProps> = ({
  component,
  components,
  wires,
  simulation,
  onUpdateComponent,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : true
  );

  const spec = IC_PINOUTS[component.type];
  const isGate = component.type.startsWith('gate_');
  const isNot = component.type === 'gate_not';
  const is555 = component.type === 'timer_555';

  const switchA = useMemo(
    () =>
      isGate
        ? findConnectedSwitch(`${component.id}:${isNot ? 'in' : 'in1'}`, components, wires)
        : null,
    [component.id, isGate, isNot, components, wires]
  );

  const switchB = useMemo(
    () =>
      isGate && !isNot ? findConnectedSwitch(`${component.id}:in2`, components, wires) : null,
    [component.id, isGate, isNot, components, wires]
  );

  const astable = useMemo(
    () => (is555 ? detect555AstableParts(component.id, components, wires) : null),
    [component.id, is555, components, wires]
  );

  if (!spec || (!isGate && !is555)) return null;

  // Compact toggle chip when collapsed
  if (!isOpen) {
    return (
      <button
        type="button"
        onClick={() => {
          soundFX.playClick();
          setIsOpen(true);
        }}
        className="fixed top-20 left-3 sm:left-4 z-30 flex items-center gap-2 px-3 py-2 rounded-2xl glass-modal border border-cyan-400/40 text-xs font-bold text-white shadow-xl hover:border-cyan-300 transition active:scale-95"
      >
        <Table2 className="w-4 h-4 text-cyan-400" />
        <span>{is555 ? 'NE555 State Table' : `${spec.partNumber} Truth Table`}</span>
        <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
      </button>
    );
  }

  // ---------------- LOGIC GATE TRUTH TABLE ----------------
  if (isGate) {
    const vInA = simulation.pinVoltages.get(`${component.id}:${isNot ? 'in' : 'in1'}`) ?? 0;
    const vInB = isNot ? 0 : simulation.pinVoltages.get(`${component.id}:in2`) ?? 0;
    const vOut = simulation.pinVoltages.get(`${component.id}:out`) ?? 0;

    const hasOverrideA = typeof component.properties.logicOverrideIn1 === 'boolean';
    const hasOverrideB = !isNot && typeof component.properties.logicOverrideIn2 === 'boolean';

    const bitA = hasOverrideA ? Boolean(component.properties.logicOverrideIn1) : vInA > 2.0;
    const bitB = isNot ? false : hasOverrideB ? Boolean(component.properties.logicOverrideIn2) : vInB > 2.0;

    const evalGate = (a: boolean, b: boolean): boolean => {
      switch (component.type) {
        case 'gate_and':
          return a && b;
        case 'gate_or':
          return a || b;
        case 'gate_xor':
          return a !== b;
        case 'gate_not':
          return !a;
        default:
          return false;
      }
    };

    const bitY = evalGate(bitA, bitB);

    const setInputA = (nextVal: boolean) => {
      soundFX.playClick(nextVal ? 1.25 : 0.95);
      if (switchA) {
        onUpdateComponent(switchA.id, { closed: nextVal });
        if (hasOverrideA) onUpdateComponent(component.id, { logicOverrideIn1: null });
      } else {
        onUpdateComponent(component.id, { logicOverrideIn1: nextVal });
      }
    };

    const setInputB = (nextVal: boolean) => {
      if (isNot) return;
      soundFX.playClick(nextVal ? 1.25 : 0.95);
      if (switchB) {
        onUpdateComponent(switchB.id, { closed: nextVal });
        if (hasOverrideB) onUpdateComponent(component.id, { logicOverrideIn2: null });
      } else {
        onUpdateComponent(component.id, { logicOverrideIn2: nextVal });
      }
    };

    const clearOverrides = () => {
      soundFX.playClick();
      onUpdateComponent(component.id, { logicOverrideIn1: null, logicOverrideIn2: null });
    };

    const rows: { a: boolean; b: boolean; y: boolean }[] = isNot
      ? [
          { a: false, b: false, y: evalGate(false, false) },
          { a: true, b: false, y: evalGate(true, false) },
        ]
      : [
          { a: false, b: false, y: evalGate(false, false) },
          { a: false, b: true, y: evalGate(false, true) },
          { a: true, b: false, y: evalGate(true, false) },
          { a: true, b: true, y: evalGate(true, true) },
        ];

    return (
      <div className="fixed top-20 left-3 sm:left-4 z-30 w-[calc(100vw-24px)] max-w-[276px] glass-modal rounded-3xl shadow-2xl border border-cyan-500/35 p-3.5 flex flex-col gap-2.5 text-slate-200 animate-in fade-in slide-in-from-left-4">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <div className="p-1.5 rounded-xl bg-cyan-500/15 border border-cyan-400/30 text-cyan-300">
              <Table2 className="w-3.5 h-3.5" />
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-black text-white truncate">
                {spec.partNumber} Truth Table
              </h4>
              <span className="text-[10px] font-mono text-cyan-300">{spec.expression}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setIsOpen(false)}
            className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
            title="Collapse Truth Table"
            aria-label="Collapse Truth Table"
          >
            <ChevronUp className="w-4 h-4" />
          </button>
        </div>

        {/* Live Input Toggle Buttons */}
        <div className={`grid gap-2 ${isNot ? 'grid-cols-1' : 'grid-cols-2'}`}>
          <button
            type="button"
            onClick={() => setInputA(!bitA)}
            className={`p-2 rounded-xl border text-left transition active:scale-95 ${
              bitA
                ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 shadow-sm shadow-emerald-500/20'
                : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-cyan-400/40'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-mono font-bold opacity-80">
                {switchA?.properties.label || 'IN A'}
              </span>
              <span
                className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black ${
                  bitA ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-200'
                }`}
              >
                {bitA ? '1' : '0'}
              </span>
            </div>
            <div className="text-[9px] font-mono mt-1 text-slate-400 flex items-center justify-between">
              <span>{hasOverrideA ? 'TEST' : `${vInA.toFixed(1)}V`}</span>
              <span>{switchA ? 'SWITCH' : 'TAP'}</span>
            </div>
          </button>

          {!isNot && (
            <button
              type="button"
              onClick={() => setInputB(!bitB)}
              className={`p-2 rounded-xl border text-left transition active:scale-95 ${
                bitB
                  ? 'bg-emerald-500/20 border-emerald-400/60 text-emerald-200 shadow-sm shadow-emerald-500/20'
                  : 'bg-slate-900/90 border-white/10 text-slate-300 hover:border-cyan-400/40'
              }`}
            >
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-mono font-bold opacity-80">
                  {switchB?.properties.label || 'IN B'}
                </span>
                <span
                  className={`px-1.5 py-0.5 rounded text-[9px] font-mono font-black ${
                    bitB ? 'bg-emerald-400 text-slate-950' : 'bg-slate-700 text-slate-200'
                  }`}
                >
                  {bitB ? '1' : '0'}
                </span>
              </div>
              <div className="text-[9px] font-mono mt-1 text-slate-400 flex items-center justify-between">
                <span>{hasOverrideB ? 'TEST' : `${vInB.toFixed(1)}V`}</span>
                <span>{switchB ? 'SWITCH' : 'TAP'}</span>
              </div>
            </button>
          )}
        </div>

        {/* Truth Table Grid */}
        <div className="rounded-2xl overflow-hidden border border-white/10 bg-slate-950/75 font-mono text-[11px]">
          <div
            className={`grid px-2.5 py-1.5 bg-slate-900/90 text-[10px] text-slate-400 font-bold border-b border-white/10 ${
              isNot ? 'grid-cols-2' : 'grid-cols-3'
            }`}
          >
            <span className="text-center">A</span>
            {!isNot && <span className="text-center">B</span>}
            <span className="text-center text-cyan-300">OUT Y</span>
          </div>

          {rows.map((row, idx) => {
            const isActive = isNot ? row.a === bitA : row.a === bitA && row.b === bitB;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setInputA(row.a);
                  if (!isNot) setInputB(row.b);
                }}
                className={`w-full grid px-2.5 py-1.5 items-center transition border-b last:border-b-0 border-white/5 ${
                  isNot ? 'grid-cols-2' : 'grid-cols-3'
                } ${
                  isActive
                    ? 'bg-emerald-500/20 text-white font-black ring-1 ring-inset ring-emerald-400/60'
                    : 'text-slate-400 hover:bg-white/5 hover:text-slate-200'
                }`}
                title="Tap to test this input combination"
              >
                <span className="text-center flex items-center justify-center gap-1">
                  {isActive && (
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                  )}
                  <span>{row.a ? '1' : '0'}</span>
                </span>
                {!isNot && <span className="text-center">{row.b ? '1' : '0'}</span>}
                <span
                  className={`text-center font-black ${
                    row.y
                      ? isActive
                        ? 'text-emerald-300'
                        : 'text-emerald-400/80'
                      : isActive
                      ? 'text-rose-300'
                      : 'text-slate-500'
                  }`}
                >
                  {row.y ? '1 (HIGH)' : '0 (LOW)'}
                </span>
              </button>
            );
          })}
        </div>

        {/* Live Output & Override Reset */}
        <div className="flex items-center justify-between gap-2 text-[10px] font-mono">
          <div className="flex items-center gap-1.5">
            <Zap className={`w-3.5 h-3.5 ${bitY ? 'text-emerald-400' : 'text-slate-500'}`} />
            <span className={bitY ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
              OUT: {vOut.toFixed(2)}V ({bitY ? 'HIGH' : 'LOW'})
            </span>
          </div>
          {(hasOverrideA || hasOverrideB) && (
            <button
              type="button"
              onClick={clearOverrides}
              className="flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-amber-500/15 border border-amber-400/40 text-amber-300 hover:bg-amber-500/25 transition"
              title="Clear manual test inputs and follow live wire voltages"
            >
              <RotateCcw className="w-2.5 h-2.5" />
              <span>Live</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  // ---------------- NE555 INTERACTIVE STATE TABLE ----------------
  const vVcc = simulation.pinVoltages.get(`${component.id}:vcc`) ?? 9;
  const vTrig = simulation.pinVoltages.get(`${component.id}:trig`) ?? 0;
  const vThres = simulation.pinVoltages.get(`${component.id}:thres`) ?? 0;
  const vRst = simulation.pinVoltages.get(`${component.id}:rst`) ?? vVcc;
  const vOut = simulation.pinVoltages.get(`${component.id}:out`) ?? 0;
  const rstWired = wires.some(
    (w) => w.fromPinId === `${component.id}:rst` || w.toPinId === `${component.id}:rst`
  );

  const safeVcc = Math.max(1, vVcc);
  const trigLevel = safeVcc / 3;
  const thresLevel = (2 * safeVcc) / 3;

  const isResetActive = Boolean(component.properties.timerManualReset) || (rstWired && vRst < 0.7);
  const isTrigLow = Boolean(component.properties.timerManualTrig) || vTrig < trigLevel;
  const isThresHigh = vThres > thresLevel;
  const outHigh = Boolean(component.properties.logicOutputHigh);

  const activeMode: 'reset' | 'set' | 'discharge' | 'hold' = isResetActive
    ? 'reset'
    : isThresHigh
    ? 'discharge'
    : isTrigLow
    ? 'set'
    : 'hold';

  const r1 = astable?.r1 ?? 4700;
  const r2 = astable?.r2 ?? 10000;
  const c1 = astable?.c1 ?? 22e-6;
  const freqHz = 1.44 / ((r1 + 2 * r2) * c1);
  const dutyPct = ((r1 + r2) / (r1 + 2 * r2)) * 100;
  const periodMs = freqHz > 0 ? 1000 / freqHz : 0;

  const stateRows: {
    id: 'reset' | 'set' | 'discharge' | 'hold';
    cond: string;
    out: string;
    dis: string;
  }[] = [
    { id: 'reset', cond: 'RST < 0.7V', out: '0 (LOW)', dis: 'ON (GND)' },
    { id: 'set', cond: 'TRIG < ⅓VCC', out: '1 (HIGH)', dis: 'OFF (Hi-Z)' },
    { id: 'discharge', cond: 'THR > ⅔VCC', out: '0 (LOW)', dis: 'ON (GND)' },
    { id: 'hold', cond: '⅓–⅔ VCC', out: 'HOLD', dis: 'HOLD' },
  ];

  return (
    <div className="fixed top-20 left-3 sm:left-4 z-30 w-[calc(100vw-24px)] max-w-[288px] glass-modal rounded-3xl shadow-2xl border border-amber-500/35 p-3.5 flex flex-col gap-2.5 text-slate-200 animate-in fade-in slide-in-from-left-4">
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-2 border-b border-white/10">
        <div className="flex items-center gap-2 min-w-0">
          <div className="p-1.5 rounded-xl bg-amber-500/15 border border-amber-400/30 text-amber-300">
            <Activity className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h4 className="text-xs font-black text-white truncate">NE555 Live State Table</h4>
            <span className="text-[10px] font-mono text-amber-300">
              OUT: {vOut.toFixed(2)}V ({outHigh ? 'HIGH' : 'LOW'})
            </span>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setIsOpen(false)}
          className="p-1 rounded-lg hover:bg-white/10 text-slate-400 hover:text-white transition"
          aria-label="Collapse NE555 Drawer"
        >
          <ChevronUp className="w-4 h-4" />
        </button>
      </div>

      {/* Live Pin Thresholds */}
      <div className="grid grid-cols-3 gap-1.5 text-[9px] font-mono text-center">
        <div className="rounded-lg bg-slate-950/80 border border-white/10 p-1.5">
          <div className="text-slate-500">VCC</div>
          <div className="text-rose-300 font-bold">{vVcc.toFixed(1)}V</div>
        </div>
        <div className="rounded-lg bg-slate-950/80 border border-white/10 p-1.5">
          <div className="text-slate-500">TRIG</div>
          <div className="text-cyan-300 font-bold">{vTrig.toFixed(1)}V</div>
        </div>
        <div className="rounded-lg bg-slate-950/80 border border-white/10 p-1.5">
          <div className="text-slate-500">THR</div>
          <div className="text-amber-300 font-bold">{vThres.toFixed(1)}V</div>
        </div>
      </div>

      {/* Interactive Control Buttons */}
      <div className="grid grid-cols-2 gap-1.5">
        <button
          type="button"
          onClick={() => {
            soundFX.playClick(1.2);
            onUpdateComponent(component.id, {
              timerManualTrig: !component.properties.timerManualTrig,
              timerManualReset: false,
            });
          }}
          className={`py-1.5 px-2 rounded-xl border text-[10px] font-mono font-bold flex items-center justify-center gap-1 transition active:scale-95 ${
            component.properties.timerManualTrig
              ? 'bg-emerald-500 text-slate-950 border-emerald-300'
              : 'bg-slate-900 text-cyan-300 border-cyan-500/30 hover:bg-slate-800'
          }`}
        >
          <Zap className="w-3 h-3" />
          <span>{component.properties.timerManualTrig ? 'TRIG: LOW' : 'Pulse TRIG'}</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundFX.playClick(0.9);
            onUpdateComponent(component.id, {
              timerManualReset: !component.properties.timerManualReset,
              timerManualTrig: false,
            });
          }}
          className={`py-1.5 px-2 rounded-xl border text-[10px] font-mono font-bold flex items-center justify-center gap-1 transition active:scale-95 ${
            component.properties.timerManualReset
              ? 'bg-rose-500 text-white border-rose-300'
              : 'bg-slate-900 text-rose-300 border-rose-500/30 hover:bg-slate-800'
          }`}
        >
          <Power className="w-3 h-3" />
          <span>{component.properties.timerManualReset ? 'RESET ON' : 'Hold RESET'}</span>
        </button>
      </div>

      {/* Comparator Truth Table */}
      <div className="rounded-2xl overflow-hidden border border-white/10 bg-slate-950/75 font-mono text-[10px]">
        <div className="grid grid-cols-3 px-2 py-1.5 bg-slate-900/90 text-slate-400 font-bold border-b border-white/10">
          <span>Condition</span>
          <span className="text-center">OUT</span>
          <span className="text-right">DIS</span>
        </div>
        {stateRows.map((row) => {
          const active = row.id === activeMode;
          return (
            <div
              key={row.id}
              className={`grid grid-cols-3 px-2 py-1.5 border-b last:border-b-0 border-white/5 items-center ${
                active
                  ? 'bg-amber-500/20 text-white font-black ring-1 ring-inset ring-amber-400/60'
                  : 'text-slate-400'
              }`}
            >
              <span className="flex items-center gap-1 truncate">
                {active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-pulse shrink-0" />
                )}
                <span className="truncate">{row.cond}</span>
              </span>
              <span className={`text-center ${active ? 'text-emerald-300' : ''}`}>{row.out}</span>
              <span className="text-right">{row.dis}</span>
            </div>
          );
        })}
      </div>

      {/* Astable Frequency Formula Readout */}
      <div className="rounded-xl bg-cyan-950/40 border border-cyan-500/30 p-2 font-mono">
        <div className="text-[9px] text-cyan-300 font-bold">
          f = 1.44 / ((R1 + 2·R2) · C1)
        </div>
        <div className="text-[9px] text-slate-400 mt-0.5">
          R1={formatResistance(r1)} · R2={formatResistance(r2)} · C1={formatCap(c1)}
        </div>
        <div className="flex items-center justify-between text-[10px] mt-1">
          <span className="text-emerald-300 font-black">≈ {freqHz.toFixed(2)} Hz</span>
          <span className="text-slate-300">T={periodMs.toFixed(0)}ms</span>
          <span className="text-amber-300 font-bold">D={dutyPct.toFixed(1)}%</span>
        </div>
      </div>
    </div>
  );
};
