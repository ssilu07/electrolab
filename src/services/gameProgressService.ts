// ============================================================================
// Game Progression & Telemetry Service (XP, Level, Sparks, Streak, Stars, Shop)
// ============================================================================

export type ShopItemCategory = 'wire' | 'board' | 'perk';

export interface ShopItem {
  id: string;
  name: string;
  description: string;
  category: ShopItemCategory;
  cost: number;
  previewColor: string;
  accentColor: string;
}

export const SHOP_ITEMS: ShopItem[] = [
  {
    id: 'wire_default',
    name: 'Classic Silicone',
    description: 'Standard multi-color insulated lab jumper wires.',
    category: 'wire',
    cost: 0,
    previewColor: '#38bdf8',
    accentColor: '#0284c7',
  },
  {
    id: 'wire_neon_cyan',
    name: 'Neon Plasma Cyan',
    description: 'High-intensity electric cyan plasma glow on every wire.',
    category: 'wire',
    cost: 60,
    previewColor: '#22d3ee',
    accentColor: '#06b6d4',
  },
  {
    id: 'wire_cyber_magenta',
    name: 'Synthwave Magenta',
    description: 'Vibrant neon magenta & violet cyber-trace wires.',
    category: 'wire',
    cost: 80,
    previewColor: '#e879f9',
    accentColor: '#a855f7',
  },
  {
    id: 'wire_gold_trace',
    name: '24K Gold Trace',
    description: 'Luxury gold-plated PCB trace aesthetic for your wires.',
    category: 'wire',
    cost: 120,
    previewColor: '#fbbf24',
    accentColor: '#d97706',
  },
  {
    id: 'board_default',
    name: 'Midnight Obsidian',
    description: 'Default studio dark perfboard with subtle blue glow.',
    category: 'board',
    cost: 0,
    previewColor: '#060a14',
    accentColor: '#0ea5e9',
  },
  {
    id: 'board_blueprint',
    name: 'Blueprint Blue',
    description: 'Classic engineering cyan-on-navy drafting blueprint grid.',
    category: 'board',
    cost: 70,
    previewColor: '#0b2545',
    accentColor: '#38bdf8',
  },
  {
    id: 'board_gold_pcb',
    name: 'Gold PCB Matte',
    description: 'Deep emerald-black solder mask with gold-plated pads.',
    category: 'board',
    cost: 100,
    previewColor: '#061a14',
    accentColor: '#fbbf24',
  },
  {
    id: 'board_neon_matrix',
    name: 'Neon Matrix',
    description: 'Cyberpunk emerald matrix grid with glowing solder vias.',
    category: 'board',
    cost: 140,
    previewColor: '#03120b',
    accentColor: '#22c55e',
  },
  {
    id: 'perk_hint_pack',
    name: 'Master Engineer Hints',
    description: 'Permanently unlocks all step-by-step hints across all 15 puzzle levels.',
    category: 'perk',
    cost: 50,
    previewColor: '#f59e0b',
    accentColor: '#fbbf24',
  },
];

export interface GameProgressState {
  xp: number;
  sparks: number;
  streak: number;
  levelStars: Record<string, number>;
  hapticsEnabled: boolean;
  unlockedShopItems: string[];
  equippedWireStyle: string;
  equippedBoardStyle: string;
}

const STORAGE_KEY = 'electrolab_game_progress_v1';
const CHANGE_EVENT = 'electrolab:progress-changed';

const DEFAULT_PROGRESS: GameProgressState = {
  xp: 40,
  sparks: 120,
  streak: 1,
  levelStars: {},
  hapticsEnabled: true,
  unlockedShopItems: ['wire_default', 'board_default'],
  equippedWireStyle: 'wire_default',
  equippedBoardStyle: 'board_default',
};

export function getLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  let remaining = Math.max(0, xp);
  let level = 1;
  let threshold = 100;
  while (remaining >= threshold) {
    remaining -= threshold;
    level += 1;
    threshold = 100 + (level - 1) * 50;
  }
  return {
    level,
    currentLevelXp: remaining,
    nextLevelXp: threshold,
    progressPct: Math.min(100, Math.round((remaining / threshold) * 100)),
  };
}

class GameProgressService {
  private state: GameProgressState;

  constructor() {
    this.state = this.load();
  }

