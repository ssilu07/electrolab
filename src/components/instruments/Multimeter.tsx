import React, { useState, useRef, useEffect } from 'react';
import { CircuitComponent, CircuitWire, MultimeterState, SimulationResult } from '../../types/circuit';
import { MeterReading, readMeter, SampleBuffer } from '../../engine/instruments';
import { soundFX } from '../../audio/SoundFX';
import { X, Volume2 } from 'lucide-react';
import { BananaJack, LCD_GHOST, LCD_INK, LCD_STYLE, RotaryKnob, SevenSegment } from './hardware';

interface MultimeterProps {
  state: MultimeterState;
  simulation: SimulationResult;
  components: CircuitComponent[];
  wires: CircuitWire[];
  history: SampleBuffer;
  onUpdateState: (partial: Partial<MultimeterState>) => void;
  onClose: () => void;
}

const DIAL: { mode: MultimeterState['mode']; mark: string }[] = [
  { mode: 'voltage_dc', mark: 'V⎓' },
  { mode: 'voltage_ac', mark: 'V~' },
  { mode: 'resistance', mark: 'Ω' },
  { mode: 'continuity', mark: '·)))' },
  { mode: 'current_ma', mark: 'mA' },
];

const getMeterWidth = (): number => Math.min(326, window.innerWidth - 16);

const getBannerSafeOffset = (): number => {
  if (typeof window === 'undefined' || typeof document === 'undefined') return 0;
  return parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--ad-banner-height')) || 0;
};

const clampMeterPosition = (x: number, y: number, elHeight = 200) => {
  if (typeof window === 'undefined') return { x: Math.max(8, x), y: Math.max(56, y) };
  const maxX = Math.max(8, window.innerWidth - getMeterWidth() - 8);
  // On phones the parts button sits just above the navigation bar
  const bottomReserve = (window.innerWidth < 640 ? 152 : 96) + getBannerSafeOffset();
  const maxY = Math.max(56, window.innerHeight - elHeight - bottomReserve);
  return {
    x: Math.max(8, Math.min(maxX, x)),
    y: Math.max(56, Math.min(maxY, y)),
  };
};

