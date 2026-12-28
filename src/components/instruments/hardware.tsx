import React, { useRef } from 'react';
import { soundFX } from '../../audio/SoundFX';
import { NativeBridge } from '../../utils/nativeBridge';

// ============================================================================
// Front-panel parts shared by the instruments: knobs, displays, jacks, cases
// ============================================================================

const SWEEP = 270; // Degrees a knob can turn from end to end

const detent = () => {
  soundFX.playDialTick();
  NativeBridge.haptic('light');
};

export interface RotaryKnobProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (value: number) => void;
  size?: number;
  /** Spoken value for screen readers */
  valueText?: string;
  /** Printed around the knob, spread evenly over its travel */
  marks?: React.ReactNode[];
  activeMark?: number;
  capColor?: string;
  markClassName?: string;
  activeMarkClassName?: string;
}

/**
 * Knob that turns with a finger and clicks at every step.
 * A tap on its right or left half moves one step, and the arrow keys work too.
 */
export const RotaryKnob: React.FC<RotaryKnobProps> = ({
  label,
  value,
  min,
  max,
  step,
  onChange,
  size = 52,
  valueText,
  marks,
  activeMark,
  capColor = '#3a3d43',
  markClassName = 'text-[9px] font-bold text-neutral-700',
  activeMarkClassName = '!text-red-700',
}) => {
  const drag = useRef<{ angle: number; travel: number; from: number; last: number; moved: boolean } | null>(null);

  const snap = (v: number) => Number(Math.min(max, Math.max(min, min + Math.round((v - min) / step) * step)).toFixed(6));
  const set = (v: number) => {
    const next = snap(v);
    if (next === value) return;
    detent();
    onChange(next);
  };

  const pointerAngle = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return (Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180) / Math.PI;
  };

  const handleMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const angle = pointerAngle(e);
    let delta = angle - d.angle;
    if (delta > 180) delta -= 360;
    if (delta < -180) delta += 360;
    d.angle = angle;
    d.travel += delta;
    if (Math.abs(d.travel) > 6) d.moved = true;
    if (!d.moved) return;
    const next = snap(d.from + (d.travel / SWEEP) * (max - min));
    if (next !== d.last) {
      d.last = next;
      detent();
      onChange(next);
    }
  };

  const handleUp = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    drag.current = null;
    if (!d || d.moved || e.type === 'pointercancel') return;
    const r = e.currentTarget.getBoundingClientRect();
    set(value + (e.clientX >= r.left + r.width / 2 ? step : -step));
  };

  const turn = -SWEEP / 2 + ((value - min) / (max - min)) * SWEEP;
  const pad = marks ? 17 : 7;
  const outer = size + pad * 2;
  const ticks = marks ? marks.length : 11;

  return (
    <div className="relative shrink-0" style={{ width: outer, height: outer }}>
      <svg viewBox={`0 0 ${outer} ${outer}`} className="absolute inset-0 w-full h-full" aria-hidden="true">
        {Array.from({ length: ticks }, (_, i) => {
          const a = ((-SWEEP / 2 + (i / (ticks - 1)) * SWEEP - 90) * Math.PI) / 180;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const r1 = size / 2 + 2;
          return (
            <line
              key={i}
              x1={outer / 2 + c * r1}
              y1={outer / 2 + s * r1}
              x2={outer / 2 + c * (r1 + 4)}
              y2={outer / 2 + s * (r1 + 4)}
              stroke="currentColor"
              strokeWidth={1.4}
            />
          );
        })}
      </svg>
      {marks?.map((mark, i) => {
        const a = ((-SWEEP / 2 + (i / (marks.length - 1)) * SWEEP - 90) * Math.PI) / 180;
        const r = size / 2 + 9;
        return (
          <span
            key={i}
            className={`absolute leading-none whitespace-nowrap pointer-events-none ${markClassName} ${
              activeMark === i ? activeMarkClassName : ''
            }`}
            style={{
              left: outer / 2 + Math.cos(a) * r,
              top: outer / 2 + Math.sin(a) * r,
              // Grow away from the knob, so wide marks never touch the ticks
              transform: `translate(${(Math.cos(a) - 1) * 50}%, ${(Math.sin(a) - 1) * 50}%)`,
            }}
          >
            {mark}
          </span>
        );
      })}
      <div
        role="slider"
        tabIndex={0}
        aria-label={label}
        aria-valuemin={min}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={valueText}
        title={`${label}: drag around to turn, tap a side to step`}
        onPointerDown={(e) => {
          e.stopPropagation();
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { angle: pointerAngle(e), travel: 0, from: value, last: value, moved: false };
        }}
        onPointerMove={handleMove}
        onPointerUp={handleUp}
        onPointerCancel={handleUp}
        onKeyDown={(e) => {
          const dir = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key];
          if (!dir) return;
          e.preventDefault();
          set(value + dir * step);
        }}
        className="absolute rounded-full cursor-grab active:cursor-grabbing touch-none outline-none focus-visible:ring-2 focus-visible:ring-sky-500"
        style={{
          inset: pad,
          background: 'repeating-conic-gradient(#33353a 0deg 5deg, #17181b 5deg 10deg)',
          boxShadow: '0 5px 9px rgba(0,0,0,0.5), 0 1px 2px rgba(0,0,0,0.6)',
        }}
      >
        {/* The highlight stays put while the pointer turns, as light on a real knob does */}
        <div
          className="absolute rounded-full"
          style={{
            inset: '11%',
            background: `radial-gradient(circle at 34% 24%, rgba(255,255,255,0.38), rgba(255,255,255,0) 46%), linear-gradient(160deg, ${capColor}, #17181b)`,
            boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.28), inset 0 -2px 4px rgba(0,0,0,0.5)',
          }}
        />
        <div className="absolute inset-0" style={{ transform: `rotate(${turn}deg)` }}>
          <span className="absolute left-1/2 top-[5%] h-[34%] w-[3px] -translate-x-1/2 rounded-full bg-white shadow-[0_0_1px_rgba(0,0,0,0.8)]" />
        </div>
      </div>
    </div>
  );
};

