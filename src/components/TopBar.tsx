import React, { useState, useEffect } from 'react';
import { ViewMode, GlassTheme } from '../types/circuit';
import { GLASS_THEMES } from '../theme/glassTheme';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';
import { adService } from '../services/adService';
import { notificationService } from '../services/notificationService';
import { useI18n } from '../services/i18nService';
import { gameProgressService, getLevelFromXp, GameProgressState } from '../services/gameProgressService';
import { CHALLENGE_LEVELS } from '../data/challenges';
import { version } from '../../package.json';
import { ComponentIcon3D } from './icons3d/ComponentIcon3D';
import {
  Play,
  Pause,
  Share2,
  Sparkles,
  Flame,
  Volume2,
  VolumeX,
  Activity,
  Trash2,
  Camera,
  X,
  Palette,
  FolderOpen,
  Settings,
  Crown,
  Star,
  Download,
  Bell,
  BellRing,
  Globe,
  GraduationCap,
  Zap,
  Trophy,
  Vibrate,
  FileText,
  Lock,
  EyeOff,
} from 'lucide-react';

export type MainNavScreen = 'circuit' | 'instruments' | '3d' | 'challenges' | 'real_lab' | 'presets';

export interface TopBarProps {
  activeScreen: MainNavScreen;
  onSelectScreen: (screen: MainNavScreen) => void;
  viewMode: ViewMode;
  onSetViewMode: (mode: ViewMode) => void;
  glassTheme: GlassTheme;
  onSelectGlassTheme: (theme: GlassTheme) => void;
  isSimulating: boolean;
  onToggleSimulate: () => void;
  gameMode: 'sandbox' | 'challenge';
  onSetGameMode: (mode: 'sandbox' | 'challenge') => void;
  currentLevelIndex: number;
  onSelectLevelIndex: (index: number) => void;
  willItBlow: boolean;
  onToggleWillItBlow: () => void;
  isMuted: boolean;
  onToggleMute: () => void;
  onOpenPresets: () => void;
  onOpenShare: () => void;
  onExportImage: () => void;
  onClearBoard: () => void;
  onOpenPrivacy?: () => void;
  oscilloscopeOpen?: boolean;
  onToggleOscilloscope?: () => void;
  multimeterOpen?: boolean;
  onToggleMultimeter?: () => void;
  isPro?: boolean;
  hasPdfPack?: boolean;
  onOpenProModal?: (highlightReason?: string) => void;
  onOpenLabReport?: () => void;
  onRateApp?: () => void;
  onCheckUpdates?: () => void;
  onReplayTutorial?: () => void;
  /** Left out while the controls must stay on screen */
  onHideControls?: () => void;
  onOpenSparksShop?: () => void;
  settingsOpen?: boolean;
  onSettingsOpenChange?: (open: boolean) => void;
}

