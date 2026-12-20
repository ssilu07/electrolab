import React, { useState, useEffect, useRef } from 'react';
import { ComponentType, ComponentCategory, GlassTheme } from '../types/circuit';
import { COMPONENT_REGISTRY, ComponentMeta } from '../engine/ComponentRegistry';
import { ComponentIcon3D } from './icons3d/ComponentIcon3D';
import { GLASS_THEMES } from '../theme/glassTheme';
import { useI18n } from '../services/i18nService';
import { billingService } from '../services/billingService';
import { soundFX } from '../audio/SoundFX';
import { NativeBridge } from '../utils/nativeBridge';
import {
  Battery,
  Sliders,
  ToggleLeft,
  Sun,
  Volume2,
  Cpu,
  Layers,
  ChevronDown,
  ChevronUp,
  Zap,
  Crown,
  Plus,
  Search,
  X,
} from 'lucide-react';

interface ComponentDrawerProps {
  onSpawnComponent: (type: ComponentType) => void;
  isPro?: boolean;
  hasLogicPack?: boolean;
  hasSensorsPack?: boolean;
  onOpenProModal?: (reason?: string) => void;
  activeScreen?: string;
  glassTheme?: GlassTheme;
  onOpenChange?: (isOpen: boolean) => void;
  onLayoutChange?: (layout: { isOpen: boolean; isExpanded: boolean; height: number }) => void;
}

const CATEGORY_TABS: { id: 'all' | ComponentCategory; label: string; icon: React.FC<{ className?: string }> }[] = [
  { id: 'all', label: 'All', icon: Layers },
  { id: 'sources', label: 'Power', icon: Battery },
  { id: 'semiconductors', label: 'ICs', icon: Cpu },
  { id: 'passives', label: 'Passive', icon: Sliders },
  { id: 'switches', label: 'Switches', icon: ToggleLeft },
  { id: 'sensors', label: 'Sensors', icon: Sun },
  { id: 'outputs', label: 'Outputs', icon: Volume2 },
  { id: 'logic', label: 'Logic', icon: Zap },
];