// Segments a..g per character
const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc',
  '8': 'abcdefg', '9': 'abcdfg', '-': 'g', O: 'abcdef', L: 'def', F: 'aefg', ' ': '',
};
const SEGMENT_SHAPES: Record<string, string> = {
  a: '3,1 17,1 14,4.6 6,4.6',
  b: '18,2 18,16.2 16,17.6 14.6,15.6 14.6,5.4',
  c: '18,19.8 18,34 14.6,30.6 14.6,20.4 16,18.4',
  d: '3,35 17,35 14,31.4 6,31.4',
  e: '2,19.8 4,18.4 5.4,20.4 5.4,30.6 2,34',
  f: '2,2 5.4,5.4 5.4,15.6 4,17.6 2,16.2',
  g: '4.8,18 6.4,16.3 13.6,16.3 15.2,18 13.6,19.7 6.4,19.7',
};

/** Seven-segment readout; unlit segments stay faintly visible */
export const SevenSegment: React.FC<{ text: string; height: number; color: string; ghost: string; digits?: number; glow?: boolean }> = ({
  text,
  height,
  color,
  ghost,
  digits = 0,
  glow = false,
}) => {
  const cells: { char: string; dot: boolean }[] = [];
  for (const char of text) {
    if (char === '.' && cells.length > 0) cells[cells.length - 1].dot = true;
    else cells.push({ char, dot: false });
  }
  while (cells.length < digits) cells.unshift({ char: ' ', dot: false });
  return (
    <svg
      role="img"
      aria-label={text}
      viewBox={`0 0 ${cells.length * 25} 36`}
      style={{ height, maxWidth: '100%', filter: glow ? `drop-shadow(0 0 3px ${color})` : undefined }}
    >
      {cells.map(({ char, dot }, i) => (
        <g key={i} transform={`translate(${i * 25 + 2} 0) skewX(-5)`}>
          {Object.entries(SEGMENT_SHAPES).map(([id, points]) => (
            <polygon key={id} points={points} fill={SEGMENTS[char]?.includes(id) ? color : ghost} />
          ))}
          <circle cx={22.6} cy={33.4} r={1.9} fill={dot ? color : ghost} />
        </g>
      ))}
    </svg>
  );
};

/** Grey liquid-crystal window with dark segments */
export const LCD_STYLE: React.CSSProperties = {
  background: 'linear-gradient(170deg, #c6cfb4, #a9b497)',
  boxShadow: 'inset 0 3px 7px rgba(0,0,0,0.5), inset 0 0 0 1px rgba(0,0,0,0.35), 0 1px 0 rgba(255,255,255,0.35)',
  color: '#1c2118',
};
export const LCD_INK = '#1c2118';
export const LCD_GHOST = 'rgba(28,33,24,0.07)';

export const Screw: React.FC<{ className?: string }> = ({ className = '' }) => (
  <span
    aria-hidden="true"
    className={`block w-2.5 h-2.5 rounded-full ${className}`}
    style={{
      background:
        'linear-gradient(38deg, transparent 43%, rgba(0,0,0,0.65) 43% 57%, transparent 57%), radial-gradient(circle at 35% 30%, #e6e8ea, #7d8288)',
      boxShadow: 'inset 0 0 1px rgba(0,0,0,0.7), 0 1px 0 rgba(255,255,255,0.4)',
    }}
  />
);

