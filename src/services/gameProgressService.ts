// ============================================================================
// Game Progression & Telemetry Service (XP, Level, Sparks, Streak, Stars)
// ============================================================================

export interface GameProgressState {
  xp: number;
  sparks: number;
  streak: number;
  levelStars: Record<string, number>;
  hapticsEnabled: boolean;
}

const STORAGE_KEY = 'electrolab_game_progress_v1';
const CHANGE_EVENT = 'electrolab:progress-changed';

const DEFAULT_PROGRESS: GameProgressState = {
  xp: 40,
  sparks: 120,
  streak: 1,
  levelStars: {},
  hapticsEnabled: true,
};

export function getLevelFromXp(xp: number): {
  level: number;
  currentLevelXp: number;
  nextLevelXp: number;
  progressPct: number;
} {
  // 100 XP per level, scaling gently (+50 per level)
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
      if (!raw) return { ...DEFAULT_PROGRESS };
      const parsed = JSON.parse(raw) as Partial<GameProgressState>;
      return {
        xp: typeof parsed.xp === 'number' ? parsed.xp : DEFAULT_PROGRESS.xp,
        sparks: typeof parsed.sparks === 'number' ? parsed.sparks : DEFAULT_PROGRESS.sparks,
        streak: typeof parsed.streak === 'number' ? parsed.streak : DEFAULT_PROGRESS.streak,
        levelStars: parsed.levelStars && typeof parsed.levelStars === 'object' ? parsed.levelStars : {},
        hapticsEnabled: typeof parsed.hapticsEnabled === 'boolean' ? parsed.hapticsEnabled : true,
      };
    } catch {
      return { ...DEFAULT_PROGRESS };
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
