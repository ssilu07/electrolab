import { GlassTheme } from '../types/circuit';

export interface ThemeConfig {
  id: GlassTheme;
  name: string;
  badge: string;
  accentColor: string; // hex
  accentGlow: string; // rgba
  accentSoftBg: string; // rgba subtle fill
  accentBottomBorder: string; // hex darker lip
  bgTint: string;
  borderColor: string;
  borderHover: string;
  textColor: string;
  gradientText: string;
  cardBg: string;
  modalBg: string;
  tableGlassColor: number; // Three.js hex
  gridGlowColor: number; // Three.js hex
  ambientColor: number;
}

export const GLASS_THEMES: Record<GlassTheme, ThemeConfig> = {
  cyber: {
    id: 'cyber',
    name: 'Liquid Cyber Glass',
    badge: '💎 Cyber',
    accentColor: '#06b6d4',
    accentGlow: 'rgba(6, 182, 212, 0.45)',
    accentSoftBg: 'rgba(6, 182, 212, 0.22)',
    accentBottomBorder: '#155e75',
    bgTint: 'rgba(8, 14, 28, 0.82)',
    borderColor: 'rgba(6, 182, 212, 0.35)',
    borderHover: 'rgba(34, 211, 238, 0.75)',
    textColor: 'text-cyan-400',
    gradientText: 'from-cyan-400 via-sky-300 to-blue-500',
    cardBg: 'game-card game-card-cyan',
    modalBg: 'bg-slate-950/90 backdrop-blur-3xl border border-cyan-400/45 border-b-[5px] border-b-cyan-900 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85),0_0_36px_rgba(6,182,212,0.22),inset_0_1px_0_rgba(255,255,255,0.2)]',
    tableGlassColor: 0x0b1524,
    gridGlowColor: 0x06b6d4,
    ambientColor: 0x24344d,
  },
  midnight: {
    id: 'midnight',
    name: 'Midnight Obsidian',
    badge: '🌌 Midnight',
    accentColor: '#c084fc',
    accentGlow: 'rgba(192, 132, 252, 0.45)',
    accentSoftBg: 'rgba(168, 85, 247, 0.22)',
    accentBottomBorder: '#581c87',
    bgTint: 'rgba(18, 10, 32, 0.82)',
    borderColor: 'rgba(192, 132, 252, 0.35)',
    borderHover: 'rgba(192, 132, 252, 0.75)',
    textColor: 'text-purple-400',
    gradientText: 'from-purple-400 via-fuchsia-300 to-pink-500',
    cardBg: 'game-card border-purple-400/40 border-b-purple-900',
    modalBg: 'bg-purple-950/90 backdrop-blur-3xl border border-purple-400/45 border-b-[5px] border-b-purple-900 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85),0_0_36px_rgba(168,85,247,0.22),inset_0_1px_0_rgba(255,255,255,0.2)]',
    tableGlassColor: 0x150c26,
    gridGlowColor: 0xa855f7,
    ambientColor: 0x3b1764,
  },
  emerald: {
    id: 'emerald',
    name: 'Matrix Emerald Glass',
    badge: '⚡ Matrix',
    accentColor: '#10b981',
    accentGlow: 'rgba(16, 185, 129, 0.45)',
    accentSoftBg: 'rgba(16, 185, 129, 0.22)',
    accentBottomBorder: '#065f46',
    bgTint: 'rgba(6, 24, 18, 0.82)',
    borderColor: 'rgba(16, 185, 129, 0.35)',
    borderHover: 'rgba(52, 211, 153, 0.75)',
    textColor: 'text-emerald-400',
    gradientText: 'from-emerald-400 via-teal-300 to-cyan-500',
    cardBg: 'game-card game-card-emerald',
    modalBg: 'bg-emerald-950/90 backdrop-blur-3xl border border-emerald-400/45 border-b-[5px] border-b-emerald-900 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85),0_0_36px_rgba(16,185,129,0.22),inset_0_1px_0_rgba(255,255,255,0.2)]',
    tableGlassColor: 0x071f17,
    gridGlowColor: 0x10b981,
    ambientColor: 0x0b4f3a,
  },
  amber: {
    id: 'amber',
    name: 'Solar Quartz Glass',
    badge: '🔥 Solar',
    accentColor: '#f59e0b',
    accentGlow: 'rgba(245, 158, 11, 0.45)',
    accentSoftBg: 'rgba(245, 158, 11, 0.22)',
    accentBottomBorder: '#92400e',
    bgTint: 'rgba(28, 18, 8, 0.82)',
    borderColor: 'rgba(245, 158, 11, 0.35)',
    borderHover: 'rgba(251, 191, 36, 0.75)',
    textColor: 'text-amber-400',
    gradientText: 'from-amber-400 via-yellow-300 to-orange-500',
    cardBg: 'game-card game-card-amber',
    modalBg: 'bg-amber-950/90 backdrop-blur-3xl border border-amber-400/45 border-b-[5px] border-b-amber-900 shadow-[0_25px_60px_-15px_rgba(0,0,0,0.85),0_0_36px_rgba(245,158,11,0.22),inset_0_1px_0_rgba(255,255,255,0.2)]',
    tableGlassColor: 0x241608,
    gridGlowColor: 0xf59e0b,
    ambientColor: 0x4a2006,
  },
};
