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
  secondaryColor?: string;
  consumable?: boolean;
  badge?: string;
}

export interface BoardThemeVisuals {
  id: string;
  /** Wooden bench with a printed rubber mat instead of a flat coloured one */
  realistic?: boolean;
  // 2D Canvas colors
  canvasBg: string;
  glowInner: string;
  glowMid: string;
  padRing: string;
  socketHole: string;
  railPos: string;
  railNeg: string;
  // 3D Lab colors
  sceneBgHex: number;
  fogHex: number;
  fogDensity: number;
  matHex: number;
  matMetalness: number;
  matRoughness: number;
  frameHex: number;
  gridPrimaryHex: number;
  gridSecondaryHex: number;
  gridOpacity: number;
  dotsHex: number;
  dotsOpacity: number;
  rimLightHex: number;
  hemiSkyHex: number;
  hemiGroundHex: number;
  hemiIntensity: number;
  keyLightIntensity: number;
}

export const BOARD_THEME_CONFIGS: Record<string, BoardThemeVisuals> = {
  board_default: {
    id: 'board_default',
    realistic: true,
    canvasBg: '#24594a',
    glowInner: 'rgba(255, 244, 214, 0.16)',
    glowMid: 'rgba(255, 244, 214, 0.05)',
    padRing: 'rgba(226, 240, 226, 0.3)',
    socketHole: '#173c32',
    railPos: 'rgba(248, 113, 113, 0.4)',
    railNeg: 'rgba(147, 197, 253, 0.4)',
    sceneBgHex: 0x8d8578,
    fogHex: 0x8d8578,
    fogDensity: 0.006,
    matHex: 0x2f6b57,
    matMetalness: 0,
    matRoughness: 0.82,
    frameHex: 0x4b5563,
    gridPrimaryHex: 0xe2f0e2,
    gridSecondaryHex: 0x5b8f7d,
    gridOpacity: 0.3,
    dotsHex: 0xe2f0e2,
    dotsOpacity: 0.3,
    rimLightHex: 0xdbeafe,
    hemiSkyHex: 0xfff7ea,
    hemiGroundHex: 0x5a4a3a,
    hemiIntensity: 0.55,
    keyLightIntensity: 2.3,
  },
  board_midnight: {
    id: 'board_midnight',
    canvasBg: '#060a14',
    glowInner: 'rgba(14, 165, 233, 0.09)',
    glowMid: 'rgba(30, 58, 138, 0.04)',
    padRing: 'rgba(51, 65, 85, 0.45)',
    socketHole: '#02050c',
    railPos: 'rgba(239, 68, 68, 0.14)',
    railNeg: 'rgba(56, 189, 248, 0.14)',
    sceneBgHex: 0x030712,
    fogHex: 0x030712,
    fogDensity: 0.012,
    matHex: 0x090f1c,
    matMetalness: 0.08,
    matRoughness: 0.68,
    frameHex: 0x1e293b,
    gridPrimaryHex: 0x06b6d4,
    gridSecondaryHex: 0x172338,
    gridOpacity: 0.28,
    dotsHex: 0x38bdf8,
    dotsOpacity: 0.4,
    rimLightHex: 0x06b6d4,
    hemiSkyHex: 0xcbeafe,
    hemiGroundHex: 0x0f172a,
    hemiIntensity: 1.05,
    keyLightIntensity: 2.8,
  },
  board_blueprint: {
    id: 'board_blueprint',
    canvasBg: '#071b36',
    glowInner: 'rgba(56, 189, 248, 0.16)',
    glowMid: 'rgba(14, 116, 144, 0.07)',
    padRing: 'rgba(56, 189, 248, 0.42)',
    socketHole: '#041226',
    railPos: 'rgba(248, 113, 113, 0.22)',
    railNeg: 'rgba(125, 211, 252, 0.24)',
    sceneBgHex: 0x06162d,
    fogHex: 0x06162d,
    fogDensity: 0.011,
    matHex: 0x0a274f,
    matMetalness: 0.06,
    matRoughness: 0.72,
    frameHex: 0x1e40af,
    gridPrimaryHex: 0x7dd3fc,
    gridSecondaryHex: 0x1d4e89,
    gridOpacity: 0.42,
    dotsHex: 0xbae6fd,
    dotsOpacity: 0.48,
    rimLightHex: 0x38bdf8,
    hemiSkyHex: 0xe0f2fe,
    hemiGroundHex: 0x0c2444,
    hemiIntensity: 1.2,
    keyLightIntensity: 2.6,
  },
  board_gold_pcb: {
    id: 'board_gold_pcb',
    canvasBg: '#061712',
    glowInner: 'rgba(251, 191, 36, 0.12)',
    glowMid: 'rgba(6, 78, 59, 0.08)',
    padRing: 'rgba(217, 119, 6, 0.5)',
    socketHole: '#020b08',
    railPos: 'rgba(251, 191, 36, 0.22)',
    railNeg: 'rgba(52, 211, 153, 0.18)',
    sceneBgHex: 0x03110c,
    fogHex: 0x03110c,
    fogDensity: 0.012,
    matHex: 0x061d16,
    matMetalness: 0.18,
    matRoughness: 0.52,
    frameHex: 0xb45309,
    gridPrimaryHex: 0xfbbf24,
    gridSecondaryHex: 0x0f3b2c,
    gridOpacity: 0.36,
    dotsHex: 0xfcd34d,
    dotsOpacity: 0.52,
    rimLightHex: 0xfbbf24,
    hemiSkyHex: 0xfef3c7,
    hemiGroundHex: 0x052016,
    hemiIntensity: 1.05,
    keyLightIntensity: 2.9,
  },
  board_neon_matrix: {
    id: 'board_neon_matrix',
    canvasBg: '#03120b',
    glowInner: 'rgba(34, 197, 94, 0.15)',
    glowMid: 'rgba(21, 128, 61, 0.06)',
    padRing: 'rgba(34, 197, 94, 0.45)',
    socketHole: '#010a05',
    railPos: 'rgba(74, 222, 128, 0.22)',
    railNeg: 'rgba(16, 185, 129, 0.22)',
    sceneBgHex: 0x020c07,
    fogHex: 0x020c07,
    fogDensity: 0.013,
    matHex: 0x04170d,
    matMetalness: 0.14,
    matRoughness: 0.58,
    frameHex: 0x14532d,
    gridPrimaryHex: 0x22c55e,
    gridSecondaryHex: 0x0c381f,
    gridOpacity: 0.42,
    dotsHex: 0x4ade80,
    dotsOpacity: 0.55,
    rimLightHex: 0x22c55e,
    hemiSkyHex: 0xdcfce7,
    hemiGroundHex: 0x041a0d,
    hemiIntensity: 1.0,
    keyLightIntensity: 2.5,
  },
  board_carbon_pro: {
    id: 'board_carbon_pro',
    canvasBg: '#0b0e13',
    glowInner: 'rgba(34, 211, 238, 0.13)',
    glowMid: 'rgba(15, 23, 42, 0.12)',
    padRing: 'rgba(100, 116, 139, 0.55)',
    socketHole: '#05070a',
    railPos: 'rgba(34, 211, 238, 0.24)',
    railNeg: 'rgba(148, 163, 184, 0.22)',
    sceneBgHex: 0x070a0f,
    fogHex: 0x070a0f,
    fogDensity: 0.011,
    matHex: 0x141820,
    matMetalness: 0.34,
    matRoughness: 0.44,
    frameHex: 0x0e7490,
    gridPrimaryHex: 0x22d3ee,
    gridSecondaryHex: 0x242b36,
    gridOpacity: 0.38,
    dotsHex: 0x67e8f9,
    dotsOpacity: 0.48,
    rimLightHex: 0x22d3ee,
    hemiSkyHex: 0xcffafe,
    hemiGroundHex: 0x090d12,
    hemiIntensity: 1.12,
    keyLightIntensity: 3.1,
  },
  board_retro_green: {
    id: 'board_retro_green',
    canvasBg: '#0b3d24',
    glowInner: 'rgba(134, 239, 172, 0.15)',
    glowMid: 'rgba(20, 83, 45, 0.16)',
    padRing: 'rgba(226, 232, 240, 0.62)',
    socketHole: '#062415',
    railPos: 'rgba(254, 240, 138, 0.3)',
    railNeg: 'rgba(187, 247, 208, 0.28)',
    sceneBgHex: 0x072617,
    fogHex: 0x072617,
    fogDensity: 0.01,
    matHex: 0x0f5132,
    matMetalness: 0.16,
    matRoughness: 0.38,
    frameHex: 0xd97706,
    gridPrimaryHex: 0xdcfce7,
    gridSecondaryHex: 0x1a6e44,
    gridOpacity: 0.35,
    dotsHex: 0xfef3c7,
    dotsOpacity: 0.56,
    rimLightHex: 0x4ade80,
    hemiSkyHex: 0xecfdf5,
    hemiGroundHex: 0x0b3620,
    hemiIntensity: 1.25,
    keyLightIntensity: 2.9,
  },
  board_solar_amber: {
    id: 'board_solar_amber',
    canvasBg: '#1c1206',
    glowInner: 'rgba(245, 158, 11, 0.17)',
    glowMid: 'rgba(120, 53, 15, 0.12)',
    padRing: 'rgba(251, 191, 36, 0.52)',
    socketHole: '#0f0903',
    railPos: 'rgba(251, 146, 60, 0.28)',
    railNeg: 'rgba(253, 224, 71, 0.22)',
    sceneBgHex: 0x140c04,
    fogHex: 0x140c04,
    fogDensity: 0.011,
    matHex: 0x2a1a08,
    matMetalness: 0.18,
    matRoughness: 0.54,
    frameHex: 0xd97706,
    gridPrimaryHex: 0xf59e0b,
    gridSecondaryHex: 0x4a2f10,
    gridOpacity: 0.42,
    dotsHex: 0xfcd34d,
    dotsOpacity: 0.52,
    rimLightHex: 0xf59e0b,
    hemiSkyHex: 0xfef3c7,
    hemiGroundHex: 0x211306,
    hemiIntensity: 1.18,
    keyLightIntensity: 3.0,
  },
  board_diamond_white: {
    id: 'board_diamond_white',
    canvasBg: '#eef2f6',
    glowInner: 'rgba(14, 165, 233, 0.09)',
    glowMid: 'rgba(203, 213, 225, 0.35)',
    padRing: 'rgba(100, 116, 139, 0.55)',
    socketHole: '#cbd5e1',
    railPos: 'rgba(239, 68, 68, 0.32)',
    railNeg: 'rgba(2, 132, 199, 0.32)',
    sceneBgHex: 0xe2e8f0,
    fogHex: 0xe2e8f0,
    fogDensity: 0.008,
    matHex: 0xf8fafc,
    matMetalness: 0.04,
    matRoughness: 0.56,
    frameHex: 0x94a3b8,
    gridPrimaryHex: 0x0284c7,
    gridSecondaryHex: 0xcbd5e1,
    gridOpacity: 0.45,
    dotsHex: 0x475569,
    dotsOpacity: 0.45,
    rimLightHex: 0x38bdf8,
    hemiSkyHex: 0xffffff,
    hemiGroundHex: 0xcbd5e1,
    hemiIntensity: 1.55,
    keyLightIntensity: 2.35,
  },
};

