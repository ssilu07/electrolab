import React, { useState, useRef, useEffect } from 'react';
import { OscilloscopeState, SimulationResult } from '../../types/circuit';
import { analyzeSignal, findScopeFrame, SampleBuffer, SIM_DT, SignalStats, sliceFrame, spectrum } from '../../engine/instruments';
import { soundFX } from '../../audio/SoundFX';
import { X, Play, Pause, Activity, BarChart2 } from 'lucide-react';

export const SCOPE_HISTORY = 4096;
const DIVS_X = 8;
const DIVS_Y = 6;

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

  const stepTriggerLevel = (direction: 1 | -1) => {
    soundFX.playDialTick();
    const current = state.triggerLevel ?? Math.round(frame?.level ?? 0);
    const next = current + direction * (state.voltsDiv / 4);
    const limit = state.voltsDiv * (DIVS_Y / 2);
    onUpdateState({ triggerLevel: Math.max(-limit, Math.min(limit, next)) });
  };

  // Window drag
  const startDrag = (clientX: number, clientY: number) => {
    setIsDragging(true);
    setDragOffset({
      x: clientX - state.x,
      y: clientY - state.y,
    });
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
    startDrag(e.clientX, e.clientY);
  };

  const handleTouchStart = (e: React.TouchEvent) => {
    if ((e.target as HTMLElement).closest('button, select, input')) return;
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
      style={{ left: `${clampedLeft}px`, top: `${clampedTop}px`, width: `${safeWidth}px` }}
      className="fixed z-40 max-w-[calc(100vw-20px)] bg-gradient-to-b from-[#172033] via-[#0b111e] to-[#050811] p-2.5 sm:p-3 rounded-[22px] shadow-[0_24px_60px_rgba(0,0,0,0.85),inset_0_1px_0_rgba(255,255,255,0.18)] border-[3px] border-slate-700/80 border-b-[7px] border-b-black ring-1 ring-cyan-500/35 select-none cursor-grab active:cursor-grabbing font-mono touch-none overflow-hidden"
    >
      {/* Scope Header */}
      <div className="flex items-center justify-between pb-2 border-b border-slate-800 text-cyan-400 text-xs font-display font-bold tracking-wider">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-400 shadow-[0_0_8px_#34d399] animate-pulse" />
          <Activity className="w-4 h-4 text-emerald-400" />
          <span>DSO-2000 SCOPE</span>
        </div>
        <div className="flex items-center gap-1.5">
          {/* Waveform / FFT Toggle */}
          <button
            onClick={() => {
              soundFX.playClick();
              onUpdateState({ displayMode: state.displayMode === 'fft' ? 'waveform' : 'fft' });
            }}
            className={`p-1 px-2 rounded text-[10px] font-bold transition flex items-center gap-1 ${
              state.displayMode === 'fft' ? 'bg-cyan-500 text-slate-950' : 'bg-slate-800 text-cyan-300'
            }`}
            title="Toggle FFT Frequency Spectrum Mode"
          >
            <BarChart2 className="w-3 h-3" />
            <span>{state.displayMode === 'fft' ? 'FFT' : 'WAVE'}</span>
          </button>

          <button
            onClick={() => onUpdateState({ running: !state.running })}
            className={`p-1 px-2 rounded text-[10px] font-bold transition flex items-center gap-1 ${
              state.running ? 'bg-emerald-500/20 text-emerald-300' : 'bg-amber-500/20 text-amber-300'
            }`}
          >
            {state.running ? <Pause className="w-3 h-3" /> : <Play className="w-3 h-3" />}
            <span>{state.running ? 'RUN' : 'HOLD'}</span>
          </button>
          <button
            onClick={onClose}
            className="p-1 hover:bg-slate-800 rounded text-slate-400 hover:text-white transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Screen Container (Recessed CRT/OLED Bezel) */}
      <div className="mt-2.5 relative border-[4px] border-slate-950 rounded-xl overflow-hidden bg-black shadow-[inset_0_4px_18px_rgba(0,0,0,0.9),0_0_20px_rgba(16,185,129,0.12)] ring-1 ring-white/10">
        <canvas ref={canvasRef} width={360} height={160} className="w-full h-40 block" />

        <div className="absolute top-1.5 left-2 flex flex-col gap-0.5 text-[10px] font-mono font-bold bg-black/60 px-2 py-0.5 rounded">
          {ch1On && <span className="text-yellow-300">1: {describe(stats1)}</span>}
          {ch2On && <span className="text-cyan-300">2: {describe(stats2)}</span>}
          {!ch1On && !ch2On && <span className="text-slate-400">Drag a probe onto a pin</span>}
        </div>

        <div className="absolute top-1.5 right-2 text-[10px] font-bold text-orange-300 bg-black/60 px-1.5 py-0.5 rounded">
          {triggerStatus}
        </div>

        {tooFast && (
          <div className="absolute bottom-1.5 left-2 text-[9px] font-bold text-amber-300 bg-black/70 px-1.5 py-0.5 rounded">
            {maxSourceHz}Hz too fast to sample
          </div>
        )}

        <div className={`absolute right-2 text-[10px] text-cyan-400/80 bg-black/60 px-2 py-0.5 rounded ${state.displayMode === 'fft' ? 'bottom-6' : 'bottom-1.5'}`}>
          {state.displayMode === 'fft' ? 'FFT SPECTRUM' : `${state.voltsDiv}V/DIV | ${state.timeDivMs}ms/DIV`}
        </div>
      </div>

      {/* Scope Controls */}
      <div className="mt-2.5 grid grid-cols-2 gap-1.5 sm:gap-2 text-xs">
        <div className="bg-slate-950/80 p-1.5 sm:p-2 rounded-lg border border-slate-800 flex flex-col gap-1.5 min-w-0">
          <span className="text-slate-400 text-[10px] leading-none">Volts / Div</span>
          <div className="grid grid-cols-4 gap-0.5 sm:gap-1">
            {[0.5, 1.0, 2.0, 5.0].map((v) => (
              <button
                key={v}
                onClick={() => {
                  soundFX.playDialTick();
                  onUpdateState({ voltsDiv: v });
                }}
                className={`game-btn px-0.5 sm:px-1 py-1 rounded-lg border-b-[3px] text-[9px] sm:text-[10px] font-bold text-center truncate ${
                  state.voltsDiv === v ? 'game-btn-cyan' : 'game-btn-slate'
                }`}
              >
                {v}V
              </button>
            ))}
          </div>
        </div>

        <div className="bg-slate-950/80 p-1.5 sm:p-2 rounded-lg border border-slate-800 flex flex-col gap-1.5 min-w-0">
          <span className="text-slate-400 text-[10px] leading-none">Time / Div</span>
          <div className="grid grid-cols-4 gap-0.5 sm:gap-1">
            {[5, 10, 50, 200].map((t) => (
              <button
                key={t}
                onClick={() => {
                  soundFX.playDialTick();
                  onUpdateState({ timeDivMs: t });
                }}
                className={`game-btn px-0.5 sm:px-1 py-1 rounded-lg border-b-[3px] text-[9px] sm:text-[10px] font-bold text-center truncate ${
                  state.timeDivMs === t ? 'game-btn-cyan' : 'game-btn-slate'
                }`}
              >
                {t < 100 ? `${t}ms` : `${t / 1000}s`}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Trigger */}
      <div className="mt-2 grid grid-cols-[auto_1fr_1fr_auto_auto_auto] items-center gap-1 bg-slate-950/80 p-1.5 sm:p-2 rounded-lg border border-slate-800 text-[9px] sm:text-[10px] font-bold">
        <span className="text-slate-400 font-normal pr-0.5 sm:pr-1">Trigger</span>
        <button
          onClick={() => {
            soundFX.playDialTick();
            onUpdateState({ triggerMode: state.triggerMode === 'auto' ? 'normal' : 'auto' });
          }}
          title="AUTO keeps drawing without a trigger, NORM waits for one"
          className="game-btn game-btn-slate px-1 py-1 rounded-lg border-b-[3px]"
        >
          {state.triggerMode === 'auto' ? 'AUTO' : 'NORM'}
        </button>
        <button
          onClick={() => {
            soundFX.playDialTick();
            onUpdateState({ triggerEdge: state.triggerEdge === 'rise' ? 'fall' : 'rise' });
          }}
          title="Trigger edge"
          className="game-btn game-btn-slate px-1 py-1 rounded-lg border-b-[3px]"
        >
          {state.triggerEdge === 'rise' ? '↑ RISE' : '↓ FALL'}
        </button>
        <button
          onClick={() => stepTriggerLevel(-1)}
          aria-label="Lower trigger level"
          className="game-btn game-btn-slate px-2 sm:px-2.5 py-1 rounded-lg border-b-[3px]"
        >
          −
        </button>
        <button
          onClick={() => {
            soundFX.playDialTick();
            onUpdateState({ triggerLevel: null });
          }}
          title="Set the level to the middle of the signal"
          className="min-w-[38px] sm:min-w-[46px] py-1 text-orange-300 text-center"
        >
          {state.triggerLevel === null ? '50%' : `${state.triggerLevel.toFixed(2)}V`}
        </button>
        <button
          onClick={() => stepTriggerLevel(1)}
          aria-label="Raise trigger level"
          className="game-btn game-btn-slate px-2 sm:px-2.5 py-1 rounded-lg border-b-[3px]"
        >
          +
        </button>
      </div>

      <div className="mt-2 grid grid-cols-2 gap-2 text-[11px] bg-slate-950/50 p-1.5 rounded px-2 text-slate-400">
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-2.5 h-2.5 shrink-0 rounded-full bg-yellow-400" />
          <span>CH1:</span>
          <span className="text-yellow-300 font-bold truncate">{state.probe.attachedPinId ?? 'Open'}</span>
        </div>
        <div className="flex items-center gap-1.5 min-w-0">
          <div className="w-2.5 h-2.5 shrink-0 rounded-full bg-cyan-400" />
          <span>CH2:</span>
          <span className="text-cyan-300 font-bold truncate">{state.probe2.attachedPinId ?? 'Open'}</span>
        </div>
      </div>
    </div>
  );
};