export const ComponentDrawer: React.FC<ComponentDrawerProps> = ({
  onSpawnComponent,
  isPro = false,
  hasLogicPack,
  hasSensorsPack,
  onOpenProModal,
  activeScreen: _activeScreen = 'circuit',
  glassTheme = 'cyber',
  onOpenChange,
  onLayoutChange,
}) => {
  const logicPackUnlocked = hasLogicPack ?? billingService.hasLogicPack();
  const sensorsPackUnlocked = hasSensorsPack ?? billingService.hasSensorsPack();
  const { t } = useI18n();
  const theme = GLASS_THEMES[glassTheme] || GLASS_THEMES.cyber;
  const [isOpen, setIsOpen] = useState<boolean>(() =>
    typeof window !== 'undefined' ? window.innerWidth >= 768 : false
  );
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | ComponentCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const drawerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    onOpenChange?.(isOpen);
    if (!isOpen) {
      onLayoutChange?.({ isOpen: false, isExpanded: false, height: 0 });
    }
  }, [isOpen, onOpenChange, onLayoutChange]);

  useEffect(() => {
    if (!isOpen) return;
    const el = drawerRef.current;
    if (!el) return;

    const report = () => {
      onLayoutChange?.({
        isOpen: true,
        isExpanded,
        height: Math.ceil(el.getBoundingClientRect().height),
      });
    };

    report();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(report);
    ro.observe(el);
    return () => ro.disconnect();
  }, [isOpen, isExpanded, searchQuery, activeCategory, onLayoutChange]);

  const metaList = Object.values(COMPONENT_REGISTRY) as ComponentMeta[];

  const getRatingBadge = (comp: ComponentMeta): string => {
    const p = comp.defaultProps;
    if (p.voltage) return `${p.voltage}V`;
    if (p.resistance) return p.resistance >= 1000 ? `${(p.resistance / 1000).toFixed(0)}kΩ` : `${p.resistance}Ω`;
    if (p.capacitance) return p.capacitance >= 1e-3 ? `${(p.capacitance * 1000).toFixed(0)}mF` : `${Math.round(p.capacitance * 1e6)}µF`;
    if (p.inductance) return `${Math.round(p.inductance * 1000)}mH`;
    if (p.maxCurrent) return `${Math.round(p.maxCurrent * 1000)}mA`;
    if (comp.category === 'logic') return '5V';
    if (comp.category === 'switches') return 'SW';
    return comp.category.slice(0, 3).toUpperCase();
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const filteredComponents = metaList.filter((comp) => {
    if (normalizedQuery) {
      return (
        comp.name.toLowerCase().includes(normalizedQuery) ||
        comp.type.toLowerCase().includes(normalizedQuery) ||
        comp.category.toLowerCase().includes(normalizedQuery) ||
        comp.description.toLowerCase().includes(normalizedQuery)
      );
    }
    return activeCategory === 'all' || comp.category === activeCategory;
  });

  const isComponentLocked = (comp: ComponentMeta): boolean => {
    if (!comp.isPro) return false;
    if (billingService.isLogicComponent(comp.type)) return !logicPackUnlocked;
    if (billingService.isSensorsComponent(comp.type)) return !sensorsPackUnlocked;
    return !billingService.canAccessComponent(comp.type, comp.isPro);
  };

  const getLockReason = (comp: ComponentMeta): string => {
    if (billingService.isLogicComponent(comp.type)) {
      return `Unlock ${comp.name} with EITHER ElectroLab Pro OR the one-time Logic Gates & ICs Pack.`;
    }
    if (billingService.isSensorsComponent(comp.type)) {
      return `Unlock ${comp.name} with EITHER ElectroLab Pro OR the one-time Power & Sensors Pack.`;
    }
    return `Unlock ${comp.name} with ElectroLab Pro.`;
  };

  const handleSpawn = (comp: ComponentMeta) => {
    if (isComponentLocked(comp)) {
      soundFX.playClick();
      NativeBridge.haptic('warning');
      onOpenProModal?.(getLockReason(comp));
      return;
    }
    soundFX.playConnect();
    NativeBridge.haptic('medium');
    onSpawnComponent(comp.type);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, comp: ComponentMeta) => {
    if (isComponentLocked(comp)) {
      e.preventDefault();
      soundFX.playClick();
      NativeBridge.haptic('warning');
      onOpenProModal?.(getLockReason(comp));
      return;
    }
    e.dataTransfer.setData('application/electrolab-component', comp.type);
    e.dataTransfer.effectAllowed = 'copy';
    soundFX.playClick(1.4);
    NativeBridge.haptic('light');
  };

  // If collapsed/closed, show compact floating side launcher pill so screen is unobstructed
  if (!isOpen) {
    return (
      <div
        style={{ bottom: 'calc(var(--ad-banner-height, 0px) + max(106px, env(safe-area-inset-bottom, 0px) + 98px))' }}
        className="fixed right-3 sm:right-6 z-20 pointer-events-auto select-none font-sans transition-[bottom] duration-200"
      >
        <button
          onClick={() => {
            soundFX.playClick();
            NativeBridge.haptic('light');
            setIsOpen(true);
          }}
          style={{
            background: `linear-gradient(180deg, ${theme.accentColor} 0%, ${theme.accentBottomBorder} 100%)`,
            borderColor: theme.borderHover,
            borderBottomColor: theme.accentBottomBorder,
            boxShadow: `0 6px 20px ${theme.accentGlow}, inset 0 1px 0 rgba(255,255,255,0.45)`,
          }}
          className="game-btn min-h-[42px] px-3.5 py-2 rounded-2xl font-display font-bold text-xs text-slate-950 flex items-center gap-2 group"
          title="Open Component Palette"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span className="tracking-wider uppercase">{t.partsAndIcs}</span>
          <ChevronUp className="w-3.5 h-3.5 group-hover:-translate-y-0.5 transition-transform" />
        </button>
      </div>
    );
  }

  // Expanded Drawer View (Tactile 3D Component Cards)
  return (
    <div
      ref={drawerRef}
      style={{ bottom: 'calc(var(--ad-banner-height, 0px) + max(100px, env(safe-area-inset-bottom, 0px) + 92px))' }}
      className="fixed left-1/2 -translate-x-1/2 z-20 w-[96%] max-w-4xl transition-all duration-300 pointer-events-auto select-none animate-in fade-in slide-in-from-bottom-4"
    >
      <div
        style={{
          borderColor: theme.borderColor,
          borderBottomColor: theme.accentBottomBorder,
          boxShadow: `0 10px 28px rgba(0,0,0,0.65), 0 0 22px ${theme.accentGlow.replace('0.45', '0.2')}, inset 0 1px 0 rgba(255,255,255,0.22)`,
        }}
        className="game-card rounded-3xl p-2 sm:p-3 space-y-2"
      >
        {/* Header: Category Tabs + Expand/Collapse + Close Buttons */}
        <div className="flex items-center justify-between gap-2">
          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none flex-1">
            {CATEGORY_TABS.map((tab) => {
              const isActive = !normalizedQuery && activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    soundFX.playClick(1.2);
                    NativeBridge.haptic('light');
                    setSearchQuery('');
                    setActiveCategory(tab.id);
                  }}
                  style={
                    isActive
                      ? {
                          background: `linear-gradient(180deg, ${theme.accentColor} 0%, ${theme.accentBottomBorder} 100%)`,
                          borderColor: theme.borderHover,
                          borderBottomColor: theme.accentBottomBorder,
                          color: '#04131a',
                          boxShadow: `0 4px 14px ${theme.accentGlow}`,
                        }
                      : undefined
                  }
                  className={`min-h-[36px] sm:min-h-[34px] px-3 py-1 rounded-xl font-display text-[11px] font-bold transition-all duration-150 shrink-0 active:translate-y-0.5 ${
                    isActive
                      ? 'game-btn border-b-[3px]'
                      : 'bg-[#11192b] text-slate-400 hover:text-white border border-white/10 border-b-[3px] border-b-slate-950'
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            {/* Toggle Expand / Grid Button */}
            <button
              onClick={() => {
                soundFX.playClick();
                NativeBridge.haptic('light');
                setIsExpanded(!isExpanded);
              }}
              className="game-btn game-btn-slate min-w-[40px] min-h-[40px] sm:min-w-[36px] sm:min-h-[36px] p-2 rounded-xl border-b-[3px] shrink-0 flex items-center justify-center"
              title={isExpanded ? 'Collapse to Row' : 'Expand All Components'}
              aria-label={isExpanded ? 'Collapse to Row' : 'Expand All Components'}
            >
              {isExpanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
            </button>

            {/* Close / Slide Down Drawer Button */}
            <button
              onClick={() => {
                soundFX.playClick();
                NativeBridge.haptic('light');
                setIsOpen(false);
              }}
              className="game-btn game-btn-slate min-w-[40px] min-h-[40px] sm:min-h-[36px] px-2.5 py-1.5 rounded-xl border-b-[3px] shrink-0 flex items-center justify-center gap-1 text-xs font-bold"
              title="Close / Hide Drawer"
              aria-label="Hide Component Drawer"
            >
              <ChevronDown className="w-4 h-4" style={{ color: theme.accentColor }} />
              <span className="text-[11px] hidden sm:inline font-display">Hide</span>
            </button>
          </div>
        </div>

        {/* Instant Search Input */}
        <div className="relative flex items-center">
          <Search
            className="w-3.5 h-3.5 absolute left-3 pointer-events-none opacity-75"
            style={{ color: theme.accentColor }}
          />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={t.drawerSearchPlaceholder}
            aria-label="Search components"
            className="w-full h-9 pl-8 pr-9 rounded-xl bg-[#070c17]/90 border border-white/10 focus:outline-none text-xs text-slate-100 placeholder:text-slate-500 transition-colors"
            style={{
              borderColor: searchQuery ? theme.borderHover : undefined,
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => {
                soundFX.playClick(1.3);
                setSearchQuery('');
              }}
              aria-label="Clear component search"
              className="absolute right-1 min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-white/10 transition"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Component Grid (Tactile 3D Component Cards with Rating Badges) */}
        {filteredComponents.length === 0 ? (
          <div className="py-4 px-3 rounded-2xl bg-[#070c17]/70 border border-white/10 flex items-center justify-between gap-3">
            <span className="text-xs text-slate-400">
              {t.drawerNoMatch} &ldquo;<span className="text-slate-200 font-semibold">{searchQuery}</span>&rdquo;
            </span>
            <button
              type="button"
              onClick={() => {
                soundFX.playClick();
                setSearchQuery('');
                setActiveCategory('all');
              }}
              style={{
                borderColor: theme.borderColor,
                color: theme.accentColor,
              }}
              className="min-h-[36px] px-3 py-1 rounded-xl bg-white/5 hover:bg-white/10 border text-xs font-bold shrink-0 transition"
            >
              {t.drawerClearSearch}
            </button>
          </div>
        ) : (
        <div
          className={`${
            isExpanded
              ? 'max-h-[30vh] sm:max-h-72 overflow-y-auto grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2 pt-1 pb-1'
              : 'flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none pt-0.5'
          }`}
        >
          {filteredComponents.map((comp) => {
            const shortName = comp.name.split('(')[0].trim();
            const isLogic = billingService.isLogicComponent(comp.type);
            const isSensor = billingService.isSensorsComponent(comp.type);
            const isPackComp = isLogic || isSensor;
            const isLocked = isComponentLocked(comp);
            const ratingBadge = getRatingBadge(comp);
            return (
              <div
                key={comp.type}
                draggable={!isLocked}
                onDragStart={(e) => handleDragStart(e, comp)}
                onClick={() => handleSpawn(comp)}
                className={`group relative shrink-0 flex flex-col items-center justify-center p-2 rounded-2xl bg-gradient-to-b from-[#17233b] to-[#0a101d] hover:from-[#1d2c4a] hover:to-[#0f172a] border border-b-[5px] shadow-lg cursor-grab active:cursor-grabbing select-none transition-all duration-150 ease-out hover:-translate-y-1 hover:scale-[1.03] active:translate-y-[3px] active:border-b-[2px] ${
                  isLocked
                    ? isPackComp
                      ? 'border-cyan-400/45 border-b-cyan-900 hover:border-cyan-300/80'
                      : 'border-amber-400/40 border-b-amber-900 hover:border-amber-300/75'
                    : 'border-cyan-400/25 border-b-slate-950 hover:border-cyan-400/80 hover:shadow-[0_0_20px_rgba(34,211,238,0.28)]'
                } ${isExpanded ? 'w-full h-[90px]' : 'w-[82px] h-[86px]'}`}
                title={comp.description}
              >
                {/* Glossy top inner highlight */}
                <div className="pointer-events-none absolute inset-x-2 top-0.5 h-px bg-white/25 rounded-full" />
                {/* Subtle radial studio spotlight behind 3D icon */}
                <div className="pointer-events-none absolute inset-x-2 top-2 h-10 rounded-full bg-cyan-400/0 group-hover:bg-cyan-400/15 blur-md transition-colors" />

                {/* Voltage / Rating Badge */}
                <div className="absolute top-1 left-1 px-1 py-0.2 rounded-md bg-slate-950/85 border border-cyan-500/30 text-[8px] font-mono font-bold text-cyan-300 leading-tight">
                  {ratingBadge}
                </div>

                {/* Pro / Pack Lock Badge */}
                {isLocked && (
                  <div
                    className={`absolute top-1 right-1 flex items-center gap-0.5 px-1 py-0.5 rounded-md border text-[8px] font-mono font-bold ${
                      isPackComp
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                        : 'bg-amber-500/25 border-amber-400/50 text-amber-300'
                    }`}
                  >
                    <Crown className={`w-2.5 h-2.5 ${isPackComp ? 'text-cyan-300' : 'text-amber-400'}`} />
                    <span>{isPackComp ? 'PACK' : 'PRO'}</span>
                  </div>
                )}

                {/* Vivid 3D Isometric Preview Icon */}
                <div className="w-11 h-11 flex items-center justify-center transition-transform duration-200 group-hover:scale-110 mt-1">
                  <ComponentIcon3D type={comp.type} size={40} />
                </div>

                {/* Component Name */}
                <span className="text-[10px] font-bold text-slate-200 group-hover:text-white truncate max-w-full text-center mt-0.5 leading-tight">
                  {shortName}
                </span>
              </div>
            );
          })}
        </div>
        )}
      </div>
    </div>
  );
};