export function getBoardThemeConfig(boardId?: string): BoardThemeVisuals {
  if (boardId && BOARD_THEME_CONFIGS[boardId]) {
    return BOARD_THEME_CONFIGS[boardId];
  }
  return BOARD_THEME_CONFIGS.board_default;
}

export const SHOP_ITEMS: ShopItem[] = [
  // ---- Wire Styles ----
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
    id: 'wire_plasma_pulse',
    name: 'Plasma Pulse',
    description: 'Animated cyan-to-violet plasma gradient surges along every live lead.',
    category: 'wire',
    cost: 220,
    previewColor: '#06b6d4',
    accentColor: '#a855f7',
    secondaryColor: '#f472b6',
    badge: 'ANIMATED',
  },
  {
    id: 'wire_braided_copper',
    name: 'Braided Copper Studio',
    description: 'Warm metallic rose-copper braided studio test leads with sheen.',
    category: 'wire',
    cost: 240,
    previewColor: '#b45309',
    accentColor: '#fb923c',
    secondaryColor: '#fda4af',
    badge: 'STUDIO',
  },
  {
    id: 'wire_rgb_flow',
    name: 'Rainbow RGB Flow',
    description: 'Full-spectrum animated RGB current wave across 2D and 3D wires.',
    category: 'wire',
    cost: 400,
    previewColor: '#22d3ee',
    accentColor: '#a855f7',
    secondaryColor: '#f59e0b',
    badge: 'LEGENDARY',
  },

  // ---- 3D Workbench & PCB Themes ----
  {
    id: 'board_default',
    name: 'Real Lab Bench',
    description: 'Wooden workbench with a green anti-static mat under warm studio light.',
    category: 'board',
    cost: 0,
    previewColor: '#2f6b57',
    accentColor: '#e2f0e2',
    badge: 'REALISTIC',
  },
  {
    id: 'board_midnight',
    name: 'Midnight Obsidian',
    description: 'Dark studio perfboard with a subtle blue glow.',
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
    id: 'board_carbon_pro',
    name: 'Carbon Stealth Lab',
    description: 'Matte woven carbon workbench with crisp cyan edge accents.',
    category: 'board',
    cost: 180,
    previewColor: '#11161f',
    accentColor: '#22d3ee',
    secondaryColor: '#334155',
    badge: '3D MAT',
  },
  {
    id: 'board_retro_green',
    name: 'Classic Solder-Mask PCB',
    description: 'Authentic bright emerald solder-mask green PCB with cream silkscreen.',
    category: 'board',
    cost: 200,
    previewColor: '#0f5132',
    accentColor: '#86efac',
    secondaryColor: '#fef08a',
    badge: 'CLASSIC',
  },
  {
    id: 'board_solar_amber',
    name: 'Industrial Amber Bench',
    description: 'Warm factory-amber ESD lab mat with bronze rails and gold grid.',
    category: 'board',
    cost: 260,
    previewColor: '#2a1a08',
    accentColor: '#f59e0b',
    secondaryColor: '#fb923c',
    badge: 'PRO LAB',
  },
  {
    id: 'board_diamond_white',
    name: 'Clean Studio White',
    description: 'Bright daylight studio lab built for crisp screenshots & reports.',
    category: 'board',
    cost: 300,
    previewColor: '#f8fafc',
    accentColor: '#0284c7',
    secondaryColor: '#cbd5e1',
    badge: 'REPORTS',
  },

  // ---- Lab Utility Perks ----
  {
    id: 'perk_hint_pack',
    name: 'Master Engineer Hints',
    description: 'Permanently unlocks all step-by-step hints across all 15 puzzle levels.',
    category: 'perk',
    cost: 50,
    previewColor: '#f59e0b',
    accentColor: '#fbbf24',
    badge: 'PERMANENT',
  },
  {
    id: 'perk_overload_shield',
    name: 'Overload Shield (24h)',
    description: 'Protects LEDs, resistors & chips from blowing due to overcurrent for 24 hours.',
    category: 'perk',
    cost: 120,
    previewColor: '#0284c7',
    accentColor: '#38bdf8',
    secondaryColor: '#22d3ee',
    consumable: true,
    badge: '24H BOOST',
  },
  {
    id: 'perk_hint_bundle_10',
    name: '10 Hint Tokens',
    description: 'Adds 10 guided clue tokens to unlock advanced puzzle hints anytime.',
    category: 'perk',
    cost: 150,
    previewColor: '#7c3aed',
    accentColor: '#c084fc',
    secondaryColor: '#fbbf24',
    consumable: true,
    badge: 'BUNDLE',
  },
  {
    id: 'perk_extra_slots',
    name: '+5 Save Slots',
    description: 'Permanently expands your local My Circuits save limit by +5 slots.',
    category: 'perk',
    cost: 200,
    previewColor: '#065f46',
    accentColor: '#34d399',
    secondaryColor: '#06b6d4',
    consumable: true,
    badge: 'STACKABLE',
  },
];