export const Multimeter: React.FC<MultimeterProps> = ({
  state,
  simulation,
  components,
  wires,
  history,
  onUpdateState,
  onClose,
}) => {
  const [isDragging, setIsDragging] = useState(false);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
  const [held, setHeld] = useState<MeterReading | null>(null); // Frozen reading while HOLD is on
  const containerRef = useRef<HTMLDivElement>(null);

  const live = readMeter(
    state.mode,
    state.redProbe.attachedPinId,
    state.blackProbe.attachedPinId,
    components,
    wires,
    simulation,
    history
  );
  const reading = held ?? live;
  const isHold = held !== null;
  const isContinuityBeeping = live.beep && !isHold;

  // Handle continuity buzzer
  useEffect(() => {
    soundFX.updateContinuity(isContinuityBeeping);
    return () => {
      soundFX.stopContinuity();
    };
  }, [isContinuityBeeping]);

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
    const getHeight = () => containerRef.current?.offsetHeight || 200;
    const handleMouseMove = (e: MouseEvent) => {
      if (isDragging) {
        onUpdateState(clampMeterPosition(e.clientX - dragOffset.x, e.clientY - dragOffset.y, getHeight()));
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (isDragging && e.touches.length === 1) {
        onUpdateState(
          clampMeterPosition(e.touches[0].clientX - dragOffset.x, e.touches[0].clientY - dragOffset.y, getHeight())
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

  const selectMode = (mode: MultimeterState['mode']) => {
    setHeld(null); // Turning the dial releases HOLD, as on a real meter
    onUpdateState({ mode });
  };

  const clampedPos = clampMeterPosition(state.x, state.y, containerRef.current?.offsetHeight || 200);

  const dialIndex = DIAL.findIndex((d) => d.mode === state.mode);
  const pinName = (pinId: string | null) => (pinId ? pinId.split(':')[1] : 'open');
  const probesOpen = !state.redProbe.attachedPinId || !state.blackProbe.attachedPinId;

  return (
    <div
      ref={containerRef}
      onMouseDown={handleMouseDown}
      onTouchStart={handleTouchStart}
      style={{
        left: `${clampedPos.x}px`,
        top: `${clampedPos.y}px`,
        width: `${getMeterWidth()}px`,
        background: 'linear-gradient(160deg, #ffd23d, #f0ad00 45%, #c98600)',
        boxShadow: '0 20px 36px rgba(0,0,0,0.55), inset 0 2px 1px rgba(255,255,255,0.55), inset 0 -4px 5px rgba(90,50,0,0.5)',
      }}
      className="fixed z-40 p-2 rounded-[24px] select-none cursor-grab active:cursor-grabbing font-sans touch-none"
    >
      <div
        className="rounded-[17px] p-2.5 grid grid-cols-[1fr_auto] gap-2.5 text-neutral-200"
        style={{ background: 'linear-gradient(165deg, #3a3d42, #1f2124)', boxShadow: 'inset 0 2px 5px rgba(0,0,0,0.7)' }}
      >
        <div className="min-w-0 flex flex-col gap-2">
          <div className="flex items-center justify-between text-[10px] font-bold">
            <span className="tracking-wide">ELECTROLAB DM-99</span>
            <span className="text-neutral-400 font-semibold">TRUE RMS</span>
          </div>

          {/* LCD */}
          <div className="rounded-md px-2 pt-1 pb-1.5" style={LCD_STYLE}>
            <div className="flex items-center justify-between h-3.5 text-[9px] font-bold">
              <span className="uppercase">{state.mode.replace('_', ' ')}</span>
              <span className="flex items-center gap-1">
                {isHold && <span>HOLD</span>}
                {state.mode === 'continuity' && <Volume2 className="w-3 h-3" />}
              </span>
            </div>
            <div className="flex items-end justify-between gap-1.5">
              <SevenSegment text={reading.text} height={36} digits={5} color={LCD_INK} ghost={LCD_GHOST} />
              <span className="text-sm font-extrabold leading-none pb-0.5">{reading.unit}</span>
            </div>
            <div className="h-3 mt-0.5 text-[8px] font-bold truncate">
              {probesOpen ? 'DRAG PROBES ONTO PINS' : reading.hint ?? 'AUTO RANGE'}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                soundFX.playClick(1.3);
                setHeld(isHold ? null : live);
              }}
              aria-pressed={isHold}
              className={`h-8 px-3 rounded-lg text-[10px] font-bold active:translate-y-px ${
                isHold ? 'bg-amber-400 text-neutral-900' : 'bg-neutral-600 text-white'
              }`}
              style={{ boxShadow: '0 2px 0 #111, inset 0 1px 0 rgba(255,255,255,0.3)' }}
              title="Hold Reading"
            >
              HOLD
            </button>
            <button
              onClick={onClose}
              className="h-8 w-8 rounded-lg bg-neutral-600 text-white flex items-center justify-center active:translate-y-px"
              style={{ boxShadow: '0 2px 0 #111, inset 0 1px 0 rgba(255,255,255,0.3)' }}
              title="Close DMM"
              aria-label="Close multimeter"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex flex-col items-center gap-1">
          <RotaryKnob
            label="Function dial"
            value={Math.max(0, dialIndex)}
            min={0}
            max={DIAL.length - 1}
            step={1}
            size={64}
            valueText={state.mode.replace('_', ' ')}
            onChange={(i) => selectMode(DIAL[i].mode)}
            marks={DIAL.map((d) => d.mark)}
            activeMark={dialIndex}
            markClassName="text-[10px] font-bold text-neutral-100"
            activeMarkClassName="!text-amber-300"
          />
          <div className="flex gap-4 text-neutral-300">
            <BananaJack color="#141517" label={pinName(state.blackProbe.attachedPinId)} />
            <BananaJack color="#c81e1e" label={pinName(state.redProbe.attachedPinId)} />
          </div>
        </div>
      </div>
    </div>
  );
};
