import React, { useState, useEffect } from 'react';
import { ComponentType, ComponentCategory } from '../types/circuit';
import { COMPONENT_REGISTRY, ComponentMeta } from '../engine/ComponentRegistry';
import { ComponentIcon3D } from './icons3d/ComponentIcon3D';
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
} from 'lucide-react';

interface ComponentDrawerProps {
  onSpawnComponent: (type: ComponentType) => void;
  isPro?: boolean;
  onOpenProModal?: () => void;
  activeScreen?: string;
  onOpenChange?: (isOpen: boolean) => void;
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
  onOpenProModal,
  activeScreen = 'circuit',
  onOpenChange,
}) => {
  const [isOpen, setIsOpen] = useState<boolean>(true);
  const [isExpanded, setIsExpanded] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'all' | ComponentCategory>('all');

  useEffect(() => {
    onOpenChange?.(isOpen);
  }, [isOpen, onOpenChange]);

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

  const filteredComponents = metaList.filter((comp) => {
    return activeCategory === 'all' || comp.category === activeCategory;
  });

  const handleSpawn = (comp: ComponentMeta) => {
    if (comp.isPro && !isPro) {
      soundFX.playClick();
      NativeBridge.haptic('warning');
      onOpenProModal?.();
      return;
    }
    soundFX.playConnect();
    NativeBridge.haptic('medium');
    onSpawnComponent(comp.type);
  };

  const handleDragStart = (e: React.DragEvent<HTMLDivElement>, comp: ComponentMeta) => {
    if (comp.isPro && !isPro) {
      e.preventDefault();
      soundFX.playClick();
      NativeBridge.haptic('warning');
      onOpenProModal?.();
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
        style={{ bottom: 'calc(var(--ad-banner-height, 0px) + max(96px, env(safe-area-inset-bottom, 0px) + 86px))' }}
        className="fixed right-3 sm:right-6 z-20 pointer-events-auto select-none font-sans transition-[bottom] duration-200"
      >
        <button
          onClick={() => {
            soundFX.playClick();
            NativeBridge.haptic('light');
            setIsOpen(true);
          }}
          className="game-btn game-btn-cyan px-3.5 py-2 rounded-2xl font-display font-bold text-xs flex items-center gap-2 group"
          title="Open Component Palette"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span className="tracking-wider uppercase">Parts &amp; ICs</span>
          <ChevronUp className="w-3.5 h-3.5 group-hover:-translate-y-0.5 transition-transform" />
        </button>
      </div>
    );
  }

  // Expanded Drawer View (Tactile 3D Component Cards)
  return (
    <div
      style={{ bottom: 'calc(var(--ad-banner-height, 0px) + max(92px, env(safe-area-inset-bottom, 0px) + 82px))' }}
      className="fixed left-1/2 -translate-x-1/2 z-20 w-[96%] max-w-4xl transition-all duration-300 pointer-events-auto select-none animate-in fade-in slide-in-from-bottom-4"
    >
      <div className="game-card game-card-cyan rounded-3xl p-2.5 sm:p-3 space-y-2">
        {/* Header: Category Tabs + Expand/Collapse + Close Buttons */}
        <div className="flex items-center justify-between gap-2">
          {/* Category Chips */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 scrollbar-none flex-1">
            {CATEGORY_TABS.map((tab) => {
              const isActive = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => {
                    soundFX.playClick(1.2);
                    NativeBridge.haptic('light');
                    setActiveCategory(tab.id);
                  }}
                  className={`px-3 py-1 rounded-xl font-display text-[11px] font-bold transition-all duration-150 shrink-0 active:translate-y-0.5 ${
                    isActive
                      ? 'game-btn game-btn-cyan border-b-[3px]'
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
              className="game-btn game-btn-slate p-1.5 rounded-xl border-b-[3px] shrink-0"
              title={isExpanded ? 'Collapse to Row' : 'Expand All Components'}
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
              className="game-btn game-btn-slate px-2.5 py-1.5 rounded-xl border-b-[3px] shrink-0 flex items-center gap-1 text-xs font-bold"
              title="Close / Hide Drawer"
            >
              <ChevronDown className="w-4 h-4 text-cyan-400" />
              <span className="text-[11px] hidden sm:inline font-display">Hide</span>
            </button>
          </div>
        </div>

        {/* Component Grid (Tactile 3D Component Cards with Rating Badges) */}
        <div
          className={`${
            isExpanded
              ? 'max-h-64 sm:max-h-80 overflow-y-auto grid grid-cols-4 sm:grid-cols-5 md:grid-cols-6 gap-2 pt-1.5 pb-1'
              : 'flex items-center gap-2 overflow-x-auto pb-1.5 scrollbar-none pt-1'
          }`}
        >
          {filteredComponents.map((comp) => {
            const shortName = comp.name.split('(')[0].trim();
            const isLocked = comp.isPro && !isPro;
            const ratingBadge = getRatingBadge(comp);
            return (
              <div
                key={comp.type}
                draggable={!isLocked}
                onDragStart={(e) => handleDragStart(e, comp)}
                onClick={() => handleSpawn(comp)}
                className={`group relative shrink-0 flex flex-col items-center justify-center p-2 rounded-2xl bg-gradient-to-b from-[#17233b] to-[#0a101d] hover:from-[#1d2c4a] hover:to-[#0f172a] border border-b-[5px] shadow-lg cursor-grab active:cursor-grabbing select-none transition-all duration-150 ease-out hover:-translate-y-1 hover:scale-[1.03] active:translate-y-[3px] active:border-b-[2px] ${
                  isLocked
                    ? 'border-amber-400/40 border-b-amber-900 hover:border-amber-300/75'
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

                {/* Pro Lock Badge */}
                {isLocked && (
                  <div className="absolute top-1 right-1 flex items-center gap-0.5 px-1 py-0.5 rounded-md bg-amber-500/25 border border-amber-400/50 text-[8px] font-mono text-amber-300 font-bold">
                    <Crown className="w-2.5 h-2.5 text-amber-400" />
                    <span>PRO</span>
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
      </div>
    </div>
  );
};