/** 4 mm banana socket */
export const BananaJack: React.FC<{ color: string; label: string }> = ({ color, label }) => (
  <div className="flex flex-col items-center gap-1">
    <span
      className="block w-6 h-6 rounded-full"
      style={{
        background: `radial-gradient(circle, #050505 0 24%, #b8963f 25% 34%, ${color} 36%)`,
        boxShadow: 'inset 0 2px 2px rgba(255,255,255,0.3), 0 2px 4px rgba(0,0,0,0.5)',
      }}
    />
    <span className="text-[9px] font-bold leading-none">{label}</span>
  </div>
);

/** BNC socket with its coloured channel ring */
export const BncJack: React.FC<{ ring?: string; label: string }> = ({ ring = '#8b9096', label }) => (
  <div className="flex flex-col items-center gap-1">
    <span
      className="block w-7 h-7 rounded-full"
      style={{
        background: 'radial-gradient(circle, #d6b35c 0 9%, #f0f0ec 10% 27%, #595e64 28% 33%, #cfd3d7 34% 52%, #8b9096 53%)',
        boxShadow: `0 0 0 2px ${ring}, 0 3px 5px rgba(0,0,0,0.45), inset 0 1px 1px rgba(255,255,255,0.7)`,
      }}
    />
    <span className="text-[9px] font-bold leading-none">{label}</span>
  </div>
);

/** Moulded push key with a status lamp; it stays pressed in while active */
export const PanelKey: React.FC<{
  active?: boolean;
  lamp?: string;
  onClick: () => void;
  children: React.ReactNode;
  title?: string;
  className?: string;
}> = ({ active = false, lamp = '#22c55e', onClick, children, title, className = '' }) => (
  <button
    type="button"
    title={title}
    aria-pressed={active}
    onClick={() => {
      soundFX.playClick(active ? 0.95 : 1.2);
      NativeBridge.haptic('light');
      onClick();
    }}
    className={`min-h-[36px] px-2 rounded-md text-[11px] font-bold text-neutral-800 flex items-center justify-center gap-1.5 active:translate-y-px ${className}`}
    style={{
      background: active ? 'linear-gradient(#b9bcb8, #cdd0cb)' : 'linear-gradient(#f4f5f2, #cfd2cd)',
      boxShadow: active
        ? 'inset 0 2px 4px rgba(0,0,0,0.4), 0 1px 0 rgba(255,255,255,0.6)'
        : '0 3px 0 #8f938e, 0 4px 6px rgba(0,0,0,0.35), inset 0 1px 0 #fff',
      transform: active ? 'translateY(2px)' : undefined,
    }}
  >
    <span
      className="w-1.5 h-1.5 rounded-full shrink-0"
      style={{ background: active ? lamp : '#6b706b', boxShadow: active ? `0 0 6px ${lamp}` : 'inset 0 1px 1px rgba(0,0,0,0.5)' }}
    />
    {children}
  </button>
);

/** Bench instrument housing: dark bumper frame around a light, faintly textured front panel */
export const InstrumentCase: React.FC<{ name: string; model: string; children: React.ReactNode; extra?: React.ReactNode }> = ({
  name,
  model,
  children,
  extra,
}) => (
  <section
    aria-label={name}
    className="rounded-2xl p-2 min-w-0"
    style={{
      background: 'linear-gradient(165deg, #4d5157, #25272b 40%, #17181b)',
      boxShadow: '0 16px 28px rgba(0,0,0,0.5), inset 0 1px 0 rgba(255,255,255,0.3)',
    }}
  >
    <div
      className="rounded-xl p-2.5 text-neutral-800 h-full flex flex-col gap-2.5"
      style={{
        background: 'radial-gradient(rgba(0,0,0,0.05) 0.6px, transparent 0.8px) 0 0 / 3px 3px, linear-gradient(168deg, #e9eae5, #c4c7c1)',
        boxShadow: 'inset 0 1px 0 #fff, inset 0 -2px 4px rgba(0,0,0,0.25)',
      }}
    >
      <header className="flex items-center gap-2 min-w-0">
        <Screw className="shrink-0" />
        <div className="min-w-0 flex-1 leading-tight">
          <h2 className="text-[11px] sm:text-xs font-extrabold tracking-wide truncate">{name}</h2>
          <p className="text-[9px] text-neutral-600 truncate">{model}</p>
        </div>
        {extra}
        <Screw className="shrink-0" />
      </header>
      {children}
    </div>
  </section>
);