export const TopBar: React.FC<TopBarProps> = ({
  activeScreen,
  onSelectScreen,
  glassTheme,
  onSelectGlassTheme,
  isSimulating,
  onToggleSimulate,
  gameMode,
  currentLevelIndex,
  willItBlow,
  onToggleWillItBlow,
  isMuted,
  onToggleMute,
  onOpenPresets,
  onOpenShare,
  onExportImage,
  onClearBoard,
  onOpenPrivacy,
  oscilloscopeOpen = false,
  onToggleOscilloscope,
  multimeterOpen: _multimeterOpen = false,
  onToggleMultimeter: _onToggleMultimeter,
  isPro = false,
  hasPdfPack = false,
  onOpenProModal,
  onOpenLabReport,
  onRateApp,
  onCheckUpdates,
  onReplayTutorial,
  onHideControls,
  onOpenSparksShop,
  settingsOpen: controlledSettingsOpen,
  onSettingsOpenChange,
}) => {
  const { lang, setLanguage, t } = useI18n();
  const [internalSettingsOpen, setInternalSettingsOpen] = useState(false);
  const settingsOpen = controlledSettingsOpen !== undefined ? controlledSettingsOpen : internalSettingsOpen;
  const setSettingsOpen = (val: boolean | ((prev: boolean) => boolean)) => {
    const next = typeof val === 'function' ? val(settingsOpen) : val;
    if (onSettingsOpenChange) {
      onSettingsOpenChange(next);
    } else {
      setInternalSettingsOpen(next);
    }
  };
  const [notificationsEnabled, setNotificationsEnabled] = useState(() => notificationService.isEnabled());
  const [testNotifSending, setTestNotifSending] = useState(false);
  const [progress, setProgress] = useState<GameProgressState>(() => gameProgressService.getState());

  useEffect(() => {
    NativeBridge.hapticsEnabled = progress.hapticsEnabled;
    return gameProgressService.subscribe((next) => {
      setProgress(next);
      NativeBridge.hapticsEnabled = next.hapticsEnabled;
    });
  }, []);

  const levelInfo = getLevelFromXp(progress.xp);
  const activeChallenge = CHALLENGE_LEVELS[currentLevelIndex];

  useEffect(() => {
    adService.setOverlayOpen('settings_drawer', settingsOpen).catch(() => {});
    return () => {
      adService.setOverlayOpen('settings_drawer', false).catch(() => {});
    };
  }, [settingsOpen]);

  const handleToggleNotifications = async () => {
    const next = !notificationsEnabled;
    setNotificationsEnabled(next);
    NativeBridge.haptic('light');
    await notificationService.setEnabled(next);
  };

  const handleTestNotification = async () => {
    setTestNotifSending(true);
    NativeBridge.haptic('medium');
    await notificationService.triggerTestNotification();
    setTimeout(() => setTestNotifSending(false), 3000);
  };

  const handleSimToggle = () => {
    soundFX.playClick();
    NativeBridge.haptic('light');
    onToggleSimulate();
  };

  return (
    <>
      <header
        style={{ paddingTop: 'max(6px, env(safe-area-inset-top, 0px))' }}
        className="fixed top-0 left-0 right-0 z-30 px-2 sm:px-4 pb-1.5 flex items-center justify-between gap-1.5 font-sans select-none pointer-events-none"
      >
        {/* Left Floating Game HUD Pills: Brand (sm+) + Level/XP + Sparks + Active Mission */}
        <div className="flex items-center gap-1 sm:gap-2 min-w-0 shrink-0 pointer-events-auto">
          {/* Brand Pill (hidden on < sm so LVL & Sparks never clip on narrow phones) */}
          <div className="hidden sm:flex game-pill rounded-2xl px-2.5 py-1.5 items-center gap-1.5 shrink-0">
            <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-cyan-500/25 via-sky-500/20 to-blue-600/30 border border-cyan-400/40 flex items-center justify-center shrink-0 overflow-hidden">
              <ComponentIcon3D type="battery" size={22} interactive={false} />
            </div>
            <h1 className="font-display font-bold text-sm tracking-wider text-white leading-none">
              Electro<span className="text-cyan-400">Lab</span> <span className="text-[10px] text-cyan-400">3D</span>
            </h1>
          </div>

          {/* Player Level / XP Bar Pill */}
          <div
            className="game-pill rounded-2xl px-1.5 sm:px-2.5 py-1 flex items-center gap-1.5 sm:gap-2 shrink-0"
            title={`Level ${levelInfo.level} • ${levelInfo.currentLevelXp}/${levelInfo.nextLevelXp} XP`}
          >
            <div className="px-1.5 py-0.5 rounded-lg bg-gradient-to-b from-cyan-400 to-sky-600 text-slate-950 font-display font-bold text-[10px] sm:text-[11px] leading-none shadow-sm">
              LVL {levelInfo.level}
            </div>
            <div className="hidden xs:flex flex-col w-14 sm:w-20">
              <div className="flex items-center justify-between text-[9px] font-mono text-cyan-300 leading-none mb-0.5">
                <span>XP</span>
                <span>{levelInfo.currentLevelXp}/{levelInfo.nextLevelXp}</span>
              </div>
              <div className="w-full h-1.5 rounded-full bg-slate-950/90 border border-white/10 overflow-hidden">
                <div
                  style={{ width: `${Math.max(8, levelInfo.progressPct)}%` }}
                  className="h-full rounded-full bg-gradient-to-r from-cyan-400 via-sky-400 to-emerald-400 shadow-[0_0_8px_rgba(34,211,238,0.8)] transition-all duration-500"
                />
              </div>
            </div>
          </div>

          {/* Sparks / Coins Counter Pill (Opens Sparks Store) */}
          <button
            onClick={() => {
              soundFX.playClick(1.15);
              NativeBridge.haptic('light');
              onOpenSparksShop?.();
            }}
            className="game-pill rounded-2xl px-1.5 sm:px-2.5 py-1 flex items-center gap-1 border-amber-400/35 hover:border-amber-300 active:scale-95 transition shrink-0"
            title="Open Sparks Store"
            aria-label="Open Sparks Store"
          >
            <Zap className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-400 fill-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.75)]" />
            <span className="font-display font-bold text-[11px] sm:text-sm text-amber-300 leading-none">
              {progress.sparks}
            </span>
          </button>

          {/* Active Challenge Status Pill (Desktop) */}
          <button
            onClick={() => {
              soundFX.playClick(1.15);
              NativeBridge.haptic('light');
              onSelectScreen('challenges');
            }}
            className={`hidden md:flex items-center gap-1.5 px-2.5 py-1 rounded-2xl text-[11px] font-bold transition active:translate-y-0.5 shrink-0 ${
              gameMode === 'challenge' || activeScreen === 'challenges'
                ? 'game-btn game-btn-emerald'
                : 'game-pill text-slate-200 hover:text-cyan-300 hover:border-cyan-400/45'
            }`}
            title="Open Mission Challenges"
          >
            <Trophy className="w-3.5 h-3.5 shrink-0" />
            <span className="font-display tracking-wide truncate max-w-[130px]">
              {gameMode === 'challenge' && activeChallenge
                ? `M${currentLevelIndex + 1}: ${activeChallenge.title}`
                : 'Missions'}
            </span>
          </button>

          {/* Compact Mobile Mission Indicator */}
          {gameMode === 'challenge' && activeChallenge && (
            <button
              onClick={() => {
                soundFX.playClick(1.15);
                NativeBridge.haptic('light');
                onSelectScreen('challenges');
              }}
              className="flex max-[389px]:hidden md:hidden items-center gap-1 min-h-[34px] px-2 py-1 rounded-2xl text-[10px] font-bold game-btn game-btn-emerald shrink-0"
              title={`Mission ${currentLevelIndex + 1}: ${activeChallenge.title}`}
              aria-label={`Active Mission ${currentLevelIndex + 1}: ${activeChallenge.title}`}
            >
              <Trophy className="w-3 h-3 shrink-0" />
              <span className="font-display tracking-wide">M{currentLevelIndex + 1}</span>
            </button>
          )}
        </div>

        {/* Right Floating Action Pills */}
        <div className="flex items-center gap-1 sm:gap-1.5 shrink-0 pointer-events-auto">
          {onHideControls && (
            <button
              onClick={() => {
                soundFX.playClick();
                NativeBridge.haptic('light');
                onHideControls();
              }}
              className="game-btn game-btn-slate p-2 rounded-2xl shrink-0 text-cyan-300"
              title={t.hideControls}
              aria-label={t.hideControls}
            >
              <EyeOff className="w-4 h-4" />
            </button>
          )}

          {/* Tactile 3D SIMULATE / LIVE Power Button */}
          <button
            onClick={handleSimToggle}
            className={`game-btn flex items-center gap-1 sm:gap-1.5 px-2.5 sm:px-3.5 py-1.5 rounded-2xl font-display font-bold text-[11px] sm:text-xs shrink-0 ${
              isSimulating ? 'game-btn-emerald' : 'game-btn-slate'
            }`}
            title="Toggle Live Simulation (Spacebar)"
          >
            {isSimulating ? (
              <>
                <Pause className="w-3.5 h-3.5 fill-current shrink-0" />
                <span className="tracking-wider hidden sm:inline uppercase">{t.simulating}</span>
                <span className="tracking-wider sm:hidden uppercase">Live</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                <span className="tracking-wider hidden sm:inline uppercase">{t.simulate}</span>
                <span className="tracking-wider sm:hidden uppercase">Run</span>
              </>
            )}
          </button>

          {/* Sound & Haptics Quick Toggle (desktop/tablet; also in Settings drawer on mobile) */}
          <button
            onClick={() => {
              onToggleMute();
              NativeBridge.haptic('light');
            }}
            className={`hidden sm:flex game-btn p-2 rounded-2xl shrink-0 ${
              isMuted ? 'game-btn-slate text-rose-400' : 'game-btn-slate text-cyan-300'
            }`}
            title={isMuted ? 'Unmute Sound FX' : 'Mute Sound FX'}
            aria-label="Toggle Sound FX"
          >
            {isMuted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          {/* Quick Save / Presets (desktop/tablet; also in Settings drawer on mobile) */}
          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              onOpenPresets();
            }}
            className="hidden sm:flex game-btn game-btn-slate p-2 rounded-2xl text-cyan-300 shrink-0"
            title="Load Presets & Examples"
          >
            <FolderOpen className="w-4 h-4" />
          </button>

          {/* Real-time Oscilloscope (DSO) Quick Toggle (desktop/tablet; also in Settings drawer on mobile) */}
          {onToggleOscilloscope && (activeScreen === 'circuit' || activeScreen === '3d') && (
            <button
              onClick={() => {
                soundFX.playClick();
                NativeBridge.haptic('light');
                onToggleOscilloscope();
              }}
              className={`hidden sm:flex game-btn px-2.5 py-1.5 rounded-2xl text-xs font-bold items-center gap-1 shrink-0 ${
                oscilloscopeOpen ? 'game-btn-amber' : 'game-btn-slate text-slate-300'
              }`}
              title="Toggle Live Oscilloscope (Key: O)"
            >
              <Activity className={`w-3.5 h-3.5 ${oscilloscopeOpen ? 'animate-pulse' : 'text-amber-400'}`} />
              <span className="text-[11px] font-display">DSO</span>
            </button>
          )}

          {/* Quick PDF Lab Report & BOM Export */}
          {onOpenLabReport && (
            <button
              onClick={() => {
                soundFX.playClick();
                NativeBridge.haptic('light');
                if (hasPdfPack) {
                  onOpenLabReport();
                } else {
                  onOpenProModal?.('Unlock Complete Add-On Pack for PDF Lab Report & BOM Export');
                }
              }}
              className={`game-btn p-1.5 sm:px-2 sm:py-1.5 rounded-2xl text-xs font-bold hidden sm:flex items-center gap-1 shrink-0 relative ${
                hasPdfPack ? 'game-btn-slate text-emerald-300' : 'game-btn-slate text-amber-300'
              }`}
              title={
                hasPdfPack
                  ? 'Export Multi-Page PDF Lab Report & BOM'
                  : 'Unlock Complete Add-On Pack for PDF Lab Report & BOM Export'
              }
              aria-label="Export PDF Lab Report"
            >
              <FileText className="w-3.5 h-3.5 shrink-0" />
              <span className="hidden lg:inline text-[11px] font-display">PDF</span>
              {!hasPdfPack && (
                <Lock className="w-2.5 h-2.5 text-amber-400 shrink-0" />
              )}
            </button>
          )}

          {/* Quick Share / Export */}
          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              onOpenShare();
            }}
            className="game-btn game-btn-slate p-2 rounded-2xl text-sky-400 hidden md:flex shrink-0"
            title="Share & Export Circuit"
          >
            <Share2 className="w-4 h-4" />
          </button>

          {/* Pro Unlock Pill Button */}
          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              if (onOpenProModal) onOpenProModal();
            }}
            className={`game-btn px-2 sm:px-2.5 py-1.5 rounded-2xl flex items-center gap-1 text-[11px] sm:text-xs font-display font-bold shrink-0 ${
              isPro ? 'game-btn-slate text-amber-300 border-amber-500/40' : 'game-btn-amber'
            }`}
            title={isPro ? 'ElectroLab Pro Active' : 'Upgrade to ElectroLab Pro'}
          >
            <Crown className={`w-3.5 h-3.5 shrink-0 ${isPro ? 'text-amber-400' : 'fill-slate-950 text-slate-950'}`} />
            <span>PRO</span>
          </button>

          {/* Settings / Menu Button */}
          <button
            onClick={() => {
              soundFX.playClick();
              NativeBridge.haptic('light');
              setSettingsOpen(!settingsOpen);
            }}
            className="game-btn game-btn-slate p-1.5 sm:p-2 rounded-2xl text-slate-200 shrink-0"
            title="App Settings & Safety Controls"
            aria-label="App Settings & Safety Controls"
          >
            <Settings className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Settings Dropdown Drawer / Modal */}
      {settingsOpen && (
        <div
          onClick={() => setSettingsOpen(false)}
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-start justify-end p-3 sm:p-4 pt-16 animate-fadeIn overflow-y-auto"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm max-h-[calc(100vh-84px)] overflow-y-auto glass-modal rounded-3xl p-4 shadow-2xl space-y-3 border border-cyan-500/30"
          >
            <div className="flex items-center justify-between pb-2 border-b border-white/10">
              <h3 className="text-sm font-bold text-white flex items-center gap-2">
                <Settings className="w-4 h-4 text-cyan-400" />
                <span>{t.labSettings}</span>
              </h3>
              <button
                onClick={() => setSettingsOpen(false)}
                className="p-1 text-slate-400 hover:text-white rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Quick Lab Tools (mobile access for Presets & DSO moved out of compact TopBar) */}
            <div className="sm:hidden grid grid-cols-2 gap-2">
              <button
                onClick={() => {
                  soundFX.playClick();
                  NativeBridge.haptic('light');
                  setSettingsOpen(false);
                  onOpenPresets();
                }}
                className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-cyan-300 bg-cyan-950/40 border border-cyan-500/30 transition active:scale-95"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                <span>Presets</span>
              </button>
              {onToggleOscilloscope && (activeScreen === 'circuit' || activeScreen === '3d') ? (
                <button
                  onClick={() => {
                    soundFX.playClick();
                    NativeBridge.haptic('light');
                    setSettingsOpen(false);
                    onToggleOscilloscope();
                  }}
                  className={`flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold border transition active:scale-95 ${
                    oscilloscopeOpen
                      ? 'text-amber-200 bg-amber-500/25 border-amber-400/50'
                      : 'text-amber-300 bg-amber-950/35 border-amber-500/30'
                  }`}
                >
                  <Activity className="w-3.5 h-3.5" />
                  <span>{oscilloscopeOpen ? 'Hide DSO' : 'DSO Scope'}</span>
                </button>
              ) : (
                <button
                  onClick={() => {
                    soundFX.playClick();
                    NativeBridge.haptic('light');
                    setSettingsOpen(false);
                    onOpenShare();
                  }}
                  className="flex items-center justify-center gap-1.5 py-2 rounded-xl text-xs font-bold text-sky-300 bg-sky-950/40 border border-sky-500/30 transition active:scale-95"
                >
                  <Share2 className="w-3.5 h-3.5" />
                  <span>Share</span>
                </button>
              )}
            </div>

            {/* App Language Selector (English / Hindi / Russian) */}
            <div className="p-2.5 rounded-2xl bg-slate-900/60 border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-white flex items-center gap-1.5">
                  <Globe className="w-3.5 h-3.5 text-cyan-400" />
                  <span>{t.appLanguage}</span>
                </span>
                <span className="text-[10px] font-mono text-cyan-400 font-bold uppercase">
                  {lang === 'en' ? '🇬🇧 EN' : lang === 'hi' ? '🇮🇳 HI' : '🇷🇺 RU'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <button
                  onClick={() => {
                    setLanguage('en');
                  }}
                  className={`px-1.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 whitespace-nowrap ${
                    lang === 'en'
                      ? 'bg-cyan-500/25 text-cyan-300 border border-cyan-400/60 shadow-sm shadow-cyan-500/20'
                      : 'bg-slate-950 text-slate-400 border border-white/5 hover:text-white'
                  }`}
                >
                  <span>🇬🇧 English</span>
                </button>
                <button
                  onClick={() => {
                    setLanguage('hi');
                  }}
                  className={`px-1.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 whitespace-nowrap ${
                    lang === 'hi'
                      ? 'bg-amber-500/25 text-amber-300 border border-amber-400/60 shadow-sm shadow-amber-500/20'
                      : 'bg-slate-950 text-slate-400 border border-white/5 hover:text-white'
                  }`}
                >
                  <span>🇮🇳 हिन्दी</span>
                </button>
                <button
                  onClick={() => {
                    setLanguage('ru');
                  }}
                  className={`px-1.5 py-1.5 rounded-xl text-[11px] font-bold transition flex items-center justify-center gap-1 whitespace-nowrap ${
                    lang === 'ru'
                      ? 'bg-emerald-500/25 text-emerald-300 border border-emerald-400/60 shadow-sm shadow-emerald-500/20'
                      : 'bg-slate-950 text-slate-400 border border-white/5 hover:text-white'
                  }`}
                >
                  <span>🇷🇺 Русский</span>
                </button>
              </div>
            </div>

            {/* Pro Status & Upgrade Card */}
            <div className={`p-3 rounded-2xl border transition ${
              isPro
                ? 'bg-emerald-950/30 border-emerald-500/30'
                : 'bg-gradient-to-r from-amber-950/40 to-yellow-950/30 border-amber-500/30'
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <div className={`p-1.5 rounded-xl ${isPro ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>
                    <Crown className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-white block">
                      {isPro ? 'ElectroLab PRO Active' : 'Upgrade to Pro'}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {isPro ? 'Zero Ads • All Features Unlocked' : 'Zero Ads • All Puzzles & Pro Tools'}
                    </span>
                  </div>
                </div>
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    if (onOpenProModal) onOpenProModal();
                  }}
                  className={`px-2.5 py-1 rounded-xl text-xs font-bold transition active:scale-95 ${
                    isPro
                      ? 'bg-white/10 hover:bg-white/15 text-slate-300'
                      : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-slate-950 shadow-md shadow-amber-500/20'
                  }`}
                >
                  {isPro ? t.proDetails : t.getPro}
                </button>
              </div>
            </div>

            {/* Will It Blow (Realistic Overload Explosions) */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-900/60 border border-white/5">
              <div className="flex items-center gap-2">
                <Flame className={`w-4 h-4 ${willItBlow ? 'text-orange-400 animate-pulse' : 'text-slate-500'}`} />
                <div>
                  <span className="text-xs font-bold text-white block">{t.overloadPhysics}</span>
                  <span className="text-[10px] text-slate-400">{t.overloadDesc}</span>
                </div>
              </div>
              <button
                onClick={onToggleWillItBlow}
                className={`w-10 h-5 rounded-full p-0.5 transition ${willItBlow ? 'bg-orange-500' : 'bg-slate-700'}`}
              >
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${willItBlow ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>

            {/* Sound FX Audio Mute */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-900/60 border border-white/5">
              <div className="flex items-center gap-2">
                {isMuted ? (
                  <VolumeX className="w-4 h-4 text-red-400" />
                ) : (
                  <Volume2 className="w-4 h-4 text-cyan-400" />
                )}
                <div>
                  <span className="text-xs font-bold text-white block">{t.audioFx}</span>
                  <span className="text-[10px] text-slate-400">{t.audioFxDesc}</span>
                </div>
              </div>
              <button
                onClick={onToggleMute}
                className={`w-10 h-5 rounded-full p-0.5 transition ${!isMuted ? 'bg-cyan-500' : 'bg-slate-700'}`}
              >
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${!isMuted ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>

            {/* Haptic Feedback Toggle */}
            <div className="flex items-center justify-between p-2.5 rounded-2xl bg-slate-900/60 border border-white/5">
              <div className="flex items-center gap-2">
                <Vibrate className={`w-4 h-4 ${progress.hapticsEnabled ? 'text-emerald-400' : 'text-slate-500'}`} />
                <div>
                  <span className="text-xs font-bold text-white block">Tactile Haptics</span>
                  <span className="text-[10px] text-slate-400">Vibration on snap, switch &amp; overload</span>
                </div>
              </div>
              <button
                onClick={() => {
                  const next = gameProgressService.toggleHaptics();
                  NativeBridge.hapticsEnabled = next;
                  if (next) NativeBridge.haptic('medium');
                }}
                className={`w-10 h-5 rounded-full p-0.5 transition ${progress.hapticsEnabled ? 'bg-emerald-500' : 'bg-slate-700'}`}
              >
                <div className={`w-4 h-4 rounded-full bg-white transition-transform ${progress.hapticsEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
              </button>
            </div>

            {/* Daily Smart Reminders (7:30 PM local device time) */}
            <div className="p-2.5 rounded-2xl bg-slate-900/60 border border-white/5 space-y-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Bell className={`w-4 h-4 ${notificationsEnabled ? 'text-cyan-400' : 'text-slate-500'}`} />
                  <div>
                    <span className="text-xs font-bold text-white block">{t.dailyReminders}</span>
                    <span className="text-[10px] text-slate-400">{t.dailyRemindersDesc}</span>
                  </div>
                </div>
                <button
                  onClick={handleToggleNotifications}
                  className={`w-10 h-5 rounded-full p-0.5 transition ${notificationsEnabled ? 'bg-cyan-500' : 'bg-slate-700'}`}
                  title="Toggle Daily Reminders"
                >
                  <div className={`w-4 h-4 rounded-full bg-white transition-transform ${notificationsEnabled ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>
              {notificationsEnabled && (
                <button
                  onClick={handleTestNotification}
                  disabled={testNotifSending}
                  className="w-full flex items-center justify-center gap-1.5 py-1.5 rounded-xl text-[11px] font-semibold text-cyan-300 hover:text-white bg-cyan-950/40 border border-cyan-500/20 transition active:scale-95 disabled:opacity-50"
                >
                  <BellRing className="w-3 h-3 text-cyan-400" />
                  <span>{testNotifSending ? t.testNotifSending : t.testNotif}</span>
                </button>
              )}
            </div>

            {/* Color Theme Selector */}
            <div className="p-2.5 rounded-2xl bg-slate-900/60 border border-white/5 space-y-2">
              <span className="text-xs font-bold text-white block flex items-center gap-1.5">
                <Palette className="w-3.5 h-3.5 text-cyan-400" />
                <span>{t.visualTheme}</span>
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                {Object.values(GLASS_THEMES).map((th) => (
                  <button
                    key={th.id}
                    onClick={() => {
                      onSelectGlassTheme(th.id);
                      NativeBridge.haptic('light');
                    }}
                    className={`px-2 py-1.5 rounded-xl text-xs font-bold transition flex items-center justify-between ${
                      glassTheme === th.id
                        ? 'bg-cyan-500/20 text-cyan-300 border border-cyan-400/60'
                        : 'bg-slate-950 text-slate-400 border border-white/5 hover:text-white'
                    }`}
                  >
                    <span>{th.name.split(' ')[0]}</span>
                    <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: th.accentColor }} />
                  </button>
                ))}
              </div>
            </div>

            {/* Quick Actions */}
            <div className="pt-2 border-t border-white/10 flex items-center gap-2">
              <button
                onClick={() => {
                  onClearBoard();
                  setSettingsOpen(false);
                }}
                className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold text-red-400 hover:text-red-300 bg-red-950/40 border border-red-500/30 transition active:scale-95"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>{t.clearBoard}</span>
              </button>

              <button
                onClick={() => {
                  onExportImage();
                  setSettingsOpen(false);
                }}
                className="flex-1 flex items-center justify-center gap-1 py-2 rounded-xl text-xs font-bold text-sky-400 hover:text-sky-300 bg-sky-950/40 border border-sky-500/30 transition active:scale-95"
              >
                <Camera className="w-3.5 h-3.5" />
                <span>{t.snapshot}</span>
              </button>
            </div>

            {/* Quick PDF Lab Report & BOM Export (Always visible in menu on mobile & desktop) */}
            {onOpenLabReport && (
              <button
                onClick={() => {
                  soundFX.playClick();
                  NativeBridge.haptic('light');
                  setSettingsOpen(false);
                  if (hasPdfPack) {
                    onOpenLabReport();
                  } else {
                    onOpenProModal?.('Unlock Complete Add-On Pack for PDF Lab Report & BOM Export');
                  }
                }}
                className={`w-full flex items-center justify-between px-3 py-2.5 rounded-xl text-xs font-bold border transition active:scale-95 ${
                  hasPdfPack
                    ? 'bg-emerald-950/40 hover:bg-emerald-900/50 border-emerald-500/40 text-emerald-300'
                    : 'bg-amber-950/35 hover:bg-amber-900/45 border-amber-500/40 text-amber-300'
                }`}
              >
                <div className="flex items-center gap-2">
                  <FileText className="w-4 h-4 shrink-0" />
                  <span>Export PDF Lab Report &amp; BOM</span>
                </div>
                {hasPdfPack ? (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-emerald-500/20 text-emerald-200 border border-emerald-400/40">
                    A4 PDF
                  </span>
                ) : (
                  <span className="text-[9px] font-mono px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-200 border border-amber-400/40 inline-flex items-center gap-0.5">
                    <Lock className="w-2.5 h-2.5" />
                    LOCKED
                  </span>
                )}
              </button>
            )}

            {/* Google Play Store Direct Connect Actions */}
            <div className="pt-2 border-t border-white/10 flex flex-col gap-1.5">
              {onReplayTutorial && (
                <button
                  onClick={() => {
                    soundFX.playClick(1.2);
                    NativeBridge.haptic('light');
                    setSettingsOpen(false);
                    onReplayTutorial();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-amber-300 hover:text-amber-200 bg-amber-500/15 border border-amber-400/35 transition active:scale-95"
                >
                  <div className="flex items-center gap-2">
                    <GraduationCap className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {lang === 'hi'
                        ? 'इंटरैक्टिव ट्यूटोरियल फिर चलाएँ'
                        : lang === 'ru'
                        ? 'Повторить обучение'
                        : 'Replay Interactive Tutorial'}
                    </span>
                  </div>
                  <span className="text-[10px] text-amber-300/80 font-mono">30s</span>
                </button>
              )}

              {onRateApp && (
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    onRateApp();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-emerald-400 hover:text-emerald-300 bg-emerald-950/30 border border-emerald-500/30 transition active:scale-95"
                >
                  <div className="flex items-center gap-2">
                    <Star className="w-3.5 h-3.5 fill-emerald-400 text-emerald-400" />
                    <span>{t.ratePlay}</span>
                  </div>
                  <span className="text-[10px] text-emerald-300/80 font-mono">5★</span>
                </button>
              )}

              {onCheckUpdates && (
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    onCheckUpdates();
                  }}
                  className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold text-cyan-400 hover:text-cyan-300 bg-cyan-950/30 border border-cyan-500/30 transition active:scale-95"
                >
                  <div className="flex items-center gap-2">
                    <Download className="w-3.5 h-3.5" />
                    <span>Check Play Store Updates</span>
                  </div>
                  <span className="text-[10px] text-cyan-300/80 font-mono">v{version}</span>
                </button>
              )}

              {/* Privacy Policy */}
              {onOpenPrivacy && (
                <button
                  onClick={() => {
                    setSettingsOpen(false);
                    onOpenPrivacy();
                  }}
                  className="w-full flex items-center justify-between px-3 py-1.5 rounded-xl text-[11px] text-slate-400 hover:text-slate-200 transition"
                >
                  <span>{t.privacyPolicy}</span>
                  <span className="text-[9px] font-mono text-cyan-400">v{version}</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
