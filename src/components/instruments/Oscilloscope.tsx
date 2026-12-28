import React, { useState, useRef, useEffect } from 'react';
import { OscilloscopeState, SimulationResult } from '../../types/circuit';
import { analyzeSignal, findScopeFrame, SampleBuffer, SIM_DT, SignalStats, sliceFrame, spectrum } from '../../engine/instruments';
import { X } from 'lucide-react';
import { BncJack, PanelKey, RotaryKnob, Screw } from './hardware';

export const SCOPE_HISTORY = 4096;
const DIVS_X = 8;
const DIVS_Y = 6;

const VOLT_STEPS = [0.5, 1, 2, 5];
const TIME_STEPS = [5, 10, 50, 200];

interface ScopeTrace {
  color: string;
  points: (number | null)[];
}

const describe = (stats: SignalStats) =>
  `${stats.vpp.toFixed(2)}Vpp ${stats.rms.toFixed(2)}Vrms ${
    stats.freq === null ? '--Hz' : `${stats.freq.toFixed(stats.freq < 10 ? 2 : 1)}Hz`
  }`;

interface OscilloscopeProps {
  state: OscilloscopeState;
  simulation: SimulationResult; // Not read directly: each new result repaints the screen
  history: { ch1: SampleBuffer; ch2: SampleBuffer };
  maxSourceHz: number; // Fastest AC source on the board
  onUpdateState: (partial: Partial<OscilloscopeState>) => void;
  onClose: () => void;
}

const getBannerSafeOffset = (): number => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ad-banner-height')) || 0;
};

const getScopeWidth = (): number => {
  if (typeof window === 'undefined') return 364;
  // On phones, leave room on the right for the vertical quick toolbar (~64px)
  if (window.innerWidth < 640) {
    return Math.max(260, Math.min(330, window.innerWidth - 74));
  }
  return Math.min(384, window.innerWidth - 20);
};

const clampScopePosition = (x: number, y: number, elHeight = 408) => {
  if (typeof window === 'undefined') return { x: Math.max(8, x), y: Math.max(56, y) };
  const w = getScopeWidth();
  const rightReserve = window.innerWidth < 640 ? 64 : 10;
  const maxX = Math.max(8, window.innerWidth - w - rightReserve);
  const bottomReserve = 96 + getBannerSafeOffset();
  const maxY = Math.max(56, window.innerHeight - elHeight - bottomReserve);
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(56, Math.min(maxY, y)),
  };
};