  private load(): GameProgressState {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return { ...DEFAULT_PROGRESS, unlockedShopItems: [...DEFAULT_PROGRESS.unlockedShopItems] };
      const parsed = JSON.parse(raw) as Partial<GameProgressState>;
      const unlocked = Array.isArray(parsed.unlockedShopItems)
        ? Array.from(new Set([...DEFAULT_PROGRESS.unlockedShopItems, ...parsed.unlockedShopItems]))
        : [...DEFAULT_PROGRESS.unlockedShopItems];
      return {
        xp: typeof parsed.xp === 'number' ? parsed.xp : DEFAULT_PROGRESS.xp,
        sparks: typeof parsed.sparks === 'number' ? parsed.sparks : DEFAULT_PROGRESS.sparks,
        streak: typeof parsed.streak === 'number' ? parsed.streak : DEFAULT_PROGRESS.streak,
        levelStars: parsed.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
        hapticsEnabled: typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
        unlockedShopItems: unlocked,
        equippedWireStyle:
          typeof parsed.equippedWireStyle === 'string' && unlocked.includes(parsed.equippedWireStyle)
            ? parsed.equippedWireStyle
            : 'wire_default',
        equippedBoardStyle:
          typeof parsed.equippedBoardStyle === 'string' && unlocked.includes(parsed.equippedBoardStyle)
            ? parsed.equippedBoardStyle
            : 'board_default',
      };
    } catch {
      return { ...DEFAULT_PROGRESS, unlockedShopItems: [...DEFAULT_PROGRESS.unlockedShopItems] };
    }
  }

  private save(): void {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.state));
    } catch {
      // Ignore storage quota errors
    }
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: this.getState() }));
    }
  }

  public getState(): GameProgressState {
    return {
      ...this.state,
      levelStars: { ...this.state.levelStars },
      unlockedShopItems: [...this.state.unlockedShopItems],
    };
  }

  public subscribe(listener: (state: GameProgressState) => void): () => void {
    const handler = () => listener(this.getState());
    if (typeof window !== 'undefined') {
      window.addEventListener(CHANGE_EVENT, handler);
    }
    return () => {
      if (typeof window !== 'undefined') {
        window.removeEventListener(CHANGE_EVENT, handler);
      }
    };
  }

  public isItemUnlocked(itemId: string): boolean {
    return this.state.unlockedShopItems.includes(itemId);
  }

  public hasHintPack(): boolean {
    return this.isItemUnlocked('perk_hint_pack');
  }

  public purchaseShopItem(itemId: string): { ok: boolean; reason?: string } {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return { ok: false, reason: 'Item not found.' };
    if (this.isItemUnlocked(itemId)) {
      this.equipShopItem(itemId);
      return { ok: true };
    }
    if (this.state.sparks < item.cost) {
      return { ok: false, reason: `Need ${item.cost - this.state.sparks} more Sparks.` };
    }

    const nextUnlocked = [...this.state.unlockedShopItems, itemId];
    this.state = {
      ...this.state,
      sparks: this.state.sparks - item.cost,
      unlockedShopItems: nextUnlocked,
      equippedWireStyle: item.category === 'wire' ? item.id : this.state.equippedWireStyle,
      equippedBoardStyle: item.category === 'board' ? item.id : this.state.equippedBoardStyle,
    };
    this.save();
    return { ok: true };
  }

  public equipShopItem(itemId: string): boolean {
    if (!this.isItemUnlocked(itemId)) return false;
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return false;
    if (item.category === 'wire') {
      this.state = { ...this.state, equippedWireStyle: item.id };
      this.save();
      return true;
    }
    if (item.category === 'board') {
      this.state = { ...this.state, equippedBoardStyle: item.id };
      this.save();
      return true;
    }
    return false;
  }

  public awardMissionComplete(levelId: string, stars: number, baseXp = 60, baseSparks = 50): {
    xpEarned: number;
    sparksEarned: number;
    streak: number;
    leveledUp: boolean;
  } {
    const prevLevel = getLevelFromXp(this.state.xp).level;
    const prevBest = this.state.levelStars[levelId] ?? 0;
    const nextStreak = this.state.streak + 1;
    const streakBonus = Math.min(50, (nextStreak - 1) * 10);
    const starBonus = stars * 15;

    const xpEarned = baseXp + starBonus + streakBonus;
    const sparksEarned = baseSparks + stars * 10 + Math.floor(streakBonus / 2);

    this.state = {
      ...this.state,
      xp: this.state.xp + xpEarned,
      sparks: this.state.sparks + sparksEarned,
      streak: nextStreak,
      levelStars: {
        ...this.state.levelStars,
        [levelId]: Math.max(prevBest, stars),
      },
    };
    this.save();

    const newLevel = getLevelFromXp(this.state.xp).level;
    return {
      xpEarned,
      sparksEarned,
      streak: nextStreak,
      leveledUp: newLevel > prevLevel,
    };
  }

  public awardActionXp(xpAmount: number, sparksAmount = 0): void {
    this.state = {
      ...this.state,
      xp: this.state.xp + xpAmount,
      sparks: this.state.sparks + sparksAmount,
    };
    this.save();
  }

  public resetStreak(): void {
    if (this.state.streak === 1) return;
    this.state = {
      ...this.state,
      streak: 1,
    };
    this.save();
  }

  public toggleHaptics(): boolean {
    const next = !this.state.hapticsEnabled;
    this.state = {
      ...this.state,
      hapticsEnabled: next,
    };
    this.save();
    return next;
  }
}

export const gameProgressService = new GameProgressService();
