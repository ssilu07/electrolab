import React, { useEffect, useRef } from 'react';
import { MnaCircuitSolver } from '../engine/MnaSolver';
import { SIM_DT } from '../engine/instruments';
import { getComponentPins } from '../engine/ComponentRegistry';
import { CanvasRenderer } from '../rendering/CanvasRenderer';
import { getWireLayout } from '../rendering/wireRouter';
import { partSprites } from '../rendering/partSprites';
import { CircuitComponent, CircuitWire } from '../types/circuit';

const PHOTO_W = 640;
const PHOTO_H = 300;
const GRID = 24;

const finished = new Map<string, HTMLCanvasElement>();
/** Photos are taken one after another, one part per frame, so scrolling stays smooth */
let queue: Promise<void> = Promise.resolve();

const nextFrame = () => new Promise<void>((resolve) => window.setTimeout(resolve, 16));

async function takePhoto(
  id: string,
  components: CircuitComponent[],
  wires: CircuitWire[],
  isWanted: () => boolean
): Promise<void> {
  if (finished.has(id) || !isWanted()) return;
  // Let the circuit run for a moment, so lamps that should glow do
  const solver = new MnaCircuitSolver();
  let simulation = solver.step(components, wires, { dt: SIM_DT });
  for (let i = 0; i < 25; i++) simulation = solver.step(components, wires, { dt: SIM_DT });
  for (const comp of components) {
    if (partSprites.get(comp, simulation, true).built) await nextFrame();
    if (!isWanted()) return;
  }

  const pins = components.flatMap(getComponentPins);
  const bends = [...getWireLayout(components, wires, 'cables').routes.values()].flatMap((r) => r.points);
  const outer = [...pins, ...bends];
  const minX = Math.min(...outer.map((p) => p.x)) - 1;
  const maxX = Math.max(...outer.map((p) => p.x)) + 1;
  const minY = Math.min(...pins.map((p) => p.y - 0.8), ...bends.map((p) => p.y)) - 1; // Tall parts lean upwards
  const maxY = Math.max(...outer.map((p) => p.y)) + 1;
  const zoom = Math.min(PHOTO_W / ((maxX - minX) * GRID), PHOTO_H / ((maxY - minY) * GRID), 2.4);

  const canvas = document.createElement('canvas');
  canvas.width = PHOTO_W;
  canvas.height = PHOTO_H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  new CanvasRenderer().render({
    ctx,
    components,
    wires,
    simulation,
    viewMode: 'workbench',
    gridSize: GRID,
    zoom,
    pan: {
      x: PHOTO_W / 2 - ((minX + maxX) / 2) * GRID * zoom,
      y: PHOTO_H / 2 - ((minY + maxY) / 2) * GRID * zoom,
    },
    selectedComponentId: null,
    hoveredPinId: null,
    wiringFromPinId: null,
    mouseWorldPos: { x: 0, y: 0 },
    still: true,
  });
  finished.set(id, canvas);
}

interface CircuitPhotoProps {
  id: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
  alt: string;
  className?: string;
}

/** Picture of the finished circuit on the bench, taken when it scrolls into view */
export const CircuitPhoto: React.FC<CircuitPhotoProps> = ({ id, components, wires, alt, className = '' }) => {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    let mounted = true;
    let visible = false;
    const show = () => {
      const photo = finished.get(id);
      if (!photo || !mounted) return;
      canvas.getContext('2d')?.drawImage(photo, 0, 0);
      canvas.style.opacity = '1';
    };
    canvas.style.opacity = '0';
    if (finished.has(id)) {
      show();
      return;
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        visible = entry.isIntersecting;
        if (!visible) return;
        queue = queue
          .then(() => takePhoto(id, components, wires, () => mounted && visible))
          .then(show)
          .catch((err) => console.warn('Circuit photo failed', id, err));
      },
      { rootMargin: '200px' }
    );
    observer.observe(canvas);
    return () => {
      mounted = false;
      observer.disconnect();
    };
  }, [id, components, wires]);

  return (
    <div className={`overflow-hidden rounded-xl bg-[#2f6b57] ${className}`} style={{ aspectRatio: `${PHOTO_W} / ${PHOTO_H}` }}>
      <canvas
        ref={ref}
        width={PHOTO_W}
        height={PHOTO_H}
        role="img"
        aria-label={alt}
        className="w-full h-full block transition-opacity duration-300"
      />
    </div>
  );
};