export const Oscilloscope: React.FC<OscilloscopeProps> = ({
  state,
  history,
  maxSourceHz,
  onUpdateState,
  onClose,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const lastFrameRef = useRef<ScopeTrace[]>([]);

  const width = Math.round((state.timeDivMs / 1000 / SIM_DT) * DIVS_X); // samples across the screen
  const ch1On = state.probe.attachedPinId !== null;
  const ch2On = state.probe2.attachedPinId !== null;
  const tooFast = maxSourceHz > 1 / SIM_DT / 4;

  // Look back at least half a second, so slow time bases aren't needed to measure frequency
  const lookBack = Math.min(SCOPE_HISTORY, Math.max(500, width * 2));
  const ch1 = history.ch1.last(lookBack);
  const ch2 = history.ch2.last(lookBack);
  const stats1 = analyzeSignal(ch1);
  const stats2 = analyzeSignal(ch2);

  // The trigger follows CH1, or CH2 when only that probe is connected
  const triggerSamples = ch1On || !ch2On ? ch1 : ch2;
  const frame = findScopeFrame(triggerSamples, width, {
    mode: state.triggerMode,
    edge: state.triggerEdge,
    level: state.triggerLevel,
  });
  const triggerStatus = !state.running ? 'STOP' : !frame ? 'WAIT' : frame.triggered ? "TRIG'D" : 'AUTO';

  // Render phosphor waveform or FFT spectrum
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // Dark phosphor CRT background
    ctx.fillStyle = '#03140c';
    ctx.fillRect(0, 0, w, h);

    if (state.displayMode === 'fft') {
      const numBars = 32;
      const barWidth = (w - 20) / numBars;

      ctx.strokeStyle = 'rgba(6, 182, 212, 0.15)';
      ctx.lineWidth = 1;
      for (let y = 20; y < h; y += 30) {
        ctx.beginPath();
        ctx.moveTo(10, y);
        ctx.lineTo(w - 10, y);
        ctx.stroke();
      }

      const bands = spectrum(triggerSamples.slice(-256), numBars);
      const pixelsPerVolt = h / DIVS_Y / state.voltsDiv;
      bands.forEach((amplitude, b) => {
        const barH = Math.min(h - 40, amplitude * pixelsPerVolt);
        const bx = 10 + b * barWidth;
        const by = h - 15 - barH;

        const grad = ctx.createLinearGradient(0, by, 0, h - 15);
        grad.addColorStop(0, '#22c55e');
        grad.addColorStop(0.5, '#06b6d4');
        grad.addColorStop(1, '#0284c7');
        ctx.fillStyle = grad;
        ctx.fillRect(bx, by, barWidth - 2, barH);

        // Peak cap
        ctx.fillStyle = '#facc15';
        ctx.fillRect(bx, by - 2, barWidth - 2, 2);
      });

      const nyquist = 1 / SIM_DT / 2;
      ctx.fillStyle = '#94a3b8';
      ctx.font = '9px monospace';
      ctx.fillText('0Hz', 10, h - 4);
      ctx.fillText(`${nyquist / 2}Hz`, w / 2 - 15, h - 4);
      ctx.fillText(`${nyquist}Hz`, w - 35, h - 4);
      return;
    }

    // Graticule
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.15)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (let i = 0; i <= DIVS_X; i++) {
      ctx.moveTo((i * w) / DIVS_X, 0);
      ctx.lineTo((i * w) / DIVS_X, h);
    }
    for (let j = 0; j <= DIVS_Y; j++) {
      ctx.moveTo(0, (j * h) / DIVS_Y);
      ctx.lineTo(w, (j * h) / DIVS_Y);
    }
    ctx.stroke();

    // Center crosshair
    ctx.strokeStyle = 'rgba(34, 197, 94, 0.35)';
    ctx.beginPath();
    ctx.moveTo(0, h / 2);
    ctx.lineTo(w, h / 2);
    ctx.moveTo(w / 2, 0);
    ctx.lineTo(w / 2, h);
    ctx.stroke();

    // Without a trigger in NORMAL mode the previous picture stays on screen
    if (frame) {
      lastFrameRef.current = [
        ...(ch2On ? [{ color: '#22d3ee', points: sliceFrame(ch2, frame.start, width) }] : []),
        ...(ch1On ? [{ color: '#facc15', points: sliceFrame(ch1, frame.start, width) }] : []),
      ];
    }

    const toY = (volts: number) => h / 2 - (volts * h) / DIVS_Y / state.voltsDiv;
    for (const { color, points } of lastFrameRef.current) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 2;
      ctx.lineJoin = 'round';
      ctx.shadowColor = color;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      let drawing = false;
      points.forEach((v, i) => {
        if (v === null) return;
        const x = (i / (points.length - 1)) * w;
        if (drawing) ctx.lineTo(x, toY(v));
        else ctx.moveTo(x, toY(v));
        drawing = true;
      });
      ctx.stroke();
      ctx.restore();
    }

    // Trigger level marker on the right edge
    if (frame && (frame.triggered || state.triggerLevel !== null)) {
      const y = Math.max(5, Math.min(h - 5, toY(frame.level)));
      ctx.fillStyle = '#fb923c';
      ctx.beginPath();
      ctx.moveTo(w - 8, y);
      ctx.lineTo(w, y - 5);
      ctx.lineTo(w, y + 5);
      ctx.fill();
      ctx.save();
      ctx.strokeStyle = 'rgba(251, 146, 60, 0.35)';
      ctx.setLineDash([3, 4]);
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(w - 8, y);
      ctx.stroke();
      ctx.restore();
    }
  });

  const levelStep = state.voltsDiv / 4;
  const levelLimit = state.voltsDiv * (DIVS_Y / 2);

  // Window drag
  const startDrag = (clientX: number, clientY: number) => {
    setIsDragging(true);
    setDragOffset({
      x: clientX - state.x,
      y: clientY - state.y,
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input, [role="slider"]')) return;
    startDrag(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input, [role="slider"]')) return;
    if (e.touches.length === 1) {
      startDrag(e.touches[0].clientX, e.touches[0].clientY);
    }
  };

  useEffect(() => {
    const getHeight = () => containerRef.current?.offsetHeight || 408;
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        onUpdateState(clampScopePosition(e.clientX - dragOffset.x, e.clientY - dragOffset.y, getHeight()));
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (isDragging && e.touches.length === 1) {
        onUpdateState(
          clampScopePosition(e.touches[0].clientX - dragOffset.x, e.touches[0].clientY - dragOffset.y, getHeight())
        );
      }
    };
    const handleEnd = () => {
      setIsDragging(false);
    };
    if (isDragging) {
      window.addEventListener('mousemove', handleMouseMove);
      window.addEventListener('mouseup', handleEnd);
      window.addEventListener('touchmove', handleTouchMove, { passive: true });
      window.addEventListener('touchend', handleEnd);
      window.addEventListener('touchcancel', handleEnd);
    }
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleEnd);
      window.removeEventListener('touchmove', handleTouchMove);
      window.removeEventListener('touchend', handleEnd);
      window.removeEventListener('touchcancel', handleEnd);
    };
  }, [isDragging, dragOffset, onUpdateState, state.x, state.y]);

  const safeWidth = getScopeWidth();
  const { x: clampedLeft, y: clampedTop } = clampScopePosition(
    state.x,
    state.y,
    containerRef.current?.offsetHeight || 408
  );

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      style={{
        left: `${clampedLeft}px`,
        top: `${clampedTop}px`,
        width: `${safeWidth}px`,
        background: 'linear-gradient(165deg, #4d5157, #25272b 40%, #17181b)',
        boxShadow: '0 20px 36px rgba(0,0,0,0.55), inset 0 1px 0 rgba(255,255,255,0.3)',
      }}
      className="fixed z-40 max-w-[calc(100vw-20px)] p-2 rounded-2xl select-none cursor-grab active:cursor-grabbing font-sans touch-none"
    >
      <div
        className="rounded-xl p-2 text-neutral-800"
        style={{
          background: 'linear-gradient(168deg, #e9eae5, #c4c7c1)',
          boxShadow: 'inset 0 1px 0 #fff, inset 0 -2px 4px rgba(0,0,0,0.25)',
        }}
      >
        <div className="flex items-center gap-1.5 pb-2 text-[11px] font-extrabold">
          <Screw />
          <span className="flex-1 truncate">DSO-2000</span>
          <PanelKey
            active={state.displayMode === 'fft'}
            onClick={() => onUpdateState({ displayMode: state.displayMode === 'fft' ? 'waveform' : 'fft' })}
            title="Toggle FFT Frequency Spectrum Mode"
          >
            FFT
          </PanelKey>
          <PanelKey
            active={state.running}
            onClick={() => onUpdateState({ running: !state.running })}
            title={state.running ? 'Hold the picture' : 'Run'}
          >
            RUN
          </PanelKey>
          <button
            onClick={onClose}
            aria-label="Close oscilloscope"
            className="w-8 h-9 rounded-md flex items-center justify-center text-neutral-600 hover:text-black"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Recessed screen */}
        <div className="relative rounded-lg p-1.5 bg-[#101113] shadow-[inset_0_3px_8px_#000,0_1px_0_#fff]">
          <canvas ref={canvasRef} width={360} height={160} className="w-full h-40 block rounded" />
          <div className="absolute inset-1.5 rounded pointer-events-none bg-[linear-gradient(150deg,rgba(255,255,255,0.09),transparent_38%)]" />

          <div className="absolute top-2.5 left-3 flex flex-col gap-0.5 text-[10px] font-mono font-bold">
            {ch1On && <span className="text-yellow-300">1: {describe(stats1)}</span>}
            {ch2On && <span className="text-cyan-300">2: {describe(stats2)}</span>}
            {!ch1On && !ch2On && <span className="text-slate-300">Drag a probe onto a pin</span>}
          </div>
          <div className="absolute top-2.5 right-3 text-[10px] font-mono font-bold text-orange-300">{triggerStatus}</div>
          {tooFast && (
            <div className="absolute bottom-2.5 left-3 text-[9px] font-mono font-bold text-amber-300">
              {maxSourceHz}Hz too fast to sample
            </div>
          )}
          <div
            className={`absolute right-3 text-[10px] font-mono text-cyan-300 ${
              state.displayMode === 'fft' ? 'bottom-7' : 'bottom-2.5'
            }`}
          >
            {state.displayMode === 'fft' ? 'FFT SPECTRUM' : `${state.voltsDiv}V/DIV | ${state.timeDivMs}ms/DIV`}
          </div>
        </div>

        <div className="mt-2 grid grid-cols-3 text-center text-[10px] font-bold">
          <div className="flex flex-col items-center">
            <RotaryKnob
              label="Volts per division"
              size={40}
              value={Math.max(0, VOLT_STEPS.indexOf(state.voltsDiv))}
              min={0}
              max={VOLT_STEPS.length - 1}
              step={1}
              valueText={`${state.voltsDiv} V`}
              onChange={(i) => onUpdateState({ voltsDiv: VOLT_STEPS[i] })}
              marks={VOLT_STEPS}
              activeMark={VOLT_STEPS.indexOf(state.voltsDiv)}
            />
            <span>VOLTS/DIV</span>
          </div>
          <div className="flex flex-col items-center">
            <RotaryKnob
              label="Time per division"
              size={40}
              value={Math.max(0, TIME_STEPS.indexOf(state.timeDivMs))}
              min={0}
              max={TIME_STEPS.length - 1}
              step={1}
              valueText={`${state.timeDivMs} ms`}
              onChange={(i) => onUpdateState({ timeDivMs: TIME_STEPS[i] })}
              marks={TIME_STEPS}
              activeMark={TIME_STEPS.indexOf(state.timeDivMs)}
            />
            <span>TIME ms/DIV</span>
          </div>
          <div className="flex flex-col items-center">
            <RotaryKnob
              label="Trigger level"
              size={40}
              value={Math.max(-levelLimit, Math.min(levelLimit, state.triggerLevel ?? frame?.level ?? 0))}
              min={-levelLimit}
              max={levelLimit}
              step={levelStep}
              valueText={state.triggerLevel === null ? 'automatic' : `${state.triggerLevel.toFixed(2)} V`}
              onChange={(triggerLevel) => onUpdateState({ triggerLevel })}
              marks={['−', '', '0', '', '+']}
            />
            <span>LEVEL {state.triggerLevel === null ? '50%' : `${state.triggerLevel.toFixed(2)}V`}</span>
          </div>
        </div>

        <div className="mt-2 flex items-center gap-1.5">
          <PanelKey
            active={state.triggerMode === 'normal'}
            lamp="#f59e0b"
            onClick={() => onUpdateState({ triggerMode: state.triggerMode === 'auto' ? 'normal' : 'auto' })}
            title="AUTO keeps drawing without a trigger, NORM waits for one"
          >
            NORM
          </PanelKey>
          <PanelKey
            onClick={() => onUpdateState({ triggerEdge: state.triggerEdge === 'rise' ? 'fall' : 'rise' })}
            title="Trigger edge"
          >
            {state.triggerEdge === 'rise' ? '↑' : '↓'}
          </PanelKey>
          <PanelKey
            active={state.triggerLevel === null}
            onClick={() => onUpdateState({ triggerLevel: null })}
            title="Set the level to the middle of the signal"
          >
            50%
          </PanelKey>
          <div className="flex-1 flex justify-end gap-3">
            <BncJack ring="#eab308" label={state.probe.attachedPinId?.split(':')[1] ?? 'CH1'} />
            <BncJack ring="#06b6d4" label={state.probe2.attachedPinId?.split(':')[1] ?? 'CH2'} />
          </div>
        </div>
      </div>
    </div>
  );
};
