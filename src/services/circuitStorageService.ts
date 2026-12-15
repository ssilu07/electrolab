import { CircuitComponent, CircuitWire } from '../types/circuit';

export interface SavedCircuitSlot {
  id: string;
  name: string;
  components: CircuitComponent[];
  wires: CircuitWire[];
  createdAt: number;
  updatedAt: number;
}

const SAVED_CIRCUITS_KEY = 'electrolab_saved_circuits_v1';
export const AUTOSAVE_STORAGE_KEY = 'electrolab_autosave_v1';

function cloneComponents(components: CircuitComponent[]): CircuitComponent[] {
  return components.map((c) => ({
    ...c,
    properties: { ...c.properties },
  }));
}

function cloneWires(wires: CircuitWire[]): CircuitWire[] {
  return wires.map((w) => ({ ...w }));
}

function readAll(): SavedCircuitSlot[] {
  try {
    const raw = localStorage.getItem(SAVED_CIRCUITS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is SavedCircuitSlot =>
          item &&
          typeof item.id === 'string' &&
          typeof item.name === 'string' &&
          Array.isArray(item.components) &&
          Array.isArray(item.wires)
      )
      .sort((a, b) => (b.updatedAt || b.createdAt || 0) - (a.updatedAt || a.createdAt || 0));
  } catch {
    return [];
  }
}

function writeAll(slots: SavedCircuitSlot[]): void {
  try {
    localStorage.setItem(SAVED_CIRCUITS_KEY, JSON.stringify(slots));
  } catch {
    // Ignore quota errors
  }
}

export const circuitStorageService = {
  listCircuits(): SavedCircuitSlot[] {
    return readAll();
  },

  saveCircuit(name: string, components: CircuitComponent[], wires: CircuitWire[]): SavedCircuitSlot {
    const now = Date.now();
    const trimmed = name.trim() || `Circuit ${new Date(now).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`;
    const slot: SavedCircuitSlot = {
      id: `slot_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: trimmed,
      components: cloneComponents(components),
      wires: cloneWires(wires),
      createdAt: now,
      updatedAt: now,
    };
    const all = readAll();
    writeAll([slot, ...all]);
    return slot;
  },

  renameCircuit(id: string, newName: string): SavedCircuitSlot | null {
    const trimmed = newName.trim();
    if (!trimmed) return null;
    const all = readAll();
    let updated: SavedCircuitSlot | null = null;
    const next = all.map((slot) => {
      if (slot.id !== id) return slot;
      updated = { ...slot, name: trimmed, updatedAt: Date.now() };
      return updated;
    });
    writeAll(next);
    return updated;
  },

  duplicateCircuit(id: string): SavedCircuitSlot | null {
    const all = readAll();
    const source = all.find((s) => s.id === id);
    if (!source) return null;
    const now = Date.now();
    const copy: SavedCircuitSlot = {
      id: `slot_${now}_${Math.random().toString(36).slice(2, 6)}`,
      name: `${source.name} (Copy)`,
      components: cloneComponents(source.components),
      wires: cloneWires(source.wires),
      createdAt: now,
      updatedAt: now,
    };
    writeAll([copy, ...all]);
    return copy;
  },

  deleteCircuit(id: string): void {
    const all = readAll();
    writeAll(all.filter((s) => s.id !== id));
  },

  exportCircuitJson(slot: SavedCircuitSlot): string {
    return JSON.stringify(
      {
        app: 'ElectroLab',
        version: 1,
        name: slot.name,
        exportedAt: new Date().toISOString(),
        components: slot.components,
        wires: slot.wires,
      },
      null,
      2
    );
  },

  importCircuitJson(jsonText: string, fallbackName = 'Imported Circuit'): SavedCircuitSlot {
    const parsed = JSON.parse(jsonText);
    if (!parsed || !Array.isArray(parsed.components) || !Array.isArray(parsed.wires)) {
      throw new Error('Invalid ElectroLab circuit JSON format.');
    }
    const name = typeof parsed.name === 'string' && parsed.name.trim() ? parsed.name.trim() : fallbackName;
    return this.saveCircuit(name, parsed.components as CircuitComponent[], parsed.wires as CircuitWire[]);
  },
};
