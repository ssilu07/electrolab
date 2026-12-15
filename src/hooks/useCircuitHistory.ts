import { useCallback, useRef, useState } from 'react';
import { CircuitComponent, CircuitWire } from '../types/circuit';

export interface CircuitSnapshot {
  components: CircuitComponent[];
  wires: CircuitWire[];
}

const MAX_HISTORY_STEPS = 50;

function cloneSnapshot(snapshot: CircuitSnapshot): CircuitSnapshot {
  return {
    components: snapshot.components.map((c) => ({
      ...c,
      properties: { ...c.properties },
    })),
    wires: snapshot.wires.map((w) => ({ ...w })),
  };
}

function snapshotsEqual(a: CircuitSnapshot, b: CircuitSnapshot): boolean {
  if (a.components.length !== b.components.length || a.wires.length !== b.wires.length) {
    return false;
  }
  return JSON.stringify(a) === JSON.stringify(b);
}

export function useCircuitHistory() {
  const pastRef = useRef<CircuitSnapshot[]>([]);
  const futureRef = useRef<CircuitSnapshot[]>([]);
  const [counts, setCounts] = useState<{ past: number; future: number }>({ past: 0, future: 0 });

  const syncCounts = useCallback(() => {
    setCounts({
      past: pastRef.current.length,
      future: futureRef.current.length,
    });
  }, []);

  const pushSnapshot = useCallback(
    (snapshot: CircuitSnapshot) => {
      const cloned = cloneSnapshot(snapshot);
      const last = pastRef.current[pastRef.current.length - 1];
      if (last && snapshotsEqual(last, cloned)) {
        return;
      }
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY_STEPS - 1)), cloned];
      futureRef.current = [];
      syncCounts();
    },
    [syncCounts]
  );

  const undo = useCallback(
    (current: CircuitSnapshot): CircuitSnapshot | null => {
      if (pastRef.current.length === 0) return null;
      const previous = pastRef.current[pastRef.current.length - 1];
      pastRef.current = pastRef.current.slice(0, -1);
      futureRef.current = [...futureRef.current.slice(-(MAX_HISTORY_STEPS - 1)), cloneSnapshot(current)];
      syncCounts();
      return cloneSnapshot(previous);
    },
    [syncCounts]
  );

  const redo = useCallback(
    (current: CircuitSnapshot): CircuitSnapshot | null => {
      if (futureRef.current.length === 0) return null;
      const next = futureRef.current[futureRef.current.length - 1];
      futureRef.current = futureRef.current.slice(0, -1);
      pastRef.current = [...pastRef.current.slice(-(MAX_HISTORY_STEPS - 1)), cloneSnapshot(current)];
      syncCounts();
      return cloneSnapshot(next);
    },
    [syncCounts]
  );

  const clearHistory = useCallback(() => {
    pastRef.current = [];
    futureRef.current = [];
    syncCounts();
  }, [syncCounts]);

  return {
    canUndo: counts.past > 0,
    canRedo: counts.future > 0,
    undoCount: counts.past,
    redoCount: counts.future,
    pushSnapshot,
    undo,
    redo,
    clearHistory,
  };
}