export const BASE_SAVE_SLOTS = 10;
export const OVERLOAD_SHIELD_DURATION_MS = 24 * 60 * 60 * 1000;

export interface GameProgressState {
  xp: number;
  sparks: number;
  streak: number;
  levelStars: Record<string, number>;
  hapticsEnabled: boolean;
  unlockedShopItems: string[];
  equippedWireStyle: string;
  equippedBoardStyle: string;
  overloadShieldUntil: number;
  extraSaveSlots: number;
  hintTokens: number;
}

const STORAGE_KEY = 'electrolab_game_progress_v1';
const CHANGE_EVENT = 'electrolab:progress-changed';

const DEFAULT_PROGRESS: GameProgressState = {
  xp: 40,
  sparks: 120,
  streak: 1,
  levelStars: {},
  hapticsEnabled: true,
  unlockedShopItems: ['wire_default', 'board_default', 'board_midnight'],
  equippedWireStyle: 'wire_default',
  equippedBoardStyle: 'board_default',
  overloadShieldUntil: 0,
  extraSaveSlots: 0,
  hintTokens: 0,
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
        overloadShieldUntil:
          typeof parsed.overloadShieldUntil === 'number' && Number.isFinite(parsed.overloadShieldUntil)
            ? parsed.overloadShieldUntil
            : 0,
        extraSaveSlots:
          typeof parsed.extraSaveSlots === 'number' && Number.isFinite(parsed.extraSaveSlots) && parsed.extraSaveSlots >= 0
            ? Math.floor(parsed.extraSaveSlots)
            : 0,
        hintTokens:
          typeof parsed.hintTokens === 'number' && Number.isFinite(parsed.hintTokens) && parsed.hintTokens >= 0
            ? Math.floor(parsed.hintTokens)
            : 0,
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

  public isOverloadShieldActive(): boolean {
    return this.state.overloadShieldUntil > Date.now();
  }

  public getOverloadShieldRemainingMs(): number {
    return Math.max(0, this.state.overloadShieldUntil - Date.now());
  }

  public getMaxSaveSlots(): number {
    return BASE_SAVE_SLOTS + (this.state.extraSaveSlots || 0);
  }

  public getHintTokens(): number {
    return this.state.hintTokens || 0;
  }

  public consumeHintToken(): boolean {
    if (this.state.hintTokens <= 0) return false;
    this.state = {
      ...this.state,
      hintTokens: this.state.hintTokens - 1,
    };
    this.save();
    return true;
  }

  public purchaseShopItem(itemId: string): { ok: boolean; reason?: string } {
    const item = SHOP_ITEMS.find((i) => i.id === itemId);
    if (!item) return { ok: false, reason: 'Item not found.' };

    // Handle repeatable consumable perks
    if (item.consumable) {
      if (this.state.sparks < item.cost) {
        return { ok: false, reason: `Need ${item.cost - this.state.sparks} more Sparks.` };
      }

      if (item.id === 'perk_overload_shield') {
        const baseTime = Math.max(Date.now(), this.state.overloadShieldUntil || 0);
        this.state = {
          ...this.state,
          sparks: this.state.sparks - item.cost,
          overloadShieldUntil: baseTime + OVERLOAD_SHIELD_DURATION_MS,
        };
        this.save();
        return { ok: true };
      }

      if (item.id === 'perk_extra_slots') {
        this.state = {
          ...this.state,
          sparks: this.state.sparks - item.cost,
          extraSaveSlots: (this.state.extraSaveSlots || 0) + 5,
        };
        this.save();
        return { ok: true };
      }

      if (item.id === 'perk_hint_bundle_10') {
        this.state = {
          ...this.state,
          sparks: this.state.sparks - item.cost,
          hintTokens: (this.state.hintTokens || 0) + 10,
        };
        this.save();
        return { ok: true };
      }
    }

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
