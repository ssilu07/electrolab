import React from 'react';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';
import { useI18n } from '../services/i18nService';
import { GlassTheme } from '../types/circuit';
import { GLASS_THEMES } from '../theme/glassTheme';
import {
  Zap,
  Activity,
  Rotate3d,
  Trophy,
  Flame,
} from 'lucide-react';

export type MainNavScreen = 'circuit' | 'instruments' | '3d' | 'challenges' | 'real_lab' | 'presets';

export interface BottomNav3DProps {
  activeScreen: MainNavScreen;
  onSelectScreen: (screen: MainNavScreen) => void;
  isRealLabActive?: boolean;
  glassTheme?: GlassTheme;
}

interface NavItemConfig {
  id: MainNavScreen;
  label: string;
  icon: React.FC<{ className?: string }>;
  isHot?: boolean;
}

export const BottomNav3D: React.FC<BottomNav3DProps> = ({
  activeScreen,
  onSelectScreen,
  isRealLabActive = false,
  glassTheme = 'cyber',
}) => {
  const { t } = useI18n();
  const theme = GLASS_THEMES[glassTheme] || GLASS_THEMES.cyber;

  const items: NavItemConfig[] = [
    { id: 'circuit', label: t.navCircuit, icon: Zap },
    { id: 'instruments', label: t.navInstruments, icon: Activity },
    { id: '3d', label: t.nav3dLab, icon: Rotate3d },
    { id: 'challenges', label: t.navPuzzles, icon: Trophy },
    { id: 'real_lab', label: t.navRealLab, icon: Flame, isHot: true },
  ];

  const handleTabClick = (id: MainNavScreen) => {
    soundFX.playClick(id === 'real_lab' ? 1.4 : 1.0);
    NativeBridge.haptic('medium');
    onSelectScreen(id);
  };

  return (
    <nav
      style={{ bottom: 'calc(var(--ad-banner-height, 0px) + max(8px, env(safe-area-inset-bottom, 0px)))' }}
      className="fixed left-1/2 -translate-x-1/2 z-40 max-w-[98vw] pointer-events-auto select-none font-sans transition-[bottom] duration-200"
    >
      {/* 3D Tactile Carbon-Slate Dock Container */}
      <div
        style={{
          borderColor: theme.borderColor,
          boxShadow: `0 16px 45px rgba(0,0,0,0.88), 0 0 24px ${theme.accentGlow.replace('0.45', '0.16')}, inset 0 1px 0 rgba(255,255,255,0.22)`,
        }}
        className="relative p-1.5 sm:p-2 rounded-2xl sm:rounded-3xl bg-gradient-to-b from-[#131d33]/95 via-[#0b1120]/[0.97] to-[#050811]/[0.97] backdrop-blur-2xl border border-b-[5px] border-b-black/95 flex items-center justify-center gap-1 sm:gap-2 transition-colors duration-200"
      >
        {items.map((item) => {
          const Icon = item.icon;
          const isItemActive = activeScreen === item.id || (item.id === 'real_lab' && isRealLabActive);
          const isRealLab = item.id === 'real_lab';

          const activeNonRealStyle: React.CSSProperties | undefined =
            isItemActive && !isRealLab
              ? {
                  background: `linear-gradient(180deg, ${theme.accentSoftBg} 0%, rgba(15, 23, 42, 0.72) 100%)`,
                  borderColor: theme.borderHover,
                  borderBottomColor: theme.accentBottomBorder,
                  boxShadow: `0 4px 18px ${theme.accentGlow}, inset 0 1px 0 rgba(255,255,255,0.4)`,
                  color: theme.accentColor,
                }
              : undefined;

          return (
            <button
              key={item.id}
              data-tutorial-target={`${item.id}-tab`}
              onClick={() => handleTabClick(item.id)}
              style={activeNonRealStyle}
              className={`relative group min-h-[44px] min-w-[44px] px-2.5 sm:px-4 py-1.5 sm:py-2 rounded-xl sm:rounded-2xl flex flex-col items-center justify-center gap-0.5 sm:gap-1 transition-all duration-150 outline-none active:translate-y-[3px] active:border-b-[2px] ${
                isItemActive
                  ? isRealLab
                    ? 'bg-gradient-to-b from-amber-500/35 via-orange-600/25 to-red-950/50 border border-amber-400/70 border-b-[4px] border-b-amber-800 shadow-[0_4px_20px_rgba(245,158,11,0.45),inset_0_1px_0_rgba(255,255,255,0.45)] text-amber-300 font-extrabold -translate-y-0.5'
                    : 'border border-b-[4px] font-extrabold -translate-y-0.5'
                  : 'text-slate-400 hover:text-white hover:bg-white/[0.06] hover:-translate-y-0.5 border border-transparent border-b-[4px] border-b-transparent'
              }`}
            >
              {/* Hot / Viral Animated Badge for Real Lab */}
              {item.isHot && (
                <span className="absolute -top-2 -right-1 px-1.5 py-0.2 text-[8px] font-black rounded-full bg-gradient-to-r from-amber-500 to-rose-500 text-slate-950 shadow-md shadow-amber-500/50 animate-pulse tracking-wider leading-tight">
                  {t.hotBadge}
                </span>
              )}

              {/* 3D Icon Container */}
              <div
                style={
                  isItemActive && !isRealLab
                    ? {
                        backgroundColor: theme.accentSoftBg,
                        color: theme.accentColor,
                        boxShadow: `inset 0 0 0 1px ${theme.borderColor}`,
                      }
                    : undefined
                }
                className={`p-1 sm:p-1.5 rounded-lg sm:rounded-xl transition duration-200 ${
                  isItemActive
                    ? isRealLab
                      ? 'bg-amber-500/20 text-amber-300 shadow-inner ring-1 ring-amber-400/40'
                      : 'shadow-inner'
                    : 'text-slate-400 group-hover:text-slate-200'
                }`}
              >
                <Icon
                  className={`w-4 h-4 sm:w-5 sm:h-5 ${
                    isItemActive
                      ? isRealLab
                        ? 'fill-amber-400/20 stroke-[2.2]'
                        : 'stroke-[2.2]'
                      : 'stroke-[1.8]'
                  }`}
                />
              </div>

              {/* Label */}
              <span
                className={`text-[10px] sm:text-xs tracking-wide leading-tight transition duration-200 ${
                  isItemActive
                    ? 'font-bold'
                    : 'font-medium group-hover:font-semibold'
                }`}
              >
                {item.label}
              </span>

              {/* Active 3D Micro-Glow Dot */}
              {isItemActive && (
                <div
                  style={
                    !isRealLab
                      ? {
                          backgroundColor: theme.accentColor,
                          boxShadow: `0 0 8px ${theme.accentColor}`,
                        }
                      : undefined
                  }
                  className={`w-1.5 h-0.5 rounded-full mt-0.5 ${
                    isRealLab ? 'bg-amber-400 shadow-[0_0_8px_#f59e0b]' : ''
                  }`}
                />
              )}
            </button>
          );
        })}
      </div>
    </nav>
  );
};
